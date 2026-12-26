"""Zustand, Grund, letzte und nächste Pflege, dazu die Daten der Dashboard-Karte."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorEntityDescription, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import MATCH_ALL, EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .entity import HouseEntity, PlantEntity, async_follow
from .manager import Manager
from .state import parse
from .tracker import REASONS

PARALLEL_UPDATES = 0


@dataclass(frozen=True, kw_only=True)
class Description(SensorEntityDescription):
    value: Callable[[Manager, str], str | datetime | None]
    attributes: Callable[[Manager, str], dict[str, Any]] | None = None


def _reason(manager: Manager, key: str) -> str:
    return next(iter(_reasons(manager, key)), "none")


def _reasons(manager: Manager, key: str) -> list[str]:
    return [*manager.tracker.problems(key), *(["no_data"] if manager.tracker.lost(key) else [])]


def _next(manager: Manager, key: str) -> datetime | None:
    return next((parse(task["next"]) for task in manager.tracker.tasks(key)), None)


SENSORS = (
    Description(
        key="status", device_class=SensorDeviceClass.ENUM, options=["ok", "problem", "no_data"], value=lambda manager, key: manager.tracker.status(key),
    ),
    Description(
        key="reason", device_class=SensorDeviceClass.ENUM, options=["none", *REASONS, "no_data"], value=_reason,
        attributes=lambda manager, key: {"reasons": _reasons(manager, key), "missing": manager.tracker.lost(key), "battery_low": "battery" in manager.states.of(key)["conditions"]},
    ),
    Description(key="last_watered", device_class=SensorDeviceClass.TIMESTAMP, value=lambda manager, key: parse(manager.states.of(key)["watered"])),
    Description(key="last_fertilized", device_class=SensorDeviceClass.TIMESTAMP, value=lambda manager, key: parse(manager.states.of(key)["fertilized"])),
    Description(
        key="next_care", device_class=SensorDeviceClass.TIMESTAMP, value=_next,
        attributes=lambda manager, key: {"tasks": [{name: task[name] for name in ("kind", "name", "next", "due")} for task in manager.tracker.tasks(key)]},
    ),
)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add: AddConfigEntryEntitiesCallback) -> None:
    async_follow(
        hass, entry, "sensor", async_add, lambda manager, key: [*(PlantSensor(manager, key, description) for description in SENSORS), CardSensor(manager, key)],
        [
            CountSensor(entry.runtime_data, "problems", "plants_with_problem", lambda manager, key: manager.tracker.status(key) == "problem"),
            CountSensor(entry.runtime_data, "care_due", "plants_care_due", lambda manager, key: any(task["due"] for task in manager.tracker.tasks(key))),
            CountSensor(entry.runtime_data, "no_data", "plants_without_data", lambda manager, key: bool(manager.tracker.lost(key))),
        ],
    )


class PlantSensor(PlantEntity, SensorEntity):
    domain = "sensor"
    entity_description: Description

    def __init__(self, manager: Manager, key: str, description: Description) -> None:
        self.entity_description = description
        super().__init__(manager, key, description.key)

    @property
    def native_value(self) -> str | datetime | None:
        return self.entity_description.value(self.manager, self.key)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        attributes = self.entity_description.attributes
        return attributes(self.manager, self.key) if attributes else None


class CardSensor(PlantEntity, SensorEntity):
    """Alles, was die Dashboard-Karte zeichnet. Zustand ist der Name, die Daten stehen in den Attributen und nie in der Datenbank."""

    domain = "sensor"
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _unrecorded_attributes = frozenset({MATCH_ALL})

    def __init__(self, manager: Manager, key: str) -> None:
        super().__init__(manager, key, "card")

    @property
    def native_value(self) -> str:
        return self.manager.settings.plants[self.key]["name"]

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"plant": self.manager.view(self.key)}


class CountSensor(HouseEntity, SensorEntity):
    """Zählt Pflanzen übers ganze Haus und nennt sie."""

    domain = "sensor"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, manager: Manager, name: str, object_id: str, counts: Callable[[Manager, str], bool]) -> None:
        super().__init__(manager, name, object_id)
        self._counts = counts

    @property
    def _found(self) -> list[str]:
        return [plant["name"] for key, plant in self.manager.settings.plants.items() if self._counts(self.manager, key)]

    @property
    def native_value(self) -> int:
        return len(self._found)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"plants": self._found}
