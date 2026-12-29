# Änderungen

[English](CHANGELOG.md)

## [0.11.2] - 2026-12-29

### Neu

- README zeigt die Zahl der aktiven Installationen aus der Statistik von Home Assistant, alle sechs Stunden nachgeführt.

An der Integration selbst ändert sich nichts.

## [0.11.1] - 2026-12-29

### Geändert

- Open Plantbook Panel steht jetzt im Standardkatalog. README und Handbuch erklären die Installation über die Suche im Marketplace, ein Link und ein GitHub-Konto sind nicht mehr nötig.
- README mit neuem Kopf: Installation, Handbuch und neuste Version auf einen Blick.

An der Integration selbst ändert sich nichts.

## [0.11.0] - 2026-12-28

### Neu

- "Rückgängig": Nach dem Tipp auf "Gegossen" und alle anderen Knöpfe zum Abhaken wird derselbe Knopf zu "Rückgängig", bis zum Neuladen der Seite, höchstens 12 Stunden. Die Rückfrage entfällt dafür.
- Alle Benutzer können "Gegossen" zurücknehmen, auch im Protokoll und auch das von anderen. Bisher konnten das nur Administratoren.

### Geändert

- Antippen einer Pflanze zeigt zuerst die Übersicht, die Statistik ist der zweite Reiter.
- In der Übersicht stehen "Gegossen", "Gedüngt" und "Nachtragen" als grosse Tasten unter "Was hast du gemacht?" und sagen, was der Tipp tut. Bisher sahen sie aus wie Filter.
- Der Knopf sagt, was du getan hast: bei eigenen Aufgaben "Blätter abwischen erledigt" statt nur "Erledigt".
- Statistik: Das Band im Verlauf zeigt ab 30 Tagen auch kurze Ausschläge, zwei Kreise markieren den tiefsten und den höchsten Wert, und in den Kennzahlen steht ihr Datum. Bisher standen dort Werte, die in der Linie nicht zu sehen waren.

### Behoben

- Mitteilungen auf dem iPhone: Statt eines eigenen Bildes kam "Failed to load attachment, 404".
- Zurücknehmen stellt den ganzen Stand davor her. Bisher kam die Mitteilung sofort nochmals, und "Später erinnern" war verloren.
- Von mehreren eigenen Aufgaben liess sich nur die zuletzt erledigte zurücknehmen.

## [0.10.0] - 2026-12-27

### Neu

- Erinnerungen nach Zeitplan gelten auf Wunsch für mehrere Pflanzen. "Neue Erinnerung" fragt der Reihe nach: was, wie oft, ab wann, welche Pflanzen. Oben steht der ganze Satz. "Erledigt" zählt weiterhin je Pflanze.
- Das erste und das nächste Mal lassen sich wählen, als Tag im Kalender oder mit einem Tipp.
- Winterpause: von November bis Februar keine Erinnerung, danach ab 1. März.

### Geändert

- Die Liste "Nach Zeitplan" zeigt auf einen Blick, was in wie vielen Tagen ansteht und für welche Pflanzen. Änderungen daran werden sofort gespeichert.
- "So funktioniert die Erkennung" ist kein Knopf mehr, sondern eine unauffällige Zeile zum Aufklappen unter "Früheres Giessen erkennen".

### Hinweise

- Bestehende Erinnerungen bleiben, jede für ihre eine Pflanze.
- Zurück auf eine ältere Version geht nur mit einer Sicherung: Sie kann die Einstellungen dieser Version nicht lesen.

## [0.9.0] - 2026-12-27

### Neu

- Alle Statistiken haben zusätzlich "3 Monate" und "6 Monate". Der Verlauf zeigt dort Stundenmittel, die Säulen gelten je Woche.
- "Sensoren" hat eine zweite Leiste: "Geräte", "Grenzwerte" und "Giessen". Unter Zahnrad > "Allgemein" gibt es sie auch: "OpenPlantbook" und "Giessen".
- Unter "Giessen" steht, wann die Pflanze zuletzt gelernt hat. "Jetzt neu lernen" stösst es von Hand an, "So funktioniert die Erkennung" erklärt, was wann läuft.

### Geändert

