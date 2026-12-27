// Fenster "Daten exportieren": Pflanzen wählen, erkannte Anstiege beurteilen, Datei herunterladen. Der Server liefert je Pflanze nur Messwerte und
// Giessen, ohne Namen. Die Datei entsteht hier im Browser und geht nirgends hin; weitergeben muss sie der Mensch.
const V = new URL(import.meta.url).search;
const [{ h, button, badge, chips, toggle, openDialog, showSaved }, { TASKS }, { discard, info, line }] = await Promise.all(["ui", "metrics", "parts"].map((name) => import(`./${name}.js${V}`)));

// Am Telefon das Menü "Teilen": dort landet eine heruntergeladene Datei sonst schwer auffindbar oder, in der App, gar nicht. false: abgebrochen
async function hand(file) {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (err) {
      if (err.name === "AbortError") return false;
      // Vom Browser abgelehnt: dann eben herunterladen
    }
  }
  const url = URL.createObjectURL(file);
  const link = h("a", { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

export function openExport(ctx, plants) {
  const { t } = ctx;
  const chosen = new Set(plants);
  const body = h("div");
  let found = []; // je Pflanze: { plant, data }, in der Reihenfolge der Nummern
  let open = true;
  let changed = false; // Antworten, die noch in keiner Datei stehen

  const picked = () => { next.disabled = !chosen.size; };
  const next = button(t("exportNext"), { primary: true, iconName: "search", "data-key": "next", onclick: () => collect() });
  const save = button(t("exportSave"), { primary: true, iconName: "download", hidden: true, "data-key": "download", onclick: () => ctx.busy(save, async () => {
    const day = new Date().toISOString().slice(0, 10);
    const content = { format: 1, made: day, version: ctx.data().version, plants: found.map(({ data }, i) => ({ plant: i + 1, ...data })) };
    if (!await hand(new File([JSON.stringify(content)], `open-plantbook-panel-${day}.json`, { type: "application/json" }))) return;
    changed = false;
    showSaved(save, t("exportDone"));
  }) });
  const dialog = openDialog(ctx.root, t, {
    title: t("exportTitle"), body, footer: [button(t("close"), { onclick: () => dialog.ask() }), next, save],
    canClose: async () => !changed || discard(ctx), onClose: () => { open = false; },
  });

  const row = (plant, rise) => {
    const when = ctx.date(rise.at * 1000, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const text = t("findRise", { from: ctx.value("moisture", rise.from), to: ctx.value("moisture", rise.to) });
    return h("div", { class: "pb-mark" },
      line(badge("can", TASKS.water[1]), when, rise.sure ? text : `${text}. ${t("exportUnsure")}`),
      chips({ label: t("exportWas", { name: plant.name, when }), value: rise.mark || "", items: [{ id: "yes", label: t("yes") }, { id: "no", label: t("no") }, { id: "", label: t("exportUnknown") }], onChange: (id) => { rise.mark = id || null; changed = true; } }));
  };
  const marks = () => {
    const some = found.some(({ data }) => data.rises.length);
    body.replaceChildren(
      h("p", { class: "pb-sub pb-lead" }, t(some ? "exportMark" : "exportNothing")),
      ...found.flatMap(({ plant, data }, i) => [
        h("div", { class: "pb-grouphead" }, h("h3", {}, `${t("exportPlant", { number: i + 1 })}: ${plant.name}`)),
        ...data.rises.map((rise) => row(plant, rise)),
        !data.rises.length && h("p", { class: "pb-sub" }, t(data.moisture.length ? "exportNoRise" : "findNoData")),
      ]).filter(Boolean),
      info(t("exportMissing")),
    );
    save.hidden = false;
  };
  async function collect() {
    const note = h("p", { class: "pb-sub pb-lead", role: "status" });
    next.hidden = true;
    body.replaceChildren(h("div", { class: "pb-spin", "aria-hidden": "true" }), note);
    dialog.content.scrollTop = 0;
    found = [];
    const list = plants.filter((plant) => chosen.has(plant));
    try {
      // Nacheinander: ein Jahr Messwerte je Pflanze soll die Datenbank nicht auf einmal belasten
      for (const [i, plant] of list.entries()) {
        note.textContent = t("findBusy", { name: plant.name, number: i + 1, count: list.length });
        const data = await ctx.call("export", { plant_id: plant.id });
        if (!open) return;
        found.push({ plant, data });
      }
    } catch (err) {
      return void body.replaceChildren(info(ctx.errorText(err), "alert", true));
    }
    marks();
  }

  body.append(
    h("p", { class: "pb-sub pb-lead" }, t("exportText")),
    ...plants.map((plant) => line(badge("leaf"), plant.name, plant.species?.latin || "", toggle(plant.name, true, (on) => { if (on) chosen.add(plant); else chosen.delete(plant); picked(); }))),
    info(t("exportPrivate")),
  );
}
