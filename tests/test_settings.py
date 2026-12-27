"""Speichern: Prüfung, Konflikte, beschädigte Einträge."""

from __future__ import annotations

import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant

from custom_components.open_plantbook_panel.settings import DESIGN, GROUP, HOUSE, PLANT, Conflict, Settings, Unknown

from .common import Garden


@pytest.mark.parametrize("bad", [
    {"limits": {"moisture": [60, 20]}}, {"limits": {"moisture": [0, 101]}}, {"limits": {"moisture": [float("nan"), 5]}}, {"limits": {"moisture": [True, 5]}}, {"limits": {"x": [1, 2]}},
    {"sensors": {"moisture": "light.lampe"}}, {"sensors": {"moisture": ["sensor.x"]}}, {"picture": {"url": "http://example.com/a.jpg"}}, {"picture": {"url": "javascript:alert(1)"}},
    {"picture": {"url": "data:image/svg+xml,x"}}, {"picture": {"url": "https://x/\"onerror=1"}}, {"picture": {"file": "../../secrets"}}, {"picture": {"zoom": 0.5}}, {"picture": {"zoom": 6}}, {"picture": {"zoom": float("nan")}}, {"show": {"color": "red"}}, {"name": "  "},
    {"own": {"recipients": {"list": ["light.turn_on"]}}}, {"tasks": [{"kind": "water", "every": 0}]}, {"unbekannt": 1},
])
def test_invalid_input_is_refused(bad: dict) -> None:
    with pytest.raises(vol.Invalid):
        PLANT({"name": "Monstera", **bad})


def test_defaults_are_never_shared() -> None:
    first, second = PLANT({"name": "a"}), PLANT({"name": "b"})
    first["show"]["extra"].append("light.x")
    first["picture"]["pos"][0] = 1
    assert second["show"]["extra"] == [] and second["picture"]["pos"] == [50, 50] and second["picture"]["zoom"] == 1
    one, two = HOUSE({}), HOUSE({})
    one["defaults"]["rules"]["moisture"]["low"] = False
    one["times"]["at"].append("12:00")
    one["defaults"]["show"]["hide"].append("moisture")
    assert "moisture" not in two["defaults"]["show"]["hide"]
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


async def test_a_card_follows_the_standard_design_or_has_its_own(garden: Garden) -> None:
    settings, manager = garden.manager.settings, garden.manager
    follows = await garden.plant(show={"color": "#112233", "extra": ["light.lampe"]})
    own = await garden.plant("Eigen", own={"show": {"layout": "compact", "units": False}, "repeat": {"on": False}})
    await settings.async_save_house(HOUSE({"defaults": {"show": {"ring": "temperature", "ring_style": "arc", "bars": 1}}}), settings.house)
    shown = manager.view(follows)["show"]
    assert shown == {**DESIGN({"ring": "temperature", "ring_style": "arc", "bars": 1}), "color": "#112233", "extra": ["light.lampe"]}
    assert manager.view(own)["show"]["ring"] == "moisture" and manager.view(own)["show"]["ring_style"] == "level" and manager.view(own)["show"]["layout"] == "compact"

    # Auf alle anwenden: nur das Design fällt weg, sonst nichts Eigenes
    await settings.async_follow_design([follows, own])
    assert manager.view(own)["show"]["ring"] == "temperature" and list(settings.plants[own]["own"]) == ["repeat"]
    with pytest.raises(Unknown):
        await settings.async_follow_design(["0" * 32])


async def test_after_the_update_every_card_looks_as_before(hass: HomeAssistant, hass_storage) -> None:
    keys = [letter * 32 for letter in "abcd"]
    shows = [{"color": "#111111"}, {"layout": "compact", "color": "#222222"}, {"layout": "compact", "extra": ["light.lampe"]}, {"layout": "kaputt"}]
    hass_storage["open_plantbook_panel.settings"] = {"version": 1, "data": {
        "plants": {key: {"name": key[0], "show": show, "own": {"repeat": {"on": False}}} for key, show in zip(keys, shows, strict=True)}, "house": {"times": {"at": ["08:00"]}, "defaults": {"repeat": {"times": 5}}},
    }}
    settings = Settings(hass)
    await settings.async_load()
    assert list(settings.plants) == keys[:3], "Beschädigtes fällt weg wie bisher"
    assert settings.house["defaults"]["show"] == DESIGN({"layout": "compact"}), "das häufigste"
    assert settings.house["times"]["at"] == ["08:00"] and settings.house["defaults"]["repeat"]["times"] == 5
    assert [settings.effective(plant, "show")["layout"] for plant in settings.plants.values()] == ["full", "compact", "compact"]
    assert [sorted(plant["own"]) for plant in settings.plants.values()] == [["repeat", "show"], ["repeat"], ["repeat"]]
    assert settings.plants[keys[0]]["show"] == {"color": "#111111", "extra": []} and settings.plants[keys[2]]["show"]["extra"] == ["light.lampe"]


async def test_only_the_original_threshold_becomes_automatic(hass: HomeAssistant, hass_storage) -> None:
    """Bis Fassung 2 gab es nur einen festen Wert. Wer ihn verstellt hat, behält ihn."""
    keys = [letter * 32 for letter in "abc"]
    plants = [{"name": "Neu"}, {"name": "Ab Werk", "detect_points": 10}, {"name": "Eigen", "detect_points": 7}]
    hass_storage["open_plantbook_panel.settings"] = {"version": 2, "data": {"plants": dict(zip(keys, plants, strict=True))}}
    settings = Settings(hass)
    await settings.async_load()
    assert [(plant["detect_auto"], plant["detect_points"]) for plant in settings.plants.values()] == [(True, 10), (True, 10), (False, 7)]


async def test_what_was_chosen_before_stays_with_the_winter_break(hass: HomeAssistant, hass_storage) -> None:
    """Fassung 4 bringt nur die Winterpause: Die Erkennung darf dabei nicht nochmals auf automatisch springen."""
    key = "a" * 32
    hass_storage["open_plantbook_panel.settings"] = {"version": 3, "data": {
        "plants": {key: {"name": "Eigen", "detect_points": 10, "detect_auto": False, "tasks": [{"id": "b" * 32, "kind": "feed", "every": 30}]}},
    }}
    settings = Settings(hass)
    await settings.async_load()
    assert settings.plants[key]["detect_auto"] is False and settings.plants[key]["tasks"][0]["pause"] is False
