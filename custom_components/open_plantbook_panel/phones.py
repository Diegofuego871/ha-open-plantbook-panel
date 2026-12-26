"""Empfänger: Telefone mit der Home Assistant App, eigene Gruppen und Notify-Gruppen von Home Assistant."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import slugify

PHONE = "notify.mobile_app_"
GROUP = "group:"
NOT_A_TARGET = ("notify", "send_message", "persistent_notification")


def _phones(hass: HomeAssistant) -> list[tuple[str, str, str | None]]:
    """(Dienst, Name des Geräts, Benutzer) je Telefon."""
    return [
        (f"notify.{slugify(f'mobile_app_{name}')}", name, entry.data.get("user_id")) for entry in hass.config_entries.async_entries("mobile_app") if (name := entry.data.get("device_name"))
    ]


def owners(hass: HomeAssistant) -> dict[str, str]:
    """
    Benutzer hinter jedem Telefon. Der Inhalt eines Knopf-Ereignisses ist fälschbar, beglaubigt ist nur der Benutzer des Telefons.
    Gehört ein Dienstname Telefonen verschiedener Benutzer, gilt er für niemanden (Regel aus Alarmageddon).
    """
    found: dict[str, set[str | None]] = {}
    for service, _, user in _phones(hass):
        found.setdefault(service, set()).add(user)
    return {service: user for service, users in found.items() if len(users) == 1 and (user := next(iter(users)))}


def name_of(hass: HomeAssistant, target: str, groups: list[dict[str, Any]] = ()) -> str:
    """Wie der Empfänger im Panel heisst: der Name des Telefons, der eigenen Gruppe, sonst der lesbar gemachte Dienst."""
    if target.startswith(GROUP):
        return next((group["name"] for group in groups if f"{GROUP}{group['id']}" == target), target)
    if name := next((name for service, name, _ in _phones(hass) if service == target), None):
        return name
    plain = target.removeprefix(PHONE).removeprefix("notify.").replace("_", " ")
    return plain[:1].upper() + plain[1:]


def targets(hass: HomeAssistant) -> list[str]:
    """Alle Dienste, an die sich senden lässt."""
    return sorted(f"notify.{name}" for name in hass.services.async_services_for_domain("notify") if name not in NOT_A_TARGET)


def expand(recipients: list[str], groups: list[dict[str, Any]]) -> list[str]:
    """Eigene Gruppen in ihre Telefone auflösen. Ein doppelt gewähltes Telefon kommt einmal vor; Notify-Gruppen zuerst, siehe notifier.py."""
    members = {f"{GROUP}{group['id']}": group["phones"] for group in groups}
    found = dict.fromkeys(phone for item in recipients for phone in (members.get(item, []) if item.startswith(GROUP) else [item]))
    return sorted(found, key=lambda item: item.startswith(PHONE))
