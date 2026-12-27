// Fenster "Einstellungen" fürs ganze Haus: Empfänger und Gruppen, Standard der Meldungen, Zeiten, Kartendesign, Allgemeines.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, badge, field, toggle, stepper, tabs, openDialog, confirm, showSaved, toast }, { SHOW, preview, same }, { createTile }, { block, chapter, designPart, discard, grouphead, info, line, origin, slot, withPreview }, push, { timesList }, { openFind }, { openExport }] = await Promise.all(["ui", "metrics", "tiles", "parts", "push", "times", "past", "export"].map((name) => import(`./${name}.js${V}`)));
const { nameOf, notePreview, openGroup, recipientsEdit, repeatEdit, rulesEdit, textEdit, told, usersOf } = push;

// onDone: das Fenster einer Pflanze darunter zeigt den Standard und muss ihn nachführen. Nur dann schliesst "Speichern": es führt dorthin zurück
export async function openHub(ctx, tab = "people", onDone = null) {
  const { t, root } = ctx;
  const choices = await ctx.call("choices");
  let base = structuredClone(ctx.data().house);
  let before = structuredClone(base);
  const house = structuredClone(base);
  const { defaults, times, general } = house;
  const pane = h("div", { class: "pb-pane" });
  const differs = (key) => {
    const names = ctx.data().plants.filter((plant) => key in plant.options.own).map((plant) => plant.name);
    return names.length > 0 && h("p", { class: "pb-sub pb-lead" }, t("ownOnes", { names: names.join(", ") }));
  };

  const people = () => slot((redraw) => {
    const [phones, others] = [choices.notify.filter((x) => x.phone), choices.notify.filter((x) => !x.phone)];
    const change = (group) => openGroup(ctx, choices, group, (saved) => {
      // Der Server hat die gelöschte Gruppe überall ausgetragen: der Entwurf darf sie nicht zurückbringen
      if (!saved) for (const item of [base, before, house]) item.defaults.recipients.list = item.defaults.recipients.list.filter((id) => id !== `group:${group.id}`);
      redraw();
    });
    const groups = ctx.data().groups;
    return [
      grouphead("groups", t("groupsOwn"), t("groupsOwnText"), phones.length > 0 && button(t("groupNew"), { iconName: "plus", primary: true, "data-key": "newgroup", onclick: () => openGroup(ctx, choices, null, redraw) })),
      groups.map((group) => {
        const count = usersOf(ctx, `group:${group.id}`).length;
        return h("button", { type: "button", class: "pb-group2", "data-group": group.id, onclick: () => change(group) }, badge("group"), h("span", { class: "pb-tx" }, h("b", {}, group.name), h("span", { class: "pb-sub" }, `${group.phones.map((id) => nameOf(ctx, choices, id)).join(", ")} · ${t(count === 1 ? "onePlant" : "manyPlants", { count })}`)), icon("next"));
      }), !groups.length && info(t("groupsNone")),
      grouphead("phones", t("phones"), t("phonesText")),
      phones.map((phone) => {
        const test = button(t("test"), { iconName: "play", "data-key": `test:${phone.id}`, "aria-label": t("testOf", { name: phone.name }), onclick: () => ctx.busy(test, async () => told(ctx, (await ctx.call("test_target", { target: phone.id })).results)) });
        return line(badge("phone"), phone.name, phone.owner ? t("phoneOf", { name: phone.owner }) : t("phoneNobody"), test);
      }), !phones.length && info(t("phonesNone")),
      others.length > 0 && [grouphead("notify", t("groupsNotify"), t("groupsNotifyText")), others.map((item) => line(badge("bell", "#64748b"), item.name, item.id, h("span", { class: "pb-origin" }, t("noButtons")))), info(t("noButtonsWhy"))],
    ];
  });

  // Beispiel für Text und Vorschau: die erste Pflanze mit dem Standard, sonst eine erfundene
  const sample = () => {
    const first = ctx.data().plants[0];
    const plant = first ? structuredClone(first.options) : { name: t("newPlant"), species: null, picture: { from: "none", url: "", file: "", pos: [50, 50] }, sensors: {}, battery: [], limits: {}, show: SHOW, own: {}, tasks: [], detect: true, detect_auto: true, detect_points: 10, detect_confirm: 3 };
    return { plant: { ...plant, own: { ...plant.own, text: defaults.text, recipients: defaults.recipients } }, area_id: first?.area_id || null, ...(first && { plant_id: first.id }) };
  };
  // Woher ein Wert kommt und der Weg zurück. Ohne Empfänger ab Werk gibt es nichts zurückzusetzen
  const heading = (key, title, reset) => {
    const el = h("div");
    const update = () => {
      const own = !same(defaults[key], choices.factory.defaults[key]);
      el.replaceChildren(chapter(key, title, key !== "recipients" && origin(own, t(own ? "changedValues" : "factoryValues")), key !== "recipients" && own && button(t("toFactory"), { iconName: "restore", extra: "pb-sm", "data-key": `factory:${key}`, onclick: () => { defaults[key] = structuredClone(choices.factory.defaults[key]); reset(); } })));
    };
    update();
    return { el, update };
  };
  // Vier Themen, je eines auf einmal: untereinander waren es am Telefon fast fünf Bildschirme (Wunsch des Nutzers)
  let topic = "recipients";
  const rules = { get: (id) => defaults.rules[id], base: (id) => choices.factory.defaults.rules[id] };
  const TOPICS = {
    recipients: ["group", "topicRecipients", (paint) => recipientsEdit(ctx, choices, defaults.recipients, paint)],
    rules: ["bell", "topicRules", (paint) => rulesEdit(ctx, null, { ...rules, set: (id, value) => { defaults.rules[id] = value; paint(); } })],
    repeat: ["repeat", "topicRepeat", (paint) => repeatEdit(ctx, defaults.repeat, paint)],
    text: ["text", "topicText"],
  };
  const topics = () => h("div", { class: "pb-tabs pb-sub2" }, tabs(Object.entries(TOPICS).map(([id, [iconName, label]]) => ({ id: `basis:${id}`, iconName, label: t(label) })), `basis:${topic}`, (next) => { topic = next.slice(6); draw(); }));
  const basis = () => {
    const lead = h("p", { class: "pb-sub pb-lead" }, t("basisText"));
    const head = heading(topic, t(`block_${topic}`), draw);
    if (topic !== "text") return h("div", {}, lead, h("div", { class: "pb-blockcard" }, head.el, TOPICS[topic][2](head.update), differs(topic)));
    let refresh = () => {};
    const note = notePreview(ctx, sample, () => refresh());
    note.update();
    return withPreview(t("notePreview"), [lead, h("div", { class: "pb-blockcard" }, head.el, textEdit(ctx, defaults.text, () => { note.update(); head.update(); }, note, (fn) => { refresh = fn; }), differs("text"))], note.el);
  };

  // Eine einzelne Änderung sofort speichern, ohne die übrigen, noch offenen mitzunehmen
  const store = async (change) => {
    const live = structuredClone(ctx.data().house);
    const next = structuredClone(live);
    change(next);
    await ctx.call("save_house", { house: next, base: live });
    await ctx.settled(() => same(ctx.data().house, next));
    for (const item of [base, before, house]) change(item);
    // change() ersetzt "times": der Schrittzähler darunter arbeitet auf demselben Objekt weiter
    house.times = Object.assign(times, house.times);
  };
  const when = () => h("div", {}, timesList(ctx, choices, { house: () => ctx.data().house, store }), h("div", { class: "pb-gap" }),
    block("snooze", t("snooze"), t("snoozeText"), stepper(t, { label: t("snooze"), value: times.snooze, min: 1, max: 72, step: 6, unit: t("hoursUnit"), key: "snooze", onChange: (n) => { times.snooze = n; } })));

  // Kartendesign: der Standard für alle Karten ohne eigenes. Farbe und Zusatzwerte gehören immer zur einzelnen Pflanze
  const cards = () => {
    const design = defaults.show;
    const plants = () => ctx.data().plants;
    const own = () => plants().filter((plant) => plant.options.own.show);
    const tile = createTile(ctx, { preview: true });
    const title = heading("show", t("block_show"), draw);
    // Als Beispiel die Pflanze mit den meisten Werten: an ihr sieht man am meisten
    const known = (plant) => Object.values(plant.readings).filter((r) => r.value !== null).length;
    const paint = () => {
      const [live] = [...plants()].sort((a, b) => known(b) - known(a));
      tile.update(live ? { ...live, show: { ...design, ...live.options.show } } : preview(ctx, sample().plant, { house }));
      title.update();
    };
    const rest = slot((redraw) => {
      const list = own();
      const names = list.map((plant) => plant.name).join(", ");
      const all = button(t("followAll"), { iconName: "check", "data-key": "followall", onclick: async () => {
        if (!await confirm(root, t, { title: t("followTitle"), text: t("followText", { names }), ok: t("followYes"), danger: false })) return;
        const done = await ctx.busy(all, async () => {
          // Zuerst den Standard speichern, falls er noch offen ist: sonst übernähmen die Karten den alten
          const next = structuredClone(design);
          if (!same(ctx.data().house.defaults.show, next)) await store((item) => Object.assign(item.defaults.show, structuredClone(next)));
          await ctx.call("follow_design", { plant_ids: list.map((plant) => plant.id) });
          await ctx.settled(() => !own().length);
        });
        if (!done) return;
        toast(root, t("followed"));
        redraw();
      } });
      return h("div", { class: "pb-blockcard" }, chapter("designs", t("ownDesigns")), h("p", { class: "pb-sub pb-lead" }, list.length ? t("ownDesignsText", { count: list.length, all: plants().length, names }) : t("ownDesignsNone")),
        list.length > 0 && h("div", { class: "pb-actions" }, all));
    });
    paint();
    return withPreview(t("cardPreview"), [h("p", { class: "pb-sub pb-lead" }, t("cardsText")), rest, h("div", { class: "pb-gap" }), h("div", { class: "pb-blockcard" }, title.el, designPart(ctx, null, design, paint))], tile.el);
  };

  // Wie es um die Übersetzungen steht, sagt der Server: er kennt den gespeicherten Stand
  const progress = () => slot((redraw) => {
    const care = ctx.data().care;
    refreshCare = redraw;
    if (!ctx.data().house.general.translate) return h("p", { class: "pb-sub pb-lead" }, t("aiSaveFirst"));
    const all = button(t(care.missing === 1 ? "aiOne" : "aiMany", { count: care.missing }), { iconName: "sync", "data-key": "translate", onclick: () => ctx.busy(all, () => ctx.call("translate")) });
    return [care.problem && info(t(care.problem === "ai_missing" ? "ai_missing" : "ai_failed"), "alert", true), care.busy ? h("p", { class: "pb-sub pb-lead", role: "status" }, t("aiBusy", { count: care.missing })) : care.missing ? h("div", { class: "pb-actions" }, all) : h("p", { class: "pb-sub pb-lead", role: "status" }, t("aiDone"))];
  });
  let refreshCare = () => {};
  // Zwei Teile, "Giessen" gleich benannt und gezeichnet wie bei der einzelnen Pflanze (Wunsch des Nutzers)
  let part = "book";
  const parts2 = () => h("div", { class: "pb-tabs pb-sub2" }, tabs([["book", "book", "OpenPlantbook"], ["water", "can", t("senseWater")]].map(([id, iconName, label]) => ({ id: `part:${id}`, iconName, label })), `part:${part}`, (next) => { part = next.slice(5); draw(); }));
  const common = () => slot((redraw) => {
    const { book } = ctx.data();
    const language = new Intl.DisplayNames([ctx.lang()], { type: "language" }).of(general.translate ? general.lang : ctx.lang());
    const english = !general.translate && ctx.lang() === "en";
    const wet = ctx.data().plants.filter((plant) => plant.readings.moisture);
    const known = [{ id: "", name: t("aiPreferred") }, ...choices.ai, ...(general.entity && !choices.ai.some((x) => x.id === general.entity) ? [{ id: general.entity, name: t("missing", { name: general.entity }) }] : [])];
    if (part === "water") {
      if (!wet.length) return info(t("waterNoSensor"));
      return [
        block("past", t("findTitle"), t("findAllText"), h("div", { class: "pb-actions" }, button(t(wet.length === 1 ? "find" : "findAll"), { iconName: "detect", "data-key": "findall", onclick: () => openFind(ctx, wet) }))),
        block("export", t("exportTitle"), t("exportBlock"), h("div", { class: "pb-actions" }, button(t("exportOpen"), { iconName: "download", "data-key": "export", onclick: () => openExport(ctx, wet) }))),
      ];
    }
    return [
      block("book", "OpenPlantbook", "", line(badge(book.account ? "link" : "offline"), t(book.account ? "bookLinked" : "bookUnlinked"), t("bookWhere"), h("a", { class: "pb-btn", href: "/config/integrations/integration/open_plantbook_panel", target: "_top" }, t("change")))),
      block("translate", t("aiTitle"), "", english ? info(t("aiEnglish")) : line(null, t("aiOn", { language }), t("aiOnText"), toggle(t("aiOn", { language }), general.translate, (v) => { general.translate = v; general.lang = ctx.lang(); redraw(); }, { "data-key": "ai" })),
        general.translate && [
          !choices.ai.length && info(t("ai_missing"), "alert", true),
          field(t("aiWhich"), h("select", { class: "pb-select pb-wide", "aria-label": t("aiWhich"), "data-key": "aientity", onchange: (e) => { general.entity = e.target.value; } }, known.map(({ id, name }) => h("option", { value: id, ...(id === general.entity && { selected: true }) }, name)))),
          info(t("aiInfo")), progress(),
        ]),
    ];
  });

  const panes = { people, basis, times: when, cards, general: common };
  let now = tab;
  const draw = () => { pane.replaceChildren(panes[now]()); dialog.content.scrollTop = 0; };
  const second = h("div");
  const show = (next) => { now = next; second.replaceChildren(...(now === "basis" ? [topics()] : now === "general" ? [parts2()] : [])); draw(); };
  const save = button(t("save"), { iconName: "check", primary: true, extra: "pb-save", "data-key": "save", onclick: () => ctx.busy(save, async () => {
    try {
      if (!same(house, before)) {
        // Was während des Speicherns noch geändert wird, ist nicht gespeichert: gemerkt wird, was gesendet wurde
        const sent = structuredClone(house);
        await ctx.call("save_house", { house: sent, base });
        base = structuredClone(sent);
        before = structuredClone(sent);
        await ctx.settled(() => same(ctx.data().house, sent));
      }
    } catch (err) {
      if (err?.code === "conflict") base = structuredClone(ctx.data().house);
      throw err;
    }
    toast(root, t("saved"));
    // Was inzwischen geändert wurde, fehlt noch auf dem Server: dann offen bleiben
    if (onDone && same(house, before)) return void dialog.close();
    // Offen bleiben: wer hier speichert, ist oft noch nicht fertig (Rückmeldung des Nutzers)
    if (same(house, before)) showSaved(save, t("saved"));
    refreshCare();
  }) });
  const dialog = openDialog(root, t, {
    title: t("hub"), body: pane, bar: h("div", {}, h("div", { class: "pb-tabs" }, tabs([["people", "group", "hubPeople"], ["basis", "bell", "hubBasis"], ["times", "clock", "hubTimes"], ["cards", "palette", "hubCards"], ["general", "cog", "hubGeneral"]].map(([id, iconName, label]) => ({ id, iconName, label: t(label) })), tab, show)), second),
    footer: [button(t("close"), { iconName: "close", "data-key": "close", onclick: () => dialog.ask() }), save], canClose: async () => same(house, before) || discard(ctx), onClose: () => { stop(); onDone?.(); },
  });
  const stop = ctx.onData(() => now === "general" && refreshCare());
  show(tab);
  return dialog;
}
