"""Gegossen und gedüngt bestätigen, auch von einer Dashboard-Karte aus."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .entity import PlantEntity, async_follow
from .manager import Manager

PARALLEL_UPDATES = 0
BUTTONS = {"watered": "water", "fertilized": "feed"}


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add: AddConfigEntryEntitiesCallback) -> None:
    async_follow(hass, entry, "button", async_add, lambda manager, key: [DoneButton(manager, key, name) for name in BUTTONS])


class DoneButton(PlantEntity, ButtonEntity):
    domain = "button"

    def __init__(self, manager: Manager, key: str, name: str) -> None:
        super().__init__(manager, key, name)
        self._kind = BUTTONS[name]

    async def async_press(self) -> None:
        self.manager.tracker.async_done(self.key, self._kind, how="button", user=self._context.user_id if self._context else None)
