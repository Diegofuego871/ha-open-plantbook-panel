// Erinnerungen nach Zeitplan: die Liste bei der Pflanze und das Fenster, das der Reihe nach fragt (Entscheid "Mockup B").
// Eine Aufgabe gilt für eine oder mehrere Pflanzen. Gespeichert wird sie für sich, unabhängig vom übrigen Entwurf der Pflanze.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, badge, toggle, chips, stepper, openDialog, confirm, toast }, { TASKS, newId, nextOf }, { picture }, { block, discard, info, input, line, slot }] = await Promise.all(
  ["ui", "metrics", "pictures", "parts"].map((name) => import(`./${name}.js${V}`)));

const MOST = 20; // wie TASKS_MAX in settings.py
const FACES = 4;
// Übliche Abstände je Aufgabe, in Tagen. Alles andere über "Andere"
const RHYTHM = { water: [3, 7, 10, 14], feed: [14, 30, 60], repot: [365, 730], cut: [90, 180, 365], own: [7, 14, 30, 90] };
const WORDS = [1, 7, 14, 30, 60, 90, 180, 365, 730];
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const sign = (kind) => badge(TASKS[kind][0], TASKS[kind][1]);
const every = (ctx, days) => (WORDS.includes(days) ? ctx.t(`every_${days}`) : ctx.t("everyShort", { count: days }));

function names(ctx, plants) {
  if (plants.length > 3) return ctx.t("plantsCount", { count: plants.length });
  return new Intl.ListFormat(ctx.lang(), { type: "conjunction" }).format(plants.map((plant) => plant.name));
}
// "heute", "morgen" oder "am 3. Januar"
function onDay(ctx, at) {
  const days = ctx.until(at);
  if (days <= 0) return ctx.t("today");
  if (days === 1) return ctx.t("tomorrow");
  const year = (value) => ctx.date(value, { year: "numeric" });
  return ctx.t("onDate", { date: ctx.date(at, { day: "numeric", month: "long", year: year(at) === year(Date.now()) ? undefined : "numeric" }) });
}
// Kalendertag am Ort des Benutzers, wie ihn Datumsfeld und Server verwenden
const dayText = (ctx, days) => new Date((ctx.dayOf(Date.now()) + days) * 86400000).toISOString().slice(0, 10);
// Nur was zur Aufgabe selbst gehört, wie TASK in settings.py
const plain = ({ id, kind, every: days, name, pause }) => ({ id, kind, every: days, name, pause });

const faces = (ctx, plants) => h("span", { class: "pb-faces", "aria-hidden": "true" }, plants.slice(0, FACES).map((plant) => picture(ctx, plant)), plants.length > FACES && h("span", { class: "pb-sub" }, `+${plants.length - FACES}`));

