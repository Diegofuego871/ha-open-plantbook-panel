"""Konstanten von Open Plantbook Panel."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

DOMAIN = "open_plantbook_panel"

DATA_MANAGER = f"{DOMAIN}_manager"
# Offene Panels überdauern ein Neuladen: der nächste Verwalter bedient sie weiter
DATA_PANELS = f"{DOMAIN}_panels"
SIGNAL_CHANGED = f"{DOMAIN}_changed"
# Pflanzen kamen dazu, gingen oder haben andere Sensoren: die Plattformen führen ihre Entitäten nach
SIGNAL_SYNC = f"{DOMAIN}_sync"

STORE_SETTINGS = f"{DOMAIN}.settings"
STORE_STATE = f"{DOMAIN}.state"
STORE_LOG = f"{DOMAIN}.log"
STORE_BOOK = f"{DOMAIN}.book"
STORE_CARE = f"{DOMAIN}.care"

# Zugangsdaten zu OpenPlantbook, nur im Konfigurationseintrag
CONF_CLIENT_ID = "client_id"
CONF_SECRET = "secret"

# So lange darf ein Notify-Dienst brauchen, in Sekunden
SERVICE_TIMEOUT = 15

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
    low: float
    high: float
    default: tuple[float, float]
    step: float
    # Kleinste Hysterese in der Einheit des Messwerts
    slack: float


METRICS: dict[str, Metric] = {
    "moisture": Metric("%", 0, 100, (20, 60), 1, 2),
    "conductivity": Metric("μS/cm", 0, 20000, (350, 2000), 10, 25),
    "soil_temperature": Metric("°C", -40, 80, (12, 30), 0.5, 0.5),
    "temperature": Metric("°C", -40, 80, (15, 30), 0.5, 0.5),
    "humidity": Metric("%", 0, 100, (40, 80), 1, 2),
    "illuminance": Metric("lx", 0, 200000, (1000, 30000), 10, 50),
    "co2": Metric("ppm", 0, 20000, (400, 1500), 10, 25),
}
SIDES = ("low", "high")
TASK_KINDS = ("water", "feed", "repot", "cut", "own")

# Panel und Dashboard-Karte
CARD_FILE = "card.js"
PANEL_DIR = "panel"
PANEL_ELEMENT = "open-plantbook-panel"
PANEL_ENTRY_FILE = "entry.js"
PANEL_ICON = "mdi:flower"
PANEL_STATIC_URL_PATH = f"/{DOMAIN}_files"
PANEL_URL_PATH = "open-plantbook-panel"
# Cache-Buster: erhöhen, sobald sich nach einer Veröffentlichung eine Datei unter panel/ ändert
PANEL_VERSION = "20"

# Giessen gilt ab so vielen Punkten Anstieg, solange der Verlauf nichts Besseres sagt, und nach so vielen Meldungen hintereinander
DETECT_POINTS, DETECT_CONFIRM = 10, 3
DATA_STATIC = f"{DOMAIN}_static"

# Eigene Bilder: Ordner unter .storage, höchste Grösse beim Hochladen, Kantenlänge nach dem Verkleinern
PICTURE_DIR = f"{DOMAIN}.pictures"
PICTURE_URL = f"/api/{DOMAIN}/picture"
PICTURE_MAX = 15 * 1024 * 1024
PICTURE_EDGE = 1200
