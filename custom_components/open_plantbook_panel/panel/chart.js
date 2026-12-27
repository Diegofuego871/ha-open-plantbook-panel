// Verlauf eines Messwerts aus Home Assistant und was alle Grafiken brauchen (Achse, Aufbau, Tooltip): bis sieben Tage die einzelnen Werte, darüber die Langzeitstatistik.
const V = new URL(import.meta.url).search;
const [{ h, icon, button }, { METRICS, DAY, convert }, { ICONS }] = await Promise.all(["ui", "metrics", "icons"].map((name) => import(`./${name}.js${V}`)));

export const HOUR = DAY / 24;
export const PERIODS = [[1, "hours24"], [7, "days7"], [30, "days30"], [90, "months3"], [180, "months6"], [365, "days365"]];
// Darüber genügt ein Mittel je Tag; bis dahin je Stunde, sonst wäre ein Anstieg beim Giessen nicht zu sehen
export const DAILY = 200;
// Darüber steht unter der Achse nur noch der Monat
const MONTHS = 100;

async function fromHistory(ctx, entity, k, start, unit) {
  const found = await ctx.hass().callWS({ type: "history/history_during_period", start_time: new Date(start).toISOString(), entity_ids: [entity], minimal_response: true, no_attributes: true, significant_changes_only: false });
  // s Zustand, lu Zeitpunkt in Sekunden. Eine Lücke (unavailable) bleibt eine Lücke
  return (found[entity] || []).map((item) => ({ at: Math.max(start, item.lu * 1000), y: item.s.trim() ? convert(k, Number(item.s), unit) : null }));
}
async function fromStatistics(ctx, entity, k, start, unit, days) {
  const period = days > DAILY ? "day" : "hour";
  const found = await ctx.hass().callWS({ type: "recorder/statistics_during_period", start_time: new Date(start).toISOString(), statistic_ids: [entity], period, types: ["mean", "min", "max"] });
  const step = period === "day" ? DAY : HOUR;
  const points = [];
  for (const item of found[entity] || []) {
    if (points.length && item.start - points.at(-1).at > step * 1.6) points.push({ at: item.start - step, y: null });
    // Der laufende Abschnitt reicht bis nach jetzt: seine Mitte läge sonst in der Zukunft, hinter dem jetzigen Wert
    points.push({ at: Math.min(item.start + step / 2, Date.now() - 1), y: item.mean === null ? null : convert(k, item.mean, unit), low: convert(k, item.min, unit), high: convert(k, item.max, unit) });
  }
  return points;
}
export async function load(ctx, entity, k, days) {
  const start = Date.now() - days * DAY;
  const state = ctx.hass().states[entity];
  const unit = state?.attributes.unit_of_measurement;
  let points = days > 7 ? await fromStatistics(ctx, entity, k, start, unit, days) : [];
  // Nicht jeder Sensor führt eine Statistik: dann so weit zurück, wie die einzelnen Werte reichen
  if (!points.some((p) => p.y !== null)) points = await fromHistory(ctx, entity, k, start, unit);
  const now = state?.state.trim() ? convert(k, Number(state.state), unit) : null;
  if (points.length && now !== null) points.push({ at: Date.now(), y: now });
  return points.filter((p) => Number.isFinite(p.at)).sort((a, b) => a.at - b.at);
}

// Höchstens zwei Punkte je Bildpunkt: je Abschnitt bleiben der tiefste und der höchste stehen, sonst fehlten Spitzen
function thin(points, most) {
  if (points.length <= most) return points;
  const size = Math.ceil(points.length / (most / 2));
  const out = [];
  for (let i = 0; i < points.length; i += size) {
    const part = points.slice(i, i + size);
    if (part.some((p) => p.y === null)) { out.push(...part.slice(0, 1), part.find((p) => p.y === null)); continue; }
    const [low, high] = [part.reduce((a, b) => (b.y < a.y ? b : a)), part.reduce((a, b) => (b.y > a.y ? b : a))];
    out.push(...(low === high ? [low] : low.at < high.at ? [low, high] : [high, low]));
  }
  return [...new Set(out)];
}
// In einer Schleife: Math.min(...liste) sprengt bei sehr vielen Werten den Stapel
export const lowest = (list) => list.reduce((a, b) => Math.min(a, b), Infinity);
export const highest = (list) => list.reduce((a, b) => Math.max(a, b), -Infinity);
const nice = (span, count) => { const raw = span / count; const ten = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map((x) => x * ten).find((x) => x >= raw); };

