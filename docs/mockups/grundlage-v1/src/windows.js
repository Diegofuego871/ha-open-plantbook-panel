// Fenster: Einstellungen, Hinzufügen, Detail, Mitteilungen im ganzen Haus, Dashboard-Karte
const face = (dialog, p, where) => { dialog.paintLook({ color: p.show.color, symbol: "leaf", where }); dialog.el.querySelector(".pb-sym").replaceChildren(image(p)); dialog.heading.textContent = p.name || "Neue Pflanze"; };
const ask = () => confirm(root, t, { title: "Änderungen verwerfen?", text: "Was du geändert hast, geht verloren.", ok: "Verwerfen" });

function openPlant(id, tab = "look") {
  const live = state.plants.find((x) => x.id === id);
  const p = structuredClone(live);
  const before = JSON.stringify(p);
  const pane = h("div", { class: "pb-pane" });
  const top = h("div", { class: "pb-top pb-top2" });
  const spot = h("div");
  const paint = () => { spot.replaceChildren(tile(p, p.show, { preview: true })); face(dialog, p, `Einstellungen · ${p.area}`); if (!top.hidden) top.replaceChildren(pushPreview(p)); };
  const panes = {
    look: () => {
      const id2 = slot((redraw) => h("div", {}, h("div", { class: "pb-idcard" }, photoButton(p, () => { redraw(); paint(); }), h("div", { class: "pb-tx" }, h("b", {}, p.pid ? species(p.pid).common : "Keine Art gewählt"), h("span", { class: "pb-sub pb-latin" }, p.pid ? species(p.pid).latin : ""), h("div", { class: "pb-actions" }, button(p.pid ? "Art ändern" : "Art suchen", { iconName: "search", "data-key": "species", onclick: () => openSpecies({ current: p.pid, onPick: (s) => { takeSpecies(p, s); redraw(); paint(); } }) }), button("Bild ändern", { iconName: "camera", "data-key": "picture", onclick: () => openImage(p, () => { redraw(); paint(); }) })))),
        h("div", { class: "pb-duo" }, field("Name", input("Name", p.name, (v) => { p.name = v; paint(); }, { maxlength: 60 })), field("Bereich", area(p.area, (v) => { p.area = v; paint(); })))));
      return withPreview([id2, displayPart(p, p.show, paint)], spot);
    },
    sensors: () => sensorsPart(p, { changed: paint }),
    push: () => pushBlocks(p, paint),
    remind: () => remindBlocks(p, paint),
  };
  const show = (now) => { top.hidden = now !== "push"; pane.replaceChildren(...[panes[now]()].flat()); paint(); if (dialog) dialog.content.scrollTop = 0; };
  const bar = h("div", {}, h("div", { class: "pb-tabs" }, tabs([["look", "palette", "Anzeige"], ["sensors", "device", "Sensoren"], ["push", "bell", "Mitteilungen"], ["remind", "repeat", "Erinnerungen"]].map(([i, iconName, label]) => ({ id: i, iconName, label })), tab, show)), top);
  const dialog = openDialog(root, t, {
    title: p.name, bar, body: pane, look: { color: p.show.color, symbol: "leaf", where: "" },
    tools: [],
    footer: [button("Entfernen", { iconName: "trash", extra: "pb-left", onclick: async () => { if (await confirm(root, t, { title: `"${live.name}" entfernen?`, text: "Einstellungen, Protokoll und eigenes Bild werden gelöscht. Die Sensoren bleiben.", ok: "Entfernen" })) { state.plants = state.plants.filter((x) => x.id !== id); dialog.close(); app.draw(); toast(root, "Entfernt"); } } }), button("Abbrechen", { iconName: "close", onclick: () => dialog.ask() }),
      button("Speichern", { iconName: "check", primary: true, "data-key": "save", onclick: () => { Object.assign(live, p, { name: p.name.trim() || live.name }); dialog.close(); app.draw(); toast(root, "Gespeichert"); } })],
    canClose: async () => JSON.stringify(p) === before || ask(),
  });
  show(tab);
  return dialog;
}

