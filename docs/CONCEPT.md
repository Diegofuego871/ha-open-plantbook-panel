# Konzept

Stand 2026-12-26. "Annahme" heisst: begründet, aber nicht belegt.
Mockup zum Ausprobieren: [mockups/grundlage-v1](mockups/grundlage-v1/README.md).

## Ziel

Eine Installation statt drei. Sie ersetzt Plant Monitor (mit Flower Card) und die OpenPlantbook-Integration, kann aber daneben laufen. Einrichten ohne YAML.

## Entscheide (2026-12-26)

| Thema | Entscheid | Von |
|---|---|---|
| Varianten im Mockup | überall A, "Sensoren und Grenzwerte" B (getrennt), seit 0.9.0 je ein Unterreiter | Nutzer |
| Lichtsumme (DLI), VPD, Vorhersage, Upload | nicht in 1.0. DLI, VPD und Vorhersage in 1.1, Upload in 1.2 (Vorhersage seit 0.3.0) | Empfehlung, Nutzer hat nicht widersprochen |
| "Gegossen" im Panel | jeder Benutzer (Entscheid 2026-12-26). Alles andere nur Administratoren. Der Knopf wird danach zu "Rückgängig" statt vorher zu fragen. Zurücknehmen darf "Gegossen" ebenfalls jeder Benutzer, auch das von anderen und im Protokoll (Entscheid 2026-12-27). Der Knopf in der Mitteilung geht für jeden Empfänger | ebenso |
| Entitäten zum Bedienen | Grenzwerte (`number`), Aufgabenliste (`todo`) und die Knöpfe "Gegossen" und "Gedüngt" (`button`) folgen den Rechten von Home Assistant: Jeder normale Benutzer kann sie bedienen, auch wenn dasselbe im Panel nur Administratoren können. Keine eigene Sperre (Entscheid 2026-12-27) | Nutzer |
| Bilder von OpenPlantbook | direkt laden, nicht kopieren. Deren Bildserver sieht dabei die IP-Adresse des Browsers oder Telefons | ebenso |
| Name "Open Plantbook Panel" | behalten, mit Hinweis "inoffizielles Projekt" | ebenso |

## Aufbau

Ein einziger Konfigurationseintrag. Er enthält nur die Zugangsdaten zu OpenPlantbook, und auch die sind freiwillig. Pflanzen und Einstellungen liegen in einem eigenen Speicher (`Store`): Speichern lädt die Integration nicht neu, Entitäten kommen und gehen im laufenden Betrieb.

Verworfen: ein Eintrag oder Untereintrag je Pflanze. Beides führt Einstellungen über die Dialoge von Home Assistant statt über das Panel und lädt bei jeder Änderung neu.

| Datei | Aufgabe |
|---|---|
| `config_flow.py` | Assistent: mit OpenPlantbook verbinden (Schritt für Schritt erklärt), ändern, erneuern, oder ohne Konto |
| `settings.py` | Pflanzen, Gruppen, Standardwerte, Anzeige: Schema, Speicher, Vererbung |
| `readings.py` | Messwerte lesen, Einheiten umrechnen, Ausfall erkennen |
| `judge.py` | Beurteilen: Grenzwert, Hysterese, Dauer, Giessen erkennen. Ohne Home Assistant testbar |
| `past.py` | Früheres Giessen in den gespeicherten Messwerten suchen, mit derselben Prüfung wie `judge.py` |
| `export.py` | Messwerte und Giessen ohne Namen für eine Datei zum Weitergeben |
| `forecast.py` | Tage bis zum Giessen schätzen |
| `threshold.py` | Schwelle für das Giessen je Sensor aus dem Verlauf lernen |
| `state.py` | Laufzeitstand: Probleme, Erledigungen, Ausfälle. Getrennt von den Einstellungen |
| `tracker.py` | Verfolgt jede Pflanze: Probleme mit Beginn, Ausfall, Giessen, Aufgaben |
| `manager.py` | Verbindet alles, führt Geräte nach, Stand für offene Panels |
| `book.py` | OpenPlantbook: Hülle um das SDK, Zwischenspeicher, Kontingent |
| `translate.py` | Pflegetipps mit einer KI-Aufgabe von Home Assistant übersetzen, einmal je Art und Sprache |
| `pictures.py` | Eigene Bilder prüfen, verkleinern, ausliefern |
| `entity.py`, `sensor.py`, `binary_sensor.py`, `number.py`, `button.py`, `todo.py` | Entitäten |
| `notifier.py`, `schedule.py` | Was wann an wen geht; Uhrzeiten und Ruhezeit |
| `phones.py`, `calls.py` | Telefone, Gruppen und ihre Benutzer; Aufruf mit Zeitlimit |
| `texts.py`, `content.py` | Texte in zwei Sprachen, Bausteine |
| `log.py` | Protokoll je Pflanze, ein Jahr, höchstens 1000 Einträge |
| `websocket_api.py`, `panel.py`, `panel/*.js` | Befehle, Panel, Karte |

## Datenmodell

```
Pflanze   id, Name, Bereich, Art (pid), Bild {Quelle, Adresse, Ausschnitt}
          sensors {Messwert: Entität}      je Messwert frei wählbar, auch aus verschiedenen Geräten
          battery [Entität]                mehrere möglich, der schwächste zählt
          limits {Messwert: [min, max]}
          detect, detect_points, detect_confirm      Giessen erkennen: ja oder nein, ab wie vielen Punkten, durch wie viele Meldungen bestätigt
          show {Zusatzwerte, Farbe}        immer je Pflanze
          own {recipients?, rules?, repeat?, text?, show?}      nur was vom Standard abweicht
          tasks [{Kennung, Art, Name, alle N Tage, Winterpause}]      dieselbe Kennung bei mehreren Pflanzen: eine gemeinsame Aufgabe. Zuletzt und erster Termin je Pflanze
          watered, fertilized
Gruppe    id, Name, Telefone
Haus      Standardwerte (recipients, rules, repeat, text, show), Zeiten {Uhrzeiten, Ruhezeit, Sammelmeldung}, "Später erinnern"
          people {Benutzer: eigene Zeiten}, general {übersetzen, welche KI, Sprache}
Meldung   je Pflanze und Grund: Zustand, seit wann; gemeldet am und Anzahl je Empfänger. Dazu, was auf welchem Telefon steht
```

