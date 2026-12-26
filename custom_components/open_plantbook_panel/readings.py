"""Liest Messwerte aus fremden Sensoren: Einheiten umrechnen, Unmögliches aussortieren, Ausfall erkennen. Ändert nie etwas an ihnen."""

from __future__ import annotations

from datetime import datetime
import math
import re
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.const import PERCENTAGE, STATE_UNAVAILABLE, STATE_UNKNOWN, UnitOfConductivity, UnitOfTemperature
from homeassistant.core import HomeAssistant, State, callback
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.util.unit_conversion import ConductivityConverter, TemperatureConverter

from .const import DOMAIN, METRICS, STALE

NOTHING = (STATE_UNAVAILABLE, STATE_UNKNOWN, "", "none")
CLASSES = {
    SensorDeviceClass.MOISTURE: "moisture", SensorDeviceClass.CONDUCTIVITY: "conductivity", SensorDeviceClass.TEMPERATURE: "temperature", SensorDeviceClass.HUMIDITY: "humidity",
    SensorDeviceClass.ILLUMINANCE: "illuminance", SensorDeviceClass.CO2: "co2", SensorDeviceClass.BATTERY: "battery",
}
# Viele Topfsensoren melden Bodenfeuchte ohne Geräteklasse oder als Luftfeuchte: dann hilft nur der Name
SOIL = re.compile(r"soil|moist|boden|erde|erdfeucht|substrat|topf", re.IGNORECASE)


def unit_of(state: State) -> str | None:
    """Sensoren schreiben "µ" mit zwei verschiedenen Zeichen oder als "u"; Home Assistant kennt nur eines davon."""
    unit = state.attributes.get("unit_of_measurement")
    return re.sub("^[\u00b5u](?=S/cm$)", "\u03bc", unit) if isinstance(unit, str) else None


def number(state: State | None, metric: str | None) -> float | None:
    """Der Wert in der Einheit des Messwerts, sonst None. `metric` None: ein Akku in Prozent."""
    if state is None or state.state in NOTHING:
        return None
    try:
        value = float(state.state)
    except ValueError:
        return None
    if not math.isfinite(value):
        return None
    unit = unit_of(state)
    if metric is None:
        return value if 0 <= value <= 100 else None
    wanted = METRICS[metric]
    if wanted.unit == "°C" and unit in TemperatureConverter.VALID_UNITS:
        value = TemperatureConverter.convert(value, unit, UnitOfTemperature.CELSIUS)
    elif metric == "conductivity" and unit in ConductivityConverter.VALID_UNITS:
        value = ConductivityConverter.convert(value, unit, UnitOfConductivity.MICROSIEMENS_PER_CM)
    return round(value, 2) if wanted.low <= value <= wanted.high else None


def device_reported(hass: HomeAssistant, entity_id: str) -> datetime | None:
    """
    Wann sich das Gerät zuletzt gemeldet hat: der neuste Zeitpunkt aller seiner Entitäten. Manche Integrationen schreiben einen
    unveränderten Wert nicht neu, dann verrät nur ein anderer Wert (Signal, Temperatur), dass der Sensor lebt.
    """
    state, registry = hass.states.get(entity_id), er.async_get(hass)
    if state is None:
        return None
    entry = registry.async_get(entity_id)
    if entry is None or entry.device_id is None:
        return state.last_reported
    others = (hass.states.get(item.entity_id) for item in er.async_entries_for_device(registry, entry.device_id) if item.config_entry_id == entry.config_entry_id)
    return max((other.last_reported for other in others if other is not None and other.state not in NOTHING), default=state.last_reported)


def is_stale(hass: HomeAssistant, entity_id: str, now: datetime) -> bool:
    reported = device_reported(hass, entity_id)
    return reported is not None and now - reported >= STALE


def fits(entity_id: str, name: str, state: State) -> list[str]:
    """Für welche Messwerte dieser Sensor in Frage kommt, das Wahrscheinlichste zuerst. Leer: nur unter "Alle anzeigen"."""
    kind, unit = CLASSES.get(state.attributes.get("device_class")), unit_of(state)
    soil = bool(SOIL.search(f"{entity_id} {name}"))
    if kind == "temperature":
        return ["soil_temperature", "temperature"] if soil else ["temperature", "soil_temperature"]
    if kind == "humidity":
        return ["moisture", "humidity"] if soil else ["humidity"]
    if kind:
        return [kind]
    if unit == PERCENTAGE and soil:
        return ["moisture"]
    if unit in ConductivityConverter.VALID_UNITS:
        return ["conductivity"]
    if unit == "lx":
        return ["illuminance"]
    return []


@callback
def sensors(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Alle Zahlensensoren zur Auswahl, mit Gerät und Bereich."""
    entities, devices, areas = er.async_get(hass), dr.async_get(hass), ar.async_get(hass)
    found = []
    for state in hass.states.async_all("sensor"):
        entry = entities.async_get(state.entity_id)
        if entry is not None and entry.platform == DOMAIN:
            continue
        device = devices.async_get(entry.device_id) if entry and entry.device_id else None
        area_id = (entry.area_id if entry else None) or (device.area_id if device else None)
        area = areas.async_get_area(area_id) if area_id else None
        matching = fits(state.entity_id, state.name, state)
        if not matching and "unit_of_measurement" not in state.attributes:
            continue
        found.append(
            {
                "id": state.entity_id, "name": state.name, "device_id": device.id if device else None, "device": (device.name_by_user or device.name) if device else None,
                "area_id": area_id, "area": area.name if area else None, "fits": matching, "unit": unit_of(state),
            }
        )
    return sorted(found, key=lambda item: ((item["device"] or item["name"]).casefold(), item["name"].casefold()))
