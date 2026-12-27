// Nachgestelltes Home Assistant mit erfundenen Daten: Zustände, Bereiche, Einstellungen und die Befehle der Integration. Für Panel und Karte.
const DAY = 86400000;
const params = new URLSearchParams(location.search);
export const ago = (days, minutes = 0) => new Date(Date.now() - days * DAY - minutes * 60000).toISOString();
const hex = (letter) => letter.repeat(32);
export const ID = { monstera: hex("a"), fig: hex("b"), pothos: hex("c"), olive: hex("d"), long: hex("e") };

const state = (id, value, attributes = {}) => [id, { entity_id: id, state: String(value), attributes }];
const sensor = (id, name, value, unit, device_class) => state(`sensor.${id}`, value, { friendly_name: name, unit_of_measurement: unit, device_class, state_class: "measurement" });
const pot = (n, area, [moisture, conductivity, temperature, light, battery]) => [
  sensor(`topf_${n}_feuchte`, `Topfsensor ${n} Bodenfeuchte`, moisture, "%", "moisture"), sensor(`topf_${n}_leitwert`, `Topfsensor ${n} Leitfähigkeit`, conductivity, "µS/cm", "conductivity"),
  sensor(`topf_${n}_temperatur`, `Topfsensor ${n} Temperatur`, temperature, "°C", "temperature"), sensor(`topf_${n}_licht`, `Topfsensor ${n} Helligkeit`, light, "lx", "illuminance"), sensor(`topf_${n}_akku`, `Topfsensor ${n} Akku`, battery, "%", "battery")];
const STATES = Object.fromEntries([
  ...pot(1, "wohnen", [14, 620, 21.4, 2400, 78]), ...pot(2, "wohnen", [38, 890, 21.2, 1800, 9]), ...pot(3, "balkon", ["unavailable", "unavailable", "unavailable", "unavailable", "unavailable"]), ...pot(4, "kueche", [41, 1240, 22.3, 5200, 92]),
  sensor("klima_temperatur", "Raumklima Temperatur", 21.8, "°C", "temperature"), sensor("klima_feuchte", "Raumklima Luftfeuchte", 46, "%", "humidity"), sensor("klima_co2", "Raumklima CO₂", 720, "ppm", "carbon_dioxide"), sensor("klima_akku", "Raumklima Akku", 71, "%", "battery"),
  sensor("eigenbau", "Eigenbau <b>roh</b>", 33, "%", undefined), state("light.lampe", "on", { friendly_name: "Pflanzenlampe" }), state("binary_sensor.fenster", "off", { friendly_name: "Fenster <i>Süd</i>", device_class: "window" }),
]);
const AREAS = { wohnen: { area_id: "wohnen", name: "Wohnzimmer" }, kueche: { area_id: "kueche", name: "Küche" }, balkon: { area_id: "balkon", name: "Balkon <u>oben</u>" } };
const METRIC = { feuchte: "moisture", leitwert: "conductivity", temperatur: "temperature", licht: "illuminance", akku: "battery" };
const SENSORS = Object.values(STATES).filter((s) => s.entity_id.startsWith("sensor.")).map((s) => {
  const [, n, what] = /^sensor\.topf_(\d)_(\w+)$/.exec(s.entity_id) || [];
  const klima = /^sensor\.klima_(\w+)$/.exec(s.entity_id)?.[1];
  const place = { 1: "wohnen", 2: "wohnen", 3: "balkon", 4: "kueche" }[n] || (klima && "wohnen");
  const fits = n ? (what === "temperatur" ? ["temperature", "soil_temperature"] : [METRIC[what]]) : klima ? [{ temperatur: "temperature", feuchte: "humidity", co2: "co2", akku: "battery" }[klima], ...(klima === "temperatur" ? ["soil_temperature"] : [])] : [];
  return { id: s.entity_id, name: s.attributes.friendly_name, device_id: n ? `topf${n}` : klima ? "klima" : null, device: n ? `Topfsensor ${n}` : klima ? "Raumklima" : null, area_id: place || null, area: place ? AREAS[place].name : null, fits, unit: s.attributes.unit_of_measurement };
});

const NOTIFY = [
  { id: "notify.mobile_app_pixel_kim", name: "Pixel <b>Kim</b>", phone: true, owner: "Kim", owner_id: "k".repeat(32) }, { id: "notify.mobile_app_iphone_alex", name: "iPhone Alex", phone: true, owner: "Alex", owner_id: "a".repeat(32) },
  { id: "notify.mobile_app_tablet", name: "Tablet", phone: true, owner: null, owner_id: null }, { id: "notify.group_all_mobile", name: "Group all mobile", phone: false, owner: null, owner_id: null },
];

