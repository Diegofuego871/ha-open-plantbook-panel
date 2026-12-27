"""Eine Pflanze über Tage: Probleme, Ausfall, Giessen, Neustart."""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import MockConfigEntry

from custom_components.open_plantbook_panel import log
from custom_components.open_plantbook_panel.const import STORE_STATE
from custom_components.open_plantbook_panel.state import STATE, TASK, parse

from .common import Garden

STATUS, REASON = "sensor.plant_monstera_status", "sensor.plant_monstera_reason"


async def monstera(garden: Garden, moisture: float = 40, **options) -> tuple[str, str]:
    sensor = await garden.sense("moisture", moisture)
    key = await garden.plant(sensors={"moisture": sensor}, limits={"moisture": [20, 60]}, **options)
    return key, sensor


async def test_dry_and_good_again(garden: Garden) -> None:
    key, _ = await monstera(garden)
    assert garden.state(STATUS) == "ok" and garden.state(REASON) == "none"
    await garden.sense("moisture", 19)
    assert garden.state(STATUS) == "problem" and garden.state(REASON) == "moisture_low"
    assert garden.state("binary_sensor.plant_monstera_problem") == "on"
    # Innerhalb der Hysterese bleibt es dabei
    await garden.sense("moisture", 21)
    assert garden.state(STATUS) == "problem"
    await garden.sense("moisture", 22)
    assert garden.state(STATUS) == "ok"
    assert garden.log(key) == ["start:moisture_low", "end:moisture_low"]


async def test_a_lost_sensor_is_neither_good_nor_dry(garden: Garden) -> None:
    key, sensor = await monstera(garden, 15)
    assert garden.state(STATUS) == "problem"
    since = garden.manager.states.of(key)["conditions"]["moisture_low"]["since"]
    garden.hass.states.async_set(sensor, "unavailable")
    # Kurze Aussetzer werden überbrückt
    await garden.wait(minutes=9)
    assert garden.state(STATUS) == "problem"
    await garden.wait(minutes=2)
    assert garden.state(STATUS) == "no_data" and garden.state(REASON) == "no_data"
    assert garden.state("binary_sensor.plant_monstera_problem") == "unknown"
    assert garden.manager.tracker.problems(key) == []
    # Wieder da und immer noch trocken: das alte Problem läuft weiter
    await garden.sense("moisture", 15)
    assert garden.state(STATUS) == "problem"
    assert garden.manager.states.of(key)["conditions"]["moisture_low"]["since"] == since


@pytest.mark.parametrize("value", ["abc", "nan", "inf", "-5", "101", "unknown", ""])
async def test_impossible_values_count_as_missing(garden: Garden, value: str) -> None:
    await monstera(garden)
    await garden.sense("moisture", value)
    await garden.wait(minutes=11)
    assert garden.state(STATUS) == "no_data"


async def test_a_silent_sensor_is_lost_even_if_it_shows_a_value(garden: Garden) -> None:
    key, _ = await monstera(garden)
    await garden.wait(hours=23, step=timedelta(minutes=30))
    assert garden.state(STATUS) == "ok"
    await garden.wait(hours=2, step=timedelta(minutes=30))
    assert garden.state(STATUS) == "no_data"
    # Ausgefallen ist er seit seiner letzten Meldung, nicht erst seit der Entdeckung
    assert dt_util.utcnow() - parse(garden.manager.states.of(key)["conditions"]["lost"]["since"]) == timedelta(hours=25)


async def test_the_same_value_reported_again_is_no_silence(garden: Garden) -> None:
    _, sensor = await monstera(garden)
    await garden.wait(hours=30, step=timedelta(hours=1), alive=(sensor,))
    assert garden.state(STATUS) == "ok"


