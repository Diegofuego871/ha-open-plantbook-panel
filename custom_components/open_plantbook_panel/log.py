"""Protokoll je Pflanze: gegossen, gedüngt, Probleme, Ausfälle, Mitteilungen. Nach einem Jahr verschwindet ein Eintrag von selbst, bei mehr als LOG_MAX der älteste."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import logging
from typing import Any
from uuid import uuid4

import voluptuous as vol

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import LOG_DAYS, LOG_MAX, STORE_LOG
from .state import parse

_LOGGER = logging.getLogger(__name__)

# done: Aufgabe erledigt, start/end: ein Problem beginnt oder endet, sent: Mitteilung verschickt
KINDS = ("added", "watered", "fertilized", "done", "start", "end", "sent")


def _stamp(value: Any) -> str:
    if parse(value) is None:
        raise vol.Invalid("invalid time")
    return value

# Diese Einträge hat ein Mensch gemacht oder bestätigt. Was der Sensor erkannte, beweist nicht, dass er recht hatte; über "entity" giesst oft eine Automation
HUMAN = ("panel", "message", "todo", "history")

ENTRY = vol.Schema(
    {
        vol.Required("id"): str, vol.Required("at"): _stamp, vol.Required("kind"): vol.In(KINDS),
        # Grund, Messwerte und Herkunft; das Panel macht daraus einen Satz in seiner Sprache
        vol.Optional("data", default=dict): dict,
        # Kennung des Benutzers, nie sein Name: der wird erst für Administratoren eingesetzt
        vol.Optional("user", default=None): vol.Any(None, str),
    }
)


class Log:
    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, list[dict[str, Any]]]] = Store(hass, 1, STORE_LOG)
        self._entries: dict[str, list[dict[str, Any]]] = {}
        self._pruned: datetime | None = None
        # Nach jedem Giessen, das dazukommt oder wieder verschwindet; die Schätzung der Tage hört hier zu
        self.on_watered: Callable[[str], None] = lambda key: None

    async def async_load(self) -> None:
        for key, items in (await self._store.async_load() or {}).items():
            for item in items if isinstance(items, list) else ():
                try:
                    self._entries.setdefault(key, []).append(ENTRY(item))
                except vol.Invalid:
                    _LOGGER.warning("One damaged entry of the log was dropped")

    async def async_stop(self) -> None:
        # Sofort schreiben: ein verzögerter Termin legte die Datei nach dem Entfernen wieder an
        await self._store.async_save(self._entries)

    def entries(self, key: str) -> list[dict[str, Any]]:
        """Ältester zuerst."""
        return self._entries.get(key, [])

    def since(self, key: str) -> datetime:
        """Ab wann das Protokoll vollständig ist. Davor kann etwas geschehen sein, das inzwischen herausgefallen ist."""
        found, oldest = self.entries(key), dt_util.utcnow() - timedelta(days=LOG_DAYS)
        return max(oldest, parse(found[0]["at"])) if len(found) >= LOG_MAX else oldest

    @callback
    def _save(self) -> None:
        self._store.async_delay_save(lambda: self._entries, 5)

    @callback
    def async_add(self, key: str, kind: str, *, user: str | None = None, **data: Any) -> str:
        entry = {"id": uuid4().hex, "at": dt_util.utcnow().isoformat(), "kind": kind, "data": data, "user": user}
        self._entries[key] = [*self.entries(key), entry][-LOG_MAX:]
        self._save()
        if kind == "watered":
            self.on_watered(key)
        return entry["id"]

    def get(self, key: str, entry_id: str) -> dict[str, Any] | None:
        return next((item for item in self.entries(key) if item["id"] == entry_id), None)

    @callback
    def async_drop(self, key: str, entry_id: str) -> None:
        gone = self.get(key, entry_id)
        self._entries[key] = [item for item in self.entries(key) if item["id"] != entry_id]
        self._save()
        if gone and gone["kind"] == "watered":
            self.on_watered(key)

    @callback
    def async_forget(self, key: str) -> None:
        if self._entries.pop(key, None) is not None:
            self._save()

    @callback
    def async_prune(self) -> None:
        now = dt_util.utcnow()
        if self._pruned is not None and now - self._pruned < timedelta(days=1):
            return
        self._pruned, limit = now, (now - timedelta(days=LOG_DAYS))
        kept = {key: [item for item in items if parse(item["at"]) > limit] for key, items in self._entries.items()}
        if kept != self._entries:
            self._entries = kept
            self._save()


async def async_remove(hass: HomeAssistant) -> None:
    await Store(hass, 1, STORE_LOG).async_remove()
