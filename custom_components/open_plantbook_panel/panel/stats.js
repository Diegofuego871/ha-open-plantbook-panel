// Statistik einer Pflanze: Verlauf, Anteil im guten Bereich, tiefster und höchster Wert, Giessen. Öffnet sich beim Antippen einer Pflanze, für alle
// Benutzer. Jede Grafik baut sich bei jeder Auswahl neu auf (play in chart.js).
const V = new URL(import.meta.url).search;
const [{ h, icon, chips, tabs }, { METRICS, NAMES, DAY }, { DAILY, HOUR, PERIODS, chart, factsOf, gridOf, highest, load, lowest, play, plot, scaleOf, showTip, words }, { dryRange, lead }, { block, info }] = await Promise.all(
  ["ui", "metrics", "chart", "tiles", "parts"].map((name) => import(`./${name}.js${V}`)));

const WATER = "#2563eb";
const WATER_PERIODS = PERIODS.slice(2);
const GOOD = [["good", "check"], ["low", "minus"], ["high", "plus"]];

// Wie lange der Wert im guten Bereich lag, darunter oder darüber. Jeder Wert gilt bis zum nächsten, eine Lücke zählt nicht
export function shares(points, [min, max]) {
  const time = { low: 0, good: 0, high: 0 };
  points.forEach((p, i) => {
    const next = points[i + 1];
    if (p.y !== null && next) time[p.y < min ? "low" : p.y > max ? "high" : "good"] += next.at - p.at;
  });
  const all = time.low + time.good + time.high;
  if (!all) return null;
  // Gerundet ergibt es immer 100, und was vorkam, steht nie mit 0 da
  const [low, high] = ["low", "high"].map((side) => (time[side] ? Math.max(1, Math.round((time[side] / all) * 100)) : 0));
  return { low, high, good: Math.max(0, 100 - low - high) };
}

function donut(ctx, share) {
  const { t } = ctx;
  const R = 52;
  const round = 2 * Math.PI * R;
  const parts = GOOD.filter(([key]) => share[key]);
  const gap = parts.length > 1 ? 3 : 0;
  const ring = h("div", { class: "pb-donut" });
  ring.innerHTML = `<svg viewBox="0 0 128 128" aria-hidden="true"><circle class="pb-track2" cx="64" cy="64" r="${R}"/>${parts.map(([key]) => `<circle class="pb-seg2 pb-is-${key}" cx="64" cy="64" r="${R}" transform="rotate(-90 64 64)"/>`).join("")}</svg>`; // nur eigene Zahlen
  const middle = h("b");
  ring.append(h("span", { class: "pb-center" }, middle));
  const rows = GOOD.map(([key, sign]) => h("div", { class: `pb-share pb-is-${key}` }, icon(sign, 18), h("span", {}, t(`share_${key}`)), h("b", {}, `${ctx.number(share[key], 0)}\u00a0%`)));
  play(ring, (part) => {
    middle.textContent = `${ctx.number(Math.round(share.good * part), 0)}\u00a0%`;
    let from = 0;
    ring.querySelectorAll(".pb-seg2").forEach((el, i) => {
      const long = (share[parts[i][0]] / 100) * round * part;
      el.style.strokeDasharray = `${Math.max(0, long - gap)} ${round}`;
      el.style.strokeDashoffset = -from;
      from += long;
    });
  }, 1200);
  return h("div", { class: "pb-sharebox" }, ring, h("div", {}, rows));
}

