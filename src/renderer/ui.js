import { drawCat, COATS, POSES } from './cat-art.js';
import * as A from './props-art.js';

const T = (es) => (es ? { call: 'Ven', watch: 'Mírame', yarn: 'Ovillo', feed: 'Comida', box: 'Caja', fly: 'Mariposa', wand: 'Caña', snacks: 'Chuches', hide: 'Escondite', nap: 'A dormir', wake: 'Despierta', gift: 'Regalo', coat: 'Pelaje', wear: 'Ropita', size: 'Tamaño', auto: 'Según la época', none: 'Nada', sound: 'Sonidos', icons: 'Puede mover mis iconos', full: 'Esconderse a pantalla completa', priv: 'Invisible al compartir pantalla', back: 'Ordenar iconos', bye: 'Hasta luego', pets: 'mimos', name: 'Nombre', two: 'Con un amigo', f: 'Hembra', m: 'Macho' }
  : { call: 'Come!', watch: 'Watch me', yarn: 'Yarn', feed: 'Food', box: 'Box', fly: 'Butterfly', wand: 'Feathers', snacks: 'Treats', hide: 'Peekaboo', nap: 'Nap time', wake: 'Wake up', gift: 'Present', coat: 'Coat', wear: 'Outfit', size: 'Size', auto: 'Seasonal', none: 'Nothing', sound: 'Sounds', icons: 'May move my icons', full: 'Hide in fullscreen', priv: 'Invisible on screen share', back: 'Tidy my icons', bye: 'Bye for now', pets: 'pets', name: 'Name', two: 'A friend for company', f: 'Female', m: 'Male' });

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
function pic(w, hgt, draw) { const c = h('canvas'), d = window.devicePixelRatio * 1.5; c.width = w * d; c.height = hgt * d; const g = c.getContext('2d'); g.scale(d, d); draw(g); return c; }
const face = (coat, wear = {}, s = .4, y = 40) => (g) => { g.translate(15 - POSES.sit.Hx * s, y); g.scale(s, s); const p = { ...POSES.sit, yaw: 0 }; g.save(); g.beginPath(); g.rect(-60, -140, 130, 104); g.clip(); drawCat(g, p, COATS[coat], wear); g.restore(); };