- **Messwerte:** Bodenfeuchte, Leitfähigkeit, Bodentemperatur, Temperatur, Luftfeuchte, Helligkeit, CO₂. Alle freiwillig.
- **Sensor wählen:** Jeder Messwert hat seine eigene Auswahl. "Aus Gerät übernehmen" gibt es getrennt für "Erde" und "Raumklima" und füllt nur vor. Fehlt einem Sensor die passende Geräteklasse, zeigt "Alle anzeigen" ihn trotzdem.
- **Umbenannte Entität:** Gespeichert wird die Entity-ID, denn Sensoren aus YAML haben keine Kennung in der Registry. Umbenennungen führt die Integration nach.
- **Name und Bereich** stehen am Gerät. Wird es in Home Assistant umbenannt, übernimmt das Panel den Namen. Entity-IDs bleiben.
- **Karte:** Übernimmt die Anzeige aus dem Panel oder hat eine eigene Auswahl je Karte.

### Vererbung

Standardwerte gelten für das Haus, eine Pflanze übersteuert blockweise: Empfänger, Erinnerung, Text, Kartendesign. Beim Anpassen wird der Standard kopiert. Spätere Änderungen am Standard erreichen diese Pflanze dann nicht mehr. Regeln gelten feiner, je Messwert: Gespeichert wird nur, was abweicht, der Rest folgt weiter dem Standard (Entscheid des Nutzers "Schalter je Messwert"). Darum steht an jedem Block "Standard" oder "Eigene Werte", mit "Auf Standard" zum Zurücksetzen, und unter "Standard" steht, welche Pflanzen abweichen.

**Kartendesign** (Wunsch des Nutzers): "Standard auf alle anwenden" verwirft das eigene Design aller Pflanzen. Farbe und Zusatzwerte sind ausgenommen, denn sie unterscheiden die Karten und nennen bestimmte Entitäten. Bis 0.2.1 hatte jede Pflanze ihre ganze Anzeige für sich: Beim ersten Start wird die häufigste zum Standard, Abweichungen bleiben als eigenes Design. Der Speicher trägt seither Fassung 2. Eine ältere Version verweigert ihn, statt Pflanzen mit unbekannten Angaben als beschädigt fallen zu lassen.

Uhrzeiten, Ruhezeit und Sammelmeldung gelten je Person, nicht je Pflanze (Entscheid des Nutzers): Eine Sammelmeldung über Pflanzen mit verschiedenen Zeiten wäre nicht möglich. Wem ein Telefon gehört, sagt die App-Registrierung. Notify-Gruppen und Telefone ohne eindeutigen Benutzer folgen dem Standard. "Später erinnern" gilt weiter für alle.

### Entitäten je Pflanze

Entity-IDs entstehen aus einem festen englischen Schlüssel, z. B. `sensor.plant_monstera_status`. Nachgesehen in Home Assistant 2026.12.1: Eine Entität darf ihre Entity-ID vorschlagen, wenn sie gültig ist und die richtige Domain hat.

| Entität | Inhalt |
|---|---|
| `sensor.plant_<name>_status` | `ok`, `problem`, `no_data` |
| `sensor.plant_<name>_reason` | wichtigster Grund, z. B. `moisture_low`; alle Gründe als Attribut |
| `binary_sensor.plant_<name>_problem`, `_care_due` | für einfache Automationen: ein Problem, eine fällige Aufgabe |
| `number.plant_<name>_<messwert>_min` / `_max` | Grenzwerte, nur für zugeordnete Messwerte |
| `sensor.plant_<name>_last_watered`, `_last_fertilized`, `_next_care` | Zeitpunkte |
| `button.plant_<name>_watered`, `_fertilized` | bestätigen, auch von der Karte |
| `sensor.plant_<name>_card` | Daten für die Karte, wie im V-ZUG Panel |

Dazu ein Gerät fürs Haus: Pflanzen mit Problem, Pflanzen mit fälliger Pflege, Pflanzen ohne Daten, Aufgabenliste (`todo`). Messwerte werden nicht als eigene Entitäten gespiegelt: Sie stehen schon beim Sensor, eine Kopie verdoppelte nur die Datenbank.

## Meldungslogik

Ein Programmende ist ein Zeitpunkt, der Zustand einer Pflanze hält Tage an. Darum gibt es keine Meldung je Ereignis, sondern je Pflanze und Grund einen Zustand:

```
gut ──Grenze verletzt──> wartet ──Dauer um──> gemeldet ──wieder gut──> gut
                           │                     │
                           └──wieder gut──> gut  └──Erinnerung nach Abstand, bis Höchstzahl
```

- **Status und Mitteilung sind zweierlei.** Der Status wechselt sofort mit dem Grenzwert, die Mitteilung kommt erst nach der eingestellten Dauer. Was unter "Was gemeldet wird" aus ist, gilt auch nicht als Problem, wird auf der Karte aber gefärbt.
- **Hysterese:** Zurück auf "gut" erst, wenn der Wert die Grenze deutlich hinter sich hat: 5 % der Spanne zwischen Minimum und Maximum, bei Bodenfeuchte mindestens 2 Punkte, bei Temperatur mindestens 0.5 °C. Gilt auch, solange erst gewartet wird.
- **Ausfall:** `unavailable`, `unknown`, kein Zahlenwert, unmöglicher Wert oder 24 Stunden ohne neue Meldung des Geräts. Aussetzer unter 10 Minuten werden überbrückt. Danach friert die Beurteilung ein: kein "gut", kein "zu trocken", keine Erinnerung zu diesem Messwert. Status `no_data`, sofern kein anderer Messwert ein Problem hat. Nach der eingestellten Dauer (ab Werk 12 Stunden) kommt eine eigene Mitteilung. Verglichen wird `last_reported`, nicht `last_changed`: Ein gleichbleibender Wert ist kein Ausfall.
- **Sensor entfernt:** Ein laufendes Problem endet damit. Im Protokoll steht "vorbei" ohne Wert, die Mitteilung verschwindet, eine neue gibt es dazu nicht.
- **Akku:** eigene Mitteilung unter dem Grenzwert (ab Werk 15 %), einmal, bis der Akku wieder mindestens 10 Punkte darüber liegt.
- **Leitfähigkeit** hängt von der Feuchte ab und sinkt in trockener Erde. Sie wird nur beurteilt, wenn die Bodenfeuchte mindestens 10 Punkte über dem Minimum liegt.

