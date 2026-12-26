// Zustand einer Pflanze und ihre Kachel in drei Varianten
const T = { cancel: "Abbrechen", close: "Schliessen", filter: "Filter", filterAll: "Alle", less: "Weniger", more: "Mehr", minutes: "Min.", missing: "{name} (fehlt)", moreHits: "{count} weitere, bitte suchen", nothingToChoose: "Nichts zur Auswahl", noHits: "Keine Treffer", search: "Suchen" };
const t = (key, values = {}) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), T[key] ?? key);
const num = (value) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
const withUnit = (value, k, units = true) => (value === null ? "–" : `${num(value)}${units ? `\u00a0${METRICS[k].unit}` : METRICS[k].unit === "%" ? "\u00a0%" : METRICS[k].unit === "°C" ? "°" : ""}`);
const days = (ms) => Math.floor(ms / DAY);
const ago = (ts) => { const d = days(Date.now() - ts); return Date.now() - ts < 60000 ? "gerade eben" : d === 0 ? "heute" : d === 1 ? "gestern" : `vor ${d} Tagen`; };
const ahead = (ts) => { const d = Math.round((ts - Date.now()) / DAY); return d < -1 ? `seit ${-d} Tagen fällig` : d === -1 ? "seit gestern fällig" : d === 0 ? "heute" : d === 1 ? "morgen" : `in ${d} Tagen`; };
const dueAt = (job) => job.last + job.every * DAY;
const isDue = (job) => Math.round((dueAt(job) - Date.now()) / DAY) <= 0;

const effective = (p, key) => p.own[key] ?? state.defaults[key];
function reading(p, k) {
  const s = sensor(p.sensors[k]);
  if (!s) return null;
  const [min, max] = p.limits[k] || METRICS[k].def;
  const value = s.value;
  return { k, s, value, min, max, is: value === null ? "lost" : value < min ? "low" : value > max ? "high" : "ok" };
}
const readings = (p) => M.map((k) => reading(p, k)).filter(Boolean);
const batteryOf = (p) => p.battery.map(sensor).filter((s) => s && s.value !== null).sort((a, b) => a.value - b.value)[0];
// Das Wichtigste zuerst: Problem, fehlende Messwerte, fällige Aufgabe, alles gut
function status(p) {
  const rules = effective(p, "rules");
  const all = readings(p);
  const bad = all.filter((r) => (r.is === "low" || r.is === "high") && rules[r.k]?.[r.is]);
  const due = p.tasks.filter(isDue);
  if (bad.length) {
    const first = bad[0];
    const text = first.k === "moisture" && first.is === "low" ? "Braucht Wasser" : METRICS[first.k][first.is];
    return { id: "problem", tone: first.k === "moisture" && first.is === "high" ? "wet" : "dry", text: bad.length > 1 ? `${text} +${bad.length - 1}` : text, bad, act: first.k === "moisture" && first.is === "low" ? "water" : first.k === "conductivity" && first.is === "low" ? "feed" : null };
  }
  if (all.some((r) => r.is === "lost")) return { id: "lost", tone: "lost", text: "Sensor meldet nichts", bad };
  if (due.length) return { id: "due", tone: "dry", text: `${due[0].name || TASKS[due[0].kind][0]} fällig`, bad, act: due[0].kind, job: due[0] };
  return { id: "ok", tone: "ok", text: all.length ? "Alles gut" : "Nach Zeitplan", bad };
}
const batteryIcon = (v) => (v < 20 ? "battery20" : v < 60 ? "battery50" : "battery");
const image = (p, cls = "") => h("img", { class: `pb-pic ${cls}`, src: p.pic.url, alt: "", style: p.pic.pos && `object-position:${p.pic.pos[0]}% ${p.pic.pos[1]}%`, draggable: "false" });

