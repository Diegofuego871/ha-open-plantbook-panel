// Mitteilungen einrichten: Empfänger, wann, wie oft, Text. Dieselben Teile für den Standard des Hauses und die eigenen Werte einer Pflanze.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, iconButton, badge, toggle, chips, stepper, field, openDialog, confirm, toast }, { METRICS, NAMES, TASKS, newId, same }, { picture }, { caption, chapter, designPart, designText, discard, info, input, line, origin, section, slot }, { textEditor }, { peopleOf, shortTimes, timesOf }] = await Promise.all(
  ["ui", "metrics", "pictures", "parts", "text", "times"].map((name) => import(`./${name}.js${V}`)));

const GROUP = "group:";
const groupsOf = (ctx) => ctx.data().groups || [];
const groupOf = (ctx, id) => groupsOf(ctx).find((g) => `${GROUP}${g.id}` === id);
export const blockOf = (ctx, p, key) => p.own[key] || ctx.data().house.defaults[key];
export const nameOf = (ctx, choices, id) => {
  if (id.startsWith(GROUP)) return groupOf(ctx, id)?.name || ctx.t("groupGone");
  const known = choices.notify.find((x) => x.id === id);
  return known ? known.name : ctx.t("missing", { name: id.replace(/^notify\.(mobile_app_)?/, "").replaceAll("_", " ") });
};
// Wer etwas für diese Gruppe eingestellt hat oder den Standard bekommt, der sie enthält
export const usersOf = (ctx, id) => ctx.data().plants.filter((plant) => blockOf(ctx, plant.options, "recipients").list.includes(id)).map((plant) => plant.name);
const isPhone = (id) => id.startsWith("notify.mobile_app_");
const ownerText = (ctx, phone) => (phone.owner ? ctx.t("phoneOf", { name: phone.owner }) : ctx.t("phoneNobody"));

// Ergebnis eines Tests als Hinweis
export function told(ctx, results) {
  const { t, root } = ctx;
  const bad = results.filter((x) => x.result !== "ok").map((x) => x.name);
  if (!results.length) toast(root, t("testNobody"), true);
  else if (bad.length) toast(root, t("testMissed", { names: bad.join(", ") }), true);
  else toast(root, t("testSent", { names: results.map((x) => x.name).join(", ") }));
}

/* ---------- Vorschau ---------- */
// Titel und Text rechnet der Server mit dem Entwurf, gleich wie beim echten Senden. draft(): was "preview" braucht
export function notePreview(ctx, draft, onValues = () => {}) {
  const { t } = ctx;
  const [title, text, acts, plain] = [h("b"), h("span"), h("div", { class: "pb-acts2" }), h("span", { class: "pb-sub" }, t("noteNoButtons"))];
  // Wie auf dem Telefon: links der Absender, das Bild oder ein Symbol in der Farbe der Pflanze, rechts der Anhang
  const [face, shot] = [h("span", { class: "pb-face" }), h("span", { class: "pb-shot" })];
  const el = h("div", { class: "pb-note", role: "status", "aria-label": t("notePreview") }, face, h("div", { class: "pb-tx" }, h("span", { class: "pb-app" }, icon("leaf", 14), h("span", {}, "Home Assistant")), title, text, acts, plain), shot);
  let [timer, asked, image, small] = [0, 0, null, null];
  const api = {
    el, values: null,
    update: () => {
      const { plant } = draft();
      const list = blockOf(ctx, plant, "recipients").list;
      plain.hidden = !list.some((id) => !id.startsWith(GROUP) && !isPhone(id));
      shot.hidden = !blockOf(ctx, plant, "text").image || plant.picture.from === "none";
      image = picture(ctx, plant, image);
      if (image.parentNode !== shot) shot.replaceChildren(image);
      face.style.background = shot.hidden ? plant.show.color : "";
      small = picture(ctx, plant, small);
      const inside = shot.hidden ? icon("sprout", 22) : small;
      if (shot.hidden || inside.parentNode !== face) face.replaceChildren(inside);
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const turn = asked += 1;
        try {
          const found = await ctx.call("preview", draft());
          if (turn !== asked) return;
          title.textContent = found.title;
          text.textContent = found.message;
          acts.replaceChildren(...found.actions.map((name) => h("span", {}, name)));
          api.values = found.pieces;
          onValues();
        } catch (err) {
          if (turn === asked) text.textContent = ctx.errorText(err);
        }
      }, api.values ? 250 : 0);
    },
  };
  return api;
}

