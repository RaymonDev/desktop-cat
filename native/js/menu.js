// The menu on a cat, on a bed or on a scratching post: right-click. The same as src/renderer/menu.js,
// but painted: there is no web page here.
import { ICON, coatOf } from '../../src/renderer/icons.js';
import { CLOTH } from '../../src/renderer/home-art.js';
import { act, status } from '../../src/renderer/acts.js';
import { tr, langOf } from '../../src/renderer/text.js';
import { sprite } from './stage.js';
import { pen } from './pen.js';
import { setSound } from './audio.js';
import { waves, notch } from '../../src/renderer/sounds.js';

const N = globalThis.N, INK = '#5a3423', TEXT = '#4a2c1e', SOFT = '#7d5d49', GAMES = ['wand', 'snacks', 'yarn', 'hide', 'fly', 'box', 'gift'], SIDE = 44, TOP = 34, UNDER = 56; // room for the shadow
const inside = (p, x, y) => p && x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h, wide = (s, px = 13, b = 500) => pen.measure(s, px, b), ease = (t) => { let u = t; for (let i = 0; i < 6; i++) { const v = 1 - u; u -= (3 * v * v * u * .2 + 3 * v * u * u * .3 + u * u * u - t) / (3 * v * v * .2 + 6 * v * u * .1 + 3 * u * u * .7 || 1); } const v = 1 - u; return 3 * v * v * u * .9 + 3 * v * u * u + u * u * u; }; // cubic-bezier(.2, .9, .3, 1)