function openAdd() {
  const p = { id: `p${Date.now()}`, name: "", area: AREAS[0], pid: null, pic: { from: "none", url: plantPic("pilea", "green", "white") }, sensors: {}, battery: [], limits: {}, watered: Date.now(), tasks: [], own: {}, show: structuredClone(SHOW), log: [] };
  const single = state.variant.add === "b";
  let at = 0;
  const pane = h("div", { class: "pb-pane" });
  const spot = h("div");
  const paint = () => { spot.replaceChildren(tile(p, p.show, { preview: true })); if (dialog) face(dialog, p, "Pflanze hinzufügen"); };
  const steps = [
    ["Pflanze", () => slot((redraw) => [
      h("div", { class: "pb-idcard" }, photoButton(p, () => { redraw(); paint(); }), h("div", { class: "pb-tx" }, h("b", {}, p.pid ? species(p.pid).common : "Welche Pflanze ist es?"), h("span", { class: `pb-sub${p.pid ? " pb-latin" : ""}` }, p.pid ? species(p.pid).latin : "Mit der Art kommen Bild, Grenzwerte und Pflegetipps von OpenPlantbook. Es geht auch ohne."), h("div", { class: "pb-actions" }, button(p.pid ? "Andere Art" : "Art suchen", { iconName: "search", primary: !p.pid, "data-key": "species", onclick: () => openSpecies({ current: p.pid, onPick: (s) => { takeSpecies(p, s, true); redraw(); paint(); } }) }), button("Eigenes Bild", { iconName: "camera", onclick: () => openImage(p, () => { redraw(); paint(); }) })))),
      h("div", { class: "pb-duo" }, field("Name", input("Name", p.name, (v) => { p.name = v; paint(); }, { placeholder: "z. B. Monstera am Fenster", maxlength: 60, "data-key": "name" })), field("Bereich", area(p.area, (v) => { p.area = v; paint(); })))])],
    ["Sensoren", () => [h("p", { class: "pb-sub pb-lead" }, "Alles freiwillig. Ohne Sensoren erinnert ein Zeitplan ans Giessen."), sensorsPart(p, { withLimits: false, changed: paint })]],
    ["Grenzwerte", () => { const list = readings(p); return list.length ? [h("p", { class: "pb-sub pb-lead" }, p.pid ? `Vorschlag von OpenPlantbook für ${species(p.pid).latin}. Der Strich zeigt den Messwert jetzt.` : "Ohne Art gelten allgemeine Werte. Der Strich zeigt den Messwert jetzt."), list.map((r) => h("div", { class: "pb-sens" }, h("div", { class: "pb-senstop" }, badge(METRICS[r.k].icon, METRICS[r.k].color), h("div", { class: "pb-tx" }, h("b", {}, `${METRICS[r.k].name} in ${METRICS[r.k].unit}`)), h("span", { class: `pb-now pb-${r.is}` }, readValue(r.s))), limits(p, r.k, paint)))] : info("Keine Sensoren gewählt, darum gibt es hier nichts zu prüfen."); }],
    ["Mitteilungen", () => { if (!Object.keys(p.sensors).length && !p.tasks.length) p.tasks = [task("water", 7, Date.now())]; return [h("p", { class: "pb-sub pb-lead" }, "Es gelten die Standardwerte des Hauses. Passt das, bist du fertig."), inherit(p, "recipients", "Empfänger", (v) => [v.list.map(targetName).join(", ")], (v, set) => recipientsEdit(v, set), paint), inherit(p, "rules", "Wann melden", (v) => rulesText(p, v), (v, set) => rulesEdit(p, v, set), paint), tasksPart(p, paint)]; }],
  ];
  const stepper2 = h("div", { class: "pb-steps", role: "group", "aria-label": "Schritte" });
  const finish = () => { if (!p.name.trim()) { toast(root, "Bitte einen Namen eingeben", true); if (!single) go(0); return pane.querySelector('[data-key="name"]')?.focus(); } p.log.push(["sprout", "Hinzugefügt", Date.now()]); if (!Object.keys(p.sensors).length && !p.tasks.length) p.tasks = [task("water", 7, Date.now())]; state.plants.push(p); dialog.close(); app.draw(); toast(root, `"${p.name}" hinzugefügt`); };
  const go = (n) => {
    at = n;
    stepper2.replaceChildren(...steps.map(([name], i) => h("button", { type: "button", class: i < at ? "pb-past" : "", "aria-current": i === at ? "step" : undefined, onclick: () => go(i) }, name)));
    const body = [steps[at][1]()].flat();
    pane.replaceChildren(at === 0 || at === 2 ? withSide(body) : h("div", {}, body));
    footer.replaceChildren(...[at > 0 && iconButton("back", "Zurück", () => go(at - 1), { extra: "pb-backbtn" }), at < 3 && at > 0 && button("Jetzt fertig", { onclick: finish }), at < 3 ? button("Weiter", { primary: true, iconName: "next", "data-key": "next", onclick: () => { if (!p.name.trim()) { toast(root, "Bitte einen Namen eingeben oder eine Art wählen", true); return pane.querySelector('[data-key="name"]')?.focus(); } go(at + 1); } }) : button("Hinzufügen", { primary: true, iconName: "check", "data-key": "finish", onclick: finish })].filter(Boolean));
    paint();
    if (dialog) dialog.content.scrollTop = 0;
  };
  const withSide = (body) => h("div", { class: "pb-two" }, h("div", {}, body), h("div", { class: "pb-stick" }, h("div", { class: "pb-ch" }, "So sieht die Karte aus"), spot));
  let dialog;
  let before = JSON.stringify(p);
  dialog = openDialog(root, t, { title: "Neue Pflanze", bar: single ? "" : h("div", { class: "pb-tabs" }, stepper2), body: pane, look: { color: p.show.color, symbol: "leaf", where: "" }, footer: [h("span")], canClose: async () => JSON.stringify(p) === before || ask() });
  const footer = dialog.el.querySelector("footer");
  if (single) { pane.replaceChildren(withSide(steps.map(([name, make]) => h("div", {}, h("div", { class: "pb-grouphead" }, h("h3", { style: "font-size:19px" }, name)), make())))); footer.replaceChildren(button("Abbrechen", { onclick: () => dialog.ask() }), button("Hinzufügen", { primary: true, iconName: "check", "data-key": "finish", onclick: finish })); paint(); } else go(0);
  before = JSON.stringify(p);
  dialog.go = go;
  return dialog;
}