/* ---------- Empfänger ---------- */
export function openGroup(ctx, choices, group, onDone) {
  const { t, root } = ctx;
  const draft = group ? structuredClone(group) : { id: newId(), name: "", phones: [] };
  let before = structuredClone(draft);
  let base = group; // worauf der Server prüft; eine neue Gruppe gibt es dort noch nicht
  const phones = [...choices.notify.filter((x) => x.phone), ...draft.phones.filter((id) => !choices.notify.some((x) => x.id === id)).map((id) => ({ id, name: nameOf(ctx, choices, id), missing: true }))];
  const used = group ? usersOf(ctx, `${GROUP}${group.id}`) : [];
  const row = (phone) => h("button", { type: "button", class: "pb-rowbtn", "aria-pressed": String(draft.phones.includes(phone.id)), "data-id": phone.id, onclick: (e) => {
    draft.phones = draft.phones.includes(phone.id) ? draft.phones.filter((id) => id !== phone.id) : [...draft.phones, phone.id];
    e.currentTarget.setAttribute("aria-pressed", String(draft.phones.includes(phone.id)));
  } }, badge("phone"), h("span", { class: "pb-tx" }, h("b", {}, phone.name), !phone.missing && h("span", { class: "pb-sub" }, ownerText(ctx, phone))), h("span", { class: "pb-tickmark" }, icon("check")));
  const save = button(t("save"), { primary: true, iconName: "check", "data-key": "savegroup", onclick: () => {
    draft.name = draft.name.trim();
    if (!draft.name) return void toast(root, t("needName"), true);
    if (!draft.phones.length) return void toast(root, t("needPhone"), true);
    return ctx.busy(save, async () => {
      const sent = structuredClone(draft);
      await ctx.call("save_group", { group: sent, ...(base && { base }) });
      base = before = sent;
      await ctx.settled(() => groupsOf(ctx).some((g) => same(g, sent)));
      // Was inzwischen geändert wurde, fehlt noch auf dem Server: dann offen bleiben
      if (same(draft, sent)) dialog.close();
      onDone(sent);
    });
  } });
  const remove = group && button(t("remove"), { iconName: "trash", extra: "pb-left", "data-key": "deletegroup", onclick: async () => {
    if (!await confirm(root, t, { title: t("removeTitle", { name: group.name }), text: used.length ? t("groupRemoveUsed", { names: used.join(", ") }) : t("groupUnused"), ok: t("remove") })) return;
    await ctx.busy(remove, async () => {
      await ctx.call("delete_group", { group_id: group.id });
      await ctx.settled(() => !groupOf(ctx, `${GROUP}${group.id}`));
      dialog.close();
      onDone(null);
    });
  } });
  const dialog = openDialog(root, t, {
    title: t(group ? "groupChange" : "groupNew"), canClose: async () => same(draft, before) || discard(ctx),
    body: h("div", {}, field(t("name"), input(t("name"), draft.name, (v) => { draft.name = v; }, { maxlength: 60, placeholder: t("groupHint"), "data-key": "groupname" })), caption("phones", t("phones")),
      phones.length ? phones.map(row) : info(t("phonesNone")), group && h("p", { class: "pb-sub pb-lead" }, used.length ? t("usedBy", { names: used.join(", ") }) : t("groupUnused"))),
    footer: [remove, save].filter(Boolean),
  });
  return dialog;
}

