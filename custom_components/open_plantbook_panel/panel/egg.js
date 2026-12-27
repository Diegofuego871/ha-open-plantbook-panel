// Easter Egg (Entscheid des Nutzers, "easteregg-v1", Variante A): dreimal auf das Symbol oben links tippen. Eine Giesskanne füllt den Bildschirm bis zur
// Hälfte, im Wasser steht eine Karte mit Name und Version, und Fische schwimmen durch.
// Alles ist gezeichnet und eine Funktion der Zeit seit dem dritten Tippen, ohne CSS-Animation: So läuft es auch bei "Bewegung reduzieren" ganz
// (Wunsch des Nutzers). Man löst es bewusst aus, es endet von selbst, und Daten berührt es nicht.
const V = new URL(import.meta.url).search;
const { h } = await import(`./ui.js${V}`);

const TAU = Math.PI * 2;
// Sekunden: Kanne kommt, kippt, giesst, Wasser steht, Karte steigt auf, Wasser läuft ab, Ende
const T = { can: 0.25, tilt: 1, pour: 1.35, full: 3.7, card: 3.9, drain: 8.9, end: 9.9 };
const STOP = T.full - 0.25; // ab hier kommt kein Wasser mehr nach
const FADE = 0.25; // vorzeitig geschlossen: so lange blendet es aus

const COLORS = { far: "#7dd3fc", top: "#38bdf8", mid: "#0284c7", deep: "#0c4a6e", jet: "#7dd3fc" };
const CAN = { light: "#5eead4", mid: "#0d9488", dark: "#115e59" };
const GOLD = { back: "#c2410c", side: "#f97316", light: "#ffb347", belly: "#fff1d6", fin: "#fb923c" };
const CLOWN = { back: "#dd5a0b", side: "#f97316", light: "#ff9f43", belly: "#ffa94d", fin: "#fb8c1e", stripes: true };
const BLUE = { back: "#1e3a8a", side: "#2563eb", light: "#60a5fa", belly: "#fde047", fin: "#facc15" };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const part = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const out = (x) => 1 - (1 - x) ** 3;
const back = (x) => 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2; // schiesst etwas über das Ziel hinaus
// Zufällig aussehend, aber für dieselbe Nummer immer gleich: sonst flackerte jedes Bild
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const spring = (t, damping, response) => {
  if (t <= 0) return 0;
  const w = TAU / response, d = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(d * t) + ((damping * w) / d) * Math.sin(d * t));
};
const leave = (t) => smooth(part(t, T.drain - 0.15, T.drain + 0.5));

const fillOf = (g, x0, y0, x1, y1, stops) => { const f = g.createLinearGradient(x0, y0, x1, y1); for (const [at, color] of stops) f.addColorStop(at, color); return f; };
const oval = (g, x, y, rx, ry = rx, turn = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, TAU); };
const trace = (g, points) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };

// Spross aus dem Symbol der Integration. grow: 0 bis 1
const LEAVES = [[128, 142, 0.35, "M128 142C128 100 98 74 58 76 58 116 86 144 128 142Z"], [128, 122, 0.55, "M128 122C126 86 154 58 196 58 198 98 168 126 128 122Z"]];
function sprout(g, size, grow, stem, colors) {
  g.save();
  g.scale(size, size);
  g.translate(-128, -140);
  Object.assign(g, { lineCap: "round", strokeStyle: stem, lineWidth: 13 });
  trace(g, [[128, 212], [128, mix(212, 112, clamp(grow * 1.6))]]);
  g.stroke();
  LEAVES.forEach(([x, y, from, path], i) => {
    const k = clamp((grow - from) / 0.45);
    if (!k) return;
    g.save();
    g.translate(x, y);
    g.scale(back(k), back(k));
    g.translate(-x, -y);
    g.fillStyle = colors[i];
    g.fill(new Path2D(path));
    g.restore();
  });
  g.restore();
}

