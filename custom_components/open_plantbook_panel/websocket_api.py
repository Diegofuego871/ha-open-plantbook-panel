"""
WebSocket-Befehle des Panels. Fehler gehen als Schlüssel ans Panel, nie als Ausnahmetext.

Alles, was etwas ändert, auslöst oder Einstellungen zeigt, verlangt einen Administrator. Lesen dürfen alle Benutzer nur die Kacheln
(ws_subscribe, für sie in einer gekürzten Fassung) und das Protokoll (ws_log, ohne Empfänger und Namen von Personen).
Eine Ausnahme nach Entscheid des Nutzers (2026-12-26): "Gegossen" darf jeder eintragen (ws_done), aber nichts anderes und nichts nachträglich.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import date, datetime, timedelta
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers import area_registry as ar
from homeassistant.util import dt as dt_util

from . import export, past
from .book import MIN_LETTERS, BookError
from .const import DATA_MANAGER, DETECT_POINTS, DOMAIN, TASK_KINDS
from .manager import Manager
from .phones import PHONE, name_of, owners, targets
from .readings import sensors
from .settings import GROUP, HOUSE, IDENT, PLANT, SENSOR, TARGET, TASK, Conflict, TooMany, Unknown, complete
from .state import parse
from .translate import choices as ai_choices

type Connection = websocket_api.ActiveConnection
type Msg = dict[str, Any]

# Was jeder Benutzer im Protokoll sieht. Empfänger und Personen gehören nicht dazu
PUBLIC = ("reason", "reasons", "value", "limit", "metrics", "how", "from", "to", "count", "task", "name", "earlier", "again", "failed")


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (
        ws_subscribe, ws_log, ws_choices, ws_add_plant, ws_save_plant, ws_remove_plant, ws_save_order, ws_save_areas, ws_done, ws_find_waterings, ws_learn_threshold, ws_add_waterings, ws_export, ws_undo, ws_save_task, ws_save_house, ws_follow_design, ws_save_group, ws_delete_group,
        ws_preview, ws_test_plant, ws_test_target, ws_book_search, ws_book_species, ws_translate,
    ):
        websocket_api.async_register_command(hass, command)


def _manager(hass: HomeAssistant, connection: Connection, msg: Msg) -> Manager | None:
    """Der laufende Verwalter; sonst geht "not_loaded" oder "unknown_plant" an das Panel und das Ergebnis ist None."""
    manager: Manager | None = hass.data.get(DATA_MANAGER)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "not_loaded")
        return None
    if "plant_id" in msg and msg["plant_id"] not in manager.settings.plants:
        connection.send_error(msg["id"], "unknown_plant", "unknown_plant")
        return None
    return manager


async def _change(connection: Connection, msg: Msg, save: Callable[[], Awaitable[Any]]) -> None:
    try:
        result = await save()
    except Conflict:
        connection.send_error(msg["id"], "conflict", "conflict")
    except Unknown:
        connection.send_error(msg["id"], "unknown_plant", "unknown_plant")
    except TooMany:
        connection.send_error(msg["id"], "too_many_tasks", "too_many_tasks")
    else:
        connection.send_result(msg["id"], result)


def _may_water(connection: Connection) -> bool:
    """Jeder Benutzer, ausser Home Assistant selbst lässt ihn nur lesen (Gruppe "read-only")."""
    return connection.user.is_admin or connection.user.permissions.access_all_entities(POLICY_CONTROL)


def _is_watering(entry: dict[str, Any] | None) -> bool:
    return entry is not None and entry["kind"] == "watered"


def _known_area(hass: HomeAssistant, connection: Connection, msg: Msg) -> bool:
    if msg.get("area_id") is None or ar.async_get(hass).async_get_area(msg["area_id"]):
        return True
    connection.send_error(msg["id"], "unknown_area", "unknown_area")
    return False


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is None:
        return
    last: dict[str, Any] | None = None

    @callback
    def send(data: dict[str, Any]) -> None:
        nonlocal last
        # Bei jeder Nachricht neu entschieden: wer das Recht verliert, bekommt es sofort zu spüren. Sonst geht nur Neues ans Panel
        data = {**(data if connection.user.is_admin else Manager.for_everyone(data)), "water": _may_water(connection)}
        if data != last:
            last = data
            connection.send_message(websocket_api.event_message(msg["id"], data))

    connection.subscriptions[msg["id"]] = manager.async_subscribe(send)
    connection.send_result(msg["id"])
    send(manager.snapshot())


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/log", vol.Required("plant_id"): str})
@websocket_api.async_response
async def ws_log(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is None:
        return
    admin, names = connection.user.is_admin, {}
    entries = []
    undoable = manager.tracker.undoable(msg["plant_id"]) if _may_water(connection) else set()
    for item in manager.log.entries(msg["plant_id"]):
        data = {key: value for key, value in item["data"].items() if key in PUBLIC or (admin and key in ("targets", "missed"))}
        found = {"id": item["id"], "at": item["at"], "kind": item["kind"], "data": data}
        if admin and (user_id := item["user"]):
            if user_id not in names:
                user = await hass.auth.async_get_user(user_id)
                names[user_id] = user.name if user else None
            found["who"] = names[user_id]
        if item["id"] in undoable and (admin or _is_watering(item)):
            found["undo"] = True
        entries.append(found)
    connection.send_result(msg["id"], {"entries": entries})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/choices"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_choices(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Auswahl für die Fenster des Panels: Sensoren, Telefone mit ihrem Benutzer, Notify-Gruppen, KI-Aufgaben und die Werte ab Werk."""
    if _manager(hass, connection, msg) is None:
        return
    people, found = owners(hass), []
    for target in targets(hass):
        user = await hass.auth.async_get_user(people[target]) if target in people else None
        found.append({"id": target, "name": name_of(hass, target), "phone": target.startswith(PHONE), "owner": user.name if user else None, "owner_id": user.id if user else None})
    connection.send_result(msg["id"], {"sensors": sensors(hass), "notify": found, "ai": ai_choices(hass), "factory": HOUSE({})})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/add_plant", vol.Required("plant"): PLANT, vol.Optional("area_id", default=None): vol.Any(None, str)})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_add_plant(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is None or not _known_area(hass, connection, msg):
        return
    connection.send_result(msg["id"], {"id": await manager.async_add_plant(msg["plant"], msg["area_id"], connection.user.id)})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/save_plant", vol.Required("plant_id"): str, vol.Required("plant"): PLANT, vol.Optional("base"): PLANT, vol.Optional("area_id"): vol.Any(None, str)}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_plant(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """`base`: der Stand, von dem das Panel ausging; ohne ihn wird nicht verglichen. `area_id` fehlt: der Bereich bleibt."""
    if (manager := _manager(hass, connection, msg)) is None or not _known_area(hass, connection, msg):
        return

    async def save() -> None:
        await manager.async_save_plant(msg["plant_id"], msg["plant"], msg.get("base"))
        if "area_id" in msg:
            manager.async_set_area(msg["plant_id"], msg["area_id"])

    await _change(connection, msg, save)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/remove_plant", vol.Required("plant_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_remove_plant(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is not None:
        await _change(connection, msg, lambda: manager.async_remove_plant(msg["plant_id"]))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_order", vol.Required("plant_ids"): vol.All([str], vol.Length(min=1, max=500), vol.Unique())})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_order(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is None:
        return
    if set(msg["plant_ids"]) - set(manager.settings.plants):
        connection.send_error(msg["id"], "unknown_plant", "unknown_plant")
        return
    await _change(connection, msg, lambda: manager.settings.async_save_order(msg["plant_ids"]))


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/save_areas", vol.Required("area_ids"): vol.All([vol.All(str, vol.Length(max=255))], vol.Length(min=1, max=500), vol.Unique())}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_areas(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Reihenfolge der Bereiche im Panel. Ein leerer Text steht für "ohne Bereich"; Home Assistant selbst bleibt, wie es ist."""
    if (manager := _manager(hass, connection, msg)) is None:
        return
    if {area_id for area_id in msg["area_ids"] if area_id} - set(ar.async_get(hass).areas):
        connection.send_error(msg["id"], "unknown_area", "unknown_area")
        return
    await _change(connection, msg, lambda: manager.settings.async_save_areas(msg["area_ids"]))


