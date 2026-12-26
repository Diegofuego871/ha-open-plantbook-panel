const V = "";
const [{ STYLES }, { ICONS }, ui, { sorter }] = await Promise.all(["styles", "icons", "ui", "order"].map((name) => __mod(name)));
const { h, icon, button, iconButton, badge, toggle, chips, picker, stepper, field, section, tabs, openDialog, confirm, toast } = ui;
const query = new URLSearchParams(location.search);
const state = { shot: query.has("shot") };
const VARIANTS = {
  tile: ["Kachel", { a: "A Ring um das Bild", b: "B Grosses Foto", c: "C Foto links" }],
  add: ["Pflanze hinzufügen", { a: "A Schritt für Schritt", b: "B Alles auf einer Seite" }],
  sensors: ["Sensoren und Grenzwerte", { a: "A Zusammen", b: "B Getrennt" }],
  preview: ["Vorschau unter \"Anzeige\"", { a: "A Daneben (Telefon: darunter)", b: "B Immer darunter" }],
  origin: ["Standard und eigene Werte", { a: "A Lesen, dann anpassen", b: "B Immer offen" }],
  groups: ["Empfängergruppen", { a: "A Liste", b: "B Tabelle" }],
};
const fresh = () => Object.assign(state, { plants: makePlants(), groups: [{ id: "haushalt", name: "Haushalt", phones: [PHONES[0].id, PHONES[1].id] }, { id: "ferien", name: "Ferienvertretung", phones: [PHONES[2].id] }], defaults: structuredClone(DEFAULTS), times: { at: ["09:00", "18:00"], urgent: true, quiet: ["21:30", "07:30"], bundle: true, snooze: 3 }, opb: "on", view: "panel", filter: "all",
  cards: [{ plant: "p1", show: null }, { plant: "p2", show: { ...structuredClone(SHOW), layout: "compact", color: "#0d9488", battery: "always" } }, { plant: "p7", show: { ...structuredClone(SHOW), color: "#db2777", ring: "humidity", hide: ["conductivity", "soil_temperature", "co2", "due"], extra: ["light.pflanzenlampe"], water: "always" } }] });
state.variant = Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, query.get(k) || "a"]));
fresh();

