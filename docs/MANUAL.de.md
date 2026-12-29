# Open Plantbook Panel: Handbuch

[English](MANUAL.md) · [README](../README.de.md)

## Voraussetzungen

- Home Assistant 2026.12.1 oder neuer
- Für Mitteilungen: die Home Assistant App auf den Telefonen
- Freiwillig: ein kostenloses Konto bei OpenPlantbook und beliebige Sensoren. Beides lässt sich nachtragen

## Installation

1. Einstellungen > Marketplace öffnen und nach "Open Plantbook Panel" suchen.
2. Auf der Seite von "Open Plantbook Panel" auf "Installieren" tippen, dann Home Assistant neu starten.
3. Unter Einstellungen > Geräte & Dienste "Open Plantbook Panel" hinzufügen. Der Assistent führt durch den Rest.

Installieren können nur Administratoren. Findet die Suche nichts, hilft "Über Link hinzufügen" mit `https://github.com/Diegofuego871/ha-open-plantbook-panel`. Nur dieser Weg braucht ein verbundenes GitHub-Konto; fehlt die Verbindung, bietet der Marketplace "GitHub verbinden" an.

## Mit OpenPlantbook verbinden

OpenPlantbook ist eine freie Datenbank mit Pflanzenarten. Der Assistent erklärt dieselben Schritte:

