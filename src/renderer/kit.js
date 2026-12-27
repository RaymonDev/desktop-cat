// Small tools shared by the cats' menu and the window.
import { drawCat, POSES } from './cat-art.js';
import * as A from './props-art.js';
import { CLOTH } from './home-art.js';
import { ICON, at } from './icons.js';

export const h = (tag, props = {}, ...kids) => { const { style, data, ...rest } = props, e = Object.assign(document.createElement(tag), rest); if (style) e.style.cssText = style; for (const k in data || {}) e.dataset[k] = data[k]; for (const k in rest) if (k.startsWith('aria-') || k === 'role') e.setAttribute(k, rest[k]); e.append(...kids.flat().filter((k) => k != null && k !== false)); return e; };
// A drawing. Redraw it with el.paint(fn).
export function pic(w, hgt, draw, q = 1.25) { const c = h('canvas', { className: 'pic' }), d = Math.max(1, window.devicePixelRatio) * q; c.width = Math.ceil(w * d); c.height = Math.ceil(hgt * d); c.style.cssText = `width:${w}px;height:${hgt}px`; c.paint = (fn = draw) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(d, 0, 0, d, 0, 0); if (fn) fn(g, w, hgt); }; c.paint(); return c; }
// A face in a w x h box, as big as fits.
export const face = (coat, wear) => (g, w, hgt) => { const s = Math.min(w / 76, hgt / 66); g.save(); g.translate(w / 2 - POSES.sit.Hx * s, hgt * .57 - POSES.sit.Hy * s); g.scale(s, s); g.beginPath(); g.rect(-80, -150, 190, 107); g.clip(); drawCat(g, { ...POSES.sit, yaw: 0 }, coat, wear ? { ...A.dress(wear), turn: 1 } : { turn: 1 }); g.restore(); };
export const whole = (coat, pose, s = .5, dx = 0, over = {}, wear) => (g, w, hgt) => at(w / 2 + dx, hgt - 3, s, (q) => drawCat(q, { ...POSES[pose], ...over }, coat, { turn: 1, floor: 0, ...(wear ? A.dress(wear) : {}) }))(g);

export const icon = (name, size = 40, coat) => pic(size, size, (g) => { g.scale(size / 40, size / 40); ICON[name](g, 40, 40, coat); });
export { CLOTH };
export { ICON, at, coatOf } from './icons.js';
