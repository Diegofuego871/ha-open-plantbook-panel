"""Texte der Mitteilungen in der Sprache von Home Assistant (Deutsch, sonst Englisch). Die Namen der Gründe sind dieselben wie in panel/strings.js (Test)."""

from __future__ import annotations

from datetime import datetime

from homeassistant.const import UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter

from .const import METRICS

TEXTS = {
    "en": {
        "m_moisture": "Soil moisture", "m_conductivity": "Conductivity", "m_soil_temperature": "Soil temperature", "m_temperature": "Temperature", "m_humidity": "Humidity",
        "m_illuminance": "Brightness", "m_co2": "CO₂", "battery": "Battery",
        "moisture_low": "Needs water", "moisture_high": "Too wet", "conductivity_low": "Low on nutrients", "conductivity_high": "Too much fertilizer", "soil_temperature_low": "Soil too cold",
        "soil_temperature_high": "Soil too warm", "temperature_low": "Too cold", "temperature_high": "Too warm", "humidity_low": "Air too dry", "humidity_high": "Air too humid",
        "illuminance_low": "Too dark", "illuminance_high": "Too bright", "co2_low": "CO₂ too low", "co2_high": "CO₂ too high", "no_data": "Sensor reports nothing", "batteryWeak": "Battery weak",
        "task_water": "Watering", "task_feed": "Fertilizing", "task_repot": "Repotting", "task_cut": "Pruning", "task_own": "Own task",
        "done_water": "Watered", "done_feed": "Fertilized", "done_all": "Done", "all_done": "All done", "later": "Remind me later",
        "isDue": "{name} due", "title": "{plant}: {reason}", "bundle": "{count} plants need you", "bundle_one": "1 plant needs you", "bundle_more": "and {count} more",
        "said_value": "{metric} {value}, target {target}.", "said_battery": "Battery {value}.", "said_lost": "No readings since {when}: {names}.",
        "said_due": "{name} is due.", "said_overdue": "{name} has been due for {count} days.", "said_overdue_one": "{name} has been due since yesterday.",
        "never": "never", "today": "today", "yesterday": "yesterday", "daysAgo": "{count} days ago", "test": "Test: notifications from Open Plantbook Panel arrive here.", "channel": "Plants",
    },
    "de": {
        "m_moisture": "Bodenfeuchte", "m_conductivity": "Leitfähigkeit", "m_soil_temperature": "Bodentemperatur", "m_temperature": "Temperatur", "m_humidity": "Luftfeuchte",
        "m_illuminance": "Helligkeit", "m_co2": "CO₂", "battery": "Akku",
        "moisture_low": "Braucht Wasser", "moisture_high": "Zu nass", "conductivity_low": "Wenig Nährstoffe", "conductivity_high": "Zu viel Dünger", "soil_temperature_low": "Erde zu kalt",
        "soil_temperature_high": "Erde zu warm", "temperature_low": "Zu kalt", "temperature_high": "Zu warm", "humidity_low": "Luft zu trocken", "humidity_high": "Luft zu feucht",
        "illuminance_low": "Zu dunkel", "illuminance_high": "Zu hell", "co2_low": "CO₂ zu tief", "co2_high": "CO₂ zu hoch", "no_data": "Sensor meldet nichts", "batteryWeak": "Akku schwach",
        "task_water": "Giessen", "task_feed": "Düngen", "task_repot": "Umtopfen", "task_cut": "Zurückschneiden", "task_own": "Eigene Aufgabe",
        "done_water": "Gegossen", "done_feed": "Gedüngt", "done_all": "Erledigt", "all_done": "Alle erledigt", "later": "Später erinnern",
        "isDue": "{name} fällig", "title": "{plant}: {reason}", "bundle": "{count} Pflanzen brauchen dich", "bundle_one": "1 Pflanze braucht dich", "bundle_more": "und {count} weitere",
        "said_value": "{metric} {value}, Soll {target}.", "said_battery": "Akku {value}.", "said_lost": "Keine Messwerte seit {when}: {names}.",
        "said_due": "{name} ist fällig.", "said_overdue": "{name} ist seit {count} Tagen fällig.", "said_overdue_one": "{name} ist seit gestern fällig.",
        "never": "noch nie", "today": "heute", "yesterday": "gestern", "daysAgo": "vor {count} Tagen", "test": "Test: Mitteilungen von Open Plantbook Panel kommen hier an.", "channel": "Pflanzen",
    },
}


def _german(hass: HomeAssistant) -> bool:
    return (hass.config.language or "").lower().split("-")[0] == "de"


def text(hass: HomeAssistant, key: str, **values: object) -> str:
    return TEXTS["de" if _german(hass) else "en"][key].format(**values)


def _plain(hass: HomeAssistant, metric: str, value: float) -> str:
    if METRICS[metric].unit == "°C" and hass.config.units.temperature_unit == UnitOfTemperature.FAHRENHEIT:
        value = TemperatureConverter.convert(value, UnitOfTemperature.CELSIUS, UnitOfTemperature.FAHRENHEIT)
    # Ganze Zahlen ohne Nachkommastelle; Komma auf Deutsch, in der Schweiz Punkt
    said = f"{round(value, 1):.1f}".removesuffix(".0") if METRICS[metric].step < 10 else f"{round(value)}"
    return said.replace(".", ",") if _german(hass) and hass.config.country != "CH" else said


def _unit(hass: HomeAssistant, metric: str) -> str:
    unit = METRICS[metric].unit
    return hass.config.units.temperature_unit if unit == "°C" else unit


def measured(hass: HomeAssistant, metric: str, value: float) -> str:
    return f"{_plain(hass, metric, value)}\u00a0{_unit(hass, metric)}"


def target(hass: HomeAssistant, metric: str, limits: list[float]) -> str:
    return f"{_plain(hass, metric, limits[0])}–{_plain(hass, metric, limits[1])}\u00a0{_unit(hass, metric)}"


def days_since(at: datetime) -> int:
    """Kalendertage am Ort des Hauses."""
    return (dt_util.now().date() - dt_util.as_local(at).date()).days


def ago(hass: HomeAssistant, at: datetime) -> str:
    days = days_since(at)
    return text(hass, "today") if days <= 0 else text(hass, "yesterday") if days == 1 else text(hass, "daysAgo", count=days)