- Früheres Giessen: Die Pflanze lernt immer zuerst, auch direkt nach dem Hinzufügen, und sagt, ab welchem Anstieg sie gezählt hat. Reicht der Verlauf zum Lernen nicht, zeigt sie jeden Anstieg ab 5 statt 10 Punkten. Aus deiner Auswahl lernt sie danach.
- Der Knopf heisst jetzt "Früheres Giessen erkennen" und hat ein eigenes Symbol.
- Bei Zählern steht das Plus direkt neben dem Feld, die Einheit dahinter.

## [0.8.0] - 2026-12-27

### Neu

- Jede Pflanze lernt aus ihrem Verlauf, ab welchem Anstieg es Giessen ist. "Automatisch" ist der Standard, unter "Sensoren" steht, was gelernt wurde. Ein eigener Wert geht weiterhin. An vier echten Töpfen findet die Erkennung damit 61 statt 54 Wassergaben.
- Das runde Symbol einer Mitteilung ist jetzt das Bild der Pflanze, bei eigenen Fotos der gewählte Ausschnitt. Ohne Bild ist es ein Pflänzchen auf der Farbe der Pflanze. Sammelmeldungen und der Test eines Telefons zeigen das erste vorhandene Bild.

### Hinweise

- Pflanzen mit der bisherigen Schwelle von 10 Punkten werden automatisch. Andere Werte bleiben, wie du sie eingestellt hast.
- Zurück auf eine ältere Version geht nur mit einer Sicherung: Sie kann die Einstellungen dieser Version nicht lesen.

## [0.7.3] - 2026-12-27

### Geändert

- Die Tage bis zum Giessen berücksichtigen jetzt auch, wie lange frühere Trocknungen desselben Topfs dauerten. Waren sie jedes Mal schneller oder langsamer als gerechnet, wird die Schätzung korrigiert. An drei echten Töpfen sank der mittlere Fehler bis zum Mindestwert von 0,71 auf 0,64 Tage.

## [0.7.2] - 2026-12-27

### Behoben

- Im Verlauf der Bodenfeuchte steht der Tropfen für "Gegossen" jetzt an der Spitze des Anstiegs. Bisher stand er dort, wo der Knopf gedrückt oder das Giessen bestätigt wurde, oft Stunden später. Ohne deutlichen Anstieg in der Nähe bleibt er bei der Zeit des Eintrags.

## [0.7.1] - 2026-12-27

### Geändert

- Jedes Kapitel der Einstellungen hat jetzt ein eigenes, farbiges Symbol, in den Einstellungen für alle Pflanzen und in denen einer einzelnen. Am Telefon bleibt der Knopf eines Kapitels neben dem Titel.

## [0.7.0] - 2026-12-27

### Neu

- Erinnern ohne Ende: Unter "Wiederholen" steht neben "Höchstens" neu "Bis wieder in Ordnung".
- Beim Hinzufügen einer Pflanze mit Bodenfeuchtesensor fragt das Panel, ob es früheres Giessen suchen soll.
- Filter beim Exportieren: nur offene Anstiege oder nur eine Pflanze.

### Geändert

- Giessen wird besser erkannt, geprüft an echten Töpfen: Ein plötzlicher Sprung, der nur wenige Punkte höher endet, zählt jetzt auch. Bisher galt das nicht als Giessen.
- Die Tage bis zum Giessen berücksichtigen 120 statt 60 Tage. Jeder Topf lernt, wie viel die letzten Tage über die nächsten sagen.

### Behoben

- Ein herausgezogener und wieder eingesteckter Sensor zählte vier Stunden später als Giessen.

## [0.6.0] - 2026-12-27

### Neu

- Daten exportieren: In den Einstellungen unter "Allgemein" lassen sich Bodenfeuchte, Klimawerte und Giessen ausgewählter Pflanzen als Datei speichern, ohne Namen. Vorher sagst du zu jedem Anstieg, ob es Giessen war. Mit solchen Daten lassen sich die Erkennung des Giessens und die Tage bis zum Giessen an echten Töpfen prüfen. Die Integration sendet nichts.

### Geändert

- Alle Fenster sind jetzt gleich gross, auch "Früheres Giessen", "Gruppe", "Nachtragen" und die Art von Hand. Nur kurze Rückfragen bleiben klein.

## [0.5.0] - 2026-12-27

### Neu

