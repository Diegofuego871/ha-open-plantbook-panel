"""Gemeinsame Fixtures: echtes Home Assistant über pytest-homeassistant."""

from __future__ import annotations

import logging
from typing import Any

import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant


class Outdated(logging.Handler):
    """Was Home Assistant über veraltete Schnittstellen in dieser Integration ins Log schreibt."""

    def __init__(self) -> None:
        super().__init__(logging.WARNING)
        self.found: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        said = record.getMessage()
        if "open_plantbook_panel" in said and ("Detected" in said or "deprecated" in said):
            self.found.append(said)


# Vor dem ersten Import der Integration: Eine veraltete Konstante meldet Home Assistant nur einmal, und zwar beim Import, lange vor jedem Test
OUTDATED = Outdated()
logging.getLogger().addHandler(OUTDATED)

from custom_components.open_plantbook_panel.const import DOMAIN  # noqa: E402

from .common import Garden  # noqa: E402


@pytest.fixture
def hass_config_dir(hass_tmp_config_dir: str) -> str:
    """Jeder Test in seinem eigenen Ordner: hochgeladene Bilder liegen sonst im Repository und beim nächsten Test noch da."""
    return hass_tmp_config_dir


@pytest.fixture(autouse=True)
def custom_integration(request: pytest.FixtureRequest) -> None:
    """Lädt custom_components in jedem Test mit Home Assistant; das Frontend-Paket fehlt im Test und gilt als geladen."""
    if "recorder_mock" in request.fixturenames:
        request.getfixturevalue("recorder_mock")  # muss vor hass bereitstehen
    if "hass" in request.fixturenames:
        request.getfixturevalue("enable_custom_integrations")
        hass = request.getfixturevalue("hass")
        hass.config.components.add("frontend")
        hass.data[DATA_EXTRA_MODULE_URL] = set()


@pytest.fixture(autouse=True)
def no_deprecated_home_assistant_use():
    """Veraltete Schnittstellen meldet Home Assistant nur im Log; hier werden sie zum Fehler."""
    yield
    hits, OUTDATED.found = OUTDATED.found, []
    assert not hits, hits[0]


@pytest.fixture(autouse=True)
async def unload(request: pytest.FixtureRequest):
    """Am Ende wie beim Beenden entladen: so fiele auch ein Zeitgeber auf, der das Entladen überlebt."""
    hass = request.getfixturevalue("hass") if "hass" in request.fixturenames else None
    yield
    for item in hass.config_entries.async_entries(DOMAIN) if hass else ():
        if item.state is ConfigEntryState.LOADED:
            assert await hass.config_entries.async_unload(item.entry_id)


@pytest.fixture
async def garden(hass: HomeAssistant, freezer) -> Garden:
    """Eingerichtet, noch ohne Pflanze, mit einer Uhr, die der Test stellt."""
    freezer.move_to("2026-06-10 10:00:00+00:00")
    await hass.config.async_set_time_zone("Europe/Zurich")
    garden = Garden(hass, freezer)
    await garden.start()
    return garden


@pytest.fixture
async def ask(hass: HomeAssistant, garden: Garden, hass_ws_client):
    client = await hass_ws_client(hass)

    async def send(command: str, **values: Any) -> Any:
        await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", **values})
        while (answer := await client.receive_json())["type"] != "result":
            pass
        await hass.async_block_till_done()
        return answer["result"] if answer["success"] else answer["error"]["code"]

    return send