// Beschriftet wird, wo etwas beginnt: Monat, Tag oder jede dritte Stunde, höchstens `most` Mal in gleichen Abständen
function ticks(start, end, days, most) {
  const at = new Date(start);
  const next = days > MONTHS ? () => at.setMonth(at.getMonth() + 1) : days > 1 ? () => at.setDate(at.getDate() + 1) : () => at.setHours(at.getHours() + 3);
  at.setMinutes(0, 0, 0);
  if (days > 1) at.setHours(0);
  else at.setHours(Math.floor(at.getHours() / 3) * 3);
  if (days > MONTHS) at.setDate(1);
  const all = [];
  for (next(); at < end; next()) all.push(at.getTime());
  const every = Math.ceil(all.length / most);
  return all.filter((x, i) => i % every === 0);
}

// Ein Bild baut sich auf, sobald es zu sehen ist: weiter unten im Fenster also erst beim Hinrollen (Wunsch des Nutzers). paint bekommt 0 bis 1.
// Das gilt auch, wenn das Gerät Bewegung reduziert (Entscheid des Nutzers): Hier wird nur gezeichnet, nichts rutscht oder zoomt.
// Liefert eine Funktion, die den jetzigen Stand nochmals malt, etwa nach einer neuen Breite.
export function play(el, paint, ms = 1000) {
  let part = 0;
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    const began = performance.now();
    const step = (now) => {
      const x = Math.min(1, Math.max(0, now - began) / ms);
      part = x === 1 ? 1 : 1 - (1 - x) ** 3;
      paint(part);
      if (x < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, { threshold: 0.25 });
  seen.observe(el);
  paint(part);
  return () => paint(part);
}

// Eine Zeichenfläche: render(Breite, { box, tip }) zeichnet und liefert paint. Bei neuer Breite nochmals, ohne die Bewegung von vorn zu beginnen
export function plot(color, render) {
  const box = h("div");
  const tip = h("div", { class: "pb-tip", hidden: true });
  const wrap = h("div", { class: "pb-chartbox", style: `--c:${color}` }, box, tip);
  let paint = () => {};
  let width = 0;
  const again = play(wrap, (part) => paint(part));
  new ResizeObserver(() => {
    if (!wrap.clientWidth || wrap.clientWidth === width) return;
    width = wrap.clientWidth;
    paint = render(width, { wrap, box, tip });
    again();
  }).observe(wrap);
  return wrap;
}
export function showTip({ wrap, tip }, x, title, text) {
  tip.hidden = false;
  tip.replaceChildren(h("b", {}, title), h("span", {}, text));
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(wrap.clientWidth - half, Math.max(half, x))}px`;
}

// Die senkrechte Achse: runde Schritte, und die Grenzwerte nur, wenn sie die Werte nicht flach drückten
export function scaleOf(ctx, k, values, [min, max]) {
  const [low, high] = [ctx.shown(k, min), ctx.shown(k, max)];
  const [bottom, top] = [lowest(values), highest(values)];
  const span = Math.max(top - bottom, (high - low) * 0.05, 1);
  const inside = (v) => v >= bottom - span * 3 && v <= top + span * 3;
  const [from, to] = [Math.min(bottom, ...[low, high].filter(inside)), Math.max(top, ...[low, high].filter(inside))];
  const step = nice((to - from) * 1.1 || 1, 4);
  const y0 = Math.max(METRICS[k].low === 0 ? 0 : -Infinity, Math.floor(from / step) * step);
  const y1 = Math.max(Math.ceil(to / step) * step, Math.floor(from / step) * step + step);
  const clip = (v) => Math.min(y1, Math.max(y0, v));
  return { y0, y1, zone: [clip(low), clip(high)], step, rows: Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step) };
}
// Linien und Zahlen links; die Texte setzt words() danach über textContent
export const gridOf = (rows, y, L, right) => `<g class="pb-lines">${rows.map((v) => `<line x1="${L}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/>`).join("")}</g>${rows.map((v) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end"></text>`).join("")}`;
export const words = (svg, texts) => texts.forEach((text, i) => { svg.querySelectorAll("text")[i].textContent = text; });

// Spitzen plötzlicher Anstiege: mindestens 5 % innert einer Stunde. Ein Fühler in der Luft (bis 3 %) ist kein Vergleich: das Einstecken ist kein Giessen
const [JUMP, AIR, BEFORE, AFTER] = [5, 3, 12 * HOUR, 2 * HOUR];
function peaks(points) {
  const found = [];
  let recent = []; // was in der letzten Stunde galt, samt dem Wert, der davor stand
  let top = null;
  for (const p of points) {
    if (p.y === null) { recent = []; top = null; continue; }
    while (recent.length > 1 && recent[1].at <= p.at - HOUR) recent.shift();
    if (recent.some((q) => q.y > AIR && p.y - q.y >= JUMP)) {
      // Was zusammenhängt, ist ein Anstieg: es zählt sein höchster Wert
      if (!top) found.push(top = { ...p }); else if (p.y > top.y) Object.assign(top, p);
    } else top = null;
    recent.push(p);
  }
  return found.map((p) => p.at);
}
// "Gegossen" wird oft erst Stunden später gedrückt, und auch erkannt ist es erst, wenn der Anstieg bestätigt ist. Der Tropfen gehört an den Anstieg
// selbst, wenn einer in der Nähe liegt. Zwei Einträge zum selben Anstieg sind ein Giessen. Das Protokoll behält die Zeit des Eintrags
function atPeaks(drops, points) {
  const tops = peaks(points);
  return [...new Set(drops.map((at) => tops.filter((top) => top >= at - BEFORE && top <= at + AFTER).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0] ?? at))].sort((a, b) => a - b);
}

// Die Statistik kennt je Abschnitt Mittel, tiefsten und höchsten Wert. Die Linie zeigt das Mittel: Ein kurzer Ausschlag steht darin nicht, in den
// Kennzahlen aber schon, und dann sehen sie falsch aus (Rückmeldung des Nutzers). Das Band zeigt ihn. Je Bildpunkt eine Spanne, mindestens 1,5 breit
function bandOf(points, x, y) {
  let path = "";
  let spans = new Map();
  const close = () => {
    const list = [...spans.values()];
    if (list.length) path += `M${list.map((s) => `${(s.at - 0.75).toFixed(1)} ${s.top.toFixed(1)}L${(s.at + 0.75).toFixed(1)} ${s.top.toFixed(1)}`).join("L")}L${list.reverse().map((s) => `${(s.at + 0.75).toFixed(1)} ${s.bottom.toFixed(1)}L${(s.at - 0.75).toFixed(1)} ${s.bottom.toFixed(1)}`).join("L")}Z`;
    spans = new Map();
  };
  for (const p of points) {
    if (p.y === null) { close(); continue; }
    const at = Math.round(x(p.at));
    const [top, bottom] = [y(p.high ?? p.y), y(p.low ?? p.y)];
    const span = spans.get(at);
    if (span) Object.assign(span, { top: Math.min(span.top, top), bottom: Math.max(span.bottom, bottom) });
    else spans.set(at, { at, top, bottom });
  }
  close();
  return path;
}

// Der Verlauf zeichnet sich von links nach rechts, der Endpunkt fährt mit. drops: Zeitpunkte, zu denen gegossen wurde
export function chart(ctx, k, points, limits, days, drops = []) {
  const { t } = ctx;
  const known = points.filter((p) => p.y !== null);
  // Ein Jahr zeigt Tagesmittel: darin ist kein Anstieg innert Stunden zu sehen
  const poured = days > DAILY ? drops : atPeaks(drops, points);
  const [low, high] = [(p) => p.low ?? p.y, (p) => p.high ?? p.y];
  const [deepest, tallest] = [known.reduce((a, b) => (low(b) < low(a) ? b : a)), known.reduce((a, b) => (high(b) > high(a) ? b : a))];
  const spread = known.some((p) => high(p) > low(p));
  const { y0, y1, zone, step, rows } = scaleOf(ctx, k, known.flatMap((p) => [ctx.shown(k, low(p)), ctx.shown(k, high(p))]), limits);
  const [start, end] = [Date.now() - days * DAY, Date.now()];
  const label = (at) => ctx.date(at, days > MONTHS ? { month: "short" } : days > 1 ? { day: "numeric", month: "short" } : { hour: "2-digit", minute: "2-digit" });
  const wrap = plot(METRICS[k].color, (W, { box, tip }) => {
    const [H, L, B, R] = [260, 52, 26, 8];
    const x = (at) => L + ((Math.max(start, at) - start) / (end - start)) * (W - L - R);
    const y = (v) => 10 + (1 - (v - y0) / (y1 - y0)) * (H - B - 10);
    const shown = thin(points, (W - L - R) * 2);
    if (shown.at(-1) !== points.at(-1)) shown.push(points.at(-1)); // die Linie endet beim jetzigen Wert
    const drawn = shown.filter((p) => p.y !== null);
    let path = "";
    let pen = "M";
    for (const p of shown) { if (p.y === null) { pen = "M"; continue; } path += `${pen}${x(p.at).toFixed(1)} ${y(ctx.shown(k, p.y)).toFixed(1)}`; pen = "L"; }
    const times = ticks(start, end, days, W < 480 ? 4 : 8).filter((at) => x(at) > L + 20 && x(at) < W - 34); // am Rand fehlt der Beschriftung der Platz
    const inside = poured.filter((at) => at >= start && at <= end);
    box.innerHTML = `<svg height="${H}" role="img">${gridOf(rows, y, L, W - R)}<rect class="pb-goodzone" x="${L}" y="${y(zone[1])}" width="${W - L - R}" height="${Math.max(0, y(zone[0]) - y(zone[1]))}"/>${
      times.map((at) => `<text x="${x(at)}" y="${H - 4}" text-anchor="middle"></text>`).join("")}${inside.map((at) => `<g class="pb-pour"><line x1="${x(at)}" x2="${x(at)}" y1="10" y2="${H - B}"/><path transform="translate(${x(at) - 9} ${H - B - 20}) scale(.75)" d="${ICONS.water}"/></g>`).join("")
    }<svg class="pb-reveal" height="${H}">${spread ? `<path class="pb-range" d="${bandOf(points, x, (v) => y(ctx.shown(k, v)))}"/>` : ""}<path class="pb-curve" d="${path}"/></svg><circle class="pb-end2" r="5"/>${[[deepest, low], [tallest, high]].map(([p, of]) => `<circle class="pb-peak" r="4" cx="${x(p.at)}" cy="${y(ctx.shown(k, of(p)))}"/>`).join("")}<g></g></svg>`; // nur eigene Zahlen
    const svg = box.firstChild;
    svg.setAttribute("aria-label", t("chartOf", { name: ctx.metric(k) }));
    words(svg, [...rows.map((v) => ctx.number(v, step < 1 ? 1 : 0)), ...times.map(label)]);
    const [reveal, dot, cross, marks] = [svg.querySelector(".pb-reveal"), svg.querySelector(".pb-end2"), svg.lastChild, [...svg.querySelectorAll(".pb-pour")]];
    const peaked = [...svg.querySelectorAll(".pb-peak")];
    svg.onpointerleave = () => { tip.hidden = true; cross.innerHTML = ""; };
    svg.onpointermove = svg.onpointerdown = (e) => {
      const at = start + ((e.clientX - wrap.getBoundingClientRect().left - L) / (W - L - R)) * (end - start);
      const near = known.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
      const px = x(near.at);
      cross.innerHTML = `<line class="pb-cross" x1="${px}" x2="${px}" y1="10" y2="${H - B}"/><circle class="pb-end2" cx="${px}" cy="${y(ctx.shown(k, near.y))}" r="5"/>`;
      const about = days > DAILY ? ctx.date(near.at, { day: "numeric", month: "short", year: "numeric" }) : ctx.when(near.at);
      const [from, to] = [ctx.plain(k, low(near)), ctx.plain(k, high(near))];
      showTip({ wrap, tip }, px, ctx.value(k, near.y), from === to ? about : `${about}, ${ctx.range(k, [low(near), high(near)])}`);
    };
    const last = drawn.at(-1);
    return (part) => {
      const now = start + (end - start) * part;
      // Als Attribut: über den Stil beachtet Safari die Breite eines inneren <svg> nicht, die ganze Linie stünde sofort da
      reveal.setAttribute("width", part === 1 ? W : x(now));
      // Der Punkt sitzt auf der Linie, auch zwischen zwei Messwerten
      const next = drawn.findIndex((p) => p.at >= now);
      const [a, b] = part === 1 || next < 0 ? [last, last] : [drawn[Math.max(0, next - 1)], drawn[next]];
      const value = a === b || b.at === a.at ? b.y : a.y + (b.y - a.y) * ((now - a.at) / (b.at - a.at));
      dot.setAttribute("cx", x(a === b ? b.at : now));
      dot.setAttribute("cy", y(ctx.shown(k, value)));
      dot.style.opacity = part && (part === 1 || now >= drawn[0].at) ? 1 : 0;
      marks.forEach((el, i) => el.classList.toggle("pb-in", inside[i] <= now));
      peaked.forEach((el, i) => el.classList.toggle("pb-in", [deepest, tallest][i].at <= now));
    };
  });

  const sum = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  // Mit Datum: so ist klar, dass sie zum gewählten Zeitraum gehören, und wo sie im Verlauf stehen
  const when = (p) => (days === 1 ? ctx.clock(p.at) : ctx.date(p.at, { day: "numeric", month: "short" }));
  const values = [["chartLow", low(deepest), when(deepest)], ["chartMean", sum(known.map((p) => p.y))], ["chartHigh", high(tallest), when(tallest)]];
  const facts = factsOf(values.map(([key, v, at]) => [(part) => ctx.value(k, v * part), t(key), at]));
  const table = () => {
    // Je Stunde oder je Tag eine Zeile, das Neuste zuerst
    const list = new Map();
    for (const p of known) { const key = days > 1 ? ctx.dayOf(p.at) : Math.floor(p.at / HOUR); if (list.has(key)) list.get(key).push(p); else list.set(key, [p]); }
    return h("div", { class: "pb-tablebox" }, h("table", { class: "pb-table" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("chartTime")), ["chartLow", "chartMean", "chartHigh"].map((c) => h("th", { scope: "col" }, t(c))))),
      h("tbody", {}, [...list.values()].reverse().map((part) => h("tr", {}, h("td", {}, days > 1 ? ctx.date(part[0].at, { day: "numeric", month: "short" }) : ctx.when(Math.floor(part[0].at / HOUR) * HOUR)),
        [lowest(part.map(low)), sum(part.map((p) => p.y)), highest(part.map(high))].map((v) => h("td", {}, ctx.value(k, v))))))));
  };
  const more = h("div");
  const toggle = button(t("chartTable"), { iconName: "list", "aria-expanded": "false", onclick: () => { const on = toggle.getAttribute("aria-expanded") !== "true"; toggle.setAttribute("aria-expanded", String(on)); more.replaceChildren(on ? table() : ""); } });
  return h("div", {}, wrap, h("p", { class: "pb-sub pb-keys", style: `--c:${METRICS[k].color}` }, h("span", {}, h("i", { class: "pb-goodmark" }), t("chartText")), spread && h("span", {}, h("i", { class: "pb-spanmark" }), t("spanTitle")), poured.some((at) => at >= start) && h("span", {}, icon("water", 16), t("chartDrops"))), facts, h("div", { class: "pb-actions" }, toggle), more);
}

// Kennzahlen, die beim Aufbau hochzählen: [Anteil => Text, Beschriftung, Zusatz]
export function factsOf(list) {
  const el = h("div", { class: "pb-facts" }, list.map(([, name, more]) => h("div", {}, h("b"), h("span", {}, name), more && h("span", {}, more))));
  play(el, (part) => list.forEach(([text], i) => { el.children[i].firstChild.textContent = text(part); }));
  return el;
}
