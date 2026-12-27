"""
Sucht vergangenes Giessen in den gespeicherten Messwerten von Home Assistant.

Dieselbe Prüfung wie laufend (judge.Soak), nur mit alten Werten. Eingetragen wird hier nichts: Ein Sensor kann früher in einem anderen Topf
gesteckt haben, das weiss nur der Mensch. Er wählt aus.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .const import BRIDGE
from .judge import SOAK_HOLD, SOAK_SILENT, SOAK_SMALL, SOAK_STAY, Soak
from .log import Log
from .readings import number
from .state import parse

# Einzelne Werte behält Home Assistant ab Werk 10 Tage, wer mehr eingestellt hat, hat schnell Hunderttausende. Davor genügen die Stundenwerte
DETAILED = timedelta(days=30)
SPAN = timedelta(days=365)
# So nahe beieinander ist es dasselbe Giessen: von Hand trägt man es oft erst am Abend ein
SAME = timedelta(hours=12)

type Point = tuple[datetime, float | None]


def replay(points: list[Point], limits: list[float], step: float, confirm: int, now: datetime, single: datetime | None = None, small: float = SOAK_SMALL) -> list[dict[str, Any]]:
    """
    `points`: Zeit und Wert, ältester zuerst; None heisst, der Sensor fiel aus. Jeder Wert gilt bis zum nächsten. `single`: ab hier einzelne Werte.
    Vorher sind es Stundenmittel: darin ist ein kurzer Sprung nicht von einer Stunde Sonne zu unterscheiden.
    """
    soak, found, last, gone = Soak(), [], None, None

    def feed(at: datetime, value: float, reported: datetime) -> None:
        nonlocal last
        rise = soak.data["rise"]
        if hit := soak.feed(at, value, limits, step, last, reported, confirm, sudden=single is None or reported >= single, small=small):
            last = at
            # Gegossen wurde, als der Wert zu steigen begann, nicht erst, als es sicher war
            found.append({"at": rise["at"] if rise else at.isoformat(), "from": hit["from"], "to": hit["to"]})

    for i, (at, value) in enumerate(points):
        if value is None:
            gone = gone or at
            continue
        if gone is not None and at - gone >= BRIDGE:
            soak.forget()
        gone = None
        feed(at, value, at)
        # Laufend prüft ein Takt jede Minute. Hier genügen die drei Zeitpunkte, an denen sich ohne neuen Wert etwas entscheidet
        until = points[i + 1][0] if i + 1 < len(points) else now
        for wait in (SOAK_HOLD, SOAK_STAY, SOAK_SILENT):
            if (rise := soak.data["rise"]) and at < (moment := datetime.fromisoformat(rise["at"]) + wait) < until:
                feed(moment, value, at)
    return found


def thin(points: Iterable[Point]) -> list[Point]:
    """Höchstens ein Wert je Minute, der letzte: Manche Sensoren melden im Sekundentakt. Ein Ausfall bleibt stehen."""
    kept: list[Point] = []
    for at, value in points:
        if kept and value is not None and kept[-1][1] is not None and at.replace(second=0, microsecond=0) == kept[-1][0].replace(second=0, microsecond=0):
            kept.pop()
        kept.append((at, value))
    return kept


def _load(hass: HomeAssistant, entity_id: str, now: datetime, detailed: timedelta, span: timedelta) -> tuple[list[Point], list[Point]]:
    """Stundenmittel und einzelne Werte. Läuft im Thread des Recorders."""
    # Erst hier: ohne eingeschalteten Recorder fehlt sein Datenbankpaket
    from homeassistant.components.recorder.history import state_changes_during_period
    from homeassistant.components.recorder.statistics import statistics_during_period

    states = state_changes_during_period(hass, now - detailed, now, entity_id, no_attributes=True, include_start_time_state=False).get(entity_id, [])
    single = thin((state.last_updated, number(state, "moisture")) for state in states)
    until = single[0][0] if single else now
    points: list[Point] = []
    for row in statistics_during_period(hass, now - span, until, {entity_id}, "hour", None, {"mean"}).get(entity_id, []):
        at, mean = dt_util.utc_from_timestamp(row["start"]) + timedelta(minutes=30), row.get("mean")
        if at >= until:
            break
        if points and at - points[-1][0] > timedelta(minutes=90):
            points.append((points[-1][0] + timedelta(hours=1), None))
        points.append((at, None if mean is None or not 0 <= mean <= 100 else round(mean, 1)))
    if points and single and until - points[-1][0] > timedelta(minutes=90):
        points.append((points[-1][0] + timedelta(hours=1), None))
    return points, single


async def load_parts(hass: HomeAssistant, entity_id: str, now: datetime, *, detailed: timedelta = DETAILED, span: timedelta = SPAN) -> tuple[list[Point], list[Point]]:
    """Gespeicherte Bodenfeuchte: davor bis `span` ein Mittel je Stunde, dann `detailed` zurück jeder Wert. Nur mit geladenem Recorder aufrufen."""
    from homeassistant.components.recorder import get_instance

    return await get_instance(hass).async_add_executor_job(_load, hass, entity_id, now, detailed, span)


async def load(hass: HomeAssistant, entity_id: str, now: datetime, *, detailed: timedelta = DETAILED, span: timedelta = SPAN) -> list[Point]:
    """Beides hintereinander."""
    older, single = await load_parts(hass, entity_id, now, detailed=detailed, span=span)
    return older + single


def known(log: Log, key: str, at: datetime) -> bool:
    """Steht dieses Giessen schon im Protokoll?"""
    return any(abs(parse(item["data"].get("earlier") or item["at"]) - at) < SAME for item in log.entries(key) if item["kind"] == "watered")


async def async_find(hass: HomeAssistant, plant: dict[str, Any], log: Log, key: str, threshold: tuple[int, int]) -> dict[str, Any]:
    """Was wie Giessen aussieht und noch nicht im Protokoll steht, das Neuste zuerst. `since`: so weit reichen die Messwerte zurück, None ohne Werte."""
    if (entity_id := plant["sensors"].get("moisture")) is None or "recorder" not in hass.config.components:
        return {"found": [], "since": None}
    now = dt_util.utcnow()
    older, single = await load_parts(hass, entity_id, now)
    points = older + single
    values = [at for at, value in points if value is not None]
    # Die Rechnung braucht die Datenbank nicht und soll deren Thread nicht aufhalten
    found = await hass.async_add_executor_job(replay, points, plant["limits"]["moisture"], threshold[0], plant["detect_confirm"], now, single[0][0] if single else now, threshold[1])
    return {"found": [item for item in reversed(found) if not known(log, key, parse(item["at"]))], "since": values[0].isoformat() if values else None}