const DEF = { moisture: [20, 60], conductivity: [350, 2000], soil_temperature: [12, 30], temperature: [15, 30], humidity: [40, 80], illuminance: [1000, 30000], co2: [400, 1500] };
const DESIGN = { layout: "full", image: true, latin: true, units: true, bars: 2, ring: "moisture", ring_style: "level", order: [...Object.keys(DEF), "watered", "due"], hide: ["soil_temperature", "co2"], battery: "low", water: "due" };
const rule = (low, high, hours) => ({ low, high, hours });
const HOUSE = {
  defaults: {
    recipients: { list: [] },
    rules: { moisture: rule(true, true, 2), conductivity: rule(true, false, 24), soil_temperature: rule(false, false, 6), temperature: rule(true, true, 1), humidity: rule(false, false, 24), illuminance: rule(false, false, 48), co2: rule(false, false, 6), battery: { on: true, below: 15 }, lost: { on: true, hours: 12 }, ...Object.fromEntries(["water", "feed", "repot", "cut", "own"].map((kind) => [`task_${kind}`, { on: true }])) },
    repeat: { on: true, hours: 24, times: 3 }, text: { parts: [], image: true }, show: DESIGN,
  },
  times: { at: ["09:00", "18:00"], urgent: true, quiet: true, quiet_from: "21:30", quiet_to: "07:30", bundle: true, snooze: 3 },
  people: {}, general: { translate: false, entity: "", lang: "de" },
};
const AI = [{ id: "ai_task.beispiel", name: "Beispiel <b>KI</b>" }];
// show: Farbe und Zusatzwerte; nennt es auch Kartendesign, hat die Pflanze ein eigenes
const plant = (name, more = {}) => {
  const { color = "#3f8f4f", extra = [], ...design } = more.show || {};
  const sensors = more.sensors || {};
  return { name, species: null, picture: { from: "none", url: "", file: "", pos: [50, 50] }, battery: [], tasks: [], detect: true, detect_auto: true, detect_points: 10, detect_confirm: 3, ...more, sensors, limits: { ...Object.fromEntries(Object.keys(sensors).map((k) => [k, [...DEF[k]]])), ...more.limits }, show: { color, extra }, own: { ...more.own, ...(Object.keys(design).length && { show: { ...structuredClone(DESIGN), ...design } }) } };
};
const species = (latin, common) => ({ pid: "", latin, common, image: "", image_source: "", image_license: "", limits: {}, care: {} });
const BOOK = Object.fromEntries([["monstera erfunden", "Monstera erfunden", "Fensterblatt", [15, 55]], ["monstera klein", "Monstera klein", "", [25, 65]], ["pilea erfunden", "Pilea <b>erfunden</b>", "Ufopflanze", [18, 50]]].map(([pid, latin, common, moisture]) => [pid, {
  pid, latin, common, image: "/local/bild.svg", image_source: "Erfundene Quelle", image_license: "CC0", limits: { moisture, temperature: [12, 32] }, care: { watering: "Wenn die Erde <i>trocken</i> ist.", sunlight: "Hell, ohne Mittagssonne." } }]));
const from = (n) => ({ moisture: `sensor.topf_${n}_feuchte`, conductivity: `sensor.topf_${n}_leitwert`, illuminance: `sensor.topf_${n}_licht` });
const ROOM = { temperature: "sensor.klima_temperatur", humidity: "sensor.klima_feuchte" };
export const task = (letter, kind, every, name = "") => ({ id: letter.repeat(32), kind, every, name, pause: false });

