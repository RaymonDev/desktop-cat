// The window: cats, games, their home, what they brought you, photos and settings. It is only open
// when you want it to be, and closing it gives its memory back.
import { h, pic, icon, coatOf, face, whole } from '../kit.js';
import { TREASURE } from '../home-art.js';
import { tr, langOf } from '../text.js';
import { at } from '../kit.js';
import { cats } from './cats.js';
import { play } from './play.js';
import { house } from './house.js';
import { shelf } from './shelf.js';
import { photo } from './photo.js';
import { prefs } from './prefs.js';

const desk = window.desk, PAGES = { cats, play, home: house, shelf, photo, prefs };
(async () => {
  const init = await desk.ask('init'), main = document.getElementById('main'), nav = document.getElementById('nav'), bar = document.getElementById('bar'); let t, lang;
  const speak = () => { const l = langOf(app.s, init.lang); if (l === lang) return false; lang = l; app.t = t = tr(l); document.documentElement.lang = l; return true; }, sexOf = (name) => app.s.cats.find((c) => c.name === name)?.sex;
  // app: what every page gets. s: the settings, always the latest.
  const app = { s: init.settings, desk, called: (name) => t.of(name, sexOf(name)), init, status: [], sel: init.settings.cats.findIndex((c) => c.in), set(o) { app.s = { ...app.s, ...o }; desk.send('set', o); if (speak()) go(page); else chrome(); }, cat(n, o) { app.set({ cats: app.s.cats.map((c, i) => (i === n ? { ...c, ...o } : c)) }); }, act(what, who = null) { desk.send('act', { what, who }); }, get in() { return app.s.cats.map((c, n) => ({ ...c, n })).filter((c) => c.in); }, go(page) { go(page); },
    doing(n) { const q = app.status.find((o) => o.n === n), me = app.s.cats[n]; if (!q) return t('d_out'); const k = q.d.startsWith('x_') ? q.d : 'd_' + q.d, who = app.called(q.b || ''), s = t(k, { s: who }, me.sex); return s === k ? (q.b ? t('x_', { s: who }) : t('d_hang', {}, me.sex)) : s; } };
  speak(); const mac = navigator.userAgent.includes('Mac'); document.body.classList.toggle('mac', mac); document.body.classList.toggle('plain', !mac && !init.windows);
  bar.append(pic(20, 20, face(coatOf(app.s.cats[0]))), 'Desktop Cat');
  const gem = at(20, 20, 1.35, TREASURE.star[1]), ICONS = { cats: () => pic(24, 24, (g) => face(coatOf(app.in[0] || app.s.cats[0]))(g, 24, 24)), play: () => icon('yarn', 24), home: () => pic(24, 24, hut), shelf: () => pic(24, 24, (g) => { g.scale(.6, .6); gem(g); }), photo: () => pic(24, 24, camera), prefs: () => pic(24, 24, sliders) };
  let page = '', view = null;
  const link = (k) => h('button', { onclick: () => go(k), 'aria-current': k === page ? 'page' : 'false', className: k === page ? 'on' : '' }, ICONS[k](), t(k === 'play' ? 'playT' : k === 'home' ? 'homeT' : k), k === 'cats' ? h('span', { className: 'n' }, app.in.length + '/4') : k === 'shelf' ? h('span', { className: 'n' }, Object.keys(app.s.shelf || {}).length + '/' + Object.keys(TREASURE).length) : null);
  let key = ''; function chrome() { const q = JSON.stringify([lang, page, app.in.length, Object.keys(app.s.shelf || {}).length, app.in[0]?.coat, app.in[0]?.fur]); if (q === key) return; const f = [...nav.children].indexOf(document.activeElement); key = q; nav.replaceChildren(...['cats', 'play', 'home', 'shelf', 'photo'].map(link), h('div', { className: 'push' }), link('prefs')); nav.children[f]?.focus(); }
  function go(to) { const [p, arg] = to.split('/'); if (p === 'cats' && arg !== undefined) app.sel = +arg; view?.close?.(); page = PAGES[p] ? p : 'cats'; chrome(); view = PAGES[page](app); main.replaceChildren(view.el); main.scrollTop = 0; }
  desk.on('settings', (s) => { const old = app.s; app.s = s; if (speak()) return go(page); chrome(); view?.settings?.(s, old); }); desk.on('status', (l) => { app.status = l; view?.status?.(l); }); desk.on('page', go);
  addEventListener('keydown', (e) => { if (e.ctrlKey && e.key >= '1' && e.key <= '6') go(Object.keys(PAGES)[e.key - 1]); }); addEventListener('contextmenu', (e) => { if (!e.target.matches('input')) e.preventDefault(); });
  go(location.hash.slice(1) || 'cats'); window.__app = app; window.__go = go;
})().catch((e) => console.log('FATAL', e.stack));

const line = (g) => { g.strokeStyle = '#5a3423'; g.lineWidth = 1.6; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
function camera(g) { g.beginPath(); g.roundRect(3, 7, 18, 13, 3); g.fillStyle = '#a9d6da'; g.fill(); line(g); g.beginPath(); g.moveTo(8, 7); g.lineTo(9.4, 4.4); g.lineTo(14.6, 4.4); g.lineTo(16, 7); g.fillStyle = '#7fb8c0'; g.fill(); line(g); g.beginPath(); g.arc(12, 13.4, 3.7, 0, 7); g.fillStyle = '#fffaf0'; g.fill(); line(g); }
function hut(g) { g.beginPath(); g.roundRect(5, 10, 14, 10.5, 1.6); g.fillStyle = '#fffaf0'; g.fill(); line(g); g.beginPath(); g.moveTo(2.8, 11.6); g.lineTo(12, 3.4); g.lineTo(21.2, 11.6); g.closePath(); g.fillStyle = '#f0928b'; g.fill(); line(g); g.beginPath(); g.moveTo(9, 20.5); g.lineTo(9, 17); g.arc(12, 17, 3, Math.PI, 0); g.lineTo(15, 20.5); g.fillStyle = '#c98f57'; g.fill(); line(g); }
function sliders(g) { for (const [y, x, c] of [[6, 15, '#f6b3ae'], [12, 8.5, '#f9d987'], [18, 13, '#b7dba5']]) { g.beginPath(); g.moveTo(3.5, y); g.lineTo(20.5, y); line(g); g.beginPath(); g.arc(x, y, 2.7, 0, 7); g.fillStyle = c; g.fill(); line(g); } }
