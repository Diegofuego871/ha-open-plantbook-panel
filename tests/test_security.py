"""
Zusagen zur Anmeldung, vollständig statt am Beispiel (Vorbild: V-ZUG Panel).

- Jeder WebSocket-Befehl verlangt einen Administrator, ausser den zwei lesenden in READING und "Gegossen" in "done" und "undo"; ein neuer Befehl ohne Eintrag in COMMANDS lässt die Tests scheitern.
- Ohne Anmeldung erreichbar ist nur der Quelltext des Panels, nie Daten oder Bilder des Nutzers.
- Was HACS bei früheren Aufnahmen beanstandet hat, kommt hier nie vor: Dateien ohne Anmeldung, Dateizugriffe im Event-Loop, Zugriff auf Interna
  anderer Integrationen, Eingriffe in deren Geräte und Entitäten.
"""

from __future__ import annotations

import builtins
from datetime import timedelta
import json
import os
from pathlib import Path
import re
import sys
import threading

import pytest
from homeassistant.auth.const import GROUP_ID_READ_ONLY, GROUP_ID_USER
from homeassistant.components.websocket_api import DOMAIN as WS_DOMAIN
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import Unauthorized
from homeassistant.util import dt as dt_util

from custom_components.open_plantbook_panel import const
from custom_components.open_plantbook_panel.const import DOMAIN
from custom_components.open_plantbook_panel.settings import GROUP, HOUSE

from .common import Garden, jpeg

INTEGRATION = Path(__file__).resolve().parents[1] / "custom_components" / DOMAIN
KEY = "0" * 32

# Jeder Befehl mit einer gültigen kleinsten Nachricht
COMMANDS: dict[str, dict] = {
    "subscribe": {},
    "log": {"plant_id": KEY},
    "choices": {},
    "add_plant": {"plant": {"name": "x"}},
    "save_plant": {"plant_id": KEY, "plant": {"name": "x"}},
    "remove_plant": {"plant_id": KEY},
    "save_order": {"plant_ids": [KEY]},
    "save_areas": {"area_ids": [""]},
    "done": {"plant_id": KEY, "kind": "water"},
    "find_waterings": {"plant_id": KEY},
    "add_waterings": {"plant_id": KEY, "items": [{"at": "2026-06-01T08:00:00Z", "from": 20, "to": 45}]},
    "learn_threshold": {"entity_id": "sensor.x"},
    "export": {"plant_id": KEY},
    "undo": {"plant_id": KEY, "entry_id": "x"},
    "save_task": {"task": {"kind": "feed", "every": 30}, "plant_ids": [KEY]},
    "save_house": {"house": {}},
    "follow_design": {"plant_ids": [KEY]},
    "save_group": {"group": {"name": "x", "phones": ["notify.mobile_app_x"]}},
    "delete_group": {"group_id": KEY},
    "preview": {"plant": {"name": "x"}},
    "test_plant": {"plant": {"name": "x"}},
    "test_target": {"target": "notify.mobile_app_x"},
    "book_search": {"text": "monstera"},
    "book_species": {"pid": "x", "lang": "de"},
    "translate": {},
}
# Kacheln und Protokoll darf jeder Benutzer sehen, rein lesend. "done" und "undo" prüfen selbst, was ein Benutzer ohne
# Administratorrechte darf (eigener Test)
READING = {"subscribe", "log"}
WATER = {"done", "undo"}


def test_every_command_is_listed(hass: HomeAssistant, garden: Garden) -> None:
    assert {name for name in hass.data[WS_DOMAIN] if name.startswith(f"{DOMAIN}/")} == {f"{DOMAIN}/{name}" for name in COMMANDS}


@pytest.mark.parametrize("command", sorted(set(COMMANDS) - READING))
async def test_commands_need_an_admin(hass: HomeAssistant, garden: Garden, hass_ws_client, hass_read_only_access_token: str, command: str) -> None:
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", **COMMANDS[command]})
    answer = await client.receive_json()
    assert answer["success"] is False and answer["error"]["code"] == "unauthorized"


