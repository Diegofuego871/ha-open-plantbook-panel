"""Alle Texte gibt es in beiden Sprachen, mit denselben Schlüsseln und Platzhaltern."""

from __future__ import annotations

import json
from pathlib import Path
import re

from custom_components.open_plantbook_panel.const import METRICS
from custom_components.open_plantbook_panel.sensor import SENSORS
from custom_components.open_plantbook_panel.texts import TEXTS
from custom_components.open_plantbook_panel.tracker import REASONS

INTEGRATION = Path(__file__).resolve().parents[1] / "custom_components" / "open_plantbook_panel"


def flat(data: dict, path: str = "") -> dict[str, str]:
    found: dict[str, str] = {}
    for key, value in data.items():
        found |= flat(value, f"{path}{key}.") if isinstance(value, dict) else {f"{path}{key}": value}
    return found


def load(name: str) -> dict:
    return json.loads((INTEGRATION / name).read_text(encoding="utf-8"))


def test_both_languages_are_complete() -> None:
    assert load("strings.json") == load("translations/en.json")
    english, german = flat(load("translations/en.json")), flat(load("translations/de.json"))
    assert english.keys() == german.keys()
    for key, text in english.items():
        assert text and german[key]
        assert set(re.findall(r"\{\w+\}", text)) == set(re.findall(r"\{\w+\}", german[key])), key
    # Schweizer Schreibweise
    assert not [text for text in german.values() if "ß" in text or "„" in text or "“" in text]


def test_every_entity_has_a_name_and_every_state_a_text() -> None:
    names = load("strings.json")["entity"]
    assert {f"{metric}_{side}" for metric in METRICS for side in ("min", "max")} == set(names["number"])
    assert set(names["sensor"]["reason"]["state"]) == {"none", *REASONS, "no_data"}
    assert {item.key for item in SENSORS} <= set(names["sensor"])


def test_reasons_read_like_in_messages() -> None:
    """Was in der Mitteilung und im Panel "Braucht Wasser" heisst, heisst auch in Home Assistant so."""
    for language, texts in TEXTS.items():
        reasons = load(f"translations/{language}.json")["entity"]["sensor"]["reason"]["state"]
        assert {key: reasons[key] for key in REASONS} == {key: texts[key] for key in REASONS}


def test_american_spelling_everywhere() -> None:
    assert not [text for text in flat(load("strings.json")).values() if "ertilis" in text]