async def test_any_value_of_the_same_device_proves_life(garden: Garden) -> None:
    """Manche Integrationen schreiben einen unveränderten Wert nicht neu."""
    source = MockConfigEntry(domain="test")
    source.add_to_hass(garden.hass)
    device = dr.async_get(garden.hass).async_get_or_create(config_entry_id=source.entry_id, identifiers={("test", "topf")})
    for name in ("moisture", "signal"):
        er.async_get(garden.hass).async_get_or_create("sensor", "test", name, suggested_object_id=f"topf_{name}", config_entry=source, device_id=device.id)
    await monstera(garden)
    garden.hass.states.async_set("sensor.topf_signal", "-70")
    await garden.wait(hours=30, step=timedelta(hours=1), alive=("sensor.topf_signal",))
    assert garden.state(STATUS) == "ok"


async def test_a_dead_sensor_stays_dead_after_a_restart(garden: Garden) -> None:
    """Viele Integrationen stellen beim Start den alten Wert wieder her."""
    _, sensor = await monstera(garden)
    garden.hass.states.async_set(sensor, "unavailable")
    await garden.wait(minutes=15)
    assert garden.state(STATUS) == "no_data"
    await garden.sense("moisture", "unknown")
    await garden.wait(minutes=1)
    assert await garden.hass.config_entries.async_unload(garden.entry.entry_id)
    await garden.sense("moisture", 40)
    assert await garden.hass.config_entries.async_setup(garden.entry.entry_id)
    await garden.hass.async_block_till_done()
    assert garden.state(STATUS) == "no_data"
    await garden.wait(minutes=5, alive=(sensor,))
    assert garden.state(STATUS) == "ok"


async def test_a_restart_with_missing_sensors_does_not_flicker(garden: Garden) -> None:
    _, sensor = await monstera(garden, 15)
    assert await garden.hass.config_entries.async_unload(garden.entry.entry_id)
    garden.hass.states.async_remove(sensor)
    assert await garden.hass.config_entries.async_setup(garden.entry.entry_id)
    await garden.hass.async_block_till_done()
    assert garden.state(STATUS) == "problem"


async def test_a_new_plant_without_a_value_is_unknown(garden: Garden) -> None:
    await garden.plant(sensors={"moisture": "sensor.fehlt"})
    assert garden.state(STATUS) == "unknown"
    await garden.wait(minutes=11)
    assert garden.state(STATUS) == "no_data"


async def test_only_chosen_sides_are_problems(garden: Garden) -> None:
    key, _ = await monstera(garden, 70)
    assert garden.state(REASON) == "moisture_high"
    rules = garden.manager.settings.house["defaults"]["rules"]
    await garden.change(key, own={"rules": {**rules, "moisture": {"low": True, "high": False, "hours": 2}}})
    assert garden.state(STATUS) == "ok"
    # Auf der Kachel bleibt der Wert trotzdem gefärbt
    assert garden.manager.view(key)["readings"]["moisture"]["is"] == "high"


async def test_conductivity_counts_only_in_wet_soil(garden: Garden) -> None:
    moisture, conductivity = await garden.sense("moisture", 25), await garden.sense("conductivity", 100)
    key = await garden.plant(sensors={"moisture": moisture, "conductivity": conductivity}, limits={"moisture": [20, 60], "conductivity": [350, 2000]})
    assert garden.state(STATUS) == "ok"
    assert garden.manager.view(key)["readings"]["conductivity"]["is"] == "idle"
    await garden.sense("moisture", 32)
    assert garden.state(REASON) == "conductivity_low"


async def test_units_are_converted(garden: Garden) -> None:
    garden.hass.states.async_set("sensor.ec", "1.2", {"unit_of_measurement": "mS/cm"})
    garden.hass.states.async_set("sensor.f", "68", {"unit_of_measurement": "°F"})
    key = await garden.plant(sensors={"conductivity": "sensor.ec", "temperature": "sensor.f"})
    readings = garden.manager.view(key)["readings"]
    assert readings["conductivity"]["value"] == 1200 and readings["temperature"]["value"] == 20


