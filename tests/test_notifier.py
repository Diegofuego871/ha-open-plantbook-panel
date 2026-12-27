"""Mitteilungen über Tage: wann, an wen, wie oft, was nach einem Neustart gilt und wer die Knöpfe drücken darf. Alle Namen sind erfunden."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from homeassistant.core import Context, HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import MockConfigEntry

from custom_components.open_plantbook_panel import calls, notifier
from custom_components.open_plantbook_panel.notifier import BUNDLE_TAG, EVENT_ACTION, tag
from custom_components.open_plantbook_panel.settings import GROUP, HOUSE

from .common import Garden

ANNA, BEN, ALL = "notify.mobile_app_anna", "notify.mobile_app_ben", "notify.group_all_mobile"
ONCE = {"repeat": {"on": False}}


class Post:
    """Fängt ab, was an die Telefone ginge."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass, self.sent, self.error = hass, [], {}
        for service in (ANNA, BEN, ALL):
            self.add(service)

    def add(self, service: str) -> None:
        async def handle(call: ServiceCall) -> None:
            if service in self.error:
                raise self.error[service]
            self.sent.append((service, call.data))

        self.hass.services.async_register("notify", service.partition(".")[2], handle)

    def take(self, *, cleared: bool = False) -> list[tuple[str, dict[str, Any]]]:
        """Neue Mitteilungen seit dem letzten Mal; `cleared`: stattdessen, was entfernt wurde."""
        found, self.sent = self.sent, [] if not cleared else self.sent
        return [(to.removeprefix("notify.").removeprefix("mobile_app_"), data) for to, data in found if (data["message"] == "clear_notification") is cleared]

    def removed(self) -> list[tuple[str, str]]:
        found = [(to, data["data"]["tag"]) for to, data in self.take(cleared=True)]
        self.sent = []
        return found


@pytest.fixture
async def post(garden: Garden) -> Post:
    """Zwei Telefone mit je einem Benutzer und eine Notify-Gruppe."""
    garden.users = {}
    for name in ("Anna", "Ben"):
        user = garden.users[name] = await garden.hass.auth.async_create_user(name)
        MockConfigEntry(domain="mobile_app", data={"device_name": name, "user_id": user.id}).add_to_hass(garden.hass)
    return Post(garden.hass)


async def house(garden: Garden, *to: str, defaults: dict | None = None, **times: Any) -> None:
    await garden.manager.settings.async_save_house(HOUSE({"defaults": {"recipients": {"list": list(to or [ANNA])}, **(defaults or {})}, "times": times}))
    await garden.hass.async_block_till_done()


async def dry(garden: Garden, name: str = "Monstera", pot: str = "topf", **options: Any) -> str:
    """Eine Pflanze, deren Erde schon seit dem Morgen zu trocken ist."""
    sensor = await garden.sense("moisture", 12, pot)
    return await garden.plant(name, sensors={"moisture": sensor}, limits={"moisture": [20, 60]}, **options)


async def until(garden: Garden, clock: str, days: int = 0, alive: tuple[str, ...] = ("sensor.topf_moisture",)) -> None:
    """Zeit vergeht bis zur nächsten vollen Ortszeit `clock`, die Sensoren melden sich dabei weiter."""
    now = dt_util.now()
    hour, minute = map(int, clock.split(":"))
    end = now.replace(hour=hour, minute=minute, second=0, microsecond=0) + timedelta(days=days)
    if end <= now:
        end += timedelta(days=1)
    # In UTC: Python rechnet innerhalb einer Zeitzone sonst über die Umstellung hinweg
    await garden.wait(seconds=(dt_util.as_utc(end) - dt_util.utcnow()).total_seconds(), step=timedelta(minutes=30), alive=alive)
    await garden.wait(minutes=1)


async def press(garden: Garden, action: str, user: str | None, **data: Any) -> None:
    context = Context(user_id=garden.users[user].id if user else None)
    garden.hass.bus.async_fire(EVENT_ACTION, {"action": action, **data}, context=context)
    await garden.hass.async_block_till_done()


# ----- Wann -----


