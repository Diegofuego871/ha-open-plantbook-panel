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


def soak(values: list[tuple[float, float]], limits: list[float] = LIMITS, points: int = 10, watered: datetime | None = None, confirm: int = 3) -> list[tuple[float, dict]]:
    """Meldungen als (Stunde, Wert); liefert, wann Giessen erkannt wurde. Dazwischen läuft der Takt jede Minute, ohne neue Meldung des Sensors."""
    unit, found, last = Soak(), [], watered
    for (hour, value), (until, _) in zip(values, [*values[1:], (values[-1][0] + 4, 0)], strict=True):
        minute = round(hour * 60)
        reported = START + timedelta(minutes=minute)
        while minute < round(until * 60):
            now = START + timedelta(minutes=minute)
            if hit := unit.feed(now, value, limits, points, last, reported, confirm):
                found.append((minute / 60, hit))
                last = now
            minute += 1
    return found


def test_a_clear_rise_counts_as_watered_once() -> None:
    (hit,) = soak([(0, 25), (1, 24), (2, 40), (2.1, 48), (2.5, 50), (3, 52)])
    assert hit == (2.5, {"from": 24, "to": 50, "count": 3})


def test_several_reports_in_a_row_must_be_higher() -> None:
    # Zwei hohe Werte, dann wieder tief: kein Giessen, auch wenn später nochmals ein einzelner kommt
    assert soak([(0, 25), (1, 45), (1.3, 46), (1.6, 26), (2, 47), (2.3, 25)]) == []
    # Dieselben Werte gelten auch, wenn sie sich nicht mehr ändern: gezählt werden Meldungen
    ((hour, hit),) = soak([(0, 25), (1, 45), (1.3, 45), (1.6, 45)])
    assert hour == pytest.approx(1.6) and hit["count"] == 3
    # Einstellbar
    assert soak([(0, 25), (1, 45), (1.3, 45), (1.6, 45), (1.9, 45), (2.2, 25)], confirm=5) == []
    assert soak([(0, 25), (1, 45), (1.3, 45)], confirm=2)[0][0] == pytest.approx(1.3)


def test_many_reports_within_seconds_are_not_enough() -> None:
    """Bluetooth-Sensoren melden manchmal mehrmals in der Minute: eine kurze Störung liefert so viele hohe Werte auf einmal."""
    assert soak([(0, 25), (1, 45), (1 + 1 / 60, 46), (1 + 2 / 60, 47), (1 + 3 / 60, 48), (1 + 5 / 60, 25)]) == []


def test_a_single_outlier_is_no_watering() -> None:
    assert soak([(0, 25), (1, 45), (1.05, 26), (2, 25)]) == []
    # Auch nicht, wenn der Sensor erst eine Stunde später wieder meldet
    assert soak([(0, 25), (1, 45), (2, 25), (3, 24)]) == []


def test_a_silent_sensor_is_believed_after_two_hours() -> None:
    """Manche Sensoren melden nur Änderungen: bleibt der hohe Wert so lange unwidersprochen, stimmt er."""
    ((hour, hit),) = soak([(0, 25), (1, 45)])
    assert hour == pytest.approx(3) and hit == {"from": 25, "to": 45, "count": 1}


def test_pulling_the_sensor_out_and_back_in_is_no_watering() -> None:
    assert soak([(0, 40), (1, 2), (1.2, 1), (1.5, 39), (1.8, 40), (2.1, 41), (2.5, 41)]) == []
    # Mit frischem Wasser wieder eingesteckt: klar über dem Stand von vorher
    assert len(soak([(0, 25), (1, 2), (1.5, 50), (1.8, 52), (2.1, 52), (2.5, 51)])) == 1