@pytest.mark.parametrize("command", sorted(set(COMMANDS) - READING - WATER))
async def test_a_normal_user_is_no_admin(hass: HomeAssistant, garden: Garden, hass_ws_client, command: str) -> None:
    """Nicht nur, wer bloss lesen darf: Eine Prüfung wie bei "done" liesse jeden Mitbewohner durch, und der Test oben bemerkte es nicht."""
    user = await hass.auth.async_create_user("Kind", group_ids=[GROUP_ID_USER])
    client = await hass_ws_client(hass, hass.auth.async_create_access_token(await hass.auth.async_create_refresh_token(user, "https://example.com/app")))
    await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", **COMMANDS[command]})
    answer = await client.receive_json()
    assert answer["success"] is False and answer["error"]["code"] == "unauthorized"


async def test_other_users_only_read_what_the_tile_shows(hass: HomeAssistant, garden: Garden, hass_ws_client, hass_read_only_access_token: str) -> None:
    group = GROUP({"name": "Geheime Gruppe", "phones": ["notify.mobile_app_anna"]})
    await garden.manager.settings.async_save_group(group)
    await garden.manager.settings.async_save_house(HOUSE({"defaults": {"recipients": {"list": ["notify.mobile_app_anna"]}}}))
    sensor = await garden.sense("moisture", 40)
    key = await garden.plant(sensors={"moisture": sensor}, own={"recipients": {"list": [f"group:{group['id']}"]}})
    user = await hass.auth.async_create_user("Geheime Person")
    garden.manager.log.async_add(key, "sent", targets=["Annas Telefon"], reasons=["moisture_low"], user=user.id)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": f"{DOMAIN}/subscribe"})
    assert (await client.receive_json())["success"]
    first = (await client.receive_json())["event"]
    # Auch jede spätere Nachricht ist gekürzt
    await garden.sense("moisture", 41)
    later = (await client.receive_json())["event"]
    assert first != later
    for data in (first, later):
        assert set(data) == {"plants", "areas", "version", "admin", "water"} and data["admin"] is False and data["water"] is False
        (tile,) = data["plants"]
        assert set(tile) == {"id", "name", "area_id", "area", "species", "picture", "show", "readings", "battery", "weak", "status", "problems", "lost", "tasks", "watered", "fertilized", "dry"}
        assert not [secret for secret in ("anna", "Geheime", group["id"]) if secret in json.dumps(data)]
    await client.send_json_auto_id({"type": f"{DOMAIN}/log", "plant_id": key})
    while (answer := await client.receive_json())["type"] != "result":
        pass
    (entry,) = answer["result"]["entries"]
    assert set(entry) == {"id", "at", "kind", "data"} and entry["data"] == {"reasons": ["moisture_low"]}
    # Der Sensor der Dashboard-Karte zeigt jedem dasselbe wie die Kachel
    card = next(state for state in hass.states.async_all("sensor") if "plant" in state.attributes)
    assert card.attributes["plant"] == later["plants"][0]


