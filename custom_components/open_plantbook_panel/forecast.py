"""
Schätzt, in wie vielen Tagen die Erde den Mindestwert erreicht. Reine Rechnung am Anfang, der Umgang mit Home Assistant am Ende.

1. Stunden: ein Wert je Stunde. Stürze (Fühler gezogen, Aussetzer) fallen heraus.
2. Abschnitte zwischen zwei Giessen. Giessen ist ein Anstieg um 5 Punkte in 4 Stunden, der bleibt (sonst war es Sonne auf dem Sensor), ein
   kleinerer oder langsamerer Anstieg, der grösser ist als zur gleichen Zeit am Vortag, oder ein Eintrag im Protokoll.
3. Verluste: um wie viel fiel die Feuchte jeweils in 24 Stunden? Über einen ganzen Tag hinweg heben sich Tag und Nacht auf, viele Sensoren
   schwanken mit der Temperatur um mehr, als ein Topf an einem Tag verliert.
4. Üblich: eine Gerade je Topf, Verlust = Grundwert + Steigung * Feuchte, dazu freies Wasser, das in den Stunden nach dem Giessen von selbst
   abläuft. Neues zählt mehr als Altes, was nicht passt, zählt wenig.
5. Zurzeit: das Verhältnis der letzten Tage zum Üblichen. Darin steckt das Wetter. Es gilt nach dem Giessen weiter und verliert sich über Wochen.
   Wie viel es zählt, lernt jeder Topf selbst: Hielten Abweichungen früher nicht an, waren sie Zufall.
6. Heute: nicht der Messwert dieser Minute, sondern der Stand der letzten 24 Stunden, auf jetzt gerechnet. Bei einem langsamen Topf sind ein
   Prozent sonst Tage.
7. Früher: Wie lange brauchte derselbe Topf schon von hier bis zum Mindestwert? War es jedes Mal schneller oder langsamer als gerechnet, zählt das
   zur Hälfte mit. So fallen Knicke auf, die keine Gerade zeigt.
8. Bereich: so weit der Verlust dieses Topfs früher vom Erwarteten abwich, so weit reicht "von" bis "bis".

Zu wenig Werte ergeben keine Zahl statt einer geratenen, und solange die Feuchte nach dem Giessen noch steigt, ebenfalls.
"""

from __future__ import annotations

import asyncio
from collections.abc import Iterable
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from itertools import accumulate
import logging
import math
import statistics
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .judge import SOAK_SMALL, SOAK_WINDOW
from .log import Log
from .past import SAME as SAME_WATERING, Point, load
from .settings import Settings
from .state import parse

_LOGGER = logging.getLogger(__name__)

# Ein langsamer Topf braucht einen Monat je Trocknung: so sind drei bis vier bekannt
SPAN = timedelta(days=120)
EVERY = timedelta(hours=1)
HOUR = timedelta(hours=1)
# So lange nach einem Eintrag "gegossen" wird neu gelernt: der Sensor meldet den Anstieg oft erst nach Minuten
SOON = timedelta(minutes=10)
LONGEST = 60
# Darunter lässt sich über den Verlust nichts sagen: ein Tag voller Vergleiche und zwei Punkte Abfall
ENOUGH_HOURS, ENOUGH_LOSS = 24, 2.0
# Ungenauigkeit eines Sensors mit ganzen Prozenten
COARSE = 0.5

# ----- Abschnitte -----
# So weit zurück gilt ein Anstieg als Giessen, in Stunden
RISE = SOAK_WINDOW // HOUR
# So viele Stunden darf ein Wert fehlen, bevor der Abschnitt endet
HOLE = 12
# So nahe beieinander ist es dasselbe Giessen, in Stunden
SAME = SAME_WATERING // HOUR
# So lange nach dem Beginn des Giessens kann der höchste Stand noch kommen, in Stunden: Wasser, das langsam zum Fühler sickert
PEAK = 18
# Stunden nach dem höchsten Stand, die nicht als Trocknen zählen: was dann abläuft, lässt sich von der Gerade des freien Wassers noch nicht trennen
SKIP = 4
# Sturz: so viele Punkte in einer Stunde verliert kein Topf. Kehrt der Wert innert BACK Stunden bis auf BACK_SHARE des Sturzes (oder 2 Punkte)
# zurück, war es ein Aussetzer; 30 Stunden decken einen Fühler, der über Nacht neben dem Topf lag
DROP, BACK, BACK_SHARE = 5.0, 30, 0.3
# Buckel: ein Anstieg, von dem nach so vielen Stunden höchstens dieser Teil bleibt, war kein Giessen. Sonne steht selten länger auf einem Sensor
BUMP, BUMP_SHARE = 6, 0.3
# Ein Schluck: über GAP Stunden so viele Punkte mehr als am Vortag, davon mindestens TINY_RISE als wirklicher Anstieg (sonst trocknete es nur
# langsamer als gestern), und mindestens NOISY mal so viel, wie der Sensor von Stunde zu Stunde springt. Unter 2 Punkten ist es der Tagesgang
TINY, TINY_RISE, GAP, NOISY = 2.0, 0.75, 6, 3.5
# Ein Verlust in 24 Stunden unter minus so vielen Punkten ist kein Trocknen: dazwischen kam Wasser, das niemand bemerkt hat
RISEN = 1.5