async def test_watering_is_recognised(garden: Garden) -> None:
    task = {"id": "a" * 32, "kind": "water", "every": 7}
    key, _ = await monstera(garden, 14, tasks=[task])
    await garden.wait(hours=1)
    await garden.sense("moisture", 35)
    await garden.wait(minutes=1)
    await garden.sense("moisture", 46)
    # Zwei hohe Werte genügen nicht, der dritte bestätigt es. Er darf gleich gross sein
    assert garden.state(STATUS) == "ok" and garden.manager.states.of(key)["watered"] is None
    await garden.wait(minutes=12, step=timedelta(minutes=6), alive=("sensor.topf_moisture",))
    assert garden.log(key) == ["start:moisture_low", "end:moisture_low", "watered:sensor"]
    entry = garden.manager.log.entries(key)[-1]
    assert (entry["data"]["from"], entry["data"]["to"], entry["data"]["count"]) == (14, 46, 4)
    assert garden.manager.states.of(key)["watered"] == dt_util.utcnow().isoformat()
    # Die Frist im Zeitplan beginnt neu
    assert garden.manager.tracker.tasks(key)[0]["last"] == dt_util.utcnow().isoformat()


async def test_no_detection_when_switched_off(garden: Garden) -> None:
    key, _ = await monstera(garden, 30, detect=False)
    await garden.sense("moisture", 50)
    await garden.wait(hours=3, alive=("sensor.topf_moisture",))
    assert garden.manager.states.of(key)["watered"] is None


async def test_the_check_survives_a_restart(garden: Garden) -> None:
    key, _ = await monstera(garden, 25)
    await garden.wait(hours=1)
    await garden.sense("moisture", 45)
    await garden.restart()
    await garden.wait(minutes=12, step=timedelta(minutes=6), alive=("sensor.topf_moisture",))
    assert garden.log(key) == ["watered:sensor"]


@pytest.mark.parametrize("reload", [False, True])
async def test_another_soil_sensor_is_no_watering(garden: Garden, hass_storage, reload: bool) -> None:
    """Der neue Sensor zeigt mehr als der alte: Der Unterschied zwischen zweien ist kein Giessen, auch nicht über einen Neustart hinweg."""
    key, _ = await monstera(garden, 14)
    await garden.wait(minutes=5)
    other = await garden.sense("moisture", 45, "neu")
    await garden.change(key, sensors={"moisture": other})
    # Auch nach einem Absturz gilt der alte Verlauf nicht mehr: er ist gleich auf der Platte ersetzt
    await garden.wait(seconds=2)
    assert [value for _, value in hass_storage[STORE_STATE]["data"]["plants"][key]["soak"]["samples"]] == [45]
    if reload:
        await garden.restart()
    await garden.wait(minutes=30, step=timedelta(minutes=5), alive=(other,))
    assert garden.manager.states.of(key)["watered"] is None and garden.log(key) == ["start:moisture_low", "end:moisture_low"]
    # Giessen danach zählt wieder
    await garden.sense("moisture", 58, "neu")
    await garden.wait(minutes=12, step=timedelta(minutes=6), alive=(other,))
    assert garden.log(key)[-1] == "watered:sensor"


async def test_the_check_goes_on_when_the_sensor_is_renamed(garden: Garden) -> None:
    registry = er.async_get(garden.hass)
    registry.async_get_or_create("sensor", "test", "m", suggested_object_id="topf_moisture")
    key, _ = await monstera(garden, 25)
    await garden.wait(hours=1)
    await garden.sense("moisture", 45)
    registry.async_update_entity("sensor.topf_moisture", new_entity_id="sensor.neu_moisture")
    await garden.sense("moisture", 45, "neu")
    assert garden.manager.settings.plants[key]["sensors"] == {"moisture": "sensor.neu_moisture"}
    await garden.wait(minutes=12, step=timedelta(minutes=6), alive=("sensor.neu_moisture",))
    assert garden.log(key) == ["watered:sensor"]
    # Danach wieder ein anderer Sensor unter dem alten Namen: das ist keine Umbenennung mehr
    await garden.wait(hours=7, step=timedelta(minutes=30), alive=("sensor.neu_moisture",))
    await garden.change(key, sensors={"moisture": await garden.sense("moisture", 59)})
    await garden.wait(minutes=30, step=timedelta(minutes=5), alive=("sensor.topf_moisture",))
    assert garden.log(key) == ["watered:sensor"]


