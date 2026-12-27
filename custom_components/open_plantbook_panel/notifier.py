"""
Mitteilungen und Erinnerungen.

Es gibt keine gespeicherte Warteschlange. Was fällig ist, ergibt sich jede Minute neu aus dem gespeicherten Stand: seit wann ein Problem besteht, wann es
zuletzt gemeldet wurde und wie oft, je Empfänger, denn jede Person kann eigene Zeiten haben. Damit übersteht jede Frist einen Neustart, und was sich inzwischen erledigt hat, fällt von selbst weg.

Nichts doppelt: "gemeldet" wird gespeichert, bevor etwas hinausgeht. Bricht Home Assistant dazwischen ab, fällt diese Mitteilung aus.
Ob ein Telefon sie wirklich bekam, ist nicht feststellbar: die App-Anbindung von Home Assistant schreibt Fehler des Push-Dienstes nur ins eigene Log.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.util import dt as dt_util

from . import phones
from .calls import FAILED, MISSING, OK, async_call
from .const import DOMAIN, METRICS, PANEL_URL_PATH, PICTURE_URL, SIDES
from .content import compose
from .log import Log
from .schedule import after_quiet, is_quiet, later, release
from .settings import Settings
from .state import States, parse
from .texts import ago, days_since, measured, target, text
from .tracker import REASONS, Tracker

_LOGGER = logging.getLogger(__name__)

DONE, LATER = "OPBP_DONE_", "OPBP_LATER_"
# Statt der Kennung einer Pflanze: alle Pflanzen der Sammelmeldung
ALL = "ALL"
EVENT_ACTION = "mobile_app_notification_action"
BUNDLE_TAG, TEST_TAG = f"{DOMAIN}_bundle", f"{DOMAIN}_test"
URGENT = tuple(f"{metric}_{side}" for metric in ("temperature", "soil_temperature") for side in SIDES)
# So lange darf ein Telefon das Bild abholen, etwa weil es gerade ohne Netz war
PICTURE_VALID = timedelta(hours=24)
# Solange es noch keine Pflanze gibt
COLOR = "#3f8f4f"
# Telefon sicher nicht erreicht (Dienst fehlt, App nicht verbunden): so oft und in diesem Abstand nochmals, je Mitteilung
RETRIES = (timedelta(minutes=5), timedelta(minutes=15), timedelta(hours=1))
LINES = 10


@dataclass(slots=True)
class Reason:
    """Ein Grund, sich zu melden. `id`: "moisture_low", "lost", "battery" oder "task:<kennung>"."""

    id: str
    item: dict[str, Any]
    # Ab wann er zum ersten Mal gemeldet werden soll; None: vorläufig nicht
    first: datetime | None
    task: dict[str, Any] | None = None
    # Abstand und Höchstzahl der Erinnerungen; None: einmal genügt
    repeat: dict[str, Any] | None = None
    # Der Sensor ist ausgefallen: das Problem ist weder vorbei noch bestätigt
    frozen: bool = False


@dataclass(slots=True)
class Message:
    target: str
    payload: dict[str, Any]
    # Pflanzen einer neuen Mitteilung; leer beim Entfernen und Nachführen
    keys: list[str] = field(default_factory=list)
    # Was dieses Telefon damit zum ersten Mal hören soll oder noch schuldig geblieben ist: je Pflanze die Gründe
    owed: dict[str, set[str]] = field(default_factory=dict)
    # Der Empfänger bekommt Sammelmeldungen: dann gilt das Ergebnis für alles auf dem Telefon
    together: bool = False


@dataclass(slots=True)
class Again:
    """Eine Mitteilung, die ein Telefon sicher nicht bekam. `reasons`: wovon es noch nie gehört hat."""

    tries: int
    at: datetime
    reasons: set[str]


@dataclass(slots=True)
class Plan:
    messages: list[Message] = field(default_factory=list)
    # Je Pflanze die Gründe, wie sie im Protokoll stehen, und ob es eine Wiederholung ist
    told: dict[str, tuple[list[str], bool]] = field(default_factory=dict)
    # Dasselbe für Telefone, die beim letzten Mal sicher nichts bekamen: ins Protokoll kommt nur ein Erfolg
    retried: dict[str, list[str]] = field(default_factory=dict)


def tag(key: str) -> str:
    return f"{DOMAIN}_{key}"


def _mine(item: dict[str, Any], target: str) -> dict[str, Any]:
    """Wann und wie oft es dieser Empfänger bekam. Ein neuer übernimmt den Stand der anderen: im Zweifel fällt eine Mitteilung aus."""
    return item["by"].get(target) or {"told": item["told"], "count": item["count"]}


def _due(reason: Reason, target: str) -> datetime | None:
    """Wann dieser Empfänger (wieder) davon hören soll."""
    mine, repeat = _mine(reason.item, target), reason.repeat
    if reason.first is None or not mine["count"]:
        return reason.first
    return later(parse(mine["told"]), repeat["hours"]) if repeat and (not repeat["times"] or mine["count"] <= repeat["times"]) else None


def _clear(name: str) -> dict[str, Any]:
    return {"message": "clear_notification", "data": {"tag": name}}


class Notifier:
    def __init__(self, hass: HomeAssistant, settings: Settings, states: States, tracker: Tracker, log: Log, area: Callable[[str], str | None]) -> None:
        self.hass, self.settings, self.states, self.tracker, self.log, self._area = hass, settings, states, tracker, log, area
        self._unsubs: list[CALLBACK_TYPE] = []
        self._scheduled = self._busy = False
        self._lock = asyncio.Lock()
        # Je Telefon und Pflanze, was sicher nicht ankam. Die Kennung der Mitteilung hängt an der Pflanze (tag)
        self._again: dict[str, dict[str, Again]] = {}

    @callback
    def async_start(self) -> None:
        self.tracker.on_judged = lambda key, now: self.async_wake()
        self._unsubs = [self.hass.bus.async_listen(EVENT_ACTION, self._on_button), self.settings.async_listen(self.async_wake)]

    async def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        # Was gerade gesendet wird, geht noch hinaus
        async with self._lock:
            pass

    # ----- Was gibt es zu melden? -----

    def reasons(self, key: str) -> list[Reason]:
        """Alles Offene einer Pflanze, das Wichtigste zuerst."""
        plant, state = self.settings.plants[key], self.states.of(key)
        rules, repeat = self.settings.effective(plant, "rules"), self.settings.effective(plant, "repeat")
        conditions, problems, found = state["conditions"], self.tracker.problems(key), []
        repeat = repeat if repeat["on"] else None
        for name in REASONS:
            metric, _, side = name.rpartition("_")
            if (item := conditions.get(name)) is None or item["acked"] or not rules[metric][side]:
                continue
            if metric in state["gone"] or name not in problems:
                # Ausgefallen oder gerade nicht beurteilbar: nichts Neues melden, aber eine schon verschickte Meldung bleibt stehen
                found.append(Reason(name, item, None, frozen=True))
            else:
                found.append(Reason(name, item, parse(item["since"]) + timedelta(hours=rules[metric]["hours"]), repeat=repeat))
        if rules["lost"]["on"] and self.tracker.lost(key) and (item := conditions.get("lost")) and not item["acked"]:
            # Bemerkt wird ein verstummter Sensor erst nach einem Tag: die Meldung gilt ab dann, nicht rückwirkend
            first = max(parse(item["since"]) + timedelta(hours=rules["lost"]["hours"]), parse(item["seen"]) or dt_util.utcnow())
            found.append(Reason("lost", item, first))
        if rules["battery"]["on"] and (item := conditions.get("battery")) and not item["acked"]:
            found.append(Reason("battery", item, parse(item["since"])))
        for task in self.tracker.tasks(key):
            if task["due"] and rules[f"task_{task['kind']}"]["on"] and (item := state["tasks"].get(task["id"])):
                found.append(Reason(f"task:{task['id']}", item, parse(task["next"]), task, repeat))
        return found

    def recipients(self, plant: dict[str, Any]) -> list[str]:
        return phones.expand(self.settings.effective(plant, "recipients")["list"], self.settings.groups)

    @property
    def shown(self) -> dict[str, dict[str, list[str]]]:
        """Was auf welchem Empfänger steht: {"bundle": [Pflanzen], "single": [Pflanzen]}."""
        return self.states.house.setdefault("shown", {})

    # ----- Takt -----

    @callback
    def async_wake(self) -> None:
        """Mehrere Änderungen im selben Durchlauf ergeben eine Prüfung."""
        if not self._scheduled and self._unsubs:
            self._scheduled = True
            self.hass.loop.call_soon(self._look)

    @callback
    def _look(self) -> None:
        self._scheduled = False
        # Kurz nach dem Start von Home Assistant fehlen die Telefone noch
        if self._busy or not self._unsubs or not self.hass.is_running:
            return
        plan = self._plan(dt_util.utcnow())
        if plan.messages:
            self._busy = True
            self.hass.async_create_task(self._send(plan), f"{DOMAIN} notify")

    async def _send(self, plan: Plan) -> None:
        try:
            async with self._lock:
                await self.states.async_save_now()
                results = await self._deliver(plan.messages)
            self._note(plan, results)
        finally:
            self._busy = False
        self.async_wake()

    async def _deliver(self, messages: list[Message]) -> list[tuple[Message, str]]:
        """
        Zuerst Notify-Gruppen, dann Telefone: Ist ein Telefon in beidem, ersetzt dort die Fassung mit Knöpfen die andere (gleiche Kennung).
        Je Empfänger der Reihe nach, damit ein Entfernen nie eine neue Meldung überholt. Verschiedene gleichzeitig.
        """

        async def to_one(items: list[Message]) -> list[tuple[Message, str]]:
            return [(item, await async_call(self.hass, item.target, item.payload)) for item in items]

        found: list[tuple[Message, str]] = []
        for is_phone in (False, True):
            by_target: dict[str, list[Message]] = {}
            for message in messages:
                if message.target.startswith(phones.PHONE) is is_phone:
                    by_target.setdefault(message.target, []).append(message)
            for results in await asyncio.gather(*(to_one(items) for items in by_target.values())):
                found += results
        return found

    @callback
    def _note(self, plan: Plan, results: list[tuple[Message, str]]) -> None:
        now, reached, missed = dt_util.utcnow(), {}, {}
        for message, result in results:
            if not message.keys:
                continue
            for key in message.keys:
                (reached if result == OK else missed).setdefault(key, []).append(phones.name_of(self.hass, message.target))
            self._remember(message, result, now)
        for key, reasons in plan.retried.items():
            if key in reached and key not in plan.told and key in self.settings.plants:
                self.log.async_add(key, "sent", reasons=reasons, targets=list(dict.fromkeys(reached[key])))
        for key, (reasons, again) in plan.told.items():
            if key in self.settings.plants:
                good = list(dict.fromkeys(reached.get(key, [])))
                bad = [name for name in dict.fromkeys(missed.get(key, [])) if name not in good]
                self.log.async_add(key, "sent", reasons=reasons, targets=good, **({"again": True} if again else {}), **({"missed": bad} if bad else {}), **({"failed": True} if not good else {}))

    @callback
    def _remember(self, message: Message, result: str, now: datetime) -> None:
        """
        Nochmals dran ist nur, was sicher nicht ankam. Ohne Antwort kam es vielleicht doch an: das kommt nie nochmals.
        Ohne Sammelmeldung zählt jede Mitteilung für sich: weder verdrängt eine gelungene die Wiederholung einer anderen, noch kommt sie mit ihr nochmals.
        """
        if not message.target.startswith(phones.PHONE):
            return
        waiting = self._again.setdefault(message.target, {})
        before = {key: item for key, item in waiting.items() if message.together or key in message.keys}
        for key in before:
            del waiting[key]
        tries = max((item.tries for item in before.values()), default=0)
        if result in (FAILED, MISSING) and tries < len(RETRIES):
            owed = {**{key: item.reasons for key, item in before.items()}, **message.owed}
            waiting |= {key: Again(tries + 1, now + RETRIES[tries], reasons) for key, reasons in owed.items()}

    # ----- Entscheiden -----

    @callback
    def _plan(self, now: datetime) -> Plan:
        """
        Was jetzt hinausgeht, je Empfänger nach den Zeiten seiner Person. Der Stand ist danach schon nachgeführt; _send() speichert ihn, bevor die erste
        Meldung geht.
        """
        plan, owners = Plan(), phones.owners(self.hass)
        found = {key: self.reasons(key) for key in self.settings.plants}
        targets = {key: self.recipients(plant) for key, plant in self.settings.plants.items()}
        everyone = dict.fromkeys([*self.shown, *(item for items in targets.values() for item in items)])
        times = {item: self.settings.times(owners.get(item)) for item in everyone}
        quiet = {item for item in everyone if is_quiet(now, times[item])}
        until = {key: at for key in found if (at := parse(self.states.of(key)["snoozed"]))}
        asleep = {item: {key for key, at in until.items() if now < after_quiet(at, times[item])} for item in everyone}
        # Je Empfänger und Pflanze die Gründe, die jetzt fällig sind
        due: dict[str, dict[str, set[str]]] = {}
        for key, reasons in found.items():
            state, known, names, again = self.states.of(key), [reason for reason in reasons if not reason.frozen], set(), []
            for item in targets[key]:
                if item in quiet or key in asleep[item] or not (ready := self._ready(known, item, times[item], now, until.get(key))):
                    continue
                due.setdefault(item, {})[key] = set(ready)
                # Der Abstand zählt ab der vorgesehenen Uhrzeit: einige Sekunden später gesendet, verschöbe sich die nächste sonst um einen halben Tag
                told = max(ready.values())
                told = (told if now - told < timedelta(hours=1) else now).isoformat()
                said = [reason for reason in known if reason.id in ready or _mine(reason.item, item)["told"]]
                names |= {reason.id for reason in said}
                again.append(any(_mine(reason.item, item)["count"] for reason in said if reason.id in ready))
                for reason in said:
                    self._mark(state, reason, item, targets[key], told)
            if names:
                plan.told[key] = ([self._log_name(reason) for reason in known if reason.id in names], all(again))
        for key in until:
            # Erst wenn alle wach sind, ist "Später erinnern" vorbei: wer noch Ruhezeit hat, bekommt danach, was offen ist
            if not any(item in quiet or key in asleep[item] for item in targets[key]) and until[key] <= now:
                self.states.of(key)["snoozed"] = None
                self.states.async_save()
        for item in everyone:
            still = {key: any(_mine(reason.item, item)["told"] for reason in reasons) for key, reasons in found.items()}
            if not times[item]["bundle"] and item in self._again:
                # Erledigt, Pflanze gelöscht oder kein Empfänger mehr: was früher schon ankam, steht noch auf dem Telefon und kommt nicht nochmals
                self._again[item] = {key: owed for key, owed in self._again[item].items() if item in targets.get(key, ()) and self._told(found[key], item) & owed.reasons}
            self._for_target(plan, item, due.get(item, {}), still, found, asleep[item], item in quiet, times[item]["bundle"], now)
        # Wo nichts mehr steht, gibt es auch nichts zu wiederholen
        self._again = {item: again for item, again in self._again.items() if again and item in self.shown}
        return plan

    @staticmethod
    def _ready(reasons: list[Reason], item: str, times: dict[str, Any], now: datetime, until: datetime | None) -> dict[str, datetime]:
        """Worüber dieser Empfänger jetzt hören soll, mit dem vorgesehenen Zeitpunkt. `until`: bis dahin galt "Später erinnern"."""
        found, wake = {}, after_quiet(until, times) if until else None
        for reason in reasons:
            due, told = _due(reason, item), parse(_mine(reason.item, item)["told"])
            if wake and ((told and told < until) or (due and due <= wake)):
                # Danach kommt alles Offene wieder, ohne auf eine bevorzugte Uhrzeit zu warten
                found[reason.id] = now
            elif due and (at := release(due, times, urgent=times["urgent"] and reason.id in URGENT)) <= now:
                found[reason.id] = at
        return found

    @staticmethod
    def _told(reasons: list[Reason], item: str) -> set[str]:
        """Was diesem Empfänger gemeldet wurde und noch offen ist, auch wenn der Sensor inzwischen ausgefallen ist."""
        return {reason.id for reason in reasons if _mine(reason.item, item)["told"]}

    @staticmethod
    def _fresh(reasons: list[Reason], item: str) -> list[Reason]:
        """Worüber die Mitteilung spricht: alles diesem Empfänger Gemeldete ausser dem, was ein ausgefallener Sensor offen lässt."""
        return [reason for reason in reasons if not reason.frozen and _mine(reason.item, item)["told"]]

    def _mark(self, state: dict[str, Any], reason: Reason, item: str, targets: list[str], told: str) -> None:
        kind, name = ("tasks", reason.id.partition(":")[2]) if reason.task else ("conditions", reason.id)
        # Alle Empfänger festhalten: wer andere Zeiten hat, gälte sonst als schon benachrichtigt
        by = {target: _mine(reason.item, target) for target in targets}
        by[item] = {"told": told, "count": by[item]["count"] + 1}
        reason.item = {**reason.item, "told": told, "count": max(one["count"] for one in by.values()), "by": by}
        state[kind] = {**state[kind], name: reason.item}

    def _for_target(self, plan: Plan, item: str, new: dict[str, set[str]], still: dict[str, bool], found: dict[str, list[Reason]], snoozed: set[str], quiet: bool, together: bool, now: datetime) -> None:
        old = self.shown.get(item) or {"bundle": [], "single": []}
        waiting = self._again.get(item, {})
        # Ohne Sammelmeldung nur, was selbst scheiterte. Ist sein Sensor inzwischen ausgefallen, wartet es: weder vorbei noch bestätigt
        retry = [] if quiet else [
            key for key, owed in waiting.items()
            if owed.at <= now and (together or (key not in new and key not in snoozed and any(reason.id in owed.reasons for reason in self._fresh(found[key], item))))
        ]
        gone = {key for key in (*old["bundle"], *old["single"]) if not still.get(key)}
        if not new and not gone and not retry:
            return
        due = list(new)
        single = [key for key in old["single"] if key not in gone]
        bundle = [key for key in old["bundle"] if key not in gone]
        if retry and not (together and due):
            retry = [key for key in dict.fromkeys([*bundle, *single]) if key not in snoozed] if together else retry
            plan.retried |= {key: [self._log_name(reason) for reason in self._fresh(found[key], item)] for key in retry}
            due += retry
        clear = [tag(key) for key in old["single"] if key in gone]
        if due:
            owed = {key: new.get(key, set()) | (waiting[key].reasons if key in waiting else set()) for key in due if key in new or key in waiting}
            # Mit Sammelmeldung steht höchstens eine Mitteilung auf dem Telefon: was noch offen ist, kommt mit hinein
            whole = [*due, *(key for key in (*bundle, *single) if key not in due and key not in snoozed)]
            if together and len(whole) > 1:
                clear += [tag(key) for key in single if key in whole]
                single, bundle = [key for key in single if key not in whole], whole
                loud = [Message(item, self.bundle_payload(item, whole), due, owed, together)]
            else:
                if bundle:
                    clear.append(BUNDLE_TAG)
                single, bundle = list(dict.fromkeys([*single, *due])), []
                loud = [Message(item, self.payload(key, self._fresh(found[key], item), item), [key], {key: owed[key]} if key in owed else {}, together) for key in due]
                if not together:
                    # Eine neue Mitteilung zur selben Pflanze ersetzt die gescheiterte: ihre Versuche beginnen von vorn
                    for key in new:
                        waiting.pop(key, None)
            plan.messages += [*(Message(item, _clear(name)) for name in clear), *loud]
        else:
            plan.messages += [Message(item, _clear(name)) for name in clear]
            if old["bundle"] and not bundle:
                plan.messages.append(Message(item, _clear(BUNDLE_TAG)))
            elif bundle != old["bundle"]:
                if quiet:
                    # In der Ruhezeit geht auch nichts Stilles hinaus: nachgeführt wird danach
                    bundle = old["bundle"]
                else:
                    plan.messages.append(Message(item, self.bundle_payload(item, bundle, silent=True)))
        self.shown.pop(item, None)
        if bundle or single:
            self.shown[item] = {"bundle": bundle, "single": single}

    # ----- Inhalt -----

    def _log_name(self, reason: Reason) -> str:
        return f"task:{self._task_name(reason.task)}" if reason.task else reason.id

    def _task_name(self, task: dict[str, Any]) -> str:
        return task["name"] or text(self.hass, f"task_{task['kind']}")

    def title(self, reason: Reason) -> str:
        if reason.task:
            return text(self.hass, "isDue", name=self._task_name(reason.task))
        return text(self.hass, {"lost": "no_data", "battery": "batteryWeak"}.get(reason.id, reason.id))

    @staticmethod
    def _spoken(reasons: list[Reason]) -> list[Reason]:
        """Trockene Erde und fälliges Giessen sind für den Leser dasselbe: der Messwert sagt mehr."""
        ids = {reason.id for reason in reasons}
        cured = {kind for kind, name in (("water", "moisture_low"), ("feed", "conductivity_low")) if name in ids}
        return [reason for reason in reasons if not (reason.task and reason.task["kind"] in cured)]

    def _value(self, key: str | None, reason: Reason, values: dict[str, float]) -> str | None:
        if reason.id == "battery":
            levels = [item["value"] for item in self.tracker.batteries.get(key, []) if item["value"] is not None]
            level = values.get("battery", min(levels, default=None))
            return None if level is None else f"{round(level)}\u00a0%"
        metric = reason.id.rpartition("_")[0]
        if reason.task or reason.id == "lost":
            return None
        value = values.get(metric, self.tracker.readings.get(key, {}).get(metric, {}).get("value"))
        return None if value is None else measured(self.hass, metric, value)

    def _sentence(self, key: str | None, plant: dict[str, Any], reason: Reason, values: dict[str, float]) -> str:
        hass, value = self.hass, self._value(key, reason, values)
        if reason.task:
            days, name = days_since(parse(reason.task["next"])), self._task_name(reason.task)
            return text(hass, "said_due" if days <= 0 else "said_overdue_one" if days == 1 else "said_overdue", name=name, count=days)
        if reason.id == "lost":
            names = ", ".join(text(hass, f"m_{metric}") for metric in self.tracker.lost(key))
            return text(hass, "said_lost", when=dt_util.as_local(parse(reason.item["since"])).strftime("%d.%m. %H:%M" if hass.config.language.startswith("de") else "%b %d, %H:%M"), names=names)
        if value is None:
            return f"{self.title(reason)}."
        if reason.id == "battery":
            return text(hass, "said_battery", value=value)
        metric = reason.id.rpartition("_")[0]
        return text(hass, "said_value", metric=text(hass, f"m_{metric}"), value=value, target=target(hass, metric, plant["limits"][metric]))

    def pieces(self, key: str | None, plant: dict[str, Any], reasons: list[Reason], area: str | None, values: dict[str, float] | None = None) -> dict[str, str | None]:
        """Die Bausteine mit ihren Werten. Was fehlt, ist None und fällt aus dem eigenen Text heraus."""
        spoken, values = self._spoken(reasons), values or {}
        first = next((reason for reason in spoken if reason.id in REASONS), None)
        watered = parse(self.states.of(key)["watered"]) if key else None
        return {
            "sentence": "\n".join(self._sentence(key, plant, reason, values) for reason in spoken) or f"{text(self.hass, 'no_data')}.",
            "plant": plant["name"],
            "area": area,
            "value": self._value(key, first or spoken[0], values) if spoken else None,
            "target": target(self.hass, metric, plant["limits"][metric]) if first and (metric := first.id.rpartition("_")[0]) else None,
            "watered": ago(self.hass, watered) if watered else None,
        }

    def say(self, key: str | None, plant: dict[str, Any], reasons: list[Reason], area: str | None, values: dict[str, float] | None = None) -> tuple[str, str]:
        """Titel und Text. Bleibt vom eigenen Text nichts übrig, kommt trotzdem der passende Satz an."""
        spoken, found = self._spoken(reasons), self.pieces(key, plant, reasons, area, values)
        said = compose(self.settings.effective(plant, "text")["parts"], lambda piece: found[piece["key"]])
        title = ", ".join(self.title(reason) for reason in spoken) or text(self.hass, "no_data")
        return text(self.hass, "title", plant=plant["name"], reason=title), said or found["sentence"]

    def done_label(self, reasons: list[Reason]) -> str:
        """Der Knopf heisst, was er einträgt."""
        kinds = {reason.task["kind"] if reason.task else {"moisture_low": "water", "conductivity_low": "feed"}.get(reason.id) for reason in reasons}
        return text(self.hass, f"done_{next(iter(kinds))}" if kinds in ({"water"}, {"feed"}) else "done_all")

    def picture(self, plant: dict[str, Any], *, icon: bool = False) -> str | None:
        """
        Das Telefon lädt das Bild selbst: eigene und Bilder der Mediathek mit einer signierten, kurz gültigen Adresse. `icon`: vom eigenen Bild
        nur der gewählte Ausschnitt.
        """
        picture = plant["picture"]
        path = {
            "own": f"{PICTURE_URL}/{picture['file']}" if picture["file"] else "", "url": picture["url"],
            "opb": picture["url"] or (plant["species"] or {}).get("image", ""),
        }.get(picture["from"], "")
        if icon and path and picture["from"] == "own":
            path += "?icon=" + ",".join(f"{part:g}" for part in (*picture["pos"], picture["zoom"]))
        if path.startswith(("/api/", "/media/")):
            return async_sign_path(self.hass, path, PICTURE_VALID, use_content_user=True)
        return path or None

    def _data(self, name: str, plants: list[dict[str, Any]], *, large: bool = False) -> dict[str, Any]:
        """
        Absender ist das Bild der ersten Pflanze, die eines hat (Entscheid des Nutzers), sonst ein Symbol in der Farbe der ersten Pflanze. `large`:
        das ganze Bild kommt zusätzlich als Anhang mit.
        """
        url = f"/{PANEL_URL_PATH}"
        shown = next((plant for plant in plants if self.settings.effective(plant, "text")["image"] and self.picture(plant)), None)
        found = {
            "tag": name, "group": DOMAIN, "url": url, "clickAction": url, "channel": text(self.hass, "channel"),
            # iOS: weisses Symbol auf einem Kreis in `color`, ausser es gibt `icon_url`. Android färbt mit `color` das kleine Symbol
            "notification_icon": "mdi:sprout", "notification_icon_color": "#ffffff", "color": (shown or plants[0])["show"]["color"] if plants else COLOR,
        }
        if shown:
            found["icon_url"] = self.picture(shown, icon=True)
            if large:
                found["image"] = self.picture(shown)
        return found

    def _actions(self, item: str, which: str, label: str) -> dict[str, Any]:
        """Nur an Telefone: wer in einer Notify-Gruppe steckt, ist nicht auslesbar, der Absender eines Knopfs wäre nicht prüfbar."""
        if not item.startswith(phones.PHONE):
            return {}
        return {"actions": [{"action": f"{DONE}{which}", "title": label}, {"action": f"{LATER}{which}", "title": text(self.hass, "later")}]}

    def payload(self, key: str, reasons: list[Reason], item: str) -> dict[str, Any]:
        plant = self.settings.plants[key]
        title, message = self.say(key, plant, reasons, self._area(key))
        data = {**self._data(tag(key), [plant], large=True), **self._actions(item, key, self.done_label(reasons))}
        return {"title": title, "message": message, "data": data}

    def bundle_payload(self, item: str, keys: list[str], *, silent: bool = False) -> dict[str, Any]:
        lines = []
        for key in keys[:LINES]:
            spoken = self._spoken(self._fresh(self.reasons(key), item))
            title = ", ".join(f"{self.title(reason)}{f' ({value})' if (value := self._value(key, reason, {})) else ''}" for reason in spoken) or text(self.hass, "no_data")
            lines.append(text(self.hass, "title", plant=self.settings.plants[key]["name"], reason=title))
        if len(keys) > LINES:
            lines.append(text(self.hass, "bundle_more", count=len(keys) - LINES))
        data = {**self._data(BUNDLE_TAG, [self.settings.plants[key] for key in keys]), **self._actions(item, ALL, text(self.hass, "all_done"))}
        if silent:
            # Android und iOS: ersetzt die Meldung, ohne nochmals zu läuten
            data |= {"alert_once": True, "push": {"sound": "none", "interruption-level": "passive"}}
        return {"title": text(self.hass, "bundle" if len(keys) > 1 else "bundle_one", count=len(keys)), "message": "\n".join(lines), "data": data}

    # ----- Vorschau und Test -----

    def sample(self, key: str | None, plant: dict[str, Any]) -> tuple[list[Reason], dict[str, float]]:
        """Ein Beispiel, das zur Pflanze passt: am liebsten trockene Erde, sonst ein anderer Messwert, sonst eine Aufgabe."""
        now, rules = dt_util.utcnow().isoformat(), self.settings.effective(plant, "rules")
        item = {"since": now, "told": now, "count": 1, "by": {}}
        for name in REASONS:
            metric, _, side = name.rpartition("_")
            if metric in plant["sensors"] and rules[metric][side]:
                low, high = plant["limits"][metric]
                known = self.tracker.readings.get(key, {}).get(metric, {}).get("value") if key else None
                wrong = known is not None and (known < low if side == "low" else known > high)
                bounds, gap = METRICS[metric], (high - low) * 0.15
                example = min(max(low - gap if side == "low" else high + gap, bounds.low), bounds.high)
                return [Reason(name, item, None)], {metric: known if wrong else round(example, 1 if bounds.unit == "°C" else 0)}
        task = next(iter(sorted(plant["tasks"], key=lambda task: task["kind"] != "water")), {"id": "", "kind": "water", "name": ""})
        return [Reason("task:", item, None, {**task, "next": now})], {}

    def preview(self, key: str | None, plant: dict[str, Any], area: str | None) -> dict[str, Any]:
        """Wie die Mitteilung mit dem Entwurf aussähe, gerechnet wie beim echten Senden."""
        reasons, values = self.sample(key, plant)
        title, message = self.say(key, plant, reasons, area, values)
        return {"title": title, "message": message, "actions": [self.done_label(reasons), text(self.hass, "later")], "pieces": self.pieces(key, plant, reasons, area, values)}

    async def async_test(self, targets: Iterable[str], payload: dict[str, Any]) -> list[dict[str, str]]:
        """Ohne Knöpfe und mit eigener Kennung: ein Test berührt keine echte Mitteilung."""
        payload["data"]["tag"] = TEST_TAG
        results = await self._deliver([Message(item, payload) for item in targets])
        return [{"name": phones.name_of(self.hass, message.target), "result": result} for message, result in results]

    async def async_test_plant(self, key: str | None, plant: dict[str, Any], area: str | None) -> list[dict[str, str]]:
        found, data = self.preview(key, plant, area), self._data(TEST_TAG, [plant], large=True)
        return await self.async_test(self.recipients(plant), {"title": found["title"], "message": found["message"], "data": data})

    async def async_test_target(self, item: str) -> list[dict[str, str]]:
        """Mit dem Bild einer Pflanze: so zeigt der Test auch, ob das Telefon Bilder laden kann."""
        return await self.async_test([item], {"title": "Open Plantbook Panel", "message": text(self.hass, "test"), "data": self._data(TEST_TAG, list(self.settings.plants.values()))})

    # ----- Knöpfe -----

    @callback
    def _on_button(self, event: Event) -> None:
        action = event.data.get("action")
        if not isinstance(action, str) or (prefix := next((item for item in (DONE, LATER) if action.startswith(item)), None)) is None:
            return
        which, user = action.removeprefix(prefix), event.context.user_id
        # Es zählen nur Telefone dieses Benutzers, auf denen die Mitteilung wirklich steht
        mine = {item: self.shown[item] for item, owner in phones.owners(self.hass).items() if user and owner == user and item in self.shown}
        if which == ALL:
            keys = {key for shown in mine.values() for key in shown["bundle"]}
        else:
            keys = {which} & {key for shown in mine.values() for key in (*shown["single"], *shown["bundle"])}
        keys &= set(self.settings.plants)
        if not keys:
            _LOGGER.warning("A notification button was ignored: its user has no such notification")
            return
        now = dt_util.utcnow()
        for key in keys:
            if prefix == DONE:
                self.tracker.async_acknowledge(key, {reason.id for reason in self.reasons(key) if any(_mine(reason.item, item)["told"] for item in mine)}, user)
            else:
                self.states.of(key)["snoozed"] = (now + timedelta(hours=self.settings.house["times"]["snooze"])).isoformat()
        self.states.async_save()
        self.async_wake()