export class House {
  constructor() {
    this.language = params.get("lang") || "de";
    this.admin = params.get("admin") !== "0";
    this.case = params.get("case") || "plants";
    this.fahrenheit = params.has("f");
    this.states = { ...STATES };
    this.areas = AREAS;
    this.entities = {};
    this.calls = [];
    this.added = 0;
    this.fail = {};
    this.book = { account: params.get("book") !== "0", failed: false, until: null };
    this.loaded = [];
    this.subscribers = new Set();
    this.most = 0; // so viele Abos gab es höchstens gleichzeitig
    this.connection = this.connect();
    this.listeners = new Set();
    this.house = structuredClone(HOUSE);
    this.groups = [];
    this.seats = { [ID.monstera]: "wohnen", [ID.fig]: "wohnen", [ID.pothos]: "wohnen", [ID.olive]: "balkon", [ID.long]: null };
    this.plants = this.case === "empty" ? {} : {
      [ID.monstera]: plant("Monstera <b>EG</b>", { species: species("Monstera deliciosa", "Fensterblatt"), sensors: { ...from(1), ...ROOM }, battery: ["sensor.topf_1_akku", "sensor.klima_akku"], tasks: [task("1", "feed", 30)], show: { battery: "always" } }),
      [ID.fig]: plant("Geigenfeige", { species: species("Ficus lyrata", ""), sensors: { ...from(2), ...ROOM }, battery: ["sensor.topf_2_akku"], show: { color: "#0d9488", extra: ["light.lampe", "binary_sensor.fenster"] } }),
      [ID.pothos]: plant("Efeutute", { tasks: [task("2", "water", 7), task("3", "own", 14, "Blätter <i>abwischen</i>")], show: { color: "#d97706", layout: "compact" } }),
      [ID.olive]: plant("Olivenbaum", { sensors: from(3), show: { color: "#64748b" } }),
      [ID.long]: plant("Donaudampfschifffahrtsgesellschaftskapitänspflanze im Treppenhaus", { sensors: from(4), show: { color: "#db2777" } }),
    };
    if (this.case === "demo") this.demo();
    this.order = Object.keys(this.plants);
    this.areaOrder = [];
    this.done = { [ID.monstera]: { watered: ago(9), tasks: { [hex("1")]: ago(12) } }, [ID.fig]: { watered: ago(1) }, [ID.pothos]: { watered: ago(8), tasks: { [hex("2")]: ago(8), [hex("3")]: ago(2) } } };
    this.logs = { [ID.monstera]: [
      { id: "l1", at: ago(40), kind: "added", data: {}, who: "Kim" }, { id: "l2", at: ago(12), kind: "fertilized", data: { how: "message" }, who: "Kim" }, { id: "l3", at: ago(9), kind: "watered", data: { how: "sensor", from: 12, to: 48, count: 4 } },
      { id: "l4", at: ago(3), kind: "start", data: { reason: "lost", metrics: ["moisture", "conductivity"] } }, { id: "l5", at: ago(2), kind: "end", data: { reason: "lost" } }, { id: "l6", at: ago(1), kind: "start", data: { reason: "moisture_low", value: 19, limit: 20 } },
      { id: "l7", at: ago(0.5), kind: "start", data: { reason: "battery", value: 11 } }, { id: "l8", at: ago(0.1), kind: "end", data: { reason: "battery", value: 78 } },
    ] };
    // Bilder für die Doku: eine Pflanze, die austrocknet und gegossen wird
    if (this.case === "demo") this.logs[ID.monstera].push(...[17, 26, 34].map((d) => ({ id: `d${d}`, at: ago(d), kind: "watered", data: { how: "sensor", from: 15, to: 50, count: 4 } })));
    this.rename();
  }
  dry(at) {
    const days = (Date.now() - at) / DAY;
    const last = [9, 17, 26, 34, 43].find((d) => d >= days);
    return 52 - (last - days) * 4.2;
  }

