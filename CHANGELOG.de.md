# Änderungen

[English](CHANGELOG.md)

## [0.3.0] - 2026-12-26

### Neu

- Geschätzte Tage bis zum Giessen auf Kachel und Karte. Die Schätzung lernt aus dem Abfall der Bodenfeuchte und passt sich dem Wetter der letzten Tage an.
- Früheres Giessen suchen: In der Statistik unter "Giessen" findet ein Knopf vergangenes Giessen in den gespeicherten Messwerten. Eingetragen wird, was du bestätigst.
- Bild wählen: Den Ausschnitt mit zwei Fingern zoomen und gleichzeitig verschieben, am Computer mit Mausrad oder Regler.
- Standard für das Kartendesign: Unter "Einstellungen" > "Karten" legst du es einmal fest. Karten ohne eigenes Design übernehmen jede Änderung, ein Knopf wendet den Standard auch auf die anderen an.

### Geändert

- Der Reiter "Zeiten" zeigt den Tag von 0 bis 24 Uhr mit Glocken, Uhrzeiten und Ruhezeit. Wer dem Standard folgt, ist nur noch eine kurze Zeile.
- Der Reiter "Standard" heisst neu "Meldungen".
- Das häufigste Design deiner Karten wird beim Update zum Standard, die anderen bleiben als eigenes. Es sieht alles aus wie vorher.
- Eine Version vor 0.3.0 kann die gespeicherten Einstellungen nicht mehr lesen. Für den Weg zurück braucht es eine Sicherung von Home Assistant.

### Behoben

- Wer ein älteres Giessen nachträgt, setzt "Zuletzt gegossen" und den Zeitplan nicht mehr zurück.
- Das Protokoll ordnet Nachgetragenes nach seinem Zeitpunkt ein.
- Das Übersetzen der Pflegetipps nach dem Start läuft im richtigen Thread.

## [0.2.1] - 2026-12-26

### Geändert

- Das Fenster für die Zeiten ist gleich gross wie das Fenster "Einstellungen" dahinter.
- Die Grafiken der Statistik zeichnen sich auch, wenn das Gerät Bewegung reduziert.

### Behoben

- Das Feld zum Hochladen eines eigenen Bildes ist wieder sichtbar.
- Auf iPhone, iPad und Mac zeichnet sich die Linie der Grafik mit dem Punkt. Vorher stand sie sofort da.
- In Safari konnte das Panel leer bleiben, je nachdem, in welcher Reihenfolge die Dateien ankamen.
- Fotos vom Telefon werden vor dem Senden auf dem Gerät verkleinert. HEIC und Fotos über 15 MB gehen, wenn das Gerät sie lesen kann.

## [0.2.0] - 2026-12-26

### Neu

- Statistikfenster: Antippen einer Pflanze öffnet Grafiken, die sich aufbauen. Für alle Benutzer sichtbar.
- "Gegossen" können alle Benutzer eintragen, Einstellungen ändern nur Administratoren.
- Rückfrage bei "Gegossen", wenn der Sensor in den letzten 12 Stunden kein Giessen erkannt hat.
- Kompakte Kachel mit Balken und Abstand bis zum Giessen.
- Bereiche lassen sich im Panel verschieben.
- Mitteilungen je Pflanze: ein Schalter für jeden Messwert, Akku, Sensorausfall und jede Aufgabe.
- Zeiten je Person: feste Uhrzeiten oder sofort, Ruhezeit und Sammelmeldung.
- Pflegetipps mit einer KI aus Home Assistant übersetzen. Ab Werk aus, das Original bleibt abrufbar.

### Geändert

- Ein Fenster "Einstellungen" mit Empfänger, Standard, Zeiten und Allgemein. Es bleibt nach dem Speichern offen.
- "Standard" ist in vier Themen aufgeteilt, mit weniger Scrollen.
- Überall steht, ob der Standard oder ein eigener Wert gilt, mit Zurücksetzen.
- Uhrzeiten stehen als einzelne Punkte und lesen sich nicht mehr wie "von bis".
- Hellere Akzente im dunklen Design.

### Behoben

- Der Ladekreis bei der Artensuche dreht sich wieder an Ort.

### Hinweise

- Die Übersetzung braucht eine Integration, die KI-Aufgaben anbietet. Je nach KI kostet sie etwas.
- Notify-Gruppen und Telefone ohne eindeutigen Benutzer folgen den Standardzeiten.

## [0.1.0] - 2026-12-26

- Pflanzen mit frei gewählten Sensoren, Grenzwerten, Status, Grund und Pflegeaufgaben als Entitäten.
- Panel in der Seitenleiste: Kacheln nach Bereichen, Reihenfolge, geführter Ablauf für neue Pflanzen, Fenster mit Übersicht, Verlauf, Protokoll und Pflege.
- Anzeige je Pflanze frei einstellbar, eigene Bilder, Dashboard-Karte mit eigenem Editor.
- OpenPlantbook: Art suchen, Bild, Grenzwerte und Pflegetipps übernehmen; Antworten werden behalten, das Kontingent wird geachtet. Geht auch ohne Konto.
- Geführtes Verbinden mit OpenPlantbook: Der Assistent erklärt jeden Schritt und prüft die Anmeldung.
- Mitteilungen an Telefone, eigene Gruppen und Notify-Gruppen: je Pflanze oder als Standard, mit bevorzugten Uhrzeiten, Ruhezeit, Sammelmeldung, Knöpfen, eigenem Text mit Bausteinen, Vorschau und Test.
- Erinnerungen, solange ein Problem besteht und nach Zeitplan, auch ohne Sensor. Aufgabenliste `todo.plant_care` mit allem, was fällig ist.
- Giessen wird an der Bodenfeuchte erkannt. Mehrere Messwerte hintereinander müssen den Anstieg bestätigen, Ausreisser zählen nicht.
