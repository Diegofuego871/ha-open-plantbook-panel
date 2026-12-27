"""Registrierung des Panels und Auslieferung seiner Dateien."""

from __future__ import annotations

from datetime import timedelta
import json
from pathlib import Path
import re
import shutil
import subprocess
from unittest.mock import Mock

from aiohttp import web
import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, DATA_PANELS
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_time_changed
from yarl import URL

from custom_components.open_plantbook_panel import panel as panel_module
from custom_components.open_plantbook_panel.const import LOG_MAX, METRICS, PANEL_ELEMENT, PANEL_ENTRY_FILE, PANEL_STATIC_URL_PATH, PANEL_URL_PATH, PANEL_VERSION, TASK_KINDS
from custom_components.open_plantbook_panel.content import PIECES
from custom_components.open_plantbook_panel.panel import PanelFilesView, _panel_files
from custom_components.open_plantbook_panel.settings import SHOW
from custom_components.open_plantbook_panel.texts import TEXTS
from custom_components.open_plantbook_panel.tracker import REASONS

from .common import Garden

PANEL = Path(__file__).resolve().parents[1] / "custom_components" / "open_plantbook_panel" / "panel"


async def test_register_unload_and_reload(hass: HomeAssistant, garden) -> None:
    panel = hass.data[DATA_PANELS][PANEL_URL_PATH]
    custom = panel.config["_panel_custom"]
    card = f"{PANEL_STATIC_URL_PATH}/card.js?v={PANEL_VERSION}"
    # Jeder darf hinein; was er dort darf, prüft test_security.py
    assert panel.require_admin is False
    assert custom["name"] == PANEL_ELEMENT and custom["embed_iframe"] is True
    assert custom["module_url"] == f"{PANEL_STATIC_URL_PATH}/entry.js?v={PANEL_VERSION}"

    # Die Karte lädt Home Assistant in seiner Oberfläche für jeden Benutzer
    assert hass.data[DATA_EXTRA_MODULE_URL] == {card}

    assert await hass.config_entries.async_unload(garden.entry.entry_id)
    assert PANEL_URL_PATH not in hass.data[DATA_PANELS] and not hass.data[DATA_EXTRA_MODULE_URL]
    assert await hass.config_entries.async_setup(garden.entry.entry_id)
    assert PANEL_URL_PATH in hass.data[DATA_PANELS] and hass.data[DATA_EXTRA_MODULE_URL] == {card}


async def test_files_after_a_failed_start(hass: HomeAssistant, freezer, hass_client_no_auth, monkeypatch: pytest.MonkeyPatch) -> None:
    """Scheitert die Dateisuche beim ersten Mal, liefert das Neuladen die Dateien trotzdem."""
    garden = Garden(hass, freezer)
    with monkeypatch.context() as broken:
        broken.setattr(panel_module, "_panel_files", Mock(side_effect=OSError))
        await garden.start()
    assert garden.entry.state is ConfigEntryState.SETUP_ERROR
    assert await hass.config_entries.async_reload(garden.entry.entry_id)
    response = await (await hass_client_no_auth()).get(f"{PANEL_STATIC_URL_PATH}/{PANEL_ENTRY_FILE}")
    assert response.status == 200


async def test_unreadable_panel_files_are_tried_again(hass: HomeAssistant, freezer, hass_client_no_auth, monkeypatch: pytest.MonkeyPatch) -> None:
    """Path.glob() verschluckt einen Lesefehler und findet nichts. Das Panel blieb dann bis zum nächsten Neustart leer."""
    garden = Garden(hass, freezer)
    with monkeypatch.context() as broken:
        broken.setattr("os.scandir", Mock(side_effect=OSError(5, "I/O")))
        assert not panel_module._panel_files()
    with monkeypatch.context() as broken:
        broken.setattr(panel_module, "_panel_files", dict)
        await garden.start()
    assert garden.entry.state is ConfigEntryState.SETUP_RETRY and not hass.states.async_entity_ids("sensor")
    # Home Assistant versucht es von selbst wieder
    freezer.tick(timedelta(minutes=1))
    async_fire_time_changed(hass)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert garden.entry.state is ConfigEntryState.LOADED
    response = await (await hass_client_no_auth()).get(f"{PANEL_STATIC_URL_PATH}/{PANEL_ENTRY_FILE}")
    assert response.status == 200


