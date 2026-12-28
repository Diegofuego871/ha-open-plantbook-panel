// Bilder für README und Handbuch, mit erfundenen Daten und gezeichneten Pflanzen: CHROMIUM_PATH=... node shots.mjs
import { fileURLToPath } from "node:url";
import { PORT, launch, open } from "./lib.mjs";
import { startServer } from "./server.mjs";

const server = await startServer(PORT);
const browser = await launch();
const out = (name) => fileURLToPath(new URL(`../../docs/images/${name}.jpg`, import.meta.url));
const settings = async (f, tab) => { await f.locator('[data-key="settings"]').first().click(); await f.locator(`[data-tab="${tab}"]`).click(); };
const SHOTS = {
  overview: async () => {},
  display: (f) => settings(f, "look"),
  sensors: (f) => settings(f, "sensors"),
  message: async (f, lang) => {
    await settings(f, "push");
    await f.locator('[data-key="block:text"]').click();
    const text = f.locator('[data-block="text"]').getByRole("textbox");
    await text.click();
    await text.press("Control+A");
    await text.press("Delete");
    const words = lang === "de" ? ["Durst! ", "plant", "hat nur noch ", "value", "Wasser, zuletzt gegossen ", "watered"] : ["Thirsty! ", "plant", "is down to ", "value", "water, last watered ", "watered"];
    for (const word of words) await (/^(plant|value|watered)$/.test(word) ? f.locator(`[data-add="${word}"]`).click() : text.pressSequentially(word));
    await text.scrollIntoViewIfNeeded();
  },
  reminder: async (f) => {
    await settings(f, "remind");
    await f.locator('[data-key="plannew"]').click();
    for (const i of [1, 2]) await f.locator("[data-plant]").nth(i).click();
    await f.locator(".pb-ask").first().evaluate((el) => { el.closest(".pb-db").scrollTop = 0; });
  },
  detail: async (f) => { await f.locator('[data-key="open"]').first().click(); await f.locator('[data-tab="stats"]').click(); await f.locator('[data-tab="30"]').click(); await f.locator(".pb-reveal").waitFor({ state: "attached" }); await f.locator(".pb-stats").evaluate(() => new Promise((ok) => { setTimeout(ok, 1200); })); },
  recipients: async (f) => { await f.locator('[data-key="hub"]').click(); },
  times: async (f) => { await f.locator('[data-key="hub"]').click(); await f.locator('[data-tab="times"]').click(); },
  cards: async (f) => { await f.locator('[data-key="hub"]').click(); await f.locator('[data-tab="cards"]').click(); },
};
const PHONE = ["overview", "display", "detail", "message"];
await Promise.all(["de", "en"].flatMap((lang) => [false, true].map(async (mobile) => {
  for (const [name, go] of Object.entries(SHOTS)) {
    if (mobile && !PHONE.includes(name)) continue;
    const { ctx, page, frame, errors } = await open(browser, { mobile, lang, data: "demo", theme: mobile && name !== "overview" ? "dark" : "light" });
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1280, height: 860 });
    try {
      await go(frame, lang);
      await page.waitForTimeout(700);
      await page.screenshot({ path: out(`${name}${mobile ? "-phone" : ""}-${lang}`), type: "jpeg", quality: 88, animations: "disabled" });
    } catch (err) {
      console.log("FAIL", name, mobile, lang, err.message.slice(0, 300));
    }
    if (errors.length) console.log(name, errors);
    await ctx.close();
  }
})));
await browser.close();
server.close();
