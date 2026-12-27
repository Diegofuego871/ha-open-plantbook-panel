// Fenster "Früheres Giessen": Der Server sucht in den gespeicherten Messwerten mit derselben Prüfung wie laufend, für eine Pflanze oder für alle.
// Eingetragen wird nur, was der Mensch bestätigt.
const V = new URL(import.meta.url).search;
const [{ h, button, badge, toggle, openDialog, toast }, { TASKS }, { info, line }] = await Promise.all(["ui", "metrics", "parts"].map((name) => import(`./${name}.js${V}`)));

export function openFind(ctx, plants, onDone = () => {}) {
  const { t } = ctx;
  const many = plants.length > 1;
  const note = h("p", { class: "pb-sub pb-lead", role: "status" });
  const body = h("div", {}, h("div", { class: "pb-spin", "aria-hidden": "true" }), note);
  const off = new Set();
  let found = []; // je Pflanze mit Funden: { plant, items }
  let open = true;
  const save = button("", { primary: true, iconName: "check", hidden: true, "data-key": "add", onclick: async () => {
    const done = await ctx.busy(save, async () => {
      for (const { plant, items } of found) {
        const chosen = items.filter((item) => !off.has(item));
        // Bricht es unterwegs ab, zählt beim zweiten Mal nichts doppelt: der Server kennt schon Eingetragenes
        if (chosen.length) await ctx.call("add_waterings", { plant_id: plant.id, items: chosen });
      }
    });
    if (!done) return;
    dialog.close();
    toast(ctx.root, many ? t("findSaved") : t("doneToast", { name: plants[0].name }));
    onDone();
  } });
  const count = () => {
    const n = found.reduce((sum, { items }) => sum + items.length, 0) - off.size;
    save.disabled = !n;
    save.querySelector("span").textContent = n === 1 ? t("findAddOne") : t("findAdd", { count: n });
  };
  const dialog = openDialog(ctx.root, t, { title: t("findTitle"), body, footer: [button(t("cancel"), { onclick: () => dialog.close() }), save], onClose: () => { open = false; } });

  const row = (plant, item) => {
    const when = ctx.date(Date.parse(item.at), { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    return line(badge("can", TASKS.water[1]), when, t("findRise", { from: ctx.value("moisture", item.from), to: ctx.value("moisture", item.to) }),
      toggle(many ? `${plant.name}, ${when}` : when, true, (on) => { if (on) off.delete(item); else off.add(item); count(); }));
  };
  // Ab welchem Anstieg gezählt wurde und woher der Wert kommt
  const usedOf = ({ points, auto, learned }) => t(!auto ? "findOwn" : learned ? "findLearned" : "findLowest", { points });
  (async () => {
    let [oldest, last] = [null, null];
    try {
      // Nacheinander: ein Jahr Messwerte je Pflanze soll die Datenbank nicht auf einmal belasten
      for (const [i, plant] of plants.entries()) {
        note.textContent = many ? t("findBusy", { name: plant.name, number: i + 1, count: plants.length }) : t("findTitle");
        const answer = await ctx.call("find_waterings", { plant_id: plant.id });
        if (!open) return;
        if (answer.since && (!oldest || answer.since < oldest)) oldest = answer.since;
        if (answer.found.length) found.push({ plant, items: answer.found, used: usedOf(answer) });
        last = answer;
      }
    } catch (err) {
      return void body.replaceChildren(info(ctx.errorText(err), "alert", true));
    }
    const since = oldest && t("findSince", { date: ctx.date(Date.parse(oldest), { day: "numeric", month: "long", year: "numeric" }) });
    if (!found.length) return void body.replaceChildren(info(oldest ? [t("findNone"), since, !many && usedOf(last)].filter(Boolean).join(" ") : t("findNoData")));
    body.replaceChildren(h("p", { class: "pb-sub pb-lead" }, [t("findText"), since, !many && found[0].used].filter(Boolean).join(" ")),
      ...found.flatMap(({ plant, items, used }) => [many && h("div", { class: "pb-grouphead" }, h("h3", {}, plant.name, h("span", {}, used))), ...items.map((item) => row(plant, item))]).filter(Boolean), info(t("findOther")));
    save.hidden = false;
    count();
  })();
}
