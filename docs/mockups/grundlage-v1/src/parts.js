// Bausteine der Fenster: Bild, Art, Sensoren, Grenzwerte, Anzeige, Mitteilungen, Erinnerungen. Alle arbeiten auf einem Entwurf p
const info = (text, iconName = "info", amber) => h("div", { class: `pb-info2${amber ? " pb-amber" : ""}` }, icon(iconName, 20), h("div", {}, text));
const line = (left, title, text, ...right) => h("div", { class: "pb-line" }, left, h("div", { class: "pb-tx" }, h("b", {}, title), text && h("span", { class: "pb-sub" }, text)), ...right);
const slot = (make) => { const el = h("div"); const draw = () => el.replaceChildren(...[make(draw)].flat(9).filter(Boolean)); draw(); return Object.assign(el, { redraw: draw }); };
const area = (value, onChange) => { const el = h("select", { class: "pb-select pb-wide", "aria-label": "Bereich", onchange: (e) => onChange(e.target.value) }, AREAS.map((a) => h("option", { value: a }, a))); el.value = value; return el; };
const input = (label, value, onInput, props = {}) => h("input", { class: "pb-input", "aria-label": label, value, autocomplete: "off", oninput: (e) => onInput(e.target.value), ...props });
const origin = (own, a = "Standard", b = "Eigener Wert") => h("span", { class: `pb-origin${own ? " pb-own" : ""}` }, icon(own ? "pen" : "check", 14), own ? b : a);

/* ---------- Art ---------- */
const noAccount = () => info(h("span", {}, "OpenPlantbook ist nicht verbunden. Die Zugangsdaten gibst du im Dialog von Home Assistant ein, nie hier. Ohne Konto trägst du Grenzwerte und Bild selbst ein. ", h("b", {}, "Einstellungen > Geräte & Dienste > Open Plantbook Panel")), "offline", true);
function openSpecies({ current, onPick }) {
  let query = "";
  let timer;
  const list = h("div");
  const card = (s) => h("button", { type: "button", "aria-pressed": String(s.pid === current), onclick: () => detail(s) }, h("img", { class: "pb-pic", src: s.pic(), alt: "" }), h("b", {}, s.common), h("span", { class: "pb-sub pb-latin" }, s.latin));
  const cards = (items) => h("div", { class: "pb-cards" }, items.map(card));
  const search = () => {
    clearTimeout(timer);
    const words = query.toLowerCase().trim();
    if (state.opb === "none") return list.replaceChildren(noAccount());
    if (words.length < 3) return list.replaceChildren(h("p", { class: "pb-count" }, words ? "Ab drei Buchstaben wird gesucht" : "Bereits geladen, ohne neue Abfrage"), cards([species("monstera deliciosa"), species("calathea orbifolia"), species("ficus lyrata"), species("sansevieria trifasciata")]));
    if (state.opb === "limit") return list.replaceChildren(info("Das Tageskontingent von OpenPlantbook ist aufgebraucht. Suchen ist wieder möglich ab 18:40. Bereits geladene Arten und eigene Grenzwerte gehen weiterhin.", "clock", true), h("p", { class: "pb-count" }, "Bereits geladen"), cards(SPECIES.slice(0, 4).filter((s) => `${s.latin} ${s.common}`.toLowerCase().includes(words))));
    list.replaceChildren(h("div", { class: "pb-spin", role: "status", "aria-label": "Suche läuft" }));
    timer = setTimeout(() => {
      const hits = SPECIES.filter((s) => words.split(/\s+/).every((w) => `${s.latin} ${s.common}`.toLowerCase().includes(w)));
      list.replaceChildren(h("p", { class: "pb-count" }, hits.length === 1 ? "1 Art" : `${hits.length} Arten`), hits.length ? cards(hits) : info("Nichts gefunden. Der lateinische Name trifft am besten. Du kannst die Pflanze auch ohne Art anlegen."));
    }, state.shot ? 0 : 450);
  };
  const start = () => {
    dialog.heading.textContent = "Art suchen";
    dialog.content.replaceChildren(h("label", { class: "pb-search" }, icon("search", 18), h("input", { type: "search", placeholder: "Name oder lateinischer Name, z. B. monstera", "aria-label": "Art suchen", value: query, oninput: (e) => { query = e.target.value; search(); } })), list);
    search();
  };
  const detail = (s) => {
    dialog.heading.textContent = s.common;
    dialog.content.replaceChildren(h("div", { class: "pb-art" }, h("img", { class: "pb-pic", src: s.pic(), alt: "" }), h("div", {},
      h("h3", {}, s.common), h("span", { class: "pb-sub pb-latin" }, s.latin),
      h("div", { class: "pb-spec" }, Object.entries(s.limits).map(([k, [min, max]]) => h("div", {}, icon(METRICS[k].icon), h("span", {}, METRICS[k].name), h("b", {}, `${num(min)}–${num(max)} ${METRICS[k].unit}`)))),
      h("div", { class: "pb-care" }, icon("can"), h("span", {}, s.water)), h("div", { class: "pb-care" }, icon("sun"), h("span", {}, s.light)),
      h("div", { class: "pb-actions" }, button("Zurück zur Suche", { iconName: "back", onclick: start }), button("Übernehmen", { iconName: "check", primary: true, "data-key": "take", onclick: () => { onPick(s); dialog.close(); } })))));
    dialog.content.scrollTop = 0;
  };
  const dialog = openDialog(root, t, { title: "Art suchen", body: h("div") });
  start();
  dialog.find = (q) => { dialog.content.querySelector("input").value = query = q; search(); };
  return dialog;
}

