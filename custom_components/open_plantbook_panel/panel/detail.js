// Fenster einer Pflanze zum Nachsehen: Statistik, Übersicht, Protokoll, Pflege. Für alle Benutzer; ausser "Gegossen" sehen die Knöpfe nur Administratoren.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, iconButton, badge, toggle, chips, field, tabs, openDialog, confirm, toast }, { METRICS, NAMES, TASKS, same, verdict }, { bar, batteryIcon, paintFace, reallyWatered }, { picture }, { statsPane }, { info, line }, { careRows, credit }] = await Promise.all(
  ["ui", "metrics", "tiles", "pictures", "stats", "parts", "species"].map((name) => import(`./${name}.js${V}`)));

const PAGE = 60;
const GROUPS = { logCare: ["watered", "fertilized", "done", "added"], logProblems: ["start", "end"], logSent: ["sent"] };
const DO = { watered: "water", fertilized: "feed" };

// "Gegossen" darf jeder eintragen, alles andere nur ein Administrator (Entscheid des Nutzers); der Server prüft es selbst
export const mayDo = (ctx, kind) => ctx.data().admin || (kind === "water" && !!ctx.data().water);

export async function markDone(ctx, plant, kind, task, el, at) {
  if (kind === "water" && !at && !await reallyWatered(ctx, ctx.root, plant)) return false;
  const ok = await ctx.busy(el, () => ctx.call("done", { plant_id: plant.id, kind, ...(task && { task_id: task.id }), ...(at && { at }) }));
  if (ok) toast(ctx.root, ctx.t("doneToast", { name: plant.name }));
  return ok;
}

// Ein Eintrag des Protokolls als Satz: [Symbol, Text, Zusatz]
export function sentence(ctx, entry) {
  const { t } = ctx;
  const d = entry.data;
  const from = [d.how && d.how !== "sensor" && d.how !== "panel" && t(`how_${d.how}`), entry.who && t("logBy", { name: entry.who }), d.count > 1 && t("logConfirmed", { count: d.count }), d.earlier && d.how !== "history" && t("logEarlier")].filter(Boolean).join(", ");
  const names = (list) => (list || []).map((k) => ctx.metric(k)).join(", ");
  if (entry.kind === "watered") return ["can", ["sensor", "history"].includes(d.how) ? t("log_wateredSensor", { from: ctx.value("moisture", d.from), to: ctx.value("moisture", d.to) }) : t("log_watered"), from];
  if (entry.kind === "fertilized") return ["feed", t("log_fertilized"), from];
  if (entry.kind === "done") return [TASKS[d.task]?.[0] || "check", t("log_done", { name: d.name || t(`task_${d.task}`) }), from];
  if (entry.kind === "added") return ["sprout", t("log_added"), from];
  if (entry.kind === "sent") {
    // Wer sie bekam und wer nicht, steht nur bei Administratoren
    const more = [d.again && t("logAgain"), (d.reasons || []).map((reason) => reasonText(ctx, reason)).join(", "), d.missed && t("logMissed", { names: d.missed.join(", ") })].filter(Boolean).join(" · ");
    return d.failed ? ["alert", t("log_sentFailed"), more] : ["bell", d.targets?.length ? t("log_sent", { names: d.targets.join(", ") }) : t("log_sentPlain"), more];
  }
  if (d.reason === "lost") return entry.kind === "start" ? ["offline", t("log_lost", { names: names(d.metrics) }), ""] : ["check", t("log_back"), ""];
  const reason = reasonText(ctx, d.reason);
  if (d.reason === "battery") return entry.kind === "start" ? ["batteryalert", t("log_startShort", { reason, value: `${ctx.number(d.value, 0)}\u00a0%` }), ""] : ["battery", t("log_end", { reason }), ""];
  const [, k, side] = /^(.*)_(low|high)$/.exec(d.reason) || [];
  if (!METRICS[k]) return ["alert", reason, ""];
  if (entry.kind === "end") return ["check", d.value === null || d.value === undefined ? t("log_end", { reason }) : t("log_endValue", { reason, value: ctx.value(k, d.value) }), ""];
  return ["alert", t("log_start", { reason, value: ctx.value(k, d.value), side: t(side === "low" ? "from" : "upTo"), limit: ctx.value(k, d.limit) }), ""];
}
const reasonText = (ctx, reason) => (reason === "battery" ? ctx.t("batteryWeak") : reason === "lost" ? ctx.t("no_data") : reason?.startsWith("task:") ? ctx.t("isDue", { name: reason.slice(5) }) : ctx.t(reason));

