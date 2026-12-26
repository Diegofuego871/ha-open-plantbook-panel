// Art suchen: Treffer mit Bild, dann Grenzwerte und Pflege ansehen und übernehmen. Alles von OpenPlantbook ist fremder Text und bleibt Text.
const V = new URL(import.meta.url).search;
const [{ h, icon, button, openDialog }, { METRICS, NAMES }, { picture }, { info, openManual, takeSpecies }] = await Promise.all(["ui", "metrics", "pictures", "parts"].map((name) => import(`./${name}.js${V}`)));

const LETTERS = 3; // gleich wie MIN_LETTERS in book.py
const PAUSE = 600; // erst suchen, wenn jemand nicht mehr tippt: jede Anfrage zählt zum Kontingent
export const CARE = { watering: "can", sunlight: "sun", soil: "soil", fertilization: "feed", pruning: "cut" };
export const careRows = (ctx, care) => Object.entries(care || {}).filter(([, text]) => text).map(([key, text]) => h("div", { class: "pb-care" }, icon(CARE[key] || "leaf"), h("div", {}, h("b", {}, ctx.t(CARE[key] ? `care_${key}` : "care_other")), h("div", {}, text))));
const face = (ctx, url, lazy) => picture(ctx, { picture: { from: "opb", url, file: "", pos: [50, 50] } }, null, lazy);

// onPick: nur das Bild einer Art wählen, die Pflanze bleibt, was sie ist
export function openSpecies(ctx, p, onDone, onPick) {
  const { t, root } = ctx;
  const lang = (ctx.hass().locale?.language || ctx.hass().language || "en").slice(0, 2).toLowerCase();
  let query = "";
  let timer;
  let turn = 0; // eine späte Antwort gehört nicht mehr zum eingetippten Text
  let answer = null;
  const list = h("div", { "aria-live": "polite" });
  const place = h("div");

  const problem = ({ problem: key, account, failed, until }) => {
    if (!account) return h("div", {}, info(t("bookNone")), h("div", { class: "pb-actions" }, h("a", { class: "pb-btn pb-primary", href: "/config/integrations/integration/open_plantbook_panel", target: "_top" }, icon("link"), t("bookEnter"))), h("p", { class: "pb-sub" }, t("bookHow")));
    if (failed || key === "bad_login") return info(t("err_bad_login"), "alert", true);
    if (until) return info(t("bookLimit", { when: ctx.dayOf(until) === ctx.dayOf(Date.now()) ? ctx.clock(until) : ctx.when(until) }), "clock", true);
    return key ? info(t(`err_${key}`), "alert", true) : null;
  };
  const card = (item) => h("button", { type: "button", "data-pid": item.pid, "aria-pressed": String(!onPick && item.pid === p.species?.pid), onclick: (e) => (onPick ? pickImage(item) : detail(item, e.currentTarget)) },
    face(ctx, item.image, true), h("b", {}, item.common || item.latin), item.common && h("span", { class: "pb-sub pb-latin" }, item.latin));
  const draw = () => {
    if (!answer) return;
    const { items, known } = answer;
    const typed = query.trim().length;
    const hint = problem(answer);
    list.replaceChildren(...[
      hint,
      typed > 0 && typed < LETTERS && answer.account && h("p", { class: "pb-count" }, t("bookLetters", { count: LETTERS })),
      items.length > 0 && [h("p", { class: "pb-count" }, known || answer.problem ? t("bookKnown") : items.length === 1 ? t("bookOne") : t("bookMany", { count: items.length })), h("div", { class: "pb-cards" }, items.map(card))],
      !items.length && !hint && typed >= LETTERS && info(t("bookNothing")),
    ].flat(Infinity).filter(Boolean));
  };
  const ask = async () => {
    const mine = (turn += 1);
    if (query.trim().length >= LETTERS) list.replaceChildren(h("div", { class: "pb-spin", role: "status", "aria-label": t("bookBusy") }));
    try {
      const found = await ctx.call("book_search", { text: query.trim() });
      if (mine !== turn) return;
      answer = found;
      draw();
    } catch (err) {
      if (mine === turn) list.replaceChildren(info(ctx.errorText(err), "alert", true));
    }
  };
  const field = h("input", { type: "search", placeholder: t("bookHint"), "aria-label": t("speciesSearch"), maxlength: 100, "data-key": "find", autocomplete: "off",
    oninput: () => { query = field.value; turn += 1; clearTimeout(timer); timer = setTimeout(ask, PAUSE); },
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); ask(); } } });
  const start = h("div", {}, h("label", { class: "pb-search" }, icon("search", 18), field), list,
    h("div", { class: "pb-actions" }, !onPick && button(t("speciesManual"), { iconName: "pen", "data-key": "manual", onclick: () => { dialog.close(); openManual(ctx, p, onDone); } })), h("p", { class: "pb-sub pb-lead" }, t("bookCredit")));
  const show = (title, body) => { dialog.heading.textContent = title; place.replaceChildren(body); dialog.content.scrollTop = 0; };
  const back = () => { show(t("speciesSearch"), start); field.focus({ preventScroll: true }); };

  const pickImage = (item) => { dialog.close(); onPick(item.image); };
  const detail = (item, el) => ctx.busy(el, async () => {
    const { species } = await ctx.call("book_species", { pid: item.pid, lang });
    if (!dialog.el.isConnected) return;
    const known = NAMES.filter((k) => species.limits[k]);
    show(species.common || species.latin, h("div", { class: "pb-art" }, h("div", {}, face(ctx, species.image), credit(species)), h("div", {},
      h("h3", {}, species.common || species.latin), species.common && h("span", { class: "pb-sub pb-latin" }, species.latin),
      known.length ? h("div", { class: "pb-spec" }, known.map((k) => h("div", {}, icon(METRICS[k].icon), h("span", {}, ctx.metric(k)), h("b", {}, ctx.range(k, species.limits[k]))))) : info(t("bookNoLimits")),
      h("div", { class: "pb-actions" }, button(t("bookBack"), { iconName: "back", onclick: back }), button(t("apply"), { iconName: "check", primary: true, "data-key": "take", onclick: () => { takeSpecies(p, species); dialog.close(); onDone(); } })),
      careRows(ctx, species.care))));
  });
  const dialog = openDialog(root, t, { title: t("speciesSearch"), body: place, onClose: () => { clearTimeout(timer); turn += 1; } });
  back();
  ask();
  return dialog;
}
// Quelle und Lizenz gehören zum Bild
export const credit = (species) => (species?.image_source || species?.image_license ? h("p", { class: "pb-sub pb-credit" }, [species.image_source, species.image_license].filter(Boolean).join(" · ")) : null);