/* ---------- Bild ---------- */
function openImage(p, onDone) {
  let pic = structuredClone(p.pic);
  let tab = pic.from === "opb" || !p.pid ? (p.pid ? "opb" : "own") : pic.from;
  const pane = h("div");
  const crop = () => {
    pic.pos ||= [50, 50];
    const img = h("img", { class: "pb-pic", src: pic.url, alt: "", draggable: "false" });
    const put = () => { img.style.objectPosition = `${pic.pos[0]}% ${pic.pos[1]}%`; };
    const box = h("div", { class: "pb-crop", onpointerdown: (e) => { const [x, y, a] = [e.clientX, e.clientY, [...pic.pos]]; box.setPointerCapture(e.pointerId); box.onpointermove = (m) => { pic.pos = [a[0] - (m.clientX - x) / 2.5, a[1] - (m.clientY - y) / 2.5].map((v) => Math.min(100, Math.max(0, v))); put(); }; }, onpointerup: () => { box.onpointermove = null; } }, img);
    put();
    return h("div", {}, box, h("p", { class: "pb-sub", style: "text-align:center" }, "Zum Verschieben des Ausschnitts ziehen"));
  };
  const read = (file) => { if (!file?.type.startsWith("image/")) return toast(root, "Das ist kein Bild", true); const r = new FileReader(); r.onload = () => { pic = { from: "own", url: r.result, pos: [50, 50] }; draw(); }; r.readAsDataURL(file); };
  const panes = {
    opb: () => {
      const s = species(p.pid);
      const more = SPECIES.filter((x) => x.pid !== p.pid && x.pid.split(" ")[0] === p.pid.split(" ")[0]);
      return [h("div", { class: "pb-cards" }, [s, ...more].map((x) => h("button", { type: "button", "aria-pressed": String(pic.url === x.pic()), onclick: () => { pic = { from: "opb", url: x.pic() }; draw(); } }, h("img", { class: "pb-pic", src: x.pic(), alt: "" }), h("b", {}, x.common), h("span", { class: "pb-sub pb-latin" }, x.latin)))),
        h("p", { class: "pb-sub pb-lead" }, "Quelle und Lizenz des Bildes: hier steht, was OpenPlantbook dazu liefert."),
        h("div", { class: "pb-actions" }, button("Bild einer anderen Art", { iconName: "search", onclick: () => openSpecies({ onPick: (x) => { pic = { from: "opb", url: x.pic() }; draw(); } }) }))];
    },
    own: () => {
      const pick = (extra) => h("input", { type: "file", accept: "image/*", hidden: true, onchange: (e) => read(e.target.files[0]), ...extra });
      const [file, cam] = [pick(), pick({ capture: "environment" })];
      const drop = h("div", { class: "pb-drop", ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); read(e.dataTransfer.files[0]); } }, icon("image", 40), h("b", {}, "Eigenes Foto"), h("span", { class: "pb-sub" }, "Vom Telefon aufnehmen, aus der Galerie wählen oder hierher ziehen"),
        h("div", { class: "pb-actions" }, button("Foto wählen", { iconName: "upload", primary: true, onclick: () => file.click() }), button("Aufnehmen", { iconName: "camera", onclick: () => cam.click() })), file, cam);
      return [pic.from === "own" && crop(), drop, info("Das Foto wird verkleinert und auf deinem Home Assistant gespeichert. Aufnahmeort und andere Zusatzdaten werden entfernt.")];
    },
    url: () => [h("p", { class: "pb-sub pb-lead" }, "Adresse eines Bildes im Internet oder in Home Assistant, z. B. https://…, /local/… oder aus der Mediathek."), input("Adresse des Bildes", pic.from === "url" ? pic.url : "", (v) => { if (/^(https?:\/\/|\/local\/|\/media\/)/.test(v)) pic = { from: "url", url: v }; }, { placeholder: "https://" })],
  };
  const bar = h("div", { class: "pb-tabs" }, tabs([p.pid && { id: "opb", iconName: "leaf", label: "OpenPlantbook" }, { id: "own", iconName: "camera", label: "Eigenes Foto" }, { id: "url", iconName: "link", label: "Adresse" }].filter(Boolean), tab, (id) => { tab = id; draw(); }));
  const draw = () => pane.replaceChildren(...panes[tab]().filter(Boolean));
  draw();
  const dialog = openDialog(root, t, { title: "Bild wählen", bar, body: pane, footer: [button("Abbrechen", { onclick: () => dialog.close() }), button("Übernehmen", { iconName: "check", primary: true, onclick: () => { p.pic = pic; dialog.close(); onDone(); } })] });
  return dialog;
}
const photoButton = (p, onDone) => h("button", { type: "button", class: "pb-photo", "aria-label": "Bild ändern", "data-key": "photo", onclick: () => openImage(p, onDone) }, image(p), h("span", {}, icon("camera", 18)));
function takeSpecies(p, s, all) {
  const old = p.pid && species(p.pid);
  if (p.pic.from === "opb" || !old) p.pic = { from: "opb", url: s.pic() };
  if (!p.name || (old && p.name === old.common)) p.name = s.common;
  p.pid = s.pid;
  // Eigene Grenzwerte bleiben, ausser jemand will es anders
  for (const [k, v] of Object.entries(s.limits)) if (all || !p.limits[k] || !old || String(p.limits[k]) === String(old.limits[k])) p.limits[k] = [...v];
}