### Giessen erkennen

Als gegossen gilt ein Anstieg der Bodenfeuchte von

- mindestens der **Schwelle innert 4 Stunden** (je Pflanze gelernt, ohne Verlauf 10 Prozentpunkte), oder
- mindestens **5 Prozentpunkten**, wenn die Erde vorher zu trocken war und nachher über Minimum plus Hysterese liegt, oder
- ein **plötzlicher Sprung, der wenig höher endet:** innert 10 Minuten um 70 % der Schwelle (mindestens 5 Punkte), danach 30 Minuten lang nie weniger als 30 % der Schwelle, mindestens aber 3 Punkte über dem Stand von vorher. Nur in einzelnen Messwerten: Im Stundenmittel sieht eine Stunde Sonne gleich aus.

**Prüfung gegen Fehldeutungen:** Ein höherer Wert allein genügt nie.

- **Mehrere Meldungen hintereinander** (ab Werk 3, je Pflanze 2 bis 10) müssen deutlich über dem Ausgangswert liegen, und der höhere Stand muss mindestens 10 Minuten halten. Gleiche Werte zählen mit, solange der Sensor wirklich neu meldet.
- **Fällt eine Meldung zurück,** beginnt die Prüfung von vorn. Ein Ausreisser zählt so nie.
- **Delle statt Anstieg:** Lag die Feuchte in den vier Stunden vor dem Tief schon fast so hoch, wurde der Sensor herausgezogen und wieder eingesteckt. Das zählt nicht. Der Stand vor der Delle bleibt so lange der Vergleich wie die Delle selbst.
- **Fühler in der Luft:** Fällt der Wert auf einmal um mindestens 5 Punkte auf höchstens 3 %, wird er übergangen. Verglichen wird danach mit dem Stand von vorher, auch nach Stunden.
- **Schweigt der Sensor** nach dem Anstieg (manche melden nur Änderungen), gilt der Wert erst nach 2 Stunden ohne Widerspruch.

Die Prüfung überlebt einen Neustart. Im Protokoll steht: von, auf, und durch wie viele Messwerte bestätigt.

**Begründung:** Übliche Topfsensoren melden ganze Prozente und schwanken um 1 bis 3 Punkte. 10 Punkte liegen klar darüber, Giessen hebt den Wert meist um 15 und mehr. 4 Stunden, weil Wasser im Topf langsam zum Sensor sickert und manche Sensoren selten melden. Die zweite Regel fängt vorsichtiges Giessen auf. Schwelle und Anzahl Meldungen sind je Pflanze einstellbar, die Erkennung abschaltbar.

**Geprüft an vier Töpfen des Nutzers** (Export vom 2026-12-27, 30 Tage einzelne Werte): Fünfmal sprang der Wert um 7 bis 25 Punkte, blieb aber nur 3 bis 9 höher und zählte bisher nicht. Jedes Mal wurde in derselben Minute bei einem anderen Topf ein klares Giessen gemessen oder ein ebensolcher Sprung. Umgekehrt zählte ein herausgezogener Fühler (49, 0, 46 %) vier Stunden später als Giessen, weil nur noch die Null im Fenster lag. Beides ist behoben, und zwei Ausreisser um 7 und 8 Punkte zählen weiterhin nicht. Bestätigt hat der Nutzer die fünf Sprünge nicht einzeln.

**Schwelle aus dem Verlauf** (Wunsch des Nutzers, 2026-12-27): Bei einem Topf hebt Giessen den Wert um 8 Punkte, beim nächsten um 50. `threshold.py` lernt darum je Bodensensor, einmal am Tag und sofort bei einem neuen:

1. Dieselbe Prüfung läuft mit der tiefsten Schwelle (5) über die letzten 180 Tage.
2. Zwischen 10 und 26 Stunden nach jedem Anstieg zeigt sich, was es war. Bleibt mindestens ein Viertel, war es Wasser. Was ein Mensch eingetragen hat, gilt immer als Wasser. Geht der Wert ganz zurück, war es eine Schwankung, etwa Sonne auf dem Sensor. Sie zählt erst ab drei Malen: Einzelne Fälle waren an den echten Töpfen Aussetzer oder Wasser, das gleich ablief.
3. Ziel ist die Hälfte eines eher kleinen Giessens (unteres Viertel), höchstens 15 Punkte, denn auch ein Topf mit grossen Sprüngen bekommt einmal nur einen Schluck. Gibt es Schwankungen, liegt die Schwelle 20 % darüber, bis höchstens 30, sofern das nicht mehr echtes Giessen kostet als es Fehlalarme spart. Ein falsches Giessen wiegt doppelt: Es beendet eine Erinnerung, obwohl die Erde trocken ist. Auch die 5 Punkte der zweiten Regel steigen dann über die Schwankung.
4. Unter zwei Wassergaben und ohne Schwankungen gelten weiter 10 Punkte.

Das Gelernte steht nicht im Speicher, nach einem Neustart wird neu gelernt. Dazu lernt eine Pflanze neu auf Knopfdruck, vor jeder Erkennung von früherem Giessen und nachdem ein Mensch Funde bestätigt hat. Der Zeitpunkt steht im Panel, eine Erklärung lässt sich aufklappen (Wunsch des Nutzers: Transparenz). "Automatisch" ist der Standard, ein eigener Wert geht vor. Beim Update wird automatisch, wer noch den Wert ab Werk hatte (Speicher Fassung 3); wer 10 bewusst gewählt hat, lässt sich davon nicht unterscheiden.

Gemessen an acht echten Töpfen: Die Schwellen liegen zwischen 5 und 15. An den vier Töpfen des Nutzers findet die Erkennung damit 61 statt 54 Wassergaben, an vier fremden 35 statt 34, ohne neuen Fehlalarm, soweit der Verlauf danach das zeigt. In der ersten Hälfte gelernt, geht in der zweiten keine verloren. An nachgestellten Töpfen mit einem Tagesgang von 14 Punkten sinken die Fehlalarme in 60 Tagen von bis zu 29 auf 0. Grenze: Ist die Schwankung so gross wie das Giessen selbst, lässt sich beides nicht trennen, dann wird Giessen übersehen.