# ----- Üblich und zurzeit -----
# Halbwertszeiten in Tagen. AGE: so schnell veraltet das Übliche, derselbe Topf verliert im Sommer anders als im Winter. TYPICAL: daraus der
# Verlust, an dem FLOOR misst. RECENT bis SLOW: so weit zurück reicht "zurzeit". Länger bei langsamen Töpfen, bis in dieser Zeit WORTH Punkte
# verloren gehen: sonst entscheiden die ganzen Prozente des Sensors
AGE, TYPICAL, RECENT, SLOW, WORTH = 30.0, 14.0, 1.5, 6.0, 3.0
# Die letzten Tage fehlen im Üblichen, wenn davor genug bleibt: sonst vergliche sich das Wetter mit sich selbst
LEAVE = 4.0
# So schnell läuft freies Wasser ab: mögliche Zeiten in Stunden, die passendste gilt
TAUS = (4.0, 8.0, 16.0, 32.0)
# Die Steigung der Geraden neigt zu "der Verlust wächst mit der Feuchte, von null an", so stark, als lägen die Messwerte PRIOR Punkte auseinander.
# Wenige Tage oder ein Topf, der immer bei derselben Feuchte gegossen wird, sagen über die Steigung nichts
PRIOR = 3.0
# Ab so vielen Streuungen zählt ein Vergleich weniger: ein unbemerktes Giessen, ein verschobener Fühler
CLIP = 2.5
# Die Gerade gilt nur, wo der Topf schon war, und kann über dem Mindestwert null erreichen. Mindestens dieser Teil des Verlusts der letzten
# Wochen bleibt: sonst käme "über 60 Tage" heraus. Mehr wäre zu viel bei Töpfen, die unten wirklich kaum noch verlieren
FLOOR = 0.3
# Nach so vielen Tagen ist vom Wetter der letzten Tage noch gut ein Drittel übrig, danach gilt wieder das Übliche. An gemessenen Töpfen hielt
# kein Wetter über Wochen; 14 Tage lassen die Schätzung einer Änderung noch folgen
PERSIST = 14.0
# Je SPELL Tage ein Verhältnis zum Üblichen: Wie gut sagt eines das nächste voraus? Bis genug Tage bekannt sind, gilt das Wetter ganz, so stark, als
# wäre PROVEN an Abweichungen (Summe der Quadrate) schon beobachtet
SPELL, PROVEN = 3, 2.0

# ----- Heute -----
# Beruhigen: aus mindestens so vielen Stunden des letzten Tages, sonst hebt sich der Tagesgang nicht auf. Bis WOBBLE Punkte neben dem
# Erwarteten ist ein Messwert Tagesgang und Rundung, ab dem Doppelten ist etwas geschehen und er zählt selbst
CALM, WOBBLE = 20, 3.0
# Liegt der beruhigte Stand unter dem Mindestwert und der Messwert darüber, bleibt dieser Teil des Abstands: fällig ist erst, was der Sensor zeigt
ABOVE = 0.5

# ----- Früher -----
# So schnell veraltet eine frühere Trocknung, in Tagen. SHARE: an gemessenen Töpfen war die Mitte aus Rechnung und früheren Dauern besser als
# jedes allein
OLDER, SHARE = 30.0, 0.5
# Verglichen wird, wenn eine Trocknung mindestens diesen Teil des Wegs und so viele Punkte zeigt
SEEN, SEEN_POINTS = 0.4, 1.5
# So viele Stunden lang muss eine Trocknung sein, um etwas zu sagen, und so viele nach dem höchsten Stand zählen nicht: da läuft freies Wasser ab
DRYING, SETTLED = 36, 12
# Eine Abweichung (Logarithmus des Verhältnisses) zählt höchstens als MISS. So weit streut sie üblicherweise: solange erst eine Trocknung bekannt
# ist, sagt sie darum wenig
MISS, USUALLY = 1.0, 0.3

# ----- Bereich -----
# Der Verlust über je BLOCK Stunden wich früher um ein Verhältnis vom Erwarteten ab; dessen Logarithmus, höchstens EDGE, streut um s. Bis zum
# 10. und 90. Perzentil der Tage sind es dann NARROW + WIDER * s, höchstens WIDEST: an nachgestellten und gemessenen Töpfen so bestimmt, dass
# vier von fünf wahren Dauern im Bereich liegen. SPREAD gilt, solange es keine drei solchen Stücke gibt
BLOCK, EDGE, NARROW, WIDER, WIDEST, SPREAD = 96, 1.6, 0.05, 1.3, 0.55, 0.45
# Unter KNOWN Vergleichen ist der Topf noch wenig bekannt: der Bereich wächst um bis zu THIN
KNOWN, THIN = 600, 0.3
# Beruhigt ist die Feuchte um diesen Teil von COARSE unsicher, sonst um das Ganze
SHARP = 0.5
# Führt der ganze Weg durch Feuchte, bei der der Topf noch nie war, wächst der Bereich um so viel, anteilig bei einem Teil des Wegs
FAR = 0.12


@dataclass(slots=True)
class Part:
    """Stunden zwischen zwei Giessen. `wet`: beginnt mit einem Giessen, `low`: Feuchte davor, `peak`: Stunde des höchsten Stands, `jump`: Anstieg."""

    wet: bool
    low: float
    at: list[int] = field(default_factory=list)
    values: list[float] = field(default_factory=list)
    peak: int = 0
    jump: float = 0.0


