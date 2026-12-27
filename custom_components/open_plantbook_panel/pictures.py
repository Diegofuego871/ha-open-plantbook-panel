"""
Eigene Bilder: prüfen, verkleinern, ausliefern.

Jedes Bild wird geöffnet und als JPEG neu geschrieben. Damit kommt nur durch, was wirklich ein Bild ist, und Aufnahmeort und andere
Zusatzdaten bleiben draussen. Ausgeliefert wird nur mit Anmeldung oder mit einer signierten, kurz gültigen Adresse.
"""

from __future__ import annotations

import asyncio
import io
import logging
from pathlib import Path
import re
import shutil
import time
from uuid import uuid4

from aiohttp import web
from PIL import Image, ImageOps
import voluptuous as vol

from homeassistant.components.http import KEY_HASS, KEY_HASS_USER, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import STORAGE_DIR

from .const import DATA_MANAGER, DOMAIN, PICTURE_DIR, PICTURE_EDGE, PICTURE_MAX, PICTURE_URL

_LOGGER = logging.getLogger(__name__)
FORMATS = ("JPEG", "PNG", "WEBP", "GIF")
# Ein kleines File kann ein riesiges Bild enthalten: vor dem Auspacken prüfen
MAX_PIXELS = 60_000_000
# So lange darf ein hochgeladenes Bild auf das Speichern der Pflanze warten
GRACE = 3600
# Der Absender einer Mitteilung ist auch auf scharfen Telefonen kleiner
ICON_EDGE = 256
NAME = re.compile(r"[0-9a-f]{32}")

CROP = vol.Schema(vol.ExactSequence([vol.Range(0, 100), vol.Range(0, 100), vol.Range(1, 5)]))


class NotAPicture(Exception):
    """Kein lesbares Bild oder zu gross."""


def folder(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(STORAGE_DIR, PICTURE_DIR))


def convert(data: bytes) -> bytes:
    """Aufrecht drehen, verkleinern, als JPEG ohne Zusatzdaten. Durchsichtiges wird weiss."""
    try:
        with Image.open(io.BytesIO(data), formats=FORMATS) as source:
            if source.width * source.height > MAX_PIXELS:
                raise NotAPicture
            source.draft("RGB", (PICTURE_EDGE, PICTURE_EDGE))
            # An Ort und Stelle: eine Kopie in voller Grösse brauchte bei grossen Bildern mehrere hundert MB
            ImageOps.exif_transpose(source, in_place=True)
            source.thumbnail((PICTURE_EDGE, PICTURE_EDGE))
            layer = source.convert("RGBA")
            flat = Image.new("RGB", layer.size, "white")
            flat.paste(layer, mask=layer.getchannel("A"))
            out = io.BytesIO()
            flat.save(out, "JPEG", quality=86, optimize=True)
            return out.getvalue()
    except NotAPicture:
        raise
    # Pillow meldet beschädigte Dateien mit vielen verschiedenen Ausnahmen
    except Exception as err:
        raise NotAPicture from err


def cut(path: Path, x: float, y: float, zoom: float) -> bytes:
    """Der gewählte Ausschnitt als kleines Quadrat. Der Absender einer Mitteilung ist ein Kreis, darin wäre vom ganzen Foto oft nur die Wand zu sehen."""
    with Image.open(path, formats=("JPEG",)) as source:
        # Wie place() in panel/pictures.js: x und y in Prozent sagen, welcher Teil des Überstands links und oben wegfällt
        side = min(source.size) / zoom
        left, top = (source.width - side) * x / 100, (source.height - side) * y / 100
        out = io.BytesIO()
        source.resize((ICON_EDGE, ICON_EDGE), box=(left, top, left + side, top + side), reducing_gap=2).save(out, "JPEG", quality=86)
        return out.getvalue()


def _store(path: Path, data: bytes) -> str:
    image, name = convert(data), uuid4().hex
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    (path / f"{name}.jpg").write_bytes(image)
    return name


def _tidy(path: Path, used: set[str], gone: str | None) -> None:
    if not path.is_dir():
        return
    for file in path.glob("*.jpg"):
        if file.stem not in used and (file.stem == gone or time.time() - file.stat().st_mtime > GRACE):
            file.unlink(missing_ok=True)


async def async_tidy(hass: HomeAssistant, used: set[str], gone: str | None = None) -> None:
    """Bilder, die zu keiner Pflanze (mehr) gehören, verschwinden nach einer Stunde beim nächsten Aufräumen, `gone` sofort: seine Pflanze hat es eben ersetzt oder wurde entfernt."""
    try:
        await hass.async_add_executor_job(_tidy, folder(hass), used, gone)
    except OSError as err:
        _LOGGER.warning("Unused pictures could not be removed: %s", type(err).__name__)


async def async_remove(hass: HomeAssistant) -> None:
    await hass.async_add_executor_job(lambda: shutil.rmtree(folder(hass), ignore_errors=True))


class UploadView(HomeAssistantView):
    """Hochladen, nur für Administratoren. Antwort: die Kennung, mit der die Pflanze das Bild speichert."""

    url = PICTURE_URL
    name = f"api:{DOMAIN}:upload"

    def __init__(self) -> None:
        self._one = asyncio.Lock()

    async def post(self, request: web.Request) -> web.Response:
        hass = request.app[KEY_HASS]
        if not request[KEY_HASS_USER].is_admin:
            return self.json({"error": "unauthorized"}, 403)
        if DATA_MANAGER not in hass.data:
            return self.json({"error": "not_loaded"}, 503)
        data = bytearray()
        # Stückweise lesen: die angegebene Grösse kann falsch sein oder fehlen
        async for chunk in request.content.iter_chunked(65536):
            data += chunk
            if len(data) > PICTURE_MAX:
                return self.json({"error": "too_large"}, 413)
        try:
            # Eines nach dem anderen: beim Auspacken braucht ein grosses Bild viel Speicher
            async with self._one:
                return self.json({"file": await hass.async_add_executor_job(_store, folder(hass), bytes(data))})
        except NotAPicture:
            return self.json({"error": "not_a_picture"}, 400)
        except OSError as err:
            _LOGGER.warning("A picture could not be saved: %s", type(err).__name__)
            return self.json({"error": "not_saved"}, 500)


class PictureView(HomeAssistantView):
    """Ausliefern, mit Anmeldung oder signierter Adresse. Mit `part` (x,y,zoom) nur der Ausschnitt, klein."""

    url = PICTURE_URL + "/{name}"
    # Als Pfad statt hinter einem "?": das übersteht jede App (siehe picture() in notifier.py)
    extra_urls = [PICTURE_URL + "/{name}/{part}"]
    name = f"api:{DOMAIN}:picture"

    async def get(self, request: web.Request, name: str, part: str | None = None) -> web.StreamResponse:
        hass = request.app[KEY_HASS]
        # Nur Kennungen: ein Pfad aus der Anfrage erreicht das Dateisystem nie
        if not NAME.fullmatch(name):
            raise web.HTTPNotFound
        path = folder(hass) / f"{name}.jpg"
        if not await hass.async_add_executor_job(path.is_file):
            raise web.HTTPNotFound
        # Eine Kennung bekommt nie ein anderes Bild
        headers = {"Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Type": "image/jpeg"}
        if part is None:
            return web.FileResponse(path, headers=headers)
        try:
            x, y, zoom = CROP([float(item) for item in part.split(",")])
        except (ValueError, vol.Invalid):
            raise web.HTTPBadRequest from None
        return web.Response(body=await hass.async_add_executor_job(cut, path, x, y, zoom), headers=headers)