  // Gefällige Beispiele für die Bilder in README und Handbuch (shots.mjs)
  demo() {
    const en = this.language !== "de";
    const say = (de, eng) => (en ? eng : de);
    const own = (name) => ({ picture: { from: "url", url: `/local/demo/${name}.svg`, file: "", pos: [50, 50] } });
    this.areas = { wohnen: { area_id: "wohnen", name: say("Wohnzimmer", "Living room") }, kueche: { area_id: "kueche", name: say("Küche", "Kitchen") }, balkon: { area_id: "balkon", name: say("Balkon", "Balcony") } };
    Object.assign(AREAS, this.areas);
    if (en) {
      const words = { Topfsensor: "Pot sensor", Raumklima: "Room climate", Bodenfeuchte: "soil moisture", Leitfähigkeit: "conductivity", Temperatur: "temperature", Helligkeit: "light", Luftfeuchte: "humidity", Akku: "battery" };
      const turn = (text) => Object.entries(words).reduce((now, [de, eng]) => now.replace(de, eng), text);
      for (const x of Object.values(this.states)) this.states[x.entity_id] = { ...x, attributes: { ...x.attributes, friendly_name: turn(x.attributes.friendly_name) } };
      for (const x of SENSORS) Object.assign(x, { name: turn(x.name), device: x.device && turn(x.device), area: x.area_id && AREAS[x.area_id].name });
    }
    for (const [id, value] of [["topf_3_feuchte", 44], ["topf_3_leitwert", 760], ["topf_3_licht", 21400], ["topf_3_akku", 64], ["topf_2_akku", 81]]) this.states[`sensor.${id}`] = { ...this.states[`sensor.${id}`], state: String(value) };
    for (const [id, name] of [["notify.mobile_app_pixel_kim", "Pixel Kim"], ["notify.group_all_mobile", "Group all mobile"]]) NOTIFY.find((x) => x.id === id).name = name;
    this.plants = {
      [ID.monstera]: plant("Monstera", { species: species("Monstera deliciosa", say("Fensterblatt", "Swiss cheese plant")), sensors: { ...from(1), ...ROOM }, battery: ["sensor.topf_1_akku"], tasks: [task("1", "feed", 30)], show: { battery: "always" }, ...own("monstera") }),
      [ID.fig]: plant(say("Geigenfeige", "Fiddle-leaf fig"), { species: species("Ficus lyrata", ""), sensors: { ...from(2), ...ROOM }, battery: ["sensor.topf_2_akku"], show: { color: "#0d9488", battery: "always" }, ...own("fig") }),
      [ID.pothos]: plant(say("Ufopflanze", "Chinese money plant"), { species: species("Pilea peperomioides", ""), sensors: from(4), show: { color: "#db6a86" }, ...own("pilea") }),
      [ID.olive]: plant(say("Olivenbaum", "Olive tree"), { species: species("Olea europaea", ""), sensors: from(3), battery: ["sensor.topf_3_akku"], show: { color: "#4b83a6" }, ...own("olive") }),
      [ID.long]: plant(say("Kaktus", "Cactus"), { species: species("Echinopsis", ""), tasks: [task("2", "water", 21)], show: { color: "#d97706" }, ...own("cactus") }),
    };
    this.seats = { [ID.monstera]: "wohnen", [ID.fig]: "wohnen", [ID.pothos]: "kueche", [ID.olive]: "balkon", [ID.long]: "kueche" };
    this.groups = [{ id: hex("f"), name: say("Haushalt", "Household"), phones: ["notify.mobile_app_pixel_kim", "notify.mobile_app_iphone_alex"] }];
    this.house.defaults.recipients.list = [`group:${hex("f")}`];
  }

  // Jede Pflanze hat ihren Sensor "Karte" und ihre zwei Knöpfe
  rename() {
    for (const id of Object.keys(this.plants)) {
      for (const [domain, key] of [["sensor", "card"], ["button", "watered"], ["button", "fertilized"]]) {
        const entity_id = `${domain}.plant_${id.slice(0, 4)}_${key}`;
        this.entities[entity_id] = { entity_id, platform: "open_plantbook_panel", device_id: `device-${id[0]}`, translation_key: key };
      }
      this.states[`sensor.plant_${id.slice(0, 4)}_card`] = { entity_id: `sensor.plant_${id.slice(0, 4)}_card`, state: this.plants[id].name, attributes: { plant: this.view(id) } };
    }
  }

  view(id) {
    const p = this.plants[id];
    const rules = { ...this.house.defaults.rules, ...p.own.rules };
    const value = (entity) => { const s = this.states[entity]; const v = Number(s?.state); return s && s.state !== "unavailable" && Number.isFinite(v) ? v : null; };
    const readings = {};
    for (const [k, entity] of Object.entries(p.sensors)) {
      const v = value(entity);
      const [min, max] = p.limits[k];
      readings[k] = { entity, value: v, min, max, is: v === null ? "lost" : v < min ? "low" : v > max ? "high" : "ok" };
    }
    const battery = p.battery.map((entity) => ({ entity, value: value(entity) }));
    const problems = Object.keys(DEF).filter((k) => ["low", "high"].includes(readings[k]?.is) && rules[k][readings[k].is]).map((k) => `${k}_${readings[k].is}`);
    const lost = Object.keys(readings).filter((k) => readings[k].is === "lost");
    const done = this.done[id] || {};
    const tasks = p.tasks.map((x) => { const last = done.tasks?.[x.id] || ago(0); const start = done.starts?.[x.id] || null; const next = this.next(x, last, start); return { ...x, last, start, next, due: Date.parse(next) <= Date.now() }; }).sort((a, b) => a.next.localeCompare(b.next));
    return structuredClone({
      id, name: p.name, area_id: this.seats[id], area: AREAS[this.seats[id]]?.name || null, species: p.species && { ...Object.fromEntries(Object.entries(p.species).filter(([k]) => k !== "limits")), ...(this.translated(p.species) && { translated: this.translated(p.species) }) }, picture: p.picture, show: { ...(p.own.show || this.house.defaults.show), ...p.show }, readings, battery,
      weak: battery.some((b) => b.value !== null && b.value < 15), status: problems.length ? "problem" : lost.length ? "no_data" : "ok", problems, lost, tasks, watered: done.watered || null, fertilized: done.fertilized || null, dry: this.dryOf(id, readings.moisture),
    });
  }