async def test_every_user_may_undo_watering_and_nothing_else(hass: HomeAssistant, garden: Garden, hass_ws_client, hass_read_only_access_token: str) -> None:
    """Entscheid des Nutzers, 2026-12-27: Jeder darf "Gegossen" zurücknehmen, auch das von anderen und vom Sensor Erkanntes. Sonst nichts."""
    key = await garden.plant(tasks=[{"id": "1" * 32, "kind": "repot", "every": 700}])
    tracker, log = garden.manager.tracker, garden.manager.log
    feed, repot = tracker.async_done(key, "feed"), tracker.async_done(key, "repot", task_id="1" * 32)
    first = tracker.async_done(key, "water")
    second = tracker.async_done(key, "water", how="sensor", **{"from": 12, "to": 48, "count": 3})
    user = await hass.auth.async_create_user("Kind", group_ids=[GROUP_ID_USER])
    child = await hass_ws_client(hass, hass.auth.async_create_access_token(await hass.auth.async_create_refresh_token(user, "https://example.com/app")))
    reader = await hass_ws_client(hass, hass_read_only_access_token)

    async def ask(client, command: str, **values) -> dict:
        await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", "plant_id": key, **values})
        return await client.receive_json()

    async def offered(client) -> list[str]:
        return [entry["id"] for entry in (await ask(client, "log"))["result"]["entries"] if entry.get("undo")]

    # Wen Home Assistant nur lesen lässt, der darf auch das nicht, und das Protokoll bietet es ihm nicht an
    assert await offered(reader) == [] and (await ask(reader, "undo", entry_id=second))["error"]["code"] == "unauthorized"
    for refused in (feed, repot, "fehlt"):
        assert (await ask(child, "undo", entry_id=refused))["error"]["code"] == "unauthorized"
    for entry, code in ((first, "cannot_undo"), (second, None), (first, None)):
        assert (await ask(child, "undo", entry_id=entry)).get("error", {}).get("code") == code
        if code is None:
            assert log.get(key, entry) is None
    assert garden.manager.view(key)["watered"] is None and {entry["id"] for entry in log.entries(key)} >= {feed, repot}
    assert await offered(child) == []
    tracker.async_done(key, "water")
    assert await offered(child) == [log.entries(key)[-1]["id"]]


async def test_every_user_may_water_and_nothing_else(hass: HomeAssistant, garden: Garden, hass_ws_client) -> None:
    """Entscheid des Nutzers: "Gegossen" steht allen zur Verfügung, alles andere nur Administratoren."""
    water, feed = {"id": "1" * 32, "kind": "water", "every": 7}, {"id": "2" * 32, "kind": "feed", "every": 30}
    key = await garden.plant(tasks=[water, feed])
    before = garden.manager.states.of(key)["tasks"][feed["id"]]["last"]
    await garden.wait(hours=2)
    user = await hass.auth.async_create_user("Kind", group_ids=[GROUP_ID_USER])
    client = await hass_ws_client(hass, hass.auth.async_create_access_token(await hass.auth.async_create_refresh_token(user, "https://example.com/app")))

    async def ask(**values) -> dict:
        await client.send_json_auto_id({"type": f"{DOMAIN}/done", "plant_id": key, **values})
        return await client.receive_json()

    for refused in ({"kind": "feed"}, {"kind": "own", "task_id": feed["id"]}, {"kind": "water", "at": dt_util.utcnow().isoformat()}):
        assert (await ask(**refused))["error"]["code"] == "unauthorized"
    assert garden.manager.view(key)["watered"] is None
    # Unter "Gegossen" lässt sich keine andere Aufgabe abhaken
    assert (await ask(kind="water", task_id=feed["id"]))["success"]
    assert garden.manager.view(key)["watered"] and garden.manager.states.of(key)["tasks"][feed["id"]]["last"] == before
    assert garden.manager.states.of(key)["tasks"][water["id"]]["last"] == garden.manager.view(key)["watered"]
    assert garden.manager.log.entries(key)[-1]["user"] == user.id