/* ---------- Sensoren ---------- */
const nameOf = (s) => (s ? s.device.name : "Kein Sensor");
const seenText = (s) => (s.value === null ? "seit 31 Std. keine Meldung" : "vor 6 Min.");
const readValue = (s) => (s.value === null ? "–" : `${num(s.value)} ${s.kind === "battery" ? "%" : METRICS[s.kind].unit}`);
function openSensor(p, k, onDone) {
  let query = "";
  let all = false;
  let room = "";
  const list = h("div");
  const pick = (id) => { if (id) p.sensors[k] = id; else delete p.sensors[k]; if (id && !p.limits[k]) p.limits[k] = [...METRICS[k].def]; dialog.close(); onDone(); };
  const row = (s) => h("button", { type: "button", class: "pb-rowbtn", role: "radio", "aria-checked": String(p.sensors[k] === s.id), "data-id": s.id, onclick: () => pick(s.id) }, badge(s.kind === "battery" ? "battery" : METRICS[s.kind].icon, METRICS[s.kind]?.color), h("div", { class: "pb-tx" }, h("b", {}, s.device.name), h("span", { class: "pb-sub" }, `${s.kind === k ? "" : `${METRICS[s.kind]?.name || "Akku"} · `}${s.device.area} · ${seenText(s)}`)), h("span", { class: `pb-now${s.value === null ? " pb-lost" : ""}` }, readValue(s)));
  const draw = () => {
    const fit = SENSORS.filter((s) => (all || s.kind === k || (METRICS[k].unit === "°C" && s.kind.includes("temperature"))) && `${s.device.name} ${s.device.area}`.toLowerCase().includes(query.toLowerCase()) && (!room || s.device.area === room));
    const near = fit.filter((s) => s.device.area === p.area);
    const rest = fit.filter((s) => s.device.area !== p.area);
    list.replaceChildren(h("button", { type: "button", class: "pb-rowbtn", role: "radio", "aria-checked": String(!p.sensors[k]), onclick: () => pick(null) }, badge("close", "#64748b"), h("div", { class: "pb-tx" }, h("b", {}, "Kein Sensor"), h("span", { class: "pb-sub" }, "Dieser Messwert wird nicht überwacht"))),
      ...(near.length ? [h("p", { class: "pb-count" }, `Im gleichen Bereich: ${p.area}`), ...near.map(row)] : []), ...(rest.length ? [h("p", { class: "pb-count" }, near.length ? "Andere Bereiche" : "Alle Bereiche"), ...rest.map(row)] : []),
      !all && h("div", { class: "pb-actions" }, button("Sensor fehlt? Alle anzeigen", { iconName: "help", onclick: () => { all = true; draw(); } })) || "");
  };
  const rooms = [...new Set(SENSORS.filter((s) => s.kind === k).map((s) => s.device.area))];
  const dialog = openDialog(root, t, { title: METRICS[k].name, body: h("div", {}, h("label", { class: "pb-search" }, icon("search", 18), h("input", { type: "search", placeholder: "Gerät oder Bereich suchen", "aria-label": "Sensor suchen", oninput: (e) => { query = e.target.value; draw(); } })), h("div", { class: "pb-groups" }, chips({ label: "Bereich", value: "", items: [{ id: "", label: "Alle" }, ...rooms.map((r) => ({ id: r, label: r }))], onChange: (v) => { room = v; draw(); } })), list) });
  draw();
  return dialog;
}
function openDevice(p, where, onDone) {
  const wanted = M.filter((k) => METRICS[k].where === where);
  const items = DEVICES.map((d) => ({ d, fits: wanted.filter((k) => k in d.v && (where === "room" || !k.startsWith("temp"))) })).filter((x) => x.fits.length).sort((a, b) => (b.d.area === p.area) - (a.d.area === p.area) || b.fits.length - a.fits.length);
  const dialog = openDialog(root, t, { title: where === "soil" ? "Gerät für die Erde" : "Gerät für das Raumklima", body: h("div", {}, h("p", { class: "pb-sub pb-lead" }, "Übernimmt alle passenden Messwerte dieses Geräts. Jeden einzelnen kannst du danach ändern."), items.map(({ d, fits }) => h("button", { type: "button", class: "pb-rowbtn", "data-id": d.id, onclick: () => {
    for (const k of fits) { p.sensors[k] = `${d.id}.${k}`; p.limits[k] ||= [...METRICS[k].def]; }
    if ("battery" in d.v && !p.battery.includes(`${d.id}.battery`)) p.battery = [...p.battery, `${d.id}.battery`];
    dialog.close(); onDone();
  } }, badge("device"), h("div", { class: "pb-tx" }, h("b", {}, d.name), h("span", { class: "pb-sub" }, `${d.area} · ${fits.map((k) => METRICS[k].name).join(", ")}`)), icon("next")))) });
  return dialog;
}
function limits(p, k, changed) {
  const book = p.pid && species(p.pid)?.limits[k];
  const f = k === "illuminance" ? { to: (v) => Math.log10(Math.max(1, v)) * 200, back: (x) => { const v = 10 ** (x / 200); const s = v > 10000 ? 1000 : v > 1000 ? 100 : 10; return Math.round(v / s) * s; }, max: 1000, min: 0 } : { to: (v) => v, back: Number, min: METRICS[k].lo, max: METRICS[k].hi };
  const at = (v) => ((f.to(v) - f.min) / (f.max - f.min)) * 100;
  const own = () => !book || String(book) !== String(p.limits[k]);
  const cap = h("div", { class: "pb-limitcap" });
  const zone = h("i");
  const value = sensor(p.sensors[k])?.value;
  const mark = value !== null && value !== undefined && h("b", { style: `left:${at(value)}%`, title: "Messwert jetzt" });
  const step = METRICS[k].step;
  const sliders = [0, 1].map((i) => h("input", { type: "range", min: f.min, max: f.max, step: k === "illuminance" ? 1 : step, value: f.to(p.limits[k][i]), "aria-label": `${METRICS[k].name} ${i ? "höchstens" : "mindestens"}`, oninput: (e) => set(i, f.back(e.target.value)) }));
  const fields = [0, 1].map((i) => h("input", { type: "number", step, "aria-label": `${METRICS[k].name} ${i ? "höchstens" : "mindestens"} in ${METRICS[k].unit}`, onchange: (e) => set(i, Number(e.target.value)) }));
  const set = (i, v) => { const now = [...p.limits[k]]; now[i] = i ? Math.max(now[0] + step, Math.min(METRICS[k].hi, v)) : Math.min(now[1] - step, Math.max(METRICS[k].lo, v)); p.limits[k] = now; paint(); changed?.(); };
  const paint = () => {
    p.limits[k].forEach((v, i) => { sliders[i].value = f.to(v); fields[i].value = v; });
    zone.style.left = `${at(p.limits[k][0])}%`;
    zone.style.width = `${at(p.limits[k][1]) - at(p.limits[k][0])}%`;
    cap.replaceChildren(...[origin(own(), "OpenPlantbook", book ? "Eigener Wert" : "Eigener Wert"), own() && book && h("button", { type: "button", class: "pb-link", onclick: () => { p.limits[k] = [...book]; paint(); changed?.(); } }, `Zurück auf ${num(book[0])}–${num(book[1])}`)].filter(Boolean));
  };
  paint();
  return h("div", {}, h("div", { class: "pb-limits" }, fields[0], h("div", { class: "pb-dual" }, h("span", { class: "pb-bar" }, zone, mark), sliders), fields[1]), cap);
}
const GROUPS = [["soil", "Erde", "Steckt im Topf"], ["room", "Raumklima", "Darf von einem anderen Gerät kommen, z. B. vom Raumfühler"]];
function sensorsPart(p, { withLimits = true, changed } = {}) {
  const split = withLimits && state.variant.sensors === "b";
  return slot((redraw) => {
    const done = () => { redraw(); changed?.(); };
    const card = (k) => {
      const r = reading(p, k);
      const choose = h("button", { type: "button", class: "pb-choice", "data-key": `sensor:${k}`, onclick: () => openSensor(p, k, done) }, badge(METRICS[k].icon, METRICS[k].color), h("span", { class: "pb-tx" }, h("b", {}, METRICS[k].name), h("span", { class: "pb-sub" }, r ? `${nameOf(r.s)} · ${r.s.device.area}` : "Sensor wählen")), r && h("span", { class: `pb-now pb-${r.is}` }, readValue(r.s)), icon("next"));
      return h("div", { class: `pb-sens${r ? "" : " pb-none"}` }, h("div", { class: "pb-senstop" }, choose), r && withLimits && !split && limits(p, k, changed));
    };
    const battery = h("div", { class: "pb-sens" }, h("div", { class: "pb-senstop" }, h("button", { type: "button", class: "pb-choice", "data-key": "battery", onclick: () => openBattery(p, done) }, badge(batteryOf(p) ? batteryIcon(batteryOf(p).value) : "battery", "#16a34a"), h("span", { class: "pb-tx" }, h("b", {}, "Akku"), h("span", { class: "pb-sub" }, p.battery.length ? p.battery.map((id) => `${nameOf(sensor(id))} ${readValue(sensor(id))}`).join(", ") : "Akku wählen")), icon("next"))));
    return [...GROUPS.map(([where, title, text]) => [h("div", { class: "pb-grouphead" }, h("h3", {}, title, h("span", {}, text)), button("Aus Gerät übernehmen", { iconName: "device", "data-key": `device:${where}`, onclick: () => openDevice(p, where, done) })), M.filter((k) => METRICS[k].where === where).sort((a, b) => !!p.sensors[b] - !!p.sensors[a]).map(card)]),
      h("div", { class: "pb-grouphead" }, h("h3", {}, "Akku", h("span", {}, "Auch mehrere: der schwächste zählt. Ob und wie er auf der Karte steht, wählst du unter \"Anzeige\"."))), battery,
      split && [h("div", { class: "pb-grouphead" }, h("h3", {}, "Grenzwerte")), readings(p).map((r) => h("div", { class: "pb-sens" }, h("b", {}, `${METRICS[r.k].name} in ${METRICS[r.k].unit}`), limits(p, r.k, changed)))]];
  });
}
function openBattery(p, onDone) {
  const near = new Set([...Object.values(p.sensors).map((id) => id.split(".")[0])]);
  const all = SENSORS.filter((s) => s.kind === "battery").sort((a, b) => near.has(b.device.id) - near.has(a.device.id));
  let chosen = [...p.battery];
  const row = (s) => h("button", { type: "button", class: "pb-rowbtn", "aria-pressed": String(chosen.includes(s.id)), "data-id": s.id, onclick: (e) => { chosen = chosen.includes(s.id) ? chosen.filter((x) => x !== s.id) : [...chosen, s.id]; e.currentTarget.setAttribute("aria-pressed", String(chosen.includes(s.id))); } }, badge(batteryIcon(s.value ?? 0), "#16a34a"), h("div", { class: "pb-tx" }, h("b", {}, s.device.name), h("span", { class: "pb-sub" }, `${s.device.area} · ${seenText(s)}`)), h("span", { class: "pb-now" }, readValue(s)));
  const mine = all.filter((s) => near.has(s.device.id));
  const dialog = openDialog(root, t, { title: "Akku wählen", body: h("div", {}, mine.length > 0 && [h("p", { class: "pb-count" }, "Von den gewählten Sensoren"), mine.map(row)], h("p", { class: "pb-count" }, "Weitere"), all.filter((s) => !near.has(s.device.id)).map(row)),
    footer: [button("Abbrechen", { onclick: () => dialog.close() }), button("Übernehmen", { iconName: "check", primary: true, onclick: () => { p.battery = chosen; dialog.close(); onDone(); } })] });
  return dialog;
}

