// Mockup: Erinnerungen nach Zeitplan, für eine oder mehrere Pflanzen. Alle Daten sind erfunden, nichts wird gespeichert oder gesendet.
const [{ h, icon, button, iconButton, badge, toggle, chips, stepper, tabs, openDialog, toast }, { STYLES }, { TASKS }, { translate }] = await Promise.all(["ui", "styles", "metrics", "strings"].map(__mod));
const t = (key, values) => translate("de", key, values);
const query = new URLSearchParams(location.search);
if (query.get("theme")) document.documentElement.dataset.theme = query.get("theme");

const CSS = `
.home { max-width: 760px; margin: 0 auto; padding: 24px 16px 40px; color: var(--pb-text); }
.home h1 { margin: 0 0 6px; font-size: 24px; } .home h2 { margin: 26px 0 10px; font-size: 17px; }
.task { border-top: 1px solid var(--pb-line); } .task:first-of-type { border-top: 0; }
.head { display: flex; align-items: center; gap: 12px; min-height: 64px; }
.head > button.open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 8px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.head .pb-tx { flex: 1; min-width: 0; } .head .pb-tx b { display: block; font-weight: 600; } .task.off :is(.pb-badge, .pb-tx) { opacity: .62; }
.edit { display: grid; gap: 16px; padding: 4px 0 18px 48px; } .edit .pb-ch { margin-bottom: 8px; }
.sum { padding: 12px 14px; border-radius: 14px; background: color-mix(in srgb, var(--pb-accent) 10%, var(--pb-card)); line-height: 1.5; }
.faces { display: flex; align-items: center; } .faces > span + span { margin-left: -9px; }
.face { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 50%; border: 2px solid var(--pb-card); box-sizing: border-box; color: #fff; background: var(--s); }
.face.big { width: 52px; height: 52px; border: 0; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
.pick { position: relative; display: grid; justify-items: center; gap: 7px; padding: 12px 6px 10px; min-width: 0; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); color: inherit; font: inherit; font-size: 13.5px; text-align: center; cursor: pointer; }
.pick small { color: var(--pb-muted); font-size: 12px; } .pick span.name { width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pick[aria-pressed="true"], .pick[aria-checked="true"] { border-color: var(--pb-accent); background: color-mix(in srgb, var(--pb-accent) 12%, var(--pb-card)); }
.pick .tick { position: absolute; top: 7px; right: 7px; display: none; width: 22px; height: 22px; place-items: center; border-radius: 50%; background: var(--pb-accent); color: var(--pb-card); } .pick[aria-pressed="true"] .tick { display: grid; }
.pick .pb-badge { width: 46px; height: 46px; }
.step { margin-top: 20px; } .step:first-of-type { margin-top: 14px; } .step > h3 { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 15.5px; } .step > h3 i { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--pb-soft); font-style: normal; font-size: 13px; } .step > h3 button { margin-left: auto; }
.plan { display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px 0; border: 0; border-top: 1px solid var(--pb-line); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; } .plan:first-of-type { border-top: 0; } .plan b { display: block; }
.plan .faces { margin-top: 6px; }
.pb-blockcard + div > .pb-blockcard, .pb-pane .pb-blockcard + .pb-blockcard { margin-top: 14px; }
.dialogsum { position: sticky; top: -1px; z-index: 2; padding: 2px 0 8px; background: var(--pb-card); }
.due { flex: none; text-align: right; font-size: 13px; color: var(--pb-muted); } .due b { display: block; font-size: 17px; color: var(--pb-text); }
.both { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
@media (max-width: 600px) { .edit { padding-left: 0; } .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
`;
const host = document.createElement("pb-mock");
const dark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
host.style.colorScheme = dark() ? "dark" : "light";
document.body.prepend(host);
const root = host.attachShadow({ mode: "open" });
root.append(h("style", {}, STYLES + CSS));

