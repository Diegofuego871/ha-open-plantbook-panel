// Vorbereitung des iframe-Dokuments, in dem das Panel läuft (Vorbild: Alarmageddon).

// Farben und Schrift, die das Panel per var(--...) nutzt. CSS-Variablen erben nicht über die Dokumentgrenze eines iframes; ohne diese Übernahme wäre
// das Panel auch im dunklen Design hell.
export const THEME_VARS = [
  "--primary-background-color",
  "--card-background-color",
  "--primary-text-color",
  "--secondary-text-color",
  "--divider-color",
  "--ha-font-family-body",
];

// Alle Module gleichzeitig anfordern: sie importieren einander der Reihe nach, sonst holte der Browser eine Datei nach der anderen.
// Neue Datei unter panel/: hier eintragen, nach allem, was sie beim Start importiert (tests/test_panel.py prüft Liste und Reihenfolge).
// Was nach dem Panel steht, wird erst bei Bedarf geladen.
export const MODULES = ["styles", "icons", "strings", "ui", "metrics", "order", "context", "pictures", "tiles", "parts", "plan", "species", "past", "export", "text", "times", "push", "hub", "settings-dialog", "chart", "stats", "detail", "open-plantbook-panel", "egg"];

// Gleicher Cache-Buster wie am Einstieg (?v=...), damit nach einem Update nie eine alte Datei zum neuen Einstieg geladen wird
function preload(doc, base, search, names) {
  for (const name of names) {
    const link = doc.createElement("link");
    link.rel = "modulepreload";
    link.href = new URL(`./${name}.js${search}`, base).href;
    doc.head.appendChild(link);
  }
}

// Startet die Module der Reihe nach bis und mit last und liefert sie nach Namen. Geladen werden sie gleichzeitig, gestartet nicht: Wollen in WebKit
// (Safari, iPhone) zwei Module gleichzeitig ein drittes, das selbst noch wartet, bekommt eines es zu früh, und das Panel bliebe leer. Aus demselben
// Grund warten auch zwei Aufrufe aufeinander, etwa Karte und Karteneditor.
let before = Promise.resolve();
export function startTo(last, search) {
  const names = MODULES.slice(0, MODULES.indexOf(last) + 1);
  preload(document, import.meta.url, search, names);
  const all = before.then(async () => {
    const found = {};
    for (const name of names) found[name] = await import(`./${name}.js${search}`);
    return found;
  });
  before = all.catch(() => {});
  return all;
}

// Werte am iframe-Element im Elternfenster lesen statt am <html>: dort sind alle Variablen aufgelöst, die Home Assistant entlang des Pfads bis zum
// Panel setzt.
export function syncTheme(win) {
  let cs;
  try {
    const source = win.frameElement || win.parent.document.documentElement;
    cs = win.parent.getComputedStyle(source);
  } catch (err) {
    return;
  }
  const style = win.document.documentElement.style;
  for (const name of THEME_VARS) {
    const value = cs.getPropertyValue(name).trim();
    if (value) style.setProperty(name, value);
    else style.removeProperty(name);
  }
}

// Schriften gelten nur im Dokument, das sie lädt. Ohne diese Übernahme stünde das Panel überall dort in einer Ersatzschrift, wo "Roboto" nicht
// installiert ist (iPhone, Mac, Windows). Geladen wird nichts Neues: dieselben Dateien liegen schon im Zwischenspeicher des Browsers.
export function shareFonts(win) {
  try {
    const faces = [...win.parent.document.styleSheets].flatMap((sheet) => {
      let rules;
      try {
        rules = [...sheet.cssRules];
      } catch (err) {
        return []; // Stile von fremden Adressen sind nicht lesbar
      }
      return rules.filter((rule) => rule.constructor.name === "CSSFontFaceRule").map((rule) => rule.cssText.replace(/url\("([^"]+)"\)/g, (_, url) => `url("${new URL(url, sheet.href || win.parent.location.href)}")`));
    });
    const style = win.document.createElement("style");
    style.textContent = faces.join("\n");
    win.document.head.appendChild(style);
  } catch (err) {
    // Ohne Zugriff aufs Elternfenster bleibt die Ersatzschrift
  }
}

// Ein Designwechsel in Home Assistant ändert Attribute am <html> des Elternfensters: der Beobachter übernimmt ihn sofort, das Intervall fängt alles
// andere ab
export function watchTheme(win) {
  syncTheme(win);
  setInterval(() => syncTheme(win), 5000);
  try {
    const observer = new MutationObserver(() => syncTheme(win));
    observer.observe(win.parent.document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    win.addEventListener("pagehide", () => observer.disconnect());
  } catch (err) {
    // Ohne Zugriff aufs Elternfenster bleibt es beim Intervall.
  }
}