def _day(value: Any) -> date:
    """Ein Tag ab heute, höchstens drei Jahre voraus. Gestern geht auch: Am Ort des Browsers kann noch der Vortag sein."""
    found, today = dt_util.parse_date(value) if isinstance(value, str) else None, dt_util.now().date()
    if found is None or not today - timedelta(days=1) <= found <= today + timedelta(days=1096):
        raise vol.Invalid("invalid day")
    return found


PLANT_IDS = vol.All([str], vol.Length(max=500), vol.Unique())


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save_task", vol.Required("task"): TASK, vol.Required("plant_ids"): PLANT_IDS, vol.Optional("start"): _day,
        vol.Optional("move", default=False): bool, vol.Optional("base"): {vol.Required("task"): TASK, vol.Required("plant_ids"): PLANT_IDS},
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_task(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """
    Eine Aufgabe nach Zeitplan für diese Pflanzen; ohne Pflanzen ist sie entfernt. `start`: das erste Mal bei Pflanzen, die sie neu bekommen, mit `move`
    das nächste Mal bei allen. `base`: der Stand, von dem das Panel ausging.
    """
    if (manager := _manager(hass, connection, msg)) is not None:
        base = (msg["base"]["task"], set(msg["base"]["plant_ids"])) if "base" in msg else None
        await _change(connection, msg, lambda: manager.tracker.async_save_task(msg["task"], msg["plant_ids"], msg.get("start"), msg["move"], base))


def _past(value: Any) -> datetime:
    """Ein Zeitpunkt in der Vergangenheit, höchstens drei Jahre her."""
    found, now = parse(value), dt_util.utcnow()
    if found is None or not now - timedelta(days=1096) <= found <= now + timedelta(minutes=1):
        raise vol.Invalid("invalid time")
    return dt_util.as_utc(min(found, now))


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/done", vol.Required("plant_id"): str, vol.Required("kind"): vol.In(TASK_KINDS), vol.Optional("task_id"): IDENT, vol.Optional("at"): _past}
)
@callback
def ws_done(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """
    Gegossen, gedüngt oder eine Aufgabe erledigt. `at`: es war schon früher. Ohne Administratorrechte nur "Gegossen", und nur jetzt.
    Die Antwort nennt den Eintrag, damit das Panel ihn gleich zurücknehmen kann.
    """
    if not connection.user.is_admin and (msg["kind"] != "water" or "at" in msg or not _may_water(connection)):
        raise Unauthorized
    if (manager := _manager(hass, connection, msg)) is not None:
        # Die Aufgabe nennt nur ein Administrator: sonst liesse sich unter "Gegossen" eine andere abhaken
        task_id = msg.get("task_id") if connection.user.is_admin else None
        entry_id = manager.tracker.async_done(msg["plant_id"], msg["kind"], task_id=task_id, user=connection.user.id, at=msg.get("at"))
        entry = manager.log.get(msg["plant_id"], entry_id) if entry_id else None
        connection.send_result(msg["id"], {"entry_id": entry_id, "at": entry["at"] if entry else None})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/find_waterings", vol.Required("plant_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_find_waterings(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Vergangenes Giessen in den gespeicherten Messwerten erkennen. Trägt nichts ein. `points`: ab diesem Anstieg, `learned`: aus dem Verlauf gelernt."""
    if (manager := _manager(hass, connection, msg)) is not None:
        key, plant = msg["plant_id"], manager.settings.plants[msg["plant_id"]]
        threshold = await manager.thresholds.async_past(plant)
        learned = plant["detect_auto"] and bool((manager.thresholds.known(plant["sensors"].get("moisture", "")) or {}).get("points"))
        found = {**await past.async_find(hass, plant, manager.log, key, threshold), "points": threshold[0], "auto": plant["detect_auto"], "learned": learned}
        connection.send_result(msg["id"], found)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/learn_threshold", vol.Required("entity_id"): SENSOR, vol.Optional("again", default=False): bool})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_learn_threshold(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Ab welchem Anstieg es bei diesem Bodensensor Giessen ist, aus seinem Verlauf, mit `again` neu gelernt. `points` None: zu wenig, dann gilt `usual`."""
    if (manager := _manager(hass, connection, msg)) is not None:
        found = None if msg["again"] else manager.thresholds.known(msg["entity_id"])
        if found is None:
            found = await manager.thresholds.async_ask(msg["entity_id"]) if "recorder" in hass.config.components else {"points": None}
        connection.send_result(msg["id"], {"count": 0, "from": None, "to": None, "wobble": None, "at": None, **found, "usual": DETECT_POINTS})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/export", vol.Required("plant_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_export(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Messwerte und Giessen einer Pflanze ohne Namen, für die Datei, die der Benutzer selbst weitergibt."""
    if (manager := _manager(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], await export.async_export(hass, plant := manager.settings.plants[msg["plant_id"]], manager.log, msg["plant_id"], manager.thresholds.of(plant)))


PERCENT = vol.All(vol.Coerce(float), vol.Range(0, 100))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/add_waterings", vol.Required("plant_id"): str,
        vol.Required("items"): vol.All([{vol.Required("at"): _past, vol.Required("from"): PERCENT, vol.Required("to"): PERCENT}], vol.Length(1, 400)),
    }
)
@websocket_api.require_admin
@callback
def ws_add_waterings(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Gefundenes Giessen eintragen, das Älteste zuerst. Was inzwischen schon im Protokoll steht, bleibt weg."""
    if (manager := _manager(hass, connection, msg)) is None:
        return
    key, added = msg["plant_id"], 0
    for item in sorted(msg["items"], key=lambda item: item["at"]):
        if not past.known(manager.log, key, item["at"]):
            manager.tracker.async_done(key, "water", how="history", user=connection.user.id, at=item["at"], **{"from": item["from"], "to": item["to"]})
            added += 1
    # Was ein Mensch bestätigt hat, sagt am meisten darüber, was bei dieser Pflanze Giessen ist
    manager.thresholds.async_wake(stale=manager.settings.plants[key]["sensors"].get("moisture") if added else None)
    connection.send_result(msg["id"], {"added": added})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/undo", vol.Required("plant_id"): str, vol.Required("entry_id"): str})
@callback
def ws_undo(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Einen Eintrag zurücknehmen. "Gegossen" darf jeder, der es eintragen darf, egal von wem es ist (Entscheid des Nutzers), alles andere nur ein Administrator."""
    if not _may_water(connection):
        raise Unauthorized
    if (manager := _manager(hass, connection, msg)) is None:
        return
    if not connection.user.is_admin and not _is_watering(manager.log.get(msg["plant_id"], msg["entry_id"])):
        raise Unauthorized
    if manager.tracker.async_undo(msg["plant_id"], msg["entry_id"]):
        connection.send_result(msg["id"])
    else:
        connection.send_error(msg["id"], "cannot_undo", "cannot_undo")


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_house", vol.Required("house"): HOUSE, vol.Optional("base"): HOUSE})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_house(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is not None:
        await _change(connection, msg, lambda: manager.settings.async_save_house(msg["house"], msg.get("base")))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/follow_design", vol.Required("plant_ids"): vol.All([str], vol.Length(min=1), vol.Unique())})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_follow_design(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Den Standard auf diese Karten anwenden: ihr eigenes Design fällt weg."""
    if (manager := _manager(hass, connection, msg)) is not None:
        await _change(connection, msg, lambda: manager.settings.async_follow_design(msg["plant_ids"]))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_group", vol.Required("group"): GROUP, vol.Optional("base"): GROUP})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_group(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is None:
        return

    async def save() -> dict[str, str]:
        await manager.settings.async_save_group(msg["group"], msg.get("base"))
        return {"id": msg["group"]["id"]}

    await _change(connection, msg, save)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete_group", vol.Required("group_id"): IDENT})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_group(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is not None:
        try:
            await manager.settings.async_delete_group(msg["group_id"])
        except Unknown:
            connection.send_error(msg["id"], "unknown_group", "unknown_group")
        else:
            connection.send_result(msg["id"])


DRAFT = {vol.Required("plant"): PLANT, vol.Optional("plant_id"): str, vol.Optional("area_id", default=None): vol.Any(None, str)}


def _area_name(hass: HomeAssistant, msg: Msg) -> str | None:
    area = ar.async_get(hass).async_get_area(msg["area_id"]) if msg["area_id"] else None
    return area.name if area else None


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/preview", **DRAFT})
@websocket_api.require_admin
@callback
def ws_preview(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Titel, Text und Knöpfe der Mitteilung, wie sie mit dem Entwurf aussähe."""
    if (manager := _manager(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], manager.notifier.preview(msg.get("plant_id"), complete(msg["plant"]), _area_name(hass, msg)))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/test_plant", **DRAFT})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_plant(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Die Mitteilung mit dem Entwurf an seine Empfänger senden, ohne Knöpfe. Antwort: je Empfänger, ob sie übergeben wurde."""
    if (manager := _manager(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], {"results": await manager.notifier.async_test_plant(msg.get("plant_id"), complete(msg["plant"]), _area_name(hass, msg))})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/test_target", vol.Required("target"): TARGET})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_target(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], {"results": await manager.notifier.async_test_target(msg["target"])})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/book_search", vol.Required("text"): vol.All(str, vol.Length(max=100))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_book_search(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """
    Arten suchen. Ein Hindernis ist kein Fehler des Befehls: `problem` nennt es, und `items` enthält dann, was ohne Anfrage zu finden ist.
    Unter drei Buchstaben fragt niemand OpenPlantbook, es kommen die bereits geladenen Arten.
    """
    if (manager := _manager(hass, connection, msg)) is None:
        return
    text, problem, known = msg["text"].strip(), None, True
    items = manager.book.known(text)
    if len(text) >= MIN_LETTERS:
        try:
            items, known = await manager.book.async_search(text), False
        except BookError as err:
            problem = err.key
    connection.send_result(msg["id"], {"items": items, "known": known, "problem": problem, **manager.book.state()})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/book_species", vol.Required("pid"): vol.All(str, vol.Length(min=1, max=100)), vol.Required("lang"): vol.Match(r"^[a-z]{2}$")}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_book_species(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    if (manager := _manager(hass, connection, msg)) is None:
        return
    try:
        connection.send_result(msg["id"], {"species": await manager.book.async_species(msg["pid"], msg["lang"])})
    except BookError as err:
        connection.send_error(msg["id"], err.key, err.key)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/translate"})
@websocket_api.require_admin
@callback
def ws_translate(hass: HomeAssistant, connection: Connection, msg: Msg) -> None:
    """Fehlende Übersetzungen der Pflegetipps nachholen, auch was schon einmal scheiterte. Wie es steht, sagt der Stand für die Panels."""
    if (manager := _manager(hass, connection, msg)) is not None:
        manager.translator.async_wake(again=True)
        connection.send_result(msg["id"])