// Fisch von der Seite. size: Länge des Körpers, dir: 1 schwimmt nach rechts. Der Körper schlängelt sich, der Schwanz schwingt nach
function fish(g, x, y, size, dir, t, look, { speed, blink = false, turn = 0 }) {
  const L = size, H = 0.27 * L;
  const sway = (p) => Math.sin(t * speed - p * 3.6) * L * 0.045 * p * p; // p: 0 Kopf, 1 Schwanz
  const [w1, w2] = [Math.sin(t * speed - 4.4), Math.sin(t * speed - 5.4)];
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.rotate(turn);
  const fin = fillOf(g, -L * 0.95, 0, -L * 0.3, 0, [[0, `${look.fin}77`], [1, look.side]]);

  // Schwanzflosse
  const bx = -L * 0.47, by = sway(1), q = L * (0.86 + 0.14 * w1);
  g.fillStyle = fin;
  g.beginPath();
  g.moveTo(bx + L * 0.05, by - H * 0.16);
  g.bezierCurveTo(bx - 0.12 * q, by - H * 0.3, bx - 0.26 * q, by - H * 1.15 + w1 * H * 0.12, bx - 0.47 * q, by - H * 0.98 + w2 * H * 0.22);
  g.quadraticCurveTo(bx - 0.34 * q, by - H * 0.32 + w2 * H * 0.16, bx - 0.27 * q, by + w1 * H * 0.1);
  g.quadraticCurveTo(bx - 0.34 * q, by + H * 0.4 + w2 * H * 0.16, bx - 0.45 * q, by + H + w2 * H * 0.22);
  g.bezierCurveTo(bx - 0.24 * q, by + H * 1.1 + w1 * H * 0.1, bx - 0.12 * q, by + H * 0.32, bx + L * 0.05, by + H * 0.16);
  g.fill();
  Object.assign(g, { strokeStyle: "rgba(255,255,255,.35)", lineWidth: Math.max(0.6, L * 0.007) });
  for (const e of [-0.75, -0.4, 0.4, 0.75]) {
    g.beginPath();
    g.moveTo(bx, by + e * H * 0.1);
    g.quadraticCurveTo(bx - 0.2 * q, by + e * H * 0.5, bx - 0.37 * q, by + e * H * 1.05 + w2 * H * 0.2);
    g.stroke();
  }
  // Rücken- und Bauchflosse
  g.beginPath();
  g.moveTo(L * 0.17, -H * 0.86);
  g.bezierCurveTo(L * 0.05, -H * 1.75, -L * 0.13, -H * 1.7 + w1 * H * 0.06, -L * 0.3, -H * 1.05 + w1 * H * 0.1);
  g.quadraticCurveTo(-L * 0.24, -H * 0.75, -L * 0.24, -H * 0.55);
  g.fill();
  g.beginPath();
  g.moveTo(-L * 0.08, H * 0.8);
  g.quadraticCurveTo(-L * 0.17, H * 1.5 + w1 * H * 0.1, -L * 0.3, H * 1.25 + w1 * H * 0.14);
  g.quadraticCurveTo(-L * 0.25, H * 0.8, -L * 0.22, H * 0.5);
  g.fill();

  // Körper
  const half = (p) => H * Math.sin(Math.PI * clamp(p * 0.93 + 0.035) ** 0.72) ** 0.86 * (1 - 0.18 * p);
  const steps = Array.from({ length: 27 }, (_, i) => i / 26);
  const body = new Path2D();
  for (const p of steps) body.lineTo(L * (0.5 - p), sway(p) - half(p));
  for (const p of steps.reverse()) body.lineTo(L * (0.5 - p), sway(p) + half(p) * 0.96);
  body.closePath();
  g.fillStyle = fillOf(g, 0, -H, 0, H, [[0, look.back], [0.28, look.side], [0.62, look.light], [1, look.belly]]);
  g.fill(body);
  g.save();
  g.clip(body);
  if (look.stripes) {
    for (const a of [0.2, -0.08, -0.36]) {
      g.beginPath();
      g.moveTo(a * L, -H * 1.1);
      g.quadraticCurveTo(a * L - L * 0.05, 0, a * L, H * 1.1);
      for (const [color, width] of [["#1c1917", 0.115], ["#fff", 0.082]]) { Object.assign(g, { strokeStyle: color, lineWidth: L * width }); g.stroke(); }
    }
  }
  Object.assign(g, { strokeStyle: "rgba(255,255,255,.22)", lineWidth: Math.max(0.7, L * 0.009) });
  for (let i = 0; i < 6; i++) for (let j = -2; j <= 2; j++) { g.beginPath(); g.arc(L * (0.1 - i * 0.085 - (j % 2 ? 0.04 : 0)), j * H * 0.32 + sway(0.4 + i * 0.09), L * 0.045, -1.2, 1.2); g.stroke(); }
  g.fillStyle = "rgba(255,255,255,.28)";
  oval(g, L * 0.06, -H * 0.55, L * 0.27, H * 0.16, 0.02);
  g.fill();
  g.restore();

  // Kieme und Seitenflosse
  Object.assign(g, { strokeStyle: `${look.back}99`, lineWidth: Math.max(0.8, L * 0.013), lineCap: "round" });
  g.beginPath();
  g.arc(L * 0.16, H * 0.04, H * 0.6, -0.9, 0.9);
  g.stroke();
  g.save();
  g.translate(L * 0.1, H * 0.36);
  g.rotate(0.725 + 0.19 * Math.sin(t * speed * 0.8));
  g.fillStyle = look.fin;
  g.beginPath();
  g.moveTo(0, -H * 0.14);
  g.quadraticCurveTo(-L * 0.16, -H * 0.3, -L * 0.21, H * 0.14);
  g.quadraticCurveTo(-L * 0.1, H * 0.34, 0, H * 0.14);
  g.fill();
  g.restore();
  // Auge und Mund
  const ex = L * 0.31, ey = -H * 0.24, er = H * 0.25, lid = blink && t % 2.7 < 0.12 ? 0.12 : 1;
  g.fillStyle = "#fff";
  oval(g, ex, ey, er, er * lid);
  g.fill();
  g.fillStyle = "#171717";
  oval(g, ex + er * 0.25, ey + er * 0.05, er * 0.6, er * 0.6 * lid);
  g.fill();
  if (lid === 1) { g.fillStyle = "#fff"; oval(g, ex + er * 0.45, ey - er * 0.2, er * 0.2); g.fill(); }
  Object.assign(g, { strokeStyle: "#7c2d12", lineWidth: Math.max(1, L * 0.014) });
  g.beginPath();
  g.arc(L * 0.43, H * 0.12, H * 0.2, 0.25, 1.5);
  g.stroke();
  g.restore();
}

