// Messwerte, Zahlen, Einheiten und Zeiten: was Kachel, Fenster und Karte gemeinsam brauchen.
const V = new URL(import.meta.url).search;
const { translate } = await import(`./strings.js${V}`);

export const DAY = 86400000;
// low, high, def: gleich wie METRICS in const.py (Test). from, to: Bereich der Regler, Werte darüber lassen sich eintippen
export const METRICS = {
  moisture: { icon: "soil", unit: "%", color: "#2563eb", where: "soil", low: 0, high: 100, def: [20, 60], step: 1, from: 0, to: 100, digits: 1 },
  conductivity: { icon: "bolt", unit: "μS/cm", color: "#a16207", where: "soil", low: 0, high: 20000, def: [350, 2000], step: 10, from: 0, to: 3000, digits: 0 },
  soil_temperature: { icon: "soiltemp", unit: "°C", color: "#b45309", where: "soil", low: -40, high: 80, def: [12, 30], step: 0.5, from: -10, to: 45, digits: 1 },
  temperature: { icon: "temp", unit: "°C", color: "#dc2626", where: "room", low: -40, high: 80, def: [15, 30], step: 0.5, from: -10, to: 45, digits: 1 },
  humidity: { icon: "humid", unit: "%", color: "#0891b2", where: "room", low: 0, high: 100, def: [40, 80], step: 1, from: 0, to: 100, digits: 1 },
  illuminance: { icon: "sun", unit: "lx", color: "#ca8a04", where: "room", low: 0, high: 200000, def: [1000, 30000], step: 10, from: 0, to: 100000, digits: 0 },
  co2: { icon: "co2", unit: "ppm", color: "#64748b", where: "room", low: 0, high: 20000, def: [400, 1500], step: 10, from: 300, to: 3000, digits: 0 },
};
export const NAMES = Object.keys(METRICS);
export const TASKS = { water: ["can", "#2563eb", 7], feed: ["feed", "#a16207", 30], repot: ["pot", "#b45309", 730], cut: ["cut", "#7c3aed", 180], own: ["check", "#0f766e", 14] };

// Was an der Karte immer zur einzelnen Pflanze gehört, gleich wie SHOW in settings.py (Test). Alles andere ist Kartendesign mit Standard
export const SHOW = { extra: [], color: "#3f8f4f" };
export const COLORS = ["#3f8f4f", "#0d9488", "#2563eb", "#9333ea", "#db2777", "#d97706", "#64748b"];
// Tag, an dem eine Aufgabe das nächste Mal fällig ist, wie next_at in tracker.py: mit Winterpause nie von November bis Februar. day: selbst gewählter Termin
export function nextOf(ctx, { last, start, every, pause }, day = start ? ctx.dayOf(start) : ctx.dayOf(last) + every) {
  let at = day;
  if (pause) {
    const seen = new Date(Math.max(at, ctx.dayOf(Date.now())) * DAY);
    at = Math.max(at, Date.UTC(seen.getUTCFullYear() + (seen.getUTCMonth() >= 10 ? 1 : 0), 2, 1) / DAY);
  }
  // Mittag in Greenwich ist fast überall derselbe Tag; wo nicht, einen halben zurück
  const noon = (at + 0.5) * DAY;
  return new Date(noon - (ctx.dayOf(noon) - at) * (DAY / 2)).toISOString();
}
export const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
// Object.is für verschachtelte Werte: Reihenfolge der Schlüssel zählt nicht
const sorted = (value) => (Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value);
export const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// Zahlenformat aus dem Profil des Benutzers in Home Assistant
const NUMBERS = { comma_decimal: "en-US", decimal_comma: "de", space_comma: "fr", quote_decimal: "de-CH", none: "en-US" };
// Ein Formatierer kostet rund 0.1 ms. Nur für einen Durchgang behalten: die Zeitzone des Geräts kann wechseln
const FORMATS = new Map();
const cached = (key, make) => {
  if (!FORMATS.size) queueMicrotask(() => FORMATS.clear());
  if (!FORMATS.has(key)) FORMATS.set(key, make());
  return FORMATS.get(key);
};

