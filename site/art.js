// Every picture on the page is drawn with the app's own drawing code, so it matches the cats exactly.
import { drawCat, POSES, COATS } from '../src/renderer/cat-art.js';
import * as A from '../src/renderer/props-art.js';
import { bedBack, bedFront, post, CLOTH, TREASURE } from '../src/renderer/home-art.js';

export { CLOTH, TREASURE };
export const at = (g, x, y, s, fn) => { g.save(); g.translate(x, y); g.scale(s, s); fn(g); g.restore(); };
export const dress = (wear) => ({ hat: wear === 'santa' ? A.santaHat : wear === 'bow' ? A.bow : undefined, behindHead: wear === 'scarf' ? A.scarf : wear === 'bell' ? A.bell : undefined });

// Gives the canvas as many pixels as it shows, and hands over (g, width, height) in CSS pixels.
export function paint(c, fn) {
  const w = c.clientWidth || +c.getAttribute('width'), h = c.clientHeight || +c.getAttribute('height'), d = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !h) return; const W = Math.round(w * d), H = Math.round(h * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(d, 0, 0, d, 0, 0); fn(g, w, h);
}
// Only the head, as big as fits: the body is folded up behind it.
const HEAD = { ...POSES.sit, yaw: 0, hr: 2, mr: 2, cr: 2, legs: 0, haunch: 0, hindpaw: 0, tl: .1, tfront: 0 }; for (const k of ['hx', 'mx', 'cx', 'tbx', 'fnx', 'ffx', 'bnx', 'bfx']) HEAD[k] = HEAD.Hx; for (const k of ['hy', 'my', 'cy', 'tby', 'fny', 'ffy', 'bny', 'bfy']) HEAD[k] = HEAD.Hy + 8;
const ROOM = { santa: [47, 25], bow: [34, 25], bell: [32, 38], scarf: [32, 47] }; // above and below the middle of the head
export const face = (coat, wear, over) => (g, w, h) => { const [up, low] = ROOM[wear] || [32, 26], s = Math.min(w / 76, h / (up + low)); at(g, w / 2 - HEAD.Hx * s, (h - (up + low) * s) / 2 + (up - HEAD.Hy) * s, s, (q) => drawCat(q, { ...HEAD, ...over }, coat, { turn: 1, ...dress(wear) })); };
export const bed = (g, c) => { bedBack(g, c); bedFront(g, c); };
export { post, bedBack, bedFront };

const box = (g) => { A.boxBack(g); A.boxFront(g); }, gift = (g) => { A.gift(g); g.translate(0, -39); A.giftLid(g); };
// Toys stand on the lower edge of their picture. Small ones (the taskbar) are icons.
const ART = {
  yarn: (g, w, h) => { const s = h > 60 ? 2.5 : h / 27; at(g, w / 2, h > 60 ? h - 12.9 * s : h / 2, s, (q) => A.yarn(q)); },
  jar: (g, w, h) => { at(g, w / 2 - 12, h - 1, 2, (q) => A.jar(q, 6)); at(g, w / 2 + 40, h - 15, 1.35, (q) => { q.rotate(-.25); A.fish(q); }); },
  wand: (g, w, h) => at(g, w / 2 + 14, h * .4, 1.45, (q) => A.wand(q, [[-58, -30], [-34, -31], [-12, -20], [0, 0]], .16, 0)),
  box: (g, w, h) => at(g, w / 2, h - 2, 1.7, box),
  gift: (g, w, h) => (h > 60 ? at(g, w / 2, h - 2, 1.5, gift) : at(g, w / 2, h - 1, h / 70, gift)),
  peek: (g, w, h) => { g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); at(g, w / 2 - 9, h + 58, 1.42, (q) => drawCat(q, { ...POSES.sit, yaw: 0, wide: 1 }, COATS.smoky, { turn: 1 })); g.restore(); },
  mug: (g, w, h) => at(g, w / 2 - 1.5, h - 3, h / 30, (q) => A.mug(q)),
  bed: (g, w, h) => at(g, w / 2, h - 5, w / 118, (q) => bed(q, CLOTH.rose)),
  face: (g, w, h) => face(COATS.ginger)(g, w, h),
  paw: (g, w, h) => at(g, w / 2, h / 2, w / 15, (q) => A.paw(q, 0, .3, 1, A.INK)),
  brush: (g, w, h) => at(g, w / 2, h / 2, w / 30, (q) => { q.rotate(.72); A.body(q, A.PP('hdl', (p) => p.roundRect(-2.6, -14, 5.2, 15, 2.4)), '#f8ae57', () => {}, 1.7); A.body(q, A.PP('fer', (p) => p.rect(-3, 0, 6, 4)), '#c3c0cb', () => {}, 1.7); A.body(q, A.PP('tip', (p) => { p.moveTo(-3.4, 4); p.bezierCurveTo(-5, 9, -1, 11, 0, 15); p.bezierCurveTo(1, 11, 5, 9, 3.4, 4); p.closePath(); }), '#ef7f86', () => {}, 1.7); }),
  away: (g, w, h) => face(COATS.smoky, null, { eye: 0 })(g, w, h),
  come: (g, w, h) => face(COATS.smoky, null, { wide: 1 })(g, w, h),
  // nobody yet: a dashed outline where the cat goes
  ghost: (g, w, h) => { const s = h / 122, P = POSES.sit; at(g, w / 2 - 2 * s, h - 12 * s, s, (q) => { const o = document.createElement('canvas'), d = 4; o.width = 130 * d; o.height = 120 * d; const k = o.getContext('2d'); k.setTransform(d, 0, 0, d, 58 * d, 108 * d); drawCat(k, P, COATS.cloud, { turn: 1, floor: 0 }); k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#ecd2a6'; k.fillRect(0, 0, o.width, o.height); q.drawImage(o, -58, -108, 130, 120); q.font = '600 34px Fredoka'; q.textAlign = 'center'; q.fillStyle = '#7a4f39'; q.fillText('?', P.Hx, P.Hy + 13); }); },
};
export const art = (name) => ART[name];

// A treasure, or the hole in the foam where it goes.
export function treasure(c, kind, found) {
  paint(c, (g, w, h) => at(g, w / 2, h / 2, Math.min(w, h) / 31, (q) => {
    if (found) return TREASURE[kind][1](q);
    const d = 6, o = document.createElement('canvas'); o.width = o.height = 34 * d; const k = o.getContext('2d'), tint = (col, dy) => { k.globalCompositeOperation = 'source-over'; k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, o.width, o.height); k.setTransform(d, 0, 0, d, 17 * d, 17 * d); TREASURE[kind][1](k); k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = col; k.fillRect(0, 0, o.width, o.height); q.drawImage(o, -17, -17 + dy, 34, 34); };
    tint('#fbedd2', .9); tint('#cfac7b', 0);
  }));
}