/* ---------- Detail ---------- */
// Erfundener Verlauf: trocknet aus und springt beim Giessen
function series(r, hours) {
  const n = 120;
  const v = r.value ?? (r.min + r.max) / 2;
  const span = r.max - r.min;
  return Array.from({ length: n }, (_, i) => {
    const back = ((n - 1 - i) / (n - 1)) * hours;
    let y;
    if (r.k === "moisture") { const cycle = 9 * 24; const age = 9 * 24 - 6; const since = (((age - back) % cycle) + cycle) % cycle; y = r.max * 0.93 - (since / cycle) * (r.max * 0.93 - Math.max(4, v)); y += Math.sin(i * 1.7) * 0.6; if (r.is !== "low") y = v + (back / 24) * 1.7 - (back > 5 * 24 ? (back > 5 * 24 ? 22 : 0) : 0) + Math.sin(i) * 0.5; if (r.is !== "low" && back > 5 * 24) y = v + ((back - 5 * 24) / 24) * 1.4 + 2; if (r.is !== "low" && back > 14 * 24) y = v + ((back - 14 * 24) / 24) * 1.4 + 1; }
    else if (r.k === "illuminance") y = Math.max(0, Math.sin(((back - 9) / 24) * 2 * Math.PI)) * v * 1.6;
    else y = v + Math.sin((back / 24) * 2 * Math.PI) * span * 0.05 + Math.sin(i * 0.31) * span * 0.03;
    if (i === n - 1 && r.value !== null) y = r.value;
    return { at: Date.now() - back * HOUR, y: Math.max(0, r.k === "illuminance" || r.k === "conductivity" ? Math.round(y / 10) * 10 : Math.round(y * 10) / 10) };
  });
}
function chart(r, hours) {
  const data = series(r, hours);
  const wrap = h("div", { class: "pb-chartbox" });
  const tip = h("div", { class: "pb-tip", hidden: true });
  const box = h("div");
  wrap.append(box, tip);
  const draw = () => {
    const W = wrap.clientWidth;
    if (!W) return;
    const [H, L, B, R] = [260, 46, 26, 6];
    const lo = Math.min(r.min, ...data.map((d) => d.y));
    const hi = Math.max(r.max, ...data.map((d) => d.y));
    const pad = (hi - lo) * 0.1;
    const [a, b] = [Math.max(0, lo - pad), hi + pad];
    const x = (at) => L + ((at - data[0].at) / (data.at(-1).at - data[0].at)) * (W - L - R);
    const y = (v) => 8 + (1 - (v - a) / (b - a)) * (H - B - 8);
    const ticks = W < 480 ? 3 : 6;
    const fmt = (ts) => new Intl.DateTimeFormat("de-CH", hours > 24 ? { day: "numeric", month: "short" } : { hour: "2-digit", minute: "2-digit" }).format(ts);
    box.innerHTML = `<svg height="${H}" role="img" aria-label="Verlauf ${METRICS[r.k].name}"><rect x="${L}" y="${y(r.max)}" width="${W - L - R}" height="${y(r.min) - y(r.max)}" fill="var(--pb-good)" opacity=".12"/>${[r.min, r.max].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--pb-line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`).join("")}${Array.from({ length: ticks }, (_, i) => { const ts = data[0].at + ((i + 0.5) / ticks) * (data.at(-1).at - data[0].at); return `<text x="${x(ts)}" y="${H - 4}" text-anchor="middle">${fmt(ts)}</text>`; }).join("")}<path d="M${data.map((d) => `${x(d.at).toFixed(1)} ${y(d.y).toFixed(1)}`).join("L")}" fill="none" stroke="var(--c)" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(data.at(-1).at)}" cy="${y(data.at(-1).y)}" r="5" fill="var(--c)" stroke="var(--pb-card)" stroke-width="2"/><g id="cross" hidden></g></svg>`; // nur eigene Zahlen
    const move = (e) => { const q = (e.clientX - wrap.getBoundingClientRect().left - L) / (W - L - R); const d = data[Math.max(0, Math.min(data.length - 1, Math.round(q * (data.length - 1))))]; tip.hidden = false; tip.textContent = `${new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d.at)}: ${num(d.y)} ${METRICS[r.k].unit}`; tip.style.left = `${Math.min(W - 90, Math.max(90, x(d.at)))}px`; box.querySelector("#cross").innerHTML = `<line x1="${x(d.at)}" x2="${x(d.at)}" y1="8" y2="${H - B}" stroke="var(--pb-muted)"/><circle cx="${x(d.at)}" cy="${y(d.y)}" r="5" fill="var(--c)" stroke="var(--pb-card)" stroke-width="2"/>`; };
    box.firstChild.onpointermove = move;
    box.firstChild.onpointerdown = move;
    box.firstChild.onpointerleave = () => { tip.hidden = true; box.querySelector("#cross").innerHTML = ""; };
  };
  let width = 0;
  new ResizeObserver(() => { if (wrap.clientWidth !== width) { width = wrap.clientWidth; draw(); } }).observe(wrap);
  return wrap;
}
function openDetail(id, tab = "now") {
  const p = state.plants.find((x) => x.id === id);
  const pane = h("div", { class: "pb-pane" });
  let metric = p.sensors.moisture ? "moisture" : readings(p)[0]?.k;
  let hours = 14 * 24;
  const panes = {
    now: () => slot((redraw) => { const st = status(p); return h("div", { class: `pb-hero2 pb-tile2 pb-s-${st.tone}`, style: st.tone === "ok" ? "--state:var(--pb-good)" : "" }, h("div", { class: "pb-lefty" }, image(p), h("div", { class: "pb-verdict" }, icon(st.id === "ok" ? "check" : st.act === "water" || st.tone === "wet" ? "water" : st.id === "lost" ? "offline" : "alert", 22), h("span", {}, st.text)), h("span", { class: "pb-sub" }, `Gegossen ${ago(p.watered)}`),
      h("div", { class: "pb-actions" }, button("Gegossen", { iconName: "can", primary: st.act === "water", onclick: () => { app.done(p, "water"); redraw(); } }), button("Gedüngt", { iconName: "feed", onclick: () => { app.done(p, "feed"); redraw(); } }))),
      h("div", {}, h("div", { class: "pb-reads" }, readings(p).map((r) => h("div", { class: "pb-read" }, icon(METRICS[r.k].icon, 22), h("div", {}, h("b", {}, METRICS[r.k].name), h("span", { class: "pb-sub", style: "display:block" }, `${r.s.device.name} · ${flag(r)} (${num(r.min)}–${num(r.max)})`)), h("span", { class: `pb-now pb-${r.is}` }, readValue(r.s)), bar(r))),
        p.battery.map((b) => h("div", { class: "pb-read" }, icon(batteryIcon(sensor(b).value ?? 0), 22), h("div", {}, h("b", {}, "Akku"), h("span", { class: "pb-sub", style: "display:block" }, nameOf(sensor(b)))), h("span", { class: `pb-now${sensor(b).value !== null && sensor(b).value <= effective(p, "rules").battery.below ? " pb-low" : ""}` }, readValue(sensor(b)))))),
        p.tasks.length > 0 && h("div", { class: "pb-grouphead" }, h("h3", {}, "Aufgaben")), p.tasks.map((x) => line(badge(TASKS[x.kind][1], TASKS[x.kind][2]), x.name || TASKS[x.kind][0], `${ahead(dueAt(x))}, alle ${x.every} Tage`, button("Erledigt", { iconName: "check", onclick: () => { app.done(p, x.kind, x); redraw(); } }))))); }),
    chart: () => { const list = readings(p); if (!list.length) return info("Ohne Sensor gibt es keinen Verlauf."); return slot((redraw) => [chips({ label: "Messwert", value: metric, items: list.map((r) => ({ id: r.k, label: METRICS[r.k].name, iconName: METRICS[r.k].icon })), onChange: (v) => { metric = v; redraw(); } }), h("div", { style: "height:10px" }), tabs([[24, "24 Std."], [7 * 24, "7 Tage"], [14 * 24, "14 Tage"], [30 * 24, "30 Tage"]].map(([i, label]) => ({ id: i, label })), hours, (v) => { hours = v; redraw(); }), chart(list.find((r) => r.k === metric), hours), h("p", { class: "pb-sub pb-lead" }, "Grüne Fläche: guter Bereich dieser Pflanze. Werte aus dem Verlauf von Home Assistant.")]); },
    log: () => h("div", {}, [...p.log].reverse().concat([["can", "Gegossen, erkannt an der Bodenfeuchte (12 auf 48 %)", p.watered], ["bell", "Mitteilung an Haushalt: Braucht Wasser", p.watered - 5 * HOUR], ["alert", "Bodenfeuchte unter 20 %", p.watered - 7 * HOUR], ["feed", "Gedüngt, bestätigt von Sam", Date.now() - 12 * DAY - p.watered % DAY]]).sort((a, b) => b[2] - a[2]).map(([i, text, ts]) => h("div", { class: "pb-ev" }, icon(i), h("span", { class: "pb-tx" }, text), h("time", {}, ago(ts))))),
    care: () => p.pid ? [h("div", { class: "pb-care" }, icon("can"), h("div", {}, h("b", {}, "Giessen"), h("div", {}, species(p.pid).water))), h("div", { class: "pb-care" }, icon("sun"), h("div", {}, h("b", {}, "Licht"), h("div", {}, species(p.pid).light))), h("p", { class: "pb-sub pb-lead" }, "Aus OpenPlantbook, von der Community gepflegt. Keine Gewähr.")] : info("Mit einer Art aus OpenPlantbook stehen hier Pflegetipps."),
  };
  const show = (now) => { pane.replaceChildren(...[panes[now]()].flat()); if (dialog) dialog.content.scrollTop = 0; };
  const dialog = openDialog(root, t, { title: p.name, look: { color: p.show.color, symbol: "leaf", where: "" }, tools: iconButton("cog", "Einstellungen", () => { dialog.close(); openPlant(id); }), bar: h("div", { class: "pb-tabs" }, tabs([["now", "leaf", "Übersicht"], ["chart", "chart", "Verlauf"], ["log", "history", "Protokoll"], ["care", "info", "Pflege"]].map(([i, iconName, label]) => ({ id: i, iconName, label })), tab, show)), body: pane, onClose: () => app.draw() });
  face(dialog, p, [p.pid && species(p.pid).latin, p.area].filter(Boolean).join(" · "));
  show(tab);
  return dialog;
}