async def test_a_wrong_detection_can_be_undone(garden: Garden) -> None:
    key, _ = await monstera(garden, 30, tasks=[{"id": "a" * 32, "kind": "water", "every": 7}])
    garden.manager.tracker.async_done(key, "water")
    first = garden.manager.states.of(key)["watered"]
    await garden.wait(hours=7)
    await garden.sense("moisture", 45)
    await garden.wait(minutes=12, step=timedelta(minutes=6), alive=("sensor.topf_moisture",))
    old, new = (item["id"] for item in garden.manager.log.entries(key))
    assert garden.manager.states.of(key)["watered"] != first
    # Nur das letzte, sonst stimmten die Zeiten nicht mehr
    assert not garden.manager.tracker.async_undo(key, old)
    assert garden.manager.tracker.async_undo(key, new)
    assert garden.manager.states.of(key)["watered"] == first
    assert garden.manager.tracker.tasks(key)[0]["last"] == first


async def test_pressing_watered_hides_the_problem_until_the_sensor_had_time(garden: Garden) -> None:
    key, sensor = await monstera(garden, 14)
    await garden.hass.services.async_call("button", "press", {"entity_id": "button.plant_monstera_watered"}, blocking=True)
    await garden.hass.async_block_till_done()
    assert garden.state(STATUS) == "ok"
    await garden.wait(hours=11, step=timedelta(minutes=30), alive=(sensor,))
    assert garden.state(STATUS) == "ok"
    await garden.wait(hours=2, step=timedelta(minutes=30), alive=(sensor,))
    # Immer noch trocken: beginnt von vorn
    assert garden.state(STATUS) == "problem"
    assert dt_util.utcnow() - parse(garden.manager.states.of(key)["conditions"]["moisture_low"]["since"]) <= timedelta(hours=1)


async def test_watered_twice_within_a_minute_counts_once(garden: Garden, ask) -> None:
    """Knopf-Entität, Panel und nochmals: der erste Eintrag gilt, und niemand bekommt einen Fehler."""
    key, _ = await monstera(garden, 14, tasks=[{"id": "a" * 32, "kind": "water", "every": 7}])
    press = lambda: garden.hass.services.async_call("button", "press", {"entity_id": "button.plant_monstera_watered"}, blocking=True)  # noqa: E731
    await press()
    first = garden.manager.states.of(key)["watered"]
    await garden.wait(seconds=30)
    assert await ask("done", plant_id=key, kind="water") == {"entry_id": None, "at": None}
    await garden.wait(seconds=28)
    await press()
    assert garden.log(key) == ["start:moisture_low", "watered:entity"]
    assert garden.manager.states.of(key)["watered"] == first == garden.manager.tracker.tasks(key)[0]["last"]
    # Eine Minute nach dem ersten Eintrag zählt es wieder, auch wenn dazwischen weiter gedrückt wurde
    await garden.wait(seconds=2)
    await press()
    assert garden.log(key)[1:] == ["watered:entity"] * 2 and garden.manager.states.of(key)["watered"] != first


async def test_nobody_pushes_the_log_out_with_watered(garden: Garden) -> None:
    key = await garden.plant()
    garden.manager.tracker.async_done(key, "feed")
    for _ in range(1100):
        garden.manager.tracker.async_done(key, "water")
    assert garden.log(key) == ["fertilized:panel", "watered:panel"]


async def test_watered_undone_and_watered_again_at_once(garden: Garden) -> None:
    key, _ = await monstera(garden, 14)
    tracker = garden.manager.tracker
    tracker.async_done(key, "water")
    assert tracker.async_undo(key, garden.manager.log.entries(key)[-1]["id"])
    assert garden.state(STATUS) == "problem" and garden.manager.states.of(key)["watered"] is None
    garden.freezer.tick(5)
    tracker.async_done(key, "water")
    await garden.hass.async_block_till_done()
    assert garden.state(STATUS) == "ok" and parse(garden.manager.states.of(key)["watered"]) == dt_util.utcnow()


