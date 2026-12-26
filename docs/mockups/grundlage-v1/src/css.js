// Ergänzt base/styles.js um alles, was es im V-ZUG Panel nicht gibt
const EXTRA = `
:host { --pb-dry: light-dark(#c2410c, #fb923c); --pb-wet: light-dark(#1d4ed8, #7db0ff); --pb-lost: light-dark(#64748b, #a3aebc); --pb-good: light-dark(#2f7d3b, #7ccf86); }
.pb-pic { display: block; width: 100%; height: 100%; object-fit: cover; background: var(--pb-soft); }
.pb-latin { font-style: italic; }
.pb-shell { flex: 1; min-height: 0; display: flex; }
.pb-side-nav { flex: none; width: 216px; padding: 10px 8px; border-right: 1px solid var(--pb-line); background: var(--pb-card); display: grid; align-content: start; gap: 2px; }
.pb-side-nav b { padding: 8px 12px 14px; font-size: 17px; font-weight: 600; }
.pb-side-nav button { display: flex; align-items: center; gap: 16px; min-height: 44px; padding: 0 12px; border: 0; border-radius: 10px; background: none; text-align: left; font-weight: 500; }
.pb-side-nav button[aria-current] { background: color-mix(in srgb, var(--pb-accent) 13%, transparent); color: var(--pb-accent); }
.pb-side-nav button:disabled { opacity: .55; }
.pb-main { flex: 1; min-width: 0; display: flex; flex-direction: column; container: main / inline-size; --pb-px: 20px; }
.pb-logo { width: 40px; height: 40px; margin: 0; border-radius: 12px; overflow: hidden; }
.pb-needs { display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 14px; }
.pb-needs .pb-chip b { font-variant-numeric: tabular-nums; }
.pb-chip.pb-warn:not([aria-checked="true"]) { color: var(--pb-dry); border-color: color-mix(in srgb, var(--pb-dry) 45%, var(--pb-line)); }
/* Zustand: Farbe, Symbol und Wort, nie nur Farbe */
.pb-tile { --state: var(--pb-good); }
.pb-s-dry { --state: var(--pb-dry); } .pb-s-wet { --state: var(--pb-wet); } .pb-s-lost { --state: var(--pb-lost); }
.pb-tile .pb-state { color: var(--state); font-size: 14px; }
.pb-tile h3 { line-height: 1.25; }
.pb-tl .pb-ib:not(.pb-move) { background: none; margin: -4px -8px -4px 0; }
.pb-ring { width: 128px; height: 128px; }
.pb-ring path, .pb-ring circle { fill: none; stroke-width: 8; }
.pb-ring .pb-track { stroke: color-mix(in srgb, var(--pb-text) 10%, transparent); }
.pb-ring .pb-zone { stroke: color-mix(in srgb, var(--state) 32%, var(--pb-card)); }
.pb-ring .pb-arc { stroke: var(--state); stroke-linecap: round; }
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
.pb-do.pb-urgent { background: var(--pb-accent); border-color: transparent; color: var(--pb-on-accent); }
.pb-grid { align-items: stretch; }
/* Variante B: Foto oben */
.pb-t-b { overflow: hidden; }
.pb-cover { position: relative; height: 156px; margin: -16px -16px 0; }
.pb-cover .pb-pic { position: absolute; inset: 0; object-position: 50% 46%; }
.pb-cover .pb-state { position: absolute; left: 12px; bottom: 12px; padding: 5px 11px 5px 8px; border-radius: 20px; background: var(--pb-card); }
.pb-shade { position: absolute; inset: auto 0 0; height: 60px; background: linear-gradient(transparent, rgba(0, 0, 0, .18)); }
.pb-t-b .pb-tl { margin: -4px 0 -6px; }
.pb-bline { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; pointer-events: none; }
.pb-bline .pb-bar { flex: 0 0 100%; margin-top: 6px; }
.pb-bline .pb-state { flex: 0 0 100%; }
/* Variante C: Foto links über die ganze Höhe */
.pb-t-c { flex-direction: row; overflow: hidden; gap: 16px; }
.pb-side { flex: none; width: 118px; margin: -16px 0 -16px -16px; }
.pb-side .pb-pic { height: 100%; object-position: 50% 50%; }
.pb-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.pb-t-c .pb-info { pointer-events: none; }
.pb-t-c .pb-per2 { gap: 10px 14px; }
/* Kompakt */
.pb-t-compact { gap: 8px; padding: 12px 14px; }
.pb-t-compact .pb-ring { width: 60px; height: 60px; }
.pb-t-compact .pb-ring .pb-pic { inset: 7px; width: 46px; height: 46px; }
.pb-t-compact .pb-tl { gap: 12px; }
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
.pb-photo > span { position: absolute; inset: auto 6px 6px auto; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--pb-card); color: var(--pb-text); box-shadow: 0 1px 6px rgba(0, 0, 0, .3); }
.pb-duo { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.pb-select.pb-wide { border-radius: 12px; }
.pb-line { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; }
.pb-line + .pb-line { border-top: 1px solid var(--pb-line); }
.pb-line > .pb-tx > b { font-weight: 500; }
.pb-line > .pb-chips { justify-content: flex-end; }
.pb-list { display: grid; }

/* Sensoren und Grenzwerte */
.pb-grouphead { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 18px 0 8px; }
.pb-grouphead h3 { flex: 1 1 200px; font-size: 16px; font-weight: 600; }
.pb-grouphead h3 span { display: block; color: var(--pb-muted); font-size: 13px; font-weight: 400; }
.pb-sens { display: grid; gap: 4px; padding: 12px 14px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); }
.pb-sens + .pb-sens { margin-top: 10px; }
.pb-sens.pb-none { background: none; border-style: dashed; }
.pb-senstop { display: flex; align-items: center; gap: 12px; }
.pb-choice { flex: 1 1 0; min-width: 0; min-height: 52px; display: flex; align-items: center; gap: 10px; padding: 6px 10px 6px 0; border: 0; background: none; text-align: left; }
.pb-choice b, .pb-choice .pb-sub { display: block; overflow-wrap: anywhere; }
.pb-choice > .pb-i:last-child { color: var(--pb-muted); }
.pb-now { flex: none; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
.pb-now:is(.pb-low, .pb-high) { color: var(--pb-dry); } .pb-now.pb-lost { color: var(--pb-lost); }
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
.pb-rowbtn img { width: 48px; height: 48px; border-radius: 12px; }
.pb-count { padding: 10px 2px 4px; color: var(--pb-muted); font-size: 13px; font-weight: 600; }

/* Arten und Bilder */
.pb-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(170px, 46%), 1fr)); gap: 12px; }
.pb-cards > button { min-width: 0; padding: 0 0 10px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); text-align: left; overflow: hidden; transition: transform .12s; }
.pb-cards > button:active { transform: scale(.98); }
.pb-cards > button[aria-pressed="true"] { border-color: var(--pb-accent); box-shadow: 0 0 0 2px var(--pb-accent); }
.pb-cards > button { display: flex; flex-direction: column; align-items: stretch; }
.pb-cards img { aspect-ratio: 1; height: auto; }
.pb-cards b, .pb-cards span { display: block; padding: 0 12px; }
.pb-cards b { margin-top: 9px; font-size: 15px; }
.pb-art { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 26px; align-items: start; }
.pb-art > img { aspect-ratio: 1; border-radius: 22px; }
.pb-art h3 { font-size: 22px; }
.pb-spec { display: grid; gap: 14px; margin: 16px 0; }
.pb-spec > div { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: 10px; }
.pb-care { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--pb-line); }
.pb-drop { display: grid; justify-items: center; gap: 12px; padding: 34px 18px; border: 2px dashed color-mix(in srgb, var(--pb-accent) 55%, transparent); border-radius: 22px; text-align: center; }
.pb-crop { width: min(320px, 100%); aspect-ratio: 1; margin: 0 auto 10px; border-radius: 26px; overflow: hidden; cursor: grab; touch-action: none; }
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
.pb-blockcard + .pb-blockcard, .pb-blockcard + .pb-info2, .pb-block + .pb-blockcard, .pb-row + .pb-blockcard { margin-top: 12px; }
.pb-dlg { overflow: clip; }
.pb-backbtn { margin-right: auto; }
.pb-ring.pb-out .pb-arc { stroke: var(--pb-dry); }
.pb-s-wet .pb-ring.pb-out .pb-arc { stroke: var(--state); }
.pb-pane > div + div:has(> .pb-blockcard:first-child) { border-top: 0 !important; margin-top: 12px; }
.pb-t-c .pb-info { align-content: start; flex: none; }
.pb-pane > .pb-blockcard { border-top: 1px solid var(--pb-line) !important; }
.pb-bh { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 44px; }
.pb-bh h3 { font-size: 16px; font-weight: 600; }
.pb-bh .pb-btn, .pb-bh .pb-link { margin-left: auto; }
.pb-summary { color: var(--pb-text); line-height: 1.55; }
.pb-summary p + p { margin-top: 4px; }
.pb-rule { display: grid; grid-template-columns: 24px minmax(110px, 150px) minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; padding: 10px 0; }
.pb-rule + .pb-rule { border-top: 1px solid var(--pb-line); }
.pb-rule > .pb-i { color: var(--pb-muted); }
.pb-rule .pb-stepper { gap: 6px; } .pb-rule .pb-stepper input { width: 52px; }
.pb-note { border: 1px solid var(--pb-line); background: var(--pb-card); box-shadow: 0 6px 24px rgba(0, 0, 0, .1); max-width: 460px !important; }
.pb-note .pb-shot { flex: none; width: 58px; height: 58px; border-radius: 12px; }
.pb-note .pb-app { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; color: var(--pb-muted); font-size: 12.5px; }
.pb-note .pb-acts2 { display: flex; flex-wrap: wrap; gap: 4px 20px; margin-top: 8px; color: var(--pb-accent); font-weight: 600; }
.pb-top2 { padding: 4px 22px 12px; }
.pb-said { min-height: 84px; }
.pb-tok { --k: #0f766e; cursor: default; }
.pb-group2 { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 68px; padding: 10px 14px; border: 1px solid var(--pb-line); border-radius: 18px; background: var(--pb-card); text-align: left; }
.pb-group2 + .pb-group2 { margin-top: 10px; }
.pb-group2 b { font-size: 16px; }
.pb-matrix { width: 100%; border-collapse: collapse; }
.pb-matrix th { padding: 8px 6px; color: var(--pb-muted); font-size: 13px; font-weight: 600; text-align: center; }
.pb-matrix :is(th, td):first-child { text-align: left; font-weight: 600; }
.pb-matrix td { height: 56px; padding: 6px; border-top: 1px solid var(--pb-line); text-align: center; }
.pb-tick { width: 44px; height: 44px; border: 0; border-radius: 12px; background: none; }
.pb-tick::before { content: ""; display: grid; place-items: center; width: 24px; height: 24px; margin: auto; border: 2px solid color-mix(in srgb, var(--pb-text) 38%, var(--pb-card)); border-radius: 7px; font-size: 16px; line-height: 20px; }
.pb-tick[aria-checked="true"]::before { content: "✓"; border-color: transparent; background: light-dark(#0f766e, #14a394); color: #fff; }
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
.pb-chartbox { position: relative; margin-top: 14px; }
.pb-chartbox svg { width: 100%; overflow: visible; touch-action: pan-y; }
.pb-chartbox text { fill: var(--pb-muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.pb-tip { position: absolute; top: 0; padding: 6px 10px; border-radius: 10px; background: var(--pb-text); color: var(--pb-card); font-size: 13px; pointer-events: none; white-space: nowrap; transform: translateX(-50%); }
.pb-ev { display: flex; gap: 14px; padding: 12px 0; }
.pb-ev + .pb-ev { border-top: 1px solid var(--pb-line); }
.pb-ev time { flex: none; margin-left: auto; color: var(--pb-muted); font-size: 13px; }
.pb-dash { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr)); gap: 14px; align-items: start; }
.pb-slot { position: relative; }
.pb-slot > .pb-ib { position: absolute; z-index: 3; right: -8px; top: -10px; width: 40px; height: 40px; background: var(--pb-accent); color: var(--pb-on-accent); box-shadow: 0 2px 8px rgba(0, 0, 0, .3); }

/* Bedienung des Mockups, gehört nicht zum Produkt */
.pb-mockbtn { position: fixed; z-index: 20; right: 14px; bottom: 14px; min-height: 44px; padding: 0 16px; border: 0; border-radius: 22px; background: #111827; color: #fff; font-weight: 600; box-shadow: 0 6px 20px rgba(0, 0, 0, .35); }
.pb-mockbox .pb-chips { margin-bottom: 4px; }
@container main (max-width: 700px) { .pb-needs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-inline: -14px; padding: 2px 14px; } .pb-needs .pb-chips { flex-wrap: nowrap; } .pb-needs .pb-chip { flex: none; } }
@media (max-width: 480px) { .pb-headacts { gap: 14px; } }
@media (max-width: 860px) { .pb-side-nav { display: none; } .pb-main { --pb-px: 14px; } .pb-two { grid-template-columns: minmax(0, 1fr); } .pb-two > .pb-stick { position: static; } }
@media (max-width: 700px) {
  .pb-art, .pb-hero2 { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .pb-art > img { max-width: 220px; }
  .pb-hero2 > .pb-lefty { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 0 16px; align-items: center; }
  .pb-hero2 > .pb-lefty > .pb-pic { grid-row: span 3; }
  .pb-hero2 > .pb-lefty > .pb-actions { grid-column: 1 / -1; }
  .pb-verdict { margin: 0; }
  .pb-duo { grid-template-columns: minmax(0, 1fr); }
  .pb-limits { grid-template-columns: 74px minmax(0, 1fr) 74px; gap: 0 8px; }
  .pb-rule { grid-template-columns: 24px minmax(0, 1fr) auto; }
  .pb-rule > .pb-chips { grid-column: 1 / -1; grid-row: 2; } .pb-rule > .pb-stepper { grid-column: 1 / -1; }
  .pb-top2 { padding: 0 16px 10px; }
  .pb-idcard > button.pb-photo { width: 88px; height: 88px; }
  .pb-line.pb-wrap { flex-wrap: wrap; } .pb-line.pb-wrap > .pb-tx { flex: 1 0 calc(100% - 48px); } .pb-line.pb-wrap > .pb-stepper { flex: 1; padding: 0 0 8px 48px; } .pb-line.pb-wrap > .pb-chips { width: 100%; justify-content: flex-start; padding-bottom: 6px; }
  .pb-ring { width: 122px; height: 122px; }
  .pb-steps button { font-size: 12.5px; }
}
`;