async def test_files_without_login(hass: HomeAssistant, garden, hass_client_no_auth) -> None:
    client = await hass_client_no_auth()
    for file in PANEL.glob("*.js"):
        response = await client.get(f"{PANEL_STATIC_URL_PATH}/{file.name}")
        assert response.status == 200, file.name
        assert response.headers["Cache-Control"] == "no-cache"
        assert "javascript" in response.headers["Content-Type"]


@pytest.mark.parametrize("name", ["missing.js", "const.py", "..%2Fconst.py", "%2e%2e%2fmanifest.json"])
async def test_no_other_files(hass: HomeAssistant, garden, hass_client_no_auth, name: str) -> None:
    client = await hass_client_no_auth()
    # encoded=True: sonst schickte der Test-Client den Pfad schon bereinigt
    response = await client.get(URL(f"{PANEL_STATIC_URL_PATH}/{name}", encoded=True))
    # 400: der Sicherheitsfilter von Home Assistant weist ".." ab, bevor die View ihn sieht
    assert response.status == (400 if "%2F" in name.upper() else 404)
    text = await response.text()
    assert "DOMAIN" not in text and "open_plantbook_panel" not in text


async def test_view_itself_rejects_other_paths(hass: HomeAssistant) -> None:
    """Auch ohne den Filter von Home Assistant: die View kennt nur ihre Liste."""
    view = PanelFilesView(await hass.async_add_executor_job(_panel_files))
    for name in ("../const.py", "../manifest.json", "/etc/passwd", ""):
        with pytest.raises(web.HTTPNotFound):
            await view.get(None, name)


def test_preload_list_is_complete() -> None:
    """Jedes Modul ausser den zwei Dateien des Einstiegs und den drei der Dashboard-Karte steht in MODULES."""
    listed = re.search(r"MODULES = \[(.*?)\]", (PANEL / "frame.js").read_text(encoding="utf-8"), re.S)
    assert listed
    assert set(re.findall(r'"([\w-]+)"', listed[1])) == {f.stem for f in PANEL.glob("*.js")} - {"entry", "frame", "card", "card-editor", "window"}


def test_modules_start_after_what_they_import() -> None:
    """startTo() startet die Module in dieser Reihenfolge, sonst bliebe das Panel in Safari manchmal leer. Was erst später geladen wird, steht nicht am Zeilenanfang."""
    listed = re.search(r"MODULES = \[(.*?)\]", (PANEL / "frame.js").read_text(encoding="utf-8"), re.S)
    assert listed
    names = re.findall(r'"([\w-]+)"', listed[1])
    for at, name in enumerate(names):
        text = (PANEL / f"{name}.js").read_text(encoding="utf-8")
        needs = set()
        for start in re.findall(r"^const [\[{].*? = await (?:import|Promise\.all)\(.*?;$", text, re.M | re.S):
            needs |= set(re.findall(r"\./([\w-]+)\.js", start)) | set(re.findall(r'"([\w-]+)"', start))
        assert needs <= set(names[:at]), name
    for name in ("entry", "card", "card-editor", "window"):
        text = (PANEL / f"{name}.js").read_text(encoding="utf-8")
        assert "startTo(" in text and "Promise.all(" not in text, name


def test_every_window_has_the_same_size() -> None:
    """Klein ist nur die kurze Rückfrage in ui.js (Wunsch des Nutzers: alle Fenster gleich gross)."""
    assert [f.name for f in sorted(PANEL.glob("*.js")) if "small: true" in f.read_text(encoding="utf-8")] == ["ui.js"]


def test_every_theme_variable_is_used() -> None:
    """Was frame.js von Home Assistant ins Dokument des Panels überträgt, kommt dort auch vor."""
    listed = re.search(r"THEME_VARS = \[(.*?)\]", (PANEL / "frame.js").read_text(encoding="utf-8"), re.S)
    assert listed
    used = {name for file in PANEL.glob("*.js") for name in re.findall(r"var\((--[\w-]+)", file.read_text(encoding="utf-8"))}
    assert not set(re.findall(r'"(--[\w-]+)"', listed[1])) - used


def _js(name: str) -> str:
    return (PANEL / f"{name}.js").read_text(encoding="utf-8")


def _node(code: str) -> object:
    """Module des Panels in Node auswerten; ohne Node entfällt der Test (in GitHub Actions ist es vorhanden)."""
    if (node := shutil.which("node")) is None:
        pytest.skip("node fehlt")
    return json.loads(subprocess.run([node, "--input-type=module", "-e", code], capture_output=True, text=True, check=True, timeout=30).stdout)