async def test_an_added_date_and_watered_now_are_two_things(garden: Garden) -> None:
    key, _ = await monstera(garden, 14)
    tracker, now = garden.manager.tracker, dt_util.utcnow()
    for at in (now - timedelta(seconds=40), now - timedelta(seconds=20), None):
        tracker.async_done(key, "water", at=at)
    tracker.async_done(key, "water", at=now - timedelta(seconds=10))
    assert len([item for item in garden.log(key) if item == "watered:panel"]) == 4
    assert parse(garden.manager.states.of(key)["watered"]) == now and garden.manager.states.of(key)["conditions"]["moisture_low"]["acked"]


async def test_a_repeated_watered_still_does_what_is_left(garden: Garden) -> None:
    """Zwei Aufgaben zum Giessen, einzeln abgehakt; ein Problem und "Später erinnern", die erst danach kamen: nichts davon bleibt liegen."""
    first, second = [{"id": letter * 32, "kind": "water", "every": every} for letter, every in (("a", 7), ("b", 9))]
    key, _ = await monstera(garden, 40, tasks=[first, second])
    tracker, state = garden.manager.tracker, garden.manager.states.of(key)
    await garden.wait(hours=1)
    for task in (first, second, first):
        garden.freezer.tick(5)
        tracker.async_done(key, "water", task_id=task["id"])
    assert len(garden.log(key)) == 2
    assert {task["id"]: dt_util.utcnow() - parse(task["last"]) for task in tracker.tasks(key)} == {first["id"]: timedelta(seconds=10), second["id"]: timedelta(seconds=5)}
    await garden.sense("moisture", 12)
    state["snoozed"] = (dt_util.utcnow() + timedelta(hours=3)).isoformat()
    assert garden.state(STATUS) == "problem"
    tracker.async_done(key, "water")
    await garden.hass.async_block_till_done()
    assert garden.state(STATUS) == "ok" and state["snoozed"] is None
    assert garden.log(key) == ["watered:panel", "watered:panel", "start:moisture_low"]


async def test_a_problem_ends_when_its_sensor_is_removed(garden: Garden) -> None:
    """Sonst bliebe im Protokoll ein Beginn ohne Ende. Einen Wert gibt es dazu nicht."""
    key, sensor = await monstera(garden, 14, battery=[await garden.sense("battery", 9)])
    air = await garden.sense("temperature", 20)
    assert garden.log(key) == ["start:moisture_low", "start:battery"]
    await garden.change(key, sensors={"temperature": air}, battery=[])
    await garden.wait(minutes=5)
    assert garden.log(key)[2:] == ["end:moisture_low", "end:battery"] and garden.state(STATUS) == "ok"
    assert [entry["data"] for entry in garden.manager.log.entries(key)[2:]] == [{"reason": "moisture_low"}, {"reason": "battery"}]
    # Ein anderer Sensor statt keinem: das Problem läuft weiter, wenn auch der neue es zeigt
    await garden.change(key, sensors={"moisture": sensor})
    await garden.change(key, sensors={"moisture": await garden.sense("moisture", 13, "neu")})
    assert garden.log(key)[4:] == ["start:moisture_low"]


async def test_a_silent_end_for_what_was_never_logged(garden: Garden) -> None:
    """Was abgeschaltet ist, steht nicht im Protokoll: weder sein Beginn noch sein Ende."""
    key, _ = await monstera(garden, 14, own={"rules": {"moisture": {"low": False, "high": False}}})
    await garden.change(key, sensors={})
    assert garden.log(key) == []


async def test_battery(garden: Garden) -> None:
    key = await garden.plant(battery=[await garden.sense("battery", 80), await garden.sense("battery", 14, "klima")])
    assert garden.manager.view(key)["weak"] is True
    assert garden.state(STATUS) == "ok" and garden.hass.states.get(REASON).attributes["battery_low"] is True
    await garden.sense("battery", 20, "klima")
    assert garden.manager.view(key)["weak"] is True, "erst 10 Punkte darüber gilt er als ersetzt"
    await garden.sense("battery", "unavailable", "klima")
    await garden.sense("battery", "unavailable")
    assert garden.manager.view(key)["weak"] is True, "unbekannt ist nicht voll"
    await garden.sense("battery", 80)
    await garden.sense("battery", 100, "klima")
    assert garden.manager.view(key)["weak"] is False


