// Zeiten der Mitteilungen: der Standard für alle und eigene Zeiten je Person (Entscheid des Nutzers "Liste der Personen").
const V = new URL(import.meta.url).search;
const [{ h, icon, button, iconButton, badge, toggle, chips, openDialog, toast }, { same }, { block, discard, info, line, origin, slot }] = await Promise.all(["ui", "metrics", "parts"].map((name) => import(`./${name}.js${V}`)));

const NEXT = ["08:00", "18:00", "12:00", "15:00", "20:00", "10:00"];
// "Später erinnern" ist keine Zeit einer Person, sondern gilt für alle
const plain = ({ snooze, ...times }) => structuredClone(times);
export const timesOf = (house, user) => plain({ ...house.times, ...(user && house.people[user]) });

const words = (t, list) => (list.length < 2 ? list.join("") : t("andTime", { times: list.slice(0, -1).join(", "), last: list.at(-1) }));
export const shortTimes = ({ t }, x) => [x.at.length ? t("shortAt", { times: words(t, x.at) }) : t("shortNow"), t(x.bundle ? "shortBundle" : "shortSingle")].join(", ");
const sentence = ({ t }, x) => (x.at.length
  ? [t(x.at.length === 1 ? "sayOnce" : "sayOften", { count: x.at.length, times: words(t, x.at) }), t(x.urgent ? "sayUrgent" : "sayPatient"), t("sayNothing")].join(" ")
  : x.quiet && x.quiet_from !== x.quiet_to ? t("sayNowQuiet", { from: x.quiet_from, to: x.quiet_to }) : t("sayNow"));

// Der Tag von 0 bis 24 Uhr: Glocken mit Uhrzeit sind Meldungen, dunkel mit Mond ist die Ruhezeit. Ohne Beschriftung las sich die Leiste wie ein
// Schieberegler (Rückmeldung des Nutzers). Die Zeichnung ist nur zur Ansicht, dasselbe steht daneben in Worten
const HOURS = ["00:00", "06:00", "12:00", "18:00", "24:00"];
const APART = 16; // so viel Platz braucht eine Uhrzeit auf dem Telefon, in Prozent
const place = (clock) => { const [hour, minute] = clock.split(":").map(Number); return ((hour * 60 + minute) / 1440) * 100; };
const inQuiet = (x, at) => x.quiet && (x.quiet_from > x.quiet_to ? at >= x.quiet_from || at < x.quiet_to : at >= x.quiet_from && at < x.quiet_to);
function day({ t }, x) {
  const [from, to] = [place(x.quiet_from), place(x.quiet_to)];
  const quiet = x.quiet && from !== to;
  const nights = !quiet ? [] : from > to ? [[0, to], [from, 100]] : [[from, to]];
  const open = !quiet ? [[0, 100]] : from > to ? [[to, from]] : [[0, from], [to, 100]];
  const [start, end] = open.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  // Liegen zwei Uhrzeiten nahe beieinander, rückt die zweite eine Zeile höher. Für eine dritte ist kein Platz: sie steht nur im Text
  const last = [-APART, -APART];
  const pins = (x.at.length ? x.at.map((at) => ({ at: place(at), text: at, late: inQuiet(x, at) })) : [{ at: (start + end) / 2, text: t("anyTime") }]).map((pin) => {
    const row = last.findIndex((at) => pin.at - at >= APART);
    if (row >= 0) last[row] = pin.at;
    return { ...pin, row };
  });
  return h("span", { class: "pb-day" },
    h("span", { class: `pb-dayplot${pins.some((pin) => pin.row === 1) ? " pb-two" : ""}`, "aria-hidden": "true" },
      h("span", { class: `pb-sky${x.at.length ? "" : " pb-any"}` }, nights.map(([a, b]) => h("i", { style: `left:${a}%;width:${b - a}%` }, b - a > 9 && icon("moon", 16)))),
      pins.map((pin) => h("span", { class: `pb-pin${pin.late ? " pb-late" : ""}`, style: `left:${pin.at}%` }, pin.row >= 0 && h("b", { class: pin.row ? "pb-up" : "" }, pin.text), h("i", {}, icon("bell", 15))))),
    h("span", { class: "pb-clock", "aria-hidden": "true" }, HOURS.map((hour, i) => h("span", { style: `left:${i * 25}%;transform:translateX(${[0, -50, -50, -50, -100][i]}%)` }, hour))),
    h("span", { class: "pb-daykey" }, h("span", {}, icon("bell", 15), t(x.at.length ? "keyBell" : "shortNow")), quiet && h("span", { class: "pb-keynight" }, icon("moon", 15), t("keyQuiet", { from: x.quiet_from, to: x.quiet_to }))));
}

