// Baut mockup.html (eine Datei, auch am Telefon) aus den echten Bausteinen des Panels und zeichnet die Bilder: node src/build.mjs (nur HTML: ONLY=html)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const PANEL = "../../../../custom_components/open_plantbook_panel/panel";
const wrap = (name) => {
  let code = readFileSync(here(`${PANEL}/${name}.js`), "utf-8").replaceAll("import.meta.url", '"http://x/"').replace(/import\(`\.\/([\w-]+)\.js\$\{V\}`\)/g, '__mod("$1")').replaceAll("import(`./${name}.js${V}`)", "__mod(name)");
  const names = [...code.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gm)].map((m) => m[1]);
  code = code.replace(/^export /gm, "");
  return `__defs[${JSON.stringify(name)}] = async () => { ${code}\nreturn { ${names.join(", ")} }; };`;
};
const colors = (dark) => (dark ? "--primary-background-color:#111;--card-background-color:#1c1c1c;--primary-text-color:#e6e6e6;--secondary-text-color:#9ba1a8;--divider-color:rgba(255,255,255,.1);color-scheme:dark" : "--primary-background-color:#f4f6f9;--card-background-color:#fff;--primary-text-color:#1f2328;--secondary-text-color:#5d6572;--divider-color:rgba(15,23,42,.1);color-scheme:light");
writeFileSync(here("../mockup.html"), `<!DOCTYPE html><html lang="de-CH"><head><meta charset="utf-8"><title>Open Plantbook Panel: Erinnerungen nach Zeitplan</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>
:root{${colors(false)}}
@media (prefers-color-scheme:dark){:root{${colors(true)}}}
:root[data-theme="light"]{${colors(false)}}:root[data-theme="dark"]{${colors(true)}}
html,body{margin:0;min-height:100%;background:var(--primary-background-color);font-family:Roboto,system-ui,sans-serif}pb-mock{display:block}</style></head><body><script type="module">
const __defs = {}, __done = {}; const __mod = (name) => (__done[name] ||= __defs[name]());
${["icons", "styles", "ui", "strings", "metrics", "pictures", "tiles"].map(wrap).join("\n")}
${readFileSync(here("./app.js"), "utf-8")}
</script></body></html>`);
if (process.env.ONLY === "html") process.exit(0);

const { chromium } = createRequire(import.meta.url)("playwright");
const { SHOTS } = await import("./shots.mjs");
const browser = await chromium.launch();
const jobs = SHOTS.flatMap(([name, view, act]) => [false, true].map((phone) => async () => {
  const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "de-CH" } : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: "de-CH" });
  page.on("pageerror", (e) => console.log(name, e.message));
  await page.goto(`file://${here("../mockup.html")}?theme=${phone ? "dark" : "light"}&view=${view}`);
  await page.locator("body[data-ready]").waitFor({ timeout: 5000 });
  if (act) await act(page);
  await page.waitForTimeout(400);
  const wide = await page.evaluate(() => [...document.querySelector("pb-mock").shadowRoot.querySelectorAll(".pb-db, .home")].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className));
  if (wide.length) console.log("zu breit", name, phone, wide);
  await page.screenshot({ path: here(`../${name}-${phone ? "telefon" : "desktop"}.jpg`), type: "jpeg", quality: 86 });
  await page.close();
}));
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map((job) => job()));
await browser.close();
