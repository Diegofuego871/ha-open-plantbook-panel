"""Aufgabenliste fürs ganze Haus: was gerade zu tun ist. Abhaken heisst erledigt."""

from __future__ import annotations

from homeassistant.components.todo import TodoItem, TodoItemStatus, TodoListEntity, TodoListEntityFeature
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .entity import HouseEntity
from .state import parse
from .texts import text
from .tracker import CURES

PARALLEL_UPDATES = 0


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add: AddConfigEntryEntitiesCallback) -> None:
    async_add([CareList(entry.runtime_data, "plant_care", "plant_care")])


class CareList(HouseEntity, TodoListEntity):
    """Fällige Aufgaben und Pflanzen, die laut Sensor Wasser oder Dünger brauchen. Sensorausfälle gehören nicht hierher: sie lassen sich nicht abhaken."""

    domain = "todo"
    _attr_supported_features = TodoListEntityFeature.UPDATE_TODO_ITEM

    @property
    def todo_items(self) -> list[TodoItem]:
        found = []
        for key, plant in self.manager.settings.plants.items():
            problems = self.manager.tracker.problems(key)
            needs = [kind for kind, name in CURES.items() if name in problems]
            found += [TodoItem(f"{plant['name']}: {text(self.hass, f'task_{kind}')}", f"{key}:{kind}", TodoItemStatus.NEEDS_ACTION) for kind in needs]
            for task in self.manager.tracker.tasks(key):
                if task["due"] and task["kind"] not in needs:
                    name = task["name"] or text(self.hass, f"task_{task['kind']}")
                    found.append(TodoItem(f"{plant['name']}: {name}", f"{key}:{task['kind']}:{task['id']}", TodoItemStatus.NEEDS_ACTION, due=dt_util.as_local(parse(task["next"])).date()))
        return found

    async def async_update_todo_item(self, item: TodoItem) -> None:
        if not any(known.uid == item.uid for known in self.todo_items):
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="already_done")
        # Die Aktion liefert den Status als Text, nicht als Enum
        if item.status == TodoItemStatus.COMPLETED:
            key, kind, task_id = [*item.uid.split(":"), None][:3]
            # Giessen und Düngen gelten für die ganze Pflanze, nicht nur für diese Aufgabe
            user = self._context.user_id if self._context else None
            self.manager.tracker.async_done(key, kind, task_id=None if kind in CURES else task_id, how="todo", user=user)
