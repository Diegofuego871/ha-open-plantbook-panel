"""OpenPlantbook: Suche, Art, Zwischenspeicher, Kontingent und Zugangsdaten. Ein nachgestellter Server, das SDK ist echt. Alle Daten sind erfunden."""

from __future__ import annotations

from datetime import timedelta
import json
import logging
from typing import Any

from aiohttp import web
import pytest
from homeassistant.config_entries import SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType

from custom_components.open_plantbook_panel import book as book_module
from custom_components.open_plantbook_panel.book import Book, BookError, picture_of, species_of
from custom_components.open_plantbook_panel.const import CONF_CLIENT_ID, CONF_SECRET, DOMAIN

from .common import Garden

LOGIN = {CONF_CLIENT_ID: "geheime-kennung", CONF_SECRET: "geheimes-wort"}
DETAIL = {
    "pid": "monstera erfunden", "display_pid": "Monstera erfunden", "alias": "Swiss cheese", "image_url": "https://opb-img.plantbook.io/monstera erfunden.jpg", "image_source": "Erfundene Quelle",
    "image_license": "CC0", "min_soil_moist": 15, "max_soil_moist": 60, "min_soil_ec": 350, "max_soil_ec": 2000, "min_temp": 12, "max_temp": 32, "min_env_humid": None, "max_env_humid": 85,
    "min_light_lux": 900, "max_light_lux": 9999999, "common_names": [{"name": "Fensterblatt", "language_code": "de"}, {"name": "Costilla", "language_code": "es"}],
    "care": {"watering": "Alle\n  Wochen", "soil": 7, "poison": "ja"},
}


class Server:
    """Verhält sich wie die API laut ihrem Schema."""

    def __init__(self) -> None:
        self.calls: list[str] = []
        self.status: dict[str, tuple[int, dict[str, str]]] = {}
        self.queries: list[dict[str, str]] = []
        # So lange gilt der Zugangsschlüssel, in Sekunden
        self.valid = 2592000

    def _answer(self, name: str, data: Any) -> web.Response:
        self.calls.append(name)
        status, headers = self.status.get(name, (200, {}))
        return web.json_response(data if status == 200 else {"detail": "geheimer Text des Servers"}, status=status, headers=headers)

    async def token(self, request: web.Request) -> web.Response:
        form = await request.post()
        if self.status.get("token", (200,))[0] == 200 and form["client_secret"] != LOGIN[CONF_SECRET]:
            self.calls.append("token")
            return web.json_response({"error": "invalid_client"}, status=401)
        return self._answer("token", {"access_token": "geheimer-schluessel", "expires_in": self.valid})

    async def search(self, request: web.Request) -> web.Response:
        assert request.headers["Authorization"] == "Bearer geheimer-schluessel"
        self.queries.append(dict(request.query))
        return self._answer("search", {"count": 2, "results": [{"pid": "monstera erfunden", "display_pid": "Monstera erfunden", "alias": "Swiss cheese"}, {"pid": None}, "kaputt"]})

    async def detail(self, request: web.Request) -> web.Response:
        self.queries.append({"pid": request.match_info["pid"], **request.query})
        return self._answer("detail", DETAIL)


@pytest.fixture
async def server(aiohttp_server, monkeypatch: pytest.MonkeyPatch, socket_enabled) -> Server:
    fake, app = Server(), web.Application()
    app.router.add_post("/token/", fake.token)
    app.router.add_get("/plant/search", fake.search)
    app.router.add_get("/plant/detail/{pid}/", fake.detail)
    running = await aiohttp_server(app)
    base = str(running.make_url("")).rstrip("/")
    monkeypatch.setattr(book_module, "BASE", base)
    real = book_module.OpenPlantBookApi
    monkeypatch.setattr(book_module, "OpenPlantBookApi", lambda client_id, secret: real(client_id, secret, base_url=base))
    return fake


@pytest.fixture
async def book(hass: HomeAssistant, server: Server, freezer) -> Book:
    freezer.move_to("2026-06-10 10:00:00+00:00")
    garden = Garden(hass, freezer, data=LOGIN)
    await garden.start()
    return garden.manager.book


