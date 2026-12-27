// Dashboard-Karte: Auswahl, Anzeige wie im Panel oder eigene, Knöpfe, Fenster, Editor, Benutzer ohne Rechte
import { check, devices, done, launch, outDir, PORT } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const load = async (query = "") => {
    const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1200, height: 900 }, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`http://127.0.0.1:${PORT}/card-sim.html?lang=de${query}`);
    await page.locator("body[data-ready]").waitFor();
    return { ctx, page, errors };
  };
  const { ctx, page, errors } = await load();
  const cards = await page.evaluate(() => window.customCards.map((c) => c.name));
  check("Jede Pflanze einzeln in der Kartenauswahl, fremde Karten bleiben", cards.length === 6 && cards[0] === "Andere" && cards.includes("Geigenfeige"), cards.join());
  const config = await page.evaluate(() => window.__pick(window.customCards.find((c) => c.name.startsWith("Monstera")).type));
  check("Gespeichert wird der feste Typ", config.type === "custom:open-plantbook-card" && config.device_id === "device-a", JSON.stringify(config));
  await page.evaluate((c) => { window.__add(c); window.__add({ ...c, show: { layout: "compact", color: "#db2777", image: false } }); window.__add({ type: "custom:open-plantbook-card", device_id: "fehlt" }); }, config);
  const card = page.locator("open-plantbook-card").first();
  await card.locator(".pb-tile").waitFor();
  check("Kachel wie im Panel", /Braucht Wasser/.test(await card.locator(".pb-tile").textContent()) && (await card.locator('[data-key="settings"]').count()) === 0);
  const own = page.locator("open-plantbook-card").nth(1).locator(".pb-tile");
  check("Eigene Anzeige nur für diese Karte", (await own.getAttribute("class")).includes("pb-compact") && (await own.locator("img").count()) === 0);
  check("Unbekannte Pflanze: Hinweis", await page.locator("open-plantbook-card").nth(2).locator(".pb-none").isVisible());
  await page.evaluate(() => window.__server.set("sensor.topf_1_feuchte", 45));
  check("Folgt dem Zustand", /45/.test(await card.locator(".pb-big").textContent()));
  await page.evaluate(() => window.__server.set("sensor.topf_1_feuchte", 14));
  await card.locator(".pb-do").click();
  await card.locator('[data-key="undo"]').waitFor();
  const [entry] = await page.evaluate(() => window.__server.calls.filter((c) => c.type.endsWith("/done")));
  check("Administrator: über den Befehl des Panels, ohne Rückfrage, auf beiden Karten Rückgängig", entry.kind === "water" && (await page.getByRole("dialog").count()) === 0 && (await own.locator('[data-key="undo"]').count()) === 1);
  await page.waitForTimeout(750);
  await own.locator('[data-key="undo"]').click();
  await card.locator('[data-key="done"]').waitFor();
  check("Auf der Karte zurückgenommen", (await page.evaluate(() => window.__server.calls.filter((c) => c.type.endsWith("/undo")).length)) === 1);
  check("Karte passt in ihre Spalte", await card.evaluate((el) => el.shadowRoot.querySelector(".pb-tile").scrollWidth <= el.clientWidth));
  await page.screenshot({ path: `${outDir}card-${mobile ? "mobile" : "desktop"}.png` });

  await card.locator(".pb-open").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator(".pb-reveal").waitFor({ state: "attached" });
  await dialog.getByRole("tab", { name: "Übersicht" }).click();
  check("Antippen öffnet das Fenster über dem Dashboard", (await dialog.locator(".pb-read").count()) === 7);
  // Neustart von Home Assistant: Die Integration ist beim Wiederverbinden noch nicht geladen
  await page.evaluate(() => { window.__server.connection.restart(); window.__server.states = { ...window.__server.states, "sensor.topf_1_feuchte": { ...window.__server.states["sensor.topf_1_feuchte"], state: "47" } }; });
  await page.waitForTimeout(1500);
  const waiting = await page.evaluate(() => { const count = window.__server.subscribers.size; window.__server.away = false; return count; });
  await page.waitForFunction(() => window.__server.subscribers.size > 0, null, { timeout: 6000 }).catch(() => {});
  const fresh = await dialog.locator(".pb-read").first().textContent();
  check("Nach einem Neustart von Home Assistant folgt das offene Fenster wieder", waiting === 0 && fresh.includes("47") && (await page.evaluate(() => window.__server.subscribers.size === 1 && window.__server.most === 1)), fresh);
  await page.evaluate(() => window.__server.set("sensor.topf_1_feuchte", 14));
  await dialog.locator('[data-key="gear"]').click();
  await page.getByRole("dialog").last().locator(".pb-idcard").waitFor();
  check("Von dort in die Einstellungen", true);
  await page.evaluate(() => window.dispatchEvent(new Event("location-changed")));
  check("Eine andere Seite schliesst es", (await page.getByRole("dialog").count()) === 0 && (await page.evaluate(() => window.__server.subscribers.size + window.__server.connection.listening())) === 0);

  // Editor
  await page.evaluate((c) => { document.getElementById("board").replaceChildren(); return window.__edit(c); }, config);
  const editor = page.locator("open-plantbook-card-editor");
  await editor.getByRole("radio", { name: "Nur für diese Karte" }).click();
  await editor.getByRole("radio", { name: "Kompakt" }).click();
  await editor.locator('[data-key="show:humidity"]').click();
  let now = await page.evaluate(() => window.__config);
  check("Editor: eigene Anzeige", now.show.layout === "compact" && now.show.hide.includes("humidity") && now.type === "custom:open-plantbook-card");
  check("Editor: ragt nicht hinaus", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await editor.locator('[data-key="plant"]').selectOption("device-b");
  await editor.getByRole("radio", { name: "Wie im Panel" }).click();
  now = await page.evaluate(() => window.__config);
  check("Editor: zurück zu 'Wie im Panel'", now.device_id === "device-b" && !("show" in now));
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();

  const late = await load("&late=1&admin=0");
  await late.page.evaluate(() => { window.__push(); window.__add({ type: "custom:open-plantbook-card", device_id: "device-c" }); });
  const tile = late.page.locator("open-plantbook-card .pb-tile");
  await tile.waitFor();
  await tile.locator(".pb-do").click();
  await tile.locator('[data-key="undo"]').waitFor();
  check("Ohne Rechte: eingetragen, ohne Rückfrage", (await late.page.evaluate(() => window.__server.calls.map((c) => c.type).join())) === "open_plantbook_panel/done");
  await late.page.waitForTimeout(750);
  await tile.locator('[data-key="undo"]').click();
  await tile.locator('[data-key="done"]').waitFor();
  await tile.locator(".pb-open").click();
  await late.page.locator(".pb-stats").waitFor();
  await late.page.getByRole("tab", { name: "Übersicht" }).click();
  check("Ohne Rechte: im Fenster nur \"Gegossen\"", (await late.page.locator('[data-key^="do:"]').count()) === 1 && (await late.page.locator('[data-key="do:water"]').count()) === 1);
  check("Keine Fehler ohne Rechte", !late.errors.length, late.errors.join("; "));
  await late.ctx.close();
}
await browser.close();
done();
