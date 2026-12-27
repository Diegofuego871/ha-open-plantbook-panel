// Bausteine der Fenster: Art, Bild, Sensoren, Grenzwerte, Anzeige, Erinnerungen. Alle arbeiten auf einem Entwurf p; gespeichert wird erst im Fenster.
// p hat die Form von PLANT in settings.py, dazu area_id.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, iconButton, badge, toggle, chips, picker, stepper, field, tabs, openDialog, confirm, toast }, { METRICS, NAMES, TASKS, COLORS, newId, read, same }, { batteryIcon, extraOf }, { picture, place }, { sorter }] = await Promise.all(
  ["ui", "metrics", "tiles", "pictures", "order"].map((name) => import(`./${name}.js${V}`)));

export const info = (text, iconName = "info", amber = false) => h("div", { class: `pb-info2${amber ? " pb-amber" : ""}` }, icon(iconName), h("div", {}, text));
export const line = (left, title, text, ...right) => h("div", { class: "pb-line" }, left, h("div", { class: "pb-tx" }, h("b", {}, title), text && h("span", { class: "pb-sub" }, text)), ...right);
// Ein Bereich, der sich selbst neu zeichnet: make bekommt die Funktion dazu
export const slot = (make) => {
  const el = h("div");
  const draw = () => {
    const root = el.getRootNode();
    const key = el.contains(root.activeElement) ? root.activeElement.dataset.key : null;
    el.replaceChildren(...[make(draw)].flat(Infinity).filter(Boolean));
    if (key) [...el.querySelectorAll("[data-key]")].find((x) => x.dataset.key === key)?.focus({ preventScroll: true });
  };
  draw();
  return el;
};
export const input = (label, value, onInput, props = {}) => h("input", { class: "pb-input", "aria-label": label, value, autocomplete: "off", oninput: (e) => onInput(e.target.value), ...props });
export const origin = (own, text) => h("span", { class: `pb-origin${own ? " pb-own" : ""}` }, icon(own ? "pen" : "check", 14), text);
export const discard = (ctx) => confirm(ctx.root, ctx.t, { title: ctx.t("discardTitle"), text: ctx.t("discardText"), ok: ctx.t("discard") });

/* ---------- Kapitel: jedes mit eigenem Symbol (Wunsch des Nutzers) ---------- */
// Alle an einer Stelle: so sieht dasselbe Thema im Haus und bei der Pflanze gleich aus
const SIGNS = {
  groups: ["group", "#2563eb"], phones: ["phone", "#0d9488"], notify: ["horn", "#64748b"],
  recipients: ["people", "#2563eb"], rules: ["bell", "#d97706"], repeat: ["repeat", "#0d9488"], until: ["flag", "#0d9488"], text: ["message", "#7c3aed"], pieces: ["puzzle", "#7c3aed"],
  times: ["clock", "#0891b2"], people: ["people", "#2563eb"], snooze: ["snooze", "#7c3aed"], bundle: ["tray", "#0d9488"], quiet: ["moon", "#6366f1"],
  show: ["palette", "#db2777"], designs: ["cards", "#0891b2"], layout: ["grid", "#2563eb"], big: ["size", "#7c3aed"], ring: ["donut", "#0d9488"], values: ["list", "#d97706"], columns: ["columns", "#0891b2"],
  water: ["tap", "#2563eb"], extras: ["addlist", "#0d9488"], color: ["fill", "#db2777"], preview: ["eye", "#64748b"],
  translate: ["translate", "#7c3aed"], past: ["history", "#2563eb"], export: ["database", "#0d9488"], book: ["book", "#3f8f4f"],
  metrics: ["chart", "#2563eb"], sensors: ["device", "#7c3aed"],
  soil: ["sprout", "#b45309"], room: ["home", "#0891b2"], battery: ["battery", "#16a34a"], limits: ["tune", "#d97706"], schedule: ["calendar", "#7c3aed"],
};
const sign = (id) => badge(...SIGNS[id]);
// Kopf einer Karte: Symbol, Titel mit Herkunft oder Erklärung, rechts ein Knopf. Die Mitte bricht in sich um, nie unter das Symbol
export const chapter = (id, title, note, act) => h("div", { class: "pb-bh" }, id && sign(id), h("div", { class: "pb-bw" }, h("h3", {}, title), note), act);
export const block = (id, title, text, ...body) => h("div", { class: "pb-blockcard" }, chapter(id, title, text && h("span", { class: "pb-sub" }, text)), ...body);
// Kapitel ohne eigene Karte, und das kleine innerhalb einer Karte
export const grouphead = (id, title, text, act) => h("div", { class: "pb-grouphead" }, sign(id), h("h3", {}, title, text && h("span", {}, text)), act);
export const caption = (id, title) => h("div", { class: "pb-ch pb-cap" }, sign(id), title);
export const section = (id, title, text, ...body) => h("div", { class: "pb-section" }, caption(id, title), text && h("p", { class: "pb-sub pb-why" }, text), body);

export function areaSelect(ctx, value, onChange) {
  const areas = Object.values(ctx.hass().areas || {}).sort((a, b) => a.name.localeCompare(b.name));
  const el = h("select", { class: "pb-select pb-wide", "aria-label": ctx.t("area"), "data-key": "area", onchange: (e) => onChange(e.target.value || null) }, h("option", { value: "" }, ctx.t("noArea")), areas.map((a) => h("option", { value: a.area_id }, a.name)));
  el.value = value || "";
  return el;
}

