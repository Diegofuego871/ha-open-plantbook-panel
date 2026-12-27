// Kachel einer Pflanze: Ring um das Bild (Entscheid "Kachel A"). Gleich im Panel, in der Vorschau und auf der Dashboard-Karte.
const V = new URL(import.meta.url).search;
const [{ h, icon, iconButton, confirm, toast }, { DAY, METRICS, TASKS, verdict }, { picture }] = await Promise.all(["ui", "metrics", "pictures"].map((name) => import(`./${name}.js${V}`)));

export const batteryIcon = (value) => (value === null || value < 20 ? "battery20" : value < 60 ? "battery50" : "battery");
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
// Das Auge sieht Helligkeit in Verhältnissen: von 100 auf 1000 lx ist so weit wie von 1000 auf 10 000
const curve = (k) => (k === "illuminance" ? (value) => Math.log10(Math.max(1, value)) : (value) => value);

// Der gute Bereich liegt in der Mitte, der Punkt ist der Messwert. In Prozent der ganzen Länge
const place = (k, r) => {
  const f = curve(k);
  const [a, b] = [f(r.min), f(r.max)];
  const pad = (b - a) * 0.45 || 1;
  return (value) => clamp(((f(value) - (a - pad)) / (b - a + 2 * pad)) * 100, 2, 98);
};
export function bar(k, r) {
  const pos = place(k, r);
  return h("span", { class: `pb-bar pb-${r.is}` }, h("i", { style: `left:${pos(r.min)}%;width:${pos(r.max) - pos(r.min)}%` }), r.value !== null && h("b", { style: `left:${pos(r.value)}%` }));
}

// Wie weit es noch bis zur Grenze ist: der Abstand sagt mehr als der Wert allein (Wunsch des Nutzers). near: das letzte Zehntel des guten Bereichs
// dry ist die Schätzung des Servers
export function dryTime(ctx, dry) {
  const { t } = ctx;
  if (dry.days === null || dry.days > 30) return t("dryLong");
  return dry.days < 0.75 ? t("dryLess") : dry.days < 1.5 ? t("dryOne") : t("dryDays", { count: Math.round(dry.days) });
}
// Der Bereich, in dem es in vier von fünf Fällen liegt. Leer, wenn er auf den Tag genau ist oder ein Ende fehlt: "frühestens in 8 Tagen" neben
// "in etwa 17 Tagen" las sich wie zwei verschiedene Antworten (Rückmeldung des Nutzers).
// Er fehlt ganz, solange nach einem Update noch der alte Server läuft
export function dryRange(ctx, { low, high }) {
  const { t } = ctx;
  const [from, to] = [low, high].map((days) => (days == null || days > 30 ? null : Math.round(days)));
  if (from === null || to === null || from === to) return "";
  return from < 1 ? (to > 1 ? t("dryWithin", { to }) : "") : t("dryBetween", { from, to });
}
// Balken und Ring sind immer gleich eingefärbt. dry heisst ausserhalb, auch darüber. Erst etwas über der Grenze gilt das Problem als vorbei
const lower = (k, r) => k === "moisture" || r.value - r.min <= r.max - r.value;
const moodOf = (k, r) => (r.value < r.min || r.value > r.max || ["low", "high"].includes(r.is) ? "dry" : Math.abs(r.value - (lower(k, r) ? r.min : r.max)) <= (r.max - r.min) / 10 ? "near" : "fine");
function distance(ctx, k, r, dry) {
  const { t } = ctx;
  const mood = moodOf(k, r);
  const gap = (a, b) => `${ctx.number(Math.abs(ctx.shown(k, a) - ctx.shown(k, b)), METRICS[k].digits)}\u00a0${ctx.unit(k)}`;
  if (r.value < r.min) return { mood, text: t("farUnder", { value: gap(r.value, r.min) }) };
  if (r.value > r.max) return { mood, text: t("farOver", { value: gap(r.value, r.max) }) };
  if (mood === "dry") return { mood, text: t("farEdge") };
  const low = lower(k, r);
  const value = gap(r.value, low ? r.min : r.max);
  return { mood, text: k === "moisture" && dry ? t("farWaterDays", { value, days: dryTime(ctx, dry) }) : t(k === "moisture" ? "farWater" : low ? "farLow" : "farHigh", { value }) };
}
export function lead(ctx, k, r, dry) {
  const { mood, text } = distance(ctx, k, r, dry);
  const ends = [r.min, r.max].map((value) => h("span", {}, ctx.value(k, value)));
  return h("div", { class: `pb-lead2 pb-${mood}` }, h("span", { class: "pb-far" }, icon(k === "moisture" ? "can" : METRICS[k].icon, 17), text), bar(k, r), h("span", { class: "pb-ends" }, ends));
}

