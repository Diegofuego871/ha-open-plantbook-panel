"""Erinnerungen nach Zeitplan: für mehrere Pflanzen, mit erstem Termin und Winterpause."""

from __future__ import annotations

from datetime import date, datetime, timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.open_plantbook_panel.const import DOMAIN
from custom_components.open_plantbook_panel.settings import TASK, TASKS_MAX, Conflict, TooMany, Unknown
from custom_components.open_plantbook_panel.state import TASK as STATE, parse
from custom_components.open_plantbook_panel.tracker import next_at

from .common import Garden

ID = "a" * 32
FEED = TASK({"id": ID, "kind": "feed", "every": 30})


def day(garden: Garden, key: str) -> date:
    return dt_util.as_local(parse(garden.manager.tracker.tasks(key)[0]["next"])).date()


def today(days: int = 0) -> date:
    return dt_util.now().date() + timedelta(days=days)


async def test_one_task_for_several_plants(garden: Garden) -> None:
    """Der Abstand gilt gemeinsam, "Erledigt" zählt je Pflanze."""
    tracker, settings = garden.manager.tracker, garden.manager.settings
    one, two, three = [await garden.plant(name) for name in ("Monstera", "Efeu", "Farn")]
    await tracker.async_save_task(FEED, [one, two], today())
    assert settings.shared(ID) == (FEED, {one, two}) and settings.plants[three]["tasks"] == []
    assert [tracker.tasks(key)[0]["due"] for key in (one, two)] == [True, True]

    tracker.async_done(one, "feed")
    assert [day(garden, key) for key in (one, two)] == [today(30), today()]
    # Anderer Abstand, andere Pflanzen: wer sie schon hat, behält seinen Stand
    later = {**FEED, "every": 14}
    await tracker.async_save_task(later, [one, three], today(5), base=(FEED, {one, two}))
    assert settings.shared(ID) == (later, {one, three}) and tracker.tasks(two) == []
    assert (day(garden, one), day(garden, three)) == (today(14), today(5))
    # Ohne Pflanzen ist sie entfernt
    await tracker.async_save_task(later, [])
    assert settings.shared(ID) == (None, set()) and garden.manager.states.of(one)["tasks"] == {}


async def test_the_first_date_counts_until_it_is_done(garden: Garden) -> None:
    tracker = garden.manager.tracker
    key = await garden.plant()
    await tracker.async_save_task(FEED, [key], today(7))
    assert day(garden, key) == today(7) and not tracker.tasks(key)[0]["due"]
    # Ein anderer Abstand rührt den gewählten Termin nicht an, auch nicht nach einem Neustart
    await tracker.async_save_task({**FEED, "every": 3}, [key], today(1))
    await garden.restart()
    tracker = garden.manager.tracker
    assert day(garden, key) == today(7)
    await tracker.async_save_task({**FEED, "every": 3}, [key], today(1), move=True)
    assert day(garden, key) == today(1)
    await garden.wait(step=timedelta(hours=1), days=1)
    assert tracker.tasks(key)[0]["due"]

    tracker.async_done(key, "feed")
    assert day(garden, key) == today(3) and tracker.tasks(key)[0]["start"] is None
    # Zurückgenommen gilt wieder der gewählte Termin
    assert tracker.async_undo(key, garden.manager.log.entries(key)[-1]["id"])
    assert day(garden, key) == today() and tracker.tasks(key)[0]["due"]


async def test_a_new_task_is_never_due_before_its_first_date(garden: Garden) -> None:
    """Zuletzt vor langem gedüngt: Beim Speichern darf sie keinen Augenblick lang fällig sein, sonst ginge eine Mitteilung hinaus."""
    manager = garden.manager
    key = await garden.plant()
    manager.tracker.async_done(key, "feed", at=dt_util.utcnow() - timedelta(days=90))
    seen = []
    judged = manager.tracker.on_judged
    manager.tracker.on_judged = lambda plant, now: (seen.append([task["due"] for task in manager.tracker.tasks(plant)]), judged(plant, now))
    await manager.tracker.async_save_task(FEED, [key], today(7))
    assert seen and [True] not in seen and day(garden, key) == today(7)


