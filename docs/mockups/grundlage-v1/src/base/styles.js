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
.pb-logo { flex: none; margin: -4px; padding: 4px; user-select: none; -webkit-user-select: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }

/* Easter Egg: Tönung über dem ganzen Panel (die Unschärfe setzt egg.js), davor die Karte */
.pb-egg { position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; outline: 0; overflow: hidden; background: none; color: var(--pb-text); }
.pb-egg[open] { display: grid; place-items: center; }
.pb-egg::backdrop { background: none; }
.pb-frost { position: absolute; inset: 0; opacity: 0; background: light-dark(rgba(236, 240, 245, .5), rgba(12, 14, 18, .58)); }
.pb-about { position: relative; display: flex; align-items: center; gap: 18px; max-width: calc(100vw - 32px); padding: 20px 26px 20px 22px; border: 1px solid color-mix(in srgb, #fff 22%, transparent); border-radius: 32px; background: color-mix(in srgb, var(--pb-card) 62%, transparent); box-shadow: 0 30px 80px rgba(0, 0, 0, .38), inset 0 1px 0 rgba(255, 255, 255, .18); cursor: default; }
.pb-aboutdrum { flex: none; width: 76px; height: 76px; filter: drop-shadow(0 8px 16px rgba(0, 0, 0, .35)); }
.pb-aboutname { font-size: 27px; font-weight: 700; line-height: 1.1; letter-spacing: -.022em; white-space: nowrap; }
.pb-aboutversion { margin-top: 6px; font-size: 15px; font-weight: 500; opacity: .78; }
@media (prefers-reduced-transparency: reduce) { .pb-frost { background: light-dark(rgb(236, 240, 245), rgb(12, 14, 18)); } .pb-about { background: var(--pb-card); } }
.pb-headacts { display: flex; gap: var(--pb-gap); }
.pb-menu { margin-left: -8px; background: none !important; }
.pb-content { flex: 1; min-height: 0; overflow: auto; padding: 4px var(--pb-px) calc(24px + var(--safe-area-inset-bottom, 0px)); }
.pb-ib { flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; background: var(--pb-soft); color: var(--pb-muted); transition: transform .12s; }
.pb-ib:active, .pb-btn:active, .pb-chip:active { transform: scale(.96); }
.pb-ib.pb-danger { color: var(--pb-red); }
.pb-btn { min-height: 44px; padding: 0 18px; border: 1px solid var(--pb-line); border-radius: 22px; background: var(--pb-card); color: var(--pb-text); display: inline-flex; align-items: center; justify-content: center; gap: 8px; font-weight: 500; text-decoration: none; transition: transform .12s; }
.pb-btn.pb-primary { background: var(--pb-accent); border-color: transparent; color: var(--pb-on-accent); }
.pb-btn.pb-danger { background: var(--pb-red); border-color: transparent; color: light-dark(#fff, #2b0705); }
.pb-btn[aria-pressed="true"] { border-color: #d97706; background: color-mix(in srgb, #d97706 14%, var(--pb-card)); }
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
.pb-ring > svg circle { fill: none; stroke-width: 8; }
.pb-track { stroke: color-mix(in srgb, var(--c) 20%, transparent); }
.pb-arc { stroke: var(--c); stroke-linecap: round; transition: stroke-dasharray .8s ease, opacity .3s; }
.pb-off .pb-track { stroke: var(--pb-soft); }
.pb-drum { position: absolute; inset: 14px; }
.pb-drum svg { width: 100%; height: 100%; }
.pb-info { flex: 1; min-width: 0; display: grid; gap: 5px; }
.pb-state { display: inline-flex; align-items: center; gap: 6px; color: var(--ct); font-size: 13px; font-weight: 600; }
.pb-state i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.pb-off .pb-state { color: var(--pb-muted); }
.pb-big { font-size: 32px; font-weight: 600; line-height: 1.05; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.pb-small-unit { margin-left: 6px; color: var(--pb-muted); font-size: 14px; font-weight: 500; letter-spacing: 0; }
.pb-notice { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 12px; background: color-mix(in srgb, #d97706 14%, var(--pb-card)); }
.pb-paused .pb-drum { opacity: .75; }

/* Farbe und Symbol des Geräts: der Verlauf läuft von links nach rechts aus, wie bei den Aktionen in Alarmageddon */
.pb-tile { border-color: color-mix(in srgb, var(--c) 30%, var(--pb-line)); background: linear-gradient(100deg, color-mix(in srgb, var(--c) 22%, var(--pb-card)) 0%, var(--pb-card) 70%); }
.pb-sym { flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--c); color: #fff; }
/* Über der Tippfläche der Kachel (.pb-open) */
.pb-tl .pb-ib { position: relative; }
.pb-tl .pb-ib:not(.pb-move) ~ .pb-ib:not(.pb-move) { margin-left: calc(var(--pb-gap) - 8px); }
.pb-symnow { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 8px; }
.pb-symbig { width: 48px; height: 48px; margin-right: 4px; }
.pb-syms { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.pb-syms button { height: 52px; padding: 0; border: 1px solid var(--pb-line); border-radius: 14px; display: grid; place-items: center; background: none; }
.pb-syms button[aria-checked="true"] { border-color: transparent; background: var(--c); color: #fff; }
.pb-pair { display: flex; flex-wrap: wrap; column-gap: 36px; }
.pb-details { position: relative; display: grid; gap: 8px; }
.pb-detail { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 12px; border: 1px solid var(--pb-line); border-radius: 14px; background: var(--pb-card); }
.pb-detail .pb-tx { flex: 1; min-width: 0; }
.pb-detail.pb-off > :is(.pb-tx, .pb-grip) { opacity: .55; }
.pb-detail.pb-lift { position: relative; z-index: 3; box-shadow: 0 10px 30px rgba(0, 0, 0, .25); }
.pb-details.pb-sorting::before { border-radius: 14px; }
.pb-note { display: flex; align-items: flex-start; gap: 12px; max-width: 460px; margin-top: 14px; padding: 14px; border-radius: 20px; background: color-mix(in srgb, var(--pb-text) 7%, var(--pb-card)); overflow-wrap: anywhere; }
.pb-note .pb-tx > * { display: block; }
.pb-noteicon { flex: none; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--c); color: #fff; }
.pb-dev { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; }
.pb-dev > .pb-tx > b { font-weight: 500; }
.pb-dev + .pb-dev, .pb-dev + div > .pb-dev:first-child { border-top: 1px solid var(--pb-line); }

/* Ablauf einer Routine */
.pb-plan { max-width: 640px; margin: 0 auto; }
.pb-ask { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 18px; border-radius: 16px; background: var(--pb-soft); }
.pb-ask > :first-child { flex: none; }
.pb-ask > span:nth-child(2) { flex: 1; min-width: 0; line-height: 1.35; }
.pb-ask > input { flex: none; width: auto; min-width: 104px; text-align: center; font-weight: 600; }
.pb-at { --z: #d97706; display: grid; grid-template-columns: 74px 26px minmax(0, 1fr); column-gap: 8px; }
.pb-at.pb-first { --z: #0d9488; }
.pb-at.pb-last { --z: #64748b; }
.pb-time { padding-top: 3px; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pb-time small { display: block; color: var(--pb-muted); font-size: 12.5px; font-weight: 400; }
.pb-rail { position: relative; display: grid; justify-items: center; align-content: start; }
.pb-rail::before { content: ""; position: absolute; top: 0; bottom: 0; width: 2px; background: color-mix(in srgb, var(--z) 45%, transparent); }
.pb-at:first-child .pb-rail::before { top: 12px; }
.pb-last .pb-rail::before { bottom: auto; height: 12px; }
.pb-pause .pb-rail::before { background: repeating-linear-gradient(var(--pb-muted) 0 4px, transparent 4px 9px); opacity: .6; }
.pb-dot { position: relative; margin-top: 5px; width: 16px; height: 16px; border-radius: 50%; background: var(--z); box-shadow: 0 0 0 4px var(--pb-card); }
.pb-what { min-width: 0; padding: 2px 0 18px; overflow-wrap: anywhere; }
.pb-what > b { font-size: 16px; }
.pb-pause .pb-what { padding: 4px 0 16px; color: var(--pb-muted); font-size: 14px; line-height: 1.4; }
.pb-act { display: flex; align-items: center; gap: 10px; margin-top: 10px; line-height: 1.35; }
.pb-act small { display: block; color: var(--pb-muted); font-size: 13px; }
.pb-act.pb-skip { opacity: .62; }
.pb-act.pb-skip b { text-decoration: line-through; }
.pb-check { display: flex; gap: 8px; margin-top: 8px; padding: 8px 11px; border-radius: 12px; background: var(--pb-soft); font-size: 14px; line-height: 1.4; }
.pb-check svg { flex: none; margin-top: 1px; color: var(--pb-muted); }
.pb-check.pb-no { background: color-mix(in srgb, var(--pb-red) 10%, var(--pb-card)); }
.pb-check.pb-no svg, .pb-stops svg { color: var(--pb-red); }
.pb-stops { margin-top: 6px; padding: 14px; border: 1px solid color-mix(in srgb, var(--pb-red) 35%, var(--pb-line)); border-radius: 16px; background: color-mix(in srgb, var(--pb-red) 7%, var(--pb-card)); }
.pb-stops > b { display: block; margin-bottom: 6px; }
.pb-stops > div { display: flex; gap: 10px; padding: 4px 0; font-size: 14.5px; line-height: 1.4; overflow-wrap: anywhere; }
.pb-stops svg { flex: none; }
.pb-stops > p { margin: 8px 0 0; }

.pb-rules > :last-child { margin-bottom: 14px; }

/* Inhalt einer Meldung: Vorschau, Textfeld mit Bausteinen, Auswahl. --k ist die Farbe des Bausteins */
.pb-note .pb-tx { min-width: 0; line-height: 1.4; }
.pb-note .pb-tx > span { white-space: pre-line; }
.pb-form .pb-note { margin-top: 0; }
.pb-top { flex: none; padding: 0 22px 10px; }
.pb-top .pb-note { max-width: none; margin: 0; max-height: 30vh; overflow-y: auto; }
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
.pb-opt .pb-chips { margin-top: 10px; }
.pb-optrow { display: flex; align-items: center; gap: 10px; }
.pb-optrow .pb-tx { flex: 1; min-width: 0; }
.pb-pal { display: grid; gap: 12px; }
.pb-pal .pb-chips { margin-top: 6px; }
.pb-pal .pb-chip { border-color: color-mix(in srgb, var(--k) 40%, var(--pb-line)); }
.pb-pal .pb-chip svg { color: color-mix(in srgb, var(--k) 70%, var(--pb-text)); }

/* Eine Routine ersetzt die Standardmeldung: ausgegraut in der Liste */
.pb-instead { display: flex; align-items: flex-start; gap: 6px; margin-top: 4px; color: var(--pb-muted); font-size: 13px; line-height: 1.35; }
.pb-instead svg { flex: none; margin-top: 1px; opacity: .7; }

/* Ablauf aller Routinen und Meldungen: jede Zeile nennt ihre Herkunft */
.pb-asks { display: grid; gap: 8px; margin-bottom: 18px; }
.pb-asks .pb-ask { margin: 0; }
.pb-part { margin-top: 12px; }
.pb-what > .pb-part:first-child { margin-top: 0; }
.pb-from { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.pb-src { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 3px 10px 3px 8px; border-radius: 12px; background: color-mix(in srgb, var(--s) 20%, var(--pb-card)); font-size: 13.5px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.pb-src svg { flex: none; color: color-mix(in srgb, var(--s) 70%, var(--pb-text)); }
.pb-srcs { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 4px; }
.pb-stops .pb-src svg { color: color-mix(in srgb, var(--s) 70%, var(--pb-text)); }
.pb-stops + .pb-check { margin-top: 12px; }

/* Statistik */
.pb-choose { display: grid; gap: 10px; }
.pb-choose .pb-seg { max-width: none; }
.pb-choose .pb-seg:last-child { grid-auto-columns: auto; }
.pb-choose .pb-seg:last-child button { flex-direction: row; min-height: 44px; white-space: nowrap; }
.pb-hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; min-height: 74px; margin: 12px 2px 8px; }
.pb-hero b { display: block; font-size: 40px; line-height: 1.1; letter-spacing: -.02em; }
.pb-hero b small { font-size: 20px; letter-spacing: 0; }
.pb-hero span { color: var(--pb-muted); font-size: 14.5px; line-height: 1.3; }
.pb-delta { flex: none; max-width: 48%; text-align: right; }
.pb-delta strong { display: block; font-size: 16px; font-weight: 600; }
.pb-plot { border-radius: 8px; touch-action: pan-y; cursor: crosshair; user-select: none; -webkit-user-select: none; }
.pb-plot svg { display: block; width: 100%; overflow: visible; }
.pb-plot text { fill: var(--pb-muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.pb-lines line { stroke: var(--pb-line); }
.pb-lines .pb-floor { stroke: color-mix(in srgb, var(--pb-text) 30%, transparent); }
.pb-mean { stroke: var(--pb-muted); stroke-width: 1.5; stroke-dasharray: 6 4; }
.pb-bars path { fill: var(--c); transition: opacity .18s; }
.pb-bars.pb-on path:not(.pb-hit) { opacity: .38; }
.pb-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 10px; margin: 18px 0; }
.pb-facts > div { min-width: 0; padding: 10px 12px; border: 1px solid var(--pb-line); border-radius: 16px; overflow-wrap: anywhere; }
.pb-facts b { display: block; font-size: 17px; }
.pb-facts span { display: block; color: var(--pb-muted); font-size: 13px; line-height: 1.3; }

/* Protokoll */
.pb-sums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
.pb-sums > button { position: relative; min-width: 0; min-height: 44px; padding: 10px 26px 10px 14px; border: 1px solid var(--pb-line); border-radius: 16px; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; transition: transform .1s ease-out, background .15s; }
.pb-sums > button:active { transform: scale(.97); background: var(--pb-soft); }
.pb-sums > button::after { content: ""; position: absolute; right: 14px; top: 50%; width: 7px; height: 7px; margin-top: -4px; border: solid var(--pb-muted); border-width: 2px 2px 0 0; rotate: 45deg; }
@media (hover: hover) { .pb-sums > button:hover { background: var(--pb-soft); } }
.pb-sums b { display: block; font-size: 19px; font-variant-numeric: tabular-nums; }
/* Die Leiste klebt beim Scrollen oben (Wunsch des Nutzers). Erst dann liegt mattes Glas dahinter: vorher sähe man es auf dem Verlauf des Fensters */
.pb-mark { display: block; height: 1px; margin-bottom: -1px; }
.pb-filter { position: sticky; top: calc(-1 * var(--pb-dt)); z-index: 2; display: flex; align-items: center; gap: 10px; margin: -8px -22px 0; padding: 8px 22px; border-bottom: 1px solid transparent; }
.pb-seek { flex: 1; min-width: 120px; }
.pb-seek .pb-search { margin: 0; background: var(--pb-card); }
.pb-selects { display: contents; }
.pb-filter, .pb-seek { transition: border-color .2s; }
.pb-filter.pb-stuck { border-color: var(--pb-line); background: var(--pb-glass); -webkit-backdrop-filter: blur(18px) saturate(1.6); backdrop-filter: blur(18px) saturate(1.6); }
@media (prefers-reduced-transparency: reduce) { .pb-filter.pb-stuck, .pb-stuck .pb-seek { background: color-mix(in srgb, var(--c) 12%, var(--pb-card)) !important; } }
.pb-selects .pb-select { max-width: 190px; font-size: 14px; }
.pb-programs { display: contents; }
.pb-sort { display: none; }
.pb-log { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.pb-log th { padding: 0; text-align: left; font-weight: 600; }
.pb-log th button { min-height: 44px; padding: 0 6px; border: 0; background: none; color: var(--pb-muted); font-size: 13px; font-weight: 600; white-space: nowrap; }
.pb-log th[aria-sort] button { color: var(--pb-text); }
.pb-log th[aria-sort="descending"] button::after { content: " ↓"; }
.pb-log th[aria-sort="ascending"] button::after { content: " ↑"; }
.pb-log td { height: 48px; padding: 6px; border-top: 1px solid var(--pb-line); overflow-wrap: anywhere; }
.pb-log :is(.pb-c-duration, .pb-c-energy, .pb-c-water, .pb-c-emptied) { text-align: right; white-space: nowrap; }
.pb-log td.pb-c-finished { white-space: nowrap; }
.pb-log td.pb-c-emptied { color: var(--pb-muted); }
.pb-nowater .pb-c-water { display: none; }
.pb-aborted { color: light-dark(#b45309, #fbbf24); font-weight: 600; }

/* Bereiche und Ordnen */
.pb-frame { padding: 10px 14px 14px; border: 1.5px solid var(--pb-line); border-radius: 26px; }
section + .pb-frame { margin-top: 18px; }
.pb-fh { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0 4px 6px; }
.pb-fh h2 { flex: 1; min-width: 0; font-size: 17px; font-weight: 600; overflow-wrap: anywhere; }
.pb-grid { position: relative; }
.pb-content:not(.pb-ordering) .pb-move, .pb-ordering .pb-tl .pb-ib:not(.pb-move) { display: none; }
.pb-ordering .pb-frame { border: 2px dashed color-mix(in srgb, var(--pb-accent) 55%, transparent); padding: 9.5px 13.5px 13.5px; }
.pb-ordering .pb-tile > .pb-btn { pointer-events: none; opacity: .5; }
.pb-move { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.pb-tile.pb-lift { position: relative; z-index: 3; box-shadow: 0 18px 40px rgba(0, 0, 0, .35); }
.pb-lift .pb-move { cursor: grabbing; }
.pb-sorting::before { content: ""; position: absolute; left: var(--h-left); top: var(--h-top); width: var(--h-width); height: var(--h-height); border: 2px dashed var(--pb-accent); border-radius: 22px; background: color-mix(in srgb, var(--pb-accent) 10%, transparent); }

/* Fenster "Gerät" */
.pb-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 44px; }
.pb-cols h3 { margin-top: 20px; }
.pb-cols > div > h3:first-child { margin-top: 4px; }
.pb-set { display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 8px 0; border-bottom: 1px solid var(--pb-line); }
.pb-set:last-child { border-bottom: 0; }
.pb-set > b { flex: 1; min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
.pb-val { min-width: 0; color: var(--pb-muted); text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.pb-set > .pb-val { max-width: 60%; }
.pb-num { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pb-num input[type="range"] { width: 130px; height: 44px; margin: 0; accent-color: var(--pb-accent); }
.pb-num input[type="number"] { width: 72px; height: 44px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 12px; background: var(--pb-card); text-align: center; font-size: 16px; }
/* Selbst gezeichnet: das iPhone gibt eigenen Auswahlfeldern sonst nur 28 px Höhe und einen dunklen Pfeil. Das Grau des Pfeils passt zu hell und dunkel */
.pb-select { min-width: 0; max-width: 55%; min-height: 44px; margin: 0; padding: 0 36px 0 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 22px; background: var(--pb-card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23808893' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9.5l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center / 18px; font-size: 16px; text-align: left; text-overflow: ellipsis; -webkit-appearance: none; appearance: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.pb-select:disabled { cursor: default; }
.pb-select.pb-wide { width: 100%; max-width: none; font-size: 16px; }
.pb-set :is(input, select, .pb-tg):disabled { opacity: .45; }
.pb-more { margin-top: 12px; }
.pb-db .pb-notice { margin-bottom: 12px; }
.pb-db .pb-hint { margin: 10px 0; }

/* Bewegung: eigener Schalter je Maschine */
.pb-spin { transform-box: view-box; transform-origin: 100px 100px; }
.pb-cloth { transform-box: view-box; }
.pb-tile { --d: 2.6s; }
.pb-warm, .pb-crease { --d: 7s; }
:is(.pb-run, .pb-crease) .pb-spin { animation: pb-rot var(--d) linear infinite; }
:is(.pb-run, .pb-crease) .pb-cloth { animation: pb-tumble var(--d) linear infinite; animation-delay: calc(var(--d) * var(--p)); }
.pb-run .pb-water { animation: pb-wave 2.4s linear infinite; }
.pb-run .pb-bubble { animation: pb-bubble 2.6s ease-in infinite; }
:is(.pb-done, .pb-crease) :is(.pb-water, .pb-bubble) { display: none; }
.pb-still .pb-drum * { animation: none !important; }
@keyframes pb-rot { to { transform: rotate(360deg); } }
@keyframes pb-tumble { 22% { transform: translate(-44px, -22px) rotate(70deg); } 42% { transform: translate(-34px, -76px) rotate(140deg); } 52% { transform: translate(-4px, -84px) rotate(180deg); } 70% { transform: translate(24px, -14px) rotate(265deg); } 85% { transform: translate(16px, 4px) rotate(320deg); } 100% { transform: rotate(360deg); } }
@keyframes pb-wave { to { transform: translateX(-80px); } }
@keyframes pb-bubble { 20% { opacity: .8; } 100% { transform: translateY(-46px); opacity: 0; } }

/* Dialog */
.pb-dlg { width: min(1080px, calc(100vw - 40px)); height: min(840px, calc(100dvh - 40px)); max-width: none; max-height: none; padding: 0; border: 0; border-radius: 22px; background: var(--pb-card); color: var(--pb-text); overflow: hidden; box-shadow: 0 20px 60px rgba(0, 0, 0, .35); }
.pb-dlg[open] { display: flex; flex-direction: column; }
/* fit-content, nicht auto: auto streckt einen <dialog> über die ganze Höhe */
.pb-dlg.pb-small { width: min(400px, calc(100vw - 32px)); height: fit-content; max-height: calc(100dvh - 32px); }
.pb-dlg::backdrop { background: rgba(8, 14, 18, .5); }
/* Kopf jedes Fensters: Symbol, Name und Knöpfe überall am selben Ort (Wunsch des Nutzers), auch neben dem Stift oder einem langen Namen. Darum oben ausgerichtet und ohne Ausnahme für einzelne Fenster */
.pb-dh { --g: 12px; flex: none; display: flex; align-items: flex-start; gap: var(--g); padding: 14px 16px 10px 22px; }
.pb-dh > .pb-sym { margin-top: 4px; }
.pb-dh > .pb-ib + .pb-ib { margin-left: calc(var(--pb-gap) - var(--g)); }
.pb-headtx { flex: 1; min-width: 0; min-height: 44px; display: grid; align-content: start; outline: 0; }
.pb-headtx:has(> .pb-where:empty) { align-content: center; }
.pb-where { display: block; color: var(--pb-muted); font-size: 13px; }
.pb-name:has(input) + .pb-where { display: none; }
/* Fenster eines Geräts: derselbe Verlauf wie auf seiner Kachel (Entscheid des Nutzers). Nebentexte dunkler, damit sie darauf lesbar bleiben */
.pb-dlg.pb-hue {
  --pb-muted: color-mix(in srgb, var(--secondary-text-color, #5d6572) 55%, var(--pb-text));
  --pb-soft: color-mix(in srgb, var(--pb-text) 7%, transparent);
  /* Derselbe Verlauf, durchscheinend, für eine Leiste am oberen Rand */
  --pb-glass: linear-gradient(100deg, color-mix(in srgb, color-mix(in srgb, var(--c) 21%, var(--pb-card)) 84%, transparent), color-mix(in srgb, var(--pb-card) 84%, transparent) 75%);
  border: 1px solid color-mix(in srgb, var(--c) 30%, var(--pb-line)); background: linear-gradient(100deg, color-mix(in srgb, var(--c) 22%, var(--pb-card)) 0%, var(--pb-card) 70%);
}
.pb-dh h2 { font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.pb-name { min-width: 0; display: flex; align-items: center; gap: 6px; }
.pb-name h2 { flex: 0 1 auto; }
/* Der Stift behält 44 px Tippfläche, macht die Zeile aber nicht höher */
.pb-name .pb-ib { margin-block: -12px; background: none; }
.pb-name .pb-input { max-width: 420px; font-size: 18px; font-weight: 600; }
.pb-name .pb-sub { margin-top: 4px; }
.pb-db { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; --pb-dt: 6px; padding: var(--pb-dt) 22px 20px; }
.pb-df { flex: none; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 22px; border-top: 1px solid var(--pb-line); }
.pb-left { margin-right: auto; }
.pb-prev { max-width: 360px; }
.pb-pane .pb-flow { max-width: none; margin: 0; }
/* Reiter stehen fest zwischen Kopf und Inhalt, nur der Inhalt rollt */
.pb-tabs { flex: none; padding: 6px 22px 8px; }
.pb-seg { position: relative; max-width: 540px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 2px; padding: 3px; border-radius: 14px; background: var(--pb-soft); isolation: isolate; user-select: none; -webkit-user-select: none; }
.pb-seg button { display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; min-height: 44px; padding: 0 6px; border: 0; border-radius: 11px; background: none; color: color-mix(in srgb, var(--pb-text) 72%, transparent); font-size: 13.5px; transition: color .22s ease; }
.pb-seg button:hover { color: var(--pb-text); }
.pb-seg button[aria-selected="true"] { color: var(--pb-accent); font-weight: 500; touch-action: pan-y; }
.pb-seg:not(.pb-dragging) button:active { transform: scale(.97); }
.pb-seg.pb-dragging button[aria-selected="true"]:not(.pb-near) { color: var(--pb-muted); font-weight: 400; }
.pb-seg.pb-dragging .pb-near { color: var(--pb-accent); }
.pb-pill { position: absolute; z-index: -1; top: 3px; bottom: 3px; left: 0; border-radius: 11px; background: var(--primary-background-color, #fafafa); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pb-text) 7%, transparent); pointer-events: none;
  transition: transform .46s cubic-bezier(.3, 1.35, .5, 1), width .46s cubic-bezier(.3, 1.35, .5, 1), opacity .46s ease; }
.pb-pill.pb-go { opacity: .8; }
@media (prefers-reduced-motion: reduce) { .pb-pill, .pb-seg button { transition: none; } }
.pb-row { display: flex; align-items: center; gap: 12px; padding: 12px 0; }
.pb-pane > * + *:not(.pb-flow, .pb-flow + *) { border-top: 1px solid var(--pb-line); }
.pb-extra { padding: 0 0 12px 4px; }
.pb-extra .pb-block { border-top: 1px solid var(--pb-line); margin-top: 12px; }
.pb-why { margin-bottom: 8px; line-height: 1.45; }
.pb-lead { padding: 12px 0; line-height: 1.5; }
/* Welches Gerät: Farbe, Symbol und Name wie auf seiner Kachel */
.pb-of { display: flex; align-items: center; gap: 6px; width: fit-content; max-width: 100%; margin: 5px 0 3px; padding: 3px 10px 3px 4px; border-radius: 99px; background: color-mix(in srgb, var(--c) 20%, var(--pb-card)); font-size: 13.5px; font-weight: 600; }
.pb-of > span:first-child { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--c); color: #fff; }
.pb-badge { flex: none; width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; background: color-mix(in srgb, var(--z, var(--pb-accent)) 15%, var(--pb-card)); color: color-mix(in srgb, var(--z, var(--pb-accent)) 80%, var(--pb-text)); }
.pb-tg { position: relative; flex: none; width: 46px; height: 28px; padding: 3px; border: 0; border-radius: 20px; background: color-mix(in srgb, var(--pb-text) 38%, var(--pb-card)); transition: background .2s; }
.pb-tg::before { content: ""; position: absolute; inset: -8px 0; }
.pb-tg::after { content: ""; display: block; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, .3); transition: transform .25s cubic-bezier(.3, 1.3, .5, 1); }
.pb-tg[aria-checked="true"] { background: light-dark(#0f766e, #14a394); }
.pb-tg[aria-checked="true"]::after { transform: translateX(18px); }
.pb-section { padding: 10px 0; }
.pb-ch { display: block; margin-bottom: 6px; color: var(--pb-muted); font-size: 13px; font-weight: 600; }
.pb-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.pb-chip { min-height: 44px; max-width: 100%; padding: 6px 14px; border: 1px solid var(--pb-line); border-radius: 22px; background: var(--pb-card); display: inline-flex; align-items: center; gap: 7px; text-align: left; overflow-wrap: anywhere; transition: transform .12s; }
.pb-chip > span:last-child { min-width: 0; }
.pb-chip:is([aria-checked="true"], [aria-pressed="true"]) { border-color: var(--pb-accent); background: color-mix(in srgb, var(--pb-accent) 13%, var(--pb-card)); color: var(--pb-accent); font-weight: 600; }
.pb-chip.pb-missing { border-style: dashed; border-color: var(--pb-red); color: var(--pb-red); }
.pb-swatch { width: 44px; height: 44px; padding: 0; border: 4px solid var(--pb-card); border-radius: 50%; background: var(--s); box-shadow: 0 0 0 1px var(--pb-line); }
.pb-swatch[aria-checked="true"] { box-shadow: 0 0 0 3px var(--s); }
.pb-input { width: 100%; min-height: 44px; padding: 0 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 12px; background: var(--pb-card); font-size: 16px; }
.pb-field { display: block; padding: 10px 0 4px; }
.pb-times { display: flex; align-items: center; gap: 10px; }
.pb-times .pb-input { flex: 0 1 152px; min-width: 0; }
.pb-actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 0; }
.pb-atend { justify-content: flex-end; }
.pb-stepper, .pb-tone, .pb-volume { display: flex; align-items: center; gap: 8px; }
.pb-volume { gap: 12px; }
.pb-volume input[type="range"] { flex: 1; min-width: 0; height: 44px; margin: 0; accent-color: var(--pb-accent); }
.pb-stepper input, .pb-volume input[type="number"] { flex: none; width: 64px; height: 44px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 12px; background: var(--pb-card); text-align: center; font-size: 16px; appearance: textfield; }
.pb-stepper input::-webkit-inner-spin-button, .pb-volume input::-webkit-inner-spin-button { display: none; }
.pb-search { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; padding-left: 14px; border: 1px solid color-mix(in srgb, var(--pb-text) 30%, var(--pb-card)); border-radius: 22px; color: var(--pb-muted); }
.pb-search:focus-within { outline: 2px solid var(--pb-accent); outline-offset: 1px; }
.pb-search input { flex: 1; min-width: 0; height: 42px; border: 0; outline: 0; background: none; color: var(--pb-text); font-size: 16px; }
/* Filter der Auswahl: ohne Rand, damit sie sich von den Einträgen abheben; am Telefon eine Zeile zum Wischen */
.pb-groups { margin-bottom: 8px; }
.pb-groups .pb-chip { border-color: transparent; background: var(--pb-soft); font-size: 13px; }
.pb-groups .pb-chip[aria-checked="true"] { border-color: transparent; background: var(--pb-accent); color: var(--pb-on-accent); }
.pb-chosen { position: relative; z-index: 1; padding: 2px 2px 10px; }
.pb-hits { max-height: 230px; overflow: auto; padding: 2px; }

/* Ablauf */
.pb-flow { max-width: 640px; margin: 0 auto; }
.pb-step { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px; border: 1px solid var(--pb-line); border-radius: 16px; background: var(--pb-card); }
:is(.pb-step, .pb-chips) + .pb-step { margin-top: 10px; }
.pb-group { padding: 12px; border: 1.5px solid color-mix(in srgb, var(--z) 55%, var(--pb-card)); border-radius: 22px; background: color-mix(in srgb, var(--z) 6%, var(--pb-card)); }
.pb-group > .pb-step { padding: 0 0 8px; border: 0; background: none; }
.pb-group > .pb-step > .pb-form { padding: 4px 4px 0; }
.pb-in { margin-left: 4px; padding-left: 14px; border-left: 3px solid var(--z); }
.pb-again { display: flex; align-items: center; gap: 8px; margin-top: 6px; color: color-mix(in srgb, var(--z) 70%, var(--pb-text)); font-size: 13px; font-weight: 600; }
.pb-plus.pb-drop button > span { width: 100%; height: 8px; border: 0; border-radius: 8px; background: var(--pb-accent); }
.pb-plus.pb-drop button { width: 100%; }
.pb-plus.pb-drop svg { display: none; }
:is(.pb-step, .pb-group).pb-drag { position: relative; z-index: 2; box-shadow: 0 10px 30px rgba(0, 0, 0, .25); opacity: .88; transform-origin: 20px 34px; }
/* Beim Ziehen nur die Kopfzeile: sonst müsste man eine Gruppe an ihrem ganzen Inhalt vorbeiziehen */
.pb-drag :is(.pb-form, .pb-in, .pb-again) { display: none; }
/* Die gezogene Karte ist schmaler: rechts bleibt sichtbar, wo sie hinkommt */
.pb-group:has(.pb-drop) { border-color: var(--pb-accent); box-shadow: 0 0 0 2px var(--pb-accent); }
.pb-openstep { border-color: color-mix(in srgb, var(--z, var(--pb-accent)) 60%, var(--pb-card)); }
.pb-form { flex: 0 0 100%; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.pb-acts { display: flex; gap: var(--pb-gap); }
.pb-grip { flex: none; width: 32px; height: 44px; margin: 0 -6px 0 -8px; padding: 0; border: 0; display: grid; place-items: center; background: none; color: var(--pb-muted); cursor: grab; touch-action: none; }
.pb-lab { margin: 16px 0 6px; color: var(--pb-muted); font-size: 13px; font-weight: 700; }
.pb-plus { display: flex; flex-direction: column; align-items: center; }
.pb-plus::before, .pb-plus::after { content: ""; width: 2px; height: 9px; background: var(--pb-line); }
.pb-plus button { width: 44px; height: 44px; margin: -6px 0; padding: 0; border: 0; display: grid; place-items: center; background: none; }
.pb-plus button span { display: grid; place-items: center; }
.pb-plus button > span { width: 28px; height: 28px; border: 1.5px dashed var(--pb-accent); border-radius: 50%; color: var(--pb-accent); }
.pb-gap { padding: 10px 0; }
.pb-pick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px; border-radius: 16px; background: color-mix(in srgb, var(--pb-accent) 7%, var(--pb-card)); }
.pb-pick > button:not(.pb-btn) { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 10px; border: 1px solid var(--pb-line); border-radius: 14px; background: var(--pb-card); text-align: left; }
.pb-pick b, .pb-pick .pb-sub { display: block; }
.pb-cond { padding: 0; gap: 0; }
.pb-cond button { min-width: 40px; min-height: 42px; padding: 6px 4px 6px 14px; display: flex; align-items: center; gap: 7px; border: 0; background: none; text-align: left; }
.pb-cond button + button { padding: 0 10px; justify-content: center; color: var(--pb-muted); }
.pb-todo { color: var(--pb-red); }
.pb-end { padding: 4px 0; text-align: center; }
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
  .pb-name { gap: 0; }
  .pb-name .pb-ib { margin-inline: -4px -8px; }
  .pb-tabs { padding: 4px 16px 8px; }
  .pb-db { --pb-dt: 4px; padding: var(--pb-dt) 16px 16px; }
  .pb-top { padding: 0 16px 10px; }
  .pb-df { flex-wrap: wrap; padding: 12px 16px; }
  .pb-df .pb-btn { flex: 1; }
  .pb-df .pb-left { flex: 1 0 100%; }
  .pb-cols { grid-template-columns: minmax(0, 1fr); }
  .pb-cols > div + div > h3:first-child { margin-top: 20px; }
  .pb-frame { padding: 6px 10px 10px; }
  .pb-ordering .pb-frame { padding: 5.5px 9.5px 9.5px; }
  .pb-num input[type="range"] { width: 104px; }
  .pb-sums { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  /* Nur die Suche klebt, sonst bliebe auf dem Telefon zu wenig Platz für die Liste */
  .pb-filter { display: contents; }
  .pb-seek { position: sticky; top: calc(-1 * var(--pb-dt)); z-index: 2; margin: -8px -16px 0; padding: 8px 16px; border-bottom: 1px solid transparent; }
  .pb-seek .pb-search { border-radius: 24px; }
  .pb-seek input { height: 46px; }
  .pb-stuck .pb-seek { border-color: var(--pb-line); background: var(--pb-glass); -webkit-backdrop-filter: blur(18px) saturate(1.6); backdrop-filter: blur(18px) saturate(1.6); }
  .pb-selects { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 2px 0 14px; }
  .pb-groups { overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .pb-groups .pb-chips { flex-wrap: nowrap; width: max-content; }
  .pb-selects .pb-select { width: 100%; max-width: none; min-height: 48px; border-radius: 24px; font-size: 16px; }
  .pb-sort { display: block; }
  .pb-log, .pb-log tbody { display: block; }
  .pb-log thead, .pb-log td.pb-c-emptied { display: none; }
  .pb-log tr { display: grid; grid-template: "p e w" auto "f d d" auto / minmax(0, 1fr) auto auto; gap: 2px 12px; padding: 11px 2px; border-top: 1px solid var(--pb-line); }
  .pb-log td { height: auto; padding: 0; border: 0; }
  .pb-log td.pb-c-program { grid-area: p; font-size: 15px; font-weight: 600; }
  .pb-log td.pb-c-energy { grid-area: e; }
  .pb-log td.pb-c-water { grid-area: w; }
  .pb-log td:is(.pb-c-finished, .pb-c-duration) { color: var(--pb-muted); font-size: 13px; }
  .pb-log td.pb-c-finished { grid-area: f; }
  .pb-log td.pb-c-duration { grid-area: d; }
  .pb-log td.pb-c-duration::before { content: attr(data-label) " "; }
  .pb-in { margin-left: 0; padding-left: 8px; }
  .pb-group .pb-pick { grid-template-columns: minmax(0, 1fr); }
  .pb-seg button { flex-direction: column; gap: 2px; min-height: 52px; font-size: 12px; }
  .pb-choose .pb-seg:last-child { gap: 0; }
  .pb-flow .pb-step[data-step] > .pb-acts, .pb-group > .pb-step > .pb-acts, .pb-flow > .pb-step[data-id] > .pb-acts { width: 100%; justify-content: flex-end; }
}
/* Reicht die Breite nicht für Namen und Knöpfe, rücken die Knöpfe neben die Trommel, damit der Name die ganze Zeile hat */
.pb-tile:has(> .pb-knobs) { container-type: inline-size; }
@container (max-width: 380px) {
  .pb-knobs { flex-wrap: wrap; justify-content: flex-end; row-gap: 14px; position: relative; z-index: 1; pointer-events: none; }
  .pb-knobs > .pb-tx { flex-basis: calc(100% - 60px); }
  .pb-knobs > .pb-ib { pointer-events: auto; }
  .pb-knobs + .pb-ringrow { margin-top: -58px; gap: 12px; }
  .pb-knobs + .pb-ringrow > .pb-info { padding-top: 54px; }
  /* Drei Knöpfe brauchen 188 px, die Trommel nimmt den Rest */
  .pb-knobs + .pb-ringrow > .pb-ring { width: min(136px, calc(100cqw - 200px)); height: auto; aspect-ratio: 1; }
  .pb-knobs + .pb-ringrow .pb-drum { inset: 10.3%; }
}
/* Sehr schmal: die Knöpfe haben eine eigene Zeile */
@container (max-width: 295px) {
  .pb-knobs + .pb-ringrow { margin-top: 0; }
  .pb-knobs + .pb-ringrow > .pb-info { padding-top: 0; }
  .pb-knobs + .pb-ringrow > .pb-ring { width: 112px; }
}
@media (max-width: 380px) { .pb-head { gap: 4px; } .pb-menu { margin-right: -4px; } .pb-head h1 { margin-left: 2px; font-size: 18px; } .pb-logo svg { width: 30px; height: 30px; } }
/* Neben Stift, Knopf und X muss "Waschmaschine" auf eine Zeile passen */
@media (max-width: 380px) { .pb-dh h2 { font-size: 17px; } }
@media (max-width: 370px) { .pb-dh { padding-inline: 12px; } }
@media (max-width: 360px) { .pb-ringrow { flex-wrap: wrap; } .pb-pick { grid-template-columns: minmax(0, 1fr); } }
`;