  // Wie next_at in tracker.py, hier in Weltzeit
  next({ every, pause }, last, start) {
    const at = start ? Date.parse(start) : Date.parse(last) + every * DAY;
    const seen = new Date(Math.max(at, Date.now()));
    return new Date(pause ? Math.max(at, Date.UTC(seen.getUTCFullYear() + (seen.getUTCMonth() >= 10 ? 1 : 0), 2, 1)) : at).toISOString();
  }

  // Geschätzte Tage bis zum Giessen: hier einfach fester Verlust je Tag
  dryOf(id, r) {
    const rate = this.rates?.[id] ?? 3.2;
    const days = (share) => Math.round(((r.value - r.min) / rate) * share * 10) / 10;
    return r && r.value > r.min && rate ? { days: days(1), ...(!this.older && { low: days(0.7), high: days(1.4) > 60 ? null : days(1.4) }), rate } : null;
  }

  // Wie der Server: übersetzt wird je Art einmal, sobald es eingeschaltet ist
  translated(species) {
    const { translate, lang } = this.house.general;
    return translate && this.tips?.has(species.latin) ? { lang, care: Object.fromEntries(Object.keys(species.care).map((key) => [key, `Übersetzt <b>${key}</b>`])) } : null;
  }

  care() {
    const missing = this.house.general.translate ? new Set(Object.values(this.plants).filter((p) => Object.keys(p.species?.care || {}).length && !this.translated(p.species)).map((p) => p.species.latin)) : new Set();
    return { missing: missing.size, busy: false, problem: missing.size ? this.aiProblem || null : null };
  }

  translate() {
    if (!this.aiProblem) this.tips = new Set(Object.values(this.plants).map((p) => p.species?.latin));
    this.publish();
  }

  snapshot() {
    const plants = this.order.map((id) => ({ ...this.view(id), ...(this.admin && { options: structuredClone(this.plants[id]) }) }));
    return { plants, areas: [...this.areaOrder], version: "9.8.7", admin: this.admin, water: true, ...(this.admin && { groups: structuredClone(this.groups), house: structuredClone(this.house), book: { ...this.book }, care: this.care() }) };
  }

  publish() {
    this.rename();
    for (const send of this.subscribers) send(this.snapshot());
    this.changed();
  }

  // Wie Home Assistant: bei jeder Änderung ein neues hass
  changed() {
    this.states = { ...this.states };
    for (const listener of this.listeners) listener();
  }

  set(id, value) {
    this.states[id] = { ...this.states[id], state: String(value) };
    this.publish();
  }

  history(entity, start) {
    const list = [];
    for (let at = Date.parse(start); at < Date.now(); at += 1800000) list.push({ s: String(Math.round((30 + 15 * Math.sin(at / 9e6)) * 10) / 10), lu: at / 1000 });
    if (list.length > 60) list[50].s = "unavailable";
    return { [entity]: list };
  }