/* ---------- Mitteilungen im ganzen Haus ---------- */
function openHub(tab = "people") {
  const d = state.defaults;
  const pane = h("div", { class: "pb-pane" });
  const block = (title, text, ...body) => h("div", { class: "pb-blockcard" }, h("div", { class: "pb-bh" }, h("h3", {}, title), text && h("span", { class: "pb-sub" }, text)), ...body);
  const own = (key) => state.plants.filter((p) => key in p.own).map((p) => p.name);
  const differs = (key) => own(key).length > 0 && h("p", { class: "pb-sub pb-lead" }, `Eigene Werte haben: ${own(key).join(", ")}`);
  const panes = {
    people: () => slot((redraw) => {
      const list = state.variant.groups === "b"
        ? h("div", { style: "overflow-x:auto" }, h("table", { class: "pb-matrix" }, h("thead", {}, h("tr", {}, h("th", {}, "Gruppe"), PHONES.map((x) => h("th", {}, x.name)), h("th"))), h("tbody", {}, state.groups.map((g) => h("tr", {}, h("td", {}, g.name), PHONES.map((x) => h("td", {}, h("button", { type: "button", role: "checkbox", class: "pb-tick", "aria-label": `${g.name}: ${x.name}`, "aria-checked": String(g.phones.includes(x.id)), onclick: () => { g.phones = g.phones.includes(x.id) ? g.phones.filter((y) => y !== x.id) : [...g.phones, x.id]; redraw(); } }))), h("td", {}, iconButton("pen", `${g.name} ändern`, () => openGroup(g, redraw, (x) => { state.groups = state.groups.filter((y) => y !== x); redraw(); }))))))))
        : state.groups.map((g) => { const n = state.plants.filter((p) => effective(p, "recipients").list.includes(`group:${g.id}`)).length; return h("button", { type: "button", class: "pb-group2", "data-group": g.id, onclick: () => openGroup(g, redraw, (x) => { state.groups = state.groups.filter((y) => y !== x); redraw(); }) }, badge("group"), h("div", { class: "pb-tx" }, h("b", {}, g.name), h("span", { class: "pb-sub" }, `${g.phones.map(phoneName).join(", ")} · ${n === 1 ? "1 Pflanze" : `${n} Pflanzen`}`)), icon("next")); });
      return [h("div", { class: "pb-grouphead" }, h("h3", {}, "Eigene Gruppen", h("span", {}, "Einmal anlegen, bei jeder Pflanze wählen")), button("Neue Gruppe", { iconName: "plus", primary: true, "data-key": "newgroup", onclick: () => openGroup(null, redraw) })), list, !state.groups.length && info("Noch keine Gruppe."),
        h("div", { class: "pb-grouphead" }, h("h3", {}, "Telefone", h("span", {}, "Geräte mit der Home Assistant App"))), PHONES.map((x) => line(badge("phone"), x.name, `Gehört ${x.who}`, button("Test", { iconName: "play", onclick: () => toast(root, `Test an ${x.name} gesendet`) }))),
        h("div", { class: "pb-grouphead" }, h("h3", {}, "Notify-Gruppen aus Home Assistant", h("span", {}, "Nutzbar, aber ohne Knöpfe"))), HAGROUPS.map((x) => line(badge("bell", "#64748b"), x.name, x.id, h("span", { class: "pb-origin" }, "Ohne Knöpfe"))), info("Home Assistant gibt nicht preis, welche Telefone in einer Notify-Gruppe sind. Darum lässt sich nicht prüfen, wer auf einen Knopf drückt. Für Knöpfe eine eigene Gruppe anlegen.")];
    }),
    basis: () => [h("p", { class: "pb-sub pb-lead" }, "Gilt für jede Pflanze, die nichts Eigenes eingestellt hat."), block("Empfänger", "", recipientsEdit(d.recipients, () => {}), differs("recipients")), block("Wann melden", "", rulesEdit(null, d.rules, () => {}), differs("rules")), block("Solange das Problem besteht", "", repeatEdit(d.repeat, () => {}), differs("repeat")), block("Text und Bild", "", textEdit(state.plants[0], d.text, () => {}), differs("text"))],
    times: () => slot((redraw) => { const x = state.times; const clock = (value, on, label) => h("input", { type: "time", class: "pb-input", "aria-label": label, value, required: true, onchange: (e) => { if (e.target.value) on(e.target.value); } });
      return [h("p", { class: "pb-sub pb-lead" }, "Gilt für das ganze Haus, damit mehrere Pflanzen zusammen gemeldet werden können."),
        block("Bevorzugte Uhrzeiten", "Meldungen warten bis dahin", h("div", { class: "pb-actions" }, x.at.map((v, i) => h("span", { class: "pb-times" }, clock(v, (n) => { x.at[i] = n; }, `Uhrzeit ${i + 1}`), iconButton("trash", "Uhrzeit entfernen", () => { x.at.splice(i, 1); redraw(); }))), button("Uhrzeit", { iconName: "plus", onclick: () => { x.at.push("12:00"); redraw(); } })), !x.at.length && h("p", { class: "pb-sub" }, "Ohne Uhrzeit wird sofort gemeldet."), line(badge("temp", "#dc2626"), "Kälte und Hitze sofort melden", "Wartet nicht auf die Uhrzeit, aber auf das Ende der Ruhezeit", toggle("Temperatur sofort", x.urgent, (v) => { x.urgent = v; }))),
        block("Ruhezeit", "Danach kommt alles einmal gesammelt", h("div", { class: "pb-times" }, clock(x.quiet[0], (n) => { x.quiet[0] = n; }, "Von"), h("span", {}, "–"), clock(x.quiet[1], (n) => { x.quiet[1] = n; }, "Bis"))),
        block("Sammelmeldung", "", line(badge("list"), "Mehrere Pflanzen zusammenfassen", "Ab zwei fälligen Pflanzen kommt eine Meldung statt vieler", toggle("Zusammenfassen", x.bundle, (v) => { x.bundle = v; redraw(); })), x.bundle && h("div", { class: "pb-note" }, h("div", { class: "pb-tx" }, h("span", { class: "pb-app" }, icon("leaf", 14), "Home Assistant · 09:00"), h("b", {}, "3 Pflanzen brauchen dich"), h("span", {}, "Monstera: 14 % statt 20–60 %\nKorbmarante: 24 % statt 25–65 %\nOrchidee: zu nass, 52 %"), h("div", { class: "pb-acts2" }, h("span", {}, "Alle erledigt"), h("span", {}, "Später erinnern"))))),
        block("Später erinnern", "Nach dem Knopf in der Meldung", stepper(t, { label: "Später erinnern nach", value: x.snooze, min: 1, max: 48, unit: "Std.", onChange: (n) => { x.snooze = n; } }))]; }),
  };
  const show = (now) => { pane.replaceChildren(...[panes[now]()].flat()); if (dialog) dialog.content.scrollTop = 0; };
  const dialog = openDialog(root, t, { title: "Mitteilungen", bar: h("div", { class: "pb-tabs" }, tabs([["people", "group", "Empfänger"], ["basis", "bell", "Standardwerte"], ["times", "clock", "Zeiten"]].map(([i, iconName, label]) => ({ id: i, iconName, label })), tab, show)), body: pane, footer: [button("Fertig", { primary: true, iconName: "check", onclick: () => dialog.close() })], onClose: () => app.draw() });
  show(tab);
  return dialog;
}

