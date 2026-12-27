// Mockup: Zeiten pro Person und Meldungen pro Pflanze. Alle Daten sind erfunden, nichts wird gespeichert oder gesendet.
const [{ h, icon, button, iconButton, badge, toggle, chips, stepper, tabs, openDialog, toast }, { STYLES }, { METRICS }, { translate }, { bar: gauge }, { DRAWING }] = await Promise.all(["ui", "styles", "metrics", "strings", "tiles", "pictures"].map(__mod));
const t = (key, values) => { const own = { less: "weniger", more: "mehr", close: "Schliessen" }[key]; return own || translate("de", key, values); };
const query = new URLSearchParams(location.search);
if (query.get("theme")) document.documentElement.dataset.theme = query.get("theme");

const CSS = `
.home { max-width: 760px; margin: 0 auto; padding: 24px 16px 40px; color: var(--pb-text); }
.home h1 { margin: 0 0 6px; font-size: 24px; } .home h2 { margin: 26px 0 10px; font-size: 17px; }
.day { position: relative; height: 26px; margin-top: 10px; }
.day i { position: absolute; top: 4px; height: 8px; border-radius: 4px; background: var(--pb-soft); }
.day .night { background: color-mix(in srgb, #6366f1 38%, var(--pb-card)); }
.day b { position: absolute; top: 0; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; background: var(--pb-accent); border: 3px solid var(--pb-card); box-sizing: border-box; }
.day span { position: absolute; top: 15px; transform: translateX(-50%); color: var(--pb-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.day.now i:first-child { background: color-mix(in srgb, var(--pb-accent) 45%, var(--pb-card)); }
.person { flex-wrap: wrap; } .person > .day { flex: 0 0 100%; margin: 2px 0 4px; }
.sum { padding: 12px 14px; border-radius: 14px; background: color-mix(in srgb, var(--pb-accent) 10%, var(--pb-card)); line-height: 1.5; margin: 12px 0; }
.watch { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 0; }
.watch .pb-tx b { font-weight: 500; } .watch.off :is(.pb-badge, .pb-tx) { opacity: .6; }
.item + .item { border-top: 1px solid var(--pb-line); }
.detail { padding: 4px 0 14px 48px; display: grid; gap: 12px; } .detail .pb-ch { margin-bottom: 6px; }
.pb-origin { white-space: nowrap; }
.inline { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px 0; }
.inline .pb-input { width: 146px; } .inline .t { display: inline-flex; align-items: center; }
.tiles { display: grid; gap: 14px; max-width: 460px; }
.tiles .pb-tile { border: 1px solid color-mix(in srgb, var(--c) 35%, var(--pb-line)); border-radius: 22px; background: linear-gradient(100deg, color-mix(in srgb, var(--c) 20%, var(--pb-card)), var(--pb-card) 70%); }
.lead { display: grid; gap: 7px; margin: 4px 0 2px; }
.lead .pb-bar { height: 10px; } .lead .pb-bar b { width: 18px; height: 18px; margin: -9px 0 0 -9px; }
.lead .ends { position: relative; height: 15px; color: var(--pb-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.lead .ends span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.lead .far { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; }
.near .far, .near .side em { color: light-dark(#a16207, #fbbf24); } .dry .far, .dry .side em { color: var(--pb-dry); }
.near .lead .pb-bar b, .near .side .pb-bar b { background: light-dark(#ca8a04, #fbbf24); }
.side { display: grid; justify-items: stretch; gap: 6px; width: 118px; text-align: right; } .side em { font-style: normal; font-size: 12.5px; color: var(--pb-muted); }
@media (max-width: 600px) { .detail { padding-left: 0; } .watch .pb-origin:not(.pb-own) { display: none; } }
`;
const host = document.createElement("pb-mock");
const dark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
host.style.colorScheme = dark() ? "dark" : "light";
document.body.prepend(host);
const root = host.attachShadow({ mode: "open" });
root.append(h("style", {}, STYLES + CSS));