- Der Ring um das Bild hat drei Stile: "Füllstand", "Tage" und "Bogen". Einstellbar für alle Karten unter "Karten" oder je Pflanze unter "Anzeige".
- Die Suche nach früherem Giessen steht jetzt auch in den Einstellungen: für alle Pflanzen unter "Allgemein", für eine unter "Sensoren".
- Eine kleine Überraschung: im Panel dreimal schnell auf das Symbol oben links tippen.

### Geändert

- Der Ring benutzt jetzt dieselbe Skala und Farbe wie der Balken: voll beim Maximum, leer beim Minimum. Bisher zeigte er die Feuchte von 0 bis 100 %.
- Bleibt ein Fenster nach dem Speichern offen, wird der Knopf "Speichern" grün und zeigt "Gespeichert".
- Die Knöpfe oben im Panel stehen jetzt in der Reihenfolge Hinzufügen, Ordnen, Einstellungen.

### Behoben

- Die Tage bis zum Giessen waren zu viele, wenn die Erde eines Topfs noch nie so trocken war wie sein Mindestwert. Abstand, Tage und Verlust pro Tag passen jetzt zusammen, und die Statistik nennt nicht mehr zwei verschiedene Zahlen.
- Am iPhone änderten einzelne Zeilen ihre Schriftgrösse, während ein Fenster offen war.
- Kurze Namen brechen auf schmalen kompakten Karten nicht mehr mitten im Wort um.

## [0.4.0] - 2026-12-27

### Neu

- Die Statistik zeigt neben den Tagen bis zum Giessen auch den Bereich, in dem es am ehesten liegt.

### Geändert

- Die Tage bis zum Giessen werden neu berechnet. Kleine Mengen Wasser, Tage ohne Änderung und ein gezogener Sensor verfälschen die Zahl viel weniger, und sie springt nicht mehr mit jedem einzelnen Prozent. Solange die Feuchte nach dem Giessen noch steigt, erscheint keine Zahl.
- Mehrmals "Gegossen" innert einer Minute zählt einmal.
- Wird ein Sensor entfernt, während sein Problem läuft, steht im Protokoll neu auch das Ende.
- Der Status bei trockener Erde heisst in Home Assistant jetzt "Braucht Wasser" wie im Panel. Der Zustandswert für Automationen bleibt gleich.
- Installation über den Marketplace von Home Assistant, dort mit Kategorie. Das Handbuch nennt die vierte Akku-Option "Nur Symbol" und sagt, was Benutzer ohne Administratorrechte über Entitäten bedienen können.

### Behoben

- Bei ausgeschalteter Sammelmeldung gingen gescheiterte Mitteilungen verloren, und zugestellte kamen doppelt. Jede Mitteilung wird jetzt für sich wiederholt.
- Ein anderer Bodensensor gilt nicht mehr als Giessen.
- Eine Aufgabe mit verlängertem Abstand meldet sich zur richtigen Zeit wieder.
- Älteres Umtopfen, Schneiden und Erledigen eigener Aufgaben nachzutragen, setzt "Zuletzt" nicht mehr zurück.
- "Gegossen" und neue Probleme werden sofort gespeichert, auch wenn Sensoren sehr oft melden.
- Nach einer gescheiterten Einrichtung kommen Mitteilungen nicht mehr doppelt, und das Panel fehlt nicht mehr bis zum Neustart.
- Minimum und Maximum gleichzeitig setzen, etwa in einer Szene, verliert keinen Wert mehr.
- Was du änderst, während gespeichert wird, geht nicht mehr verloren. Schnelles Tippen legt eine Pflanze nur einmal an, und "Übernehmen" wartet, bis das Foto hochgeladen ist.
- Offene Fenster bleiben nach dem Neuladen und nach einem Neustart von Home Assistant aktuell.
- Das Pflanzenbild im Reiter "Anzeige" ist wieder in voller Grösse zu sehen.
- Die Statistik zeichnet auch sehr viele Messwerte. "Durchschnitt" bricht auf dem Telefon nicht mehr um.
- Ersetzte Bilder und Bilder entfernter Pflanzen werden sofort gelöscht. Grosse Bilder brauchen beim Hochladen weniger Speicher.
- Unerwartete Antworten von OpenPlantbook führen nicht mehr zu Fehlern. Die Anmeldung folgt keiner Weiterleitung, die Zugangsdaten gehen nur an OpenPlantbook.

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