async def test_a_schedule_without_sensors(garden: Garden) -> None:
    key = await garden.plant("Efeu", tasks=[{"id": "a" * 32, "kind": "water", "every": 2}, {"id": "b" * 32, "kind": "own", "every": 5, "name": "Drehen"}])
    assert garden.state("sensor.plant_efeu_status") == "ok"
    # Fällig ab dem Beginn des Tages in der Schweiz, nicht erst um 12:00
    assert garden.state("sensor.plant_efeu_next_care") == "2026-06-11T22:00:00+00:00"
    assert garden.state("binary_sensor.plant_efeu_care_due") == "off"
    await garden.wait(hours=36, step=timedelta(hours=1))
    assert garden.state("binary_sensor.plant_efeu_care_due") == "on"
    assert garden.state("sensor.plants_care_due") == "1"
    garden.manager.tracker.async_done(key, "water")
    await garden.hass.async_block_till_done()
    assert garden.state("binary_sensor.plant_efeu_care_due") == "off"


async def test_an_earlier_date_does_not_touch_a_problem(garden: Garden) -> None:
    key, _ = await monstera(garden, 14)
    garden.manager.tracker.async_done(key, "water", at=dt_util.utcnow() - timedelta(days=3))
    await garden.hass.async_block_till_done()
    assert garden.state(STATUS) == "problem"
    assert garden.state("sensor.plant_monstera_last_watered") == "2026-06-07T10:00:00+00:00"


async def test_an_older_date_does_not_replace_a_newer_one(garden: Garden) -> None:
    key, _ = await monstera(garden, 14, tasks=[{"id": "a" * 32, "kind": "water", "every": 7}])
    now = dt_util.utcnow()
    garden.manager.tracker.async_done(key, "water")
    garden.manager.tracker.async_done(key, "water", at=now - timedelta(days=5))
    assert parse(garden.manager.states.of(key)["watered"]) == now and parse(garden.manager.tracker.tasks(key)[0]["last"]) == now
    # Zurücknehmen des alten Eintrags lässt alles, wie es ist: auch das Problem bleibt erledigt
    assert garden.manager.states.of(key)["conditions"]["moisture_low"]["acked"]
    assert garden.manager.tracker.async_undo(key, garden.manager.log.entries(key)[-1]["id"])
    assert parse(garden.manager.states.of(key)["watered"]) == now and garden.manager.states.of(key)["conditions"]["moisture_low"]["acked"]


OTHER = [{"id": "c" * 32, "kind": kind, "every": 30, "name": name} for kind, name in (("own", "Drehen"), ("repot", ""), ("cut", ""))]


def ago(**span: float) -> datetime:
    return dt_util.utcnow() - timedelta(**span)


@pytest.mark.parametrize("task", OTHER, ids=lambda task: task["kind"])
async def test_an_older_date_never_moves_a_task_back(garden: Garden, task: dict) -> None:
    """Umtopfen, Schneiden und eigene Aufgaben wie Giessen: Älteres als die letzte Erledigung steht nur im Protokoll."""
    key = await garden.plant("Efeu", tasks=[task])
    tracker, begin = garden.manager.tracker, dt_util.utcnow()

    def last() -> datetime:
        return parse(tracker.tasks(key)[0]["last"])

    def done(at: datetime | None = None) -> None:
        tracker.async_done(key, task["kind"], task_id=task["id"], at=at)

    def undo() -> None:
        assert tracker.async_undo(key, garden.manager.log.entries(key)[-1]["id"])

    # Noch nie erledigt: der Startpunkt ist nur der Tag des Anlegens, davor darf etwas nachgetragen werden
    await garden.wait(hours=1)
    done(old := ago(days=20))
    assert last() == old
    done(ago(days=40))
    assert last() == old and len(garden.log(key)) == 2
    done(newer := ago(days=10))
    assert last() == newer
    done()
    now = dt_util.utcnow()
    done(ago(days=5))
    assert last() == now
    await garden.restart()
    tracker = garden.manager.tracker
    done(ago(days=4))
    assert last() == now and len(garden.log(key)) == 6
    # Zurücknehmen, das Letzte zuerst: Was nur im Protokoll stand, ändert auch dabei nichts
    for expected in (now, now, newer, old, old, begin):
        undo()
        assert last() == expected
    # Alles zurückgenommen: wieder ein blosser Startpunkt
    done(old)
    assert last() == old