@dataclass(frozen=True, slots=True)
class Drying:
    """Eine frühere Trocknung: vor so vielen Tagen zu Ende, und die Stunden mit dem Stand, der nur fällt."""

    ago: float
    at: list[int]
    low: list[float]

    def shown(self, limit: float) -> int | None:
        """Stunde, in der der Sensor erstmals höchstens `limit` meldete."""
        return next((i for i, low in zip(self.at, self.low, strict=True) if low <= limit), None)

    def reached(self, level: float) -> float | None:
        """
        Stunde, in der die Erde `level` erreichte. Ein Sensor mit ganzen Prozenten steht lange auf derselben Zahl, wirklich so feucht war es in der
        Mitte dieser Zeit: dazwischen verbindet eine Gerade.
        """
        if level > self.low[0] or level < self.low[-1]:
            return None
        n = next(n for n, low in enumerate(self.low) if low <= level)
        after = self._middle(n)
        if n == 0 or self.low[n] == level:
            return after
        before = self._middle(n - 1)
        return before + (after - before) * (self.low[n - 1] - level) / (self.low[n - 1] - self.low[n])

    def _middle(self, n: int) -> float:
        first = last = n
        while first and self.low[first - 1] == self.low[n]:
            first -= 1
        while last + 1 < len(self.low) and self.low[last + 1] == self.low[n]:
            last += 1
        return (self.at[first] + self.at[last]) / 2


@dataclass(frozen=True, slots=True)
class Model:
    """
    Was über einen Topf gelernt wurde. Üblicher Verlust je Tag bei Feuchte m: base + slope * (m - centre), mal `factor` für das Wetter der letzten
    Tage, mindestens `floor`. Dazu `free` Punkte freies Wasser vom letzten Giessen, das mit der Zeit `tau` (Stunden) von selbst abläuft.
    """

    at: datetime
    base: float
    slope: float = 0.0
    centre: float = 0.0
    floor: float = 0.0
    factor: float = 1.0
    free: float = 0.0
    tau: float = TAUS[0]
    # Feuchte ohne Tagesgang und Rundung zum Zeitpunkt `at`. None: nicht zu beruhigen, etwa kurz nach dem Giessen
    calm: float | None = None
    # Unsicherheit: beim Verlust als Logarithmus des Verhältnisses bis zum 10. und 90. Perzentil, bei der Feuchte in Punkten
    spread: float = SPREAD
    doubt: float = COARSE
    # So trocken war die Erde beim Lernen schon: darunter ist die Gerade nur verlängert
    lowest: float = 0.0
    # Der Stand, bei dem frühere Trocknungen verglichen werden
    level: float = 0.0
    dried: tuple[Drying, ...] = ()

    def rate(self, level: float, weather: float) -> float:
        """Verlust je Tag bei diesem Wetter. Nie weniger als `floor`: die Gerade gilt nur, wo der Topf schon war."""
        return max(self.floor, (self.base + self.slope * (level - self.centre)) * weather)


def hourly(points: list[Point], now: datetime) -> list[float | None]:
    """Ein Wert je Stunde, der letzte ist die laufende. Ein Wert gilt, bis der nächste kommt: manche Sensoren melden nur Änderungen."""
    points = [(at, value) for at, value in points if at <= now]
    if not points:
        return []
    count = int((now - points[0][0]) / HOUR) + 1
    sums: list[list[float]] = [[] for _ in range(count)]
    out = [False] * count
    for at, value in points:
        i = count - 1 - int((now - at) / HOUR)
        if value is None:
            out[i] = True
        else:
            out[i] = False
            sums[i].append(value)
    found: list[float | None] = []
    last: float | None = None
    for values, gone in zip(sums, out, strict=True):
        found.append(sum(values) / len(values) if values else last)
        last = None if gone else values[-1] if values else last
    return found


def steady(hours: list[float | None]) -> tuple[list[float | None], set[int]]:
    """
    Ohne Stürze. Kein Topf verliert in einer Stunde fünf Punkte: der Fühler wurde gezogen oder hatte einen Aussetzer. Kommt der alte Stand zurück,
    fehlen diese Stunden wie bei einem Ausfall. Bleibt es dabei (umgesteckt), beginnt dort ein neuer Abschnitt: die zweite Rückgabe.
    """
    found, shifts, last = list(hours), set(), None
    for i, value in enumerate(found):
        if value is None:
            continue
        if last is not None and i - last <= 2 and (before := found[last]) - value >= DROP:
            # Kurz nach dem Giessen läuft Wasser ab, das ist kein Sturz
            if before - min(x for x in found[max(0, last - HOLE) : last + 1] if x is not None) < SOAK_SMALL:
                enough = before - max(2.0, BACK_SHARE * (before - value))
                back = next((j for j in range(i + 1, min(len(found), i + BACK + 1)) if (x := found[j]) is not None and x >= enough), None)
                if back is None:
                    shifts.add(i)
                else:
                    found[i:back] = [None] * (back - i)
                    continue
        last = i
    return found, shifts


