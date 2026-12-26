# Mockup: Grundlage (v1)

Stand 2026-12-26, alle Daten erfunden. [mockup.html](mockup.html) ist eine einzige Datei ohne Netzzugriff: herunterladen und im Browser öffnen. Unten rechts schaltet "Mockup: Varianten" alle Varianten um, dazu hell und dunkel, "Kein Konto", "Kontingent aufgebraucht" und den leeren Anfang.

**Entscheid (2026-12-26):** überall A, "Sensoren und Grenzwerte" B.

| Thema | Varianten | Empfehlung | Warum |
|---|---|---|---|
| Kachel | A Ring um das Bild, B grosses Foto, C Foto links | A | Ring wie im V-ZUG Panel, Bodenfeuchte und guter Bereich auf einen Blick. B ist am schönsten bei wenigen Pflanzen, braucht aber am meisten Höhe. C wird am Telefon eng |
| Pflanze hinzufügen | A Schritt für Schritt, B alles auf einer Seite | A | Vier kurze Schritte, ab dem zweiten jederzeit "Jetzt fertig". B ist am Telefon sehr lang |
| Sensoren und Grenzwerte | A zusammen, B getrennt | A | Messwert jetzt und sein guter Bereich stehen beisammen |
| Vorschau unter "Anzeige" | A am Desktop daneben, am Telefon darunter, B immer darunter | A | Man sieht jede Änderung sofort. B entspricht dem V-ZUG Panel |
| Standard und eigene Werte | A lesen, dann "Anpassen", B immer offen | A | Kurz, und niemand übersteuert den Standard aus Versehen |
| Empfängergruppen | A Liste, B Tabelle | A | Geht auch mit vielen Telefonen. B wird ab vier Telefonen am Handy zu breit |

"Ausführlich" und "Kompakt" ist keine Variante, sondern eine Einstellung je Pflanze und je Karte.

## Bilder

| | Desktop | Telefon |
|---|---|---|
| uebersicht-a | [Bild](uebersicht-a-desktop.jpg) | [Bild](uebersicht-a-telefon.jpg) |
| uebersicht-b | [Bild](uebersicht-b-desktop.jpg) | [Bild](uebersicht-b-telefon.jpg) |
| uebersicht-c | [Bild](uebersicht-c-desktop.jpg) | [Bild](uebersicht-c-telefon.jpg) |
| hinzufuegen-a1 | [Bild](hinzufuegen-a1-desktop.jpg) | [Bild](hinzufuegen-a1-telefon.jpg) |
| hinzufuegen-a2-suche | [Bild](hinzufuegen-a2-suche-desktop.jpg) | [Bild](hinzufuegen-a2-suche-telefon.jpg) |
| hinzufuegen-a3-sensoren | [Bild](hinzufuegen-a3-sensoren-desktop.jpg) | [Bild](hinzufuegen-a3-sensoren-telefon.jpg) |
| hinzufuegen-b | [Bild](hinzufuegen-b-desktop.jpg) | [Bild](hinzufuegen-b-telefon.jpg) |
| pflanze-anzeige-a | [Bild](pflanze-anzeige-a-desktop.jpg) | [Bild](pflanze-anzeige-a-telefon.jpg) |
| pflanze-anzeige-b | [Bild](pflanze-anzeige-b-desktop.jpg) | [Bild](pflanze-anzeige-b-telefon.jpg) |
| pflanze-erinnerungen | [Bild](pflanze-erinnerungen-desktop.jpg) | [Bild](pflanze-erinnerungen-telefon.jpg) |
| pflanze-mitteilungen-a | [Bild](pflanze-mitteilungen-a-desktop.jpg) | [Bild](pflanze-mitteilungen-a-telefon.jpg) |
| pflanze-mitteilungen-b | [Bild](pflanze-mitteilungen-b-desktop.jpg) | [Bild](pflanze-mitteilungen-b-telefon.jpg) |
| pflanze-sensoren-a | [Bild](pflanze-sensoren-a-desktop.jpg) | [Bild](pflanze-sensoren-a-telefon.jpg) |
| pflanze-sensoren-b | [Bild](pflanze-sensoren-b-desktop.jpg) | [Bild](pflanze-sensoren-b-telefon.jpg) |
| pflanze-sensorwahl | [Bild](pflanze-sensorwahl-desktop.jpg) | [Bild](pflanze-sensorwahl-telefon.jpg) |
| empfaenger-a | [Bild](empfaenger-a-desktop.jpg) | [Bild](empfaenger-a-telefon.jpg) |
| empfaenger-b | [Bild](empfaenger-b-desktop.jpg) | [Bild](empfaenger-b-telefon.jpg) |
| zeiten | [Bild](zeiten-desktop.jpg) | [Bild](zeiten-telefon.jpg) |
| detail | [Bild](detail-desktop.jpg) | [Bild](detail-telefon.jpg) |
| verlauf | [Bild](verlauf-desktop.jpg) | [Bild](verlauf-telefon.jpg) |
| dashboard-karte | [Bild](dashboard-karte-desktop.jpg) | [Bild](dashboard-karte-telefon.jpg) |

## Was nur gezeichnet ist

- Pflanzenbilder sind selbst gezeichnet. In der Integration stehen dort Fotos von OpenPlantbook oder eigene.
- Es wird nichts gespeichert und nichts gesendet. Verlauf und Suche sind erfunden, die Suche kennt 15 Arten.
- Das Aussehen der Mitteilung bestimmt die Companion App.
- Die Seitenleiste von Home Assistant ist angedeutet. Am Telefon wechselt der Menüknopf zwischen Panel und Dashboard-Karten.

Neu bauen: `node src/build.mjs` (nur eine Gruppe von Bildern: `node src/build.mjs pflanze`). Durchklicken: `node src/click.mjs`. `src/base` sind die Bausteine aus dem V-ZUG Panel mit Präfix `pb`. Symbole: Material Design Icons (Apache 2.0).