const slot = (make) => { const el = h("div"); const draw = () => el.replaceChildren(...[make(draw)].flat(Infinity).filter(Boolean)); draw(); return el; };
const sign = (kind) => badge(TASKS[kind][0], TASKS[kind][1]);
const block = (left, title, text, ...body) => h("div", { class: "pb-blockcard" }, h("div", { class: "pb-bh" }, left, h("div", { class: "pb-bw" }, h("h3", {}, title), text && h("span", { class: "pb-sub" }, text))), ...body);
const NAME = { water: "Giessen", feed: "Düngen", repot: "Umtopfen", cut: "Zurückschneiden", own: "Eigene Aufgabe" };
const PLANTS = [["monstera", "Monstera", "Wohnzimmer", "#3f8f4f"], ["efeu", "Efeutute", "Wohnzimmer", "#0d9488"], ["feige", "Geigenfeige", "Wohnzimmer", "#d97706"], ["farn", "Farn", "Bad", "#2563eb"], ["basil", "Basilikum", "Küche", "#9333ea"], ["olive", "Olivenbaum", "Balkon", "#64748b"]].map(([id, name, area, color]) => ({ id, name, area, color }));
const face = (plant, big) => h("span", { class: `face${big ? " big" : ""}`, style: `--s:${plant.color}`, title: plant.name }, icon("leaf", big ? 26 : 16));
const faces = (ids) => h("span", { class: "faces" }, ids.slice(0, 4).map((id) => face(PLANTS.find((p) => p.id === id))), ids.length > 4 && h("span", { class: "pb-sub", style: "margin-left:6px" }, `+${ids.length - 4}`));
// Übliche Abstände je Aufgabe, in Tagen. Alles andere über "Andere"
const RHYTHM = { water: [3, 7, 10, 14], feed: [14, 30, 60], repot: [365, 730], cut: [90, 180, 365], own: [7, 14, 30, 90] };
const WORD = { 7: "Jede Woche", 14: "Alle 2 Wochen", 30: "Jeden Monat", 60: "Alle 2 Monate", 90: "Alle 3 Monate", 180: "Jedes halbe Jahr", 365: "Jedes Jahr", 730: "Alle 2 Jahre" };
const every = (days) => WORD[days] || `Alle ${days} Tage`;
const START = [[0, "Heute"], [7, "In einer Woche"], [30, "In einem Monat"]];
const day = (days) => new Date(Date.now() + days * 864e5).toLocaleDateString("de-CH", { day: "numeric", month: "long" });
const ahead = (days) => (days === 0 ? "heute" : days === 1 ? "morgen" : `in ${days} Tagen`);
const names = (ids) => { const list = ids.map((id) => PLANTS.find((p) => p.id === id).name); return list.length === 1 ? list[0] : list.length <= 3 ? `${list.slice(0, -1).join(", ")} und ${list.at(-1)}` : `${list.length} Pflanzen`; };

const rhythm = (task, redraw) => slot((again) => {
  const own = task.other || !RHYTHM[task.kind].includes(task.every);
  return [chips({ label: "Wie oft", value: own ? "own" : task.every, items: [...RHYTHM[task.kind].map((n) => ({ id: n, label: every(n) })), { id: "own", label: "Andere" }], onChange: (v) => { task.other = v === "own"; if (v !== "own") task.every = v; again(); redraw(); } }),
    own && h("div", { style: "margin-top:12px" }, stepper(t, { label: "Abstand", value: task.every, min: 1, max: 1095, step: 5, unit: "Tage", onChange: (n) => { task.every = n; redraw(); } }))];
});
const start = (task, redraw) => chips({ label: "Nächstes Mal", value: task.next, items: [...(START.some(([n]) => n === task.next) ? [] : [[task.next, day(task.next)]]), ...START, ["date", "Datum wählen"]].map(([id, label]) => ({ id, label })), onChange: (v) => { if (v === "date") return void toast(root, "Mockup: hier öffnet sich der Kalender"); task.next = v; redraw(); } });
const season = (task, redraw) => h("div", { class: "pb-line" }, badge("sun", "#d97706"), h("div", { class: "pb-tx" }, h("b", {}, "Winterpause"), h("span", { class: "pb-sub" }, "Von November bis Februar keine Erinnerung")), toggle("Winterpause", task.pause, (v) => { task.pause = v; redraw(); }, { "data-key": "pause" }));

