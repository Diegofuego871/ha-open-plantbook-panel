# Änderungen

[English](CHANGELOG.md)

## [0.2.1] - 2026-12-26

### Geändert

- Das Fenster für die Zeiten ist gleich gross wie das Fenster "Einstellungen" dahinter.
- Die Grafiken der Statistik zeichnen sich auch, wenn das Gerät Bewegung reduziert.

### Behoben

- Das Feld zum Hochladen eines eigenen Bildes ist wieder sichtbar.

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
