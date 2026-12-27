// Gemeinsame Hilfen der Panel-Suiten: Browser, Nachbau öffnen, Prüfungen mit PASS/FAIL (wie Alarmageddon und Device Panel).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

export const PORT = Number(process.env.PANEL_PORT || 8980);
export const outDir = fileURLToPath(new URL("./output/", import.meta.url));
mkdirSync(outDir, { recursive: true });
// Eigener Chromium über CHROMIUM_PATH, sonst der von "npx playwright-core install chromium"
export const launch = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

const DESKTOP = { viewport: { width: 1400, height: 950 }, deviceScaleFactor: Number(process.env.PANEL_SCALE || 1) };
const MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

// Welche Geräte diese Suite prüft (false Desktop, true Telefon): run.mjs startet beide nebeneinander, von Hand läuft beides
export const devices = { desktop: [false], mobile: [true] }[process.env.PANEL_DEVICE] || [false, true];

let failures = 0;
export function check(name, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? `: ${detail}` : ""}`);
}
export const done = () => process.exit(failures ? 1 : 0);

export async function open(browser, { mobile = false, lang = "de", theme = "light", data = "plants", admin = 1, extra = "", calm = false } = {}) {
  const ctx = await browser.newContext({ ...(mobile ? MOBILE : DESKTOP), reducedMotion: calm ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${PORT}/?lang=${lang}&theme=${theme}&case=${data}&narrow=${mobile ? 1 : 0}&admin=${admin}${extra}`);
  const frame = page.frameLocator("#panel-frame");
  // Locator von Playwright sehen durch das offene Shadow DOM
  await frame.locator(".pb-content > *").first().waitFor();
  return { ctx, page, frame, errors };
}

// Ragt im sichtbaren Bereich oder im Dialog etwas seitlich hinaus? Auch mit breiterer Schrift: welche installiert oder in Home Assistant gewählt ist, weiss niemand
export const overflow = (frame) => frame.locator("open-plantbook-panel").evaluate((panel) => {
  const wide = document.createElement("style");
  wide.textContent = "* { letter-spacing: .08em !important; }";
  const look = (how) => [...panel.shadowRoot.querySelectorAll(".pb-content, .pb-db")].filter((el) => el.scrollWidth > el.clientWidth).map((el) => {
    const right = el.getBoundingClientRect().left + el.clientWidth;
    const deepest = [...el.querySelectorAll("*")].filter((x) => x.getBoundingClientRect().right > right + 1).slice(0, 3).map((x) => `${x.tagName}.${x.getAttribute("class")}`);
    return `${how} ${el.className} +${el.scrollWidth - el.clientWidth} (${deepest.join(", ")})`;
  });
  const found = look("normal");
  panel.shadowRoot.append(wide);
  found.push(...look("breite Schrift"));
  wide.remove();
  return found.join("; ");
});
// Bedienelemente unter 44 px Höhe oder Breite (Schalter haben eine grössere Trefferfläche)
export const tooSmall = (frame) => frame.locator("open-plantbook-panel").evaluate(async (panel) => {
  // Ein Dialog öffnet sich mit 98 % Grösse: erst danach messen
  await Promise.all([...panel.shadowRoot.querySelectorAll(".pb-dlg")].flatMap((el) => el.getAnimations()).map((a) => a.finished));
  // Auch mit schmalerer Schrift: in der CI war ein kurzer Knopf darum zu klein
  const narrow = document.createElement("style");
  narrow.textContent = "* { letter-spacing: -.15em !important; }";
  panel.shadowRoot.append(narrow);
  const small = [...panel.shadowRoot.querySelectorAll("button, input, select")].filter((el) => {
    const box = el.getBoundingClientRect();
    return box.width && !el.matches(".pb-tg, .pb-search input, .pb-grip, input[type=range]") && (box.height < 43.5 || box.width < 43.5);
  }).map((el) => `${el.className || el.textContent}`).join();
  narrow.remove();
  return small;
});
export const calls = (page, type) => page.evaluate((name) => window.__server.calls.filter((c) => c.type === `open_plantbook_panel/${name}`), type);
