// Fenster einer Pflanze mit ihren Einstellungen, und der geführte Ablauf für eine neue (Entscheid "Schritt für Schritt").
const V = new URL(import.meta.url).search;
const [{ h, badge, button, iconButton, field, toggle, tabs, openDialog, confirm, toast }, { SHOW, COLORS, TASKS, newId, preview, same }, { createTile, paintFace }, { openSpecies }, parts, { designBlock, pushPart, recipientsBlock, repeatBlock, rulesBlock }, { openFind }, { draftPlans, livePlans, planPart }] = await Promise.all(["ui", "metrics", "tiles", "species", "parts", "push", "past", "plan"].map((name) => import(`./${name}.js${V}`)));
const { areaSelect, detectPart, discard, input, limitsPart, line, openPicture, ownPart, photoButton, sensorsPart, slot, withPreview } = parts;

// Der Entwurf ohne das, was nicht zur Pflanze gehört
const plantOf = ({ area_id, ...plant }) => ({ ...plant, name: plant.name.trim() });
// Für Vorschau und Test muss der Entwurf noch keinen Namen haben
const draftOf = (ctx, p) => ({ ...plantOf(p), name: p.name.trim() || ctx.t("newPlant") });

function identity(ctx, p, paint, adding) {
  const { t } = ctx;
  return slot((redraw) => {
    const done = () => { redraw(); paint(); };
    return h("div", {}, h("div", { class: "pb-idcard" }, photoButton(ctx, p, done, openSpecies), h("div", { class: "pb-tx" },
      h("b", {}, p.species ? p.species.common || p.species.latin : t(adding ? "whichPlant" : "noSpecies")), h("span", { class: `pb-sub${p.species ? " pb-latin" : ""}` }, p.species ? p.species.latin : adding ? t("whichPlantText") : ""),
      h("div", { class: "pb-actions" }, button(t(p.species ? "speciesChange" : "speciesSearch"), { iconName: "search", primary: adding && !p.species, "data-key": "species", onclick: () => openSpecies(ctx, p, done) }), button(t("pictureChange"), { iconName: "camera", "data-key": "picture", onclick: () => openPicture(ctx, p, done, openSpecies) })))),
    h("div", { class: "pb-duo" }, field(t("name"), input(t("name"), p.name, (v) => { p.name = v; paint(); }, { maxlength: 60, placeholder: t("nameHint"), "data-key": "name" })), field(t("area"), areaSelect(ctx, p.area_id, (v) => { p.area_id = v; paint(); }))));
  });
}

// Unter "Sensoren" steht eine zweite Leiste: alles untereinander war am Telefon zu lang (Wunsch des Nutzers)
const SENSES = [["sources", "device", "senseSources"], ["limits", "tune", "senseLimits"], ["water", "can", "senseWater"]];

