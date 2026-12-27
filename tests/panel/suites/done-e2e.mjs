// Der Knopf auf Kachel, Karte und im Fenster: sagt, was man getan hat, und wird danach zu "Rückgängig"
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const tile = (name) => frame.locator(".pb-tile", { hasText: name });
  const [monstera, ivy] = [tile("Monstera"), tile("Efeutute")];
  const undo = (where) => where.locator('[data-key="undo"]');
  const mark = (where) => where.locator('[data-key="done"]');
  const words = (where) => where.locator(".pb-do").allTextContents();
  const count = async (name) => (await calls(page, name)).length;
  const toast = () => frame.locator(".pb-toast").textContent();
  // Ein Doppeltipp darf nicht gleich wieder zurücknehmen: so lange nimmt der verwandelte Knopf nichts an
  const settle = (where = page) => where.waitForTimeout(750);

  check("Vorher", (await words(monstera)).join() === "Gegossen" && (await words(ivy)).join() === "Gegossen");
  // Am Ort des Knopfs steht sofort der andere: der zweite Tipp trifft ihn
  await monstera.evaluate((el) => new Promise((ok) => {
    el.querySelector('[data-key="done"]').click();
    const look = () => { const next = el.querySelector('[data-key="undo"]'); if (next) { next.click(); ok(); } else requestAnimationFrame(look); };
    look();
  }));
  check("Administrator: ohne Rückfrage eingetragen, der Knopf wird zu Rückgängig", (await frame.getByRole("dialog").count()) === 0 && (await words(monstera)).join() === "Rückgängig" && (await count("done")) === 1);
  check("Der Hinweis sagt, was", (await toast()) === "Monstera <b>EG</b>: Gegossen", await toast());
  check("Vorgelesen wird, was zurückgeht", (await undo(monstera).getAttribute("aria-label")) === "\"Gegossen\" rückgängig machen");
  await settle();
  check("Ein Doppeltipp nimmt nichts zurück", (await count("undo")) === 0);
  await page.screenshot({ path: `${outDir}undo-${mobile ? "mobile" : "desktop"}.png` });
  check("Alles gross genug", !(await tooSmall(frame)), await tooSmall(frame));
  await undo(monstera).click();
  await mark(monstera).waitFor();
  const [first] = await calls(page, "undo");
  check("Zurückgenommen, der Knopf ist wieder der alte", !!first.entry_id && (await words(monstera)).join() === "Gegossen" && /vor 9 Tagen/.test(await monstera.textContent()) && /zurückgenommen/.test(await toast()));

  // Zwei Aufgaben zugleich fällig: nach der ersten stehen die nächste und Rückgängig nebeneinander
  await page.evaluate(() => { window.__server.done[window.ID.pothos].tasks["3".repeat(32)] = new Date(Date.now() - 30 * 86400000).toISOString(); window.__server.publish(); });
  await mark(ivy).filter({ hasText: "abwischen" }).waitFor();
  check("Eigene Aufgabe beim Namen, als Text", (await words(ivy)).join() === "Blätter <i>abwischen</i> erledigt", (await words(ivy)).join());
  await mark(ivy).click();
  await undo(ivy).waitFor();
  check("Nächste Aufgabe neben Rückgängig", (await words(ivy)).join() === "Gegossen,Rückgängig" && (await toast()) === "Efeutute: Blätter <i>abwischen</i> erledigt", `${await words(ivy)} ${await toast()}`);
  check("Zwei Knöpfe ragen nicht hinaus", !(await overflow(frame)), await overflow(frame));
  await page.screenshot({ path: `${outDir}undo-two-${mobile ? "mobile" : "desktop"}.png` });
  await mark(ivy).click();
  await ivy.locator(".pb-pair").waitFor({ state: "detached" });
  const kinds = (await calls(page, "done")).slice(1);
  check("Fällige Aufgaben tragen ihre Kennung", kinds.map((c) => c.task_id[0]).join() === "3,2", JSON.stringify(kinds));
  await settle();

  // Im Fenster derselbe Stand, und was dort zurückgeht, verschwindet auch auf der Kachel
  await ivy.locator(".pb-open").click();
  const dialog = frame.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Übersicht" }).click();
  await dialog.locator('[data-key="undo:water"]').click();
  await dialog.locator('[data-key="undo:water"]').waitFor({ state: "detached" });
  check("Im Fenster zurückgenommen, auch auf der Kachel", (await count("undo")) === 2 && (await undo(ivy).count()) === 0);
  await dialog.locator('[data-key="do:feed"]').click();
  await dialog.locator('[data-key="undo:feed"]').waitFor();
  check("Im Fenster eingetragen: dort und auf der Kachel Rückgängig", (await undo(ivy).count()) === 1);
  await dialog.getByRole("tab", { name: "Protokoll" }).click();
  await dialog.getByRole("button", { name: "Zurücknehmen" }).first().click();
  await frame.getByRole("dialog").last().getByRole("button", { name: "Zurücknehmen" }).click();
  await page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/undo")).length === 3);
  await undo(ivy).waitFor({ state: "detached" });
  check("Im Protokoll zurückgenommen: auch der Knopf ist weg", true);
  await dialog.getByRole("button", { name: "Schliessen" }).click();

  // Inzwischen anderswo gegossen: der eigene Eintrag ist nicht mehr der letzte
  await mark(monstera).click();
  await undo(monstera).waitFor();
  await page.evaluate(() => { window.__server.done[window.ID.monstera].watered = new Date(Date.now() + 5000).toISOString(); window.__server.publish(); });
  await undo(monstera).waitFor({ state: "detached" });
  check("Danach nochmals gegossen: kein Rückgängig mehr", true);
  await page.evaluate(() => { window.__server.done[window.ID.monstera].watered = new Date(Date.now() - 86400000).toISOString(); window.__server.publish(); window.__server.fail.undo = "cannot_undo"; });
  await undo(monstera).waitFor();
  await settle();
  await undo(monstera).click();
  await undo(monstera).waitFor({ state: "detached" });
  check("Lehnt der Server ab, steht der Grund da, und der Knopf ist weg", /letzte Eintrag/.test(await toast()), await toast());
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();

  // Jeder darf "Gegossen" zurücknehmen, auch das von anderen, sonst nichts (Entscheid des Nutzers)
  const reader = await open(browser, { mobile, admin: 0 });
  const plant = reader.frame.locator(".pb-tile", { hasText: "Monstera" });
  await mark(plant).click();
  await undo(plant).waitFor();
  check("Ohne Rechte: ohne Rückfrage eingetragen", (await reader.frame.getByRole("dialog").count()) === 0 && (await calls(reader.page, "done")).length === 1);
  await settle(reader.page);
  await undo(plant).click();
  await mark(plant).waitFor();
  check("Ohne Rechte: zurückgenommen", (await calls(reader.page, "undo")).length === 1 && /vor 9 Tagen/.test(await plant.textContent()));
  await plant.locator(".pb-open").click();
  const window2 = reader.frame.getByRole("dialog");
  await window2.getByRole("tab", { name: "Protokoll" }).click();
  await window2.locator(".pb-ev").first().waitFor();
  const back = window2.getByRole("button", { name: "Zurücknehmen" });
  check("Ohne Rechte: im Protokoll nur beim letzten Giessen", (await back.count()) === 1 && (await window2.locator('.pb-ev[data-kind="watered"]').getByRole("button", { name: "Zurücknehmen" }).count()) === 1, String(await back.count()));
  await back.click();
  await reader.frame.getByRole("dialog").last().getByRole("button", { name: "Zurücknehmen" }).click();
  await reader.page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/undo")).length === 2);
  check("Ohne Rechte: fremdes Giessen im Protokoll zurückgenommen", true);
  check("Keine Fehler ohne Rechte", !reader.errors.length, reader.errors.join("; "));
  await reader.ctx.close();
}
await browser.close();
done();