**Fehlerfälle:** Sensor umgesteckt oder Batterie gewechselt sieht aus wie Giessen. Nach einer Lücke beginnt der Vergleich darum neu, ebenso wenn ein anderer Sensor gewählt wird (eine blosse Umbenennung zählt nicht), und das Ereignis lässt sich im Protokoll rückgängig machen. Regen auf dem Balkon zählt absichtlich als Giessen.

**Danach:** Erinnerung beendet, Mitteilung auf den Telefonen entfernt, Frist im Zeitplan beginnt neu, Eintrag im Protokoll. "Gegossen" derselben Pflanze innert einer Minute zählt einmal, egal ob im Panel, über die Knopf-Entität, die Aufgabenliste oder eine Mitteilung: Der erste Eintrag gilt, und niemand bekommt einen Fehler. Sonst könnte ein einziger Benutzer das Protokoll verdrängen. Nachgetragenes zählt immer, und nach dem Zurücknehmen geht es sofort wieder. Zurücknehmen stellt den ganzen Stand davor her, auch was schon gemeldet war und "Später erinnern": Sonst käme nach einem Fehltipp sofort alles nochmals. Es geht je Art und Aufgabe beim letzten Eintrag. "Rückgängig" auf dem Knopf kennt nur die Seite, auf der er gedrückt wurde (`lastDone` in `panel/tiles.js`), bis zum Neuladen, höchstens 12 Stunden: Ein Tablet an der Wand lädt nie neu. Meldet jemand "Gegossen" und der Sensor bleibt 12 Stunden zu trocken, beginnt das Problem von vorn.

**Nachträglich:** Reicht der Verlauf zum Lernen nicht, gilt hier die tiefste Schwelle (5) statt der allgemeinen (10): Ein Mensch wählt aus, und aus seiner Auswahl lernt die Pflanze. Laufend bleibt es bei 10, weil dort niemand prüft. `past.py` spielt die gespeicherten Messwerte durch dieselbe Prüfung, 30 Tage einzeln, davor bis ein Jahr als Stundenmittel. Eingetragen wird erst nach Bestätigung, mit dem Beginn des Anstiegs als Zeitpunkt. Die Suche läuft für eine Pflanze oder nacheinander für alle (Wunsch des Nutzers). Was im Protokoll innert 12 Stunden schon steht, kommt nicht nochmals. Ein älterer Eintrag ändert "Zuletzt" und Zeitplan nicht. Das gilt für jede Aufgabe: Eine noch nie erledigte beginnt mit dem Tag des Anlegens und lässt sich davor nachtragen. Ob sie schon erledigt wurde, sagt das Protokoll; reicht es nicht mehr so weit zurück, gilt sie als erledigt.

**Export:** Die Schwellen oben sind an wenigen Töpfen geprüft. Um sie an echten Töpfen zu prüfen, lädt ein Administrator je Pflanze Messwerte und Giessen als Datei herunter (Entscheid des Nutzers, 2026-12-27). Was der Sensor erkannte, beweist nicht, dass er recht hatte: Darum fragt das Panel zu jedem Anstieg "Ja", "Nein" oder "Weiss nicht", auch zu knappen ab 5 Punkten, die nicht zählten. Vorbelegt ist nur, was ein Mensch eingetragen hat. Die Antworten stehen nur in der Datei. `export.py` zählt jedes Feld einzeln auf, ein Test sucht nach Namen und Kennungen. Gesendet wird nichts, und solche Dateien kommen nie in dieses Repository.

### Tage bis zum Giessen

Eine Gerade durch die letzten Werte genügt nicht: Der Tagesgang vieler Sensoren ist grösser als der Verlust eines Tages, viele melden nur ganze Prozente, und kurz nach dem Giessen läuft Wasser von selbst ab. Darum in Schritten (`forecast.py`):

1. **Aufräumen:** Stürze (Fühler gezogen, Aussetzer) und kurze Buckel (Sonne auf dem Sensor) fallen heraus. Giessen trennt die Abschnitte: ein deutlicher Anstieg, ein kleiner oder langsamer gegenüber der gleichen Zeit am Vortag, oder ein Eintrag im Protokoll.
2. **Verluste:** Differenz über je 24 Stunden, in denen nur getrocknet wurde.
3. **Üblich:** eine Gerade je Topf, Verlust nach Feuchte, dazu freies Wasser nach dem Giessen. Neues zählt mehr als Altes (Halbwertszeit 30 Tage), was nicht passt, zählt wenig. Trockener, als der Topf je war, gilt der Verlust an der trockensten bekannten Stelle. Die Gerade dort zu verlängern ergab bei einem Topf des Nutzers 17 Tage für 8 %, obwohl er 0,9 % am Tag verlor. Nur das obere Ende des Bereichs rechnet weiter mit der Geraden.
4. **Zurzeit:** Verhältnis der letzten Tage zum Üblichen, Halbwertszeit 1,5 Tage, bei langsamen Töpfen bis 6. Darin steckt das Wetter. Im Blick nach vorn verliert es sich über zwei Wochen. Wie viel es zählt, lernt jeder Topf: Sagte das Verhältnis von drei Tagen das der nächsten drei bisher schlecht voraus, zählt es wenig.
5. **Heute:** nicht der Messwert dieser Minute, sondern der Stand der letzten 24 Stunden. Bei einem langsamen Topf ist ein Prozent sonst Tage.
6. **Früher:** Wie lange brauchte derselbe Topf in früheren Trocknungen für das gleiche Stück? Verglichen wird mit dem Üblichen ohne Wetter. War es jedes Mal schneller oder langsamer als gerechnet, zählt das zur Hälfte mit, anteilig zum Stück des Wegs, das damals getrocknet wurde. Gehen die Abweichungen auseinander, sind sie Zufall und zählen fast nichts.
7. **Bereich:** so weit, wie der Verlust dieses Topfs früher vom Erwarteten abwich. Die wahre Dauer soll in vier von fünf Fällen darin liegen. Er steht in der Statistik, wenn beide Enden bekannt sind; Kachel und Karte zeigen nur die Zahl. Der angezeigte Verlust pro Tag ist das Mittel bis zum Giessen, damit Abstand, Tage und Verlust zusammenpassen.

Gelernt wird stündlich und zehn Minuten nach jedem Giessen im Protokoll, gerechnet mit jedem neuen Messwert. Keine Zahl gibt es unter 24 Vergleichen oder 2 Punkten Abfall und solange die Feuchte nach dem Giessen noch steigt. Über 30 Tage heisst es nur "über 30 Tage".