/* ---------- Art ---------- */
// Neue Art übernehmen: Bild und Name nur, wenn sie noch von der alten Art stammen. Eigene Grenzwerte bleiben
export function takeSpecies(p, species) {
  const old = p.species;
  if (p.picture.from === "opb" || p.picture.from === "none") p.picture = species?.image ? { from: "opb", url: species.image, file: "", pos: [50, 50] } : { from: "none", url: "", file: "", pos: [50, 50] };
  const title = (s) => (s ? s.common || s.latin : "");
  if (species && (!p.name.trim() || p.name === title(old))) p.name = title(species).slice(0, 60);
  for (const [k, pair] of Object.entries(species?.limits || {})) {
    const before = old?.limits[k] || METRICS[k].def;
    if (!p.limits[k] || same(p.limits[k], before)) p.limits[k] = [...pair];
  }
  p.species = species;
}

export function openManual(ctx, p, onDone) {
  const { t } = ctx;
  // Eine Art von OpenPlantbook behält ihre Kennung nur, solange der lateinische Name stimmt
  let { common = "", latin = "" } = p.species || {};
  const dialog = openDialog(ctx.root, t, {
    title: t("speciesTitle"),
    body: h("div", {}, h("p", { class: "pb-sub" }, t("speciesText")), field(t("speciesCommon"), input(t("speciesCommon"), common, (v) => { common = v; }, { maxlength: 120, "data-key": "common" })), field(t("speciesLatin"), input(t("speciesLatin"), latin, (v) => { latin = v; }, { maxlength: 120, "data-key": "latin" }))),
    footer: [button(t("cancel"), { onclick: () => dialog.close() }), button(t("apply"), { primary: true, iconName: "check", "data-key": "apply", onclick: () => {
      [common, latin] = [common.trim(), latin.trim()];
      if (common && !latin) return void toast(ctx.root, t("needLatin"), true);
      if (!latin) takeSpecies(p, null);
      else if (p.species && p.species.latin === latin) p.species = { ...p.species, common };
      else takeSpecies(p, { pid: "", latin, common, image: "", image_source: "", image_license: "", limits: {}, care: {} });
      dialog.close();
      onDone();
    } })],
  });
  return dialog;
}

