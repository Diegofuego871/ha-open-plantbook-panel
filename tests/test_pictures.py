"""Eigene Bilder: hochladen, prüfen, verkleinern, ausliefern, aufräumen."""

from __future__ import annotations

import asyncio
import io
import os
from pathlib import Path
import time
from unittest.mock import AsyncMock
from urllib.parse import quote

import pytest
from homeassistant.core import HomeAssistant
from PIL import Image
from yarl import URL as YarlURL

from custom_components.open_plantbook_panel import pictures
from custom_components.open_plantbook_panel.const import PICTURE_EDGE
from custom_components.open_plantbook_panel.pictures import NotAPicture, convert, folder

from .common import Garden, jpeg

URL = "/api/open_plantbook_panel/picture"


def opened(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data))


def test_pictures_are_shrunk_and_lose_all_extra_data() -> None:
    source = Image.new("RGB", (3000, 1500), "green")
    exif = Image.Exif()
    exif[0x0112] = 6  # um 90 Grad gedreht aufgenommen
    exif[0x010F] = "Geheime Kamera"
    out = io.BytesIO()
    source.save(out, "JPEG", exif=exif)
    done = opened(convert(out.getvalue()))
    assert done.format == "JPEG" and done.size == (PICTURE_EDGE // 2, PICTURE_EDGE)
    assert not done.getexif() and b"Geheim" not in convert(out.getvalue())


def test_transparent_becomes_white() -> None:
    out = io.BytesIO()
    Image.new("RGBA", (20, 20), (0, 0, 0, 0)).save(out, "PNG")
    assert opened(convert(out.getvalue())).getpixel((5, 5)) == (255, 255, 255)


@pytest.mark.parametrize("data", [b"", b"<svg xmlns='http://www.w3.org/2000/svg'/>", b"\xff\xd8\xff kaputt", jpeg()[:200], jpeg(kind="TIFF")])
def test_only_real_pictures(data: bytes) -> None:
    with pytest.raises(NotAPicture):
        convert(data)


def test_a_small_file_with_a_huge_picture_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(pictures, "MAX_PIXELS", 1000)
    with pytest.raises(NotAPicture):
        convert(jpeg(40, 30))


async def test_upload_and_read(hass: HomeAssistant, garden: Garden, hass_client) -> None:
    client = await hass_client()
    answer = await client.post(URL, data=jpeg())
    assert answer.status == 200
    file = (await answer.json())["file"]
    picture = await client.get(f"{URL}/{file}")
    assert picture.status == 200 and picture.headers["Content-Type"] == "image/jpeg" and picture.headers["X-Content-Type-Options"] == "nosniff"
    assert "private" in picture.headers["Cache-Control"]
    assert opened(await picture.read()).size == (40, 30)
    for name in ("0" * 32, "..%2F..%2Fconfiguration.yaml", file.upper(), f"{file}.jpg"):
        assert (await client.get(f"{URL}/{name}")).status in (400, 404)


async def test_the_chosen_part_as_a_small_square(hass: HomeAssistant, garden: Garden, hass_client) -> None:
    source = Image.new("RGB", (400, 800), "red")
    source.paste("blue", (0, 400, 400, 800))
    out = io.BytesIO()
    source.save(out, "PNG")
    client = await hass_client()
    file = (await (await client.post(URL, data=out.getvalue())).json())["file"]

    async def middle(icon: str) -> tuple[int, int, int]:
        answer = await client.get(f"{URL}/{file}/{icon}")
        assert answer.status == 200 and answer.headers["Content-Type"] == "image/jpeg" and "private" in answer.headers["Cache-Control"]
        found = opened(await answer.read())
        assert found.size == (256, 256)
        return found.getpixel((128, 128))

    red, blue = await middle("50,0,1"), await middle("50,100,2.5")
    assert red[0] > 240 and red[2] < 15 and blue[2] > 240 and blue[0] < 15
    for wrong in ("1,2", "1,2,3,4", "a,b,c", "50,50,0", "50,50,9", "-1,50,1", "nan,50,1", "50,101,1"):
        assert (await client.get(f"{URL}/{file}/{wrong}")).status == 400, wrong


async def test_the_phone_loads_both_pictures(hass: HomeAssistant, garden: Garden, hass_client, hass_client_no_auth, hass_read_only_access_token: str) -> None:
    """
    Die Apps melden sich bei einer Adresse ohne Server selbst an. Die iPhone-App bis 2026.12 hängt sie ganz als Pfad an, aus "?" wird dabei "%3F":
    Mit einer Unterschrift im Anhang kam 404, und das Bild fehlte.
    """
    file = (await (await (await hass_client()).post(URL, data=jpeg())).json())["file"]
    key = await garden.plant(picture={"from": "own", "file": file, "pos": [33.3, 100], "zoom": 1.25})
    plant = garden.manager.settings.plants[key]
    phone, stranger = await hass_client(hass_read_only_access_token), await hass_client_no_auth()
    for icon, size in ((True, (256, 256)), (False, (40, 30))):
        address = garden.manager.notifier.picture(plant, icon=icon)
        for sent in (address, quote(address, safe="/,")):
            answer = await phone.get(YarlURL(sent, encoded=True))
            assert answer.status == 200 and opened(await answer.read()).size == size
        assert (await stranger.get(address)).status == 401


async def test_everyone_sees_a_picture_but_only_admins_upload(hass: HomeAssistant, garden: Garden, hass_client, hass_read_only_access_token: str) -> None:
    file = (await (await (await hass_client()).post(URL, data=jpeg())).json())["file"]
    reader = await hass_client(hass_read_only_access_token)
    assert (await reader.get(f"{URL}/{file}")).status == 200
    answer = await reader.post(URL, data=jpeg())
    assert answer.status == 403 and await answer.json() == {"error": "unauthorized"}


async def test_upload_errors(hass: HomeAssistant, garden: Garden, hass_client, monkeypatch: pytest.MonkeyPatch) -> None:
    client = await hass_client()

    async def error(data: bytes) -> tuple[int, str]:
        answer = await client.post(URL, data=data)
        return answer.status, (await answer.json())["error"]

    assert await error(b"kein Bild") == (400, "not_a_picture")
    monkeypatch.setattr(pictures, "PICTURE_MAX", 100)
    assert await error(jpeg()) == (413, "too_large")
    monkeypatch.undo()

    def full(_path: Path, _data: bytes) -> str:
        raise OSError("No space left on device")

    monkeypatch.setattr(pictures, "_store", full)
    assert await error(jpeg()) == (500, "not_saved")
    assert await hass.config_entries.async_unload(garden.entry.entry_id)
    assert await error(jpeg()) == (503, "not_loaded")


async def test_pictures_are_converted_one_after_the_other(hass: HomeAssistant, garden: Garden, hass_client, monkeypatch: pytest.MonkeyPatch) -> None:
    """Ein grosses Bild braucht beim Umwandeln viel Speicher, mehrere zugleich brächten einen kleinen Rechner in Not."""
    client, real = await hass_client(), pictures.convert
    running, most = 0, 0

    def slow(data: bytes) -> bytes:
        nonlocal running, most
        running += 1
        most = max(most, running)
        time.sleep(0.05)
        running -= 1
        return real(data)

    monkeypatch.setattr(pictures, "convert", slow)
    # Auch ein Bild, das scheitert, gibt den Weg wieder frei
    answers = await asyncio.gather(*(client.post(URL, data=data) for data in (jpeg(), b"kein Bild", jpeg(), jpeg())))
    assert [answer.status for answer in answers] == [200, 400, 200, 200] and most == 1


async def test_a_removed_plant_takes_its_picture_along(hass: HomeAssistant, garden: Garden, hass_client) -> None:
    """Auch ein eben erst hochgeladenes: Das Panel sagt beim Entfernen zu, dass es gelöscht wird."""
    client = await hass_client()
    own, shared, waiting = [(await (await client.post(URL, data=jpeg())).json())["file"] for _ in range(3)]
    first, second, third = [await garden.plant(picture={"from": "own", "file": file}) for file in (own, shared, shared)]

    async def left() -> list[bool]:
        return [(await client.get(f"{URL}/{file}")).status == 200 for file in (own, shared, waiting)]

    await garden.manager.async_remove_plant(first)
    # Was eine andere Pflanze benutzt oder noch auf das Speichern wartet, bleibt
    await garden.manager.async_remove_plant(second)
    assert await left() == [False, True, True]
    await garden.manager.async_remove_plant(third)
    assert await left() == [False, False, True]


async def test_a_replaced_picture_disappears_at_once(hass: HomeAssistant, garden: Garden, hass_client, hass_ws_client, monkeypatch: pytest.MonkeyPatch) -> None:
    """Ersetzt oder entfernt, sobald das Neue gespeichert ist. Scheitert das Speichern, bleibt das alte Bild."""
    client, socket = await hass_client(), await hass_ws_client(hass)
    first, second, shared, _ = files = [(await (await client.post(URL, data=jpeg())).json())["file"] for _ in range(4)]
    settings = garden.manager.settings
    key, other = [await garden.plant(picture={"from": "own", "file": file}) for file in (first, shared)]

    async def save(plant_id: str, picture: dict, base: dict | None = None) -> str | None:
        plant = {**settings.plants[plant_id], "picture": picture}
        await socket.send_json_auto_id({"type": "open_plantbook_panel/save_plant", "plant_id": plant_id, "plant": plant, "base": base or settings.plants[plant_id]})
        answer = await socket.receive_json()
        return None if answer["success"] else answer["error"]["code"]

    async def left() -> list[bool]:
        return [(await client.get(f"{URL}/{file}")).status == 200 for file in files]

    # Nur etwas anderes geändert, inzwischen anderswo geändert oder nicht gespeichert: Das Bild bleibt
    assert await save(key, {**settings.plants[key]["picture"], "pos": [10, 20]}) is None
    assert await save(key, {"from": "own", "file": second}, base={**settings.plants[key], "name": "Veraltet"}) == "conflict"
    with monkeypatch.context() as broken:
        broken.setattr(settings, "_save", AsyncMock(side_effect=OSError))
        assert await save(key, {"from": "own", "file": second})
    assert await left() == [True] * 4
    assert await save(key, {"from": "own", "file": second}) is None
    assert await left() == [False, True, True, True]
    # Was eine andere Pflanze benutzt oder noch auf das Speichern wartet, bleibt
    assert await save(key, {"from": "own", "file": shared}) is None
    assert await left() == [False, False, True, True]
    assert await save(key, {"from": "none"}) is None
    assert await left() == [False, False, True, True]
    assert await save(other, {"from": "none"}) is None
    assert await left() == [False, False, False, True]


async def test_unused_pictures_disappear(hass: HomeAssistant, garden: Garden, hass_client) -> None:
    client = await hass_client()
    used, old, fresh = [(await (await client.post(URL, data=jpeg())).json())["file"] for _ in range(3)]
    path = folder(hass)
    for name in (used, old):
        os.utime(path / f"{name}.jpg", (time.time() - 7200, time.time() - 7200))
    key = await garden.plant(picture={"from": "own", "file": used})
    await garden.manager.async_tidy_pictures()
    # Ein eben hochgeladenes Bild wartet noch auf das Speichern seiner Pflanze
    assert {file.stem for file in path.glob("*.jpg")} == {used, fresh}
    await garden.manager.async_remove_plant(key)
    assert {file.stem for file in path.glob("*.jpg")} == {fresh}
    assert await hass.config_entries.async_remove(garden.entry.entry_id)
    assert not path.exists()
