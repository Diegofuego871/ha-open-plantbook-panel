"""Befehle des Panels: Pflanzen, Reihenfolge, Pflege, Protokoll und gemeinsame Einstellungen."""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import MockConfigEntry

from custom_components.open_plantbook_panel.const import DOMAIN
from custom_components.open_plantbook_panel.settings import HOUSE, PLANT

from .common import Garden


async def test_add_change_and_remove(hass: HomeAssistant, garden: Garden, ask, hass_admin_user) -> None:
    room = ar.async_get(hass).async_create("Wohnzimmer")
    assert await ask("add_plant", plant={"name": "Monstera"}, area_id="fehlt") == "unknown_area"
    assert not garden.manager.settings.plants
    key = (await ask("add_plant", plant={"name": " Monstera "}, area_id=room.id))["id"]
    view = garden.manager.view(key)
    assert (view["name"], view["area"]) == ("Monstera", "Wohnzimmer")
    (entry,) = (await ask("log", plant_id=key))["entries"]
    assert (entry["kind"], entry["who"]) == ("added", hass_admin_user.name)

    base = garden.manager.settings.plants[key]
    assert await ask("save_plant", plant_id=key, plant={**base, "name": "Fensterblatt"}, base=base) is None
    # Ohne area_id bleibt der Bereich, mit None verschwindet er
    assert (garden.manager.view(key)["name"], garden.manager.view(key)["area"]) == ("Fensterblatt", "Wohnzimmer")
    assert await ask("save_plant", plant_id=key, plant=base, area_id=None) is None
    assert garden.manager.view(key)["area"] is None

    assert await ask("remove_plant", plant_id=key) is None
    assert not garden.manager.settings.plants and garden.manager.device(key) is None
    assert await ask("remove_plant", plant_id=key) == "unknown_plant"


async def test_two_panels_do_not_overwrite_each_other(garden: Garden, ask) -> None:
    key = await garden.plant()
    base = garden.manager.settings.plants[key]
    assert await ask("save_plant", plant_id=key, plant={**base, "name": "Eins"}, base=base) is None
    assert await ask("save_plant", plant_id=key, plant={**base, "name": "Zwei"}, base=base) == "conflict"
    assert garden.manager.settings.plants[key]["name"] == "Eins"
    house = HOUSE({})
    assert await ask("save_house", house={**house, "times": {**house["times"], "snooze": 5}}, base=house) is None
    assert await ask("save_house", house=house, base=house) == "conflict"
    assert garden.manager.settings.house["times"]["snooze"] == 5


@pytest.mark.parametrize("plant", [
    {"name": "  "}, {"name": "x", "sensors": {"moisture": "switch.x"}}, {"name": "x", "limits": {"moisture": [60, 20]}}, {"name": "x", "picture": {"from": "url", "url": "http://x/y.jpg"}},
    {"name": "x", "picture": {"from": "url", "url": "javascript:alert(1)"}}, {"name": "x", "picture": {"from": "own", "file": "../../secrets"}}, {"name": "x", "show": {"color": "red;}"}}, {"name": "x", "fremd": 1},
])
async def test_wrong_values_are_refused(garden: Garden, ask, plant: dict[str, Any]) -> None:
    assert await ask("add_plant", plant=plant) == "invalid_format"
    assert not garden.manager.settings.plants


async def test_order(garden: Garden, ask) -> None:
    first, second, third = [await garden.plant(name) for name in ("A", "B", "C")]
    assert await ask("save_order", plant_ids=[third, first]) is None
    order = [plant["id"] for plant in garden.manager.snapshot()["plants"]]
    assert order.index(third) < order.index(first) and set(order) == {first, second, third}
    assert await ask("save_order", plant_ids=["fehlt"]) == "unknown_plant"


async def test_order_of_areas(hass: HomeAssistant, garden: Garden, ask) -> None:
    kitchen, living = [ar.async_get(hass).async_create(name).id for name in ("Küche", "Wohnzimmer")]
    assert garden.manager.snapshot()["areas"] == []
    assert await ask("save_areas", area_ids=[living, "", kitchen]) is None
    await garden.restart()
    assert garden.manager.snapshot()["areas"] == [living, "", kitchen]
    assert await ask("save_areas", area_ids=["fehlt"]) == "unknown_area"


async def test_done_earlier_and_undo(garden: Garden, ask) -> None:
    key = await garden.plant()
    now = dt_util.utcnow()
    early = now - dt_util.dt.timedelta(days=2)
    assert (await ask("done", plant_id=key, kind="water", at=early.isoformat()))["entry_id"]
    assert dt_util.parse_datetime(garden.manager.view(key)["watered"]) == early
    made = await ask("done", plant_id=key, kind="water")
    assert now <= dt_util.parse_datetime(garden.manager.view(key)["watered"]) <= dt_util.parse_datetime(made["at"])
    first, second = (await ask("log", plant_id=key))["entries"]
    assert second["id"] == made["entry_id"] and ("undo" not in first, second["undo"]) == (True, True)
    assert await ask("done", plant_id=key, kind="water") == {"entry_id": None, "at": None}
    assert await ask("undo", plant_id=key, entry_id=first["id"]) == "cannot_undo"
    assert await ask("undo", plant_id=key, entry_id=second["id"]) is None
    assert dt_util.parse_datetime(garden.manager.view(key)["watered"]) == early
    for at in ((now + dt_util.dt.timedelta(days=1)).isoformat(), "2001-01-01T00:00:00Z", "gestern"):
        assert await ask("done", plant_id=key, kind="water", at=at) == "invalid_format"


