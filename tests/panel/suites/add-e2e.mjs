// Neue Pflanze Schritt für Schritt, ganz ohne Sensor und mit allem
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const next = () => dialog.locator('[data-key="next"]').click();
  const fits = async (what) => { check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };
  await frame.locator('[data-key="add"]').click();
  await dialog.waitFor();
  await fits("Schritt 1");
  await next();
  check("Ohne Name geht es nicht weiter", (await dialog.locator('[aria-current="step"]').textContent()) === "Pflanze");
  await dialog.locator('[data-key="species"]').click();
  await top.locator('[data-key="manual"]').click();
  await top.locator('[data-key="latin"]').fill("Pilea peperomioides");
  await top.locator('[data-key="common"]').fill("Ufopflanze");
  await top.locator('[data-key="apply"]').click();
  check("Die Art gibt den Namen vor", (await dialog.locator('[data-key="name"]').inputValue()) === "Ufopflanze");
  await dialog.locator('[data-key="area"]').selectOption("kueche");
  await next();
  await fits("Schritt 2");
  await dialog.locator('[data-key="sensor:moisture"]').click();
  await top.getByText("Im gleichen Bereich", { exact: false }).or(top.locator(".pb-count").first()).first().waitFor();
  check("Sensoren im gleichen Raum zuerst", (await top.locator(".pb-rowbtn[data-id^='sensor.']").first().getAttribute("data-id")) === "sensor.topf_4_feuchte");
  await top.locator('[data-id="sensor.topf_4_feuchte"]').click();
  await next();
  await fits("Schritt 3");
  check("Nur Grenzwerte gewählter Sensoren", (await dialog.locator(".pb-limits").count()) === 1);
  check("Vorschau mit echtem Wert", /41/.test(await dialog.locator(".pb-tile .pb-big").textContent()));
  await next();
  await fits("Schritt 4");
  check("Mit Feuchtesensor kein Giessplan vorgeschlagen", (await dialog.locator("[data-task]").count()) === 0);
  await page.screenshot({ path: `${outDir}add-${mobile ? "mobile" : "desktop"}.png` });
  await dialog.locator('[data-key="finish"]').click();
  await dialog.waitFor({ state: "detached" });
  const [call] = await calls(page, "add_plant");
  check("Angelegt mit Bereich, Art, Sensor", call.area_id === "kueche" && call.plant.species.latin === "Pilea peperomioides" && call.plant.sensors.moisture === "sensor.topf_4_feuchte" && !("area_id" in call.plant));
  check("Kachel steht im Bereich", (await frame.locator(".pb-frame", { hasText: "Küche" }).locator(".pb-tile").count()) === 1);

  // Zwei Angaben genügen; ohne Sensor kommt ein Giessplan
  await frame.locator('[data-key="add"]').click();
  await dialog.locator('[data-key="name"]').fill("Kaktus");
  await next();
  await dialog.locator('[data-key="now"]').click();
  await dialog.waitFor({ state: "detached" });
  const second = (await calls(page, "add_plant"))[1];
  check("Ohne Sensor: Giessen alle 7 Tage vorgeschlagen", second.plant.tasks.length === 1 && second.plant.tasks[0].kind === "water" && second.plant.tasks[0].every === 7);

  // Während des Anlegens weitergetippt: Jeder Schritt zeichnet neue, freie Knöpfe
  await frame.locator('[data-key="add"]').click();
  await dialog.locator('[data-key="name"]').fill("Eilig");
  await next();
  const hurry = () => dialog.evaluate((el) => ["now", "next", "next", "finish"].forEach((key) => el.querySelector(`[data-key="${key}"]`)?.click()));
  const sent = async () => (await calls(page, "add_plant")).filter((c) => c.plant.name === "Eilig").length;
  await page.evaluate(() => { window.__server.slow = 400; window.__server.fail.add_plant = "unknown_plant"; });
  await hurry();
  await frame.locator(".pb-toast.pb-error").waitFor();
  check("Schnelles Tippen legt nur eine Pflanze an", (await sent()) === 1, String(await sent()));
  await page.evaluate(() => { window.__server.fail = {}; });
  await dialog.locator(".pb-steps button").first().click();
  check("Nach einem Fehler geht es weiter", await dialog.locator('[data-key="name"]').isVisible());
  await next();
  await hurry();
  await dialog.waitFor({ state: "detached" });
  await page.evaluate(() => { window.__server.slow = 0; });
  check("Und danach entsteht genau eine", (await sent()) === 2 && (await frame.locator(".pb-tile", { hasText: "Eilig" }).count()) === 1);

  await frame.locator('[data-key="add"]').click();
  await dialog.locator('[data-key="name"]').fill("Halb");
  await page.keyboard.press("Escape");
  check("Abbrechen mit Eingaben fragt nach", (await frame.getByRole("dialog").count()) === 2);
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();
}
await browser.close();
done();
