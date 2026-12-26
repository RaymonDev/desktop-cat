// The cats of the app, living on a web page. src/renderer/world.js does the thinking; this file is
// their desktop: it tells them where the windows are, moves the hands, and keeps the time.
import { LOOK, World } from '../src/renderer/world.js';
import { kick, load, start, stop } from './loop.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), pick = (a) => a[Math.random() * a.length | 0], $ = (s) => document.querySelector(s);
const TOGETHER = { tag: 'play tag', rally: 'play football', spar: 'box', lick: 'wash each other', patrol: 'go for a walk', nose: 'say hello' };

export class Pets {
  constructor({ still, onShelf, onFound }) {
    this.stage = $('#stage'); this.walkers = $('#walkers'); this.hands = $('#hands'); this.bar = $('#bar'); this.still = still; this.onShelf = onShelf; this.onFound = onFound;
    this.cats = []; this.ledges = []; this.list = []; this.mouse = { x: -999, y: -999 }; this.sy = -1; this.stale = true; this.away = true; this.last = 0; this.active = performance.now(); this.idle = 0;
    LOOK.sharp = 2; const small = innerWidth < 760; this.settings = {
      cats: [{ in: true, name: 'Mochi', coat: 'ginger', wear: 'auto', sex: '', nature: 'cuddly', fur: null }, { in: true, name: 'Garralina', coat: 'garralina', wear: 'none', sex: 'f', nature: 'easy', fur: null }, { in: !small, name: 'Tofu', coat: 'calico', wear: 'bow', sex: '', nature: 'shy', fur: null }, { in: false, name: 'Bean', coat: 'own', wear: 'none', sex: '', nature: 'easy', fur: null }],
      size: small ? .52 : clamp(innerWidth / 2100, .6, .74), sound: false, icons: false, paws: false, pets: 0, visits: 5, nextGift: Date.now() + 15e4, shelf: {},
      things: [{ id: 1, kind: 'bed', color: 'rose', screen: 1, x: small ? .17 : .1 }, { id: 2, kind: 'post', color: 'sky', screen: 1, x: small ? .88 : .925 }],
    };
    this.desk = { send: (ch, d) => { if (ch === 'bye') this.gone(); else if (ch === 'set' && d.shelf) this.onShelf(d.shelf); }, ask: async () => false, on() {} };
    this.tick = (now) => this.frame(now); this.listen();
  }

  // ---- where they can stand: the windows, and the letters of the title --------------------
  watch(els, title) {
    let id = 0; const zs = [...document.querySelectorAll('.scene')], see = new ResizeObserver(() => { this.stale = true; });
    for (const el of els) { const l = { id: ++id, el, scene: zs.indexOf(el.closest('.scene')), order: id }; this.ledges.push(l); el.dataset.ledge = id; see.observe(el); } see.observe(document.body); this.title = title;
  }
  ledge(el) { return this.ledges.find((l) => l.el === el); }
  measure() {
    this.stale = false; const sx = scrollX, sy = scrollY; for (const l of this.ledges) { const r = l.el.getBoundingClientRect(); l.r = { id: l.id, x: r.left + sx, y: r.top + sy, w: r.width, h: r.height }; l.z = +getComputedStyle(l.el).zIndex || 0; }
    this.front = [...this.ledges].filter((l) => l.r.w > 0).sort((a, b) => b.scene - a.scene || b.z - a.z || b.order - a.order).map((l) => l.r).concat(this.letters(sx, sy)); this.box();
  }
  // Each letter as high as it is drawn. The thin ones (k, t) are nothing to sit on.
  letters(sx, sy) {
    const node = this.title?.firstChild; if (!node) return []; const css = getComputedStyle(this.title), fs = parseFloat(css.fontSize), g = (this.pen ||= document.createElement('canvas').getContext('2d')), out = []; g.font = `${css.fontWeight} ${fs}px ${css.fontFamily}`;
    [...node.data].forEach((ch, i) => {
      if ('kt '.includes(ch)) return; const q = document.createRange(); q.setStart(node, i); q.setEnd(node, i + 1); const r = q.getBoundingClientRect(), m = g.measureText(ch), base = r.top + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent, y = base - m.actualBoundingBoxAscent + ('Dp'.includes(ch) ? .004 : .012) * fs + sy, x = r.left - m.actualBoundingBoxLeft + sx, w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, p = out.at(-1);
      if (p && p.i === i - 1 && Math.abs(p.y - y) < fs * .03) { p.w = x + w - p.x; p.i = i; } else out.push({ id: 100 + i, i, x, y, w, h: base + sy - y });
    }); return out;
  }
  // From the page to the screen.
  box() { const sx = scrollX, sy = this.sy = scrollY, H = innerHeight; this.list = this.front.filter((r) => r.y - sy < H && r.y + r.h - sy > -40).map((r) => ({ id: r.id, x: r.x - sx, y: r.y - sy, w: r.w, h: r.h })); }
  geometry() { const w = document.documentElement.clientWidth, h = innerHeight; return { id: 1, ox: 0, oy: 0, w, h, floor: Math.round(this.bar.getBoundingClientRect().top) + 1, left: 0, right: w, others: [] }; }