def split(hours: list[float | None], shifts: set[int], marks: list[int]) -> list[Part]:
    """Abschnitte zwischen zwei Giessen. `marks`: Stunden, in denen laut Protokoll gegossen wurde, aufsteigend."""
    parts, skip, marks = [Part(False, 0.0)], -1, list(marks)
    for i, value in enumerate(hours):
        if value is None or i < skip:
            continue
        part, told = parts[-1], False
        while marks and marks[0] <= i:
            # Vor dem ersten Messwert eingetragen: dazu gibt es keinen Abschnitt
            told = marks.pop(0) >= 0 or told
        if part.at:
            # Ein einzelner tiefer Wert ist ein Ausreisser: verglichen wird mit dem zweittiefsten
            low = sorted(part.values[-RISE:])[:2][-1]
            if i - part.at[-1] > HOLE or i in shifts:
                parts.append(Part(False, value))
            elif value - low >= SOAK_SMALL:
                # Giessen steigt innert Stunden an und bleibt. Was nach wenigen Stunden wieder weg ist, war Sonne auf dem Sensor oder ein Ausreisser
                top, over = value, None
                for j in range(i + 1, min(len(hours), i + BUMP + 1)):
                    if (later := hours[j]) is None:
                        continue
                    if later - low <= BUMP_SHARE * (top - low):
                        over = j
                        break
                    top = max(top, later)
                if over is not None:
                    skip = over
                    continue
                parts.append(Part(True, low))
            elif told and not (part.wet and i - part.at[0] <= SAME):
                # Von Hand eingetragen und am Sensor kaum zu sehen: ein Schluck
                parts.append(Part(True, low))
        parts[-1].at.append(i)
        parts[-1].values.append(value)
    # Wie stark der Sensor von Stunde zu Stunde springt. Was beim einen ein Schluck Wasser ist, ist beim andern Rauschen
    steps = [min(9.0, (b - a) ** 2) for a, b in zip(hours, hours[1:]) if a is not None and b is not None]
    tiny = max(TINY, NOISY * math.sqrt(sum(steps) / len(steps) / 2)) if steps else TINY
    found: list[Part] = []
    for part in parts:
        found += sips(part, tiny) if part.at else [part]
    for part in found:
        if part.wet:
            head = part.values[: PEAK + 1]
            part.peak, part.jump = part.at[head.index(max(head))], max(0.0, max(head) - part.low)
    return found


def sips(part: Part, tiny: float) -> list[Part]:
    """
    Trennt einen Abschnitt bei kleinen und langsamen Anstiegen. Gegen den Tagesgang eines Sensors ist ein Schluck Wasser klein. Deshalb zählt
    nicht der Anstieg allein, sondern um wie viel er grösser ist als zur gleichen Zeit am Vortag.
    """
    by = dict(zip(part.at, part.values, strict=True))
    cuts, wait, end = [], part.at[0] + 24 + GAP + 2, part.at[-1]
    for i in part.at:
        if i < wait or i == end:
            continue
        try:
            late = [j for j in (i, i + 1, i + 2) if j <= end]
            rise = sum(by[j] for j in late) / len(late) - (by[i - GAP] + by[i - GAP - 1] + by[i - GAP - 2]) / 3
            if rise < TINY_RISE * tiny:
                continue
            usual = sum(by[j - 24] for j in late) / len(late) - (by[i - GAP - 24] + by[i - GAP - 25] + by[i - GAP - 26]) / 3
        except KeyError:
            continue
        if rise - usual >= tiny:
            # Begonnen hat es beim tiefsten Stand kurz davor
            low, start = min((by[j], -j) for j in range(i - GAP, i + 1) if j in by)
            cuts.append((-start, low))
            wait = i + SAME
    found, first, wet, base = [], 0, part.wet, part.low
    for start, low in [*cuts, (end + 1, 0.0)]:
        n = next((n for n, i in enumerate(part.at) if i >= start), len(part.at))
        found.append(Part(wet, base, part.at[first:n], part.values[first:n]))
        first, wet, base = n, True, low
    return found


type Loss = tuple[float, float, float, float, float]


def losses(parts: list[Part], count: int) -> list[Loss]:
    """
    (Tage her, Feuchte dazwischen, Verlust in 24 Stunden, Stunden seit dem höchsten Stand am Anfang der 24 Stunden oder -1, Anstieg jenes Giessens)
    für jede Stunde, vor der 24 Stunden lang nur getrocknet wurde.
    """
    found = []
    for part in parts:
        first = next((n for n, i in enumerate(part.at) if i >= part.peak + SKIP), len(part.at)) if part.wet else 0
        at, values = part.at[first:], part.values[first:]
        # Mittel über fünf Stunden: ein Sensor mit ganzen Prozenten springt sonst
        smooth = {at[j]: sum(window := values[max(0, j - 2) : j + 3]) / len(window) for j in range(len(at))}
        for i, value in smooth.items():
            if (before := smooth.get(i - 24)) is not None and before - value > -RISEN:
                found.append(((count - 1 - i) / 24, (before + value) / 2, before - value, float(i - 24 - part.peak) if part.wet else -1.0, part.jump))
    return found


def _left(since: float, tau: float) -> float:
    """Anteil des freien Wassers, der in den 24 Stunden ab `since` Stunden nach dem höchsten Stand abläuft."""
    return 0.0 if since < 0 else math.exp(-since / tau) - math.exp(-(since + 24) / tau)