/* ---------- Anzeige: was auf der Karte steht ---------- */
const FACTS = { watered: ["Zuletzt gegossen", "can"], due: ["Nächste Aufgabe", "calendar"] };
function displayPart(p, show, paint) {
  let sort;
  const row = (id) => {
    const [name, ic] = METRICS[id] ? [METRICS[id].name, METRICS[id].icon] : FACTS[id] || [];
    const r = METRICS[id] && reading(p, id);
    const missing = METRICS[id] && !r;
    const el = h("div", { class: `pb-detail${show.hide.includes(id) || missing ? " pb-off" : ""}`, "data-id": id }, h("button", { type: "button", class: "pb-grip", "aria-label": `${name} verschieben`, onpointerdown: (e) => (sort ??= sorter(el.closest(".pb-db"), store)).grab(e, el), onkeydown: (e) => (sort ??= sorter(el.closest(".pb-db"), store)).key(e, el) }, icon("drag", 22)), icon(ic), h("div", { class: "pb-tx" }, h("b", {}, name), h("span", { class: "pb-sub" }, missing ? "Kein Sensor gewählt" : r ? readValue(r.s) : id === "watered" ? ago(p.watered) : "Giessen, Düngen und weitere")),
      !missing && toggle(name, !show.hide.includes(id), (on) => { show.hide = on ? show.hide.filter((x) => x !== id) : [...show.hide, id]; el.classList.toggle("pb-off", !on); paint(); }, { "data-key": `show:${id}` }));
    return el;
  };
  const list = h("div", { class: "pb-details" }, show.order.map(row));
  const store = () => { show.order = [...list.children].map((el) => el.dataset.id); paint(); };
  const choice = (title, key, items, text) => h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, title), text && h("p", { class: "pb-sub pb-why" }, text), chips({ label: title, value: show[key], items, onChange: (v) => { show[key] = v; paint(); } }));
  const sw = (key, title, text, iconName) => line(badge(iconName), title, text, toggle(title, show[key], (v) => { show[key] = v; paint(); }, { "data-key": key }));
  const extras = slot((redraw) => [...show.extra.map((id) => { const o = OTHER.find((x) => x.id === id) || { name: `${nameOf(sensor(id))}: ${METRICS[sensor(id)?.kind]?.name || "Akku"}`, value: readValue(sensor(id)), icon: METRICS[sensor(id)?.kind]?.icon || "battery" }; return line(badge(o.icon), o.name, o.value, iconButton("trash", `${o.name} entfernen`, () => { show.extra = show.extra.filter((x) => x !== id); redraw(); paint(); })); }),
    h("div", { class: "pb-actions" }, button("Wert hinzufügen", { iconName: "plus", "data-key": "extra", onclick: () => {
      const items = [...OTHER.map((o) => ({ id: o.id, name: o.name, iconName: o.icon, group: "other" })), ...SENSORS.map((s) => ({ id: s.id, name: `${s.device.name}: ${METRICS[s.kind]?.name || "Akku"}`, iconName: METRICS[s.kind]?.icon || "battery", group: "sensor" }))];
      const d = openDialog(root, t, { title: "Wert hinzufügen", body: picker(t, { label: "Wert", multi: true, items, value: show.extra, groups: [{ id: "sensor", label: "Sensoren" }, { id: "other", label: "Andere" }], onChange: (v) => { show.extra = v; } }), footer: [button("Fertig", { primary: true, iconName: "check", onclick: () => d.close() })], onClose: () => { redraw(); paint(); } });
    } }))]);
  const colors = [...new Set(["#3f8f4f", "#0d9488", "#2563eb", "#9333ea", "#db2777", "#d97706", "#64748b", show.color])];
  return [
    choice("Darstellung", "layout", [{ id: "full", label: "Ausführlich", iconName: "grid" }, { id: "compact", label: "Kompakt", iconName: "list" }]),
    h("div", { class: "pb-list" }, sw("image", "Bild", "Foto der Pflanze zeigen", "image"), sw("latin", "Lateinischer Name", p.pid ? species(p.pid).latin : "Keine Art gewählt", "leaf"), sw("units", "Einheiten", "% und °C hinter den Zahlen", "temp")),
    choice("Grosser Wert", "ring", [...readings(p).map((r) => ({ id: r.k, label: METRICS[r.k].name, iconName: METRICS[r.k].icon })), p.tasks.some((x) => x.kind === "water") && !p.sensors.moisture && { id: "moisture", label: "Tage bis zum Giessen", iconName: "calendar" }, { id: "none", label: "Keiner" }].filter(Boolean), "Steht gross auf der Karte und als Ring um das Bild."),
    h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, "Werte und Reihenfolge"), h("p", { class: "pb-sub pb-why" }, "Einschalten, was auf der Karte stehen soll. Am Griff ziehen ordnet."), list),
    choice("Werte pro Zeile", "bars", [{ id: 1, label: "Einer" }, { id: 2, label: "Zwei" }]),
    choice("Akku", "battery", [{ id: "low", label: "Nur wenn schwach" }, { id: "always", label: "Symbol und Prozent" }, { id: "icon", label: "Nur Symbol" }, { id: "never", label: "Nie" }], p.battery.length ? `Gewählt: ${p.battery.map((id) => nameOf(sensor(id))).join(", ")}` : "Noch kein Akku gewählt. Das geht unter \"Sensoren\"."),
    h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, "Zusätzliche Werte"), h("p", { class: "pb-sub pb-why" }, "Beliebige andere Entitäten, z. B. die Pflanzenlampe oder ein Fenster."), extras),
    choice("Knopf \"Gegossen\"", "water", [{ id: "due", label: "Wenn etwas fällig ist" }, { id: "always", label: "Immer" }, { id: "never", label: "Nie" }]),
    h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, "Farbe"), h("div", { class: "pb-chips", role: "radiogroup", "aria-label": "Farbe" }, colors.map((c, i) => h("button", { type: "button", role: "radio", class: "pb-swatch", style: `--s:${c}`, "aria-checked": String(c === show.color), "aria-label": `Farbe ${i + 1}`, onclick: (e) => { show.color = c; e.currentTarget.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b === e.currentTarget))); paint(); } })))),
  ];
}
// Vorschau: neben den Einstellungen, am Telefon darunter (Variante A) oder immer darunter (B)
const withPreview = (body, preview) => (state.variant.preview === "a" ? h("div", { class: "pb-two" }, h("div", {}, body), h("div", { class: "pb-stick" }, h("div", { class: "pb-ch" }, "Vorschau"), preview)) : h("div", {}, body, h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, "Vorschau"), h("div", { style: "max-width:360px" }, preview))));

