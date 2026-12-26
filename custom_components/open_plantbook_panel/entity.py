"""Gemeinsames aller Entitäten: feste Entity-IDs in jeder Sprache, Nachführen bei neuen und entfernten Pflanzen."""

from __future__ import annotations

from collections.abc import Callable, Iterable

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN, SIGNAL_CHANGED, SIGNAL_SYNC
from .manager import HOUSE, Manager


class PanelEntity(Entity):
    """Eine Entität, die ihren Stand vom Verwalter bekommt."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, manager: Manager, owner: str, name: str, entity_id: str) -> None:
        self.manager, self.key = manager, owner
        self._attr_translation_key = name
        self._attr_unique_id = f"{owner}_{name}"
        # Der Vorschlag gilt nur beim ersten Anlegen. Ohne ihn hinge die Entity-ID von der Sprache ab
        self.entity_id = entity_id
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, owner)})

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_CHANGED, self._update))

    @callback
    def _update(self) -> None:
        if self.available:
            self.async_write_ha_state()


class PlantEntity(PanelEntity):
    domain: str

    def __init__(self, manager: Manager, key: str, name: str) -> None:
        super().__init__(manager, key, name, f"{self.domain}.plant_{manager.settings.slugs[key]}_{name}")

    @property
    def available(self) -> bool:
        return self.key in self.manager.settings.plants


class HouseEntity(PanelEntity):
    domain: str

    def __init__(self, manager: Manager, name: str, object_id: str) -> None:
        super().__init__(manager, HOUSE, name, f"{self.domain}.{object_id}")


@callback
def async_follow(
    hass: HomeAssistant, entry: ConfigEntry, domain: str, async_add: AddConfigEntryEntitiesCallback, build: Callable[[Manager, str], Iterable[PlantEntity]], house: Iterable[HouseEntity] = ()
) -> None:
    """Legt an, was zu den Pflanzen gehört, und entfernt aus der Registry, was es nicht mehr gibt. Nur eigene Entitäten."""
    manager: Manager = entry.runtime_data
    known: set[str] = set()

    @callback
    def sync(first: Iterable[HouseEntity] = ()) -> None:
        nonlocal known
        wanted = {entity.unique_id: entity for key in manager.settings.plants for entity in build(manager, key)}
        registry = er.async_get(hass)
        for item in er.async_entries_for_config_entry(registry, entry.entry_id):
            if item.domain == domain and item.unique_id not in wanted and not item.unique_id.startswith(f"{HOUSE}_"):
                registry.async_remove(item.entity_id)
        async_add([*first, *(entity for unique_id, entity in wanted.items() if unique_id not in known)])
        known = set(wanted)

    sync(house)
    entry.async_on_unload(async_dispatcher_connect(hass, SIGNAL_SYNC, sync))