/* ---------- Bild ---------- */
// Fotos vom Telefon sind oft HEIC oder grösser als 15 MB, beides nimmt der Server nicht an. Das Gerät kann seine eigenen Fotos lesen:
// es schreibt sie verkleinert als JPEG, das geht auch unterwegs schneller. Kann es ein File nicht lesen, prüft der Server das Original.
const EDGE = 1600;
const ZOOM = 5; // wie in settings.py
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = h("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#fff"; // JPEG kennt nichts Durchsichtiges
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    return (await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9))) || file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// openSpecies kommt von aussen: species.js baut selbst auf diesen Bausteinen auf
export function openPicture(ctx, p, onDone, openSpecies) {
  const { t, root } = ctx;
  let now = structuredClone(p.picture);
  let tab = now.from === "url" ? "url" : now.from === "none" ? "own" : now.from;
  let typed = now.from === "url" ? now.url : "";
  const pane = h("div");
  const crop = () => {
    const el = picture(ctx, { ...p, picture: now });
    const img = el.firstChild;
    const limit = (v, low, high) => Math.min(high, Math.max(low, v));
    const fingers = new Map();
    let held = null; // was beim Ansetzen unter den Fingern lag
    // Wie weit das Bild in dieser Vergrösserung über den Rahmen hinausragt, in Pixeln je Achse
    const over = (zoom) => { const { clientWidth: w, clientHeight: hi } = box; const fit = Math.max(w / img.naturalWidth, hi / img.naturalHeight); return [img.naturalWidth * fit * zoom - w, img.naturalHeight * fit * zoom - hi]; };
    // Welche Stelle des Bildes (unvergrössert) an diesem Punkt des Rahmens liegt
    const under = (at) => { const zoom = now.zoom || 1; return over(zoom).map((room, i) => (at[i] + (now.pos[i] / 100) * room) / zoom); };
    // Vergrössern und so verschieben, dass diese Stelle an diesen Punkt kommt
    const put = (spot, at, wanted) => {
      const zoom = Math.round(limit(wanted, 1, ZOOM) * 100) / 100;
      now.pos = over(zoom).map((room, i) => (room < 1 ? now.pos[i] : Math.round(limit(((spot[i] * zoom - at[i]) / room) * 100, 0, 100) * 10) / 10));
      now.zoom = zoom;
      slider.value = zoom;
      place(img, now);
    };
    const middle = () => { const list = [...fingers.values()]; return [0, 1].map((i) => list.reduce((sum, at) => sum + at[i], 0) / list.length); };
    const apart = () => { const [a, b] = [...fingers.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
    const where = (e) => { const rect = box.getBoundingClientRect(); return [e.clientX - rect.left, e.clientY - rect.top]; };
    // Kommt ein Finger dazu oder geht einer weg, beginnt die Rechnung neu: sonst spränge das Bild
    const hold = () => { held = fingers.size && img.naturalWidth ? { spot: under(middle()), zoom: now.zoom || 1, apart: apart() } : null; };
    const end = (e) => { if (fingers.delete(e.pointerId)) hold(); };
    const box = h("div", {
      class: "pb-crop",
      onpointerdown: (e) => { if (fingers.size > 1 || e.button) return; fingers.set(e.pointerId, where(e)); box.setPointerCapture(e.pointerId); hold(); },
      onpointermove: (e) => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, where(e)); if (held) put(held.spot, middle(), held.apart ? (held.zoom * apart()) / held.apart : held.zoom); },
      onpointerup: end, onpointercancel: end, onlostpointercapture: end,
      // Mausrad und Touchpad; das Zusammenziehen auf dem Touchpad meldet der Browser als Rad mit ctrlKey
      onwheel: (e) => { e.preventDefault(); if (!img.naturalWidth) return; const at = where(e); put(under(at), at, (now.zoom || 1) * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002))); },
    }, el);
    const slider = h("input", { type: "range", min: 1, max: ZOOM, step: 0.05, value: now.zoom || 1, "aria-label": t("picZoom"), "data-key": "zoom", oninput: (e) => { if (!img.naturalWidth) return; const at = [box.clientWidth / 2, box.clientHeight / 2]; put(under(at), at, Number(e.target.value)); } });
    return h("div", {}, box, h("label", { class: "pb-zoom" }, icon("image", 16), slider, icon("image", 24)), h("p", { class: "pb-sub pb-mid" }, t("picDrag")));
  };
  let running = null; // das laufende Hochladen: ergibt true, wenn es gelang
  const upload = (file, el) => {
    if (!file || el.disabled) return;
    const mine = running = ctx.busy(el, () => send(file)).finally(() => { if (running === mine) running = null; });
  };
  const send = async (file) => {
    const body = await shrink(file);
    if (body.size > 15 * 1024 * 1024) throw { code: "too_large" };
    const answer = await ctx.hass().fetchWithAuth("/api/open_plantbook_panel/picture", { method: "POST", body });
    const said = await answer.json().catch(() => ({}));
    if (!answer.ok) throw { code: said.error || "unknown" };
    now = { from: "own", url: "", file: said.file, pos: [50, 50] };
    draw();
  };
  const panes = {
    opb: () => {
      const from = p.species;
      if (now?.from !== "opb") now = { from: "opb", url: from?.image || "", file: "", pos: [50, 50] };
      const own = now.url === from?.image;
      return [now.url && crop(), own && (from.image_source || from.image_license) && h("p", { class: "pb-sub pb-lead" }, [from.image_source, from.image_license].filter(Boolean).join(" · ")),
        h("div", { class: "pb-actions" }, !own && from?.image && button(t("picOwnSpecies"), { iconName: "restore", onclick: () => { now = null; draw(); } }), button(t("picOther"), { iconName: "search", "data-key": "other", onclick: () => openSpecies(ctx, p, null, (url) => { now = { from: "opb", url, file: "", pos: [50, 50] }; draw(); }) }))];
    },
    own: () => {
      const pick = (extra) => h("input", { type: "file", accept: "image/*", hidden: true, onchange: (e) => { const chosen = e.target.files[0]; e.target.value = ""; upload(chosen, choose); }, ...extra });
      const [file, camera] = [pick({ "data-key": "file" }), pick({ capture: "environment" })];
      const choose = button(t("picChoose"), { iconName: "upload", primary: true, onclick: () => file.click() });
      return [now.from === "own" && now.file && crop(),
        h("div", { class: "pb-drop", ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); upload(e.dataTransfer.files[0], choose); } }, icon("image", 40), h("span", { class: "pb-sub" }, t("picDrop")),
          h("div", { class: "pb-actions" }, choose, matchMedia("(pointer: coarse)").matches && button(t("picCamera"), { iconName: "camera", onclick: () => camera.click() })), file, camera), info(t("picPrivacy"))];
    },
    url: () => {
      const good = (v) => /^(https:\/\/|\/local\/|\/media\/)[^\s"'<>\\]+$/.test(v);
      const spot = h("div");
      const see = () => { if (good(typed)) { if (now.from !== "url" || now.url !== typed) now = { from: "url", url: typed, file: "", pos: [50, 50] }; spot.replaceChildren(crop()); } else spot.replaceChildren(typed ? info(t("picUrlBad"), "alert", true) : ""); };
      see();
      return [h("p", { class: "pb-sub pb-lead" }, t("picUrlText")), input(t("picUrl"), typed, (v) => { typed = v.trim(); }, { placeholder: "https://", inputmode: "url", maxlength: 1000, "data-key": "url", onchange: see }), spot];
    },
    none: () => { now = { from: "none", url: "", file: "", pos: [50, 50] }; return [h("p", { class: "pb-sub pb-lead" }, t("picNoneText")), h("div", { class: "pb-crop" }, picture(ctx, { ...p, picture: now }))]; },
  };
  const draw = () => pane.replaceChildren(...panes[tab]().filter(Boolean));
  const items = [{ id: "opb", iconName: "leaf", label: "OpenPlantbook" }, { id: "own", iconName: "camera", label: t("picOwn") }, { id: "url", iconName: "link", label: t("picUrl") }, { id: "none", iconName: "close", label: t("picNone") }];
  draw();
  const apply = button(t("apply"), { iconName: "check", primary: true, "data-key": "apply", onclick: () => ctx.busy(apply, async () => {
    if (tab === "own" && running) {
      // Das Foto ist noch unterwegs: darauf warten, sonst ginge es verloren
      dialog.lock(true);
      const ok = await running;
      dialog.lock(false);
      // Gescheitert: der Hinweis steht schon da. Oder inzwischen abgebrochen
      if (!ok || !dialog.el.isConnected) return;
    }
    // Der Reiter zählt: wer eine Adresse halb eintippt, soll nicht still das alte Bild behalten
    if (tab === "url" && (now.from !== "url" || now.url !== typed)) return void toast(root, t("picUrlBad"), true);
    if (now.from === "opb" && !now.url) now = { ...now, from: "none" };
    p.picture = now;
    dialog.close();
    onDone();
  }) });
  const dialog = openDialog(root, t, {
    title: t("pictureTitle"), bar: h("div", { class: "pb-tabs" }, tabs(items, tab, (id) => { tab = id; draw(); })), body: pane,
    footer: [button(t("cancel"), { onclick: () => dialog.close() }), apply],
  });
  return dialog;
}
export const photoButton = (ctx, p, onDone, openSpecies) => h("button", { type: "button", class: "pb-photo", "aria-label": ctx.t("pictureChange"), "data-key": "photo", onclick: () => openPicture(ctx, p, onDone, openSpecies) }, picture(ctx, p), h("span", {}, icon("camera", 18)));

