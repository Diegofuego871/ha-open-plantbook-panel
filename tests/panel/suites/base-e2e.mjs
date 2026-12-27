// Übersicht: Kacheln, Bereiche, Filter, Texte aus fremder Hand, Leer- und Fehlerzustand, Sprache, Rechte
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  // Neustart von Home Assistant: Beim Wiederverbinden ist die Integration noch nicht geladen
  const again = await open(browser, { mobile });
  const abos = () => again.page.evaluate(() => [window.__server.subscribers.size, window.__server.most, window.__server.connection.listening()].join());
  await again.page.evaluate(() => window.__server.connection.restart());
  await again.page.waitForTimeout(1500);
  const hint = await again.frame.locator(".pb-empty").count();
  await again.page.evaluate(() => { window.__server.away = false; window.__server.plants[window.ID.fig].name = "Feige neu"; });
  const back = await again.frame.locator(".pb-tile", { hasText: "Feige neu" }).waitFor({ timeout: 6000 }).then(() => true, () => false);
  check("Nach einem Neustart: Hinweis, dann von selbst der neue Stand, mit einem Abonnement", hint === 1 && back && (await abos()) === "1,1,2", `${hint} ${back} ${await abos()}`);
  await again.page.evaluate(() => document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").remove());
  check("Panel weg: kein Abonnement und kein Zuhörer mehr", (await abos()) === "0,1,0", await abos());
  await again.ctx.close();

  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const tile = (name) => frame.locator(".pb-tile", { hasText: name });
  check("Titel und fünf Kacheln", (await frame.locator(".pb-title").textContent()) === "Pflanzen" && (await frame.locator(".pb-tile").count()) === 5);
  check("Bereiche in der Reihenfolge von Home Assistant, ohne Bereich zuletzt", (await frame.locator(".pb-frame h2").allTextContents()).join("|") === "Wohnzimmer|Balkon <u>oben</u>|Ohne Bereich", (await frame.locator(".pb-frame h2").allTextContents()).join("|"));
  check("Kopf: hinzufügen, ordnen, ganz rechts die Einstellungen", (await frame.locator(".pb-headacts button:visible").evaluateAll((all) => all.map((el) => el.dataset.key))).join() === "add,order,hub");
  const fonts = await page.evaluate(() => [...document.querySelector("#panel-frame").contentDocument.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule) => rule instanceof CSSFontFaceRule || rule.constructor.name === "CSSFontFaceRule").map((rule) => rule.cssText).join());
  check("Schrift von Home Assistant gilt auch im Rahmen", /Nachbau/.test(fonts) && /127\.0\.0\.1:\d+\/local\/nachbau\.woff2/.test(fonts), fonts);
  check("Namen bleiben Text", (await frame.locator(".pb-tile h3 *, .pb-tile .pb-sub *, h2 *").count()) === 0 && (await tile("Monstera <b>EG</b>").count()) === 1);
  const monstera = tile("Monstera");
  check("Urteil, grosser Wert und Soll", /Braucht Wasser/.test(await monstera.locator(".pb-state").textContent()) && /^14%$/.test((await monstera.locator(".pb-big").textContent()).replace(/\s/g, "")) && /20–60/.test(await monstera.locator(".pb-info").textContent()));
  check("Der schwächste Akku zählt", /71/.test(await monstera.locator(".pb-batt").textContent()) && /9/.test(await tile("Geigenfeige").locator(".pb-batt.pb-weak").textContent()));
  check("Ausgefallener Sensor ist weder gut noch trocken", /Sensor meldet nichts/.test(await tile("Olivenbaum").locator(".pb-state").textContent()) && (await tile("Olivenbaum").getAttribute("class")).includes("pb-s-lost") && (await tile("Olivenbaum").locator(".pb-do").count()) === 0);
  check("Pflanze ohne Sensor zeigt die Tage", /Heute/.test(await tile("Efeutute").locator(".pb-big").textContent()) && /Giessen fällig/.test(await tile("Efeutute").textContent()));
  check("Weitere Werte aus Home Assistant", /Ein/.test(await tile("Geigenfeige").locator(".pb-facts2").textContent()));

  await frame.getByRole("radio", { name: /Brauchen dich/ }).click();
  check("Filter: brauchen dich", (await frame.locator(".pb-tile").count()) === 2);
  await frame.getByRole("radio", { name: /Ohne Messwerte/ }).click();
  check("Filter: ohne Messwerte", (await frame.locator(".pb-tile").count()) === 1);
  await page.evaluate(() => { for (const w of ["feuchte", "leitwert", "licht"]) window.__server.set(`sensor.topf_3_${w}`, 40); });
  check("Ist der Filter leer, steht wieder alles da", (await frame.locator(".pb-tile").count()) === 5);

  const ask = frame.getByRole("dialog");
  await monstera.locator(".pb-do").click();
  check("Rückfrage nennt Pflanze und Messwert", /Monstera <b>EG<\/b>.*kein Giessen erkannt.*14/s.test(await ask.textContent()));
  await ask.getByRole("button", { name: "Abbrechen" }).click();
  await ask.waitFor({ state: "detached" });
  await page.waitForTimeout(100);
  check("Abgebrochen: nichts eingetragen", (await calls(page, "done")).length === 0);
  await monstera.locator(".pb-do").click();
  await ask.getByRole("button", { name: "Ja, gegossen" }).click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type.endsWith("/done")));
  const [call] = await calls(page, "done");
  check("Gegossen direkt auf der Kachel", call?.kind === "water" && call.plant_id === (await page.evaluate(() => window.ID.monstera)));
  await tile("Efeutute").locator(".pb-do").click();
  check("Rückfrage auch ohne Sensor", /beginnt neu/.test(await ask.textContent()));
  await ask.getByRole("button", { name: "Ja, gegossen" }).click();
  await page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/done")).length === 2);
  check("Fällige Aufgabe trägt ihre Kennung", (await calls(page, "done"))[1].task_id === "2".repeat(32));

  // Hat der Sensor das Giessen gerade selbst erkannt, braucht es keine Rückfrage
  await page.evaluate(() => { window.__server.soaked = { [window.ID.monstera]: new Date(Date.now() - 3600000).toISOString() }; window.__server.publish(); });
  await monstera.locator(".pb-do").click();
  await page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/done")).length === 3);
  check("Erkanntes Giessen: ohne Rückfrage", (await ask.count()) === 0);

  // Kompakte Kachel: wie weit noch bis zum Giessen
  await page.evaluate(() => { window.__server.plants[window.ID.monstera].own.show = { ...window.__server.house.defaults.show, layout: "compact" }; window.__server.publish(); });
  const far = async (value) => { await page.evaluate((v) => window.__server.set("sensor.topf_1_feuchte", v), value); return [(await monstera.locator(".pb-far").textContent()).replace(/\u00a0/g, " "), await monstera.locator(".pb-lead2").getAttribute("class")]; };
  const [dry, near, fine, wet] = [await far(14), await far(23), await far(28), await far(65)];
  check("Abstand in Worten", dry[0] === "6 % unter der Grenze" && near[0] === "noch 3 % · Giessen in etwa 1 Tag" && fine[0] === "noch 8 % · Giessen in etwa 3 Tagen" && wet[0] === "5 % über der Grenze", JSON.stringify([dry, near, fine, wet]));
  check("Knapp ist gelb, darunter orange", /pb-dry/.test(dry[1]) && /pb-near/.test(near[1]) && /pb-fine/.test(fine[1]));
  check("Balken mit beiden Grenzen", /^20.%60.%$/.test(await monstera.locator(".pb-ends").textContent()) && await monstera.locator(".pb-lead2 .pb-bar").isVisible());
  const rate = (value) => page.evaluate((v) => { window.__server.rates = { [window.ID.monstera]: v }; }, value);
  await rate(0.1);
  const slow = await far(28);
  await rate(0);
  const unknown = await far(29);
  await rate(9);
  const fast = await far(24);
  check("Schätzung: lang, unbekannt, kurz", slow[0] === "noch 8 % · Giessen in über 30 Tagen" && unknown[0] === "noch 9 % bis zum Giessen" && fast[0] === "noch 4 % · Giessen in unter 1 Tag", JSON.stringify([slow, unknown, fast]));
  await far(23);
  await page.screenshot({ path: `${outDir}base-compact-${mobile ? "mobile" : "desktop"}.png` });

  check("Nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  check("Alles gross genug für den Finger", !(await tooSmall(frame)), await tooSmall(frame));
  await page.screenshot({ path: `${outDir}base-${mobile ? "mobile" : "desktop"}.png` });
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();

  // Menüknopf nur schmal, Meldung an Home Assistant
  const narrow = await open(browser, { mobile, lang: "en", theme: "dark" });
  check("Englisch", (await narrow.frame.locator(".pb-title").textContent()) === "Plants" && /Needs water/.test(await narrow.frame.locator(".pb-tile").first().textContent()));
  const accent = () => narrow.frame.locator("open-plantbook-panel").evaluate((el) => { const probe = document.createElement("i"); probe.style.color = "var(--pb-accent)"; el.shadowRoot.append(probe); const { color } = getComputedStyle(probe); probe.remove(); return color; });
  check("Dunkles Design: heller Akzent", (await accent()) === "rgb(45, 212, 191)", await accent());
  const menu = narrow.frame.getByRole("button", { name: "Open menu" });
  check("Menüknopf", (await menu.count()) === (mobile ? 1 : 0));
  if (mobile) { await menu.click(); check("Menü geöffnet", (await narrow.page.evaluate(() => window.__menu)) === 1); }
  await narrow.page.evaluate(() => { window.__server.language = "de"; window.__server.changed(); });
  await narrow.frame.locator(".pb-title", { hasText: "Pflanzen" }).waitFor();
  check("Sprachwechsel ohne Neuladen", /Braucht Wasser/.test(await narrow.frame.locator(".pb-tile").first().textContent()));
  await narrow.ctx.close();

  const empty = await open(browser, { mobile, data: "empty" });
  check("Leer: Erklärung und Knopf", (await empty.frame.locator(".pb-empty button").count()) === 1);
  await empty.frame.locator(".pb-empty button").click();
  await empty.frame.getByRole("dialog").waitFor();
  check("Der Knopf öffnet den Ablauf", true);
  await empty.ctx.close();
  const reader = await open(browser, { mobile, data: "empty", admin: 0 });
  check("Leer ohne Rechte: kein Knopf", (await reader.frame.locator(".pb-empty button").count()) === 0 && (await reader.frame.locator('[data-key="add"]').isHidden()));
  await reader.ctx.close();

  const broken = await open(browser, { mobile, data: "error" });
  const text = await broken.frame.locator(".pb-empty").textContent();
  check("Fehler: eigener Text, nie der innere", !text.includes("Interner Text") && (await broken.frame.locator(".pb-empty button").count()) === 1);
  await broken.page.evaluate(() => { window.__server.case = "plants"; });
  await broken.frame.locator(".pb-empty button").click();
  await broken.frame.locator(".pb-tile").first().waitFor();
  check("Nochmals versuchen hilft", true);
  await broken.ctx.close();

  // Easter Egg: läuft auch bei "Bewegung reduzieren" ganz (Wunsch des Nutzers) und für jeden Benutzer
  const fun = await open(browser, { mobile, calm: true, admin: 0 });
  const logo = fun.frame.locator(".pb-logo");
  const egg = fun.frame.locator("dialog.pb-egg");
  const taps = async (count) => { for (let i = 0; i < count; i += 1) await logo.click({ force: true }); };
  const shows = () => egg.waitFor({ timeout: 3000 }).then(() => true, () => false);
  const gone = (timeout = 3000) => egg.waitFor({ state: "detached", timeout }).then(() => true, () => false);
  await taps(2);
  await fun.page.waitForTimeout(1400);
  await taps(2);
  await fun.page.waitForTimeout(300);
  check("Easter Egg: zweimal, Pause, zweimal tippen löst nichts aus", (await egg.count()) === 0);
  await fun.page.waitForTimeout(1200);
  await taps(3);
  const started = Date.now();
  check("Easter Egg: dreimal tippen startet es, mit Name und Version", (await shows()) && (await egg.getAttribute("aria-label")) === "Open Plantbook Panel, Version 9.8.7", await egg.getAttribute("aria-label", { timeout: 500 }).catch(() => "fehlt"));
  // Anteil gezeichneter Bildpunkte in der unteren Hälfte: vorher leer, danach Wasser
  const filled = () => egg.locator("canvas").evaluate((c) => { const { data } = c.getContext("2d").getImageData(0, c.height * 0.6, c.width, c.height * 0.4); let n = 0; for (let i = 3; i < data.length; i += 400) n += data[i] > 40; return n / (data.length / 400); });
  const early = await filled();
  await fun.page.waitForTimeout(Math.max(0, 5900 - (Date.now() - started)));
  const late = await filled();
  await fun.page.screenshot({ path: `${outDir}easteregg-${mobile ? "phone" : "desktop"}.png` });
  check("Easter Egg: das Wasser steigt, trotz reduzierter Bewegung", early < 0.3 && late > 0.95, `${early} ${late}`);
  check("Easter Egg: es endet von selbst", (await gone(9000)) && Date.now() - started > 9000, `${Date.now() - started}`);
  await taps(3);
  await shows();
  await fun.page.waitForTimeout(1000);
  await egg.click();
  check("Easter Egg: Antippen schliesst es", await gone(1500));
  await taps(3);
  await shows();
  await fun.page.waitForTimeout(1000);
  await fun.page.keyboard.press("Escape");
  check("Easter Egg: Escape schliesst es, das Panel bleibt bedienbar", (await gone(1500)) && (await fun.frame.locator(".pb-tile").first().isVisible()));
  check("Easter Egg: keine Fehler", !fun.errors.length, fun.errors.join(" | "));
  await fun.ctx.close();

  const sorting = await open(browser, { mobile });
  await sorting.frame.locator("[data-key=order]").click();
  for (let i = 0; i < 3; i += 1) await sorting.frame.locator(".pb-logo").click({ force: true });
  await sorting.page.waitForTimeout(400);
  check("Easter Egg: nicht während des Ordnens", (await sorting.frame.locator("dialog.pb-egg").count()) === 0);
  await sorting.frame.locator("[data-key=ready]").click();
  for (let i = 0; i < 3; i += 1) await sorting.frame.locator(".pb-logo").click({ force: true });
  await sorting.frame.locator("dialog.pb-egg").waitFor({ timeout: 3000 }).catch(() => {});
  const running = await sorting.frame.locator("dialog.pb-egg").count();
  await sorting.page.evaluate(() => { const panel = document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel"); window.__root = panel.shadowRoot; panel.remove(); });
  check("Easter Egg: Panel weg, Animation weg", running === 1 && (await sorting.page.evaluate(() => !window.__root.querySelector(".pb-egg"))));
  await sorting.ctx.close();
}
await browser.close();
done();