export function recipientsEdit(ctx, choices, value, set) {
  const { t } = ctx;
  return slot((redraw) => {
    const chosen = (id) => value.list.includes(id);
    const flip = (id) => { value.list = chosen(id) ? value.list.filter((x) => x !== id) : [...value.list, id]; set(value); redraw(); };
    const row = (id, sign, name, text) => h("button", { type: "button", class: "pb-rowbtn", "aria-pressed": String(chosen(id)), "data-id": id, "data-key": `to:${id}`, onclick: () => flip(id) }, badge(sign), h("span", { class: "pb-tx" }, h("b", {}, name), text && h("span", { class: "pb-sub" }, text)), h("span", { class: "pb-tickmark" }, icon("check")));
    const [phones, others] = [choices.notify.filter((x) => x.phone), choices.notify.filter((x) => !x.phone)];
    const twice = phones.filter((x) => chosen(x.id) && value.list.some((id) => groupOf(ctx, id)?.phones.includes(x.id)));
    const gone = value.list.filter((id) => (id.startsWith(GROUP) ? !groupOf(ctx, id) : !choices.notify.some((x) => x.id === id)));
    return [
      gone.map((id) => row(id, "alert", nameOf(ctx, choices, id), t("targetGone"))),
      caption("groups", t("groupsOwn")), groupsOf(ctx).map((g) => row(`${GROUP}${g.id}`, "group", g.name, g.phones.map((id) => nameOf(ctx, choices, id)).join(", "))),
      h("div", { class: "pb-actions" }, button(t("groupNew"), { iconName: "plus", "data-key": "newgroup", onclick: () => openGroup(ctx, choices, null, (g) => { if (!chosen(`${GROUP}${g.id}`)) value.list = [...value.list, `${GROUP}${g.id}`]; set(value); redraw(); }) })),
      caption("phones", t("phones")), phones.length ? phones.map((x) => row(x.id, "phone", x.name, ownerText(ctx, x))) : info(t("phonesNone")),
      others.length > 0 && [caption("notify", t("groupsNotify")), others.map((x) => row(x.id, "bell", x.name, t("noButtonsShort")))],
      value.list.some((id) => others.some((x) => x.id === id)) && info(t("noButtonsText"), "alert", true),
      twice.length > 0 && info(t("chosenTwice", { names: twice.map((x) => x.name).join(", ") })),
    ];
  });
}

/* ---------- Was gemeldet wird ---------- */
const delay = (ctx, hours) => (hours === 0 ? ctx.t("atOnce") : hours === 24 ? ctx.t("afterDay") : hours % 24 === 0 ? ctx.t("afterDays", { count: hours / 24 }) : ctx.t("afterHours", { count: hours }));
const metricsOf = (p) => (p ? NAMES.filter((k) => p.sensors[k]) : NAMES);
const isOn = (value) => ("on" in value ? value.on : value.low || value.high);

/**
 * Ein Schalter je Messwert, dazu Akku, Ausfall und Aufgaben (Entscheid des Nutzers "Schalter je Messwert"). p fehlt: die Werte des Hauses.
 * rules: get(id), set(id, Wert), base(id) = worauf "Auf Standard" zurückführt. tasks: false, solange die Aufgaben erst entstehen.
 */
