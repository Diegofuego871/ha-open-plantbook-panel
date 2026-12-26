// Mitteilungen einrichten: Empfänger, wann, wie oft, Text. Dieselben Teile für den Standard des Hauses und die eigenen Werte einer Pflanze.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, iconButton, badge, toggle, chips, stepper, field, openDialog, confirm, toast }, { METRICS, NAMES, newId, same }, { picture }, { discard, info, input, line, origin, slot }, { textEditor }] = await Promise.all(
  ["ui", "metrics", "pictures", "parts", "text"].map((name) => import(`./${name}.js${V}`)));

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
  const shot = h("span", { class: "pb-shot" });
  const el = h("div", { class: "pb-note", role: "status", "aria-label": t("notePreview") }, h("div", { class: "pb-tx" }, h("span", { class: "pb-app" }, icon("leaf", 14), h("span", {}, "Home Assistant")), title, text, acts, plain), shot);
  let [timer, asked, image] = [0, 0, null];
  const api = {
    el, values: null,
    update: () => {
      const { plant } = draft();
      const list = blockOf(ctx, plant, "recipients").list;
      plain.hidden = !list.some((id) => !id.startsWith(GROUP) && !isPhone(id));
      shot.hidden = !blockOf(ctx, plant, "text").image || plant.picture.from === "none";
      image = picture(ctx, plant, image);
      if (image.parentNode !== shot) shot.replaceChildren(image);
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
  const before = structuredClone(draft);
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
      await ctx.call("save_group", { group: draft, ...(group && { base: group }) });
      await ctx.settled(() => groupsOf(ctx).some((g) => same(g, draft)));
      dialog.close();
      onDone(draft);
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
    title: t(group ? "groupChange" : "groupNew"), small: true, canClose: async () => same(draft, before) || discard(ctx),
    body: h("div", {}, field(t("name"), input(t("name"), draft.name, (v) => { draft.name = v; }, { maxlength: 60, placeholder: t("groupHint"), "data-key": "groupname" })), h("p", { class: "pb-count" }, t("phones")),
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
      h("p", { class: "pb-count" }, t("groupsOwn")), groupsOf(ctx).map((g) => row(`${GROUP}${g.id}`, "group", g.name, g.phones.map((id) => nameOf(ctx, choices, id)).join(", "))),
      h("div", { class: "pb-actions" }, button(t("groupNew"), { iconName: "plus", "data-key": "newgroup", onclick: () => openGroup(ctx, choices, null, (g) => { value.list = [...value.list, `${GROUP}${g.id}`]; set(value); redraw(); }) })),
      h("p", { class: "pb-count" }, t("phones")), phones.length ? phones.map((x) => row(x.id, "phone", x.name, ownerText(ctx, x))) : info(t("phonesNone")),
      others.length > 0 && [h("p", { class: "pb-count" }, t("groupsNotify")), others.map((x) => row(x.id, "bell", x.name, t("noButtonsShort")))],
      value.list.some((id) => others.some((x) => x.id === id)) && info(t("noButtonsText"), "alert", true),
      twice.length > 0 && info(t("chosenTwice", { names: twice.map((x) => x.name).join(", ") })),
    ];
  });
}

/* ---------- Wann melden ---------- */
const delay = (ctx, hours) => (hours === 0 ? ctx.t("atOnce") : hours === 24 ? ctx.t("afterDay") : hours % 24 === 0 ? ctx.t("afterDays", { count: hours / 24 }) : ctx.t("afterHours", { count: hours }));
const metricsOf = (p) => (p ? NAMES.filter((k) => p.sensors[k]) : NAMES);

export function rulesEdit(ctx, p, value, set) {
  const { t } = ctx;
  const word = (k, side) => t(side === "low" ? "below" : "above", { limit: p ? ctx.value(k, (p.limits[k] || METRICS[k].def)[side === "low" ? 0 : 1]) : t(side === "low" ? "minimum" : "maximum") });
  const rule = (sign, name, id, items, on, count) => h("div", { class: "pb-rule", "data-rule": id }, icon(sign), h("b", {}, name), chips({ label: name, multi: true, value: items.filter((x) => on().includes(x.id)).map((x) => x.id), items, onChange: (v) => { on(v); set(value); } }), count);
  const hours = (name, item, id) => stepper(t, { label: t("reportAfter", { name }), value: item.hours, min: 0, max: 336, step: 6, unit: t("hoursUnit"), key: `hours:${id}`, onChange: (n) => { item.hours = n; set(value); } });
  return h("div", {}, metricsOf(p).map((k) => {
    const item = value[k];
    return rule(METRICS[k].icon, ctx.metric(k), k, ["low", "high"].map((side) => ({ id: side, label: word(k, side) })), (v) => { if (v) { item.low = v.includes("low"); item.high = v.includes("high"); } return ["low", "high"].filter((side) => item[side]); }, hours(ctx.metric(k), item, k));
  }),
  (!p || p.battery.length > 0) && rule("batteryalert", t("batteryWeak"), "battery", [{ id: "on", label: t("report") }], (v) => { if (v) value.battery.on = v.length > 0; return value.battery.on ? ["on"] : []; },
    stepper(t, { label: t("batteryBelow"), value: value.battery.below, min: 1, max: 90, step: 5, unit: "%", key: "below", onChange: (n) => { value.battery.below = n; set(value); } })),
  (!p || metricsOf(p).length > 0) && rule("offline", t("sensorLost"), "lost", [{ id: "on", label: t("report") }], (v) => { if (v) value.lost.on = v.length > 0; return value.lost.on ? ["on"] : []; }, hours(t("sensorLost"), value.lost, "lost")));
}
export function rulesText(ctx, p, value) {
  const { t } = ctx;
  const side = (k) => t(value[k].low && value[k].high ? "belowOrAbove" : value[k].low ? "belowMin" : "aboveMax");
  const list = metricsOf(p).filter((k) => value[k].low || value[k].high).map((k) => `${ctx.metric(k)} ${side(k)}, ${delay(ctx, value[k].hours)}`);
  const rest = [value.battery.on && (!p || p.battery.length > 0) && t("batteryRule", { value: value.battery.below }), value.lost.on && (!p || metricsOf(p).length > 0) && t("lostRule", { when: delay(ctx, value.lost.hours) })].filter(Boolean);
  return list.length + rest.length ? [...list, ...rest] : [t(p && !metricsOf(p).length ? "rulesNoSensor" : "rulesNone")];
}

