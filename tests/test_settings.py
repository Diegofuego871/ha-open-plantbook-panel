"""Speichern: Prüfung, Konflikte, beschädigte Einträge."""

from __future__ import annotations

import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant

from custom_components.open_plantbook_panel.settings import GROUP, HOUSE, PLANT, Conflict, Settings, Unknown

from .common import Garden


@pytest.mark.parametrize("bad", [
    {"limits": {"moisture": [60, 20]}}, {"limits": {"moisture": [0, 101]}}, {"limits": {"moisture": [float("nan"), 5]}}, {"limits": {"moisture": [True, 5]}}, {"limits": {"x": [1, 2]}},
    {"sensors": {"moisture": "light.lampe"}}, {"sensors": {"moisture": ["sensor.x"]}}, {"picture": {"url": "http://example.com/a.jpg"}}, {"picture": {"url": "javascript:alert(1)"}},
    {"picture": {"url": "data:image/svg+xml,x"}}, {"picture": {"url": "https://x/\"onerror=1"}}, {"picture": {"file": "../../secrets"}}, {"show": {"color": "red"}}, {"name": "  "},
    {"own": {"recipients": {"list": ["light.turn_on"]}}}, {"tasks": [{"kind": "water", "every": 0}]}, {"unbekannt": 1},
])
def test_invalid_input_is_refused(bad: dict) -> None:
    with pytest.raises(vol.Invalid):
        PLANT({"name": "Monstera", **bad})


def test_defaults_are_never_shared() -> None:
    first, second = PLANT({"name": "a"}), PLANT({"name": "b"})
    first["show"]["hide"].append("moisture")
    first["picture"]["pos"][0] = 1
    assert "moisture" not in second["show"]["hide"] and second["picture"]["pos"] == [50, 50]
    one, two = HOUSE({}), HOUSE({})
    one["defaults"]["rules"]["moisture"]["low"] = False
    one["times"]["at"].append("12:00")
    assert two["defaults"]["rules"]["moisture"]["low"] is True and len(HOUSE({})["times"]["at"]) == 2


async def test_limits_come_from_the_species(garden: Garden) -> None:
    key = await garden.plant(species={"pid": "x", "latin": "X", "limits": {"moisture": [12, 50]}}, sensors={"moisture": "sensor.a", "humidity": "sensor.b"})
    assert garden.manager.settings.plants[key]["limits"] == {"moisture": [12, 50], "humidity": [40, 80]}


async def test_changed_elsewhere(garden: Garden) -> None:
    key = await garden.plant()
    settings = garden.manager.settings
    base = settings.plants[key]
    await settings.async_save_plant(key, PLANT({**base, "name": "Neu"}), base)
    with pytest.raises(Conflict):
        await settings.async_save_plant(key, PLANT({**base, "name": "Anders"}), base)
    with pytest.raises(Unknown):
        await settings.async_save_plant("0" * 32, PLANT({"name": "x"}))


async def test_deleting_a_group_removes_it_everywhere(garden: Garden) -> None:
    settings = garden.manager.settings
    group = GROUP({"name": "Haushalt", "phones": ["notify.mobile_app_a"]})
    target = f"group:{group['id']}"
    await settings.async_save_group(group)
    key = await garden.plant(own={"recipients": {"list": [target, "notify.mobile_app_b"]}})
    house = HOUSE({"defaults": {"recipients": {"list": [target]}}})
    await settings.async_save_house(house, settings.house)
    await settings.async_delete_group(group["id"])
    assert settings.groups == [] and settings.house["defaults"]["recipients"]["list"] == []
    assert settings.plants[key]["own"]["recipients"]["list"] == ["notify.mobile_app_b"]


async def test_plants_from_the_time_of_the_ring_stay(hass: HomeAssistant, hass_storage) -> None:
    """Den Ring gibt es nicht mehr. Seine Einstellung steht noch in gespeicherten Pflanzen und darf sie nicht als beschädigt gelten lassen."""
    key = "a" * 32
    hass_storage["open_plantbook_panel.settings"] = {"version": 1, "data": {"plants": {key: {"name": "Monstera", "show": {"layout": "compact", "ring": "moisture"}}}}}
    settings = Settings(hass)
    await settings.async_load()
    assert settings.plants[key]["show"]["layout"] == "compact" and "ring" not in settings.plants[key]["show"]


async def test_one_damaged_entry_does_not_take_the_rest_along(hass: HomeAssistant, hass_storage) -> None:
    good, bad = "a" * 32, "b" * 32
    hass_storage["open_plantbook_panel.settings"] = {"version": 1, "data": {
        "plants": {good: {"name": "Monstera"}, bad: {"name": ""}, "kein schlüssel": {"name": "x"}}, "slugs": {good: "monstera"}, "order": [bad, good, 7],
        "groups": [{"name": "ohne Telefone", "phones": []}], "house": {"times": {"at": ["25:00"]}},
    }}
    settings = Settings(hass)
    await settings.async_load()
    assert list(settings.plants) == [good] and settings.slugs == {good: "monstera"} and settings.groups == []
    assert settings.house == HOUSE({})