export async function openSettings(ctx, id, tab = "look") {
  const { t, root } = ctx;
  const live = () => ctx.data().plants.find((x) => x.id === id);
  if (!live()) return null;
  const choices = await ctx.call("choices");
  let base = structuredClone(live().options);
  const p = { ...structuredClone(base), area_id: live().area_id };
  let before = structuredClone(p);
  const pane = h("div", { class: "pb-pane" });
  const tile = createTile(ctx, { preview: true });
  const view = () => preview(ctx, p, { live: live(), area: p.area_id, house: ctx.data().house });
  const paint = () => {
    const now = view();
    tile.update(now);
    paintFace(ctx, dialog, now, [t("settings"), now.area].filter(Boolean).join(" · "));
  };
  const panes = {
    look: () => withPreview(t("preview"), [identity(ctx, p, paint), h("div", { class: "pb-gap" }), designBlock(ctx, p, view, paint), ownPart(ctx, p.show, paint)], tile.el),
    sensors: () => h("div", {}, {
      sources: () => sensorsPart(ctx, choices, p, { changed: paint }),
      limits: () => limitsPart(ctx, p, paint, "limitsNone"),
      water: () => detectPart(ctx, p, live()?.options.sensors.moisture && (() => openFind(ctx, [live()]))),
    }[sense]()),
    push: () => {
      const { body, side } = pushPart(ctx, choices, p, () => ({ plant: draftOf(ctx, p), area_id: p.area_id, plant_id: id }), paint);
      return withPreview(t("notePreview"), body, side);
    },
    remind: () => h("div", {}, repeatBlock(ctx, p, paint), plans.el = planPart(ctx, livePlans(ctx, live))),
  };
  // Der Zeitplan wird für sich gespeichert, auch für andere Pflanzen: Im Entwurf steht immer, was auf dem Server gilt
  const plans = { el: null, seen: JSON.stringify(live().tasks) };
  const follow = () => {
    for (const item of [p, base, before]) item.tasks = structuredClone(live().options.tasks);
    const now = JSON.stringify(live().tasks);
    if (now !== plans.seen && plans.el?.isConnected) plans.el.redraw();
    plans.seen = now;
  };
  let sense = "sources"; // bleibt gewählt, solange das Fenster offen ist
  const second = h("div");
  const draw = (now) => { pane.replaceChildren(panes[now]()); paint(); dialog.content.scrollTop = 0; };
  const senses = () => h("div", { class: "pb-tabs pb-sub2" }, tabs(SENSES.map(([key, iconName, label]) => ({ id: `sense:${key}`, iconName, label: t(label) })), `sense:${sense}`, (next) => { sense = next.slice(6); draw("sensors"); }));
  const show = (now) => { second.replaceChildren(...(now === "sensors" ? [senses()] : [])); draw(now); };
  let gone = false;
  const stop = ctx.onData(() => {
    if (live()) { follow(); return void paint(); }
    if (gone) return;
    gone = true;
    dialog.close();
    toast(root, t("err_unknown_plant"), true);
  });
  const save = button(t("save"), { iconName: "check", primary: true, "data-key": "save", onclick: () => {
    if (!p.name.trim()) return void toast(root, t("needName"), true);
    return ctx.busy(save, async () => {
      const sent = structuredClone(p);
      try {
        await ctx.call("save_plant", { plant_id: id, plant: plantOf(sent), base, ...(sent.area_id !== before.area_id && { area_id: sent.area_id }) });
      } catch (err) {
        // Der Hinweis sagt es: nochmals speichern überschreibt
        if (err?.code === "conflict") base = structuredClone(live().options);
        throw err;
      }
      if (same(p, sent) && !dialog.covered()) {
        dialog.close();
      } else {
        // Was inzwischen geändert wurde oder in einem Unterfenster gerade gewählt wird, fehlt noch auf dem Server: offen bleiben und vom Gesendeten ausgehen
        base = plantOf(sent);
        before = sent;
      }
      toast(root, t("saved"));
    });
  } });
  const remove = button(t("remove"), { iconName: "trash", extra: "pb-left", "data-key": "remove", onclick: async () => {
    if (!await confirm(root, t, { title: t("removeTitle", { name: live()?.name || p.name }), text: t("removeText"), ok: t("remove") })) return;
    // Vorher gesetzt: der Server meldet den neuen Stand, bevor er antwortet
    gone = true;
    gone = await ctx.busy(remove, () => ctx.call("remove_plant", { plant_id: id }));
    if (gone) { dialog.close(); toast(root, t("removed")); }
  } });
  const dialog = openDialog(root, t, {
    title: p.name, label: t("settingsOf", { name: p.name }), look: { color: p.show.color, symbol: "leaf", where: "" }, body: pane,
    bar: h("div", {}, h("div", { class: "pb-tabs" }, tabs([["look", "palette", "tabLook"], ["sensors", "device", "tabSensors"], ["push", "bell", "tabPush"], ["remind", "repeat", "tabRemind"]].map(([key, iconName, label]) => ({ id: key, iconName, label: t(label) })), tab, (now) => show(now))), second),
    footer: [remove, button(t("cancel"), { iconName: "close", onclick: () => dialog.ask() }), save],
    canClose: async () => gone || same(p, before) || discard(ctx), onClose: () => stop(),
  });
  show(tab);
  return dialog;
}

