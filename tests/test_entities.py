"""Geräte und Entitäten: feste Entity-IDs, Umbenennen, Entfernen, Grenzwerte."""

from __future__ import annotations

import asyncio

import pytest
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.helpers.storage import Store

from custom_components.open_plantbook_panel.const import DOMAIN

from .common import Garden


@pytest.mark.parametrize("language", ["de", "en", "fr"])
async def test_entity_ids_do_not_depend_on_the_language(garden: Garden, language: str) -> None:
    await garden.hass.config.async_update(language=language)
    await garden.restart()
    await garden.plant("Schöner Bogenhanf", sensors={"moisture": await garden.sense("moisture", 40)})
    ours = {item.entity_id for item in er.async_entries_for_config_entry(er.async_get(garden.hass), garden.entry.entry_id)}
    assert ours == {
        *(f"sensor.plant_schoner_bogenhanf_{name}" for name in ("status", "reason", "last_watered", "last_fertilized", "next_care", "card")),
        *(f"binary_sensor.plant_schoner_bogenhanf_{name}" for name in ("problem", "care_due")),
        *(f"button.plant_schoner_bogenhanf_{name}" for name in ("watered", "fertilized")),
        *(f"number.plant_schoner_bogenhanf_moisture_{name}" for name in ("min", "max")),
        "sensor.plants_with_problem", "sensor.plants_care_due", "sensor.plants_without_data", "todo.plant_care",
    }
    assert not [entity_id for entity_id in garden.hass.states.async_entity_ids() if entity_id.startswith("plant.")]


async def test_same_name_twice(garden: Garden) -> None:
    await garden.plant("Efeu")
    await garden.plant("Efeu")
    assert garden.state("sensor.plant_efeu_status") == garden.state("sensor.plant_efeu_2_status") == "ok"


async def test_limits_as_entities(garden: Garden) -> None:
    key = await garden.plant(sensors={"moisture": await garden.sense("moisture", 25)}, limits={"moisture": [20, 60]})
    call = garden.hass.services.async_call
    await call("number", "set_value", {"entity_id": "number.plant_monstera_moisture_min", "value": 30}, blocking=True)
    await garden.hass.async_block_till_done()
    assert garden.manager.settings.plants[key]["limits"]["moisture"] == [30, 60]
    assert garden.state("sensor.plant_monstera_status") == "problem"
    with pytest.raises(ServiceValidationError) as err:
        await call("number", "set_value", {"entity_id": "number.plant_monstera_moisture_min", "value": 60}, blocking=True)
    assert err.value.translation_key == "limits_crossed" and garden.manager.settings.plants[key]["limits"]["moisture"] == [30, 60]


async def test_a_scene_sets_both_limits_at_once(garden: Garden, monkeypatch: pytest.MonkeyPatch) -> None:
    from homeassistant.setup import async_setup_component

    key = await garden.plant(sensors={"moisture": await garden.sense("moisture", 40)}, limits={"moisture": [20, 60]})
    entities = {"number.plant_monstera_moisture_min": "30", "number.plant_monstera_moisture_max": "70"}
    assert await async_setup_component(garden.hass, "scene", {"scene": [{"name": "Sommer", "entities": entities}]})
    await garden.hass.async_block_till_done()
    write = Store._async_write_data

    async def slow(store: Store, data: dict) -> None:
        await asyncio.sleep(0)  # wie auf einer echten Platte: der zweite Aufruf kommt, bevor der erste geschrieben hat
        await write(store, data)

    monkeypatch.setattr(Store, "_async_write_data", slow)
    await garden.hass.services.async_call("scene", "turn_on", {"entity_id": "scene.sommer"}, blocking=True)
    assert garden.manager.settings.plants[key]["limits"]["moisture"] == [30, 70]


async def test_entities_come_and_go_with_the_sensors(garden: Garden) -> None:
    moisture = await garden.sense("moisture", 40)
    key = await garden.plant(sensors={"moisture": moisture})
    registry = er.async_get(garden.hass)
    await garden.change(key, sensors={"temperature": await garden.sense("temperature", 20)})
    assert registry.async_get("number.plant_monstera_moisture_min") is None
    assert garden.state("number.plant_monstera_temperature_min") == "15"
    await garden.change(key, sensors={"moisture": moisture})
    assert garden.state("number.plant_monstera_moisture_min") == "20"


async def test_removing_a_plant_removes_everything_of_it(garden: Garden) -> None:
    key = await garden.plant()
    other = await garden.plant("Efeu")
    device = garden.manager.device(key)
    await garden.manager.async_remove_plant(key)
    await garden.hass.async_block_till_done()
    assert dr.async_get(garden.hass).async_get(device.id) is None
    assert garden.state("sensor.plant_monstera_status") is None and garden.state("sensor.plant_efeu_status") == "ok"
    assert key not in garden.manager.states.plants and set(garden.manager.settings.plants) == {other}


async def test_removing_the_device_removes_the_plant(garden: Garden, hass_ws_client) -> None:
    from homeassistant.setup import async_setup_component

    key = await garden.plant()
    assert await async_setup_component(garden.hass, "config", {})
    client = await hass_ws_client(garden.hass)
    house = dr.async_get(garden.hass).async_get_device_by_identifier((DOMAIN, "house"), garden.entry.entry_id)
    for device, success in ((house, False), (garden.manager.device(key), True)):
        answer = await client.remove_device(device.id)
        assert answer["success"] is success
    await garden.hass.async_block_till_done()
    assert garden.manager.settings.plants == {}


async def test_renaming_the_device_renames_the_plant(garden: Garden) -> None:
    key = await garden.plant()
    registry = dr.async_get(garden.hass)
    registry.async_update_device(garden.manager.device(key).id, name_by_user="Fensterblatt")
    await garden.hass.async_block_till_done()
    assert garden.manager.settings.plants[key]["name"] == "Fensterblatt"
    device = garden.manager.device(key)
    assert device.name == "Fensterblatt" and device.name_by_user is None
    # Die Entity-ID bleibt, sonst brächen Automationen
    assert garden.state("sensor.plant_monstera_status") == "ok"


async def test_area(garden: Garden) -> None:
    key = await garden.plant()
    area = ar.async_get(garden.hass).async_create("Büro")
    garden.manager.async_set_area(key, area.id)
    await garden.hass.async_block_till_done()
    assert garden.manager.view(key)["area"] == "Büro"


async def test_card_data_is_never_recorded(garden: Garden) -> None:
    await garden.plant()
    state = garden.hass.states.get("sensor.plant_monstera_card")
    assert state.attributes["plant"]["name"] == "Monstera"
    assert not {"options", "own", "recipients", "groups"} & set(state.attributes["plant"])
    assert "*" in state.state_info["unrecorded_attributes"]


async def test_only_one_entry(garden: Garden) -> None:
    result = await garden.hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "abort" and result["reason"] == "single_instance_allowed"


async def test_removing_the_integration_removes_its_files(garden: Garden, hass_storage) -> None:
    key = await garden.plant()
    garden.manager.tracker.async_done(key, "water")
    await garden.restart()
    assert [name for name in hass_storage if name.startswith(DOMAIN)]
    await garden.hass.config_entries.async_remove(garden.entry.entry_id)
    await garden.wait(minutes=5)
    assert not [name for name in hass_storage if name.startswith(DOMAIN)]
