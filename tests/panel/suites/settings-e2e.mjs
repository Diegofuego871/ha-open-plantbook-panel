// Einstellungen einer Pflanze: Anzeige mit Vorschau, Sensoren und Grenzwerte, Bild, Art, Erinnerungen, Speichern
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const tab = (name) => dialog.getByRole("tab", { name });
  const save = async () => { const n = (await calls(page, "save_plant")).length; await dialog.locator('[data-key="save"]').click(); await dialog.waitFor({ state: "detached" }); return (await calls(page, "save_plant"))[n]; };
  const start = async (name) => { await frame.locator(".pb-tile", { hasText: name }).locator('[data-key="settings"]').click(); await dialog.locator(".pb-idcard").waitFor(); };
  const fits = async (what) => { check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };

  await start("Monstera");
  const preview = dialog.locator(".pb-tile");
  await fits("Anzeige");
  await dialog.getByRole("radio", { name: "Kompakt" }).click();
  check("Vorschau folgt sofort", (await preview.getAttribute("class")).includes("pb-compact"));
  await dialog.getByRole("radio", { name: "Ausführlich" }).click();
  await dialog.locator('[data-key="show:humidity"]').click();
  check("Wert ausgeblendet", !(await preview.textContent()).includes("46"));
  await dialog.locator('[data-key="show:watered"]').click();
  check("Letztes Giessen ausgeblendet", !(await preview.textContent()).includes("Gegossen vor"));
  await dialog.locator('[data-id="illuminance"] .pb-grip').focus();
  await page.keyboard.press("ArrowUp");
  await dialog.locator('[data-key="units"]').click();
  await dialog.locator('[data-key="extra"]').click();
  await top.getByRole("searchbox").fill("fenster");
  check("Name einer Entität bleibt Text", (await top.textContent()).includes("Fenster <i>Süd</i>"));
  await top.getByText("Fenster <i>Süd</i>").click();
  await top.locator('[data-key="apply"]').click();
  await dialog.locator('[data-key="name"]').fill("  Monstera gross ");
  await dialog.locator('[data-key="area"]').selectOption("kueche");
  await page.screenshot({ path: `${outDir}settings-${mobile ? "mobile" : "desktop"}.png` });
  let sent = await save();
  check("Gespeichert: Anzeige", sent.plant.show.hide.includes("humidity") && sent.plant.show.hide.includes("watered") && sent.plant.show.units === false && sent.plant.show.extra.join() === "binary_sensor.fenster");
  check("Gespeichert: Reihenfolge", sent.plant.show.order.indexOf("illuminance") === 4, sent.plant.show.order.join());
  check("Gespeichert: Name ohne Leerzeichen, Bereich, Ausgangsstand", sent.plant.name === "Monstera gross" && sent.area_id === "kueche" && sent.base.name === "Monstera <b>EG</b>" && !("area_id" in sent.plant));

  // Sensoren von verschiedenen Geräten, Akku frei wählbar, Grenzwerte getrennt darunter
  await start("Monstera gross");
  await tab("Sensoren").click();
  await fits("Sensoren");
  await dialog.locator('[data-key="sensor:moisture"]').click();
  await top.locator('[data-id="sensor.topf_4_feuchte"]').waitFor();
  check("Auswahl zeigt nur Passendes", (await top.locator('[data-id="sensor.topf_1_licht"]').count()) === 0);
  await top.locator('[data-key="all"]').click();
  await top.getByRole("searchbox").fill("eigenbau");
  check("Auch ein Sensor ohne Geräteklasse ist wählbar", (await top.locator('[data-id="sensor.eigenbau"]').count()) === 1);
  await top.getByRole("searchbox").fill("");
  await top.locator('[data-id="sensor.topf_4_feuchte"]').click();
  await dialog.locator('[data-key="battery"]').click();
  await top.locator('[data-id="sensor.klima_akku"]').click();
  await top.locator('[data-id="sensor.topf_4_akku"]').click();
  await top.locator('[data-key="apply"]').click();
  await dialog.locator('[data-key="limit:moisture:0"]').fill("35");
  await dialog.locator('[data-key="limit:moisture:0"]').press("Enter");
  await dialog.locator('[data-key="limit:moisture:0"]').blur();
  check("Eigener Grenzwert mit Rückweg", await dialog.locator('[data-key="reset:moisture"]').isVisible());
  await dialog.locator('[data-key="limit:temperature:0"]').fill("99");
  await dialog.locator('[data-key="limit:temperature:0"]').blur();
  check("Unten bleibt unter oben", Number(await dialog.locator('[data-key="limit:temperature:0"]').inputValue()) < 30);
  await dialog.locator('[data-key="reset:temperature"]').click();
  await dialog.locator('[data-key="detect_confirm"]').fill("4");
  await dialog.locator('[data-key="detect_confirm"]').blur();
  await dialog.locator('[data-key="detect"]').click();
  check("Ohne Erkennung verschwinden ihre Einstellungen", await dialog.locator('[data-key="detect_confirm"]').isHidden());
  sent = await save();
  check("Gespeichert: Sensor, Akkus, Grenzwerte, Erkennung", sent.plant.sensors.moisture === "sensor.topf_4_feuchte" && sent.plant.sensors.temperature === "sensor.klima_temperatur" && sent.plant.battery.join() === "sensor.topf_1_akku,sensor.topf_4_akku" && sent.plant.limits.moisture[0] === 35 && sent.plant.limits.temperature.join() === "15,30" && sent.plant.detect === false && sent.plant.detect_confirm === 4);

  // Alles eines Geräts auf einmal
  await start("Efeutute");
  await tab("Sensoren").click();
  await dialog.locator('[data-key="device:soil"]').click();
  await top.locator('[data-id="topf4"]').click();
  await dialog.locator('[data-key="device:room"]').click();
  await top.locator('[data-id="klima"]').click();
  await tab("Erinnerungen").click();
  await fits("Erinnerungen");
  await dialog.locator('[data-key="task:feed"]').click();
  await dialog.locator('[data-task="own"] input.pb-input').fill("Drehen");
  await dialog.locator('[data-task="water"]').getByRole("button", { name: "Aufgabe entfernen" }).click();
  sent = await save();
  check("Gerät übernommen", sent.plant.sensors.moisture === "sensor.topf_4_feuchte" && sent.plant.sensors.conductivity === "sensor.topf_4_leitwert" && sent.plant.sensors.co2 === "sensor.klima_co2" && sent.plant.battery.includes("sensor.topf_4_akku"), JSON.stringify(sent.plant.sensors));
  check("Aufgaben", sent.plant.tasks.map((x) => `${x.kind}:${x.every}:${x.name}`).join() === "own:14:Drehen,feed:30:", JSON.stringify(sent.plant.tasks));

  // Bild: hochladen, Fehler, Adresse
  await start("Geigenfeige");
  await dialog.locator('[data-key="photo"]').click();
  await page.evaluate(() => { window.__server.fail.fetch = "not_a_picture"; });
  const image = { name: "bild.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") };
  check("Feld für das eigene Bild ist sichtbar", (await top.locator("[data-key=\"file\"]").evaluate((el) => getComputedStyle(el.parentElement).opacity)) === "1");
  await top.locator('[data-key="file"]').setInputFiles(image);
  await frame.locator(".pb-toast").waitFor();
  check("Kein Bild: verständlicher Fehler", !/unknown|Interner/.test(await frame.locator(".pb-toast").textContent()));
  await page.evaluate(() => { window.__server.fail.fetch = null; });
  await top.locator('[data-key="file"]').setInputFiles(image);
  await top.locator(".pb-crop img").waitFor();
  await fits("Bild");
  await top.locator('[data-key="apply"]').click();
  await dialog.locator('[data-key="picture"]').click();
  await top.getByRole("tab", { name: "Adresse" }).click();
  await top.locator('[data-key="url"]').fill("http://unsicher/x.jpg");
  await top.locator('[data-key="url"]').blur();
  await top.locator('[data-key="apply"]').click();
  check("Unsichere Adresse wird nicht übernommen", (await frame.getByRole("dialog").count()) === 2);
  await top.getByRole("button", { name: "Abbrechen" }).click();
  await dialog.locator('[data-key="species"]').click();
  await top.locator('[data-key="manual"]').click();
  await top.locator('[data-key="latin"]').fill("Ficus benjamina");
  await top.locator('[data-key="apply"]').click();
  sent = await save();
  check("Eigenes Bild bleibt beim Wechsel der Art", sent.plant.picture.from === "own" && sent.plant.picture.file === "9".repeat(32) && sent.plant.species.latin === "Ficus benjamina");
  check("Das Bild kommt über eine signierte Adresse", (await frame.locator(".pb-tile", { hasText: "Geigenfeige" }).locator("img").getAttribute("src")).includes("authSig"));

  // Zwei Panels: Konflikt, dann bewusst überschreiben
  await start("Geigenfeige");
  await dialog.locator('[data-key="name"]').fill("Feige");
  await page.evaluate(() => { window.__server.foreign = true; });
  await dialog.locator('[data-key="save"]').click();
  await frame.locator(".pb-toast").first().waitFor();
  check("Konflikt: Fenster bleibt offen", await dialog.isVisible());
  check("Zweites Speichern gilt", (await save()).plant.name === "Feige");

  // Schliessen mit Änderungen fragt nach
  await start("Feige");
  await dialog.locator('[data-key="name"]').fill("");
  await dialog.locator('[data-key="save"]').click();
  check("Ohne Name kein Speichern", await dialog.isVisible());
  await page.keyboard.press("Escape");
  await frame.getByRole("dialog").last().getByRole("button", { name: "Verwerfen" }).click();
  await dialog.waitFor({ state: "detached" });
  check("Verwerfen schliesst", true);
  await start("Feige");
  await dialog.locator('[data-key="remove"]').click();
  await frame.getByRole("dialog").last().getByRole("button", { name: "Entfernen" }).click();
  await dialog.waitFor({ state: "detached" });
  check("Entfernt, ohne falsche Fehlermeldung", (await frame.locator(".pb-tile", { hasText: "Feige" }).count()) === 0 && !(await frame.locator(".pb-toast").allTextContents()).some((x) => /gibt es nicht/.test(x)));
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();
}
await browser.close();
done();