// One sheet of rows. rows: { who, sex, small } | { line } | { dots, on } | { label, fn, pic, key, sub, strong } | { slide: 0..1, set }
const live = (r) => r.label || r.set, SLIDE = 37; // rows you can stop at; where a slider begins
class Sheet {
  constructor(rows, coat, min) {
    const d = N.dpr(), px = (v) => Math.max(1, Math.floor(v * d)) / d; this.edge = px(1.5); this.hair = px(1); const P = this.pad = this.edge + 5; this.rows = rows; this.coat = coat; this.at = -1; this.born = N.now(); let y = P, w = min - P * 2;
    for (const r of rows) { r.y = y; r.h = r.who ? 28.55 : r.line ? 8 + this.hair : r.dots ? 32 : 28; y += r.h; if (r.who) w = Math.max(w, 18 + wide(r.who, 13.5, 700) + (r.sex ? 5 + wide(r.sex) : 0) + (r.small ? 19 + wide(r.small, 11.5) : 0)); if (r.label) w = Math.max(w, 46 + wide(r.label, 13, r.strong ? 650 : 500) + (r.key ? wide(r.key, 11, 400) + 9 : 0) + (r.sub ? 9 + wide('›', 16) : 0)); if (r.dots) w = Math.max(w, r.dots.length * 29 + 11); }
    this.w = w + P * 2; this.h = y + P; this.ox = this.oy = 0;
  }
  // Everything lands on whole pixels of the screen, wherever the sheet is.
  move(x, y) {
    const d = N.dpr(), up = (v) => Math.ceil(v * d) / d, left = up(SIDE), top = up(TOP); this.x = x; this.y = y; this.fx = x - Math.round(x * d) / d; this.fy = y - Math.round(y * d) / d; this.sx = (v) => Math.round((v + this.fx) * d) / d; this.sy = (v) => Math.round((v + this.fy) * d) / d;
    this.pic = sprite(this.w + left * 2, this.h + top + UNDER, left, top, (g) => this.paint(g), 1, 50); this.grow();
  }
  grow() { const k = ease(Math.min(1, (N.now() - this.born) / 130)), s = k > .998 ? 1 : .96 + .04 * k, p = this.pic; p.x = this.x + this.ox * (1 - s); p.y = this.y + this.oy * (1 - s); p.sx = p.sy = s; p.a = s === 1 ? 1 : Math.max(.01, k); if (s === 1) p.pt = -1e9; p.put(); } // out of the place you clicked
  fade() { const a = 1 - (N.now() - this.gone) / 100, p = this.pic; if (a <= 0) { p.el.remove(); return false; } p.a = a; p.put(); return true; }
  choose(i, down = false) { if (i === this.at && down === this.down) return; this.at = i; this.down = down; this.pic.paint(); }
  row(y) { return this.rows.findIndex((r) => y - this.y >= r.y && y - this.y < r.y + r.h && live(r)); }
  along(x) { return (x - this.x - this.pad - SLIDE - 8) / (this.w - this.pad * 2 - SLIDE - 9 - 16); } // 0..1, where the mouse is on the slider
  dot(x, y) { const r = this.rows.find((q) => q.dots); if (!r) return null; return r.dots.find((_, j) => Math.hypot(x - this.x - this.pad - 20 - j * 29, y - this.y - r.y - 14) < 11.5) ?? null; }
  paint(g) {
    const { w, h, pad: P, edge: e, sx, sy } = this, W = sx(w), H = sy(h), box = (x, y, a, b, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(sx(x), sy(y), sx(x + a) - sx(x), sy(y + b) - sy(y), r); g.fill(); }, say = (s, x, y, px = 13, b = 500, line = px * 1.3) => g.text(s, x + this.fx, y + this.fy, px, b, line); N.shadow(0, 10, W, H, 10, 14, .26); N.shadow(0, 2, W, H, 10, 3, .14);
    box(0, 0, w, h, 10, INK); box(e, e, w - e * 2, h - e * 2, 10 - e, '#fffaf0');
    this.rows.forEach((r, i) => {
      const y = r.y, right = w - P - 9;
      if (r.line) { g.fillStyle = '#ecdcc2'; g.fillRect(sx(P + 3), sy(y + 4), sx(w - P - 3) - sx(P + 3), this.hair); return; }
      if (r.who) { g.fillStyle = TEXT; say(r.who, P + 9, y + 13.775, 13.5, 700); if (r.sex) say(r.sex, P + 14 + wide(r.who, 13.5, 700), y + 13.45); if (r.small) { g.fillStyle = SOFT; say(r.small, right - wide(r.small, 11.5), y + 14.075, 11.5); } return; }
      if (r.dots) { const ring = (x, k, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y + 14, k, 0, 7); g.fill(); }; r.dots.forEach((c, j) => { const x = P + 20 + j * 29; if (c === r.on) { ring(x, 15, '#d9712b'); ring(x, 13, '#fffaf0'); } ring(x, 11, INK); ring(x, 11 - e, CLOTH[c][0]); }); return; }
      if (i === this.at || i === this.kept) box(P, y, w - P * 2, 28, 6, i === this.at && this.down ? '#f7d29c' : '#fbe2bd'); const pic = r.set ? waves(r.slide) : r.pic; if (pic) { const a = sx(P + 6), b = sy(y + 3); g.save(); g.beginPath(); g.rect(a, b, sx(P + 28) - a, sy(y + 25) - b); g.clip(); g.translate(a, b); g.scale(.55, .55); ICON[pic](g, 40, 40, r.tint ? this.coat : undefined); g.restore(); }
      if (r.set) { const x = P + SLIDE, W = right - x, c = 8 + (W - 16) * r.slide; box(x, y + 12, W, 4, 2, '#dcc7a6'); box(x, y + 12, c, 4, 2, '#d9712b'); box(x + c - 8, y + 6, 16, 16, 8, INK); box(x + c - 8 + e, y + 6 + e, 16 - e * 2, 16 - e * 2, 8 - e, '#fff'); return; }
      g.fillStyle = TEXT; say(r.label, P + 37, y + 14, 13, r.strong ? 650 : 500); g.fillStyle = SOFT; if (r.key) say(r.key, right - wide(r.key, 11, 400), y + 14, 11, 400, 0); if (r.sub) say('›', right - wide('›', 16), y + 14, 16, 500, 16);
    });
  }
}

