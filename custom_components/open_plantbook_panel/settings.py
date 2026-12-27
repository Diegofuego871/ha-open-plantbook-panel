"""
Pflanzen, Gruppen und Standardwerte: Schema, Laden, Speichern. Eigener Store statt Optionen, damit eine Änderung nichts neu lädt.

Was sich von selbst ändert (gegossen, gemeldet, letzter Wert), steht nicht hier, sondern in state.py.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
import logging
import math
import re
from typing import Any
from uuid import uuid4

import voluptuous as vol

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.util import slugify

from .const import DETECT_CONFIRM, DETECT_POINTS, METRICS, STORE_SETTINGS, TASK_KINDS
from .content import CONTENT

_LOGGER = logging.getLogger(__name__)

FACTS = ("watered", "due")
ORDER = (*METRICS, *FACTS)


def _match(pattern: str) -> Callable[[Any], str]:
    def check(value: Any) -> str:
        # Zuerst der Typ: eine Liste statt eines Texts darf kein Serverfehler werden
        if not isinstance(value, str) or not re.fullmatch(pattern, value):
            raise vol.Invalid("invalid format")
        return value

    return check


CLOCK = _match(r"([01]\d|2[0-3]):[0-5]\d")
COLOR = _match(r"#[0-9a-fA-F]{6}")
IDENT = _match(r"[0-9a-f]{32}")
PHONE = _match(r"notify\.mobile_app_[a-z0-9_]+")
TARGET = _match(r"notify\.[a-z0-9_]+|group:[0-9a-f]{32}")
SENSOR = vol.All(str, cv.entity_id, cv.entity_domain("sensor"))
ENTITY = vol.All(str, cv.entity_id)
HOURS = vol.All(int, vol.Range(0, 336))
NAME = vol.All(str, vol.Strip, vol.Length(min=1, max=60))


def _limits(value: Any) -> dict[str, list[float]]:
    """Grenzwerte: beide Zahlen im möglichen Bereich, das Minimum liegt unter dem Maximum."""
    if not isinstance(value, dict) or set(value) - set(METRICS):
        raise vol.Invalid("invalid limits")
    for key, pair in value.items():
        metric = METRICS[key]
        if not isinstance(pair, (list, tuple)) or len(pair) != 2 or any(isinstance(item, bool) or not isinstance(item, (int, float)) or not math.isfinite(item) for item in pair):
            raise vol.Invalid("invalid limits")
        if not metric.low <= pair[0] < pair[1] <= metric.high:
            raise vol.Invalid("limits out of range")
    return {key: list(pair) for key, pair in value.items()}


# Bilder kommen vom Browser und vom Telefon, Home Assistant ruft sie nie selbst ab. Kein "http", kein "data:", kein "javascript:"
IMAGE_URL = vol.All(str, vol.Length(max=1000), vol.Any(_match(r"https://[^\s\"'<>\\]+"), _match(r"/local/[^\s\"'<>\\]+"), _match(r"/media/[^\s\"'<>\\]+")))
PICTURE = vol.Schema(
    {
        vol.Optional("from", default="none"): vol.In(("none", "opb", "own", "url")),
        vol.Optional("url", default=""): vol.Any("", IMAGE_URL),
        # Kennung des hochgeladenen Bilds
        vol.Optional("file", default=""): vol.Any("", IDENT),
        vol.Optional("pos", default=lambda: [50, 50]): vol.All([vol.All(vol.Coerce(float), vol.Range(0, 100))], vol.Length(min=2, max=2)),
        # 1: das Bild füllt gerade den Rahmen
        vol.Optional("zoom", default=1): vol.All(vol.Coerce(float), vol.Range(1, 5)),
    }
)
TEXT = vol.All(str, vol.Length(max=2000))
SPECIES = vol.Schema(
    {
        # Kennung bei OpenPlantbook; leer, wenn die Art von Hand eingetragen ist
        vol.Optional("pid", default=""): vol.All(str, vol.Length(max=100)),
        vol.Required("latin"): vol.All(str, vol.Strip, vol.Length(min=1, max=120)),
        vol.Optional("common", default=""): vol.All(str, vol.Length(max=120)),
        vol.Optional("image", default=""): vol.Any("", IMAGE_URL),
        vol.Optional("image_source", default=""): TEXT,
        vol.Optional("image_license", default=""): TEXT,
        vol.Optional("limits", default=dict): _limits,
        vol.Optional("care", default=dict): vol.All({vol.All(str, vol.Length(max=40)): TEXT}, vol.Length(max=20)),
    }
)
# Kartendesign: Standard fürs Haus, je Pflanze übersteuerbar
DESIGN = vol.Schema(
    {
        vol.Optional("layout", default="full"): vol.In(("full", "compact")),
        vol.Optional("image", default=True): bool,
        vol.Optional("latin", default=True): bool,
        vol.Optional("units", default=True): bool,
        vol.Optional("bars", default=2): vol.In((1, 2)),
        vol.Optional("ring", default="moisture"): vol.In((*METRICS, "none")),
        vol.Optional("ring_style", default="level"): vol.In(("level", "days", "arc")),
        vol.Optional("order", default=lambda: list(ORDER)): vol.All([vol.In(ORDER)], vol.Unique(), lambda value: [*value, *(item for item in ORDER if item not in value)]),
        vol.Optional("hide", default=lambda: ["soil_temperature", "co2"]): vol.All([vol.In(ORDER)], vol.Unique()),
        vol.Optional("battery", default="low"): vol.In(("low", "always", "icon", "never")),
        vol.Optional("water", default="due"): vol.In(("due", "always", "never")),
    }
)
# Gehört immer zur einzelnen Pflanze: die Farbe unterscheidet die Karten, Zusatzwerte sind bestimmte Entitäten
SHOW = vol.Schema(
    {
        vol.Optional("extra", default=list): vol.All([ENTITY], vol.Length(max=10), vol.Unique()),
        vol.Optional("color", default="#3f8f4f"): COLOR,
    }
)

# ----- Diese Blöcke, vier davon zu den Mitteilungen, gelten für das Haus. Je Pflanze lassen sie sich ganz ersetzen, die Regeln einzeln je Messwert -----

RECIPIENTS = vol.Schema({vol.Optional("list", default=list): vol.All([TARGET], vol.Length(max=30), vol.Unique())})


def _rule(low: bool, high: bool, hours: int) -> dict[str, bool | int]:
    return {"low": low, "high": high, "hours": hours}


RULE_DEFAULTS = {
    "moisture": _rule(True, True, 2), "conductivity": _rule(True, False, 24), "soil_temperature": _rule(False, False, 6), "temperature": _rule(True, True, 1),
    "humidity": _rule(False, False, 24), "illuminance": _rule(False, False, 48), "co2": _rule(False, False, 6),
}
RULE = {
    **{
        key: vol.Schema({vol.Optional("low", default=value["low"]): bool, vol.Optional("high", default=value["high"]): bool, vol.Optional("hours", default=value["hours"]): HOURS})
        for key, value in RULE_DEFAULTS.items()
    },
    "battery": vol.Schema({vol.Optional("on", default=True): bool, vol.Optional("below", default=15): vol.All(int, vol.Range(1, 90))}),
    "lost": vol.Schema({vol.Optional("on", default=True): bool, vol.Optional("hours", default=12): HOURS}),
    # Fällige Aufgaben je Art: aus heisst, sie stehen im Panel, melden sich aber nicht
    **{f"task_{kind}": vol.Schema({vol.Optional("on", default=True): bool}) for kind in TASK_KINDS},
}
RULES = vol.Schema({vol.Optional(key, default=lambda schema=schema: schema({})): schema for key, schema in RULE.items()})
# times: 0 heisst ohne Ende, bis es wieder in Ordnung ist (Wunsch des Nutzers)
REPEAT = vol.Schema(
    {vol.Optional("on", default=True): bool, vol.Optional("hours", default=24): vol.All(int, vol.Range(1, 336)), vol.Optional("times", default=3): vol.All(int, vol.Range(0, 30))}
)
# Leerer Text heisst: der Satz, der zum Problem passt
SAID = vol.Schema({vol.Optional("parts", default=list): CONTENT, vol.Optional("image", default=True): bool})
BLOCKS = {"recipients": RECIPIENTS, "rules": RULES, "repeat": REPEAT, "text": SAID, "show": DESIGN}
DEFAULTS = vol.Schema({vol.Optional(key, default=lambda schema=schema: schema({})): schema for key, schema in BLOCKS.items()})
# Eigene Regeln nennen nur, was vom Standard abweicht: alles andere folgt ihm weiter
OWN = vol.Schema({vol.Optional(key): vol.Schema({vol.Optional(name): rule for name, rule in RULE.items()}) if key == "rules" else schema for key, schema in BLOCKS.items()})
PERSON = vol.Schema(
    {
        vol.Optional("at", default=lambda: ["09:00", "18:00"]): vol.All([CLOCK], vol.Length(max=12), vol.Unique(), sorted),
        # Kälte und Hitze warten nicht auf die nächste Uhrzeit
        vol.Optional("urgent", default=True): bool,
        vol.Optional("quiet", default=True): bool,
        vol.Optional("quiet_from", default="21:30"): CLOCK,
        vol.Optional("quiet_to", default="07:30"): CLOCK,
        vol.Optional("bundle", default=True): bool,
    }
)
TIMES = PERSON.extend({vol.Optional("snooze", default=3): vol.All(int, vol.Range(1, 72))})
GENERAL = vol.Schema(
    {
        # Pflegetipps von OpenPlantbook übersetzen, mit einer KI aus Home Assistant; "" heisst: die dort bevorzugte
        vol.Optional("translate", default=False): bool,
        vol.Optional("entity", default=""): vol.Any("", _match(r"ai_task\.[a-z0-9_]+")),
        vol.Optional("lang", default="de"): _match(r"[a-z]{2}"),
    }
)
HOUSE = vol.Schema(
    {
        vol.Optional("defaults", default=lambda: DEFAULTS({})): DEFAULTS,
        vol.Optional("times", default=lambda: TIMES({})): TIMES,
        # Eigene Zeiten einer Person, nach der Kennung ihres Benutzers. Wer hier fehlt, folgt "times"
        vol.Optional("people", default=dict): {IDENT: PERSON},
        vol.Optional("general", default=lambda: GENERAL({})): GENERAL,
    }
)
GROUP = vol.Schema({vol.Optional("id", default=lambda: uuid4().hex): IDENT, vol.Required("name"): NAME, vol.Required("phones"): vol.All([PHONE], vol.Length(min=1, max=30), vol.Unique())})


def _unique_ids(tasks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if len({task["id"] for task in tasks}) != len(tasks):
        raise vol.Invalid("duplicate task")
    return tasks


TASK = vol.Schema(
    {
        vol.Optional("id", default=lambda: uuid4().hex): IDENT,
        vol.Required("kind"): vol.In(TASK_KINDS),
        vol.Required("every"): vol.All(int, vol.Range(1, 1095)),
        vol.Optional("name", default=""): vol.All(str, vol.Strip, vol.Length(max=60)),
        # Winterpause: von November bis Februar nicht fällig (tracker.py)
        vol.Optional("pause", default=False): bool,
    }
)
# So viele Aufgaben hat eine Pflanze höchstens
TASKS_MAX = 20
PLANT = vol.Schema(
    {
        vol.Required("name"): NAME,
        vol.Optional("species", default=None): vol.Any(None, SPECIES),
        vol.Optional("picture", default=lambda: PICTURE({})): PICTURE,
        vol.Optional("sensors", default=dict): vol.Schema({vol.Optional(key): SENSOR for key in METRICS}),
        vol.Optional("battery", default=list): vol.All([SENSOR], vol.Length(max=10), vol.Unique()),
        vol.Optional("limits", default=dict): _limits,
        vol.Optional("show", default=lambda: SHOW({})): SHOW,
        vol.Optional("own", default=dict): OWN,
        vol.Optional("tasks", default=list): vol.All([TASK], vol.Length(max=TASKS_MAX), _unique_ids),
        # Giessen am Anstieg der Bodenfeuchte erkennen, ab so vielen Prozentpunkten. `detect_auto`: die Schwelle kommt aus dem Verlauf (threshold.py)
        vol.Optional("detect", default=True): bool,
        vol.Optional("detect_auto", default=True): bool,
        vol.Optional("detect_points", default=DETECT_POINTS): vol.All(int, vol.Range(5, 50)),
        # So viele Meldungen hintereinander müssen den Anstieg bestätigen
        vol.Optional("detect_confirm", default=DETECT_CONFIRM): vol.All(int, vol.Range(2, 10)),
    }
)


def complete(plant: dict[str, Any]) -> dict[str, Any]:
    """Zu jedem Sensor gehört ein Grenzwert: von der Art, sonst der allgemeine."""
    known = (plant["species"] or {}).get("limits", {})
    missing = {key: list(known.get(key) or METRICS[key].default) for key in plant["sensors"] if key not in plant["limits"]}
    return {**plant, "limits": {**plant["limits"], **missing}}


def split_design(data: dict[str, Any]) -> dict[str, Any]:
    """
    Bis zur ersten Fassung des Speichers hatte jede Pflanze ihre ganze Anzeige für sich. Das häufigste Design wird zum Standard, die anderen bleiben
    als eigenes: So sieht nach dem Update jede Karte aus wie vorher. Beschädigtes bleibt unverändert und fällt danach beim Prüfen weg.
    """
    whole, designs = vol.Schema({**DESIGN.schema, **SHOW.schema}), {}
    plants = dict(data.get("plants") or {})
    for key, plant in plants.items():
        try:
            show = whole(plant.get("show", {}))
        except (vol.Invalid, AttributeError):
            continue
        designs[key] = {name: value for name, value in show.items() if name not in SHOW.schema}
        plants[key] = {**plant, "show": {name: value for name, value in show.items() if name in SHOW.schema}}
    house = data.get("house")
    if not designs or not isinstance(house, dict | None):
        return {**data, "plants": plants}
    found = list(designs.values())
    standard = max(found, key=found.count)
    for key, design in designs.items():
        if design != standard:
            plants[key] = {**plants[key], "own": {**plants[key].get("own", {}), "show": design}}
    house = house or {}
    return {**data, "plants": plants, "house": {**house, "defaults": {**house.get("defaults", {}), "show": standard}}}


def learn_unless_changed(data: dict[str, Any]) -> dict[str, Any]:
    """Bis Fassung 2 gab es nur eine feste Schwelle für das Giessen. Wer sie selbst eingestellt hat, behält sie; der Wert ab Werk wird gelernt."""
    plants = {
        key: {**plant, "detect_auto": plant.get("detect_points", DETECT_POINTS) == DETECT_POINTS} if isinstance(plant, dict) else plant
        for key, plant in (data.get("plants") or {}).items()
    }
    return {**data, "plants": plants}


class SettingsStore(Store[dict[str, Any]]):
    """Fassung 4: Eine ältere Version der Integration verweigert sie, statt Pflanzen mit unbekannten Angaben als beschädigt fallen zu lassen."""

    def __init__(self, hass: HomeAssistant) -> None:
        super().__init__(hass, 4, STORE_SETTINGS)

    async def _async_migrate_func(self, old_major_version: int, old_minor_version: int, old_data: dict[str, Any]) -> dict[str, Any]:
        data = split_design(old_data) if old_major_version < 2 else old_data
        # Fassung 4 kennt die Winterpause einer Aufgabe; ohne Angabe ist sie aus
        return learn_unless_changed(data) if old_major_version < 3 else data


class Conflict(Exception):
    """Inzwischen anderswo geändert."""


class Unknown(Exception):
    """Diese Pflanze oder Gruppe gibt es nicht (mehr)."""


class TooMany(Exception):
    """Eine der Pflanzen hat schon so viele Aufgaben, wie sie haben darf."""


class Settings:
    def __init__(self, hass: HomeAssistant) -> None:
        self._store = SettingsStore(hass)
        self._lock = asyncio.Lock()
        # Kennung -> Pflanze, dazu "slug": der feste Teil der Entity-IDs
        self.plants: dict[str, dict[str, Any]] = {}
        self.slugs: dict[str, str] = {}
        self.order: list[str] = []
        # Reihenfolge der Bereiche im Panel, "" für Pflanzen ohne Bereich. Was fehlt, folgt der Reihenfolge von Home Assistant
        self.areas: list[str] = []
        self.groups: list[dict[str, Any]] = []
        self.house: dict[str, Any] = HOUSE({})
        self._listeners: list[CALLBACK_TYPE] = []

    async def async_load(self) -> None:
        """Jeden Eintrag einzeln prüfen: ein beschädigter fällt weg, der Rest bleibt."""
        data = await self._store.async_load() or {}
        for key, value in (data.get("plants") or {}).items():
            try:
                self.plants[IDENT(key)] = complete(PLANT(value))
            except vol.Invalid:
                _LOGGER.warning("One damaged plant was dropped")
        slugs = data.get("slugs") or {}
        for key, plant in self.plants.items():
            self.slugs[key] = slugs[key] if isinstance(slugs.get(key), str) else self._new_slug(plant["name"])
        self.order = [item for item in data.get("order") or [] if isinstance(item, str)]
        self.areas = [item for item in data.get("areas") or [] if isinstance(item, str)]
        for value in data.get("groups") or []:
            try:
                self.groups.append(GROUP(value))
            except vol.Invalid:
                _LOGGER.warning("One damaged group of recipients was dropped")
        try:
            self.house = HOUSE(data.get("house") or {})
        except vol.Invalid:
            _LOGGER.warning("Damaged defaults were dropped; the original ones apply")

    def _new_slug(self, name: str) -> str:
        base = slugify(name)[:40].strip("_") or "plant"
        return next(slug for slug in (base, *(f"{base}_{number}" for number in range(2, 10000))) if slug not in self.slugs.values())

    def effective(self, plant: dict[str, Any], block: str) -> dict[str, Any]:
        """Der eigene Block der Pflanze, sonst der des Hauses. Regeln gelten einzeln: eigene je Messwert, der Rest vom Haus."""
        own, standard = plant["own"].get(block), self.house["defaults"][block]
        return {**standard, **(own or {})} if block == "rules" else own or standard

    def times(self, user: str | None) -> dict[str, Any]:
        """Wann eine Person ihre Mitteilungen bekommt. Ohne Benutzer (Notify-Gruppe, geteilter Name) gilt der Standard."""
        return {**self.house["times"], **self.house["people"].get(user, {})}

    async def _save(self, **changes: Any) -> None:
        new = {"plants": self.plants, "slugs": self.slugs, "order": self.order, "areas": self.areas, "groups": self.groups, "house": self.house, **changes}
        # Erst schreiben, dann übernehmen. Scheitert das Schreiben, etwa weil der Datenträger voll ist, steht das nur im Log von Home Assistant:
        # der neue Stand gilt dann trotzdem, aber nur bis zum nächsten Start, falls kein späteres Speichern gelingt
        await self._store.async_save(new)
        for key, value in new.items():
            setattr(self, key, value)
        for listener in list(self._listeners):
            listener()

    @callback
    def async_listen(self, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Nach jedem Speichern."""
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    async def async_add(self, plant: dict[str, Any]) -> str:
        async with self._lock:
            key = uuid4().hex
            await self._save(plants={**self.plants, key: complete(plant)}, slugs={**self.slugs, key: self._new_slug(plant["name"])}, order=[*self.order, key])
            return key

    async def async_save_plant(self, key: str, plant: dict[str, Any], base: dict[str, Any] | None = None) -> None:
        """`base`: der Stand, von dem die Änderung ausging. Gilt inzwischen ein anderer, hat ihn jemand anderswo geändert."""
        async with self._lock:
            if key not in self.plants:
                raise Unknown
            if base is not None and complete(base) != self.plants[key]:
                raise Conflict
            await self._save(plants={**self.plants, key: complete(plant)})

    async def async_change(self, key: str, change: Callable[[dict[str, Any]], None]) -> None:
        """Eine einzelne Änderung ausserhalb des Panels, etwa ein Grenzwert über seine Entität. Das Ergebnis wird geprüft."""
        async with self._lock:
            if key not in self.plants:
                raise Unknown
            plant = deepcopy(self.plants[key])
            change(plant)
            await self._save(plants={**self.plants, key: complete(PLANT(plant))})

    async def async_remove_plant(self, key: str) -> None:
        async with self._lock:
            if key not in self.plants:
                raise Unknown
            await self._save(
                plants={k: v for k, v in self.plants.items() if k != key}, slugs={k: v for k, v in self.slugs.items() if k != key}, order=[item for item in self.order if item != key]
            )

    async def async_save_order(self, keys: list[str]) -> None:
        """Reihenfolge der Kacheln eines Bereichs. Die anderen Bereiche behalten ihre."""
        async with self._lock:
            await self._save(order=[*(item for item in self.order if item not in keys), *keys])

    async def async_save_areas(self, areas: list[str]) -> None:
        """Reihenfolge der gezeigten Bereiche. Andere, etwa gerade ohne Pflanze, behalten ihren Platz davor."""
        async with self._lock:
            await self._save(areas=[*(item for item in self.areas if item not in areas), *areas])

    async def async_save_house(self, house: dict[str, Any], base: dict[str, Any] | None = None) -> None:
        async with self._lock:
            if base is not None and base != self.house:
                raise Conflict
            await self._save(house=house)

    async def async_follow_design(self, keys: list[str]) -> None:
        """Das eigene Kartendesign dieser Pflanzen verwerfen: sie folgen wieder dem Standard."""
        async with self._lock:
            if set(keys) - set(self.plants):
                raise Unknown
            plants = {key: {**plant, "own": {name: block for name, block in plant["own"].items() if name != "show"}} if key in keys else plant for key, plant in self.plants.items()}
            if plants != self.plants:
                await self._save(plants=plants)

    def shared(self, task_id: str) -> tuple[dict[str, Any] | None, set[str]]:
        """Eine Aufgabe und die Pflanzen, für die sie gilt: Sie steht bei jeder davon, unter derselben Kennung."""
        found = {key: task for key, plant in self.plants.items() for task in plant["tasks"] if task["id"] == task_id}
        return next(iter(found.values()), None), set(found)

    async def async_save_task(self, task: dict[str, Any], keys: list[str], base: tuple[dict[str, Any], set[str]] | None = None) -> None:
        """Eine Aufgabe für genau diese Pflanzen, in einem Speichern. Bei allen anderen verschwindet sie. `base`: wovon die Änderung ausging."""

        def placed(tasks: list[dict[str, Any]], wanted: bool) -> list[dict[str, Any]]:
            if not wanted:
                return [item for item in tasks if item["id"] != task["id"]]
            if any(item["id"] == task["id"] for item in tasks):
                return [dict(task) if item["id"] == task["id"] else item for item in tasks]
            return [*tasks, dict(task)]

        async with self._lock:
            if set(keys) - set(self.plants):
                raise Unknown
            if base is not None and base != self.shared(task["id"]):
                raise Conflict
            plants = {key: {**plant, "tasks": placed(plant["tasks"], key in keys)} for key, plant in self.plants.items()}
            if any(len(plants[key]["tasks"]) > TASKS_MAX for key in keys):
                raise TooMany
            await self._save(plants=plants)

    async def async_save_group(self, group: dict[str, Any], base: dict[str, Any] | None = None) -> None:
        async with self._lock:
            known = next((item for item in self.groups if item["id"] == group["id"]), None)
            # Mit `base` war sie im Panel schon vorhanden: fehlt sie oder sieht sie anders aus, war jemand schneller
            if base is not None and known != base:
                raise Conflict
            await self._save(groups=[group if item["id"] == group["id"] else item for item in self.groups] if known else [*self.groups, group])

    async def async_delete_group(self, group_id: str) -> None:
        """Mit der Gruppe verschwindet sie auch überall, wo sie als Empfänger gewählt war."""
        target = f"group:{group_id}"

        def without(block: dict[str, Any]) -> dict[str, Any]:
            return {**block, "list": [item for item in block["list"] if item != target]}

        async with self._lock:
            if all(item["id"] != group_id for item in self.groups):
                raise Unknown
            plants = {key: {**plant, "own": {**plant["own"], "recipients": without(plant["own"]["recipients"])}} if "recipients" in plant["own"] else plant for key, plant in self.plants.items()}
            defaults = self.house["defaults"]
            await self._save(
                groups=[item for item in self.groups if item["id"] != group_id], plants=plants, house={**self.house, "defaults": {**defaults, "recipients": without(defaults["recipients"])}}
            )

    async def async_renamed(self, old: str, new: str) -> None:
        """Eine Entität heisst neu: Sensoren, Akku und zusätzliche Werte ziehen mit."""

        def follow(plant: dict[str, Any]) -> dict[str, Any]:
            swap = lambda items: list(dict.fromkeys(new if item == old else item for item in items))  # noqa: E731
            sensors = {key: new if item == old else item for key, item in plant["sensors"].items()}
            return {**plant, "sensors": sensors, "battery": swap(plant["battery"]), "show": {**plant["show"], "extra": swap(plant["show"]["extra"])}}

        async with self._lock:
            plants = {key: follow(plant) for key, plant in self.plants.items()}
            if plants != self.plants:
                await self._save(plants=plants)


async def async_remove(hass: HomeAssistant) -> None:
    await SettingsStore(hass).async_remove()