export class Menu {
  constructor(root, world, desk, es, onset, windows = true) { this.root = root; this.windows = windows; // icons and fullscreen apps: only Windows tells
    this.world = world; this.onset = onset; this.desk = desk; this.t = T(es); this.el = null; addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); }); }
  get open() { return !!this.el; }
  close() { if (!this.el) return; const e = this.el; this.el = null; e.classList.add('out'); setTimeout(() => e.remove(), 130); this.world.menuOpen = false; this.desk.send('focus', false); }
  show(x, y, cat = this.world) { // the menu belongs to the cat you clicked: his name, his coat, his games
    this.el?.remove(); this.world.menuOpen = false; const w = this.world = cat, t = this.t, s = w.settings, own = (k) => (w.lead ? k : k + '2'), both = (f) => { w.do(w[f]()); w.join(f); }, set = (o) => { Object.assign(s, o); this.onset(s); this.desk.send('set', o); };
    const act = (fn) => () => { this.close(); if (!w.hidden) fn(); };
    const toy = (label, draw, fn) => h('button', { onclick: act(fn) }, pic(38, 34, (g) => { g.translate(19, 30); draw(g); }), label);
    const pose = (name) => (g) => { g.scale(.3, .3); g.translate(-6, 0); drawCat(g, POSES[name], COATS[s[own('coat')]]); };
    const row = (key, items) => { const r = h('div', { className: 'row' }); for (const [v, title, kid] of items) { const b = h('button', { title, className: s[key] === v ? 'on' : '', onclick: () => { set({ [key]: v }); for (const c of r.children) c.classList.toggle('on', c === b); } }, kid); r.append(b); } return r; };
    const sw = (key, label) => h('label', { className: 'sw' }, label, h('input', { type: 'checkbox', checked: s[key], onchange: (e) => set({ [key]: e.target.checked }) }));
    const name = h('input', { value: s[own('name')], maxLength: 16, spellcheck: false, title: t.name, onfocus: (e) => e.target.select(), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = e.target.value.trim(); if (v) set({ [own('name')]: v }); else e.target.value = s[own('name')]; } });
    const sex = h('div', { className: 'sex' }, ...[['f', '♀'], ['m', '♂']].map(([v, c]) => h('button', { title: t[v], className: s[own('sex')] === v ? 'on' : '', onclick: (e) => { const on = s[own('sex')] === v ? '' : v; set({ [own('sex')]: on }); for (const b of sex.children) b.classList.toggle('on', !!on && b === e.currentTarget); } }, c + '\uFE0E')));
    const el = this.el = h('div', { className: 'menu' },
      h('div', { className: 'head' }, name, sex, h('span', { className: 'love' }, `♥ ${s.pets} ${t.pets}`)),
      h('div', { className: 'toys' },
        toy(t.wand, (g) => { g.translate(2, -22); g.scale(.6, .6); A.wand(g, [[-24, -10], [-12, -9], [0, 0]], .12, 0); }, () => (w.prop('wand') ? w.do(w.sit(2)) : w.do(w.wand()))),
        toy(t.snacks, (g) => { g.scale(.62, .62); A.jar(g, 6); }, () => w.do(w.snacks())),
        toy(t.hide, (g) => { g.save(); g.beginPath(); g.rect(-19, -30, 38, 25); g.clip(); g.translate(-3, 11); g.scale(.42, .42); drawCat(g, { ...POSES.sit, yaw: 0, wide: 1 }, COATS[s[own('coat')]]); g.restore(); g.fillStyle = '#5a3423'; g.beginPath(); g.roundRect(-17, -6, 34, 2.6, 1.3); g.fill(); }, () => w.do(w.hide())),
        toy(t.yarn, (g) => { g.translate(0, -13); A.yarn(g); }, () => { w.throwBall(w.cat.x + 160 * (w.cat.x < w.geo.w / 2 ? 1 : -1), Math.max(60, w.cat.y - 380), 0, 0); w.ballgame(); }),
        toy(t.feed, (g) => { g.scale(.9, .9); g.translate(0, -5); A.bowl(g); }, () => both('feed')),
        toy(t.box, (g) => { g.scale(.42, .42); g.translate(0, -8); A.boxBack(g); A.boxFront(g); }, () => w.do(w.box())),
        toy(t.fly, (g) => { g.translate(0, -14); g.scale(1.25, 1.25); A.butterfly(g, 1); }, () => (w.able(w.buddy) ? w.do(w.flutter(w.buddy)) : w.do(w.butterfly()))),
        toy(w.asleep ? t.wake : t.nap, pose('sleep'), () => (w.asleep ? w.do(w.wake()) : w.do(w.nap(90)))),
        toy(t.gift, (g) => { g.scale(.42, .42); A.gift(g); g.translate(0, -39); A.giftLid(g); }, () => { if (w.surf && !w.surf.id && !w.cat.inBox) w.do(w.unwrap()); else w.do(w.call()); }),
        toy(t.watch, pose('loaf'), () => w.do(w.as('watch', w.watch(180)))), toy(t.call, pose('sit'), () => w.do(w.call()))),
      h('div', { className: 'label' }, t.coat), row(own('coat'), Object.keys(COATS).map((k) => [k, k, pic(30, 28, face(k))])),
      h('div', { className: 'label' }, t.wear), row(own('wear'), [['auto', t.auto, '✨'], ['none', t.none, '–'], ['santa', '', pic(30, 28, (g) => { g.translate(12, 22); g.scale(.62, .62); g.translate(0, 20); A.santaHat(g, 0, 0); })], ['scarf', '', pic(30, 28, (g) => { g.translate(15, 9); g.scale(.72, .72); A.scarf(g, { Hx: -1, Hy: -30, cx: -1, cy: -1, tilt: 0 }); })], ['bell', '', pic(30, 28, (g) => { g.translate(15, 10); g.scale(.85, .85); A.bell(g, { Hx: -1, Hy: -30, cx: -1, cy: -1, tilt: 0 }); })], ['bow', '', pic(30, 28, (g) => { g.translate(15, 14); g.scale(.95, .95); g.translate(-15, 21); A.bow(g, 0, 0); })]].map((q) => q)),
      h('div', { className: 'label' }, t.size), row('size', [[.42, 'S', 'S'], [.55, 'M', 'M'], [.75, 'L', 'L'], [1.05, 'XL', 'XL']]),
      h('label', { className: 'sw' }, t.two, h('input', { type: 'checkbox', checked: s.two, onchange: (e) => { const on = e.target.checked; set({ two: on, ...(on && !s.met2 ? { met2: true, ...(s.coat2 === s.coat ? { coat2: s.coat === 'smoky' ? 'ginger' : 'smoky' } : {}) } : {}) }); if (!on && !w.lead) this.close(); } })), sw('sound', t.sound), ...(this.windows ? [sw('icons', t.icons), sw('hideFullscreen', t.full)] : []), sw('private', t.priv),
      h('div', { className: 'foot' }, ...(this.windows ? [h('button', { onclick: () => { this.close(); this.desk.ask('icons-restore'); } }, t.back)] : []), h('button', { className: 'bye', onclick: act(() => w.do(w.bye())) }, t.bye)));
    this.root.append(el); const W = innerWidth, H = w.geo.floor, r = { w: el.offsetWidth, h: el.offsetHeight }; let L = x + 58; if (L + r.w > W - 8) L = x - 58 - r.w; L = Math.max(8, Math.min(W - r.w - 8, L)); const top = Math.max(8, Math.min(H - r.h - 8, y - r.h * .6));
    el.style.left = L + 'px'; el.style.top = top + 'px'; el.style.setProperty('--ox', (x > L ? r.w : 0) + 'px'); el.style.setProperty('--oy', Math.max(0, Math.min(r.h, y - top)) + 'px'); w.menuOpen = true; this.desk.send('focus', true);
  }
}