export class Menu {
  constructor(cats, desk, onset) { Object.assign(this, { cats, desk, onset, t: tr('en'), top: null, sub: null, old: [], W: 0, floor: 0 }); }
  speak(settings, system) { this.t = tr(langOf(settings, system)); }
  get open() { return !!this.top; }
  leave(...l) { for (const s of l) if (s) { s.gone = N.now(); this.old.push(s); } }
  close() { if (!this.top) return; if (this.held) this.lift(); this.leave(this.top, this.sub); this.top = this.sub = null; for (const w of this.cats) w.menuOpen = false; this.desk.send('focus', false); }
  over(x, y) { return inside(this.sub, x, y) || inside(this.top, x, y); }
  // The submenu that belongs to row i, or none.
  fold(i, enter) {
    const T = this.top, r = T.rows[i], keep = (k) => { if (T.kept !== k) { T.kept = k; T.pic.paint(); } }; if (this.sub && this.subOf !== i) { this.sub.pic.el.remove(); this.sub = null; } if (!r?.sub) return keep(undefined); keep(i);
    if (!this.sub) { this.subOf = i; const s = this.sub = new Sheet(r.sub, T.coat, 178), right = T.x + T.w + s.w - 6 < this.W; s.move(T.x + T.edge + (right ? T.w - 7 : 3 - s.w), T.y + T.edge + Math.min(r.y - T.edge - 6, this.floor - T.y - s.h - 8)); }
    if (enter && this.sub.at < 0) { this.sub.choose(0); T.choose(-1); }
  }
  tick() { this.old = this.old.filter((s) => s.fade()); for (const s of [this.top, this.sub]) if (s && s.pic.sx !== 1) s.grow(); return this.old.length > 0 || [this.top, this.sub].some((s) => s && s.pic.sx !== 1); }
  // The slider: to v. It is heard at once, and kept when you let go.
  slide(r, v, done) { r.slide = notch(v); this.top.pic.paint(); r.set(r.slide, done); }
  hover(x, y) { // called every frame while it is open; the keyboard keeps its place until the mouse moves
    if (x === this.mx && y === this.my) return; this.mx = x; this.my = y; if (this.held) return this.slide(this.held, this.top.along(x)); const s = inside(this.sub, x, y) ? this.sub : inside(this.top, x, y) ? this.top : null, i = s ? s.row(y) : -1; if (i < 0) return;
    if (s === this.sub) this.top.choose(-1); else { this.sub?.choose(-1); this.fold(i); } s.choose(i, this.armed === s.rows[i]);
  }
  hand(x, y) { return !!(this.top && inside(this.top, x, y) && !inside(this.sub, x, y) && this.top.dot(x, y)); }
  press(x, y, main) { const s = inside(this.sub, x, y) ? this.sub : inside(this.top, x, y) ? this.top : null; if (!s) return this.close(); if (!main) return; const r = s.rows[s.row(y)]; if (r?.set) { s.choose(s.row(y)); if (x - s.x < s.pad + SLIDE - 5) return this.slide(r, r.slide ? 0 : r.was(), true); this.held = r; return this.slide(r, s.along(x)); }
    this.armed = s.dot(x, y) || r; if (this.armed?.label) s.choose(s.row(y), true); }
  lift(x, y) { if (this.held) { const r = this.held; this.held = null; return this.slide(r, r.slide, true); } const was = this.armed; this.armed = null; if (!was || !this.top) return; const s = inside(this.sub, x, y) ? this.sub : inside(this.top, x, y) ? this.top : null, i = s ? s.row(y) : -1; for (const q of [this.top, this.sub]) q?.choose(q.at); if (!s) return; if (s.dot(x, y) === was) { const f = this.pickColor; this.close(); f(was); } else if (s.rows[i] === was) this.run(s, i); }
  run(s, i) { const r = s.rows[i]; if (!r) return; if (r.sub) return this.fold(i, true); this.close(); r.fn(); }
  key(k) {
    const s = this.sub && this.sub.at >= 0 ? this.sub : this.top, l = s.rows.map((r, i) => (live(r) ? i : -1)).filter((i) => i >= 0), i = l.indexOf(s.at), go = (n) => { s.choose(l[(n + l.length) % l.length]); if (s === this.top) this.fold(s.at); };
    const r = s.rows[s.at]; if (r?.set && (k === 'left' || k === 'right')) return this.slide(r, Math.round((r.slide + (k === 'right' ? .1 : -.1)) * 10) / 10, true); if (r?.set && k === 'enter') return this.slide(r, r.slide ? 0 : r.was(), true);
    if (k === 'esc') { if (s === this.sub) s.choose(-1); else this.close(); } else if (k === 'down') go(i + 1); else if (k === 'up') go(i < 0 ? -1 : i - 1); else if (k === 'home') go(0); else if (k === 'end') go(-1); else if (k === 'right' && s === this.top) this.fold(s.at, true); else if (k === 'left' && s === this.sub) s.choose(-1); else if (k === 'enter') this.run(s, s.at);
  }
  put(rows, coat, x, y, geo) {
    this.close(); this.W = geo.w; this.floor = geo.floor; const s = this.top = new Sheet(rows.filter(Boolean), coat, 212); let L = x + 6; if (L + s.w > geo.w - 8) L = x - s.w - 6; const top = Math.max(8, Math.min(geo.floor - s.h - 8, y - 14)); s.ox = x > L ? s.w : 0; s.oy = Math.max(0, Math.min(s.h, y - top)); s.move(Math.max(8, L), top); this.mx = x; this.my = y; this.armed = null; this.desk.send('focus', true);
  }
  // On a cat: his name, what he is doing, and what you can do together.
  show(x, y, w) {
    const t = this.t, me = w.me, s = status([w])[0], run = (k) => () => { if (!(w.busy && w.hidden)) act(this.cats, k, w.n); }, line = { line: true }, more = this.cats.filter((c) => !c.dismissed).length > 1;
    const say = (d) => t(d.startsWith('x_') && t(d) === d ? 'x_' : d.startsWith('x_') ? d : 'd_' + d, { s: t.of(s.b || '', this.cats.find((c) => c.me.name === s.b)?.me.sex) }, me.sex);
    this.put([
      { who: me.name, sex: me.sex ? (me.sex === 'f' ? '♀' : '♂') : '', small: say(s.d) },
      line, { label: t('come'), fn: run('call'), pic: 'call', tint: true, key: 'Ctrl+Alt+C' }, { label: t('play'), pic: 'yarn', sub: GAMES.map((k) => ({ label: t('g_' + k)[0], fn: run(k), pic: k, tint: true })) }, { label: t('feed'), fn: run('feed'), pic: 'feed' }, { label: w.asleep ? t('wake') : t('nap'), fn: run(w.asleep ? 'wake' : 'nap'), pic: 'nap', tint: true }, { label: t('bath'), fn: run('bath'), pic: 'bath', tint: true }, { label: t('watch'), fn: run('watch'), pic: 'watch', tint: true },
      { ...line }, { slide: w.settings.sound ? w.settings.vol : 0, was: () => w.settings.vol, set: (v, done) => (done ? this.onset({ sound: v > 0, vol: v || w.settings.vol }) : setSound(v)) }, { label: t('open'), fn: () => this.desk.send('panel', 'cats/' + w.n), strong: true }, more && { label: t('home', { s: t.of(me.name, me.sex) }), fn: () => this.onset({ cats: w.settings.cats.map((c, i) => (i === w.n ? { ...c, in: false } : c)) }) }, { label: t(more ? 'byeAll' : 'bye'), fn: () => { for (const c of [...this.cats]) c.do(c.hidden ? c.quit() : c.bye()); } },
    ], coatOf(me), x, y, w.geo); for (const c of this.cats) c.menuOpen = c === w;
  }
  showThing(x, y, o, w) {
    const t = this.t, set = (f) => this.onset({ things: f(w.settings.things || []) }); this.pickColor = (c) => set((l) => l.map((q) => (q.id === o.id ? { ...q, color: c } : q)));
    this.put([{ who: t(o.kind) }, { dots: Object.keys(CLOTH), on: o.color }, { line: true }, { label: t('open'), fn: () => this.desk.send('panel', 'home'), strong: true }, { label: t('put'), fn: () => set((l) => l.filter((q) => q.id !== o.id)) }], null, x, y, w.geo);
  }
}
