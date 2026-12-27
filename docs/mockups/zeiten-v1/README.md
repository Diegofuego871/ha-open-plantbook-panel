# Mockup: Zeiten pro Person, Meldungen pro Pflanze, Pflegetipps übersetzen (v1)

Stand 2026-12-26, alle Daten erfunden. [mockup.html](mockup.html) ist eine einzige Datei ohne Netzzugriff, gebaut aus den echten Bausteinen des Panels.

**Stand:** umgesetzt, überall A. Das Mockup zeigt den Entwurf, nicht das heutige Panel.

| Thema | Varianten | Empfehlung | Warum |
|---|---|---|---|
| Kompakte Kachel, Abstand zum Giessen | A Balken über die ganze Breite mit Grenzen und Abstand in Worten, B kleiner Balken unter dem Wert | A | Der Abstand ist auf einen Blick lesbar. B spart Höhe, der Balken wird aber zu kurz zum Abschätzen |
| Zeiten pro Person | A Liste, Antippen öffnet die Zeiten, B alles auf einer Seite | A | Bleibt auch mit vielen Personen kurz. B wird mit jeder Person länger |
| Was eine Pflanze meldet | A Schalter je Messwert, B Knöpfe zum Antippen | A | Bei jedem Schalter steht, wann er meldet. B ist schneller, trennt aber "ob" und "ab wann" |
| Wo die Einstellung fürs Übersetzen steht | A vierter Reiter "Allgemein", das Zahnrad ersetzt die Glocke, B eigenes Fenster mit zweitem Knopf | A | Alles fürs Haus an einem Ort, kein weiterer Knopf im Kopf |

| | Desktop | Telefon |
|---|---|---|
| kachel-a | [Bild](kachel-a-desktop.jpg) | [Bild](kachel-a-telefon.jpg) |
| kachel-b | [Bild](kachel-b-desktop.jpg) | [Bild](kachel-b-telefon.jpg) |
| zeiten-a | [Bild](zeiten-a-desktop.jpg) | [Bild](zeiten-a-telefon.jpg) |
| zeiten-a-person | [Bild](zeiten-a-person-desktop.jpg) | [Bild](zeiten-a-person-telefon.jpg) |
| zeiten-b | [Bild](zeiten-b-desktop.jpg) | [Bild](zeiten-b-telefon.jpg) |
| pflanze-a | [Bild](pflanze-a-desktop.jpg) | [Bild](pflanze-a-telefon.jpg) |
| pflanze-a-offen | [Bild](pflanze-a-offen-desktop.jpg) | [Bild](pflanze-a-offen-telefon.jpg) |
| pflanze-b | [Bild](pflanze-b-desktop.jpg) | [Bild](pflanze-b-telefon.jpg) |
| allgemein-a | [Bild](allgemein-a-desktop.jpg) | [Bild](allgemein-a-telefon.jpg) |
| allgemein-b | [Bild](allgemein-b-desktop.jpg) | [Bild](allgemein-b-telefon.jpg) |
| pflege | [Bild](pflege-desktop.jpg) | [Bild](pflege-telefon.jpg) |

## Was der Bau bedeutet

- Eine Person ist ein Benutzer von Home Assistant mit mindestens einem Telefon. Telefone ohne eindeutigen Benutzer und Notify-Gruppen folgen dem Standard.
- "Schon gemeldet" und die Zahl der Wiederholungen galten je Pflanze. Mit Zeiten pro Person sind sie je Empfänger gespeichert, sonst nähme die erste Uhrzeit der zweiten die Meldung weg.
- "Gegossen" beendet die Meldung weiterhin für alle. "Später erinnern" ebenso.
- Bei der Pflanze gilt "Eigen" neu je Messwert statt für den ganzen Block "Wann melden".
- Ändern dürfen nur Administratoren, auch die Zeiten der anderen.
- Übersetzt wird über den Dienst "ai_task.generate_data" von Home Assistant, ohne Zugriff der KI auf das Haus. Ohne eingerichtete KI bleibt der Schalter gesperrt, mit Erklärung.
- Die Übersetzung wird je Art und Sprache gespeichert und nur bei geändertem Original erneuert. Schlägt sie fehl, bleibt das Original stehen.
- Der Text von OpenPlantbook ist fremder Inhalt: Er geht als Daten an die KI, und die Antwort erscheint nur über textContent.

Neu bauen: `node src/build.mjs`. Durchklicken: `node src/click.mjs`.