async def fails(call) -> str:
    with pytest.raises(BookError) as err:
        await call
    return err.value.key


async def test_search_is_encoded_and_remembered(book: Book, server: Server) -> None:
    found = await book.async_search("  Monstera&limit=1  × ")
    assert found == [{"pid": "monstera erfunden", "latin": "Monstera erfunden", "common": "Swiss cheese", "image": "https://opb-img.plantbook.io/monstera%20erfunden.jpg"}]
    assert server.queries == [{"alias": "monstera&limit=1 ×", "limit": "60"}]
    # Dieselbe Suche und das Zeichen der Anmeldung kosten keine zweite Anfrage
    assert await book.async_search("monstera&LIMIT=1 ×") == found
    await book.async_search("anderes")
    assert server.calls == ["token", "search", "search"]


async def test_species_brings_limits_picture_and_care(book: Book, server: Server) -> None:
    species = await book.async_species("monstera erfunden", "de")
    assert server.queries == [{"pid": "monstera erfunden", "include": "care", "lang": "de"}]
    assert (species["latin"], species["common"], species["image_source"], species["image_license"]) == ("Monstera erfunden", "Fensterblatt", "Erfundene Quelle", "CC0")
    assert species["image"] == "https://opb-img.plantbook.io/monstera%20erfunden.jpg"
    # Unvollständige Paare fehlen, Unmögliches wird auf den möglichen Bereich begrenzt
    assert species["limits"] == {"moisture": [15, 60], "conductivity": [350, 2000], "temperature": [12, 32], "illuminance": [900, 200000]}
    assert species["care"] == {"watering": "Alle Wochen"}
    assert await book.async_species("monstera erfunden", "de") == species and server.calls.count("detail") == 1
    assert [item["common"] for item in book.known("FENSTER")] == ["Fensterblatt"] and not book.known("rose")


@pytest.mark.parametrize("raw", [{}, {"pid": "x", "common_names": "x", "care": [], "image_url": "javascript:alert(1)"}, {"pid": "x", "min_temp": True, "max_temp": 5}, {"pid": "x", "image_url": "https://x/\"onerror=1"}, {"common_names": 5}, {"common_names": True}, {"min_temp": 5, "max_temp": float("nan")}])
def test_strange_answers_do_no_harm(raw: dict[str, Any]) -> None:
    species = species_of({"pid": "x", **raw}, "de")
    assert species["latin"] == "x" and not species["limits"] and "javascript" not in species["image"] and '"' not in species["image"]


@pytest.mark.parametrize("pid", [None, "", 5])
async def test_an_answer_without_an_id_keeps_the_one_asked_for(book: Book, server: Server, monkeypatch: pytest.MonkeyPatch, pid: Any) -> None:
    """Sonst liesse sich die Art später nicht mehr laden, und im Zwischenspeicher stünden alle solchen unter derselben leeren Kennung."""
    monkeypatch.setitem(DETAIL, "pid", pid)
    species = await book.async_species("anderes", "de")
    assert (species["pid"], species["latin"], species["common"]) == ("anderes", "Monstera erfunden", "Fensterblatt")
    monkeypatch.delitem(DETAIL, "display_pid")
    assert (await book.async_species("drittes", "de"))["latin"] == "drittes"
    assert [item["pid"] for item in book.known()] == ["drittes", "anderes"]


@pytest.mark.parametrize("empty", [{}, {"pid": None}, {"pid": " ", "display_pid": None, "alias": "", "min_temp": None, "care": {}}])
async def test_an_empty_answer_is_no_species(book: Book, server: Server, freezer, monkeypatch: pytest.MonkeyPatch, empty: dict[str, Any]) -> None:
    """Steht gar nichts darin, ist die Antwort unbrauchbar: ein klarer Fehler, oder die ältere Fassung."""
    old = await book.async_species("monstera erfunden", "de")
    for key in list(DETAIL):
        monkeypatch.delitem(DETAIL, key)
    for key, value in empty.items():
        monkeypatch.setitem(DETAIL, key, value)
    assert await fails(book.async_species("anderes", "de")) == "offline"
    freezer.tick(timedelta(days=book_module.SPECIES_DAYS + 1))
    assert await book.async_species("monstera erfunden", "de") == old and server.calls.count("detail") == 3
    # Nichts davon landet im Zwischenspeicher
    assert [item["pid"] for item in book.known()] == ["monstera erfunden"]


