"""Konstanten von Open Plantbook Panel."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

DOMAIN = "open_plantbook_panel"

DATA_MANAGER = f"{DOMAIN}_manager"
SIGNAL_CHANGED = f"{DOMAIN}_changed"
# Pflanzen kamen dazu, gingen oder haben andere Sensoren: die Plattformen führen ihre Entitäten nach
SIGNAL_SYNC = f"{DOMAIN}_sync"

STORE_SETTINGS = f"{DOMAIN}.settings"
STORE_STATE = f"{DOMAIN}.state"
STORE_LOG = f"{DOMAIN}.log"

# So lange bleibt ein Eintrag im Protokoll, und höchstens so viele je Pflanze
LOG_DAYS, LOG_MAX = 365, 1000

TICK = timedelta(minutes=1)
# Kurze Aussetzer (Bluetooth, Neustart) werden mit dem letzten Wert überbrückt, erst danach gilt der Sensor als ausgefallen
BRIDGE = timedelta(minutes=10)
# So lange ohne neue Meldung des ganzen Geräts: der angezeigte Wert ist veraltet
STALE = timedelta(hours=24)


@dataclass(frozen=True, slots=True)
class Metric:
    """Ein Messwert. `low` und `high` begrenzen, was ein Sensor überhaupt melden kann: alles andere ist ein Messfehler."""

    # Leitfähigkeit mit dem Zeichen, das Home Assistant verwendet (griechisches My, nicht das Mikrozeichen)
    unit: str
    place: str
    low: float
    high: float
    default: tuple[float, float]
    step: float
    # Kleinste Hysterese in der Einheit des Messwerts
    slack: float


METRICS: dict[str, Metric] = {
    "moisture": Metric("%", "soil", 0, 100, (20, 60), 1, 2),
    "conductivity": Metric("μS/cm", "soil", 0, 20000, (350, 2000), 10, 25),
    "soil_temperature": Metric("°C", "soil", -40, 80, (12, 30), 0.5, 0.5),
    "temperature": Metric("°C", "room", -40, 80, (15, 30), 0.5, 0.5),
    "humidity": Metric("%", "room", 0, 100, (40, 80), 1, 2),
    "illuminance": Metric("lx", "room", 0, 200000, (1000, 30000), 10, 50),
    "co2": Metric("ppm", "room", 0, 20000, (400, 1500), 10, 25),
}
SIDES = ("low", "high")
TASK_KINDS = ("water", "feed", "repot", "cut", "own")
