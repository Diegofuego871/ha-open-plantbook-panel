// Erfundene Daten des Mockups: Messwerte, Räume, Sensoren, Arten, Telefone, Pflanzen
const DAY = 86400000;
const HOUR = 3600000;
const AREAS = ["Wohnzimmer", "Schlafzimmer", "Küche", "Büro", "Balkon"];
// Reihenfolge wie auf der Karte ab Werk. soil: aus der Erde, room: aus der Luft
const METRICS = {
  moisture: { name: "Bodenfeuchte", icon: "soil", unit: "%", color: "#2563eb", where: "soil", lo: 0, hi: 100, step: 1, def: [20, 60], low: "Zu trocken", high: "Zu nass" },
  conductivity: { name: "Leitfähigkeit", icon: "bolt", unit: "µS/cm", color: "#a16207", where: "soil", lo: 0, hi: 3000, step: 10, def: [350, 2000], low: "Wenig Nährstoffe", high: "Zu viel Dünger" },
  soil_temperature: { name: "Bodentemperatur", icon: "soiltemp", unit: "°C", color: "#b45309", where: "soil", lo: 0, hi: 45, step: 1, def: [12, 30], low: "Erde zu kalt", high: "Erde zu warm" },
  temperature: { name: "Temperatur", icon: "temp", unit: "°C", color: "#dc2626", where: "room", lo: -10, hi: 45, step: 1, def: [15, 30], low: "Zu kalt", high: "Zu warm" },
  humidity: { name: "Luftfeuchte", icon: "humid", unit: "%", color: "#0891b2", where: "room", lo: 0, hi: 100, step: 1, def: [40, 80], low: "Luft zu trocken", high: "Luft zu feucht" },
  illuminance: { name: "Helligkeit", icon: "sun", unit: "lx", color: "#ca8a04", where: "room", lo: 0, hi: 100000, step: 100, def: [1000, 30000], low: "Zu dunkel", high: "Zu hell" },
  co2: { name: "CO₂", icon: "co2", unit: "ppm", color: "#64748b", where: "room", lo: 300, hi: 3000, step: 50, def: [400, 1500], low: "CO₂ zu tief", high: "CO₂ zu hoch" },
};
const M = Object.keys(METRICS);

// Sensoren im Haus: Gerät, Raum, Messwerte. Der Balkon-Sensor meldet sich nicht mehr
const DEVICES = [
  { id: "topf1", name: "Topfsensor 1", area: "Wohnzimmer", v: { moisture: 14, conductivity: 620, soil_temperature: 20, temperature: 21.4, illuminance: 2400, battery: 78 } },
  { id: "topf2", name: "Topfsensor 2", area: "Wohnzimmer", v: { moisture: 38, conductivity: 890, temperature: 21.2, illuminance: 1800, battery: 64 } },
  { id: "topf3", name: "Topfsensor 3", area: "Schlafzimmer", v: { moisture: 24, conductivity: 510, temperature: 19.4, illuminance: 950, battery: 11 } },
  { id: "topf4", name: "Topfsensor 4", area: "Küche", v: { moisture: 41, conductivity: 1240, temperature: 22.3, illuminance: 5200, battery: 92 } },
  { id: "topf5", name: "Topfsensor 5", area: "Büro", v: { moisture: 52, conductivity: 730, temperature: 21.9, illuminance: 3100, battery: 57 } },
  { id: "topf6", name: "Topfsensor 6", area: "Balkon", v: { moisture: null, conductivity: null, temperature: null, illuminance: null, battery: null }, seen: 31 * HOUR },
  { id: "topf7", name: "Topfsensor 7", area: "Büro", v: { moisture: 33, conductivity: 960, temperature: 21.7, illuminance: 1500, battery: 88 } },
  { id: "klima1", name: "Raumklima Wohnzimmer", area: "Wohnzimmer", v: { temperature: 21.8, humidity: 46, co2: 720, battery: 71 } },
  { id: "klima2", name: "Raumklima Schlafzimmer", area: "Schlafzimmer", v: { temperature: 18.9, humidity: 52, battery: 83 } },
  { id: "klima3", name: "Raumklima Büro", area: "Büro", v: { temperature: 22.1, humidity: 34, co2: 940, battery: 45 } },
  { id: "wetter", name: "Wetterstation", area: "Balkon", v: { temperature: 6.3, humidity: 81, illuminance: 11800, battery: 90 } },
  { id: "melder", name: "Bewegungsmelder Flur", area: "Flur", v: { temperature: 20.1, illuminance: 120, battery: 66 } },
];
const SENSORS = DEVICES.flatMap((d) => Object.entries(d.v).map(([kind, value]) => ({ id: `${d.id}.${kind}`, device: d, kind, value, seen: d.seen || 6 * 60000 })));
const sensor = (id) => SENSORS.find((s) => s.id === id);
// Weitere Entitäten für die Karte
const OTHER = [
  { id: "light.pflanzenlampe", name: "Pflanzenlampe", icon: "lamp", value: "Ein", area: "Büro" },
  { id: "binary_sensor.fenster_wohnzimmer", name: "Fenster Wohnzimmer", icon: "window", value: "Zu", area: "Wohnzimmer" },
  { id: "input_text.standort", name: "Notiz Standort", icon: "text", value: "Südfenster", area: "Wohnzimmer" },
];

