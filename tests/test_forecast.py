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

from custom_components.open_plantbook_panel.forecast import SOON, Drying, Model, _agreed, ahead, estimate, holds, hourly, learn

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


def until(points: list, now: datetime = NOW, limit: float = LIMIT, watered: tuple = ()) -> float | None:
    """Geschätzte Tage. None: keine Zahl, sei es zu wenig bekannt oder mehr als 60 Tage."""
    found = estimate([(at, value) for at, value in points if at <= now], now, [value for at, value in points if at <= now][-1], limit, watered)
    return found and found["days"]


def soil(
    hours: int, drink: Callable[[int, float], float] = lambda i, value: 0.0, *, start: float = 45.0, loss: float = 1.0, wobble: float = 1.0,
    seen: Callable[[int, float], float] = lambda i, value: value,
) -> tuple[list, float]:
    """
    Ein Topf, der am Tag `loss` Punkte verliert. `drink(i, value)`: so viel Wasser kommt in Stunde i dazu. `seen(i, value)`: was der Fühler daraus
    macht. Der Sensor meldet stündlich ganze Prozente und schwankt mit dem Tag um `wobble`. Liefert die Messwerte und die wahre Feuchte jetzt.
    """
    value, points = start, []
    for i in range(hours + 1):
        value += drink(i, value)
        points.append((NOW - timedelta(hours=hours - i), float(round(seen(i, value) + wobble * math.sin(i / 24 * 2 * math.pi)))))
        value -= loss / 24 if i < hours else 0
    return points, value


def compare(weather: Callable[[float], float], noise: float = 0) -> list[float]:
    """Geschätzte durch wahre Dauer, für jeden Tag zwischen zwei Giessen und quer durch mehrere Runden."""
    chance, found = random.Random(1), []
    for days in range(18, 46):
        points, left = pot(days, weather)
        value = points[-1][1]
        # Eben gegossen: solange die Feuchte steigt, gibt es keine Zahl. Das prüft ein eigener Test
        if left < 2 or value <= LIMIT or value - points[-2][1] >= 5:
            continue
        model = learn([(at, float(round(seen + chance.gauss(0, noise)))) for at, seen in points], NOW)
        found.append(ahead(model, value, LIMIT, NOW)["days"] / left)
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


