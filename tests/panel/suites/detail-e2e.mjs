// Fenster einer Pflanze: Übersicht, Verlauf, Protokoll, Pflege; mit und ohne Administratorrechte
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog");
  const tab = (name) => dialog.getByRole("tab", { name });
  const id = await page.evaluate(() => window.ID.monstera);
  await frame.getByRole("button", { name: /Monstera.*öffnen/ }).click();
  await dialog.waitFor();
  check("Fünf Messwerte und zwei Akkus", (await dialog.locator("button.pb-read").count()) === 5 && (await dialog.locator("div.pb-read").count()) === 2);
  check("Woher ein Wert kommt", /Raumklima Temperatur/.test(await dialog.locator('[data-key="read:temperature"]').textContent()));
  check("Aufgabe mit Termin", /Düngen/.test(await dialog.textContent()) && /in 18 Tagen/.test(await dialog.textContent()));
  check("Nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  check("Alles gross genug", !(await tooSmall(frame)), await tooSmall(frame));

  await dialog.locator('[data-key="do:feed"]').click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type.endsWith("/done")));
  check("Gedüngt", (await calls(page, "done"))[0].kind === "feed");
  await dialog.locator('[data-key="earlier"]').click();
  const small = frame.getByRole("dialog").last();
  await small.locator('[data-key="when"]').fill("2001-01-01T08:00");
  await small.locator('[data-key="save"]').click();
  check("Nachtragen: zu weit zurück wird abgelehnt", (await calls(page, "done")).length === 1);
  const day = await page.evaluate(() => { const d = new Date(Date.now() - 2 * 86400000); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  await small.locator('[data-key="when"]').fill(day);
  await small.locator('[data-key="save"]').click();
  await page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/done")).length === 2);
  const late = (await calls(page, "done"))[1];
  check("Nachtragen mit Zeitpunkt", late.kind === "water" && Math.abs(Date.now() - Date.parse(late.at) - 2 * 86400000) < 120000, late.at);
  await dialog.getByText("Gegossen vor 2 Tagen").first().waitFor();
  check("Übersicht folgt dem Server", true);

  // Ein Tipp auf einen Messwert führt zu seinem Verlauf
  await dialog.locator('[data-key="read:temperature"]').click();
  await dialog.locator(".pb-curve").waitFor();
  check("Verlauf des angetippten Werts", (await dialog.getByRole("radio", { name: "Temperatur" }).getAttribute("aria-checked")) === "true");
  await dialog.getByRole("radio", { name: "Bodenfeuchte" }).click();
  await dialog.locator(".pb-curve").waitFor();
  check("Eine Lücke bleibt eine Lücke", ((await dialog.locator(".pb-curve").getAttribute("d")).match(/M/g) || []).length === 2);
  const box = await dialog.locator(".pb-chartbox svg").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 60);
  check("Tooltip mit Wert und Zeit", /%/.test(await dialog.locator(".pb-tip").textContent()));
  await dialog.getByRole("button", { name: "Als Tabelle zeigen" }).click();
  check("Tabelle, ein Tag je Zeile", (await dialog.locator(".pb-table tbody tr").count()) === 8);
  check("Verlauf ragt nicht hinaus", !(await overflow(frame)), await overflow(frame));
  await tab("1 Jahr").click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type === "recorder/statistics_during_period" && c.period === "day"));
  await dialog.locator(".pb-curve").waitFor();
  check("Ein Jahr aus der Langzeitstatistik", true);
  await page.evaluate(() => { window.__server.noStatistics = true; });
  const before = await page.evaluate(() => window.__server.calls.filter((c) => c.type.startsWith("history/")).length);
  await tab("30 Tage").click();
  await page.waitForFunction((n) => window.__server.calls.filter((c) => c.type.startsWith("history/")).length > n, before);
  check("Ohne Statistik aus den Einzelwerten", true);
  await page.evaluate(() => { window.__server.fail["history/history_during_period"] = "unauthorized"; });
  await tab("24 Std.").click();
  await dialog.locator(".pb-info2").waitFor();
  check("Ohne Berechtigung ein Satz statt eines Fehlers", !(await dialog.textContent()).includes("Interner Text"));

  await tab("Protokoll").click();
  await dialog.getByText(/bestätigt durch 4 Messwerte/).first().waitFor();
  check("Erkanntes Giessen steht mit Prüfung im Protokoll", /Gegossen, erkannt an der Bodenfeuchte \(12\s.*48/.test(await dialog.textContent()));
  await dialog.locator(".pb-ev").first().waitFor();
  const log = await dialog.locator(".pb-log").textContent();
  check("Protokoll in Sätzen", ["erkannt an der Bodenfeuchte (12 % auf 48 %)", "Akku schwach: 11 %", "Keine Messwerte: Bodenfeuchte, Leitfähigkeit"].every((x) => log.replace(/\u00a0/g, " ").includes(x)) && log.includes("Kim") && !/undefined|\{|log_/.test(log), log);
  await dialog.getByRole("radio", { name: "Probleme" }).click();
  check("Filter im Protokoll", (await dialog.locator(".pb-ev:not([data-kind=start]):not([data-kind=end])").count()) === 0 && (await dialog.locator(".pb-ev").count()) === 5);
  await dialog.getByRole("radio", { name: "Pflege" }).click();
  const undo = dialog.getByRole("button", { name: "Zurücknehmen" });
  check("Zurücknehmen nur beim jeweils letzten", (await undo.count()) === 2, String(await undo.count()));
  await undo.first().click();
  await frame.getByRole("dialog").last().getByRole("button", { name: "Zurücknehmen" }).click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type.endsWith("/undo")));
  check("Zurückgenommen", (await calls(page, "undo"))[0].plant_id === id);
  await page.screenshot({ path: `${outDir}detail-${mobile ? "mobile" : "desktop"}.png` });

  await tab("Pflege").click();
  await page.evaluate((key) => { window.__server.plants[key].species.care = { watering: "<b>Mässig</b> giessen", neu: "Anderes" }; window.__server.publish(); }, id);
  await tab("Übersicht").click();
  await tab("Pflege").click();
  check("Pflegetipps bleiben Text", (await dialog.textContent()).includes("<b>Mässig</b> giessen") && (await dialog.locator(".pb-care").count()) === 2);

  await page.evaluate((key) => window.__server.answer({ type: "open_plantbook_panel/remove_plant", plant_id: key }), id);
  await dialog.waitFor({ state: "detached" });
  check("Entfernte Pflanze schliesst ihr Fenster", true);
  // Den Fehler über die verweigerte Berechtigung meldet der Nachbau nicht als Konsolenfehler
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();

  const reader = await open(browser, { mobile, admin: 0 });
  check("Ohne Rechte: \"Gegossen\" ja, Zahnrad und Griff nein", (await reader.frame.locator(".pb-do").count()) === 2 && (await reader.frame.locator('.pb-tile :is([data-key="settings"], .pb-move)').count()) === 0 && await reader.frame.locator('[data-key="order"]').isHidden());
  await reader.frame.getByRole("button", { name: /Monstera.*öffnen/ }).click();
  const seen = reader.frame.getByRole("dialog");
  await seen.waitFor();
  check("Ohne Rechte: im Fenster nur \"Gegossen\"", (await seen.locator('[data-key^="do:"], [data-key="earlier"], [data-key^="task:"]').count()) === 1 && (await seen.locator('[data-key="gear"]').isHidden()));
  await seen.locator('[data-key="do:water"]').click();
  await reader.frame.getByRole("dialog").last().getByRole("button", { name: "Ja, gegossen" }).click();
  await seen.getByText("Gegossen heute").or(seen.getByText("Gegossen gerade eben")).first().waitFor();
  check("Ohne Rechte: Giessen eingetragen", (await calls(reader.page, "done")).length === 1);
  await seen.getByRole("tab", { name: "Protokoll" }).click();
  await seen.locator(".pb-ev").first().waitFor();
  check("Ohne Rechte: Protokoll ohne Namen und ohne Zurücknehmen", !(await seen.textContent()).includes("Kim") && (await seen.getByRole("button", { name: "Zurücknehmen" }).count()) === 0);
  check("Ohne Rechte: kein ändernder Befehl", (await reader.page.evaluate(() => window.__server.calls.map((c) => c.type).filter((x) => x.startsWith("open_plantbook_panel/")))).join() === "open_plantbook_panel/done,open_plantbook_panel/log");
  await reader.ctx.close();
}
await browser.close();
done();