/* ---------- Sensoren ---------- */
// choices: Antwort des Befehls "choices". Ein gelöschter Sensor steht nicht darin und bleibt trotzdem sichtbar
const known = (choices, id) => choices.sensors.find((s) => s.id === id) || { id, name: id, device: null, area: null, area_id: null, fits: [], gone: true };
const titleOf = (s) => s.device || s.name;
const placeOf = (s, extra) => [extra, s.device && s.name !== s.device && s.name, s.area].filter(Boolean).join(" · ");
const valueNow = (ctx, id, k) => { const value = read(ctx.hass(), id, k); return value === null ? "–" : k ? ctx.value(k, value) : `${ctx.number(value, 0)}\u00a0%`; };
const words = (query) => query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
const hit = (s, list) => list.every((word) => `${s.name} ${s.device || ""} ${s.area || ""} ${s.id}`.toLocaleLowerCase().includes(word));
const searchField = (label, on) => h("label", { class: "pb-search" }, icon("search", 18), h("input", { type: "search", placeholder: label, "aria-label": label, oninput: (e) => on(e.target.value) }));

function openSensor(ctx, choices, p, k, onDone) {
  const { t } = ctx;
  let [query, all, room] = ["", false, ""];
  const list = h("div", { role: "radiogroup", "aria-label": ctx.metric(k) });
  const pick = (id) => {
    if (id) p.sensors[k] = id; else delete p.sensors[k];
    if (id) p.limits[k] ||= [...(p.species?.limits[k] || METRICS[k].def)];
    dialog.close();
    onDone();
  };
  const row = (s) => h("button", { type: "button", class: "pb-rowbtn", role: "radio", "aria-checked": String(p.sensors[k] === s.id), "data-id": s.id, onclick: () => pick(s.id) }, badge(METRICS[k].icon, METRICS[k].color),
    h("div", { class: "pb-tx" }, h("b", {}, titleOf(s)), h("span", { class: "pb-sub" }, s.gone ? t("missing", { name: s.id }) : placeOf(s))), h("span", { class: "pb-now" }, valueNow(ctx, s.id, k)));
  const candidates = () => choices.sensors.filter((s) => all || s.fits.includes(k)).sort((a, b) => (b.fits[0] === k) - (a.fits[0] === k));
  const draw = () => {
    const found = candidates().filter((s) => hit(s, words(query)) && (!room || s.area_id === room));
    const near = p.area_id ? found.filter((s) => s.area_id === p.area_id) : [];
    const rest = found.filter((s) => !near.includes(s));
    const chosen = p.sensors[k] && known(choices, p.sensors[k]);
    list.replaceChildren(...[
      h("button", { type: "button", class: "pb-rowbtn", role: "radio", "aria-checked": String(!p.sensors[k]), "data-id": "", onclick: () => pick(null) }, badge("close", "#64748b"), h("div", { class: "pb-tx" }, h("b", {}, t("noSensor")), h("span", { class: "pb-sub" }, t("noSensorText")))),
      chosen && !found.includes(chosen) && !query && !room && row(chosen),
      near.length > 0 && [h("p", { class: "pb-count" }, t("sameArea", { name: near[0].area })), near.slice(0, 60).map(row)],
      rest.length > 0 && [h("p", { class: "pb-count" }, t(near.length ? "otherAreas" : "allAreas")), rest.slice(0, 60).map(row)],
      rest.length > 60 && h("p", { class: "pb-sub" }, t("moreHits", { count: rest.length - 60 })),
      !found.length && h("p", { class: "pb-sub pb-lead" }, t(query || room ? "noHits" : "noFit")),
      !all && h("div", { class: "pb-actions" }, button(t("sensorMissing"), { iconName: "help", "data-key": "all", onclick: () => { all = true; draw(); } })),
    ].flat(Infinity).filter(Boolean));
  };
  const rooms = [...new Map(candidates().filter((s) => s.area_id).map((s) => [s.area_id, s.area]))];
  const dialog = openDialog(ctx.root, t, { title: ctx.metric(k), body: h("div", {}, searchField(t("searchSensor"), (v) => { query = v; draw(); }),
    rooms.length > 1 && h("div", { class: "pb-groups" }, chips({ label: t("area"), value: "", items: [{ id: "", label: t("filterAll") }, ...rooms.map(([id, label]) => ({ id, label }))], onChange: (v) => { room = v; draw(); } })), list) });
  draw();
}

function openDevice(ctx, choices, p, where, onDone) {
  const { t } = ctx;
  const devices = new Map();
  for (const s of choices.sensors) if (s.device_id) devices.set(s.device_id, [...(devices.get(s.device_id) || []), s]);
  const items = [...devices.values()].map((sensors) => {
    // Nur was sicher passt: eine Temperatur ohne Hinweis auf die Erde kommt nie ungefragt zur Erde
    const fits = Object.fromEntries(NAMES.filter((k) => METRICS[k].where === where).map((k) => [k, sensors.find((s) => s.fits[0] === k)?.id]).filter(([, id]) => id));
    return { sensors, fits, first: sensors[0], battery: sensors.find((s) => s.fits[0] === "battery")?.id };
  }).filter((x) => Object.keys(x.fits).length).sort((a, b) => (b.first.area_id === p.area_id) - (a.first.area_id === p.area_id) || Object.keys(b.fits).length - Object.keys(a.fits).length);
  const list = h("div");
  const draw = (query = "") => {
    const found = items.filter((x) => hit(x.first, words(query)));
    list.replaceChildren(...found.slice(0, 60).map(({ first, fits, battery }) => h("button", { type: "button", class: "pb-rowbtn", "data-id": first.device_id, onclick: () => {
      for (const [k, id] of Object.entries(fits)) { p.sensors[k] = id; p.limits[k] ||= [...(p.species?.limits[k] || METRICS[k].def)]; }
      if (battery && !p.battery.includes(battery) && p.battery.length < 10) p.battery = [...p.battery, battery];
      dialog.close();
      onDone();
    } }, badge("device"), h("div", { class: "pb-tx" }, h("b", {}, titleOf(first)), h("span", { class: "pb-sub" }, [first.area, Object.keys(fits).map(ctx.metric).join(", ")].filter(Boolean).join(" · "))), icon("next"))));
    if (!found.length) list.replaceChildren(info(t(items.length ? "noHits" : "noDevice")));
  };
  const dialog = openDialog(ctx.root, t, { title: t(where === "soil" ? "deviceSoil" : "deviceRoom"), body: h("div", {}, h("p", { class: "pb-sub pb-lead" }, t("deviceText")), items.length > 8 && searchField(t("searchSensor"), draw), list) });
  draw();
}