**Geprüft** gegen das Verfahren von 0.3.0, an nachgestellten Töpfen und an vier gemessenen aus einem Sommer (69 Tage):

| | 0.3.0 | jetzt |
|---|---|---|
| nachgestellt: höchstens um die Hälfte daneben (Faktor 1,5) | 64 bis 66 % | 81 % |
| nachgestellt: um Faktor 2 oder mehr daneben | 14 bis 15 % | 4 % |
| gemessen, je Trocknung: höchstens Faktor 1,5 daneben | 51 % | 73 % |
| gemessen, je Trocknung: Faktor 2 oder mehr daneben | 14 % | 14 % |
| langsame Töpfe: Schwanken der Zahl innert eines Tages | rund 40 % | rund 5 % |

**Seit 0.7.0** zählen 120 statt 60 Tage, und das Gewicht der letzten Tage lernt jeder Topf selbst. Geprüft rücklaufend, jede Schätzung nur mit dem, was an jenem Tag bekannt war, je Trocknung gemittelt:

| höchstens Faktor 1,5 daneben | 0.6.0 | 0.7.0 |
|---|---|---|
| drei Töpfe des Nutzers, bis zum Mindestwert (8 Monate) | 76 % | 83 % |
| dieselben, bis zum tiefsten Stand vor dem Giessen | 69 % | 69 % |
| die vier Töpfe von oben, je Trocknung | 73 % | 68 % (2 von 37 Trocknungen) |
| dieselben, je Schätzung | 63 % | 63 % |
| nachgestellt | 81 % | 80 bis 81 % |

**Seit 0.7.3** zählt auch, wie lange frühere Trocknungen dauerten (Schritt 6). Der mittlere Fehler ist der Betrag des Logarithmus von geschätzt zu wahr; 0,2 sind rund 22 % daneben:

| | 0.7.2 | 0.7.3 |
|---|---|---|
| drei Töpfe des Nutzers, bis zum Mindestwert: mittlerer Fehler | 0,208 | 0,192 |
| dieselben, in Tagen | 0,71 | 0,64 |
| dieselben, bis zum tiefsten Stand: mittlerer Fehler | 0,359 | 0,353 |
| der langsamste davon, 1 bis 3 Tage vor dem Ziel, in Tagen | 1,36 | 1,05 |
| die vier Töpfe von oben, bis zum tiefsten Stand: mittlerer Fehler | 0,526 | 0,483 |
| dieselben, fünfmal verlangsamt: höchstens Faktor 1,5 daneben | 49 % | 43 % (2 von 37 Trocknungen) |
| nachgestellt, nicht zum Abstimmen benutzt: höchstens Faktor 1,5 daneben | 76 % | 75 % |

Viel mehr liegt nicht drin: Wüsste man den Verlauf der nächsten 24 Stunden schon genau, fiele der Fehler bis zum Mindestwert nur um rund einen Viertel. Der Rest ist Zukunft.

Geprüft und verworfen: aus eigenen Fehlschätzungen lernen (die vier Töpfe deutlich besser, Töpfe des Nutzers und nachgestellte schlechter), ein gemeinsamer Faktor für alle Töpfe im Haus (die Töpfe des Nutzers hängen kaum zusammen, 0,06 bis 0,16) und das Runden ganzer Prozente (18 % heisst schon unter 18,5 %; an echten Töpfen kaum ein Gewinn, nachgestellt schlechter). Ebenso Raumklima als Erklärung (der Verlust hängt bei diesen Töpfen kaum mit Temperatur, Luftfeuchte und Licht zusammen) und andere feste Gewichte (besser bei diesen Töpfen, schlechter bei allen anderen).

Grenzen: Vier gemessene Töpfe sind wenig, und langsame Töpfe im Winter sind nur nachgestellt. Ein Topf, der von Woche zu Woche ganz verschieden viel verliert, bleibt schlecht zu schätzen. Die Schätzung löst keine Mitteilung aus.

### Erinnerungen

1. **Solange das Problem besteht:** ab Werk alle 24 Stunden, höchstens 3 Mal. 0 Mal heisst ohne Ende, bis es wieder in Ordnung ist (Wunsch des Nutzers).
2. **Nach Zeitplan:** giessen, düngen, umtopfen, zurückschneiden, eigene. Alle N Tage ab der letzten Erledigung, auch ohne Sensor. Ist eine gemeldete Aufgabe nicht mehr fällig, weil jemand den Abstand verlängert oder nachträgt, beginnen Zeitpunkt und Anzahl der Meldungen neu.

**Zeitplan für mehrere Pflanzen** (Entscheid des Nutzers, 2026-12-27, Mockup `erinnerungen-v1`, Variante B): Ein Fenster fragt der Reihe nach, was, wie oft, ab wann und für welche Pflanzen.

- Eine gemeinsame Aufgabe steht bei jeder ihrer Pflanzen unter derselben Kennung. `save_task` ändert alle in einem Speichern; ohne Pflanzen ist sie entfernt. "Erledigt" zählt je Pflanze, sonst gälte eine als gedüngt, die es nicht ist.
- Der gewählte erste Termin steht im Stand der Pflanze und fällt mit der ersten Erledigung weg. Er gilt schon während des Speicherns: Wer zuletzt vor langem gedüngt hat, bekäme sonst sofort eine Meldung.
- Winterpause: von November bis Februar nie fällig, danach am 1. März. Die Monate sind fest und passen nicht zur Südhalbkugel.
- Das Panel speichert den Zeitplan für sich. Im Entwurf einer offenen Pflanze steht darum immer der Stand des Servers, und beides überschreibt sich nicht.
- Fassung 4 des Speichers: Eine ältere Version der Integration verweigert sie, statt Pflanzen mit unbekannten Angaben fallen zu lassen.

"Später erinnern" gilt für die ganze Pflanze und verschiebt um 3 Stunden (einstellbar).

### Zustellen