def test_an_impossibly_large_limit_is_capped() -> None:
    assert species_of({"pid": "x", "min_soil_moist": 10, "max_soil_moist": 10**400, "min_temp": -(10**400), "max_temp": 30}, "de")["limits"] == {"moisture": [10, 100], "temperature": [-40, 30]}


@pytest.mark.parametrize("seconds", [240, 0, 10**12, -(10**12)])
async def test_a_strange_validity_of_the_login_does_no_harm(book: Book, server: Server, seconds: int) -> None:
    """Bei höchstens fünf Minuten meldete sich sonst das SDK selbst nochmals an, ohne Zeitlimit und mit Fehlern, die hier niemand erwartet."""
    server.valid = seconds
    assert await book.async_search("monstera")
    assert server.calls == ["token", "search"]


def test_pid_cannot_leave_the_picture_folder() -> None:
    assert picture_of("../a b?c") == "https://opb-img.plantbook.io/..%2Fa%20b%3Fc.jpg"


async def test_rate_limit_stops_everything_until_it_is_over(hass: HomeAssistant, book: Book, server: Server, freezer) -> None:
    await book.async_species("monstera erfunden", "de")
    server.status["search"] = (429, {"Retry-After": "7200"})
    assert await fails(book.async_search("rose")) == "rate_limited"
    assert book.state()["until"] == "2026-06-10T12:00:00+00:00"
    count = len(server.calls)
    assert await fails(book.async_search("tulpe")) == "rate_limited" and len(server.calls) == count
    # Bereits Geladenes geht weiter, auch in einer anderen Sprache
    assert (await book.async_species("monstera erfunden", "en"))["pid"] == "monstera erfunden"
    # Auch nach einem Neustart
    assert await hass.config_entries.async_reload(hass.config_entries.async_entries(DOMAIN)[0].entry_id)
    again = hass.config_entries.async_entries(DOMAIN)[0].runtime_data.book
    assert again.state()["until"] == "2026-06-10T12:00:00+00:00" and await fails(again.async_search("tulpe")) == "rate_limited" and len(server.calls) == count
    assert again.known()
    freezer.tick(timedelta(hours=2, seconds=1))
    server.status.clear()
    assert await again.async_search("tulpe") and again.state()["until"] is None


async def test_rate_limit_without_a_time_waits_longer_each_time(book: Book, server: Server, freezer) -> None:
    server.status["token"] = (429, {})  # auch beim Anmelden: nicht "falsche Zugangsdaten"
    waits = []
    for _ in range(6):
        assert await fails(book.async_search("rose")) == "rate_limited"
        wait = book_module.parse(book.state()["until"]) - book_module.dt_util.utcnow()
        waits.append(wait.total_seconds() / 3600)
        freezer.tick(wait + timedelta(seconds=1))
    assert waits == [1, 2, 4, 8, 16, 24]


async def test_errors_are_told_apart(hass: HomeAssistant, book: Book, server: Server) -> None:
    server.status["detail"] = (404, {})
    assert await fails(book.async_species("fehlt", "de")) == "unknown_species"
    server.status["search"] = server.status["detail"] = (500, {})
    assert await fails(book.async_search("rose")) == "offline" and await fails(book.async_species("x", "de")) == "offline"
    server.status["search"] = (401, {})
    assert await fails(book.async_search("rose")) == "bad_login" and book.state()["failed"]
    await hass.async_block_till_done()
    # Home Assistant bittet einmal um neue Zugangsdaten
    assert await fails(book.async_search("rose")) == "bad_login"
    assert [flow["context"]["source"] for flow in hass.config_entries.flow.async_progress_by_handler(DOMAIN)] == ["reauth"]


