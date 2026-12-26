// Beds and scratching posts, on a small copy of your taskbar.
import { h, pic, icon, CLOTH } from '../kit.js';
import { bedBack, bedFront, post } from '../home-art.js';
import { head } from './controls.js';

const MAX = { bed: 4, post: 3 }, W = 740, H = 150, FLOOR = 118;
export function house(app) {
  const { t } = app, el = h('div'), cv = pic(W, H, null, 1.4), lists = h('div', { className: 'things' }); let drag = null; const all = () => app.s.things || [], save = (things) => { app.set({ things }); draw(); }, k = 1.02 * app.s.size + .28;
  cv.style.width = '100%'; cv.style.height = 'auto'; cv.style.aspectRatio = W + '/' + H;
  const paint = () => cv.paint((g) => {
    g.fillStyle = '#cfe3e6'; g.fillRect(0, 0, W, H); g.fillStyle = '#bcd6db'; g.beginPath(); g.moveTo(0, FLOOR); g.quadraticCurveTo(170, 36, 350, FLOOR - 22); g.quadraticCurveTo(520, 50, W, FLOOR - 30); g.lineTo(W, FLOOR); g.fill(); g.fillStyle = '#fffaf0'; g.strokeStyle = '#5a3423'; g.lineWidth = 1.4;
    for (const [x, y, w, hh] of [[92, 22, 210, 64], [430, 14, 236, 58]]) { g.beginPath(); g.roundRect(x, y, w, hh, 6); g.fill(); g.globalAlpha = .35; g.stroke(); g.globalAlpha = 1; g.fillStyle = '#ead9bd'; for (let i = 0; i < 3; i++) g.fillRect(x + 14, y + 16 + i * 13, w * [.7, .5, .62][i], 5); g.fillStyle = '#fffaf0'; }
    g.fillStyle = '#4c5a6e'; g.fillRect(0, FLOOR, W, H); g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.roundRect(W / 2 - 62 + i * 27, FLOOR + 8, 16, 16, 4); g.fill(); } g.fillStyle = '#5a3423'; g.fillRect(0, FLOOR - .7, W, 1.4);
    for (const o of all()) { g.save(); g.translate((o.x ?? .5) * W, FLOOR); g.scale(k, k); const c = CLOTH[o.color] || CLOTH.rose; if (o.kind === 'bed') { bedBack(g, c); bedFront(g, c); } else post(g, c); g.restore(); }
  });
  const spot = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height * H]; }, hit = (e) => { const [x, y] = spot(e); return [...all()].reverse().find((o) => Math.abs((o.x ?? .5) - x) * W < (o.kind === 'bed' ? 56 : 32) * k && y < FLOOR + 2 && y > FLOOR - (o.kind === 'bed' ? 30 : 95) * k); };
  cv.onpointerdown = (e) => { const o = hit(e); if (o) { drag = { id: o.id, dx: (o.x ?? .5) - spot(e)[0] }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; } }; cv.onpointermove = (e) => { if (!drag) { cv.style.cursor = hit(e) ? 'grab' : ''; return; } const m = 60 * k / W, x = Math.max(m, Math.min(1 - m, spot(e)[0] + drag.dx)); app.s = { ...app.s, things: all().map((o) => (o.id === drag.id ? { ...o, x } : o)) }; paint(); }; cv.onpointerup = cv.onpointercancel = () => { if (drag) { drag = null; cv.style.cursor = ''; app.set({ things: all() }); } };
  const add = (kind) => { const l = all(), used = l.filter((o) => o.kind === kind).map((o) => o.color), color = Object.keys(CLOTH).find((c) => !used.includes(c) && (kind === 'bed' || c !== 'rose')) || 'rose'; save([...l, { id: Math.max(0, ...l.map((o) => o.id)) + 1, kind, color, screen: null, x: null }]); };
  const list = (kind) => { const l = all().filter((o) => o.kind === kind); return h('div', { className: 'list' }, h('h2', {}, t(kind), h('button', { className: 'btn', disabled: l.length >= MAX[kind], title: l.length >= MAX[kind] ? t('full') : '', onclick: () => add(kind) }, '+ ' + t(kind === 'bed' ? 'addBed' : 'addPost'))),
    l.map((o) => h('div', { className: 'thing' }, pic(52, 40, (g) => { g.translate(26, 38); g.scale(kind === 'bed' ? .44 : .38, kind === 'bed' ? .44 : .38); const c = CLOTH[o.color] || CLOTH.rose; if (kind === 'bed') { bedBack(g, c); bedFront(g, c); } else post(g, c); }), h('div', { className: 'colors', role: 'radiogroup', 'aria-label': t('color') }, Object.keys(CLOTH).map((c) => h('button', { className: 'dot' + (c === o.color ? ' on' : ''), role: 'radio', 'aria-checked': String(c === o.color), 'aria-label': c, style: `background:${CLOTH[c][0]}`, onclick: () => save(all().map((q) => (q.id === o.id ? { ...q, color: c } : q))) }))), h('button', { className: 'x', title: t('put'), 'aria-label': t('put'), onclick: () => save(all().filter((q) => q.id !== o.id)) }, '×')))); };
  const draw = () => { paint(); lists.replaceChildren(list('bed'), list('post')); };
  el.append(head(t('homeT'), t('homeLead')), h('div', { className: 'room' }, cv), lists); draw(); return { el, settings: (s, old) => { if (!drag && JSON.stringify(s.things) !== JSON.stringify(old.things)) draw(); } };
}