// draft: eine Pflanze, die es noch nicht gibt. Die Aufgabe entsteht mit ihr zusammen, darum lässt sie sich dort nicht abwählen
function openPlan(ctx, { task: old, plants: chosen, all, draft, save, remove }) {
  const { t, root } = ctx;
  const task = old ? { ...old } : { id: newId(), kind: "feed", every: TASKS.feed[2], name: "", pause: false };
  let ids = chosen.map((plant) => plant.id);
  // Beim Bearbeiten bleibt der nächste Termin, bis jemand einen anderen wählt
  let start = old ? null : dayText(ctx, 0);
  let [other, dated] = [!RHYTHM[task.kind].includes(task.every), false];
  const next = () => nextOf(ctx, task, start ? Date.parse(start) / 86400000 : undefined);
  const before = JSON.stringify([task, ids, start]);

  const said = h("div", { class: "pb-plansays", role: "status" });
  const say = () => {
    const plants = all.filter((plant) => ids.includes(plant.id));
    const what = task.kind === "own" ? t("planOwn", { every: every(ctx, task.every), name: task.name.trim() || t("task_own") }) : t(`plan_${task.kind}`, { every: every(ctx, task.every) });
    said.replaceChildren(h("b", {}, upper(what)), plants.length ? `: ${names(ctx, plants)}. ${t(old ? "planNext" : "planFirst", { when: onDay(ctx, next()) })}${task.pause ? t("planPaused") : ""}.` : `. ${t("planNobody")}.`);
  };
  let count = 0;
  const step = (title, act, ...body) => h("section", { class: "pb-ask" }, h("h3", {}, h("i", { "aria-hidden": "true" }, String((count += 1))), title, act), body);

  const name = h("div", { class: "pb-gap2" }, input(t("taskName"), task.name, (v) => { task.name = v; say(); }, { placeholder: t("taskNameHint"), maxlength: 60, "data-key": "taskname" }));
  const often = slot((redraw) => [
    chips({ label: t("planOften"), value: other ? "other" : task.every, items: [...RHYTHM[task.kind].map((n) => ({ id: n, label: upper(every(ctx, n)) })), { id: "other", label: t("planOther") }], onChange: (v) => {
      other = v === "other";
      if (!other) task.every = v;
      redraw();
      date();
    } }),
    other && h("div", { class: "pb-gap2" }, stepper(t, { label: t("planOften"), value: task.every, min: 1, max: 1095, step: 5, unit: t("dayMany"), key: "every", onChange: (n) => { task.every = n; date(); } })),
  ]);
  const starts = [[0, "planToday"], [7, "planWeek"], [30, "planMonth"]].map(([days, label]) => ({ id: dayText(ctx, days), label: t(label) }));
  const when = slot(() => [
    chips({ label: t(old ? "planNextTitle" : "planStart"), value: dated ? "date" : start ?? "keep", items: [...(old ? [{ id: "keep", label: upper(onDay(ctx, nextOf(ctx, task))) }] : []), ...starts, { id: "date", label: t("planDate"), iconName: "calendar" }], onChange: (v) => {
      dated = v === "date";
      start = v === "keep" ? null : dated ? start || dayText(ctx, 0) : v;
      date();
    } }),
    dated && h("div", { class: "pb-gap2" }, h("input", { type: "date", class: "pb-input", "aria-label": t("planDate"), value: start, min: dayText(ctx, 0), max: dayText(ctx, 1095), "data-key": "date", onchange: (e) => {
      // Von Hand getippt hält sich ein Datumsfeld nicht an seine Grenzen
      const { value, min, max } = e.target;
      if (value) start = value < min ? min : value > max ? max : value;
      e.target.value = start;
      say();
    } })),
  ]);
  const date = () => { when.redraw(); say(); };
  const kinds = h("div", { class: "pb-picks", role: "radiogroup", "aria-label": t("planWhat") }, Object.keys(TASKS).map((kind) => h("button", { type: "button", role: "radio", class: "pb-pick", "data-key": `kind:${kind}`, "aria-checked": String(task.kind === kind), onclick: () => {
    if (task.kind === kind) return;
    Object.assign(task, { kind, every: TASKS[kind][2] });
    other = false;
    for (const el of kinds.children) el.setAttribute("aria-checked", String(el.dataset.key === `kind:${kind}`));
    name.hidden = kind !== "own";
    often.redraw();
    date();
  } }, sign(kind), h("span", { class: "pb-pname" }, t(`kind_${kind}`)))));
  name.hidden = task.kind !== "own";

  const everyone = button("", { extra: "pb-sm", "data-key": "all", onclick: () => { ids = ids.length === all.length ? (draft ? [draft.id] : []) : all.map((plant) => plant.id); mark(); } });
  const grid = h("div", { class: "pb-picks", role: "group", "aria-label": t("planPlants") }, all.map((plant) => h("button", { type: "button", class: "pb-pick", "data-plant": plant.id, onclick: () => {
    if (plant.id === draft?.id) return void toast(root, t("planFixed"));
    ids = ids.includes(plant.id) ? ids.filter((id) => id !== plant.id) : [...ids, plant.id];
    mark();
  } }, picture(ctx, plant, undefined, true), h("span", { class: "pb-pname" }, plant.name), h("small", {}, plant.area || t("noArea")), h("span", { class: "pb-picked" }, icon("check", 15)))));
  const mark = () => {
    for (const el of grid.children) el.setAttribute("aria-pressed", String(ids.includes(el.dataset.plant)));
    everyone.lastChild.textContent = t(ids.length === all.length ? "planNone" : "planAll");
    say();
  };
  const pause = line(badge("snow", "#2563eb"), t("pause"), t("pauseText"), toggle(t("pause"), task.pause, (v) => { task.pause = v; date(); }, { "data-key": "pause" }));

  const ok = button(t(old ? "apply" : "planAdd"), { iconName: "check", primary: true, "data-key": "plansave", onclick: async () => {
    if (!ids.length) return void toast(root, t("planNeedsPlant"), true);
    const sent = { ...plain(task), name: task.kind === "own" ? task.name.trim() : "" };
    if (await ctx.busy(ok, () => save({ task: sent, ids, start: start || dayText(ctx, Math.min(1095, Math.max(0, ctx.until(next())))), move: !!start }))) dialog.close();
  } });
  const gone = old && button(t("remove"), { iconName: "trash", extra: "pb-left", "data-key": "planremove", onclick: async () => {
    const text = chosen.length > 1 ? t("planRemoveAll", { names: names(ctx, chosen) }) : t("planRemoveOne", { names: names(ctx, chosen) });
    if (await confirm(root, t, { title: t("planRemoveTitle", { name: ctx.task(old) }), text, ok: t("remove") }) && await ctx.busy(gone, remove)) dialog.close();
  } });
  const dialog = openDialog(root, t, {
    title: old ? ctx.task(old) : t("planNew"), label: t(old ? "planEdit" : "planNew"),
    body: h("div", {}, said, !old && step(t("planWhat"), null, kinds, name), old?.kind === "own" && step(t("taskName"), null, name), step(t("planOften"), null, often), step(t(old ? "planNextTitle" : "planStart"), null, when), step(t("planPlants"), all.length > 1 && everyone, grid), h("div", { class: "pb-gap2" }, pause)),
    footer: [gone, button(t("cancel"), { iconName: "close", onclick: () => dialog.ask() }), ok],
    canClose: async () => JSON.stringify([task, ids, start]) === before || discard(ctx),
  });
  mark();
  return dialog;
}