function openBattery(ctx, choices, p, onDone) {
  const { t } = ctx;
  let chosen = [...p.battery];
  let query = "";
  const near = new Set(Object.values(p.sensors).map((id) => known(choices, id).device_id).filter(Boolean));
  const all = [...chosen.map((id) => known(choices, id)).filter((s) => s.gone), ...choices.sensors.filter((s) => s.fits[0] === "battery" || chosen.includes(s.id))];
  const list = h("div");
  const row = (s) => h("button", { type: "button", class: "pb-rowbtn", "aria-pressed": String(chosen.includes(s.id)), "data-id": s.id, onclick: (e) => {
    chosen = chosen.includes(s.id) ? chosen.filter((x) => x !== s.id) : [...chosen, s.id].slice(0, 10);
    e.currentTarget.setAttribute("aria-pressed", String(chosen.includes(s.id)));
  } }, badge(batteryIcon(read(ctx.hass(), s.id, null)), "#16a34a"), h("div", { class: "pb-tx" }, h("b", {}, titleOf(s)), h("span", { class: "pb-sub" }, s.gone ? t("missing", { name: s.id }) : placeOf(s))), h("span", { class: "pb-now" }, valueNow(ctx, s.id, null)));
  const draw = () => {
    const found = all.filter((s) => hit(s, words(query)));
    const [mine, rest] = [found.filter((s) => near.has(s.device_id)), found.filter((s) => !near.has(s.device_id))];
    list.replaceChildren(...[mine.length > 0 && [h("p", { class: "pb-count" }, t("fromChosen")), mine.map(row)], rest.length > 0 && [h("p", { class: "pb-count" }, t(mine.length ? "others" : "allAreas")), rest.slice(0, 60).map(row)],
      !found.length && h("p", { class: "pb-sub pb-lead" }, t(query ? "noHits" : "noFit"))].flat(Infinity).filter(Boolean));
  };
  const dialog = openDialog(ctx.root, t, {
    title: t("chooseBattery"), body: h("div", {}, all.length > 8 && searchField(t("searchSensor"), (v) => { query = v; draw(); }), list),
    footer: [button(t("cancel"), { onclick: () => dialog.close() }), button(t("apply"), { iconName: "check", primary: true, "data-key": "apply", onclick: () => { p.battery = chosen; dialog.close(); onDone(); } })],
  });
  draw();
}

// Zwei Regler auf einer Skala, dazu die Zahlen zum Tippen. Helligkeit logarithmisch
export function limits(ctx, p, k, changed) {
  const { t } = ctx;
  const { from, to, low, high, step, def } = METRICS[k];
  const light = k === "illuminance";
  const book = p.species?.limits[k];
  const base = book || def;
  const scale = light ? { max: 1000, put: (v) => Math.log10(Math.max(1, v)) * 200, get: (x) => { const v = 10 ** (x / 200); const s = v > 10000 ? 1000 : v > 1000 ? 100 : 10; return Math.round(v / s) * s; } } : { max: to, put: (v) => v, get: Number };
  const min = light ? 0 : from;
  const at = (v) => Math.min(100, Math.max(0, ((scale.put(v) - min) / (scale.max - min)) * 100));
  const labels = [t("atLeast", { name: ctx.metric(k) }), t("atMost", { name: ctx.metric(k) })];
  const zone = h("i");
  const value = read(ctx.hass(), p.sensors[k], k);
  const caption = h("div", { class: "pb-limitcap" });
  const set = (i, v) => {
    if (Number.isFinite(v)) {
      const now = [...p.limits[k]];
      now[i] = i ? Math.max(now[0] + step, Math.min(high, v)) : Math.min(now[1] - step, Math.max(low, v));
      p.limits[k] = now;
    }
    paint();
    changed?.();
  };
  const sliders = labels.map((label, i) => h("input", { type: "range", min, max: scale.max, step: light ? 1 : step, "aria-label": label, oninput: (e) => set(i, scale.get(e.target.value)) }));
  const fields = labels.map((label, i) => h("input", { type: "number", step: "any", "aria-label": `${label} (${ctx.unit(k)})`, "data-key": `limit:${k}:${i}`, onchange: (e) => set(i, e.target.value === "" ? NaN : ctx.stored(k, Number(e.target.value))) }));
  function paint() {
    p.limits[k].forEach((v, i) => { sliders[i].value = scale.put(v); fields[i].value = ctx.shown(k, v); });
    zone.style.left = `${at(p.limits[k][0])}%`;
    zone.style.width = `${at(p.limits[k][1]) - at(p.limits[k][0])}%`;
    const own = !same(base, p.limits[k]);
    const link = caption.querySelector("button");
    if (link && own && caption.dataset.own === "true") return;
    caption.dataset.own = String(own);
    caption.replaceChildren(origin(own, t(own ? "originOwn" : book ? "originBook" : "originGeneral")), own ? h("button", { type: "button", class: "pb-link", "data-key": `reset:${k}`, onclick: () => { p.limits[k] = [...base]; paint(); changed?.(); } }, t("backTo", { range: ctx.range(k, base) })) : "");
  }
  paint();
  return h("div", {}, h("div", { class: "pb-limits" }, fields[0], h("div", { class: "pb-dual" }, h("span", { class: "pb-bar" }, zone, value !== null && h("b", { style: `left:${at(value)}%` })), sliders), fields[1]), caption);
}
export const limitCard = (ctx, p, k, changed) => {
  const value = read(ctx.hass(), p.sensors[k], k);
  const [min, max] = p.limits[k];
  return h("div", { class: "pb-sens" }, h("div", { class: "pb-senstop" }, badge(METRICS[k].icon, METRICS[k].color), h("div", { class: "pb-tx" }, h("b", {}, ctx.metric(k)), h("span", { class: "pb-sub" }, ctx.unit(k))),
    h("span", { class: `pb-now${value !== null && value < min ? " pb-low" : value !== null && value > max ? " pb-high" : ""}` }, valueNow(ctx, p.sensors[k], k))), limits(ctx, p, k, changed));
};
const chosenOf = (p) => NAMES.filter((k) => p.sensors[k]);

