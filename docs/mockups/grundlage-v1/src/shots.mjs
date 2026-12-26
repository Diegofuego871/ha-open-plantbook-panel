// Name, Varianten in der Adresse, Handlung auf der Seite
const run = (fn, arg) => (page) => page.evaluate(fn, arg);
const plant = (tab, id = "p1") => run(([a, b]) => { mock.open.plant(a, b); }, [id, tab]);
export const SHOTS = [
  ["uebersicht-a", ""], ["uebersicht-b", "tile=b"], ["uebersicht-c", "tile=c"],
  ["hinzufuegen-a1", "", async (page) => { await page.evaluate(() => { mock.open.add(); }); }],
  ["hinzufuegen-a2-suche", "", run(() => { mock.open.add(); mock.openSpecies({ onPick() {} }).find("mon"); })],
  ["hinzufuegen-a3-sensoren", "", async (page) => {
    await page.evaluate(() => { mock.open.add(); });
    await page.locator('[data-key="species"]').click(); await page.getByRole("button", { name: /Fensterblatt Monstera deliciosa$/ }).first().click(); await page.locator('[data-key="take"]').click();
    await page.locator('[data-key="next"]').click(); await page.locator('[data-key="device:soil"]').click(); await page.locator('[data-id="topf1"]').click();
    await page.locator('[data-key="device:room"]').click(); await page.locator('[data-id="klima1"]').click();
  }],
  ["hinzufuegen-b", "add=b", run(() => { mock.open.add(); })],
  ["pflanze-anzeige-a", "", plant("look")], ["pflanze-anzeige-b", "preview=b", plant("look")],
  ["pflanze-sensoren-a", "", plant("sensors")], ["pflanze-sensoren-b", "sensors=b", plant("sensors")],
  ["pflanze-sensorwahl", "", run(() => { mock.open.plant("p1", "sensors"); mock.openSensor(structuredClone(mock.state.plants[0]), "temperature", () => {}); })],
  ["pflanze-mitteilungen-a", "", async (page) => { await plant("push")(page); await page.locator('[data-key="own:rules"]').click(); }], ["pflanze-mitteilungen-b", "origin=b", plant("push")],
  ["pflanze-erinnerungen", "", plant("remind", "p3")],
  ["empfaenger-a", "", run(() => { mock.open.hub("people"); })], ["empfaenger-b", "groups=b", run(() => { mock.open.hub("people"); })],
  ["zeiten", "", run(() => { mock.open.hub("times"); })],
  ["detail", "", run(() => { mock.open.detail("p1"); })], ["verlauf", "", run(() => { mock.open.detail("p1", "chart"); })],
  ["dashboard-karte", "", run(() => { mock.state.view = "board"; mock.app.draw(); })],
];