/* ---------- Mitteilungen ---------- */
const phoneName = (id) => PHONES.find((x) => x.id === id)?.name || HAGROUPS.find((x) => x.id === id)?.name || id;
const group = (id) => state.groups.find((g) => `group:${g.id}` === id);
const targetName = (id) => (id.startsWith("group:") ? group(id)?.name || "Gelöschte Gruppe" : phoneName(id));
const membersOf = (list) => [...new Set(list.flatMap((id) => (group(id) ? group(id).phones : [id])))];
const KINDS = { plant: ["Pflanze", (p) => p.name], area: ["Bereich", (p) => p.area], value: ["Messwert", (p) => { const r = status(p).bad[0] || reading(p, "moisture"); return r && r.value !== null ? `${num(r.value)} ${METRICS[r.k].unit}` : "14 %"; }], target: ["Sollwert", (p) => { const r = status(p).bad[0] || reading(p, "moisture"); return r ? `${num(r.min)}–${num(r.max)} ${METRICS[r.k].unit}` : "20–60 %"; }], watered: ["Letzte Bewässerung", (p) => ago(p.watered)] };
const say = (p, text) => text.parts.map((x) => (typeof x === "string" ? x : KINDS[x.b][1](p))).join("");
function pushPreview(p, text = effective(p, "text")) {
  const plain = membersOf(effective(p, "recipients").list).some((id) => HAGROUPS.some((g) => g.id === id));
  return h("div", { class: "pb-note", role: "img", "aria-label": "Vorschau der Mitteilung" }, h("div", { class: "pb-tx" }, h("span", { class: "pb-app" }, icon("leaf", 14), "Home Assistant · jetzt"), h("b", {}, status(p).id === "problem" ? `${p.name}: ${status(p).text.replace(/ \+\d+$/, "")}` : `${p.name} braucht Wasser`), h("span", {}, say(p, text)), h("div", { class: "pb-acts2" }, h("span", {}, "Gegossen"), h("span", {}, "Später erinnern")), plain && h("span", { class: "pb-sub" }, "An Notify-Gruppen ohne Knöpfe")), text.image && h("img", { class: "pb-pic pb-shot", src: p.pic.url, alt: "" }));
}
function recipientsEdit(value, set, used) {
  return slot((redraw) => {
    const flip = (id) => { value.list = value.list.includes(id) ? value.list.filter((x) => x !== id) : [...value.list, id]; set(value); redraw(); };
    const row = (id, ic, name, text) => h("button", { type: "button", class: "pb-rowbtn", "aria-pressed": String(value.list.includes(id)), "data-id": id, onclick: () => flip(id) }, badge(ic), h("div", { class: "pb-tx" }, h("b", {}, name), h("span", { class: "pb-sub" }, text)), value.list.includes(id) && icon("check"));
    const twice = PHONES.filter((x) => value.list.includes(x.id) && value.list.some((id) => group(id)?.phones.includes(x.id)));
    return [h("p", { class: "pb-count" }, "Eigene Gruppen"), state.groups.map((g) => row(`group:${g.id}`, "group", g.name, g.phones.map(phoneName).join(", ") || "Noch leer")), h("div", { class: "pb-actions" }, button("Neue Gruppe", { iconName: "plus", "data-key": "newgroup", onclick: () => openGroup(null, (g) => { value.list = [...value.list, `group:${g.id}`]; set(value); redraw(); }) })),
      h("p", { class: "pb-count" }, "Telefone"), PHONES.map((x) => row(x.id, "phone", x.name, `Gehört ${x.who}`)),
      h("p", { class: "pb-count" }, "Notify-Gruppen aus Home Assistant"), HAGROUPS.map((x) => row(x.id, "bell", x.name, "Ohne Knöpfe: Home Assistant verrät nicht, wer dazugehört")),
      value.list.some((id) => id.startsWith("notify.group")) && info("Diese Gruppe bekommt Text und Bild, aber keine Knöpfe. Ist ein Telefon zusätzlich einzeln gewählt, ersetzt dort die Meldung mit Knöpfen die andere. Mit Knöpfen für alle: eigene Gruppe anlegen.", "alert", true),
      twice.length > 0 && info(`${twice.map((x) => x.name).join(", ")} ist auch in einer Gruppe. Es kommt trotzdem nur eine Meldung.`)];
  });
}
const DUR = (n) => (n === 0 ? "sofort" : n % 24 === 0 ? `nach ${n / 24 === 1 ? "1 Tag" : `${n / 24} Tagen`}` : `nach ${n} Std.`);
function rulesEdit(p, value, set) {
  const metrics = p ? readings(p).map((r) => r.k) : M;
  const word = (k, side) => (p ? `${side === "low" ? "Unter" : "Über"} ${num((p.limits[k] || METRICS[k].def)[side === "low" ? 0 : 1])} ${METRICS[k].unit}` : side === "low" ? "Unter Minimum" : "Über Maximum");
  const hours = (label, v, on, unit = "Std.") => stepper(t, { label, value: v, min: 1, max: 336, step: 6, unit, onChange: on });
  return h("div", {}, metrics.map((k) => { const r = (value[k] ||= { low: false, high: false, hours: 6 }); return h("div", { class: "pb-rule" }, icon(METRICS[k].icon), h("b", {}, METRICS[k].name), chips({ label: METRICS[k].name, multi: true, value: ["low", "high"].filter((s) => r[s]), items: [{ id: "low", label: word(k, "low") }, { id: "high", label: word(k, "high") }], onChange: (v) => { r.low = v.includes("low"); r.high = v.includes("high"); set(value); } }), hours(`${METRICS[k].name}: melden nach`, r.hours, (n) => { r.hours = n; set(value); })); }),
    h("div", { class: "pb-rule" }, icon("batteryalert"), h("b", {}, "Akku schwach"), chips({ label: "Akku schwach", multi: true, value: value.battery.on ? ["on"] : [], items: [{ id: "on", label: `Unter ${value.battery.below} %` }], onChange: (v) => { value.battery.on = v.length > 0; set(value); } }), hours("Akku unter", value.battery.below, (n) => { value.battery.below = Math.min(50, n); set(value); }, "%")),
    h("div", { class: "pb-rule" }, icon("offline"), h("b", {}, "Sensor fällt aus"), chips({ label: "Sensor fällt aus", multi: true, value: value.lost.on ? ["on"] : [], items: [{ id: "on", label: "Melden" }], onChange: (v) => { value.lost.on = v.length > 0; set(value); } }), hours("Ausfall melden nach", value.lost.hours, (n) => { value.lost.hours = n; set(value); })));
}
function rulesText(p, value) {
  const list = (p ? readings(p).map((r) => r.k) : M).filter((k) => value[k]?.low || value[k]?.high).map((k) => `${METRICS[k].name} ${[value[k].low && "unter Minimum", value[k].high && "über Maximum"].filter(Boolean).join(" oder ")}, ${DUR(value[k].hours)}`);
  return [...(list.length ? list : ["Keine Messwerte"]), [value.battery.on && `Akku unter ${value.battery.below} %`, value.lost.on && `Sensor ausgefallen ${DUR(value.lost.hours)}`].filter(Boolean).join(" · ")];
}
function textEdit(p, value, set) {
  const box = h("div", { class: "pb-said", contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": "Text der Mitteilung", oninput: () => read() });
  const token = (b) => h("span", { class: "pb-tok", contenteditable: "false", "data-b": b }, KINDS[b][0]);
  const read = () => { value.parts = [...box.childNodes].map((n) => (n.dataset?.b ? { b: n.dataset.b } : n.textContent)).filter((x) => x !== ""); set(value); };
  box.append(...value.parts.map((x) => (typeof x === "string" ? x : token(x.b))));
  let range;
  box.addEventListener("blur", () => { const s = root.getSelection?.() || document.getSelection(); if (s?.rangeCount && box.contains(s.getRangeAt(0).startContainer)) range = s.getRangeAt(0).cloneRange(); });
  return h("div", {}, box, h("div", { class: "pb-section" }, h("div", { class: "pb-ch" }, "Baustein einfügen"), h("div", { class: "pb-chips" }, Object.entries(KINDS).map(([b, [name]]) => h("button", { type: "button", class: "pb-chip", onclick: () => { const el = token(b); if (range && box.contains(range.startContainer)) { range.insertNode(el); range.setStartAfter(el); } else box.append(" ", el); read(); } }, icon("plus", 16), h("span", {}, name))))),
    line(badge("image"), "Bild der Pflanze mitschicken", "Das Telefon lädt es über deine Adresse von Home Assistant", toggle("Bild mitschicken", value.image, (v) => { value.image = v; set(value); })));
}
const repeatEdit = (value, set) => { const more = h("div", { class: "pb-pair", hidden: !value.on }, section("Alle", stepper(t, { label: "Alle", value: value.hours, min: 1, max: 336, step: 6, unit: "Std.", onChange: (n) => { value.hours = n; set(value); } })), section("Höchstens", stepper(t, { label: "Höchstens", value: value.times, min: 1, max: 30, unit: "×", onChange: (n) => { value.times = n; set(value); } }))); return h("div", {}, line(badge("repeat", "#d97706"), "Erneut erinnern", "Bis du giesst, \"Erledigt\" drückst oder der Wert wieder stimmt", toggle("Erneut erinnern", value.on, (v) => { value.on = v; more.hidden = !v; set(value); })), more); };
const repeatText = (v) => [v.on ? `Alle ${v.hours} Std., höchstens ${v.times} Mal` : "Nur eine Meldung"];

// Ein Block mit Herkunft. A: Standard lesen, "Anpassen" öffnet ihn. B: immer offen, jede Änderung wird zum eigenen Wert
function inherit(p, key, title, summary, editor, paint) {
  return slot((redraw) => {
    const own = key in p.own;
    const reset = button("Auf Standard", { iconName: "restore", extra: "pb-sm", "data-key": `reset:${key}`, onclick: () => { delete p.own[key]; redraw(); paint(); } });
    const open = state.variant.origin === "b" || own;
    const pill = h("span", {}, origin(own, "Standard", "Eigene Werte"));
    const set = (value) => { const first = !(key in p.own); p.own[key] = value; if (first) { pill.replaceChildren(origin(true, "", "Eigene Werte")); head.append(reset); } paint(); };
    const head = h("div", { class: "pb-bh" }, h("h3", {}, title), pill, own ? reset : !open && button("Anpassen", { iconName: "pen", extra: "pb-sm", "data-key": `own:${key}`, onclick: () => { p.own[key] = structuredClone(state.defaults[key]); redraw(); paint(); } }));
    return h("div", { class: "pb-blockcard" }, head, open ? editor(own ? p.own[key] : structuredClone(state.defaults[key]), set) : h("div", { class: "pb-summary" }, summary(state.defaults[key]).filter(Boolean).map((x) => h("p", {}, x))));
  });
}
const pushBlocks = (p, paint) => [
  inherit(p, "recipients", "Empfänger", (v) => [v.list.map(targetName).join(", ") || "Niemand"], (v, set) => recipientsEdit(v, set), paint),
  inherit(p, "rules", "Wann melden", (v) => rulesText(p, v), (v, set) => rulesEdit(p, v, set), paint),
  inherit(p, "text", "Text und Bild", (v) => [say(p, v), v.image ? "Mit Bild" : "Ohne Bild"], (v, set) => textEdit(p, v, set), paint),
];
function openGroup(g, onDone, onDelete) {
  const draft = g ? structuredClone(g) : { id: `g${Date.now()}`, name: "", phones: [] };
  const list = h("div", {}, PHONES.map((x) => h("button", { type: "button", class: "pb-rowbtn", "aria-pressed": String(draft.phones.includes(x.id)), "data-id": x.id, onclick: (e) => { draft.phones = draft.phones.includes(x.id) ? draft.phones.filter((y) => y !== x.id) : [...draft.phones, x.id]; e.currentTarget.setAttribute("aria-pressed", String(draft.phones.includes(x.id))); } }, badge("phone"), h("div", { class: "pb-tx" }, h("b", {}, x.name), h("span", { class: "pb-sub" }, `Gehört ${x.who}`)))));
  const used = g ? state.plants.filter((p) => effective(p, "recipients").list.includes(`group:${g.id}`)).map((p) => p.name) : [];
  const dialog = openDialog(root, t, { title: g ? "Gruppe ändern" : "Neue Gruppe", small: true, body: h("div", {}, field("Name", input("Name", draft.name, (v) => { draft.name = v; }, { placeholder: "z. B. Haushalt" })), h("p", { class: "pb-count" }, "Telefone"), list, g && h("p", { class: "pb-sub pb-lead" }, used.length ? `Verwendet von: ${used.join(", ")}` : "Noch von keiner Pflanze verwendet")),
    footer: [g && iconButton("trash", "Gruppe löschen", async () => { if (await confirm(root, t, { title: `"${g.name}" löschen?`, text: used.length ? `${used.length} Pflanzen melden danach nicht mehr an diese Gruppe.` : "Die Gruppe wird nirgends verwendet.", ok: "Löschen" })) { dialog.close(); onDelete(g); } }, { danger: true, extra: "pb-left" }), button("Speichern", { primary: true, iconName: "check", onclick: () => { if (!draft.name.trim()) return toast(root, "Bitte einen Namen eingeben", true); if (!draft.phones.length) return toast(root, "Bitte mindestens ein Telefon wählen", true); if (g) Object.assign(g, draft); else state.groups.push(draft); dialog.close(); onDone(draft); } })].filter(Boolean) });
  return dialog;
}

/* ---------- Erinnerungen ---------- */
function tasksPart(p, paint) {
  return slot((redraw) => {
    const done = () => { redraw(); paint(); };
    return h("div", { class: "pb-blockcard" }, h("div", { class: "pb-bh" }, h("h3", {}, "Nach Zeitplan"), h("span", { class: "pb-sub" }, "Auch ohne Sensor")),
      p.tasks.map((x) => h("div", { class: "pb-line pb-wrap" }, badge(TASKS[x.kind][1], TASKS[x.kind][2]), h("div", { class: "pb-tx" }, x.kind === "own" ? input("Name der Aufgabe", x.name || "", (v) => { x.name = v; }, { placeholder: "z. B. Blätter abwischen" }) : h("b", {}, TASKS[x.kind][0]), h("span", { class: "pb-sub" }, `Nächstes Mal ${ahead(dueAt(x))}, zuletzt ${ago(x.last)}`)), stepper(t, { label: `${TASKS[x.kind][0]}: alle`, value: x.every, min: 1, max: 1095, unit: x.every === 1 ? "Tag" : "Tage", step: 5, onChange: (n) => { if (n !== x.every) { x.every = n; setTimeout(done); } } }), iconButton("trash", "Aufgabe entfernen", () => { p.tasks = p.tasks.filter((y) => y !== x); done(); }))),
      !p.tasks.length && h("p", { class: "pb-sub pb-lead" }, "Noch keine Aufgabe"),
      p.sensors.moisture && p.tasks.some((x) => x.kind === "water") && info("Diese Pflanze hat einen Bodenfeuchte-Sensor. Der Zeitplan erinnert zusätzlich, die Frist beginnt bei jedem erkannten Giessen neu."),
      h("div", { class: "pb-actions" }, Object.entries(TASKS).filter(([k]) => k === "own" || !p.tasks.some((x) => x.kind === k)).map(([k, [name, ic]]) => h("button", { type: "button", class: "pb-chip", "data-key": `task:${k}`, onclick: () => { p.tasks = [...p.tasks, task(k, { water: 7, feed: 30, repot: 730, cut: 180, own: 14 }[k], Date.now())]; done(); } }, icon("plus", 16), icon(ic, 18), h("span", {}, name)))));
  });
}
const remindBlocks = (p, paint) => [inherit(p, "repeat", "Solange das Problem besteht", repeatText, repeatEdit, paint), tasksPart(p, paint)];