// Pflanzen wählen: Bild, Name, Bereich. fixed ist die Pflanze, deren Einstellungen offen sind
const plantGrid = (ids, change, fixed) => h("div", { class: "grid", role: "group", "aria-label": "Pflanzen" }, PLANTS.map((plant) => h("button", { type: "button", class: "pick", "data-plant": plant.id, "aria-pressed": String(ids.includes(plant.id)), onclick: () => {
  if (plant.id === fixed) return void toast(root, "Diese Pflanze ist gerade offen");
  change(ids.includes(plant.id) ? ids.filter((id) => id !== plant.id) : [...ids, plant.id]);
} }, face(plant, true), h("span", { class: "name" }, plant.name), h("small", {}, plant.area), h("span", { class: "tick" }, icon("check", 15)))));
const everyone = (ids, change, fixed) => button(ids.length === PLANTS.length ? "Keine" : "Alle", { extra: "pb-sm", "data-key": "all", onclick: () => change(ids.length === PLANTS.length ? (fixed ? [fixed] : []) : PLANTS.map((p) => p.id)) });
const choosePlants = (task, fixed, done) => {
  let ids = [...task.plants];
  const dialog = openDialog(root, t, { title: `${NAME[task.kind]}: welche Pflanzen?`, body: slot((redraw) => { const change = (v) => { ids = v; redraw(); }; return [h("div", { class: "both", style: "margin:4px 0 14px" }, h("span", { class: "pb-sub", style: "flex:1" }, `${ids.length} von ${PLANTS.length} gewählt`), everyone(ids, change, fixed)), plantGrid(ids, change, fixed)]; }),
    footer: [button("Abbrechen", { iconName: "close", onclick: () => dialog.close() }), button("Übernehmen", { iconName: "check", primary: true, "data-key": "take", onclick: () => { task.plants = ids; dialog.close(); done(); } })] });
};
const repeatCard = () => block(badge("repeat", "#0d9488"), "Solange das Problem besteht", "", h("p", { class: "pb-sub pb-lead" }, "Alle 24 Std. nochmals, bis es wieder in Ordnung ist"));

/* ---------- A: Schalter je Aufgabe ---------- */
const listA = () => {
  const tasks = [
    { kind: "water", on: false, every: 7, next: 7, plants: ["monstera"] }, { kind: "feed", on: true, every: 30, next: 12, plants: ["monstera", "efeu", "feige"], pause: true },
    { kind: "repot", on: false, every: 730, next: 30, plants: ["monstera"] }, { kind: "cut", on: false, every: 180, next: 30, plants: ["monstera"] }];
  let open = null;
  return h("div", {}, repeatCard(), slot((redraw) => block(badge("calendar", "#7c3aed"), "Nach Zeitplan", "Auch ohne Sensor. Antippen zeigt die Einzelheiten",
    tasks.map((task) => h("div", { class: `task${task.on ? "" : " off"}`, "data-task": task.kind },
      h("div", { class: "head" }, h("button", { type: "button", class: "open", "aria-expanded": String(open === task), onclick: () => { if (!task.on) task.on = true; open = open === task ? null : task; redraw(); } }, sign(task.kind), h("span", { class: "pb-tx" }, h("b", {}, task.name || NAME[task.kind]),
        h("span", { class: "pb-sub" }, task.on ? `${every(task.every)} · ${ahead(task.next)}${task.pause ? " · Winterpause" : ""}` : `Aus. Üblich: ${every(task.every).replace(/^./, (c) => c.toLowerCase())}`)), task.on && task.plants.length > 1 && faces(task.plants)),
      toggle(NAME[task.kind], task.on, (v) => { task.on = v; open = v ? task : null; redraw(); }, { "data-key": `on:${task.kind}` })),
      task.on && open === task && h("div", { class: "edit" },
        h("div", {}, h("div", { class: "pb-ch" }, "Wie oft"), rhythm(task, redraw)),
        h("div", {}, h("div", { class: "pb-ch" }, "Nächstes Mal"), start(task, redraw)),
        h("div", {}, h("div", { class: "pb-ch" }, "Gilt für"), h("div", { class: "both" }, faces(task.plants), h("span", { style: "flex:1;min-width:120px" }, task.plants.length === 1 ? "Nur diese Pflanze" : names(task.plants)), button("Pflanzen wählen", { iconName: "leaf", extra: "pb-sm", "data-key": "plants", onclick: () => choosePlants(task, "monstera", redraw) }))),
        season(task, redraw)))),
    h("div", { class: "pb-actions" }, button("Eigene Aufgabe", { iconName: "plus", "data-key": "own", onclick: () => { const task = { kind: "own", name: "Drehen", on: true, every: 14, next: 7, plants: ["monstera"] }; tasks.push(task); open = task; redraw(); } })))));
};

