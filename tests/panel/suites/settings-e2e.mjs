// Einstellungen einer Pflanze: Anzeige mit Vorschau, Sensoren und Grenzwerte, Bild, Art, Erinnerungen, Speichern
import { crc32, deflateSync } from "node:zlib";
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

// Ein grosses Foto: unverdichtet, damit es über der Grenze des Servers liegt
const part = (kind, data) => { const body = Buffer.concat([Buffer.from(kind), data]); const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]; size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, sum]); };
const photo = (width, height) => { const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 2], 8); return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), part("IHDR", head), part("IDAT", deflateSync(Buffer.alloc((width * 3 + 1) * height), { level: 0 })), part("IEND", Buffer.alloc(0))]); };
const big = { name: "gross.png", mimeType: "image/png", buffer: photo(3000, 2000) };

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const tab = (name) => dialog.getByRole("tab", { name });
  const save = async () => { const n = (await calls(page, "save_plant")).length; await dialog.locator('[data-key="save"]').click(); await dialog.waitFor({ state: "detached" }); return (await calls(page, "save_plant"))[n]; };
  const start = async (name) => { await frame.locator(".pb-tile", { hasText: name }).locator('[data-key="settings"]').click(); await dialog.locator(".pb-idcard").waitFor(); };
  const fits = async (what) => { check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };

  await page.evaluate(() => { delete window.__server.plants[window.ID.monstera].own.show; window.__server.publish(); });
  await start("Monstera");
  const preview = dialog.locator(".pb-tile");
  await fits("Anzeige");
  // Die Karte folgt dem Standard, bis man sie anpasst
  const design = dialog.locator('[data-block="show"]');
  check("Kartendesign: Standard in Worten", /Standard/.test(await design.textContent()) && /Ausführlich · Grosser Wert: Bodenfeuchte/.test(await design.textContent()) && (await design.getByRole("switch").count()) === 0);
  await design.locator('[data-key="block:show"]').click();
  await fits("Eigenes Kartendesign");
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
  check("Gespeichert: Anzeige", sent.plant.own.show.hide.includes("humidity") && sent.plant.own.show.hide.includes("watered") && sent.plant.own.show.units === false && sent.plant.show.extra.join() === "binary_sensor.fenster");
  check("Gespeichert: Reihenfolge", sent.plant.own.show.order.indexOf("illuminance") === 4, sent.plant.own.show.order.join());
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
  check("Sensoren in drei Teilen, zuerst die Geräte", (await dialog.locator("[data-tab^='sense:']").allTextContents()).join() === "Geräte,Grenzwerte,Giessen" && (await dialog.locator('[data-key^="limit:"], [data-key="detect"]').count()) === 0);
  await page.screenshot({ path: `${outDir}sense-sources-${mobile ? "mobile" : "desktop"}.png` });
  await tab("Grenzwerte").click();
  check("Grenzwerte: nur für gewählte Sensoren", (await dialog.locator('[data-key^="limit:"][data-key$=":0"]').count()) >= 2 && (await dialog.locator('[data-key^="sensor:"]').count()) === 0);
  await fits("Grenzwerte");
  await page.screenshot({ path: `${outDir}sense-limits-${mobile ? "mobile" : "desktop"}.png` });
  await dialog.locator('[data-key="limit:moisture:0"]').fill("35");
  await dialog.locator('[data-key="limit:moisture:0"]').press("Enter");
  await dialog.locator('[data-key="limit:moisture:0"]').blur();
  check("Eigener Grenzwert mit Rückweg", await dialog.locator('[data-key="reset:moisture"]').isVisible());
  await dialog.locator('[data-key="limit:temperature:0"]').fill("99");
  await dialog.locator('[data-key="limit:temperature:0"]').blur();
  check("Unten bleibt unter oben", Number(await dialog.locator('[data-key="limit:temperature:0"]').inputValue()) < 30);
  await dialog.locator('[data-key="reset:temperature"]').click();
  await tab("Giessen").click();
  const learned = dialog.locator('[data-key="learned"]');
  await learned.getByText("Gelernt: 13 Punkte.").waitFor();
  check("Giessen: automatisch ab Werk, mit dem Gelernten aus dem Verlauf", await dialog.getByRole("radio", { name: "Automatisch" }).getAttribute("aria-checked") === "true" && await dialog.locator('[data-key="detect_points"]').isHidden() && (await learned.textContent()).includes("9-mal gegossen, jeweils um 26 bis 34 Punkte") && (await calls(page, "learn_threshold")).at(-1).entity_id === "sensor.topf_4_feuchte");
  check("Wann zuletzt gelernt wurde", /Zuletzt gelernt: \d+\. /.test(await learned.textContent()), await learned.textContent());
  await dialog.locator('[data-key="relearn"]').click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type.endsWith("learn_threshold") && c.again === true));
  await learned.getByText("Gelernt: 13 Punkte.").waitFor();
  const how = dialog.locator(".pb-how");
  // Die Erklärung löst nichts aus: sie steht unter dem Knopf zur Erkennung und sieht nicht aus wie einer (Wunsch des Nutzers)
  const [quiet, find] = [dialog.locator('[data-key="how"]'), dialog.locator('[data-key="find"]')];
  check("Erklärung unauffällig, ohne Rahmen", await quiet.evaluate((el) => { const x = getComputedStyle(el); return x.borderTopWidth === "0px" && x.backgroundColor === "rgba(0, 0, 0, 0)" && !el.classList.contains("pb-btn"); }));
  if (await find.count()) check("Erklärung unter dem Knopf zur Erkennung", (await quiet.boundingBox()).y > (await find.boundingBox()).y);
  check("Erklärung zuerst zugeklappt", await how.isHidden());
  await dialog.locator('[data-key="how"]').click();
  check("Erklärung sagt, wann was läuft", (await how.textContent()).includes("danach einmal am Tag") && (await dialog.locator('[data-key="how"]').getAttribute("aria-expanded")) === "true");
  await fits("Giessen erkennen, mit Erklärung");
  await dialog.locator('[data-key="relearn"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${outDir}sense-water-${mobile ? "mobile" : "desktop"}.png` });
  await learned.scrollIntoViewIfNeeded();
  await fits("Giessen erkennen, automatisch");
  await page.screenshot({ path: `${outDir}detect-${mobile ? "mobile" : "desktop"}.png` });
  await dialog.getByRole("radio", { name: "Eigener Wert" }).click();
  await dialog.locator('[data-key="detect_points"]').fill("8");
  await dialog.locator('[data-key="detect_points"]').blur();
  const [field, plus, unit] = await Promise.all(['[data-key="detect_confirm"]', '[data-key="detect_confirm"] + button', '[data-key="detect_confirm"] ~ .pb-sub'].map((where) => dialog.locator(where).boundingBox()));
  check("Plus gleich neben dem Feld, die Einheit dahinter", plus.x - field.x - field.width < 12 && unit.x >= plus.x + plus.width, JSON.stringify([field, plus, unit]));
  await dialog.locator('[data-key="detect_confirm"]').fill("4");
  await dialog.locator('[data-key="detect_confirm"]').blur();
  await dialog.locator('[data-key="detect"]').click();
  check("Ohne Erkennung verschwinden ihre Einstellungen", await dialog.locator('[data-key="detect_confirm"]').isHidden());
  sent = await save();
  check("Gespeichert: Sensor, Akkus, Grenzwerte, Erkennung", sent.plant.sensors.moisture === "sensor.topf_4_feuchte" && sent.plant.sensors.temperature === "sensor.klima_temperatur" && sent.plant.battery.join() === "sensor.topf_1_akku,sensor.topf_4_akku" && sent.plant.limits.moisture[0] === 35 && sent.plant.limits.temperature.join() === "15,30" && sent.plant.detect === false && sent.plant.detect_confirm === 4 && sent.plant.detect_auto === false && sent.plant.detect_points === 8);

  // Alles eines Geräts auf einmal
  await start("Efeutute");
  await tab("Sensoren").click();
  await tab("Giessen").click();
  check("Ohne Bodenfeuchte ein Hinweis statt der Erkennung", (await dialog.textContent()).includes("Zuerst einen Sensor für die Bodenfeuchte wählen") && (await dialog.locator('[data-key="detect"]').count()) === 0);
  await tab("Geräte").click();
  await dialog.locator('[data-key="device:soil"]').click();
  await top.locator('[data-id="topf4"]').click();
  await dialog.locator('[data-key="device:room"]').click();
  await top.locator('[data-id="klima"]').click();
  sent = await save();
  check("Gerät übernommen", sent.plant.sensors.moisture === "sensor.topf_4_feuchte" && sent.plant.sensors.conductivity === "sensor.topf_4_leitwert" && sent.plant.sensors.co2 === "sensor.klima_co2" && sent.plant.battery.includes("sensor.topf_4_akku"), JSON.stringify(sent.plant.sensors));
  check("Der Zeitplan bleibt, wie er war", sent.plant.tasks.map((x) => `${x.kind}:${x.every}:${x.name}`).join() === "water:7:,own:14:Blätter <i>abwischen</i>", JSON.stringify(sent.plant.tasks));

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
  check("Was das Gerät nicht lesen kann, geht unverändert an den Server", (await page.evaluate(() => window.__server.sent.size)) === 1);
  await fits("Bild");
  // Ausschnitt: das Bild ist 3000 x 2000, ragt also nur waagrecht hinaus. Zwei Finger zoomen und schieben gleichzeitig
  const crop = top.locator(".pb-crop");
  await page.waitForFunction(() => [...document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelectorAll(".pb-crop img")].at(-1)?.naturalWidth > 0);
  const touch = (type, list) => crop.evaluate((el, [kind, points]) => {
    const rect = el.getBoundingClientRect();
    el.setPointerCapture = () => {};
    for (const [pointerId, x, y] of points) el.dispatchEvent(new el.ownerDocument.defaultView.PointerEvent(kind, { pointerId, clientX: rect.left + x * rect.width, clientY: rect.top + y * rect.height, bubbles: true }));
  }, [type, list]);
  // Wo eine Stelle des Bildes (0 bis 1 je Achse) im Rahmen liegt
  const spot = (fx, fy) => crop.evaluate((el, [px, py]) => { const img = el.querySelector("img"); const [a, b] = [el.getBoundingClientRect(), img.getBoundingClientRect()]; const [sx, sy] = getComputedStyle(img).objectPosition.split(" ").map((v) => parseFloat(v) / 100); const fit = Math.max(b.width / img.naturalWidth, b.height / img.naturalHeight); const [w, hi] = [img.naturalWidth * fit, img.naturalHeight * fit]; return [(b.left - a.left - (w - b.width) * sx + px * w) / a.width, (b.top - a.top - (hi - b.height) * sy + py * hi) / a.height]; }, [fx, fy]);
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.02);
  const centre = await spot(0.5, 0.5);
  await touch("pointerdown", [[1, 0.4, 0.5], [2, 0.6, 0.5]]);
  await touch("pointermove", [[1, 0.2, 0.6], [2, 0.6, 0.6]]);
  await touch("pointerup", [[1, 0.2, 0.6], [2, 0.6, 0.6]]);
  const after = await spot(0.5, 0.5);
  check("Zwei Finger: zoomen und schieben zugleich", near(centre, [0.5, 0.5]) && near(after, [0.4, 0.6]) && (await top.locator('[data-key="zoom"]').inputValue()) === "2", JSON.stringify([centre, after]));
  await touch("pointerdown", [[1, 0.5, 0.5]]);
  await touch("pointermove", [[1, 0.6, 0.45]]);
  await touch("pointerup", [[1, 0.6, 0.45]]);
  const moved = await spot(0.5, 0.5);
  check("Ein Finger: das Bild folgt genau", near(moved, [0.5, 0.55]), JSON.stringify(moved));
  await page.screenshot({ path: `${outDir}picture-${mobile ? "mobile" : "desktop"}.png` });
  // Fotos vom Telefon: umwandeln und verkleinern, bevor sie gesendet werden. So gehen auch HEIC und mehr als 15 MB
  await page.evaluate(() => { window.__server.sent = null; });
  await top.locator('[data-key="file"]').setInputFiles(big);
  await page.waitForFunction(() => window.__server.sent, null, { timeout: 8000 }).catch(() => {});
  const got = await page.evaluate(async () => { const blob = window.__server.sent; if (!blob) return null; const { width, height } = await createImageBitmap(blob); return [blob.type, width, height, blob.size < 1e6].join(); });
  check("Grosses Foto geht verkleinert als JPEG hinaus", got === "image/jpeg,1600,1067,true", String(got));
  check("Dasselbe Foto lässt sich nochmals wählen", (await top.locator('[data-key="file"]').evaluate((el) => el.value)) === "");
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

  // Während des Speicherns weiter geändert: Das Fenster bleibt offen, und das nächste Speichern sendet den Rest
  await start("Feige");
  const area = dialog.locator('[data-key="area"]');
  const home = await area.inputValue();
  const known = (await calls(page, "save_plant")).length;
  await page.evaluate(() => { window.__server.slow = 400; });
  await dialog.locator('[data-key="name"]').fill("Feige eins");
  await area.selectOption(home === "kueche" ? "" : "kueche");
  await dialog.locator('[data-key="save"]').click();
  await dialog.locator('[data-key="name"]').fill("Feige zwei");
  await area.selectOption(home);
  await page.waitForFunction(() => !document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelector('[data-key="save"]:disabled'));
  const stays = await dialog.isVisible();
  if (stays) await save();
  await page.evaluate(() => { window.__server.slow = 0; });
  const [one, two] = (await calls(page, "save_plant")).slice(known);
  // Der Server vergleicht den Ausgangsstand: Er muss genau das zuvor Gesendete sein, sonst meldet er einen Konflikt
  check("Änderung während des Speicherns bleibt und wird danach gesendet", stays && one.plant.name === "Feige eins" && two.plant.name === "Feige zwei" && two.area_id === (home || null) && JSON.stringify(two.base) === JSON.stringify(one.plant), JSON.stringify([stays, two]));

  // Während des Speicherns ein Unterfenster geöffnet: Das Fenster darunter bleibt, sonst ginge die Wahl verloren
  await start("Feige");
  await page.evaluate(() => { window.__server.slow = 400; });
  await dialog.locator('[data-key="name"]').fill("Feige drei");
  await dialog.locator('[data-key="save"]').click();
  await dialog.locator('[data-key="species"]').click();
  await page.waitForFunction(() => window.__server.plants[window.ID.fig].name === "Feige drei");
  await page.waitForTimeout(300);
  await top.locator('[data-key="manual"]').click();
  await top.locator('[data-key="latin"]').fill("Ficus erfunden");
  await top.locator('[data-key="apply"]').click();
  const open2 = await dialog.locator(".pb-idcard").isVisible();
  sent = open2 ? await save() : null;
  await page.evaluate(() => { window.__server.slow = 0; });
  check("Art im Unterfenster während des Speicherns geht nicht verloren", sent?.plant.species.latin === "Ficus erfunden" && sent.base.name === "Feige drei", JSON.stringify(sent?.plant.species));
  await page.evaluate(() => { window.__server.plants[window.ID.fig].name = "Feige"; window.__server.publish(); });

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

  // "Übernehmen", solange das Foto noch unterwegs ist: Der Knopf wartet darauf
  const late = await open(browser, { mobile });
  const windows = late.frame.getByRole("dialog");
  const photoTop = windows.last();
  const slow = (ms, fail = null) => late.page.evaluate(([time, error]) => { window.__server.slow = time; window.__server.fail.fetch = error; }, [ms, fail]);
  const choose = async () => { await windows.first().locator('[data-key="photo"]').click(); await photoTop.locator('[data-key="file"]').setInputFiles(image); };
  const applied = () => windows.first().locator(".pb-photo img").getAttribute("src");
  const button = photoTop.locator('[data-key="apply"]');
  await late.frame.locator(".pb-tile", { hasText: "Geigenfeige" }).locator('[data-key="settings"]').click();
  await windows.first().locator(".pb-idcard").waitFor();
  const empty = await applied();
  await slow(600, "not_a_picture");
  await choose();
  await button.click();
  const waits = (await windows.count()) === 2 && (await button.isDisabled());
  await late.frame.locator(".pb-toast.pb-error").waitFor();
  check("Hochladen gescheitert: Hinweis, das Fenster bleibt offen", waits && (await windows.count()) === 2 && (await button.isEnabled()) && !/unknown|Interner/.test(await late.frame.locator(".pb-toast").textContent()));
  // Wer dabei abbricht, bekommt das Foto nicht doch noch
  await slow(600);
  await photoTop.locator('[data-key="file"]').setInputFiles(image);
  await button.click();
  await photoTop.getByRole("button", { name: "Abbrechen" }).click();
  await late.page.waitForTimeout(900);
  check("Abbrechen während des Hochladens: das alte Bild bleibt", (await windows.count()) === 1 && (await applied()) === empty);
  await choose();
  await button.click();
  await late.page.waitForFunction(() => document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelectorAll("dialog").length === 1);
  await late.page.waitForTimeout(900);
  check("Das Foto geht beim Übernehmen nicht verloren", (await applied()).includes("authSig"), await applied());
  check("Keine Fehler beim Warten auf das Foto", !late.errors.length, late.errors.join("; "));
  await late.ctx.close();
}