  // ---- coming and going -------------------------------------------------------------------
  // At first they are simply there, as if they had been here all morning.
  open(spots) {
    this.geo = this.geometry(); this.measure(); this.away = false;
    this.settings.cats.forEach((o, n) => {
      if (!o.in || (n === 2 && !this.still)) return; const w = new World(this.stage, this.desk, this.settings, this.geo, this.cats, n); this.tame(w); w.setWindows(this.list); const [id, u, pose, face, secs] = spots[n], s = w.surfaces.find((q) => q.id === id) || w.floor, c = w.cat;
      Object.assign(w, { hidden: false, busy: false, mode: 'ground', surf: s, wait: 0 }); c.x = s.x1 + (s.x2 - s.x1) * (s.id ? u : [.36, .62, .5][n]); c.y = s.y; c.snap(pose); c.face = face; c.theta = face > 0 ? 0 : Math.PI; w.brain = (function* () { c.set(pose); yield secs; })();
    });
    if (this.still) { for (const w of this.cats) w.brain = (function* () { for (;;) yield 9; })(); this.draw(1 / 60, true); this.list = []; return; }
    if (this.settings.cats[2].in) this.later = setTimeout(() => { if (!this.away && !this.cats.some((c) => c.n === 2)) this.present(2); }, 2600); start(this.tick);
  }
  add(n) { const w = new World(this.stage, this.desk, this.settings, this.geo, this.cats, n); this.tame(w); w.setWindows(this.list); return w; }
  tame(w) { const emote = w.emote; w.emote = (ch) => { if (ch === '!' && w.t - (w.bang ?? -9) < 1.5) return; if (ch === '!') w.bang = w.t; emote.call(w, ch); }; // scrolling can surprise a cat many times in a row; saying it once will do
    const fall = w.fall; w.fall = (scared) => { const S = w.surf, c = w.cat; fall.call(w, scared); if (!(S?.id > 0) || w.mode !== 'air') return; const d = c.x > S.x2 + 8 ? 1 : c.x < S.x1 - 8 ? -1 : 0; if (d) { c.x = d > 0 ? Math.max(c.x, S.x2 + 26) : Math.min(c.x, S.x1 - 26); w.vx = d * 90; } }; // just past the edge he would land on it again, and fall, and land
  }
  present(n) { const w = this.add(n); if (w.lead) return; w.brain = w.unwrap(); w.wait = 0; }
  come() {
    this.away = false; this.clear(); this.geo = this.geometry(); this.measure(); this.last = performance.now(); this.settings.cats.forEach((o, n) => { if (o.in) this.add(n); }); start(this.tick);
  }
  clear() { for (const c of this.cats) for (const f of c.fx) f.el.remove(); this.cats.length = 0; this.stage.replaceChildren(); this.walkers.replaceChildren(); this.hands.className = ''; }
  bye() { if (this.away) return; this.away = true; clearTimeout(this.later); if (this.still) return this.gone(); for (const c of this.cats) c.do(c.hidden ? c.quit() : c.bye()); }
  gone() { if (!this.away) return; stop(this.tick); queueMicrotask(() => { if (this.away) this.clear(); }); }
  // Whoever asks for something wants to see it: they come back, or start moving, if they were not.
  async here() {
    if (this.still) { this.still = false; this.clear(); this.away = true; } if (this.away) this.come(); this.onHere?.(); this.active = performance.now();
    for (let i = 0; i < 40 && !this.free().length; i++) await new Promise((r) => setTimeout(r, 200)); return this.free().length > 0;
  }
  free() { return this.cats.filter((w) => !w.hidden && !w.gone && !w.dismissed && !w.leaving && w.mode === 'ground' && w.rim == null && w.cat.x > 10 && w.cat.x < w.geo.w - 10); }
  choose(x = this.mouse.x) { const l = this.free(), cost = (w) => Math.abs(w.cat.x - x) + (w.busy ? 900 : 0) + (w.asleep ? 500 : 0) + (w.scene ? 500 : 0) + Math.random() * 260; return l.map((w) => [cost(w), w]).sort((a, b) => a[0] - b[0])[0]?.[1]; }

