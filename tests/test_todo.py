"""Aufgabenliste: was fällig ist, steht darauf; abhaken heisst erledigt."""

from __future__ import annotations

from datetime import timedelta

import pytest
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import ServiceValidationError

from .common import Garden

LIST = "todo.plant_care"


async def items(hass: HomeAssistant) -> dict[str, dict]:
    answer = await hass.services.async_call("todo", "get_items", {"entity_id": LIST}, blocking=True, return_response=True)
    return {item["summary"]: item for item in answer[LIST]["items"]}


async def tick(hass: HomeAssistant, uid: str, user: str | None = None) -> None:
    await hass.services.async_call("todo", "update_item", {"entity_id": LIST, "item": uid, "status": "completed"}, blocking=True, context=Context(user_id=user))
    await hass.async_block_till_done()


async def test_ticking_off_waters_the_plant(garden: Garden, hass_admin_user) -> None:
    hass = garden.hass
    assert garden.state(LIST) == "0"
    sensor = await garden.sense("moisture", 12)
    key = await garden.plant("Monstera", sensors={"moisture": sensor}, limits={"moisture": [20, 60]}, tasks=[{"kind": "water", "every": 1}, {"kind": "own", "every": 1, "name": "Drehen"}])
    await garden.wait(days=1, step=timedelta(minutes=30), alive=(sensor,))
    # Trocken und nach Zeitplan fällig ist dieselbe Arbeit: ein Eintrag
    found = await items(hass)
    assert set(found) == {"Monstera: Watering", "Monstera: Drehen"} and garden.state(LIST) == "2"
    await tick(hass, found["Monstera: Drehen"]["uid"])
    await tick(hass, found["Monstera: Watering"]["uid"], hass_admin_user.id)
    assert garden.state(LIST) == "0" and garden.manager.states.of(key)["watered"]
    entry = garden.manager.log.entries(key)[-1]
    assert (entry["kind"], entry["data"]["how"], entry["user"]) == ("watered", "todo", hass_admin_user.id)


async def test_what_is_done_cannot_be_done_again(garden: Garden) -> None:
    await garden.plant("Kaktus", tasks=[{"kind": "feed", "every": 1}])
    await garden.wait(days=1, step=timedelta(minutes=30))
    entity = garden.hass.data["entity_components"]["todo"].get_entity(LIST)
    (item,) = entity.todo_items
    await tick(garden.hass, item.uid)
    with pytest.raises(ServiceValidationError):
        await entity.async_update_todo_item(item)


async def test_a_lost_sensor_is_no_task(garden: Garden) -> None:
    sensor = await garden.sense("moisture", 12)
    await garden.plant(sensors={"moisture": sensor}, limits={"moisture": [20, 60]})
    assert garden.state(LIST) == "1"
    garden.hass.states.async_set(sensor, "unavailable")
    await garden.wait(minutes=12)
    assert garden.state(LIST) == "0"


async def test_watered_in_the_panel_and_ticked_off_counts_once(garden: Garden) -> None:
    """Die zweite Aufgabe zum Giessen steht noch auf der Liste, wenn im Panel nur die erste abgehakt wurde: sie zählt. Danach ist nichts mehr zu tun."""
    first, second = [{"id": letter * 32, "kind": "water", "every": 1} for letter in "ab"]
    key = await garden.plant("Kaktus", tasks=[first, second])
    await garden.wait(days=1, step=timedelta(minutes=30))
    garden.manager.tracker.async_done(key, "water", task_id=first["id"])
    await garden.hass.async_block_till_done()
    (item,) = (await items(garden.hass)).values()
    await tick(garden.hass, item["uid"])
    assert garden.state(LIST) == "0"
    watered = garden.log(key)
    # Alles erledigt: ein weiterer Tipp, von wo auch immer, ist derselbe
    for how in ("todo", "panel", "entity"):
        garden.manager.tracker.async_done(key, "water", how=how)
    assert garden.log(key) == watered == ["watered:panel", "watered:todo"]