// Artenliste wie von OpenPlantbook: Name, lateinischer Name, weitere Namen, Grenzwerte
const lim = (moisture, conductivity, temperature, humidity, illuminance) => ({ moisture, conductivity, temperature, humidity, illuminance });
const SPECIES = [
  ["monstera deliciosa", "Fensterblatt", "monstera", "warm", "terra", lim([20, 60], [350, 2000], [12, 32], [30, 85], [800, 15000]), "Obere 3 cm Erde zwischen dem Giessen antrocknen lassen.", "Hell, ohne direkte Mittagssonne."],
  ["monstera adansonii", "Kleines Fensterblatt", "swiss", "cool", "white", lim([20, 60], [350, 2000], [15, 30], [40, 85], [800, 15000]), "Gleichmässig leicht feucht halten.", "Hell bis halbschattig."],
  ["monstera deliciosa variegata", "Panaschiertes Fensterblatt", "monstera", "blue", "white", lim([20, 55], [350, 1800], [15, 30], [40, 85], [1500, 18000]), "Eher weniger giessen als bei grünen Pflanzen.", "Sehr hell, ohne direkte Sonne.", { white: true }],
  ["sansevieria trifasciata", "Bogenhanf", "snake", "green", "grey", lim([7, 45], [300, 1500], [10, 35], [20, 70], [300, 30000]), "Erst giessen, wenn die Erde ganz trocken ist.", "Verträgt Sonne und Schatten."],
  ["ficus lyrata", "Geigenfeige", "ficus", "rose", "blue", lim([15, 60], [350, 2000], [12, 32], [35, 80], [1500, 30000]), "Einmal gründlich, dann antrocknen lassen.", "Hell, Standort nicht oft wechseln."],
  ["calathea orbifolia", "Korbmarante", "calathea", "blue", "black", lim([25, 65], [350, 1500], [16, 30], [50, 90], [500, 8000]), "Kalkarmes Wasser, nie austrocknen lassen.", "Halbschattig."],
  ["epipremnum aureum", "Efeutute", "pothos", "sun", "sand", lim([15, 60], [350, 2000], [12, 32], [30, 85], [500, 15000]), "Zwischen dem Giessen antrocknen lassen.", "Hell bis halbschattig."],
  ["phalaenopsis amabilis", "Schmetterlingsorchidee", "orchid", "warm", "basket", lim([10, 45], [200, 1000], [16, 32], [40, 85], [800, 12000]), "Einmal pro Woche tauchen, Wasser ablaufen lassen.", "Hell, ohne direkte Sonne."],
  ["ocimum basilicum", "Basilikum", "basil", "cool", "terra", lim([20, 60], [350, 1800], [12, 35], [30, 80], [2800, 60000]), "Täglich prüfen, von unten giessen.", "Volle Sonne."],
  ["olea europaea", "Olivenbaum", "olive", "green", "white", lim([12, 50], [350, 1500], [-5, 35], [20, 70], [3500, 95000]), "Durchdringend, aber selten.", "Volle Sonne."],
  ["aloe vera", "Echte Aloe", "aloe", "rose", "grey", lim([7, 40], [200, 1200], [8, 35], [15, 70], [2000, 60000]), "Selten, im Winter fast gar nicht.", "Sonnig."],
  ["nephrolepis exaltata", "Schwertfarn", "fern", "blue", "blue", lim([25, 70], [300, 1500], [12, 30], [50, 90], [500, 10000]), "Immer leicht feucht halten.", "Halbschattig, hohe Luftfeuchte."],
  ["zamioculcas zamiifolia", "Glücksfeder", "zz", "sun", "black", lim([8, 45], [250, 1500], [12, 32], [20, 75], [300, 15000]), "Lieber zu wenig als zu viel.", "Kommt mit wenig Licht aus."],
  ["pilea peperomioides", "Ufopflanze", "pilea", "warm", "sand", lim([15, 55], [300, 1500], [10, 30], [30, 80], [1000, 15000]), "Antrocknen lassen, regelmässig drehen.", "Hell, ohne direkte Sonne."],
  ["spathiphyllum wallisii", "Einblatt", "peace", "cool", "basket", lim([20, 65], [350, 1800], [14, 32], [40, 90], [500, 10000]), "Zeigt mit hängenden Blättern, wenn es durstig ist.", "Halbschattig."],
].map(([pid, common, kind, place, potKind, limits, water, light, o]) => ({ pid, latin: pid[0].toUpperCase() + pid.slice(1), common, pic: () => plantPic(kind, place, potKind, o), limits, water, light }));
const species = (pid) => SPECIES.find((s) => s.pid === pid);