// Die Felder selbst, gleich für den Standard und eine Person. memory: Uhrzeiten, die nach "Sofort" wiederkommen
function editor(ctx, x, memory, redraw) {
  const { t } = ctx;
  const clock = (value, label, key, set) => h("input", { type: "time", class: "pb-input", "aria-label": label, value, required: true, "data-key": key, onchange: (e) => { if (e.target.value) { set(e.target.value); redraw(); } else e.target.value = value; } });
  const fixed = x.at.length > 0;
  const put = (list) => { x.at = [...new Set(list)].sort(); };
  const late = x.at.filter((at) => inQuiet(x, at));
  return [
    h("p", { class: "pb-say", role: "status" }, sentence(ctx, x)),
    day(ctx, x),
    block(t("sendWhen"), "", chips({ label: t("sendWhen"), value: fixed ? "fixed" : "now", items: [{ id: "fixed", label: t("sendFixed"), iconName: "clock" }, { id: "now", label: t("sendNow"), iconName: "bell" }], onChange: (v) => {
      if (v === "now") { memory.at = x.at; x.at = []; } else put(memory.at?.length ? memory.at : NEXT.slice(0, 2));
      redraw();
    } }),
    // Einzelne Punkte: zwei Uhrzeiten untereinander lasen sich wie "von bis" (Rückmeldung des Nutzers)
    fixed && h("ul", { class: "pb-at" }, x.at.map((at, i) => h("li", {}, h("span", {}, t("timeAt")), clock(at, t("timeNumber", { number: i + 1 }), `at:${i}`, (now) => put(x.at.map((old, j) => (j === i ? now : old)))), x.at.length > 1 && iconButton("trash", t("timeRemove"), () => { put(x.at.filter((_, j) => j !== i)); redraw(); })))),
    fixed && x.at.length < 12 && h("div", { class: "pb-actions" }, button(t("timeAdd"), { iconName: "plus", "data-key": "addtime", onclick: () => { put([...x.at, NEXT.find((at) => !x.at.includes(at)) || "11:00"]); redraw(); } })),
    late.length > 0 && info(t("timeInQuiet", { times: words(t, late), to: x.quiet_to }), "alert", true),
    fixed && line(badge("temp", "#dc2626"), t("urgent"), t("urgentText"), toggle(t("urgent"), x.urgent, (v) => { x.urgent = v; redraw(); }, { "data-key": "urgent" }))),
    block(t("bundle"), "", line(badge("list"), t("bundleOn"), t("bundleText"), toggle(t("bundleOn"), x.bundle, (v) => { x.bundle = v; redraw(); }, { "data-key": "bundle" }))),
    block(t("quiet"), "", line(badge("moon", "#6366f1"), t("quietOn"), t("quietText"), toggle(t("quietOn"), x.quiet, (v) => { x.quiet = v; redraw(); }, { "data-key": "quiet" })),
      x.quiet && h("div", { class: "pb-times pb-between" }, h("span", {}, h("span", {}, t("betweenFrom")), clock(x.quiet_from, t("quietFrom"), "from", (now) => { x.quiet_from = now; })), h("span", {}, h("span", {}, t("betweenTo")), clock(x.quiet_to, t("quietTo"), "to", (now) => { x.quiet_to = now; })))),
  ];
}