/* ---------- B: Ein Fenster fragt der Reihe nach ---------- */
const openNew = (plants, done) => {
  const task = { kind: "feed", every: 30, next: 0, plants, pause: false };
  const number = (n, title, act, ...body) => h("div", { class: "step" }, h("h3", {}, h("i", {}, String(n)), title, act), ...body);
  const dialog = openDialog(root, t, { title: "Neue Erinnerung", body: slot((redraw) => [
    h("div", { class: "dialogsum" }, h("div", { class: "sum", role: "status" }, h("b", {}, `${every(task.every)} ${{ own: "erinnern" }[task.kind] || NAME[task.kind].toLowerCase()}`), task.plants.length ? `: ${names(task.plants)}. Das erste Mal ${task.next ? `am ${day(task.next)}` : "heute"}${task.pause ? ", mit Winterpause" : ""}.` : ". Noch keine Pflanze gewählt.")),
    number(1, "Was?", null, h("div", { class: "grid", role: "radiogroup", "aria-label": "Was" }, Object.keys(NAME).map((kind) => h("button", { type: "button", role: "radio", class: "pick", "data-kind": kind, "aria-checked": String(task.kind === kind), onclick: () => { Object.assign(task, { kind, every: TASKS[kind][2], other: false }); redraw(); } }, sign(kind), h("span", { class: "name" }, { cut: "Schneiden", own: "Eigene" }[kind] || NAME[kind]))))),
    number(2, "Wie oft?", null, rhythm(task, redraw)),
    number(3, "Ab wann?", null, start(task, redraw)),
    number(4, "Welche Pflanzen?", everyone(task.plants, (v) => { task.plants = v; redraw(); }), plantGrid(task.plants, (v) => { task.plants = v; redraw(); })),
    h("div", { style: "margin-top:14px" }, season(task, redraw)),
  ]), footer: [button("Abbrechen", { iconName: "close", onclick: () => dialog.close() }), button("Hinzufügen", { iconName: "check", primary: true, "data-key": "add", onclick: () => { if (!task.plants.length) return void toast(root, "Zuerst eine Pflanze wählen", true); dialog.close(); done(task); } })] });
};
const planRow = (task, act) => h("button", { type: "button", class: "plan", onclick: act }, sign(task.kind), h("span", { class: "pb-tx" }, h("b", {}, NAME[task.kind]), h("span", { class: "pb-sub" }, `${every(task.every)} · ${names(task.plants)}`), faces(task.plants)), h("span", { class: "due" }, h("b", {}, String(task.next || "heute")), task.next ? "Tage" : ""), icon("next"));
const plans = () => [{ kind: "feed", every: 30, next: 12, plants: ["monstera", "efeu", "feige"] }, { kind: "repot", every: 730, next: 214, plants: ["monstera"] }];
const listB = () => { const tasks = plans(); return h("div", {}, repeatCard(), slot((redraw) => block(badge("calendar", "#7c3aed"), "Nach Zeitplan", "Auch ohne Sensor", tasks.map((task) => planRow(task, () => openNew(task.plants, () => {}))),
  h("div", { class: "pb-actions" }, button("Neue Erinnerung", { iconName: "plus", primary: true, "data-key": "new", onclick: () => openNew(["monstera"], (task) => { tasks.push(task); redraw(); }) }))))); };

