// [Name des Bildes, Ansicht, was vorher geklickt wird]
const click = (...list) => async (page) => { for (const one of list) await page.locator(one).first().click(); };
export const SHOTS = [
  ["a", "a"],
  ["a-offen", "a", click('[data-task="feed"] .open')],
  ["a-pflanzen", "a", click('[data-task="feed"] .open', '[data-key="plants"]')],
  ["b", "b"],
  ["b-neu", "b", async (page) => { await click('[data-key="new"]', '[data-plant="farn"]')(page); await page.locator("dialog").last().locator(".pb-db").evaluate((el) => { el.scrollTop = 0; }); }],
  ["b-neu-pflanzen", "b", click('[data-key="new"]', '[data-plant="farn"]')],
  ["c", "c"],
];
