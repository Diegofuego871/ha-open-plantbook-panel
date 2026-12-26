// Das Fenster einer Pflanze über einem Dashboard, geöffnet von einer Karte. Dasselbe wie im Panel, für jeden Benutzer; das Zahnrad darin sehen nur
// Administratoren, und der Server prüft jeden Befehl selbst.
// Es hängt am Dokument statt an der Karte: sonst schlösse es sich, wenn Home Assistant die Karte neu zeichnet, und jeder Tipp darin träfe auch die Karte.
const V = new URL(import.meta.url).search;
const { startTo } = await import(`./frame.js${V}`);
const { styles: { STYLES }, context: { panelContext }, detail: { openDetail } } = await startTo("detail", V);

export async function openWindow(hass, plantId) {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `${STYLES}\n:host { display: contents; }`;
  root.append(style);
  host.style.colorScheme = hass().themes?.darkMode ? "dark" : "light";
  document.body.append(host);

  let data;
  let stop;
  let gone = false;
  const end = () => {
    if (gone) return;
    gone = true;
    window.removeEventListener("popstate", end);
    window.removeEventListener("location-changed", end);
    stop?.();
    host.remove();
  };
  const ctx = panelContext({ root, hass, data: () => data });
  let dialog;
  await ctx.busy(null, async () => {
    // Der erste Stand kommt gleich nach dem Abonnieren
    await new Promise((ok, fail) => {
      hass().connection.subscribeMessage((next) => { data = next; ok(); ctx.changed(); }, { type: "open_plantbook_panel/subscribe" }).then((unsubscribe) => { stop = unsubscribe; if (gone) stop(); }, fail);
    });
    dialog = await openDetail(ctx, plantId, { onClose: end });
  });
  if (!dialog) return void setTimeout(end, 8000); // so lange steht der Hinweis auf den Fehler
  // Zurück oder eine andere Seite: das Fenster gehört zu diesem Dashboard
  window.addEventListener("popstate", end);
  window.addEventListener("location-changed", end);
}