async def test_no_network(book: Book, monkeypatch: pytest.MonkeyPatch, server: Server) -> None:
    monkeypatch.setattr(book_module, "BASE", "http://127.0.0.1:1")
    assert await fails(book.async_search("rose")) == "offline" and book.state()["until"] is None


async def leaks(hass: HomeAssistant, book: Book, server: Server, hass_ws_client, caplog: pytest.LogCaptureFixture, *rounds: dict[str, tuple[int, dict[str, str]]]) -> list[str]:
    """Fragt wie das Panel, je Runde mit anderen Antworten des Servers. Was davon steht in Antworten, Zuständen, im Zwischenspeicher oder im ausführlichen Log?"""
    caplog.set_level(logging.DEBUG)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/subscribe"})
    answers = [await client.receive_json(), await client.receive_json()]
    for number, server.status in enumerate(rounds):
        for command, values in (("book_search", {"text": f"rose {number}"}), ("book_species", {"pid": f"x{number}", "lang": "de"})):
            await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", **values})
            while (answer := await client.receive_json())["type"] != "result":
                answers.append(answer)
            answers.append(answer)
        book.async_unblock()
    await book.async_stop()
    ours = "\n".join(record.getMessage() + str(record.exc_text or "") for record in caplog.records if record.name.startswith(("custom_components.open_plantbook_panel", "openplantbook_sdk")))
    text = json.dumps([answers, book._data(), [state.as_dict() for state in hass.states.async_all()]], default=str) + ours
    assert "ERROR" not in {record.levelname for record in caplog.records if record.name.startswith("openplantbook_sdk")}
    return [secret for secret in (*LOGIN.values(), "geheimer-schluessel", "geheimer Text") if secret in text]


async def test_credentials_never_leave_the_entry(hass: HomeAssistant, book: Book, server: Server, hass_ws_client, caplog: pytest.LogCaptureFixture) -> None:
    """Weder im Panel noch in Zuständen, im Zwischenspeicher oder im Log, auch nicht bei Fehlern und mit ausführlichem Log."""
    assert not await leaks(hass, book, server, hass_ws_client, caplog, *({name: (status, {}) for name in ("search", "detail")} for status in (200, 401, 429, 500)))


@pytest.mark.parametrize("status", [401, 429, 500])
async def test_a_failed_login_names_no_credentials(hass: HomeAssistant, book: Book, server: Server, hass_ws_client, caplog: pytest.LogCaptureFixture, status: int) -> None:
    """Beim Anmelden selbst gehen die Zugangsdaten hinaus: gerade dort steht sonst leicht etwas davon in einer Antwort oder im Log."""
    assert not await leaks(hass, book, server, hass_ws_client, caplog, {"token": (status, {})})
    assert set(server.calls) == {"token"}


@pytest.mark.parametrize("status", [301, 302, 307, 308])
async def test_the_login_never_follows_a_redirect(book: Book, server: Server, aiohttp_server, status: int) -> None:
    """Bei 307 und 308 gingen Kennung und Geheimnis sonst an die genannte Adresse."""
    reached: list[str] = []

    async def other(request: web.Request) -> web.Response:
        reached.append(await request.text())
        return web.json_response({"access_token": "geheimer-schluessel", "expires_in": 3600})

    app = web.Application()
    app.router.add_route("*", "/token/", other)
    server.status["token"] = (status, {"Location": str((await aiohttp_server(app)).make_url("/token/"))})
    assert await fails(book.async_search("rose")) == "offline"
    assert not reached and server.calls == ["token"] and not book.state()["failed"]


async def test_commands(hass: HomeAssistant, book: Book, server: Server, hass_ws_client) -> None:
    client = await hass_ws_client(hass)

    async def ask(command: str, **values: Any) -> Any:
        await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", **values})
        answer = await client.receive_json()
        return answer["result"] if answer["success"] else answer["error"]["code"]

    assert (await ask("book_search", text="mo"))["known"] is True and not server.calls
    found = await ask("book_search", text="monstera")
    assert len(found["items"]) == 1 and found["problem"] is None and found["known"] is False
    assert (await ask("book_species", pid="monstera erfunden", lang="de"))["species"]["common"] == "Fensterblatt"
    server.status["search"] = server.status["detail"] = (429, {"Retry-After": "600"})
    found = await ask("book_search", text="fensterblatt")
    # Während der Sperre findet die Suche, was schon geladen ist
    assert found["problem"] == "rate_limited" and found["until"] and [item["pid"] for item in found["items"]] == ["monstera erfunden"]
    assert await ask("book_species", pid="anderes", lang="de") == "rate_limited"
    assert await ask("book_species", pid="x", lang="de&x=1") == "invalid_format"


