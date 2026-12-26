"""Vergangenes Giessen aus den gespeicherten Messwerten. Alle Werte sind erfunden."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from homeassistant.components.recorder.models import StatisticMeanType
from homeassistant.components.recorder.statistics import async_import_statistics
from homeassistant.util import dt as dt_util
from pytest_homeassistant.components.recorder.common import async_wait_recording_done
import pytest

from custom_components.open_plantbook_panel.past import replay, thin
from custom_components.open_plantbook_panel.state import parse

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


def test_one_value_per_minute() -> None:
    every = [(START + timedelta(seconds=10 * i), float(i)) for i in range(12)]
    assert [value for _, value in thin(every)] == [5, 11]
    assert [value for _, value in thin([every[0], (every[1][0], None), every[2]])] == [0, None, 2]


async def test_without_recorder_or_sensor_nothing_is_found(garden: Garden, ask) -> None:
    for key in (await garden.plant("Efeu"), await garden.plant(sensors={"moisture": await garden.sense("moisture", 30)})):
        assert await ask("find_waterings", plant_id=key) == {"found": [], "since": None}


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
    assert (new["from"], new["to"]) == (24, 46)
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