const slot = (make) => { const el = h("div"); const draw = () => el.replaceChildren(...[make(draw)].flat(Infinity).filter(Boolean)); draw(); return el; };
const line = (left, title, text, ...right) => h("div", { class: "pb-line" }, left, h("div", { class: "pb-tx" }, h("b", {}, title), text && h("span", { class: "pb-sub" }, text)), ...right);
const block = (title, text, ...body) => h("div", { class: "pb-blockcard" }, h("div", { class: "pb-bh" }, h("h3", {}, title), text && h("span", { class: "pb-sub" }, text)), ...body);
const info = (text, amber) => h("div", { class: `pb-info2${amber ? " pb-amber" : ""}` }, icon(amber ? "alert" : "info"), h("div", {}, text));
const origin = (own, text) => h("span", { class: `pb-origin${own ? " pb-own" : ""}` }, icon(own ? "pen" : "check", 14), text);

/* ---------- Zeiten ---------- */
const all = { fixed: true, at: ["09:00", "18:00"], urgent: true, bundle: true, quiet: true, from: "21:30", to: "07:30" };
const people = [
  { id: "anna", name: "Anna", phones: "iPhone Anna", own: { fixed: true, at: ["08:00", "18:00"], urgent: false, bundle: true, quiet: true, from: "21:30", to: "07:30" } },
  { id: "ben", name: "Ben", phones: "Pixel Ben, Tablet Küche", own: null },
  { id: "lea", name: "Lea", phones: "iPhone Lea", own: { fixed: false, at: ["12:00"], urgent: true, bundle: true, quiet: true, from: "22:00", to: "10:00" } },
];
const words = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} und ${list.at(-1)}`);
const short = (x) => [x.fixed ? `Um ${words(x.at)}` : "Sobald etwas fällig ist", x.bundle ? "alles in einer Meldung" : "jede Pflanze einzeln"].join(", ");
const long = (x) => (x.fixed
  ? `${x.at.length === 1 ? "Einmal" : `${x.at.length}-mal`} am Tag, um ${words(x.at)}. ${x.urgent ? "Kälte und Hitze kommen sofort." : "Dazwischen kommt nichts, auch nicht bei Kälte und Hitze."} Ist nichts fällig, kommt keine Meldung.`
  : `Jede Meldung kommt, sobald sie fällig ist${x.quiet ? `, aber nicht zwischen ${x.from} und ${x.to}` : ""}.`);
const part = (clock) => { const [a, b] = clock.split(":").map(Number); return ((a * 60 + b) / 1440) * 100; };
const inQuiet = (x, at) => x.quiet && (x.from > x.to ? at >= x.from || at < x.to : at >= x.from && at < x.to);
const day = (x) => h("div", { class: `day${x.fixed ? "" : " now"}`, "aria-hidden": "true" }, h("i", { style: "left:0;right:0" }),
  x.quiet && (x.from > x.to ? [h("i", { class: "night", style: `left:0;width:${part(x.to)}%` }), h("i", { class: "night", style: `left:${part(x.from)}%;right:0` })] : h("i", { class: "night", style: `left:${part(x.from)}%;width:${part(x.to) - part(x.from)}%` })),
  x.fixed && x.at.map((at) => [h("b", { style: `left:${part(at)}%` }), h("span", { style: `left:${part(at)}%` }, at)]));
const clock = (value, label, set) => h("input", { type: "time", class: "pb-input", "aria-label": label, value, required: true, onchange: (e) => { if (e.target.value) set(e.target.value); else e.target.value = value; } });
const nextTime = (x) => ["08:00", "18:00", "12:00", "15:00", "20:00", "10:00"].find((at) => !x.at.includes(at)) || "11:00";

// Die Einstellungen selbst: gleich für den Standard und für eine Person
const timesEdit = (x, redraw) => [
  h("div", { class: "sum", role: "status" }, long(x)),
  block("Wann melden", "", chips({ label: "Wann melden", value: x.fixed ? "fixed" : "now", items: [{ id: "fixed", label: "Zu festen Zeiten", iconName: "clock" }, { id: "now", label: "Sofort", iconName: "bell" }], onChange: (v) => { x.fixed = v === "fixed"; redraw(); } }),
    x.fixed && h("div", { style: "margin-top:12px" }, h("ul", { class: "pb-at" }, x.at.map((at, i) => h("li", {}, h("span", {}, "Meldung um"), clock(at, `Uhrzeit ${i + 1}`, (now) => { x.at[i] = now; x.at = [...new Set(x.at)].sort(); redraw(); }), x.at.length > 1 && iconButton("trash", `${at} entfernen`, () => { x.at.splice(i, 1); redraw(); })))),
      h("div", { class: "pb-actions" }, button("Weitere Uhrzeit", { iconName: "plus", "data-key": "addtime", onclick: () => { x.at = [...x.at, nextTime(x)].sort(); redraw(); } }))),
    x.fixed && x.at.some((at) => inQuiet(x, at)) && info(`${words(x.at.filter((at) => inQuiet(x, at)))} liegt in der Ruhezeit. Diese Meldung kommt erst um ${x.to}.`, true),
    x.fixed && line(badge("temp", "#dc2626"), "Kälte und Hitze trotzdem sofort", "Aus: auch das wartet auf die nächste Uhrzeit", toggle("Kälte und Hitze trotzdem sofort", x.urgent, (v) => { x.urgent = v; redraw(); }, { "data-key": "urgent" }))),
  block("Sammelmeldung", "", line(badge("list"), "Mehrere Pflanzen zusammenfassen", "Eine Meldung mit allem, was fällig ist", toggle("Mehrere Pflanzen zusammenfassen", x.bundle, (v) => { x.bundle = v; redraw(); }))),
  block("Ruhezeit", "", line(badge("moon", "#6366f1"), "Nachts nichts senden", "Was sich ansammelt, kommt danach einmal", toggle("Nachts nichts senden", x.quiet, (v) => { x.quiet = v; redraw(); })),
    x.quiet && h("div", { class: "pb-times pb-between" }, h("span", {}, h("span", {}, "von"), clock(x.from, "Ruhe von", (v) => { x.from = v; redraw(); })), h("span", {}, h("span", {}, "bis"), clock(x.to, "Ruhe bis", (v) => { x.to = v; redraw(); })))),
];
const ownSwitch = (person, redraw) => chips({ label: "Zeiten", value: person.own ? "own" : "all", items: [{ id: "all", label: "Wie Standard" }, { id: "own", label: "Eigene Zeiten" }], onChange: (v) => { person.own = v === "own" ? structuredClone(all) : null; redraw(); } });

const openTimes = (title, target, person, done) => {
  const dialog = openDialog(root, t, {
    title, small: true, onClose: done, footer: [button("Fertig", { iconName: "check", primary: true, onclick: () => dialog.close() })],
    body: slot((redraw) => [person && ownSwitch(person, redraw), person && !person.own ? [h("div", { class: "sum" }, long(all)), h("p", { class: "pb-sub pb-lead" }, "Gilt der Standard, ändert sich diese Person mit, wenn du ihn änderst.")] : timesEdit(person ? person.own : target, redraw)]),
  });
};
const later = () => block("Später erinnern", "So lange ist nach dem Knopf in der Meldung Ruhe", stepper(t, { label: "Später erinnern", value: 3, min: 1, max: 72, step: 6, unit: "Stunden", onChange: () => {} }));
const timesA = () => slot((redraw) => [
  h("p", { class: "pb-sub pb-lead" }, "Jede Person bekommt ihre Meldungen zu ihren Zeiten. Wer nichts Eigenes hat, folgt dem Standard."),
  h("button", { type: "button", class: "pb-group2 person", "data-person": "all", onclick: () => openTimes("Standard für alle", all, null, redraw) }, badge("group"), h("span", { class: "pb-tx" }, h("b", {}, "Standard für alle"), h("span", { class: "pb-sub" }, short(all))), icon("next"), day(all)),
  h("div", { class: "pb-grouphead" }, h("h3", {}, "Personen", h("span", {}, "Alle, die ein Telefon mit der Home Assistant App haben"))),
  people.map((person) => h("button", { type: "button", class: "pb-group2 person", "data-person": person.id, onclick: () => openTimes(person.name, null, person, redraw) }, badge("phone"),
    h("span", { class: "pb-tx" }, h("b", {}, person.name), h("span", { class: "pb-sub" }, short(person.own || all)), h("span", { class: "pb-sub" }, person.phones)), origin(!!person.own, person.own ? "Eigene" : "Standard"), icon("next"), day(person.own || all))),
  info("Notify-Gruppen aus Home Assistant bekommen die Meldungen nach dem Standard. Wer darin ist, lässt sich nicht auslesen."), h("div", { style: "height:12px" }), later(),
]);
const timesB = () => slot((redraw) => {
  const card = (name, sub, x, person) => block(name, sub, person && ownSwitch(person, redraw), (!person || person.own) && [
    h("div", { class: "inline" }, chips({ label: `${name}: wann melden`, value: x.fixed ? "fixed" : "now", items: [{ id: "fixed", label: "Feste Zeiten" }, { id: "now", label: "Sofort" }], onChange: (v) => { x.fixed = v === "fixed"; redraw(); } })),
    x.fixed && h("div", { class: "inline" }, x.at.map((at, i) => h("span", { class: "t" }, clock(at, `Uhrzeit ${i + 1}`, (now) => { x.at[i] = now; x.at = [...new Set(x.at)].sort(); redraw(); }), x.at.length > 1 && iconButton("trash", `${at} entfernen`, () => { x.at.splice(i, 1); redraw(); }))), iconButton("plus", "Uhrzeit hinzufügen", () => { x.at = [...x.at, nextTime(x)].sort(); redraw(); })),
    x.fixed && line(badge("temp", "#dc2626"), "Kälte und Hitze trotzdem sofort", "", toggle("Kälte und Hitze trotzdem sofort", x.urgent, (v) => { x.urgent = v; })),
    line(badge("list"), "Mehrere Pflanzen zusammenfassen", "", toggle("Mehrere Pflanzen zusammenfassen", x.bundle, (v) => { x.bundle = v; })),
    line(badge("moon", "#6366f1"), "Nachts nichts senden", x.quiet && `${x.from} bis ${x.to}`, toggle("Nachts nichts senden", x.quiet, (v) => { x.quiet = v; redraw(); })),
  ]);
  return [h("p", { class: "pb-sub pb-lead" }, "Jede Person bekommt ihre Meldungen zu ihren Zeiten."), card("Standard für alle", "", all, null), people.map((person) => card(person.name, person.phones, person.own, person))];
});

/* ---------- Pflanze ---------- */
const N = "\u00a0";
const standard = () => ({ moisture: { on: true, low: true, high: true, hours: 2 }, conductivity: { on: true, low: true, high: false, hours: 24 }, temperature: { on: true, low: true, high: true, hours: 1 }, humidity: { on: false, low: true, high: true, hours: 24 }, battery: { on: true }, lost: { on: true }, water: { on: true }, feed: { on: true } });
const rules = standard();
rules.temperature.on = false;
const LIMITS = { moisture: [`20${N}%`, `60${N}%`], conductivity: [`350${N}μS/cm`, `2000${N}μS/cm`], temperature: [`15${N}°C`, `30${N}°C`], humidity: [`40${N}%`, `80${N}%`] };
const NAME = { moisture: "Bodenfeuchte", conductivity: "Leitfähigkeit", temperature: "Temperatur", humidity: "Luftfeuchte", battery: "Batterie schwach", lost: "Sensor ausgefallen", water: "Giessen nach Zeitplan", feed: "Düngen nach Zeitplan" };
const LOOK = { battery: ["batteryalert", "#d97706"], lost: ["offline", "#64748b"], water: ["can", "#2563eb"], feed: ["feed", "#a16207"] };
const look = (k) => LOOK[k] || [METRICS[k].icon, METRICS[k].color];
const says = (k) => {
  const r = rules[k];
  if (!r.on) return "Keine Meldung";
  if (LIMITS[k]) return `${[r.low && `unter ${LIMITS[k][0]}`, r.high && `über ${LIMITS[k][1]}`].filter(Boolean).join(" oder ")}, ${r.hours ? `nach ${r.hours} Std.` : "sofort"}`;
  return { battery: `Unter 15${N}%`, lost: "Nach 12 Std. ohne Wert", water: "Alle 7 Tage", feed: "Alle 30 Tage" }[k];
};
const isOwn = (k) => JSON.stringify(rules[k]) !== JSON.stringify(standard()[k]);
let opened = null;
const detail = (k, redraw) => h("div", { class: "detail" },
  h("div", {}, h("div", { class: "pb-ch" }, "Melden, wenn der Wert"), chips({ label: "Melden, wenn der Wert", multi: true, value: ["low", "high"].filter((s) => rules[k][s]), items: [{ id: "low", label: `unter ${LIMITS[k][0]}` }, { id: "high", label: `über ${LIMITS[k][1]}` }], onChange: (v) => { rules[k].low = v.includes("low"); rules[k].high = v.includes("high"); rules[k].on = v.length > 0; if (!v.length) { rules[k].low = rules[k].high = true; } redraw(); } })),
  h("div", {}, h("div", { class: "pb-ch" }, "Erst melden nach"), stepper(t, { label: "Erst melden nach", value: rules[k].hours, min: 0, max: 336, step: 6, unit: "Stunden", onChange: (n) => { rules[k].hours = n; redraw(); } })),
  isOwn(k) && h("div", { class: "pb-actions" }, button("Auf Standard zurücksetzen", { iconName: "restore", onclick: () => { rules[k] = standard()[k]; redraw(); } })));
const watch = (k, redraw) => h("div", { class: "item" }, h("div", { class: `watch${rules[k].on ? "" : " off"}`, "data-watch": k }, badge(...look(k)), h("div", { class: "pb-tx" }, h("b", {}, NAME[k]), h("span", { class: "pb-sub" }, says(k))),
  origin(isOwn(k), isOwn(k) ? "Eigen" : "Standard"), LIMITS[k] && rules[k].on && iconButton("pen", `${NAME[k]}: Einzelheiten`, () => { opened = opened === k ? null : k; redraw(); }, { "data-key": `more:${k}`, "aria-expanded": String(opened === k) }),
  toggle(NAME[k], rules[k].on, (v) => { rules[k].on = v; redraw(); }, { "data-key": `on:${k}` })), LIMITS[k] && rules[k].on && opened === k && detail(k, redraw));
const lead = () => h("p", { class: "pb-sub pb-lead" }, "Nur was hier an ist, wird gemeldet und zählt für \"Alles gut\". Im Panel bleibt jeder Wert ausserhalb des guten Bereichs farbig.");
const [VALUES, OTHERS] = [Object.keys(LIMITS), Object.keys(LOOK)];
const others = () => [block("Empfänger", "", line(badge("group"), "Familie", "iPhone Anna, Pixel Ben", origin(false, "Standard"))), block("Zeiten", "", line(badge("clock"), "Anna um 08:00 und 18:00, Ben um 09:00 und 18:00", "Einstellen unter Mitteilungen > Zeiten"))];
const plantA = () => slot((redraw) => [lead(), block("Messwerte", "", VALUES.map((k) => watch(k, redraw))), block("Sensoren und Zeitplan", "", OTHERS.map((k) => watch(k, redraw))), others()]);
const plantB = () => slot((redraw) => {
  const group = (keys) => chips({ label: "Melden", multi: true, value: keys.filter((k) => rules[k].on), items: keys.map((k) => ({ id: k, label: NAME[k], iconName: look(k)[0] })), onChange: (v) => { keys.forEach((k) => { rules[k].on = v.includes(k); }); redraw(); } });
  const on = VALUES.filter((k) => rules[k].on);
  return [lead(), block("Was gemeldet wird", "Antippen schaltet an und aus", group(VALUES), h("div", { style: "height:10px" }), group(OTHERS)),
    block("Ab wann", "", on.length ? on.map((k) => line(badge(...look(k)), NAME[k], says(k), iconButton("pen", `${NAME[k]}: Einzelheiten`, () => { opened = opened === k ? null : k; redraw(); }))) : h("p", { class: "pb-sub pb-lead" }, "Kein Messwert wird gemeldet."), on.includes(opened) && detail(opened, redraw)), others()];
});

/* ---------- Allgemein: Übersetzen mit KI ---------- */
const ai = { on: true, entity: "" };
const general = () => slot((redraw) => [
  block("Pflegetipps übersetzen", "", line(badge("text", "#7c3aed"), "Mit KI auf Deutsch übersetzen", "OpenPlantbook liefert die Tipps auf Englisch", toggle("Mit KI übersetzen", ai.on, (v) => { ai.on = v; redraw(); }, { "data-key": "ai" })),
    ai.on && [
      h("label", { class: "pb-field" }, h("span", { class: "pb-ch" }, "Welche KI"), h("select", { class: "pb-select pb-wide", "aria-label": "Welche KI", onchange: (e) => { ai.entity = e.target.value; } }, [["", "Standard von Home Assistant"], ["a", "Google AI Task"], ["b", "Ollama AI Task (lokal)"]].map(([value, name]) => h("option", { value, ...(value === ai.entity && { selected: true }) }, name)))),
      info("Jede Art wird einmal übersetzt und dann behalten. Gesendet werden nur der Name der Art und ihre Tipps. Je nach KI kostet das etwas."),
      h("div", { class: "pb-actions" }, button("5 Arten jetzt übersetzen", { iconName: "sync", "data-key": "translate", onclick: () => toast(root, "Mockup: nichts gesendet") })),
    ]),
  block("OpenPlantbook", "", line(badge("link"), "Verbunden", "Ändern unter Einstellungen > Geräte & Dienste")),
]);
const CARE = [
  ["can", "Giessen", "Lift the pot: if it feels light, it needs water. Empty the saucer after half an hour.", "Topf kurz anheben: Fühlt er sich leicht an, braucht er Wasser. Den Untersetzer nach einer halben Stunde leeren."],
  ["sun", "Licht", "An east-facing window suits it well. Give the pot a quarter turn once a month so it does not lean.", "Ein Fenster nach Osten passt gut. Den Topf einmal im Monat um ein Viertel drehen, sonst wächst die Pflanze schief."],
  ["soil", "Erde", "Ordinary potting mix will do. Two handfuls of bark chips let the water run through faster.", "Gewöhnliche Blumenerde genügt. Mit zwei Handvoll Rindenstücken läuft das Wasser rascher durch."],
  ["feed", "Düngen", "Liquid plant food with every fourth watering. None for two months after repotting.", "Flüssigdünger bei jedem vierten Giessen. Nach dem Umtopfen zwei Monate lang keinen."],
  ["cut", "Schneiden", "Shorten long shoots just above a node, with clean scissors.", "Zu lange Triebe mit einer sauberen Schere knapp über einem Knoten kürzen."],
];
let original = false;
const care = () => slot((redraw) => [CARE.map(([sign, title, en, de]) => h("div", { class: "pb-care" }, icon(sign), h("div", {}, h("b", {}, title), h("div", {}, original ? en : de)))),
  h("p", { class: "pb-sub pb-lead" }, `${original ? "Original aus OpenPlantbook." : "Aus OpenPlantbook, mit KI übersetzt."} Ohne Gewähr.`),
  h("div", { class: "pb-actions" }, button(original ? "Übersetzung anzeigen" : "Original anzeigen", { iconName: "text", "data-key": "original", onclick: () => { original = !original; redraw(); } }))]);

/* ---------- Kompakte Kachel: Balken für den grossen Wert ---------- */
const LOW = 20;
const HIGH = 60;
const circle = (value) => { const el = h("div", { class: `pb-ring${value < LOW ? " pb-out" : ""}` }); const p = (part) => { const a = part * 2 * Math.PI - Math.PI / 2; return `${68 + 62 * Math.cos(a)} ${68 + 62 * Math.sin(a)}`; }; el.innerHTML = `<svg viewBox="0 0 136 136"><circle class="pb-track" cx="68" cy="68" r="62"/><path class="pb-zone" d="M${p(0.2)}A62 62 0 0 1 ${p(0.6)}"/><path class="pb-arc" d="M${p(0)}A62 62 0 0 1 ${p(value / 100)}"/></svg>`; el.append(h("img", { class: "pb-pic", src: DRAWING, alt: "" })); return el; };
const far = (value) => (value < LOW ? `${LOW - value}${N}% unter der Grenze` : `noch ${value - LOW}${N}% bis zum Giessen`);
const compactTile = (kind, name, value, color, other) => {
  const mood = value < LOW ? "dry" : value - LOW <= 4 ? "near" : "ok";
  const r = { value, min: LOW, max: HIGH, is: value < LOW ? "low" : "ok" };
  const meter = gauge("moisture", r);
  const big = h("div", { class: "pb-big" }, String(value), h("span", { class: "pb-small-unit" }, "%"));
  const state = h("span", { class: "pb-state" }, icon(mood === "dry" ? "water" : "check", 16), h("span", {}, mood === "dry" ? "Braucht Wasser" : "Alles gut"));
  const zone = meter.querySelector("i").style;
  const [from, to] = [parseFloat(zone.left), parseFloat(zone.left) + parseFloat(zone.width)];
  return h("article", { class: `pb-tile pb-compact pb-s-${mood === "dry" ? "dry" : "ok"} ${mood}`, style: `--c:${color}` },
    h("div", { class: "pb-tl" }, circle(value), h("div", { class: "pb-tx" }, h("h3", {}, name)), kind === "b" ? h("div", { class: "pb-cr side" }, big, meter, h("em", {}, value < LOW ? `${LOW - value}${N}% zu tief` : `noch ${value - LOW}${N}%`)) : h("div", { class: "pb-cr" }, big, state), iconButton("cog", "Einstellungen", () => {})),
    kind === "a" && h("div", { class: "lead" }, h("div", { class: "far" }, icon("can", 17), far(value)), meter, h("div", { class: "ends" }, h("span", { style: `left:${from}%` }, `${LOW}${N}%`), h("span", { style: `left:${to}%` }, `${HIGH}${N}%`))),
    h("div", { class: "pb-mini" }, h("span", {}, icon(other[0], 15), other[1]), h("span", {}, icon("can", 15), other[2])));
};
const tiles = (kind) => h("div", { class: "tiles" }, compactTile(kind, "Monstera", 28, "#3f8f4f", ["bolt", `402${N}μS/cm`, "Gegossen vor 4 Tagen"]), compactTile(kind, "Glücksklee", 23, "#0f766e", ["bolt", `510${N}μS/cm`, "Gegossen vor 6 Tagen"]), compactTile(kind, "Ufopflanze", 14, "#b45309", ["sun", `2400${N}lx`, "Gegossen vor 9 Tagen"]));

/* ---------- Fenster und Auswahl ---------- */
const bar = (items, value) => h("div", { class: "pb-tabs" }, tabs(items.map(([id, iconName, label]) => ({ id, iconName, label })), value, () => toast(root, "Im Mockup ist nur dieser Reiter gezeichnet")));
const view = (title, body, items, value) => { const dialog = openDialog(root, t, { title, body: h("div", { class: "pb-pane" }, body), bar: bar(items, value), footer: [button("Abbrechen", { iconName: "close", onclick: () => dialog.close() }), button("Speichern", { iconName: "check", primary: true, onclick: () => { dialog.close(); toast(root, "Mockup: nichts gespeichert"); } })] }); };
const HUB = [["people", "group", "Empfänger"], ["basis", "bell", "Standard"], ["times", "clock", "Zeiten"]];
const PLANT = [["look", "eye", "Anzeige"], ["sens", "soil", "Sensoren"], ["push", "bell", "Mitteilungen"], ["tasks", "repeat", "Erinnerungen"]];
const ALL = [...HUB, ["general", "cog", "Allgemein"]];
const DETAIL = [["now", "leaf", "Übersicht"], ["chart", "chart", "Verlauf"], ["log", "history", "Protokoll"], ["care", "info", "Pflege"]];
const VIEWS = {
  "tile-a": ["A Balken über die ganze Breite", "Mit Grenzen und Abstand in Worten. Empfehlung", () => { openDialog(root, t, { title: "Kompakte Kachel A", body: tiles("a") }); }],
  "tile-b": ["B Kleiner Balken unter dem Wert", "Kachel bleibt gleich hoch, der Balken ist kurz und \"Alles gut\" entfällt", () => { openDialog(root, t, { title: "Kompakte Kachel B", body: tiles("b") }); }],
  "general-a": ["A Ein Fenster für alles", "Das Zahnrad ersetzt die Glocke, \"Allgemein\" ist der vierte Reiter. Empfehlung", () => view("Einstellungen", general(), ALL, "general")],
  "general-b": ["B Eigenes Fenster", "Zahnrad zusätzlich neben der Glocke", () => { const dialog = openDialog(root, t, { title: "Einstellungen", small: true, body: general(), footer: [button("Speichern", { iconName: "check", primary: true, onclick: () => dialog.close() })] }); }],
  care: ["Reiter Pflege", "So sieht der übersetzte Text aus", () => { openDialog(root, t, { title: "Monstera", look: { color: "#3f8f4f", symbol: "leaf", where: "Monstera deliciosa · Küche" }, bar: bar(DETAIL, "care"), body: h("div", { class: "pb-pane" }, care()) }); }],
  "times-a": ["A Liste der Personen", "Kurz und übersichtlich, Antippen öffnet die Zeiten. Empfehlung", () => view("Mitteilungen", timesA(), HUB, "times")],
  "times-b": ["B Alles auf einer Seite", "Alles sofort sichtbar, wird mit jeder Person länger", () => view("Mitteilungen", timesB(), HUB, "times")],
  "plant-a": ["A Schalter je Messwert", "Man sieht bei jedem Schalter, wann er meldet. Empfehlung", () => view("Monstera", plantA(), PLANT, "push")],
  "plant-b": ["B Knöpfe zum Antippen", "Am schnellsten, die Einzelheiten stehen darunter", () => view("Monstera", plantB(), PLANT, "push")],
};
const pick = (key) => h("button", { type: "button", class: "pb-group2", "data-view": key, onclick: VIEWS[key][2] }, badge({ times: "clock", general: "cog" }[key.split("-")[0]] || "leaf"), h("span", { class: "pb-tx" }, h("b", {}, VIEWS[key][0]), h("span", { class: "pb-sub" }, VIEWS[key][1])), icon("next"));
root.append(h("div", { class: "home" }, h("h1", {}, "Mockup: Zeiten, Meldungen, Übersetzen"), h("p", { class: "pb-sub" }, "Alle Daten sind erfunden. Es wird nichts gespeichert und nichts gesendet."),
  h("h2", {}, "Kompakte Kachel: wie nah am Giessen?"), ["tile-a", "tile-b"].map(pick), h("h2", {}, "Zeiten pro Person"), ["times-a", "times-b"].map(pick), h("h2", {}, "Was eine Pflanze meldet"), ["plant-a", "plant-b"].map(pick), h("h2", {}, "Pflegetipps übersetzen"), ["general-a", "general-b", "care"].map(pick)));
VIEWS[query.get("view")]?.[2]();
document.body.dataset.ready = "";
