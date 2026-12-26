# Änderungen

[English](CHANGELOG.md)

## [0.1.0] - unveröffentlicht

- Pflanzen mit frei gewählten Sensoren, Grenzwerten, Status, Grund und Pflegeaufgaben als Entitäten.
- Panel in der Seitenleiste: Kacheln nach Bereichen, Reihenfolge, geführter Ablauf für neue Pflanzen, Fenster mit Statistik, Übersicht, Protokoll und Pflege.
- Alle Benutzer sehen die Statistik und können "Gegossen" eintragen, einstellen können nur Administratoren.
- Anzeige je Pflanze frei einstellbar, eigene Bilder, Dashboard-Karte mit eigenem Editor.
- OpenPlantbook: Art suchen, Bild, Grenzwerte und Pflegetipps übernehmen; Antworten werden behalten, das Kontingent wird geachtet. Geht auch ohne Konto.
- Geführtes Verbinden mit OpenPlantbook: Der Assistent erklärt jeden Schritt und prüft die Anmeldung.
- Mitteilungen an Telefone, eigene Gruppen und Notify-Gruppen: je Pflanze oder als Standard, mit Knöpfen, eigenem Text mit Bausteinen, Vorschau und Test.
- Je Pflanze ein Schalter für jeden Messwert, Akku, Ausfall und jede Aufgabe.
- Zeiten je Person: feste Uhrzeiten oder sofort, Ruhezeit, Sammelmeldung. Wer nichts Eigenes hat, folgt dem Standard.
- Pflegetipps auf Wunsch mit einer KI aus Home Assistant übersetzen, das Original bleibt abrufbar.
- Erinnerungen, solange ein Problem besteht und nach Zeitplan, auch ohne Sensor. Aufgabenliste `todo.plant_care` mit allem, was fällig ist.
- Giessen wird an der Bodenfeuchte erkannt. Mehrere Messwerte hintereinander müssen den Anstieg bestätigen, Ausreisser zählen nicht.
