"""
Lernt je Bodensensor, ab welchem Anstieg es Giessen ist (Wunsch des Nutzers).

Wie stark der Wert beim Giessen steigt, hängt von Topf, Erde und Lage des Fühlers ab: bei einer Pflanze 8 Punkte, bei der nächsten 50. Der gleiche Wert
für alle übersieht bei der einen das Giessen und hält bei der anderen eine Schwankung dafür. Gesucht wird in den gespeicherten Messwerten mit der tiefsten
Schwelle; danach zeigt sich, was davon Wasser war: es bleibt über den nächsten Tag im Topf, eine Schwankung durch Sonne oder Wärme ist bis dahin zurück.
"""

from __future__ import annotations

import asyncio
from bisect import bisect_left, bisect_right
from collections.abc import Iterable
from datetime import datetime, timedelta
import logging
import math
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .const import DETECT_CONFIRM, DETECT_POINTS
from .judge import SOAK_AIR, SOAK_SMALL, SOAK_WINDOW
from .log import HUMAN, Log
from .past import SAME, Point, load_parts, replay
from .settings import Settings
from .state import parse

_LOGGER = logging.getLogger(__name__)

EVERY = timedelta(hours=24)
# Älteres stammt oft aus einem anderen Topf oder von einer anderen Stelle des Fühlers
SPAN = timedelta(days=180)
# Ohne Schwankungen gibt es keinen Grund für mehr: auch ein Topf mit grossen Sprüngen bekommt einmal nur einen Schluck
USUAL, HIGHEST = 15, 30
# Ein einziges Giessen sagt noch nicht, was üblich ist
ENOUGH = 2
# Sonne und Wärme kommen jeden Tag. Was seltener war, ist ein Aussetzer oder Wasser, das gleich wieder ablief
OFTEN = 3
# Wasser ist einen Tag später noch da. Verglichen wird über eine ganze Nacht und einen Morgen, damit eine tägliche Schwankung ihr Tief hatte
LATER, UNTIL = timedelta(hours=10), timedelta(hours=26)
# So viel vom Anstieg muss dann noch da sein, mindestens aber STAYS Punkte
KEPT, STAYS = 0.25, 2
# Ohne Schwankungen: dieser Anteil eines eher kleinen Giessens. Darunter bleibt Luft für ein noch kleineres, darüber zählt nicht jedes Zittern
SHARE = 0.5
# Schwankungen fallen nicht jedes Mal gleich aus
MARGIN = 1.2
# Ein falsches Giessen beendet eine Erinnerung, obwohl die Erde trocken ist. Ein übersehenes trägt man nach
WORSE = 2


