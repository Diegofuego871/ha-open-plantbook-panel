"""Dienstaufrufe mit Zeitlimit: ein totes Telefon hält nie den Rest auf."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

from homeassistant.core import HomeAssistant

from .const import DOMAIN, SERVICE_TIMEOUT

_LOGGER = logging.getLogger(__name__)
# failed und missing: die Meldung ging sicher nicht hinaus. timeout: vielleicht doch, darum wird sie nie wiederholt
OK, FAILED, MISSING, TIMEOUT = "ok", "failed", "missing", "timeout"


async def async_call(hass: HomeAssistant, action: str, data: dict[str, Any]) -> str:
    """Einen Dienst aufrufen. Der Aufruf selbst läuft nach dem Limit weiter; sein Ergebnis interessiert dann nicht mehr."""
    domain, _, service = action.partition(".")
    if not hass.services.has_service(domain, service):
        _LOGGER.warning("Action %s does not exist", action)
        return MISSING
    task = hass.async_create_background_task(hass.services.async_call(domain, service, data, blocking=True), f"{DOMAIN} {action}")
    task.add_done_callback(lambda done: done.cancelled() or done.exception())
    done, _pending = await asyncio.wait({task}, timeout=SERVICE_TIMEOUT)
    if not done:
        _LOGGER.warning("Action %s did not answer within %s s", action, SERVICE_TIMEOUT)
        return TIMEOUT
    if (err := task.exception()) is not None:
        # Nur die Art des Fehlers: sein Text kann Adressen und Kennungen enthalten
        _LOGGER.warning("Action %s failed: %s", action, type(err).__name__)
        return FAILED
    return OK
