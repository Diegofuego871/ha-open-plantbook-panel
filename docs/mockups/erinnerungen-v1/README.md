# Mockup: Erinnerungen nach Zeitplan (v1)

Stand 2026-12-27, alle Daten erfunden. [mockup.html](mockup.html) ist eine einzige Datei ohne Netzzugriff, gebaut aus den echten Bausteinen des Panels.

**Stand:** umgesetzt ist B (Entscheid des Nutzers, 2026-12-27). Auslöser: "Nach Zeitplan" war nur eine Reihe Knöpfe, und eine Aufgabe galt immer nur für eine Pflanze.

| Variante | Wie | Dafür | Dagegen |
|---|---|---|---|
| **A Schalter je Aufgabe** (Empfehlung) | Alle Aufgaben stehen schon da, Einschalten genügt. Antippen zeigt Abstand, nächstes Mal und für welche Pflanzen es gilt | Am wenigsten Schritte, gleich bedient wie "Mitteilungen" | Was für das ganze Haus gilt, sieht man nur je Pflanze |
| **B Ein Fenster fragt der Reihe nach** | Was, wie oft, ab wann, welche Pflanzen. Oben steht der ganze Satz | Führt auch, wer es selten braucht | Ein Fenster mehr, auch für etwas Einfaches |
| **C Zentral unter dem Zahnrad** | Alle Zeitpläne des Hauses in einer Liste, das Nächste zuoberst, dasselbe Fenster wie B | Bester Überblick bei vielen Pflanzen | Weiter weg von der Pflanze |

A und C lassen sich verbinden: A bei der Pflanze, C als Übersicht.

| | Desktop | Telefon |
|---|---|---|
| a | [Bild](a-desktop.jpg) | [Bild](a-telefon.jpg) |
| a-offen | [Bild](a-offen-desktop.jpg) | [Bild](a-offen-telefon.jpg) |
| a-pflanzen | [Bild](a-pflanzen-desktop.jpg) | [Bild](a-pflanzen-telefon.jpg) |
| b | [Bild](b-desktop.jpg) | [Bild](b-telefon.jpg) |
| b-neu | [Bild](b-neu-desktop.jpg) | [Bild](b-neu-telefon.jpg) |
| b-neu-pflanzen | [Bild](b-neu-pflanzen-desktop.jpg) | [Bild](b-neu-pflanzen-telefon.jpg) |
| c | [Bild](c-desktop.jpg) | [Bild](c-telefon.jpg) |

## Was der Bau bedeutet

- Gilt eine Aufgabe für mehrere Pflanzen, teilen sie den Abstand. "Erledigt" zählt weiterhin je Pflanze, sonst gälte eine als gedüngt, die es nicht ist.
- "Nächstes Mal" und "Winterpause" sind neu, auch im Speicher.
- Ändern dürfen nur Administratoren.

Neu bauen: `node src/build.mjs`. Durchklicken: `node src/click.mjs`.