export function rulesEdit(ctx, p, rules, { tasks = true } = {}) {
  const { t } = ctx;
  let opened = null;
  const limit = (k, side) => (p ? ctx.value(k, (p.limits[k] || METRICS[k].def)[side === "low" ? 0 : 1]) : t(side === "low" ? "minimum" : "maximum"));
  const kinds = (p ? Object.keys(TASKS).filter((kind) => p.tasks.some((task) => task.kind === kind)) : Object.keys(TASKS)).map((kind) => `task_${kind}`);
  const look = (id) => (id === "battery" ? ["batteryalert", "#d97706"] : id === "lost" ? ["offline", "#64748b"] : METRICS[id] ? [METRICS[id].icon, METRICS[id].color] : TASKS[id.slice(5)]);
  const mine = (id) => p?.tasks.filter((task) => `task_${task.kind}` === id) || [];
  const title = (id) => (METRICS[id] ? ctx.metric(id) : id === "battery" ? t("batteryWeak") : id === "lost" ? t("sensorLost") : mine(id).map((task) => ctx.task(task)).join(", ") || t(id));
  const says = (id, value) => {
    if (!isOn(value)) return t("ruleOff");
    if (METRICS[id]) return `${value.low && value.high ? t("ruleBoth", { low: limit(id, "low"), high: limit(id, "high") }) : value.low ? t("below", { limit: limit(id, "low") }) : t("above", { limit: limit(id, "high") })}, ${delay(ctx, value.hours)}`;
    if (id === "battery") return t("below", { limit: `${value.below}\u00a0%` });
    if (id === "lost") return t("ruleLost", { when: delay(ctx, value.hours) });
    return mine(id).map((task) => (task.every === 1 ? t("dailyTask") : t("everySome", { count: task.every }))).join(", ") || t("ruleTask");
  };
  return slot((redraw) => {
    const put = (id, value) => { rules.set(id, value); redraw(); };
    const flip = (id, on) => {
      const [value, base] = [rules.get(id), rules.base(id)];
      if ("on" in value) return void put(id, { ...value, on });
      // Wieder an: die Seiten des Standards, sonst beide
      put(id, on ? { ...value, ...(isOn(base) ? { low: base.low, high: base.high } : { low: true, high: true }) } : { ...value, low: false, high: false });
    };
    const more = (id, value) => {
      const number = (label, key, max, step, unit, min = 0) => h("div", {}, h("div", { class: "pb-ch" }, label), stepper(t, { label: `${title(id)}: ${label}`, value: value[key], min, max, step, unit, key: `${key}:${id}`, onChange: (n) => put(id, { ...rules.get(id), [key]: n }) }));
      return h("div", { class: "pb-more2" },
        METRICS[id] && h("div", {}, h("div", { class: "pb-ch" }, t("ruleWhen")), chips({ label: `${title(id)}: ${t("ruleWhen")}`, multi: true, value: ["low", "high"].filter((side) => value[side]), items: ["low", "high"].map((side) => ({ id: side, label: t(side === "low" ? "below" : "above", { limit: limit(id, side) }) })), onChange: (v) => put(id, { ...rules.get(id), low: v.includes("low"), high: v.includes("high") }) })),
        id === "battery" ? number(t("batteryBelow"), "below", 90, 5, "%", 1) : number(t("ruleAfter"), "hours", 336, 6, t("hoursUnit")));
    };
    const row = (id) => {
      const value = rules.get(id);
      const [on, own, name] = [isOn(value), !same(value, rules.base(id)), title(id)];
      const open = on && opened === id;
      return h("div", { class: "pb-watch", "data-rule": id }, h("div", { class: `pb-watchrow${on ? "" : " pb-off"}` }, badge(...look(id)), h("div", { class: "pb-tx" }, h("span", { class: "pb-named" }, h("b", {}, name), origin(own, t(p ? (own ? "ownShort" : "standard") : own ? "changedValues" : "factoryValues"))), h("span", { class: "pb-sub" }, says(id, value))),
        on && !id.startsWith("task_") && iconButton("pen", t("ruleMore", { name }), () => { opened = open ? null : id; redraw(); }, { "data-key": `more:${id}`, "aria-expanded": String(open) }),
        toggle(name, on, (v) => flip(id, v), { "data-key": `on:${id}` })),
      open && more(id, value));
    };
    const metrics = metricsOf(p);
    const others = [(!p || p.battery.length > 0) && "battery", (!p || metrics.length > 0) && "lost", ...(tasks ? kinds : [])].filter(Boolean);
    return [
      metrics.length > 0 && [caption("metrics", t("rulesValues")), metrics.map(row)],
      others.length > 0 && [caption("sensors", t(tasks && kinds.length ? "rulesOthers" : "rulesSensors")), others.map(row)],
      !metrics.length && !others.length && h("p", { class: "pb-sub pb-lead" }, t("rulesNoSensor")),
    ];
  });
}

