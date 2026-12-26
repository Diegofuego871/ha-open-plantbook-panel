// Fenster "Mitteilungen" fürs ganze Haus: Empfänger und Gruppen, Standardwerte, Zeiten.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, iconButton, badge, toggle, stepper, tabs, openDialog, toast }, { SHOW, same }, { block, discard, info, line, slot, withPreview }, push] = await Promise.all(["ui", "metrics", "parts", "push"].map((name) => import(`./${name}.js${V}`)));
const { nameOf, notePreview, openGroup, recipientsEdit, repeatEdit, rulesEdit, textEdit, told, usersOf } = push;

// onDone: das Fenster darunter zeigt Standardwerte und muss sie nachführen
export async function openHub(ctx, tab = "people", onDone = () => {}) {
  const { t, root } = ctx;
  const choices = await ctx.call("choices");
  let base = structuredClone(ctx.data().house);
  const [house, before] = [structuredClone(base), structuredClone(base)];
  const { defaults, times } = house;
  const pane = h("div", { class: "pb-pane" });
  const paint = () => {};
  const differs = (key) => {
    const names = ctx.data().plants.filter((plant) => key in plant.options.own).map((plant) => plant.name);
    return names.length > 0 && h("p", { class: "pb-sub pb-lead" }, t("ownOnes", { names: names.join(", ") }));
  };
  const head = (title, text, act) => h("div", { class: "pb-grouphead" }, h("h3", {}, title, h("span", {}, text)), act);

  const people = () => slot((redraw) => {
    const [phones, others] = [choices.notify.filter((x) => x.phone), choices.notify.filter((x) => !x.phone)];
    const change = (group) => openGroup(ctx, choices, group, (saved) => {
      // Der Server hat die gelöschte Gruppe überall ausgetragen: der Entwurf darf sie nicht zurückbringen
      if (!saved) for (const item of [base, before, house]) item.defaults.recipients.list = item.defaults.recipients.list.filter((id) => id !== `group:${group.id}`);
      redraw();
    });
    const groups = ctx.data().groups;
    return [
      head(t("groupsOwn"), t("groupsOwnText"), phones.length > 0 && button(t("groupNew"), { iconName: "plus", primary: true, "data-key": "newgroup", onclick: () => openGroup(ctx, choices, null, redraw) })),
      groups.map((group) => {
        const count = usersOf(ctx, `group:${group.id}`).length;
        return h("button", { type: "button", class: "pb-group2", "data-group": group.id, onclick: () => change(group) }, badge("group"), h("span", { class: "pb-tx" }, h("b", {}, group.name), h("span", { class: "pb-sub" }, `${group.phones.map((id) => nameOf(ctx, choices, id)).join(", ")} · ${t(count === 1 ? "onePlant" : "manyPlants", { count })}`)), icon("next"));
      }), !groups.length && info(t("groupsNone")),
      head(t("phones"), t("phonesText")),
      phones.map((phone) => {
        const test = button(t("test"), { iconName: "play", "data-key": `test:${phone.id}`, "aria-label": t("testOf", { name: phone.name }), onclick: () => ctx.busy(test, async () => told(ctx, (await ctx.call("test_target", { target: phone.id })).results)) });
        return line(badge("phone"), phone.name, phone.owner ? t("phoneOf", { name: phone.owner }) : t("phoneNobody"), test);
      }), !phones.length && info(t("phonesNone")),
      others.length > 0 && [head(t("groupsNotify"), t("groupsNotifyText")), others.map((item) => line(badge("bell", "#64748b"), item.name, item.id, h("span", { class: "pb-origin" }, t("noButtons")))), info(t("noButtonsWhy"))],
    ];
  });

  // Beispiel für Text und Vorschau: die erste Pflanze mit dem Standard, sonst eine erfundene
  const sample = () => {
    const first = ctx.data().plants[0];
    const plant = first ? structuredClone(first.options) : { name: t("newPlant"), species: null, picture: { from: "none", url: "", file: "", pos: [50, 50] }, sensors: {}, battery: [], limits: {}, show: SHOW, own: {}, tasks: [], detect: true, detect_points: 10, detect_confirm: 3 };
    return { plant: { ...plant, own: { ...plant.own, text: defaults.text, recipients: defaults.recipients } }, area_id: first?.area_id || null, ...(first && { plant_id: first.id }) };
  };
  // Vier Themen, je eines auf einmal: untereinander waren es am Telefon fast fünf Bildschirme (Wunsch des Nutzers)
  let topic = "recipients";
  const TOPICS = {
    recipients: ["group", "topicRecipients", () => recipientsEdit(ctx, choices, defaults.recipients, paint)],
    rules: ["bell", "topicRules", () => rulesEdit(ctx, null, defaults.rules, paint)],
    repeat: ["repeat", "topicRepeat", () => repeatEdit(ctx, defaults.repeat, paint)],
    text: ["text", "topicText"],
  };
  const topics = () => h("div", { class: "pb-tabs pb-sub2" }, tabs(Object.entries(TOPICS).map(([id, [iconName, label]]) => ({ id: `basis:${id}`, iconName, label: t(label) })), `basis:${topic}`, (next) => { topic = next.slice(6); draw(); }));
  const basis = () => {
    const lead = h("p", { class: "pb-sub pb-lead" }, t("basisText"));
    if (topic !== "text") return h("div", {}, lead, block(t(`block_${topic}`), "", TOPICS[topic][2](), differs(topic)));
    let refresh = () => {};
    const note = notePreview(ctx, sample, () => refresh());
    note.update();
    return withPreview(t("notePreview"), [lead, block(t("block_text"), "", textEdit(ctx, defaults.text, note.update, note, (fn) => { refresh = fn; }), differs("text"))], note.el);
  };

  const clock = (value, label, key, set) => h("input", { type: "time", class: "pb-input", "aria-label": label, value, required: true, "data-key": key, onchange: (e) => { if (e.target.value) set(e.target.value); else e.target.value = value; } });
  const when = () => slot((redraw) => [
    h("p", { class: "pb-sub pb-lead" }, t("whenText")),
    block(t("preferred"), t("preferredText"),
      // Einzelne Punkte: zwei Uhrzeiten untereinander lasen sich wie "von bis" (Rückmeldung des Nutzers)
      times.at.length > 0 && h("ul", { class: "pb-at" }, times.at.map((value, i) => h("li", {}, h("span", {}, t("timeAt")), clock(value, t("timeNumber", { number: i + 1 }), `at:${i}`, (now) => { times.at[i] = now; }), iconButton("trash", t("timeRemove"), () => { times.at.splice(i, 1); redraw(); })))),
      !times.at.length && h("p", { class: "pb-sub pb-lead" }, t("timesNow")),
      times.at.length < 12 && h("div", { class: "pb-actions" }, button(t("timeAdd"), { iconName: "plus", "data-key": "addtime", onclick: () => { times.at.push(["09:00", "18:00", "12:00", "15:00", "07:00", "20:00"].find((x) => !times.at.includes(x)) || "10:00"); redraw(); } })),
      times.at.length > 0 && line(badge("temp", "#dc2626"), t("urgent"), t("urgentText"), toggle(t("urgent"), times.urgent, (v) => { times.urgent = v; }, { "data-key": "urgent" }))),
    block(t("quiet"), "", line(badge("moon", "#6366f1"), t("quietOn"), t("quietText"), toggle(t("quietOn"), times.quiet, (v) => { times.quiet = v; redraw(); }, { "data-key": "quiet" })),
      times.quiet && h("div", { class: "pb-times pb-between" }, h("span", {}, h("span", {}, t("betweenFrom")), clock(times.quiet_from, t("quietFrom"), "from", (now) => { times.quiet_from = now; })), h("span", {}, h("span", {}, t("betweenTo")), clock(times.quiet_to, t("quietTo"), "to", (now) => { times.quiet_to = now; })))),
    block(t("bundle"), "", line(badge("list"), t("bundleOn"), t("bundleText"), toggle(t("bundleOn"), times.bundle, (v) => { times.bundle = v; }, { "data-key": "bundle" }))),
    block(t("snooze"), t("snoozeText"), stepper(t, { label: t("snooze"), value: times.snooze, min: 1, max: 72, step: 6, unit: t("hoursUnit"), key: "snooze", onChange: (n) => { times.snooze = n; } })),
  ]);

  const panes = { people, basis, times: when };
  let now = tab;
  const draw = () => { pane.replaceChildren(panes[now]()); dialog.content.scrollTop = 0; };
  const second = h("div");
  const show = (next) => { now = next; second.replaceChildren(...(now === "basis" ? [topics()] : [])); draw(); };
  const save = button(t("save"), { iconName: "check", primary: true, "data-key": "save", onclick: () => ctx.busy(save, async () => {
    // Zweimal dieselbe Uhrzeit ist eine
    times.at = [...new Set(times.at)].sort();
    try {
      if (!same(house, before)) {
        await ctx.call("save_house", { house, base });
        await ctx.settled(() => same(ctx.data().house, house));
      }
    } catch (err) {
      if (err?.code === "conflict") base = structuredClone(ctx.data().house);
      throw err;
    }
    dialog.close();
    toast(root, t("saved"));
  }) });
  const dialog = openDialog(root, t, {
    title: t("hub"), body: pane, bar: h("div", {}, h("div", { class: "pb-tabs" }, tabs([["people", "group", "hubPeople"], ["basis", "bell", "hubBasis"], ["times", "clock", "hubTimes"]].map(([id, iconName, label]) => ({ id, iconName, label: t(label) })), tab, show)), second),
    footer: [button(t("cancel"), { iconName: "close", onclick: () => dialog.ask() }), save], canClose: async () => same(house, before) || discard(ctx), onClose: () => onDone(),
  });
  show(tab);
  return dialog;
}
