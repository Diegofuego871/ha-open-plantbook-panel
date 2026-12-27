"""Vergangenes Giessen aus den gespeicherten Messwerten und ihr Export. Alle Werte sind erfunden."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import json
import math

from homeassistant.components.recorder.models import StatisticMeanType
from homeassistant.components.recorder.statistics import async_import_statistics
from homeassistant.util import dt as dt_util
from pytest_homeassistant.components.recorder.common import async_wait_recording_done
import pytest

from custom_components.open_plantbook_panel.export import rises
from custom_components.open_plantbook_panel.past import replay, thin
from custom_components.open_plantbook_panel.state import parse
from custom_components.open_plantbook_panel.threshold import learn

from .common import Garden

START = datetime(2026, 6, 1, 8, tzinfo=UTC)
LIMITS = [20, 60]


def points(*pairs: tuple[float, float | None]) -> list[tuple[datetime, float | None]]:
    return [(START + timedelta(hours=hour), value) for hour, value in pairs]


def run(*pairs: tuple[float, float | None], until: float = 400, step: int = 10) -> list[dict]:
    return replay(points(*pairs), LIMITS, step, 3, START + timedelta(hours=until))


def test_a_rise_is_dated_to_its_beginning() -> None:
    (hit,) = run((0, 24), (3, 40), (3.2, 46), (3.5, 48), (9, 46))
    assert hit == {"at": (START + timedelta(hours=3)).isoformat(), "from": 24, "to": 48}


def test_several_waterings() -> None:
    assert len(run((0, 24), (1, 45), (50, 34), (100, 24), (110, 47), (150, 35), (200, 23), (210, 46))) == 3


def test_an_only_value_counts_after_two_hours() -> None:
    assert len(run((0, 24), (1, 45))) == 1
    assert run((0, 24), (1, 45), until=2) == []
    assert run((0, 24), (1, 45), (2, 24)) == []


def test_a_gap_is_no_watering() -> None:
    assert run((0, 24), (1, None), (5, 45), (6, 45)) == []
    # Ein kurzer Aussetzer stört die Prüfung nicht
    assert len(run((0, 24), (1, None), (1.1, 45), (1.4, 46), (1.7, 46))) == 1


def test_slow_changes_and_dips_are_no_watering() -> None:
    assert run(*[(hour * 3, 20 + hour * 3) for hour in range(12)]) == []
    assert run((0, 40), (1, 2), (1.5, 39), (1.8, 40), (2.1, 41), (2.5, 41)) == []


def test_a_sudden_jump_counts_only_in_single_values() -> None:
    """Ein Sprung, der wenige Punkte höher endet, ist in Stundenmitteln nicht von der Sonne auf dem Sensor zu unterscheiden."""
    jump = [(0, 25), (3, 38), (3.1, 31), (3.3, 30), (4, 30), (20, 27)]
    (hit,) = run(*jump)
    assert hit == {"at": (START + timedelta(hours=3)).isoformat(), "from": 25, "to": 30}
    assert replay(points(*jump), LIMITS, 10, 3, START + timedelta(hours=400), START + timedelta(hours=10)) == []


def test_one_value_per_minute() -> None:
    every = [(START + timedelta(seconds=10 * i), float(i)) for i in range(12)]
    assert [value for _, value in thin(every)] == [5, 11]
    assert [value for _, value in thin([every[0], (every[1][0], None), every[2]])] == [0, None, 2]


async def test_without_recorder_or_sensor_nothing_is_found(garden: Garden, ask) -> None:
    for key in (await garden.plant("Efeu"), await garden.plant(sensors={"moisture": await garden.sense("moisture", 30)})):
        assert await ask("find_waterings", plant_id=key) == {"found": [], "since": None, "points": 10, "auto": True, "learned": False}


@pytest.fixture
async def recorded(recorder_mock, garden: Garden) -> tuple[Garden, str, datetime]:
    """Eine neue Pflanze an einem Sensor, der schon länger misst: vor 40 Tagen nur noch Stundenwerte, dann eine Lücke, dann einzelne Werte."""
    hass, now = garden.hass, dt_util.utcnow()
    entity_id = await garden.sense("moisture", 24)
    old = (now - timedelta(days=40)).replace(minute=0, second=0, microsecond=0)
    async_import_statistics(
        hass,
        {"mean_type": StatisticMeanType.ARITHMETIC, "has_sum": False, "name": None, "source": "recorder", "statistic_id": entity_id, "unit_of_measurement": "%", "unit_class": None},
        [{"start": old + timedelta(hours=i), "mean": 25 if i < 10 else 48, "min": 20, "max": 50} for i in range(20)],
    )
    for value in (30, 44, 45, 46):
        await garden.wait(minutes=20)
        await garden.sense("moisture", value)
    await garden.wait(hours=3, step=timedelta(minutes=30))
    await async_wait_recording_done(hass)
    return garden, await garden.plant(sensors={"moisture": entity_id}, tasks=[{"id": "a" * 32, "kind": "water", "every": 7}]), old


async def test_find_and_add(recorded, ask) -> None:
    garden, key, old = recorded
    answer = await ask("find_waterings", plant_id=key)
    assert parse(answer["since"]) == old + timedelta(minutes=30)
    new, first = answer["found"]
    assert parse(first["at"]) == old + timedelta(hours=10, minutes=30) and (first["from"], first["to"]) == (25, 48)
    assert (new["from"], new["to"]) == (24, 45)
    # Zum Lernen reicht es noch nicht: dann zeigt die tiefste Schwelle lieber zu viel, denn ein Mensch wählt aus
    assert (answer["points"], answer["auto"], answer["learned"]) == (5, True, False)
    assert garden.log(key) == [], "Suchen trägt nichts ein"

    assert await ask("add_waterings", plant_id=key, items=[new, first]) == {"added": 2}
    assert garden.log(key) == ["watered:history"] * 2
    assert parse(garden.manager.states.of(key)["watered"]) == parse(new["at"]) == parse(garden.manager.tracker.tasks(key)[0]["last"])
    # Was im Protokoll steht, wird weder nochmals gefunden noch nochmals eingetragen
    assert (await ask("find_waterings", plant_id=key))["found"] == []
    assert await ask("add_waterings", plant_id=key, items=[new]) == {"added": 0}
    entry = (await ask("log", plant_id=key))["entries"][0]
    assert entry["data"]["how"] == "history" and entry["data"]["from"] == 25 and parse(entry["data"]["earlier"]) == parse(first["at"])


async def test_bad_items(garden: Garden, ask) -> None:
    key, at = await garden.plant(), dt_util.utcnow().isoformat()
    for items in ([], [{"at": "gestern", "from": 1, "to": 2}], [{"at": at, "from": -1, "to": 2}], [{"at": at, "from": 1, "to": 200}], [{"at": at}]):
        assert await ask("add_waterings", plant_id=key, items=items) == "invalid_format"


def test_rises_below_the_threshold_are_marked_as_unsure() -> None:
    """Gerade die knappen zeigen, ob die Schwelle stimmt. In Stundenmitteln sucht sie niemand: dort hebt schon die Sonne den Wert."""
    small = points((0, 34), (1, 34), (2, 40), (2.2, 41), (2.4, 41), (30, 36), (31, 52), (31.2, 53), (31.5, 53), (40, 50))
    plant = {"limits": {"moisture": LIMITS}, "detect_confirm": 3}
    now = START + timedelta(hours=60)
    found = rises([], small, plant, now, (10, 5))
    assert [(item["sure"], item["from"], item["to"]) for item in found] == [(True, 36, 53), (False, 34, 41)]
    assert found[1]["at"] == int((START + timedelta(hours=2)).timestamp())
    assert [item["sure"] for item in rises(small, [], plant, now, (10, 5))] == [True]


async def test_export(recorded, ask) -> None:
    garden, key, old = recorded
    hass, manager = garden.hass, garden.manager
    async_import_statistics(
        hass,
        {"mean_type": StatisticMeanType.ARITHMETIC, "has_sum": False, "name": None, "source": "recorder", "statistic_id": "sensor.geheim_temperature", "unit_of_measurement": "°F", "unit_class": "temperature"},
        [{"start": old, "mean": 68, "min": 60, "max": 70}],
    )
    await async_wait_recording_done(hass)
    user = await hass.auth.async_create_user("Geheime Person")
    own = {"id": "b" * 32, "kind": "own", "every": 9, "name": "Geheime Aufgabe"}
    repot = {"id": "c" * 32, "kind": "repot", "every": 90, "name": "Geheimer Topf"}
    await garden.change(
        key, name="Geheime Pflanze", species={"pid": "x", "latin": "Ficus lyrata", "common": "Geigenfeige"}, tasks=[own, repot],
        sensors={"moisture": "sensor.topf_moisture", "temperature": "sensor.geheim_temperature"}, own={"recipients": {"list": ["notify.mobile_app_geheim"]}},
    )
    new, first = (await ask("find_waterings", plant_id=key))["found"]
    await ask("add_waterings", plant_id=key, items=[first])
    manager.tracker.async_done(key, "own", task_id=own["id"], user=user.id)
    manager.tracker.async_done(key, "repot", task_id=repot["id"], user=user.id)
    manager.log.async_add(key, "sent", targets=["Geheimes Telefon"], reasons=["moisture_low"], user=user.id)

    answer = await ask("export", plant_id=key)
    assert set(answer) == {"species", "limits", "detect", "moisture", "single_from", "climate", "events", "rises"}
    assert answer["species"] == "Ficus lyrata" and answer["detect"] == {"on": True, "auto": True, "points": 10, "confirm": 3}
    # Zuerst Stundenmittel, dann einzelne Werte
    times = [at for at, _ in answer["moisture"]]
    assert times == sorted(times) and answer["moisture"][0] == [int((old + timedelta(minutes=30)).timestamp()), 25]
    assert [value for at, value in answer["moisture"] if at >= answer["single_from"]] == [24, 30, 44, 45, 46]
    assert answer["climate"] == {"temperature": [[int(old.timestamp()), 20]]}, "in Grad Celsius"
    assert [(event["kind"], event.get("how")) for event in answer["events"]] == [("watered", "history"), ("repotted", "panel")]
    assert answer["events"][0]["at"] == int(parse(first["at"]).timestamp())
    # Nur was ein Mensch eingetragen hat, gilt schon als bestätigt
    # Mit der tiefsten Schwelle beginnt dasselbe Giessen schon beim ersten, kleinen Schritt, 20 Minuten früher
    began = int((parse(new["at"]) + timedelta(minutes=20)).timestamp())
    assert [(item["at"], item["sure"], item["mark"]) for item in answer["rises"]] == [(began, True, None), (int(parse(first["at"]).timestamp()), True, "yes")]
    text = json.dumps(answer, ensure_ascii=False)
    assert not [word for word in ("eheim", "Geigenfeige", "sensor.", "notify.", key, user.id, own["id"]) if word in text]


async def test_export_detected_is_not_confirmed(recorded, ask) -> None:
    garden, key, _ = recorded
    (new, _) = (await ask("find_waterings", plant_id=key))["found"]
    garden.manager.log.async_add(key, "watered", how="sensor", earlier=new["at"])
    assert (await ask("export", plant_id=key))["rises"][0]["mark"] is None


async def test_export_without_recorder(garden: Garden, ask) -> None:
    key = await garden.plant("Efeu", sensors={"temperature": await garden.sense("temperature", 21)})
    answer = await ask("export", plant_id=key)
    assert (answer["species"], answer["moisture"], answer["single_from"], answer["climate"], answer["rises"]) == (None, [], None, {}, [])


# ----- Die Schwelle aus dem Verlauf -----


def pot(rise: float, *, sway: float = 0, days: int = 50, every: int = 9) -> list[tuple[datetime, float | None]]:
    """Trocknet gleichmässig, wird alle `every` Tage um `rise` Punkte feuchter und schwankt mit der Sonne um `sway` Punkte."""
    found, value = [], 50.0
    for i in range(days * 48):
        value -= rise / every / 48
        if i and i % (every * 48) == 0:
            value += rise
        found.append((START + timedelta(minutes=30 * i), round(value + sway / 2 * math.sin(2 * math.pi * i / 48))))
    return found


def learned(found: list[tuple[datetime, float | None]], watered: tuple[datetime, ...] = ()) -> dict:
    return learn(found, found[-1][0], watered)


def count(found: list[tuple[datetime, float | None]], step: int, small: int) -> int:
    return len(replay(found, [40, 80], step, 3, found[-1][0], found[0][0], small))


def test_small_and_large_rises_get_their_own_threshold() -> None:
    small, large = learned(pot(8)), learned(pot(28))
    assert small["points"] == 5 and small["count"] == 5 and small["wobble"] is None
    assert 10 < large["points"] <= 15 and large["from"] >= 26
    assert learned(pot(60))["points"] == 15, "auch hier gibt es einmal nur einen Schluck"


def test_the_sun_on_the_sensor_raises_the_threshold() -> None:
    found = pot(22, sway=14)
    answer = learned(found)
    assert answer["wobble"] >= 10 and answer["wobble"] < answer["small"] <= answer["points"] <= 20
    assert count(found, 10, 5) > 20, "mit dem allgemeinen Wert gälte die Sonne als Giessen"
    assert count(found, answer["points"], answer["small"]) == 5


def test_too_little_history_teaches_nothing() -> None:
    assert learned(pot(20, days=8)) == {"points": None, "small": 5, "count": 0, "from": None, "to": None, "wobble": None}
    assert learned(pot(20, days=15))["points"] is None, "ein einziges Giessen"


def test_a_failed_sensor_is_no_swing() -> None:
    """Fällt der Wert nach dem Giessen einmal auf null, war es trotzdem Wasser."""
    found = [(at, 0 if i % (9 * 48) == 40 else value) for i, (at, value) in enumerate(pot(20))]
    assert learned(found)["wobble"] is None and learned(found)["count"] == 5


def test_what_a_person_entered_is_water() -> None:
    """Läuft gleich alles wieder ab, sieht es aus wie eine Schwankung. Wer es eingetragen hat, weiss es besser."""
    found = [(START + timedelta(hours=i), 40 if i % 96 in (50, 51, 52, 53) else 30) for i in range(96 * 5)]
    assert learned(found)["count"] == 0 and learned(found)["wobble"] == 10
    answer = learned(found, tuple(START + timedelta(hours=96 * i + 50) for i in range(5)))
    assert answer["count"] == 5 and answer["wobble"] is None and answer["points"] == 5


async def test_the_plant_uses_what_was_learned(recorded, ask) -> None:
    garden, key, _ = recorded
    manager = garden.manager
    # Zweimal gegossen, um 23 und 22 Punkte, das zweite Mal erst vor drei Stunden: das zählt noch nicht
    answer = await ask("learn_threshold", entity_id="sensor.topf_moisture")
    assert answer["points"] is None and answer["usual"] == 10 and manager.tracker.threshold(manager.settings.plants[key]) == (10, 5)
    # Ein Mensch bestätigt beide
    await ask("add_waterings", plant_id=key, items=(await ask("find_waterings", plant_id=key))["found"])
    # und genau daraus lernt die Pflanze gleich danach von selbst
    await garden.hass.async_block_till_done(wait_background_tasks=True)
    answer = await ask("learn_threshold", entity_id="sensor.topf_moisture")
    assert (answer["points"], answer["count"], answer["from"], answer["to"]) == (11, 2, 22, 23)
    assert manager.tracker.threshold(manager.settings.plants[key]) == (11, 5)
    # Bekanntes kommt ohne neue Rechnung, "Jetzt neu lernen" rechnet
    garden.freezer.tick(60)
    assert (await ask("learn_threshold", entity_id="sensor.topf_moisture"))["at"] == answer["at"]
    assert (await ask("learn_threshold", entity_id="sensor.topf_moisture", again=True))["at"] > answer["at"]
    # Auch früheres Giessen zählt ab dem gelernten Wert, und die Antwort sagt es
    found = await ask("find_waterings", plant_id=key)
    assert (found["points"], found["auto"], found["learned"]) == (11, True, True)
    assert (await ask("export", plant_id=key))["detect"] == {"on": True, "auto": True, "points": 11, "confirm": 3}
    # Wer selbst einen Wert einstellt, hat das letzte Wort
    await garden.change(key, detect_auto=False, detect_points=20)
    assert manager.tracker.threshold(manager.settings.plants[key]) == (20, 5)
    found = await ask("find_waterings", plant_id=key)
    assert (found["points"], found["auto"], found["learned"]) == (20, False, False)


async def test_a_new_plant_learns_before_it_looks_back(recorded, ask) -> None:
    """Beim Hinzufügen kommt die Suche sofort: Sie wartet auf das Lernen, statt mit dem allgemeinen Wert zu beginnen."""
    garden, key, _ = recorded
    garden.manager.thresholds._known.clear()
    await ask("find_waterings", plant_id=key)
    assert garden.manager.thresholds.known("sensor.topf_moisture") is not None


async def test_without_a_recorder_the_usual_value_applies(garden: Garden, ask) -> None:
    key = await garden.plant(sensors={"moisture": await garden.sense("moisture", 30)})
    assert await ask("learn_threshold", entity_id="sensor.topf_moisture") == {"points": None, "count": 0, "from": None, "to": None, "wobble": None, "at": None, "usual": 10}
    assert garden.manager.tracker.threshold(garden.manager.settings.plants[key]) == (10, 5)
