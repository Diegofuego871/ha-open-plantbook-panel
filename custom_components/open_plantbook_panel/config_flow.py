"""Hinzufügen der Integration und Zugangsdaten zu OpenPlantbook. Es gibt nur einen Eintrag; Pflanzen kommen danach im Panel dazu."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.core import callback
from homeassistant.helpers.selector import TextSelector, TextSelectorConfig, TextSelectorType

from .book import BookError, async_login
from .const import CONF_CLIENT_ID, CONF_SECRET, DATA_MANAGER, DOMAIN

API_KEYS = "https://open.plantbook.io/apikey/"
SCHEMA = vol.Schema(
    {
        vol.Optional(CONF_CLIENT_ID): TextSelector(TextSelectorConfig(autocomplete="off")),
        vol.Optional(CONF_SECRET): TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD, autocomplete="off")),
    }
)


class PanelConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def _check(self, user_input: dict[str, Any]) -> tuple[dict[str, str], str | None]:
        """Die Daten für den Eintrag, oder der Schlüssel des Fehlers. Beides leer heisst: ohne Konto."""
        client_id, secret = ((user_input.get(key) or "").strip() for key in (CONF_CLIENT_ID, CONF_SECRET))
        if not client_id and not secret:
            return {}, None
        if not client_id or not secret:
            return {}, "incomplete"
        try:
            await async_login(self.hass, client_id, secret)
        except BookError as err:
            return {}, err.key
        return {CONF_CLIENT_ID: client_id, CONF_SECRET: secret}, None

    @callback
    def _form(self, step_id: str, user_input: dict[str, Any] | None, error: str | None) -> ConfigFlowResult:
        # Das Secret kommt nie zurück ins Formular
        shown = {CONF_CLIENT_ID: user_input.get(CONF_CLIENT_ID)} if user_input and user_input.get(CONF_CLIENT_ID) else {}
        return self.async_show_form(
            step_id=step_id, data_schema=self.add_suggested_values_to_schema(SCHEMA, shown), errors={"base": error} if error else {}, description_placeholders={"url": API_KEYS}
        )

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        error = None
        if user_input is not None:
            data, error = await self._check(user_input)
            if error is None:
                return self.async_create_entry(title="Open Plantbook Panel", data=data)
        return self._form("user", user_input, error)

    async def _change(self, step_id: str, entry: Any, user_input: dict[str, Any] | None) -> ConfigFlowResult:
        error = None
        if user_input is not None:
            data, error = await self._check(user_input)
            if error is None:
                if manager := self.hass.data.get(DATA_MANAGER):
                    manager.book.async_unblock()
                return self.async_update_reload_and_abort(entry, data=data)
        return self._form(step_id, user_input or dict(entry.data), error)

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._change("reauth_confirm", self._get_reauth_entry(), user_input)

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return await self._change("reconfigure", self._get_reconfigure_entry(), user_input)
