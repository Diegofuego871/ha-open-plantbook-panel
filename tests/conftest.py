"""Gemeinsame Fixtures: echtes Home Assistant über pytest-homeassistant."""

from __future__ import annotations

import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant

from custom_components.open_plantbook_panel.const import DOMAIN

from .common import Garden


@pytest.fixture
def hass_config_dir(hass_tmp_config_dir: str) -> str:
    """Jeder Test in seinem eigenen Ordner: hochgeladene Bilder liegen sonst im Repository und beim nächsten Test noch da."""
    return hass_tmp_config_dir


@pytest.fixture(autouse=True)
def custom_integration(request: pytest.FixtureRequest) -> None:
    """Lädt custom_components in jedem Test mit Home Assistant; das Frontend-Paket fehlt im Test und gilt als geladen."""
    if "hass" in request.fixturenames:
        request.getfixturevalue("enable_custom_integrations")
        hass = request.getfixturevalue("hass")
        hass.config.components.add("frontend")
        hass.data[DATA_EXTRA_MODULE_URL] = set()


@pytest.fixture(autouse=True)
def no_deprecated_home_assistant_use(caplog: pytest.LogCaptureFixture):
    """Veraltete Schnittstellen meldet Home Assistant nur im Log; hier werden sie zum Fehler."""
    yield
    hits = [
        record.getMessage()
        for when in ("setup", "call", "teardown")
        for record in caplog.get_records(when)
        if f"custom integration '{DOMAIN}'" in record.getMessage() and "Detected" in record.getMessage()
    ]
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