  // ---- asking them for things ----------------------------------------------------------------
  // Gets up on the window `id`, if there is a way.
  *onto(w, id) {
    if (w.asleep) yield* w.wake(); yield* w.stepOut(); if (w.mode === 'air') yield () => w.mode === 'ground'; const wide = w.surfaces.filter((q) => (id ? q.id === id : q.id > 0)).sort((a, b) => b.x2 - b.x1 - a.x2 + a.x1)[0]; if (!wide) return false;
    if (w.surf?.id !== wide.id) yield* w.jumpTo(wide, clamp(w.cat.x + Math.random() * 200 - 100, wide.x1 + 60, wide.x2 - 60)); return w.surf?.id === wide.id;
  }
  async act(what, { x, on } = {}) {
    if (!(await this.here())) return null; const w = this.choose(x); if (!w) return null; const go = (fn) => w.do((function* () { w.busy = true; yield* fn(); })()), self = this;
    if (what === 'nap') go(function* () { yield* self.onto(w, on); w.busy = false; yield* w.nap(16, false, true); });
    else if (what === 'mug') go(function* () { const ok = yield* self.onto(w, on); w.busy = false; w.tell('mug'); if (ok) yield* w.mug(); else yield* w.meow(); });
    else if (what === 'fly') { const b = w.mate(); w.do(b ? w.flutter(b) : w.butterfly()); }
    else if (what === 'zoomies') go(function* () { if (w.asleep) yield* w.wake(); yield* w.stepOut(); if (w.surf?.id) yield* w.down(); w.busy = false; yield* w.as('zoomies', w.zoomies()); });
    else if (what === 'gift') go(function* () { if (w.asleep) yield* w.wake(); yield* w.stepOut(); if (w.surf?.id) yield* w.down(); yield* w.unwrap(); });
    else w.do({ bath: () => w.groom(), scratch: () => w.scratch(), feed: () => w.feed(), box: () => w.box(), hide: () => w.hide(), snacks: () => w.snacks(), wand: () => w.wand(), call: () => w.call() }[what]());
    return w.me.name;
  }
  async yarn(x, y) { if (!(await this.here())) return; const w = this.cats[0], b = w.throwBall(x, y, (x < innerWidth / 2 ? 1 : -1) * (120 + Math.random() * 160), -420); if (b && b.y !== y) Object.assign(b, { x, y, vx: 160, vy: -420, free: true }); w.ballgame(); }
  get wand() { return this.cats[0]?.prop('wand') || null; }
  dropWand() { const o = this.wand; if (o) this.cats[0].remove(o); }
  async together() {
    if (!(await this.here())) return null; const l = this.free().filter((w) => !w.asleep && !w.cat.inBox).sort((a, b) => !!a.busy - !!b.busy), a = l[0]; if (!a) return null; for (const w of l) if (w.busy) w.do(w.sit(1)); const b = a.mate(); if (!b) return null;
    const names = Object.keys(TOGETHER).filter((k) => k !== this.did), k = this.did = pick(names); a.do(a[k](b)); return `${a.me.name} and ${b.me.name} ${TOGETHER[k]}.`;
  }
  async fetch(kind) { if (!(await this.here())) return null; if (this.cats.some((c) => c.prop('find') || (c.errand && c.errand === c.brain))) return null; const w = this.choose(); if (!w) return null; this.found = false; w.do((function* () { if (w.asleep) yield* w.wake(); yield* w.bring(kind); w.errand = null; })()); w.errand = w.brain; return w.me.name; // interrupted (picked up, say), the errand is off and somebody can be sent again
  }
  async typed(n, el) {
    const l = this.ledge(el); if (!l || this.still) return; if (this.away) return; this.active = performance.now(); for (const c of this.cats) c.setWork({ n, fg: l.id }); const now = performance.now(); if (now < (this.nextRead || 0)) return; this.nextRead = now + 9000; if (this.cats.some((c) => c.t < c.watchT)) return;
    const w = this.choose(this.mouse.x), self = this; if (w && !w.busy) w.do((function* () { w.busy = true; yield* self.onto(w, l.id); w.busy = false; yield* w.as('watch', w.watch(50)); })());
  }
  paintThing(kind, color) { const s = this.settings; s.things = s.things.map((t) => (t.kind === kind ? { ...t, color } : t)); if (this.away || this.still) return; for (const o of this.cats[0]?.props || []) if (o.kind === kind && o.spring) o.spring.v = 4; }
  // Your own cat, out of its window and onto the page.
  async adopt(me, from) {
    const s = this.settings, had = s.cats[3].in && this.cats.find((c) => c.n === 3); s.cats[3] = { ...s.cats[3], ...me, in: true }; for (const c of this.cats) c.applySettings(s); if (had || !from) return; if (!(await this.here()) || this.cats.some((c) => c.n === 3)) return;
    const w = this.add(3), c = w.cat, d = from.x < innerWidth / 2 ? 1 : -1; Object.assign(w, { hidden: false, busy: true, mode: 'air', surf: null, vx: d * 150, vy: -640, wait: 0 }); c.x = from.x; c.y = from.y; c.snap('leap'); c.air = true; c.face = d; c.theta = d > 0 ? 0 : Math.PI; w.confetti(from.x, from.y - 30, 30);
    w.brain = (function* () { yield () => w.mode === 'ground'; yield* w.settle(); w.busy = false; c.play('shake', .7, (p, t) => { p.tilt += Math.sin(t * 42) * .18; }); yield .8; yield* w.meow(); w.heart(); yield* w.sit(2); })();
  }
  release3() { const s = this.settings, w = this.cats.find((c) => c.n === 3); s.cats[3].in = false; if (w) { w.dismissed = true; w.do(w.leave2()); } }