async def test_groups(garden: Garden, ask) -> None:
    group = {"name": "Familie", "phones": ["notify.mobile_app_anna"]}
    ident = (await ask("save_group", group=group))["id"]
    key = await garden.plant(own={"recipients": {"list": [f"group:{ident}"]}})
    assert await ask("delete_group", group_id=ident) is None
    # Eine gelöschte Gruppe bleibt nirgends als Empfänger stehen
    assert garden.manager.settings.plants[key]["own"]["recipients"]["list"] == []
    assert await ask("delete_group", group_id=ident) == "unknown_group"
    assert await ask("save_group", group={"name": "x", "phones": ["notify.familie"]}) == "invalid_format"


async def test_choices_name_device_area_and_fit(hass: HomeAssistant, garden: Garden, ask) -> None:
    await garden.sense("moisture", 40)
    await garden.sense("temperature", 21)
    found = {item["id"]: item for item in (await ask("choices"))["sensors"]}
    assert found["sensor.topf_moisture"]["fits"] == ["moisture"] and "temperature" in found["sensor.topf_temperature"]["fits"]
    # Die eigenen Sensoren sind keine Quelle
    assert not [name for name in found if name.startswith("sensor.plant_")]


async def test_an_open_window_survives_a_reload(hass: HomeAssistant, garden: Garden, hass_ws_client) -> None:
    client = await hass_ws_client(hass)

    async def news() -> list[dict[str, Any]]:
        """Was seit dem letzten Mal kam: ein Ping überholt nichts."""
        await hass.async_block_till_done()
        await client.send_json_auto_id({"type": "ping"})
        found = []
        while (message := await client.receive_json())["type"] != "pong":
            found += [message["event"]] if message["type"] == "event" else []
        return found

    await client.send_json_auto_id({"type": f"{DOMAIN}/subscribe"})
    assert len(await news()) == 1
    # Neue Zugangsdaten: der Stand des Kontos ändert sich nur durch das Neuladen, auch ohne eine einzige Pflanze
    hass.config_entries.async_update_entry(garden.entry, data={"client_id": "x", "secret": "y"})
    assert await hass.config_entries.async_reload(garden.entry.entry_id)
    assert [data["book"]["account"] for data in await news()] == [True]
    await garden.plant("Danach")
    assert [plant["name"] for plant in (await news())[-1]["plants"]] == ["Danach"]
    # Abmelden wirkt auch beim neuen Verwalter
    await client.send_json_auto_id({"type": "unsubscribe_events", "subscription": 1})
    assert not await news()
    await garden.plant("Niemand schaut zu")
    assert not await news()
    await client.send_json_auto_id({"type": f"{DOMAIN}/subscribe"})
    assert len(await news()) == 1
    assert await hass.config_entries.async_remove(garden.entry.entry_id)
    assert not await news()


async def test_without_an_entry(hass: HomeAssistant, garden: Garden, ask) -> None:
    key = await garden.plant()
    assert await hass.config_entries.async_unload(garden.entry.entry_id)
    for command, values in (("subscribe", {}), ("log", {"plant_id": key}), ("choices", {}), ("save_plant", {"plant_id": key, "plant": PLANT({"name": "x"})})):
        assert await ask(command, **values) == "not_loaded"


async def test_choices_preview_and_test_message(hass: HomeAssistant, garden: Garden, ask, hass_admin_user) -> None:
    sent = []
    hass.services.async_register("notify", "mobile_app_anna", lambda call: sent.append(call.data))
    hass.services.async_register("notify", "group_all_mobile", lambda call: sent.append(call.data))
    MockConfigEntry(domain="mobile_app", data={"device_name": "Anna", "user_id": hass_admin_user.id}).add_to_hass(hass)
    assert (await ask("choices"))["notify"] == [
        {"id": "notify.group_all_mobile", "name": "Group all mobile", "phone": False, "owner": None, "owner_id": None},
        {"id": "notify.mobile_app_anna", "name": "Anna", "phone": True, "owner": hass_admin_user.name, "owner_id": hass_admin_user.id},
    ]
    room = ar.async_get(hass).async_create("Büro")
    sensor = await garden.sense("moisture", 33)
    # Der Entwurf zählt, nicht der gespeicherte Stand; ohne Problem ein Beispiel, das unter dem Grenzwert liegt
    draft = {"name": "Aloe", "sensors": {"moisture": sensor}, "limits": {"moisture": [20, 60]}, "own": {"recipients": {"list": ["notify.mobile_app_anna", "notify.weg"]}}}
    found = await ask("preview", plant=draft, area_id=room.id)
    assert found["title"] == "Aloe: Needs water" and found["message"] == "Soil moisture 14\u00a0%, target 20–60\u00a0%." and found["actions"] == ["Watered", "Remind me later"]
    assert found["pieces"]["area"] == "Büro" and found["pieces"]["watered"] is None
    assert (await ask("test_plant", plant=draft))["results"] == [{"name": "Weg", "result": "missing"}, {"name": "Anna", "result": "ok"}]
    assert (await ask("test_target", target="notify.mobile_app_anna"))["results"] == [{"name": "Anna", "result": "ok"}]
    # Ein Test ist nur ein Test: ohne Knöpfe, mit eigener Kennung, ohne Eintrag und ohne Wirkung auf spätere Meldungen
    assert len(sent) == 2 and not [data for data in sent if "actions" in data["data"] or data["data"]["tag"] != f"{DOMAIN}_test"]
    assert not garden.manager.settings.plants and not garden.manager.notifier.shown
    assert await ask("preview", plant=draft, plant_id="0" * 32) == "unknown_plant"