1. Eine Warteschlange gibt es nicht. Jede Minute wird aus dem gespeicherten Stand (seit wann, gemeldet am, Anzahl) berechnet, was fällig ist: So bleibt nichts Veraltetes liegen, und ein Neustart ändert nichts. Meldungen warten auf die nächste bevorzugte Uhrzeit (ab Werk 09:00 und 18:00). Kälte und Hitze warten nicht darauf.
2. In der Ruhezeit geht nichts hinaus. Danach alles einmal.
3. Was sich erledigt hat, fällt weg und wird auf den Telefonen entfernt. Ist ein Wert ausgefallen, bleibt eine alte Meldung stehen, es kommt aber keine neue dazu.
4. Ab zwei Pflanzen je Empfänger eine Sammelmeldung mit "Alle erledigt" und "Später erinnern". Wird eine Pflanze erledigt, wird die Sammelmeldung nachgeführt. Abschaltbar.
5. Ein Knopf wirkt nur, wenn die Meldung laut Stand auf einem Telefon dieses Benutzers steht. Er gilt für das, wovon die Meldung sprach; was seither dazukam, bleibt offen.
6. **Je Empfänger:** Zeitpunkt und Anzahl werden je Empfänger geführt, sonst gälte jemand mit späteren Zeiten schon als benachrichtigt. Ein neuer Empfänger übernimmt den Stand der anderen. "Gegossen" und "Später erinnern" gelten für alle; wer dann noch Ruhezeit hat, bekommt danach, was offen ist.
7. **Nichts doppelt:** Zuerst wird gespeichert, dann gesendet. Bricht Home Assistant dazwischen ab, fällt diese eine Mitteilung aus, die nächste Erinnerung kommt trotzdem. Wiederholt wird nur bei einem eindeutigen Fehler, nach 5 Minuten, 15 Minuten und einer Stunde, nicht bei Zeitüberschreitung. Ohne Sammelmeldung gilt das je Telefon und Mitteilung: Nochmals kommt nur, was selbst scheiterte und noch zutrifft. Die Sammelmeldung kommt als Ganzes wieder. Grenze: Schlägt das Schreiben auf die Platte fehl, meldet Home Assistant das nur im Log.
8. Nach dem Start gilt bis 10 Minuten lang der letzte bekannte Stand. Ein Sensor, der schon vorher ausgefallen war, zählt erst wieder, wenn sich sein Wert ändert oder er sich später erneut meldet: Viele Integrationen stellen beim Start nur den alten Wert wieder her.

### Empfänger

| Art | Knöpfe | Entfernen, wenn erledigt |
|---|---|---|
| Telefon (`notify.mobile_app_*`) | ja | ja |
| Eigene Gruppe | ja, sie besteht aus Telefonen | ja |
| Notify-Gruppe (`notify.group_all_mobile`) | nein: Mitglieder sind nicht auslesbar, der Absender wäre nicht prüfbar | ja, über dieselbe Kennung |

Doppelt gewählte Telefone bekommen eine Mitteilung. Ist ein Telefon einzeln und über eine Notify-Gruppe gewählt, lässt sich das nicht erkennen. Darum geht zuerst die Gruppe hinaus und danach das Telefon mit derselben Kennung: Die Fassung mit Knöpfen ersetzt die andere.

**Einschränkung:** Laut Companion-Doku lassen sich Mitteilungen auf dem iPhone nur entfernen, wenn die App vor Kurzem benutzt wurde.

### Bild in der Mitteilung

Das Telefon lädt das Bild selbst. Es braucht dafür eine von aussen erreichbare Adresse von Home Assistant, erlaubt sind JPEG, PNG und GIF bis 10 MB (Companion-Doku). Bei einer Adresse ohne Server melden sich beide Apps selbst an (nachgesehen im Quelltext, 2026-12-27), darum stehen eigene Bilder und solche der Mediathek ohne Unterschrift darin. Die iPhone-App bis 2026.12 hängt die Adresse ganz als Pfad an: Aus dem "?" vor einer Unterschrift wurde "%3F", und statt des Bildes kam "Failed to load attachment, 404". Ein "?" gehört darum in keine Bildadresse einer Mitteilung. Andere Dienste als die beiden Apps, etwa Browser-Mitteilungen, können eigene Bilder damit nicht laden.

**Absender** (Wunsch des Nutzers): Das runde Symbol links ist das Bild der Pflanze (`icon_url`), bei eigenen Fotos nur der gewählte Ausschnitt, als Quadrat von 256 Punkten aus `PictureView` (`/<kennung>/x,y,zoom`). Ohne Bild steht dort ein Pflänzchen auf der Farbe der Pflanze. Eine Sammelmeldung und der Test eines Telefons nehmen das erste vorhandene Bild, sonst die Farbe der ersten Pflanze. Das grosse Bild kommt nur bei einer einzelnen Pflanze mit: Über der Liste aller stünde sonst eine davon. Der Schalter "Bild der Pflanze mitschicken" gilt für beide. Auf Android ersetzt das grosse Bild das Symbol (Companion-Doku).

 Ob beide Apps das zuverlässig laden, ist erst am echten Telefon prüfbar.

## OpenPlantbook

