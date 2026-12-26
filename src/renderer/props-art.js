// Everything the cat owns. Same ink, same palette, same soft shading as the cat.
const TAU = Math.PI * 2; export const INK = '#5a3423', W = 1.9;
// The canvas path does not survive painting inside a clip, so shapes that get an
// interior are Path2D: body(g, path, colour, paintInside) fills, paints and inks.
export const body = (g, path, c, inside, w = W) => { g.fillStyle = c; g.fill(path); g.save(); g.clip(path); inside(); g.restore(); g.strokeStyle = INK; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(path); };
const made = new Map(); export const PP = (k, fn) => { let p = made.get(k); if (!p) { p = new Path2D(); fn(p); made.set(k, p); } return p; }; // every shape is built once
export const E = (g, x, y, rx, ry, r = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, TAU); };
export const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
export const ink = (g, w = W, c = INK) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
export const fill = (g, c) => { g.fillStyle = c; g.fill(); };
export const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

// Centred on 0,0
export function yarn(g, c = ['#ef7f86', '#d9636d', '#fbb0ae']) {
  E(g, 0, 0, 12, 12); fill(g, c[0]); g.save(); g.clip();
  g.strokeStyle = c[1]; g.lineWidth = 1.7; g.lineCap = 'round';
  for (const k of [-9, -4.5, 0, 4.5, 9]) { g.beginPath(); g.arc(k * 1.5 - 9, k + 9, 17, -1.5, .1); g.stroke(); }
  g.strokeStyle = c[2]; for (const k of [-5, 0, 5]) { g.beginPath(); g.arc(9 + k, -10 + k, 15, 1.6, 3.2); g.stroke(); }
  const sh = g.createRadialGradient(-4, -5, 2, 0, 0, 13); sh.addColorStop(0, 'rgba(255,245,230,.35)'); sh.addColorStop(.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(110,30,50,.25)'); g.fillStyle = sh; g.fillRect(-14, -14, 28, 28);
  g.restore(); E(g, 0, 0, 12, 12); ink(g);
}
// Standing on y = 0
export function mug(g) {
  g.beginPath(); g.ellipse(11.5, -11, 5.4, 5.8, 0, -1.5, 1.6); ink(g, 6.4); g.beginPath(); g.ellipse(11.5, -11, 5.4, 5.8, 0, -1.5, 1.6); ink(g, 2.8, '#8fc1c4');
  body(g, PP(1, (q) => { q.moveTo(-11, -20); q.lineTo(-10, -4); q.quadraticCurveTo(-9.6, 0, -5.5, 0); q.lineTo(5.5, 0); q.quadraticCurveTo(9.6, 0, 10, -4); q.lineTo(11, -20); q.closePath(); }), '#9fd0d2', () => { g.fillStyle = 'rgba(40,80,95,.16)'; g.fillRect(3.5, -20, 10, 22); g.fillStyle = 'rgba(255,255,255,.35)'; rr(g, -8, -16, 2.6, 11, 1.3); g.fill(); });
  E(g, 0, -20, 11, 3.5); fill(g, '#7a4a35'); ink(g); g.fillStyle = 'rgba(255,240,220,.45)'; E(g, -3, -20.4, 4, 1); g.fill();
  heart(g, -.5, -10, .62, '#fff6ea', 0);
}
export const shardShapes = [[[-7, 4], [-5, -6], [2, -3], [4, 5]], [[-4, -5], [5, -4], [3, 4], [-3, 3]], [[-3, -4], [4, -1], [0, 5]], [[-5, 0], [0, -5], [5, 2], [-1, 4]], [[-3, -3], [4, -4], [2, 3]]];
export function shard(g, i) { poly(g, shardShapes[i % 5]); fill(g, i % 2 ? '#9fd0d2' : '#8fc1c4'); ink(g, 1.5); }

export function boxBack(g) { poly(g, [[-32, -27], [32, -27], [30, -6], [-30, -6]]); fill(g, '#a97345'); ink(g); poly(g, [[-32, -27], [-25, -36], [25, -36], [32, -27]]); fill(g, '#d9a468'); ink(g); }
export function boxFront(g) {
  body(g, PP(2, (q) => { q.moveTo(-32, -27); q.lineTo(32, -27); q.lineTo(29.5, 0); q.lineTo(-29.5, 0); q.closePath(); }), '#e2ae70', () => { g.fillStyle = 'rgba(120,60,30,.13)'; g.fillRect(-40, -8, 80, 10); g.fillStyle = '#f0cc93'; g.fillRect(-4.5, -28, 9, 30); });
  poly(g, [[-32, -27], [-43, -17], [-41, -12.5], [-31.4, -20]]); fill(g, '#edc083'); ink(g); poly(g, [[32, -27], [43, -17], [41, -12.5], [31.4, -20]]); fill(g, '#edc083'); ink(g);
  g.fillStyle = '#c0834d'; paw(g, 16.5, -11, .62, '#c0834d');
}
export function bowl(g, full = 1) {
  if (full > .02) { g.save(); g.beginPath(); g.rect(-20, -30, 40, 21); g.clip(); for (const [x, y] of [[-8, -9], [-3, -11], [3, -11.4], [8, -9.4], [0, -8.4]]) { E(g, x, y + 5 * (1 - full), 4.2, 3.2, x * .1); fill(g, '#b87848'); ink(g, 1.3); } g.restore(); }
  body(g, PP(3, (q) => { q.moveTo(-16, -9); q.lineTo(-18.5, -2); q.quadraticCurveTo(-18.5, 0, -16, 0); q.lineTo(16, 0); q.quadraticCurveTo(18.5, 0, 18.5, -2); q.lineTo(16, -9); q.closePath(); }), '#f3a0a0', () => { g.fillStyle = 'rgba(130,40,60,.15)'; g.fillRect(-20, -3, 40, 4); });
  poly(g, [[-4.5, -4.6], [2, -7], [2, -2.2]]); E(g, -.6, -4.6, 3.6, 2.1); fill(g, '#fff3e0'); poly(g, [[2, -4.6], [5.6, -6.8], [5.6, -2.4]]); fill(g, '#fff3e0');
}
export function gift(g, lid = 0) { // lid: 0 closed .. 1 flown away
  body(g, PP(4, (q) => q.roundRect(-27, -40, 54, 40, 4)), '#e8686a', () => { g.fillStyle = 'rgba(255,255,255,.22)'; for (const [x, y] of [[-19, -29], [-14, -11], [14, -27], [19, -9], [-22, -3], [22, -36]]) { E(g, x, y, 2.6, 2.6); g.fill(); } g.fillStyle = 'rgba(110,20,50,.16)'; g.fillRect(-30, -8, 60, 9); g.fillStyle = '#fbe3ae'; g.fillRect(-5, -42, 10, 44); });
}
export function giftLid(g) {
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -11); g.bezierCurveTo(s * 5, -27, s * 22, -27, s * 18, -16); g.bezierCurveTo(s * 16, -10, s * 6, -10, 0, -11); fill(g, '#fbe3ae'); ink(g); g.beginPath(); g.moveTo(s * 3, -13); g.quadraticCurveTo(s * 9, -19, s * 13, -18); ink(g, 1.2); }
  body(g, PP(5, (q) => q.roundRect(-31, -11, 62, 12, 3.5)), '#f07b78', () => { g.fillStyle = '#fbe3ae'; g.fillRect(-5, -14, 10, 18); }); E(g, 0, -12, 4.4, 3.8); fill(g, '#fff0c8'); ink(g);
}
export function mouseToy(g) {
  g.beginPath(); g.moveTo(-10, -3); g.bezierCurveTo(-17, -1, -16, -9, -23, -6); ink(g, 1.9, '#d98b8b');
  g.beginPath(); g.moveTo(-12, 0); g.bezierCurveTo(-13, -13, 4, -15, 13, -1.5); g.quadraticCurveTo(13, 0, 10, 0); g.closePath(); fill(g, '#b8bccb'); ink(g); E(g, 0, -10, 3.8, 3.8); fill(g, '#f3b1b5'); ink(g, 1.6); E(g, 7, -5, 1, 1.2); fill(g, INK); E(g, 13, -2, 1.6, 1.4); fill(g, '#ea868a');
}
export function fish(g) { g.beginPath(); g.moveTo(-6, 0); g.lineTo(-15, -6); g.quadraticCurveTo(-12, 0, -15, 6); g.closePath(); fill(g, '#7fb4cf'); ink(g); body(g, PP(6, (q) => q.ellipse(2, 0, 11, 6.5, 0, 0, TAU)), '#97cbe0', () => { g.fillStyle = 'rgba(255,255,255,.5)'; E(g, 2, 5, 11, 4); g.fill(); }); E(g, 8, -1.4, 1.1, 1.3); fill(g, INK); g.beginPath(); g.arc(3, 0, 4, -.9, .9); ink(g, 1.2); }
// Three feathers and a bell on a string. pts: from your cursor to the lure.
export function wand(g, pts, ang, fast) {
  const line = () => { g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } g.lineTo(...pts.at(-1)); };
  line(); ink(g, 3.6); line(); ink(g, 1.5, '#fbe3ae'); const [x, y] = pts.at(-1); g.save(); g.translate(x, y); g.rotate(ang); g.scale(1.3, 1.3);
  for (const [a, c, l] of [[-.5, '#8fc1c4', 25], [.5, '#f8d06a', 25], [0, '#ef7f86', 31]]) { g.save(); g.rotate(a * (1 - fast * .7)); g.beginPath(); g.moveTo(0, 2); g.bezierCurveTo(-8.5, l * .35, -6.5, l * .8, 0, l); g.bezierCurveTo(6.5, l * .8, 8.5, l * .35, 0, 2); fill(g, c); ink(g, 1.6); g.beginPath(); g.moveTo(0, 5); g.lineTo(0, l - 5); for (const q of [.4, .6]) { g.moveTo(0, l * q); g.lineTo(-3, l * q + 3); g.moveTo(0, l * q + 2); g.lineTo(3, l * q + 5); } ink(g, .9); g.restore(); }
  E(g, 0, 1, 4.6, 4.6); fill(g, '#f8d06a'); ink(g, 1.6); g.fillStyle = 'rgba(255,255,255,.7)'; E(g, -1.4, -.6, 1.2, 1); g.fill(); g.restore();
}
// The treat jar: glass, fish inside, a paw on the label.
export function jar(g, left) {
  g.save(); rr(g, -17, -40, 34, 40, 8); g.fillStyle = 'rgba(214,238,240,.82)'; g.fill(); g.clip(); for (let i = 0; i < left; i++) { g.save(); g.translate([-7, 7, -2, 8, -8, 2][i], [-6, -7, -14, -19, -22, -29][i]); g.rotate([.2, -.3, .5, -.15, .35, -.5][i]); g.scale(.62, .62); fish(g); g.restore(); } g.fillStyle = 'rgba(255,255,255,.5)'; rr(g, -13, -35, 3.4, 26, 1.7); g.fill(); g.restore();
  rr(g, -17, -40, 34, 40, 8); ink(g); rr(g, -15, -48, 30, 9.5, 3); fill(g, '#e2ae70'); ink(g); g.fillStyle = '#fff6ea'; E(g, 0, -15, 9, 8); g.fill(); ink(g, 1.3); paw(g, 0, -15, .8, '#e6853a');
}
export function butterfly(g, flap) { for (const s of [-1, 1]) { g.save(); g.scale(s * (.25 + .75 * flap), 1); E(g, 5.2, -3.2, 5.2, 4.4, -.5); fill(g, '#8fb9f0'); ink(g, 1.4); E(g, 4, 3, 3.5, 3.1, .5); fill(g, '#b9a6f2'); ink(g, 1.4); E(g, 5.8, -3.6, 1.7, 1.4); fill(g, '#fff5d8'); g.restore(); } g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 4.5); ink(g, 2.4); g.beginPath(); g.moveTo(0, -4); g.quadraticCurveTo(-1, -8, -3.4, -8.6); g.moveTo(0, -4); g.quadraticCurveTo(1, -8, 3.4, -8.6); ink(g, 1); }
export function heart(g, x, y, s, c = '#f2797f', o = 1.5) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-10, -1, -7, -8, -3.2, -7); g.quadraticCurveTo(-.8, -6.6, 0, -4); g.quadraticCurveTo(.8, -6.6, 3.2, -7); g.bezierCurveTo(7, -8, 10, -1, 0, 6); fill(g, c); if (o) ink(g, o); g.restore(); }
export function paw(g, x, y, s, c) { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = c; E(g, 0, 2.4, 4.4, 3.6); g.fill(); for (const [a, b] of [[-5, -2], [-1.8, -4.8], [1.8, -4.8], [5, -2]]) { E(g, a, b, 1.7, 2.1, a * .06); g.fill(); } g.restore(); }

