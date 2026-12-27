"""
OpenPlantbook: Arten suchen und laden, mit Zwischenspeicher und Rücksicht auf das Kontingent.

Das Kontingent gilt je Konto und Tag, auch für andere Programme mit denselben Zugangsdaten. Darum fragt hier nichts von selbst nach: nur eine Suche
oder die Wahl einer Art im Panel löst eine Anfrage aus, und jede Antwort wird behalten. Nach "zu viele Anfragen" ruht alles bis zum genannten Zeitpunkt.

Das SDK unterscheidet weder Netzfehler von "nicht gefunden" noch beim Anmelden "zu viele Anfragen" von "falsche Zugangsdaten". Den Zugangsschlüssel holt
darum diese Hülle selbst, und bei den übrigen Anfragen liest sie den Status mit.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
import logging
import math
from typing import Any
from urllib.parse import quote

import aiohttp
from openplantbook_sdk import OpenPlantBookApi
from openplantbook_sdk.sdk import RateLimitError
import voluptuous as vol
from yarl import URL

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import CONF_CLIENT_ID, CONF_SECRET, METRICS, STORE_BOOK
from .settings import SPECIES
from .state import parse

BASE = "https://open.plantbook.io/api/v1"
PICTURES = "https://opb-img.plantbook.io"
TIMEOUT = aiohttp.ClientTimeout(total=20)
MIN_LETTERS = 3
HITS = 60
# Eine Suche kennt neue Arten erst nach dieser Frist, eine Art ändert sich selten
SEARCH_DAYS, SPECIES_DAYS = 30, 180
SEARCH_MAX, SPECIES_MAX = 200, 500
# Ohne Angabe des Servers: eine Stunde Ruhe, danach jedes Mal doppelt so lang
PAUSE, PAUSE_MAX = timedelta(hours=1), timedelta(hours=24)
LIMITS = {
    "moisture": "soil_moist", "conductivity": "soil_ec", "temperature": "temp", "humidity": "env_humid", "illuminance": "light_lux",
}
CARE = ("watering", "sunlight", "soil", "fertilization", "pruning")

_quiet: ContextVar[bool] = ContextVar("open_plantbook_panel_quiet", default=False)
# Das SDK schreibt jeden Fehlschlag als Fehler ins Log. Nur die eigenen Anfragen werden stiller: andere Integrationen nutzen dasselbe Paket
logging.getLogger("openplantbook_sdk.sdk").addFilter(lambda _record: not _quiet.get())


@contextmanager
def _silence() -> Iterator[None]:
    token = _quiet.set(True)
    try:
        yield
    finally:
        _quiet.reset(token)


class BookError(Exception):
    """`key`: no_account, bad_login, rate_limited, offline oder unknown_species. Nie der Text des Servers."""

    def __init__(self, key: str, wait: timedelta | None = None) -> None:
        super().__init__(key)
        self.key, self.wait = key, wait


def _wait(header: str | None) -> timedelta | None:
    """Der Kopf "Retry-After": Sekunden oder ein Zeitpunkt."""
    if not header:
        return None
    try:
        seconds = float(header) if header.strip().isdigit() else (parsedate_to_datetime(header) - dt_util.utcnow()).total_seconds()
    except (TypeError, ValueError):
        return None
    return timedelta(seconds=min(max(seconds, 60), 7 * 86400))


async def async_login(hass: HomeAssistant, client_id: str, secret: str) -> dict[str, Any]:
    """Zugangsschlüssel holen, in der Form, in der ihn das SDK behält."""
    data = {"grant_type": "client_credentials", "client_id": client_id, "client_secret": secret}
    try:
        # Keiner Weiterleitung folgen: bei 307 und 308 gingen die Zugangsdaten sonst an die neue Adresse
        async with async_get_clientsession(hass).post(f"{BASE}/token/", data=data, timeout=TIMEOUT, allow_redirects=False) as answer:
            if answer.status == 429:
                raise BookError("rate_limited", _wait(answer.headers.get("Retry-After")))
            if answer.status in (400, 401, 403):
                raise BookError("bad_login")
            if answer.status != 200:
                raise BookError("offline")
            token = await answer.json(content_type=None)
    # "from None": die Ausnahme von aiohttp nennt die Adresse und gehört nicht ins Log
    except (aiohttp.ClientError, TimeoutError, ValueError):
        raise BookError("offline") from None
    if not isinstance(token, dict) or not isinstance(token.get("access_token"), str):
        raise BookError("offline")
    seconds = token.get("expires_in")
    # Höchstens ein Jahr, sonst gibt es das Datum nicht. Mindestens elf Minuten: gilt der Schlüssel noch höchstens fünf, meldet sich das SDK selbst an,
    # ohne Zeitlimit und mit anderen Fehlern. Diese Hülle holt schon zehn Minuten vorher einen neuen, und einer, der früher abläuft, ergibt 401 und einen zweiten Versuch
    seconds = min(max(seconds, 660), 366 * 86400) if isinstance(seconds, int) else 3600
    # Das SDK rechnet mit der Ortszeit ohne Zeitzone
    return {"access_token": token["access_token"], "expires": (datetime.now() + timedelta(seconds=seconds)).isoformat()}  # noqa: DTZ005


def picture_of(pid: str) -> str:
    """Bilder liegen unter dem Namen der Art. So kostet ein Vorschaubild keine Anfrage; fehlt es, zeigt das Panel eine Zeichnung."""
    return f"{PICTURES}/{quote(pid, safe='')}.jpg"


def _text(value: Any, most: int) -> str:
    return " ".join(value.split())[:most] if isinstance(value, str) else ""


def _limits(raw: dict[str, Any]) -> dict[str, list[float]]:
    """Nur vollständige und mögliche Paare; was fehlt, behält den allgemeinen Wert."""
    found = {}
    for key, name in LIMITS.items():
        metric, pair = METRICS[key], [raw.get(f"min_{name}"), raw.get(f"max_{name}")]
        # Nicht math.isfinite(): das scheitert an riesigen ganzen Zahlen
        if any(isinstance(item, bool) or not isinstance(item, (int, float)) or not abs(item) < math.inf for item in pair):
            continue
        low, high = (min(max(item, metric.low), metric.high) for item in pair)
        if low < high:
            found[key] = [low, high]
    return found


def species_of(raw: dict[str, Any], lang: str, asked: str = "") -> dict[str, Any]:
    """Aus der Antwort wird die Art, wie sie die Pflanze speichert. Alles darin ist fremder Text. Nennt sie keine Kennung, gilt die angefragte."""
    pid = _text(raw.get("pid"), 100)
    names = raw.get("common_names")
    names = [item for item in names if isinstance(item, dict)] if isinstance(names, list) else []
    common = next((item.get("name") for item in names if str(item.get("language_code", "")).lower().split("-")[0] == lang), None) or raw.get("alias")
    care = raw.get("care") if isinstance(raw.get("care"), dict) else raw
    image = ""
    if isinstance(raw.get("image_url"), str) and raw["image_url"].startswith("https://"):
        try:
            image = str(URL(raw["image_url"]))
        except ValueError:
            pass
    data = {
        "pid": pid, "latin": _text(raw.get("display_pid"), 120), "common": _text(common, 120), "image": image,
        "image_source": _text(raw.get("image_source"), 500), "image_license": _text(raw.get("image_license"), 200), "limits": _limits(raw),
        "care": {key: text for key in CARE if (text := _text(care.get(key), 2000))},
    }
    if not any(data.values()):
        # Eine leere Antwort ist so unbrauchbar wie keine
        raise BookError("offline")
    data["pid"] = pid or asked
    data["latin"] = data["latin"] or data["pid"]
    try:
        return SPECIES(data)
    except vol.Invalid:
        return SPECIES({**data, "image": ""})


class Book:
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, changed: Callable[[], None]) -> None:
        self.hass, self._entry, self._changed = hass, entry, changed
        client_id, secret = entry.data.get(CONF_CLIENT_ID), entry.data.get(CONF_SECRET)
        self._api = OpenPlantBookApi(client_id, secret) if client_id and secret else None
        self._store: Store[dict[str, Any]] = Store(hass, 1, STORE_BOOK, atomic_writes=True, private=True)
        self._searches: dict[str, dict[str, Any]] = {}
        self._species: dict[str, dict[str, Any]] = {}
        self._until: datetime | None = None
        self._strikes = 0
        self._failed = False
        self._lock = asyncio.Lock()

    async def async_load(self) -> None:
        # Nur ein Zwischenspeicher: ist er unlesbar, beginnt er leer
        data = await self._store.async_load()
        if not isinstance(data, dict):
            return
        for key, item in (data.get("species") or {}).items():
            try:
                self._species[key] = {"at": item["at"], "data": SPECIES(item["data"])}
            except (KeyError, TypeError, vol.Invalid):
                continue
        self._searches = {key: item for key, item in (data.get("searches") or {}).items() if isinstance(item, dict) and parse(item.get("at")) and isinstance(item.get("items"), list)}
        self._until, self._strikes = parse(data.get("until")), data.get("strikes") if isinstance(data.get("strikes"), int) else 0

    @callback
    def _data(self) -> dict[str, Any]:
        return {"species": self._species, "searches": self._searches, "until": self._until.isoformat() if self._until else None, "strikes": self._strikes}

    @callback
    def _keep(self, cache: dict[str, dict[str, Any]], key: str, item: dict[str, Any], most: int) -> None:
        cache.pop(key, None)
        cache[key] = {"at": dt_util.utcnow().isoformat(), **item}
        while len(cache) > most:
            del cache[next(iter(cache))]
        self._store.async_delay_save(self._data, 5)

    async def async_stop(self) -> None:
        await self._store.async_save(self._data())

    @callback
    def async_unblock(self) -> None:
        """Neue Zugangsdaten: die Sperre galt dem alten Konto."""
        self._until, self._strikes = None, 0

    @callback
    def state(self) -> dict[str, Any]:
        """Für das Panel eines Administrators. Nie die Zugangsdaten selbst."""
        until = self._until if self._until and self._until > dt_util.utcnow() else None
        return {"account": self._api is not None, "failed": self._failed, "until": until.isoformat() if until else None}

    # ----- Anfragen -----

    def _fresh(self, item: dict[str, Any] | None, days: int) -> bool:
        return item is not None and (at := parse(item["at"])) is not None and dt_util.utcnow() - at < timedelta(days=days)

    async def _ask(self, call: Callable[[OpenPlantBookApi, dict[str, Any]], Awaitable[Any]]) -> Any:
        """Eine Anfrage nach der anderen: läuft eine in die Sperre, geht die nächste gar nicht erst hinaus."""
        if self._api is None:
            raise BookError("no_account")
        async with self._lock:
            if self._until and self._until > dt_util.utcnow():
                raise BookError("rate_limited")
            try:
                answer = await self._try(call)
            except BookError as err:
                if err.key == "rate_limited":
                    self._strikes = min(self._strikes + 1, 10)
                    self._until = dt_util.utcnow() + (err.wait or min(PAUSE * 2 ** (self._strikes - 1), PAUSE_MAX))
                    await self._store.async_save(self._data())
                    self._changed()
                elif err.key == "bad_login" and not self._failed:
                    self._failed = True
                    self._entry.async_start_reauth(self.hass)
                    self._changed()
                raise
            self._strikes = 0
            if self._failed:
                self._failed = False
                self._changed()
            return answer

    async def _try(self, call: Callable[[OpenPlantBookApi, dict[str, Any]], Awaitable[Any]]) -> Any:
        assert self._api is not None
        for attempt in (1, 2):
            token = self._api.token
            if token is None or datetime.fromisoformat(token["expires"]) < datetime.now() + timedelta(minutes=10):  # noqa: DTZ005
                self._api.token = await async_login(self.hass, self._entry.data[CONF_CLIENT_ID], self._entry.data[CONF_SECRET])
            seen: dict[str, Any] = {}

            async def check(answer: aiohttp.ClientResponse, seen: dict[str, Any] = seen) -> None:
                seen.update(status=answer.status, wait=answer.headers.get("Retry-After"))
                answer.raise_for_status()

            try:
                with _silence():
                    found = await call(self._api, {"timeout": TIMEOUT, "raise_for_status": check})
            except RateLimitError:
                found = None
            except (aiohttp.ClientError, TimeoutError, ValueError):
                raise BookError("offline") from None
            status = seen.get("status")
            if status == 429:
                raise BookError("rate_limited", _wait(seen["wait"]))
            if status in (401, 403):
                self._api.token = None
                if attempt == 1:
                    continue  # der Schlüssel wurde vielleicht vorzeitig ungültig
                raise BookError("bad_login")
            if status == 404:
                raise BookError("unknown_species")
            if status != 200 or not isinstance(found, dict):
                raise BookError("offline")
            return found
        raise BookError("offline")

    def known(self, text: str = "") -> list[dict[str, Any]]:
        """Bereits geladene Arten, die neuste zuerst: gehen ohne Konto, ohne Netz und ohne Anfrage."""
        words, found = text.casefold().split(), {}
        for item in reversed(self._species.values()):
            data = item["data"]
            if data["pid"] not in found and all(word in f"{data['latin']} {data['common']}".casefold() for word in words):
                found[data["pid"]] = {"pid": data["pid"], "latin": data["latin"], "common": data["common"], "image": data["image"] or picture_of(data["pid"])}
        return list(found.values())[:HITS]

    async def async_search(self, text: str) -> list[dict[str, Any]]:
        text = " ".join(text.casefold().split())
        if self._fresh(item := self._searches.get(text), SEARCH_DAYS):
            return item["items"]
        # Kodieren, was das SDK ungeprüft in die Adresse setzt
        answer = await self._ask(lambda api, options: api.async_plant_search(quote(text, safe=""), params={"limit": HITS}, request_kwargs=options))
        items = []
        for raw in answer.get("results") if isinstance(answer.get("results"), list) else []:
            if isinstance(raw, dict) and (pid := _text(raw.get("pid"), 100)):
                items.append({"pid": pid, "latin": _text(raw.get("display_pid"), 120) or pid, "common": _text(raw.get("alias"), 120), "image": picture_of(pid)})
        self._keep(self._searches, text, {"items": items}, SEARCH_MAX)
        return items

    async def async_species(self, pid: str, lang: str) -> dict[str, Any]:
        key = f"{lang}|{pid}"
        old = self._species.get(key)
        if self._fresh(old, SPECIES_DAYS):
            return old["data"]
        try:
            raw = await self._ask(lambda api, options: api.async_plant_detail_get(quote(pid, safe=""), lang=lang, params={"include": "care"}, request_kwargs=options))
            data = species_of(raw, lang, pid)
        except BookError as err:
            # Lieber die ältere Fassung oder eine in anderer Sprache als gar keine
            if err.key != "unknown_species" and (old := old or next((item for name, item in self._species.items() if name.partition("|")[2] == pid), None)):
                return old["data"]
            raise
        self._keep(self._species, key, {"data": data}, SPECIES_MAX)
        return data


async def async_remove(hass: HomeAssistant) -> None:
    await Store(hass, 1, STORE_BOOK).async_remove()
