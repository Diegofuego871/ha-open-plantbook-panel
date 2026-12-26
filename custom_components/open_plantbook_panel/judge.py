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
# So lange muss der höhere Stand mindestens anhalten, auch wenn der Sensor im Sekundentakt meldet
SOAK_HOLD = timedelta(minutes=10)
# Meldet der Sensor gar nichts mehr (manche melden nur Änderungen), gilt der höhere Wert erst nach dieser Zeit ohne Widerspruch
SOAK_SILENT = timedelta(hours=2)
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

    Ein höherer Wert allein genügt nie: mehrere Meldungen hintereinander müssen ihn bestätigen, sonst beginnt die Prüfung von vorn.
    `samples`: [Zeit, Wert], jeder gilt bis zum nächsten. `rise`: der Anstieg in Prüfung, mit seinem Beginn, der letzten Meldung und ihrer Anzahl.
    """

    def __init__(self, data: dict[str, Any] | None = None) -> None:
        self.data = data if data is not None else {}
        self.data.setdefault("samples", [])
        self.data.setdefault("rise", None)

    def forget(self) -> None:
        """Nach einer Lücke: umgesteckt oder Batterie gewechselt sieht aus wie Giessen."""
        self.data.update(samples=[], rise=None)

    def feed(self, now: datetime, value: float, limits: list[float], points: float, last_watered: datetime | None, reported: datetime, confirm: int) -> dict[str, float] | None:
        """
        Neuer Wert oder Takt. `reported`: wann der Sensor zuletzt gemeldet hat, auch mit demselben Wert; `confirm`: so viele Meldungen braucht es.
        Liefert {"from", "to", "count"}, sobald ein Anstieg sicher ist.
        """
        samples: list[list[Any]] = self.data["samples"]
        if not samples or samples[-1][1] != value:
            samples.append([now.isoformat(), value])
        # Der erste Wert fällt weg, sobald sein Nachfolger älter als das Fenster ist
        while len(samples) > 1 and datetime.fromisoformat(samples[1][0]) <= now - SOAK_WINDOW:
            samples.pop(0)
        if last_watered is not None and now - last_watered < SOAK_SAME:
            # Gehört noch zum gleichen Giessen; ab jetzt zählt nur, was darüber hinausgeht
            self.data.update(samples=samples[-1:], rise=None)
            return None
        if (low := self._risen_from([item[1] for item in samples], limits, points)) is None:
            self.data["rise"] = None
            return None
        rise, stamp = self.data["rise"], reported.isoformat()
        if not isinstance(rise, dict):
            rise = {"at": now.isoformat(), "seen": stamp, "count": 1}
        elif rise["seen"] != stamp:
            rise = {**rise, "seen": stamp, "count": rise["count"] + 1}
        self.data["rise"] = rise
        held = now - datetime.fromisoformat(rise["at"])
        if (held < SOAK_HOLD or rise["count"] < confirm) and held < SOAK_SILENT:
            return None
        self.data.update(samples=samples[-1:], rise=None)
        return {"from": low, "to": value, "count": rise["count"]}

    @staticmethod
    def _risen_from(values: list[float], limits: list[float], points: float) -> float | None:
        """Der tiefste Wert, wenn der letzte deutlich darüber liegt."""
        value, low = values[-1], min(values)
        if not (value - low >= points or (value - low >= SOAK_SMALL and low < limits[0] and value >= limits[0] + slack("moisture", limits))):
            return None
        # Stand die Erde im gleichen Zeitraum schon fast so feucht, war das Tief eine Delle: Sensor herausgezogen und wieder eingesteckt, oder ein
        # Aussetzer. Von selbst trocknet kein Topf in vier Stunden so stark
        before = max(values[: values.index(low) + 1])
        return None if before - low >= SOAK_SMALL and value - before < points else low