def fit(known: list[Loss], weights: list[float]) -> tuple[float, float, float, float, float, float]:
    """
    Verlust in 24 Stunden = base + slope * (Feuchte - centre) + share * Anstieg * _left(seit dem Giessen, tau). Kleinste Quadrate, in einer zweiten
    Runde zählt weniger, was nicht passt. Liefert (base, slope, centre, share, tau, Streuung in Punkten).
    """
    total = sum(weights)
    centre = sum(w * item[1] for w, item in zip(weights, known, strict=True)) / total
    mean = sum(w * item[2] for w, item in zip(weights, known, strict=True)) / total
    levels, target = [item[1] - centre for item in known], [item[2] for item in known]
    # Wenige Tage decken kaum Feuchte ab. Dann gilt eher, was für die meisten Töpfe stimmt: der Verlust wächst mit der Feuchte, von null an
    lean, pull = (max(0.0, mean) / centre if centre > 0 else 0.0), PRIOR**2
    found: list[tuple[float, tuple[float, float, float, float, float, float]]] = []
    for tau in TAUS:
        free = [item[4] * _left(item[3], tau) for item in known]
        if found and not any(free):
            break
        w, base, slope, share, scale, rest = weights, mean, 0.0, 0.0, 0.1, [0.0]
        for _ in range(2):
            s = sx = sf = sxx = sxf = sff = sy = sxy = sfy = 0.0
            for wi, x, f, y in zip(w, levels, free, target, strict=True):
                wx, wf = wi * x, wi * f
                s, sx, sf, sy = s + wi, sx + wx, sf + wf, sy + wi * y
                sxx, sxf, sff, sxy, sfy = sxx + wx * x, sxf + wx * f, sff + wf * f, sxy + wx * y, sfy + wf * y
            sxx, sxy = sxx + pull * s, sxy + pull * s * lean
            # Drei Unbekannte, nach Cramer. Giessen hält kein Wasser zurück, und mehr freies Wasser als den ganzen Anstieg gibt es nicht
            det = s * (sxx * sff - sxf * sxf) - sx * (sx * sff - sxf * sf) + sf * (sx * sxf - sxx * sf)
            solvable = sff > 1e-9 and abs(det) > 1e-9 * s * sxx * sff
            share = (s * (sxx * sfy - sxf * sxy) - sx * (sx * sfy - sxf * sy) + sy * (sx * sxf - sxx * sf)) / det if solvable else 0.0
            share = min(1.0, max(0.0, share))
            # Mit festem Anteil bleiben zwei Unbekannte. Die Steigung darf negativ sein: manche Fühler zeigen trockene Erde gestaucht an
            slope = (s * (sxy - share * sxf) - sx * (sy - share * sf)) / (s * sxx - sx * sx)
            base = (sy - share * sf - slope * sx) / s
            rest = [abs(y - base - slope * x - share * f) for x, f, y in zip(levels, free, target, strict=True)]
            scale = 1.48 * statistics.median(rest) + 0.1
            edge = CLIP * scale
            w = [wi if r <= edge else wi * edge / r for wi, r in zip(weights, rest, strict=True)]
        found.append((sum(wi * min(r, CLIP * scale) ** 2 for wi, r in zip(weights, rest, strict=True)), (base, slope, centre, share, tau, scale)))
    return min(found, key=lambda item: item[0])[1]


def scatter(known: list[Loss], expected: list[float]) -> float | None:
    """Wie weit der Verlust über je vier Tage früher neben dem Erwarteten lag, als Logarithmus des Verhältnisses. None: zu wenige solche Stücke."""
    found, lost, due, size, last = [], 0.0, 0.0, 0, 0.0
    for item, usual in [*zip(known, expected, strict=True), (None, 0.0)]:
        if size and (item is None or abs(last - item[0]) > 1.5 / 24 or size >= BLOCK):
            if size >= BLOCK // 2 and due > 0:
                found.append(min(EDGE, max(-EDGE, math.log(max(lost / due, 1e-3)))))
            lost, due, size = 0.0, 0.0, 0
        if item is not None:
            lost, due, size, last = lost + item[2], due + usual, size + 1, item[0]
    return math.sqrt(sum(ratio * ratio for ratio in found) / len(found)) if len(found) >= 3 else None


