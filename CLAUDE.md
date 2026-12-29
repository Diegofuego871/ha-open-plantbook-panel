# Open Plantbook Panel: Regeln für die Arbeit an diesem Repository

Home-Assistant-Integration `open_plantbook_panel`: Pflanzen überwachen, Arten aus OpenPlantbook, eigenes Panel, Dashboard-Karte, Mitteilungen und Erinnerungen.
Zuerst lesen: [docs/CONCEPT.md](docs/CONCEPT.md) (Aufbau, Meldungslogik, Sicherheit, Entscheide).
Verbindliche Vorlage für Aussehen, Bedienung, Aufbau, Tests und CI: [ha-vzug-panel](https://github.com/Diegofuego871/ha-vzug-panel), dort `CLAUDE.md`, `docs/CONCEPT.md`, `docs/LEARNINGS.md` (besonders "Prüfung bei HACS") und `docs/MANUAL.de.md`.

## Sprache

- Deutsch in Schweizer Schreibweise (ss), Anführungszeichen "". Panel, README und CHANGELOG immer auf Deutsch und Englisch.
- Kommentare auf Deutsch, sie erklären das Warum.

## Lizenz (gilt immer)

- Dieses Repository steht unter MIT. `Olen/homeassistant-plant`, `Olen/home-assistant-openplantbook` und `Olen/lovelace-flower-card` nie als Quelle für Code, Texte oder Bilder verwenden, auch nicht übersetzt. Erlaubt sind nur Funktionsideen, selbst umgesetzt.
- Aus dem V-ZUG Panel stammen `api.py`, `coordinator.py`, `discovery.py`, `config_flow.py`, `entity.py` und die Plattformen teilweise aus fremdem MIT-Code. Diese Teile hier neu schreiben. Wird doch etwas davon übernommen, muss der Lizenzhinweis mit.
- Texte und Bilder von OpenPlantbook kommen zur Laufzeit von dort und liegen nie in diesem Repository.

## Sicherheit (gilt immer)

- Jeder WebSocket-Befehl trägt `require_admin` und steht in `COMMANDS` in `tests/test_security.py`. Ausnahmen: `subscribe` und `log` liest jeder Benutzer, ohne Empfänger, Gruppen und Namen von Personen. `done` nimmt von jedem Benutzer "Gegossen" an, sonst nichts und nichts nachträglich (Entscheid des Nutzers, 2026-12-26). `undo` nimmt von jedem Benutzer "Gegossen" zurück, auch das von anderen, sonst nichts (Entscheid des Nutzers, 2026-12-27). Weitere Ausnahmen nur nach Entscheid des Nutzers.
- `client_id` und `secret` stehen nur im Konfigurationseintrag. Nie im Panel, in Zuständen, Fehlertexten, Diagnose oder im Log.
- Keine Adresse ohne Anmeldung ausser den festen `*.js` des Panels. Eigene Bilder nur mit Anmeldung oder signierter, kurz gültiger Adresse.
- Bei Knöpfen in Mitteilungen zählt nur `event.context.user_id`, und dieser Benutzer muss Empfänger der Mitteilung sein.
- Alles aus OpenPlantbook und alle Namen aus Home Assistant nur über `textContent`, nie als HTML. Fehler ans Panel als Schlüssel, nicht als Ausnahmetext.
- Keine Entitäten in der Domain "plant", kein Zugriff auf `hass.data` anderer Integrationen, nichts an fremden Entitäten ändern. Kein Dateizugriff im Event-Loop.
- Beispielwerte in Tests und Mockups sind erfunden.

## Fachliche Regeln

- Ein ausgefallener Sensor gilt nie als "alles gut" und nie als "zu trocken".
- Nichts doppelt senden: vor dem Senden speichern. Im Zweifel fällt eine Mitteilung aus.
- Entity-IDs entstehen unabhängig von der Sprache (`<domain>.plant_<name>_<schlüssel>`).

## Arbeitsweise

- Oberfläche zuerst als Mockup unter `docs/mockups/<thema>-vN/` (Desktop und Telefon 390 × 844, 2 bis 4 Varianten mit Empfehlung). Der Nutzer entscheidet.
- Fehler zuerst mit einem roten Test nachstellen, dann beheben.
- In Etappen arbeiten (Liste in `docs/CONCEPT.md`), jede mit Tests.
- Nach "main" darf ohne Rückfrage gepusht werden (Entscheid des Nutzers, 2026-12-26), aber nur mit bestandenen Prüfungen und nie mit Force.
- Kein Pull Request, kein Tag und kein Release ohne ausdrücklichen Auftrag.
- Fertige Arbeit immer nach "main" pushen. Gibt es für die Version im Manifest schon einen Tag, vorher die Version um 1 erhöhen (neue Funktionen: mittlere Stelle, nur Korrekturen: letzte Stelle), auch in beiden CHANGELOG. Tag und Release legt der Nutzer danach selbst an, immer als normales Release, nie als Vorabversion, ausser er sagt es anders (Entscheid des Nutzers, 2026-12-26).
- Nach jedem Push nach "main" unaufgefordert die Release Notes seit dem letzten Tag geben, immer auf Englisch (Entscheid des Nutzers, 2026-12-26).

## Prüfen

Mockup: `node docs/mockups/grundlage-v1/src/build.mjs` und `node docs/mockups/grundlage-v1/src/click.mjs`.
Integration, in einer Umgebung mit `requirements_test.txt` und Python 3.14:
`python -m pyflakes custom_components/open_plantbook_panel/*.py tests/*.py`
`python -m pytest -q -n auto`
Panel und Karte: `cd tests/panel && npm ci && CHROMIUM_PATH=/opt/pw-browsers/chromium node run.mjs` (Namensanfänge wählen Suiten, Bilder in `tests/panel/output`).
Bilder für README und Handbuch: `cd tests/panel && PANEL_SCALE=1.5 CHROMIUM_PATH=/opt/pw-browsers/chromium node shots.mjs`, nach jeder sichtbaren Änderung.
Neue Module in `panel/` gehören in `MODULES` in `panel/frame.js`, Texte in beiden Sprachen in `panel/strings.js`; `test_panel.py` prüft beides.
hassfest und HACS laufen in GitHub Actions (`validate.yml`).
`badge-installs.yml` schreibt alle sechs Stunden die Zahl der Installationen nach "main" (`badges/installs.json`): vor jedem Push "main" holen und zusammenführen.