// Wasserpflanze: Halm mit Blättern, wiegt sich
function weed(g, x, y, height, t, color, seed, grow) {
  if (height * grow < 4) return;
  const points = Array.from({ length: 10 }, (_, i) => { const k = i / 9; return [x + Math.sin(t * 1.5 + seed + k * 2.6) * 20 * k * k * (height / 170), y - height * grow * k]; });
  Object.assign(g, { lineCap: "round", strokeStyle: color, fillStyle: color, lineWidth: height * 0.035 });
  trace(g, points);
  g.stroke();
  points.slice(1).forEach(([a, b], i) => {
    const l = height * 0.2 * (1.08 - (i / 9) * 0.6);
    g.save();
    g.translate(a, b);
    g.rotate((i % 2 ? -1 : 1) * (0.75 + Math.sin(t * 1.5 + seed + i + 1) * 0.18));
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.34, -l * 0.5, 0, -l);
    g.quadraticCurveTo(-l * 0.34, -l * 0.5, 0, 0);
    g.fill();
    g.restore();
  });
}

function bubble(g, x, y, r) {
  const f = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  for (const [at, alpha] of [[0, 0.35], [0.7, 0.06], [1, 0.4]]) f.addColorStop(at, `rgba(255,255,255,${alpha})`);
  Object.assign(g, { fillStyle: f, strokeStyle: "rgba(255,255,255,.6)", lineWidth: Math.max(0.8, r * 0.09) });
  oval(g, x, y, r);
  g.fill();
  g.stroke();
  g.fillStyle = "rgba(255,255,255,.8)";
  oval(g, x - r * 0.38, y - r * 0.42, r * 0.2, r * 0.12, -0.7);
  g.fill();
}

