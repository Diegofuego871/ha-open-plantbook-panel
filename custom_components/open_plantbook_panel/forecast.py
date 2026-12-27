"""
Schätzt, in wie vielen Tagen die Erde den Mindestwert erreicht. Reine Rechnung am Anfang, der Umgang mit Home Assistant am Ende.

1. Verluste: um wie viel fiel die Feuchte jeweils in 24 Stunden? Über einen ganzen Tag hinweg heben sich Tag und Nacht auf, viele Sensoren
   schwanken mit der Temperatur um mehr, als ein Topf an einem Tag verliert.
2. Üblich: wie viel verliert dieser Topf bei welcher Feuchte? Nasse Erde trocknet schneller als fast trockene.
3. Zurzeit: das Verhältnis der letzten Tage zum Üblichen bei gleicher Feuchte. Darin steckt das Wetter, und es gilt nach dem Giessen weiter.

Zu wenig Werte ergeben keine Zahl statt einer geratenen.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import logging
import math
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .judge import SOAK_SMALL, SOAK_WINDOW
from .past import Point, load
from .settings import Settings

_LOGGER = logging.getLogger(__name__)

SPAN = timedelta(days=60)
EVERY = timedelta(hours=1)
# Stunden nach dem Giessen, in denen Wasser nur abläuft und sich verteilt
SETTLE = 12
# So weit zurück gilt ein Anstieg als Giessen, in Stunden
RISE = SOAK_WINDOW // timedelta(hours=1)
# So viele Stunden darf ein Wert fehlen, bevor der Abschnitt endet
HOLE = 12
# Halbwertszeit des Einflusses, in Tagen: nach anderthalb Tagen zählt ein Wert noch halb
RECENT = 1.5
# Umkreis in Prozentpunkten, in dem ein früherer Verlust als "gleiche Feuchte" zählt. Grösser läge die Schätzung nahe am Mindestwert zu tief
NEAR = 4.0
# Darunter lässt sich über den Verlust nichts sagen: ein Tag voller Vergleiche und zwei Punkte Abfall
ENOUGH_HOURS, ENOUGH_LOSS = 24, 2.0
# Ungenauigkeit eines Sensors mit ganzen Prozenten
COARSE = 0.5
LONGEST = 60

type Loss = tuple[float, float, float]


def hourly(points: list[Point], now: datetime) -> list[float | None]:
    """Ein Wert je Stunde, der letzte ist die laufende. Ein Wert gilt, bis der nächste kommt: manche Sensoren melden nur Änderungen."""
    if not points:
        return []
    count = int((now - points[0][0]) / timedelta(hours=1)) + 1
    sums: list[list[float]] = [[] for _ in range(count)]
    out = [False] * count
    for at, value in points:
        i = count - 1 - int((now - at) / timedelta(hours=1))
        if value is None:
            out[i] = True
        else:
            out[i] = False
            sums[i].append(value)
    found: list[float | None] = []
    last: float | None = None
    for values, gone in zip(sums, out, strict=True):
        found.append(sum(values) / len(values) if values else last)
        last = None if gone else values[-1] if values else last
    return found


def losses(hours: list[float | None]) -> list[Loss]:
    """(Tage her, Feuchte dazwischen, Verlust in 24 Stunden) für jede Stunde, vor der 24 Stunden lang nur getrocknet wurde."""
    parts: list[list[tuple[int, float]]] = [[]]
    for i, value in enumerate(hours):
        if value is None:
            continue
        # Giessen steigt innert Stunden an. Verglichen mit dem Tiefstwert von gestern sähe auch der Tagesgang eines Sensors so aus
        if parts[-1] and (i - parts[-1][-1][0] > HOLE or value - min(before for _, before in parts[-1][-RISE:]) >= SOAK_SMALL):
            parts.append([])
        parts[-1].append((i, value))
    found = []
    for n, part in enumerate(parts):
        part = part[SETTLE:] if n else part
        # Mittel über fünf Stunden: ein Sensor mit ganzen Prozenten springt sonst
        smooth = {part[j][0]: sum(value for _, value in part[max(0, j - 2) : j + 3]) / len(part[max(0, j - 2) : j + 3]) for j in range(len(part))}
        found += [((len(hours) - 1 - i) / 24, (smooth[i - 24] + value) / 2, smooth[i - 24] - value) for i, value in smooth.items() if i - 24 in smooth]
    return found


def learn(points: list[Point], now: datetime) -> list[float] | None:
    """Verlust je Tag bei 0, 1, … 100 % Feuchte, so wie er zurzeit zu erwarten ist. None: zu wenig Werte."""
    known = losses(hourly(points, now))
    if len(known) < ENOUGH_HOURS or sum(loss for _, _, loss in known) / 24 < ENOUGH_LOSS:
        return None

    lowest = min(at for _, at, _ in known)

    def usual(level: float) -> float:
        # Fern von allem Bekannten gilt das Nächstliegende: der kleinste Abstand wird abgezogen, damit nie alle Gewichte verschwinden
        gap = min(abs(at - level) for _, at, _ in known)
        weights = [math.exp(-(((abs(at - level) - gap) / NEAR) ** 2)) for _, at, _ in known]
        # So trocken war es noch nie, etwa bei einer neuen Pflanze: Je weniger Wasser in der Erde ist, desto langsamer geht es weg
        drier = min(1.0, level / lowest) if lowest > 0 else 1.0
        return drier * sum(w * loss for w, (_, _, loss) in zip(weights, known, strict=True)) / sum(weights)

    table = [max(0.0, usual(level)) for level in range(101)]
    weights = [0.5 ** (ago / RECENT) for ago, _, _ in known]
    expected = sum(w * table[round(min(100.0, max(0.0, level)))] for w, (_, level, _) in zip(weights, known, strict=True))
    measured = sum(w * loss for w, (_, _, loss) in zip(weights, known, strict=True))
    if expected <= 0:
        return None
    # Viele Sensoren melden ganze Prozente. Fiel die Feuchte zuletzt kaum, wäre das Verhältnis Zufall: dann zählt eher das Übliche
    sure = (seen := expected / 24) / (seen + COARSE)
    factor = min(3.0, max(0.33, measured / expected)) ** sure
    return [loss * factor for loss in table]


def days_until(table: list[float], value: float, limit: float) -> float | None:
    """Tage, bis die Feuchte von `value` auf `limit` gefallen ist. None: länger als LONGEST, das wäre geraten."""
    days, at = 0.0, value
    while at > limit:
        step = min(1.0, at - limit)
        loss = table[round(min(100.0, max(0.0, at - step / 2)))]
        if loss <= 0 or (days := days + step / loss) > LONGEST:
            return None
        at -= step
    return days


class Forecast:
    """Lernt stündlich aus dem Verlauf. Dazwischen rechnet jede neue Feuchte sofort mit dem Gelernten."""

    def __init__(self, hass: HomeAssistant, settings: Settings, changed: CALLBACK_TYPE) -> None:
        self.hass, self.settings, self._changed = hass, settings, changed
        self._tables: dict[str, list[float] | None] = {}
        self._unsubs: list[CALLBACK_TYPE] = []
        self._task: asyncio.Task[None] | None = None
        self._running = self._again = False

    @callback
    def async_start(self) -> None:
        self._unsubs = [async_track_time_interval(self.hass, self._again_now, EVERY)]
        # Erst danach: Läuft Home Assistant schon, lernt das sofort, und async_wake() tut ohne _unsubs nichts
        self._unsubs.append(async_at_started(self.hass, self._again_now))

    @callback
    def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        if self._task:
            self._task.cancel()

    def _sensors(self) -> set[str]:
        return {entity_id for plant in self.settings.plants.values() if (entity_id := plant["sensors"].get("moisture"))}

    @callback
    def _again_now(self, _: Any) -> None:
        # Als @callback und nicht als lambda: das liefe in einem anderen Thread
        self.async_wake(again=True)

    @callback
    def async_wake(self, *, again: bool = False) -> None:
        """Neue Sensoren sofort lernen, mit `again` alle."""
        self._again |= again
        if self._unsubs and not self._running and "recorder" in self.hass.config.components and (self._again or self._sensors() - set(self._tables)):
            self._running = True
            self._task = self.hass.async_create_background_task(self._run(), "open_plantbook_panel forecast", eager_start=False)

    async def _run(self) -> None:
        wanted, again, self._again = self._sensors(), self._again, False
        try:
            self._tables = {entity_id: table for entity_id, table in self._tables.items() if entity_id in wanted}
            for entity_id in sorted(wanted if again else wanted - set(self._tables)):
                now = dt_util.utcnow()
                try:
                    points = await load(self.hass, entity_id, now, detailed=timedelta(days=3), span=SPAN)
                    self._tables[entity_id] = await self.hass.async_add_executor_job(learn, points, now)
                except Exception as err:  # noqa: BLE001 - eine Schätzung darf nie etwas anderes stören
                    self._tables[entity_id] = None
                    _LOGGER.warning("The drying of the soil could not be estimated: %s", type(err).__name__)
        finally:
            self._running = False
        self._changed()
        self.async_wake()  # inzwischen kam vielleicht eine Pflanze dazu

    def of(self, plant: dict[str, Any], reading: dict[str, Any] | None) -> dict[str, float | None] | None:
        """{"days", "rate"}: Tage bis zum Mindestwert (None: mehr als LONGEST) und Verlust je Tag bei der jetzigen Feuchte. None: nicht zu schätzen."""
        if not reading or reading["value"] is None or reading["value"] <= reading["min"] or not (table := self._tables.get(plant["sensors"]["moisture"])):
            return None
        days = days_until(table, reading["value"], reading["min"])
        return {"days": None if days is None else round(days, 1), "rate": round(table[round(reading["value"])], 1)}