async def test_entities_follow_the_rights_of_home_assistant(hass: HomeAssistant, garden: Garden, hass_admin_user) -> None:
    """
    Entscheid des Nutzers (2026-12-27): Grenzwerte, Aufgabenliste und die Knöpfe "Gegossen" und "Gedüngt" sind gewöhnliche Entitäten. Jeder normale
    Benutzer darf sie bedienen, nur wen Home Assistant bloss lesen lässt, nicht. So steht es in CONCEPT.md und im Handbuch.
    """
    sensor = await garden.sense("moisture", 40)
    key = await garden.plant(sensors={"moisture": sensor}, limits={"moisture": [20, 60]}, tasks=[{"kind": "own", "every": 1, "name": "Drehen"}])
    await garden.wait(days=1, step=timedelta(minutes=30), alive=(sensor,))
    (item,) = hass.data["entity_components"]["todo"].get_entity("todo.plant_care").todo_items
    calls = (
        ("number", "set_value", {"entity_id": "number.plant_monstera_moisture_min", "value": 25}),
        ("button", "press", {"entity_id": "button.plant_monstera_watered"}),
        ("button", "press", {"entity_id": "button.plant_monstera_fertilized"}),
        ("todo", "update_item", {"entity_id": "todo.plant_care", "item": item.uid, "status": "completed"}),
    )
    # hass_admin_user: ohne ihn wäre der erste neue Benutzer der Besitzer und dürfte alles
    guest = await hass.auth.async_create_user("Gast", group_ids=[GROUP_ID_READ_ONLY])
    child = await hass.auth.async_create_user("Kind", group_ids=[GROUP_ID_USER])
    before = garden.manager.log.entries(key)
    for domain, service, data in calls:
        with pytest.raises(Unauthorized):
            await hass.services.async_call(domain, service, data, blocking=True, context=Context(user_id=guest.id))
    assert garden.manager.settings.plants[key]["limits"]["moisture"] == [20, 60] and garden.manager.log.entries(key) == before
    for domain, service, data in calls:
        await hass.services.async_call(domain, service, data, blocking=True, context=Context(user_id=child.id))
    assert garden.manager.settings.plants[key]["limits"]["moisture"] == [25, 60]
    assert [(entry["kind"], entry["user"]) for entry in garden.manager.log.entries(key)[-3:]] == [("watered", child.id), ("fertilized", child.id), ("done", child.id)]


async def test_a_user_who_loses_the_admin_right_sees_less_at_once(hass: HomeAssistant, garden: Garden, hass_ws_client, hass_admin_user) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/subscribe"})
    await client.receive_json()
    assert "house" in (await client.receive_json())["event"]
    hass_admin_user.groups = []
    hass_admin_user.invalidate_cache() if hasattr(hass_admin_user, "invalidate_cache") else None
    await garden.plant()
    assert set((await client.receive_json())["event"]) == {"plants", "areas", "version", "admin", "water"}


def test_only_the_panel_source_is_public() -> None:
    """Eine weitere Adresse ohne Anmeldung (oder ein statischer Pfad, ein Webhook, eine Route direkt am Webserver) muss hier bewusst eingetragen werden."""
    code = {path.name: path.read_text(encoding="utf-8") for path in INTEGRATION.glob("*.py")}
    assert {name: len(re.findall(r"requires_auth\b[^=\n]*=\s*False", text)) for name, text in code.items() if "requires_auth" in text} == {"panel.py": 1}
    assert not [name for name, text in code.items() if re.search(r"async_register_static_paths|\bwebhook\b|app\.router", text)]


def test_no_diagnostics_without_a_look_at_the_credentials() -> None:
    """Diagnosedaten landen in öffentlichen Fehlermeldungen. Kommen sie dazu, gehört hierher ein Test, dass `client_id` und `secret` darin fehlen."""
    assert not (INTEGRATION / "diagnostics.py").exists()


async def test_every_address_needs_a_login(hass: HomeAssistant, garden: Garden, hass_client_no_auth) -> None:
    """Am laufenden Server statt am Quelltext: ohne Anmeldung antwortet nur der Quelltext des Panels."""
    own = {resource.canonical for resource in hass.http.app.router.resources() if DOMAIN in resource.canonical}
    assert own == {f"/{DOMAIN}_files/{{name}}", f"/api/{DOMAIN}/picture", f"/api/{DOMAIN}/picture/{{name}}", f"/api/{DOMAIN}/picture/{{name}}/{{part}}"}
    client = await hass_client_no_auth()
    for address in (f"/api/{DOMAIN}/picture/{KEY}", f"/api/{DOMAIN}/picture/{KEY}?authSig=falsch", f"/api/{DOMAIN}/picture/{KEY}/50,50,1"):
        assert (await client.get(address)).status == 401
    assert (await client.post(f"/api/{DOMAIN}/picture", data=jpeg())).status == 401