def holds(known: list[Loss], expected: list[float]) -> float:
    """
    Wie viel das Verhältnis der letzten Tage über die nächsten sagt, von 0 bis 1. An manchen Töpfen hält eine Abweichung an (Heizung, Sonne), an
    anderen ist sie eine Stufe des Sensors und schon in der folgenden Woche wieder weg.
    """
    spells: dict[int, list[float]] = {}
    for item, usual in zip(known, expected, strict=True):
        spell = spells.setdefault(int(item[0] // SPELL), [0.0, 0.0, 0.0])
        spell[0], spell[1], spell[2] = spell[0] + item[2], spell[1] + usual, spell[2] + 1
    off = {n: min(1.0, max(-1.0, math.log(max(lost / due, 1e-3)))) for n, (lost, due, count) in spells.items() if count >= 24 and due > 0}
    pairs = [(off[n + 1], off[n]) for n in off if n + 1 in off]
    return min(1.0, max(0.0, (sum(a * b for a, b in pairs) + PROVEN) / (sum(a * a for a, _ in pairs) + PROVEN)))


def dryings(parts: list[Part], count: int) -> tuple[Drying, ...]:
    """
    Die abgeschlossenen Trocknungen als fallende Linie. Mitte aus dem tiefsten Stand bis dahin und dem höchsten danach: der tiefste allein läge um
    den ganzen Tagesgang des Sensors zu tief.
    """
    found = []
    for part in parts:
        first = next((n for n, i in enumerate(part.at) if i >= part.peak + SETTLED), len(part.at)) if part.wet else 0
        at, values = part.at[first:], part.values[first:]
        if len(at) < DRYING:
            continue
        smooth = [sum(window := values[max(0, n - 2) : n + 3]) / len(window) for n in range(len(at))]
        under, over = accumulate(smooth, min), reversed(list(accumulate(reversed(smooth), max)))
        found.append(Drying((count - 1 - at[-1]) / 24, at, [(a + b) / 2 for a, b in zip(under, over, strict=True)]))
    return tuple(found)


def learn(points: list[Point], now: datetime, watered: Iterable[datetime] = ()) -> Model | None:
    """
    Was sich aus dem Verlauf über den Topf sagen lässt. `points` wie von past.load, `watered`: Giesszeiten aus dem Protokoll.
    None: zu wenig Werte, oder die Feuchte steigt gerade.
    """
    hours, shifts = steady(hourly(points, now))
    count = len(hours)
    parts = split(hours, shifts, sorted(count - 1 - int((now - at) / HOUR) for at in watered if at <= now))
    known = losses(parts, count)
    if len(known) < ENOUGH_HOURS or sum(item[2] for item in known) / 24 < ENOUGH_LOSS:
        return None
    last = parts[-1]
    if last.wet and last.peak == count - 1:
        # Die laufende Stunde ist die bisher höchste seit dem Giessen: wohin die Feuchte noch steigt, weiss niemand
        return None
    # Das Übliche ohne die letzten Tage, wenn dann genug bleibt
    old = [item for item in known if item[0] > LEAVE]
    usual = old if len(old) >= 5 * ENOUGH_HOURS and sum(item[2] for item in old) / 24 >= ENOUGH_LOSS else known
    aged = [0.5 ** (item[0] / AGE) for item in usual]
    base, slope, centre, share, tau, scale = fit(usual, aged)
    fresh = [0.5 ** (item[0] / TYPICAL) for item in known]
    typical = max(0.05, sum(w * item[2] for w, item in zip(fresh, known, strict=True)) / sum(fresh))
    floor = FLOOR * typical

    def expect(item: Loss) -> float:
        return max(floor, base + slope * (item[1] - centre)) + share * item[4] * _left(item[3], tau)

    # Zurzeit. Ein langsamer Topf braucht mehr Tage, bis sein Verlust grösser ist als die Stufen des Sensors
    half = min(SLOW, max(RECENT, WORTH / typical / 1.44))
    weights = [0.5 ** (item[0] / half) for item in known]
    expected = [expect(item) for item in known]
    usually = sum(w * e for w, e in zip(weights, expected, strict=True))
    measured = sum(w * item[2] for w, item in zip(weights, known, strict=True))
    # Viele Sensoren melden ganze Prozente. Fiel die Feuchte zuletzt kaum, wäre das Verhältnis Zufall: dann zählt eher das Übliche
    sure = (seen := usually / 24) / (seen + COARSE)
    factor = min(3.0, max(0.33, measured / usually)) ** (sure * holds(known, expected))
    free = share * last.jump * math.exp(-(count - 1 - last.peak) / tau) if last.wet else 0.0
    model = Model(now, base, slope, centre, floor, factor, free, tau)
    # Heute. Der Messwert dieser Minute schwankt mit der Tageszeit und springt in ganzen Prozenten. Jede Stunde des letzten Tages sagt, wo die Feuchte
    # jetzt stehen müsste. Ihr Mittel hebt den Tagesgang auf
    day = [(i, value) for i, value in zip(last.at[-24:], last.values[-24:], strict=True) if i > count - 25 and (not last.wet or i >= last.peak + SKIP)]
    calm = None
    if len(day) >= CALM:
        calm = sum(value - model.rate(value, factor) * (count - 1 - i) / 24 - free * (math.exp((count - 1 - i) / tau) - 1) for i, value in day) / len(day)
    spread = (SPREAD if (wide := scatter(known, expected)) is None else min(WIDEST, NARROW + WIDER * wide)) + THIN * max(0.0, 1 - len(known) / KNOWN)
    doubt, lowest = COARSE * (SHARP if calm is not None else 1), min(item[1] for item in known)
    level = calm if calm is not None else sum(last.values[-5:]) / len(last.values[-5:])
    return Model(now, base, slope, centre, floor, factor, free, tau, calm, spread, doubt, lowest, level, dryings(parts[:-1], count))


def _agreed(off: list[tuple[float, float]]) -> float:
    """
    Der gemeinsame Teil von Abweichungen (Gewicht, Logarithmus): ihr Mittel, wenn sie in die gleiche Richtung zeigen, sonst fast null. Wo die Rechnung
    stimmt, sind Abweichungen Zufall, und sie nachzuführen machte die Schätzung schlechter.
    """
    total = sum(weight for weight, _ in off)
    if not total:
        return 0.0
    mean = sum(weight * x for weight, x in off) / total
    # Aus wenigen lässt sich die Streuung nicht ablesen: eine angenommene zählt wie eine weitere Trocknung
    spread = (USUALLY**2 + sum(weight * (x - mean) ** 2 for weight, x in off)) / (1 + total)
    return mean**3 / (mean**2 + spread / total) if mean else 0.0


def _days(model: Model, level: float, free: float, limit: float, pace: float, slows: bool = False) -> float | None:
    """
    Tage, bis `level` (darin `free` freies Wasser) auf `limit` gefallen ist, wenn der Verlust das `pace`-Fache des Erwarteten ist.
    Trockener, als der Topf je war, verliert er gleich viel wie dort. Nur mit `slows` auch dort immer weniger. None: über LONGEST.
    """
    if level <= limit:
        return 0.0
    free = min(free, level - limit)
    bound, hours, drained, lasting = level - free, 0, math.exp(-1 / model.tau), math.log(model.factor)
    # Stunde um Stunde, solange freies Wasser abläuft: es geht, wie auch das Wetter ist
    while free > 0.05:
        bound -= model.rate(bound + free, model.factor) * pace / 24
        free *= drained
        hours += 1
        if bound + free <= limit:
            return hours / 24
    days, at = hours / 24, bound + free
    # Die Gerade weiter zu verlängern ergab doppelt so viele Tage, wie der jetzige Verlust erwarten lässt. Bei drei von vier gemessenen Töpfen
    # wurde trockene Erde gar nicht langsamer
    driest = min(at, model.lowest)
    while at > limit:
        step = min(0.5, at - limit)
        # Das Wetter der letzten Tage bleibt nicht: je weiter voraus, desto eher gilt wieder das Übliche
        weather = math.exp(lasting * math.exp(-days / PERSIST))
        rate = model.rate(at - step / 2, weather)
        if not slows and at - step / 2 < driest:
            rate = max(rate, model.rate(driest, weather))
        if (rate := rate * pace) <= 0 or (days := days + step / rate) > LONGEST:
            return None
        at -= step
    return days


def _pace(model: Model, limit: float) -> float:
    """
    So viel schneller als gerechnet trocknet der Topf laut früheren Trocknungen. Verglichen wird beim Stand des Lernens und nicht beim Messwert,
    sonst könnte mehr Feuchte weniger Tage ergeben.
    """
    level = max(model.level, limit + COARSE)
    # Das Wetter der letzten Tage gab es damals nicht: verglichen wird mit dem Üblichen
    usual = replace(model, factor=1.0)
    found = []
    for drying in model.dried:
        # Nur das Stück, das auch damals getrocknet wurde. Für den Rest gilt allein die Gerade, darum zählt es anteilig
        top = min(level, drying.low[0])
        last, low = (drying.shown(limit), limit) if drying.low[-1] <= limit else (drying.reached(drying.low[-1]), drying.low[-1])
        if top - low < max(SEEN * (level - limit), min(SEEN_POINTS, level - limit)) or (first := drying.reached(top)) is None:
            continue
        reckoned = _days(usual, top, model.free if top == level else 0.0, low, 1.0) or LONGEST
        off = min(MISS, max(-MISS, math.log(reckoned * 24 / max(3.0, last - first))))
        found.append((0.5 ** (drying.ago / OLDER), off * (top - low) / (level - limit)))
    return math.exp(SHARE * _agreed(found))


def ahead(model: Model, value: float, limit: float, now: datetime) -> dict[str, float | None] | None:
    """
    {"days", "low", "high", "rate"}: Tage, bis die Feuchte von `value` auf `limit` gefallen ist, der Bereich, in dem es in vier von fünf Fällen
    liegt, und der Verlust je Tag im Mittel bis dahin, damit Abstand, Tage und Verlust zusammenpassen. None bei days, low oder high: länger als LONGEST,
    das wäre geraten. None statt allem: schon fällig.
    """
    if value <= limit:
        return None
    gone = max(0.0, (now - model.at) / HOUR)
    free, level = model.free * math.exp(-gone / model.tau), value
    if model.calm is not None:
        expected = model.calm - model.rate(model.calm, model.factor) * gone / 24 - (model.free - free)
        # Bis WOBBLE Punkte daneben ist es der Tagesgang, ab dem Doppelten ist etwas geschehen. Dazwischen gleitend, damit mehr Feuchte nie weniger Tage gibt
        off = value - expected
        level = expected if abs(off) <= WOBBLE else value if abs(off) >= 2 * WOBBLE else expected + math.copysign(2 * (abs(off) - WOBBLE), off)
        level = max(level, limit + ABOVE * (value - limit))
    # So trocken wie der Mindestwert war die Erde vielleicht noch nie. Ob sie dort schneller oder langsamer trocknet, zeigt erst das erste Mal
    spread = model.spread + FAR * min(1.0, max(0.0, model.lowest - limit) / (level - limit))
    pace = _pace(model, limit)
    days = _days(model, level, free, limit, pace)
    low = _days(model, level - model.doubt, free, limit, pace * math.exp(spread))
    high = _days(model, level + model.doubt, free, limit, pace * math.exp(-spread), slows=True)
    return {"days": days, "low": low, "high": high, "rate": (value - limit) / days if days else None}


def estimate(points: list[Point], now: datetime, value: float, limit: float, watered: Iterable[datetime] = ()) -> dict[str, float | None] | None:
    """Lernen und rechnen in einem. None: nichts Ehrliches zu sagen."""
    return None if (model := learn(points, now, watered)) is None else ahead(model, value, limit, now)


class Forecast:
    """Lernt stündlich aus dem Verlauf und bald nach jedem eingetragenen Giessen. Dazwischen rechnet jede neue Feuchte sofort mit dem Gelernten."""

    def __init__(self, hass: HomeAssistant, settings: Settings, log: Log, changed: CALLBACK_TYPE) -> None:
        self.hass, self.settings, self.log, self._changed = hass, settings, log, changed
        self._models: dict[str, Model | None] = {}
        # Sensoren, bei denen seit dem Lernen ein Giessen ins Protokoll kam oder daraus verschwand
        self._stale: set[str] = set()
        self._unsubs: list[CALLBACK_TYPE] = []
        self._task: asyncio.Task[None] | None = None
        self._soon: CALLBACK_TYPE | None = None
        self._running = self._again = False

    @callback
    def async_start(self) -> None:
        self.log.on_watered = self._on_watered
        self._unsubs = [async_track_time_interval(self.hass, self._again_now, EVERY)]
        # Erst danach: Läuft Home Assistant schon, lernt das sofort, und async_wake() tut ohne _unsubs nichts
        self._unsubs.append(async_at_started(self.hass, self._again_now))

    @callback
    def async_stop(self) -> None:
        for unsub in [*self._unsubs, *([self._soon] if self._soon else [])]:
            unsub()
        self._unsubs, self._soon = [], None
        if self._task:
            self._task.cancel()

    def _sensors(self) -> set[str]:
        return {entity_id for plant in self.settings.plants.values() if (entity_id := plant["sensors"].get("moisture"))}

    def _watered(self, entity_id: str) -> list[datetime]:
        """Wann laut Protokoll gegossen wurde, von Hand eingetragen oder vom Sensor erkannt. Nachgetragenes zählt mit seiner eigenen Zeit."""
        keys = [key for key, plant in self.settings.plants.items() if plant["sensors"].get("moisture") == entity_id]
        return [at for key in keys for item in self.log.entries(key) if item["kind"] == "watered" and (at := parse(item["data"].get("earlier") or item["at"]))]

    @callback
    def _again_now(self, _: Any) -> None:
        # Als @callback und nicht als lambda: das liefe in einem anderen Thread
        self.async_wake(again=True)

    @callback
    def _on_watered(self, key: str) -> None:
        """Ein Giessen kam ins Protokoll oder verschwand daraus. Etwas später lernen: der Sensor meldet den Anstieg oft erst nach Minuten."""
        if self._unsubs and "recorder" in self.hass.config.components and (plant := self.settings.plants.get(key)) and (entity_id := plant["sensors"].get("moisture")):
            self._stale.add(entity_id)
            if self._soon is None:
                self._soon = async_call_later(self.hass, SOON, self._soon_now)

    @callback
    def _soon_now(self, _: Any) -> None:
        self._soon = None
        self.async_wake()

    @callback
    def async_wake(self, *, again: bool = False) -> None:
        """Neue Sensoren und solche mit neuem Giessen sofort lernen, mit `again` alle."""
        self._again |= again
        todo = self._again or (self._stale and self._soon is None) or self._sensors() - set(self._models)
        if self._unsubs and not self._running and "recorder" in self.hass.config.components and todo:
            self._running = True
            self._task = self.hass.async_create_background_task(self._run(), "open_plantbook_panel forecast", eager_start=False)

    async def _run(self) -> None:
        wanted, again, self._again = self._sensors(), self._again, False
        stale, self._stale = (self._stale, set()) if self._soon is None else (set(), self._stale)
        try:
            self._models = {entity_id: model for entity_id, model in self._models.items() if entity_id in wanted}
            for entity_id in sorted(wanted if again else (wanted & stale) | (wanted - set(self._models))):
                now = dt_util.utcnow()
                try:
                    points = await load(self.hass, entity_id, now, detailed=timedelta(days=3), span=SPAN)
                    self._models[entity_id] = await self.hass.async_add_executor_job(learn, points, now, self._watered(entity_id))
                except Exception as err:  # noqa: BLE001 - eine Schätzung darf nie etwas anderes stören
                    self._models[entity_id] = None
                    _LOGGER.warning("The drying of the soil could not be estimated: %s", type(err).__name__)
        finally:
            self._running = False
        self._changed()
        self.async_wake()  # inzwischen kam vielleicht eine Pflanze oder ein Giessen dazu

    def of(self, plant: dict[str, Any], reading: dict[str, Any] | None) -> dict[str, float | None] | None:
        """
        {"days", "low", "high", "rate"}: Tage bis zum Mindestwert, der Bereich, in dem es in vier von fünf Fällen liegt (None: mehr als LONGEST), und
        der Verlust je Tag im Mittel bis dahin. None: nicht zu schätzen.
        """
        if not reading or reading["value"] is None or reading["value"] <= reading["min"] or not (model := self._models.get(plant["sensors"]["moisture"])):
            return None
        found = ahead(model, reading["value"], reading["min"], dt_util.utcnow())
        return found and {name: None if value is None else round(value, 1) for name, value in found.items()}
