"""Die Grenzwerte als Entitäten, je Messwert mit Sensor zwei."""

from __future__ import annotations

from typing import Any

from homeassistant.components.number import NumberDeviceClass, NumberEntity, NumberMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN, METRICS
from .entity import PlantEntity, async_follow
from .manager import Manager

PARALLEL_UPDATES = 0
# Nur Temperatur braucht eine Geräteklasse: Home Assistant rechnet damit in °F um, wo das eingestellt ist
CLASSES = {"temperature": NumberDeviceClass.TEMPERATURE, "soil_temperature": NumberDeviceClass.TEMPERATURE}


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add: AddConfigEntryEntitiesCallback) -> None:
    async_follow(hass, entry, "number", async_add, lambda manager, key: [LimitNumber(manager, key, metric, side) for metric in manager.settings.plants[key]["sensors"] for side in ("min", "max")])


class LimitNumber(PlantEntity, NumberEntity):
    domain = "number"
    _attr_entity_category = EntityCategory.CONFIG
    _attr_mode = NumberMode.BOX

    def __init__(self, manager: Manager, key: str, metric: str, side: str) -> None:
        super().__init__(manager, key, f"{metric}_{side}")
        about = METRICS[metric]
        self.metric, self.index = metric, 0 if side == "min" else 1
        self._attr_native_min_value, self._attr_native_max_value, self._attr_native_step = about.low, about.high, about.step
        self._attr_native_unit_of_measurement, self._attr_device_class = about.unit, CLASSES.get(metric)

    @property
    def available(self) -> bool:
        return super().available and self.metric in self.manager.settings.plants[self.key]["limits"]

    @property
    def native_value(self) -> float:
        return self.manager.settings.plants[self.key]["limits"][self.metric][self.index]

    async def async_set_native_value(self, value: float) -> None:
        def change(plant: dict[str, Any]) -> None:
            # Erst hier lesen, unter der Sperre: eine Szene setzt Minimum und Maximum gleichzeitig
            limits = plant["limits"][self.metric]
            limits[self.index] = value
            if limits[0] >= limits[1]:
                raise ServiceValidationError(translation_domain=DOMAIN, translation_key="limits_crossed")

        await self.manager.settings.async_change(self.key, change)
