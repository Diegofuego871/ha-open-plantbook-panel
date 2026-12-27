// Panel: Kopf, Kacheln und die Verbindung zum Server. Der Server schickt bei jeder Änderung den ganzen Stand.
const V = new URL(import.meta.url).search;
const [{ STYLES }, { h, icon, button, iconButton, chips }, { createTile, markDone, watchDone }, { follow, panelContext }, { verdict }, { LOGO, DRAWING }, { openAdd, openSettings }, { mayDo, openDetail }, { sorter }, { openHub }] = await Promise.all(
  ["styles", "ui", "tiles", "context", "metrics", "pictures", "settings-dialog", "detail", "order", "hub"].map((name) => import(`./${name}.js${V}`)));

class OpenPlantbookPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._tiles = new Map();
    this._frames = new Map();
    this._filter = "all";
    this._headed = null; // Sprache, in der der Kopf beschriftet ist
    this._menu = iconButton("menu", "", () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })), { extra: "pb-menu", hidden: true });
    this._add = iconButton("plus", "", () => this._ctx.busy(this._add, () => openAdd(this._ctx)), { hidden: true, "data-key": "add" });
    this._gear = iconButton("cog", "", () => this._ctx.busy(this._gear, () => openHub(this._ctx)), { hidden: true, "data-key": "hub" });
    this._order = iconButton("order", "", () => this._setOrdering(true), { hidden: true, "data-key": "order" });
    this._ready = button("", { iconName: "check", primary: true, hidden: true, "data-key": "ready", onclick: () => this._setOrdering(false) });
    this._taps = [];
    this._egg = null; // räumt das laufende Easter Egg weg
    this._logo = h("span", { class: "pb-logo", onclick: () => this._tapLogo() });
    this._logo.innerHTML = LOGO; // feste Grafik
    this._title = h("h1", { class: "pb-title" });
    this._needs = h("div", { class: "pb-needs" });
    this._list = h("div", { class: "pb-areas" });
    this._content = h("main", { class: "pb-content" });
    this._sorter = sorter(this._content, (tiles) => this._saveOrder(tiles));
    this._areaSorter = sorter(this._content, (frames) => this._saveAreas(frames));
    const style = document.createElement("style");
    style.textContent = STYLES;
    this._head = h("header", { class: "pb-head" }, this._menu, this._logo, this._title, h("span", { class: "pb-headacts" }, this._add, this._order, this._gear, this._ready));
    this.shadowRoot.append(style, this._head, this._content);
    this._ctx = panelContext({ root: this.shadowRoot, hass: () => this._hass, data: () => this._data });
  }

  connectedCallback() {
    // Das load des Einstiegs kommt oft vor dem Ende seines await: Home Assistant setzt die Eigenschaften dann auf ein noch nicht aufgewertetes Element.
    // Sie verdecken dort die Setter der Klasse und müssen noch einmal gesetzt werden (Erfahrung aus Alarmageddon).
    for (const name of ["narrow", "hass"]) {
      if (!Object.hasOwn(this, name)) continue;
      const value = this[name];
      delete this[name];
      this[name] = value;
    }
    // "heute" wird um Mitternacht zu "gestern", auch ohne neuen Messwert
    this._clock = setInterval(() => this._data && this._patch(), 30000);
    this._unwatch = watchDone(() => this._data && this._patch());
    if (this._hass) this._subscribe();
  }

  // Dreimal schnell auf das Symbol: Easter Egg (egg.js), für jeden Benutzer
  async _tapLogo() {
    const now = performance.now();
    this._taps = [...this._taps.filter((at) => now - at < 1200), now];
    if (this._taps.length < 3 || this._egg || this._ordering || !this._data) return;
    this._taps = [];
    this._egg = () => {};
    const module = await import(`./egg.js${V}`).catch(() => null);
    // Wer während des Ladens ein Fenster geöffnet hat oder ordnet, wird nicht gestört
    const free = module && this.isConnected && !this._ordering && !this.shadowRoot.querySelector("dialog[open]");
    this._egg = free ? module.startEgg({ root: this.shadowRoot, name: "Open Plantbook Panel", version: this._ctx.t("version", { version: this._data.version }), onEnd: () => { this._egg = null; } }) : null;
  }

  disconnectedCallback() {
    this._egg?.();
    this._sorter.cancel();
    this._areaSorter.cancel();
    clearInterval(this._clock);
    this._unwatch?.();
    this._state?.close();
    this._state = null;
  }

  set hass(hass) {
    const language = hass.locale?.language || hass.language;
    const changed = this._language && language !== this._language;
    const before = this._hass;
    this._hass = hass;
    this._language = language;
    // Home Assistant meldet hell oder dunkel nur hier: an den Stilen des Dokuments ist es nicht abzulesen
    this.style.colorScheme = hass.themes?.darkMode ? "dark" : "light";
    this._drawHead();
    if (this.isConnected) this._subscribe();
    if (changed) {
      this._tiles.clear();
      this._draw();
    } else if (this._data && before && this._data.plants.some((p) => p.show.extra.some((id) => before.states[id] !== hass.states[id]))) this._patch();
  }

  get hass() {
    return this._hass;
  }

  set narrow(narrow) {
    this._narrow = narrow;
    this._drawHead();
  }

  _drawHead() {
    const hass = this._hass;
    if (!hass) return;
    // Wie der Menüknopf von Home Assistant: nur wenn die Seitenleiste nicht ohnehin sichtbar ist
    this._menu.hidden = !(!hass.kioskMode && hass.auth?.external?.config?.hasSidebar !== true && (this._narrow || hass.dockedSidebar === "always_hidden"));
    // Home Assistant setzt hass bei jeder Änderung im ganzen Haus: Texte nur in anderer Sprache neu setzen
    if (this._headed === this._language) return;
    this._headed = this._language;
    const { t } = this._ctx;
    this._title.textContent = t("title");
    for (const [el, key] of [[this._menu, "menu"], [this._order, "order"], [this._gear, "hub"], [this._add, "add"]]) {
      el.setAttribute("aria-label", t(key));
      el.title = t(key);
    }
    this._ready.lastChild.textContent = t("ready");
  }

  // Einmal abonnieren; steht ein Fehler da, gleich nochmals versuchen
  _subscribe() {
    if (this._state) return void (this._error && this._state.now());
    this._state = follow(this._hass.connection, (data) => {
      // Andere Rechte: andere Knöpfe auf den Kacheln
      if (this._data && (this._data.admin !== data.admin || this._data.water !== data.water)) { this._tiles.clear(); this._sorter.cancel(); this._areaSorter.cancel(); }
      this._data = data;
      this._error = null;
      this._draw();
    }, (err) => {
      this._error = err;
      this._draw();
    });
  }

  _draw() {
    const { t } = this._ctx;
    this._drawActions();
    if (this._error) return void this._empty("errorTitle", this._ctx.errorText(this._error), button(t("retry"), { primary: true, onclick: () => this._subscribe() }));
    if (!this._data) return;
    if (!this._data.plants.length) this._empty("emptyTitle", t(this._data.admin ? "emptyText" : "emptyReader"), this._data.admin && button(t("addFirst"), { primary: true, iconName: "plus", "data-key": "first", onclick: () => this._add.click() }), true);
    else this._patch();
    this._ctx.changed();
  }

  // Rahmen sind die Bereiche von Home Assistant: zuerst die eigene Reihenfolge, sonst dessen; ohne Bereich zuletzt
  _areas(plants) {
    const areas = new Map();
    for (const plant of plants) {
      const id = plant.area_id || "";
      if (!areas.has(id)) areas.set(id, { id, name: plant.area, plants: [] });
      areas.get(id).plants.push(plant);
    }
    const known = Object.keys(this._hass.areas || {});
    const own = this._data.areas || [];
    const place = ({ id }) => (own.includes(id) ? own.indexOf(id) : own.length + (id ? (known.indexOf(id) + 1 || known.length + 1) : known.length + 2));
    return [...areas.values()].sort((a, b) => place(a) - place(b));
  }

  _drawActions() {
    // Benutzer ohne Administratorrechte schauen nur zu; der Server lehnte jede Änderung ohnehin ab
    const none = !!this._error || !this._data?.plants.length || !this._data.admin;
    const areas = none ? [] : this._areas(this._data.plants);
    const sortable = areas.length > 1 || areas.some((area) => area.plants.length > 1);
    if (!sortable) this._ordering = false;
    this._ready.hidden = !this._ordering;
    this._order.hidden = !sortable || !!this._ordering;
    this._add.hidden = this._gear.hidden = !!this._error || !this._data?.admin || !!this._ordering;
    this._content.classList.toggle("pb-ordering", !!this._ordering);
  }

  _setOrdering(on) {
    this._ordering = on;
    // Geordnet wird immer die ganze Liste
    this._filter = "all";
    this._drawActions();
    this._patch();
    (on ? this._ready : this._order).focus();
  }

  async _saveOrder(tiles) {
    const ids = tiles.map((el) => [...this._tiles].find(([, tile]) => tile.el === el)[0]);
    const before = this._data.plants;
    const sorted = ids.map((id) => before.find((p) => p.id === id));
    // Sofort übernehmen: bis zur Antwort des Servers spränge die Kachel sonst zurück
    this._data.plants = before.map((p) => (ids.includes(p.id) ? sorted.shift() : p));
    const data = this._data;
    this._saving = (this._saving || 0) + 1;
    const ok = await this._ctx.busy(null, () => this._ctx.call("save_order", { plant_ids: ids }));
    this._saving -= 1;
    if (!ok && this._data === data) data.plants = before;
    this._patch();
  }

  async _saveAreas(frames) {
    const ids = frames.map((el) => [...this._frames].find(([, frame]) => frame.el === el)[0]);
    const data = this._data;
    const before = data.areas || [];
    data.areas = [...before.filter((id) => !ids.includes(id)), ...ids];
    this._saving = (this._saving || 0) + 1;
    const ok = await this._ctx.busy(null, () => this._ctx.call("save_areas", { area_ids: ids }));
    this._saving -= 1;
    if (!ok && this._data === data) data.areas = before;
    this._patch();
  }

  _drawFilter(groups) {
    const { t } = this._ctx;
    const items = [{ id: "all", label: t("all", { count: groups.all.length }), iconName: "leaf" }];
    if (groups.need.length) items.push({ id: "need", label: t("needYou", { count: groups.need.length }), iconName: "water" });
    if (groups.lost.length) items.push({ id: "lost", label: t("noData", { count: groups.lost.length }), iconName: "offline" });
    this._needs.hidden = items.length < 2 || !!this._ordering;
    const key = JSON.stringify([items, this._filter]);
    if (key === this._filtered) return;
    this._filtered = key;
    const focused = this._needs.contains(this.shadowRoot.activeElement);
    this._needs.replaceChildren(chips({ label: t("filter"), value: this._filter, items, onChange: (id) => { this._filter = id; this._patch(); } }));
    if (focused) this._needs.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  }

  _patch() {
    // Beim Ziehen und bis alles gespeichert ist nichts anfassen: ein Zwischenstand des Servers risse die Kachel aus der Hand
    if (this._error || !this._data?.plants.length || this._sorter.dragging || this._areaSorter.dragging || this._saving) return;
    const { plants, admin } = this._data;
    for (const id of this._tiles.keys()) if (!plants.some((p) => p.id === id)) this._tiles.delete(id);
    const find = (id) => this._data.plants.find((p) => p.id === id);
    for (const plant of plants) {
      const { id } = plant;
      if (!this._tiles.has(id)) {
        this._tiles.set(id, createTile(this._ctx, { can: (kind) => mayDo(this._ctx, kind), on: {
          open: () => openDetail(this._ctx, id),
          done: (kind, task, el) => markDone(this._ctx, find(id), kind, task, el),
          ...(admin && {
            settings: (e) => this._ctx.busy(e.currentTarget, () => openSettings(this._ctx, id)),
            grab: this._sorter.grab, key: this._sorter.key,
          }),
        } }));
      }
      this._tiles.get(id).update(plant);
    }
    const groups = { all: plants, need: [], lost: [] };
    for (const plant of plants) {
      const state = verdict(this._ctx, plant).id;
      if (["problem", "due"].includes(state)) groups.need.push(plant);
      if (plant.lost.length) groups.lost.push(plant);
    }
    if (!groups[this._filter].length) this._filter = "all";
    this._drawFilter(groups);

    const focused = this.shadowRoot.activeElement;
    const areas = this._areas(groups[this._filter]);
    const framed = areas.some((area) => area.id);
    for (const id of this._frames.keys()) if (!areas.some((area) => area.id === id)) this._frames.delete(id);
    // Nur bei geänderter Reihenfolge umhängen: Umhängen nimmt den Fokus weg
    const arrange = (parent, wanted) => {
      if (wanted.length !== parent.children.length || wanted.some((el, i) => parent.children[i] !== el)) parent.replaceChildren(...wanted);
    };
    for (const area of areas) {
      if (!this._frames.has(area.id)) {
        const title = h("h2");
        const grid = h("div", { class: "pb-grid" });
        const grip = h("button", { type: "button", class: "pb-ib pb-move", "data-key": "movearea", onpointerdown: (e) => this._areaSorter.grab(e, el, { fold: true }), onkeydown: (e) => this._areaSorter.key(e, el) }, icon("drag"));
        const el = h("section", {}, h("div", { class: "pb-fh" }, title, grip), grid);
        this._frames.set(area.id, { title, grid, grip, el });
      }
      const frame = this._frames.get(area.id);
      frame.el.className = framed ? "pb-frame" : "";
      frame.title.parentElement.hidden = !framed;
      frame.title.textContent = area.name || this._ctx.t("noArea");
      frame.grip.hidden = !admin || areas.length < 2;
      frame.grip.setAttribute("aria-label", this._ctx.t("move", { name: frame.title.textContent }));
      arrange(frame.grid, area.plants.map((p) => this._tiles.get(p.id).el));
    }
    arrange(this._list, areas.map((area) => this._frames.get(area.id).el));
    arrange(this._content, [this._needs, this._list]);
    if (focused?.isConnected && focused !== this.shadowRoot.activeElement) focused.focus({ preventScroll: true });
  }

  _empty(titleKey, text, action, drawing) {
    this._content.replaceChildren(h("section", { class: "pb-empty" }, drawing && h("img", { class: "pb-pic", src: DRAWING, alt: "" }), h("h2", {}, this._ctx.t(titleKey)), h("p", {}, text), action || null));
  }
}

if (!customElements.get("open-plantbook-panel")) customElements.define("open-plantbook-panel", OpenPlantbookPanel);