def test_a_probe_in_the_air_is_forgotten() -> None:
    """Der Fühler war kurz draussen (0 %) und steckt wieder: auch Stunden später, wenn der Stand von vorher aus dem Fenster fällt, kein Giessen."""
    back = [(1.3, 41), (2, 48), (2.2, 46), (3, 48), (4, 46), (5, 48), (5.2, 46), (6, 48), (6.5, 46)]
    assert soak([(0, 49), (1, 0), *back]) == []
    # Über Nacht neben dem Topf
    assert soak([(0, 49), (1, 0), *[(hour + 9, value) for hour, value in back]]) == []
    # Dabei gegossen: verglichen wird mit dem Stand von vorher, nicht mit der Luft
    ((_, hit),) = soak([(0, 25), (1, 0), (1.3, 31), (2, 43), (2.2, 43), (2.4, 42)])
    assert hit["from"] == 25


def test_a_sudden_jump_that_stays_is_watering() -> None:
    """Wasser läuft am Fühler vorbei: der Wert schnellt hoch und bleibt nur wenige Punkte höher. So sah Giessen an gemessenen Töpfen aus."""
    ((hour, hit),) = soak([(0, 26), (0.5, 25), (1, 26), (1.5, 25), (2, 48), (2.05, 33), (2.2, 30), (2.6, 29), (3, 29)])
    assert hit["from"] == 25 and hit["to"] == 30 and hour == pytest.approx(2.5, abs=0.1)
    # Kommt der alte Stand zurück, war es ein Ausreisser
    assert soak([(0, 13), (2, 22), (2.05, 13), (3, 14), (4, 13)]) == []
    assert soak([(0, 28), (2, 40), (2.1, 34), (2.3, 29), (3, 29), (5, 28)]) == []
    # Gleich viele Punkte, aber über Stunden: das kann die Sonne sein
    assert soak([(0, 26), (0.5, 28), (1, 30), (1.5, 32), (2, 34), (3, 34), (4, 33)]) == []
    # Die eigene Schwelle gilt mit
    assert soak([(0, 26), (2, 38), (2.2, 33), (2.6, 32), (3, 32)], points=20) == []


def test_a_sensor_put_back_lower_and_higher_is_no_jump() -> None:
    assert soak([(0, 43), (1, 3), (1.1, 28), (1.5, 27), (2, 28), (3, 27), (5.5, 28), (7, 27)]) == []
    assert soak([(0, 43), (1, 25), (1.5, 25), (2, 44), (2.3, 44), (2.6, 44), (3, 44)]) == []


def test_noise_is_no_watering() -> None:
    assert soak([(hour / 2, 30 + (hour % 3)) for hour in range(20)]) == []


def test_careful_watering_counts_when_it_ends_the_drought() -> None:
    ((_, hit),) = soak([(0, 18), (1, 24), (1.2, 24), (1.4, 24)])
    assert hit == {"from": 18, "to": 24, "count": 3}
    # Gleich viele Punkte ohne Trockenheit: könnte auch Schwankung sein
    assert soak([(0, 28), (1, 34), (1.2, 34), (1.4, 34)]) == []


def test_a_slow_rise_over_days_is_no_watering() -> None:
    assert soak([(hour * 3, 20 + hour * 3) for hour in range(12)]) == []


def test_a_rare_sensor_is_compared_with_its_last_report() -> None:
    """Meldet der Sensor nur alle sechs Stunden, gilt der vorige Wert bis zur nächsten Meldung."""
    assert len(soak([(0, 25), (6, 45)])) == 1


def test_the_rise_after_pressing_watered_belongs_to_it() -> None:
    assert soak([(0, 25), (1, 45), (2, 50), (3, 50)], watered=START) == []


def test_after_a_gap_the_comparison_starts_anew() -> None:
    unit = Soak()
    unit.feed(START, 10, LIMITS, 10, None, START, 3)
    unit.forget()
    for minute in range(30):
        assert unit.feed(START + timedelta(minutes=60 + minute), 50, LIMITS, 10, None, START + timedelta(minutes=60 + minute), 3) is None