// Der Knopf sagt, was man getan hat, auch bei eigenen Aufgaben: "Erledigt" allein liess offen, was (Rückmeldung des Nutzers)
export const doneText = (ctx, kind, task) => (kind === "own" && task?.name ? ctx.t("doneNamed", { name: task.name }) : ctx.t(`done_${kind}`));

/*
 * Was zuletzt auf diesem Gerät eingetragen wurde, je Pflanze: Der Knopf wird dort zu "Rückgängig". Nur im Speicher der Seite, also bis zum Neuladen
 * (Wunsch des Nutzers), und höchstens 12 Stunden: Ein Tablet an der Wand lädt nie neu, und dort soll "Gegossen" wieder kommen.
 * Panel, Karten und Fenster auf derselben Seite teilen sich den Stand.
 */
const made = new Map();
const watchers = new Set();
const tell = () => { for (const watcher of [...watchers]) watcher(); };
export const watchDone = (watcher) => { watchers.add(watcher); return () => watchers.delete(watcher); };
export function lastDone(plant) {
  const last = made.get(plant.id);
  if (!last || Date.now() - last.since > DAY / 2) return null;
  // Inzwischen nochmals gegossen, an einem anderen Ort oder vom Sensor erkannt: dann ist dies nicht mehr das Letzte
  const newer = { water: plant.watered, feed: plant.fertilized }[last.kind];
  return newer && Date.parse(newer) > Date.parse(last.at) ? null : last;
}
// Giessen und Düngen gelten für die ganze Pflanze, alles andere für seine Aufgabe
export const covers = (last, kind, task) => !!last && last.kind === kind && (["water", "feed"].includes(kind) || last.task === task?.id);
export function forgetDone(entryId) {
  for (const [id, last] of made) if (last.entry === entryId) { made.delete(id); tell(); }
}

export async function markDone(ctx, plant, kind, task, el, at) {
  // Zurücknehmen darf nur ein Administrator. Alle anderen fragt der Knopf darum weiterhin vorher
  if (kind === "water" && !at && !ctx.data().admin && !await reallyWatered(ctx, ctx.root, plant)) return false;
  let entry;
  const ok = await ctx.busy(el, async () => { entry = await ctx.call("done", { plant_id: plant.id, kind, ...(task && { task_id: task.id }), ...(at && { at }) }); });
  if (!ok) return false;
  if (entry?.entry_id && !at && ctx.data().admin) {
    made.set(plant.id, { entry: entry.entry_id, at: entry.at, kind, task: task?.id, text: doneText(ctx, kind, task), since: Date.now() });
    tell();
  }
  toast(ctx.root, ctx.t("doneToast", { name: plant.name, what: doneText(ctx, kind, task) }));
  return true;
}
export async function takeBack(ctx, plant, last, el) {
  // Der zweite Tipp eines Doppeltipps trifft schon den verwandelten Knopf: er nähme gleich wieder zurück, was der erste eintrug
  if (Date.now() - last.since < 700) return;
  const ok = await ctx.busy(el, async () => {
    try {
      await ctx.call("undo", { plant_id: plant.id, entry_id: last.entry });
    } catch (err) {
      if (err?.code === "cannot_undo") forgetDone(last.entry);
      throw err;
    }
  });
  if (!ok) return;
  forgetDone(last.entry);
  toast(ctx.root, ctx.t("undoneToast", { name: plant.name, what: last.text }));
}
export const undoButton = (ctx, plant, last, key = "undo") => h("button", {
  type: "button", class: "pb-btn pb-do pb-undo", "data-key": key, "aria-label": ctx.t("undoNamed", { what: last.text }), title: ctx.t("undoNamed", { what: last.text }),
  // Springt einmal hoch. Zeichnet sich die Kachel dabei neu, geht die Bewegung dort weiter, wo sie war
  style: `animation-delay:${last.since - Date.now()}ms`, onclick: (e) => takeBack(ctx, plant, last, e.currentTarget),
}, icon("restore", 18), h("span", {}, ctx.t("undo")));