/* ---------- Erinnern, Text ---------- */
export function repeatEdit(ctx, value, set) {
  const { t } = ctx;
  const count = (key, min, max, step, unit) => field(t(`repeat_${key}`), stepper(t, { label: t(`repeat_${key}`), value: value[key], min, max, step, unit, key: `repeat:${key}`, onChange: (n) => { value[key] = n; set(value); } }));
  const more = h("div", { class: "pb-pair", hidden: !value.on }, count("hours", 1, 336, 6, t("hoursUnit")), count("times", 1, 30, 1, t("timesUnit")));
  return h("div", {}, line(badge("repeat", "#d97706"), t("repeatOn"), t("repeatOnText"), toggle(t("repeatOn"), value.on, (v) => { value.on = v; more.hidden = !v; set(value); }, { "data-key": "repeat:on" })), more);
}
export const repeatText = (ctx, value) => [value.on ? ctx.t("repeatSays", { hours: value.hours, count: value.times }) : ctx.t("repeatOnce")];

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
    return h("div", { class: "pb-blockcard", "data-block": key }, h("div", { class: "pb-bh" }, h("h3", {}, t(`block_${key}`)), origin(own, t(own ? "ownValues" : "standard")), act),
      own ? editor(p.own[key], paint) : [h("div", { class: "pb-summary" }, summary(standard).map((text) => h("p", {}, text))), extra(standard, redraw)]);
  });
}
const openHub = async (ctx, tab, onDone) => (await import(`./hub.js${V}`)).openHub(ctx, tab, onDone);

export const recipientsBlock = (ctx, choices, p, paint) => inherit(ctx, p, "recipients", (value) => [value.list.map((id) => nameOf(ctx, choices, id)).join(", ") || ctx.t("nobody")], (value, set) => recipientsEdit(ctx, choices, value, set), paint,
  // Noch kein Standard: einmal festlegen genügt für alle Pflanzen
  (value, redraw) => !value.list.length && [info(ctx.t("nobodyText"), "alert", true), h("div", { class: "pb-actions" }, button(ctx.t("setForAll"), { iconName: "group", primary: true, "data-key": "forall", onclick: (e) => ctx.busy(e.currentTarget, () => openHub(ctx, "basis", () => { redraw(); paint(); })) }))]);
export const rulesBlock = (ctx, p, paint) => inherit(ctx, p, "rules", (value) => rulesText(ctx, p, value), (value, set) => rulesEdit(ctx, p, value, set), paint);
export const repeatBlock = (ctx, p, paint) => inherit(ctx, p, "repeat", (value) => repeatText(ctx, value), (value, set) => repeatEdit(ctx, value, set), paint);

export function timesText(ctx, times) {
  const { t } = ctx;
  const list = [...times.at];
  const last = list.pop();
  return [last ? t("timesAt", { times: list.length ? t("andTime", { times: list.join(", "), last }) : last }) : t("timesNow"), times.quiet && times.quiet_from !== times.quiet_to && t("timesQuiet", { from: times.quiet_from, to: times.quiet_to })].filter(Boolean).join(" ");
}

// Reiter "Mitteilungen" einer Pflanze. draft(): Entwurf, wie ihn "preview" und "test_plant" brauchen
export function pushPart(ctx, choices, p, draft, paint) {
  const { t } = ctx;
  let refresh = () => {};
  const note = notePreview(ctx, draft, () => refresh());
  const changed = () => { note.update(); paint(); };
  const when = slot((redraw) => h("div", { class: "pb-blockcard" }, h("div", { class: "pb-bh" }, h("h3", {}, t("timesTitle")), h("span", { class: "pb-sub" }, t("forHouse")), button(t("change"), { iconName: "clock", extra: "pb-sm", "data-key": "times", onclick: (e) => ctx.busy(e.currentTarget, () => openHub(ctx, "times", redraw)) })), h("div", { class: "pb-summary" }, h("p", {}, timesText(ctx, ctx.data().house.times)))));
  const test = button(t("testSend"), { iconName: "play", "data-key": "test", onclick: () => ctx.busy(test, async () => told(ctx, (await ctx.call("test_plant", draft())).results)) });
  note.update();
  return {
    body: [recipientsBlock(ctx, choices, p, changed), rulesBlock(ctx, p, changed), when,
      inherit(ctx, p, "text", (value) => [said(ctx, value.parts), t(value.image ? "withImage" : "withoutImage")], (value, set) => textEdit(ctx, value, set, note, (fn) => { refresh = fn; }), changed)],
    side: h("div", {}, note.el, h("div", { class: "pb-actions" }, test), h("p", { class: "pb-sub" }, t("testText"))),
  };
}
