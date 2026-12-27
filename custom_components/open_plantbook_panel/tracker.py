"""Verfolgt jede Pflanze: liest ihre Sensoren, beurteilt sie und merkt sich, seit wann etwas nicht stimmt."""

from __future__ import annotations

from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Any

from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import BRIDGE, METRICS, SIDES, TICK
from .judge import SOAK_SMALL, Soak, judge, soil_is_wet
from .log import Log
from .readings import device_reported, is_stale, number
from .settings import Settings
from .state import CONDITION, TASK, States, parse

# So lange nach "Gegossen" oder "Gedüngt" darf der Sensor brauchen. Stimmt es danach immer noch nicht, beginnt das Problem von vorn
RETRY = {"moisture_low": timedelta(hours=12), "conductivity_low": timedelta(hours=48)}
# "Gegossen" derselben Pflanze innert dieser Zeit ist derselbe Handgriff: doppelt getippt oder an zwei Orten bestätigt
SAME = timedelta(minutes=1)
CURES = {"water": "moisture_low", "feed": "conductivity_low"}
# Der schwache Akku gilt erst als ersetzt, wenn er so viele Punkte über der Grenze liegt
BATTERY_SLACK = 10
REASONS = tuple(f"{metric}_{side}" for metric in METRICS for side in SIDES)


def due_at(last: datetime, every: int) -> datetime:
    """Fällig ab dem Beginn des Tages: die Uhrzeit der letzten Erledigung soll die nächste nicht verschieben."""
    return dt_util.as_utc(dt_util.start_of_local_day(dt_util.as_local(last).date() + timedelta(days=every)))


def next_at(item: dict[str, Any], task: dict[str, Any], now: datetime) -> datetime:
    """
    Wann eine Aufgabe das nächste Mal fällig ist: am selbst gewählten ersten Termin, sonst nach ihrem Abstand. Mit Winterpause nie von November bis
    Februar. Was in diese Zeit fällt oder bei ihrem Beginn noch offen war, kommt am 1. März.
    """
    at = parse(item["next"]) or due_at(parse(item["last"]), task["every"])
    if not task["pause"]:
        return at
    day = dt_util.as_local(max(at, now)).date()
    spring = date(day.year + (day.month >= 11), 3, 1)
    return max(at, dt_util.as_utc(dt_util.start_of_local_day(spring)))


