"""Nachgestellter Haushalt: Topfsensoren, Zeit und Pflanzen. Alle Werte sind erfunden."""

from __future__ import annotations

from datetime import timedelta
import io
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from PIL import Image
from pytest_homeassistant.common import MockConfigEntry, async_fire_time_changed

from custom_components.open_plantbook_panel.const import DATA_MANAGER, DOMAIN
from custom_components.open_plantbook_panel.manager import Manager
from custom_components.open_plantbook_panel.settings import PLANT

UNITS = {
    "moisture": ("moisture", "%"), "conductivity": ("conductivity", "μS/cm"), "temperature": ("temperature", "°C"), "soil_temperature": ("temperature", "°C"),
    "humidity": ("humidity", "%"), "illuminance": ("illuminance", "lx"), "co2": ("carbon_dioxide", "ppm"), "battery": ("battery", "%"),
}


class Garden:
    def __init__(self, hass: HomeAssistant, freezer, data: dict[str, str] | None = None) -> None:
        self.hass, self.freezer = hass, freezer
        self.entry = MockConfigEntry(domain=DOMAIN, title="Open Plantbook Panel", data=data or {})

    async def start(self) -> None:
        self.entry.add_to_hass(self.hass)
        assert await async_setup_component(self.hass, DOMAIN, {})
        await self.hass.async_block_till_done()

    async def restart(self) -> None:
        """Entladen und neu laden: was nicht gespeichert ist, ist weg."""
        assert await self.hass.config_entries.async_unload(self.entry.entry_id)
        assert await self.hass.config_entries.async_setup(self.entry.entry_id)
        await self.hass.async_block_till_done()

    @property
    def manager(self) -> Manager:
        return self.hass.data[DATA_MANAGER]

    async def plant(self, name: str = "Monstera", **options: Any) -> str:
        key = await self.manager.settings.async_add(PLANT({"name": name, **options}))
        await self.hass.async_block_till_done()
        return key

    async def change(self, key: str, **options: Any) -> None:
        await self.manager.settings.async_save_plant(key, PLANT({**self.manager.settings.plants[key], **options}))
        await self.hass.async_block_till_done()

    async def sense(self, kind: str, value: Any, pot: str = "topf") -> str:
        """Ein Sensor meldet einen Wert."""
        kind_class, unit = UNITS[kind]
        entity_id = f"sensor.{pot}_{kind}"
        self.hass.states.async_set(entity_id, str(value), {"device_class": kind_class, "unit_of_measurement": unit, "friendly_name": f"{pot} {kind}"})
        await self.hass.async_block_till_done()
        return entity_id

    async def wait(self, *, step: timedelta = timedelta(minutes=1), alive: tuple[str, ...] = (), **span: float) -> None:
        """Zeit vergeht im Takt von `step`. `alive`: diese Sensoren melden dabei denselben Wert weiter."""
        end = dt_util.utcnow() + timedelta(**span)
        while dt_util.utcnow() < end:
            self.freezer.tick(min(step, end - dt_util.utcnow()))
            for entity_id in alive:
                state = self.hass.states.get(entity_id)
                self.hass.states.async_set(entity_id, state.state, state.attributes)
            async_fire_time_changed(self.hass, dt_util.utcnow())
            await self.hass.async_block_till_done()

    def state(self, entity_id: str) -> str | None:
        found = self.hass.states.get(entity_id)
        return found.state if found else None

    def log(self, key: str) -> list[str]:
        return [f"{item['kind']}:{item['data'].get('reason') or item['data'].get('how') or ''}" for item in self.manager.log.entries(key)]


def jpeg(width: int = 40, height: int = 30, color: str = "green", kind: str = "JPEG", **options: Any) -> bytes:
    """Ein kleines Bild als Datei."""
    out = io.BytesIO()
    Image.new("RGB", (width, height), color).save(out, kind, **options)
    return out.getvalue()
