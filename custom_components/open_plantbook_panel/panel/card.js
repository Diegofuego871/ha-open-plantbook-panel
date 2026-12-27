// Dashboard-Karte: eine Pflanze genau so, wie sie im Panel steht, oder mit eigener Anzeige. Home Assistant lädt dieses Modul in seiner eigenen
// Oberfläche, für jeden Benutzer. Sie liest den Sensor "Karte" der Pflanze und drückt die Knöpfe "Gegossen" und "Gedüngt": beides folgt den
// Rechten von Home Assistant. Bei Administratoren trägt sie es über den Befehl des Panels ein: Nur dessen Antwort nennt den Eintrag, den "Rückgängig"
// braucht. Weitere Befehle ruft erst das Fenster, das sich beim Antippen öffnet (window.js).
const V = new URL(import.meta.url).search;
const { translate } = await import(`./strings.js${V}`);

// Home Assistant lädt dieses Modul auf jeder Seite: den Rest erst, wenn eine Karte zu sehen ist
let parts;
const load = () => (parts ||= import(`./frame.js${V}`).then(({ startTo }) => startTo("tiles", V)).then(({ styles: { STYLES }, tiles: { createTile, markDone, reallyWatered, watchDone }, context: { panelContext } }) => ({ STYLES, createTile, markDone, reallyWatered, watchDone, panelContext })).catch(() => { parts = null; }));
const say = (hass, key) => translate(hass?.locale?.language || hass?.language || "en", key);

const PLATFORM = "open_plantbook_panel";
const TYPE = "open-plantbook-card";
const home = () => document.querySelector("home-assistant")?.hass;
// Über das Verzeichnis statt über den Namen: umbenannte Entitäten bleiben so gefunden
const entityOf = (hass, deviceId, key = "card") => Object.values(hass.entities || {}).find((e) => e.platform === PLATFORM && e.translation_key === key && e.device_id === deviceId)?.entity_id;
const plantsOf = (hass) => Object.values(hass.entities || {}).filter((e) => e.platform === PLATFORM && e.translation_key === "card" && e.device_id);
const viewOf = (hass, deviceId) => hass.states[entityOf(hass, deviceId)]?.attributes.plant;
// Was die Karte nicht selbst bestimmt, kommt aus dem Panel
const showOf = (plant, config) => ({ ...plant.show, ...(config.show && typeof config.show === "object" ? config.show : {}) });

const CARD = `
:host { display: block; height: 100%; padding: 0; container-type: inline-size; }
.pb-tile { height: 100%; }
.pb-none { padding: 20px 16px; border: 1px solid var(--pb-line); border-radius: 22px; background: var(--pb-card); color: var(--pb-muted); }
@container (max-width: 290px) { .pb-ringrow { flex-direction: column; align-items: flex-start; } }`;

class PlantCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._none = document.createElement("div");
    this._none.className = "pb-none";
    this._none.hidden = true;
    this._load();
  }

  async _load() {
    if (this._loading || this._ctx) return;
    this._loading = true;
    const found = await load();
    this._loading = false;
    if (!found) return; // ohne Verbindung: der nächste Stand von Home Assistant versucht es nochmals
    this._ctx = found.panelContext({ root: this.shadowRoot, hass: () => this._hass, data: () => ({ admin: !!this._hass.user?.is_admin }) });
    this._parts = found;
    this._watch();
    const style = document.createElement("style");
    style.textContent = found.STYLES + CARD;
    this.shadowRoot.append(style, this._none);
    this._draw();
  }

  static async getConfigElement() {
    await import(`./card-editor.js${V}`);
    return document.createElement("open-plantbook-card-editor");
  }

  static getStubConfig(hass) {
    return { device_id: plantsOf(hass)[0]?.device_id || "" };
  }

  setConfig(config) {
    if (config.show !== undefined && (config.show === null || typeof config.show !== "object" || Array.isArray(config.show))) throw new Error("show must be an object");
    this._config = { ...config };
    this._seen = this._known = this._entity = null;
    if (this._hass) this._draw();
  }

  set hass(hass) {
    this._hass = hass;
    this.style.colorScheme = hass.themes?.darkMode ? "dark" : "light";
    this._draw();
  }

  get hass() {
    return this._hass;
  }

  // Home Assistant ruft das bei jeder Zustandsänderung im ganzen Haus: nur bei Änderungen dieser Pflanze nachführen
  _draw(force = false) {
    const hass = this._hass;
    if (!hass || !this._config) return;
    if (!this._ctx) return void this._load();
    // Das Verzeichnis bleibt dasselbe Objekt, bis sich darin etwas ändert: nur dann neu suchen
    if (hass.entities !== this._known) {
      this._known = hass.entities;
      this._entity = entityOf(hass, this._config.device_id);
    }
    const plant = this._entity && hass.states[this._entity]?.attributes.plant;
    const show = plant && showOf(plant, this._config);
    const seen = [plant, hass.locale, hass.language, ...(show?.extra || []).map((id) => hass.states[id])];
    if (!force && this._seen?.length === seen.length && this._seen.every((value, i) => value === seen[i])) return;
    this._seen = seen;
    this._none.hidden = !!plant;
    if (!plant) {
      this._tile?.el.remove();
      this._tile = null;
      this._none.textContent = this._ctx.t(plantsOf(hass).length ? "cardEmpty" : "cardNone");
      return;
    }
    if (!this._tile) {
      this._tile = this._parts.createTile(this._ctx, { can: (kind) => this._can(kind), on: { open: (el) => this._open(el), done: (kind, task, el) => this._done(kind, task, el) } });
      this.shadowRoot.append(this._tile.el);
    }
    this._tile.update(plant, show);
  }

  _button(kind) {
    const key = { water: "watered", feed: "fertilized" }[kind];
    return key && entityOf(this._hass, this._config.device_id, key);
  }

  // Für Umtopfen und eigene Aufgaben gibt es keine Knopf-Entität: das geht über das Panel und damit nur für Administratoren
  _can(kind) {
    return !!this._button(kind) || !!this._hass.user?.is_admin;
  }

  async _open(el) {
    // In der Vorschau des Karteneditors nicht
    if (this.preview || el.disabled) return;
    el.disabled = true;
    try {
      const { openWindow } = await import(`./window.js${V}`);
      const plant = viewOf(this._hass, this._config.device_id);
      if (plant) await openWindow(() => home() || this._hass, plant.id);
    } catch (err) {
      // Ohne Verbindung: der nächste Tipp versucht es nochmals
    } finally {
      el.disabled = false;
    }
  }

  async _done(kind, task, el) {
    if (this.preview || el.disabled) return;
    const plant = viewOf(this._hass, this._config.device_id);
    if (this._hass.user?.is_admin) return void await this._parts.markDone(this._ctx, plant, kind, task, el);
    if (kind === "water" && !await this._parts.reallyWatered(this._ctx, this.shadowRoot, plant)) return;
    el.disabled = true;
    try {
      await this._hass.callService("button", "press", { entity_id: this._button(kind) });
    } catch (err) {
      // Den Grund, etwa fehlende Rechte, zeigt Home Assistant selbst
    } finally {
      el.disabled = false;
    }
  }

  connectedCallback() {
    // "heute" wird um Mitternacht zu "gestern", auch ohne neuen Zustand
    clearInterval(this._clock);
    this._clock = setInterval(() => this._tile && this._draw(true), 30000);
    this._watch();
  }

  // "Rückgängig" erscheint und verschwindet, ohne dass sich ein Zustand ändert, auch wenn das Fenster darüber den Eintrag machte
  _watch() {
    this._unwatch?.();
    this._unwatch = this.isConnected ? this._parts?.watchDone(() => this._tile && this._draw(true)) : null;
  }

  disconnectedCallback() {
    this._unwatch?.();
    clearInterval(this._clock);
  }

  getCardSize() {
    return this._config?.show?.layout === "compact" ? 2 : 4;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }
}

// In der Kartenauswahl steht jede Pflanze einzeln. Jeder Eintrag braucht dort einen eigenen Typ; gespeichert wird immer "custom:open-plantbook-card" mit
// der gewählten Pflanze, weil Home Assistant die Vorgabe des Eintrags über seinen Typ legt.
function offer() {
  const cards = (window.customCards ||= []);
  const hass = home();
  const found = hass ? plantsOf(hass) : [];
  const entries = found.map(({ device_id, entity_id }) => {
    const type = `${TYPE}-${device_id}`;
    const config = { type: `custom:${TYPE}`, device_id };
    if (!customElements.get(type)) customElements.define(type, class extends PlantCard { static getStubConfig() { return config; } });
    return {
      type, name: hass.states[entity_id]?.attributes.plant?.name || hass.devices?.[device_id]?.name || say(hass, "cardName"), description: say(hass, "cardText"), preview: true,
      getEntitySuggestion: (now, id) => (now.entities?.[id]?.device_id === device_id ? { config } : null),
    };
  });
  if (!entries.length) entries.push({ type: TYPE, name: "Open Plantbook Panel", description: say(hass, "cardText"), preview: false });
  // Dieselbe Liste behalten: Home Assistant merkt sich sie beim Laden
  for (let i = cards.length - 1; i >= 0; i -= 1) if (cards[i].type.startsWith(TYPE)) cards.splice(i, 1);
  cards.push(...entries);
  return found.length > 0;
}

if (!customElements.get(TYPE)) {
  customElements.define(TYPE, PlantCard);
  // Kurz nach dem Laden stehen die Pflanzen noch nicht fest; später kann eine dazukommen, darum nochmals, bevor sich ein Fenster öffnet
  let tries = 0;
  const wait = () => { if (!offer() && (tries += 1) < 60) setTimeout(wait, 1000); };
  wait();
  window.addEventListener("show-dialog", offer, true);
}
