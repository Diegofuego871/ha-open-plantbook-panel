"""Wie viele Tage bis zum Giessen. Nachgestellte Töpfe: Die wahre Dauer ist bekannt, die Schätzung muss sie ungefähr treffen."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
import math
import random
import statistics
from unittest.mock import patch

from homeassistant.util import dt as dt_util
import pytest

from custom_components.open_plantbook_panel.forecast import days_until, hourly, learn

from .common import Garden

NOW = datetime(2026, 6, 30, 12, tzinfo=UTC)
LIMIT = 20.0


def pot(days: float, weather: Callable[[float], float] = lambda ago: 1.0, *, start: float = 55, refill: float = 55, whole: bool = True) -> tuple[list, float]:
    """
    Ein Topf, der bei Feuchte m am Tag 8 % von (m - 5) verliert, mal Wetter. Gegossen wird bei 20 %. Der Sensor meldet stündlich ganze Prozente und
    schwankt mit dem Tag um 1,5 Punkte. Liefert die Messwerte und die wahren Tage ab jetzt bis 20 %.
    """
    value, points, hours = start, [], int(days * 24)
    for i in range(hours + 1):
        ago = (hours - i) / 24
        seen = value + 1.5 * math.sin(i / 24 * 2 * math.pi)
        points.append((NOW - timedelta(days=ago), float(round(seen)) if whole else seen))
        value -= 0.08 * (value - 5) * weather(ago) / 24
        if value <= LIMIT and i < hours:
            value = refill
    left = 0.0
    while value > LIMIT:
        value -= 0.08 * (value - 5) * weather(0) / 24
        left += 1 / 24
    return points, left


def estimate(points: list) -> float | None:
    return None if (table := learn(points, NOW)) is None else days_until(table, points[-1][1], LIMIT)


def compare(weather: Callable[[float], float], noise: float = 0) -> list[float]:
    """Geschätzte durch wahre Dauer, für jeden Tag zwischen zwei Giessen und quer durch mehrere Runden."""
    chance, found = random.Random(1), []
    for days in range(18, 46):
        points, left = pot(days, weather)
        value = points[-1][1]
        if left < 2 or value <= LIMIT:
            continue
        table = learn([(at, float(round(seen + chance.gauss(0, noise)))) for at, seen in points], NOW)
        found.append(days_until(table, value, LIMIT) / left)
    assert len(found) > 20
    return sorted(found)


def test_steady_weather() -> None:
    found = compare(lambda ago: 1.0)
    assert 0.9 < statistics.median(found) < 1.1 and found[0] > 0.75 and found[-1] < 1.25


def test_a_noisy_sensor() -> None:
    # Rauschen und Tagesgang zusammen sehen gegenüber gestern wie Giessen aus. Fielen die langsamen Tage deshalb weg, käme zu wenig heraus
    assert 0.85 < statistics.median(compare(lambda ago: 1.0, noise=1)) < 1.15


@pytest.mark.parametrize("factor", [0.5, 1.8])
def test_the_weather_changed_four_days_ago(factor: float) -> None:
    # Ohne Anpassung an die letzten Tage käme das factor-Fache heraus
    assert abs(statistics.median(compare(lambda ago: factor if ago < 4 else 1.0)) - 1) < 0.75 * abs(factor - 1)


def test_a_new_plant_without_any_watering() -> None:
    points, left = pot(4, start=50)
    assert estimate(points) == pytest.approx(left, rel=0.35)


def test_right_after_watering_the_past_helps() -> None:
    # Vor zehn Stunden gegossen: aus diesen Stunden allein liesse sich nichts schliessen
    points, _ = pot(30)
    points = [(at, value) for at, value in points if at <= NOW - timedelta(hours=10)]
    points += [(NOW - timedelta(hours=i), 55.0) for i in range(9, -1, -1)]
    assert estimate(points) == pytest.approx(math.log(50 / 15) / 0.08, rel=0.3)


def test_too_little_is_no_number() -> None:
    assert learn([], NOW) is None
    assert estimate(pot(1)[0]) is None, "ein Tag"
    assert learn([(NOW - timedelta(hours=i), 40.0) for i in range(200, -1, -1)], NOW) is None, "fällt nicht"
    assert learn([(NOW - timedelta(hours=i), None) for i in range(200, -1, -1)], NOW) is None, "ausgefallen"


def test_very_slow_drying_is_no_number_of_days() -> None:
    assert days_until([0.2] * 101, 50, 20) is None
    assert days_until([0.0] * 101, 50, 20) is None
    assert days_until([2.0] * 101, 50, 20) == 15 and days_until([2.0] * 101, 20.5, 20) == 0.25


def test_a_value_holds_until_the_next_and_not_through_a_failure() -> None:
    points = [(NOW - timedelta(hours=6), 30.0), (NOW - timedelta(hours=3), None), (NOW - timedelta(hours=1), 28.0)]
    assert hourly(points, NOW) == [30, 30, 30, 30, None, 28, 28]


async def test_the_tile_gets_the_estimate(recorder_mock, garden: Garden) -> None:
    now = dt_util.utcnow()
    points = [(at - NOW + now, value) for at, value in pot(20)[0]]
    sensor = await garden.sense("moisture", 40)
    with patch("custom_components.open_plantbook_panel.forecast.load", return_value=points):
        key = await garden.plant(sensors={"moisture": sensor})
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        first = garden.manager.view(key)["dry"]
        assert 5 < first["days"] < 14 and 1.5 < first["rate"] < 4.5
        # Ein neuer Wert zählt sofort, ohne neu zu lernen
        await garden.sense("moisture", 25)
        assert garden.manager.view(key)["dry"]["days"] < first["days"] / 2
        await garden.sense("moisture", 18)
        assert garden.manager.view(key)["dry"] is None, "schon fällig"


async def test_a_failure_stays_quiet(recorder_mock, garden: Garden, caplog: pytest.LogCaptureFixture) -> None:
    with patch("custom_components.open_plantbook_panel.forecast.load", side_effect=RuntimeError("geheim")):
        key = await garden.plant(sensors={"moisture": await garden.sense("moisture", 40)})
        await garden.hass.async_block_till_done(wait_background_tasks=True)
    assert garden.manager.view(key)["dry"] is None and "RuntimeError" in caplog.text and "geheim" not in caplog.text


async def test_without_recorder_there_is_no_estimate(garden: Garden) -> None:
    assert garden.manager.view(await garden.plant(sensors={"moisture": await garden.sense("moisture", 40)}))["dry"] is None


async def test_the_estimate_is_back_right_after_a_reload(recorder_mock, garden: Garden) -> None:
    now = dt_util.utcnow()
    with patch("custom_components.open_plantbook_panel.forecast.load", return_value=[(at - NOW + now, value) for at, value in pot(20)[0]]):
        key = await garden.plant(sensors={"moisture": await garden.sense("moisture", 40)})
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        before = garden.manager.view(key)["dry"]
        await garden.restart()
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        assert before and garden.manager.view(key)["dry"] == before


async def test_unloading_ends_the_learning(recorder_mock, garden: Garden, caplog: pytest.LogCaptureFixture) -> None:
    asked, gate = [], asyncio.Event()
    gate.set()

    async def load(_hass, entity_id: str, *_args, **_options) -> list:
        asked.append(entity_id)
        await gate.wait()
        return []

    async def settle() -> list[str]:
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        found = list(asked)
        asked.clear()
        return found

    with patch("custom_components.open_plantbook_panel.forecast.load", load):
        sensors = [await garden.sense("moisture", 40, pot) for pot in ("a", "b", "c")]
        for sensor in sensors:
            await garden.plant(sensor, sensors={"moisture": sensor})
        assert await settle() == sensors
        # Ein Lauf über alle drei wartet noch auf die erste Antwort, dann wird entladen
        gate.clear()
        await garden.restart()
        assert asked == sensors[:1]
        assert await garden.hass.config_entries.async_unload(garden.entry.entry_id)
        gate.set()
        assert await settle() == sensors[:1], "nach dem Entladen kommt keine Abfrage mehr"
        # Abgebrochen ist nicht gescheitert, und der nächste Start lernt wieder alle
        assert "could not be estimated" not in caplog.text
        assert await garden.hass.config_entries.async_setup(garden.entry.entry_id)
        assert await settle() == sensors