/**
 * Die Karte "Nach Zeitplan". list(): Aufgaben, das Nächste zuerst, jede mit next und der Liste ihrer Pflanzen (plants).
 * home(): die Pflanze, bei der man steht; draft, solange es sie noch nicht gibt. save und remove speichern, danach zeichnet redraw neu.
 */
export function planPart(ctx, { list, home, draft = false, sensor, save, remove }) {
  const { t } = ctx;
  return slot((redraw) => {
    const tasks = list();
    const open = (task) => {
      const here = home();
      const all = [here, ...ctx.data().plants.filter((plant) => plant.id !== here.id)];
      openPlan(ctx, { task, plants: task ? task.plants : [here], all, draft: draft && here, remove: async () => { await remove(task); redraw(); }, save: async (plan) => { await save(plan, task); redraw(); } });
    };
    const row = (task) => {
      const days = ctx.until(task.next);
      return h("button", { type: "button", class: "pb-plan", "data-task": task.id, onclick: () => open(task) }, sign(task.kind),
        h("span", { class: "pb-tx" }, h("b", {}, ctx.task(task)), h("span", { class: "pb-sub" }, `${upper(every(ctx, task.every))}${task.plants.length > 1 ? ` · ${names(ctx, task.plants)}` : ""}${task.pause ? ` · ${t("pause")}` : ""}`), task.plants.length > 1 && faces(ctx, task.plants)),
        h("span", { class: `pb-until${days <= 0 ? " pb-due" : ""}` }, days <= 0 ? h("b", {}, t(days < 0 ? "planDue" : "today")) : [h("b", {}, ctx.number(days, 0)), t(days === 1 ? "dayOne" : "dayMany")]), icon("next"));
    };
    return block("schedule", t("schedule"), t("scheduleText"), tasks.map(row), !tasks.length && h("p", { class: "pb-sub pb-lead" }, t("taskNone")),
      sensor() && tasks.some((task) => task.kind === "water") && info(t("taskSensor")),
      tasks.length < MOST && h("div", { class: "pb-actions" }, button(t("planNew"), { iconName: "plus", primary: true, "data-key": "plannew", onclick: () => open(null) })));
  });
}

// Die Aufgaben einer Pflanze, die es schon gibt: jede Änderung geht sofort an den Server, für alle gewählten Pflanzen in einem Speichern
export function livePlans(ctx, live) {
  const holders = (id) => ctx.data().plants.filter((plant) => plant.tasks.some((task) => task.id === id));
  const stand = (id) => {
    const plants = holders(id);
    return plants.length ? { task: plain(plants[0].tasks.find((task) => task.id === id)), plant_ids: plants.map((plant) => plant.id) } : null;
  };
  const send = async (task, plant_ids, more, old) => {
    try {
      await ctx.call("save_task", { task, plant_ids, ...more, ...(old?.base && { base: old.base }) });
    } catch (err) {
      // Der Hinweis sagt es: nochmals speichern überschreibt
      if (err?.code === "conflict") old.base = stand(old.id);
      throw err;
    }
    await ctx.settled(() => {
      const now = stand(task.id);
      return now ? now.plant_ids.length === plant_ids.length && JSON.stringify(now.task) === JSON.stringify(task) : !plant_ids.length;
    });
    toast(ctx.root, ctx.t("saved"));
  };
  return {
    list: () => (live()?.tasks || []).map((task) => ({ ...task, plants: holders(task.id), base: stand(task.id) })),
    home: live,
    sensor: () => !!live()?.readings.moisture,
    save: ({ task, ids, start, move }, old) => send(task, ids, { start, move }, old),
    remove: (old) => send(plain(old), [], {}, old),
  };
}

// Die Aufgaben einer Pflanze, die erst entsteht. send() schickt sie nach dem Anlegen, mit der neuen Kennung und den übrigen gewählten Pflanzen
export function draftPlans(ctx, p, look, paint) {
  const NEW = "new";
  const chosen = new Map();
  const starts = () => Object.fromEntries([...chosen].map(([id, { start }]) => [id, Date.parse(start) / 86400000]));
  const home = () => ({ ...look(), id: NEW });
  return {
    draft: true, home, starts,
    list: () => home().tasks.map((task) => ({ ...task, plants: [home(), ...ctx.data().plants.filter((plant) => chosen.get(task.id)?.ids.includes(plant.id))] })),
    sensor: () => !!p.sensors.moisture,
    save: async (plan) => {
      chosen.set(plan.task.id, plan);
      p.tasks = [...p.tasks.filter((task) => task.id !== plan.task.id), plan.task];
      paint();
    },
    remove: async (old) => {
      chosen.delete(old.id);
      p.tasks = p.tasks.filter((task) => task.id !== old.id);
      paint();
    },
    send: async (id) => {
      for (const { task, ids, start } of chosen.values()) await ctx.call("save_task", { task, plant_ids: ids.map((item) => (item === NEW ? id : item)), start, move: true });
    },
  };
}