  answer(msg) {
    const name = msg.type.replace("open_plantbook_panel/", "");
    const own = {
      choices: () => ({ sensors: SENSORS, notify: params.get("phones") === "0" ? [] : NOTIFY, ai: params.get("ai") === "0" ? [] : AI, factory: structuredClone(HOUSE) }),
      save_house: () => { if (this.foreign) { this.foreign = false; throw { code: "conflict" }; } this.house = structuredClone(msg.house); if (this.house.general.translate) setTimeout(() => this.translate(), 300); },
      follow_design: () => { for (const id of msg.plant_ids) delete this.plants[id].own.show; },
      translate: () => { this.translate(); },
      save_group: () => { this.groups = [...this.groups.filter((g) => g.id !== msg.group.id), structuredClone(msg.group)]; return { id: msg.group.id }; },
      delete_group: () => {
        const without = (block) => { block.list = block.list.filter((id) => id !== `group:${msg.group_id}`); };
        this.groups = this.groups.filter((g) => g.id !== msg.group_id);
        without(this.house.defaults.recipients);
        for (const p of Object.values(this.plants)) if (p.own.recipients) without(p.own.recipients);
      },
      preview: () => {
        const { plant: p } = msg;
        const { parts } = p.own.text || this.house.defaults.text;
        const has = !!p.sensors.moisture;
        const say = (de, en) => (this.language === "de" ? de : en);
        const pieces = { sentence: has ? say("Bodenfeuchte 14 %, Soll 20–60 %.", "Soil moisture 14 %, target 20–60 %.") : say("Giessen ist fällig.", "Watering is due."), plant: p.name, area: AREAS[msg.area_id]?.name || null, value: has ? "14 %" : null, target: has ? "20–60 %" : null, watered: say("vor 9 Tagen", "9 days ago") };
        return { title: `${p.name}: ${has ? say("Braucht Wasser", "Needs water") : say("Giessen fällig", "Watering due")}`, message: parts.length ? parts.map((x) => (typeof x === "string" ? x : pieces[x.key] || "")).join("") : pieces.sentence, actions: [say("Gegossen", "Watered"), say("Später erinnern", "Remind me later")], pieces };
      },
      test_plant: () => {
        const { list } = msg.plant.own.recipients || this.house.defaults.recipients;
        const all = [...new Set(list.flatMap((id) => this.groups.find((g) => `group:${g.id}` === id)?.phones || [id]))];
        return { results: all.map((id) => ({ name: NOTIFY.find((x) => x.id === id)?.name || id, result: this.dead === id ? "failed" : "ok" })) };
      },
      test_target: () => ({ results: [{ name: NOTIFY.find((x) => x.id === msg.target).name, result: this.dead === msg.target ? "failed" : "ok" }] }),
      log: () => {
        const last = {};
        for (const e of this.logs[msg.plant_id] || []) if (["watered", "fertilized", "done"].includes(e.kind)) last[`${e.kind}${e.data.task || ""}`] = e.id;
        return { entries: (this.logs[msg.plant_id] || []).map(({ who, before, ...entry }) => ({ ...entry, ...(this.admin && who && { who }), ...((this.admin || entry.kind === "watered") && Object.values(last).includes(entry.id) && { undo: true }) })) };
      },
      // f, g, h und so weiter: Jede neue Pflanze hat eine eigene Kennung, schon im ersten Zeichen (siehe rename)
      add_plant: () => { const id = hex(String.fromCharCode(102 + this.added++)); this.plants[id] = structuredClone(msg.plant); this.order.push(id); this.seats[id] = msg.area_id; return { id }; },
      save_plant: () => { if (this.foreign) { this.foreign = false; throw { code: "conflict" }; } this.plants[msg.plant_id] = structuredClone(msg.plant); if ("area_id" in msg) this.seats[msg.plant_id] = msg.area_id; },
      save_task: () => {
        const holders = Object.keys(this.plants).filter((id) => this.plants[id].tasks.some((x) => x.id === msg.task.id));
        if (this.foreignTask && msg.base) { this.foreignTask = false; throw { code: "conflict" }; }
        for (const [id, p] of Object.entries(this.plants)) {
          const had = holders.includes(id);
          p.tasks = msg.plant_ids.includes(id) ? (had ? p.tasks.map((x) => (x.id === msg.task.id ? { ...msg.task } : x)) : [...p.tasks, { ...msg.task }]) : p.tasks.filter((x) => x.id !== msg.task.id);
          if (msg.start && msg.plant_ids.includes(id) && (msg.move || !had)) ((this.done[id] ||= {}).starts ||= {})[msg.task.id] = `${msg.start}T00:00:00.000Z`;
        }
      },
      remove_plant: () => { delete this.plants[msg.plant_id]; this.order = this.order.filter((id) => id !== msg.plant_id); },
      save_order: () => { this.order = [...this.order.filter((id) => !msg.plant_ids.includes(id)), ...msg.plant_ids]; },
      save_areas: () => { this.areaOrder = [...this.areaOrder.filter((id) => !msg.area_ids.includes(id)), ...msg.area_ids]; },
      done: () => {
        const at = msg.at || ago(0);
        const now = (this.done[msg.plant_id] ||= {});
        const before = structuredClone(now);
        if (msg.kind === "water") now.watered = at;
        for (const x of this.plants[msg.plant_id].tasks) if (x.id === msg.task_id || (!msg.task_id && x.kind === msg.kind)) { (now.tasks ||= {})[x.id] = at; delete now.starts?.[x.id]; }
        const entry_id = `n${this.calls.length}`;
        (this.logs[msg.plant_id] ||= []).push({ id: entry_id, before, at: ago(0), kind: { water: "watered", feed: "fertilized" }[msg.kind] || "done", data: { how: "panel", ...(msg.kind !== "water" && msg.kind !== "feed" && { task: msg.kind }), ...(msg.at && { earlier: msg.at }) }, who: "Kim" });
        return { entry_id, at: ago(0) };
      },
      learn_threshold: () => (this.unknown ? { points: null, count: 0, from: null, to: null, wobble: null, at: null, usual: 10 } : { points: 13, count: 9, from: 26, to: 34, wobble: null, at: ago(msg.again ? 0 : 0.2), usual: 10 }),
      find_waterings: () => ({ points: 13, auto: true, learned: true, since: ago(60), found: this.unknown ? [] : [[14, 22, 51], [20.4, 18, 47], [29, 21, 38]].filter(([d]) => !(this.logs[msg.plant_id] || []).some((e) => e.kind === "watered" && Math.abs(Date.parse(e.data.earlier || e.at) - Date.parse(ago(d))) < DAY / 2)).map(([d, from, to]) => ({ at: ago(d), from, to })) }),
      export: () => {
        const at = (days) => Math.round(Date.parse(ago(days)) / 1000);
        const known = (this.logs[msg.plant_id] || []).filter((e) => e.kind === "watered");
        return {
          species: "Ficus lyrata", limits: { moisture: [20, 60] }, detect: { on: true, auto: true, points: 10, confirm: 3 }, moisture: this.unknown ? [] : [[at(60), 24], [at(1), 40]], single_from: at(30), climate: {},
          events: known.map((e) => ({ at: Math.round(Date.parse(e.data.earlier || e.at) / 1000), kind: "watered", how: e.data.how })),
          rises: this.unknown ? [] : [[3, 22, 51, true, "yes"], [14, 34, 41, false, null], [29, 21, 38, true, null]].map(([d, from, to, sure, mark]) => ({ at: at(d), from, to, sure, mark })),
        };
      },
      add_waterings: () => {
        for (const { at, from, to } of msg.items) (this.logs[msg.plant_id] ||= []).push({ id: `h${at}`, at: ago(0), kind: "watered", data: { how: "history", earlier: at, from, to }, who: "Kim" });
        return { added: msg.items.length };
      },
      undo: () => {
        const entry = this.logs[msg.plant_id].find((e) => e.id === msg.entry_id);
        if (!entry) throw { code: "cannot_undo" };
        if (entry.before) this.done[msg.plant_id] = entry.before;
        this.logs[msg.plant_id] = this.logs[msg.plant_id].filter((e) => e !== entry);
      },
      book_search: () => {
        const words = msg.text.toLowerCase().split(/\s+/).filter(Boolean);
        const all = Object.values(BOOK).filter((x) => words.every((w) => `${x.latin} ${x.common}`.toLowerCase().includes(w)));
        const live = msg.text.length >= 3 && this.book.account && !this.book.until;
        const problem = msg.text.length < 3 || live ? null : this.book.account ? "rate_limited" : "no_account";
        return { items: (live ? all : all.filter((x) => this.loaded.includes(x.pid))).map(({ pid, latin, common, image }) => ({ pid, latin, common, image })), known: msg.text.length < 3, problem, ...this.book };
      },
      book_species: () => { if (!this.book.account) throw { code: "no_account" }; this.loaded.push(msg.pid); return { species: structuredClone(BOOK[msg.pid]) }; },
      "auth/sign_path": () => ({ path: `/bild.svg?authSig=x&path=${encodeURIComponent(msg.path)}` }),
      "history/history_during_period": () => this.history(msg.entity_ids[0], msg.start_time),
      "recorder/statistics_during_period": () => {
        const list = [];
        for (let at = Date.parse(msg.start_time); at < Date.now(); at += msg.period === "day" ? DAY : 3600000) { const mean = this.case === "demo" && /feuchte/.test(msg.statistic_ids[0]) ? this.dry(at) : 40 + 12 * Math.sin(at / 2e8); list.push({ start: at, end: at + 3600000, mean, min: mean - 3, max: mean + 3 }); }
        // Kurze Ausschläge innerhalb einer Stunde: im Mittel nicht zu sehen
        for (const { back, ...peak } of this.spikes || []) { const hit = list.find((x) => x.end >= Date.now() - back * DAY); if (back * DAY < Date.now() - Date.parse(msg.start_time)) Object.assign(hit, peak); }
        return { [msg.statistic_ids[0]]: this.noStatistics ? [] : list };
      },
    };
    if (!own[name]) throw { code: "unknown_command" };
    const free = ["log", "auth/sign_path", "history/history_during_period", "recorder/statistics_during_period"];
    if (!this.admin && !free.includes(name) && !(name === "done" && msg.kind === "water" && !msg.at) && !(name === "undo" && this.logs[msg.plant_id].some((e) => e.id === msg.entry_id && e.kind === "watered"))) throw { code: "unauthorized" };
    const result = own[name]();
    // Bei Gruppen und Standardwerten kommt der neue Stand erst nach der Antwort, wie es in Home Assistant vorkommt
    if (/_(house|group)$/.test(name)) setTimeout(() => this.publish(), 150);
    else if (/^(add|save|remove|done|undo|follow)/.test(name)) this.publish();
    return result;
  }

