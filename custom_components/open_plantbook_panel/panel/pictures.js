// Bild einer Pflanze: von OpenPlantbook, eigenes Foto, Adresse oder die Zeichnung. Was hinter der Anmeldung liegt, bekommt eine signierte Adresse.
const V = new URL(import.meta.url).search;
const { h } = await import(`./ui.js${V}`);

// Eigene Zeichnung, gleich wie im Symbol der Integration
const PLANT = "<path d='M128 212V112' stroke='#237a43' stroke-width='13' stroke-linecap='round'/><path d='M128 142C128 100 98 74 58 76 58 116 86 144 128 142Z' fill='#2f9e58'/><path d='M128 122C126 86 154 58 196 58 198 98 168 126 128 122Z' fill='#5cc27f'/>";
export const LOGO = `<svg viewBox="0 0 256 256" width="40" height="40" aria-hidden="true"><circle cx="128" cy="128" r="112" fill="none" stroke="#2f9e58" stroke-opacity=".25" stroke-width="22"/><circle cx="128" cy="128" r="112" fill="none" stroke="#2f9e58" stroke-width="22" stroke-linecap="round" stroke-dasharray="470 704" transform="rotate(-90 128 128)"/>${PLANT}</svg>`;
export const DRAWING = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'><rect width='256' height='256' fill='#dcefe0'/><g transform='translate(0 -8)'>${PLANT}</g></svg>`)}`;

// Länger gültig, als ein Bild zum Laden braucht: beim nächsten Zeichnen soll der Browser dieselbe Adresse aus seinem Speicher nehmen
const VALID = 3600;
const signed = new Map();

export function pathOf(plant) {
  const { from, url, file } = plant.picture;
  if (from === "own") return file ? `/api/open_plantbook_panel/picture/${file}` : null;
  if (from === "opb") return url || plant.species?.image || null;
  return from === "url" ? url || null : null;
}

async function sign(ctx, path, again) {
  const known = signed.get(path);
  if (known && !again && known.until > Date.now()) return known.url;
  const url = ctx.hass().callWS({ type: "auth/sign_path", path, expires: VALID }).then((answer) => answer.path);
  signed.set(path, { url, until: Date.now() + (VALID - 300) * 1000 });
  url.catch(() => signed.delete(path));
  return url;
}

// Der Ausschnitt. pos in Prozent sagt je Achse, welcher Teil des Überstands links und oben wegfällt, zoom vergrössert. Liegt der Fixpunkt der
// Vergrösserung an derselben Stelle, gilt pos für das vergrösserte Bild genau gleich, unabhängig davon, wie gross es gerade gezeigt wird.
export function place(img, { pos: [x, y] = [50, 50], zoom = 1 }) {
  img.style.objectPosition = `${x}% ${y}%`;
  img.style.transformOrigin = `${x}% ${y}%`;
  img.style.transform = zoom > 1 ? `scale(${zoom})` : "";
}

// Dasselbe Element weiterverwenden, solange das Bild dasselbe ist: sonst lädt und blinkt es bei jeder Änderung eines Messwerts
export function picture(ctx, plant, old, lazy = false) {
  const path = pathOf(plant);
  // Der Bildserver soll nicht erfahren, unter welcher Adresse dieses Home Assistant läuft
  const el = old?.dataset.path === String(path) ? old : h("span", { class: "pb-pic", "data-path": String(path) }, h("img", { alt: "", draggable: "false", referrerpolicy: "no-referrer", decoding: "async", loading: lazy ? "lazy" : undefined }));
  const img = el.firstChild;
  place(img, plant.picture);
  if (el === old) return el;
  if (!path) img.src = DRAWING;
  else if (path.startsWith("https://") || path.startsWith("/local/")) {
    img.onerror = () => { img.onerror = null; img.src = DRAWING; };
    img.src = path;
  } else {
    const put = (again) => sign(ctx, path, again).then((url) => { img.src = url; }, () => { img.onerror = null; img.src = DRAWING; });
    // Einmal neu signieren: Home Assistant wurde vielleicht neu gestartet
    img.onerror = () => { img.onerror = () => { img.onerror = null; img.src = DRAWING; }; put(true); };
    put(false);
  }
  return el;
}