/* ---------- Erinnern, Text ---------- */
export function repeatEdit(ctx, value, set) {
  const { t } = ctx;
  const hours = stepper(t, { label: t("repeat_hours"), value: value.hours, min: 1, max: 336, step: 6, unit: t("hoursUnit"), key: "repeat:hours", onChange: (n) => { value.hours = n; set(value); } });
  // times 0: ohne Ende. Der Schrittzähler merkt sich die Anzahl, damit ein Hin und Her sie nicht verliert
  let times = value.times || 3;
  const most = h("div", { class: "pb-below", hidden: !value.times }, stepper(t, { label: t("repeat_times"), value: times, min: 1, max: 30, unit: t("timesUnit"), key: "repeat:times", onChange: (n) => { times = value.times = n; set(value); } }));
  const until = chips({ label: t("repeatHow"), value: value.times ? "most" : "ever", items: [{ id: "ever", label: t("repeatEver") }, { id: "most", label: t("repeat_times") }], onChange: (id) => { value.times = id === "most" ? times : 0; most.hidden = !value.times; set(value); } });
  const more = h("div", { hidden: !value.on }, section("times", t("repeat_hours"), "", hours), section("until", t("repeatHow"), "", until, most));
  return h("div", {}, line(null, t("repeatOn"), t("repeatOnText"), toggle(t("repeatOn"), value.on, (v) => { value.on = v; more.hidden = !v; set(value); }, { "data-key": "repeat:on" })), more);
}
export const repeatText = (ctx, value) => [value.on ? ctx.t(value.times ? "repeatSays" : "repeatSaysEver", { hours: value.hours, count: value.times }) : ctx.t("repeatOnce")];

// note: Vorschau, aus der die Werte der Bausteine kommen; edited(refresh) meldet, was bei neuen Werten nachzuführen ist
export function textEdit(ctx, value, set, note, edited) {
  const { t } = ctx;
  const editor = textEditor(ctx, value.parts, { values: () => note.values, onChange: (parts) => { value.parts = parts; set(value); } });
  edited(editor.refresh);
  return h("div", {}, editor.el, line(badge("image"), t("sendImage"), t("sendImageText"), toggle(t("sendImage"), value.image, (v) => { value.image = v; set(value); }, { "data-key": "text:image" })));
}
const said = (ctx, parts) => (parts.length ? `"${parts.map((x) => (typeof x === "string" ? x.replace(/\s+/g, " ") : `[${ctx.t(`piece_${x.key}`)}]`)).join("")}"` : ctx.t("contentPlain"));

/* ---------- Standard oder eigene Werte ---------- */
// Entscheid "Lesen, dann anpassen": der Standard steht als Text da, "Anpassen" kopiert ihn und öffnet ihn
export function inherit(ctx, p, key, summary, editor, paint, extra = () => null) {
  const { t } = ctx;
  return slot((redraw) => {
    const own = key in p.own;
    const standard = ctx.data().house.defaults[key];
    const act = own
      ? button(t("toStandard"), { iconName: "restore", extra: "pb-sm", "data-key": `block:${key}`, onclick: () => { delete p.own[key]; redraw(); paint(); } })
      : button(t("adapt"), { iconName: "pen", extra: "pb-sm", "data-key": `block:${key}`, onclick: () => { p.own[key] = structuredClone(standard); redraw(); paint(); } });
    return h("div", { class: "pb-blockcard", "data-block": key }, chapter(key, t(`block_${key}`), origin(own, t(own ? "ownValues" : "standard")), act),
      own ? editor(p.own[key], paint) : [h("div", { class: "pb-summary" }, summary(standard).map((text) => h("p", {}, text))), extra(standard, redraw)]);
  });
}
const openHub = async (ctx, tab, onDone) => (await import(`./hub.js${V}`)).openHub(ctx, tab, onDone);

export const recipientsBlock = (ctx, choices, p, paint) => inherit(ctx, p, "recipients", (value) => [value.list.map((id) => nameOf(ctx, choices, id)).join(", ") || ctx.t("nobody")], (value, set) => recipientsEdit(ctx, choices, value, set), paint,
  // Noch kein Standard: einmal festlegen genügt für alle Pflanzen
  (value, redraw) => !value.list.length && [info(ctx.t("nobodyText"), "alert", true), h("div", { class: "pb-actions" }, button(ctx.t("setForAll"), { iconName: "group", primary: true, "data-key": "forall", onclick: (e) => ctx.busy(e.currentTarget, () => openHub(ctx, "basis", () => { redraw(); paint(); })) }))]);