  // Verhält sich wie home-assistant-js-websocket 9.9: Nach dem Wiederverbinden abonniert es einmal selbst neu, ein Fehler dabei geht verloren
  connect() {
    const house = this;
    const known = new Set();
    const events = { ready: new Set(), disconnected: new Set() };
    const connection = {
      async subscribeMessage(send, msg, options = {}) {
        const again = options.resubscribe === false ? null : () => connection.subscribeMessage(send, msg, options);
        if (house.case === "error") throw { code: "not_loaded", message: "Interner Text" };
        if (house.away || msg.type !== "open_plantbook_panel/subscribe") throw { code: "unknown_command" };
        const info = { again, stop: () => { known.delete(info); house.subscribers.delete(send); } };
        known.add(info);
        house.subscribers.add(send);
        house.most = Math.max(house.most, house.subscribers.size);
        send(house.snapshot());
        return () => info.stop();
      },
      addEventListener: (type, listener) => events[type].add(listener),
      removeEventListener: (type, listener) => events[type].delete(listener),
      listening: () => events.ready.size + events.disconnected.size,
      // Home Assistant startet neu: Die Verbindung steht wieder, bevor die Integration geladen ist
      restart() {
        const old = [...known];
        known.clear();
        house.subscribers.clear();
        house.away = true;
        for (const listener of [...events.disconnected]) listener(connection);
        for (const info of old) if (info.again) info.again().then((stop) => { info.stop = stop; }, () => {});
        for (const listener of [...events.ready]) listener(connection);
      },
    };
    return connection;
  }