// Jedes Kapitel der Einstellungen hat sein eigenes Symbol, im Haus und bei der Pflanze (Wunsch des Nutzers)
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").last();
  const seen = async (what) => {
    const [count, bare, twice] = await dialog.evaluate((el) => {
      const heads = [...el.querySelectorAll(".pb-bh:has(h3), .pb-grouphead, .pb-section > .pb-ch, .pb-stick > .pb-ch")];
      const sign = (head) => head.querySelector(":scope > .pb-badge path")?.getAttribute("d");
      // Zwei gleiche Symbole direkt untereinander: Kopf der Karte und ihre erste Zeile
      const same = heads.filter((head) => head.matches(".pb-bh") && sign(head) === head.parentElement.querySelector(":scope > .pb-line > .pb-badge path, :scope > div > .pb-line:first-child > .pb-badge path")?.getAttribute("d"));
      return [heads.length, heads.filter((head) => !sign(head)).map((head) => head.textContent), same.map((head) => head.textContent)];
    });
    check(`${what}: jedes Kapitel mit Symbol`, count > 0 && !bare.length && !twice.length, JSON.stringify([count, bare, twice]));
    check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame));
  };
  await frame.locator('[data-key="hub"]').click();
  for (const id of ["people", "basis", "basis:rules", "basis:repeat", "basis:text", "times", "cards", "general"]) { await dialog.locator(`[data-tab="${id}"]`).click(); await seen(id); }
  await dialog.locator('[data-tab="times"]').click();
  await dialog.locator('[data-person="all"]').click();
  await seen("Zeiten");
  await page.keyboard.press("Escape");
  await dialog.locator('[data-key="close"]').click();
  await frame.locator(".pb-tile", { hasText: "Monstera" }).locator('[data-key="settings"]').click();
  for (const id of ["look", "sensors", "push", "remind"]) {
    await dialog.locator(`[data-tab="${id}"]`).click();
    const adapt = dialog.locator('[data-key^="block:"]', { hasText: "Anpassen" });
    while (await adapt.count()) await adapt.first().click();
    await seen(id);
  }
  check("Keine Fehler bei den Kapiteln", !errors.length, errors.join("; "));
  await ctx.close();
}
await browser.close();
done();
