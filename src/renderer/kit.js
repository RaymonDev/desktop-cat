// Small tools shared by the cats' menu and the window.
import { drawCat, POSES, COATS, makeCoat } from './cat-art.js';
import * as A from './props-art.js';
import { bedBack, bedFront, post, CLOTH } from './home-art.js';

export const h = (tag, props = {}, ...kids) => { const { style, data, ...rest } = props, e = Object.assign(document.createElement(tag), rest); if (style) e.style.cssText = style; for (const k in data || {}) e.dataset[k] = data[k]; for (const k in rest) if (k.startsWith('aria-') || k === 'role') e.setAttribute(k, rest[k]); e.append(...kids.flat().filter((k) => k != null && k !== false)); return e; };
// A drawing. Redraw it with el.paint(fn).
export function pic(w, hgt, draw, q = 1.25) { const c = h('canvas', { className: 'pic' }), d = Math.max(1, window.devicePixelRatio) * q; c.width = Math.ceil(w * d); c.height = Math.ceil(hgt * d); c.style.cssText = `width:${w}px;height:${hgt}px`; c.paint = (fn = draw) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(d, 0, 0, d, 0, 0); if (fn) fn(g, w, hgt); }; c.paint(); return c; }
export const coatOf = (me) => (me.coat === 'own' && me.fur ? makeCoat(me.fur) : COATS[me.coat] || COATS.smoky);
export const at = (x, y, s, f) => (g) => { g.save(); g.translate(x, y); g.scale(s, s); f(g); g.restore(); };
// A face in a w x h box, as big as fits.
export const face = (coat, wear) => (g, w, hgt) => { const s = Math.min(w / 76, hgt / 66); g.save(); g.translate(w / 2 - POSES.sit.Hx * s, hgt * .57 - POSES.sit.Hy * s); g.scale(s, s); g.beginPath(); g.rect(-80, -150, 190, 107); g.clip(); drawCat(g, { ...POSES.sit, yaw: 0 }, coat, wear ? { ...A.dress(wear), turn: 1 } : { turn: 1 }); g.restore(); };
export const whole = (coat, pose, s = .5, dx = 0, over = {}, wear) => (g, w, hgt) => at(w / 2 + dx, hgt - 3, s, (q) => drawCat(q, { ...POSES[pose], ...over }, coat, { turn: 1, floor: 0, ...(wear ? A.dress(wear) : {}) }))(g);

// One little picture for everything you can do.
export const ICON = {
  wand: (g) => at(24, 7, .82, (q) => A.wand(q, [[-14, -4], [-7, -5], [0, 0]], .12, 0))(g), snacks: at(20, 37, .72, (g) => A.jar(g, 6)), yarn: at(20, 21, 1.2, (g) => A.yarn(g)), box: at(20, 34, .44, (g) => { A.boxBack(g); A.boxFront(g); }), fly: at(20, 21, 1.75, (g) => A.butterfly(g, 1)), gift: at(20, 37, .48, (g) => { A.gift(g); g.translate(0, -39); A.giftLid(g); }),
  feed: at(20, 30, .98, (g) => A.bowl(g)), bed: at(20, 33, .34, (g) => { bedBack(g, CLOTH.rose); bedFront(g, CLOTH.rose); }), scratch: at(19, 38, .37, (g) => post(g, CLOTH.sky)),
  hide: (g, w, H, coat = COATS.smoky) => { g.save(); g.beginPath(); g.rect(0, 0, 40, 30); g.clip(); at(17, 53, .5, (q) => drawCat(q, { ...POSES.sit, yaw: 0, wide: 1 }, coat, { turn: 1 }))(g); g.restore(); g.fillStyle = '#5a3423'; g.beginPath(); g.roundRect(3, 29, 34, 3, 1.5); g.fill(); },
  call: (g, w, H, coat = COATS.smoky) => at(17, 37, .42, (q) => drawCat(q, POSES.sit, coat, { turn: 1, floor: 0 }))(g), nap: (g, w, H, coat = COATS.smoky) => at(18, 33, .43, (q) => drawCat(q, POSES.sleep, coat, { turn: 1, floor: 0 }))(g), bath: (g, w, H, coat = COATS.smoky) => at(23, 37, .44, (q) => drawCat(q, POSES.legup, coat, { turn: 1, floor: 0 }))(g), watch: (g, w, H, coat = COATS.smoky) => at(17, 34, .44, (q) => drawCat(q, POSES.loaf, coat, { turn: 1, floor: 0 }))(g),
};
export const icon = (name, size = 40, coat) => pic(size, size, (g) => { g.scale(size / 40, size / 40); ICON[name](g, 40, 40, coat); });
export { CLOTH };
