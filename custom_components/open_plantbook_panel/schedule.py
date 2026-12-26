"""Wann eine fällige Mitteilung hinausgeht: bevorzugte Uhrzeiten, Ruhezeit, Abstand der Erinnerungen. Reine Rechnung in der Ortszeit des Hauses."""

from __future__ import annotations

from datetime import datetime, time, timedelta
from typing import Any

from homeassistant.util import dt as dt_util


def _on(day: datetime, clock: str) -> datetime:
    return datetime.combine(day.date(), time.fromisoformat(clock), tzinfo=day.tzinfo)


def is_quiet(at: datetime, times: dict[str, Any]) -> bool:
    """Über Mitternacht erlaubt; gleiche Zeiten heissen: keine Ruhezeit."""
    start, end, clock = times["quiet_from"], times["quiet_to"], dt_util.as_local(at).strftime("%H:%M")
    return times["quiet"] and (start <= clock < end if start < end else start != end and (clock >= start or clock < end))


def after_quiet(at: datetime, times: dict[str, Any]) -> datetime:
    if not is_quiet(at, times):
        return at
    local = dt_util.as_local(at)
    end = _on(local, times["quiet_to"])
    return dt_util.as_utc(end if end > local else _on(local + timedelta(days=1), times["quiet_to"]))


def release(due: datetime, times: dict[str, Any], *, urgent: bool = False) -> datetime:
    """Die nächste bevorzugte Uhrzeit ab der Fälligkeit, aber nie in der Ruhezeit. Ohne Uhrzeiten und in dringenden Fällen sofort."""
    if times["at"] and not urgent:
        local = dt_util.as_local(due)
        due = dt_util.as_utc(min(at for day in (local, local + timedelta(days=1)) for clock in times["at"] if (at := _on(day, clock)) >= local))
    return after_quiet(due, times)


def later(at: datetime, hours: int) -> datetime:
    """In der Ortszeit gerechnet: "alle 24 Stunden" bleibt auch bei der Zeitumstellung um 09:00."""
    return dt_util.as_utc(dt_util.as_local(at) + timedelta(hours=hours))