def test_each_pot_learns_how_long_a_deviation_lasts() -> None:
    def seen(factors: list[float]) -> float:
        """Je drei Tage mit diesem Verhältnis zum Üblichen, das Älteste zuerst."""
        hours = [(ago, factors[-1 - int(ago // 3)]) for ago in (i / 24 for i in range(len(factors) * 72 - 1, -1, -1))]
        return holds([(ago, 40.0, factor, -1.0, 0.0) for ago, factor in hours], [1.0] * len(hours))

    # Drei Wochen warm, drei Wochen kühl: was zuletzt war, gilt auch morgen
    assert seen([1.8] * 7 + [0.6] * 7) > 0.8
    # Einmal mehr, einmal weniger: das nächste Mal ist es wieder anders
    assert seen([1.8, 0.6] * 7) < 0.3
    # Noch nichts Auffälliges bekannt: das Wetter zählt ganz
    assert seen([1.0, 1.05, 0.95]) > 0.95


def test_a_new_plant_without_any_watering() -> None:
    points, left = pot(4, start=50)
    assert until(points) == pytest.approx(left, rel=0.35)


def test_right_after_watering_the_past_helps() -> None:
    # Vor zehn Stunden gegossen: aus diesen Stunden allein liesse sich nichts schliessen
    points, _ = pot(30)
    points = [(at, value) for at, value in points if at <= NOW - timedelta(hours=10)]
    points += [(NOW - timedelta(hours=i), 55.0) for i in range(9, -1, -1)]
    assert until(points) == pytest.approx(math.log(50 / 15) / 0.08, rel=0.3)


def test_drier_than_ever_is_not_ever_slower() -> None:
    """
    Rückmeldung des Nutzers: 8 % bis zur Grenze, 0,9 % am Tag, aber 17 Tage. Die Erde war noch nie so trocken wie die Grenze, und die verlängerte
    Gerade liess sie dort fast stehen. Hier: über Tage immer langsamer, gegossen, und seither wieder ein Verlust wie zu Beginn.
    """

    def seen(day: float) -> float:
        if day < 4:
            return 28 - 1.4 * day
        if day < 5.6:
            return 22.4 - 0.3 * (day - 4)
        since = day - 5.95
        return 22 + 13 * (day - 5.6) / 0.35 if since < 0 else 26.3 - 3.2 * since + 8.7 * math.exp(-since * 8)

    points = [(NOW - timedelta(hours=168 - i), float(round(seen(i / 24)))) for i in range(169)]
    model = learn(points, NOW)
    now = model.rate(model.calm, model.factor)
    found = ahead(model, 23.0, 15.0, NOW)
    assert found["days"] < (model.calm - 15) / now / 0.75
    assert found["rate"] == pytest.approx(8 / found["days"]), "Abstand, Tage und Verlust passen zusammen"


def test_earlier_dryings_show_what_a_line_cannot() -> None:
    # Oben verliert dieser Topf drei Punkte am Tag, unter 30 % nur noch einen halben. Eine Gerade durch beides nimmt für den trockenen Teil zu viel an
    def left(value: float) -> float:
        days = 0.0
        while value > 22:
            value, days = value - (3 if value > 30 else 0.5) / 24, days + 1 / 24
        return days

    value, points, found = 45.0, [], []
    for i in range(110 * 24 + 1):
        points.append((NOW - timedelta(hours=110 * 24 - i), float(round(value + math.sin(i / 24 * 2 * math.pi)))))
        if i > 70 * 24 and i % 24 == 0 and 24 < value < 40:
            found.append((until(points, points[-1][0], 22) or 60) / left(value))
        value = value - (3 if value > 30 else 0.5) / 24 if value > 22 else 45.0
    assert len(found) > 20 and statistics.mean(abs(math.log(ratio)) for ratio in found) < 0.17


def test_only_what_happens_every_time_counts() -> None:
    # Dreimal gleich viel schneller als gerechnet: so ist dieser Topf. Einmal schneller, einmal langsamer: Zufall. Ein einziges Mal: noch kaum ein Hinweis
    assert _agreed([(1.0, 0.5)] * 3) > 0.4
    assert abs(_agreed([(1.0, 0.5), (1.0, -0.4), (1.0, 0.0)])) < 0.01
    assert 0.2 < _agreed([(1.0, 0.5)]) < 0.45
    assert _agreed([]) == 0.0


def test_an_earlier_drying_is_a_falling_line() -> None:
    # Ganze Prozente: 30 stand von Stunde 0 bis 9, 29 von 10 bis 19. Bei 29,5 war die Erde dazwischen, gemeldet wurden 29 ab Stunde 10
    drying = Drying(1.0, list(range(20)), [30.0] * 10 + [29.0] * 10)
    assert drying.reached(30) == 4.5 and drying.reached(29) == 14.5 and drying.reached(29.5) == 9.5
    assert drying.shown(29) == 10 and drying.shown(28) is None and drying.reached(31) is None and drying.reached(28) is None


def test_too_little_is_no_number() -> None:
    assert learn([], NOW) is None
    assert until(pot(1)[0]) is None, "ein Tag"
    assert learn([(NOW - timedelta(hours=i), 40.0) for i in range(200, -1, -1)], NOW) is None, "fällt nicht"
    assert learn([(NOW - timedelta(hours=i), None) for i in range(200, -1, -1)], NOW) is None, "ausgefallen"


def test_very_slow_drying_is_no_number_of_days() -> None:
    assert ahead(Model(NOW, 0.2), 50, 20, NOW)["days"] is None
    assert ahead(Model(NOW, 0.0), 50, 20, NOW)["days"] is None
    assert ahead(Model(NOW, 2.0), 50, 20, NOW)["days"] == 15 and ahead(Model(NOW, 2.0), 20.5, 20, NOW)["days"] == 0.25
    # Schon fällig ist keine Schätzung mehr
    assert ahead(Model(NOW, 2.0), 20, 20, NOW) is None


def test_a_value_holds_until_the_next_and_not_through_a_failure() -> None:
    points = [(NOW - timedelta(hours=6), 30.0), (NOW - timedelta(hours=3), None), (NOW - timedelta(hours=1), 28.0)]
    assert hourly(points, NOW) == [30, 30, 30, 30, None, 28, 28]


def test_small_waterings_are_waterings() -> None:
    # Alle vier Tage ein Schluck von vier Punkten: weniger als die fünf, die als Giessen gelten. Als Trocknen gezählt, verlöre der Topf fast nichts
    points, value = soil(40 * 24, lambda i, value: 4.0 if i % 96 == 58 else 0.0, start=32)
    assert until(points, limit=26) == pytest.approx(value - 26, rel=0.25)


def test_water_that_arrives_slowly() -> None:
    # Das Wasser erreicht den Fühler über 16 Stunden: nie fünf Punkte in vier Stunden, und doch wurde gegossen
    points, value = soil(45 * 24, lambda i, value: 14 / 16 if i % 192 < 16 else 0.0, start=40, loss=1.75)
    assert until(points, limit=38) == pytest.approx((value - 38) / 1.75, rel=0.25)


def test_a_known_watering_counts() -> None:
    # Anderthalb Punkte jeden dritten Tag gehen im Tagesgang unter. Wer "Gegossen" drückt, sagt es der Schätzung
    points, value = soil(40 * 24, lambda i, value: 1.5 if i % 72 == 30 else 0.0, start=50)
    watered = tuple(NOW - timedelta(hours=40 * 24 - i) for i in range(30, 40 * 24, 72))
    assert until(points, watered=watered) == pytest.approx(value - LIMIT, rel=0.25)


def test_no_number_while_the_soil_still_soaks() -> None:
    points = pot(24)[0][:-3] + [(NOW - timedelta(hours=2), 34.0), (NOW - timedelta(hours=1), 41.0), (NOW, 47.0)]
    assert estimate(points, NOW, 47.0, LIMIT) is None, "wohin die Feuchte steigt, weiss noch niemand"
    # Drei Stunden später steht sie, und es gibt wieder eine Zahl
    later = NOW + timedelta(hours=3)
    points += [(NOW + timedelta(hours=i), 47.0) for i in (1, 2, 3)]
    assert estimate(points, later, 47.0, LIMIT)["days"] == pytest.approx(math.log(42 / 15) / 0.08, rel=0.3)


def test_free_water_runs_off_by_itself() -> None:
    # Ein kleiner Topf: zwölf Punkte Wasser, und nach dem Giessen zeigt der Fühler zwölf Punkte mehr, die in Stunden von selbst ablaufen
    points, value = soil(
        50 * 24 + 3, lambda i, value: 12.0 if i and i % 288 == 0 else 0.0, start=42,
        seen=lambda i, value: value + (12 * math.exp(-(i % 288) / 8) if i >= 288 else 0),
    )
    assert until(points, limit=30) == pytest.approx(value - 30, rel=0.1)


def test_a_pulled_probe_is_not_drying() -> None:
    # Vor anderthalb Tagen steckte der Fühler drei Stunden lang nicht in der Erde und meldete 0
    points, left = pot(24)
    points = [(at, 0.0 if timedelta(hours=33) <= NOW - at < timedelta(hours=36) else value) for at, value in points]
    assert until(points) == pytest.approx(left, rel=0.2)


def test_sun_on_the_sensor_is_no_watering() -> None:
    # Jeden Nachmittag scheint die Sonne drei Stunden auf den Sensor: fünf Punkte mehr, die mit dem Schatten wieder verschwinden
    points, left = pot(24)
    points = [(at, value + (5 if at.hour in (14, 15, 16) else 0)) for at, value in points]
    assert until(points) == pytest.approx(left, rel=0.25)


def test_a_standstill_is_not_forever() -> None:
    # Richtig gegossen wird bei 22 %, dazwischen gibt es alle sechs Tage einen Schluck, der über drei Stunden ankommt: Die Feuchte steht tagelang
    # fast still. Als Trocknen gezählt, käme ein Vielfaches der wahren Dauer heraus
    points, value = soil(
        53 * 24, lambda i, value: 16.0 if value <= 22 else 1.0 if i % 144 in (100, 101, 102) and value > 24 else 0.0, start=30, loss=0.8, wobble=0.5
    )
    assert until(points) == pytest.approx((value - LIMIT) / 0.8, rel=0.3)


def test_the_number_holds_still_within_a_day() -> None:
    # Ein langsamer Topf: ein Prozent sind zwei Tage. Der Tagesgang des Sensors darf die Zahl nicht um Tage hin und her werfen
    points, value = soil(58 * 24, lambda i, value: 10.0 if value <= 20.5 else 0.0, start=26, loss=0.5)
    asks = [NOW - timedelta(hours=3 * n) for n in range(9)]
    found = [until(points, now) + (now - asks[-1]) / timedelta(days=1) for now in asks]
    assert max(found) - min(found) < 0.1 * (value - LIMIT) / 0.5


def test_more_moisture_is_never_fewer_days() -> None:
    model = learn(pot(24)[0], NOW)
    found = [ahead(model, LIMIT + step / 2, LIMIT, NOW)["days"] for step in range(1, 80)]
    assert found == sorted(found)


def test_the_range_holds_the_truth() -> None:
    # Wechselndes Wetter: die wahre Dauer muss meist zwischen "von" und "bis" liegen, und der Bereich darf nicht beliebig weit sein
    inside, wide = [], []
    for length in range(18, 46):
        points, left = pot(length, lambda ago: 1 + 0.35 * math.sin(ago / 3))
        if left < 2 or points[-1][1] <= LIMIT or points[-1][1] - points[-2][1] >= 5:
            continue
        found = estimate(points, NOW, points[-1][1], LIMIT)
        assert found["low"] <= found["days"] <= found["high"]
        inside.append(found["low"] <= left <= found["high"])
        wide.append(found["high"] / found["low"])
    assert len(inside) > 20 and sum(inside) >= 0.7 * len(inside) and statistics.median(wide) < 3


def test_readings_after_now_do_no_harm() -> None:
    # Die Uhr des Rechners ging vor, oder der Verlauf wurde einen Augenblick nach `now` gelesen
    points, left = pot(24)
    assert hourly([*points, (NOW + timedelta(minutes=5), 80.0)], NOW) == hourly(points, NOW)


async def test_the_tile_gets_the_estimate(recorder_mock, garden: Garden) -> None:
    now = dt_util.utcnow()
    points = [(at - NOW + now, value) for at, value in pot(20)[0]]
    sensor = await garden.sense("moisture", 40)
    with patch("custom_components.open_plantbook_panel.forecast.load", return_value=points):
        key = await garden.plant(sensors={"moisture": sensor})
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        first = garden.manager.view(key)["dry"]
        assert 5 < first["days"] < 14 and 1.5 < first["rate"] < 4.5
        assert set(first) == {"days", "low", "high", "rate"} and first["low"] < first["days"] < first["high"]
        # Ein neuer Wert zählt sofort, ohne neu zu lernen
        await garden.sense("moisture", 25)
        assert garden.manager.view(key)["dry"]["days"] < first["days"] / 2
        await garden.sense("moisture", 18)
        assert garden.manager.view(key)["dry"] is None, "schon fällig"


async def test_waterings_from_the_log_reach_the_estimate(recorder_mock, garden: Garden) -> None:
    now = dt_util.utcnow()
    points, calls = [(at - NOW + now, value) for at, value in pot(20)[0]], []

    def spy(points: list, now: datetime, watered: list) -> Model | None:
        calls.append(sorted(watered))
        return learn(points, now, watered)

    with patch("custom_components.open_plantbook_panel.forecast.load", return_value=points), patch("custom_components.open_plantbook_panel.forecast.learn", side_effect=spy):
        key = await garden.plant(sensors={"moisture": await garden.sense("moisture", 40)})
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        assert calls == [[]]
        # "Gegossen" gedrückt und ein früheres Giessen nachgetragen: das zählt mit seiner eigenen Zeit
        earlier = now - timedelta(days=3)
        garden.manager.tracker.async_done(key, "water")
        garden.manager.tracker.async_done(key, "water", at=earlier)
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        assert len(calls) == 1, "nicht sofort: der Sensor meldet den Anstieg oft erst nach Minuten"
        await garden.wait(seconds=SOON.total_seconds() + 60)
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        assert calls[1:] == [[earlier, now]], "einmal neu gelernt, mit beiden Zeiten"
        # Zurückgenommen: auch das ändert die Abschnitte
        garden.manager.tracker.async_undo(key, garden.manager.log.entries(key)[-1]["id"])
        await garden.wait(seconds=SOON.total_seconds() + 60)
        await garden.hass.async_block_till_done(wait_background_tasks=True)
        assert calls[2:] == [[now]]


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
