"""Reine Rechnung: Grenzwerte, Hysterese, Giessen erkennen."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from custom_components.open_plantbook_panel.judge import Soak, judge, slack

LIMITS = [20, 60]
START = datetime(2026, 6, 10, 8, tzinfo=UTC)


@pytest.mark.parametrize(("value", "active", "expected"), [
    (20, {}, "ok"), (19.9, {}, "low"), (60, {}, "ok"), (60.1, {}, "high"),
    # Einmal verletzt, braucht es die Hysterese zurück (5 % von 40 = 2 Punkte)
    (21, {"low": 20}, "low"), (22, {"low": 20}, "ok"), (59, {"high": 60}, "high"), (58, {"high": 60}, "ok"),
    # Der Grenzwert wurde inzwischen verschoben: ohne Hysterese neu beurteilen
    (21, {"low": 25}, "ok"),
])
def test_limits_with_hysteresis(value: float, active: dict, expected: str) -> None:
    assert judge("moisture", value, LIMITS, active) == expected


def test_a_narrow_range_can_still_be_good() -> None:
    assert slack("moisture", [20, 22]) == 0.5
    assert judge("moisture", 21, [20, 22], {"low": 20}) == "ok"


def soak(values: list[tuple[float, float]], limits: list[float] = LIMITS, points: int = 10, watered: datetime | None = None) -> list[tuple[float, dict]]:
    """Werte als (Stunde, Wert); liefert, wann Giessen erkannt wurde. Dazwischen läuft der Takt jede Minute."""
    unit, found, last = Soak(), [], watered
    for (hour, value), (until, _) in zip(values, [*values[1:], (values[-1][0] + 1, 0)], strict=True):
        minute = round(hour * 60)
        while minute < round(until * 60):
            now = START + timedelta(minutes=minute)
            if hit := unit.feed(now, value, limits, points, last):
                found.append((minute / 60, hit))
                last = now
            minute += 1
    return found


def test_a_clear_rise_counts_as_watered_once() -> None:
    (hit,) = soak([(0, 25), (1, 24), (2, 40), (2.1, 48), (3, 52)])
    assert hit == (2.1, {"from": 24, "to": 48})


def test_a_single_report_is_confirmed_after_ten_minutes() -> None:
    ((hour, hit),) = soak([(0, 25), (1, 45)])
    assert hit == {"from": 25, "to": 45} and hour == pytest.approx(1 + 10 / 60)


def test_a_short_spike_is_no_watering() -> None:
    assert soak([(0, 25), (1, 45), (1.05, 26), (2, 25)]) == []


def test_noise_is_no_watering() -> None:
    assert soak([(hour / 2, 30 + (hour % 3)) for hour in range(20)]) == []


def test_careful_watering_counts_when_it_ends_the_drought() -> None:
    ((_, hit),) = soak([(0, 18), (1, 24)])
    assert hit == {"from": 18, "to": 24}
    # Gleich viele Punkte ohne Trockenheit: könnte auch Schwankung sein
    assert soak([(0, 28), (1, 34)]) == []


def test_a_slow_rise_over_days_is_no_watering() -> None:
    assert soak([(hour * 3, 20 + hour * 3) for hour in range(12)]) == []


def test_a_rare_sensor_is_compared_with_its_last_report() -> None:
    """Meldet der Sensor nur alle sechs Stunden, gilt der vorige Wert bis zur nächsten Meldung."""
    assert len(soak([(0, 25), (6, 45)])) == 1


def test_the_rise_after_pressing_watered_belongs_to_it() -> None:
    assert soak([(0, 25), (1, 45), (2, 50)], watered=START) == []


def test_after_a_gap_the_comparison_starts_anew() -> None:
    unit = Soak()
    unit.feed(START, 10, LIMITS, 10, None)
    unit.forget()
    for minute in range(30):
        assert unit.feed(START + timedelta(minutes=60 + minute), 50, LIMITS, 10, None) is None