// "Gegossen" fragt zuerst nach, ausser der Sensor hat das Giessen gerade selbst erkannt: ein Fehltipp verschöbe sonst alle Fristen
export async function reallyWatered(ctx, root, plant) {
  if (plant.soaked && Date.now() - Date.parse(plant.soaked) < DAY / 2) return true;
  const { t } = ctx;
  const value = plant.readings.moisture?.value;
  const text = value === null || value === undefined ? t("reallyText", { name: plant.name }) : t("reallySensor", { name: plant.name, value: ctx.value("moisture", value) });
  return confirm(root, t, { title: t("reallyTitle"), text, ok: t("reallyYes"), danger: false });
}

const onRing = (part) => { const a = part * 2 * Math.PI - Math.PI / 2; return [68 + 62 * Math.cos(a), 68 + 62 * Math.sin(a)]; };
const arc = (from, to, cls) => (to - from < 0.002 ? "" : `<path class="${cls}" d="M${onRing(from).join(" ")}A62 62 0 ${to - from > 0.5 ? 1 : 0} 1 ${onRing(Math.min(to, from + 0.9999)).join(" ")}"/>`);
const DAYS = 14; // so viele Striche passen lesbar um das Bild

/*
 * Der Ring sagt dasselbe wie der Balken (Rückmeldung des Nutzers: auf einer Skala von 0 bis 100 % stand er halb leer, wenn der Balken fast voll war):
 * level: voll beim Maximum, leer beim Minimum. days: ein Strich je Tag bis zum Giessen. arc: der Balken, zum Bogen gebogen.
 * Ohne Sensor zählt die Zeit bis zum nächsten Giessen. Tage gibt es nur fürs Giessen und nur mit einer Schätzung, sonst zeigt der Ring den Füllstand.
 */
function ring(ctx, plant, main, water, { ring: k, ring_style: style }, image) {
  const known = main && main.value !== null;
  const left = water ? ctx.until(water.next) : null;
  const mood = known ? moodOf(k, main) : !water ? "" : left <= 0 ? "dry" : left <= 1 ? "near" : "fine";
  const el = h("div", { class: `pb-ring${mood && ` pb-${mood}`}` });
  const empty = known ? main.value < main.min : water && left <= 0;
  const days = empty ? 0 : water ? left : k === "moisture" && known && plant.dry ? plant.dry.days ?? DAYS : null;
  let inner = "";
  if (style === "arc" && main) {
    // Unten offen: links zu tief, oben gut, rechts zu hoch
    const put = (percent) => 0.625 + percent * 0.0075;
    const pos = place(k, main);
    const [a, b] = [pos(main.min), pos(main.max)];
    const [x, y] = known ? onRing(put(pos(main.value))) : [];
    inner = `${arc(put(0), put(a - 2.3), "pb-low")}${arc(put(a + 2.3), put(b - 2.3), "pb-fine")}${arc(put(b + 2.3), put(100), "pb-high")}${known ? `<circle class="pb-dot" cx="${x}" cy="${y}" r="10"/>` : ""}`;
  } else if (style === "days" && days !== null) {
    const on = empty ? 0 : clamp(Math.round(days), 1, DAYS);
    for (let i = 0; i < DAYS; i++) inner += arc((i + 0.16) / DAYS, (i + 0.84) / DAYS, i < on ? "pb-day pb-on" : "pb-day");
  } else if (main || water) {
    const f = curve(k);
    const share = known ? (f(main.value) - f(main.min)) / (f(main.max) - f(main.min) || 1) : water ? left / water.every : 0;
    inner = `<circle class="pb-track" cx="68" cy="68" r="62"/>${empty || (!known && !water) ? "" : arc(0, clamp(share, 0.02, 1), "pb-arc")}`;
  }
  if (inner) el.innerHTML = `<svg viewBox="0 0 136 136" aria-hidden="true">${inner}</svg>`; // nur eigene Zahlen
  el.append(image);
  // Ein leerer Ring allein sähe aus wie "kein Wert"
  if (empty && !(style === "arc" && main)) el.append(h("span", { class: "pb-sign" }, icon(k === "moisture" ? "can" : METRICS[k].icon, 18)));
  return el;
}

// Eine beliebige Entität als Zusatzwert
const KINDS = { light: "lamp", binary_sensor: "window", cover: "window", input_text: "text", text: "text", select: "text", input_select: "text", switch: "bolt", weather: "sun", person: "home", calendar: "calendar" };
const CLASSES = { temperature: "temp", humidity: "humid", moisture: "soil", illuminance: "sun", battery: "battery", carbon_dioxide: "co2", conductivity: "bolt", timestamp: "clock", date: "calendar" };
export function extraOf(ctx, id) {
  const state = ctx.hass().states[id];
  if (!state) return { id, name: id, icon: "alert", value: "–", missing: true };
  const attributes = state.attributes;
  const shown = ctx.hass().formatEntityState?.(state) ?? `${state.state}${attributes.unit_of_measurement ? ` ${attributes.unit_of_measurement}` : ""}`;
  return { id, name: attributes.friendly_name || id, icon: CLASSES[attributes.device_class] || KINDS[id.split(".")[0]] || "info", value: shown };
}

