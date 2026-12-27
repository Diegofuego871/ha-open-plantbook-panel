"""Open Plantbook Panel: Pflanzen überwachen, mit Arten aus OpenPlantbook, eigenem Panel, Mitteilungen und Erinnerungen."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, device_registry as dr
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from . import book, log, pictures, settings, state, translate, websocket_api
from .const import DATA_MANAGER, DOMAIN
from .manager import Manager
from .panel import async_register_files, async_register_panel, async_remove_panel

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = [Platform.BINARY_SENSOR, Platform.BUTTON, Platform.NUMBER, Platform.SENSOR, Platform.TODO]

type PanelConfigEntry = ConfigEntry[Manager]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Befehle und Bilder gelten für das ganze Haus und lassen sich nicht abmelden: einmal je Lauf. Ohne Eintrag antworten sie "not_loaded"."""
    websocket_api.async_register(hass)
    hass.http.register_view(pictures.UploadView())
    hass.http.register_view(pictures.PictureView())
    return True


async def async_setup_entry(hass: HomeAssistant, entry: PanelConfigEntry) -> bool:
    # Vor allem anderen: scheitert es, ist noch nichts gestartet
    await async_register_files(hass)
    manager = Manager(hass, entry, str((await async_get_integration(hass, DOMAIN)).version))
    try:
        await manager.async_start()
        entry.runtime_data = hass.data[DATA_MANAGER] = manager
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
        await async_register_panel(hass)
    except BaseException:
        # Sonst liefe dieser Verwalter weiter, und nach dem nächsten Laden käme jede Mitteilung doppelt
        if hass.data.pop(DATA_MANAGER, None) is not None:
            # Blieben die Plattformen geladen, hingen ihre Entitäten nach dem nächsten Laden noch am gestoppten Verwalter
            await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
        await manager.async_stop()
        raise
    return True


async def async_unload_entry(hass: HomeAssistant, entry: PanelConfigEntry) -> bool:
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    async_remove_panel(hass)
    await hass.data.pop(DATA_MANAGER).async_stop()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    for store in (settings, state, log, book, pictures, translate):
        await store.async_remove(hass)


async def async_remove_config_entry_device(hass: HomeAssistant, entry: PanelConfigEntry, device: dr.DeviceEntry) -> bool:
    """Eine Pflanze lässt sich auch auf ihrer Geräteseite löschen. Das Gerät für das ganze Haus bleibt."""
    manager = entry.runtime_data
    if (key := manager.key_of(device)) not in manager.settings.plants:
        return False
    await manager.async_remove_plant(key)
    return True
