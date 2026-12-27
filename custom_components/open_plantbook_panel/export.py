"""
Messwerte und Giessen einer Pflanze zum Herunterladen, um die Erkennung und die Schätzung an echten Töpfen zu prüfen (Wunsch des Nutzers).

Hinaus geht nur, was hier einzeln aufgezählt ist: keine Namen von Pflanzen, Bereichen oder Personen, keine Empfänger, keine Kennungen, keine Bilder.
Gesendet wird nichts, das Panel macht daraus eine Datei.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .const import METRICS
from .judge import SOAK_SMALL
from .log import Log
from .past import SAME, SPAN, Point, load_parts, replay
from .state import parse

# Was das Trocknen beeinflusst oder über Wasser etwas verrät
CLIMATE = ("soil_temperature", "temperature", "humidity", "illuminance", "conductivity")
# Diese Einträge hat ein Mensch gemacht oder bestätigt. Was der Sensor erkannte, beweist nicht, dass er recht hatte; über "entity" giesst oft eine Automation
HUMAN = ("panel", "message", "todo", "history")


def _seconds(at: datetime) -> int:
    return int(at.timestamp())


def _series(points: Iterable[Point]) -> list[list[float | None]]:
    return [[_seconds(at), value] for at, value in points]


def _climate(hass: HomeAssistant, wanted: dict[str, str], now: datetime) -> dict[str, list[list[float]]]:
    """Stundenmittel in den Einheiten dieser Integration. Läuft im Thread des Recorders."""
    from homeassistant.components.recorder.statistics import statistics_during_period

    units = {"temperature": METRICS["temperature"].unit, "conductivity": METRICS["conductivity"].unit}
    rows = statistics_during_period(hass, now - SPAN, now, set(wanted.values()), "hour", units, {"mean"}) if wanted else {}
    return {
        metric: [[int(row["start"]), round(mean, 1)] for row in rows.get(entity_id, []) if (mean := row.get("mean")) is not None and METRICS[metric].low <= mean <= METRICS[metric].high]
        for metric, entity_id in wanted.items()
    }


def _events(log: Log, key: str) -> list[dict[str, Any]]:
    """Giessen, Düngen und Umtopfen, mit der Zeit, zu der es geschah."""
    found = []
    for item in log.entries(key):
        data = item["data"]
        kind = "repotted" if item["kind"] == "done" and data.get("task") == "repot" else item["kind"]
        if kind in ("watered", "fertilized", "repotted"):
            found.append({"at": _seconds(parse(data.get("earlier") or item["at"])), "kind": kind, **{name: data[name] for name in ("how", "from", "to") if name in data}})
    return sorted(found, key=lambda event: event["at"])


def rises(older: list[Point], single: list[Point], plant: dict[str, Any], now: datetime) -> list[dict[str, Any]]:
    """
    Jeder Anstieg, der nach Giessen aussieht, das Neuste zuerst. `sure`: die Erkennung hätte ihn gezählt. Die übrigen sind knapp darunter:
    gerade an ihnen zeigt sich, ob die Schwelle stimmt. Gesucht werden sie nur in einzelnen Messwerten, Stundenmittel schwanken mit der Sonne.
    """
    limits = plant["limits"]["moisture"]
    sure = replay([*older, *single], limits, plant["detect_points"], plant["detect_confirm"], now, single[0][0] if single else now)
    close = replay(single, limits, SOAK_SMALL, 2, now)
    known = [parse(item["at"]) for item in sure]
    found = [{**item, "sure": True} for item in sure] + [{**item, "sure": False} for item in close if not any(abs(parse(item["at"]) - at) < SAME for at in known)]
    return sorted(({**item, "at": _seconds(parse(item["at"]))} for item in found), key=lambda item: item["at"], reverse=True)


async def async_export(hass: HomeAssistant, plant: dict[str, Any], log: Log, key: str) -> dict[str, Any]:
    """Zeiten sind Sekunden seit 1970. `single_from`: ab hier einzelne Messwerte, davor Mittel je Stunde. `mark`: ein Mensch hat das Giessen eingetragen."""
    now, events = dt_util.utcnow(), _events(log, key)
    older: list[Point] = []
    single: list[Point] = []
    climate: dict[str, list[list[float]]] = {}
    if "recorder" in hass.config.components:
        from homeassistant.components.recorder import get_instance

        if (entity_id := plant["sensors"].get("moisture")) is not None:
            older, single = await load_parts(hass, entity_id, now)
        climate = await get_instance(hass).async_add_executor_job(_climate, hass, {metric: plant["sensors"][metric] for metric in CLIMATE if metric in plant["sensors"]}, now)
    # Die Rechnung braucht die Datenbank nicht und soll deren Thread nicht aufhalten
    found = await hass.async_add_executor_job(rises, older, single, plant, now) if older or single else []
    by_hand = [event["at"] for event in events if event["kind"] == "watered" and event.get("how") in HUMAN]
    return {
        "species": plant["species"]["latin"] if plant["species"] else None,
        "limits": plant["limits"],
        "detect": {"on": plant["detect"], "points": plant["detect_points"], "confirm": plant["detect_confirm"]},
        "moisture": _series([*older, *single]),
        "single_from": _seconds(single[0][0]) if single else None,
        "climate": climate,
        "events": events,
        "rises": [{**item, "mark": "yes" if any(abs(item["at"] - at) < SAME.total_seconds() for at in by_hand) else None} for item in found],
    }
