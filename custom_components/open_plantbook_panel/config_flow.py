"""
Assistent beim Hinzufügen: mit OpenPlantbook verbinden (Schritt für Schritt erklärt) oder ohne Konto beginnen.
Derselbe Assistent erscheint beim Nachtragen ("Neu konfigurieren") und wenn die Zugangsdaten nicht mehr gelten. Pflanzen kommen danach im Panel dazu.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import SOURCE_REAUTH, SOURCE_RECONFIGURE, ConfigFlow, ConfigFlowResult
from homeassistant.helpers.selector import TextSelector, TextSelectorConfig, TextSelectorType

from .book import BookError, async_login
from .const import CONF_CLIENT_ID, CONF_SECRET, DATA_MANAGER, DOMAIN

SITE = "https://open.plantbook.io"
LINKS = {"register": f"{SITE}/register/", "login": f"{SITE}/login/", "keys": f"{SITE}/apikey/show/"}
SCHEMA = vol.Schema(
    {
        vol.Required(CONF_CLIENT_ID): TextSelector(TextSelectorConfig(autocomplete="off")),
        vol.Required(CONF_SECRET): TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD, autocomplete="off")),
    }
)


class PanelConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="user", menu_options=["connect", "skip"])

    async def async_step_connect(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Anleitung und Eingabe. Gespeichert wird nur, womit die Anmeldung bei OpenPlantbook gelungen ist."""
        errors = {}
        if user_input is not None:
            # Beim Kopieren von der Webseite kommen leicht Leerzeichen mit
            data = {key: user_input[key].strip() for key in (CONF_CLIENT_ID, CONF_SECRET)}
            try:
                if not all(data.values()):
                    raise BookError("incomplete")
                await async_login(self.hass, data[CONF_CLIENT_ID], data[CONF_SECRET])
            except BookError as err:
                errors["base"] = err.key
            else:
                return self._finish(data)
        # Das Secret kommt nie zurück ins Formular
        known = user_input or (self._entry.data if self._entry else {})
        shown = {CONF_CLIENT_ID: known[CONF_CLIENT_ID]} if known.get(CONF_CLIENT_ID) else {}
        return self.async_show_form(step_id="connect", data_schema=self.add_suggested_values_to_schema(SCHEMA, shown), errors=errors, description_placeholders=LINKS)

    async def async_step_skip(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Ohne Konto: alles ausser der Suche bei OpenPlantbook geht trotzdem."""
        return self._finish({})

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="reauth_confirm", menu_options=["connect", "skip"])

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if not self._entry.data:
            return await self.async_step_connect()
        return self.async_show_menu(step_id="reconfigure", menu_options=["connect", "skip"])

    @property
    def _entry(self) -> Any:
        """Der bestehende Eintrag; None beim Hinzufügen."""
        return {SOURCE_REAUTH: self._get_reauth_entry, SOURCE_RECONFIGURE: self._get_reconfigure_entry}.get(self.source, lambda: None)()

    def _finish(self, data: dict[str, str]) -> ConfigFlowResult:
        if (entry := self._entry) is None:
            return self.async_create_entry(title="Open Plantbook Panel", data=data)
        if manager := self.hass.data.get(DATA_MANAGER):
            manager.book.async_unblock()
        return self.async_update_reload_and_abort(entry, data=data)