// Säulen nebeneinander, eine nach der anderen. list: { name, tick, from, to, title, text, soft }; ohne from fehlt der Wert
function columns(color, list, { rows, zone, y0, y1, step, digits, number, unit, label }) {
  const wrap = plot(color, (W, { box, tip }) => {
    const [H, L, B, R] = [220, 52, 26, 4];
    const y = (v) => 10 + (1 - (v - y0) / (y1 - y0)) * (H - B - 10);
    const slot = (W - L - R) / list.length;
    const thick = Math.min(26, Math.max(3, slot * 0.62));
    const middle = (i) => L + slot * (i + 0.5);
    // Beschriftet wird nur, was nebeneinander Platz hat, vom Neusten aus
    const every = Math.ceil(list.length / Math.max(1, Math.floor((W - L) / 58)));
    const marked = list.map((item, i) => i).filter((i) => list[i].tick && (list.length - 1 - i) % every === 0);
    box.innerHTML = `<svg height="${H}" role="img">${gridOf(rows, y, L, W - R)}${zone ? `<rect class="pb-goodzone" x="${L}" y="${y(zone[1])}" width="${W - L - R}" height="${Math.max(0, y(zone[0]) - y(zone[1]))}"/>` : ""}${
      marked.map((i) => `<text x="${Math.min(W - 18, middle(i))}" y="${H - 4}" text-anchor="middle"></text>`).join("")}${list.map((item) => `<rect class="pb-col${item.soft ? " pb-softcol" : ""}" rx="${Math.min(4, thick / 2)}"/>`).join("")}</svg>`; // nur eigene Zahlen
    const svg = box.firstChild;
    svg.setAttribute("aria-label", label);
    words(svg, [...rows.map((v) => number(v, step < 1 ? 1 : digits)), ...marked.map((i) => list[i].tick)]);
    const bars = [...svg.querySelectorAll(".pb-col")];
    svg.onpointerleave = () => { tip.hidden = true; bars.forEach((el) => el.classList.remove("pb-hit")); };
    svg.onpointermove = svg.onpointerdown = (e) => {
      const i = Math.min(list.length - 1, Math.max(0, Math.floor((e.clientX - wrap.getBoundingClientRect().left - L) / slot)));
      bars.forEach((el, n) => el.classList.toggle("pb-hit", n === i));
      showTip({ wrap, tip }, middle(i), list[i].title, list[i].name);
    };
    return (part) => bars.forEach((el, i) => {
      const { from, to } = list[i];
      if (from === undefined) return;
      const own = Math.min(1, Math.max(0, part * 1.5 - (i / list.length) * 0.5));
      // Von null aus wächst die Säule nach oben, eine Spanne aus ihrer Mitte
      const [bottom, top] = [y(from), Math.min(y(to), y(from) - 4)];
      const tall = (bottom - top) * own;
      el.setAttribute("x", middle(i) - thick / 2);
      el.setAttribute("width", thick);
      el.setAttribute("height", tall);
      el.setAttribute("y", from === y0 ? bottom - tall : (bottom + top) / 2 - tall / 2);
    });
  });
  if (unit) wrap.prepend(h("span", { class: "pb-sub" }, unit));
  return wrap;
}

// Tiefster und höchster Wert je Stunde, Tag, Woche oder Monat, damit es überall etwa gleich viele Säulen gibt
const spanOf = (days) => (days === 1 ? "spanHour" : days > DAILY ? "spanMonth" : days > 60 ? "spanWeek" : "spanDay");
// Mittag, damit es auch in einer benachbarten Zeitzone noch derselbe Montag ist
const monday = (at) => { const day = new Date(at); day.setHours(12, 0, 0, 0); return day.setDate(day.getDate() - ((day.getDay() + 6) % 7)); };
function spans(ctx, k, points, limits, days) {
  const { t } = ctx;
  const [week, month] = [spanOf(days) === "spanWeek", spanOf(days) === "spanMonth"];
  const key = (at) => (days === 1 ? Math.floor(at / HOUR) : week ? monday(at) : month ? ctx.date(at, { year: "numeric", month: "numeric" }) : ctx.dayOf(at));
  const names = days === 1 ? { hour: "2-digit", minute: "2-digit" } : month ? { month: "short" } : days > 7 ? { day: "numeric", month: "numeric" } : { weekday: "short" };
  const full = month ? { month: "long", year: "numeric" } : week ? { day: "numeric", month: "long" } : { weekday: "long", day: "numeric", month: "long" };
  const found = new Map();
  const [start, end] = [Date.now() - days * DAY, Date.now()];
  for (let at = start; at < end; at += days === 1 ? HOUR : DAY / 4) if (!found.has(key(at))) found.set(key(at), { at: week ? monday(at) : at, list: [] });
  if (!found.has(key(end))) found.set(key(end), { at: week ? monday(end) : end, list: [] });
  for (const p of points) if (p.y !== null) found.get(key(p.at))?.list.push(p.low ?? p.y, p.high ?? p.y);
  const list = [...found.values()].map(({ at, list: values }) => {
    const hour = Math.floor(at / HOUR) * HOUR;
    const item = { tick: ctx.date(days === 1 ? hour : at, names), name: days === 1 ? ctx.when(hour) : week ? t("weekOf", { date: ctx.date(at, full) }) : ctx.date(at, full), title: t("noValue") };
    if (!values.length) return item;
    const [low, high] = [lowest(values), highest(values)];
    return { ...item, from: ctx.shown(k, low), to: ctx.shown(k, high), title: low === high ? ctx.value(k, low) : ctx.range(k, [low, high]) };
  });
  const scale = scaleOf(ctx, k, list.filter((item) => item.from !== undefined).flatMap((item) => [item.from, item.to]), limits);
  return columns(METRICS[k].color, list, { ...scale, digits: 0, number: ctx.number, label: t("spanTitle") });
}