// hass ist eine Funktion, weil es bei jeder Änderung im Haus neu ist
export function localContext(hass) {
  const locale = () => hass()?.locale || {};
  const tag = () => locale().language || hass()?.language || "en";
  const zone = () => (locale().time_zone === "server" ? hass().config?.time_zone : undefined);
  const t = (key, values) => translate(tag(), key, values);
  const date = (value, options) => cached(`${tag()}${zone()}${JSON.stringify(options)}`, () => new Intl.DateTimeFormat(tag(), { ...options, timeZone: zone() })).format(new Date(value));
  // Fortlaufende Nummer des Kalendertags am Ort des Benutzers: "gestern" hängt nicht an 24 Stunden
  const dayOf = (value) => Date.parse(`${cached(`day${zone()}`, () => new Intl.DateTimeFormat("sv", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone() })).format(new Date(value))}T00:00:00Z`) / DAY;
  const number = (value, digits = 1) => {
    const style = locale().number_format;
    const lang = NUMBERS[style] || (style === "system" ? undefined : tag());
    return cached(`n${lang}${style}${digits}`, () => new Intl.NumberFormat(lang, { maximumFractionDigits: digits, useGrouping: style !== "none" })).format(value);
  };
  const fahrenheit = (k) => METRICS[k].unit === "°C" && hass()?.config?.unit_system?.temperature === "°F";
  const local = {
    hass,
    t, date, dayOf, number,
    clock: (value) => date(value, { hour: "2-digit", minute: "2-digit", hour12: { 12: true, 24: false }[locale().time_format] }),
    when: (value) => `${date(value, { day: "numeric", month: "short", year: dayOf(Date.now()) - dayOf(value) > 300 ? "numeric" : undefined })}, ${local.clock(value)}`,
    ago(value) {
      if (!value) return t("never");
      const at = Date.parse(value);
      if (Date.now() - at < 60000) return t("justNow");
      const days = dayOf(Date.now()) - dayOf(at);
      return days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { count: days });
    },
    // Tage bis zu einem Termin, negativ: überfällig
    until: (value) => dayOf(value) - dayOf(Date.now()),
    ahead(value) {
      const days = local.until(value);
      return days < -1 ? t("overdue", { count: -days }) : days === -1 ? t("overdueOne") : days === 0 ? t("today") : days === 1 ? t("tomorrow") : t("inDays", { count: days });
    },
    // Gespeichert ist Temperatur immer in °C; gezeigt und eingegeben wird sie wie im Haus eingestellt
    unit: (k) => (fahrenheit(k) ? "°F" : METRICS[k].unit),
    shown: (k, value) => (fahrenheit(k) ? Math.round((value * 1.8 + 32) * 10) / 10 : value),
    stored: (k, value) => (fahrenheit(k) ? Math.round(((value - 32) / 1.8) * 100) / 100 : value),
    plain: (k, value) => (value === null || value === undefined ? "–" : number(local.shown(k, value), METRICS[k].digits)),
    value: (k, value) => (value === null || value === undefined ? "–" : `${local.plain(k, value)}\u00a0${local.unit(k)}`),
    range: (k, [min, max]) => `${local.plain(k, min)}–${local.plain(k, max)}\u00a0${local.unit(k)}`,
    metric: (k) => t(`m_${k}`),
    // Zweistelliges Kürzel, wie es OpenPlantbook und die Übersetzungen verwenden
    lang: () => tag().slice(0, 2).toLowerCase(),
    task: (task) => task.name || t(`task_${task.kind}`),
  };
  return local;
}

// Ein Wert direkt aus Home Assistant, in der Einheit des Messwerts; gleich wie number() in readings.py. k null: ein Akku in Prozent
export function read(hass, id, k) {
  const state = hass.states[id];
  if (!state || !state.state.trim()) return null;
  return convert(k, Number(state.state), state.attributes.unit_of_measurement);
}
export function convert(k, value, given = "") {
  if (!Number.isFinite(value)) return null;
  const unit = String(given || "").replace(/^[\u00b5u](?=S\/cm$)/, "\u03bc");
  if (!k) return value >= 0 && value <= 100 ? value : null;
  let now = value;
  if (METRICS[k].unit === "°C") now = unit === "°F" ? (value - 32) / 1.8 : unit === "K" ? value - 273.15 : value;
  if (k === "conductivity") now = value * ({ "mS/cm": 1000, "S/cm": 1000000 }[unit] || 1);
  return now >= METRICS[k].low && now <= METRICS[k].high ? Math.round(now * 100) / 100 : null;
}

