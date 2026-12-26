// [Name des Bildes, Ansicht, was vorher geklickt wird]
const click = (selector) => (page) => page.locator(selector).first().click();
export const SHOTS = [
  ["kachel-a", "tile-a"],
  ["kachel-b", "tile-b"],
  ["zeiten-a", "times-a"],
  ["zeiten-a-person", "times-a", click('[data-person="anna"]')],
  ["zeiten-b", "times-b"],
  ["pflanze-a", "plant-a"],
  ["pflanze-a-offen", "plant-a", click('[data-key="more:moisture"]')],
  ["pflanze-b", "plant-b"],
  ["allgemein-a", "general-a"],
  ["allgemein-b", "general-b"],
  ["pflege", "care"],
];