// Skala: der gute Bereich liegt in der Mitte, der Punkt ist der Messwert. Helligkeit logarithmisch
const curve = (k) => (k === "illuminance" ? Math.log10 : (x) => x);
function scale(r) {
  const f = curve(r.k);
  const [a, b] = [f(Math.max(r.min, r.k === "illuminance" ? 1 : r.min)), f(r.max)];
  const pad = (b - a) * 0.45 || 1;
  const pos = (v) => Math.min(98, Math.max(2, ((f(r.k === "illuminance" ? Math.max(1, v) : v) - (a - pad)) / (b - a + 2 * pad)) * 100));
  return { from: pos(r.min), to: pos(r.max), at: r.value === null ? null : pos(r.value) };
}
const bar = (r) => { const s = scale(r); return h("span", { class: `pb-bar pb-${r.is}` }, h("i", { style: `left:${s.from}%;width:${s.to - s.from}%` }), s.at !== null && h("b", { style: `left:${s.at}%` })); };
const flag = (r) => (r.is === "low" ? "Unter Soll" : r.is === "high" ? "Über Soll" : r.is === "lost" ? "Keine Messwerte" : "Im Soll");
const meter = (r, units) => h("div", { class: `pb-meter pb-${r.is}`, title: `${METRICS[r.k].name}: ${withUnit(r.value, r.k)}, ${flag(r)} (${withUnit(r.min, r.k)} bis ${withUnit(r.max, r.k)})` },
  h("span", { class: "pb-mv" }, icon(METRICS[r.k].icon, 17), h("b", {}, withUnit(r.value, r.k, units)), (r.is === "low" || r.is === "high") && h("em", {}, r.is === "low" ? "↓" : "↑")), bar(r));

const arc = (from, to, cls) => { const R = 62; const p = (q) => { const a = q * 2 * Math.PI - Math.PI / 2; return `${68 + R * Math.cos(a)} ${68 + R * Math.sin(a)}`; }; return to - from < 0.002 ? "" : `<path class="${cls}" d="M${p(from)}A${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${p(Math.min(to, from + 0.9999))}"/>`; };
function ring(p, show) {
  const r = show.ring !== "none" && reading(p, show.ring);
  const el = h("div", { class: `pb-ring${r && (r.is === "low" || r.is === "high") ? " pb-out" : ""}` });
  let inner = "";
  if (r) {
    const f = (v) => Math.min(1, Math.max(0, (v - METRICS[r.k].lo) / (METRICS[r.k].hi - METRICS[r.k].lo)));
    inner = `<circle class="pb-track" cx="68" cy="68" r="62"/>${arc(f(r.min), f(r.max), "pb-zone")}${r.value === null ? "" : arc(0, f(r.value), "pb-arc")}`;
  } else if (show.ring !== "none") {
    const job = p.tasks.find((x) => x.kind === "water");
    if (job) inner = `<circle class="pb-track" cx="68" cy="68" r="62"/>${arc(0, Math.max(0.01, Math.min(1, (dueAt(job) - Date.now()) / (job.every * DAY))), "pb-arc")}`;
  }
  el.innerHTML = `<svg viewBox="0 0 136 136" aria-hidden="true">${inner}</svg>`; // nur eigene Zahlen
  el.append(image(p));
  return el;
}