async def test_two_own_tasks_do_not_mix(garden: Garden) -> None:
    first, second = [{"id": letter * 32, "kind": "own", "every": 30, "name": "Drehen"} for letter in "cd"]
    key = await garden.plant("Efeu", tasks=[first, second])
    garden.manager.tracker.async_done(key, "own", task_id=first["id"])
    garden.manager.tracker.async_done(key, "own", task_id=second["id"], at=ago(days=9))
    assert {task["id"]: parse(task["last"]) for task in garden.manager.tracker.tasks(key)} == {first["id"]: dt_util.utcnow(), second["id"]: ago(days=9)}


@pytest.mark.parametrize("why", ["age", "size"])
async def test_a_date_counts_as_done_once_the_log_has_forgotten(garden: Garden, monkeypatch: pytest.MonkeyPatch, why: str) -> None:
    """Das Protokoll reicht nicht unbegrenzt zurück, Umtopfen liegt oft Jahre auseinander: im Zweifel bleibt der Zeitplan."""
    key = await garden.plant("Efeu", tasks=[OTHER[1]])
    garden.manager.tracker.async_done(key, "repot", task_id=OTHER[1]["id"])
    done = dt_util.utcnow()
    if why == "age":
        garden.freezer.tick(timedelta(days=370))
        garden.manager.log.async_prune()
    else:
        garden.freezer.tick(timedelta(days=1))
        monkeypatch.setattr(log, "LOG_MAX", 3)
        for _ in range(3):
            garden.manager.tracker.async_done(key, "feed")
    assert not [entry for entry in garden.manager.log.entries(key) if entry["kind"] == "done"]
    garden.manager.tracker.async_done(key, "repot", task_id=OTHER[1]["id"], at=done - timedelta(days=30))
    assert parse(garden.manager.tracker.tasks(key)[0]["last"]) == done
    garden.manager.tracker.async_done(key, "repot", task_id=OTHER[1]["id"], at=done + timedelta(hours=5))
    assert parse(garden.manager.tracker.tasks(key)[0]["last"]) == done + timedelta(hours=5)


async def test_a_log_from_before_is_understood(garden: Garden) -> None:
    """Bis 0.3.0 schob jedes Nachtragen "Zuletzt" zurück. Dieser Stand bleibt gültig, und Zurücknehmen stellt weiterhin her, was vorher galt."""
    key = await garden.plant("Efeu", tasks=[OTHER[1]])
    task, state, tracker = OTHER[1]["id"], garden.manager.states.of(key), garden.manager.tracker
    begin, now, old = state["tasks"][task]["last"], dt_util.utcnow(), ago(days=20)
    garden.manager.log.async_add(key, "done", how="panel", before={"tasks": {task: begin}}, task="repot", name="")
    garden.manager.log.async_add(key, "done", how="panel", before={"tasks": {task: now.isoformat()}}, task="repot", name="", earlier=old.isoformat())
    state["tasks"] = {task: TASK({"last": old.isoformat()})}
    tracker.async_done(key, "repot", task_id=task, at=ago(days=10))
    assert parse(tracker.tasks(key)[0]["last"]) == old
    for expected in (old, now):
        assert tracker.async_undo(key, garden.manager.log.entries(key)[-1]["id"])
        assert parse(tracker.tasks(key)[0]["last"]) == expected


async def test_everything_survives_a_restart(garden: Garden) -> None:
    key, _ = await monstera(garden, 14, tasks=[{"id": "a" * 32, "kind": "feed", "every": 30}])
    garden.manager.tracker.async_done(key, "feed")
    await garden.wait(hours=1)
    before = garden.manager.states.of(key)
    log = garden.log(key)
    await garden.restart()
    assert garden.manager.states.of(key) == before
    assert garden.log(key) == log