// Welcher Sensor was misst. past: die Frage nach früherem Giessen beim Hinzufügen
export function sensorsPart(ctx, choices, p, { changed, past } = {}) {
  const { t } = ctx;
  return slot((redraw) => {
    const done = () => { redraw(); changed?.(); };
    const card = (k) => {
      const s = p.sensors[k] && known(choices, p.sensors[k]);
      return h("div", { class: `pb-sens${s ? "" : " pb-none"}` }, h("button", { type: "button", class: "pb-choice", "data-key": `sensor:${k}`, onclick: () => openSensor(ctx, choices, p, k, done) }, badge(METRICS[k].icon, METRICS[k].color),
        h("span", { class: "pb-tx" }, h("b", {}, ctx.metric(k)), h("span", { class: "pb-sub" }, s ? (s.gone ? t("missing", { name: s.id }) : [titleOf(s), s.area].filter(Boolean).join(" · ")) : t("chooseSensor"))), s && h("span", { class: "pb-now" }, valueNow(ctx, s.id, k)), icon("next")));
    };
    const group = (where) => [grouphead(where, t(where), t(`${where}Text`), button(t("fromDevice"), { iconName: "device", "data-key": `device:${where}`, onclick: () => openDevice(ctx, choices, p, where, done) })),
      NAMES.filter((k) => METRICS[k].where === where).sort((a, b) => !!p.sensors[b] - !!p.sensors[a]).map(card)];
    const levels = p.battery.map((id) => read(ctx.hass(), id, null)).filter((v) => v !== null);
    return [group("soil"), past && p.sensors.moisture && past(), group("room"),
      grouphead("battery", t("battery"), t("batteryText")),
      h("div", { class: `pb-sens${p.battery.length ? "" : " pb-none"}` }, h("button", { type: "button", class: "pb-choice", "data-key": "battery", onclick: () => openBattery(ctx, choices, p, done) }, badge(levels.length ? batteryIcon(Math.min(...levels)) : "battery", "#16a34a"),
        h("span", { class: "pb-tx" }, h("b", {}, t("battery")), h("span", { class: "pb-sub" }, p.battery.length ? p.battery.map((id) => `${titleOf(known(choices, id))} ${valueNow(ctx, id, null)}`).join(", ") : t("chooseBattery"))), icon("next")))];
  });
}
// none: was ohne Sensor dasteht, beim Hinzufügen etwas anderes als in den Einstellungen
export function limitsPart(ctx, p, changed, none = "limitsSkip") {
  const book = p.species && Object.keys(p.species.limits).length > 0;
  return chosenOf(p).length ? [h("p", { class: "pb-sub pb-lead" }, book ? ctx.t("limitsBookText", { name: p.species.latin }) : ctx.t("limitsText")), ...chosenOf(p).map((k) => limitCard(ctx, p, k, changed))] : [info(ctx.t(none))];
}
// Wann was läuft und worauf es beruht, zum Aufklappen: Wer es nicht wissen will, soll nicht darüber stolpern (Wunsch des Nutzers)
function howPart(t) {
  const text = h("div", { class: "pb-how", hidden: true }, [["howLiveTitle", "howLive"], ["howCheckTitle", "howCheck"], ["howLearnTitle", "howLearn"], ["howValueTitle", "howValue"], ["howPastTitle", "howPast"]].map(([title, body]) => h("p", { class: "pb-sub" }, h("b", {}, t(title)), " ", t(body))));
  const toggle = button(t("howTitle"), { iconName: "info", "aria-expanded": "false", "data-key": "how", onclick: () => { text.hidden = !text.hidden; toggle.setAttribute("aria-expanded", String(!text.hidden)); } });
  return h("div", {}, h("div", { class: "pb-actions" }, toggle), text);
}
// find: sucht nach früherem Giessen, erst wenn der Sensor gespeichert ist
export function detectPart(ctx, p, find) {
  const { t } = ctx;
  if (!p.sensors.moisture) return info(t("detectNone"));
  const count = (key, title, min, max, unit) => h("div", { class: "pb-line pb-wrap" }, h("div", { class: "pb-tx" }, title), stepper(t, { label: title, value: p[key], min, max, unit, key, onChange: (v) => { p[key] = v; } }));
  // Wie viel Giessen bei diesem Topf ausmacht, sagt sein Verlauf. Der eigene Wert bleibt daneben stehen, mit dem gelernten zum Vergleich
  const [fixed, learned] = [h("div", {}, count("detect_points", t("detectPoints"), 5, 50, t("points"))), h("p", { class: "pb-sub pb-lead", "data-key": "learned", role: "status" })];
  let little = false; // noch nichts gelernt: neben einem eigenen Wert sagt das nichts
  const again = h("div", { class: "pb-actions" }, button(t("learnAgain"), { iconName: "sync", extra: "pb-sm", "data-key": "relearn", onclick: (e) => ctx.busy(e.currentTarget, () => ask(true)) }));
  const show = () => { fixed.hidden = p.detect_auto; learned.hidden = little && !p.detect_auto; again.hidden = learned.hidden; };
  const threshold = [h("div", { class: "pb-line pb-wrap" }, h("div", { class: "pb-tx" }, t("detectRise")), chips({ label: t("detectRise"), value: p.detect_auto ? "auto" : "own", items: [{ id: "auto", label: t("detectAuto") }, { id: "own", label: t("detectOwn") }], onChange: (v) => { p.detect_auto = v === "auto"; show(); } })), fixed, learned, again];
  show();
  const ask = (now) => {
    learned.textContent = t("learning");
    return ctx.call("learn_threshold", { entity_id: p.sensors.moisture, ...(now && { again: true }) }).then(told, (err) => { learned.textContent = ctx.errorText(err); });
  };
  function told(found) {
    little = !found.points;
    show();
    learned.replaceChildren(h("b", {}, t(found.points ? "learned" : "learnedNot", { points: found.points || found.usual })), " ",
      found.points && found.count ? t(found.count === 1 ? "learnedOne" : "learnedFrom", found) : t("learnedLittle"), found.wobble ? ` ${t("learnedWobble", found)}` : "", found.at ? ` ${t("learnedAt", { when: ctx.when(found.at) })}` : "");
  }
  ask();
  const more = h("div", { hidden: !p.detect }, threshold, count("detect_confirm", t("detectConfirm"), 2, 10, t("detectReports")), howPart(t));
  return h("div", { class: "pb-sens" }, line(badge("can", "#2563eb"), t("detectTitle"), t("detectText"), toggle(t("detectTitle"), p.detect, (v) => { p.detect = v; more.hidden = !v; }, { "data-key": "detect" })), more, find && h("div", { class: "pb-actions" }, button(t("find"), { iconName: "detect", "data-key": "find", onclick: find })));
}