const PHONES = [{ id: "notify.mobile_app_pixel_alex", name: "Pixel Alex", who: "Alex" }, { id: "notify.mobile_app_iphone_sam", name: "iPhone Sam", who: "Sam" }, { id: "notify.mobile_app_tablet_kueche", name: "Tablet Küche", who: "Küche" }];
const HAGROUPS = [{ id: "notify.group_all_mobile", name: "Group all mobile" }];

const DEFAULTS = {
  recipients: { list: ["group:haushalt"] },
  rules: {
    moisture: { low: true, high: true, hours: 2 }, conductivity: { low: true, high: false, hours: 24 }, soil_temperature: { low: false, high: false, hours: 6 },
    temperature: { low: true, high: true, hours: 1, now: true }, humidity: { low: false, high: false, hours: 24 }, illuminance: { low: false, high: false, hours: 48 }, co2: { low: false, high: false, hours: 6 },
    battery: { on: true, below: 15 }, lost: { on: true, hours: 12 },
  },
  repeat: { on: true, hours: 24, times: 3 },
  text: { parts: [{ b: "plant" }, " ist zu trocken: ", { b: "value" }, " statt ", { b: "target" }, ". Zuletzt gegossen ", { b: "watered" }, "."], image: true },
};
const SHOW = { layout: "full", image: true, latin: true, units: true, bars: 2, ring: "moisture", order: [...M, "watered", "due"], hide: ["soil_temperature", "co2"], battery: "low", water: "due", extra: [], color: "#3f8f4f" };
const task = (kind, every, last, name) => ({ id: `${kind}${Math.random()}`, kind, every, last, name });
const TASKS = { water: ["Giessen", "can", "#2563eb"], feed: ["Düngen", "feed", "#a16207"], repot: ["Umtopfen", "pot", "#b45309"], cut: ["Zurückschneiden", "cut", "#7c3aed"], own: ["Eigene Aufgabe", "check", "#0f766e"] };

const plant = (id, name, area, pid, sensors, more = {}) => {
  const s = species(pid);
  return { id, name, area, pid, pic: { from: "opb", url: s.pic() }, sensors: { ...sensors }, battery: more.battery || [], limits: structuredClone(s.limits), watered: Date.now() - (more.watered ?? 4) * DAY,
    tasks: more.tasks || [task("feed", 30, Date.now() - 12 * DAY)], own: more.own || {}, show: { ...structuredClone(SHOW), ...more.show }, log: more.log || [] };
};
const from = (soil, room, light = soil) => ({ ...(soil && { moisture: `${soil}.moisture`, conductivity: `${soil}.conductivity` }), ...(light && { illuminance: `${light}.illuminance` }), ...(room && { temperature: `${room}.temperature`, humidity: `${room}.humidity` }) });
const makePlants = () => [
  plant("p1", "Monstera", "Wohnzimmer", "monstera deliciosa", from("topf1", "klima1"), { watered: 9, battery: ["topf1.battery", "klima1.battery"], show: { battery: "always", ring: "moisture" } }),
  plant("p2", "Geigenfeige", "Wohnzimmer", "ficus lyrata", from("topf2", "klima1"), { watered: 5, battery: ["topf2.battery"], show: { color: "#0d9488" } }),
  plant("p3", "Efeutute", "Wohnzimmer", "epipremnum aureum", {}, { watered: 6, tasks: [task("water", 7, Date.now() - 6 * DAY), task("feed", 30, Date.now() - 20 * DAY)], show: { color: "#d97706" } }),
  plant("p4", "Korbmarante", "Schlafzimmer", "calathea orbifolia", from("topf3", "klima2"), { watered: 6, battery: ["topf3.battery"], own: { recipients: { list: ["notify.mobile_app_iphone_sam"] } }, show: { color: "#9333ea" } }),
  plant("p5", "Bogenhanf", "Schlafzimmer", "sansevieria trifasciata", { temperature: "klima2.temperature", humidity: "klima2.humidity" }, { watered: 16, tasks: [task("water", 21, Date.now() - 16 * DAY)] }),
  plant("p6", "Basilikum", "Küche", "ocimum basilicum", from("topf4", null), { watered: 1, battery: ["topf4.battery"], show: { color: "#3f8f4f" } }),
  plant("p7", "Orchidee", "Büro", "phalaenopsis amabilis", from("topf5", "klima3"), { watered: 2, battery: ["topf5.battery"], show: { color: "#db2777" } }),
  plant("p8", "Glücksfeder", "Büro", "zamioculcas zamiifolia", from("topf7", "klima3"), { watered: 11, battery: ["topf7.battery"], show: { color: "#0d9488" } }),
  plant("p9", "Olivenbaum", "Balkon", "olea europaea", from("topf6", "wetter", "wetter"), { watered: 13, battery: ["topf6.battery", "wetter.battery"], show: { color: "#64748b" } }),
];