1. **Konto anlegen** auf [open.plantbook.io/register](https://open.plantbook.io/register/) oder mit Google oder GitHub [anmelden](https://open.plantbook.io/login/).
2. **Zugangsdaten erstellen:** Nach dem Anmelden [API keys](https://open.plantbook.io/apikey/show/) öffnen, die Seite steht auch im Menü links. Dort Zugangsdaten für OAuth2 erzeugen, falls noch keine da sind.
3. **"client_id" und "client_secret" kopieren** und im Assistenten einfügen. Beim Absenden wird die Anmeldung geprüft.

Ein Token musst du nicht erstellen: Das holt sich die Integration mit diesen beiden Werten selbst und erneuert es. Einen einzelnen API-Schlüssel, den die Seite daneben zeigt, nimmt der Assistent nicht an.

**Später nachtragen, ändern oder entfernen:** Einstellungen > Geräte & Dienste > Open Plantbook Panel > drei Punkte > "Neu konfigurieren".

**Kontingent:** OpenPlantbook erlaubt je Konto nur eine begrenzte Zahl Anfragen. Darum fragt das Panel nur, wenn du suchst, und merkt sich die Antworten. Ist das Kontingent aufgebraucht, steht da, wann es weitergeht. Eine andere Integration mit denselben Zugangsdaten zählt mit.

## Pflanze hinzufügen

Im Panel "Pflanzen" auf "+" tippen. Nur der Name ist Pflicht.

1. **Pflanze:** Name, Bereich, Art und Bild. Die Art suchst du bei OpenPlantbook oder gibst sie selbst ein.
2. **Sensoren:** Jeder Messwert hat seine eigene Auswahl. Bodenfeuchte, Leitfähigkeit und Bodentemperatur kommen meist vom Sensor im Topf, Temperatur, Luftfeuchte, Helligkeit und CO₂ dürfen von einem anderen Gerät stammen. "Aus Gerät übernehmen" füllt mehrere auf einmal. Fehlt ein Sensor in der Liste, hilft "Sensor fehlt? Alle anzeigen". Mit Bodenfeuchtesensor kannst du gleich früheres Giessen erkennen lassen: Nach dem Hinzufügen lernt die Pflanze zuerst ihren Wert, dann siehst du die Funde und wählst, was eingetragen wird.
3. **Grenzwerte:** aus OpenPlantbook, allgemeine Werte oder eigene. Die Herkunft steht dabei.
4. **Mitteilungen:** wer sie bekommt, dazu Erinnerungen nach Zeitplan, auf Wunsch gleich für andere Pflanzen mit.

![Sensoren einer Pflanze, Erde und Raumklima getrennt](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/sensors-de.jpg)

**Akku:** Mehrere Sensoren sind möglich, der schwächste zählt. Unter "Anzeige" wählst du, wie er auf der Karte steht: "Nur wenn schwach", "Symbol und Prozent", "Nur Symbol" oder "Nie". Ist er schwach, steht die Zahl auch bei "Nur Symbol".

## Bilder

Von OpenPlantbook, als Foto hochgeladen oder mit der Kamera aufgenommen, oder über eine Adresse. Den Ausschnitt verschiebst du mit einem Finger, mit zwei Fingern zoomst und verschiebst du gleichzeitig. Am Computer zoomen Mausrad und Regler. In Mitteilungen erscheint immer das ganze Bild. Hochgeladene Bilder werden verkleinert und neu gespeichert, Aufnahmeort und andere Zusatzdaten fallen dabei weg.

Bilder von OpenPlantbook lädt der Browser direkt von dort. Quelle und Lizenz stehen beim Bild.

## Anzeige

![Einstellungen der Anzeige mit Vorschau](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/display-de.jpg)

Für jede Pflanze einstellbar, mit Vorschau: ausführlich oder kompakt, Bild, lateinischer Name, Einheiten, grosser Wert, Balken, welche Werte in welcher Reihenfolge, Akku, Zusatzwerte aus beliebigen Entitäten, wann der Knopf "Gegossen" erscheint und die Farbe.

**Der Ring um das Bild** zeigt den grossen Wert, gleich eingefärbt wie der Balken:

- **Füllstand:** voll beim Maximum, leer beim Minimum. Ein leerer Ring mit Giesskanne heisst: jetzt giessen. Ohne Sensor läuft er bis zum nächsten Giessen nach Zeitplan leer.
- **Tage:** jeder Strich ist ein Tag bis zum Giessen, höchstens 14. Ohne Schätzung und bei anderen Messwerten erscheint der Füllstand.
- **Bogen:** wie der Balken, links zu tief, oben gut, rechts zu hoch. Der Punkt ist der Messwert. Ohne Sensor erscheint der Füllstand.

**Kompakt** zeigt für den grossen Wert einen Balken mit beiden Grenzen und den Abstand in Worten, zum Beispiel "noch 8 % · Giessen in etwa 3 Tagen". Im letzten Zehntel des guten Bereichs wird er gelb, darunter orange.

### Standard für alle Karten

![Standard für das Kartendesign mit Vorschau](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/cards-de.jpg)

Das Zahnrad oben im Panel, Reiter "Karten", legt das Design für alle Karten fest. Jede Karte folgt ihm oder hat ein eigenes:

- **Folgt dem Standard:** Eine Änderung gilt, sobald du speicherst. Neue Pflanzen folgen immer.
- **Eigenes Design:** In den Einstellungen der Pflanze unter "Anzeige" mit "Anpassen". "Auf Standard" verwirft es.
- **"Standard auf alle anwenden":** verwirft jedes eigene Design auf einmal, nach einer Rückfrage.

Farbe und Zusatzwerte gehören immer zur einzelnen Pflanze. Karten im Dashboard mit eigener Anzeige bleiben, wie sie sind.

## Reihenfolge

Der Knopf mit den Pfeilen oben im Panel schaltet das Ordnen ein. Am Griff verschiebst du Pflanzen innerhalb ihres Bereichs und ganze Bereiche, mit dem Finger, der Maus oder den Pfeiltasten. Die Bereiche von Home Assistant bleiben, wie sie sind.

## Übersicht einer Pflanze

Antippen einer Pflanze öffnet ihr Fenster, für alle Benutzer. Zuerst kommt die Übersicht mit Zustand, Messwerten und Aufgaben. Unter "Was hast du gemacht?" trägst du ein: "Gegossen" und "Gedüngt" gelten sofort, bei "Nachtragen" wählst du zuerst das Datum. Was fällig ist, ist farbig ausgefüllt. Ein Tipp auf einen Messwert zeigt dessen Statistik.

## Statistik

Der zweite Reiter im Fenster. Oben wählst du den Messwert oder "Giessen", darunter den Zeitraum, von 24 Stunden über 30 Tage, 3 und 6 Monate bis zu einem Jahr. Bis 6 Monate zeigt der Verlauf ein Mittel je Stunde, soweit Home Assistant es hat, beim Jahr eines je Tag. Die Grafiken bauen sich bei jeder Auswahl neu auf:

- **Verlauf** mit dem guten Bereich. Bei der Bodenfeuchte zeigt ein Tropfen, wann gegossen wurde. Er steht an der Spitze des Anstiegs, auch wenn "Gegossen" erst Stunden später gedrückt wurde; im Protokoll bleibt die Zeit des Eintrags.
- **Im guten Bereich:** Anteil der Zeit, gemessen an den heutigen Grenzwerten. Bei der Helligkeit fehlt er, weil es nachts immer dunkel ist.
- **Tiefster und höchster Wert** je Stunde, Tag, Woche oder Monat.
- **Giessen:** wie viele Tage dazwischen lagen, aus dem Protokoll.

Tiefster Wert, Durchschnitt und höchster Wert unter dem Verlauf gelten für den gewählten Zeitraum, mit Datum. Ab 30 Tagen zeigt die Linie das Mittel je Stunde, bei einem Jahr je Tag. Das helle Band dahinter reicht vom tiefsten bis zum höchsten Wert, so sind auch kurze Ausschläge zu sehen. Zwei Kreise markieren den tiefsten und den höchsten.

![Statistik einer Pflanze](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/detail-de.jpg)

Daneben stehen Protokoll und Pflege. Die Einstellungen öffnet nur das Zahnrad.

## Gegossen

Der Knopf steht allen Benutzern zur Verfügung. Er sagt immer, was du getan hast: "Gegossen", "Gedüngt", "Umgetopft" oder bei eigenen Aufgaben deren Namen, etwa "Blätter abwischen erledigt".

**Rückgängig:** Nach dem Tipp wird derselbe Knopf zu "Rückgängig", auf der Kachel, auf der Karte und im Fenster. Ein Tipp darauf stellt alles her wie zuvor: Zeiten, offene Erinnerungen und "Später erinnern". Ist noch eine andere Aufgabe fällig, stehen beide Knöpfe nebeneinander. "Rückgängig" bleibt, bis du die Seite neu lädst oder nochmals gegossen wird, höchstens 12 Stunden. Danach geht es im Protokoll.

Auch Zurücknehmen können alle Benutzer, im Protokoll sogar das "Gegossen" von anderen und vom Sensor erkanntes. Düngen und alle anderen Aufgaben tragen nur Administratoren ein und nehmen sie zurück. In einer Mitteilung gibt es kein "Rückgängig", dafür im Protokoll.

Mehrmals "Gegossen" innert einer Minute zählt einmal, auch wenn es an verschiedenen Orten gedrückt wird. Nach dem Zurücknehmen im Protokoll geht es sofort wieder.

## Dashboard-Karte

Dashboard bearbeiten, "Karte hinzufügen", nach dem Namen der Pflanze oder "Open Plantbook" suchen. Die Karte übernimmt die Anzeige aus dem Panel oder hat eine eigene.

```yaml
type: custom:open-plantbook-card
device_id: 0123456789abcdef0123456789abcdef
```

Fehlt die Karte nach einem Update, die Seite neu laden, in der App unter "Companion App" > "Fehlerbehebung" den Frontend-Cache leeren.

## Giessen automatisch erkennen

Als gegossen gilt eine Pflanze, wenn die Bodenfeuchte innert vier Stunden deutlich steigt, oder um mindestens 5 Prozentpunkte, wenn die Erde vorher zu trocken war und danach wieder im guten Bereich liegt. Auch ein plötzlicher Sprung zählt: Beim Giessen schnellt der Wert oft hoch, fällt innert Minuten zurück und bleibt nur wenige Punkte höher. Dafür muss er auf einmal um etwa 70 % der Schwelle steigen und eine halbe Stunde lang mindestens 3 Punkte höher bleiben.

**Was "deutlich" heisst, lernt jede Pflanze selbst.** Bei der einen hebt Giessen den Wert um 8 Punkte, bei der nächsten um 50. Unter "Sensoren" > "Giessen" steht darum "Automatisch": Beim Start von Home Assistant, danach einmal am Tag und sofort bei einem neuen Sensor durchsucht die Integration den Verlauf der letzten 180 Tage und legt die Schwelle zwischen das übliche Giessen und die Schwankungen ohne Wasser, etwa durch Sonne auf dem Sensor. Darunter steht, was sie gelernt hat, woraus und wann zuletzt. "Jetzt neu lernen" stösst es von Hand an, "So funktioniert die Erkennung" klappt die Erklärung auf. Solange weniger als zwei Wassergaben im Verlauf sind, gelten 10 Punkte. Mit "Eigener Wert" legst du die Schwelle selbst fest.

Damit ein einzelner falscher Wert nicht zählt:

- Mindestens **drei Messwerte hintereinander** müssen höher sein, über mindestens 10 Minuten.
- Fällt einer zurück, beginnt die Prüfung von vorn.
- Wird der Sensor nur herausgezogen und wieder eingesteckt, zählt das nicht: Verglichen wird mit dem Stand, bevor er in der Luft war, auch nach Stunden.
- Meldet der Sensor nach dem Anstieg nichts mehr, gilt der Wert erst nach zwei Stunden.
- Wählst du einen anderen Sensor, beginnt der Vergleich neu.

Danach endet die Erinnerung, die Meldung verschwindet von den Telefonen, der Zeitplan beginnt neu, und im Protokoll steht "erkannt" mit den Werten vorher und nachher. War es falsch, nimmst du es im Protokoll zurück. Die Anzahl Messwerte stellst du je Pflanze unter "Sensoren" > "Giessen" ein, die Erkennung lässt sich auch ausschalten.

### Früheres Giessen erkennen

Der Knopf "Früheres Giessen erkennen" wendet dieselbe Prüfung auf die gespeicherten Messwerte an, höchstens ein Jahr zurück. Zuerst lernt die Pflanze neu, ab welchem Anstieg es Giessen ist, auch gleich nach dem Hinzufügen. Die Funde sagen, welcher Wert galt. Reicht der Verlauf zum Lernen nicht, zeigt sie jeden Anstieg ab 5 Punkten: lieber einen zu viel, denn du wählst aus. Sind es danach mindestens zwei, lernt sie aus deiner Auswahl. Für alle Pflanzen auf einmal steht der Knopf unter Zahnrad > "Allgemein" > "Giessen", für eine in ihren Einstellungen unter "Sensoren" > "Giessen" und in ihrer Statistik unter "Giessen". Du siehst jeden Fund mit Zeitpunkt und Werten, schaltest Falsches aus und trägst den Rest ein. In der Statistik daneben trägst du mit "Nachtragen" ein einzelnes Giessen von Hand ein. Beides können nur Administratoren. Ein Datum vor der letzten Erledigung steht nur im Protokoll und ändert weder "Zuletzt" noch den Zeitplan, auch bei Umtopfen, Zurückschneiden und eigenen Aufgaben.

- Einzelne Messwerte bewahrt Home Assistant ab Werk zehn Tage auf, davor nur ein Mittel je Stunde. Älteres Giessen wird darum weniger sicher erkannt.
- Steckte der Sensor früher in einem anderen Topf, gehören diese Funde nicht zu dieser Pflanze.

### Daten exportieren

Unter Zahnrad > "Allgemein" > "Giessen" speicherst du die Messwerte ausgewählter Pflanzen als Datei, um damit die Erkennung des Giessens und die Schätzung der Tage zu prüfen. Nur Administratoren können das.

1. Pflanzen wählen, "Weiter".
2. Zu jedem Anstieg der Bodenfeuchte sagen, ob es Giessen war. Auch knappe Anstiege stehen da, die nicht als Giessen zählten: Sie zeigen, ob die Schwelle stimmt. Was du nicht sicher weisst, lässt du auf "Weiss nicht". Die Filter darüber zeigen nur Offenes oder nur eine Pflanze. Von Hand Eingetragenes ist schon beantwortet. Fehlt ein Giessen, trag es vorher in der Statistik nach.
3. "Exportieren". Am Telefon öffnet sich das Menü "Teilen", am Computer wird die Datei heruntergeladen.

- **Enthalten:** Bodenfeuchte (30 Tage einzeln, davor bis ein Jahr als Stundenmittel, soweit Home Assistant sie hat), Temperatur, Luftfeuchte, Helligkeit und Leitfähigkeit als Stundenmittel, Giessen, Düngen und Umtopfen, Grenzwerte, Einstellung der Erkennung, Art und deine Antworten.
- **Nicht enthalten:** Namen von Pflanzen, Bereichen und Personen, Empfänger, Entity-IDs, Bilder und Zugangsdaten.
- Die Integration sendet nichts. Die Giesszeiten verraten aber ungefähr, wann jemand zu Hause war: Gib die Datei nur weiter, wem du das sagen würdest.

## Tage bis zum Giessen

Kachel, Karte und Statistik zeigen, in wie vielen Tagen die Bodenfeuchte voraussichtlich den Mindestwert erreicht. Die Statistik nennt dazu, mit wie viel Verlust pro Tag gerechnet wird, und wenn er sich eingrenzen lässt den Bereich, in dem es am ehesten liegt. Gerechnet wird mit den Messwerten der letzten 120 Tage:

- Wie viel verliert dieser Topf am Tag, je nachdem, wie feucht die Erde ist? Neues zählt mehr als Altes.
- Geht es in den letzten Tagen schneller oder langsamer als üblich? Darin steckt das Wetter. Wie viel das zählt, lernt jeder Topf selbst: Hielten Abweichungen bei ihm bisher nicht an, zählen sie wenig.
- Wie lange dauerten frühere Trocknungen dieses Topfs? Waren sie jedes Mal schneller oder langsamer als gerechnet, wird die Zahl korrigiert.
- Giessen gilt nicht als Trocknen, auch kleine Mengen und Einträge im Protokoll. Ebenso wenig ein gezogener Sensor oder Sonne darauf.
- War die Erde noch nie so trocken wie der Mindestwert, gilt für das unbekannte Stück der Verlust an der trockensten bekannten Stelle.

Die Zahl rechnet mit dem Stand des letzten Tages, darum springt sie nicht mit jedem einzelnen Prozent. Gelernt wird jede Stunde und kurz nach jedem Giessen. Schlägt das Wetter um, braucht die Schätzung einige Tage, bis sie nachkommt. Eine Wettervorhersage fliesst nicht ein.

Keine Zahl gibt es in den ersten zwei bis drei Tagen einer neuen Pflanze und solange die Feuchte nach dem Giessen noch steigt. Ein breiter Bereich heisst: Dieser Topf trocknet unregelmässig oder ist noch wenig bekannt.

## Mitteilungen

Das Zahnrad oben im Panel öffnet, was fürs ganze Haus gilt: Empfänger, Meldungen, Zeiten, Karten und Allgemein. "Meldungen" enthält die Standardwerte und ist in "Empfänger", "Was", "Wiederholen" und "Text" aufgeteilt. Dort steht "Ab Werk" oder "Geändert", "Zurücksetzen" holt die Werte ab Werk zurück. "Speichern" lässt das Fenster offen.

Jede Pflanze übernimmt den Standard oder hat eigene Werte. Auch dort steht, was gilt; "Auf Standard" setzt zurück.

### Empfänger

![Eigene Gruppen, Telefone und Notify-Gruppen](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/recipients-de.jpg)

| Art | Knöpfe | Wozu |
|---|---|---|
| Telefon | ja | eine Person |
| Eigene Gruppe | ja | einmal anlegen, bei jeder Pflanze wählen |
| Notify-Gruppe, z. B. `notify.group_all_mobile` | nein | bestehende Gruppen weiterverwenden |

Knöpfe wirken nur für Benutzer, denen ein Telefon unter den Empfängern gehört. Bei Notify-Gruppen verrät Home Assistant nicht, wer dazugehört, darum kommen sie dort ohne Knöpfe.

### Was gemeldet wird

Unter "Mitteilungen" hat jede Pflanze einen Schalter je Messwert, dazu für schwachen Akku, ausgefallenen Sensor und fällige Aufgaben. So meldet sich eine Pflanze zum Beispiel bei der Bodenfeuchte, aber nicht bei der Temperatur. Der Stift öffnet die Einzelheiten: unter dem Minimum, über dem Maximum oder beides, und nach welcher Dauer.

- Was aus ist, wird nicht gemeldet und zählt nicht als Problem. Im Panel bleibt der Wert farbig, eine fällige Aufgabe bleibt sichtbar.
- Ein eigener Schalter betrifft nur diesen Messwert. Alle anderen folgen weiter dem Standard.
- Ein Wert, der um die Grenze schwankt, meldet sich nicht jedes Mal neu.
- **Akku schwach** und **Sensor ausgefallen** kommen je einmal. Ein ausgefallener Sensor gilt weder als "alles gut" noch als "zu trocken".
- Entfernst du einen Sensor, endet sein Problem ohne Mitteilung. Im Protokoll steht "vorbei", ohne Wert.

### Zeiten je Person

Unter "Zeiten" stehen der Standard für alle und jede Person, der ein Telefon mit der Home Assistant App gehört. Antippen öffnet die Zeiten, "Speichern" gilt sofort und führt zurück zur Liste. "Wie Standard" verwirft die eigenen Zeiten.

![Zeiten: Standard und Personen](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/times-de.jpg)

Der Strahl ist der Tag von 0 bis 24 Uhr: Jede Glocke ist eine Meldung, dunkel mit Mond ist die Ruhezeit. Eine graue Glocke liegt in der Ruhezeit, ihre Meldung kommt erst danach. Personen ohne eigene Zeiten haben keinen Strahl, für sie gilt der oberste.

- **Zu festen Zeiten:** ab Werk 09:00 und 18:00, bis zu zwölf Uhrzeiten. Kälte und Hitze warten auf Wunsch nicht darauf. Gesendet wird innert einer Minute.
- **Sofort:** Jede Meldung kommt, sobald sie fällig ist.
- **Ruhezeit:** ab Werk 21:30 bis 07:30. Was sich ansammelt, kommt danach einmal.
- **Sammelmeldung:** Ab zwei Pflanzen steht eine Meldung statt vieler auf dem Telefon. Abschaltbar.

Notify-Gruppen und Telefone ohne eindeutigen Benutzer folgen dem Standard.

### Knöpfe

- **"Gegossen"** oder **"Erledigt"** trägt ein, was die Meldung verlangt, und entfernt sie auf allen Telefonen.
- **"Später erinnern"** verschiebt um 3 Stunden, für alle Empfänger. Einstellbar unter "Zeiten".

### Text und Bild

![Text mit Bausteinen und Vorschau](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/message-de.jpg)

Ohne eigenen Text steht der Satz da, der zum Problem passt. Sonst schreibst du selbst und fügst Bausteine ein: Pflanze, Bereich, Messwert, Sollwert, letzte Bewässerung. "Test senden" schickt den jetzigen Entwurf sofort, ohne Knöpfe.

Für das Bild braucht das Telefon eine von aussen erreichbare Adresse von Home Assistant. Bilder von OpenPlantbook lädt es direkt dort.

Das runde Symbol des Absenders ist ebenfalls das Bild der Pflanze, bei eigenen Fotos der gewählte Ausschnitt. Ohne Bild steht dort ein Pflänzchen auf der Farbe der Pflanze. Eine Sammelmeldung zeigt das erste vorhandene Bild. "Bild der Pflanze mitschicken" schaltet beide Bilder aus.

## Erinnerungen

- **Solange das Problem besteht:** ab Werk alle 24 Stunden, höchstens drei Mal. Oder ohne Ende: "Bis wieder in Ordnung".
- **Nach Zeitplan:** giessen, düngen, umtopfen, zurückschneiden oder eigene Aufgaben. Das geht auch ohne Sensor.

"Neue Erinnerung" fragt der Reihe nach: was, wie oft (alle 1 bis 1095 Tage), ab wann und für welche Pflanzen. Oben steht immer der ganze Satz, zum Beispiel "Jeden Monat düngen: Monstera und Farn. Das erste Mal heute." Antippen in der Liste öffnet dasselbe Fenster zum Ändern oder Entfernen.

![Neue Erinnerung für mehrere Pflanzen](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/reminder-de.jpg)

- **Mehrere Pflanzen:** Name, Abstand und Winterpause gelten gemeinsam und stehen bei jeder dieser Pflanzen. "Erledigt" zählt je Pflanze. "Entfernen" gilt für alle; soll die Erinnerung nur bei einer enden, wählst du diese Pflanze ab.
- **Termin:** Zuerst gilt der gewählte Tag, danach der Abstand ab der letzten Erledigung. Ein neuer Termin unter "Nächstes Mal?" gilt für alle gewählten Pflanzen.
- **Winterpause:** Von November bis Februar kommt nichts. Was in diese Zeit fiele oder bei ihrem Beginn noch offen war, ist am 1. März fällig.
- Im Fenster einer Pflanze wird eine Erinnerung sofort gespeichert, unabhängig vom Knopf "Speichern" unten.

## Pflegetipps übersetzen

OpenPlantbook liefert die Pflegetipps auf Englisch. Unter Zahnrad > "Allgemein" > "OpenPlantbook" lässt du sie mit einer KI aus Home Assistant in die Sprache deines Panels übersetzen. Ab Werk ist das aus.

- Es braucht eine Integration in Home Assistant, die KI-Aufgaben anbietet (`ai_task`). Du wählst eine bestimmte oder die in Home Assistant bevorzugte.
- Gesendet werden nur der lateinische Name der Art und ihre Tipps. Jede Art wird einmal übersetzt und dann behalten. Je nach KI kostet das etwas.
- Schlägt es fehl, bleibt das Original stehen. Versucht wird es erst wieder auf Knopfdruck oder nach einem Neustart.
- Im Reiter "Pflege" steht, dass der Text von einer KI stammt. "Original anzeigen" zeigt den englischen Text. Eine KI kann sich irren.

## Entitäten

Für jede Pflanze gibt es ein Gerät. Die Kennungen sind in jeder Sprache gleich.

| Entität | Inhalt |
|---|---|
| `sensor.plant_<name>_status` | `ok`, `problem`, `no_data` |
| `sensor.plant_<name>_reason` | wichtigster Grund, z. B. `moisture_low`; alle als Attribut |
| `binary_sensor.plant_<name>_problem`, `_care_due` | für einfache Automationen |
| `number.plant_<name>_<messwert>_min`, `_max` | Grenzwerte, einstellbar, auch für normale Benutzer |
| `sensor.plant_<name>_last_watered`, `_last_fertilized`, `_next_care` | Zeitpunkte |
| `button.plant_<name>_watered`, `_fertilized` | bestätigen |
| `sensor.plant_<name>_card` | Daten der Dashboard-Karte |
| `todo.plant_care` | was gerade zu tun ist, für alle Pflanzen. Abhaken heisst erledigt, auch für normale Benutzer |

Dazu kommen Zähler fürs ganze Haus: Pflanzen mit Problem, ohne Messwerte und mit fälliger Pflege.

## Neben dem Plant Monitor

Beide Integrationen laufen nebeneinander, diese ändert nichts an fremden Entitäten. Einen Import gibt es noch nicht: Pflanzen legst du neu an und wählst dieselben Sensoren. Schalte dann die Automationen der alten Lösung aus, sonst meldet sich beides.

## Grenzen

- **Zustellung:** Die Integration erfährt, ob die Mitteilung übergeben wurde, nicht ob sie ankam. Einen Fehler beim Push-Dienst schreibt Home Assistant nur ins Log.
- **Telefon nicht erreichbar:** Scheitert die Übergabe sicher, versucht es die Integration nach 5 Minuten, 15 Minuten und einer Stunde nochmals. Ohne Sammelmeldung kommt nur wieder, was selbst scheiterte. Antwortet das Telefon gar nicht, kam die Mitteilung vielleicht an, und sie wird nicht wiederholt.
- **iPhone:** Laut Doku der App lassen sich Meldungen nur entfernen, wenn die App vor Kurzem benutzt wurde.
- **Absturz beim Senden:** Zuerst wird gespeichert, dann gesendet. Im Zweifel fällt eine Mitteilung aus, statt doppelt zu kommen. Die nächste Erinnerung kommt trotzdem.
- **Leitfähigkeit** wird nur beurteilt, wenn die Erde feucht genug ist. In trockener Erde messen die Sensoren zu tief.
- **Regen** auf dem Balkon zählt als Giessen.
- **Nach dem Start** gilt bis zu 10 Minuten der letzte bekannte Stand, bis die Sensoren sich melden.
- **Gruppen aus der Oberfläche** von Home Assistant nehmen nur Text an und stehen nicht zur Wahl. Notify-Gruppen aus der Konfigurationsdatei gehen.
- **Die Statistik der Messwerte** kommt aus der Datenbank von Home Assistant und reicht so weit wie sie.

## Sicherheit

- Im Panel dürfen alle Benutzer ansehen und "Gegossen" eintragen oder zurücknehmen, alles andere nur Administratoren. Das prüft der Server bei jedem Befehl. Empfänger, Gruppen und Namen von Personen bekommen andere gar nicht zu sehen.
- Die Entitäten folgen den Rechten von Home Assistant: Auch normale Benutzer können dort die Grenzwerte ändern, Aufgaben in der Aufgabenliste abhaken und die Knöpfe "Gegossen" und "Gedüngt" drücken.
- Die Zugangsdaten zu OpenPlantbook stehen nur im Eintrag der Integration, dort im Klartext wie bei jeder Integration. Sie erscheinen nie im Panel, in Zuständen oder im Log.
- Eigene Bilder gibt es nur mit Anmeldung oder über eine signierte, kurz gültige Adresse. Für Mitteilungen lädt sie die App von Home Assistant mit der Anmeldung des Telefons.
- An OpenPlantbook gehen nur deine Suche und die gewählte Art, keine Messwerte. Beim Laden der Bilder sieht der Dienst die IP-Adresse des Geräts, das sie anzeigt.
