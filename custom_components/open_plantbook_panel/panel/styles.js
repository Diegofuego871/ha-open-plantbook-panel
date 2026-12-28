// Stile des Panels. Präfix der Klassen und Variablen: pb.
export const STYLES = `
:host {
  --pb-card: var(--card-background-color, #fff);
  --pb-text: var(--primary-text-color, #1f2328);
  --pb-muted: var(--secondary-text-color, #5d6572);
  --pb-line: var(--divider-color, rgba(15, 23, 42, .1));
  --pb-accent: light-dark(#0f766e, #2dd4bf);
  --pb-on-accent: light-dark(#fff, #06251f);
  --pb-red: light-dark(#c62828, #ff8a80);
  /* Auf sehr breiten Bildschirmen höchstens 1680 px breit und mittig, wie Alarmageddon */
  --pb-px: max(20px, calc((100vw - 1680px) / 2));
  --pb-soft: color-mix(in srgb, var(--pb-text) 7%, var(--pb-card));
  /* Runde Knöpfe: überall 44 px und dieser Abstand, Vorbild ist der Kopf des Protokolls (Wunsch des Nutzers) */
  --pb-gap: 28px;
  display: flex; flex-direction: column; box-sizing: border-box; color: var(--pb-text); font-size: 14px; line-height: 1.4;
  font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif); -webkit-font-smoothing: antialiased;
  /* Sonst vergrössert Safari am iPhone einzelne Zeilen von sich aus, je nach Augenblick 13 oder 16 px (Rückmeldung des Nutzers) */
  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
  /* handle_safe_area: Home Assistant schreibt die Abstände in dieses Dokument, das Panel hält sie selbst frei */
  padding: var(--safe-area-inset-top, 0px) var(--safe-area-inset-right, 0px) 0 var(--safe-area-inset-left, 0px);
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input, select { font: inherit; color: inherit; }
button { cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:disabled { opacity: .5; cursor: default; }
h1, h2, h3, p { margin: 0; }
svg { display: block; }
b { font-weight: 600; }
:is(button, a, input, select):focus-visible { outline: 2px solid var(--pb-accent); outline-offset: 2px; }
.pb-i { flex: none; display: block; }
.pb-sub { color: var(--pb-muted); font-size: 13px; }
.pb-tx { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pb-tx > b, .pb-tx > .pb-sub { display: block; }
.pb-head { flex: none; display: flex; align-items: center; gap: 8px; min-height: 64px; padding: 0 var(--pb-px); }
.pb-head h1 { flex: 1; font-size: 22px; font-weight: 600; white-space: nowrap; }
/* Tippfläche 44 px */
.pb-logo { flex: none; display: flex; margin: -4px; padding: 4px; user-select: none; -webkit-user-select: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
.pb-headacts { display: flex; gap: var(--pb-gap); }
.pb-menu { margin-left: -8px; background: none !important; }
.pb-content { flex: 1; min-height: 0; overflow: auto; padding: 4px var(--pb-px) calc(24px + var(--safe-area-inset-bottom, 0px)); }
.pb-ib { flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; background: var(--pb-soft); color: var(--pb-muted); transition: transform .12s; }
.pb-ib:active, .pb-btn:active, .pb-chip:active { transform: scale(.96); }
.pb-ib.pb-danger { color: var(--pb-red); }
.pb-btn { min-height: 44px; padding: 0 18px; border: 1px solid var(--pb-line); border-radius: 22px; background: var(--pb-card); color: var(--pb-text); display: inline-flex; align-items: center; justify-content: center; gap: 8px; font-weight: 500; text-decoration: none; transition: transform .12s; }
.pb-btn.pb-primary { background: var(--pb-accent); border-color: transparent; color: var(--pb-on-accent); }
.pb-btn.pb-danger { background: var(--pb-red); border-color: transparent; color: light-dark(#fff, #2b0705); }
/* Gleich breit für "Speichern" und "Gespeichert": beim Drücken springt nichts */
.pb-save { min-width: 156px; transition: transform .12s, background .2s, color .2s; }
.pb-btn.pb-done { background: #15803d; color: #fff; opacity: 1; }
.pb-done .pb-i { animation: pb-tick .45s cubic-bezier(.2, .9, .3, 1) both; }
@keyframes pb-tick { from { clip-path: inset(0 100% 0 0); transform: scale(1.7); } to { clip-path: inset(0 0 0 0); transform: none; } }
.pb-empty { max-width: 460px; margin: 10vh auto; padding: 0 12px; text-align: center; }
.pb-empty h2 { margin-bottom: 8px; font-size: 20px; }
.pb-empty p { margin-bottom: 18px; color: var(--pb-muted); line-height: 1.5; }
/* Kacheln */
.pb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(330px, 100%), 1fr)); gap: 18px; }
.pb-tile { --c: #0d9488; --ct: color-mix(in srgb, var(--c) 72%, var(--pb-text)); min-width: 0; padding: 16px; display: flex; flex-direction: column; gap: 14px; border: 1px solid var(--pb-line); border-radius: 22px; background: var(--pb-card); overflow-wrap: anywhere; }
.pb-tile { position: relative; }
.pb-open { position: absolute; inset: 0; padding: 0; border: 0; border-radius: 21px; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background .12s; }
.pb-open:active { background: color-mix(in srgb, var(--pb-text) 6%, transparent); }
.pb-open:disabled { opacity: 1; }
.pb-ordering .pb-open { display: none; }
.pb-tile > .pb-btn { position: relative; }
.pb-tile > .pb-ringrow { pointer-events: none; }
.pb-tl { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.pb-tile h3 { font-size: 17px; font-weight: 600; }
.pb-ringrow { display: flex; align-items: center; gap: 16px; }
.pb-ring { position: relative; flex: none; width: 136px; height: 136px; }
.pb-ring > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.pb-track { stroke: color-mix(in srgb, var(--c) 20%, transparent); }
.pb-arc { stroke: var(--c); stroke-linecap: round; transition: stroke-dasharray .8s ease, opacity .3s; }
.pb-info { flex: 1; min-width: 0; display: grid; gap: 5px; }
.pb-state { display: inline-flex; align-items: center; gap: 6px; color: var(--ct); font-size: 13px; font-weight: 600; }
.pb-big { font-size: 32px; font-weight: 600; line-height: 1.05; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.pb-small-unit { margin-left: 6px; color: var(--pb-muted); font-size: 14px; font-weight: 500; letter-spacing: 0; }
/* Farbe und Symbol des Geräts: der Verlauf läuft von links nach rechts aus, wie bei den Aktionen in Alarmageddon */
.pb-tile { border-color: color-mix(in srgb, var(--c) 30%, var(--pb-line)); background: linear-gradient(100deg, color-mix(in srgb, var(--c) 22%, var(--pb-card)) 0%, var(--pb-card) 70%); }
.pb-sym { flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--c); color: #fff; }
/* Über der Tippfläche der Kachel (.pb-open) */
.pb-tl .pb-ib { position: relative; }
.pb-pair { display: flex; flex-wrap: wrap; column-gap: 36px; }
.pb-details { position: relative; display: grid; gap: 8px; }
.pb-detail { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 12px; border: 1px solid var(--pb-line); border-radius: 14px; background: var(--pb-card); }
.pb-detail .pb-tx { flex: 1; min-width: 0; }
.pb-detail.pb-off > :is(.pb-tx, .pb-grip) { opacity: .55; }
.pb-detail.pb-lift { position: relative; z-index: 3; box-shadow: 0 10px 30px rgba(0, 0, 0, .25); }
.pb-details.pb-sorting::before { border-radius: 14px; }
.pb-note { display: flex; align-items: flex-start; gap: 12px; max-width: 460px; margin-top: 14px; padding: 14px; border-radius: 20px; background: color-mix(in srgb, var(--pb-text) 7%, var(--pb-card)); overflow-wrap: anywhere; }
.pb-note .pb-tx > * { display: block; }
/* Inhalt einer Meldung: Vorschau, Textfeld mit Bausteinen, Auswahl. --k ist die Farbe des Bausteins */
.pb-note .pb-tx { min-width: 0; line-height: 1.4; }
.pb-note .pb-tx > span { white-space: pre-line; }
.pb-said { min-height: 112px; padding: 10px 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 14px; background: var(--pb-card); font-size: 16px; line-height: 2.1; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
.pb-said:focus { outline: 2px solid var(--pb-accent); outline-offset: -1px; }
.pb-tok { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; height: 30px; margin: 0 1px; padding: 0 10px 0 8px; vertical-align: middle; border-radius: 10px; background: color-mix(in srgb, var(--k) 20%, var(--pb-card)); color: color-mix(in srgb, var(--k) 55%, var(--pb-text)); font-size: 14.5px; font-weight: 600; line-height: 30px; white-space: nowrap; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.pb-tok.pb-on { box-shadow: 0 0 0 2px var(--k); }
.pb-tok.pb-away { opacity: .35; }
.pb-tok.pb-ghost { position: fixed; inset: 0 auto auto 0; margin: 0; border: 0; overflow: visible; cursor: grabbing; pointer-events: none; box-shadow: 0 10px 30px rgba(0, 0, 0, .35); }
.pb-saidbox { position: relative; }
.pb-status { margin-top: 8px; }
.pb-caret { position: absolute; left: -1.5px; top: -15px; width: 3px; height: 30px; border-radius: 2px; background: var(--pb-accent); pointer-events: none; }
.pb-caret[hidden] { display: none; }
.pb-tok.pb-gone { opacity: .6; text-decoration: line-through; }
.pb-opt { margin-top: 10px; padding: 12px; border-radius: 14px; background: color-mix(in srgb, var(--k) 10%, var(--pb-card)); }
.pb-optrow { display: flex; align-items: center; gap: 10px; }
.pb-optrow .pb-tx { flex: 1; min-width: 0; }
.pb-pal { display: grid; gap: 12px; }
.pb-pal .pb-chips { margin-top: 6px; }
.pb-pal .pb-chip { border-color: color-mix(in srgb, var(--k) 40%, var(--pb-line)); }
.pb-pal .pb-chip svg { color: color-mix(in srgb, var(--k) 70%, var(--pb-text)); }
/* Statistik */
.pb-lines line { stroke: var(--pb-line); }
/* Nie schmaler als das längste Wort, auch bei breiter Schrift: dann rutscht ein Feld auf die nächste Zeile */
.pb-facts { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; }
.pb-facts > div { flex: 1 1 96px; min-width: min-content; padding: 10px 9px; border: 1px solid var(--pb-line); border-radius: 16px; }
.pb-facts b { display: block; font-size: 17px; }
.pb-facts span { display: block; color: var(--pb-muted); font-size: 13px; line-height: 1.3; }
.pb-log { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
/* Bereiche und Ordnen */
.pb-frame { padding: 10px 14px 14px; border: 1.5px solid var(--pb-line); border-radius: 26px; }
section + .pb-frame { margin-top: 18px; }
.pb-fh { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0 4px 6px; }
.pb-fh h2 { flex: 1; min-width: 0; font-size: 17px; font-weight: 600; overflow-wrap: anywhere; }
.pb-grid { position: relative; }
.pb-content:not(.pb-ordering) .pb-move, .pb-ordering .pb-tl .pb-ib:not(.pb-move) { display: none; }
.pb-ordering .pb-frame { border: 2px dashed color-mix(in srgb, var(--pb-accent) 55%, transparent); padding: 9.5px 13.5px 13.5px; }
.pb-ordering .pb-tile > :is(.pb-btn, .pb-pair) { pointer-events: none; opacity: .5; }
.pb-move { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.pb-tile.pb-lift { position: relative; z-index: 3; box-shadow: 0 18px 40px rgba(0, 0, 0, .35); }
.pb-lift .pb-move { cursor: grabbing; }
.pb-sorting::before { content: ""; position: absolute; left: var(--h-left); top: var(--h-top); width: var(--h-width); height: var(--h-height); border: 2px dashed var(--pb-accent); border-radius: 22px; background: color-mix(in srgb, var(--pb-accent) 10%, transparent); }
/* Selbst gezeichnet: das iPhone gibt eigenen Auswahlfeldern sonst nur 28 px Höhe und einen dunklen Pfeil. Das Grau des Pfeils passt zu hell und dunkel */
.pb-select { min-width: 0; max-width: 55%; min-height: 44px; margin: 0; padding: 0 36px 0 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 22px; background: var(--pb-card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23808893' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9.5l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center / 18px; font-size: 16px; text-align: left; text-overflow: ellipsis; -webkit-appearance: none; appearance: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.pb-select:disabled { cursor: default; }
.pb-select.pb-wide { width: 100%; max-width: none; font-size: 16px; }
/* Dialog */
.pb-dlg { width: min(1080px, calc(100vw - 40px)); height: min(840px, calc(100dvh - 40px)); max-width: none; max-height: none; padding: 0; border: 0; border-radius: 22px; background: var(--pb-card); color: var(--pb-text); overflow: hidden; box-shadow: 0 20px 60px rgba(0, 0, 0, .35); }
.pb-dlg[open] { display: flex; flex-direction: column; }
/* Nur für kurze Rückfragen. Jedes Fenster mit Inhalt ist gleich gross (Wunsch des Nutzers). fit-content, nicht auto: auto streckt einen <dialog> über die ganze Höhe */
.pb-dlg.pb-small { width: min(400px, calc(100vw - 32px)); height: fit-content; max-height: calc(100dvh - 32px); }
/* Easter Egg: gezeichnet über dem ganzen Panel, das dahinter sichtbar bleibt */
.pb-egg { position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: clip; outline: none; -webkit-tap-highlight-color: transparent; }
.pb-egg canvas { display: block; width: 100%; height: 100%; }
.pb-egg::backdrop { background: none; }
.pb-dlg::backdrop { background: rgba(8, 14, 18, .5); }
/* Kopf jedes Fensters: Symbol, Name und Knöpfe überall am selben Ort (Wunsch des Nutzers), auch neben dem Stift oder einem langen Namen. Darum oben ausgerichtet und ohne Ausnahme für einzelne Fenster */
.pb-dh { --g: 12px; flex: none; display: flex; align-items: flex-start; gap: var(--g); padding: 14px 16px 10px 22px; }
.pb-dh > .pb-sym { margin-top: 4px; }
.pb-dh > .pb-ib + .pb-ib { margin-left: calc(var(--pb-gap) - var(--g)); }
.pb-headtx { flex: 1; min-width: 0; min-height: 44px; display: grid; align-content: start; outline: 0; }
.pb-headtx:has(> .pb-where:empty) { align-content: center; }
.pb-where { display: block; color: var(--pb-muted); font-size: 13px; }
/* Fenster eines Geräts: derselbe Verlauf wie auf seiner Kachel (Entscheid des Nutzers). Nebentexte dunkler, damit sie darauf lesbar bleiben */
.pb-dlg.pb-hue {
  --pb-muted: color-mix(in srgb, var(--secondary-text-color, #5d6572) 55%, var(--pb-text));
  --pb-soft: color-mix(in srgb, var(--pb-text) 7%, transparent);
  border: 1px solid color-mix(in srgb, var(--c) 30%, var(--pb-line)); background: linear-gradient(100deg, color-mix(in srgb, var(--c) 22%, var(--pb-card)) 0%, var(--pb-card) 70%);
}
.pb-dh h2 { font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
/* Der Stift behält 44 px Tippfläche, macht die Zeile aber nicht höher */
.pb-db { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; --pb-dt: 6px; padding: var(--pb-dt) 22px 20px; }
.pb-df { flex: none; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 22px; border-top: 1px solid var(--pb-line); }
.pb-left { margin-right: auto; }
/* Reiter stehen fest zwischen Kopf und Inhalt, nur der Inhalt rollt */
.pb-tabs { flex: none; padding: 6px 22px 8px; }
.pb-seg { position: relative; max-width: 540px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 2px; padding: 3px; border-radius: 14px; background: var(--pb-soft); isolation: isolate; user-select: none; -webkit-user-select: none; }
.pb-seg button { display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; min-height: 44px; padding: 0 6px; border: 0; border-radius: 11px; background: none; color: color-mix(in srgb, var(--pb-text) 72%, transparent); font-size: 13.5px; transition: color .22s ease; }
.pb-seg button:hover { color: var(--pb-text); }
.pb-seg button[aria-selected="true"] { color: var(--pb-accent); font-weight: 500; touch-action: pan-y; }
.pb-seg:not(.pb-dragging) button:active { transform: scale(.97); }
.pb-seg.pb-dragging button[aria-selected="true"]:not(.pb-near) { color: var(--pb-muted); font-weight: 400; }
.pb-seg.pb-dragging .pb-near { color: var(--pb-accent); }
.pb-pill { position: absolute; z-index: -1; top: 3px; bottom: 3px; left: 0; border-radius: 11px; background: var(--primary-background-color, #fafafa); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pb-text) 7%, transparent); pointer-events: none; transition: transform .46s cubic-bezier(.3, 1.35, .5, 1), width .46s cubic-bezier(.3, 1.35, .5, 1), opacity .46s ease; }
.pb-pill.pb-go { opacity: .8; }
@media (prefers-reduced-motion: reduce) {
  .pb-pill, .pb-seg button { transition: none; }
}
.pb-pane > * + *:not(.pb-flow, .pb-flow + *) { border-top: 1px solid var(--pb-line); }
.pb-why { margin-bottom: 8px; line-height: 1.45; }
.pb-lead { padding: 12px 0; line-height: 1.5; }
/* Welches Gerät: Farbe, Symbol und Name wie auf seiner Kachel */
.pb-badge { flex: none; width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; background: color-mix(in srgb, var(--z, var(--pb-accent)) 15%, var(--pb-card)); color: color-mix(in srgb, var(--z, var(--pb-accent)) 80%, var(--pb-text)); }
.pb-tg { position: relative; flex: none; width: 46px; height: 28px; padding: 3px; border: 0; border-radius: 20px; background: color-mix(in srgb, var(--pb-text) 38%, var(--pb-card)); transition: background .2s; }
.pb-tg::before { content: ""; position: absolute; inset: -8px 0; }
.pb-tg::after { content: ""; display: block; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, .3); transition: transform .25s cubic-bezier(.3, 1.3, .5, 1); }
.pb-tg[aria-checked="true"] { background: light-dark(#0f766e, #14a394); }
.pb-tg[aria-checked="true"]::after { transform: translateX(18px); }
.pb-section { padding: 10px 0; }
.pb-ch { display: block; margin-bottom: 6px; color: var(--pb-muted); font-size: 13px; font-weight: 600; }
.pb-cap { display: flex; align-items: center; gap: 9px; margin: 6px 0 8px; color: var(--pb-text); }
.pb-below { margin-top: 10px; }
.pb-cap .pb-badge { width: 28px; height: 28px; border-radius: 9px; }
.pb-cap .pb-badge svg { width: 17px; height: 17px; }
.pb-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.pb-chip { min-width: 44px; min-height: 44px; max-width: 100%; justify-content: center; padding: 6px 14px; border: 1px solid var(--pb-line); border-radius: 22px; background: var(--pb-card); display: inline-flex; align-items: center; gap: 7px; text-align: left; overflow-wrap: anywhere; transition: transform .12s; }
.pb-chip > span:last-child { min-width: 0; }
.pb-chip:is([aria-checked="true"], [aria-pressed="true"]) { border-color: var(--pb-accent); background: color-mix(in srgb, var(--pb-accent) 13%, var(--pb-card)); color: var(--pb-accent); font-weight: 600; }
.pb-chip.pb-missing { border-style: dashed; border-color: var(--pb-red); color: var(--pb-red); }
.pb-swatch { width: 44px; height: 44px; padding: 0; border: 4px solid var(--pb-card); border-radius: 50%; background: var(--s); box-shadow: 0 0 0 1px var(--pb-line); }
.pb-swatch[aria-checked="true"] { box-shadow: 0 0 0 3px var(--s); }
.pb-input { width: 100%; min-height: 44px; padding: 0 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 12px; background: var(--pb-card); font-size: 16px; }
.pb-field { display: block; padding: 10px 0 4px; }
.pb-times { display: flex; align-items: center; gap: 10px; }
.pb-at { margin: 0; padding: 0; list-style: none; }
.pb-at li { display: flex; align-items: center; gap: 10px; min-height: 56px; }
.pb-at li + li { border-top: 1px solid var(--pb-line); }
.pb-at li::before { content: ""; flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--pb-accent); }
.pb-at .pb-input { flex: 0 1 152px; min-width: 0; }
.pb-between { flex-wrap: wrap; }
.pb-between > span { display: flex; align-items: center; gap: 10px; }
.pb-between .pb-input { width: 152px; }
.pb-between > span > span { min-width: 26px; }
.pb-times .pb-input { flex: 0 1 152px; min-width: 0; }
.pb-actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 0; }
.pb-stepper { display: flex; align-items: center; gap: 8px; }
.pb-stepper input { flex: none; width: 64px; height: 44px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 12px; background: var(--pb-card); text-align: center; font-size: 16px; appearance: textfield; }
.pb-stepper input::-webkit-inner-spin-button { display: none; }
.pb-search { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; padding-left: 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 22px; color: var(--pb-muted); }
.pb-search:focus-within { outline: 2px solid var(--pb-accent); outline-offset: 1px; }
.pb-search input { flex: 1; min-width: 0; height: 42px; border: 0; outline: 0; background: none; color: var(--pb-text); font-size: 16px; }
/* Filter der Auswahl: ohne Rand, damit sie sich von den Einträgen abheben; am Telefon eine Zeile zum Wischen */
.pb-groups { margin-bottom: 8px; }
.pb-groups .pb-chip { border-color: transparent; background: var(--pb-soft); font-size: 13px; }
.pb-groups .pb-chip[aria-checked="true"] { border-color: transparent; background: var(--pb-accent); color: var(--pb-on-accent); }
.pb-chosen { position: relative; z-index: 1; padding: 2px 2px 10px; }
.pb-hits { max-height: 230px; overflow: auto; padding: 2px; }
.pb-grip { flex: none; width: 32px; height: 44px; margin: 0 -6px 0 -8px; padding: 0; border: 0; display: grid; place-items: center; background: none; color: var(--pb-muted); cursor: grab; touch-action: none; }
.pb-toast { position: fixed; inset: auto auto calc(28px + var(--safe-area-inset-bottom, 0px)) 50%; transform: translateX(-50%); width: max-content; max-width: min(460px, calc(100vw - 32px)); margin: 0; padding: 12px 18px; border: 0; border-radius: 16px; background: #1f2a30; color: #fff; box-shadow: 0 8px 30px rgba(0, 0, 0, .35); }
.pb-toast:popover-open { display: flex; align-items: center; gap: 10px; }
.pb-toast.pb-error { background: #8e1f1f; }
@media (prefers-reduced-motion: no-preference) {
  .pb-dlg[open] { animation: pb-in .26s cubic-bezier(.2, .9, .3, 1); }
  @keyframes pb-in { from { opacity: 0; transform: translateY(16px) scale(.98); } }
}
@media (max-width: 700px) {
  :host { --pb-px: 14px; }
  .pb-toast { inset: calc(12px + var(--safe-area-inset-top, 0px)) auto auto 50%; }
  .pb-grid { gap: 14px; }
  .pb-dlg:not(.pb-small) { width: 100vw; height: 100dvh; margin: 0; border: 0; border-radius: 0; padding: var(--safe-area-inset-top, 0px) 0 var(--safe-area-inset-bottom, 0px); }
  .pb-dh { --g: 8px; padding-left: 16px; }
  .pb-tabs { padding: 4px 16px 8px; }
  .pb-db { --pb-dt: 4px; padding: var(--pb-dt) 16px 16px; }
  .pb-df { flex-wrap: wrap; padding: 12px 16px; }
  .pb-df .pb-btn { flex: 1; }
  .pb-df .pb-left { flex: 1 0 100%; }
  .pb-frame { padding: 6px 10px 10px; }
  .pb-ordering .pb-frame { padding: 5.5px 9.5px 9.5px; }
  /* Nur die Suche klebt, sonst bliebe auf dem Telefon zu wenig Platz für die Liste */
  .pb-groups { overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .pb-groups .pb-chips { flex-wrap: nowrap; width: max-content; }
  .pb-log { display: block; }
  .pb-seg button { flex-direction: column; gap: 2px; min-height: 52px; font-size: 12px; }
}
/* Sehr schmal: die Knöpfe haben eine eigene Zeile */
@media (max-width: 380px) {
  .pb-head { gap: 4px; }
  .pb-menu { margin-right: -4px; }
  .pb-head h1 { margin-left: 2px; font-size: 18px; }
  .pb-logo svg { width: 30px; height: 30px; }
}
/* Neben Zahnrad und X soll auch ein längerer Name auf eine Zeile passen */
@media (max-width: 380px) {
  .pb-dh h2 { font-size: 17px; }
}
@media (max-width: 370px) {
  .pb-dh { padding-inline: 12px; }
}
@media (max-width: 360px) {
  .pb-ringrow { flex-wrap: wrap; }
}
:host { --pb-dry: light-dark(#c2410c, #fb923c); --pb-wet: light-dark(#1d4ed8, #7db0ff); --pb-lost: light-dark(#64748b, #a3aebc); --pb-good: light-dark(#2f7d3b, #7ccf86); }
.pb-pic { display: block; position: relative; isolation: isolate; width: 100%; height: 100%; overflow: hidden; background: var(--pb-soft); }
.pb-pic > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.pb-latin { font-style: italic; }
.pb-needs { display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 14px; }
/* Zustand: Farbe, Symbol und Wort, nie nur Farbe */
.pb-tile { --state: var(--pb-good); }
.pb-s-dry { --state: var(--pb-dry); }
.pb-s-wet { --state: var(--pb-wet); }
.pb-s-lost { --state: var(--pb-lost); }
.pb-tile .pb-state { color: var(--state); font-size: 14px; }
.pb-tile h3 { line-height: 1.25; }
.pb-tl .pb-ib:not(.pb-move) { background: none; margin: -4px -8px -4px 0; }
.pb-ring { width: 128px; height: 128px; }
.pb-ring > svg { overflow: visible; }
.pb-ring > svg :is(path, circle) { fill: none; stroke-width: 8; }
.pb-ring.pb-fine { --mood: var(--pb-good); }
.pb-ring.pb-near { --mood: light-dark(#ca8a04, #fbbf24); }
.pb-ring.pb-dry { --mood: var(--pb-dry); }
.pb-s-wet .pb-ring.pb-dry { --mood: var(--state); }
.pb-ring :is(.pb-track, .pb-day) { stroke: color-mix(in srgb, var(--pb-text) 15%, transparent); }
.pb-ring.pb-dry .pb-track { stroke: color-mix(in srgb, var(--mood) 26%, transparent); }
.pb-ring .pb-arc { stroke: var(--mood); stroke-linecap: round; }
.pb-ring .pb-day.pb-on { stroke: var(--mood); }
.pb-ring :is(.pb-low, .pb-fine, .pb-high) { stroke-linecap: round; }
.pb-ring .pb-low { stroke: color-mix(in srgb, var(--pb-dry) 70%, var(--pb-card)); }
.pb-ring .pb-fine { stroke: color-mix(in srgb, var(--pb-good) 65%, var(--pb-card)); }
.pb-ring .pb-high { stroke: color-mix(in srgb, var(--pb-wet) 70%, var(--pb-card)); }
.pb-ring > svg .pb-dot { fill: var(--pb-text); stroke: var(--pb-card); stroke-width: 4; }
.pb-ring .pb-sign { position: absolute; right: 0; bottom: 0; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--mood); color: light-dark(#fff, #1c1005); box-shadow: 0 0 0 3px var(--pb-card); }
.pb-ring .pb-pic { position: absolute; inset: 14px; width: calc(100% - 28px); height: calc(100% - 28px); border-radius: 50%; }
.pb-ringrow { pointer-events: none; }
.pb-big { font-size: 34px; font-variant-numeric: tabular-nums; }
.pb-meters { position: relative; display: grid; gap: 12px 20px; pointer-events: none; }
.pb-per2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.pb-meter { min-width: 0; display: grid; gap: 6px; }
.pb-mv { display: flex; align-items: center; gap: 6px; font-size: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pb-mv .pb-i { color: var(--pb-muted); }
.pb-mv b { font-weight: 500; }
.pb-mv em { font-style: normal; font-weight: 700; }
.pb-meter:is(.pb-low, .pb-high) .pb-mv :is(b, em), .pb-mini > :is(.pb-low, .pb-high) { color: var(--pb-dry); font-weight: 600; }
.pb-meter.pb-lost b, .pb-mini > .pb-lost { color: var(--pb-lost); }
.pb-bar { position: relative; display: block; height: 6px; border-radius: 6px; background: color-mix(in srgb, var(--pb-text) 10%, transparent); }
.pb-bar i { position: absolute; top: 0; bottom: 0; border-radius: 6px; background: color-mix(in srgb, var(--pb-good) 42%, transparent); }
.pb-bar b { position: absolute; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; background: var(--pb-good); box-shadow: 0 0 0 2px var(--pb-card); }
.pb-bar:is(.pb-low, .pb-high) b { background: var(--pb-dry); }
.pb-facts2 { position: relative; display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--pb-muted); font-size: 13px; pointer-events: none; }
.pb-facts2 span { display: inline-flex; align-items: center; gap: 5px; }
.pb-facts2 span .pb-i { display: block; }
.pb-batt { flex: none; display: inline-flex; align-items: center; gap: 2px; color: var(--pb-muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.pb-batt.pb-weak { color: var(--pb-red); font-weight: 600; }
.pb-do { margin-top: auto; }
.pb-do { min-width: 0; padding-block: 6px; line-height: 1.25; }
.pb-do > span { min-width: 0; overflow-wrap: anywhere; }
.pb-pair { position: relative; margin-top: auto; display: flex; flex-wrap: wrap; gap: 8px; }
.pb-pair > .pb-btn { flex: 1 1 130px; }
/* Aktionen im Fenster: Tasten, die sich abheben und nachgeben, keine Pillen wie die Filter */
.pb-acts { container-type: inline-size; margin-top: 14px; padding: 12px; border: 1px solid var(--pb-line); border-radius: 20px; background: var(--pb-soft); }
.pb-acts > h3 { margin: 0 2px 10px; font-size: 15px; }
.pb-acts > div { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(min-content, 1fr); gap: 8px; }
.pb-act { min-width: 0; min-height: 96px; padding: 10px 4px 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border: 1px solid var(--pb-line); border-radius: 14px; background: var(--pb-card); color: var(--pb-text); text-align: center; line-height: 1.25; box-shadow: 0 2px 0 color-mix(in srgb, var(--pb-text) 18%, transparent), 0 4px 10px rgba(0, 0, 0, .12); transition: transform .12s, box-shadow .12s; }
.pb-act:active { transform: translateY(2px); box-shadow: none; }
.pb-act .pb-badge { margin-bottom: 5px; }
.pb-act :is(b, small) { max-width: 100%; overflow-wrap: break-word; }
.pb-act b { font-size: 15px; font-weight: 600; }
.pb-act small { font-size: 13px; color: var(--pb-muted); }
/* Zu schmal für drei nebeneinander, etwa neben den Messwerten am Desktop: untereinander, Symbol links */
@container (max-width: 305px) {
  .pb-acts > div { grid-auto-flow: row; grid-auto-columns: minmax(0, 1fr); }
  .pb-act { min-height: 56px; padding: 8px 12px; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 12px; text-align: left; }
  .pb-act .pb-badge { grid-row: span 2; margin: 0; }
  .pb-act b { align-self: end; }
  .pb-act small { align-self: start; }
}
.pb-act.pb-due { background: var(--pb-accent); border-color: transparent; color: var(--pb-on-accent); }
.pb-act.pb-due small { color: inherit; }
.pb-act.pb-due .pb-badge { background: color-mix(in srgb, var(--pb-on-accent) 18%, transparent); color: inherit; }
.pb-act.pb-undo { box-shadow: none; }
/* Der verwandelte Knopf: ruhiger als der, der ruft, und springt einmal hoch */
.pb-undo { border-style: dashed; background: color-mix(in srgb, var(--pb-text) 5%, var(--pb-card)); }
@media (prefers-reduced-motion: no-preference) {
  .pb-undo { animation: pb-hop .45s cubic-bezier(.2, .9, .3, 1) both; }
  .pb-undo .pb-i { animation: pb-back .45s cubic-bezier(.2, .9, .3, 1) both; animation-delay: inherit; }
  @keyframes pb-hop { 0% { opacity: .3; transform: translateY(14px); } 60% { opacity: 1; transform: translateY(-3px); } }
  @keyframes pb-back { from { transform: rotate(200deg); } }
}
.pb-do.pb-urgent { background: var(--pb-accent); border-color: transparent; color: var(--pb-on-accent); }
.pb-grid { align-items: stretch; }
/* Kompakt */
.pb-cr { flex: none; max-width: 46%; display: grid; justify-items: end; text-align: right; pointer-events: none; }
.pb-cr .pb-big { font-size: 22px; }
.pb-cr .pb-state { font-size: 13px; }
.pb-mini { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--pb-muted); font-size: 13.5px; font-variant-numeric: tabular-nums; pointer-events: none; }
.pb-mini > span { display: inline-flex; align-items: center; gap: 4px; }
/* Fenster mit Bild statt Symbol */
.pb-dh .pb-sym:has(img) { overflow: hidden; background: none; }
.pb-two { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 32px; }
.pb-two > .pb-stick { position: sticky; top: 0; align-self: start; padding-top: 10px; }
.pb-idcard { display: flex; align-items: center; gap: 16px; padding: 8px 0 14px; }
.pb-idcard > button.pb-photo { flex: none; position: relative; width: 104px; height: 104px; padding: 0; border: 0; border-radius: 22px; overflow: hidden; background: none; }
.pb-photo > span:not(.pb-pic) { position: absolute; inset: auto 6px 6px auto; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--pb-card); color: var(--pb-text); box-shadow: 0 1px 6px rgba(0, 0, 0, .3); }
.pb-duo { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.pb-select.pb-wide { border-radius: 12px; }
.pb-line { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; }
.pb-line + .pb-line { border-top: 1px solid var(--pb-line); }
.pb-line > .pb-tx > b { font-weight: 500; }
.pb-mark { display: flex; align-items: center; gap: 4px 16px; padding: 4px 0; }
.pb-mark > .pb-line { flex: 1; min-width: 0; }
.pb-mark > .pb-chips { flex: none; }
.pb-mark + .pb-mark { border-top: 1px solid var(--pb-line); }
.pb-list { display: grid; }
/* Sensoren und Grenzwerte */
.pb-grouphead { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 18px 0 8px; }
.pb-grouphead h3 { overflow-wrap: anywhere; flex: 1 1 200px; font-size: 16px; font-weight: 600; }
.pb-grouphead h3 span { display: block; color: var(--pb-muted); font-size: 13px; font-weight: 400; }
.pb-sens { display: grid; gap: 4px; padding: 12px 14px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); }
.pb-sens + .pb-sens { margin-top: 10px; }
.pb-sens.pb-none { background: none; border-style: dashed; }
.pb-senstop { display: flex; align-items: center; gap: 12px; }
.pb-choice { flex: 1 1 0; min-width: 0; min-height: 52px; display: flex; align-items: center; gap: 10px; padding: 6px 10px 6px 0; border: 0; background: none; text-align: left; }
.pb-choice b, .pb-choice .pb-sub { display: block; overflow-wrap: anywhere; }
.pb-choice > .pb-i:last-child { color: var(--pb-muted); }
.pb-now { flex: none; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
.pb-now:is(.pb-low, .pb-high) { color: var(--pb-dry); }
.pb-now.pb-lost { color: var(--pb-lost); }
.pb-limits { display: grid; grid-template-columns: 92px minmax(0, 1fr) 92px; align-items: center; gap: 0 14px; }
.pb-limits input[type="number"] { width: 100%; height: 44px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 12px; background: var(--pb-card); text-align: center; font-size: 16px; appearance: textfield; }
.pb-limits input::-webkit-inner-spin-button { display: none; }
.pb-dual { position: relative; height: 44px; }
.pb-dual .pb-bar { position: absolute; left: 11px; right: 11px; top: 19px; }
.pb-dual .pb-bar b { z-index: 0; top: -9px; width: 2px; height: 24px; margin: 0; border-radius: 2px; background: var(--pb-text); opacity: .55; box-shadow: none; }
.pb-dual input { position: absolute; inset: 0; width: 100%; height: 44px; margin: 0; background: none; appearance: none; -webkit-appearance: none; pointer-events: none; }
.pb-dual input::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; border: 2px solid var(--pb-good); border-radius: 50%; background: var(--pb-card); box-shadow: 0 1px 5px rgba(0, 0, 0, .25); pointer-events: auto; cursor: grab; }
.pb-dual input::-moz-range-thumb { width: 20px; height: 20px; border: 2px solid var(--pb-good); border-radius: 50%; background: var(--pb-card); pointer-events: auto; }
.pb-limitcap { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--pb-muted); font-size: 13px; min-height: 32px; }
.pb-origin { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px 3px 7px; border-radius: 12px; background: var(--pb-soft); color: var(--pb-muted); font-size: 13px; font-weight: 500; }
.pb-origin.pb-own { background: color-mix(in srgb, var(--pb-accent) 14%, var(--pb-card)); color: var(--pb-accent); }
.pb-link { min-height: 44px; margin: -10px 0; padding: 0 4px; border: 0; background: none; color: var(--pb-accent); font-weight: 500; }
.pb-rowbtn { width: 100%; display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 12px; border: 1px solid transparent; border-radius: 14px; background: none; text-align: left; }
.pb-rowbtn:hover { background: var(--pb-soft); }
.pb-rowbtn[aria-checked="true"], .pb-rowbtn[aria-pressed="true"] { border-color: var(--pb-accent); background: color-mix(in srgb, var(--pb-accent) 10%, transparent); }
.pb-rowbtn b { display: block; font-weight: 500; }
.pb-count { padding: 10px 2px 4px; color: var(--pb-muted); font-size: 13px; font-weight: 600; }
/* Arten und Bilder */
.pb-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(170px, 46%), 1fr)); gap: 12px; }
.pb-cards > button { min-width: 0; padding: 0 0 10px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); text-align: left; overflow: hidden; transition: transform .12s; }
.pb-cards > button:active { transform: scale(.98); }
.pb-cards > button[aria-pressed="true"] { border-color: var(--pb-accent); box-shadow: 0 0 0 2px var(--pb-accent); }
.pb-cards > button { display: flex; flex-direction: column; align-items: stretch; }
.pb-cards .pb-pic { aspect-ratio: 1; height: auto; }
.pb-cards b, .pb-cards span { display: block; padding: 0 12px; }
.pb-cards b { margin-top: 9px; font-size: 15px; }
.pb-art { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 26px; align-items: start; }
.pb-art h3 { font-size: 22px; }
.pb-spec { display: grid; gap: 14px; margin: 16px 0; }
.pb-spec > div { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: 10px; }
.pb-care { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--pb-line); }
.pb-drop { margin-top: 14px; display: grid; justify-items: center; gap: 12px; padding: 34px 18px; border: 2px dashed color-mix(in srgb, var(--pb-accent) 55%, transparent); border-radius: 22px; text-align: center; }
.pb-crop { width: min(320px, 100%); aspect-ratio: 1; margin: 0 auto 10px; border-radius: 26px; overflow: hidden; cursor: grab; touch-action: none; -webkit-touch-callout: none; }
.pb-crop:active { cursor: grabbing; }
.pb-zoom { display: flex; align-items: center; gap: 10px; width: min(320px, 100%); min-height: 44px; margin: 0 auto; color: var(--pb-muted); }
.pb-zoom input { flex: 1; min-width: 0; height: 44px; margin: 0; accent-color: var(--pb-accent); }
.pb-spin { width: 28px; height: 28px; margin: 40px auto; border: 3px solid var(--pb-line); border-top-color: var(--pb-accent); border-radius: 50%; animation: pb-turn .8s linear infinite; }
@keyframes pb-turn { to { transform: rotate(1turn); } }
.pb-info2 { display: flex; gap: 10px; padding: 12px 14px; border-radius: 14px; background: var(--pb-soft); line-height: 1.45; }
.pb-info2 .pb-i { margin-top: 1px; color: var(--pb-muted); }
.pb-info2.pb-amber { background: color-mix(in srgb, #d97706 14%, var(--pb-card)); }
.pb-info2 + *, * + .pb-info2 { margin-top: 12px; }
/* Schritte beim Hinzufügen */
.pb-steps { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; max-width: 640px; }
.pb-steps button { display: grid; gap: 7px; min-height: 44px; padding: 8px 0 0; border: 0; background: none; color: var(--pb-muted); font-size: 13.5px; text-align: left; }
.pb-steps button::before { content: ""; height: 5px; border-radius: 5px; background: color-mix(in srgb, var(--pb-text) 14%, transparent); }
.pb-steps button.pb-past::before, .pb-steps button[aria-current]::before { background: var(--pb-accent); }
.pb-steps button[aria-current] { color: var(--pb-text); font-weight: 600; }
/* Mitteilungen */
.pb-blockcard { padding: 14px 16px; border: 1px solid var(--pb-line); border-radius: 20px; background: var(--pb-card); }
div:has(> .pb-blockcard) + div > .pb-blockcard:first-child, .pb-blockcard + .pb-blockcard { margin-top: 12px; }
.pb-dlg { overflow: clip; }
.pb-backbtn { margin-right: auto; }
.pb-bh { display: flex; align-items: flex-start; gap: 12px; min-height: 44px; }
.pb-bh > .pb-badge { margin-top: 4px; }
.pb-bw { flex: 1; min-width: 0; min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; align-content: center; gap: 4px 12px; }
.pb-bw h3 { min-width: 0; overflow-wrap: anywhere; }
.pb-badge + .pb-bw > .pb-sub { flex: 1 0 100%; }
.pb-bw .pb-origin { white-space: nowrap; }
.pb-bh > .pb-btn { flex: none; padding: 0 14px; }
.pb-bh + * { margin-top: 4px; }
.pb-bh h3 { font-size: 16px; font-weight: 600; }
.pb-bh .pb-btn { margin-left: auto; }
.pb-saidrow { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; min-height: 44px; }
.pb-saidrow .pb-status { margin: 0; flex: 1 1 200px; }
.pb-tickmark { flex: none; color: var(--pb-accent); visibility: hidden; }
.pb-rowbtn[aria-pressed="true"] .pb-tickmark { visibility: visible; }
.pb-summary { color: var(--pb-text); line-height: 1.55; }
.pb-summary p + p { margin-top: 4px; }
.pb-note { border: 1px solid var(--pb-line); background: var(--pb-card); box-shadow: 0 6px 24px rgba(0, 0, 0, .1); max-width: 460px !important; }
.pb-note .pb-shot { flex: none; width: 58px; height: 58px; border-radius: 12px; overflow: hidden; }
.pb-note .pb-face { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; overflow: hidden; color: #fff; }
.pb-note .pb-face img { width: 100%; height: 100%; object-fit: cover; }
.pb-note .pb-shot[hidden], .pb-note .pb-sub[hidden] { display: none; }
.pb-note .pb-shot img { width: 100%; height: 100%; object-fit: cover; }
.pb-note .pb-app { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; color: var(--pb-muted); font-size: 12.5px; }
.pb-note .pb-acts2 { display: flex; flex-wrap: wrap; gap: 4px 20px; margin-top: 8px; color: var(--pb-accent); font-weight: 600; }
.pb-said { min-height: 84px; }
.pb-tok { --k: #0f766e; cursor: default; }
.pb-group2 { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 68px; padding: 10px 14px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); text-align: left; }
.pb-group2 + .pb-group2 { margin-top: 10px; }
.pb-group2 b { font-size: 16px; }
.pb-sm { min-height: 44px; }
/* Detail */
.pb-hero2 { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 28px; align-items: start; }
.pb-hero2 > .pb-lefty > .pb-pic { aspect-ratio: 1; height: auto; border-radius: 24px; }
.pb-verdict { display: flex; align-items: center; gap: 10px; margin: 14px 0 4px; color: var(--state); font-size: 20px; font-weight: 600; }
.pb-reads { display: grid; }
.pb-read { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; gap: 8px 12px; align-items: center; padding: 13px 0; }
.pb-read + .pb-read { border-top: 1px solid var(--pb-line); }
.pb-read .pb-bar { grid-column: 2 / -1; }
.pb-read .pb-i { color: var(--pb-muted); }
.pb-chartbox { --c2: light-dark(var(--c), color-mix(in srgb, var(--c) 62%, #fff)); position: relative; margin-top: 14px; }
.pb-chartbox svg { width: 100%; overflow: visible; touch-action: pan-y; }
.pb-chartbox text { fill: var(--pb-muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.pb-tip { position: absolute; top: 0; padding: 6px 10px; border-radius: 10px; background: var(--pb-text); color: var(--pb-card); font-size: 13px; pointer-events: none; white-space: nowrap; transform: translateX(-50%); }
.pb-ev { display: flex; gap: 14px; padding: 12px 0; }
.pb-ev + .pb-ev { border-top: 1px solid var(--pb-line); }
.pb-ev time { flex: none; margin-left: auto; color: var(--pb-muted); font-size: 13px; }
@media (max-width: 700px) {
  .pb-needs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-inline: -14px; padding: 2px 14px; }
  .pb-needs .pb-chips { flex-wrap: nowrap; }
  .pb-needs .pb-chip { flex: none; }
}
@media (max-width: 480px) {
  .pb-headacts { gap: 14px; }
}
@media (max-width: 860px) {
  .pb-two { grid-template-columns: minmax(0, 1fr); }
  .pb-two > .pb-stick { position: static; }
}
@media (max-width: 700px) {
  .pb-art, .pb-hero2 { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .pb-art > div > .pb-pic { max-width: 220px; }
  .pb-hero2 > .pb-lefty { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 0 16px; align-items: center; }
  .pb-hero2 > .pb-lefty > .pb-pic { grid-row: span 3; }
  .pb-hero2 > .pb-lefty > .pb-acts { grid-column: 1 / -1; }
  .pb-verdict { margin: 0; }
  .pb-duo { grid-template-columns: minmax(0, 1fr); }
  .pb-limits { grid-template-columns: 74px minmax(0, 1fr) 74px; gap: 0 8px; }
        .pb-idcard > button.pb-photo { width: 88px; height: 88px; }
  .pb-mark { display: block; padding: 0 0 12px; }
  .pb-line.pb-wrap { flex-wrap: wrap; }
  .pb-line.pb-wrap > .pb-tx { flex: 1 0 calc(100% - 48px); }
  .pb-line.pb-wrap > .pb-stepper { flex: 1; padding: 0 0 8px 48px; }
  /* Ohne Symbol davor gibt es nichts, worunter es einrücken müsste */
  .pb-sens .pb-line.pb-wrap > .pb-stepper { padding-left: 0; }
  .pb-ring { width: 122px; height: 122px; }
  .pb-steps button { font-size: 12.5px; }
}
/* Zweite Leiste unter den Reitern: flacher, damit klar ist, was wozu gehört */
@media (max-width: 374px) { .pb-tabs button { font-size: 11px; } }
.pb-tabs.pb-sub2 { padding-top: 0; }
.pb-sub2 .pb-seg button { gap: 5px; }
/* Erklärung zum Aufklappen: eine leise Zeile, kein Knopf */
.pb-quiet { display: inline-flex; align-items: center; gap: 2px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--pb-muted); font-size: 13px; }
.pb-quiet .pb-i { transition: transform .2s; }
.pb-quiet[aria-expanded="true"] .pb-i { transform: rotate(90deg); }
.pb-how { display: grid; gap: 10px; padding-bottom: 8px; line-height: 1.5; }
.pb-how[hidden] { display: none; }
.pb-how b { color: var(--pb-text); }
.pb-times6 .pb-seg button { padding: 0 2px; }
@media (max-width: 374px) { .pb-times6 .pb-seg button { font-size: 11px; } }
@media (max-width: 700px) {
  .pb-sub2 .pb-seg button { min-height: 44px; }
  .pb-sub2 .pb-seg button .pb-i { display: none; }
}
/* Panel */
.pb-empty > .pb-pic { width: 160px; height: 160px; margin: 0 auto 20px; border-radius: 50%; }
.pb-mid { text-align: center; }
.pb-read { width: 100%; border: 0; background: none; text-align: left; }
.pb-read .pb-tx > .pb-sub { overflow-wrap: anywhere; }
button.pb-read { cursor: pointer; }
.pb-goodzone { fill: var(--pb-good); opacity: .13; }
/* Zwischen tiefstem und höchstem Wert je Abschnitt; die Linie ist das Mittel */
.pb-range { fill: var(--c2); opacity: .38; stroke: none; }
.pb-peak { opacity: 0; transition: opacity .25s; fill: var(--pb-card); stroke: var(--c2); stroke-width: 2; }
.pb-peak.pb-in { opacity: 1; }
.pb-spanmark { width: 14px; height: 14px; border-radius: 4px; background: color-mix(in srgb, var(--c2) 38%, transparent); }
.pb-curve { fill: none; stroke: var(--c2); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.pb-end2 { fill: var(--c2); stroke: var(--pb-card); stroke-width: 2; }
.pb-cross { stroke: var(--pb-muted); }
.pb-tip b, .pb-tip span { display: block; }
.pb-tablebox { max-height: 320px; overflow: auto; }
.pb-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.pb-table :is(th, td) { padding: 9px 6px; border-bottom: 1px solid var(--pb-line); text-align: right; white-space: nowrap; }
.pb-table :is(th, td):first-child { text-align: left; }
.pb-table th { color: var(--pb-muted); font-size: 13px; }
.pb-ev { align-items: center; }
.pb-ev .pb-tx > span { display: block; }
.pb-ev .pb-ib { background: none; margin: -8px 0; }
.pb-flat { overflow: visible; padding: 0; }
/* Kompakt: eine Zeile, in einer Reihe mit hohen Kacheln nicht mitgezogen */
.pb-compact { gap: 8px; padding: 12px 14px; align-self: start; }
.pb-compact .pb-ring { width: 60px; height: 60px; }
.pb-compact .pb-ring .pb-pic { inset: 7px; width: 46px; height: 46px; }
.pb-compact .pb-ring > svg .pb-dot { r: 13px; }
.pb-compact .pb-ring .pb-sign { right: -3px; bottom: -3px; width: 22px; height: 22px; box-shadow: 0 0 0 2px var(--pb-card); }
.pb-compact .pb-sign svg { width: 14px; height: 14px; }
.pb-compact .pb-tl { gap: 8px; }
/* Das längste Wort des Namens passt immer auf eine Zeile, solange es nicht riesig ist. Dafür bricht der Zustand daneben zwischen Wörtern um */
.pb-compact .pb-tl .pb-tx { min-width: auto; max-width: 58%; overflow-wrap: break-word; }
.pb-compact .pb-cr { flex: 0 1 auto; min-width: 0; }
.pb-view { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.pb-view > .pb-log { border-top: 1px solid var(--pb-line); }
.pb-title { margin: 0; }
.pb-credit { margin: 8px 0 0; overflow-wrap: anywhere; }
.pb-art > div > .pb-pic { width: 100%; height: auto; aspect-ratio: 1; border-radius: 22px; }
a.pb-btn { color: var(--pb-text); }
/* Bereiche verschieben: beim Ziehen bleibt von jedem nur der Name */
.pb-areas { position: relative; }
.pb-fh .pb-move { background: var(--pb-soft); margin-right: -4px; }
.pb-frame.pb-lift { position: relative; z-index: 4; background: var(--primary-background-color, #fafafa); box-shadow: 0 18px 40px rgba(0, 0, 0, .35); }
.pb-folded .pb-grid { display: none; }
.pb-folded.pb-sorting::before { border-radius: 26px; }
/* Kompakte Kachel: Balken für den grossen Wert und der Abstand bis zur Grenze (Entscheid "Kachel A") */
.pb-lead2 { position: relative; display: grid; gap: 7px; margin: 2px 0; pointer-events: none; }
.pb-far { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; }
.pb-lead2 .pb-bar { height: 10px; }
.pb-lead2 .pb-bar b { width: 18px; height: 18px; margin: -9px 0 0 -9px; }
/* Die Grenzen liegen im Balken immer an denselben Stellen (bar in tiles.js) */
.pb-ends { position: relative; height: 16px; color: var(--pb-muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.pb-ends span { position: absolute; left: 23.7%; transform: translateX(-50%); white-space: nowrap; }
.pb-ends span + span { left: 76.3%; }
.pb-near .pb-far { color: light-dark(#a16207, #fbbf24); }
.pb-near .pb-bar b { background: light-dark(#ca8a04, #fbbf24); }
.pb-dry .pb-far { color: var(--pb-dry); }
/* Statistik */
.pb-stats { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-height: 420px; align-content: start; }
.pb-stats .pb-blockcard { margin-top: 0; }
.pb-stats .pb-facts { margin: 14px 0 0; }
.pb-halves { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr)); gap: 14px; }
.pb-now2 { display: grid; grid-template-columns: auto minmax(0, 420px); align-items: center; gap: 10px 32px; }
.pb-now2 .pb-big small { font-size: 18px; color: var(--pb-muted); }
.pb-keys { --c2: light-dark(var(--c), color-mix(in srgb, var(--c) 62%, #fff)); display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 10px 0 0; }
.pb-keys span { display: inline-flex; align-items: center; gap: 6px; }
.pb-keys .pb-i { color: light-dark(#2563eb, #7db0ff); }
.pb-goodmark { width: 14px; height: 14px; border-radius: 4px; background: color-mix(in srgb, var(--pb-good) 30%, transparent); }
.pb-chartbox .pb-reveal { overflow: hidden; }
.pb-pour { opacity: 0; transition: opacity .25s; fill: light-dark(#2563eb, #7db0ff); }
.pb-pour.pb-in { opacity: 1; }
.pb-pour line { stroke: light-dark(#2563eb, #7db0ff); stroke-dasharray: 2 4; opacity: .55; }
.pb-col { fill: var(--c2); }
.pb-softcol { opacity: .45; }
.pb-col.pb-hit { fill: color-mix(in srgb, var(--c2) 65%, var(--pb-text)); }
.pb-sharebox { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 14px 26px; padding: 12px 0; }
.pb-sharebox > div:last-child { flex: 1 1 170px; }
.pb-donut { position: relative; width: 168px; height: 168px; }
.pb-donut svg { width: 100%; height: 100%; }
.pb-donut circle { fill: none; stroke-width: 14; }
.pb-track2 { stroke: var(--pb-soft); }
.pb-center { position: absolute; inset: 0; display: grid; place-items: center; font-size: 28px; font-variant-numeric: tabular-nums; }
.pb-share { display: flex; align-items: center; gap: 8px; min-height: 36px; }
.pb-share b { margin-left: auto; font-variant-numeric: tabular-nums; }
.pb-share + .pb-share { border-top: 1px solid var(--pb-line); }
.pb-is-good { --s: var(--pb-good); } .pb-is-low { --s: var(--pb-dry); } .pb-is-high { --s: var(--pb-wet); }
.pb-seg2 { stroke: var(--s); }
.pb-share .pb-i { color: var(--s); }
.pb-swipe { position: relative; }
@media (max-width: 640px) {
  .pb-now2 { grid-template-columns: minmax(0, 1fr); }
  .pb-swipe { overflow-x: auto; margin: 0 -16px; padding: 0 16px; scrollbar-width: none; }
  .pb-swipe::-webkit-scrollbar { display: none; }
  .pb-swipe .pb-chips { flex-wrap: nowrap; width: max-content; }
}
/* Was gemeldet wird: ein Schalter je Messwert */
.pb-watch + .pb-watch { border-top: 1px solid var(--pb-line); }
.pb-watchrow { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 8px 0; }
.pb-watchrow .pb-tx b { font-weight: 500; }
.pb-watchrow.pb-off > :is(.pb-badge, .pb-tx) { opacity: .65; }
.pb-named { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; }
.pb-named .pb-origin { padding: 1px 8px 1px 5px; font-size: 12px; white-space: nowrap; }
.pb-more2 { display: flex; flex-wrap: wrap; gap: 12px 28px; padding: 2px 0 14px 46px; }
.pb-more2 .pb-ch { margin-bottom: 6px; }
@media (max-width: 640px) {
  .pb-watchrow .pb-origin:not(.pb-own) { display: none; }
  .pb-watchrow { gap: 8px; }
  .pb-more2 { padding-left: 0; }
}
/* Zeiten je Person */
.pb-person { flex-wrap: wrap; }
.pb-day { flex: 0 0 100%; display: block; margin: 8px 0 4px; --night: light-dark(#4f46e5, #818cf8); }
.pb-dayplot { position: relative; display: block; height: 54px; }
.pb-dayplot.pb-two { height: 72px; }
.pb-sky { position: absolute; inset: auto 0 0; height: 28px; overflow: hidden; border-radius: 14px; background: linear-gradient(90deg, light-dark(#fef3c7, #3f3a2a), light-dark(#e0f2fe, #26394a) 50%, light-dark(#ffedd5, #43342b)); }
.pb-sky.pb-any { background: color-mix(in srgb, var(--pb-accent) 32%, var(--pb-card)); }
.pb-sky i { position: absolute; top: 0; bottom: 0; display: grid; place-items: center; background: light-dark(#3730a3, #312e81); color: #e0e7ff; }
.pb-pin { position: absolute; bottom: 1px; width: 0; }
.pb-pin i { position: absolute; bottom: 0; left: -13px; display: grid; place-items: center; box-sizing: border-box; width: 26px; height: 26px; border: 2px solid var(--pb-card); border-radius: 50%; background: var(--pb-accent); color: var(--pb-card); }
.pb-pin b { position: absolute; bottom: 30px; left: 0; transform: translateX(-50%); font-size: 14px; line-height: 18px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pb-pin b.pb-up { bottom: 48px; }
.pb-pin.pb-late i { background: var(--pb-muted); }
.pb-pin.pb-late b { color: var(--pb-muted); }
.pb-clock { position: relative; display: block; height: 16px; margin-top: 4px; color: var(--pb-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.pb-clock span { position: absolute; top: 0; }
.pb-say + .pb-day { margin-bottom: 16px; }
.pb-daykey { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 8px; font-size: 13px; }
.pb-daykey > span { display: inline-flex; align-items: center; gap: 6px; }
.pb-daykey .pb-i { color: var(--pb-accent); }
.pb-daykey .pb-keynight .pb-i { color: var(--night); }
.pb-say { margin: 12px 0; padding: 12px 14px; border-radius: 14px; background: color-mix(in srgb, var(--pb-accent) 10%, var(--pb-card)); line-height: 1.5; }
.pb-gap { height: 12px; }
/* Erinnerungen nach Zeitplan: Liste, und das Fenster, das der Reihe nach fragt */
.pb-gap2 { margin-top: 12px; }
.pb-plan { display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px 0; border: 0; border-top: 1px solid var(--pb-line); background: none; color: inherit; text-align: left; }
.pb-bh + .pb-plan { border-top: 0; }
.pb-plan > .pb-tx { flex: 1; min-width: 0; }
.pb-plan > .pb-tx > * { overflow-wrap: anywhere; }
.pb-plan > .pb-i { flex: none; color: var(--pb-muted); }
.pb-until { flex: none; text-align: right; font-size: 13px; color: var(--pb-muted); }
.pb-until b { display: block; font-size: 17px; color: var(--pb-text); }
.pb-until.pb-due b { font-size: 15px; color: var(--pb-accent); }
.pb-faces { display: flex; align-items: center; margin-top: 7px; }
.pb-faces .pb-pic { flex: none; box-sizing: border-box; width: 32px; height: 32px; border: 2px solid var(--pb-card); border-radius: 50%; }
.pb-faces .pb-pic + .pb-pic { margin-left: -9px; }
.pb-faces .pb-sub { margin-left: 6px; }
.pb-plansays { position: sticky; top: 0; box-shadow: 0 0 0 6px var(--pb-card); z-index: 2; padding: 12px 14px; border-radius: 14px; background: color-mix(in srgb, var(--pb-accent) 10%, var(--pb-card)); line-height: 1.5; overflow-wrap: anywhere; }
.pb-ask { margin-top: 20px; }
.pb-ask > h3 { display: flex; align-items: center; gap: 10px; min-height: 32px; margin: 0 0 10px; font-size: 15.5px; }
.pb-ask > h3 i { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--pb-soft); font-style: normal; font-size: 13px; }
.pb-ask > h3 .pb-btn { margin-left: auto; }
.pb-picks { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
.pb-pick { position: relative; display: grid; justify-items: center; align-content: start; gap: 7px; min-width: 0; padding: 12px 6px 10px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); color: inherit; font-size: 13.5px; text-align: center; }
.pb-pick :is(.pb-pname, small) { width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pb-pick small { color: var(--pb-muted); font-size: 12px; }
.pb-pick .pb-badge { width: 46px; height: 46px; }
.pb-pick .pb-pic { width: 52px; height: 52px; border-radius: 50%; }
.pb-pick:is([aria-pressed="true"], [aria-checked="true"]) { border-color: var(--pb-accent); background: color-mix(in srgb, var(--pb-accent) 12%, var(--pb-card)); }
.pb-picked { position: absolute; top: 7px; right: 7px; display: none; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--pb-accent); color: var(--pb-card); }
.pb-pick[aria-pressed="true"] .pb-picked { display: grid; }
@media (max-width: 600px) { .pb-picks { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.pb-chips + .pb-at { margin-top: 10px; }
`;