class Tracker:
    def __init__(self, hass: HomeAssistant, settings: Settings, states: States, log: Log, changed: Callable[[], None]) -> None:
        self.hass, self.settings, self.states, self.log, self._changed = hass, settings, states, log, changed
        # Messwerte je Pflanze: {"entity", "value", "is", "min", "max"}. is: ok, low, high, idle (nicht beurteilbar), wait (noch nichts da), lost
        self.readings: dict[str, dict[str, dict[str, Any]]] = {}
        self.batteries: dict[str, list[dict[str, Any]]] = {}
        # Nach jeder Beurteilung und jeder Erledigung; die Mitteilungen hören hier zu
        self.on_judged: Callable[[str, datetime], None] = lambda key, now: None
        # Ab wie vielen Punkten Anstieg es Giessen ist; der Verwalter setzt hier das Gelernte ein (threshold.py)
        self.threshold: Callable[[dict[str, Any]], tuple[int, int]] = lambda plant: (plant["detect_points"], SOAK_SMALL)
        self._unsubs: list[CALLBACK_TYPE] = []
        self._unsub_states: CALLBACK_TYPE | None = None
        self._started = dt_util.utcnow()
        # Entitäten, die schon vor dem Neustart ausgefallen waren: erste Meldung danach
        self._first: dict[str, datetime] = {}
        # Entitäten, die gerade umbenannt werden: alter Name -> neuer
        self._renamed: dict[str, str] = {}
        # Selbst gewählte erste Termine, die gerade gespeichert werden: (Pflanze, Aufgabe) -> Termin
        self._starts: dict[tuple[str, str], datetime] = {}

    # ----- Beginn und Ende -----

    @callback
    def async_start(self) -> None:
        self._started = dt_util.utcnow()
        self._unsubs = [
            async_track_time_interval(self.hass, self._tick, TICK),
            self.hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, self._on_registry),
        ]
        self.async_follow()

    @callback
    def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        if self._unsub_states:
            self._unsub_states()
            self._unsub_states = None

    @callback
    def async_follow(self) -> None:
        """Nach jeder Änderung an den Einstellungen: die richtigen Sensoren beobachten und alles neu beurteilen."""
        if self._unsub_states:
            self._unsub_states()
        users: dict[str, set[str]] = {}
        for key, plant in self.settings.plants.items():
            for entity_id in (*plant["sensors"].values(), *plant["battery"]):
                users.setdefault(entity_id, set()).add(key)

        @callback
        def on_state(event: Event) -> None:
            for key in users.get(event.data["entity_id"], ()):
                self.async_evaluate(key)

        self._unsub_states = async_track_state_change_event(self.hass, list(users), on_state) if users else None
        for store in (self.readings, self.batteries):
            for key in set(store) - set(self.settings.plants):
                del store[key]
        for key in self.settings.plants:
            self.async_evaluate(key)

    @callback
    def _on_registry(self, event: Event) -> None:
        if event.data["action"] == "update" and (old := event.data.get("old_entity_id")):
            self.hass.async_create_task(self._rename(old, event.data["entity_id"]))

    async def _rename(self, old: str, new: str) -> None:
        # Beurteilt wird noch innerhalb des Speicherns. Nur so lange gilt der neue Name als derselbe Sensor
        self._renamed[old] = new
        try:
            await self.settings.async_renamed(old, new)
        finally:
            self._renamed.pop(old, None)

    @callback
    def _tick(self, now: datetime) -> None:
        for key in list(self.settings.plants):
            self.async_evaluate(key)
        self.log.async_prune()

    # ----- Beurteilen -----

    @callback
    def async_evaluate(self, key: str) -> None:
        plant, state, now = self.settings.plants[key], self.states.of(key), dt_util.utcnow()
        before = (dict(state["conditions"]), dict(state["last"]), dict(state["gone"]), dict(state["tasks"]))
        source = self.readings.get(key, {}).get("moisture", {}).get("entity")
        self.readings[key] = {metric: self._read(plant, state, metric, entity_id, now) for metric, entity_id in plant["sensors"].items()}
        self._soak(key, plant, state, now, source)
        self._judge(key, plant, state, now)
        self._battery(key, plant, state, now)
        self._tasks(key, plant, state, now)
        for name in ("last", "gone"):
            state[name] = {metric: value for metric, value in state[name].items() if metric in plant["sensors"]}
        if before != (state["conditions"], state["last"], state["gone"], state["tasks"]):
            # Messwerte ändern sich ständig: gebündelt schreiben schont die Speicherkarte
            self.states.async_save(1 if before[0] != state["conditions"] or before[3] != state["tasks"] else 120)
        self.on_judged(key, now)
        self._changed()

    def _read(self, plant: dict[str, Any], state: dict[str, Any], metric: str, entity_id: str, now: datetime) -> dict[str, Any]:
        low, high = plant["limits"][metric]
        value = number(self.hass.states.get(entity_id), metric)
        stale = value is not None and is_stale(self.hass, entity_id, now)
        if value is not None and not stale and not self._still_dead(state, metric, entity_id, value):
            state["gone"].pop(metric, None)
            state["last"][metric] = value
            return {"entity": entity_id, "value": value, "is": "ok", "min": low, "max": high}
        since = parse(state["gone"].get(metric))
        if since is None:
            # Veraltet heisst: ausgefallen ist er schon bei seiner letzten Meldung
            since = (device_reported(self.hass, entity_id) if stale else None) or now
            state["gone"] = {**state["gone"], metric: since.isoformat()}
        if now - since < BRIDGE:
            known = state["last"].get(metric)
            return {"entity": entity_id, "value": known, "is": "wait" if known is None else "ok", "min": low, "max": high}
        return {"entity": entity_id, "value": None, "is": "lost", "min": low, "max": high}

    def _still_dead(self, state: dict[str, Any], metric: str, entity_id: str, value: float) -> bool:
        """
        Nach einem Neustart stellen viele Integrationen den alten Wert wieder her, auch bei einem toten Sensor. War er schon vorher ausgefallen,
        zählt er erst wieder, wenn sich der Wert ändert oder das Gerät sich ein zweites Mal meldet.
        """
        since = parse(state["gone"].get(metric))
        if since is None or since >= self._started or state["last"].get(metric) != value or (reported := device_reported(self.hass, entity_id)) is None:
            return False
        return reported - self._first.setdefault(entity_id, reported) < timedelta(minutes=2)

    def _soak(self, key: str, plant: dict[str, Any], state: dict[str, Any], now: datetime, before: str | None) -> None:
        """`before`: der Sensor der letzten Beurteilung; None nach einem Start."""
        reading, soak = self.readings[key].get("moisture"), Soak(state["soak"])
        # Zwei Sensoren zeigen in derselben Erde Verschiedenes: der Unterschied ist kein Giessen. Umbenannt bleibt es derselbe
        other = reading is not None and before not in (None, reading["entity"]) and self._renamed.get(before) != reading["entity"]
        if ((idle := reading is None or not plant["detect"] or reading["is"] == "lost") or other) and soak.data["samples"]:
            soak.forget()
            # Der Verlauf weiss nicht, von welchem Sensor er stammt: nach einem Absturz gälte sonst wieder der alte
            self.states.async_save()
        if idle:
            return
        if reading["value"] is not None and "moisture" not in state["gone"] and (source := self.hass.states.get(reading["entity"])):
            points, small = self.threshold(plant)
            found = soak.feed(now, reading["value"], plant["limits"]["moisture"], points, parse(state["watered"]), source.last_reported, plant["detect_confirm"], small=small)
            if found:
                self.async_done(key, "water", how="sensor", **found)

    def _judge(self, key: str, plant: dict[str, Any], state: dict[str, Any], now: datetime) -> None:
        readings, conditions = self.readings[key], state["conditions"]
        rules = self.settings.effective(plant, "rules")
        moisture = readings.get("moisture")
        kept: dict[str, Any] = {name: item for name, item in conditions.items() if name in ("battery", "lost")}
        for metric, reading in readings.items():
            names = {side: f"{metric}_{side}" for side in SIDES}
            old = {side: conditions[name] for side, name in names.items() if name in conditions}
            if metric == "conductivity" and moisture is not None and reading["is"] == "ok" and not soil_is_wet(moisture["value"], plant["limits"]["moisture"]):
                reading["is"] = "idle"
            if reading["is"] != "ok" or metric in state["gone"]:
                # Ausgefallen, überbrückt oder nicht beurteilbar: alles bleibt, wie es war
                kept |= {names[side]: item for side, item in old.items()}
                if reading["is"] == "ok" and old:
                    reading["is"] = next(iter(old))
                continue
            limits = plant["limits"][metric]
            found = judge(metric, reading["value"], limits, {side: item["limit"] for side, item in old.items()})
            reading["is"] = found
            if found != "ok":
                name = names[found]
                item = {**(old.get(found) or CONDITION({"since": now.isoformat()})), "limit": limits[SIDES.index(found)]}
                if (acked := parse(item["acked"])) and name in RETRY and now - acked >= RETRY[name]:
                    item = CONDITION({"since": now.isoformat(), "limit": item["limit"]})
                if rules[metric][found] and not item["logged"] and not item["acked"]:
                    item["logged"] = True
                    self.log.async_add(key, "start", reason=name, value=reading["value"], limit=item["limit"])
                kept[name] = item
            for side, item in old.items():
                if side != found and item["logged"]:
                    self.log.async_add(key, "end", reason=names[side], value=reading["value"])
        for name, item in conditions.items():
            # Der Sensor wurde entfernt: ohne ihn gibt es weder das Problem noch einen Wert dazu
            if name in REASONS and name.rpartition("_")[0] not in readings and item["logged"]:
                self.log.async_add(key, "end", reason=name)
        lost = [metric for metric, reading in readings.items() if reading["is"] == "lost"]
        if lost:
            since = min(state["gone"][metric] for metric in lost)
            if "lost" not in kept:
                kept["lost"] = CONDITION({"since": since, "logged": True, "seen": now.isoformat()})
                self.log.async_add(key, "start", reason="lost", metrics=lost)
        elif (item := kept.pop("lost", None)) and item["logged"]:
            self.log.async_add(key, "end", reason="lost")
        state["conditions"] = kept

    def _battery(self, key: str, plant: dict[str, Any], state: dict[str, Any], now: datetime) -> None:
        self.batteries[key] = [{"entity": entity_id, "value": number(self.hass.states.get(entity_id), None)} for entity_id in plant["battery"]]
        rule, values = self.settings.effective(plant, "rules")["battery"], [item["value"] for item in self.batteries[key] if item["value"] is not None]
        item = state["conditions"].get("battery")
        if not plant["battery"]:
            if state["conditions"].pop("battery", None) and item["logged"]:
                self.log.async_add(key, "end", reason="battery")
        elif not values or (item is not None and len(values) < len(self.batteries[key]) and min(values) >= rule["below"]):
            return  # der schwache meldet gerade nichts: weder leer noch ersetzt
        elif min(values) < rule["below"] or (item is not None and item["limit"] == rule["below"] and min(values) < min(100, rule["below"] + BATTERY_SLACK)):
            item = {**(item or CONDITION({"since": now.isoformat()})), "limit": rule["below"]}
            if rule["on"] and not item["logged"]:
                item["logged"] = True
                self.log.async_add(key, "start", reason="battery", value=min(values))
            state["conditions"]["battery"] = item
        elif state["conditions"].pop("battery", None) and item["logged"]:
            self.log.async_add(key, "end", reason="battery", value=min(values))

    def _tasks(self, key: str, plant: dict[str, Any], state: dict[str, Any], now: datetime) -> None:
        """Eine neue Aufgabe zählt ab der letzten bekannten Erledigung, sonst ab jetzt. Was nicht mehr fällig ist, meldet sich beim nächsten Mal von vorn."""
        known = {"water": state["watered"], "feed": state["fertilized"]}
        found = {}
        for task in plant["tasks"]:
            item = state["tasks"].get(task["id"]) or TASK({"last": known.get(task["kind"]) or now.isoformat()})
            if at := self._starts.get((key, task["id"])):
                item = TASK({"last": item["last"], "next": at.isoformat()})
            found[task["id"]] = TASK({"last": item["last"], "next": item["next"]}) if item["told"] and now < next_at(item, task, now) else item
        state["tasks"] = found

    # ----- Fragen -----

    def problems(self, key: str) -> list[str]:
        """Was gerade nicht stimmt und gemeldet werden soll, das Wichtigste zuerst. Ausgefallene Sensoren gehören nie dazu."""
        plant, conditions, readings = self.settings.plants[key], self.states.of(key)["conditions"], self.readings.get(key, {})
        rules, now, found = self.settings.effective(plant, "rules"), dt_util.utcnow(), []
        for name in REASONS:
            metric, _, side = name.rpartition("_")
            item = conditions.get(name)
            if item is None or readings.get(metric, {}).get("is") != side or not rules[metric][side]:
                continue
            if name in RETRY and (acked := parse(item["acked"])) and now - acked < RETRY[name]:
                continue
            found.append(name)
        return found

    def lost(self, key: str) -> list[str]:
        return [metric for metric, reading in self.readings.get(key, {}).items() if reading["is"] == "lost"]

    def tasks(self, key: str) -> list[dict[str, Any]]:
        """Aufgaben mit letzter und nächster Erledigung, die nächste zuerst. `start`: der selbst gewählte erste Termin, solange er gilt."""
        state, now = self.states.of(key), dt_util.utcnow()
        found = []
        for task in self.settings.plants[key]["tasks"]:
            item = state["tasks"].get(task["id"]) or TASK({"last": now.isoformat()})
            at = next_at(item, task, now)
            found.append({**task, "last": item["last"], "start": item["next"], "next": at.isoformat(), "due": now >= at})
        return sorted(found, key=lambda item: item["next"])

    async def async_save_task(
        self, task: dict[str, Any], keys: list[str], start: date | None = None, move: bool = False, base: tuple[dict[str, Any], set[str]] | None = None
    ) -> None:
        """
        Eine Aufgabe für diese Pflanzen speichern. `start` gilt bei jeder, die sie neu bekommt, mit `move` bei allen. Beurteilt wird noch innerhalb des
        Speicherns: Stünde der Termin erst danach fest, meldete sich eine neue Aufgabe vorher schon als fällig.
        """
        known = self.settings.shared(task["id"])[1]
        at = start and dt_util.as_utc(dt_util.start_of_local_day(max(start, dt_util.now().date())))
        starts = {(key, task["id"]): at for key in keys if at and (move or key not in known)}
        self._starts |= starts
        try:
            await self.settings.async_save_task(task, keys, base)
        finally:
            for item in starts:
                self._starts.pop(item, None)

    def status(self, key: str) -> str | None:
        """ok, problem oder no_data. None: es ist noch nichts bekannt, etwa kurz nach dem Hinzufügen."""
        readings = self.readings.get(key, {})
        if self.problems(key):
            return "problem"
        if self.lost(key):
            return "no_data"
        return None if any(reading["is"] == "wait" for reading in readings.values()) else "ok"

    # ----- Erledigen -----

    def _last_done(self, key: str, task_id: str, last: datetime) -> datetime | None:
        """
        Die letzte wirkliche Erledigung einer Aufgabe. None: noch nie, `last` ist dann nur der Tag des Anlegens. Im Stand sieht beides gleich aus, den
        Unterschied kennt das Protokoll: Es nennt jede Aufgabe, die ein Eintrag weitergestellt hat. Reicht es nicht mehr so weit zurück, gilt sie als erledigt.
        """
        entries = [entry for entry in self.log.entries(key) if task_id in ((entry["data"].get("before") or {}).get("tasks") or {})]
        if not entries and last >= self.log.since(key):
            return None
        return max([last, *(at for entry in entries if (at := parse(entry["data"].get("earlier") or entry["at"])))])

    def _repeated(self, key: str, task_id: str | None, now: datetime) -> bool:
        """
        Hat eben schon jemand "Gegossen" bestätigt? Zurückgenommenes, Nachgetragenes und vom Sensor Erkanntes zählt nicht. Eine Aufgabe, die der erste
        Eintrag nicht einschloss, braucht trotzdem ihren eigenen.
        """
        last = next((item for item in reversed(self.log.entries(key)) if item["kind"] == "watered" and "earlier" not in item["data"] and item["data"].get("how") != "sensor"), None)
        # abs: eine zurückgestellte Uhr soll "Gegossen" nicht sperren
        if last is None or abs(now - parse(last["at"])) >= SAME:
            return False
        tasks = [task["id"] for task in self.settings.plants[key]["tasks"] if (task["id"] == task_id if task_id else task["kind"] == "water")]
        known = self.states.of(key)["tasks"]
        return all(task in known and abs(now - parse(known[task]["last"])) < SAME for task in tasks)

    @callback
    def async_done(self, key: str, kind: str, *, task_id: str | None = None, how: str = "panel", user: str | None = None, at: datetime | None = None, **data: Any) -> str | None:
        """
        Gegossen, gedüngt oder eine andere Aufgabe erledigt. `at`: schon früher, ohne laufende Probleme zu berühren. "Gegossen" zählt je Minute einmal.
        Liefert die Kennung des Eintrags im Protokoll, None beim wiederholten "Gegossen".
        """
        plant, state, now = self.settings.plants[key], self.states.of(key), dt_util.utcnow()
        stamp = (at or now).isoformat()
        before: dict[str, Any] = {"tasks": {}}
        field = {"water": "watered", "feed": "fertilized"}.get(kind)
        repeated = kind == "water" and at is None and how != "sensor" and self._repeated(key, task_id, now)
        # Älter als das letzte Mal: gehört nur ins Protokoll, "Zuletzt" und der Zeitplan bleiben
        newest = not repeated and (at is None or field is None or (last := parse(state[field])) is None or at >= last)
        for task in plant["tasks"] if newest else ():
            if task["id"] == task_id or (task_id is None and task["kind"] == kind):
                if old := state["tasks"].get(task["id"]):
                    # Giessen und Düngen gelten für die ganze Pflanze, alles andere hat nur seinen eigenen Stand
                    if at and not field and (done := self._last_done(key, task["id"], parse(old["last"]))) and at < done:
                        continue
                    before["tasks"][task["id"]] = old["last"]
                    if old["next"]:
                        before.setdefault("next", {})[task["id"]] = old["next"]
                    if old["told"] and at is None:
                        before.setdefault("told", {})[task["id"]] = {name: old[name] for name in ("told", "count", "by")}
                state["tasks"] = {**state["tasks"], task["id"]: TASK({"last": stamp})}
        if field and newest:
            before[field] = state[field]
            state[field] = stamp
        if at is None:
            before["snoozed"], state["snoozed"] = state["snoozed"], None
            # Beim zweiten Mal nur, was seither dazukam
            if (cure := CURES.get(kind)) and cure in state["conditions"] and not (repeated and state["conditions"][cure]["acked"]):
                before["acked"] = state["conditions"][cure]["acked"]
                state["conditions"] = {**state["conditions"], cure: {**state["conditions"][cure], "acked": stamp}}
        entry_id = None
        if not repeated:
            name = next((task["name"] for task in plant["tasks"] if task["id"] == task_id), "")
            event = {"water": "watered", "feed": "fertilized"}.get(kind, "done")
            entry_id = self.log.async_add(key, event, user=user, how=how, before=before, **({"task": kind, "name": name} if event == "done" else {}), **({"earlier": stamp} if at else {}), **data)
        self.states.async_save()
        self.on_judged(key, now)
        self._changed()
        return entry_id

    @callback
    def async_acknowledge(self, key: str, reasons: set[str], user: str | None = None) -> None:
        """
        Der Knopf in einer Mitteilung. `reasons`: wovon sie sprach; was seither dazukam, bleibt offen. Bei Trockenheit gegossen, bei Nährstoffmangel gedüngt,
        genannte Aufgaben erledigt. Alles andere (Kälte, Ausfall, Akku) kann niemand auf Knopfdruck beheben: es wird nur nicht weiter erinnert.
        """
        state, now = self.states.of(key), dt_util.utcnow()
        kinds = [kind for kind, name in CURES.items() if name in reasons]
        for kind in kinds:
            self.async_done(key, kind, how="message", user=user)
        for task in self.tasks(key):
            if f"task:{task['id']}" in reasons and task["kind"] not in kinds:
                self.async_done(key, task["kind"], task_id=None if task["kind"] in CURES else task["id"], how="message", user=user)
        state["conditions"] = {name: {**item, "acked": now.isoformat()} if name in reasons and not item["acked"] else item for name, item in state["conditions"].items()}
        state["snoozed"] = None
        self.states.async_save()
        self.on_judged(key, now)
        self._changed()

    @callback
    def undoable(self, key: str) -> set[str]:
        """Was sich zurücknehmen lässt: je Art und Aufgabe der letzte Eintrag, sonst stimmten die Zeiten nicht mehr."""
        last = {}
        for item in self.log.entries(key):
            if item["kind"] in ("watered", "fertilized", "done"):
                # Mehrere eigene Aufgaben haben dieselbe Art. Welche es war, sagt der Stand davor
                tasks = frozenset((item["data"].get("before") or {}).get("tasks") or ()) if item["kind"] == "done" else None
                last[item["kind"], item["data"].get("task"), tasks] = item["id"]
        return set(last.values())

    @callback
    def async_undo(self, key: str, entry_id: str) -> bool:
        """Einen Eintrag zurücknehmen, ein Fehltipp oder falsch erkanntes Giessen. Danach gilt der ganze Stand davor, auch was schon gemeldet war."""
        if (entry := self.log.get(key, entry_id)) is None or entry_id not in self.undoable(key):
            return False
        state, before = self.states.of(key), entry["data"].get("before") or {}
        starts, told = before.get("next") or {}, before.get("told") or {}
        for field in ("watered", "fertilized"):
            if field in before:
                state[field] = before[field] if parse(before[field]) else None
        state["tasks"] = {**state["tasks"], **{task_id: TASK({"last": last, "next": starts.get(task_id), **(told.get(task_id) or {})}) for task_id, last in (before.get("tasks") or {}).items() if task_id in state["tasks"] and parse(last)}}
        if cure := {"watered": "moisture_low", "fertilized": "conductivity_low"}.get(entry["kind"]):
            # Ein nachgetragener Eintrag hat das laufende Problem nie berührt
            if cure in state["conditions"] and not entry["data"].get("earlier"):
                state["conditions"] = {**state["conditions"], cure: {**state["conditions"][cure], "acked": before.get("acked")}}
        # Ein seither neu gewähltes "Später erinnern" geht vor
        if state["snoozed"] is None and (until := parse(before.get("snoozed"))) and until > dt_util.utcnow():
            state["snoozed"] = before["snoozed"]
        self.log.async_drop(key, entry_id)
        self.states.async_save()
        self.async_evaluate(key)
        return True
