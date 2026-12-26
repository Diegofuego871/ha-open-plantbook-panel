// Kartendesign: ein Standard für alle Karten, eigenes je Pflanze, Standard auf eigene Karten anwenden
import { calls, check, devices, done, launch, open, outDir, overflow, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const tile = (name) => frame.locator(".pb-area .pb-tile, .pb-frame .pb-tile, .pb-tile").filter({ hasText: name }).first();
  const compact = async (name) => (await tile(name).getAttribute("class")).includes("pb-compact");
  const fits = async (what) => { check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };
  const own = await page.evaluate(() => {
    const { plants, house } = window.__server;
    delete plants[window.ID.monstera].own.show;
    plants[window.ID.fig].own = { show: { ...house.defaults.show, units: false }, repeat: { on: false, hours: 24, times: 3 } };
    window.__server.publish();
    return Object.values(plants).filter((p) => p.own.show).length;
  });

  await frame.locator('[data-key="hub"]').click();
  await dialog.getByRole("tab", { name: "Karten" }).click();
  check("Karten mit eigenem Design sind aufgezählt", own === 2 && /2 von 5: Geigenfeige, Efeutute\./.test(await dialog.textContent()));
  check("Der Standard zeigt jeden Messwert, auch ohne Sensor", (await dialog.locator('[data-key^="show:"]').count()) === 9 && !/Kein Sensor/.test(await dialog.locator(".pb-details").textContent()));
  check("Farbe und Zusatzwerte gehören zur Pflanze", (await dialog.locator('.pb-swatch, [data-key="extra"]').count()) === 0);
  await fits("Karten");
  await page.screenshot({ path: `${outDir}design-${mobile ? "mobile" : "desktop"}.png` });

  // Wer folgt, übernimmt eine Änderung mit dem Speichern
  await dialog.getByRole("radio", { name: "Kompakt" }).click();
  check("Vorschau folgt sofort", (await dialog.locator(".pb-tile").getAttribute("class")).includes("pb-compact"));
  await dialog.locator('[data-key="save"]').click();
  await frame.locator(".pb-toast", { hasText: "Gespeichert" }).waitFor();
  check("Folgende Karten ändern sich, eigene nicht", await compact("Monstera") && await compact("Olivenbaum") && !(await compact("Geigenfeige")));

  // Auf alle anwenden. Eine offene Änderung am Standard geht mit
  await dialog.locator('[data-key="latin"]').click();
  await dialog.locator('[data-key="followall"]').click();
  await fits("Rückfrage");
  check("Vorher wird gefragt", /geht verloren: Geigenfeige, Efeutute/.test(await top.textContent()));
  await top.getByRole("button", { name: "Anwenden" }).click();
  await dialog.getByText("Alle Karten folgen dem Standard").waitFor();
  const after = await page.evaluate(() => ({ plants: Object.values(window.__server.plants), latin: window.__server.house.defaults.show.latin }));
  const [last] = (await calls(page, "follow_design")).slice(-1);
  check("Alle folgen, die offene Änderung ist gespeichert", last.plant_ids.length === 2 && after.latin === false && after.plants.every((p) => !p.own.show) && await compact("Geigenfeige"));
  check("Anderes Eigenes, Farbe und Zusatzwerte bleiben", after.plants.some((p) => p.own.repeat && p.show.extra.length === 2 && p.show.color === "#0d9488"));
  check("Nichts mehr anzuwenden", (await dialog.locator('[data-key="followall"]').count()) === 0);
  await dialog.locator('[data-key="close"]').click();
  await dialog.waitFor({ state: "detached" });
  check("Nichts Ungespeichertes übrig", (await frame.getByRole("dialog").count()) === 0);
  check("Keine Fehler im Browser", !errors.length, errors.join(" | "));
  await ctx.close();
}
await browser.close();
done();