/* ---------- Anzeige: was auf der Karte steht. show ist der Entwurf ---------- */
// Kartendesign. plant ist die Sicht des Servers oder die Vorschau; null beim Standard: er gilt für alle Pflanzen und zeigt darum jeden Messwert
export function designPart(ctx, plant, show, paint) {
  const { t } = ctx;
  let sort;
  const row = (id) => {
    const metric = METRICS[id];
    const reading = metric && plant?.readings[id];
    const missing = plant && metric && !reading;
    const name = metric ? ctx.metric(id) : t(`fact_${id}`);
    const text = !plant ? "" : missing ? t("noSensor") : metric ? ctx.value(id, reading.value) : id === "watered" ? ctx.ago(plant.watered) : t("factDueText");
    // Erst beim Greifen: vorher hängt die Zeile noch in keinem Fenster
    const move = (what) => (e) => { sort ??= sorter(el.closest(".pb-db") || el.parentElement, store); sort[what](e, el); };
    const el = h("div", { class: `pb-detail${show.hide.includes(id) || missing ? " pb-off" : ""}`, "data-id": id }, h("button", { type: "button", class: "pb-grip", "aria-label": t("move", { name }), onpointerdown: move("grab"), onkeydown: move("key") }, icon("drag", 22)),
      icon(metric ? metric.icon : id === "watered" ? "can" : "calendar"), h("div", { class: "pb-tx" }, h("b", {}, name), text && h("span", { class: "pb-sub" }, text)),
      !missing && toggle(name, !show.hide.includes(id), (on) => { show.hide = on ? show.hide.filter((x) => x !== id) : [...show.hide, id]; el.classList.toggle("pb-off", !on); paint(); }, { "data-key": `show:${id}` }));
    return el;
  };
  const list = h("div", { class: "pb-details" }, show.order.map(row));
  const store = () => { show.order = [...list.children].map((el) => el.dataset.id); paint(); };
  const choice = (id, title, key, items, text) => section(id, title, text, chips({ label: title, value: show[key], items, onChange: (v) => { show[key] = v; paint(); } }));
  const sw = (key, title, text, iconName) => line(badge(iconName), title, text, toggle(title, show[key], (v) => { show[key] = v; paint(); }, { "data-key": key }));
  const nameOf = (id) => ctx.hass().states[id]?.attributes.friendly_name || id;
  const big = (plant ? Object.keys(plant.readings) : NAMES).map((k) => ({ id: k, label: ctx.metric(k), iconName: METRICS[k].icon }));
  if (plant && !plant.readings.moisture && plant.tasks.some((task) => task.kind === "water")) big.push({ id: "moisture", label: t("bigDays"), iconName: "calendar" });
  return [
    choice("layout", t("layout"), "layout", [{ id: "full", label: t("layout_full"), iconName: "grid" }, { id: "compact", label: t("layout_compact"), iconName: "list" }]),
    h("div", { class: "pb-list" }, sw("image", t("showImage"), t("showImageText"), "image"), sw("latin", t("showLatin"), plant ? plant.species?.latin || t("noSpecies") : t("showLatinText"), "leaf"), sw("units", t("showUnits"), t("showUnitsText"), "temp")),
    choice("big", t("bigValue"), "ring", [...big, { id: "none", label: t("none") }], t("bigValueText")),
    choice("ring", t("ringStyle"), "ring_style", [["level", "water"], ["days", "calendar"], ["arc", "chart"]].map(([id, iconName]) => ({ id, label: t(`ring_${id}`), iconName })), t("ringStyleText")),
    section("values", t("values"), t("valuesText"), list),
    choice("columns", t("perRow"), "bars", [{ id: 1, label: t("one") }, { id: 2, label: t("two") }]),
    choice("battery", t("battery"), "battery", ["low", "always", "icon", "never"].map((id) => ({ id, label: t(`battery_${id}`) })), !plant ? "" : plant.battery.length ? t("batteryChosen", { names: plant.battery.map((b) => nameOf(b.entity)).join(", ") }) : t("batteryNone")),
    choice("water", t("waterButton"), "water", ["due", "always", "never"].map((id) => ({ id, label: t(`water_${id}`) }))),
  ];
}