// Zeichnet das Bild zur Zeit t auf eine Fläche von W mal H
function scene(g, W, H, { name, version, font }) {
  const u = clamp(Math.min(W / 390, H / 700), 0.9, 1.45); // Grösse von allem, gemessen an einem Telefon
  const hit = W * 0.4; // hier trifft der Strahl auf

  // ----- Wasser -----
  const level = (t) => H + 40 - (H * 0.5 + 40) * smooth(part(t, T.pour + 0.25, T.full)) * (1 - smooth(part(t, T.drain, T.end)));
  const rough = (t) => (5 + 15 * part(t, T.pour, T.pour + 0.7) * (1 - 0.85 * smooth(part(t, T.full - 0.2, T.full + 2.4))) + 10 * part(t, T.drain, T.drain + 0.3)) * u;
  const surface = (x, t, o = 0) => {
    const bulge = part(t, T.pour + 0.2, T.pour + 0.5) * (1 - part(t, T.full - 0.3, T.full + 0.2)) * 20 * u * Math.exp(-(((x - hit) / (90 * u)) ** 2)) * (1 + 0.3 * Math.sin(t * 21));
    return level(t) + bulge + rough(t) * (0.55 * Math.sin(x / (62 * u) - t * 3.1 + o) + 0.3 * Math.sin(x / (31 * u) + t * 4.3 + o * 2) + 0.35 * Math.sin(x / (140 * u) - t * 1.7 + o * 3));
  };
  const line = (t, o, dy) => { const points = []; for (let x = -20; x <= W + 26; x += 6) points.push([x, surface(x, t, o) + dy]); return points; };
  const body = (t, o = 0, dy = 0) => { trace(g, [[-20, H + 60], ...line(t, o, dy), [W + 26, H + 60]]); g.closePath(); };
  const wet = (t) => level(t) < H + 20;

  function water(t) {
    if (!wet(t)) return;
    const y = level(t);
    g.fillStyle = fillOf(g, 0, y - 20, 0, H, [[0, `${COLORS.far}88`], [1, `${COLORS.far}55`]]);
    body(t, 2.1, -13 * u);
    g.fill();
    g.fillStyle = fillOf(g, 0, y - 10, 0, y + H * 0.5, [[0, `${COLORS.top}c8`], [0.35, `${COLORS.mid}e0`], [1, `${COLORS.deep}f4`]]);
    body(t);
    g.fill();
    // Lichtstrahlen
    g.save();
    body(t);
    g.clip();
    g.globalCompositeOperation = "screen";
    const shine = smooth(part(t, T.full - 0.8, T.full + 0.8)) * (1 - part(t, T.drain, T.drain + 0.5));
    for (let i = 0; i < 6; i++) {
      const x = ((i + 0.3) / 6) * W * 1.2 + Math.sin(t * 0.5 + i * 2) * 26 * u, w = (16 + 30 * rnd(i)) * u;
      g.fillStyle = fillOf(g, 0, y, 0, y + H * 0.46, [[0, `rgba(210,245,255,${(0.22 + 0.198 * Math.sin(t * 1.1 + i * 1.7)) * shine})`], [1, "rgba(210,245,255,0)"]]);
      trace(g, [[x, y - 20], [x + w, y - 20], [x + w * 2.6 - 90 * u, H], [x - 130 * u, H]]);
      g.fill();
    }
    g.restore();
    // Glanz auf der Oberfläche
    g.lineCap = "round";
    for (const [dy, color, width] of [[1, "rgba(255,255,255,.75)", 2.4], [9 * u, "rgba(255,255,255,.22)", 6]]) {
      Object.assign(g, { strokeStyle: color, lineWidth: width * u });
      trace(g, line(t, 0, dy));
      g.stroke();
    }
  }
  function bubbles(t) {
    for (let i = 0; i < 30; i++) {
      const life = 1.8 + rnd(i + 5) * 1.8, start = T.pour + 0.4 + rnd(i) * 2.2, age = t - start;
      const lap = Math.floor(age / life), seed = i * 7 + lap * 31, k = (age % life) / life;
      if (age < 0 || start + lap * life > T.drain) continue;
      const x0 = lap === 0 ? hit + (rnd(seed) - 0.5) * 130 * u : rnd(seed) * W;
      const x = x0 + Math.sin(k * 9 + seed) * 9 * u, y = mix(H + 8, surface(x0, t), k), r = (2.2 + rnd(seed + 3) * 6.5) * u * (0.6 + k * 0.6);
      if (y >= surface(x, t) + r) bubble(g, x, y, r);
    }
  }

  // ----- Giesskanne. Der Nullpunkt ist ihr Bauch, der Ausguss zeigt nach links -----
  const canAt = (t) => {
    const come = part(t, T.can, T.tilt), gone = smooth(part(t, T.full - 0.05, T.full + 0.75));
    const wild = part(t, T.pour, T.pour + 0.2) * (1 - part(t, T.full - 0.35, T.full - 0.1));
    return {
      x: mix(W + 190 * u, hit + 158 * u, back(come)) + Math.sin(t * 23) * 3 * wild * u + 460 * u * gone ** 1.4,
      y: (150 + (W > 700 ? 20 : 34) + Math.sin(t * 5) * 5 + Math.cos(t * 19) * 3 * wild - 130 * gone) * u,
      turn: mix(0.22 * Math.sin(come * 9) * (1 - come), -0.62, back(part(t, T.tilt, T.pour + 0.1))) * (1 - smooth(part(t, T.full - 0.3, T.full + 0.1))) + 0.05 * Math.sin(t * 17) * wild,
    };
  };
  function can(t) {
    if (t < T.can || t > T.full + 0.8) return;
    const { x, y, turn } = canAt(t);
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(1.12 * u, 1.12 * u);
    Object.assign(g, { shadowColor: "rgba(0,0,0,.35)", shadowBlur: 26, shadowOffsetY: 14, lineCap: "round", lineJoin: "round" });
    const metal = fillOf(g, -70, 0, 75, 0, [[0, CAN.mid], [0.28, CAN.light], [0.55, CAN.mid], [1, CAN.dark]]);
    // Henkel
    Object.assign(g, { strokeStyle: CAN.dark, lineWidth: 13 });
    g.beginPath();
    g.moveTo(-34, -44);
    g.bezierCurveTo(-26, -112, 66, -110, 96, -48);
    g.bezierCurveTo(110, -14, 96, 24, 62, 34);
    g.stroke();
    Object.assign(g, { shadowColor: "transparent", strokeStyle: CAN.light, lineWidth: 4 });
    g.beginPath();
    g.moveTo(-36, -50);
    g.bezierCurveTo(-26, -110, 62, -108, 92, -50);
    g.stroke();
    // Rohr und Brause
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-52, 30);
    g.quadraticCurveTo(-88, 6, -112, -52);
    g.lineTo(-97, -60);
    g.quadraticCurveTo(-74, -16, -50, -12);
    g.fill();
    g.save();
    g.translate(-108, -58);
    g.rotate(-0.46);
    g.fillStyle = CAN.dark;
    trace(g, [[-9, 9], [9, 9], [26, -11], [-26, -11]]);
    g.fill();
    g.fillStyle = CAN.light;
    oval(g, 0, -11, 26, 7);
    g.fill();
    g.fillStyle = CAN.dark;
    for (let i = -2; i <= 2; i++) { oval(g, i * 9, -11, 2, 1.4); g.fill(); }
    g.restore();
    // Bauch
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-50, -48);
    g.lineTo(50, -48);
    g.quadraticCurveTo(60, 4, 64, 50);
    g.quadraticCurveTo(64, 62, 50, 62);
    g.lineTo(-50, 62);
    g.quadraticCurveTo(-64, 62, -64, 50);
    g.quadraticCurveTo(-60, 4, -50, -48);
    g.fill();
    for (const [color, cy, rx, ry] of [[CAN.dark, -48, 50, 10], ["#0b3b45", -47, 42, 6.5]]) { g.fillStyle = color; oval(g, 0, cy, rx, ry); g.fill(); }
    Object.assign(g, { strokeStyle: "rgba(255,255,255,.35)", lineWidth: 3 });
    g.beginPath();
    g.moveTo(-61, 40);
    g.quadraticCurveTo(0, 50, 61, 40);
    g.moveTo(-54, -28);
    g.quadraticCurveTo(0, -18, 54, -28);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,.4)";
    oval(g, -36, 6, 5.5, 26, 0.08);
    g.fill();
    g.translate(4, 13);
    sprout(g, 0.2, 1, "#ecfdf5", ["#ecfdf5", "#d1fae5"]);
    g.restore();
  }

  // ----- Strahl aus der Brause: eine durchscheinende Fläche, darin hellere Stränge. Anfang und Ende fallen mit -----
  function pour(t) {
    if (t < T.pour) return;
    const { x, y, turn } = canAt(Math.min(t, STOP));
    const k = 1.12 * u, tx = x + k * (-128 * Math.cos(turn) + 50 * Math.sin(turn)), ty = y + k * (-128 * Math.sin(turn) - 50 * Math.cos(turn));
    const [youngest, oldest] = [Math.max(0, t - STOP), t - T.pour];
    const fall = (off, age) => [tx + (off * 42 + (off * 150 - 28) * age) * u, ty + (6 - off * 14 + 70 * age + 625 * age * age) * u];
    const strand = (off, seed) => {
      const points = [];
      for (let age = youngest; age <= oldest; age += 0.012) {
        const [a, b] = fall(off, age);
        const px = a + (Math.sin(age * 21 - t * 30 + seed * 2.3) * 5 + Math.sin(age * 47 - t * 51 + seed) * 2.4) * u * Math.min(1, age * 3);
        points.push([px, b]);
        if (b > Math.min(H + 20, surface(px, t) + 8)) break;
      }
      return points;
    };
    const [left, right] = [strand(-0.55, 1), strand(0.55, 6)];
    if (left.length > 1 && right.length > 1) {
      g.fillStyle = fillOf(g, 0, ty, 0, level(t), [[0, `${COLORS.jet}ee`], [0.5, `${COLORS.jet}b4`], [1, `${COLORS.jet}96`]]);
      trace(g, [...left, ...right.reverse()]);
      g.fill();
      for (let n = 0; n < 9; n++) {
        const dark = n % 3 === 1, run = Math.floor(t * 62) + n * 13;
        g.fillStyle = dark ? `${COLORS.mid}55` : `rgba(255,255,255,${n % 2 ? 0.34 : 0.55})`;
        // Ungleiche Stücke statt eines durchgezogenen Fadens: so fliesst es
        let piece = [];
        const flush = () => { if (piece.length > 2) { trace(g, [...piece.map(([a, b, w]) => [a - w, b]), ...piece.reverse().map(([a, b, w]) => [a + w, b])]); g.fill(); } piece = []; };
        strand((n / 8 - 0.5) * 1.02, n * 1.7).forEach(([a, b], i) => {
          const m = (i - run + 9000) % 26;
          if (m > 17) flush(); else piece.push([a, b, (dark ? 5 : 2.6) * u * Math.sin((m / 17) * Math.PI)]);
        });
        flush();
      }
      // Tropfen, die sich lösen
      for (let n = 0; n < 34; n++) {
        const age = (t * 1.05 + rnd(n)) % 0.95;
        const [a, b] = fall((rnd(n + 9) - 0.5) * 2.1, age);
        if (age < youngest || age > oldest || b > surface(a, t)) continue;
        g.fillStyle = n % 3 ? COLORS.jet : "#fff";
        oval(g, a, b, 2.2 * u, (3 + 6 * age) * u);
        g.fill();
      }
    }
    // Spritzer
    g.globalAlpha = 0.92;
    for (let i = 0; i < 120; i++) {
      const born = T.pour + 0.36 + i * 0.0165, age = t - born;
      if (born > STOP + 0.3 || age < 0 || age > 1.1) continue;
      const x0 = hit + (rnd(i) - 0.5) * 70 * u, dir = (rnd(i + 50) - 0.5) * 2, r = (1.6 + rnd(i + 20) * 4.4) * u;
      const a = x0 + dir * 235 * u * age, b = Math.min(surface(x0, born), H) - (170 + 330 * rnd(i + 90)) * u * age + 480 * u * age * age;
      if (b > Math.min(H, surface(a, t))) continue;
      g.fillStyle = i % 3 ? COLORS.jet : "#fff";
      oval(g, a, b, r * 0.85, r * 1.2, -dir * 0.6);
      g.fill();
    }
    // Schaum am Aufprall
    const foam = part(t, T.pour + 0.4, T.pour + 0.7) * (1 - part(t, STOP + 0.2, STOP + 0.7));
    Object.assign(g, { globalAlpha: 0.75 * foam, fillStyle: "#fff" });
    for (let i = 0; foam > 0 && i < 16; i++) {
      const a = hit + (rnd(i + 7) - 0.5) * 150 * u + Math.sin(t * 9 + i) * 6;
      oval(g, a, Math.min(H, surface(a, t)) + 3 * Math.sin(t * 14 + i), (3 + 7 * rnd(i + 2)) * u);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // ----- Karte mit Name und Version -----
  function card(t) {
    const gone = leave(t);
    if (t <= T.card || gone >= 1) return;
    const p = spring(t - T.card, 0.42, 0.75), w = 318 * u, tall = 150 * u;
    g.save();
    g.translate(W / 2, mix(H + 140 * u, H * 0.755, p) + Math.sin(t * 1.7) * 6 * u + gone * 260 * u);
    g.rotate(Math.sin(t * 1.3) * 0.022 + (1 - p) * 0.2);
    Object.assign(g, { globalAlpha: 1 - gone, shadowColor: "rgba(2,20,40,.55)", shadowBlur: 40, shadowOffsetY: 18 });
    g.fillStyle = fillOf(g, 0, -tall / 2, 0, tall / 2, [[0, "rgba(240,253,255,.97)"], [1, "rgba(207,240,250,.94)"]]);
    g.beginPath();
    g.roundRect(-w / 2, -tall / 2, w, tall, 30 * u);
    g.fill();
    Object.assign(g, { shadowColor: "transparent", strokeStyle: "#fff", lineWidth: 2.5 });
    g.stroke();
    // Das Symbol der Integration wächst: Ring und Spross
    g.save();
    g.translate(0, -34 * u);
    Object.assign(g, { strokeStyle: "#2f9e5840", lineWidth: 5 * u, lineCap: "round" });
    oval(g, 0, 0, 25 * u);
    g.stroke();
    g.strokeStyle = "#2f9e58";
    g.beginPath();
    g.arc(0, 0, 25 * u, -TAU / 4, -TAU / 4 + TAU * 0.67 * out(part(t, T.card + 0.4, T.card + 1.5)));
    g.stroke();
    g.translate(0, 1.5 * u);
    sprout(g, 0.22 * u, part(t, T.card + 0.4, T.card + 1.3), "#2f9e58", ["#2f9e58", "#5cc27f"]);
    g.restore();
    g.textAlign = "center";
    // Eine breite Schrift wird gestaucht statt abgeschnitten
    for (const [text, y, weight, size, color] of [[name, 30, 700, 22, "#0c3b4a"], [version, 57, 500, 15.5, "#3f6b7a"]]) {
      Object.assign(g, { font: `${weight} ${size * u}px ${font}`, fillStyle: color });
      g.fillText(text, 0, y * u, w - 36 * u);
    }
    g.restore();
  }

  const swim = (t, from, to, size, dir) => mix(dir > 0 ? -size : W + size, dir > 0 ? W + size : -size, part(t, from, to));
  const weeds = Math.round(W / 34);
  return (t) => {
    can(t);
    pour(t);
    water(t);
    const up = out(part(t, T.full - 0.7, T.full + 1)) * (1 - leave(t));
    for (let i = 0; i < weeds; i++) weed(g, ((i + 0.5) / weeds) * W + (rnd(i) - 0.5) * 20, H + 8, (70 + 110 * rnd(i + 3) * (Math.abs(i / weeds - 0.5) + 0.45)) * u, t, ["#0f766e", "#15803d", "#0e7490"][i % 3], i, up);
    bubbles(t);
    // Ein Schwarm und ein Clownfisch schwimmen hinter der Karte durch
    for (let i = 0; i < 9; i++) fish(g, swim(t, 4 + (i % 3) * 0.12, 7.2, 130 * u, -1) + ((i % 3) * 34 + (i % 2) * 14) * u, H * 0.6 + (Math.floor(i / 3) * 24 + Math.sin(t * 3 + i) * 6) * u, 26 * u, -1, t + i, BLUE, { speed: 14 });
    fish(g, swim(t, 6, 9.3, 100 * u, 1), H * 0.93 + Math.sin(t * 2) * 5, 58 * u, 1, t, CLOWN, { speed: 12 });
    // Leichter Schleier: was dahinter schwimmt, liegt im Wasser
    if (wet(t)) { Object.assign(g, { globalAlpha: 0.14, fillStyle: COLORS.mid }); body(t); g.fill(); g.globalAlpha = 1; }
    card(t);
    // Der grosse Goldfisch schwimmt vor der Karte durch
    fish(g, swim(t, 4.9, 8.6, 190 * u, 1), H * 0.635 + Math.sin(t * 1.8) * 16 * u, 116 * u, 1, t, GOLD, { speed: 7, blink: true, turn: Math.cos(t * 1.8) * 0.08 });
  };
}

// Liefert eine Funktion, die sofort aufräumt
export function startEgg({ root, name, version, onEnd }) {
  const canvas = h("canvas", { "aria-hidden": "true" });
  const dialog = h("dialog", { class: "pb-egg", "aria-label": `${name}, ${version}`, tabindex: "-1" }, canvas);
  const g = canvas.getContext("2d");
  let draw;
  let frame = 0;
  let closing = null;
  const fit = () => {
    const { clientWidth: W, clientHeight: H } = dialog;
    // Schärfer als 2 sieht man nicht, kostet das Telefon aber viel
    const dense = Math.min(2, devicePixelRatio || 1);
    [canvas.width, canvas.height] = [Math.round(W * dense), Math.round(H * dense)];
    g.scale(dense, dense);
    draw = scene(g, W, H, { name, version, font: getComputedStyle(dialog).fontFamily });
  };
  const end = () => { cancelAnimationFrame(frame); removeEventListener("resize", fit); dialog.remove(); onEnd(); };
  root.append(dialog);
  dialog.showModal();
  dialog.focus({ preventScroll: true });
  fit();
  addEventListener("resize", fit);
  const begin = performance.now();
  const time = () => (performance.now() - begin) / 1000;
  // Wer viermal tippt, soll es nicht gleich wieder schliessen
  const close = () => { if (time() > 0.8) closing ??= time(); };
  dialog.addEventListener("click", close);
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dialog.addEventListener("keydown", (e) => { if (["Escape", "Enter", " "].includes(e.key)) { e.preventDefault(); e.stopPropagation(); close(); } });
  const step = () => {
    const t = time();
    if (t > T.end || (closing !== null && t > closing + FADE)) return end();
    if (closing !== null) canvas.style.opacity = 1 - (t - closing) / FADE;
    g.clearRect(0, 0, canvas.width, canvas.height);
    draw(t);
    frame = requestAnimationFrame(step);
  };
  step();
  return end;
}
