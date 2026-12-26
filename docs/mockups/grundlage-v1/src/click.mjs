// Klickt alle Abläufe auf Desktop und Telefon durch und sammelt Fehler: node src/click.mjs
import { fileURLToPath } from "node:url";
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
import { createRequire } from "node:module"; const { chromium } = createRequire(import.meta.url)("playwright");
const b = await chromium.launch(); let bad = 0; const F = `file://${here("../mockup.html")}`;
const ok = (c, m) => { console.log(c ? "ok  " : "FEHLT", m); if (!c) bad++; };
await Promise.all([[1280, 900, false], [390, 844, true]].map(async ([width, height, phone]) => {
  const p = await b.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone, locale: "de-CH" }); p.setDefaultTimeout(4000); const w = `${width}: `;
  p.on("pageerror", (e) => { console.log(w, e.message); bad++; }); await p.goto(F); await p.locator("pb-mock").waitFor();
  const k = (s) => p.locator(`[data-key="${s}"]`).last(); const btn = (n) => p.getByRole("button", { name: n, exact: true }).last();
  // Hinzufügen von Anfang bis Ende
  await k("add").click(); await k("species").click(); await p.getByRole("searchbox").last().fill("calathea"); await p.locator(".pb-cards button", { hasText: "Korbmarante" }).last().click(); await k("take").click();
  await k("next").click(); await k("device:soil").click(); await p.locator('[data-id="topf4"]').click(); await k("device:room").click(); await p.locator('[data-id="klima3"]').click();
  await k("sensor:temperature").click(); await p.locator('[data-id="klima1.temperature"]').click(); ok(await p.getByText("Raumklima Wohnzimmer · Wohnzimmer").count() > 0, w + "Temperatur einzeln von anderem Gerät");
  await k("battery").click(); await p.locator('dialog >> [data-id="melder.battery"]').click(); await btn("Übernehmen").click();
  await k("next").click(); await k("next").click(); await k("own:rules").click(); await k("finish").click(); await p.waitForTimeout(200); ok(await p.getByText("Alle 10").count() === 1, w + "Pflanze hinzugefügt");
  // Einstellungen
  await p.getByRole("button", { name: "Einstellungen: Monstera" }).click(); await k("show:humidity").click(); await btn("Kompakt").count(); await p.getByRole("radio", { name: "Kompakt" }).click(); await k("extra").click(); await p.getByRole("button", { name: /Pflanzenlampe/ }).click(); await btn("Fertig").click(); ok(await p.locator("dialog").getByText("Pflanzenlampe").count() > 0, w + "Zusatzwert");
  await k("picture").click(); await p.getByRole("tab", { name: "Eigenes Foto" }).click(); await p.locator('input[type=file]').first().setInputFiles(here("../detail-telefon.jpg")); await p.locator(".pb-crop").waitFor(); await btn("Übernehmen").click();
  for (const x of ["Sensoren", "Mitteilungen", "Erinnerungen"]) await p.getByRole("tab", { name: x }).click();
  await k("own:repeat").click(); await k("task:repot").click(); await p.getByRole("tab", { name: "Mitteilungen" }).click(); await k("own:recipients").click(); await k("newgroup").click(); await p.getByLabel("Name", { exact: true }).last().fill("Test"); await p.locator('dialog >> [data-id="notify.mobile_app_iphone_sam"]').last().click(); await btn("Speichern").click(); ok(await p.getByText("Test", { exact: true }).count() > 0, w + "Gruppe aus Auswahl angelegt");
  await p.locator('[data-id="notify.group_all_mobile"]').click(); ok(await p.getByText("aber keine Knöpfe").count() === 1, w + "Hinweis Notify-Gruppe"); await k("reset:recipients").click(); await k("save").click(); await p.waitForTimeout(200); ok(await p.locator(".pb-t-compact").count() === 1, w + "Karte kompakt gespeichert");
  await p.getByRole("button", { name: "Gegossen" }).first().click(); ok(await p.getByText("Mitteilung auf den Telefonen entfernt").count() === 1, w + "Gegossen");
  await p.getByRole("button", { name: "Orchidee öffnen" }).click(); for (const x of ["Verlauf", "Protokoll", "Pflege"]) await p.getByRole("tab", { name: x }).click(); await btn("Schliessen").click();
  await k("hub").click(); for (const x of ["Standardwerte", "Zeiten", "Empfänger"]) await p.getByRole("tab", { name: x }).click(); await btn("Fertig").click();
  await btn("Mockup: Varianten").click(); for (const x of ["B Grosses Foto", "B Tabelle", "Kontingent aufgebraucht", "Dunkel"]) await p.getByRole("radio", { name: x }).click(); await btn("Fertig").click();
  await k("add").click(); await k("species").click(); await p.getByRole("searchbox").last().fill("mon"); ok(await p.getByText("Tageskontingent").count() === 1, w + "429 sichtbar"); await p.keyboard.press("Escape"); await p.keyboard.press("Escape");
  await btn("Mockup: Varianten").click(); await btn("Leerer Anfang").click(); ok(await p.getByText("Noch keine Pflanze").count() === 1, w + "Leerer Anfang"); await p.close();
}).map((x) => x.catch((e) => { bad++; console.log("ABBRUCH", e.message.slice(0, 500), e.stack.match(/click.mjs:\d+:\d+/)?.[0]); })));
await b.close(); console.log(bad ? `${bad} Fehler` : "alles gut");
process.exit(bad ? 1 : 0);