export async function openAdd(ctx) {
  const { t, root } = ctx;
  const choices = await ctx.call("choices");
  const count = ctx.data().plants.length;
  const p = {
    name: "", area_id: null, species: null, picture: { from: "none", url: "", file: "", pos: [50, 50] }, sensors: {}, battery: [], limits: {},
    // Jede neue Pflanze bekommt die nächste Farbe: so unterscheiden sich die Kacheln ohne Zutun
    show: { ...structuredClone(SHOW), color: COLORS[count % COLORS.length] }, own: {}, tasks: [], detect: true, detect_auto: true, detect_points: 10, detect_confirm: 3,
  };
  const before = structuredClone(p);
  let at = 0;
  let suggested = false;
  // Früheres Giessen nach dem Anlegen suchen (Wunsch des Nutzers). Ein Schalter und kein eigener Schritt: es betrifft nur Pflanzen mit Feuchtesensor
  let search = true;
  const past = () => h("div", { class: "pb-sens" }, line(badge("can", TASKS.water[1]), t("addFind"), t("addFindText"), toggle(t("addFind"), search, (on) => { search = on; }, { "data-key": "addfind" })));
  const pane = h("div", { class: "pb-pane" });
  const tile = createTile(ctx, { preview: true });
  const paint = () => {
    const now = view();
    tile.update(now);
    paintFace(ctx, dialog, now, t("add"));
  };
  const view = () => preview(ctx, p, { area: p.area_id, house: ctx.data().house, starts: plans.starts() });
  const plans = draftPlans(ctx, p, view, paint);
  const suggest = () => {
    // Ohne Sensor hilft nur der Zeitplan. Einmal vorschlagen: wer ihn entfernt, will ihn nicht
    if (suggested || Object.keys(p.sensors).length || p.tasks.length) return;
    suggested = true;
    p.tasks = [{ id: newId(), kind: "water", every: TASKS.water[2], name: "", pause: false }];
  };
  const steps = [
    ["stepPlant", () => [identity(ctx, p, paint, true)], true],
    ["stepSensors", () => [h("p", { class: "pb-sub pb-lead" }, t("sensorsText")), sensorsPart(ctx, choices, p, { changed: paint, past })]],
    ["stepLimits", () => limitsPart(ctx, p, paint), true],
    ["stepPush", () => { suggest(); return [recipientsBlock(ctx, choices, p, paint), Object.keys(p.sensors).length > 0 && rulesBlock(ctx, p, paint, { tasks: false }), planPart(ctx, plans)]; }],
  ];
  const named = () => {
    if (p.name.trim()) return true;
    toast(root, t("needName"), true);
    if (at !== 0) go(0);
    pane.querySelector('[data-key="name"]')?.focus();
    return false;
  };
  let sending = false;
  const finish = async (e) => {
    if (sending || !named()) return;
    // Den Knopf zu sperren genügt nicht: jeder Schritt zeichnet neue, und was dort noch geändert würde, ginge verloren
    sending = true;
    dialog.lock(true);
    await ctx.busy(e.currentTarget, async () => {
      suggest();
      const { id } = await ctx.call("add_plant", { plant: plantOf(p), area_id: p.area_id });
      dialog.close();
      toast(root, t("added", { name: p.name.trim() }));
      await plans.send(id);
      if (search && p.sensors.moisture) openFind(ctx, [{ id, name: p.name.trim() }]);
    });
    dialog.lock(false);
    sending = false;
  };
  const bar = h("div", { class: "pb-steps", role: "group", "aria-label": t("steps") });
  function go(step) {
    if (sending) return;
    at = step;
    bar.replaceChildren(...steps.map(([name], i) => h("button", { type: "button", class: i < at ? "pb-past" : undefined, "aria-current": i === at ? "step" : undefined, onclick: () => (i <= at || named()) && go(i) }, t(name))));
    const [, make, side] = steps[at];
    const body = make();
    pane.replaceChildren(side ? withPreview(t("cardPreview"), body, tile.el) : h("div", {}, body));
    const last = at === steps.length - 1;
    dialog.el.querySelector(".pb-df").replaceChildren(...[
      at > 0 && iconButton("back", t("back"), () => go(at - 1), { extra: "pb-backbtn" }), at > 0 && !last && button(t("finishNow"), { "data-key": "now", onclick: finish }),
      last ? button(t("addNow"), { primary: true, iconName: "check", "data-key": "finish", onclick: finish }) : button(t("next"), { primary: true, iconName: "next", "data-key": "next", onclick: () => named() && go(at + 1) })].filter(Boolean));
    paint();
    dialog.content.scrollTop = 0;
  }
  const dialog = openDialog(root, t, {
    title: t("newPlant"), label: t("add"), look: { color: p.show.color, symbol: "leaf", where: "" }, bar: h("div", { class: "pb-tabs" }, bar), body: pane, footer: [h("span")],
    canClose: async () => same(p, before) || discard(ctx),
  });
  go(0);
  return dialog;
}
