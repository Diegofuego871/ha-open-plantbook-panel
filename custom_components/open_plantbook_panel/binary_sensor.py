"""Braucht die Pflanze jemanden? Für einfache Automationen."""

from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .entity import PlantEntity, async_follow
from .manager import Manager

PARALLEL_UPDATES = 0


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add: AddConfigEntryEntitiesCallback) -> None:
    async_follow(hass, entry, "binary_sensor", async_add, lambda manager, key: [ProblemSensor(manager, key), CareSensor(manager, key)])


class ProblemSensor(PlantEntity, BinarySensorEntity):
    domain = "binary_sensor"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, manager: Manager, key: str) -> None:
        super().__init__(manager, key, "problem")

    @property
    def is_on(self) -> bool | None:
        # Ohne Messwerte weiss es niemand: weder "ok" noch "Problem"
        return {"ok": False, "problem": True}.get(self.manager.tracker.status(self.key))


class CareSensor(PlantEntity, BinarySensorEntity):
    domain = "binary_sensor"

    def __init__(self, manager: Manager, key: str) -> None:
        super().__init__(manager, key, "care_due")

    @property
    def is_on(self) -> bool:
        return any(task["due"] for task in self.manager.tracker.tasks(self.key))
