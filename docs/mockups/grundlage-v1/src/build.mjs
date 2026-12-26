// Baut mockup.html (eine Datei zum Ausprobieren, auch am Telefon) und zeichnet die Bilder: node src/build.mjs (nur HTML: ONLY=html)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => readFileSync(here(path), "utf-8");
const wrap = (name) => {
  let code = read(`./base/${name}.js`).replaceAll("import.meta.url", '"http://x/"').replace(/import\(`\.\/([\w-]+)\.js\$\{V\}`\)/g, '__mod("$1")');
  const names = [...code.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gm)].map((m) => m[1]);
  code = code.replace(/^export /gm, "");
  return `__defs[${JSON.stringify(name)}] = async () => { ${code}\nreturn { ${names.join(", ")} }; };`;
};
const modules = ["icons", "styles", "ui", "order"].map(wrap);
const app = read("./app.js").split("\nconst query");
const colors = (dark) => (dark ? "--primary-background-color:#111;--card-background-color:#1c1c1c;--primary-text-color:#e6e6e6;--secondary-text-color:#9ba1a8;--divider-color:rgba(255,255,255,.1);color-scheme:dark" : "--primary-background-color:#f4f6f9;--card-background-color:#fff;--primary-text-color:#1f2328;--secondary-text-color:#5d6572;--divider-color:rgba(15,23,42,.1);color-scheme:light");
writeFileSync(here("../mockup.html"), `<!DOCTYPE html><html lang="de-CH"><head><meta charset="utf-8"><title>Open Plantbook Panel: Mockup</title><meta name="claude:search" content="Klickbares Mockup einer Oberfläche für Zimmerpflanzen in Home Assistant: Kacheln mit Bild und Messwerten je Bereich, Pflanze hinzufügen mit Artensuche, freie Wahl der Sensoren, Grenzwerte, Mitteilungen, Erinnerungen und Empfängergruppen. Varianten lassen sich unten rechts umschalten. Alle Daten sind erfunden."><meta name="viewport" content="width=device-width, initial-scale=1"><style>
:root{${colors(false)}}
@media (prefers-color-scheme:dark){:root{${colors(true)}}}
:root[data-theme="light"]{${colors(false)}}:root[data-theme="dark"]{${colors(true)}}
:root.light{${colors(false)}}:root.dark{${colors(true)}}
html,body{margin:0;height:100%;background:var(--primary-background-color);font-family:Roboto,system-ui,sans-serif}pb-mock{display:flex;height:100dvh}</style></head><body><script type="module">
const __defs = {}, __done = {}; const __mod = (name) => (__done[name] ||= __defs[name]());
${modules.join("\n")}
${app[0]}
${["plants", "data", "css", "tile", "parts", "windows"].map((n) => read(`./${n}.js`)).join("\n")}
const query${app[1]}
</script></body></html>`);
if (process.env.ONLY === "html") process.exit(0);

const { chromium } = createRequire(import.meta.url)("playwright");
const { SHOTS } = await import("./shots.mjs");
const browser = await chromium.launch();
const only = process.argv[2];
const jobs = SHOTS.filter(([name]) => !only || name.includes(only)).flatMap(([name, params, act]) => [false, true].map((phone) => async () => {
  const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "de-CH" } : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: "de-CH" });
  page.on("pageerror", (e) => console.log(name, e.message));
  await page.goto(`file://${here("../mockup.html")}?shot&theme=${phone ? "dark" : "light"}&${params}`);
  await page.locator("body[data-ready]").waitFor({ timeout: 5000 });
  if (act) await act(page, phone);
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => { const r = document.querySelector("pb-mock").shadowRoot; return [r.querySelector(".pb-content"), ...r.querySelectorAll(".pb-db")].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className); });
  if (wide.length) console.log("zu breit", name, phone, wide);
  await page.screenshot({ path: here(`../${name}-${phone ? "telefon" : "desktop"}.jpg`), type: "jpeg", quality: 86 });
  await page.close();
}));
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map((job) => job()));
await browser.close();