// Was immer zur einzelnen Pflanze gehört, auch wenn ihre Karte dem Standard folgt
export function ownPart(ctx, show, paint) {
  const { t } = ctx;
  const extras = slot((redraw) => [
    show.extra.map((id) => { const x = extraOf(ctx, id); return line(badge(x.icon), x.missing ? t("missing", { name: id }) : x.name, x.value, iconButton("trash", t("extraRemove", { name: x.name }), () => { show.extra = show.extra.filter((y) => y !== id); redraw(); paint(); })); }),
    h("div", { class: "pb-actions" }, button(t("extraAdd"), { iconName: "plus", "data-key": "extra", onclick: () => {
      let chosen = [...show.extra];
      const items = Object.keys(ctx.hass().states).map((id) => { const x = extraOf(ctx, id); return { id, name: x.name, iconName: x.icon, group: id.startsWith("sensor.") || id.startsWith("binary_sensor.") ? "sensor" : "other" }; }).sort((a, b) => a.name.localeCompare(b.name));
      const dialog = openDialog(ctx.root, t, { title: t("extraAdd"), body: picker(t, { label: t("extraAdd"), multi: true, items, value: chosen, groups: [{ id: "sensor", label: t("groupSensor") }, { id: "other", label: t("groupOther") }], onChange: (v) => { chosen = v; } }),
        footer: [button(t("cancel"), { onclick: () => dialog.close() }), button(t("apply"), { primary: true, iconName: "check", "data-key": "apply", onclick: () => { if (chosen.length > 10) return void toast(ctx.root, t("extraMax"), true); show.extra = chosen; dialog.close(); redraw(); paint(); } })] });
    } })),
  ]);
  const colors = [...new Set([...COLORS, show.color])];
  return [
    section("extras", t("extras"), t("extrasText"), extras),
    section("color", t("color"), "", h("div", { class: "pb-chips", role: "radiogroup", "aria-label": t("color") }, colors.map((c, i) => h("button", { type: "button", role: "radio", class: "pb-swatch", style: `--s:${c}`, "aria-checked": String(c === show.color), "aria-label": t("colorNumber", { number: i + 1 }), onclick: (e) => {
      show.color = c;
      for (const b of e.currentTarget.parentNode.children) b.setAttribute("aria-checked", String(b === e.currentTarget));
      paint();
    } })))),
  ];
}
export const displayPart = (ctx, plant, show, paint) => [designPart(ctx, plant, show, paint), ownPart(ctx, show, paint)];

// Das Design in Worten, solange die Karte dem Standard folgt
export function designText(ctx, show) {
  const { t } = ctx;
  const names = show.order.filter((id) => !show.hide.includes(id)).map((id) => (METRICS[id] ? ctx.metric(id) : t(`fact_${id}`)));
  return [`${t(`layout_${show.layout}`)} · ${t("bigValue")}: ${show.ring === "none" ? t("none") : ctx.metric(show.ring)}`, `${t("ringStyle")}: ${t(`ring_${show.ring_style || "level"}`)}`, `${t("values")}: ${names.join(", ") || "–"}`, `${t("waterButton")}: ${t(`water_${show.water}`)}`];
}
// Entscheid "Vorschau A": neben den Einstellungen, am Telefon darunter
export const withPreview = (title, body, preview) => h("div", { class: "pb-two" }, h("div", {}, body), h("div", { class: "pb-stick" }, caption("preview", title), preview));

/* ---------- Erinnerungen nach Zeitplan ---------- */
// live: die Aufgaben, wie sie der Server kennt, mit letztem und nächstem Mal
export function tasksPart(ctx, p, live, paint) {
  const { t } = ctx;
  return slot((redraw) => {
    const done = () => { redraw(); paint(); };
    const when = (task) => {
      const old = live.find((x) => x.id === task.id);
      if (!old) return t("taskNew");
      const next = Date.parse(old.last) + task.every * 86400000;
      return t("taskNext", { when: ctx.ahead(next), last: ctx.ago(old.last) });
    };
    return h("div", { class: "pb-blockcard" }, chapter("schedule", t("schedule"), h("span", { class: "pb-sub" }, t("scheduleText"))),
      p.tasks.map((task) => {
        const sub = h("span", { class: "pb-sub" }, when(task));
        const unit = () => t(task.every === 1 ? "dayOne" : "dayMany");
        const count = stepper(t, { label: t("everyDays", { name: t(`task_${task.kind}`) }), value: task.every, min: 1, max: 1095, unit: unit(), step: 5, key: `every:${task.kind}`, onChange: (n) => { task.every = n; sub.textContent = when(task); count.querySelector(".pb-sub").textContent = unit(); paint(); } });
        return h("div", { class: "pb-line pb-wrap", "data-task": task.kind }, badge(TASKS[task.kind][0], TASKS[task.kind][1]), h("div", { class: "pb-tx" }, task.kind === "own" ? input(t("taskName"), task.name, (v) => { task.name = v; paint(); }, { placeholder: t("taskNameHint"), maxlength: 60 }) : h("b", {}, t(`task_${task.kind}`)), sub), count,
          iconButton("trash", t("taskRemove"), () => { p.tasks = p.tasks.filter((x) => x !== task); done(); }));
      }),
      !p.tasks.length && h("p", { class: "pb-sub pb-lead" }, t("taskNone")),
      p.sensors.moisture && p.tasks.some((task) => task.kind === "water") && info(t("taskSensor")),
      p.tasks.length < 20 && h("div", { class: "pb-actions" }, Object.entries(TASKS).filter(([kind]) => kind === "own" || !p.tasks.some((task) => task.kind === kind)).map(([kind, [sign, , every]]) => h("button", { type: "button", class: "pb-chip", "data-key": `task:${kind}`, onclick: () => {
        p.tasks = [...p.tasks, { id: newId(), kind, every, name: "" }];
        done();
      } }, icon("plus", 16), icon(sign, 18), h("span", {}, t(`task_${kind}`))))));
  });
}