// on: { open, settings, done(kind, task, el), grab, key }. Fehlt etwas, fehlt der Knopf. can(kind) sagt, was dieser Benutzer auslösen darf
export function createTile(ctx, { on = {}, preview = false, can = () => true } = {}) {
  const el = h("article", { class: "pb-tile" });
  let seen;
  let image;

  function update(plant, show = plant.show) {
    const { t } = ctx;
    const extras = show.extra.map((id) => extraOf(ctx, id));
    const recent = plant.watered && Date.now() - Date.parse(plant.watered) < 60000;
    const last = preview || !on.done || show.water === "never" ? null : lastDone(plant);
    const now = JSON.stringify([last?.entry, plant, show, extras, ctx.dayOf(Date.now()), recent, ctx.t("title"), plant.tasks.map((task) => can(task.kind)), can("water")]);
    if (now === seen) return;
    seen = now;

    const state = verdict(ctx, plant);
    const compact = show.layout === "compact";
    const main = show.ring !== "none" ? plant.readings[show.ring] : null;
    const water = show.ring === "moisture" && !main ? plant.tasks.find((task) => task.kind === "water") : null;
    const shown = show.order.filter((id) => !show.hide.includes(id));
    const bars = shown.filter((k) => METRICS[k] && plant.readings[k] && !(main && k === show.ring));
    // Mehrere Akkus: der schwächste zählt
    const levels = plant.battery.map((item) => item.value).filter((value) => value !== null);
    const level = levels.length ? Math.min(...levels) : null;
    const seeBattery = plant.battery.length > 0 && (show.battery === "always" || show.battery === "icon" || (show.battery === "low" && plant.weak));
    const battery = seeBattery && h("span", { class: `pb-batt${plant.weak ? " pb-weak" : ""}`, title: `${t("battery")}: ${level === null ? "–" : `${ctx.number(level, 0)} %`}` },
      icon(batteryIcon(level), 17), (show.battery !== "icon" || plant.weak) && (level === null ? "–" : `${ctx.number(level, 0)}\u00a0%`));

    const facts = [];
    if (shown.includes("watered")) facts.push(["can", plant.watered ? t("lastWatered", { when: ctx.ago(plant.watered) }) : t("neverWatered")]);
    if (shown.includes("due") && plant.tasks[0]) facts.push([TASKS[plant.tasks[0].kind][0], t("nextTask", { name: ctx.task(plant.tasks[0]), when: ctx.ahead(plant.tasks[0].next) })]);

    // Was gerade nötig ist, sonst auf Wunsch immer "Gegossen"
    const act = state.act && can(state.act) ? state.act : show.water === "always" && can("water") ? "water" : null;
    const face = act && show.water !== "never" ? [icon(TASKS[act][0], 18), h("span", {}, doneText(ctx, act, state.act === act ? state.task : null))] : null;
    const cls = `pb-btn pb-do${state.act === act ? " pb-urgent" : ""}`;
    // Nach dem Tipp steht an derselben Stelle "Rückgängig". Ist noch etwas anderes fällig, stehen beide da
    const mark = face && !(last && (state.act !== act || covers(last, act, state.task))) && (preview ? h("span", { class: cls }, face) : on.done && h("button", { type: "button", class: cls, "data-key": "done", onclick: (e) => on.done(act, state.act === act ? state.task : undefined, e.currentTarget) }, face));
    const back = last && undoButton(ctx, plant, last);
    const done = mark && back ? h("div", { class: "pb-pair" }, mark, back) : mark || back;

    const name = h("div", { class: "pb-tx" }, h("h3", {}, plant.name), show.latin && plant.species?.latin && h("span", { class: "pb-sub pb-latin" }, plant.species.latin));
    const gear = on.settings && iconButton("cog", t("settingsOf", { name: plant.name }), on.settings, { "data-key": "settings" });
    const grip = on.grab && h("button", { type: "button", class: "pb-ib pb-move", "aria-label": t("move", { name: plant.name }), "data-key": "move", onpointerdown: (e) => on.grab(e, el), onkeydown: (e) => on.key(e, el) }, icon("drag"));
    const line = h("span", { class: "pb-state" }, icon(state.icon, 16), h("span", {}, state.text));

    let big = null;
    let goal = "";
    if (main) {
      big = h("div", { class: "pb-big" }, ctx.plain(show.ring, main.value), show.units && h("span", { class: "pb-small-unit" }, ctx.unit(show.ring)));
      goal = t("goal", { range: ctx.range(show.ring, [main.min, main.max]) });
    } else if (water) {
      const days = ctx.until(water.next);
      big = h("div", { class: "pb-big" }, days <= 0 ? t("todayBig") : days === 1 ? t("tomorrowBig") : String(days), days > 1 && h("span", { class: "pb-small-unit" }, t("dayUnit")));
      goal = t(days > 1 ? "untilWater" : "waterNow");
    }
    const text = (k) => (show.units ? ctx.value(k, plant.readings[k].value) : ctx.plain(k, plant.readings[k].value));
    const about = (k) => { const r = plant.readings[k]; return `${ctx.metric(k)}: ${ctx.value(k, r.value)}, ${t(`is_${r.is}`)} (${ctx.range(k, [r.min, r.max])})`; };
    const arrow = (r) => (r.is === "low" ? "↓" : r.is === "high" ? "↑" : "");
    if (show.image) image = picture(ctx, plant, image);

    const info = h("div", { class: "pb-info" }, line, big, goal && h("span", { class: "pb-sub" }, goal), main && show.ring === "moisture" && plant.dry && h("span", { class: "pb-sub" }, t("dryUntil", { days: dryTime(ctx, plant.dry) })));
    const meters = bars.length > 0 && h("div", { class: `pb-meters pb-per${show.bars}` }, bars.map((k) => {
      const r = plant.readings[k];
      return h("div", { class: `pb-meter pb-${r.is}`, title: about(k) }, h("span", { class: "pb-mv" }, icon(METRICS[k].icon, 17), h("b", {}, text(k)), arrow(r) && h("em", {}, arrow(r))), bar(k, r));
    }));
    const row = (facts.length > 0 || extras.length > 0) && h("div", { class: "pb-facts2" }, facts.map(([sign, words]) => h("span", {}, icon(sign, 16), words)), extras.map((x) => h("span", { title: x.name }, icon(x.icon, 16), x.value)));
    const open = on.open && h("button", { type: "button", class: "pb-open", "aria-label": t("openPlant", { name: plant.name }), "data-key": "open", onclick: (e) => on.open(e.currentTarget) });
    const pic = show.image && ring(ctx, plant, main, water, show, image);

    el.className = `pb-tile${compact ? " pb-compact" : ""} pb-s-${state.tone}`;
    el.style.setProperty("--c", show.color);
    const root = el.getRootNode();
    const focus = el.contains(root.activeElement) ? root.activeElement.dataset.key : null;
    const parts = compact
      ? [open, h("div", { class: "pb-tl" }, pic, name, h("div", { class: "pb-cr" }, big, line), gear, grip), main && main.value !== null && lead(ctx, show.ring, main, plant.dry),
        (bars.length > 0 || battery) && h("div", { class: "pb-mini" }, bars.map((k) => h("span", { class: `pb-${plant.readings[k].is}`, title: about(k) }, icon(METRICS[k].icon, 15), `${text(k)}${arrow(plant.readings[k]) ? ` ${arrow(plant.readings[k])}` : ""}`)), battery), row, done]
      : [open, h("div", { class: "pb-tl" }, name, battery, gear, grip), h("div", { class: "pb-ringrow" }, pic, info), meters, row, done];
    el.replaceChildren(...parts.filter(Boolean));
    // Verwandelt sich der Knopf, bleibt der Fokus auf ihm
    const twin = { done: "undo", undo: "done" }[focus];
    if (focus) (el.querySelector(`[data-key="${focus}"]`) || (twin && el.querySelector(`[data-key="${twin}"]`)))?.focus({ preventScroll: true });
  }
  return { el, update };
}

// Kleines Bild als Symbol im Kopf eines Fensters, dazu Farbe und Ort (openDialog)
export function paintFace(ctx, dialog, plant, where) {
  dialog.paintLook({ color: plant.show.color, symbol: "leaf", where });
  const box = dialog.el.querySelector(".pb-sym");
  dialog.face = picture(ctx, plant, dialog.face);
  box.replaceChildren(dialog.face);
  dialog.heading.textContent = plant.name;
}
