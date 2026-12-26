// Übersicht: Kacheln, Bereiche, Filter, Texte aus fremder Hand, Leer- und Fehlerzustand, Sprache, Rechte
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const tile = (name) => frame.locator(".pb-tile", { hasText: name });
  check("Titel und fünf Kacheln", (await frame.locator(".pb-title").textContent()) === "Pflanzen" && (await frame.locator(".pb-tile").count()) === 5);
  check("Bereiche in der Reihenfolge von Home Assistant, ohne Bereich zuletzt", (await frame.locator(".pb-frame h2").allTextContents()).join("|") === "Wohnzimmer|Balkon <u>oben</u>|Ohne Bereich", (await frame.locator(".pb-frame h2").allTextContents()).join("|"));
  const fonts = await page.evaluate(() => [...document.querySelector("#panel-frame").contentDocument.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule) => rule instanceof CSSFontFaceRule || rule.constructor.name === "CSSFontFaceRule").map((rule) => rule.cssText).join());
  check("Schrift von Home Assistant gilt auch im Rahmen", /Nachbau/.test(fonts) && /127\.0\.0\.1:\d+\/local\/nachbau\.woff2/.test(fonts), fonts);
  check("Namen bleiben Text", (await frame.locator(".pb-tile h3 *, .pb-tile .pb-sub *, h2 *").count()) === 0 && (await tile("Monstera <b>EG</b>").count()) === 1);
  const monstera = tile("Monstera");
  const moisture = monstera.locator(".pb-meter").first();
  check("Urteil und Bodenfeuchte mit Soll", /Braucht Wasser/.test(await monstera.locator(".pb-state").textContent()) && /^14%↓$/.test((await moisture.textContent()).replace(/\s/g, "")) && /20–60/.test(await moisture.getAttribute("title")));
  check("Kein Ring ums Bild", (await monstera.locator(".pb-pic").count()) === 1 && (await frame.locator(".pb-tile svg circle, .pb-ring").count()) === 0);
  check("Der schwächste Akku zählt", /71/.test(await monstera.locator(".pb-batt").textContent()) && /9/.test(await tile("Geigenfeige").locator(".pb-batt.pb-weak").textContent()));
  check("Ausgefallener Sensor ist weder gut noch trocken", /Sensor meldet nichts/.test(await tile("Olivenbaum").locator(".pb-state").textContent()) && (await tile("Olivenbaum").getAttribute("class")).includes("pb-s-lost") && (await tile("Olivenbaum").locator(".pb-do").count()) === 0);
  check("Pflanze ohne Sensor zeigt die nächste Aufgabe", /Giessen seit gestern fällig/.test(await tile("Efeutute").locator(".pb-facts2").textContent()) && /Giessen fällig/.test(await tile("Efeutute").textContent()));
  check("Weitere Werte aus Home Assistant", /Ein/.test(await tile("Geigenfeige").locator(".pb-facts2").last().textContent()));

  await frame.getByRole("radio", { name: /Brauchen dich/ }).click();
  check("Filter: brauchen dich", (await frame.locator(".pb-tile").count()) === 2);
  await frame.getByRole("radio", { name: /Ohne Messwerte/ }).click();
  check("Filter: ohne Messwerte", (await frame.locator(".pb-tile").count()) === 1);
  await page.evaluate(() => { for (const w of ["feuchte", "leitwert", "licht"]) window.__server.set(`sensor.topf_3_${w}`, 40); });
  check("Ist der Filter leer, steht wieder alles da", (await frame.locator(".pb-tile").count()) === 5);

  await monstera.locator(".pb-do").click();
  await monstera.locator(".pb-do").waitFor({ state: "visible" });
  const [call] = await calls(page, "done");
  check("Gegossen direkt auf der Kachel", call?.kind === "water" && call.plant_id === (await page.evaluate(() => window.ID.monstera)));
  await tile("Efeutute").locator(".pb-do").click();
  await page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/done")).length === 2);
  check("Fällige Aufgabe trägt ihre Kennung", (await calls(page, "done"))[1].task_id === "2".repeat(32));

  check("Nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  check("Alles gross genug für den Finger", !(await tooSmall(frame)), await tooSmall(frame));
  await page.screenshot({ path: `${outDir}base-${mobile ? "mobile" : "desktop"}.png` });
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();

  // Menüknopf nur schmal, Meldung an Home Assistant
  const narrow = await open(browser, { mobile, lang: "en", theme: "dark" });
  check("Englisch", (await narrow.frame.locator(".pb-title").textContent()) === "Plants" && /Needs water/.test(await narrow.frame.locator(".pb-tile").first().textContent()));
  const accent = () => narrow.frame.locator("open-plantbook-panel").evaluate((el) => { const probe = document.createElement("i"); probe.style.color = "var(--pb-accent)"; el.shadowRoot.append(probe); const { color } = getComputedStyle(probe); probe.remove(); return color; });
  check("Dunkles Design: heller Akzent", (await accent()) === "rgb(45, 212, 191)", await accent());
  const menu = narrow.frame.getByRole("button", { name: "Open menu" });
  check("Menüknopf", (await menu.count()) === (mobile ? 1 : 0));
  if (mobile) { await menu.click(); check("Menü geöffnet", (await narrow.page.evaluate(() => window.__menu)) === 1); }
  await narrow.page.evaluate(() => { window.__server.language = "de"; window.__server.changed(); });
  await narrow.frame.locator(".pb-title", { hasText: "Pflanzen" }).waitFor();
  check("Sprachwechsel ohne Neuladen", /Braucht Wasser/.test(await narrow.frame.locator(".pb-tile").first().textContent()));
  await narrow.ctx.close();

  const empty = await open(browser, { mobile, data: "empty" });
  check("Leer: Erklärung und Knopf", (await empty.frame.locator(".pb-empty button").count()) === 1);
  await empty.frame.locator(".pb-empty button").click();
  await empty.frame.getByRole("dialog").waitFor();
  check("Der Knopf öffnet den Ablauf", true);
  await empty.ctx.close();
  const reader = await open(browser, { mobile, data: "empty", admin: 0 });
  check("Leer ohne Rechte: kein Knopf", (await reader.frame.locator(".pb-empty button").count()) === 0 && (await reader.frame.locator('[data-key="add"]').isHidden()));
  await reader.ctx.close();

  const broken = await open(browser, { mobile, data: "error" });
  const text = await broken.frame.locator(".pb-empty").textContent();
  check("Fehler: eigener Text, nie der innere", !text.includes("Interner Text") && (await broken.frame.locator(".pb-empty button").count()) === 1);
  await broken.page.evaluate(() => { window.__server.case = "plants"; });
  await broken.frame.locator(".pb-empty button").click();
  await broken.frame.locator(".pb-tile").first().waitFor();
  check("Nochmals versuchen hilft", true);
  await broken.ctx.close();
}
await browser.close();
done();