async def test_without_an_account(hass: HomeAssistant, garden: Garden) -> None:
    assert await fails(garden.manager.book.async_search("rose")) == "no_account"
    assert garden.manager.snapshot()["book"] == {"account": False, "failed": False, "until": None}
    assert "book" not in garden.manager.for_everyone(garden.manager.snapshot())


# ----- Einrichten -----


async def test_the_wizard_explains_and_checks(hass: HomeAssistant, server: Server) -> None:
    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert flow["type"] is FlowResultType.MENU and flow["menu_options"] == ["connect", "skip"]
    form = await hass.config_entries.flow.async_configure(flow["flow_id"], {"next_step_id": "connect"})
    assert set(form["description_placeholders"]) == {"register", "login", "keys"}

    async def submit(client_id: str, secret: str) -> dict[str, Any]:
        # Nach einem Fehler geht es im selben Fenster weiter
        return await hass.config_entries.flow.async_configure(flow["flow_id"], {CONF_CLIENT_ID: client_id, CONF_SECRET: secret})

    assert (await submit("x", " "))["errors"] == {"base": "incomplete"}
    wrong = await submit("x", "falsch")
    assert wrong["errors"] == {"base": "bad_login"}
    assert "falsch" not in str(wrong["data_schema"].schema)
    for status, error in ((429, "rate_limited"), (503, "offline")):
        server.status["token"] = (status, {})
        assert (await submit(*LOGIN.values()))["errors"] == {"base": error}
    server.status.clear()
    done = await submit(f" {LOGIN[CONF_CLIENT_ID]} ", f"{LOGIN[CONF_SECRET]}\n")
    assert done["type"] is FlowResultType.CREATE_ENTRY and done["data"] == LOGIN
    await hass.async_block_till_done()


async def test_without_an_account_first_then_with_one(hass: HomeAssistant, garden: Garden, server: Server) -> None:
    key = await garden.plant()
    configure = hass.config_entries.flow.async_configure
    # Ohne Konto führt "Neu konfigurieren" direkt zur Anleitung
    flow = await garden.entry.start_reconfigure_flow(hass)
    assert flow["step_id"] == "connect"
    done = await configure(flow["flow_id"], LOGIN)
    # Den Satz dazu liefert Home Assistant, darum steht hier keiner in strings.json
    assert done["reason"] == "reconfigure_successful" and done["translation_domain"] == "homeassistant"
    await hass.async_block_till_done()
    assert garden.manager.book.state()["account"] and key in garden.manager.settings.plants
    for start, reason in ((garden.entry.start_reconfigure_flow, "reconfigure_successful"), (garden.entry.start_reauth_flow, "reauth_successful")):
        flow = await start(hass)
        assert flow["type"] is FlowResultType.MENU
        form = await configure(flow["flow_id"], {"next_step_id": "connect"})
        done = await configure(form["flow_id"], LOGIN)
        assert done["reason"] == reason and done["translation_domain"] == "homeassistant"
        await hass.async_block_till_done()
    flow = await garden.entry.start_reauth_flow(hass)
    assert (await configure(flow["flow_id"], {"next_step_id": "skip"}))["reason"] == "reauth_successful"
    await hass.async_block_till_done()
    assert not garden.manager.book.state()["account"] and dict(garden.entry.data) == {}


async def test_set_up_without_an_account(hass: HomeAssistant) -> None:
    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    done = await hass.config_entries.flow.async_configure(flow["flow_id"], {"next_step_id": "skip"})
    assert done["type"] is FlowResultType.CREATE_ENTRY and done["data"] == {}
    await hass.async_block_till_done()
