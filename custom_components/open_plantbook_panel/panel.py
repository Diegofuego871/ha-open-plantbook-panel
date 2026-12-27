"""
Eigenes Seitenpanel (Vorbild: Alarmageddon ab 2.0.0).

Die Rückfall-Variante als iframe-Panel fehlt absichtlich: sie ist nur vor Home Assistant 2026.9 nötig, dieses Panel verlangt 2026.12.1.
"""

from __future__ import annotations

from pathlib import Path

from aiohttp import web

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady

from .const import (
    CARD_FILE,
    DATA_STATIC,
    DOMAIN,
    PANEL_DIR,
    PANEL_ELEMENT,
    PANEL_ENTRY_FILE,
    PANEL_ICON,
    PANEL_STATIC_URL_PATH,
    PANEL_URL_PATH,
    PANEL_VERSION,
)

PANEL_MODULE_URL = f"{PANEL_STATIC_URL_PATH}/{PANEL_ENTRY_FILE}?v={PANEL_VERSION}"
CARD_URL = f"{PANEL_STATIC_URL_PATH}/{CARD_FILE}?v={PANEL_VERSION}"


class PanelFilesView(HomeAssistantView):
    """
    Liefert die Module des Panels mit "Cache-Control: no-cache": der Browser fragt jedes Mal nach und bekommt meist nur "nicht geändert".
    Mit dem langen Cache der statischen Pfade mischten sich nach einem Update alte und neue Dateien (Erfahrung aus Alarmageddon).
    Ohne Anmeldung, weil der Browser Module ohne Token lädt; die Dateien enthalten nichts Vertrauliches.
    """

    url = PANEL_STATIC_URL_PATH + "/{name}"
    name = "api:open_plantbook_panel:panel_files"
    requires_auth = False

    def __init__(self, files: dict[str, Path]) -> None:
        self._files = files

    async def get(self, request: web.Request, name: str) -> web.StreamResponse:
        # Nur bekannte Namen: ein Pfad aus der Anfrage erreicht das Dateisystem nie
        path = self._files.get(name)
        if path is None or not await request.app[KEY_HASS].async_add_executor_job(path.is_file):
            raise web.HTTPNotFound
        return web.FileResponse(path, headers={"Cache-Control": "no-cache"})


def _title(hass: HomeAssistant) -> str:
    """Home Assistant übersetzt Titel eigener Panels nicht: es gilt die Sprache des Hauses."""
    return "Pflanzen" if (hass.config.language or "").lower().split("-")[0] == "de" else "Plants"


def _panel_files() -> dict[str, Path]:
    return {path.name: path for path in (Path(__file__).parent / PANEL_DIR).glob("*.js")}


async def async_register_files(hass: HomeAssistant) -> None:
    if hass.data.get(DATA_STATIC):
        return
    # Erst die Dateien suchen: scheitert das, holt es das nächste Laden nach
    files = await hass.async_add_executor_job(_panel_files)
    if PANEL_ENTRY_FILE not in files:
        # Path.glob() verschluckt Lesefehler und findet dann nichts. Home Assistant versucht es so von selbst wieder
        raise ConfigEntryNotReady(translation_domain=DOMAIN, translation_key="no_panel_files")
    # Eine View lässt sich nicht abmelden: nur einmal pro Lauf von Home Assistant
    hass.data[DATA_STATIC] = True
    hass.http.register_view(PanelFilesView(files))


async def async_register_panel(hass: HomeAssistant) -> None:
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title=_title(hass),
        sidebar_icon=PANEL_ICON,
        module_url=PANEL_MODULE_URL,
        embed_iframe=True,
        # Für alle sichtbar, aber nur Administratoren können etwas ändern: das entscheidet jeder Befehl in websocket_api.py selbst
        require_admin=False,
        handle_safe_area=True,
    )
    # Die Karte für Dashboards lädt Home Assistant in seiner eigenen Oberfläche
    frontend.add_extra_js_url(hass, CARD_URL)


def async_remove_panel(hass: HomeAssistant) -> None:
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    frontend.remove_extra_js_url(hass, CARD_URL)