async def test_waits_for_its_duration_and_the_preferred_time(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await dry(garden)  # 12:00 Ortszeit
    await until(garden, "17:58")
    assert not post.sent
    await until(garden, "18:00")
    ((to, data),) = post.take()
    assert to == "anna" and data["title"] == "Monstera: Needs water" and data["message"] == "Soil moisture 12\u00a0%, target 20–60\u00a0%."
    assert data["data"]["tag"] == tag(key) and [item["title"] for item in data["data"]["actions"]] == ["Watered", "Remind me later"]
    assert garden.manager.log.entries(key)[-1]["data"] == {"reasons": ["moisture_low"], "targets": ["Anna"]}


async def test_without_preferred_times_at_once(garden: Garden, post: Post) -> None:
    await house(garden, at=[])
    await dry(garden)
    await garden.wait(minutes=119)
    assert not post.sent
    await garden.wait(minutes=2)
    assert len(post.take()) == 1


async def test_reminders_have_a_distance_and_an_end(garden: Garden, post: Post) -> None:
    await house(garden, defaults={"repeat": {"on": True, "hours": 24, "times": 2}})
    key = await dry(garden)
    await until(garden, "18:00")
    assert len(post.take()) == 1
    await until(garden, "17:58")
    assert not post.sent
    for _ in range(2):
        await until(garden, "18:00")
        assert len(post.take()) == 1
    await until(garden, "18:00", days=3)
    assert not post.sent
    assert [item["data"].get("again", False) for item in garden.manager.log.entries(key) if item["kind"] == "sent"] == [False, True, True]


async def test_reminders_without_end(garden: Garden, post: Post) -> None:
    """Null Mal heisst: bis es wieder in Ordnung ist."""
    await house(garden, defaults={"repeat": {"on": True, "hours": 24, "times": 0}})
    await dry(garden)
    for _ in range(35):
        await until(garden, "18:00")
        assert len(post.take()) == 1
    await garden.sense("moisture", 45)
    await until(garden, "18:00")
    assert all(item["message"] == "clear_notification" for item in post.take())


async def test_good_again_before_it_was_due(garden: Garden, post: Post) -> None:
    await house(garden)
    await dry(garden)
    await garden.wait(hours=3, alive=("sensor.topf_moisture",))
    await garden.sense("moisture", 25)
    await until(garden, "18:00")
    assert not post.sent


async def test_values_around_the_limit_do_not_repeat(garden: Garden, post: Post) -> None:
    await house(garden, at=[], defaults={"repeat": {"on": False}})
    await dry(garden, detect=False)
    await garden.wait(hours=3)
    assert len(post.take()) == 1
    for value in (20, 19, 21, 18, 21, 20):
        await garden.sense("moisture", value)
        await garden.wait(hours=1)
    assert not post.sent


@pytest.mark.parametrize(("urgent", "count"), [(True, 1), (False, 0)])
async def test_cold_does_not_wait_for_the_preferred_time(garden: Garden, post: Post, urgent: bool, count: int) -> None:
    await house(garden, urgent=urgent)
    await garden.plant("Olive", sensors={"temperature": await garden.sense("temperature", 2)}, limits={"temperature": [5, 30]})
    await garden.wait(minutes=62)
    assert [data["title"] for _, data in post.take()] == ["Olive: Too cold"] * count


async def test_quiet_hours_send_once_afterwards(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet_from="13:00", quiet_to="07:30")
    await dry(garden)
    await until(garden, "07:28")
    assert not post.sent
    await until(garden, "07:30")
    assert len(post.take()) == 1
    await garden.wait(hours=2)
    assert not post.sent


async def test_a_dst_change_keeps_the_time_of_day(hass: HomeAssistant, garden: Garden, post: Post) -> None:
    garden.freezer.move_to("2026-10-24 06:30:00+00:00")
    await house(garden)
    await garden.plant("Kaktus", tasks=[{"kind": "water", "every": 1}])
    await until(garden, "09:00", days=1, alive=())
    assert dt_util.now().strftime("%H:%M") == "09:01" and len(post.take()) == 1
    await until(garden, "09:00", alive=())
    assert len(post.take()) == 1


# ----- Neustart -----


async def test_a_restart_sends_nothing_twice(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await dry(garden)
    await until(garden, "18:00")
    assert len(post.take()) == 1
    for _ in range(3):
        await garden.restart()
        await garden.wait(minutes=15)
    assert not post.sent
    # Die Erinnerung kommt trotzdem zur vorgesehenen Zeit
    await until(garden, "18:00")
    assert len(post.take()) == 1
    # Und die Meldung wird auch nach dem Neustart noch entfernt
    garden.manager.tracker.async_done(key, "water")
    await garden.hass.async_block_till_done()
    assert post.removed() == [("anna", tag(key))]


async def test_a_deadline_survives_a_restart(garden: Garden, post: Post) -> None:
    await house(garden, at=[])
    await dry(garden)
    await garden.wait(minutes=60)
    await garden.restart()
    await garden.wait(minutes=59)
    assert not post.sent
    await garden.wait(minutes=2)
    assert len(post.take()) == 1


async def test_saved_before_it_is_sent(garden: Garden, post: Post, hass_storage: dict) -> None:
    """Stürzt Home Assistant beim Senden ab, steht "gemeldet" schon in der Datei: die Mitteilung fällt aus, statt doppelt zu kommen."""
    await house(garden, at=[])
    key = await dry(garden)
    order = []

    async def handle(call: ServiceCall) -> None:
        order.append(hass_storage["open_plantbook_panel.state"]["data"]["plants"][key]["conditions"]["moisture_low"]["count"])

    garden.hass.services.async_register("notify", "mobile_app_anna", handle)
    await garden.wait(minutes=125)
    assert order == [1]


# ----- Ausfall und Akku -----


async def test_a_lost_sensor_reports_itself_and_never_dryness(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet=False)
    await dry(garden)
    garden.hass.states.async_set("sensor.topf_moisture", "unavailable")
    await garden.wait(hours=11)
    assert not post.sent
    await garden.wait(hours=2)
    ((_, data),) = post.take()
    assert data["title"] == "Monstera: Sensor reports nothing" and data["message"].startswith("No readings since") and data["message"].endswith("Soil moisture.")
    # Nur einmal, bis der Sensor wieder da ist; dann verschwindet die Meldung
    await garden.wait(hours=30)
    assert not post.sent
    await garden.sense("moisture", 40)
    assert len(post.removed()) == 1


async def test_a_reported_problem_stays_while_the_sensor_is_gone(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet=False, defaults={"rules": {"lost": {"on": False}}})
    key = await dry(garden)
    await garden.wait(hours=3)
    assert len(post.take()) == 1
    garden.hass.states.async_set("sensor.topf_moisture", "unavailable")
    await garden.wait(hours=40)
    assert not post.sent
    # Gegossen gilt auch ohne Messwert
    await press(garden, f"OPBP_DONE_{key}", "Anna")
    assert garden.manager.states.of(key)["watered"] and post.removed() == [("anna", tag(key))]


async def test_nutrients_that_cannot_be_judged_stay_reported(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet=False, defaults={"repeat": {"on": False}})
    sensors = {"moisture": await garden.sense("moisture", 50), "conductivity": await garden.sense("conductivity", 100)}
    await garden.plant(sensors=sensors, limits={"moisture": [20, 60], "conductivity": [350, 2000]})
    await garden.wait(hours=25, step=timedelta(minutes=30), alive=tuple(sensors.values()))
    assert [data["title"] for _, data in post.take()] == ["Monstera: Low on nutrients"]
    # In trockener Erde ist die Leitfähigkeit nicht aussagekräftig: weder gelöst noch neu
    await garden.sense("moisture", 25)
    await garden.wait(hours=2)
    assert not post.sent


async def test_a_weak_battery_once(garden: Garden, post: Post) -> None:
    await house(garden)
    await garden.plant(battery=[await garden.sense("battery", 9)])
    await until(garden, "18:00", alive=("sensor.topf_battery",))
    ((_, data),) = post.take()
    assert data["title"] == "Monstera: Battery weak" and data["message"] == "Battery 9\u00a0%."
    await until(garden, "18:00", days=3, alive=("sensor.topf_battery",))
    assert not post.sent
    await garden.sense("battery", 100)
    assert len(post.removed()) == 1


# ----- Zeitplan -----


async def test_a_schedule_without_any_sensor(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await garden.plant("Kaktus", tasks=[{"kind": "water", "every": 7}, {"kind": "own", "every": 7, "name": "Drehen"}])
    await until(garden, "18:00", days=6, alive=())
    assert not post.sent
    await until(garden, "09:00", alive=())
    ((_, data),) = post.take()
    assert data["title"] == "Kaktus: Watering due, Drehen due" and data["message"] == "Watering is due.\nDrehen is due."
    await press(garden, data["data"]["actions"][0]["action"], "Anna")
    assert {item["due"] for item in garden.manager.tracker.tasks(key)} == {False} and garden.manager.states.of(key)["watered"]
    # Erledigt: weiter in sieben Tagen
    post.sent.clear()
    await until(garden, "18:00", days=5, alive=())
    assert not post.sent


@pytest.mark.parametrize("told", [1, 3])
@pytest.mark.parametrize("how", ["longer", "earlier"])
async def test_a_task_that_was_put_off_is_reported_anew(garden: Garden, post: Post, told: int, how: str) -> None:
    """Gemeldet, vielleicht schon mit allen Erinnerungen, dann verschoben: Die neue Fälligkeit meldet sich zur gewählten Uhrzeit und wieder von vorn."""
    await house(garden, quiet=False, at=["09:00"], defaults={"repeat": {"on": True, "hours": 24, "times": 2}})
    task = {"id": "a" * 32, "kind": "repot", "every": 2}
    key = await garden.plant("Efeu", tasks=[task])
    await until(garden, "09:00", days=1 + told, alive=())
    assert len(post.take()) == told
    if how == "longer":
        await garden.change(key, tasks=[{**task, "every": 4 + told}])  # fällig in drei Tagen
    else:
        garden.manager.tracker.async_done(key, "repot", task_id=task["id"], at=dt_util.utcnow() - timedelta(hours=20))
        await garden.hass.async_block_till_done()
    assert post.removed() == [("anna", tag(key))]
    state = garden.manager.states.of(key)["tasks"][task["id"]]
    assert (state["count"], state["told"], state["by"]) == (0, None, {})
    await until(garden, "08:58", days=3 if how == "longer" else 0, alive=())
    assert not post.sent
    for _ in range(3):
        await until(garden, "09:00", alive=())
        assert [data["title"] for _, data in post.take()] == ["Efeu: Repotting due"]
    await until(garden, "09:00", days=2, alive=())
    assert not post.sent


async def test_a_task_that_stays_due_keeps_its_reminders(garden: Garden, post: Post) -> None:
    """Der Abstand wird länger, die Aufgabe ist trotzdem noch fällig: keine zusätzliche Mitteilung."""
    await house(garden, quiet=False, at=["09:00"], defaults=ONCE)
    task = {"id": "a" * 32, "kind": "repot", "every": 1}
    key = await garden.plant("Efeu", tasks=[task])
    await until(garden, "09:00", days=4, alive=())
    assert len(post.take()) == 1
    await garden.change(key, tasks=[{**task, "every": 2}])
    await until(garden, "09:00", days=3, alive=())
    assert not post.sent


# ----- Sammelmeldung -----


async def test_several_plants_share_one_message(garden: Garden, post: Post) -> None:
    await house(garden)
    first, second = await dry(garden, "Monstera", "a"), await dry(garden, "Feige", "b")
    alive = ("sensor.a_moisture", "sensor.b_moisture")
    await until(garden, "18:00", alive=alive)
    ((_, data),) = post.take()
    assert data["title"] == "2 plants need you" and data["message"] == "Monstera: Needs water (12\u00a0%)\nFeige: Needs water (12\u00a0%)"
    assert data["data"]["tag"] == BUNDLE_TAG
    # Eine ist erledigt: still nachgeführt, ohne zu läuten
    garden.manager.tracker.async_done(first, "water")
    await garden.hass.async_block_till_done()
    ((_, data),) = post.take()
    assert data["title"] == "1 plant needs you" and "Monstera" not in data["message"] and data["data"]["push"]["interruption-level"] == "passive"
    await press(garden, "OPBP_DONE_ALL", "Anna")
    assert garden.manager.states.of(second)["watered"] and post.removed() == [("anna", BUNDLE_TAG)]


async def test_a_later_plant_joins_the_message_that_is_already_there(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet=False)
    first = await dry(garden, "Monstera", "a")
    await garden.wait(hours=1)
    await dry(garden, "Feige", "b")
    await garden.wait(minutes=65)
    assert [data["title"] for _, data in post.take()] == ["Monstera: Needs water"]
    await garden.wait(hours=1)
    assert ("anna", tag(first)) in [(to, data["data"]["tag"]) for to, data in post.take(cleared=True)]
    assert [data["title"] for _, data in post.take()] == ["2 plants need you"]


async def test_without_a_bundle_one_message_each(garden: Garden, post: Post) -> None:
    await house(garden, bundle=False)
    keys = [await dry(garden, "Monstera", "a"), await dry(garden, "Feige", "b")]
    await until(garden, "18:00", alive=("sensor.a_moisture", "sensor.b_moisture"))
    assert [data["data"]["tag"] for _, data in post.take()] == [tag(key) for key in keys]


async def test_quiet_hours_also_hold_back_the_silent_update(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet_from="14:30", quiet_to="07:30")
    first = await dry(garden, "Monstera", "a")
    await dry(garden, "Feige", "b")
    await garden.wait(minutes=125)
    assert len(post.take()) == 1
    await garden.wait(minutes=30)
    garden.manager.tracker.async_done(first, "water")
    await garden.sense("moisture", 50, "a")
    await garden.wait(minutes=5)
    assert not post.sent
    await until(garden, "07:30", alive=())
    assert [data["title"] for _, data in post.take()] == ["1 plant needs you"]


# ----- Empfänger -----


async def test_groups_and_doubles(garden: Garden, post: Post) -> None:
    """Eigene Gruppe, ein Telefon doppelt und eine Notify-Gruppe: jedes Telefon einmal, die Notify-Gruppe zuerst und ohne Knöpfe."""
    group = GROUP({"name": "Familie", "phones": [ANNA, BEN]})
    await garden.manager.settings.async_save_group(group)
    await house(garden, ANNA, f"group:{group['id']}", ALL)
    await dry(garden)
    await until(garden, "18:00")
    sent = post.take()
    assert [to for to, _ in sent] == ["group_all_mobile", "anna", "ben"]
    assert ["actions" in data["data"] for _, data in sent] == [False, True, True]
    assert len({data["data"]["tag"] for _, data in sent}) == 1


async def test_own_recipients_replace_the_default(garden: Garden, post: Post) -> None:
    await house(garden)
    await dry(garden, own={"recipients": {"list": [BEN]}})
    await until(garden, "18:00")
    assert [to for to, _ in post.take()] == ["ben"]


async def test_removing_a_plant_removes_its_message(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await dry(garden)
    await until(garden, "18:00")
    post.sent.clear()
    await garden.manager.async_remove_plant(key)
    await garden.hass.async_block_till_done()
    assert post.removed() == [("anna", tag(key))]


async def test_removing_the_sensor_removes_its_message_without_a_new_one(garden: Garden, post: Post) -> None:
    await house(garden, at=[], quiet=False)
    key = await dry(garden)
    await garden.wait(minutes=125)
    post.sent.clear()
    await garden.change(key, sensors={})
    await garden.wait(hours=30, step=timedelta(minutes=30))
    assert len(post.sent) == 1 and post.removed() == [("anna", tag(key))]
    assert garden.log(key) == ["start:moisture_low", "sent:", "end:moisture_low"]


async def test_only_a_clear_failure_is_tried_again(garden: Garden, post: Post) -> None:
    await house(garden, ANNA, BEN)
    post.error[BEN] = HomeAssistantError("https://push.example/geheim")
    key = await dry(garden)
    await until(garden, "18:00")
    assert [to for to, _ in post.take()] == ["anna"]
    assert garden.manager.log.entries(key)[-1]["data"] == {"reasons": ["moisture_low"], "targets": ["Anna"], "missed": ["Ben"]}
    del post.error[BEN]
    await garden.wait(minutes=6)
    assert [to for to, _ in post.take()] == ["ben"]
    assert garden.manager.log.entries(key)[-1]["data"]["targets"] == ["Ben"]
    await garden.wait(hours=3)
    assert not post.sent


async def test_a_timeout_is_not_tried_again(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    """Keine Antwort heisst nicht, dass nichts ankam."""
    tried, gate = [], asyncio.Event()

    async def wait(tasks: set[asyncio.Task], timeout: float) -> tuple[set, set]:
        await asyncio.sleep(0)
        return set(), tasks  # die Uhr des Tests steht still, ein echtes Zeitlimit liefe nie ab

    monkeypatch.setattr(calls, "asyncio", SimpleNamespace(wait=wait))

    async def handle(call: ServiceCall) -> None:
        tried.append(call.data["title"])
        await gate.wait()

    garden.hass.services.async_register("notify", "mobile_app_anna", handle)
    await house(garden, at=[])
    key = await dry(garden)
    await garden.wait(minutes=121)
    await garden.wait(hours=3)
    gate.set()
    assert len(tried) == 1
    assert garden.manager.log.entries(key)[-1]["data"] == {"reasons": ["moisture_low"], "targets": [], "missed": ["Anna"], "failed": True}


async def test_no_answer_ends_the_retries(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    """Zuerst sicher gescheitert, bei der Wiederholung keine Antwort mehr."""
    left, tried = [calls.FAILED, *[calls.TIMEOUT] * 5], []

    async def call(_hass: HomeAssistant, action: str, _data: dict[str, Any]) -> str:
        tried.append(action)
        return left.pop(0) if left else calls.OK

    monkeypatch.setattr(notifier, "async_call", call)
    await house(garden, at=[], bundle=False)
    await dry(garden)
    await garden.wait(hours=4)
    assert tried == [ANNA] * 2


class Phone:
    """Ein Telefon, das je Pflanze antwortet, wie es der Test will, und sich jeden Versuch mit seiner Zeit merkt. Ohne Vorgabe kommt alles an."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.tried: list[tuple[int, str]] = []
        self.answers: dict[str, list[str]] = {}
        self.begin = dt_util.utcnow()
        monkeypatch.setattr(notifier, "async_call", self.call)

    async def call(self, _hass: HomeAssistant, _action: str, data: dict[str, Any]) -> str:
        if data["message"] == "clear_notification":
            return calls.OK
        name = data["title"].partition(":")[0]
        self.tried.append((round((dt_util.utcnow() - self.begin).total_seconds() / 60), name))
        left = self.answers.get(name, [])
        return left.pop(0) if left else calls.OK

    def of(self, name: str) -> list[int]:
        """In welcher Minute nach dem ersten Versuch überhaupt diese Pflanze dran war."""
        return [at - self.tried[0][0] for at, plant in self.tried if plant == name]


async def pots(garden: Garden, *names: str) -> dict[str, str]:
    return {name: await dry(garden, name, name.lower()) for name in names}


@pytest.mark.parametrize("answers", [[calls.OK, calls.FAILED], [calls.FAILED, calls.OK]])
async def test_without_a_bundle_only_what_failed_comes_again(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch, answers: list[str]) -> None:
    """Eine gelungene Mitteilung verdrängt die Wiederholung einer anderen nicht und kommt selbst nie nochmals."""
    phone = Phone(monkeypatch)
    phone.answers = {name: [answer] for name, answer in zip("AB", answers, strict=True)}
    await house(garden, at=[], quiet=False, bundle=False, defaults=ONCE)
    keys = await pots(garden, "A", "B")
    await garden.wait(hours=4)
    failed, good = ("B", "A") if answers[0] == calls.OK else ("A", "B")
    assert phone.of(good) == [0] and phone.of(failed) == [0, 5]
    assert [item["data"].get("missed", item["data"]["targets"]) for item in garden.manager.log.entries(keys[failed]) if item["kind"] == "sent"] == [["Anna"], ["Anna"]]
    assert garden.log(keys[good]).count("sent:") == 1


@pytest.mark.parametrize("names", ["A", "ABCD", "ABCDE"])
async def test_the_retries_do_not_depend_on_the_number_of_plants(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch, names: str) -> None:
    phone = Phone(monkeypatch)
    phone.answers = {name: [calls.FAILED] * 9 for name in names}
    await house(garden, at=[], quiet=False, bundle=False, defaults=ONCE)
    await pots(garden, *names)
    await garden.wait(hours=6)
    # Nach 5 Minuten, 15 Minuten und einer Stunde, dann ist Schluss
    assert {name: phone.of(name) for name in names} == {name: [0, 5, 20, 80] for name in names}


async def test_what_arrived_yesterday_does_not_come_with_a_retry(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    phone = Phone(monkeypatch)
    await house(garden, at=[], quiet=False, bundle=False, defaults=ONCE)
    await pots(garden, "A")
    await garden.wait(hours=20, step=timedelta(minutes=30), alive=("sensor.a_moisture",))
    phone.answers = {"B": [calls.FAILED]}
    await pots(garden, "B")
    await garden.wait(hours=3, alive=("sensor.a_moisture",))
    assert [name for _, name in phone.tried] == ["A", "B", "B"]


async def test_no_answer_is_final_for_this_message_alone(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    """A ohne Antwort, B in derselben Runde sicher gescheitert, C eine Stunde später: A kommt nie nochmals, B und C schon."""
    phone = Phone(monkeypatch)
    phone.answers = {"A": [calls.TIMEOUT], "B": [calls.FAILED], "C": [calls.FAILED]}
    await house(garden, at=[], quiet=False, bundle=False, defaults=ONCE)
    await pots(garden, "A", "B")
    await garden.wait(hours=1)
    await pots(garden, "C")
    await garden.wait(hours=4)
    assert (phone.of("A"), phone.of("B"), phone.of("C")) == ([0], [0, 5], [60, 65])


async def test_a_retry_looks_at_what_is_still_true(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    """Erledigt, gelöscht, kein Empfänger mehr oder verschoben: davon kommt nichts nach."""
    phone = Phone(monkeypatch)
    names = ("Gut", "Weg", "Ben", "Schlaf", "Trocken")
    phone.answers = {name: [calls.FAILED] for name in names}
    await house(garden, at=[], quiet=False, bundle=False, snooze=1, defaults=ONCE)
    keys = await pots(garden, *names)
    await garden.wait(minutes=122)
    assert len(phone.tried) == 5
    await garden.sense("moisture", 40, "gut")
    await garden.manager.async_remove_plant(keys["Weg"])
    await garden.change(keys["Ben"], own={"recipients": {"list": [BEN]}})
    await press(garden, f"OPBP_LATER_{keys['Schlaf']}", "Anna")
    phone.tried = phone.tried[:1]
    await garden.wait(hours=3)
    assert (phone.of("Weg"), phone.of("Ben"), phone.of("Trocken")) == ([], [], [5]) and len(phone.of("Gut")) <= 1
    # Verschoben ist nicht vergessen: nach einer Stunde kommt alles Offene, und zwar einmal
    assert len(phone.of("Schlaf")) == 1 and phone.of("Schlaf")[0] >= 60


async def test_a_retry_waits_for_the_quiet_hours(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    phone = Phone(monkeypatch)
    phone.answers = {"A": [calls.FAILED]}
    await house(garden, at=[], quiet_from="14:03", quiet_to="16:00", bundle=False, defaults=ONCE)
    await pots(garden, "A", "B")
    await garden.wait(hours=6)
    assert phone.of("B") == [0] and len(phone.of("A")) == 2 and 118 <= phone.of("A")[1] <= 121


async def test_what_was_said_does_not_come_again_for_a_reason_that_is_over(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    """Trocken kam an, "Zu kalt" scheiterte und hat sich erledigt: "Trocken" allein nochmals zu senden wäre doppelt."""
    phone = Phone(monkeypatch)
    phone.answers = {"A": [calls.OK, calls.FAILED]}
    await house(garden, at=[], quiet=False, bundle=False, defaults=ONCE)
    key = (await pots(garden, "A"))["A"]
    await garden.wait(minutes=125)
    await garden.change(key, sensors={"moisture": "sensor.a_moisture", "temperature": await garden.sense("temperature", 2, "a")}, limits={"moisture": [20, 60], "temperature": [5, 30]})
    while len(phone.tried) < 2:
        await garden.wait(minutes=1)
    await garden.sense("temperature", 20, "a")
    await garden.wait(hours=3)
    assert len(phone.tried) == 2


async def test_a_retry_waits_while_the_sensor_is_gone(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    phone = Phone(monkeypatch)
    phone.answers = {"A": [calls.FAILED]}
    await house(garden, at=[], quiet=False, bundle=False, defaults={**ONCE, "rules": {"lost": {"on": False}}})
    await pots(garden, "A")
    await garden.wait(minutes=122)
    garden.hass.states.async_set("sensor.a_moisture", "unavailable")
    await garden.wait(hours=1)
    assert len(phone.tried) == 1
    await garden.sense("moisture", 12, "a")
    await garden.wait(hours=1)
    assert len(phone.tried) == 2


async def test_a_reminder_starts_the_retries_anew(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    phone = Phone(monkeypatch)
    phone.answers = {"A": [calls.FAILED] * 20}
    await house(garden, at=[], quiet=False, bundle=False, defaults={"repeat": {"on": True, "hours": 24, "times": 1}})
    await pots(garden, "A")
    await garden.wait(hours=30, alive=("sensor.a_moisture",))
    first, second = phone.of("A")[:4], phone.of("A")[4:]
    assert first == [0, 5, 20, 80] and [at - second[0] for at in second] == [0, 5, 20, 80] and second[0] >= 1439


async def test_with_a_bundle_the_whole_phone_comes_again(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    """Mit Sammelmeldung steht höchstens eine Mitteilung auf dem Telefon: sie kommt als Ganzes wieder, auch mit dem, was gestern ankam."""
    sent = []

    async def call(_hass: HomeAssistant, _action: str, data: dict[str, Any]) -> str:
        if data["message"] == "clear_notification":
            return calls.OK
        sent.append((dt_util.utcnow(), data["message"]))
        return calls.OK if len(sent) == 1 else calls.FAILED

    monkeypatch.setattr(notifier, "async_call", call)
    await house(garden, at=[], quiet=False, defaults=ONCE)
    await pots(garden, "A")
    await garden.wait(hours=5)
    await pots(garden, "B", "C")
    await garden.wait(hours=6)
    assert [round((at - sent[1][0]).total_seconds() / 60) for at, _ in sent[1:]] == [0, 5, 20, 80]
    assert all(sorted(line[0] for line in message.splitlines()) == ["A", "B", "C"] for _, message in sent[1:])


@pytest.mark.parametrize("bundle", [True, False])
async def test_switching_the_bundle_keeps_what_failed(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch, bundle: bool) -> None:
    """Die Sammelmeldung wird ein- oder ausgeschaltet, während eine Wiederholung wartet: sie fällt nicht aus."""
    sent = []

    async def call(_hass: HomeAssistant, _action: str, data: dict[str, Any]) -> str:
        if data["message"] == "clear_notification":
            return calls.OK
        sent.append(data["data"]["tag"])
        return calls.FAILED if dt_util.utcnow() < broken else calls.OK

    broken = dt_util.utcnow() + timedelta(minutes=122)
    monkeypatch.setattr(notifier, "async_call", call)
    await house(garden, at=[], quiet=False, bundle=bundle, defaults=ONCE)
    keys = await pots(garden, "A", "B")
    await garden.wait(minutes=122)
    single, whole = [tag(key) for key in keys.values()], [BUNDLE_TAG]
    assert sent == (whole if bundle else single)
    await house(garden, at=[], quiet=False, bundle=not bundle, defaults=ONCE)
    await garden.wait(hours=3)
    assert sent == (whole + single if bundle else single + whole)


async def test_a_plant_removed_while_retrying_leaves_no_log(garden: Garden, post: Post, monkeypatch: pytest.MonkeyPatch) -> None:
    results = [calls.FAILED, calls.OK]

    async def call(_hass: HomeAssistant, _action: str, _data: dict[str, Any]) -> str:
        if len(results) == 1:
            await garden.manager.async_remove_plant(key)  # während der Dienst bei der Wiederholung noch arbeitet
        return results.pop(0) if results else calls.OK

    monkeypatch.setattr(notifier, "async_call", call)
    await house(garden, at=[])
    key = await dry(garden)
    await garden.wait(minutes=130)
    assert not results and not garden.manager.settings.plants
    assert garden.manager.log.entries(key) == []


async def test_errors_of_a_service_never_reach_the_log(garden: Garden, post: Post, caplog: pytest.LogCaptureFixture) -> None:
    await house(garden, at=[])
    post.error[ANNA] = HomeAssistantError("https://push.example/geheim")
    await dry(garden)
    await garden.wait(minutes=125)
    assert "HomeAssistantError" in caplog.text and "geheim" not in caplog.text


# ----- Knöpfe -----


async def test_only_a_recipient_may_press_the_buttons(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await dry(garden)
    await until(garden, "18:00")
    post.sent.clear()
    # Ben ist kein Empfänger, ohne Benutzer gilt nichts, und was im Ereignis steht, beweist nichts
    await press(garden, f"OPBP_DONE_{key}", "Ben")
    await press(garden, f"OPBP_DONE_{key}", None)
    await press(garden, f"OPBP_DONE_{key}", "Ben", user_id=garden.users["Anna"].id, device_id="anna")
    await press(garden, "OPBP_DONE_ALL", "Ben")
    await press(garden, "OPBP_DONE_", "Anna")
    await press(garden, "OPBP_DONE_ALL", "Anna")
    assert garden.manager.states.of(key)["watered"] is None and not post.sent
    await press(garden, f"OPBP_DONE_{key}", "Anna")
    assert garden.manager.states.of(key)["watered"] and post.removed() == [("anna", tag(key))]
    entry = garden.manager.log.entries(key)[-1]
    assert (entry["kind"], entry["data"]["how"], entry["user"]) == ("watered", "message", garden.users["Anna"].id)


async def test_watered_in_the_panel_and_in_the_message_counts_once(garden: Garden, post: Post) -> None:
    """Anna drückt den Knopf in der Mitteilung, Ben gleichzeitig im Panel und dann noch auf seinem Telefon, von dem die Meldung noch nicht verschwunden ist."""
    await house(garden, ANNA, BEN)
    key = await dry(garden)
    await until(garden, "18:00")
    shown = dict(garden.manager.notifier.shown)
    await press(garden, f"OPBP_DONE_{key}", "Anna")
    first = garden.manager.states.of(key)["watered"]
    garden.freezer.tick(5)
    garden.manager.tracker.async_done(key, "water", user=garden.users["Ben"].id)
    garden.freezer.tick(5)
    garden.manager.notifier.shown.update(shown)
    await press(garden, f"OPBP_DONE_{key}", "Ben")
    assert garden.manager.states.of(key)["watered"] == first
    assert [entry["user"] for entry in garden.manager.log.entries(key) if entry["kind"] == "watered"] == [garden.users["Anna"].id]


async def test_a_button_counts_only_for_the_plant_on_this_phone(garden: Garden, post: Post) -> None:
    """Ben bekommt Mitteilungen, aber nicht zu dieser Pflanze."""
    await house(garden)
    mine = await dry(garden)
    his = await dry(garden, "Orchidee", "anderer", own={"recipients": {"list": [BEN]}})
    await until(garden, "18:00")
    assert garden.manager.notifier.shown[BEN]["single"] == [his]
    await press(garden, f"OPBP_DONE_{mine}", "Ben")
    assert garden.manager.states.of(mine)["watered"] is None
    await press(garden, f"OPBP_DONE_{his}", "Ben")
    assert garden.manager.states.of(his)["watered"]


async def test_a_name_shared_by_two_users_belongs_to_nobody(garden: Garden, post: Post) -> None:
    MockConfigEntry(domain="mobile_app", data={"device_name": "Anna", "user_id": garden.users["Ben"].id}).add_to_hass(garden.hass)
    await house(garden)
    key = await dry(garden)
    await until(garden, "18:00")
    for user in ("Anna", "Ben"):
        await press(garden, f"OPBP_DONE_{key}", user)
    assert garden.manager.states.of(key)["watered"] is None


async def test_remind_me_later(garden: Garden, post: Post) -> None:
    await house(garden, snooze=2)
    key = await dry(garden)
    await until(garden, "18:00")
    post.sent.clear()
    await press(garden, f"OPBP_LATER_{key}", "Anna")
    await garden.wait(minutes=118)
    assert not post.sent
    # Nach der gewählten Zeit, nicht erst zur nächsten bevorzugten Uhrzeit
    await garden.wait(minutes=3)
    assert len(post.take()) == 1
    await garden.wait(minutes=30)
    assert not post.sent


async def test_undo_brings_back_everything(garden: Garden, post: Post) -> None:
    """Ein Fehltipp, gleich zurückgenommen: Es kommt nicht sofort alles nochmals, und "Später erinnern" gilt weiter."""
    await house(garden, at=[], quiet=False, snooze=2)
    key = await garden.plant("Efeu", tasks=[{"id": "a" * 32, "kind": "own", "name": "Blätter abwischen", "every": 7}])
    tracker, state = garden.manager.tracker, garden.manager.states.of(key)
    await garden.wait(days=7, step=timedelta(hours=12))
    assert len(post.take()) == 1
    told = state["tasks"]["a" * 32]
    assert told["count"] == 1

    assert tracker.async_undo(key, tracker.async_done(key, "own", task_id="a" * 32))
    await garden.wait(minutes=5)
    assert not post.take() and state["tasks"]["a" * 32] == told

    await press(garden, f"OPBP_LATER_{key}", "Anna")
    snoozed = state["snoozed"]
    assert snoozed and tracker.async_undo(key, tracker.async_done(key, "own", task_id="a" * 32))
    assert state["snoozed"] == snoozed
    post.sent.clear()
    await garden.wait(minutes=125)
    assert len(post.take()) == 1


async def test_undo_keeps_an_earlier_watering(garden: Garden, post: Post) -> None:
    """Vor einer Stunde gegossen, der Sensor braucht noch: Ein zweites, zurückgenommenes "Gegossen" weckt die Meldung nicht."""
    await house(garden, at=[], quiet=False)
    key = await dry(garden)
    tracker, conditions = garden.manager.tracker, lambda: garden.manager.states.of(key)["conditions"]
    tracker.async_done(key, "water")
    acked = conditions()["moisture_low"]["acked"]
    await garden.wait(hours=1)
    assert acked and tracker.async_undo(key, tracker.async_done(key, "water"))
    assert conditions()["moisture_low"]["acked"] == acked


async def test_done_does_not_hide_what_came_later(garden: Garden, post: Post) -> None:
    """ "Gegossen" gilt nur für das, wovon die Mitteilung sprach."""
    await house(garden, at=[], quiet=False)
    key = await dry(garden)
    await garden.wait(minutes=125)
    post.sent.clear()
    await garden.change(key, sensors={"moisture": "sensor.topf_moisture", "temperature": await garden.sense("temperature", 2)}, limits={"moisture": [20, 60], "temperature": [5, 30]})
    await press(garden, f"OPBP_DONE_{key}", "Anna")
    post.sent.clear()
    await garden.wait(minutes=62)
    assert [data["title"] for _, data in post.take()] == ["Monstera: Too cold"]


async def test_watering_seen_by_the_sensor_ends_it(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await dry(garden)
    await until(garden, "18:00")
    post.sent.clear()
    for value in (45, 47, 46):
        await garden.sense("moisture", value)
        await garden.wait(minutes=6)
    assert post.removed() == [("anna", tag(key))]
    await until(garden, "18:00", days=1)
    assert not post.sent
    assert "watered:sensor" in garden.log(key)


# ----- Inhalt -----


async def test_own_text_and_picture(garden: Garden, post: Post) -> None:
    await house(garden)
    parts = ["Bitte giessen: ", {"key": "plant"}, " (", {"key": "area"}, "), ", {"key": "value"}, " statt ", {"key": "target"}, ", zuletzt ", {"key": "watered"}]
    picture = {"from": "url", "url": "/local/bild.jpg"}
    await dry(garden, picture=picture, own={"text": {"parts": parts, "image": True}})
    await until(garden, "18:00")
    ((_, data),) = post.take()
    assert data["message"] == "Bitte giessen: Monstera 12\u00a0% statt 20–60\u00a0%, zuletzt"
    assert data["data"]["image"] == "/local/bild.jpg"


@pytest.mark.parametrize(("picture", "image"), [({"from": "own", "file": "a" * 32}, f"/api/open_plantbook_panel/picture/{'a' * 32}"), ({"from": "url", "url": "/media/local/x.jpg"}, "/media/local/x.jpg")])
async def test_picture_addresses_have_no_question_mark(garden: Garden, picture: dict, image: str) -> None:
    key = await garden.plant(picture=picture)
    assert garden.manager.notifier.picture(garden.manager.settings.plants[key]) == image


async def test_the_sender_is_the_picture_of_the_plant(garden: Garden, post: Post) -> None:
    await house(garden)
    key = await dry(garden, picture={"from": "own", "file": "a" * 32, "pos": [30, 70], "zoom": 2}, show={"color": "#aa3311"})
    await until(garden, "18:00")
    ((_, data),) = post.take()
    assert data["data"]["icon_url"].startswith(f"/api/open_plantbook_panel/picture/{'a' * 32}/30,70,2")
    assert data["data"]["image"].startswith(f"/api/open_plantbook_panel/picture/{'a' * 32}")
    # Lädt das Telefon das Bild nicht, bleibt das Symbol in der Farbe der Pflanze
    assert data["data"]["notification_icon"] == "mdi:sprout" and data["data"]["color"] == "#aa3311"
    # Abgeschaltet gilt für beide Bilder
    await garden.change(key, own={"text": {"parts": [], "image": False}})
    assert not {"icon_url", "image"} & set(garden.manager.notifier.payload(key, garden.manager.notifier.reasons(key), ANNA)["data"])


async def test_without_a_picture_the_symbol_has_the_color_of_the_plant(garden: Garden, post: Post) -> None:
    await house(garden)
    await dry(garden, show={"color": "#aa3311"})
    await until(garden, "18:00")
    ((_, data),) = post.take()
    assert data["data"]["color"] == "#aa3311" and not {"icon_url", "image"} & set(data["data"])


async def test_a_bundle_and_a_test_show_the_first_picture(garden: Garden, post: Post) -> None:
    async def tested() -> dict[str, Any]:
        await garden.manager.notifier.async_test_target(ANNA)
        ((_, data),) = post.take()
        return data["data"]

    await house(garden)
    assert (await tested())["color"] == "#3f8f4f"
    keys = [await garden.plant("Aloe", show={"color": "#aa3311"}), await garden.plant("Efeu", show={"color": "#2255cc"})]
    bundle = garden.manager.notifier.bundle_payload(ANNA, keys)["data"]
    assert bundle["color"] == (await tested())["color"] == "#aa3311" and "icon_url" not in bundle
    await garden.change(keys[1], picture={"from": "url", "url": "/local/efeu.jpg"})
    bundle = garden.manager.notifier.bundle_payload(ANNA, keys)["data"]
    # Das grosse Bild einer Pflanze stünde über der Liste aller: nur der Absender
    assert bundle["icon_url"] == (await tested())["icon_url"] == "/local/efeu.jpg" and "image" not in bundle


async def test_german_and_fahrenheit(hass: HomeAssistant, garden: Garden, post: Post) -> None:
    await hass.config.async_update(language="de", unit_system="us_customary")
    await house(garden, at=[])
    await garden.plant("Olive", sensors={"temperature": await garden.sense("temperature", -2.5)}, limits={"temperature": [5, 30]})
    await garden.wait(minutes=62)
    ((_, data),) = post.take()
    assert data["title"] == "Olive: Zu kalt" and data["message"] == "Temperatur 27,5\u00a0°F, Soll 41–86\u00a0°F."


@pytest.mark.parametrize(("limits", "wrong"), [([20, 60], lambda v: v < 20), ([-10, 20], lambda v: v < -10), ([0, 100], lambda v: v <= 0)])
async def test_the_example_is_beyond_its_limit(garden: Garden, limits: list[float], wrong) -> None:
    metric = "temperature" if limits[0] < 0 else "moisture"
    key = await garden.plant(sensors={metric: await garden.sense(metric, 15 if limits[0] < 0 else 50)}, limits={metric: limits})
    (reason,), values = garden.manager.notifier.sample(key, garden.manager.settings.plants[key])
    assert reason.id == f"{metric}_low" and wrong(values[metric])


# ----- Je Messwert -----


async def test_each_kind_can_be_switched_off_for_one_plant(garden: Garden, post: Post) -> None:
    """Bodenfeuchte ja, Temperatur nein: nur was abweicht, steht bei der Pflanze, der Rest folgt weiter dem Standard."""
    await house(garden, at=[], quiet=False)
    warm = await garden.sense("temperature", 2)
    feed, cut = {"id": "1" * 32, "kind": "feed", "every": 1}, {"id": "2" * 32, "kind": "cut", "every": 1}
    key = await dry(garden, own={"rules": {"temperature": {"low": False, "high": False}, "task_feed": {"on": False}}}, tasks=[feed, cut])
    plant = garden.manager.settings.plants[key]
    await garden.change(key, sensors={**plant["sensors"], "temperature": warm}, limits={"moisture": [20, 60], "temperature": [5, 30]})
    await garden.wait(hours=25, step=timedelta(minutes=20), alive=("sensor.topf_moisture", "sensor.topf_temperature"))
    titles = {data["title"] for _, data in post.take()}
    assert titles == {"Monstera: Needs water", "Monstera: Needs water, Pruning due"}
    # Das Panel zeigt die Aufgabe trotzdem als fällig
    assert [task["due"] for task in garden.manager.tracker.tasks(key)] == [True, True]
    # Eine Änderung am Standard gilt auch für Pflanzen mit einem eigenen Schalter
    assert garden.manager.settings.effective(garden.manager.settings.plants[key], "rules")["moisture"]["hours"] == 2
    await house(garden, defaults={"rules": {"moisture": {"hours": 9}}})
    rules = garden.manager.settings.effective(garden.manager.settings.plants[key], "rules")
    assert rules["moisture"]["hours"] == 9 and rules["temperature"]["low"] is False


# ----- Zeiten je Person -----


async def person(garden: Garden, name: str, **times: Any) -> None:
    now = garden.manager.settings.house
    await garden.manager.settings.async_save_house(HOUSE({**now, "people": {**now["people"], garden.users[name].id: times}}))
    await garden.hass.async_block_till_done()


async def test_every_person_has_their_own_times(garden: Garden, post: Post) -> None:
    await house(garden, ANNA, BEN)
    await person(garden, "Ben", at=["08:00", "20:00"])
    await dry(garden)
    await until(garden, "18:00")
    assert [to for to, _ in post.take()] == ["anna"]
    await until(garden, "20:00")
    assert [to for to, _ in post.take()] == ["ben"]
    # Auch die Erinnerungen folgen den eigenen Zeiten, keine doppelt
    await until(garden, "18:00")
    assert [to for to, _ in post.take()] == ["anna"]
    await until(garden, "20:00")
    assert [to for to, _ in post.take()] == ["ben"]


async def test_own_times_survive_a_restart_without_a_second_message(garden: Garden, post: Post) -> None:
    await house(garden, ANNA, BEN)
    await person(garden, "Ben", at=["20:00"])
    await dry(garden)
    await until(garden, "18:00")
    assert [to for to, _ in post.take()] == ["anna"]
    await garden.restart()
    await until(garden, "19:55")
    assert not post.sent
    await until(garden, "20:00")
    assert [to for to, _ in post.take()] == ["ben"]


async def test_a_new_recipient_does_not_repeat_what_was_said(garden: Garden, post: Post) -> None:
    await house(garden, ANNA)
    await dry(garden)
    await until(garden, "18:00")
    assert [to for to, _ in post.take()] == ["anna"]
    await house(garden, ANNA, BEN)
    await garden.wait(minutes=5)
    assert not post.sent
    await until(garden, "18:00")
    assert sorted(to for to, _ in post.take()) == ["anna", "ben"]


async def test_own_quiet_hours_and_bundle(garden: Garden, post: Post) -> None:
    await house(garden, ANNA, BEN, at=[], quiet=False)
    await person(garden, "Ben", at=[], quiet=True, quiet_from="13:00", quiet_to="16:00", bundle=False)
    await dry(garden)
    await dry(garden, "Aloe", "zwei")
    await garden.wait(minutes=125)  # 14:05 Ortszeit
    assert [to for to, _ in post.take()] == ["anna"]
    await until(garden, "16:00", alive=("sensor.topf_moisture", "sensor.zwei_moisture"))
    assert [(to, data["data"]["tag"] == BUNDLE_TAG) for to, data in post.take()] == [("ben", False), ("ben", False)]


async def test_later_waits_for_everyone(garden: Garden, post: Post) -> None:
    """Anna verschiebt; Ben hat dann noch Ruhezeit und bekommt es danach einmal, Anna sofort und nicht noch einmal."""
    await house(garden, ANNA, BEN, at=[], quiet=False, snooze=2)
    key = await dry(garden)
    await garden.wait(minutes=125)  # 14:05
    assert sorted(to for to, _ in post.take()) == ["anna", "ben"]
    await person(garden, "Ben", at=[], quiet=True, quiet_from="15:00", quiet_to="19:00")
    await press(garden, f"OPBP_LATER_{key}", "Anna")
    post.sent.clear()
    await garden.wait(minutes=121)
    assert [to for to, _ in post.take()] == ["anna"]
    await until(garden, "18:55")
    assert not post.sent
    await until(garden, "19:00")
    assert [to for to, _ in post.take()] == ["ben"]
    await garden.wait(minutes=30)
    assert not post.sent and garden.manager.states.of(key)["snoozed"] is None


async def test_done_ends_it_for_everyone(garden: Garden, post: Post) -> None:
    await house(garden, ANNA, BEN)
    await person(garden, "Ben", at=["20:00"])
    key = await dry(garden)
    await until(garden, "18:00")
    post.sent.clear()
    await press(garden, f"OPBP_DONE_{key}", "Anna")
    assert post.removed() == [("anna", tag(key))]
    await until(garden, "20:00")
    assert not post.sent