// options: preview, card (Dashboard), onDone, onOpen, onSettings, onGrab, onKey, variant
function tile(p, show = p.show, o = {}) {
  const variant = o.variant || state.variant.tile;
  const st = status(p);
  const compact = show.layout === "compact";
  const lead = show.ring !== "none" ? reading(p, show.ring) : null;
  const water = p.tasks.find((x) => x.kind === "water");
  const shown = show.order.filter((id) => !show.hide.includes(id));
  const bars = shown.filter((id) => METRICS[id]).map((k) => reading(p, k)).filter((r) => r && !(r === lead || (lead && r.k === lead.k)));
  const batt = batteryOf(p);
  const weak = batt && batt.value <= effective(p, "rules").battery.below;
  const showBatt = batt && (show.battery === "always" || show.battery === "icon" || (show.battery === "low" && weak));
  const battery = showBatt && h("span", { class: `pb-batt${weak ? " pb-weak" : ""}`, title: `Akku ${batt.device.name}: ${batt.value} %` }, icon(batteryIcon(batt.value), 17), (show.battery !== "icon" || weak) && `${batt.value} %`);
  const facts = [
    shown.includes("watered") && ["can", `Gegossen ${ago(p.watered)}`],
    shown.includes("due") && (() => { const next = [...p.tasks].sort((a, b) => dueAt(a) - dueAt(b))[0]; return next && ["calendar", `${next.name || TASKS[next.kind][0]} ${ahead(dueAt(next))}`]; })(),
  ].filter(Boolean);
  const extras = show.extra.map((id) => OTHER.find((x) => x.id === id) || (sensor(id) && { icon: METRICS[sensor(id).kind]?.icon || "battery", name: sensor(id).device.name, value: withUnit(sensor(id).value, sensor(id).kind) })).filter(Boolean);
  const act = st.act && TASKS[st.act] ? st.act : show.water === "always" ? "water" : null;
  const done = show.water !== "never" && act && !o.preview && h("button", { type: "button", class: `pb-btn pb-do${st.act ? " pb-urgent" : ""}`, onclick: (e) => o.onDone?.(act, e.currentTarget) }, icon(TASKS[act][1], 18), h("span", {}, { water: "Gegossen", feed: "Gedüngt", repot: "Umgetopft", cut: "Geschnitten", own: "Erledigt" }[act]));
  const fake = show.water !== "never" && act && o.preview && h("span", { class: `pb-btn pb-do${st.act ? " pb-urgent" : ""}` }, icon(TASKS[act][1], 18), h("span", {}, act === "water" ? "Gegossen" : "Erledigt"));
  const name = h("div", { class: "pb-tx" }, h("h3", {}, p.name || "Neue Pflanze"), show.latin && p.pid && h("span", { class: "pb-sub pb-latin" }, species(p.pid).latin));
  const gear = o.onSettings && iconButton("cog", `Einstellungen: ${p.name}`, o.onSettings);
  const grip = o.onGrab && h("button", { type: "button", class: "pb-ib pb-move", "aria-label": `${p.name} verschieben`, onpointerdown: (e) => o.onGrab(e, el), onkeydown: (e) => o.onKey(e, el) }, icon("drag"));
  const stateLine = h("span", { class: "pb-state" }, st.id === "ok" ? icon("check", 16) : icon(st.id === "lost" ? "offline" : st.act === "water" || st.tone === "wet" ? "water" : "alert", 16), h("span", {}, st.text));
  const big = lead ? h("div", { class: "pb-big" }, lead.value === null ? "–" : num(lead.value), h("span", { class: "pb-small-unit" }, METRICS[lead.k].unit))
    : show.ring !== "none" && water ? h("div", { class: "pb-big pb-words" }, isDue(water) ? "Heute" : Math.round((dueAt(water) - Date.now()) / DAY) === 1 ? "Morgen" : `${Math.round((dueAt(water) - Date.now()) / DAY)}`, !isDue(water) && Math.round((dueAt(water) - Date.now()) / DAY) > 1 && h("span", { class: "pb-small-unit" }, "Tage")) : null;
  const goal = lead ? `Soll ${num(lead.min)}–${num(lead.max)} ${METRICS[lead.k].unit}` : show.ring !== "none" && water ? (Math.round((dueAt(water) - Date.now()) / DAY) > 1 ? "bis zum Giessen" : "giessen") : "";
  const meters = bars.length > 0 && h("div", { class: `pb-meters pb-per${show.bars}` }, bars.map((r) => meter(r, show.units)));
  const line = (facts.length > 0 || extras.length > 0) && h("div", { class: "pb-facts2" }, facts.map(([i, text]) => h("span", {}, icon(i, 16), text)), extras.map((x) => h("span", { title: x.name }, icon(x.icon, 16), x.value)));
  const open = !o.preview && h("button", { type: "button", class: "pb-open", "aria-label": `${p.name} öffnen`, onclick: () => o.onOpen?.() });
  const cls = `pb-tile pb-t-${compact ? "compact" : variant} pb-s-${st.tone}${show.image ? "" : " pb-noimg"}`;
  const info = h("div", { class: "pb-info" }, stateLine, big, goal && h("span", { class: "pb-sub" }, goal));
  let el;
  if (compact) {
    el = h("article", { class: cls }, open, h("div", { class: "pb-tl" }, show.image && ring(p, show), name, h("div", { class: "pb-cr" }, big, stateLine), gear, grip),
      (bars.length > 0 || showBatt) && h("div", { class: "pb-mini" }, bars.map((r) => h("span", { class: `pb-${r.is}`, title: METRICS[r.k].name }, icon(METRICS[r.k].icon, 15), withUnit(r.value, r.k, show.units))), battery), done || fake || null);
  } else if (variant === "b") {
    el = h("article", { class: cls }, show.image && h("div", { class: "pb-cover" }, image(p), h("div", { class: "pb-shade" }), stateLine.cloneNode(true)), open,
      h("div", { class: "pb-tl" }, name, battery, gear, grip), h("div", { class: "pb-bline" }, !show.image && stateLine, big, h("span", { class: "pb-sub" }, goal), lead && bar(lead)), meters, line, done || fake || null);
  } else if (variant === "c") {
    el = h("article", { class: cls }, show.image && h("div", { class: "pb-side" }, image(p)), open,
      h("div", { class: "pb-body" }, h("div", { class: "pb-tl" }, name, battery, gear, grip), info, meters, line, done || fake || null));
  } else {
    el = h("article", { class: cls }, open, h("div", { class: "pb-tl" }, name, battery, gear, grip), h("div", { class: "pb-ringrow" }, show.image && ring(p, show), info), meters, line, done || fake || null);
  }
  el.style.setProperty("--c", show.color);
  return el;
}