- **Paket:** `openplantbook-sdk` 0.6.1 (MIT). Verlangt wird ein Bereich statt einer festen Version, weil Olens Integration dieselbe Version festlegt und beide in derselben Umgebung liegen. Die Prüfung hassfest 2026.12.1 erlaubt Bereiche für eigene Integrationen (nachgesehen).
- **Hülle nötig.** Laut Quelltext des SDK: 429 beim Anmelden erscheint als "falsche Zugangsdaten", Netzfehler und "nicht gefunden" sind nicht unterscheidbar, Suchtext geht unkodiert in die Adresse, beim Anmelden fehlt ein Zeitlimit.
- **Verbinden:** Es braucht kein Token, sondern das Paar "client_id" und "client_secret" von der Seite "API keys". Das Token holt das SDK damit selbst. Der Assistent erklärt die Schritte und prüft die Anmeldung vor dem Speichern. Die Seite "API keys" ist nur mit Konto sichtbar, ihre Beschriftungen sind darum nicht geprüft.
- **Kontingent:** Die offizielle Anleitung nennt ein tägliches Kontingent je Konto. Rund 110 Aufrufe in wenigen Minuten hätten ein Konto etwa 15 Stunden gesperrt, auch für andere Programme mit denselben Zugangsdaten. Die genaue Zahl ist nicht bestätigt.
- **Darum:** Suche ab drei Buchstaben und erst nach kurzer Pause, jede Antwort wird gespeichert, nichts wird regelmässig abgefragt. Bei 429 ruht alles bis zum angegebenen Zeitpunkt, sonst eine Stunde, danach länger. Das Panel zeigt "wieder möglich ab ...". Gespeicherte Arten gehen weiter.
- **Zusammen mit Olens Integration** und denselben Zugangsdaten teilen sich beide das Kontingent.
- **Bilder beim Aussuchen:** Suchergebnisse enthalten kein Bild. Die Adresse lässt sich aus dem Namen der Art bilden. Geprüft mit drei Arten: Das Bild kommt ohne Anmeldung und ohne API-Aufruf (JPEG, 640 × 640, rund 50 kB), der Browser darf es ein Jahr behalten. Ein Vorschaubild kostet also kein Kontingent. Fehlt ein Bild, antwortet der Server mit 404, dann zeigt das Panel ein Symbol.
- **Quelle und Lizenz:** Laut API-Schema (Version 202610) liefert jede Art `image_source` und `image_license`. Beides steht beim Bild. Was die Felder in der Praxis enthalten, ist ohne Konto nicht prüfbar.
- **Übersetzen:** Die Tipps sind englisch. Auf Wunsch übersetzt sie der Dienst `ai_task.generate_data`, ab Werk aus. Gesendet werden nur der lateinische Name und die Tipps, ohne Werkzeuge und als Daten gekennzeichnet, denn eine offene Gemeinschaft schreibt sie. Behalten wird nach Art, Wortlaut und Sprache. Ein Fehlschlag wird nicht von selbst wiederholt: jede Anfrage kann kosten. Die Antwort ist nur Text und wird auf Vollständigkeit und Länge geprüft, nicht auf Richtigkeit. Ob die Nutzungsbedingungen von OpenPlantbook Übersetzungen erlauben, ist nicht geklärt.
- **Ohne Konto:** Art, Grenzwerte und Bild von Hand. Alles andere bleibt gleich.

### Nutzungsbedingungen (geprüft 2026-12-26)

Der Link "Terms and privacy policy" im Registrierungsformular führt auf eine reine Datenschutzerklärung. Zu den drei Fragen steht weder dort noch in der API-Doku, auf den Seiten von Plantbook oder in den offiziellen Repositories etwas:

| Frage | Stand | Was wir tun |
|---|---|---|
| Antworten zwischenspeichern | nicht geregelt. Der Dienst nennt sich frei und gemeinschaftlich | nur Arten speichern, die gesucht oder gewählt wurden, nie die ganze Datenbank |
| Bilder anzeigen | nicht geregelt. Die Lizenz gilt je Bild (`image_license`), der Bildserver erlaubt das Laden von anderen Seiten | direkt laden, nicht kopieren, Quelle und Lizenz beim Bild zeigen |
| Name | nicht geregelt | "inoffizielles Projekt" in README und Panel, kein Logo von OpenPlantbook |

"Nicht geregelt" ist keine Erlaubnis. Vor der Veröffentlichung in HACS empfiehlt sich eine kurze Anfrage beim Betreiber (Name und Kopien der Bilder).

**Datenschutz:** Laut Erklärung protokolliert der Dienst IP-Adressen. Beim direkten Laden der Bilder betrifft das jeden, der das Panel oder eine Mitteilung mit Bild öffnet.

## Eigene Bilder

Hochladen, am Telefon aufnehmen oder Adresse angeben. Das Gerät verkleinert das Foto vor dem Senden auf 1600 Pixel und schreibt es als JPEG, denn HEIC und mehr als 15 MB nimmt der Server nicht an. Gespeichert wird das ganze Foto, der Ausschnitt nur als Lage und Vergrösserung (1 bis 5), damit er in jeder Grösse stimmt. Kann das Gerät das File nicht lesen, geht das Original hinaus. Der Server verlässt sich nicht darauf: Hochgeladenes wird im Hintergrund geöffnet, verkleinert und neu geschrieben: Das entfernt Aufnahmeort und andere Zusatzdaten und lässt nur echte Bilder durch. Ersetzt oder entfernt jemand das Bild oder die Pflanze, wird das alte gelöscht, sobald das gespeichert ist, ausser eine andere Pflanze benutzt es. `image_upload` von Home Assistant kommt nicht in Frage, weil es Bilder ohne Anmeldung ausliefert.

## Sicherheit

| Weg | Schutz |
|---|---|
| Panel | jeder Benutzer. Ohne Administratorrechte nur Übersicht, Detail, Protokoll und "Gegossen", eintragen und zurücknehmen |
| WebSocket-Befehle | nur Administratoren, je Befehl getestet. Ausnahmen: `subscribe` und `log`, ohne Empfänger, Gruppen und Personen, sowie `done` und `undo` nur für "Gegossen", ohne Nachtragen. Wen Home Assistant selbst nur lesen lässt, darf auch das nicht |
| Entitäten | nach den Rechten von Home Assistant. Normale Benutzer können Grenzwerte ändern, Aufgaben abhaken, "Gegossen" und "Gedüngt" drücken. Wen Home Assistant nur lesen lässt, kann es nicht |
| Dateien des Panels | ohne Anmeldung, weil der Browser Module ohne Token lädt. Feste Namensliste, nur `*.js`, keine Daten |
| Export | nur Administratoren. Ohne Namen, Empfänger, Entity-IDs, Bilder und Zugangsdaten. Die Datei entsteht im Browser, nichts wird gesendet |
| Eigene Bilder | Hochladen nur Administratoren, laden mit Anmeldung oder signierter Adresse |
| Bildadresse von Hand | nur `https`, `/local/` und Mediathek. Home Assistant ruft sie nicht selbst ab |
| Knöpfe in Mitteilungen | `event.context.user_id` muss einem Empfänger gehören. Kennungen im Knopf sind zufällig |
| Zugangsdaten | nur im Konfigurationseintrag, dort im Klartext wie bei jeder Integration. Tests suchen sie in den Antworten ans Panel, in Zuständen, im Zwischenspeicher und im Log, auch wenn OpenPlantbook Abfragen oder die Anmeldung ablehnt. Diagnosedaten gibt es keine, ein Test verlangt sonst dieselbe Prüfung |

## Was aus dem V-ZUG Panel kommt

