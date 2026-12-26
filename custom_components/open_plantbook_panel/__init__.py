"""Open Plantbook Panel: Pflanzen überwachen, mit Arten aus OpenPlantbook, eigenem Panel, Mitteilungen und Erinnerungen."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, device_registry as dr
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from . import log, settings, state
from .const import DATA_MANAGER, DOMAIN
from .manager import Manager

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = [Platform.BINARY_SENSOR, Platform.BUTTON, Platform.NUMBER, Platform.SENSOR]

type PanelConfigEntry = ConfigEntry[Manager]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    return True


async def async_setup_entry(hass: HomeAssistant, entry: PanelConfigEntry) -> bool:
    manager = Manager(hass, entry, str((await async_get_integration(hass, DOMAIN)).version))
    await manager.async_start()
    entry.runtime_data = hass.data[DATA_MANAGER] = manager
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: PanelConfigEntry) -> bool:
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    await hass.data.pop(DATA_MANAGER).async_stop()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    for store in (settings, state, log):
        await store.async_remove(hass)


async def async_remove_config_entry_device(hass: HomeAssistant, entry: PanelConfigEntry, device: dr.DeviceEntry) -> bool:
    """Eine Pflanze lässt sich auch auf ihrer Geräteseite löschen. Das Gerät für das ganze Haus bleibt."""
    manager = entry.runtime_data
    if (key := manager.key_of(device)) not in manager.settings.plants:
        return False
    await manager.async_remove_plant(key)
    return True
