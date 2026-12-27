// Editor der Dashboard-Karte: Pflanze wählen, dann "Wie im Panel" oder eine eigene Anzeige nur für diese Karte. Die Vorschau zeigt Home Assistant daneben.
const V = new URL(import.meta.url).search;
const { startTo } = await import(`./frame.js${V}`);
const { styles: { STYLES }, ui: { h, chips, field }, context: { panelContext }, parts: { displayPart, info, section } } = await startTo("parts", V);

class PlantCardEditor extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `${STYLES}\n:host { display: block; height: auto; padding: 0; }`;
    this._body = h("div");
    root.append(style, this._body);
    this._ctx = panelContext({ root, hass: () => this._hass, data: () => null });
  }

  setConfig(config) {
    // Die eigene Änderung kommt sofort zurück: nur bei einer fremden (etwa aus dem Code-Editor) neu zeichnen
    const foreign = JSON.stringify(config) !== JSON.stringify(this._config);
    this._config = structuredClone(config);
    if (foreign) this._draw();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    this.style.colorScheme = hass.themes?.darkMode ? "dark" : "light";
    if (first) this._draw();
  }

  _plants() {
    return Object.values(this._hass.entities || {}).filter((e) => e.platform === "open_plantbook_panel" && e.translation_key === "card" && e.device_id)
      .map((e) => ({ device: e.device_id, plant: this._hass.states[e.entity_id]?.attributes.plant })).filter((x) => x.plant).sort((a, b) => a.plant.name.localeCompare(b.plant.name));
  }

  _changed(redraw) {
    this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: structuredClone(this._config) } }));
    if (redraw) this._draw();
  }

  _draw() {
    if (!this._hass || !this._config) return;
    const { t } = this._ctx;
    const plants = this._plants();
    if (!plants.length) return void this._body.replaceChildren(info(t("cardNone")));
    const found = plants.find((x) => x.device === this._config.device_id);
    const select = h("select", { class: "pb-select pb-wide", "aria-label": t("cardPlant"), "data-key": "plant", onchange: () => { this._config.device_id = select.value; this._changed(true); } },
      !found && h("option", { value: "" }, "–"), plants.map(({ device, plant }) => h("option", { value: device }, plant.area ? `${plant.name} (${plant.area})` : plant.name)));
    select.value = found ? found.device : "";
    const own = this._config.show && found ? { ...structuredClone(found.plant.show), ...this._config.show } : null;
    this._body.replaceChildren(field(t("cardPlant"), select),
      found ? section("show", t("cardShow"), "", chips({ label: t("cardShow"), value: own ? "own" : "panel", items: [{ id: "panel", label: t("cardLikePanel") }, { id: "own", label: t("cardOwn") }], onChange: (v) => {
        if (v === "own") this._config.show = structuredClone(found.plant.show);
        else delete this._config.show;
        this._changed(true);
      } })) : "",
      h("div", { class: "pb-db pb-flat" }, own ? displayPart(this._ctx, found.plant, own, () => { this._config.show = own; this._changed(false); }) : ""));
  }
}
if (!customElements.get("open-plantbook-card-editor")) customElements.define("open-plantbook-card-editor", PlantCardEditor);
