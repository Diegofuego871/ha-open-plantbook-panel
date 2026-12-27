"""Hält Einstellungen, Beurteilung und Protokoll zusammen, führt die Geräte nach und benachrichtigt offene Panels."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import area_registry as ar, device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.start import async_at_started

from .book import Book
from .const import DATA_PANELS, DOMAIN, SIGNAL_CHANGED, SIGNAL_SYNC
from .forecast import Forecast
from .log import Log
from .notifier import Notifier
from .pictures import async_tidy
from .settings import Settings
from .state import States
from .threshold import Thresholds
from .tracker import Tracker
from .translate import Translator

HOUSE = "house"


class Manager:
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, version: str) -> None:
        self.hass, self.entry, self.version = hass, entry, version
        self.settings, self.states, self.log = Settings(hass), States(hass), Log(hass)
        self.tracker = Tracker(hass, self.settings, self.states, self.log, self.async_changed)
        self.book = Book(hass, entry, self.async_changed)
        self.notifier = Notifier(hass, self.settings, self.states, self.tracker, self.log, lambda key: area.name if (area := self.area(key)) else None)
        self.translator = Translator(hass, self.settings, self.async_changed)
        self.forecast = Forecast(hass, self.settings, self.log, self.async_changed)
        self.thresholds = Thresholds(hass, self.settings, self.log)
        self.tracker.threshold = self.thresholds.of
        self._panels: set[Callable[[dict[str, Any]], None]] = hass.data.setdefault(DATA_PANELS, set())
        self._unsubs: list[CALLBACK_TYPE] = []
        self._scheduled = False

    async def async_start(self) -> None:
        await self.settings.async_load()
        await self.states.async_load()
        await self.log.async_load()
        await self.book.async_load()
        await self.translator.async_load()
        self._sync_devices()
        self._unsubs = [self.settings.async_listen(self._on_settings), self.hass.bus.async_listen(dr.EVENT_DEVICE_REGISTRY_UPDATED, self._on_device)]
        self.notifier.async_start()
        self.tracker.async_start()
        self.forecast.async_start()
        self.thresholds.async_start()
        # Vorher sind die KI-Aufgaben noch nicht geladen
        self._unsubs.append(async_at_started(self.hass, self._on_started))
        await self.async_tidy_pictures()
        # Wer schon vor dem Neuladen offen war, zeigt sonst weiter den alten Stand: ohne Pflanze gibt es nichts zu beurteilen und damit keine Nachricht
        self.async_changed()

    async def async_stop(self) -> None:
        # Scheiterte schon das Laden, ist hier alles leer: geschrieben ginge verloren, was in den Dateien steht
        loaded = bool(self._unsubs)
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        await self.translator.async_stop()
        self.forecast.async_stop()
        self.thresholds.async_stop()
        self.tracker.async_stop()
        await self.notifier.async_stop()
        if loaded:
            await self.states.async_save_now()
            await self.log.async_stop()
            await self.book.async_stop()

    # ----- Geräte -----

    def device(self, key: str) -> dr.DeviceEntry | None:
        return dr.async_get(self.hass).async_get_device_by_identifier((DOMAIN, key), self.entry.entry_id)

    @callback
    def _sync_devices(self) -> None:
        """Ein Gerät je Pflanze, dazu eines für das ganze Haus. Geräte entfernter Pflanzen verschwinden samt ihren Entitäten."""
        registry, plants = dr.async_get(self.hass), self.settings.plants
        registry.async_get_or_create(config_entry_id=self.entry.entry_id, identifiers={(DOMAIN, HOUSE)}, translation_key=HOUSE, entry_type=dr.DeviceEntryType.SERVICE)
        for key, plant in plants.items():
            model = plant["species"]["latin"] if plant["species"] else None
            registry.async_get_or_create(config_entry_id=self.entry.entry_id, identifiers={(DOMAIN, key)}, name=plant["name"], model=model)
        for device in dr.async_entries_for_config_entry(registry, self.entry.entry_id):
            if not {identifier[1] for identifier in device.identifiers if identifier[0] == DOMAIN} & {HOUSE, *plants}:
                registry.async_remove_device(device.id)
            elif device.name_by_user:
                self._adopt_name(device)

    @callback
    def _on_device(self, event: Event) -> None:
        if event.data["action"] != "update":
            return
        device = dr.async_get(self.hass).async_get(event.data["device_id"])
        if device is None or self.key_of(device) not in self.settings.plants:
            return
        if device.name_by_user:
            self._adopt_name(device)
        self.async_changed()

    @staticmethod
    def key_of(device: dr.DeviceEntry) -> str | None:
        return next((identifier[1] for identifier in device.identifiers if identifier[0] == DOMAIN), None)

    @callback
    def _adopt_name(self, device: dr.DeviceEntry) -> None:
        """In Home Assistant umbenannt: der Name gilt auch im Panel und in Mitteilungen. Danach gibt es wieder nur einen."""
        key, name = self.key_of(device), (device.name_by_user or "").strip()[:60].strip()
        if key not in self.settings.plants or not name:
            return

        async def adopt() -> None:
            if key in self.settings.plants:
                await self.settings.async_change(key, lambda plant: plant.update(name=name))
                dr.async_get(self.hass).async_update_device(device.id, name_by_user=None)

        self.hass.async_create_task(adopt())

    @callback
    def async_set_area(self, key: str, area_id: str | None) -> None:
        if (device := self.device(key)) and device.area_id != area_id:
            dr.async_get(self.hass).async_update_device(device.id, area_id=area_id)

    def area(self, key: str) -> ar.AreaEntry | None:
        device = self.device(key)
        return ar.async_get(self.hass).async_get_area(device.area_id) if device and device.area_id else None

    async def async_add_plant(self, plant: dict[str, Any], area_id: str | None = None, user: str | None = None) -> str:
        key = await self.settings.async_add(plant)
        self.async_set_area(key, area_id)
        self.log.async_add(key, "added", user=user)
        return key

    def _picture(self, key: str) -> str | None:
        return self.settings.plants.get(key, {}).get("picture", {}).get("file")

    async def async_save_plant(self, key: str, plant: dict[str, Any], base: dict[str, Any] | None = None) -> None:
        picture = self._picture(key)
        await self.settings.async_save_plant(key, plant, base)
        # Erst jetzt: scheitert das Speichern, braucht die Pflanze ihr altes Bild noch
        if picture and picture != self._picture(key):
            await self.async_tidy_pictures(picture)

    async def async_remove_plant(self, key: str) -> None:
        picture = self._picture(key)
        await self.settings.async_remove_plant(key)
        self.states.async_forget(key)
        self.log.async_forget(key)
        await self.async_tidy_pictures(picture)

    async def async_tidy_pictures(self, gone: str | None = None) -> None:
        await async_tidy(self.hass, {plant["picture"]["file"] for plant in self.settings.plants.values()}, gone)

    # ----- Stand -----

    @callback
    def _on_started(self, _: HomeAssistant) -> None:
        # Als @callback und nicht als lambda: das liefe in einem anderen Thread
        self.translator.async_wake()

    @callback
    def _on_settings(self) -> None:
        self._sync_devices()
        self.tracker.async_follow()
        async_dispatcher_send(self.hass, SIGNAL_SYNC)
        self.translator.async_wake()
        self.forecast.async_wake()
        self.thresholds.async_wake()
        self.async_changed()

    @callback
    def async_subscribe(self, send: Callable[[dict[str, Any]], None]) -> Callable[[], None]:
        # Nur die Menge festhalten: über self bliebe nach dem Neuladen der alte Verwalter im Speicher
        panels = self._panels
        panels.add(send)
        return lambda: panels.discard(send)

    @callback
    def async_changed(self) -> None:
        """Mehrere Änderungen im selben Durchlauf ergeben eine Nachricht."""
        if not self._scheduled:
            self._scheduled = True
            self.hass.loop.call_soon(self._publish)

    @callback
    def _publish(self) -> None:
        self._scheduled = False
        if not self._unsubs:
            return  # inzwischen entladen
        async_dispatcher_send(self.hass, SIGNAL_CHANGED)
        if self._panels:
            data = self.snapshot()
            for send in list(self._panels):
                send(data)

    @callback
    def view(self, key: str) -> dict[str, Any]:
        """Was Kachel und Karte zeigen. Jeder Benutzer kann es lesen: darum eine feste Auswahl, ohne Empfänger und Regeln."""
        plant, state, tracker, area = self.settings.plants[key], self.states.of(key), self.tracker, self.area(key)
        species, translated = plant["species"], self.translator.found(plant["species"])
        return {
            "id": key,
            "name": plant["name"],
            "area_id": area.id if area else None,
            "area": area.name if area else None,
            "species": {**{name: value for name, value in species.items() if name != "limits"}, **({"translated": translated} if translated else {})} if species else None,
            "picture": plant["picture"],
            "show": {**self.settings.effective(plant, "show"), **plant["show"]},
            "readings": tracker.readings.get(key, {}),
            "battery": tracker.batteries.get(key, []),
            "weak": "battery" in state["conditions"],
            "status": tracker.status(key),
            "problems": tracker.problems(key),
            "lost": tracker.lost(key),
            "tasks": tracker.tasks(key),
            # Geschätzt: Tage bis zum Giessen mit Bereich (low bis high) und Verlust je Tag
            "dry": self.forecast.of(plant, tracker.readings.get(key, {}).get("moisture")),
            "watered": state["watered"],
            "fertilized": state["fertilized"],
            # Wann der Sensor zuletzt ein Giessen erkannt hat: sonst fragt "Gegossen" zuerst nach
            "soaked": next((item["at"] for item in reversed(self.log.entries(key)) if item["kind"] == "watered" and item["data"].get("how") == "sensor"), None),
        }

    @callback
    def snapshot(self) -> dict[str, Any]:
        order = self.settings.order
        keys = sorted(self.settings.plants, key=lambda key: order.index(key) if key in order else len(order))
        return {
            "plants": [{**self.view(key), "options": self.settings.plants[key]} for key in keys],
            "areas": self.settings.areas,
            "groups": self.settings.groups,
            "house": self.settings.house,
            "book": self.book.state(),
            "care": self.translator.state(),
            "version": self.version,
            "admin": True,
        }

    @staticmethod
    def for_everyone(snapshot: dict[str, Any]) -> dict[str, Any]:
        """Der Stand für Benutzer ohne Administratorrechte: nur Kacheln, keine Empfänger, Gruppen, Regeln oder Zeiten."""
        return {"plants": [{name: value for name, value in plant.items() if name != "options"} for plant in snapshot["plants"]], "areas": snapshot["areas"], "version": snapshot["version"], "admin": False}
