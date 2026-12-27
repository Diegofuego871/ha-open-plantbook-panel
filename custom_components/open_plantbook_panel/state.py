"""Was sich von selbst ändert: laufende Probleme, letzter Wert, letztes Giessen, erledigte Aufgaben. Überlebt einen Neustart."""

from __future__ import annotations

from datetime import datetime
import logging
from typing import Any

import voluptuous as vol

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import STORE_STATE

_LOGGER = logging.getLogger(__name__)


def parse(value: Any) -> datetime | None:
    found = dt_util.parse_datetime(value) if isinstance(value, str) else None
    return found if found is not None and found.tzinfo is not None else None


def _stamp(value: Any) -> str:
    if parse(value) is None:
        raise vol.Invalid("invalid time")
    return value


WHEN = vol.Any(None, _stamp)
NUMBER = vol.Any(int, float)
# Je Empfänger, weil jede Person ihre eigenen Zeiten haben kann. Wer hier fehlt, für den gilt der gemeinsame Stand darüber
BY = {vol.Optional("by", default=dict): {str: vol.Schema({vol.Required("told"): WHEN, vol.Required("count"): int})}}
# told: wann zuletzt gemeldet, count: wie oft. acked: jemand hat "Gegossen" oder "Erledigt" gedrückt
CONDITION = vol.Schema(
    {
        vol.Required("since"): _stamp, vol.Optional("limit", default=None): vol.Any(None, NUMBER), vol.Optional("told", default=None): WHEN, vol.Optional("count", default=0): int,
        vol.Optional("acked", default=None): WHEN, vol.Optional("logged", default=False): bool,
        # Wann ein Ausfall bemerkt wurde; since ist dort die letzte Meldung des Sensors
        vol.Optional("seen", default=None): WHEN,
        **BY,
    }
)
# next: der erste Termin, wenn ihn jemand selbst gewählt hat. Mit der ersten Erledigung fällt er weg, dann zählt wieder der Abstand ab `last`
TASK = vol.Schema(
    {vol.Required("last"): _stamp, vol.Optional("next", default=None): WHEN, vol.Optional("told", default=None): WHEN, vol.Optional("count", default=0): int, **BY}
)
SOAK = vol.Schema(
    {
        vol.Optional("samples"): [vol.ExactSequence([_stamp, NUMBER])],
        vol.Optional("rise"): vol.Any(None, {vol.Required("at"): _stamp, vol.Required("seen"): _stamp, vol.Required("count"): int}),
    }
)


def _soak(value: Any) -> dict[str, Any]:
    """Der Verlauf der letzten Stunden für die Giess-Erkennung (judge.py). Beschädigt beginnt sie von vorn, der Rest der Pflanze bleibt."""
    try:
        return SOAK(value)
    except vol.Invalid:
        return {}


STATE = vol.Schema(
    {
        # Ein Eintrag je laufendem Problem: "<messwert>_low", "<messwert>_high", "battery", "lost"
        vol.Optional("conditions", default=dict): {str: CONDITION},
        # Letzter gültiger Wert je Messwert
        vol.Optional("last", default=dict): {str: NUMBER},
        # Seit wann ein Messwert fehlt
        vol.Optional("gone", default=dict): {str: _stamp},
        vol.Optional("tasks", default=dict): {str: TASK},
        vol.Optional("watered", default=None): WHEN,
        vol.Optional("fertilized", default=None): WHEN,
        vol.Optional("soak", default=dict): _soak,
        # "Später erinnern": bis dann kommt für diese Pflanze nichts
        vol.Optional("snoozed", default=None): WHEN,
    }
)

HOUSE = vol.Schema({vol.Optional("shown", default=dict): {str: vol.Schema({vol.Required("bundle"): [str], vol.Required("single"): [str]})}})


class States:
    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, 1, STORE_STATE)
        self.plants: dict[str, dict[str, Any]] = {}
        # Für das ganze Haus: welche Mitteilungen auf welchem Empfänger stehen (notifier.py)
        self.house: dict[str, Any] = {}
        # Etwas Wichtiges wartet auf das Schreiben
        self._soon = False

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        for key, value in (data.get("plants") or {}).items():
            try:
                self.plants[key] = STATE(value)
            except vol.Invalid:
                _LOGGER.warning("The damaged state of one plant was dropped; it is judged anew")
        try:
            self.house = HOUSE(data.get("house") or {})
        except vol.Invalid:
            _LOGGER.warning("The damaged list of sent notifications was dropped")

    def of(self, key: str) -> dict[str, Any]:
        return self.plants.setdefault(key, STATE({}))

    @callback
    def async_forget(self, key: str) -> None:
        if self.plants.pop(key, None) is not None:
            self.async_save()

    def _data(self) -> dict[str, Any]:
        self._soon = False
        return {"plants": self.plants, "house": self.house}

    @callback
    def async_save(self, delay: float = 1) -> None:
        # Der Speicher von Home Assistant schiebt einen wartenden Termin auf die neue Frist hinaus: Messwerte hielten sonst "Gegossen" stundenlang auf.
        # Geschrieben wird ohnehin immer alles
        if self._soon and delay > 1:
            return
        self._soon = delay <= 1
        self._store.async_delay_save(self._data, delay)

    async def async_save_now(self) -> None:
        """Vor jedem Senden: was gemeldet wird, ist zuerst gespeichert. Stürzt Home Assistant ab, fällt eine Mitteilung aus, statt doppelt zu kommen."""
        await self._store.async_save(self._data())


async def async_remove(hass: HomeAssistant) -> None:
    await Store(hass, 1, STORE_STATE).async_remove()