// Zustand einer Pflanze in Worten, das Wichtigste zuerst. tone bestimmt Farbe und Zeichen, act den Knopf
export function verdict(ctx, plant) {
  const { t } = ctx;
  if (plant.problems.length) {
    const [first] = plant.problems;
    const act = plant.problems.includes("moisture_low") ? "water" : plant.problems.includes("conductivity_low") ? "feed" : null;
    const more = plant.problems.length - 1;
    return { id: "problem", tone: first === "moisture_high" ? "wet" : "dry", icon: ["moisture_low", "moisture_high"].includes(first) ? "water" : "alert", text: `${t(first)}${more ? ` +${more}` : ""}`, act };
  }
  if (plant.lost.length) return { id: "lost", tone: "lost", icon: "offline", text: t("no_data") };
  const due = plant.tasks.find((task) => task.due);
  if (due) return { id: "due", tone: "dry", icon: TASKS[due.kind][0], text: t("isDue", { name: ctx.task(due) }), act: due.kind, task: due };
  if (!plant.status) return { id: "wait", tone: "lost", icon: "clock", text: t("waiting") };
  if (plant.readings.moisture?.is === "low" && plant.watered && Date.now() - Date.parse(plant.watered) < DAY / 2) return { id: "ok", tone: "ok", icon: "can", text: t("fresh") };
  return { id: "ok", tone: "ok", icon: "check", text: t(Object.keys(plant.readings).length ? "allGood" : "bySchedule") };
}

// Der Entwurf einer Pflanze, wie ihn der Server beschreiben würde: für die Vorschau, solange nichts gespeichert ist
export function preview(ctx, draft, { live = null, area = null, house, starts = {} } = {}) {
  const hass = ctx.hass();
  const rules = { ...house.defaults.rules, ...draft.own.rules };
  const readings = {};
  for (const [k, entity] of Object.entries(draft.sensors)) {
    const [min, max] = draft.limits[k] || METRICS[k].def;
    const known = live?.readings[k];
    const value = known?.entity === entity && known.is !== "wait" ? known.value : read(hass, entity, k);
    readings[k] = { entity, value, min, max, is: value === null ? "lost" : value < min ? "low" : value > max ? "high" : "ok" };
  }
  const { moisture, conductivity } = readings;
  if (conductivity && moisture && ["low", "high"].includes(conductivity.is) && !(moisture.value >= moisture.min + 10)) conductivity.is = "idle";
  const battery = draft.battery.map((entity) => ({ entity, value: read(hass, entity, null) }));
  const problems = NAMES.filter((k) => ["low", "high"].includes(readings[k]?.is) && rules[k][readings[k].is]).map((k) => `${k}_${readings[k].is}`);
  const lost = Object.keys(readings).filter((k) => readings[k].is === "lost");
  // Aufgaben speichert der Server für sich, ihr Stand kommt von dort. Nur eine neue Pflanze hat noch keinen; starts: dort gewählte Termine
  const tasks = live?.tasks || draft.tasks.map((task) => {
    const last = new Date().toISOString();
    const next = nextOf(ctx, { ...task, last }, starts[task.id]);
    return { ...task, last, next, due: ctx.until(next) <= 0 };
  }).sort((a, b) => a.next.localeCompare(b.next));
  return {
    id: live?.id, name: draft.name || ctx.t("newPlant"), area_id: area, area: hass.areas?.[area]?.name || null, species: draft.species, picture: draft.picture, show: { ...(draft.own.show || house.defaults.show), ...draft.show }, readings, battery,
    weak: battery.some((b) => b.value !== null && b.value < rules.battery.below), status: problems.length ? "problem" : lost.length ? "no_data" : "ok", problems, lost, tasks,
    dry: live?.dry || null, watered: live?.watered || null, fertilized: live?.fertilized || null,
  };
}
