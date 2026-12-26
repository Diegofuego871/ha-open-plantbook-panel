// Kacheln innerhalb eines Bereichs ordnen: mit Finger oder Maus und mit den Pfeiltasten
import { calls, check, devices, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const mobile of devices) {
  const { ctx, page, frame, errors } = await open(browser, { mobile });
  const names = () => frame.locator(".pb-frame").first().locator("h3").allTextContents();
  await frame.locator('[data-key="order"]').click();
  check("Nur Griffe, keine Zahnräder", (await frame.locator(".pb-move").first().isVisible()) && (await frame.locator('[data-key="settings"]').first().isHidden()));
  const grip = frame.locator(".pb-move").first();
  await grip.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => window.__server.calls.some((c) => c.type.endsWith("/save_order")));
  check("Pfeiltaste", (await names())[1].startsWith("Monstera"), (await names()).join());

  await page.waitForTimeout(350); // bis die Kacheln an ihrem Platz sind
  const [from, to] = [await frame.locator(".pb-move").first().boundingBox(), await frame.locator(".pb-tile").nth(1).boundingBox()];
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 3 });
  // Ein Stand des Servers während des Ziehens reisst die Kachel nicht aus der Hand
  await page.evaluate(() => window.__server.set("sensor.topf_1_feuchte", 15));
  if (mobile) await page.mouse.move(from.x + 20, to.y + to.height * 0.8, { steps: 12 });
  else await page.mouse.move(to.x + to.width, from.y + 20, { steps: 12 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForFunction(() => window.__server.calls.filter((c) => c.type.endsWith("/save_order")).length === 2);
  check("Gezogen", (await names())[0].startsWith("Monstera"), (await names()).join());
  await frame.getByText("15", { exact: false }).first().waitFor();
  check("Danach gilt der neue Stand", true);

  await page.evaluate(() => { window.__server.fail.save_order = "unknown_plant"; });
  await frame.locator(".pb-move").first().focus();
  await page.keyboard.press("ArrowRight");
  await frame.locator(".pb-toast").waitFor();
  check("Abgelehnt: die alte Reihenfolge kommt zurück", (await names())[0].startsWith("Monstera"));
  await frame.locator('[data-key="ready"]').click();
  check("Fertig", await frame.locator(".pb-move").first().isHidden());
  check("Reihenfolge des ganzen Bereichs gesendet", (await calls(page, "save_order"))[0].plant_ids.length === 3);
  check("Keine Fehler", !errors.length, errors.join("; "));
  await ctx.close();
}
await browser.close();
done();