  // ---- hands -----------------------------------------------------------------------------------
  over(x, y) { const l = this.cats; return l.length ? [...l].reverse().find((c) => c.under(x, y) === c.cat) || (l[0].under(x, y) ? l[0] : null) : null; } // cats first, then the toys
  listen() {
    const m = this.mouse, H = this.hands, awake = () => { this.active = performance.now(); }, put = (x, y) => { m.x = x; m.y = y; awake(); }, mine = (e) => e.pointerType !== 'touch';
    addEventListener('pointermove', (e) => { if (!mine(e)) return; put(e.clientX, e.clientY); if (this.held) { if (!(e.buttons & 1)) this.letGo(); else this.held.drag(m.x, m.y); } }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { if (!this.held) { m.x = m.y = -999; } });
    H.addEventListener('pointerdown', (e) => { if (e.button || !mine(e)) return; e.preventDefault(); put(e.clientX, e.clientY); const c = this.over(m.x, m.y); if (!c) return; H.setPointerCapture(e.pointerId); c.press(m.x, m.y); this.held = c.pressed ? c : null; H.classList.toggle('holding', !!this.held); document.body.classList.toggle('busyhands', !!this.held); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (mine(e)) this.letGo(); }); addEventListener('blur', () => this.letGo());
    // Fingers. A swipe always scrolls, wherever it starts; holding a cat for a moment, or pulling it sideways, picks it up; a tap is a tap.
    let T = null, back; const gone = () => { clearTimeout(back); back = setTimeout(() => { if (!T) m.x = m.y = -999; }, 1400); };
    addEventListener('touchstart', (e) => { awake(); if (T?.on) T.c.release(); T = null; if (e.touches.length > 1 || this.still) return; const t = e.touches[0], c = this.over(t.clientX, t.clientY) || this.over(t.clientX, t.clientY - 10); if (this.wand || c) { clearTimeout(back); put(t.clientX, t.clientY); } if (c) T = { c, x: t.clientX, y: t.clientY, t: e.timeStamp }; else gone(); }, { passive: true });
    addEventListener('touchmove', (e) => {
      const t = e.touches[0]; if (this.wand && !T) return put(t.clientX, t.clientY); if (!T) return; const dx = t.clientX - T.x, dy = t.clientY - T.y;
      if (!T.on) { if (!e.cancelable || (e.timeStamp - T.t < 170 && Math.abs(dy) >= Math.abs(dx))) { T = null; return gone(); } T.on = true; T.c.press(T.x, T.y); } e.preventDefault(); put(t.clientX, t.clientY); T.c.drag(m.x, m.y);
    }, { passive: false });
    const end = (e) => { if (!T) return gone(); if (e.cancelable) e.preventDefault(); if (!T.on && e.type === 'touchend') T.c.press(T.x, T.y); T.c.release(); T = null; gone(); }; addEventListener('touchend', end, { passive: false }); addEventListener('touchcancel', end);
    for (const t of ['contextmenu', 'selectstart']) addEventListener(t, (e) => { if (T) e.preventDefault(); });
    for (const t of ['scroll', 'keydown', 'wheel']) addEventListener(t, awake, { passive: true }); addEventListener('scroll', kick, { passive: true }); addEventListener('pointermove', () => { if (this.held) kick(); }, { passive: true });
    addEventListener('resize', () => { this.stale = true; if (this.away && !this.still) return; const g = this.geometry(), o = this.geo; if (!o || (g.w === o.w && g.h === o.h && g.floor === o.floor)) return; this.geo = g; this.measure(); for (const c of this.cats) { c.setGeometry(g, false); c.setWindows(this.list); } if (this.still) this.draw(1 / 60, true); });
  }
  letGo() { if (!this.held) return; this.held.release(); this.held = null; this.hands.classList.remove('holding'); document.body.classList.remove('busyhands'); }