// Die Regeln gelten einzeln: bei der Pflanze steht nur, was vom Standard abweicht, alles andere folgt ihm weiter
export const rulesBlock = (ctx, p, paint, options) => slot((redraw) => {
  const { t } = ctx;
  const standard = () => ctx.data().house.defaults.rules;
  const own = Object.entries(p.own.rules || {}).some(([id, value]) => !same(value, standard()[id]));
  const rules = {
    base: (id) => standard()[id],
    get: (id) => p.own.rules?.[id] || standard()[id],
    set: (id, value) => {
      const { [id]: old, ...rest } = p.own.rules || {};
      p.own.rules = same(value, standard()[id]) ? rest : { ...rest, [id]: value };
      if (!Object.keys(p.own.rules).length) delete p.own.rules;
      head();
      paint();
    },
  };
  const bar = h("div");
  const head = (now = "rules" in p.own) => bar.replaceChildren(chapter("rules", t("block_rules"), origin(now, t(now ? "ownValues" : "standard")), now && button(t("toStandard"), { iconName: "restore", extra: "pb-sm", "data-key": "block:rules", onclick: () => { delete p.own.rules; redraw(); paint(); } })));
  head(own);
  return h("div", { class: "pb-blockcard", "data-block": "rules" }, bar, h("p", { class: "pb-sub pb-lead" }, t("rulesLead")), rulesEdit(ctx, p, rules, options));
});
export const designBlock = (ctx, p, view, paint) => inherit(ctx, p, "show", (value) => designText(ctx, value), (value, set) => designPart(ctx, view(), value, set), paint);
export const repeatBlock = (ctx, p, paint) => inherit(ctx, p, "repeat", (value) => repeatText(ctx, value), (value, set) => repeatEdit(ctx, value, set), paint);

// Wann die Empfänger dieser Pflanze ihre Mitteilungen bekommen: gleiche Zeiten stehen auf einer Zeile
function timesSummary(ctx, choices, p) {
  const { t } = ctx;
  const { house } = ctx.data();
  const targets = new Set(blockOf(ctx, p, "recipients").list.flatMap((id) => (id.startsWith(GROUP) ? groupOf(ctx, id)?.phones || [] : [id])));
  const chosen = peopleOf({ notify: choices.notify.filter((x) => targets.has(x.id)) }).filter((person) => house.people[person.id]);
  return [...chosen.map((person) => `${person.name}: ${shortTimes(ctx, timesOf(house, person.id))}`), `${t(chosen.length ? "everyoneElse" : "standard")}: ${shortTimes(ctx, timesOf(house))}`];
}

// Reiter "Mitteilungen" einer Pflanze. draft(): Entwurf, wie ihn "preview" und "test_plant" brauchen
export function pushPart(ctx, choices, p, draft, paint) {
  const { t } = ctx;
  let refresh = () => {};
  const note = notePreview(ctx, draft, () => refresh());
  const changed = () => { note.update(); draw(); paint(); };
  let draw = () => {};
  const when = slot((redraw) => { draw = redraw; return h("div", { class: "pb-blockcard" }, chapter("times", t("timesTitle"), h("span", { class: "pb-sub" }, t("perPerson")), button(t("change"), { iconName: "clock", extra: "pb-sm", "data-key": "times", onclick: (e) => ctx.busy(e.currentTarget, () => openHub(ctx, "times", redraw)) })), h("div", { class: "pb-summary" }, timesSummary(ctx, choices, p).map((text) => h("p", {}, text)))); });
  const test = button(t("testSend"), { iconName: "play", "data-key": "test", onclick: () => ctx.busy(test, async () => told(ctx, (await ctx.call("test_plant", draft())).results)) });
  note.update();
  return {
    body: [recipientsBlock(ctx, choices, p, changed), rulesBlock(ctx, p, changed), when,
      inherit(ctx, p, "text", (value) => [said(ctx, value.parts), t(value.image ? "withImage" : "withoutImage")], (value, set) => textEdit(ctx, value, set, note, (fn) => { refresh = fn; }), changed)],
    side: h("div", {}, note.el, h("div", { class: "pb-actions" }, test), h("p", { class: "pb-sub" }, t("testText"))),
  };
}