def test_panel_and_server_share_the_same_facts() -> None:
    """Messwerte, Grenzwerte ab Werk, Anzeige einer neuen Pflanze und Aufgaben stehen im Panel und im Server: sie dürfen nicht auseinanderlaufen."""
    url = (PANEL / "metrics.js").as_uri()
    found = _node(f'const m = await import("{url}"); console.log(JSON.stringify([m.METRICS, m.SHOW, Object.keys(m.TASKS)]))')
    metrics, show, tasks = found
    assert list(metrics) == list(METRICS)
    for name, metric in METRICS.items():
        assert (metrics[name]["unit"], metrics[name]["low"], metrics[name]["high"], metrics[name]["def"]) == (metric.unit, metric.low, metric.high, list(metric.default)), name
    assert SHOW(show) == show == {**SHOW({}), "color": show["color"]}
    assert set(tasks) == set(TASK_KINDS)


def test_every_text_exists_in_both_languages_and_is_used() -> None:
    strings = _node(f'const m = await import("{(PANEL / "strings.js").as_uri()}"); console.log(JSON.stringify(m.STRINGS))')
    german, english = strings["de"], strings["en"]
    assert german.keys() == english.keys()
    for key in german:
        holes = [set(re.findall(r"\{\w+\}", json.dumps(texts[key]))) for texts in (german, english)]
        assert holes[0] == holes[1], key
    text = json.dumps(german, ensure_ascii=False)
    assert not re.search(r"[ß„“«»]", text)
    code = "\n".join(_js(file.stem) for file in PANEL.glob("*.js") if file.stem != "strings")
    used = set(re.findall(r"""["'`]([A-Za-z]\w*)["'`]""", code)) | {f"{metric}_{side}" for metric in METRICS for side in ("low", "high")}
    # Zusammengesetzte Schlüssel: t(`log_${...}`) und ähnliche
    starts = tuple(set(re.findall(r"`(\w+_)\$\{", code)))
    assert not [key for key in german if key not in used and not key.startswith(starts) and not re.fullmatch(r"(soil|room)Text", key)]
    asked = set(re.findall(r"""\bt\((?:[^()"'`]*\? )?["'](\w+)["']""", code)) | set(re.findall(r"""\bt\([^()"'`]*\? ["']\w+["'] : ["'](\w+)["']""", code))
    assert not asked - set(german)
    assert {f"m_{metric}" for metric in METRICS} | {f"task_{kind}" for kind in TASK_KINDS} | set(REASONS) <= set(german)
    codes = set(re.findall(r'send_error\(msg\["id"\], "(\w+)"', (PANEL.parent / "websocket_api.py").read_text(encoding="utf-8")))
    codes |= set(re.findall(r'"error": "(\w+)"', (PANEL.parent / "pictures.py").read_text(encoding="utf-8")))
    assert {f"err_{code}" for code in codes} <= set(german)


def test_the_log_names_its_limit() -> None:
    """Das Panel sagt, wie lange Einträge bleiben. Nach LOG_MAX Einträgen gehen die ältesten schon früher."""
    strings = _node(f'const m = await import("{(PANEL / "strings.js").as_uri()}"); console.log(JSON.stringify(m.STRINGS))')
    assert all(str(LOG_MAX) in texts["logKept"] for texts in strings.values())


def test_messages_and_panel_use_the_same_words() -> None:
    """Was im Panel "Zu nass" heisst, heisst auch in der Mitteilung so. Und beide kennen dieselben Bausteine."""
    strings = _node(f'const m = await import("{(PANEL / "strings.js").as_uri()}"); console.log(JSON.stringify(m.STRINGS))')
    assert TEXTS["de"].keys() == TEXTS["en"].keys()
    for language, texts in TEXTS.items():
        # "title" und "bundle" heissen zwar gleich, sind aber etwas anderes
        both = texts.keys() & strings[language].keys() - {"title", "bundle", "test"}
        assert {key: texts[key] for key in both} == {key: strings[language][key] for key in both}
        assert {*REASONS, *(f"m_{metric}" for metric in METRICS), *(f"task_{kind}" for kind in TASK_KINDS)} <= texts.keys()
        for key in texts:
            assert set(re.findall(r"\{\w+\}", texts[key])) == set(re.findall(r"\{\w+\}", TEXTS["de"][key])), key
    listed = re.search(r"PIECES = \[(.*?)\]", _js("text"))
    assert re.findall(r'"(\w+)"', listed[1]) == list(PIECES) and {f"piece_{piece}" for piece in PIECES} <= strings["de"].keys()
