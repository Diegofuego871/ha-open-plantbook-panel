// Erinnerungen nach Zeitplan: Liste, Fenster "Neue Erinnerung", mehrere Pflanzen, Winterpause, Bearbeiten, Entfernen, neue Pflanze
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog").first();
  const top = frame.getByRole("dialog").last();
  const kind = mobile ? "mobile" : "desktop";
  const fits = async (what) => { check(`${what}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame)); check(`${what}: gross genug`, !(await tooSmall(frame)), await tooSmall(frame)); };
  const start = async (name) => { await frame.locator(".pb-tile", { hasText: name }).locator('[data-key="settings"]').click(); await dialog.getByRole("tab", { name: "Erinnerungen" }).click(); };
  const said = async () => (await top.locator(".pb-plansays").textContent()).replace(/\u00a0/g, " ");
  const alone = () => frame.locator("dialog").nth(1).waitFor({ state: "detached" });
  const last = async () => (await calls(page, "save_task")).at(-1);
  const plus = (days) => page.evaluate((n) => { const at = new Date(Date.now() + n * 86400000); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`; }, days);
  const ids = await page.evaluate(() => window.ID);

  await start("Monstera");
  const rows = dialog.locator(".pb-plan");
  check("Liste: Name und Abstand", (await rows.count()) === 1 && /Düngen.*Jeden Monat.*18.*Tage/s.test(await rows.first().textContent()), await rows.first().textContent());
  await fits("Erinnerungen");

  // Neue Erinnerung, der Reihe nach
  await dialog.locator('[data-key="plannew"]').click();
  check("Satz zu Beginn", (await said()) === "Jeden Monat düngen: Monstera <b>EG</b>. Das erste Mal heute.", await said());
  await fits("Neue Erinnerung");
  await page.screenshot({ path: `${outDir}plan-new-${kind}.png` });
  await top.locator('[data-key="kind:repot"]').click();
  check("Üblicher Abstand der Aufgabe", (await said()).startsWith("Alle 2 Jahre umtopfen") && (await top.getByRole("radio", { name: "Alle 2 Jahre" }).getAttribute("aria-checked")) === "true");
  await top.locator('[data-key="kind:own"]').click();
  await top.locator('[data-key="taskname"]').fill("Blätter <b>drehen</b>");
  await top.getByRole("radio", { name: "Andere" }).click();
  await top.locator('[data-key="every"]').fill("21");
  await top.locator('[data-key="every"]').press("Tab");
  check("Eigener Name und Abstand", (await said()).startsWith('Alle 21 Tage "Blätter <b>drehen</b>": Monstera'), await said());
  await top.getByRole("radio", { name: "In einer Woche" }).click();
  await top.locator(`[data-plant="${ids.fig}"]`).click();
  check("Zwei Pflanzen im Satz", /: Monstera <b>EG<\/b> und Geigenfeige\. Das erste Mal am \d+\. \S+( \d{4})?\.$/.test(await said()), await said());
  await top.locator('[data-key="all"]').click();
  check("Alle", (await said()).includes(": 5 Pflanzen.") && (await top.locator('[data-key="all"]').textContent()) === "Keine");
  await top.locator('[data-key="all"]').click();
  await top.locator('[data-key="plansave"]').click();
  check("Ohne Pflanze geht es nicht", (await said()).endsWith("Noch keine Pflanze gewählt.") && (await calls(page, "save_task")).length === 0);
  for (const id of [ids.monstera, ids.fig, ids.pothos]) await top.locator(`[data-plant="${id}"]`).click();
  await fits("Drei Pflanzen");
  await page.screenshot({ path: `${outDir}plan-plants-${kind}.png` });
  await top.locator('[data-key="plansave"]').click();
  await alone();
  let sent = await last();
  check("Gesendet: eine Aufgabe für drei Pflanzen", sent.task.kind === "own" && sent.task.every === 21 && sent.task.name === "Blätter <b>drehen</b>" && sent.plant_ids.length === 3 && sent.start === await plus(7) && sent.move && !sent.base, JSON.stringify(sent));
  check("In der Liste, das Nächste zuerst, mit den Gesichtern", (await rows.count()) === 2 && /Blätter <b>drehen<\/b>.*Alle 21 Tage · Monstera <b>EG<\/b>, Geigenfeige und Efeutute.*7.*Tage/s.test(await rows.first().textContent()) && (await rows.first().locator(".pb-pic").count()) === 3, await rows.first().textContent());
  await fits("Liste mit Pflanzen");
  await page.screenshot({ path: `${outDir}plan-list-${kind}.png` });

  // Bearbeiten: ohne neuen Termin bleibt der alte; der Abstand gilt für alle
  await rows.first().click();
  check("Bearbeiten: Art steht fest, Termin bleibt", (await top.locator('[data-key^="kind:"]').count()) === 0 && (await top.getByRole("radio", { name: /^Am \d+\./ }).getAttribute("aria-checked")) === "true" && /Das nächste Mal am/.test(await said()), await said());
  await top.getByRole("radio", { name: "Jeden Monat" }).click();
  await top.locator('[data-key="pause"]').click();
  check("Winterpause im Satz", (await said()).endsWith(", mit Winterpause."), await said());
  await top.locator(`[data-plant="${ids.fig}"]`).click();
  await top.locator(`[data-plant="${ids.olive}"]`).click();
  await fits("Bearbeiten");
  await page.screenshot({ path: `${outDir}plan-edit-${kind}.png` });
  // Inzwischen anderswo geändert: zuerst ein Hinweis, das zweite Mal überschreibt
  await page.evaluate(() => { window.__server.foreignTask = true; });
  await top.locator('[data-key="plansave"]').click();
  await frame.locator(".pb-toast", { hasText: "anderswo geändert" }).waitFor();
  await top.locator('[data-key="plansave"]').click();
  await alone();
  sent = await last();
  check("Gesendet: anderer Abstand, andere Pflanzen", sent.task.every === 30 && sent.task.pause && !sent.move && sent.plant_ids.length === 3 && !sent.plant_ids.includes(ids.fig) && sent.base.plant_ids.includes(ids.fig) && sent.base.task.every === 21, JSON.stringify(sent));
  check("Winterpause in der Liste", (await dialog.locator(".pb-plan", { hasText: "drehen" }).textContent()).includes("· Winterpause"));

  // Der übrige Entwurf der Pflanze bleibt davon unberührt, und umgekehrt
  await dialog.getByRole("tab", { name: "Anzeige" }).click();
  await dialog.locator('[data-key="name"]').fill("Monstera neu");
  await dialog.locator('[data-key="save"]').click();
  await dialog.waitFor({ state: "detached" });
  const [plant] = await calls(page, "save_plant");
  check("Pflanze gespeichert, der Zeitplan mit dem neuen Stand", plant.plant.tasks.length === 2 && plant.plant.tasks.some((x) => x.every === 30 && x.pause) && JSON.stringify(plant.plant.tasks) === JSON.stringify(plant.base.tasks));

  // Eine andere der Pflanzen hat dieselbe Aufgabe. Dort entfernen gilt für alle, und das steht in der Rückfrage
  await start("Olivenbaum");
  await rows.first().click();
  await top.locator('[data-key="planremove"]').click();
  check("Rückfrage nennt alle Pflanzen", /bei allen diesen Pflanzen: Monstera neu, Efeutute und Olivenbaum\./.test(await top.textContent()), await top.textContent());
  await top.getByRole("button", { name: "Entfernen" }).click();
  await alone();
  check("Überall entfernt", (await last()).plant_ids.length === 0 && (await rows.count()) === 0 && (await dialog.textContent()).includes("Noch keine Erinnerung"));
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await dialog.waitFor({ state: "detached" });

  // Neue Pflanze: der Vorschlag lässt sich ändern, und andere Pflanzen kommen gleich dazu
  await frame.locator('[data-key="add"]').click();
  await dialog.locator('[data-key="name"]').fill("Kaktus");
  for (let i = 0; i < 3; i += 1) await dialog.locator('[data-key="next"]').click();
  check("Vorschlag: jede Woche giessen", /Giessen.*Jede Woche.*7.*Tage/s.test(await rows.first().textContent()), await rows.first().textContent());
  await dialog.locator('[data-key="plannew"]').click();
  await top.locator('[data-plant="new"]').click();
  check("Die neue Pflanze gehört immer dazu", (await top.locator('[data-plant="new"]').getAttribute("aria-pressed")) === "true");
  await top.locator(`[data-plant="${ids.fig}"]`).click();
  await top.getByRole("radio", { name: "Datum wählen" }).click();
  await top.locator('[data-key="date"]').fill(await plus(12));
  await fits("Neue Erinnerung für die neue Pflanze");
  await top.locator('[data-key="plansave"]').click();
  await alone();
  check("Beide in der Liste", (await rows.count()) === 2 && /Düngen.*Kaktus und Geigenfeige.*12.*Tage/s.test(await rows.nth(1).textContent()), await rows.nth(1).textContent());
  const many = (await calls(page, "save_task")).length;
  await dialog.locator('[data-key="finish"]').click();
  await dialog.waitFor({ state: "detached" });
  const [added] = await calls(page, "add_plant");
  sent = await last();
  const fresh = await page.evaluate(() => window.__server.order.at(-1));
  check("Angelegt, dann die Erinnerung mit der neuen Kennung", added.plant.tasks.length === 2 && (await calls(page, "save_task")).length === many + 1 && sent.plant_ids.includes(fresh) && sent.plant_ids.includes(ids.fig) && sent.start === await plus(12), JSON.stringify(sent));

  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();
}
await browser.close();
done();