/* ---------- Dashboard-Karte ---------- */
function openCard(card) {
  const own = { ...card, show: card.show && structuredClone(card.show) };
  const spot = h("div");
  const plantOf = () => state.plants.find((x) => x.id === own.plant) || state.plants[0];
  const paint = () => spot.replaceChildren(tile(plantOf(), own.show || plantOf().show, { preview: true }));
  const body = slot((redraw) => [field("Pflanze", (() => { const el = h("select", { class: "pb-select pb-wide", "aria-label": "Pflanze", onchange: (e) => { own.plant = e.target.value; redraw(); paint(); } }, state.plants.map((x) => h("option", { value: x.id }, `${x.name} (${x.area})`))); el.value = own.plant; return el; })()),
    section("Anzeige", chips({ label: "Anzeige", value: own.show ? "own" : "panel", items: [{ id: "panel", label: "Wie im Panel" }, { id: "own", label: "Nur für diese Karte" }], onChange: (v) => { own.show = v === "own" ? structuredClone(plantOf().show) : null; redraw(); paint(); } })), own.show && displayPart(plantOf(), own.show, paint)]);
  const dialog = openDialog(root, t, { title: "Karte bearbeiten", body: withPreview(body, spot), footer: [button("Abbrechen", { onclick: () => dialog.close() }), button("Speichern", { primary: true, iconName: "check", onclick: () => { Object.assign(card, own); dialog.close(); app.draw(); } })] });
  paint();
  return dialog;
}