/* ---------- C: Zentral unter dem Zahnrad ---------- */
const listC = () => { const tasks = [{ kind: "feed", every: 14, next: 3, plants: ["basil"] }, ...plans(), { kind: "cut", every: 180, next: 62, plants: ["olive"] }, { kind: "water", every: 7, next: 0, plants: PLANTS.slice(1).map((p) => p.id) }].sort((a, b) => a.next - b.next); return slot((redraw) => [
  h("p", { class: "pb-sub pb-lead" }, "Jeder Zeitplan gilt für die gewählten Pflanzen. Das Nächste steht zuoberst."),
  block(badge("calendar", "#7c3aed"), "Zeitpläne", "", tasks.map((task) => planRow(task, () => openNew(task.plants, () => {}))), h("div", { class: "pb-actions" }, button("Neue Erinnerung", { iconName: "plus", primary: true, "data-key": "new", onclick: () => openNew([], (task) => { tasks.push(task); redraw(); }) })))]); };

/* ---------- Fenster und Auswahl ---------- */
const bar = (items, value, extra = "") => h("div", { class: `pb-tabs ${extra}` }, tabs(items.map(([id, iconName, label]) => ({ id, iconName, label })), value, () => toast(root, "Im Mockup ist nur dieser Reiter gezeichnet")));
const view = (title, body, items, value, look, sub) => { const dialog = openDialog(root, t, { title, look, body: h("div", { class: "pb-pane" }, body), bar: h("div", {}, bar(items, value), sub && h("div", {}, bar(sub, sub.at(-1)[0], "pb-sub2"))), footer: [button("Abbrechen", { iconName: "close", onclick: () => dialog.close() }), button("Speichern", { iconName: "check", primary: true, onclick: () => toast(root, "Mockup: nichts gespeichert") })] }); };
const PLANT = [["look", "palette", "Anzeige"], ["sens", "device", "Sensoren"], ["push", "bell", "Mitteilungen"], ["tasks", "repeat", "Erinnerungen"]];
const HUB = [["people", "people", "Empfänger"], ["basis", "bell", "Meldungen"], ["times", "clock", "Zeiten"], ["cards", "palette", "Karten"], ["general", "cog", "Allgemein"]];
const LOOK = { color: "#3f8f4f", symbol: "leaf", where: "Einstellungen · Wohnzimmer" };
const VIEWS = {
  a: ["A Schalter je Aufgabe", "Alles steht schon da, Einschalten genügt. Weitere Pflanzen wählst du in den Einzelheiten. Empfehlung", () => view("Monstera", listA(), PLANT, "tasks", LOOK)],
  b: ["B Ein Fenster fragt der Reihe nach", "Was, wie oft, ab wann, welche Pflanzen. Oben steht der ganze Satz", () => view("Monstera", listB(), PLANT, "tasks", LOOK)],
  c: ["C Zentral unter dem Zahnrad", "Alle Zeitpläne des Hauses in einer Liste, dasselbe Fenster wie B", () => view("Einstellungen", listC(), HUB, "times", undefined, [["clock", "clock", "Uhrzeiten"], ["plan", "calendar", "Zeitpläne"]])],
};
root.append(h("div", { class: "home" }, h("h1", {}, "Mockup: Erinnerungen nach Zeitplan"), h("p", { class: "pb-sub" }, "Alle Daten sind erfunden. Es wird nichts gespeichert und nichts gesendet."),
  Object.entries(VIEWS).map(([key, [title, text, open]]) => h("button", { type: "button", class: "pb-group2", "data-view": key, onclick: open }, badge("calendar"), h("span", { class: "pb-tx" }, h("b", {}, title), h("span", { class: "pb-sub" }, text)), icon("next")))));
VIEWS[query.get("view")]?.[2]();
document.body.dataset.ready = "";
