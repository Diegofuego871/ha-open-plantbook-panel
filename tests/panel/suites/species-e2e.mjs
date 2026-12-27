// Art suchen und übernehmen, Kontingent aufgebraucht, ohne Konto
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const find = top.locator('[data-key="find"]');
  const cards = top.locator(".pb-cards > button");
  await frame.locator('[data-key="add"]').click();
  await dialog.locator('[data-key="species"]').click();
  await page.evaluate(() => { window.__server.slow = 1500; });
  await find.pressSequentially("monstera", { delay: 40 });
  // Der Kreis dreht sich an Ort: seine Mitte bleibt über die ganze Umdrehung stehen
  const spin = await frame.locator(".pb-spin").first().evaluate((el) => {
    const [turn] = el.getAnimations();
    turn.pause();
    return [0, 200, 400, 600].map((at) => { turn.currentTime = at; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  });
  check("Der Ladekreis bleibt an seinem Ort", spin.every(([x, y]) => Math.hypot(x - spin[0][0], y - spin[0][1]) < 1), JSON.stringify(spin));
  await page.evaluate(() => { window.__server.slow = 0; });
  await cards.first().waitFor();
  check("Eine Anfrage je Wort, nicht je Buchstabe", (await calls(page, "book_search")).filter((c) => c.text.length >= 3).length === 1);
  check("Treffer mit Bild und beiden Namen", (await cards.count()) === 2 && /Fensterblatt/.test(await cards.first().textContent()) && (await cards.first().locator("img").getAttribute("referrerpolicy")) === "no-referrer");
  check("Suche: nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${outDir}species-${mobile ? "mobile" : "desktop"}.png` });
  await find.fill("pilea");
  await find.press("Enter");
  await top.locator('[data-pid="pilea erfunden"]').click();
  await top.locator(".pb-art").waitFor();
  const text = await top.textContent();
  check("Grenzwerte, Pflege, Quelle und Lizenz als Text", /18–50/.test(text) && text.includes("<i>trocken</i>") && text.includes("Pilea <b>erfunden</b>") && /Erfundene Quelle · CC0/.test(text));
  check("Art: nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  check("Art: gross genug", !(await tooSmall(frame)), await tooSmall(frame));
  await page.screenshot({ path: `${outDir}species-one-${mobile ? "mobile" : "desktop"}.png` });
  await top.locator('[data-key="take"]').click();
  check("Name und Bild übernommen", (await dialog.locator('[data-key="name"]').inputValue()) === "Ufopflanze" && (await dialog.locator(".pb-photo img").getAttribute("src")) === "/local/bild.svg");
  // Das Bild ist selbst ein <span>: die Regel für das Kamerasymbol darf es nicht treffen
  const sizes = await dialog.locator(".pb-photo").evaluate((el) => [".pb-pic", ".pb-pic img", ":scope > :last-child"].map((q) => { const { width, height } = el.querySelector(q).getBoundingClientRect(); return `${Math.round(width)}x${Math.round(height)}`; }).join());
  const edge = mobile ? 88 : 104;
  check("Das Bild füllt den Knopf, das Kamerasymbol bleibt klein", sizes === `${edge}x${edge},${edge}x${edge},30x30`, sizes);
  await dialog.locator('[data-key="next"]').click();
  await dialog.locator('[data-key="sensor:moisture"]').click();
  await top.locator('[data-id="sensor.topf_4_feuchte"]').click();
  await dialog.locator('[data-key="next"]').click();
  check("Grenzwerte der Art", (await dialog.locator('[data-key="limit:moisture:0"]').inputValue()) === "18" && /OpenPlantbook/.test(await dialog.textContent()));
  await dialog.locator('[data-key="now"]').click();
  // Mit Feuchtesensor öffnet sich danach die Suche nach früherem Giessen
  await frame.getByRole("dialog", { name: "Früheres Giessen" }).getByRole("button", { name: "Abbrechen" }).click();
  await dialog.waitFor({ state: "detached" });
  const [{ plant }] = await calls(page, "add_plant");
  check("Gespeichert mit Kennung, Bild und Pflege", plant.species.pid === "pilea erfunden" && plant.picture.from === "opb" && plant.limits.moisture.join() === "18,50" && !!plant.species.care.watering);

  // Eigener Grenzwert bleibt beim Wechsel der Art, der übernommene wechselt mit
  await frame.locator(".pb-tile", { hasText: "Geigenfeige" }).locator('[data-key="settings"]').click();
  await dialog.getByRole("tab", { name: "Sensoren" }).click();
  await dialog.getByRole("tab", { name: "Giessen" }).click();
  check("Früheres Giessen lässt sich auch hier suchen", (await dialog.getByRole("button", { name: "Früheres Giessen erkennen" }).count()) === 1);
  await dialog.getByRole("tab", { name: "Grenzwerte" }).click();
  await dialog.locator('[data-key="limit:moisture:0"]').fill("30");
  await dialog.locator('[data-key="limit:moisture:0"]').blur();
  await dialog.getByRole("tab", { name: "Anzeige" }).click();
  await dialog.locator('[data-key="species"]').click();
  await page.evaluate(() => { window.__server.book.until = new Date(Date.now() + 3600000).toISOString(); });
  await find.fill("ufo");
  await top.locator(".pb-info2").waitFor();
  check("Kontingent aufgebraucht: wann es weitergeht, und was schon geladen ist", /wieder möglich ab \d/.test(await top.textContent()) && (await cards.count()) === 1);
  await cards.first().click();
  await top.locator('[data-key="take"]').click();
  // Bild einer anderen Art
  await page.evaluate(() => { window.__server.book.until = null; });
  await dialog.locator('[data-key="picture"]').click();
  await top.locator('[data-key="other"]').click();
  await find.fill("monstera klein");
  await top.locator('[data-pid="monstera klein"]').click();
  await top.locator('[data-key="apply"]').click();
  await dialog.locator('[data-key="save"]').click();
  await dialog.waitFor({ state: "detached" });
  const [saved] = await calls(page, "save_plant");
  check("Eigener Grenzwert bleibt, der andere kommt von der Art", saved.plant.limits.moisture.join() === "30,60" && saved.plant.limits.temperature.join() === "12,32" && saved.plant.name === "Geigenfeige", JSON.stringify(saved.plant.limits));
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();

  const none = await open(browser, { mobile, extra: "&book=0" });
  const box = none.frame.getByRole("dialog").last();
  await none.frame.locator('[data-key="add"]').click();
  await none.frame.getByRole("dialog").first().locator('[data-key="species"]').click();
  await box.locator('a[target="_top"]').waitFor();
  check("Ohne Konto: Erklärung, Weg zu den Zugangsdaten und Eingabe von Hand", (await box.locator('a[target="_top"]').getAttribute("href")) === "/config/integrations/integration/open_plantbook_panel" && (await box.locator('[data-key="manual"]').isVisible()));
  await none.ctx.close();
}
await browser.close();
done();
