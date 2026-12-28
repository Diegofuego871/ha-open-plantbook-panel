// Fenster einer Pflanze: Statistik, Übersicht, Protokoll, Pflege; mit und ohne Administratorrechte
import { calls, check, devices, done, launch, open, overflow, outDir, tooSmall } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const dialog = frame.getByRole("dialog");
  const tab = (name) => dialog.getByRole("tab", { name });
  const id = await page.evaluate(() => window.ID.monstera);
  await frame.getByRole("button", { name: /Monstera.*öffnen/ }).click();
  await dialog.waitFor();
  // Ein Tipp auf die Pflanze zeigt zuerst die Übersicht (Wunsch des Nutzers)
  check("Übersicht steht links und öffnet sich zuerst", (await dialog.getByRole("tab").allTextContents()).join() === "Übersicht,Statistik,Protokoll,Pflege" && (await tab("Übersicht").getAttribute("aria-selected")) === "true" && (await dialog.locator("button.pb-read").count()) === 5);
  await tab("Statistik").click();
  check("Statistik beginnt mit der Bodenfeuchte", (await tab("Statistik").getAttribute("aria-selected")) === "true" && (await dialog.getByRole("radio", { name: "Bodenfeuchte" }).getAttribute("aria-checked")) === "true");
  const reveal = dialog.locator(".pb-reveal");
  await reveal.waitFor({ state: "attached" });
  const wide = () => reveal.evaluate((el) => Number(el.getAttribute("width")));
  const widths = [];
  for (let i = 0; i < 8; i += 1) { widths.push(await wide()); await page.waitForTimeout(60); }
  const full = await dialog.locator(".pb-chartbox").first().evaluate((el) => el.clientWidth);
  check("Die Kurve zeichnet sich von links nach rechts", widths[0] < full * 0.9 && widths.every((x, i) => !i || x >= widths[i - 1]) && widths.at(-1) > widths[0], JSON.stringify([widths, full]));
  await page.waitForTimeout(900);
  check("Am Ende steht sie ganz da", (await wide()) === full);
  check("Oben der jetzige Wert und der Abstand", /14\s*%/.test(await dialog.locator(".pb-now2 .pb-big").textContent()) && /unter der Grenze/.test(await dialog.locator(".pb-now2 .pb-far").textContent()));
  // Die Schätzung mit ihrem Bereich, bei jeder Länge in Worten, die stimmen
  const estimate = async (rate, value = 29) => {
    await page.evaluate(([plant, r, v]) => { window.__server.rates = { [plant]: r }; window.__server.set("sensor.topf_1_feuchte", v); }, [id, rate, value]);
    return (await dialog.locator(".pb-now2 .pb-sub").allTextContents()).slice(1).join(" | ").replace(/\u00a0/g, " ");
  };
  const told = [await estimate(1), await estimate(9, 24), await estimate(0.35), await estimate(0.1), await estimate(0)];
  check("Bereich der Schätzung", told[0] === "Je nach Wetter 6 bis 13 Tage | Gerechnet mit 1 % Verlust pro Tag" && told[1] === "Gerechnet mit 9 % Verlust pro Tag"
    && told[2] === "Gerechnet mit 0,4 % Verlust pro Tag" && told[3] === "Gerechnet mit 0,1 % Verlust pro Tag" && /^Zurzeit keine Schätzung/.test(told[4]), JSON.stringify(told));
  // Ohne das vergrössert Safari am iPhone einzelne Zeilen von sich aus
  check("Schrift bleibt gleich gross", (await dialog.locator(".pb-now2 .pb-sub").first().evaluate((el) => getComputedStyle(el).webkitTextSizeAdjust)) === "100%");
  check("Mit Bereich ragt nichts hinaus", !(await overflow(frame)), await overflow(frame));
  const mean = dialog.locator(".pb-facts span", { hasText: /^Durchschnitt$/ }).first();
  // Auch mit breiterer Schrift: welche installiert ist, weiss niemand
  const lines = () => mean.evaluate((el) => ["", ".08em"].map((space) => { el.style.letterSpacing = space; const n = Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)); el.style.letterSpacing = ""; return n; }));
  check("Kein Wort bricht in den Kennzahlen um", (await lines()).join() === "1,1", (await lines()).join());
  await page.evaluate(() => { window.__server.older = true; });
  const older = await estimate(1);
  check("Nach dem Update, vor dem Neustart: Schätzung ohne Bereich", older === "Gerechnet mit 1 % Verlust pro Tag", older);
  await page.evaluate(() => { window.__server.older = false; });
  await estimate(1.4, 34);
  await dialog.locator(".pb-now2").screenshot({ path: `${outDir}stats-range-${mobile ? "mobile" : "desktop"}.png` });
  await estimate(3.2, 14);
  await dialog.locator(".pb-donut").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const parts = (await dialog.locator(".pb-share b").allTextContents()).map((x) => parseInt(x, 10));
  check("Anteile ergeben 100 und stehen in Worten da", parts.length === 3 && parts.reduce((a, b) => a + b) === 100 && (await dialog.locator(".pb-center").textContent()).startsWith(String(parts[0])), parts.join());
  const column = dialog.locator(".pb-col");
  await dialog.locator(".pb-halves .pb-chartbox").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(1200);
  check("Eine Spanne je Tag", (await column.count()) === 8 && (await column.evaluateAll((all) => all.every((el) => Number(el.getAttribute("height")) >= 4))), String(await column.count()));
  const last = await column.last().boundingBox();
  await page.mouse.move(last.x + 2, last.y + 2);
  check("Spanne mit Tag und Werten", /–.*%/.test(await dialog.locator(".pb-halves .pb-tip:visible").textContent()));
  await page.screenshot({ path: `${outDir}stats-share-${mobile ? "mobile" : "desktop"}.png` });
  check("Statistik ragt nicht hinaus", !(await overflow(frame)), await overflow(frame));
  await tab("30 Tage").click();
  await dialog.locator(".pb-pour.pb-in").first().waitFor({ state: "attached" });
  check("Giessen aus dem Protokoll im Verlauf", (await dialog.locator(".pb-pour").count()) === 1);
  await page.waitForTimeout(1000);
  // Der laufende Abschnitt der Langzeitstatistik darf nicht hinter dem jetzigen Wert liegen
  const ends = await dialog.locator(".pb-chartbox").first().evaluate((el) => { const pen = el.querySelector(".pb-curve").getAttribute("d").split(/[ML]/).at(-1).split(" ").map(Number); const dot = el.querySelector(".pb-end2"); return [pen, [Number(dot.getAttribute("cx")), Number(dot.getAttribute("cy"))]]; });
  check("Der Endpunkt ist der jetzige Wert", Math.abs(ends[0][0] - ends[1][0]) < 1 && Math.abs(ends[0][1] - ends[1][1]) < 1, JSON.stringify(ends));
  await page.screenshot({ path: `${outDir}stats-${mobile ? "mobile" : "desktop"}.png` });
  // Kurze Ausschläge stehen in den Kennzahlen, also muss man sie auch im Verlauf sehen, und nur die des gewählten Zeitraums (Rückmeldung des Nutzers)
  await page.evaluate(() => { window.__server.spikes = [{ back: 5, max: 70 }, { back: 20, min: 2 }, { back: 60, max: 90 }, { back: 150, min: 0 }]; });
  const dayOf = (back) => page.evaluate((n) => new Intl.DateTimeFormat("de", { day: "numeric", month: "short" }).format(new Date(Date.now() - n * 86400000 + 1800000)), back);
  for (const [name, low, high, from, to] of [["7 Tage"], ["30 Tage", 2, 70, 20, 5], ["3 Mon.", 2, 90, 20, 60], ["6 Mon.", 0, 90, 150, 60]]) {
    await tab(name).click();
    if (!from) { await dialog.locator(".pb-curve").waitFor({ state: "attached" }); check("Einzelne Werte brauchen kein Band", (await dialog.locator(".pb-range").count()) === 0); continue; }
    // Am Telefon zählen die Kennzahlen erst hoch, wenn man sie sieht
    await dialog.locator(".pb-range").waitFor({ state: "attached" });
    await dialog.locator(".pb-chartbox").first().evaluate((el) => el.scrollIntoView({ block: "start" }));
    await dialog.locator(".pb-facts").first().scrollIntoViewIfNeeded();
    await dialog.locator(".pb-facts b", { hasText: new RegExp(`^${high}\\s%$`) }).first().waitFor();
    await page.waitForTimeout(1100);
    const { all, marks, fits } = await dialog.locator(".pb-chartbox").first().evaluate((el) => {
      const boxes = [...el.parentElement.querySelectorAll(".pb-facts > div")].map((box) => [...box.children].map((x) => x.textContent.replace(/\u00a0/g, " ")));
      const band = el.querySelector(".pb-range").getBBox();
      const found = [...el.querySelectorAll(".pb-peak.pb-in")].map((x) => Number(x.getAttribute("cy")));
      return { all: boxes, marks: found, fits: Math.abs(band.y - found[1]) < 0.2 && Math.abs(band.y + band.height - found[0]) < 0.2 };
    });
    check(`${name}: tiefster und höchster Wert nur aus diesem Zeitraum, mit Datum`, all[0][0] === `${low} %` && all[2][0] === `${high} %` && all[0][2] === await dayOf(from) && all[2][2] === await dayOf(to) && all[1].length === 2, JSON.stringify([all, await dayOf(from), await dayOf(to)]));
    check(`${name}: beide sind im Verlauf zu sehen`, marks.length === 2 && fits, JSON.stringify([marks, fits]));
    await page.screenshot({ path: `${outDir}stats-spread-${low}-${high}-${mobile ? "mobile" : "desktop"}.png` });
  }
  check("Mit Band ragt nichts hinaus", !(await overflow(frame)), await overflow(frame));
  await page.evaluate(() => { window.__server.spikes = null; });
  await dialog.getByRole("radio", { name: "Helligkeit" }).click();
  await dialog.locator(".pb-curve").waitFor({ state: "attached" });
  await dialog.locator(".pb-col").first().waitFor({ state: "attached" });
  check("Helligkeit ohne Anteil: nachts ist es immer dunkel", (await dialog.locator(".pb-donut").count()) === 0 && (await dialog.locator(".pb-col").count()) > 0);
  await dialog.getByRole("radio", { name: "Giessen" }).click();
  await dialog.getByText("Tage zwischen dem Giessen").waitFor();
  await dialog.locator(".pb-facts").scrollIntoViewIfNeeded();
  await dialog.locator(".pb-facts b", { hasText: /^9\sTage$/ }).waitFor();
  await dialog.locator(".pb-col").first().waitFor({ state: "attached" });
  check("Giessen: ein Mal, seither 9 Tage", (await dialog.locator(".pb-col").count()) === 1);
  // Kommt ein Giessen dazu, zeichnet sich die Grafik neu
  await page.evaluate((key) => { const at = (d) => new Date(Date.now() - d * 86400000).toISOString(); window.__server.logs[key].push(...[30, 24, 17].map((d, i) => ({ id: `w${i}`, at: at(d), kind: "watered", data: { how: "panel" } })), { id: "w9", at: at(2), kind: "watered", data: { how: "panel" } }); window.__server.done[key].watered = at(2); window.__server.publish(); }, id);
  await page.waitForFunction(() => document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelectorAll(".pb-col").length === 5);
  check("Neues Giessen erscheint sofort", (await dialog.locator(".pb-softcol").count()) === 1);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: `${outDir}stats-water-${mobile ? "mobile" : "desktop"}.png` });
  check("Giessen ragt nicht hinaus", !(await overflow(frame)), await overflow(frame));
  check("Statistik: alles gross genug", !(await tooSmall(frame)), await tooSmall(frame));
  await page.evaluate((key) => { window.__server.logs[key] = window.__server.logs[key].filter((e) => !e.id.startsWith("w")); window.__server.done[key].watered = new Date(Date.now() - 9 * 86400000).toISOString(); window.__server.publish(); }, id);

  // Früheres Giessen in den Messwerten suchen und auswählen
  await dialog.locator('[data-key="find"]').click();
  const search = frame.getByRole("dialog").last();
  await search.locator(".pb-line").first().waitFor();
  check("Suche: Funde mit Werten", (await search.locator(".pb-line").count()) === 3 && /von 22\s% auf 51\s%/.test(await search.locator(".pb-line").first().textContent()) && /Durchsucht seit.*Gezählt ab einem Anstieg von 13 Punkten, aus dem Verlauf gelernt/.test(await search.textContent()));
  check("Suche ragt nicht hinaus", !(await overflow(frame)), await overflow(frame));
  await page.screenshot({ path: `${outDir}find-${mobile ? "mobile" : "desktop"}.png` });
  await search.getByRole("switch").nth(1).click();
  await search.getByRole("button", { name: "2 eintragen" }).click();
  await page.waitForFunction(() => document.querySelector("#panel-frame").contentDocument.querySelector("open-plantbook-panel").shadowRoot.querySelectorAll(".pb-col").length === 3);
  const [{ items }] = await calls(page, "add_waterings");
  check("Nur das Ausgewählte wird eingetragen", items.length === 2 && items.map((x) => x.to).join() === "51,38", JSON.stringify(items));
  await dialog.locator('[data-key="find"]').click();
  await search.locator(".pb-line").first().waitFor();
  check("Eingetragenes kommt nicht nochmals", (await search.locator(".pb-line").count()) === 1);
  await search.getByRole("button", { name: "Abbrechen" }).click();
  await tab("Protokoll").click();
  await dialog.locator(".pb-ev").first().waitFor();
  const times = await dialog.locator(".pb-ev time").evaluateAll((all) => all.map((el) => Date.parse(el.dateTime)));
  check("Protokoll nach Zeitpunkt, nicht nach Eintrag", times.length > 3 && times.every((x, i) => !i || x <= times[i - 1]) && /nachträglich in den Messwerten/.test(await dialog.textContent()));
  await page.evaluate((key) => { window.__server.logs[key] = window.__server.logs[key].filter((e) => !e.id.startsWith("h")); window.__server.publish(); }, id);

  await tab("Übersicht").click();
  // Die Aktionen sahen aus wie Filter (Rückmeldung des Nutzers): eigener Block mit Überschrift, und jede Taste sagt, was sie tut
  const acts = dialog.getByRole("group", { name: "Was hast du gemacht?" }).getByRole("button");
  check("Aktionen sagen, was der Tipp tut", (await acts.evaluateAll((all) => all.map((el) => [...el.querySelectorAll("b, small")].map((x) => x.textContent).join(": ")))).join(", ") === "Gegossen: jetzt eintragen, Gedüngt: jetzt eintragen, Nachtragen: Datum wählen", (await acts.allTextContents()).join("|"));
  const spots = await acts.evaluateAll((all, mobileView) => all.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(mobileView ? r.top : r.left), mobileView ? 0 : Math.round(r.width), Math.round(r.height)].join(); }), mobile);
  check("Aktionen gleich hoch, am Telefon nebeneinander, in der schmalen Spalte untereinander", new Set(spots).size === 1, spots.join(" "));
  // Auch mit breiter Schrift und auf schmaleren Telefonen (375, 365, 360 und 320 Pixel): welche in Home Assistant gewählt ist, weiss niemand. Zwischen zwei Wörtern darf es umbrechen
  for (const font of ["", "DejaVu Sans, Verdana, sans-serif"]) for (const width of ["", "343px", "333px", "328px", "288px"]) {
    const broken = await dialog.locator(".pb-acts").evaluate((el, [name, size]) => {
      el.style.cssText = `font-family: ${name}; width: ${size}`;
      const bad = [];
      const range = document.createRange();
      for (const line of el.querySelectorAll("b, small")) for (const word of line.textContent.matchAll(/\S+/g)) {
        range.setStart(line.firstChild, word.index); range.setEnd(line.firstChild, word.index + word[0].length);
        if (range.getClientRects().length > 1) bad.push(word[0]);
      }
      for (const key of el.querySelectorAll(".pb-act")) if (key.scrollWidth > key.clientWidth || key.getBoundingClientRect().right > el.getBoundingClientRect().right) bad.push(`breit: ${key.textContent}`);
      el.style.cssText = "";
      return bad;
    }, [font, width]);
    check(`Kein Wort bricht mitten durch, nichts ragt hinaus (${font || "Schrift des Geräts"}, ${width || "ganze Breite"})`, !broken.length, broken.join(", "));
  }
  check("Fünf Messwerte und zwei Akkus", (await dialog.locator("button.pb-read").count()) === 5 && (await dialog.locator("div.pb-read").count()) === 2);
  check("Woher ein Wert kommt", /Raumklima Temperatur/.test(await dialog.locator('[data-key="read:temperature"]').textContent()));
  check("Aufgabe mit Termin", /Düngen/.test(await dialog.textContent()) && /in 18 Tagen/.test(await dialog.textContent()));
  check("Nichts ragt hinaus", !(await overflow(frame)), await overflow(frame));
  check("Alles gross genug", !(await tooSmall(frame)), await tooSmall(frame));

  await dialog.locator('[data-key="do:feed"]').click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type.endsWith("/done")));
  check("Gedüngt", (await calls(page, "done"))[0].kind === "feed");
  await dialog.locator('[data-key="undo:feed"]').waitFor();
  check("Die Taste wird zu Rückgängig und nennt, was", (await acts.nth(1).locator("b").textContent()) === "Rückgängig" && (await acts.nth(1).locator("small").textContent()) === "Gedüngt");
  await page.screenshot({ path: `${outDir}detail-undo-${mobile ? "mobile" : "desktop"}.png` });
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
  await tab("7 Tage").click();
  await dialog.locator(".pb-curve").waitFor();
  check("Verlauf des angetippten Werts", (await dialog.getByRole("radio", { name: "Temperatur" }).getAttribute("aria-checked")) === "true");
  await dialog.getByRole("radio", { name: "Bodenfeuchte" }).click();
  await dialog.locator(".pb-curve").waitFor();
  check("Eine Lücke bleibt eine Lücke", ((await dialog.locator(".pb-curve").getAttribute("d")).match(/M/g) || []).length === 2);
  const box = await dialog.locator(".pb-chartbox").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 60);
  check("Tooltip mit Wert und Zeit", /%/.test(await dialog.locator(".pb-tip").first().textContent()));
  await dialog.getByRole("button", { name: "Als Tabelle zeigen" }).click();
  check("Tabelle, ein Tag je Zeile", (await dialog.locator(".pb-table tbody tr").count()) === 8);
  check("Verlauf ragt nicht hinaus", !(await overflow(frame)), await overflow(frame));
  for (const [name, days, columns] of [["3 Mon.", 90, [13, 14]], ["6 Mon.", 180, [26, 27]]]) {
    const asked = await page.evaluate(() => window.__server.calls.length);
    await tab(name).click();
    await dialog.getByText("Je Woche").waitFor();
    // Die Säulen entstehen erst, wenn die Breite feststeht: ein Bild nach dem Text
    await dialog.locator(".pb-col").first().waitFor({ state: "attached" });
    const call = await page.evaluate((n) => window.__server.calls.slice(n).find((c) => c.type === "recorder/statistics_during_period"), asked);
    check(`${name}: ein Wert je Stunde`, call.period === "hour" && Math.abs((Date.now() - Date.parse(call.start_time)) / 86400000 - days) < 0.1, JSON.stringify(call));
    check(`${name}: eine Säule je Woche`, columns.includes(await dialog.locator(".pb-col").count()), String(await dialog.locator(".pb-col").count()));
    check(`${name}: nichts ragt hinaus`, !(await overflow(frame)), await overflow(frame));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${outDir}stats-${days}-${mobile ? "mobile" : "desktop"}.png` });
  }
  await tab("1 Jahr").click();
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type === "recorder/statistics_during_period" && c.period === "day"));
  await dialog.locator(".pb-curve").waitFor();
  check("Ein Jahr aus der Langzeitstatistik", true);
  await page.evaluate(() => { window.__server.noStatistics = true; });
  const before = await page.evaluate(() => window.__server.calls.filter((c) => c.type.startsWith("history/")).length);
  await tab("30 Tage").click();
  await page.waitForFunction((n) => window.__server.calls.filter((c) => c.type.startsWith("history/")).length > n, before);
  check("Ohne Statistik aus den Einzelwerten", true);
  // Ein Wert alle paar Sekunden: So viele nimmt der Browser nicht als Argumente einer Funktion an
  await page.evaluate(() => {
    window.__server.history = (entity, start) => {
      const [from, count] = [Date.parse(start) / 1000, 130000];
      const step = (Date.now() / 1000 - from) / count;
      return { [entity]: Array.from({ length: count }, (_, i) => ({ s: String(20 + (i % 40)), lu: from + i * step })) };
    };
  });
  await tab("7 Tage").click();
  const many = await dialog.locator(".pb-curve").waitFor({ timeout: 15000 }).then(() => true, () => false);
  if (many) await dialog.getByRole("button", { name: "Als Tabelle zeigen" }).click();
  check("Sehr viele Einzelwerte: Verlauf und Tabelle", many && (await dialog.locator(".pb-table tbody tr").count()) === 8 && /^20\s%.*59\s%$/.test((await dialog.locator(".pb-table tbody tr").nth(3).locator("td").allTextContents()).slice(1).join(" ")), errors.join("; "));
  await page.evaluate(() => { delete window.__server.history; window.__server.fail["history/history_during_period"] = "unauthorized"; });
  await tab("24 Std.").click();
  await dialog.locator(".pb-info2").waitFor();
  check("Ohne Berechtigung ein Satz statt eines Fehlers", !(await dialog.textContent()).includes("Interner Text"));

  // Wird ein Sensor entfernt, endet sein Problem ohne Wert
  await page.evaluate((key) => { const at = new Date().toISOString(); window.__server.logs[key].push({ id: "x1", at, kind: "end", data: { reason: "moisture_low" } }, { id: "x2", at, kind: "end", data: { reason: "battery" } }); }, id);
  await tab("Protokoll").click();
  await dialog.getByText(/bestätigt durch 4 Messwerte/).first().waitFor();
  check("Erkanntes Giessen steht mit Prüfung im Protokoll", /Gegossen, erkannt an der Bodenfeuchte \(12\s.*48/.test(await dialog.textContent()));
  await dialog.locator(".pb-ev").first().waitFor();
  const log = await dialog.locator(".pb-log").textContent();
  check("Protokoll in Sätzen", ["erkannt an der Bodenfeuchte (12 % auf 48 %)", "Akku schwach: 11 %", "Keine Messwerte: Bodenfeuchte, Leitfähigkeit"].every((x) => log.replace(/\u00a0/g, " ").includes(x)) && log.includes("Kim") && !/undefined|\{|log_/.test(log), log);
  await dialog.getByRole("radio", { name: "Probleme" }).click();
  check("Filter im Protokoll", (await dialog.locator(".pb-ev:not([data-kind=start]):not([data-kind=end])").count()) === 0 && (await dialog.locator(".pb-ev").count()) === 7);
  const ended = (await dialog.locator(".pb-ev[data-kind=end]").allTextContents()).filter((x) => /vorbei/.test(x));
  check("Ende ohne Wert ist ein ganzer Satz", ended.length === 3 && ended.filter((x) => /^Braucht Wasser: vorbei(?!, jetzt)/.test(x.trim())).length === 1, ended.join(" | "));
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
  // Übersetzt, sobald der Server es liefert; das Original bleibt einen Tipp entfernt
  await page.evaluate(() => { window.__server.house.general = { translate: true, entity: "", lang: "de" }; window.__server.translate(); });
  await dialog.getByText("Übersetzt <b>watering</b>").waitFor();
  check("Hinweis auf die KI", (await dialog.textContent()).includes("mit KI übersetzt"));
  await dialog.locator('[data-key="original"]').click();
  check("Original anzeigen", (await dialog.textContent()).includes("<b>Mässig</b> giessen") && !(await dialog.textContent()).includes("Übersetzt <b>"));
  await dialog.locator('[data-key="original"]').click();
  check("Übersetzung anzeigen", (await dialog.textContent()).includes("Übersetzt <b>watering</b>"));
  await page.evaluate(() => { window.__server.house.general.lang = "fr"; window.__server.publish(); });
  await dialog.getByText("<b>Mässig</b> giessen").waitFor();
  check("Fremde Sprache: Original ohne Umschalter", (await dialog.locator('[data-key="original"]').count()) === 0);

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
  await seen.getByRole("tab", { name: "Statistik" }).click();
  await seen.locator(".pb-reveal").waitFor({ state: "attached" });
  await seen.locator('[data-id="water"]').click();
  await seen.locator(".pb-col").first().waitFor();
  check("Ohne Rechte: Statistik zum Giessen, aber weder suchen noch nachtragen", (await seen.locator('[data-key="find"], [data-key="earlier"]').count()) === 0);
  await seen.getByRole("tab", { name: "Übersicht" }).click();
  check("Ohne Rechte: im Fenster nur \"Gegossen\"", (await seen.locator('[data-key^="do:"], [data-key="earlier"], [data-key^="task:"]').count()) === 1 && (await seen.locator('[data-key="gear"]').isHidden()));
  await seen.locator('[data-key="do:water"]').click();
  await seen.getByText("Gegossen heute").or(seen.getByText("Gegossen gerade eben")).first().waitFor();
  check("Ohne Rechte: Giessen eingetragen", (await calls(reader.page, "done")).length === 1);
  await seen.getByRole("tab", { name: "Protokoll" }).click();
  await seen.locator(".pb-ev").first().waitFor();
  check("Ohne Rechte: Protokoll ohne Namen, Zurücknehmen nur beim letzten Giessen", !(await seen.textContent()).includes("Kim") && (await seen.getByRole("button", { name: "Zurücknehmen" }).count()) === 1);
  check("Ohne Rechte: kein ändernder Befehl", (await reader.page.evaluate(() => window.__server.calls.map((c) => c.type).filter((x) => x.startsWith("open_plantbook_panel/") && !x.endsWith("/log")))).join() === "open_plantbook_panel/done");
  await reader.ctx.close();

  // "Gegossen" drückt man oft Stunden später: der Tropfen gehört trotzdem an die Spitze des Anstiegs (Rückmeldung des Nutzers)
  const pour = await open(browser, { mobile });
  const pours = async (log) => pour.page.evaluate(async ([plant, entries]) => {
    const [HOUR, server] = [3600000, window.__server];
    const now = Date.now();
    // Trocknet langsam, springt vor 26 Stunden und fällt wieder. Vor 60 Stunden ein kurzes Zittern um 2 %
    const value = (h) => (h > 26 ? 28 - (168 - h) / 24 + (h === 60 ? 2 : 0) : h === 26 ? 48 : 34 - (26 - h) / 12);
    server.history = (entity) => ({ [entity]: Array.from({ length: 336 }, (_, i) => ({ s: String(Math.round(value(168 - i / 2))), lu: (now - (168 - i / 2) * HOUR) / 1000 })) });
    server.logs[plant] = entries.map((hours, i) => ({ id: `s${i}`, at: new Date(now - hours * HOUR).toISOString(), kind: "watered", data: { how: "panel" }, who: "Kim" }));
    server.publish();
  }, [id, log]);
  const where = async () => {
    const window7 = pour.frame.getByRole("dialog");
    await pour.frame.getByRole("button", { name: /Monstera.*öffnen/ }).click();
    await window7.getByRole("tab", { name: "Statistik" }).click();
    await window7.locator(".pb-pour.pb-in").last().waitFor({ state: "attached" });
    await pour.page.waitForTimeout(1500);
    const found = await window7.locator(".pb-chartbox").first().evaluate((el) => {
      const points = el.querySelector(".pb-curve").getAttribute("d").split(/[ML]/).filter(Boolean).map((x) => x.split(" ").map(Number));
      const [left, right] = [points[0][0], points.at(-1)[0]];
      const hours = (x) => Math.round((1 - (x - left) / (right - left)) * 168);
      return [hours(points.reduce((a, b) => (b[1] < a[1] ? b : a))[0]), [...el.querySelectorAll(".pb-pour line")].map((line) => hours(Number(line.getAttribute("x1"))))];
    });
    await pour.page.screenshot({ path: `${outDir}stats-pour-${mobile ? "mobile" : "desktop"}.png` });
    await window7.getByRole("button", { name: "Schliessen" }).first().click();
    await window7.waitFor({ state: "detached" });
    return JSON.stringify(found);
  };
  await pours([21]);
  const after = await where();
  check("Später eingetragen: der Tropfen steht an der Spitze", after === "[26,[26]]", after);
  await pours([27]);
  const ahead = await where();
  check("Vorher eingetragen: ebenso", ahead === "[26,[26]]", ahead);
  await pours([24, 20]);
  const both = await where();
  check("Zwei Einträge zum selben Anstieg: ein Tropfen", both === "[26,[26]]", both);
  await pours([100, 58, 10]);
  const alone = await where();
  check("Ohne Anstieg in der Nähe bleibt der Tropfen, wo er eingetragen ist", alone === "[26,[100,58,10]]", alone);
  check("Keine Fehler bei den Tropfen", !pour.errors.length, pour.errors.join("; "));
  await pour.ctx.close();

  // Die Grafiken zeichnen sich auch, wenn das Gerät Bewegung reduziert (Entscheid des Nutzers)
  const calm = await open(browser, { mobile, calm: true });
  await calm.frame.getByRole("button", { name: /Monstera.*öffnen/ }).click();
  await calm.frame.getByRole("dialog").getByRole("tab", { name: "Statistik" }).click();
  const curve = calm.frame.getByRole("dialog").locator(".pb-reveal");
  await curve.waitFor({ state: "attached" });
  const drawn = [];
  for (let i = 0; i < 8; i += 1) { drawn.push(await curve.evaluate((el) => Number(el.getAttribute("width")) / el.closest(".pb-chartbox").clientWidth)); await calm.page.waitForTimeout(60); }
  check("Bewegung reduziert: die Kurve zeichnet sich trotzdem", (await calm.page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) && drawn[0] < 0.9 && drawn.at(-1) > drawn[0], JSON.stringify(drawn));
  await calm.ctx.close();
}
await browser.close();
done();
