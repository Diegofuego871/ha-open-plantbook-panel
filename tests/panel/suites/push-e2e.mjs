// Mitteilungen: Empfänger, Gruppen, Standard und eigene Werte, Text mit Bausteinen, Vorschau, Test, Zeiten
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const last = async (type) => (await calls(page, type)).at(-1);
  const toast = () => frame.locator(".pb-toast:popover-open").textContent();
  const fits = async (what) => { check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };
  const shot = (name) => page.screenshot({ path: `${outDir}push-${name}-${mobile ? "mobile" : "desktop"}.png` });

  // Fenster fürs ganze Haus: Gruppe anlegen, testen
  await frame.locator('[data-key="hub"]').click();
  await dialog.locator('[data-key="newgroup"]').click();
  await top.locator('[data-key="savegroup"]').click();
  check("Gruppe braucht einen Namen", (await toast()).includes("Namen"));
  await top.locator('[data-key="groupname"]').fill("  Haushalt <b>1</b> ");
  await top.locator('[data-key="savegroup"]').click();
  check("Gruppe braucht ein Telefon", (await toast()).includes("Telefon"));
  check("Namen der Telefone bleiben Text", (await top.textContent()).includes("Pixel <b>Kim</b>"));
  await top.locator('[data-id="notify.mobile_app_pixel_kim"]').click();
  await top.locator('[data-id="notify.mobile_app_iphone_alex"]').click();
  check("Notify-Gruppen lassen sich nicht in eine eigene Gruppe legen", (await top.locator('[data-id="notify.group_all_mobile"]').count()) === 0);
  await top.locator('[data-key="savegroup"]').click();
  await dialog.locator(".pb-group2").waitFor();
  const { group } = await last("save_group");
  check("Gruppe gespeichert", group.name === "Haushalt <b>1</b>" && group.phones.length === 2 && /^[0-9a-f]{32}$/.test(group.id));
  await dialog.locator('[data-key="test:notify.mobile_app_tablet"]').click();
  await frame.locator(".pb-toast", { hasText: "Test übergeben an Tablet" }).waitFor();
  await page.evaluate(() => { window.__server.dead = "notify.mobile_app_tablet"; });
  await dialog.locator('[data-key="test:notify.mobile_app_tablet"]').click();
  await frame.locator(".pb-toast", { hasText: "Nicht erreicht: Tablet" }).waitFor();
  check("Ohne Knöpfe ist klar angeschrieben", (await dialog.textContent()).includes("Ohne Knöpfe"));
  await fits("Empfänger");
  await shot("hub");

  // Standardwerte
  await dialog.getByRole("tab", { name: "Standardwerte" }).click();
  const topic = (name) => dialog.getByRole("tab", { name, exact: true }).last().click();
  check("Vier Themen, nur das erste offen", (await dialog.locator("[data-tab^='basis:']").count()) === 4 && (await dialog.locator(".pb-blockcard").count()) === 1);
  await dialog.locator(`[data-id="group:${group.id}"]`).click();
  await fits("Standard: Empfänger");
  await shot("basis");
  await topic("Text");
  await dialog.locator(".pb-note b", { hasText: "Monstera <b>EG</b>: Braucht Wasser" }).waitFor();
  await fits("Standard: Text und Bild");
  await shot("basis-text");
  await topic("Wann");
  await dialog.locator('[data-rule="humidity"]').getByRole("button", { name: "Unter Minimum" }).click();
  await dialog.locator('[data-key="hours:humidity"]').fill("48");
  await dialog.locator('[data-key="hours:humidity"]').blur();
  await fits("Standard: Wann melden");
  await topic("Wiederholen");
  await dialog.locator('[data-key="repeat:times"]').fill("5");
  await dialog.locator('[data-key="repeat:times"]').blur();
  await fits("Standard: Wiederholen");
  await topic("Wann");
  check("Beim Wechseln geht nichts verloren", (await dialog.locator('[data-key="hours:humidity"]').inputValue()) === "48");

  // Zeiten
  await dialog.getByRole("tab", { name: "Zeiten" }).click();
  check("Die Themen gehören nur zu den Standardwerten", (await dialog.locator("[data-tab^='basis:']").count()) === 0);
  check("Jede Uhrzeit ein eigener Punkt", (await dialog.locator(".pb-at li").count()) === 2 && /Meldung um/.test(await dialog.locator(".pb-at li").first().textContent()));
  await dialog.locator('[data-key="addtime"]').click();
  check("Neue Uhrzeit, die es noch nicht gibt", (await dialog.locator('[data-key="at:2"]').inputValue()) === "12:00");
  await dialog.locator('[data-key="at:0"]').fill("08:15");
  await dialog.locator('[data-key="urgent"]').click();
  await dialog.locator('[data-key="from"]').fill("22:00");
  await dialog.locator('[data-key="bundle"]').click();
  await dialog.locator('[data-key="snooze"]').fill("4");
  await fits("Zeiten");
  await shot("times");
  await page.evaluate(() => { window.__server.foreign = true; });
  await dialog.locator('[data-key="save"]').click();
  await frame.locator(".pb-toast", { hasText: "inzwischen anderswo geändert" }).waitFor();
  await dialog.locator('[data-key="save"]').click();
  await dialog.waitFor({ state: "detached" });
  const { house } = await last("save_house");
  check("Gespeichert: Standardwerte", house.defaults.recipients.list.join() === `group:${group.id}` && house.defaults.rules.humidity.low && !house.defaults.rules.humidity.high && house.defaults.rules.humidity.hours === 48 && house.defaults.repeat.times === 5);
  check("Gespeichert: Zeiten", JSON.stringify([house.times.at, house.times.urgent, house.times.quiet_from, house.times.bundle, house.times.snooze]) === '[["08:15","12:00","18:00"],false,"22:00",false,4]', JSON.stringify(house.times));

  // Eine Pflanze: Standard lesen, anpassen, zurücksetzen
  const start = async (name) => { await frame.locator(".pb-tile", { hasText: name }).locator('[data-key="settings"]').click(); await dialog.getByRole("tab", { name: "Mitteilungen" }).click(); };
  const block = (key) => dialog.locator(`[data-block="${key}"]`);
  await start("Monstera");
  check("Standard ist angeschrieben", (await block("recipients").textContent()).includes("Haushalt <b>1</b>") && (await block("recipients").textContent()).includes("Standard"));
  check("Regeln nur für vorhandene Sensoren", !(await block("rules").textContent()).includes("CO₂") && (await block("rules").textContent()).includes("Bodenfeuchte unter Minimum oder über Maximum, nach 2 Std."));
  check("Uhrzeiten stehen da", (await dialog.textContent()).includes("08:15, 12:00 und 18:00"));
  await block("recipients").locator('[data-key="block:recipients"]').click();
  check("Eigene Werte beginnen beim Standard", (await block("recipients").locator(`[data-id="group:${group.id}"]`).getAttribute("aria-pressed")) === "true" && (await block("recipients").textContent()).includes("Eigene Werte"));
  await block("recipients").locator('[data-id="notify.mobile_app_pixel_kim"]').click();
  check("Doppelt gewählt wird erklärt", (await block("recipients").textContent()).includes("Doppelt gewählt: Pixel <b>Kim</b>"));
  await block("recipients").locator('[data-id="notify.group_all_mobile"]').click();
  check("Notify-Gruppe: Hinweis beim Wählen und in der Vorschau", (await block("recipients").textContent()).includes("keine Knöpfe") && await dialog.locator(".pb-note").getByText("ohne Knöpfe").isVisible());
  await block("rules").locator('[data-key="block:rules"]').click();
  await block("rules").getByRole("button", { name: "Über 60" }).click();
  await block("rules").locator('[data-key="block:rules"]').click();
  check("Auf Standard zurück", (await block("rules").textContent()).includes("Bodenfeuchte unter Minimum oder über Maximum"));

  // Text mit Bausteinen
  await block("text").locator('[data-key="block:text"]').click();
  const text = block("text").getByRole("textbox");
  check("Beginnt mit dem passenden Satz", (await text.locator(".pb-tok").textContent()) === "Passender Satz");
  await text.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.keyboard.type("Durst: ");
  await block("text").locator('[data-add="plant"]').click();
  await page.keyboard.type("hat ");
  await block("text").locator('[data-add="value"]').click();
  await dialog.locator(".pb-note", { hasText: "Durst: Monstera <b>EG</b> hat 14 %" }).waitFor();
  await text.locator(".pb-tok").first().click();
  check("Antippen zeigt den Wert", (await block("text").locator(".pb-opt").textContent()).includes("Zum Beispiel: Monstera <b>EG</b>"));
  // Baustein ziehen: der Messwert vor den Namen
  const [from, to] = [await text.locator(".pb-tok").nth(1).boundingBox(), await text.locator(".pb-tok").nth(0).boundingBox()];
  await page.mouse.move(from.x + 20, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(to.x + 30, to.y + 15, { steps: 6 });
  await page.mouse.move(to.x + 1, to.y + 15, { steps: 3 });
  await page.mouse.up();
  check("Ziehen verschiebt", (await text.locator(".pb-tok").allTextContents()).join() === "Messwert,Pflanze", (await text.locator(".pb-tok").allTextContents()).join());
  await block("text").locator('[data-key="text:image"]').click();
  await fits("Mitteilungen");
  await shot("plant");
  await dialog.locator('[data-key="test"]').click();
  await frame.locator(".pb-toast", { hasText: "Test übergeben an Pixel <b>Kim</b>, iPhone Alex, Group all mobile" }).waitFor();
  check("Test mit dem Entwurf", (await last("test_plant")).plant.own.text.parts[0] === "Durst: ");
  await dialog.locator('[data-key="save"]').click();
  await dialog.waitFor({ state: "detached" });
  let { plant } = await last("save_plant");
  check("Gespeichert: nur Angepasstes", Object.keys(plant.own).sort().join() === "recipients,text" && plant.own.recipients.list.length === 3 && plant.own.text.image === false, JSON.stringify(plant.own));
  check("Bausteine als Schlüssel", plant.own.text.parts.filter((x) => typeof x !== "string").map((x) => x.key).join() === "value,plant");

  // Eigenen Text verwerfen heisst: wieder der passende Satz
  await start("Monstera");
  await block("text").locator('[data-key="text:reset"]').click();
  await dialog.getByRole("tab", { name: "Erinnerungen" }).click();
  await dialog.locator('[data-key="block:repeat"]').click();
  await dialog.locator('[data-key="repeat:on"]').click();
  await fits("Erinnerungen");
  await dialog.locator('[data-key="save"]').click();
  await dialog.waitFor({ state: "detached" });
  ({ plant } = await last("save_plant"));
  check("Ohne eigenen Text", plant.own.text.parts.length === 0 && plant.own.repeat.on === false);

  // Gruppe löschen: sie verschwindet überall
  await frame.locator('[data-key="hub"]').click();
  check("Verwendung steht an der Gruppe", (await dialog.locator(".pb-group2").textContent()).includes("5 Pflanzen"));
  await dialog.locator(".pb-group2").click();
  await top.locator('[data-key="deletegroup"]').click();
  check("Löschen nennt die Folgen", (await top.textContent()).includes("Geigenfeige"));
  await top.getByRole("button", { name: "Entfernen" }).click();
  await dialog.getByText("Noch keine Gruppe").waitFor();
  await dialog.locator('[data-key="save"]').click();
  await dialog.waitFor({ state: "detached" });
  check("Nichts geändert, nichts gespeichert", (await calls(page, "save_house")).length === 2);

  // Neue Pflanze: Empfänger im letzten Schritt, für alle oder nur für diese
  await frame.locator('[data-key="add"]').click();
  await dialog.locator('[data-key="name"]').fill("Aloe");
  for (let i = 0; i < 3; i += 1) await dialog.locator('[data-key="next"]').click();
  check("Letzter Schritt: niemand bekommt etwas", (await dialog.textContent()).includes("Noch niemand bekommt Mitteilungen"));
  await fits("Hinzufügen");
  await shot("add");
  await dialog.locator('[data-key="forall"]').click();
  await top.locator('[data-id="notify.mobile_app_pixel_kim"]').click();
  await top.locator('[data-key="save"]').click();
  await dialog.locator('[data-block="recipients"]', { hasText: "Pixel <b>Kim</b>" }).waitFor();
  await dialog.locator('[data-key="finish"]').click();
  await dialog.waitFor({ state: "detached" });
  check("Neue Pflanze folgt dem Standard", Object.keys((await last("add_plant")).plant.own).length === 0);
  check("Keine Fehler im Browser", !errors.length, errors.join(" | "));
  await ctx.close();

  // Ohne Telefon: erklärt, was fehlt. Andere Benutzer sehen nichts davon
  const empty = await open(browser, { mobile, lang: "en", extra: "&phones=0" });
  await empty.frame.locator('[data-key="hub"]').click();
  check("Kein Telefon", (await empty.frame.getByRole("dialog").textContent()).includes("Install the Home Assistant app"));
  await empty.ctx.close();
  const reader = await open(browser, { mobile, admin: 0 });
  check("Nur Administratoren", !(await reader.frame.locator('[data-key="hub"]').isVisible()));
  await reader.ctx.close();
}
await browser.close();
done();