  hass() {
    const house = this;
    return {
      locale: { language: this.language, time_format: "language", number_format: "language", time_zone: "local" }, language: this.language, dockedSidebar: "docked", kioskMode: false, themes: { darkMode: params.get("theme") === "dark" },
      config: { time_zone: "Europe/Zurich", unit_system: { temperature: this.fahrenheit ? "°F" : "°C" } }, user: { is_admin: this.admin }, areas: this.areas, states: this.states, entities: this.entities, devices: {},
      formatEntityState: (s) => `${{ on: "Ein", off: "Zu" }[s.state] || s.state}${s.attributes.unit_of_measurement ? ` ${s.attributes.unit_of_measurement}` : ""}`,
      connection: this.connection,
      async callWS(sent) {
        // Wie in echt zählt der Stand beim Senden, nicht der bei der Antwort
        const msg = structuredClone(sent);
        house.calls.push(structuredClone(msg));
        await new Promise((ok) => setTimeout(ok, house.slow || 20));
        const name = msg.type.replace("open_plantbook_panel/", "");
        if (house.fail[name]) throw { code: house.fail[name], message: "Interner Text" };
        return house.answer(msg);
      },
      async callService(domain, service, data) { house.calls.push({ type: "service", service: `${domain}.${service}`, ...data }); if (house.fail.service) throw { code: "unauthorized" }; },
      async fetchWithAuth(path, init) {
        house.calls.push({ type: "fetch", path, method: init?.method, size: init?.body?.size });
        house.sent = init?.body;
        await new Promise((ok) => setTimeout(ok, house.slow || 0));
        const error = house.fail.fetch;
        return new Response(JSON.stringify(error ? { error } : { file: hex("9") }), { status: error ? 400 : 200 });
      },
    };
  }
}