  // ---- the frame ---------------------------------------------------------------------------------
  frame(now) {
    const l = this.cats; if (!l.length) return; const dt = (now - this.last) / 1000, moved = this.stale || scrollY !== this.sy;
    const pace = this.held || this.stale ? 0 : load * (moved ? 1000 / 36 : l.every((c) => c.asleep && !c.petting && !c.fx.some((f) => f.vx > 20)) ? 1000 / 21 : l.every((c) => c.calm) ? 1000 / 31 : 1000 / 60);
    if (dt < 1 / 160 || dt * 1000 < pace - 8) return pace - dt * 1000; this.last = now; // sixty or so while somebody is really moving, however fast the screen is
    if (this.stale) this.measure(); else if (moved) this.box(); this.nap(now); this.climb(now, moved); this.draw(Math.min(dt, .05), moved, now);
    const m = this.mouse, hot = !!this.held || (m.x > -900 && !!this.over(m.x, m.y)); if (hot !== this.hot) { this.hot = hot; this.hands.classList.toggle('hot', hot); }
    const f = l[0].prop('find'); if (f && !f.mouth && !f.dying && !this.found) { this.found = true; this.onFound(f.by, f.item); } else if (!f) this.found = false;
    const out = l.find((c) => c.gone && c.dismissed); if (out && l.length > 1 && !this.away) { out.el.remove(); for (const q of out.fx) q.el.remove(); l.splice(l.indexOf(out), 1); } return pace;
  }
  draw(dt, moved, now = 0) {
    const l = this.cats, m = this.mouse, by = (id) => this.list.find((r) => r.id === id);
    for (const c of l) { const id = c.surf?.id > 0 ? c.surf.id : 0; c.tick({ x: m.x, y: m.y, id, r: id ? by(id) : undefined }); if (moved) c.setWindows(this.list); } for (const c of l) c.step(dt);
    const sy = this.sy; for (const c of l) { const redraw = !now || now - (c.drawn || 0) > load * (c.asleep ? 45 : c.calm ? 30 : 12); // following your hand is one thing, being drawn again is another
      if (!redraw && !moved && !this.held) continue; if (redraw) c.drawn = now; c.render(redraw); this.put(c.el, c.mode === 'ground' && c.surf?.id > 0, sy); } for (const o of l[0]?.props || []) if (typeof o.on === 'number' || o.wasOn) { o.wasOn = true; this.put(o.el, o.on > 0, sy); }
  }
  put(el, onPage, sy) { if (el.onPage !== onPage) { el.onPage = onPage; (onPage ? this.walkers : this.stage).append(el); el.style.translate = ''; } if (onPage) el.style.translate = `0px ${sy}px`; }
  // You stopped scrolling and nobody is up on a window: somebody will want the best seat.
  climb(now, moved) {
    if (moved) { this.still0 = now; this.asked = false; return; } if (this.asked || now - (this.still0 || 0) < 1700) return; this.asked = true; const l = this.cats; if (l.some((c) => c.surf?.id > 0 || c.mode !== 'ground') || l[0].prop('wand') || l[0].prop('jar')) return;
    const H = innerHeight, best = this.list.filter((r) => r.y > 110 && r.y < H * .72 && r.w > 260).sort((a, b) => a.y - b.y)[0], w = best && this.free().filter((c) => !c.busy && !c.asleep && !c.cat.inBox && !c.scene).sort((a, b) => b.energy - a.energy)[0]; if (!w) return; const self = this; w.do((function* () { yield* self.onto(w, best.id); yield* w.hang(); })());
  }
  // Leave them alone for a while and they go to sleep. Come back and they say hi.
  nap(now) { const s = (now - this.active) / 1000, gone = s > 80, was = this.idle > 240; this.idle = gone ? 241 : 0; if (gone === was) return; for (const c of this.cats) { c.idle = this.idle; if (c.busy || c.mode !== 'ground') continue; if (!gone) c.do(c.greet()); else if (!c.asleep && !c.cat.inBox) c.do(c.nap()); } }
}