| Teil | |
|---|---|
| Bausteine, Stile, Ordnen (`ui.js`, `styles.js`, `order.js`), Fenster mit Reitern, Rahmen je Bereich | übernommen, Präfix `pb` statt `vz` |
| Auslieferung des Panels, Module mit `?v=`, Speicher ohne Neuladen, Konflikt beim Speichern | übernommen |
| Rechte, Sicherheitstests, CI (HACS, hassfest, pytest, Playwright) | übernommen |
| Empfänger, Ruhezeit, Zuordnung Telefon zu Benutzer, Knöpfe, Aufrufe mit Zeitlimit | übernommen, erweitert um eigene Gruppen |
| Kachel | angepasst: Ring um das Bild der Pflanze, Balken für die übrigen Werte. Der Ring folgt derselben Skala wie der Balken (Minimum bis Maximum) und hat drei Stile: Füllstand, Tage, Bogen (Entscheid des Nutzers, 2026-12-27, Mockup "ring-v1") |
| Details der Meldung ordnen | angepasst: wird zu "Werte und Reihenfolge" auf der Karte |
| Text mit Bausteinen, Vorschau, Test | angepasst: Pflanze, Bereich, Messwert, Sollwert, letzte Bewässerung, Bild |
| Erinnerung | angepasst: Zustand über Tage statt Zeitpunkt, Höchstzahl, Zeitplan, Sammelmeldung, Uhrzeiten |
| Vorschau unter "Anzeige" | angepasst: am Desktop daneben, weil die Liste der Optionen länger ist (Variante B zeigt sie wie bisher unten) |
| Protokoll | angepasst: Ereignisse statt Läufe, dazu eine Statistik (`stats.js`): Verlauf, Anteil im guten Bereich, Spannen, Tage zwischen dem Giessen. Der Tropfen "Gegossen" steht im Verlauf an der Spitze des nächsten Anstiegs (12 Stunden davor bis 2 danach), nicht bei der Zeit des Eintrags. Beim Antippen der Pflanze kommt zuerst die Übersicht, die Statistik ist der zweite Reiter (Entscheid 2026-12-28, vorher umgekehrt) |
| Kapitel der Einstellungen | jedes mit eigenem Symbol und fester Farbe, alle in `SIGNS` in `panel/parts.js`: dasselbe Thema sieht im Haus und bei der Pflanze gleich aus. Neue Kapitel nur über `block`, `chapter`, `grouphead` oder `section`; `settings-e2e.mjs` prüft es |
| Easter Egg | neu gezeichnet (`egg.js`): dreimal auf das Symbol oben links, eine Giesskanne füllt den Bildschirm zur Hälfte, darin Name und Version. Läuft auch bei "Bewegung reduzieren" ganz, bei jedem Benutzer, berührt keine Daten und endet nach 10 Sekunden (Entscheid des Nutzers, 2026-12-27, Mockup "easteregg-v1", Variante A) |
| Geräteverbindung, Suche im Netz, Trommel, Programmlauf, Live-Aktivität, Routinen, Töne | weggelassen |

## Abgleich mit der heutigen Lösung

Quelle: README der drei Projekte, nur Funktionsumfang.

| Heute möglich | Hier |
|---|---|
| Geführt einrichten, Art suchen, Sensoren aus Gerät füllen, Sensoren im Betrieb ersetzen | Version 1 |
| Alle sieben Messwerte, Grenzwerte als Entitäten, Problem je Messwert ein- und ausschalten | Version 1, zusätzlich getrennt nach unter und über |
| Hysterese, Leitfähigkeit nur bei feuchter Erde, Sensor ohne Meldung | Version 1 |
| Bild von OpenPlantbook, Adresse, `/local/`, Mediathek | Version 1, zusätzlich hochladen und aufnehmen |
| Karte ausführlich oder kompakt, Balken wählen, Einheiten, Balken pro Zeile, Name der Art, Bild, Akku, Zusatzwerte | Version 1, zusätzlich Reihenfolge, grosser Wert, Farbe |
| Pflegeaufgaben giessen, düngen, umtopfen, schneiden, Aufgabenliste | Version 1, eigene Aufgabenliste statt einer fremden |
| Zähler über das ganze Haus, Pflegetipps, Namen in der eigenen Sprache | Version 1 |
| Eigene Auslöser und Bedingungen in Automationen | über die Entitäten möglich, eigene Auslöser später |
| Vorhersage der nächsten Bewässerung | seit 0.3.0, siehe "Tage bis zum Giessen" |
| Dampfdruckdefizit (VPD) | 1.1 |
| Lichtsumme (DLI) | 1.1, siehe Entscheide |
| Messwerte zu OpenPlantbook hochladen | 1.2, siehe Entscheide |
| Neu: Mitteilungen ohne YAML mit Empfängern, Gruppen, Zeiten, Knöpfen, Sammelmeldung | Version 1 |

## Etappen

1. Pflanzen und Sensoren: Speicher, Beurteilung, Entitäten, Konfigurationsdialog, CI.
2. Panel und Karte: Übersicht, Detail, Einstellungen, Anzeige, eigene Bilder.
3. OpenPlantbook: Suche, Grenzwerte, Bilder, Kontingent.
4. Mitteilungen und Erinnerungen: Zustellung, Gruppen, Knöpfe, Zeitplan, Sammelmeldung, Aufgabenliste.

Jede Etappe mit Tests, HACS und hassfest laufen in GitHub Actions.

## Später

- 1.1: Lichtsumme (DLI), VPD, eigene Auslöser für Automationen.
- 1.2: Upload von Messwerten zu OpenPlantbook, nur nach ausdrücklicher Zustimmung.
- Import aus dem Plant Monitor. Routinen mit Tönen und Aktionen.

## Geprüft in einem echten Home Assistant (2026.12.1, 2026-12-26)

Mit Template-Sensoren und einem nachgestellten Push-Dienst: Assistent, Pflanze im Panel anlegen, Test, Meldung zur bevorzugten Uhrzeit, Neustart ohne zweite Meldung, Knopf "Gegossen" über den Webhook der App, Entfernen auf dem Telefon, Aufgabenliste, Karte auf einem Dashboard, Verlauf und Protokoll. Der Server von OpenPlantbook lehnt falsche Zugangsdaten mit 401 ab, wie der Assistent es erwartet. Mit gültigen Zugangsdaten ist nichts geprüft.

## Nur am echten Gerät prüfbar

Knöpfe und Bilder auf iPhone und Android, Entfernen von Mitteilungen auf dem iPhone, Giess-Schwelle mit echten Sensoren.