async def test_no_file_access_in_the_event_loop(hass: HomeAssistant, garden: Garden, hass_client, monkeypatch: pytest.MonkeyPatch) -> None:
    loop_thread, found = threading.get_ident(), []

    def watch(module, name: str) -> None:
        real = getattr(module, name)

        def wrapper(*args, **kwargs):
            if threading.get_ident() == loop_thread:
                frame = sys._getframe(1)
                if frame.f_code.co_filename.endswith("linecache.py"):
                    return real(*args, **kwargs)  # asyncio merkt sich im Testmodus, woher eine Aufgabe kommt
                # Der Aufruf kann über pathlib oder glob gehen: zählt, wer sie gerufen hat
                while frame and frame.f_code.co_filename.startswith((sys.base_prefix, "<frozen")) and "site-packages" not in frame.f_code.co_filename:
                    frame = frame.f_back
                if frame and str(INTEGRATION) in frame.f_code.co_filename:
                    found.append(f"{Path(frame.f_code.co_filename).name}:{frame.f_lineno} {name}")
            return real(*args, **kwargs)

        monkeypatch.setattr(module, name, wrapper)

    for module, name in ((builtins, "open"), (os, "stat"), (os, "scandir"), (os, "listdir"), (os, "mkdir"), (os, "unlink")):
        watch(module, name)
    probe = compile("import pathlib; pathlib.Path('/').stat()", str(INTEGRATION / "probe.py"), "exec")
    exec(probe)
    assert found == ["probe.py:1 stat"], "die Beobachtung selbst wirkt nicht"
    found.clear()

    hass.data.pop(f"{DOMAIN}_static", None)
    await garden.restart()
    client = await hass_client()
    assert (await client.get(f"/{DOMAIN}_files/entry.js")).status == 200
    answer = await client.post(f"/api/{DOMAIN}/picture", data=jpeg())
    file = (await answer.json())["file"]
    assert (await client.get(f"/api/{DOMAIN}/picture/{file}")).status == 200
    key = await garden.plant(picture={"from": "own", "file": file})
    await garden.manager.async_remove_plant(key)
    assert await hass.config_entries.async_remove(garden.entry.entry_id)
    assert not found, found


def test_no_internals_of_other_integrations() -> None:
    """Fremde Daten nur über Zustände, Dienste und Verzeichnisse von Home Assistant, nie über `hass.data` oder interne Befehle."""
    code = {path.name: path.read_text(encoding="utf-8") for folder in (INTEGRATION, INTEGRATION / "panel") for path in folder.glob("*.*") if path.suffix in (".py", ".js")}
    assert not [name for name, text in code.items() if re.search(r"hacs", text, re.IGNORECASE)]
    # Der Name allein beweist nichts: nur Schlüssel aus const.py, und nur solche mit dem Namen dieser Integration
    own = {name for name, value in vars(const).items() if name.startswith("DATA_") and str(value).startswith(f"{DOMAIN}_")}
    foreign = {(name, key) for name, text in code.items() for key in re.findall(r"hass\.data(?:\[|\.\w+\()\s*([^\],)]+)", text) if key not in own}
    assert own and not foreign
    # Nichts davon darf die Integration tun: Entitäten oder Einträge anderer ein- und ausschalten oder entfernen
    banned = r"disabled_by\s*=|hidden_by|async_set_disabled_by|er\.async_get\(\w+\)\.async_(?:update|remove)|config_entries/|config/entity_registry/update"
    assert not [name for name, text in code.items() if re.search(banned, text)]


def test_foreign_text_never_becomes_html() -> None:
    """innerHTML nur dort, wo ausschliesslich eigene, feste Grafiken entstehen; jede neue Stelle muss hier bewusst eingetragen werden."""
    code = {path.name: path.read_text(encoding="utf-8") for path in (INTEGRATION / "panel").glob("*.js")}
    found = {name: len(re.findall(r"innerHTML|outerHTML|insertAdjacentHTML|document\.write", text)) for name, text in code.items()}
    assert {name: count for name, count in found.items() if count} == {"ui.js": 1, "tiles.js": 1, "chart.js": 3, "stats.js": 2, "open-plantbook-panel.js": 1}
    # Die übrigen Wege, auf denen aus Text HTML oder Code wird, kommen gar nicht vor
    assert not [name for name, text in code.items() if re.search(r"setHTML|createContextualFragment|parseFromString|srcdoc|\beval\(|new Function", text)]