function openEarlier(ctx, plant, onDone = () => {}) {
  const { t } = ctx;
  const items = [{ id: "water", label: t("task_water"), iconName: "can" }, { id: "feed", label: t("task_feed"), iconName: "feed" }, ...plant.tasks.filter((task) => !["water", "feed"].includes(task.kind)).map((task) => ({ id: task.id, label: ctx.task(task), iconName: TASKS[task.kind][0] }))];
  let what = "water";
  // Das Feld kennt nur die Ortszeit des Geräts, an dem es ausgefüllt wird
  const local = (date) => new Date(date - new Date(date).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const when = h("input", { type: "datetime-local", class: "pb-input", "aria-label": t("earlierWhen"), value: local(Date.now() - 86400000), max: local(Date.now()), "data-key": "when" });
  const save = button(t("save"), { primary: true, iconName: "check", "data-key": "save", onclick: async () => {
    const at = new Date(when.value);
    if (Number.isNaN(at.getTime()) || at > Date.now() || at < Date.now() - 1095 * 86400000) return void toast(ctx.root, t("earlierBad"), true);
    const task = plant.tasks.find((x) => x.id === what);
    if (await markDone(ctx, plant, task?.kind || what, task, save, at.toISOString())) { dialog.close(); onDone(); }
  } });
  const dialog = openDialog(ctx.root, t, { title: t("earlierTitle"), small: true, body: h("div", {}, h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, t("earlierWhat")), chips({ label: t("earlierWhat"), value: what, items, onChange: (v) => { what = v; } })), field(t("earlierWhen"), when)),
    footer: [button(t("cancel"), { onclick: () => dialog.close() }), save] });
}