// What an outfit is made of, for Cat.draw. 'auto' follows the seasons.
export const season = (d = new Date(), m = d.getMonth()) => (m === 11 || (m === 0 && d.getDate() < 7) ? 'santa' : m < 2 || m === 10 ? 'scarf' : 'bell');
export const dress = (w) => { if (w === 'auto') w = season(); return { hat: w === 'santa' ? santaHat : w === 'bow' ? bow : undefined, behindHead: w === 'scarf' ? scarf : w === 'bell' ? bell : undefined }; };

// ---- things to wear --------------------------------------------------------
export function santaHat(g, yaw, pit) {
  g.save(); g.translate(1 + yaw * 5, -20.5 - pit * 4); g.rotate(-.1 + yaw * .06);
  body(g, PP(7, (q) => { q.moveTo(-15, 0); q.bezierCurveTo(-13, -15, -4, -25, 6, -25); q.bezierCurveTo(17, -25, 25, -17, 26, -8); q.bezierCurveTo(21, -13, 16, -13, 13.5, -10.5); q.quadraticCurveTo(15, -5, 15.5, 0); q.closePath(); }), '#e25a5c', () => { g.fillStyle = 'rgba(100,10,40,.17)'; E(g, 17, -6, 11, 9); g.fill(); });
  g.beginPath(); for (const x of [-14, -7, 0, 7, 14]) g.roundRect(x - 5.6, -4.6, 11.2, 9.2, 4.6); ink(g, W * 2); fill(g, '#fffaf2'); E(g, 26.5, -6, 5, 5); fill(g, '#fffaf2'); ink(g); g.restore();
}
export function bow(g, yaw, pit) { g.save(); g.translate(15 + yaw * 3, -21 - pit * 3); g.rotate(.35); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 4, -9, s * 14, -8, s * 12.5, 0); g.bezierCurveTo(s * 14, 8, s * 4, 8, 0, 0); fill(g, '#f0868c'); ink(g); g.beginPath(); g.moveTo(s * 3.5, 0); g.lineTo(s * 7.5, -1); ink(g, 1.2); } E(g, 0, 0, 3.4, 3.8); fill(g, '#f7a5a6'); ink(g); g.restore(); }
const neck = (p) => { const dx = p.Hx - p.cx, dy = p.Hy - p.cy, d = Math.hypot(dx, dy) || 1; return [p.Hx - dx / d * 23.5, p.Hy - dy / d * 23.5, Math.atan2(dy, dx) + Math.PI / 2]; };
export function scarf(g, p) {
  const [x, y, a] = neck(p); if (p.tilt > 1.5) return; g.save(); g.translate(x, y); g.rotate(a * .45);
  g.save(); g.rotate(.12); body(g, PP(8, (q) => q.roundRect(2, 1, 9.5, 19, 3)), '#cf5b5e', () => { g.fillStyle = '#fbe3ae'; g.fillRect(0, 10, 14, 3); g.fillRect(0, 15.2, 14, 1.6); }); g.restore();
  body(g, PP(9, (q) => q.roundRect(-18, -6, 37, 12.5, 6.2)), '#e2696b', () => { g.fillStyle = '#fbe3ae'; for (const k of [-11, 0, 11]) { poly(g, [[k - 1.5, -8], [k + 2, -8], [k + .5, 9], [k - 3, 9]]); g.fill(); } g.fillStyle = 'rgba(100,20,40,.16)'; g.fillRect(-20, 3, 40, 6); }); g.restore();
}
export function bell(g, p) { const [x, y, a] = neck(p); if (p.tilt > 1.5) return; g.save(); g.translate(x, y + 2); g.rotate(a * .45); rr(g, -15, -2.6, 31, 5.6, 2.8); fill(g, '#5b9bb5'); ink(g); E(g, 4, 5.4, 4.3, 4.3); fill(g, '#f8d06a'); ink(g, 1.6); g.beginPath(); g.moveTo(.8, 5.4); g.lineTo(7.2, 5.4); g.moveTo(4, 6.6); g.lineTo(4, 8); ink(g, 1.2); g.restore(); }
