// Was jedes Fenster braucht: Texte, Stand, Befehle, Fehler. Gleich im Panel und über einer Dashboard-Karte (window.js).
const V = new URL(import.meta.url).search;
const [{ STRINGS }, { toast }, { localContext }] = await Promise.all(["strings", "ui", "metrics"].map((name) => import(`./${name}.js${V}`)));

const FIRST = 1000;
const LONGEST = 15000;

// Hält genau ein Abonnement des Standes, bis close() kommt. Home Assistant abonniert nach einem Verbindungsabbruch nur einmal neu und verschluckt
// einen Fehler dabei: Nach einem Neustart steht die Verbindung aber, bevor diese Integration geladen ist, und das Fenster zeigte bis zum Schliessen alte Werte.
// Darum hier selbst, bei jedem Fehler nach einer längeren Pause. now() wartet die Pause nicht ab.
export function follow(connection, onData, onError = () => {}) {
  let stop = null;
  let asking = false;
  let closed = false;
  let pause = FIRST;
  let timer;
  const now = async () => {
    if (stop || asking || closed) return;
    asking = true;
    clearTimeout(timer);
    try {
      const end = await connection.subscribeMessage((data) => { if (!closed) onData(data); }, { type: "open_plantbook_panel/subscribe" }, { resubscribe: false });
      if (closed) end();
      else stop = end;
      pause = FIRST;
    } catch (err) {
      if (closed) return;
      timer = setTimeout(now, pause);
      pause = Math.min(pause * 2, LONGEST);
      onError(err);
    } finally {
      asking = false;
    }
  };
  // Mit der Verbindung endet auch das Abonnement auf dem Server
  const lost = () => { stop = null; };
  const back = () => { pause = FIRST; now(); };
  connection.addEventListener("disconnected", lost);
  connection.addEventListener("ready", back);
  now();
  return {
    now,
    close: () => {
      closed = true;
      clearTimeout(timer);
      connection.removeEventListener("disconnected", lost);
      connection.removeEventListener("ready", back);
      stop?.();
    },
  };
}

// hass und data sind Funktionen: beide sind bei jeder Änderung neu
export function panelContext({ root, hass, data }) {
  const local = localContext(hass);
  const { t } = local;
  const listeners = new Set();
  const ctx = {
    ...local, root, hass, data,
    call: (type, values = {}) => hass().callWS({ type: `open_plantbook_panel/${type}`, ...values }),
    // Eigene Fehler einer Entität kommen als "home_assistant_error" mit ihrem Schlüssel
    errorText: (err) => {
      const key = `err_${err?.translation_domain === "open_plantbook_panel" ? err.translation_key : err?.code}`;
      return t(key in STRINGS.en ? key : "err_unknown", err?.translation_placeholders || {});
    },
    onData: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    // Die Antwort auf einen Befehl kann vor dem neuen Stand eintreffen: warten, bis er da ist, höchstens zwei Sekunden
    settled: (ready) => new Promise((resolve) => {
      if (ready()) return void resolve();
      const end = () => { clearTimeout(timer); stop(); resolve(); };
      const stop = ctx.onData(() => ready() && end());
      const timer = setTimeout(end, 2000);
    }),
    changed: () => { for (const listener of listeners) listener(); },
    // Knopf während eines Aufrufs sperren (kein doppeltes Speichern), Fehler anzeigen; true bei Erfolg
    busy: async (el, action) => {
      if (el?.disabled) return false;
      if (el) el.disabled = true;
      try {
        await action();
        return true;
      } catch (err) {
        toast(root, ctx.errorText(err), true);
        return false;
      } finally {
        if (el) el.disabled = false;
      }
    },
  };
  return ctx;
}