// Vergangenes Giessen aus den Messwerten: Der Server sucht mit derselben Prüfung wie laufend, eingetragen wird nur, was der Mensch bestätigt
function openFind(ctx, plant, onDone) {
  const { t } = ctx;
  const body = h("div", {}, h("div", { class: "pb-spin", role: "status", "aria-label": t("findTitle") }));
  const off = new Set();
  let found = [];
  const save = button("", { primary: true, iconName: "check", "data-key": "add", onclick: async () => {
    if (await ctx.busy(save, () => ctx.call("add_waterings", { plant_id: plant.id, items: found.filter((item) => !off.has(item)) }))) { dialog.close(); toast(ctx.root, t("doneToast", { name: plant.name })); onDone(); }
  } });
  const count = () => { const n = found.length - off.size; save.disabled = !n; save.querySelector("span").textContent = n === 1 ? t("findAddOne") : t("findAdd", { count: n }); };
  const cancel = button(t("cancel"), { onclick: () => dialog.close() });
  save.hidden = true;
  const dialog = openDialog(ctx.root, t, { title: t("findTitle"), small: true, body, footer: [cancel, save] });
  (async () => {
    try {
      const answer = await ctx.call("find_waterings", { plant_id: plant.id });
      found = answer.found;
      const since = answer.since && t("findSince", { date: ctx.date(Date.parse(answer.since), { day: "numeric", month: "long", year: "numeric" }) });
      if (!found.length) return void body.replaceChildren(info(answer.since ? `${t("findNone")} ${since}` : t("findNoData")));
      body.replaceChildren(h("p", { class: "pb-sub pb-lead" }, `${t("findText")} ${since}`), ...found.map((item) => {
        const when = ctx.date(Date.parse(item.at), { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
        return line(badge("can", TASKS.water[1]), when, t("findRise", { from: ctx.value("moisture", item.from), to: ctx.value("moisture", item.to) }), toggle(when, true, (on) => { if (on) off.delete(item); else off.add(item); count(); }));
      }), info(t("findOther")));
      save.hidden = false;
      count();
    } catch (err) {
      body.replaceChildren(info(ctx.errorText(err), "alert", true));
    }
  })();
}

export async function openDetail(ctx, id, { tab = "stats", onClose = () => {} } = {}) {
  const { t, root } = ctx;
  const live = () => ctx.data().plants.find((x) => x.id === id);
  if (!live()) { toast(root, t("err_unknown_plant"), true); return null; }
  const admin = () => ctx.data().admin;
  const pane = h("div", { class: "pb-pane" });
  let now = tab;
  const choice = { metric: null, days: 7, long: 90 };
  let image;
  let part = "";
  let shown = PAGE;
  let entries = null;

  const source = (entity) => ctx.hass().states[entity]?.attributes.friendly_name || entity;
  const panes = {
    now: () => {
      const plant = live();
      const state = verdict(ctx, plant);
      image = picture(ctx, plant, image);
      const act = (kind) => button(t(`done_${kind}`), { iconName: TASKS[kind][0], primary: state.act === kind, "data-key": `do:${kind}`, onclick: (e) => markDone(ctx, plant, kind, null, e.currentTarget) });
      const reads = NAMES.filter((k) => plant.readings[k]);
      return h("div", { class: `pb-hero2 pb-s-${state.tone}` },
        h("div", { class: "pb-lefty" }, image, plant.picture.from === "opb" && plant.picture.url === plant.species?.image && credit(plant.species), h("div", { class: "pb-verdict" }, icon(state.icon, 22), h("span", {}, state.text)), h("span", { class: "pb-sub" }, plant.watered ? t("lastWatered", { when: ctx.ago(plant.watered) }) : t("neverWatered")),
          h("div", { class: "pb-actions" }, mayDo(ctx, "water") && act("water"), admin() && [act("feed"), button(t("earlier"), { iconName: "calendar", "data-key": "earlier", onclick: () => openEarlier(ctx, live()) })])),
        h("div", {}, h("div", { class: "pb-reads" },
          reads.map((k) => { const r = plant.readings[k]; return h("button", { type: "button", class: "pb-read", "data-key": `read:${k}`, onclick: () => { choice.metric = k; bars.querySelector('[data-tab="stats"]').click(); } }, icon(METRICS[k].icon, 22), h("span", { class: "pb-tx" }, h("b", {}, ctx.metric(k)), h("span", { class: "pb-sub" }, `${t(`is_${r.is}`)} (${ctx.range(k, [r.min, r.max])})`), h("span", { class: "pb-sub" }, source(r.entity))), h("span", { class: `pb-now pb-${r.is}` }, ctx.value(k, r.value)), bar(k, r)); }),
          plant.battery.map((b) => h("div", { class: "pb-read" }, icon(batteryIcon(b.value), 22), h("span", { class: "pb-tx" }, h("b", {}, t("battery")), h("span", { class: "pb-sub" }, source(b.entity))), h("span", { class: "pb-now" }, b.value === null ? "–" : `${ctx.number(b.value, 0)}\u00a0%`)))),
        !reads.length && info(t("noReadings")),
        plant.tasks.length > 0 && [h("div", { class: "pb-grouphead" }, h("h3", {}, t("tasks"))), plant.tasks.map((task) => line(badge(TASKS[task.kind][0], TASKS[task.kind][1]), ctx.task(task), `${ctx.ahead(task.next)}, ${task.every === 1 ? t("everyDay") : t("everyShort", { count: task.every })}`,
          mayDo(ctx, task.kind) && button(t("done_own"), { iconName: "check", "data-key": `task:${task.id}`, onclick: (e) => markDone(ctx, plant, task.kind, task, e.currentTarget) })))]));
    },
    stats: () => {
      const { el, refresh } = statsPane(ctx, { live, state: choice, alive: () => now === "stats" && pane.contains(el), add: (again) => admin() && h("div", { class: "pb-actions" },
        live().readings.moisture && button(t("find"), { iconName: "search", "data-key": "find", onclick: () => openFind(ctx, live(), again) }),
        button(t("earlier"), { iconName: "calendar", "data-key": "earlier", onclick: () => openEarlier(ctx, live(), again) })) });
      queueMicrotask(() => { if (now === "stats") pane.refresh = refresh; });
      return el;
    },
    log: () => {
      const list = h("div", { class: "pb-log" });
      const draw = () => {
        const kinds = GROUPS[part];
        // Nachgetragenes steht dort, wo es hingehört, nicht zuoberst
        const time = (e) => Date.parse(e.data.earlier || e.at);
        const found = entries.filter((e) => !kinds || kinds.includes(e.kind)).reverse().sort((a, b) => time(b) - time(a));
        const newest = new Set();
        const can = new Set();
        // Zurücknehmen geht nur beim jeweils letzten seiner Art
        for (const e of [...entries].reverse()) { const key = `${e.kind}:${e.data.task || ""}`; if ((DO[e.kind] || e.kind === "done") && !newest.has(key)) { newest.add(key); can.add(e.id); } }
        list.replaceChildren(...found.slice(0, shown).map((entry) => {
          const [sign, text, more] = sentence(ctx, entry);
          const at = entry.data.earlier || entry.at;
          return h("div", { class: "pb-ev", "data-kind": entry.kind }, icon(sign), h("span", { class: "pb-tx" }, h("span", {}, text), more && h("span", { class: "pb-sub" }, more)), h("time", { datetime: at }, ctx.when(at)),
            admin() && can.has(entry.id) && iconButton("restore", t("logUndo"), async (e) => {
              const el = e.currentTarget;
              if (await confirm(root, t, { title: t("undoTitle"), text: t("undoText"), ok: t("logUndo") }) && await ctx.busy(el, () => ctx.call("undo", { plant_id: id, entry_id: entry.id }))) await fetch();
            }));
        }));
        if (!found.length) list.append(info(t("logEmpty")));
        if (found.length > shown) list.append(h("div", { class: "pb-actions" }, button(t("showMore"), { onclick: () => { shown += PAGE; draw(); } })));
      };
      const fetch = async () => {
        try {
          entries = (await ctx.call("log", { plant_id: id })).entries;
          if (list.isConnected || now === "log") draw();
        } catch (err) {
          list.replaceChildren(info(ctx.errorText(err), "alert", true));
        }
      };
      pane.refresh = fetch;
      if (entries) draw();
      fetch();
      return h("div", { class: "pb-view" }, chips({ label: t("filter"), value: part, items: [["", "logAll"], ["logCare", "logCare"], ["logProblems", "logProblems"], ["logSent", "logSent"]].map(([key, label]) => ({ id: key, label: t(label) })), onChange: (v) => { part = v; shown = PAGE; if (entries) draw(); } }), list, h("p", { class: "pb-sub pb-lead" }, t("logKept")));
    },
    care: () => {
      const { care, translated } = live().species || {};
      // Eine Übersetzung in eine andere Sprache als die des Lesers hilft ihm nicht
      const other = translated?.lang === ctx.lang() && translated;
      const said = other && !choice.original;
      const rows = careRows(ctx, said ? other.care : care);
      pane.refresh = () => { if (now === "care" && !same(live().species, shown)) show("care"); };
      const shown = live().species;
      return rows.length ? [rows, h("p", { class: "pb-sub pb-lead" }, t(said ? "careTranslated" : "careSource")),
        other && h("div", { class: "pb-actions" }, button(t(said ? "careOriginal" : "careBack"), { iconName: "text", "data-key": "original", onclick: () => { choice.original = said; show("care"); } }))] : info(t("careNone"));
    },
  };
  const show = (next) => {
    now = next;
    pane.refresh = null;
    pane.replaceChildren(...[panes[now]()].flat(Infinity).filter(Boolean));
    dialog.content.scrollTop = 0;
  };
  const head = () => { const plant = live(); paintFace(ctx, dialog, plant, [plant.species?.latin, plant.area].filter(Boolean).join(" · ")); gear.hidden = !admin(); };
  let last = JSON.stringify([live(), admin()]);
  const stop = ctx.onData(() => {
    const plant = live();
    if (!plant) { dialog.close(); return void toast(root, t("err_unknown_plant"), true); }
    const next = JSON.stringify([plant, admin()]);
    if (next === last) return;
    last = next;
    head();
    if (now === "now") {
      const key = root.activeElement?.dataset.key;
      pane.replaceChildren(panes.now());
      if (key) pane.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    } else pane.refresh?.();
  });
  const gear = iconButton("cog", t("settingsOf", { name: live().name }), () => ctx.busy(gear, async () => (await import(`./settings-dialog.js${V}`)).openSettings(ctx, id)), { title: t("settings"), "data-key": "gear" });
  const bars = tabs([["stats", "chart", "tabStats"], ["now", "leaf", "tabNow"], ["log", "history", "tabLog"], ["care", "info", "tabCare"]].map(([key, iconName, label]) => ({ id: key, iconName, label: t(label) })), tab, (next) => show(next));
  const dialog = openDialog(root, t, { title: live().name, look: { color: live().show.color, symbol: "leaf", where: "" }, tools: gear, bar: h("div", { class: "pb-tabs" }, bars), body: pane, onClose: () => { stop(); onClose(); } });
  head();
  show(tab);
  return dialog;
}