// person: null für den Standard. "Speichern" gilt sofort und führt zurück zur Liste. store(change) schreibt nur diese eine Änderung
function openTimes(ctx, { house, factory, person, store, onDone }) {
  const { t, root } = ctx;
  const standard = timesOf(house());
  let before = person ? (house().people[person.id] ? timesOf(house(), person.id) : null) : standard;
  let draft = structuredClone(before);
  const memory = {};
  const body = slot((redraw) => {
    if (person) {
      const choice = chips({ label: t("timesTitle"), value: draft ? "own" : "all", items: [{ id: "all", label: t("likeStandard"), iconName: "check" }, { id: "own", label: t("ownTimes"), iconName: "pen" }], onChange: (v) => { draft = v === "own" ? structuredClone(before || standard) : null; redraw(); } });
      return [choice, draft ? editor(ctx, draft, memory, redraw) : [h("p", { class: "pb-say", role: "status" }, sentence(ctx, standard)), day(ctx, standard), h("p", { class: "pb-sub pb-lead" }, t("likeStandardText"))]];
    }
    const own = !same(draft, plain(factory.times));
    return [h("div", { class: "pb-bh" }, origin(own, t(own ? "changedValues" : "factoryValues")), own && button(t("toFactory"), { iconName: "restore", extra: "pb-sm", "data-key": "factory", onclick: () => { draft = plain(factory.times); redraw(); } })), editor(ctx, draft, memory, redraw)];
  });
  const save = button(t("save"), { iconName: "check", primary: true, "data-key": "savetimes", onclick: () => ctx.busy(save, async () => {
    if (!same(draft, before)) {
      const sent = structuredClone(draft);
      await store((next) => {
        if (!person) next.times = { ...sent, snooze: next.times.snooze };
        else if (sent) next.people = { ...next.people, [person.id]: sent };
        else next.people = Object.fromEntries(Object.entries(next.people).filter(([id]) => id !== person.id));
      });
      before = sent;
    }
    // Was inzwischen geändert wurde, fehlt noch auf dem Server: dann offen bleiben
    if (same(draft, before)) dialog.close();
    onDone();
    toast(root, t("saved"));
  }) });
  const dialog = openDialog(root, t, { title: person ? person.name : t("standardAll"), body, footer: [button(t("cancel"), { iconName: "close", onclick: () => dialog.ask() }), save], canClose: async () => same(draft, before) || discard(ctx) });
}

export function peopleOf(choices) {
  const found = new Map();
  for (const phone of choices.notify.filter((x) => x.phone && x.owner_id)) {
    const person = found.get(phone.owner_id) || { id: phone.owner_id, name: phone.owner, phones: [] };
    person.phones.push(phone.name);
    found.set(phone.owner_id, person);
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Reiter "Zeiten": Standard und Personen, antippen öffnet die Zeiten
export const timesList = (ctx, choices, { house, store }) => slot((redraw) => {
  const { t } = ctx;
  const people = peopleOf(choices);
  // x: die Zeiten. Wer dem Standard folgt, hat keine: viele gleiche Bilder verdeckten, wer davon abweicht
  const card = (id, sign, name, phones, x, mark, person) => h("button", { type: "button", class: "pb-group2 pb-person", "data-person": id, onclick: () => openTimes(ctx, { house, factory: choices.factory, person, store, onDone: redraw }) }, badge(sign),
    h("span", { class: "pb-tx" }, h("b", {}, name), x && h("span", { class: "pb-sub" }, shortTimes(ctx, x)), phones && h("span", { class: "pb-sub" }, phones)), mark, icon("next"), x && day(ctx, x));
  return [
    h("p", { class: "pb-sub pb-lead" }, t("timesLead")),
    card("all", "group", t("standardAll"), "", timesOf(house()), null, null),
    h("div", { class: "pb-grouphead" }, h("h3", {}, t("persons"), h("span", {}, t("personsText")))),
    people.map((person) => { const own = !!house().people[person.id]; return card(person.id, "phone", person.name, person.phones.join(", "), own && timesOf(house(), person.id), origin(own, t(own ? "ownTimes" : "likeStandard")), person); }),
    !people.length && info(t("phonesNone")),
    info(t("timesGroups")),
  ];
});