@pytest.mark.parametrize(
    ("last", "start", "now", "expected"),
    [
        ("2026-09-20", None, "2026-10-01", "2026-10-20"),  # noch im Herbst
        ("2026-10-10", None, "2026-10-20", "2027-03-01"),  # fiele in den November
        ("2026-09-20", None, "2026-11-01", "2027-03-01"),  # im Oktober fällig und offen geblieben: pausiert
        ("2026-09-20", None, "2027-01-15", "2027-03-01"),
        ("2026-09-20", None, "2027-03-02", "2027-03-01"),  # danach fällig seit dem Ende der Pause, nicht seit Oktober
        ("2027-02-10", None, "2027-02-20", "2027-03-12"),  # im Winter erledigt: der Abstand zählt
        ("2026-12-01", "2027-01-05", "2026-12-01", "2027-03-01"),
        ("2026-12-01", "2027-04-05", "2026-12-01", "2027-04-05"),
        ("2028-02-20", None, "2028-02-29", "2028-03-21"),
    ],
)
def test_winter_break(last: str, start: str | None, now: str, expected: str) -> None:
    def at(value: str) -> datetime:
        return dt_util.as_utc(dt_util.start_of_local_day(date.fromisoformat(value)))

    item = STATE({"last": at(last).isoformat(), "next": start and at(start).isoformat()})
    assert next_at(item, TASK({"kind": "feed", "every": 30, "pause": True}), at(now)) == at(expected)
    # Ohne Pause zählt nur der Termin oder der Abstand
    assert next_at(item, TASK({"kind": "feed", "every": 30}), at(now)) == (at(start) if start else at(str(date.fromisoformat(last) + timedelta(days=30))))


async def test_what_cannot_be_saved_changes_nothing(garden: Garden) -> None:
    tracker, settings = garden.manager.tracker, garden.manager.settings
    key = await garden.plant()
    full = await garden.plant("Voll", tasks=[{"kind": "own", "every": 5} for _ in range(TASKS_MAX)])
    before = settings.plants
    with pytest.raises(TooMany):
        await tracker.async_save_task(FEED, [key, full])
    with pytest.raises(Unknown):
        await tracker.async_save_task(FEED, [key, "0" * 32])
    with pytest.raises(Conflict):
        await tracker.async_save_task(FEED, [key], today(3), base=(FEED, {key}))
    assert settings.plants is before and tracker._starts == {}
    # Nachher gilt nichts vom gescheiterten Versuch
    await tracker.async_save_task(FEED, [key])
    assert day(garden, key) == today(30)


async def test_the_panel_saves_a_task(hass: HomeAssistant, garden: Garden, hass_ws_client) -> None:
    one, two = await garden.plant(), await garden.plant("Efeu")
    client = await hass_ws_client(hass)

    async def save(**values) -> dict:
        await client.send_json_auto_id({"type": f"{DOMAIN}/save_task", "task": {"id": ID, "kind": "feed", "every": 30, "pause": False}, "plant_ids": [one, two], **values})
        return await client.receive_json()

    assert (await save(start=today(3).isoformat()))["success"]
    assert [day(garden, key) for key in (one, two)] == [today(3)] * 2
    # Am Ort des Browsers kann noch gestern sein: dann gilt heute
    assert (await save(start=today(-1).isoformat(), move=True, base={"task": FEED, "plant_ids": [two, one]}))["success"]
    assert day(garden, one) == today()
    for wrong in (today(-2).isoformat(), today(1200).isoformat(), "morgen", 5):
        assert (await save(start=wrong))["error"]["code"] == "invalid_format"
    assert (await save(base={"task": {**FEED, "every": 7}, "plant_ids": [one, two]}))["error"]["code"] == "conflict"
    await garden.change(two, tasks=[{"kind": "own", "every": 5} for _ in range(TASKS_MAX)])
    assert (await save())["error"]["code"] == "too_many_tasks"


async def test_each_own_task_can_be_undone(garden: Garden) -> None:
    """Zwei eigene Aufgaben: Wer beide abhakt, kann auch die erste zurücknehmen. Von derselben nur die letzte Erledigung."""
    tracker, log = garden.manager.tracker, garden.manager.log
    tasks = [TASK({"id": one * 32, "kind": "own", "name": name, "every": 7}) for one, name in (("a", "Blätter abwischen"), ("b", "Topf drehen"))]
    key = await garden.plant(tasks=tasks)
    begin = [task["last"] for task in tracker.tasks(key)]
    first = tracker.async_done(key, "own", task_id="a" * 32)
    second = tracker.async_done(key, "own", task_id="b" * 32)
    await garden.wait(hours=1)
    third = tracker.async_done(key, "own", task_id="b" * 32)
    assert [item["id"] for item in log.entries(key)] == [first, second, third]
    assert tracker.undoable(key) == {first, third}
    assert not tracker.async_undo(key, second)
    assert all(tracker.async_undo(key, entry) for entry in (first, third, second))
    assert [task["last"] for task in tracker.tasks(key)] == begin


async def test_watered_twice_within_a_minute_has_one_entry(garden: Garden) -> None:
    key = await garden.plant()
    assert garden.manager.tracker.async_done(key, "water")
    # Nichts eingetragen, also auch nichts, was dieser Tipp zurücknehmen dürfte
    assert garden.manager.tracker.async_done(key, "water") is None
