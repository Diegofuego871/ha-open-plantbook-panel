// Verlauf eines Messwerts aus Home Assistant: bis sieben Tage die einzelnen Werte, darüber die Langzeitstatistik.
const V = new URL(import.meta.url).search;
const [{ h, button }, { METRICS, DAY, convert }] = await Promise.all(["ui", "metrics"].map((name) => import(`./${name}.js${V}`)));

const HOUR = DAY / 24;
export const PERIODS = [[1, "hours24"], [7, "days7"], [30, "days30"], [365, "days365"]];

async function fromHistory(ctx, entity, k, start, unit) {
  const found = await ctx.hass().callWS({ type: "history/history_during_period", start_time: new Date(start).toISOString(), entity_ids: [entity], minimal_response: true, no_attributes: true, significant_changes_only: false });
  // s Zustand, lu Zeitpunkt in Sekunden. Eine Lücke (unavailable) bleibt eine Lücke
  return (found[entity] || []).map((item) => ({ at: Math.max(start, item.lu * 1000), y: item.s.trim() ? convert(k, Number(item.s), unit) : null }));
}
async function fromStatistics(ctx, entity, k, start, unit, days) {
  const period = days > 60 ? "day" : "hour";
  const found = await ctx.hass().callWS({ type: "recorder/statistics_during_period", start_time: new Date(start).toISOString(), statistic_ids: [entity], period, types: ["mean", "min", "max"] });
  const step = period === "day" ? DAY : HOUR;
  const points = [];
  for (const item of found[entity] || []) {
    if (points.length && item.start - points.at(-1).at > step * 1.6) points.push({ at: item.start - step, y: null });
    points.push({ at: item.start + step / 2, y: item.mean === null ? null : convert(k, item.mean, unit), low: convert(k, item.min, unit), high: convert(k, item.max, unit) });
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
const nice = (span, count) => { const raw = span / count; const ten = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map((x) => x * ten).find((x) => x >= raw); };

// Beschriftet wird, wo etwas beginnt: Monat, Tag oder jede dritte Stunde, höchstens `most` Mal in gleichen Abständen
function ticks(start, end, days, most) {
  const at = new Date(start);
  const next = days > 60 ? () => at.setMonth(at.getMonth() + 1) : days > 1 ? () => at.setDate(at.getDate() + 1) : () => at.setHours(at.getHours() + 3);
  at.setMinutes(0, 0, 0);
  if (days > 1) at.setHours(0);
  else at.setHours(Math.floor(at.getHours() / 3) * 3);
  if (days > 60) at.setDate(1);
  const all = [];
  for (next(); at < end; next()) all.push(at.getTime());
  const every = Math.ceil(all.length / most);
  // Am Rand fehlte der Beschriftung der Platz
  return all.filter((x, i) => i % every === 0 && (x - start) / (end - start) > 0.03 && (x - start) / (end - start) < 0.96);
}

export function chart(ctx, k, points, [min, max], days) {
  const { t } = ctx;
  const known = points.filter((p) => p.y !== null);
  const box = h("div");
  const tip = h("div", { class: "pb-tip", hidden: true });
  const wrap = h("div", { class: "pb-chartbox", style: `--c:${METRICS[k].color}` }, box, tip);
  const values = known.map((p) => ctx.shown(k, p.y));
  const [low, high] = [ctx.shown(k, min), ctx.shown(k, max)];
  const [bottom, top] = [Math.min(...values), Math.max(...values)];
  // Ein weit entfernter Grenzwert drückte die Kurve sonst flach: dann ist er nicht im Bild
  const span = Math.max(top - bottom, (high - low) * 0.05, 1);
  const inside = (v) => v >= bottom - span * 3 && v <= top + span * 3;
  const [from, to] = [Math.min(bottom, ...[low, high].filter(inside)), Math.max(top, ...[low, high].filter(inside))];
  const step = nice((to - from) * 1.1 || 1, 4);
  const [y0, y1] = [Math.max(METRICS[k].low === 0 ? 0 : -Infinity, Math.floor(from / step) * step), Math.max(Math.ceil(to / step) * step, Math.floor(from / step) * step + step)];
  const [start, end] = [Date.now() - days * DAY, Date.now()];
  const label = (at) => ctx.date(at, days > 60 ? { month: "short" } : days > 1 ? { day: "numeric", month: "short" } : { hour: "2-digit", minute: "2-digit" });
  const draw = (W) => {
    const [H, L, B, R] = [260, 52, 26, 8];
    const x = (at) => L + ((Math.max(start, at) - start) / (end - start)) * (W - L - R);
    const y = (v) => 10 + (1 - (v - y0) / (y1 - y0)) * (H - B - 10);
    const clip = (v) => Math.min(y1, Math.max(y0, v));
    const shown = thin(points, (W - L - R) * 2);
    let path = "";
    let pen = "M";
    for (const p of shown) { if (p.y === null) { pen = "M"; continue; } path += `${pen}${x(p.at).toFixed(1)} ${y(ctx.shown(k, p.y)).toFixed(1)}`; pen = "L"; }
    const rows = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step);
    const times = ticks(start, end, days, W < 480 ? 4 : 8);
    const last = known.at(-1);
    box.innerHTML = `<svg height="${H}" role="img"><g class="pb-lines">${rows.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`).join("")}</g><rect class="pb-goodzone" x="${L}" y="${y(clip(high))}" width="${W - L - R}" height="${Math.max(0, y(clip(low)) - y(clip(high)))}"/>${
      rows.map((v) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end"></text>`).join("")}${times.map((at) => `<text x="${x(at)}" y="${H - 4}" text-anchor="middle"></text>`).join("")}<path class="pb-curve" d="${path}"/><circle class="pb-end2" cx="${x(last.at)}" cy="${y(ctx.shown(k, last.y))}" r="5"/><g></g></svg>`; // nur eigene Zahlen
    const svg = box.firstChild;
    svg.setAttribute("aria-label", t("chartOf", { name: ctx.metric(k) }));
    [...rows.map((v) => ctx.number(v, step < 1 ? 1 : 0)), ...times.map(label)].forEach((text, i) => { svg.querySelectorAll("text")[i].textContent = text; });
    const cross = svg.lastChild;
    const leave = () => { tip.hidden = true; cross.innerHTML = ""; };
    const move = (e) => {
      const at = start + ((e.clientX - wrap.getBoundingClientRect().left - L) / (W - L - R)) * (end - start);
      const near = known.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
      const px = x(near.at);
      cross.innerHTML = `<line class="pb-cross" x1="${px}" x2="${px}" y1="10" y2="${H - B}"/><circle class="pb-end2" cx="${px}" cy="${y(ctx.shown(k, near.y))}" r="5"/>`;
      tip.hidden = false;
      tip.replaceChildren(h("b", {}, ctx.value(k, near.y)), h("span", {}, days > 60 ? ctx.date(near.at, { day: "numeric", month: "short", year: "numeric" }) : ctx.when(near.at)));
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(W - half, Math.max(half, px))}px`;
    };
    svg.onpointermove = move;
    svg.onpointerdown = move;
    svg.onpointerleave = leave;
  };
  let width = 0;
  new ResizeObserver(() => { if (wrap.clientWidth !== width && wrap.clientWidth) { width = wrap.clientWidth; draw(width); } }).observe(wrap);

  const sum = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const facts = h("div", { class: "pb-facts" }, [["chartLow", Math.min(...known.map((p) => p.low ?? p.y))], ["chartMean", sum(known.map((p) => p.y))], ["chartHigh", Math.max(...known.map((p) => p.high ?? p.y))]].map(([key, v]) => h("div", {}, h("b", {}, ctx.value(k, v)), h("span", {}, t(key)))));
  const table = () => {
    // Je Stunde oder je Tag eine Zeile, das Neuste zuerst
    const rows = new Map();
    for (const p of known) { const key = days > 1 ? ctx.dayOf(p.at) : Math.floor(p.at / HOUR); rows.set(key, [...(rows.get(key) || []), p]); }
    const cells = ["chartLow", "chartMean", "chartHigh"];
    return h("div", { class: "pb-tablebox" }, h("table", { class: "pb-table" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("chartTime")), cells.map((c) => h("th", { scope: "col" }, t(c))))),
      h("tbody", {}, [...rows.values()].reverse().map((list) => h("tr", {}, h("td", {}, days > 1 ? ctx.date(list[0].at, { day: "numeric", month: "short" }) : ctx.when(Math.floor(list[0].at / HOUR) * HOUR)),
        [Math.min(...list.map((p) => p.low ?? p.y)), sum(list.map((p) => p.y)), Math.max(...list.map((p) => p.high ?? p.y))].map((v) => h("td", {}, ctx.value(k, v))))))));
  };
  const more = h("div");
  const toggle = button(t("chartTable"), { iconName: "list", "aria-expanded": "false", onclick: () => { const on = toggle.getAttribute("aria-expanded") !== "true"; toggle.setAttribute("aria-expanded", String(on)); more.replaceChildren(on ? table() : ""); } });
  return h("div", {}, wrap, facts, h("p", { class: "pb-sub pb-lead" }, t("chartText")), h("div", { class: "pb-actions" }, toggle), more);
}