async def test_a_renamed_sensor_is_followed(garden: Garden) -> None:
    registry = er.async_get(garden.hass)
    registry.async_get_or_create("sensor", "test", "m", suggested_object_id="topf_moisture")
    key, _ = await monstera(garden)
    registry.async_update_entity("sensor.topf_moisture", new_entity_id="sensor.neu")
    garden.hass.states.async_set("sensor.neu", "15", {"unit_of_measurement": "%"})
    await garden.hass.async_block_till_done()
    assert garden.manager.settings.plants[key]["sensors"] == {"moisture": "sensor.neu"}
    assert garden.state(STATUS) == "problem"


async def test_busy_sensors_do_not_hold_back_what_matters(garden: Garden, hass_storage) -> None:
    """Ein Topfsensor meldet beim Giessen mehrere Werte auf einmal: "Gegossen" steht trotzdem nach einer Sekunde auf der Platte."""
    key, _ = await monstera(garden)
    await garden.wait(minutes=5)
    garden.manager.tracker.async_done(key, "water")
    await garden.sense("moisture", 41)
    await garden.wait(seconds=2)
    saved = hass_storage[STORE_STATE]["data"]["plants"][key]
    assert saved["watered"] and saved["last"]["moisture"] == 41


async def test_readings_alone_are_written_together(garden: Garden, hass_storage) -> None:
    key, _ = await monstera(garden)
    await garden.wait(minutes=5)
    # Jeder weitere Messwert schiebt das Schreiben hinaus: das schont die Speicherkarte
    for value in (41, 42, 43):
        await garden.sense("moisture", value)
        await garden.wait(seconds=100)
    assert hass_storage[STORE_STATE]["data"]["plants"][key]["last"]["moisture"] == 40
    await garden.wait(seconds=30)
    assert hass_storage[STORE_STATE]["data"]["plants"][key]["last"]["moisture"] == 43


T = "2026-06-10T09:00:00+00:00"


@pytest.mark.parametrize("soak", [
    None, "x", {"samples": None}, {"samples": "x"}, {"samples": 3}, {"samples": {"a": 1}}, {"samples": [1]}, {"samples": [[T]]}, {"samples": [["x", 14]]}, {"samples": [["2026-06-10T09:00:00", 14]]},
    {"samples": [[T, "14"]]}, {"samples": [[T, None]]}, {"rise": "x"}, {"rise": {"at": T}}, {"rise": {"at": "x", "seen": T, "count": 1}}, {"rise": {"at": T, "seen": T, "count": "1"}},
])
def test_a_damaged_check_starts_anew_and_nothing_else_is_lost(soak) -> None:
    state = STATE({"watered": T, "soak": soak})
    assert state["soak"] == {} and state["watered"] == T


@pytest.mark.parametrize("soak", [
    {}, {"samples": [], "rise": None}, {"samples": [[T, 14], ["2026-06-10T09:30:00.123456+00:00", 45.5]], "rise": {"at": "2026-06-10T09:30:00.123456+00:00", "seen": T, "count": 2}},
])
def test_an_intact_check_stays_as_it_is(soak: dict) -> None:
    assert STATE({"soak": soak})["soak"] == soak


async def test_a_damaged_check_does_not_stop_the_start(garden: Garden, hass_storage) -> None:
    key, _ = await monstera(garden, 14)
    await garden.wait(hours=1)
    await garden.sense("moisture", 45)
    assert await garden.hass.config_entries.async_unload(garden.entry.entry_id)
    stored = hass_storage[STORE_STATE]["data"]["plants"][key]
    # Was diese Fassung selbst schreibt, mitten in einer Prüfung, geht unverändert durch
    assert stored["soak"]["samples"] and stored["soak"]["rise"] and STATE(stored)["soak"] == stored["soak"]
    stored["soak"]["samples"] = [["x", 14], ["y", 45]]
    assert await garden.hass.config_entries.async_setup(garden.entry.entry_id)
    assert garden.state(STATUS) == "ok"