def learn(points: list[Point], now: datetime, watered: Iterable[datetime] = (), single: datetime | None = None) -> dict[str, Any]:
    """
    {"points", "small", "count", "from", "to", "wobble"}: die Schwelle, die kleinere beim Verlassen von "zu trocken", wie oft Wasser kam, um wie viele
    Punkte dabei, und die grösste Schwankung, die keines war. points ist None, solange es zu wenig zu lernen gibt. `watered`: von Menschen eingetragen, das gilt immer als Wasser.
    """
    values = [(at, value) for at, value in points if value is not None]
    times, by_hand = [at for at, _ in values], list(watered)

    def between(start: datetime, end: datetime) -> list[float]:
        return [value for _, value in values[bisect_left(times, start) : bisect_right(times, end)]]

    real, wobble = [], []
    # Wie tief die Grenzwerte liegen, ist bei der tiefsten Schwelle einerlei
    for item in replay(points, [0, 100], SOAK_SMALL, DETECT_CONFIRM, now, single):
        at = parse(item["at"])
        height = max([item["to"], *between(at, at + SOAK_WINDOW)]) - item["from"]
        # Fast null heisst Fühler in der Luft oder Aussetzer, das sagt über die Erde nichts
        later = [value for value in between(at + LATER, at + UNTIL) if value > SOAK_AIR]
        if any(abs(at - known) < SAME for known in by_hand) or (later and min(later) - item["from"] >= max(STAYS, KEPT * height)):
            real.append(height)
        elif later and min(later) - item["from"] < STAYS:
            wobble.append(height)
    real.sort()
    if len(wobble) < OFTEN:
        wobble = []
    found = {"points": None, "small": SOAK_SMALL, "count": len(real), "from": round(real[0]) if real else None, "to": round(real[-1]) if real else None, "wobble": round(max(wobble)) if wobble else None}
    if len(real) < ENOUGH and not wobble:
        return found
    aim = min(USUAL, SHARE * real[len(real) // 4]) if len(real) >= ENOUGH else DETECT_POINTS

    def cost(step: int) -> tuple[int, float]:
        return WORSE * sum(height * MARGIN >= step for height in wobble) + sum(height < step for height in real), abs(step - aim)

    points = min(range(SOAK_SMALL, HIGHEST + 1), key=cost)
    return {**found, "points": points, "small": min(points, max(SOAK_SMALL, math.ceil(MARGIN * max(wobble)))) if wobble else SOAK_SMALL}


def by_hand(log: Log, keys: Iterable[str]) -> list[datetime]:
    """Wann ein Mensch das Giessen eintrug oder bestätigte. Was der Sensor erkannte, beweist nicht, dass er recht hatte."""
    return [parse(item["data"].get("earlier") or item["at"]) for key in keys for item in log.entries(key) if item["kind"] == "watered" and item["data"].get("how") in HUMAN]


async def async_learn(hass: HomeAssistant, entity_id: str, watered: Iterable[datetime]) -> dict[str, Any]:
    """Aus dem gespeicherten Verlauf dieses Sensors. Nur mit geladenem Recorder aufrufen."""
    now = dt_util.utcnow()
    older, single = await load_parts(hass, entity_id, now, span=SPAN)
    # Die Rechnung braucht die Datenbank nicht und soll deren Thread nicht aufhalten
    return await hass.async_add_executor_job(learn, older + single, now, list(watered), single[0][0] if single else now)


class Thresholds:
    """Lernt beim Start, einmal am Tag, sofort bei einem neuen Sensor und auf Wunsch. Bis dahin und ohne Verlauf gilt der allgemeine Wert."""

    def __init__(self, hass: HomeAssistant, settings: Settings, log: Log) -> None:
        self.hass, self.settings, self.log = hass, settings, log
        self._known: dict[str, dict[str, Any]] = {}
        # Sensoren, zu denen ein Mensch seit dem Lernen etwas eingetragen hat
        self._stale: set[str] = set()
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

    @callback
    def _again_now(self, _: Any) -> None:
        self.async_wake(again=True)

    def _sensors(self) -> set[str]:
        return {entity_id for plant in self.settings.plants.values() if plant["detect"] and plant["detect_auto"] and (entity_id := plant["sensors"].get("moisture"))}

    @callback
    def async_wake(self, *, again: bool = False, stale: str | None = None) -> None:
        """Neue Sensoren lernen, dazu den Sensor `stale`, mit `again` alle. Bis dahin gilt weiter, was bekannt ist."""
        self._again |= again
        if stale:
            self._stale.add(stale)
        if self._unsubs and not self._running and "recorder" in self.hass.config.components and (self._again or self._sensors() & self._stale or self._sensors() - set(self._known)):
            self._running = True
            self._task = self.hass.async_create_background_task(self._run(), "open_plantbook_panel threshold", eager_start=False)

    async def _run(self) -> None:
        wanted, again, stale, self._again, self._stale = self._sensors(), self._again, self._stale, False, set()
        try:
            self._known = {entity_id: found for entity_id, found in self._known.items() if entity_id in wanted}
            for entity_id in sorted(wanted if again else (wanted & stale) | (wanted - set(self._known))):
                try:
                    await self.async_ask(entity_id)
                except Exception as err:  # noqa: BLE001 - dann gilt der bisherige oder der allgemeine Wert
                    self._known.setdefault(entity_id, {"points": None})
                    _LOGGER.warning("The threshold for watering could not be learned: %s", type(err).__name__)
        finally:
            self._running = False
        self.async_wake()  # inzwischen kam vielleicht eine Pflanze dazu

    async def async_ask(self, entity_id: str) -> dict[str, Any]:
        """Jetzt lernen, auch für einen Sensor, der noch zu keiner gespeicherten Pflanze gehört. Das Ergebnis gilt sofort."""
        keys = [key for key, plant in self.settings.plants.items() if plant["sensors"].get("moisture") == entity_id]
        found = {**await async_learn(self.hass, entity_id, by_hand(self.log, keys)), "at": dt_util.utcnow().isoformat()}
        if keys:
            self._known[entity_id] = found
        return found

    def known(self, entity_id: str) -> dict[str, Any] | None:
        """Was zuletzt gelernt wurde und jetzt gilt; None, wenn es noch nichts gibt."""
        return found if (found := self._known.get(entity_id)) and "at" in found else None

    async def async_past(self, plant: dict[str, Any]) -> tuple[int, int]:
        """
        Die Schwelle für vergangenes Giessen: Zuerst wird gelernt, auch wenn die Pflanze eben erst dazukam. Gibt der Verlauf noch nichts her, zeigt die
        tiefste Schwelle lieber zu viel. Hier entscheidet ein Mensch, was davon eingetragen wird, und genau daraus lernt die Pflanze danach.
        """
        if plant["detect_auto"] and "recorder" in self.hass.config.components and (entity_id := plant["sensors"].get("moisture")):
            if not (await self.async_ask(entity_id))["points"]:
                return SOAK_SMALL, SOAK_SMALL
        return self.of(plant)

    def of(self, plant: dict[str, Any]) -> tuple[int, int]:
        """Die Schwelle dieser Pflanze und die kleinere beim Verlassen von "zu trocken"."""
        if not plant["detect_auto"]:
            return plant["detect_points"], SOAK_SMALL
        found = self._known.get(plant["sensors"].get("moisture"), {})
        return (found["points"], found["small"]) if found.get("points") else (DETECT_POINTS, SOAK_SMALL)
