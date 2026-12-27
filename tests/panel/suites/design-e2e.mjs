// Kartendesign: ein Standard für alle Karten, eigenes je Pflanze, Standard auf eigene Karten anwenden
import { calls, check, devices, done, launch, open, outDir, overflow, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const tile = (name) => frame.locator(".pb-tile").filter({ hasText: name }).first();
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

  // Ring: gleiche Skala wie der Balken. Anteil des Bogens am ganzen Kreis
  const ring = (name) => tile(name).locator(".pb-ring").evaluate((el) => ({
    share: Math.round([...el.querySelectorAll(".pb-arc")].reduce((sum, path) => sum + path.getTotalLength(), 0) / (2 * Math.PI * 62) * 100),
    days: el.querySelectorAll(".pb-day.pb-on").length, all: el.querySelectorAll(".pb-day").length, zones: el.querySelectorAll(".pb-low, .pb-fine, .pb-high").length, dot: el.querySelectorAll(".pb-dot").length,
    sign: el.querySelectorAll(".pb-sign").length, mood: ["dry", "near", "fine"].find((mood) => el.classList.contains(`pb-${mood}`)) || "",
  }));
  const moisture = (n, value) => page.evaluate(([id, state]) => { const s = window.__server; s.states[id] = { ...s.states[id], state: String(state) }; s.publish(); }, [`sensor.topf_${n}_feuchte`, value]);
  const rings = async (what, name, want) => { const now = await ring(name); check(what, Object.entries(want).every(([key, value]) => now[key] === value), JSON.stringify(now)); };
  await rings("Füllstand: 38 % bei 20 bis 60 % ist knapp die Hälfte", "Geigenfeige", { share: 45, sign: 0, mood: "fine" });
  await moisture(2, 58);
  await rings("Fast am Maximum: fast voll", "Geigenfeige", { share: 95 });
  await moisture(2, 70);
  await rings("Zu nass: ganz voll, mit Warnung", "Geigenfeige", { share: 100, mood: "dry" });
  await moisture(2, 23);
  await rings("Kurz vor der Grenze: fast leer und gelb wie der Balken", "Geigenfeige", { share: 8, mood: "near" });
  await moisture(2, "unavailable");
  await rings("Ohne Messwert behauptet der Ring nichts", "Geigenfeige", { share: 0, sign: 0, mood: "" });
  await moisture(2, 38);
  await rings("Zu trocken: leer mit Giesskanne", "Monstera", { share: 0, sign: 1, mood: "dry" });
  await rings("Ohne Sensor, überfällig: leer mit Giesskanne", "Efeutute", { share: 0, sign: 1, mood: "dry" });
  // Geigenfeige und Efeutute haben ein eigenes Design: der Standard gilt nur für die anderen. Beide Karten zeigen denselben Wert
  await moisture(4, 38);
  await dialog.getByRole("radio", { name: "Tage", exact: true }).click();
  check("Vorschau zeigt den Ring mit Tagen", (await dialog.locator(".pb-tile .pb-day").count()) === 14);
  await dialog.locator('[data-key="save"]').click();
  await dialog.locator(".pb-save.pb-done").waitFor();
  await rings("Tage: 18 % bei 3,2 % am Tag sind 6 Striche", "Donaudampf", { days: 6, all: 14, mood: "fine" });
  await rings("Eigenes Design behält seinen Ring", "Geigenfeige", { share: 45, all: 0 });
  await page.evaluate(() => { window.__server.rates = { [window.ID.long]: 0 }; window.__server.publish(); });
  await rings("Tage ohne Schätzung: dafür der Füllstand", "Donaudampf", { share: 45, all: 0 });
  await page.evaluate(() => { window.__server.rates = {}; window.__server.publish(); });
  await dialog.getByRole("radio", { name: "Bogen", exact: true }).click();
  await dialog.locator('[data-key="save"]').click();
  await tile("Donaudampf").locator(".pb-dot").waitFor();
  await rings("Bogen: drei Bereiche und ein Punkt", "Donaudampf", { zones: 3, dot: 1, share: 0 });
  await rings("Bogen ohne Messwert: kein Punkt", "Olivenbaum", { zones: 3, dot: 0 });
  await dialog.getByRole("radio", { name: "Füllstand", exact: true }).click();
  await moisture(4, 41);
  // Die Bestätigung von eben soll nicht für die nächste gelten
  await frame.locator(".pb-toast").waitFor({ state: "hidden" });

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
  if (!mobile) {
    // Drei schmale Spalten: ein Name aus einem Wort bricht nicht mitten darin um
    await page.setViewportSize({ width: 1120, height: 900 });
    // Auch mit breiterer Schrift: welche installiert ist, weiss niemand
    const rows = await tile("Geigenfeige").locator("h3").evaluate((el) => ["", ".08em"].map((space) => { el.closest(".pb-tile").style.letterSpacing = space; return Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)); }));
    check("Kurzer Name bleibt auf einer Zeile", rows.join() === "1,1", rows.join());
    check("Schmale Spalten: nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  }
  check("Nichts Ungespeichertes übrig", (await frame.getByRole("dialog").count()) === 0);
  check("Keine Fehler im Browser", !errors.length, errors.join(" | "));
  await ctx.close();
}
await browser.close();
done();