let root;
const app = {};
class Mock extends HTMLElement {
  constructor() {
    super();
    root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLES + EXTRA;
    this.menu = iconButton("menu", "Seitenleiste", () => { state.view = state.view === "panel" ? "board" : "panel"; app.draw(); }, { extra: "pb-menu" });
    this.logo = h("img", { class: "pb-logo", src: plantPic("monstera", "green", "terra"), alt: "" });
    this.name = h("h1", { class: "pb-title" });
    this.order = iconButton("order", "Ordnen", () => this.sorting(true));
    this.hub = iconButton("bell", "Mitteilungen", () => openHub(), { "data-key": "hub" });
    this.add = iconButton("plus", "Pflanze hinzufügen", () => openAdd(), { "data-key": "add" });
    this.ready = button("Fertig", { iconName: "check", primary: true, onclick: () => this.sorting(false) });
    this.content = h("main", { class: "pb-content" });
    this.sorter = sorter(this.content, (els) => { const ids = els.map((el) => el.dataset.id); const sorted = ids.map((id) => state.plants.find((p) => p.id === id)); state.plants = state.plants.map((p) => (ids.includes(p.id) ? sorted.shift() : p)); });
    this.nav = h("nav", { class: "pb-side-nav" });
    root.append(style, h("div", { class: "pb-shell" }, this.nav, h("div", { class: "pb-main" }, h("header", { class: "pb-head" }, this.menu, this.logo, this.name, h("span", { class: "pb-headacts" }, this.order, this.hub, this.add, this.ready)), this.content)));
    if (!state.shot) root.append(h("button", { type: "button", class: "pb-mockbtn", onclick: () => this.mock() }, "Mockup: Varianten"));
    app.draw = () => this.draw();
    app.done = (p, kind, job) => {
      const jobs = job ? [job] : p.tasks.filter((x) => x.kind === kind);
      jobs.forEach((x) => { x.last = Date.now(); });
      if (kind === "water") { p.watered = Date.now(); const s = sensor(p.sensors.moisture); if (s && s.value !== null) s.value = Math.round(p.limits.moisture[1] * 0.85); }
      if (kind === "feed") { const s = sensor(p.sensors.conductivity); if (s && s.value !== null) s.value = Math.max(s.value, Math.round(p.limits.conductivity[0] * 2)); }
      p.log.push([TASKS[kind][1], `${{ water: "Gegossen", feed: "Gedüngt" }[kind] || job?.name || TASKS[kind][0]}, im Panel bestätigt`, Date.now()]);
      this.draw();
      toast(root, `${p.name}: ${{ water: "gegossen", feed: "gedüngt" }[kind] || "erledigt"}. Mitteilung auf den Telefonen entfernt.`);
    };
    this.draw();
  }
  sorting(on) { this.ordering = on; this.draw(); }
  draw() {
    const board = state.view === "board";
    this.name.textContent = board ? "Übersicht" : "Pflanzen";
    this.menu.hidden = !matchMedia("(max-width: 860px)").matches;
    this.logo.hidden = board || matchMedia("(max-width: 480px)").matches;
    this.order.hidden = this.hub.hidden = this.add.hidden = board || !!this.ordering;
    this.ready.hidden = !this.ordering;
    this.nav.replaceChildren(h("b", {}, "Home Assistant"), ...[["board", "board", "Übersicht"], ["panel", "leaf", "Pflanzen"]].map(([id, ic, label]) => h("button", { type: "button", "aria-current": state.view === id ? "page" : undefined, onclick: () => { state.view = id; this.ordering = false; this.draw(); } }, icon(ic, 22), label)), h("button", { type: "button", disabled: true }, icon("chart", 22), "Verlauf"), h("button", { type: "button", disabled: true }, icon("cog", 22), "Einstellungen"));
    this.content.classList.toggle("pb-ordering", !!this.ordering);
    this.content.classList.toggle("pb-boardview", board);
    if (board) return this.content.replaceChildren(h("p", { class: "pb-sub pb-lead" }, "Dashboard-Karten, gezeichnet im Bearbeitungsmodus. Der Stift öffnet den Editor der Karte."), h("div", { class: "pb-dash" }, state.cards.map((c) => { const p = state.plants.find((x) => x.id === c.plant); return p && h("div", { class: "pb-slot" }, tile(p, c.show || p.show, { onOpen: () => openDetail(p.id), onDone: (kind) => app.done(p, kind) }), iconButton("pen", `Karte ${p.name} bearbeiten`, () => openCard(c), { "data-key": `card:${c.plant}` })); }), h("div", { class: "pb-actions" }, button("Karte hinzufügen", { iconName: "plus", onclick: () => { const c = { plant: state.plants[0].id, show: null }; state.cards.push(c); this.draw(); openCard(c); } }))));
    if (!state.plants.length) return this.content.replaceChildren(h("section", { class: "pb-empty" }, h("img", { class: "pb-pic", src: plantPic("pilea", "green", "white"), alt: "", style: "width:180px;height:180px;border-radius:50%;margin:0 auto 20px" }), h("h2", {}, "Noch keine Pflanze"), h("p", {}, "Art suchen, Sensoren wählen, fertig. Ohne Sensor erinnert dich ein Zeitplan."), button("Erste Pflanze hinzufügen", { primary: true, iconName: "plus", onclick: () => openAdd() })));
    const kinds = { all: () => true, need: (p) => ["problem", "due"].includes(status(p).id), lost: (p) => status(p).id === "lost" };
    const count = (k) => state.plants.filter(kinds[k]).length;
    if (!count(state.filter)) state.filter = "all";
    const filter = chips({ label: "Filter", value: state.filter, items: [{ id: "all", label: `Alle ${count("all")}`, iconName: "leaf" }, count("need") && { id: "need", label: `Brauchen dich ${count("need")}`, iconName: "water" }, count("lost") && { id: "lost", label: `Ohne Messwerte ${count("lost")}`, iconName: "offline" }].filter(Boolean), onChange: (v) => { state.filter = v; this.draw(); } });
    const list = state.plants.filter(kinds[this.ordering ? "all" : state.filter]);
    const seats = AREAS.filter((a) => list.some((p) => p.area === a));
    const top = this.content.scrollTop;
    this.content.replaceChildren(h("div", { class: "pb-needs" }, filter), ...seats.map((a) => h("section", { class: "pb-frame" }, h("div", { class: "pb-fh" }, h("h2", {}, a)), h("div", { class: "pb-grid" }, list.filter((p) => p.area === a).map((p) => {
      const el = tile(p, p.show, { onOpen: () => openDetail(p.id), onSettings: () => openPlant(p.id), onDone: (kind) => app.done(p, kind), onGrab: this.sorter.grab, onKey: this.sorter.key });
      el.dataset.id = p.id;
      return el;
    })))));
    this.content.scrollTop = top;
  }
  // Umschalten der Varianten und Zustände: gehört nicht zum Produkt
  mock() {
    const pick = (title, items, value, on) => section(title, chips({ label: title, value, items: Object.entries(items).map(([id, label]) => ({ id, label })), onChange: (v) => { on(v); this.draw(); } }));
    const dialog = openDialog(root, t, { title: "Mockup: Varianten", body: h("div", { class: "pb-mockbox" }, h("p", { class: "pb-sub pb-lead" }, "Gehört nicht zum Produkt. A ist immer meine Empfehlung. Nichts wird gespeichert, alle Daten sind erfunden."),
      Object.entries(VARIANTS).map(([k, [title, items]]) => pick(title, items, state.variant[k], (v) => { state.variant[k] = v; })),
      pick("OpenPlantbook", { on: "Verbunden", limit: "Kontingent aufgebraucht", none: "Kein Konto" }, state.opb, (v) => { state.opb = v; }),
      pick("Darstellung", { auto: "Wie das Gerät", light: "Hell", dark: "Dunkel" }, state.theme || "auto", (v) => { state.theme = v; theme(v); }),
      h("div", { class: "pb-actions" }, button("Leerer Anfang", { iconName: "sprout", onclick: () => { state.plants = []; dialog.close(); this.draw(); } }), button("Alles zurücksetzen", { iconName: "restore", onclick: () => { fresh(); dialog.close(); this.draw(); } }))),
      footer: [button("Fertig", { primary: true, iconName: "check", onclick: () => dialog.close() })] });
  }
}
// auto folgt data-theme der Seite (claude.ai) und sonst dem Gerät
const theme = (v) => { document.documentElement.classList.toggle("dark", v === "dark"); document.documentElement.classList.toggle("light", v === "light"); };
theme(query.get("theme") || "auto");
addEventListener("resize", () => app.draw());
customElements.define("pb-mock", Mock);
document.body.append(document.createElement("pb-mock"));
const OPEN = { plant: openPlant, detail: openDetail, add: openAdd, hub: openHub };
if (state.shot) { window.mock = { state, app, open: OPEN, openSpecies, openCard, openImage, openSensor }; document.body.dataset.ready = ""; }
