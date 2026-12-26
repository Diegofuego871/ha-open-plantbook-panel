"""
Beurteilt Messwerte. Reine Rechnung ohne Home Assistant, damit jede Regel einzeln testbar ist.

Ein ausgefallener Sensor wird nie beurteilt: weder "gut" noch "zu trocken". Seine Bedingungen frieren ein.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from .const import METRICS

# Leitfähigkeit sinkt in trockener Erde von selbst: erst ab so vielen Punkten über dem Minimum der Bodenfeuchte sagt sie etwas aus
WET_ENOUGH = 10

# Giessen erkennen, begründet in docs/CONCEPT.md
SOAK_WINDOW = timedelta(hours=4)
SOAK_HOLD = timedelta(minutes=10)
SOAK_SAME = timedelta(hours=6)
SOAK_SMALL = 5


def slack(metric: str, limits: list[float]) -> float:
    """Hysterese: 5 % der Spanne, mindestens die kleinste des Messwerts, aber nie mehr als ein Viertel der Spanne (sonst gäbe es kein Zurück)."""
    span = limits[1] - limits[0]
    return min(max(span * 0.05, METRICS[metric].slack), span / 4)


def judge(metric: str, value: float, limits: list[float], active: dict[str, float]) -> str:
    """
    "low", "high" oder "ok". `active` nennt die Seiten, die bisher verletzt waren, mit dem damaligen Grenzwert.
    Hat jemand den Grenzwert seither verschoben, zählt der neue sofort, ohne Hysterese.
    """
    low, high = limits
    if value < low:
        return "low"
    if value > high:
        return "high"
    margin = slack(metric, limits)
    if active.get("low") == low and value < low + margin:
        return "low"
    if active.get("high") == high and value > high - margin:
        return "high"
    return "ok"


def soil_is_wet(moisture: float | None, limits: list[float]) -> bool:
    return moisture is not None and moisture >= limits[0] + WET_ENOUGH


class Soak:
    """
    Erkennt Giessen am Anstieg der Bodenfeuchte. Der Stand ist ein einfaches dict und überlebt so einen Neustart.

    `samples`: [Zeit, Wert], jeder gilt bis zum nächsten. `rise`: ein Anstieg, der sich noch bestätigen muss.
    """

    def __init__(self, data: dict[str, Any] | None = None) -> None:
        self.data = data if data is not None else {}
        self.data.setdefault("samples", [])
        self.data.setdefault("rise", None)

    def forget(self) -> None:
        """Nach einer Lücke: umgesteckt oder Batterie gewechselt sieht aus wie Giessen."""
        self.data.update(samples=[], rise=None)

    def feed(self, now: datetime, value: float, limits: list[float], points: float, last_watered: datetime | None) -> dict[str, float] | None:
        """Neuer Wert oder Takt. Liefert {"from", "to"}, sobald ein Anstieg sicher ist."""
        samples: list[list[Any]] = self.data["samples"]
        changed = not samples or samples[-1][1] != value
        if changed:
            samples.append([now.isoformat(), value])
        # Der erste Wert fällt weg, sobald sein Nachfolger älter als das Fenster ist
        while len(samples) > 1 and datetime.fromisoformat(samples[1][0]) <= now - SOAK_WINDOW:
            samples.pop(0)
        if last_watered is not None and now - last_watered < SOAK_SAME:
            # Gehört noch zum gleichen Giessen; ab jetzt zählt nur, was darüber hinausgeht
            self.data.update(samples=samples[-1:], rise=None)
            return None
        low = min(item[1] for item in samples)
        enough = value - low >= points or (value - low >= SOAK_SMALL and low < limits[0] and value >= limits[0] + slack("moisture", limits))
        rise = self.data["rise"]
        if not enough:
            self.data["rise"] = None
        elif rise is None:
            self.data["rise"] = now.isoformat()
        elif changed or now - datetime.fromisoformat(rise) >= SOAK_HOLD:
            self.data.update(samples=samples[-1:], rise=None)
            return {"from": low, "to": value}
        return None
