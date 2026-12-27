// Mitteilungen: Empfänger, Gruppen, Standard und eigene Werte, Text mit Bausteinen, Vorschau, Test, Zeiten
import { readFileSync } from "node:fs";
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
const [KIM, ALEX] = ["k".repeat(32), "a".repeat(32)];
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const last = async (type) => (await calls(page, type)).at(-1);
  const toast = () => frame.locator(".pb-toast:popover-open").textContent();
  // Jedes Fenster mit Inhalt ist gleich gross wie das dahinter (Wunsch des Nutzers)
  const sizes = () => frame.locator("dialog[open]").evaluateAll((all) => [...new Set(all.map((el) => `${el.offsetWidth} x ${el.offsetHeight}`))].join());
  const fits = async (what) => { check(`${what}: gleich gross wie jedes Fenster`, !(await sizes()).includes(","), await sizes()); check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };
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
  await dialog.getByRole("tab", { name: "Meldungen" }).click();
  const topic = (name) => dialog.getByRole("tab", { name, exact: true }).last().click();
  check("Vier Themen, nur das erste offen", (await dialog.locator("[data-tab^='basis:']").count()) === 4 && (await dialog.locator(".pb-blockcard").count()) === 1);
  await dialog.locator(`[data-id="group:${group.id}"]`).click();
  await fits("Standard: Empfänger");
  await shot("basis");
  await topic("Text");
  await dialog.locator(".pb-note b", { hasText: "Monstera <b>EG</b>: Braucht Wasser" }).waitFor();
  await fits("Standard: Text und Bild");
  await shot("basis-text");
  await topic("Was");
  const rule = (id) => dialog.locator(`[data-rule="${id}"]`);
  check("Ab Werk ist angeschrieben", (await rule("moisture").textContent()).includes("Ab Werk") && (await rule("moisture").textContent()).includes("Unter Minimum oder über Maximum, nach 2 Std."));
  check("Auch Aufgaben haben einen Schalter", (await rule("task_feed").count()) === 1);
  await rule("humidity").locator('[data-key="on:humidity"]').click();
  await rule("humidity").locator('[data-key="more:humidity"]').click();
  await rule("humidity").getByRole("button", { name: "Über Maximum" }).click();
  await dialog.locator('[data-key="hours:humidity"]').fill("48");
  await dialog.locator('[data-key="hours:humidity"]').blur();
  check("Geändert ist angeschrieben", (await rule("humidity").textContent()).includes("Geändert") && (await rule("humidity").textContent()).includes("Unter Minimum, nach 2 Tagen"), await rule("humidity").textContent());
  await fits("Standard: Was gemeldet wird");
  await shot("basis-rules");
  await topic("Wiederholen");
  await dialog.locator('[data-key="repeat:times"]').fill("5");
  await dialog.locator('[data-key="repeat:times"]').blur();
  await fits("Standard: Wiederholen");
  await dialog.getByRole("radio", { name: "Bis wieder in Ordnung" }).click();
  check("Erinnern ohne Ende: keine Anzahl mehr", !await dialog.locator('[data-key="repeat:times"]').isVisible());
  await fits("Standard: Wiederholen ohne Ende");
  await page.screenshot({ path: `${outDir}repeat-ever-${mobile ? "mobile" : "desktop"}.png` });
  await dialog.getByRole("radio", { name: "Höchstens" }).click();
  check("Zurück auf Höchstens: die Anzahl ist noch da", (await dialog.locator('[data-key="repeat:times"]').inputValue()) === "5");
  await dialog.locator('[data-key="factory:repeat"]').click();
  check("Zurück auf die Werte ab Werk", (await dialog.locator('[data-key="repeat:times"]').inputValue()) === "3" && (await dialog.locator('[data-key="factory:repeat"]').count()) === 0);
  await dialog.locator('[data-key="repeat:times"]').fill("5");
  await dialog.locator('[data-key="repeat:times"]').blur();
  await topic("Was");
  check("Beim Wechseln geht nichts verloren", (await rule("humidity").textContent()).includes("nach 2 Tagen"));

  // Zeiten: Standard und Personen, jedes Fenster speichert für sich und führt zurück zur Liste
  await dialog.getByRole("tab", { name: "Zeiten" }).click();
  check("Die Themen gehören nur zum Standard", (await dialog.locator("[data-tab^='basis:']").count()) === 0);
  const person = (id) => dialog.locator(`[data-person="${id}"]`);
  check("Standard und jede Person mit Telefon", (await dialog.locator("[data-person]").count()) === 3 && (await person(KIM).textContent()).includes("Wie Standard") && (await person("all").textContent()).includes("Um 09:00 und 18:00"));
  check("Tagesstrahl nur beim Standard", (await dialog.locator(".pb-day").count()) === 1 && (await person("all").locator(".pb-pin").allTextContents()).join() === "09:00,18:00" && (await person("all").locator(".pb-sky i").count()) === 2 && (await person("all").textContent()).includes("Ruhe von 21:30 bis 07:30"));
  const middle = (el) => el.evaluate((x) => { const { left, width } = x.getBoundingClientRect(); return left + width / 2; });
  const [bell, hour] = [await middle(person("all").locator(".pb-pin i").nth(1)), await middle(person("all").locator(".pb-clock span").nth(3))];
  check("Die Glocke um 18:00 steht über ihrer Stunde", Math.abs(bell - hour) < 1, `${bell} / ${hour}`);
  await fits("Zeiten");
  await person("all").click();
  // Beide fertig aufgegangen, dann messen
  const sizeOf = (el) => el.evaluate(async (x) => { await Promise.all(x.getAnimations().map((a) => a.finished)); const { x: left, y, width, height } = x.getBoundingClientRect(); return [left, y, width, height].map(Math.round).join(); });
  check("Zeiten-Fenster so gross wie das dahinter", (await sizeOf(top)) === (await sizeOf(dialog)), `${await sizeOf(top)} / ${await sizeOf(dialog)}`);
  check("Jede Uhrzeit ein eigener Punkt", (await top.locator(".pb-at li").count()) === 2 && /Meldung um/.test(await top.locator(".pb-at li").first().textContent()));
  check("Standard: Herkunft steht da", (await top.textContent()).includes("Ab Werk") && (await top.locator('[data-key="factory"]').count()) === 0);
  await top.locator('[data-key="at:0"]').fill("08:15");
  await top.locator('[data-key="at:0"]').blur();
  await top.locator('[data-key="addtime"]').click();
  await top.locator('[data-key="urgent"]').click();
  await top.locator('[data-key="from"]').fill("17:30");
  await top.locator('[data-key="from"]').blur();
  check("Uhrzeit in der Ruhezeit wird erklärt", (await top.textContent()).includes("18:00 liegt in der Ruhezeit"), await top.textContent());
  check("Tagesstrahl geht beim Bearbeiten mit", (await top.locator(".pb-pin.pb-late").allTextContents()).join() === "18:00" && (await top.locator(".pb-pin b.pb-up").allTextContents()).join() === "08:15", (await top.locator(".pb-pin").allTextContents()).join());
  await top.locator('[data-key="from"]').fill("22:00");
  await top.locator('[data-key="from"]').blur();
  await fits("Zeiten bearbeiten");
  await top.locator(".pb-say").scrollIntoViewIfNeeded();
  await shot("times-edit");
  await top.locator('[data-key="savetimes"]').click();
  await person("all").getByText("08:15").first().waitFor();
  check("Speichern führt zurück zur Liste", (await frame.getByRole("dialog").count()) === 1);
  let { house } = await last("save_house");
  check("Zeiten sofort gespeichert, die offenen Standardwerte nicht", house.times.at.join() === "08:00,08:15,18:00" && !house.times.urgent && house.times.quiet_from === "22:00" && house.times.snooze === 3 && house.defaults.repeat.times === 3, JSON.stringify(house.times));

  await person(KIM).click();
  check("Eine Person folgt zuerst dem Standard", (await top.textContent()).includes("3-mal am Tag") && (await top.locator(".pb-at").count()) === 0);
  await top.getByRole("radio", { name: "Eigene Zeiten" }).click();
  await top.getByRole("radio", { name: "Sofort" }).click();
  check("Sofort: ohne Uhrzeiten", (await top.locator(".pb-at").count()) === 0 && (await top.textContent()).includes("aber nicht zwischen 22:00 und 07:30") && (await top.locator(".pb-pin").textContent()) === "Jederzeit");
  await top.locator(".pb-say").scrollIntoViewIfNeeded();
  await shot("times-now");
  await top.getByRole("radio", { name: "Zu festen Zeiten" }).click();
  check("Zurück: die Uhrzeiten sind noch da", (await top.locator(".pb-at li").count()) === 3);
  await top.getByRole("button", { name: "Uhrzeit entfernen" }).last().click();
  await page.evaluate(() => { window.__server.foreign = true; });
  await top.locator('[data-key="savetimes"]').click();
  await frame.locator(".pb-toast", { hasText: "inzwischen anderswo geändert" }).waitFor();
  await top.locator('[data-key="savetimes"]').click();
  await person(KIM).getByText("Eigene Zeiten", { exact: true }).waitFor();
  ({ house } = await last("save_house"));
  check("Eigene Zeiten dieser Person", Object.keys(house.people).join() === KIM && house.people[KIM].at.length === 2 && !("snooze" in house.people[KIM]), JSON.stringify(house.people));
  await shot("times");
  await person(ALEX).click();
  await top.getByRole("radio", { name: "Eigene Zeiten" }).click();
  await top.locator('[data-key="savetimes"]').click();
  await person(ALEX).getByText("Eigene Zeiten", { exact: true }).waitFor();
  await person(ALEX).click();
  await top.getByRole("radio", { name: "Wie Standard" }).click();
  await top.locator('[data-key="savetimes"]').click();
  await person(ALEX).getByText("Wie Standard", { exact: true }).waitFor();
  check("Zurück zum Standard", Object.keys((await last("save_house")).house.people).join() === KIM);

  // Allgemein: Pflegetipps übersetzen
  await dialog.locator('[data-key="snooze"]').fill("4");
  await dialog.locator('[data-key="snooze"]').blur();
  await dialog.getByRole("tab", { name: "Allgemein" }).click();
  await dialog.locator('[data-key="ai"]').click();
  check("Welche KI, was gesendet wird", (await dialog.locator('[data-key="aientity"]').textContent()).includes("Beispiel <b>KI</b>") && (await dialog.textContent()).includes("Gesendet werden nur der Name der Art"));
  await dialog.locator('[data-key="aientity"]').selectOption("ai_task.beispiel");
  await fits("Allgemein");

  check("Allgemein in zwei Teilen", (await dialog.locator("[data-tab^='part:']").allTextContents()).join() === "OpenPlantbook,Giessen" && (await dialog.locator('[data-key="findall"], [data-key="export"]').count()) === 0);
  await dialog.locator('[data-tab="part:water"]').click();
  await fits("Allgemein, Giessen");
  // Früheres Giessen bei allen Pflanzen suchen, je Pflanze auswählen
  await dialog.locator('[data-key="findall"]').click();
  const search = frame.getByRole("dialog").last();
  await search.locator('[data-key="add"]').waitFor();
  const heads = await search.locator(".pb-grouphead h3").evaluateAll((all) => all.map((el) => el.firstChild.textContent));
  check("Suche bei allen: woher die Schwelle kommt", (await search.getByText("Gezählt ab einem Anstieg von 13 Punkten, aus dem Verlauf gelernt.").count()) === 4);
  check("Suche bei allen: nach Pflanze geordnet", heads.length === 4 && (await search.locator(".pb-line").count()) >= 9 && !heads.includes("Efeutute"), JSON.stringify(heads));
  await fits("Suche bei allen");
  await page.screenshot({ path: `${outDir}find-all-${mobile ? "mobile" : "desktop"}.png` });
  const picks = search.getByRole("switch");
  const all = await picks.count();
  await picks.first().click();
  await search.getByRole("button", { name: `${all - 1} eintragen` }).click();
  await frame.locator(".pb-toast", { hasText: "Früheres Giessen eingetragen" }).waitFor();
  const entered = await calls(page, "add_waterings");
  check("Eingetragen wird je Pflanze nur das Ausgewählte", entered.reduce((sum, c) => sum + c.items.length, 0) === all - 1 && new Set(entered.map((c) => c.plant_id)).size === 4, JSON.stringify(entered.map((c) => c.items.length)));
  await shot("general");

  // Daten exportieren: Pflanzen wählen, Anstiege beurteilen, Datei ohne Namen
  {
    await dialog.locator('[data-key="export"]').click();
    const out = frame.getByRole("dialog").last();
    check("Export: sagt vorher, was nicht in der Datei steht", (await out.textContent()).includes("Nicht enthalten: Namen von Pflanzen") && (await out.getByRole("switch").count()) === 4);
    await fits("Export, Auswahl");
    await page.screenshot({ path: `${outDir}export-pick-${mobile ? "mobile" : "desktop"}.png` });
    for (const one of await out.getByRole("switch").all()) await one.click();
    check("Export: ohne Pflanze geht es nicht weiter", await out.locator('[data-key="next"]').isDisabled());
    const pickedNames = [];
    for (const i of [0, 2]) { await out.getByRole("switch").nth(i).click(); pickedNames.push(await out.getByRole("switch").nth(i).getAttribute("aria-label")); }
    await out.locator('[data-key="next"]').click();
    await out.locator('[data-key="download"]').waitFor();
    const asked = await calls(page, "export");
    const groups = out.locator(".pb-mark").locator("[role=radiogroup]");
    const state = () => groups.evaluateAll((all) => all.map((el) => el.querySelector("[aria-checked=true]").dataset.id || "-").join());
    check("Export: nur die gewählten Pflanzen, von Hand Eingetragenes ist schon bestätigt", asked.length === 2 && (await state()) === "yes,-,-,yes,-,-" && (await out.locator(".pb-grouphead h3").first().textContent()) === `Pflanze 1: ${pickedNames[0]}`, `${asked.length} ${await state()}`);
    await fits("Export, Antworten");
    await page.screenshot({ path: `${outDir}export-mark-${mobile ? "mobile" : "desktop"}.png` });
    const pills = out.locator(".pb-swipe");
    const pill = (name) => pills.getByRole("radio", { name, exact: true }).click();
    const heads = () => out.locator(".pb-grouphead").count();
    await pill("Offen 4");
    check("Export: Filter zeigt nur Offenes", (await state()) === "-,-,-,-" && (await heads()) === 2);
    await groups.nth(0).getByRole("radio", { name: "Nein" }).click();
    check("Export: Beantwortetes bleibt stehen, die Zahl im Filter stimmt", (await groups.count()) === 4 && (await pills.textContent()).includes("Offen 3"));
    await pill(pickedNames[1]);
    check("Export: Filter zeigt eine Pflanze", (await state()) === "yes,-,-" && (await heads()) === 1 && (await out.locator(".pb-grouphead h3").textContent()).startsWith("Pflanze 2:"));
    await pill("Alle");
    check("Export: Antwort bleibt beim Filtern erhalten", (await state()) === "yes,no,-,yes,-,-");
    await groups.nth(5).getByRole("radio", { name: "Ja", exact: true }).click();
    await out.locator(".pb-df").getByRole("button", { name: "Schliessen" }).click();
    check("Export: Antworten gehen nicht still verloren", (await frame.getByRole("dialog").last().textContent()).includes("verwerfen"));
    await frame.getByRole("dialog").last().getByRole("button", { name: "Abbrechen" }).click();
    // Am Telefon zuerst das Menü "Teilen": abgebrochen, dann vom Browser abgelehnt
    const inner = page.frames().find((f) => f !== page.mainFrame());
    if (mobile) {
      await inner.evaluate(() => { navigator.canShare = () => true; navigator.share = async ({ files }) => { window.shared = files[0].name; throw new DOMException("", window.refuse ? "NotAllowedError" : "AbortError"); }; });
      await out.locator('[data-key="download"]').click();
      await inner.waitForFunction(() => window.shared);
      await page.waitForTimeout(200);
      check("Export am Telefon: Teilen abgebrochen heisst nicht exportiert", (await out.locator('[data-key="download"]').textContent()) === "Exportieren");
      await inner.evaluate(() => { window.refuse = true; });
    }
    const [file] = await Promise.all([page.waitForEvent("download"), out.locator('[data-key="download"]').click()]);
    const raw = readFileSync(await file.path(), "utf8");
    const written = JSON.parse(raw);
    check("Export: Datei mit Antworten und Version", /^open-plantbook-panel-\d{4}-\d\d-\d\d\.json$/.test(file.suggestedFilename()) && written.format === 1 && written.version === "9.8.7" && written.plants.map((p) => p.rises.map((r) => r.mark || "-").join("")).join() === "yesno-,yes-yes", JSON.stringify(written.plants.map((p) => p.rises)));
    check("Export: kein Name in der Datei", pickedNames.every((name) => !raw.includes(name)) && written.plants.map((p) => p.plant).join() === "1,2");
    await out.locator('[data-key="download"].pb-done').waitFor();
    await out.locator(".pb-df").getByRole("button", { name: "Schliessen" }).click();
    check("Export: danach schliesst das Fenster ohne Rückfrage", (await frame.getByRole("dialog").count()) === 1);
  }
  await dialog.locator('[data-tab="part:book"]').click();
  check("Beim Wechsel bleibt, was eingestellt ist", (await dialog.locator('[data-key="ai"]').getAttribute("aria-checked")) === "true");
  await page.evaluate(() => { window.__server.foreign = true; });
  await dialog.locator('[data-key="save"]').click();
  await frame.locator(".pb-toast", { hasText: "inzwischen anderswo geändert" }).waitFor();
  const saveBtn = dialog.locator('[data-key="save"]');
  const look = () => saveBtn.evaluate((el) => ({ text: el.textContent, done: el.classList.contains("pb-done"), width: Math.round(el.getBoundingClientRect().width) }));
  const idleLook = await look();
  check("Nicht gespeichert: der Knopf behauptet nichts", idleLook.text === "Speichern" && !idleLook.done, JSON.stringify(idleLook));
  await saveBtn.click();
  await dialog.getByText("Alle Pflegetipps sind übersetzt.").waitFor();
  const doneLook = await look();
  await shot("saved");
  check("Gespeichert: der Knopf sagt es selbst", doneLook.text === "Gespeichert" && doneLook.done && doneLook.width === idleLook.width, JSON.stringify([idleLook, doneLook]));
  // Nochmals speichern, solange er es noch sagt: danach steht wieder "Speichern" da
  await saveBtn.click();
  await dialog.locator('[data-key="save"]:not(.pb-done)').waitFor();
  check("Danach heisst er wieder wie vorher", JSON.stringify(await look()) === JSON.stringify(idleLook), JSON.stringify(await look()));
  check("Speichern lässt das Fenster offen", await dialog.isVisible());
  ({ house } = await last("save_house"));
  check("Gespeichert: Standardwerte", house.defaults.recipients.list.join() === `group:${group.id}` && house.defaults.rules.humidity.low && !house.defaults.rules.humidity.high && house.defaults.rules.humidity.hours === 48 && house.defaults.repeat.times === 5, JSON.stringify(house.defaults));
  check("Gespeichert: Zeiten und Personen bleiben", house.times.snooze === 4 && house.times.at[1] === "08:15" && Object.keys(house.people).join() === KIM, JSON.stringify(house.times));
  check("Gespeichert: Übersetzen", JSON.stringify(house.general) === '{"translate":true,"entity":"ai_task.beispiel","lang":"de"}', JSON.stringify(house.general));
  // Nichts mehr offen: Schliessen fragt nicht nach
  await dialog.locator('[data-key="close"]').click();
  await dialog.waitFor({ state: "detached" });

  // Eine Pflanze: Standard lesen, anpassen, zurücksetzen
  const start = async (name) => { await frame.locator(".pb-tile", { hasText: name }).locator('[data-key="settings"]').click(); await dialog.getByRole("tab", { name: "Mitteilungen" }).click(); };
  const block = (key) => dialog.locator(`[data-block="${key}"]`);
  await start("Monstera");
  check("Standard ist angeschrieben", (await block("recipients").textContent()).includes("Haushalt <b>1</b>") && (await block("recipients").textContent()).includes("Standard"));
  check("Schalter nur für vorhandene Sensoren und Aufgaben", (await rule("co2").count()) === 0 && (await rule("task_feed").count()) === 1 && (await rule("task_repot").count()) === 0 && /Unter 20\s% oder über 60\s%, nach 2 Std\./.test(await rule("moisture").textContent()), await rule("moisture").textContent());
  check("Zeiten der Empfänger stehen da", (await dialog.textContent()).includes("Kim: Um 08:00 und 08:15") && (await dialog.textContent()).includes("Alle anderen: Um 08:00, 08:15 und 18:00"));
  await block("recipients").locator('[data-key="block:recipients"]').click();
  check("Eigene Werte beginnen beim Standard", (await block("recipients").locator(`[data-id="group:${group.id}"]`).getAttribute("aria-pressed")) === "true" && (await block("recipients").textContent()).includes("Eigene Werte"));
  await block("recipients").locator('[data-id="notify.mobile_app_pixel_kim"]').click();
  check("Doppelt gewählt wird erklärt", (await block("recipients").textContent()).includes("Doppelt gewählt: Pixel <b>Kim</b>"));
  await block("recipients").locator('[data-id="notify.group_all_mobile"]').click();
  check("Notify-Gruppe: Hinweis beim Wählen und in der Vorschau", (await block("recipients").textContent()).includes("keine Knöpfe") && await dialog.locator(".pb-note").getByText("ohne Knöpfe").isVisible());
  // Bodenfeuchte ja, Temperatur nein
  await rule("temperature").locator('[data-key="on:temperature"]').click();
  check("Aus: keine Meldung, eigener Wert", (await rule("temperature").textContent()).includes("Keine Meldung") && (await rule("temperature").textContent()).includes("Eigen") && (await rule("moisture").textContent()).includes("Standard"));
  await rule("temperature").locator('[data-key="on:temperature"]').click();
  check("Wieder an: wie Standard", !(await rule("temperature").textContent()).includes("Eigen") && (await block("rules").locator('[data-key="block:rules"]').count()) === 0);
  await rule("temperature").locator('[data-key="on:temperature"]').click();
  await rule("moisture").locator('[data-key="more:moisture"]').click();
  await rule("moisture").getByRole("button", { name: "Über 60" }).click();
  await fits("Pflanze: Was gemeldet wird");
  await block("rules").scrollIntoViewIfNeeded();
  await shot("plant-rules");
  await block("rules").locator('[data-key="block:rules"]').click();
  check("Auf Standard zurück", !(await block("rules").textContent()).includes("Eigen"));
  await rule("temperature").locator('[data-key="on:temperature"]').click();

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
  const face = dialog.locator(".pb-note .pb-face");
  check("Vorschau ohne Bild: Symbol auf der Farbe der Pflanze", await face.evaluate((el) => !!el.querySelector("svg") && !el.querySelector("img") && el.style.background !== ""));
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
  check("Gespeichert: nur Angepasstes", Object.keys(plant.own).sort().join() === "recipients,rules,show,text" && JSON.stringify(plant.own.rules) === '{"temperature":{"low":false,"high":false,"hours":1}}' && plant.own.recipients.list.length === 3 && plant.own.text.image === false, JSON.stringify(plant.own));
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
  await dialog.locator('[data-key="close"]').click();
  await dialog.waitFor({ state: "detached" });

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
  // Aus dem Fenster einer Pflanze geöffnet: Speichern führt dorthin zurück
  await dialog.locator('[data-block="recipients"]', { hasText: "Pixel <b>Kim</b>" }).waitFor();
  await dialog.locator('[data-key="finish"]').click();
  await dialog.waitFor({ state: "detached" });
  check("Neue Pflanze folgt dem Standard", Object.keys((await last("add_plant")).plant.own).length === 0);
  check("Keine Fehler im Browser", !errors.length, errors.join(" | "));
  await ctx.close();

  // Während des Speicherns weiter geändert: Das ist noch nicht gespeichert, erst der nächste Tipp sendet es
  const quick = await open(browser, { mobile });
  await quick.page.evaluate(() => { window.__server.slow = 600; });
  await quick.frame.locator('[data-key="hub"]').click();
  const hub = quick.frame.getByRole("dialog").last();
  const repeats = async () => { await hub.getByRole("tab", { name: "Meldungen" }).click(); await hub.getByRole("tab", { name: "Wiederholen", exact: true }).last().click(); };
  await repeats();
  const times = hub.locator('[data-key="repeat:times"]');
  const change = async (value) => { await times.fill(value); await times.blur(); };
  const saved = (value) => quick.page.waitForFunction((n) => window.__server.house.defaults.repeat.times === n, value, { timeout: 5000 }).then(() => true, () => false);
  await change("5");
  await hub.locator('[data-key="save"]').click();
  await change("7");
  await saved(5);
  await quick.frame.locator(".pb-toast", { hasText: "Gespeichert" }).waitFor();
  await hub.locator('[data-key="save"]').click();
  check("Änderung während des Speicherns geht nicht verloren", await saved(7), await times.inputValue());
  // Aus dem Fenster einer Pflanze geöffnet führt "Speichern" dorthin zurück, aber erst, wenn alles gespeichert ist
  const idle = () => quick.page.waitForFunction(() => !document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelector('[data-key="save"]:disabled'));
  const windows = () => quick.frame.getByRole("dialog").count();
  await idle();
  await hub.locator('[data-key="close"]').click();
  await quick.frame.locator('.pb-tile [data-key="settings"]').first().click();
  await hub.locator('[data-tab="push"]').click();
  await hub.locator('[data-key="times"]').click();
  await repeats();
  await change("4");
  await hub.locator('[data-key="save"]').click();
  await change("6");
  await idle();
  const stays = await windows();
  if (stays === 2) await hub.locator('[data-key="save"]').click();
  check("Aus dem Fenster einer Pflanze: offen bis alles gespeichert ist, dann zurück", stays === 2 && await saved(6) && (await idle(), await windows()) === 1, String(stays));
  await quick.ctx.close();

  // Ebenso die Unterfenster für eine Gruppe und für Zeiten: offen, bis auch das zuletzt Geänderte gespeichert ist
  const under = await open(browser, { mobile });
  const box = under.frame.getByRole("dialog").last();
  const count = () => under.frame.getByRole("dialog").count();
  const free = (key) => under.page.waitForFunction((name) => !document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelector(`[data-key="${name}"]:disabled`), key);
  const press = async (key) => { await box.locator(`[data-key="${key}"]`).click(); };
  await under.page.evaluate(() => { window.__server.slow = 500; });
  await under.frame.locator('.pb-tile [data-key="settings"]').first().click();
  await box.locator('[data-tab="push"]').click();
  await press("block:recipients");
  await press("newgroup");
  await box.locator('[data-key="groupname"]').fill("Eins");
  await box.locator("[data-id]").first().click();
  await press("savegroup");
  await box.locator('[data-key="groupname"]').fill("Zwei");
  await free("savegroup");
  const groupStays = await count();
  if (groupStays === 2) { await press("savegroup"); await under.page.waitForFunction(() => document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelectorAll("dialog").length === 1); }
  const groups = await under.page.evaluate(() => window.__server.groups.map((g) => g.name).join());
  const [, again] = await calls(under.page, "save_group");
  check("Gruppe: Änderung während des Speicherns geht nicht verloren", groupStays === 2 && groups === "Zwei" && again.base?.name === "Eins", JSON.stringify([groupStays, groups, again]));
  await press("save");
  const entry = await under.page.waitForFunction(() => window.__server.calls.find((c) => c.type.endsWith("/save_plant"))).then((found) => found.jsonValue());
  check("Die neue Gruppe ist genau einmal gewählt", entry.plant.own.recipients.list.length === 1, JSON.stringify(entry.plant.own.recipients));
  await under.page.waitForFunction(() => !document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelector("dialog"));

  await under.frame.locator('[data-key="hub"]').click();
  await box.locator('[data-tab="times"]').click();
  for (const [who, ask] of [["all", (h) => h.times.at], [KIM, (h) => h.people[KIM]?.at || []]]) {
    await box.locator(`[data-person="${who}"]`).click();
    if (who === KIM) await box.getByRole("radio", { name: "Eigene Zeiten" }).click();
    const set = async (value) => { await box.locator('[data-key="at:0"]').fill(value); await box.locator('[data-key="at:0"]').blur(); };
    await set("06:10");
    await press("savetimes");
    await set("06:20");
    await free("savetimes");
    const still = await count();
    if (still === 2) await press("savetimes");
    await under.page.waitForFunction(() => document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelectorAll("dialog").length === 1);
    const at = ask(await under.page.evaluate(() => window.__server.house));
    check(`Zeiten (${who === "all" ? "Standard" : "Person"}): Änderung während des Speicherns geht nicht verloren`, still === 2 && at[0] === "06:20", JSON.stringify([still, at]));
  }
  // Was die Zeiten selbst gespeichert haben, ist für das Fenster darunter keine offene Änderung
  await box.locator('[data-key="close"]').click();
  check("Danach ist im Fenster darunter nichts offen", (await count()) === 0);
  check("Keine Fehler in den Unterfenstern", !under.errors.length, under.errors.join("; "));
  await under.ctx.close();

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