// Wie viele Tage zwischen dem Giessen lagen. events: Zeitpunkte, ältester zuerst
function rhythm(ctx, events, days) {
  const { t } = ctx;
  const start = Date.now() - days * DAY;
  const date = (at) => ctx.date(at, { day: "numeric", month: "short" });
  const between = events.slice(1).map((at, i) => ({ at, days: (at - events[i]) / DAY })).filter((item) => item.at >= start);
  const now = (Date.now() - events.at(-1)) / DAY;
  const text = (value) => { const n = Math.round(value * 10) / 10; return `${ctx.number(n, 1)}\u00a0${t(n === 1 ? "dayOne" : "dayMany")}`; };
  const count = events.filter((at) => at >= start).length;
  const average = between.length ? between.reduce((sum, item) => sum + item.days, 0) / between.length : null;
  const list = [...between.map((item) => ({ from: 0, to: item.days, tick: date(item.at), name: t("wateredOn", { date: date(item.at) }), title: text(item.days) })), { from: 0, to: now, tick: t("today"), name: t("sinceLast"), title: text(now), soft: true }];
  const top = Math.max(2, ...list.map((item) => item.to));
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((x) => top / x <= 4) || 500;
  const y1 = Math.ceil(top / step) * step;
  return [
    block("", t("rhythmTitle"), t("rhythmText"), columns(WATER, list, { y0: 0, y1, step, digits: 0, number: ctx.number, rows: Array.from({ length: y1 / step + 1 }, (_, i) => i * step), unit: t("dayMany"), label: t("rhythmTitle") })),
    factsOf([[(part) => ctx.number(Math.round(count * part), 0), t("waterCount")], [(part) => (average === null ? "–" : text(average * part)), t("waterAverage")], [(part) => text(now * part), t("sinceLast")]]),
  ];
}

// state behält die Auswahl, solange das Fenster offen ist. alive() ist falsch, sobald ein anderer Reiter gewählt ist
// add(again) liefert die Knöpfe zum Nachtragen, nur für Administratoren; again zeichnet danach neu
export function statsPane(ctx, { live, state, alive, add }) {
  const { t } = ctx;
  const head = h("div");
  const bar = h("div", { class: "pb-times6" });
  const spot = h("div", { class: "pb-stats" });
  let turn = 0; // eine späte Antwort gehört nicht mehr zur gewählten Grafik
  let watered = live().watered;
  let log = null;
  const list = NAMES.filter((k) => live().readings[k]);
  if (state.metric !== "water" && !list.includes(state.metric)) state.metric = list[0] || "water";

  const events = async () => {
    log ||= (await ctx.call("log", { plant_id: live().id })).entries.filter((e) => e.kind === "watered");
    return log.map((e) => Date.parse(e.data.earlier || e.at)).sort((a, b) => a - b);
  };
  const hero = () => {
    const plant = live();
    const k = state.metric;
    if (k === "water") {
      const next = plant.tasks.find((task) => task.kind === "water");
      return head.replaceChildren(h("div", {}, h("div", { class: "pb-big" }, plant.watered ? ctx.ago(plant.watered) : t("never")), h("div", { class: "pb-sub" }, t("lastTime"), next && ` · ${t("nextTime", { when: ctx.ahead(next.next) })}`)));
    }
    const r = plant.readings[k];
    if (!r) return undefined;
    const source = ctx.hass().states[r.entity]?.attributes.friendly_name || r.entity;
    head.replaceChildren(h("div", { class: "pb-now2" }, h("div", {}, h("div", { class: "pb-big" }, ctx.plain(k, r.value), h("small", {}, ` ${ctx.unit(k)}`)), h("div", { class: "pb-sub" }, source), k === "moisture" && r.value > r.min && (plant.dry ? [dryRange(ctx, plant.dry), plant.dry.rate !== null && t("dryRate", { value: `${ctx.number(plant.dry.rate, 1)}\u00a0%` })] : [t("dryUnknown")]).filter(Boolean).map((text) => h("div", { class: "pb-sub" }, text))), r.value === null ? h("div", { class: "pb-sub" }, t("no_data")) : lead(ctx, k, r, plant.dry)));
  };
  const draw = async () => {
    const mine = (turn += 1);
    const now = () => mine === turn && alive();
    const { metric: k } = state;
    hero();
    spot.replaceChildren(h("div", { class: "pb-spin", role: "status", "aria-label": t("tabStats") }));
    if (k === "water") {
      try {
        const found = await events();
        if (now()) spot.replaceChildren(...[found.length ? rhythm(ctx, found, state.long) : info(t("waterNone")), add(() => { log = null; if (alive()) draw(); })].flat().filter(Boolean));
      } catch (err) {
        if (now()) spot.replaceChildren(info(ctx.errorText(err), "alert", true));
      }
      return;
    }
    const { days } = state;
    const r = live().readings[k];
    const limits = [r.min, r.max];
    let points = [];
    // Auch ohne Berechtigung für diese Entität oder ohne eingeschalteten Verlauf bleibt es bei einem Satz
    try { points = await load(ctx, r.entity, k, days); } catch { /* unten */ }
    const drops = k === "moisture" ? await events().catch(() => []) : [];
    if (!now()) return;
    if (!points.some((p) => p.y !== null)) return void spot.replaceChildren(info(t("chartEmpty")));
    // Nachts ist es immer zu dunkel: bei der Helligkeit sagte der Anteil nichts
    const share = k === "illuminance" ? null : shares(points, limits);
    spot.replaceChildren(block("", t("chartOf", { name: ctx.metric(k) }), null, chart(ctx, k, points, limits, days, drops)),
      h("div", { class: "pb-halves" }, share && block("", t("shareTitle"), t("shareText"), donut(ctx, share)), block("", t("spanTitle"), t(spanOf(days)), spans(ctx, k, points, limits, days))));
  };
  const choose = () => {
    const water = state.metric === "water";
    bar.replaceChildren(tabs((water ? WATER_PERIODS : PERIODS).map(([value, key]) => ({ id: value, label: t(key) })), water ? state.long : state.days, (v) => { state[water ? "long" : "days"] = v; draw(); }));
  };
  choose();
  draw();
  // Am Telefon eine Zeile zum Wischen: sonst stünde die Grafik erst unter drei Zeilen Auswahl
  const pick = h("div", { class: "pb-swipe" }, chips({ label: t("values"), value: state.metric, items: [...list.map((k) => ({ id: k, label: ctx.metric(k), iconName: METRICS[k].icon })), { id: "water", label: t("task_water"), iconName: "can" }], onChange: (v) => { const other = (v === "water") !== (state.metric === "water"); state.metric = v; if (other) choose(); draw(); show(); } }));
  const show = () => { const on = pick.querySelector('[aria-checked="true"]'); pick.scrollTo?.({ left: on.offsetLeft - (pick.clientWidth - on.offsetWidth) / 2, behavior: "smooth" }); };
  requestAnimationFrame(show);
  return {
    el: h("div", { class: "pb-view" }, pick, bar, head, spot),
    // Ein neuer Messwert ändert nur die Zahl oben: sonst finge die Grafik ständig von vorn an. Neues Giessen zeichnet sie neu
    refresh: () => {
      if (state.metric !== "water" && !live().readings[state.metric]) { state.metric = list.find((k) => live().readings[k]) || "water"; choose(); return void draw(); }
      if (live().watered === watered) return void hero();
      watered = live().watered;
      log = null;
      if (["water", "moisture"].includes(state.metric)) draw();
      else hero();
    },
  };
}
