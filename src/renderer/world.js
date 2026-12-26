// The world: physics, props, senses, and a brain written as little scripts
// (generators) that read like stage directions.
import { Cat, ACTS, Spring, ease } from './cat.js';
import { COATS, makeCoat } from './cat-art.js';
import * as A from './props-art.js';
import { play } from './audio.js';
import { games } from './games.js';
import { duo } from './duo.js';
import { notice, PLAY } from './notice.js';
import { paws } from './paws.js';
import { home } from './home.js';
import { nature, NATURES } from './nature.js';

const G = 1900, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p;
const CW = 210, UP = 158, DOWN = 44; // cat canvas, in cat units
const ON_PERCH = new Set(['hang', 'groom', 'loaf', 'nap', 'stretch', 'down', 'climb', 'doze']); // what there is room for on top of a scratching post

export const LOOK = { sharp: 4 }; const dots = () => Math.min(LOOK.sharp, window.devicePixelRatio || 1); // pixels drawn for each one you see
const PEN = { willReadFrequently: true }; // small pictures made of many strokes: quicker for the processor than for a graphics card

function sprite(w, h, ox, oy, draw, scale, z = 1) {
  const el = document.createElement('canvas'), d = dots(); el.width = Math.ceil(w * scale * d); el.height = Math.ceil(h * scale * d);
  el.style.cssText = `width:${w * scale}px;height:${h * scale}px;transform-origin:${ox * scale}px ${oy * scale}px;z-index:${z}`;
  const o = { el, x: 0, y: 0, rot: 0, sx: 1, sy: 1, a: 1, ox: ox * scale, oy: oy * scale, paint(fn = draw) { const g = el.getContext('2d', PEN); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.setTransform(d * scale, 0, 0, d * scale, ox * d * scale, oy * d * scale); fn(g); },
    put() { el.style.transform = `translate3d(${o.x - o.ox}px,${o.y - o.oy}px,0) rotate(${o.rot}rad) scale(${o.sx},${o.sy})`; el.style.opacity = o.a; } };
  o.paint(); return o;
}

export class World {
  // all: every cat there is, up to four. They share toys, windows and clock. n: which one of settings.cats he is.
  constructor(root, desk, settings, geo, all = [], n = all.length) {
    const first = all[0]; all.push(this); this.all = all; this.n = n; this.active = true; this.scene = this.pal = this.aim = null;
    this.root = root; this.desk = desk; this.settings = settings; this.geo = geo; this.windows = []; this.surfaces = [];
    this.cat = new Cat(); this.cat.x = geo.w / 2; this.cat.y = geo.floor; this.vx = this.vy = 0; this.mode = 'ground'; this.goal = null; this.lookAt = null; this.attention = 1;
    this.mouse = { x: -999, y: -999, vx: 0, vy: 0, still: 0 }; this.props = first ? first.props : new Set(); this.fx = []; this.wait = 0; this.brain = null; this.energy = .8; this.petT = 0; this.petAcc = 0; this.t = first ? first.t : 0; this.hidden = true; this.last = ''; this.idle = 0; this.fg = 0; this.keys = 0; this.keyT = -99; this.read = 0; this.watchT = 0; this.ghostT = 0; this.huntT = -99; this.wig = 0; this.sink = new Spring(13, .72); this.seek = null;
    this.el = document.createElement('canvas'); this.el.className = 'cat'; root.append(this.el); this.applySettings(settings); if (first) this.windows = first.windows; this.rebuild(); this.brain = first ? this.arrive2() : this.arrive();
  }
  get lead() { return this.all[0] === this; } // the one who takes care of the toys
  rest() { return this.all.filter((w) => w !== this && !w.gone); }
  applySettings(s) { this.settings = s; const me = this.me = s.cats[this.n], own = (k) => me[k]; this.nat = NATURES[me.nature] || NATURES.easy; this.cat.coat = me.coat === 'own' && me.fur ? makeCoat(me.fur) : me.coat in COATS ? me.coat : 'smoky'; if (this.cat.scale !== s.size) { this.cat.scale = s.size; this.canvasKey = ''; } this.wear = own('wear') === 'auto' ? A.season() : own('wear'); this.wearF = A.dress(this.wear); }

  // Shorter legs, slower pace: otherwise a small cat looks like a sped-up film.
  get pace() { return clamp(.42 + this.cat.scale * .55, .6, 1.1); }

  // ---- what the cat can stand on -------------------------------------------
  get floor() { return { id: 0, x1: this.geo.left, x2: this.geo.right, y: this.geo.floor }; }
  rebuild() {
    const out = [this.floor], W = this.windows, s = this.cat.scale;
    W.forEach((r, i) => {
      const y = r.y; if (y < 104 * s || y > this.geo.floor - 46) return; let seg = [[Math.max(r.x, this.geo.left), Math.min(r.x + r.w, this.geo.right)]];
      for (let j = 0; j < i; j++) { const o = W[j]; if (o.y > y + 1 || o.y + o.h < y + 1) continue; seg = seg.flatMap(([a, b]) => [[a, Math.min(b, o.x)], [Math.max(a, o.x + o.w), b]]).filter(([a, b]) => b - a > 1); }
      for (const [a, b] of seg) if (b - a > 110 * s) out.push({ id: r.id, x1: a, x2: b, y, rx: r.x });
    });
    out.push(...this.perches()); this.surfaces = out;
    if (this.mode === 'ground' && this.surf && !this.surf.icon) {
      if (!this.surf.id) { this.surf = this.floor; this.cat.y = this.surf.y; }
      else { const same = out.filter((o) => o.id === this.surf.id), d = same.length ? same[0].rx - this.surf.rx : 0, q = same.find((o) => this.cat.x + d > o.x1 - 12 && this.cat.x + d < o.x2 + 12); if (q) { if (d) { this.cat.x += d; if (this.goal) this.goal.x += d; for (const p of this.props) if (p.on === q.id && p.owner === this) { p.x += d; p.y = q.y; } } this.surf = q; this.cat.y = q.y; } else this.fall(true); }
    }
  }
  setWindows(l) { this.windows = l; this.rebuild(); }
  setGeometry(g, dragged) { // dragged: it was the other cat who went
    const dx = (this.geo.ox || 0) - (g.ox || 0), dy = (this.geo.oy || 0) - (g.oy || 0), c = this.cat, m = this.mouse, crossed = this.crossing; this.geo = g; this.crossing = false; this.root.style.visibility = '';
    if (!dx && !dy) { if (this.mode === 'ground') c.x = clamp(c.x, -110, g.w + 110); return this.rebuild(); } // same screen, something about it changed
    // Another screen: the same spot in the world, in new coordinates. What was left lying around stays behind.
    const flying = this.mode === 'air' && this.target?.beyond; this.windows = []; this.surf = null; this.target = null; this.wig = 0; this.crossT = this.t; this.leaveBox(); this.letGo(); m.x += dx; m.y += dy; if (m.nx !== undefined) { m.nx += dx; m.ny += dy; }
    for (const f of this.fx) { f.x += dx; f.y += dy; } if (this.lead) for (const p of [...this.props]) if (p.held) { p.x += dx; p.y += dy; } else if (p.keep) this.discard(p); else if (p.kind === 'find') this.collect(p, true); else if (p.rope) { p.lure.x += dx; p.lure.y += dy; for (const q of p.rope) { q.x += dx; q.px += dx; q.y += dy; q.py += dy; } } else { p.el.remove(); this.props.delete(p); }
    c.x += dx; c.y += dy; if (this.goal) this.goal.x += dx; this.rebuild(); if (this.mode === 'held' || (dragged && flying)) return; if (dragged) return this.do(this.rejoin()); if (this.pressed?.held) return this.do(this.follow(this.pressed.kind)); if (this.mode === 'air') return;
    if (crossed && g.floor - c.y > 3) return this.fall(); this.surf = this.floor; c.x = clamp(c.x, -110, g.w + 110); c.y = g.floor;
  }

  // ---- several screens: whoever leaves through a shared edge goes on in the next one
  beyond(x, y) { return (this.geo.others || []).find((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h); }
  cross() {
    if (this.crossing || this.leaving || this.t < (this.crossWait || 0) || !this.geo.others?.length || this.all.some((w) => w !== this && w.crossing)) return; const c = this.cat, held = this.mode === 'held' || this.pressed?.held, x = held ? this.mouse.x : c.x, y = held ? this.mouse.y : c.y - 34 * c.scale;
    if ((x >= 0 && x < this.geo.w && y >= 0 && y < this.geo.h) || (!held && ((this.mode === 'ground' && !this.goal) || this.t - (this.crossT ?? -9) < 1.2))) return; const o = this.beyond(x, y); if (!o) return;
    this.crossing = true; this.root.style.visibility = 'hidden'; const frame = () => new Promise((r) => requestAnimationFrame(r)); // drawn nowhere while the window jumps, or he would flash in the wrong place
    frame().then(frame).then(() => this.desk.ask('go', o.id)).catch(() => false).then((ok) => { if (ok) return; this.crossing = false; this.root.style.visibility = ''; this.crossWait = this.t + 1.5; this.target = null; });
  }
  *goTo(o, speed = 95, along) { // up with a leap, down with a hop, sideways on foot
    if (this.all.some((w) => w !== this && w.mode === 'held')) return; if (!along) { let i = 0; for (const b of this.rest()) if (this.able(b)) b.do(b.tagAlong(o, i++)); } // they go together
    const c = this.cat, k = c.scale, g = this.geo, touch = (a, b) => Math.abs(a - b) < 3, fast = (x) => (Math.abs(x - c.x) > 420 ? Math.max(speed, 215) : speed); yield* this.stepOut(); if (this.mode === 'air') yield () => this.mode === 'ground';
    const lo = Math.max(0, o.x) + 60, hi = Math.min(g.w, o.x + o.w) - 60, above = touch(o.y + o.h, 0), below = touch(o.y, g.h);
    if ((above || below) && hi - lo > 60) {
      const x = clamp(c.x, lo, hi); if (this.surf?.id && (below || Math.abs(x - c.x) > 5)) yield* this.down(); if (Math.abs(x - c.x) > 5) yield* this.walkTo(x, fast(x)); if (!this.surf) return;
      if (above) { this.lookAt = () => [c.x, -300]; c.set('crouch', { pitch: -.36, wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); yield .85; c.stop(); c.set('crouch', { hy: -18, my: -16, cy: -14, Hy: -29 }, 26); yield .1; if (!this.surf) return; this.lookAt = null; this.launch(c.x + c.face * 24, o.floor, { id: 0, beyond: true }); }
      else { c.set('peek', {}, 8); this.lookAt = () => [c.x + c.face * 40, g.h + 200]; yield rnd(.8, 1.3); c.set('crouch', {}, 14); yield .28; if (!this.surf) return; this.lookAt = null; this.launch(c.x + c.face * 30, g.h + 260, { id: 0, beyond: true }); }
      const T = this.t + 4; yield () => this.mode === 'ground' || this.t > T; this.target = null; yield () => this.mode === 'ground'; yield* this.settle();
    } else if ((touch(o.x + o.w, 0) || touch(o.x, g.w)) && g.floor - 34 * k > o.y && g.floor - 34 * k < o.y + o.h) {
      if (this.surf?.id) yield* this.down(); const x = o.x > 0 ? g.w + 70 : -70; yield* this.walkTo(x, fast(x), true); if (this.mode === 'air') { yield () => this.mode === 'ground'; yield* this.settle(); }
    } else { if (this.surf?.id) yield* this.down(); const r = c.x > g.w / 2; this.leaving = true; yield* this.walkTo(r ? g.w + 110 : -110, fast(r ? g.w : 0), true); const ok = yield* this.until(this.desk.ask('go', o.id)); this.leaving = false; yield .15; this.enter(r === !!ok ? -100 : this.geo.w + 100); } // screens that don't touch
  }
  tick({ x, y, r, id }) {
    this.mouse.nx = x; this.mouse.ny = y; const S = this.surf;
    if (this.mode === 'ground' && S?.id && id === S.id) {
      if (!r) { this.windows = this.windows.filter((w) => w.id !== S.id); return this.rebuild(); } // it closed: forget it now, or the cat lands on its ghost
      const dx = r.x - S.rx, dy = r.y - S.y; if (dx || dy) { this.cat.x += dx; S.x1 += dx; S.x2 += dx; S.rx = r.x; S.y = this.cat.y = r.y; if (this.goal) this.goal.x += dx; for (const p of this.props) if (p.on === S.id && p.owner === this) { p.x += dx; p.y = r.y; } this.ride = Math.min(1.4, (this.ride || 0) + Math.hypot(dx, dy) * .012); this.cat.headX.v -= clamp(dx, -30, 30) * 2.4 * this.cat.dir; this.cat.squash.v += clamp(dy, -20, 20) * -.05; if (S.y < 60) this.fall(true); }
    }
  }
  land(s) { this.mode = 'ground'; this.surf = s; this.cat.y = s.y; this.cat.air = false; this.cat.squash.v = clamp(this.vy / 260, 1.2, 5); this.cat.headY.v = clamp(this.vy * .16, 30, 190); this.cat.rot.t = 0; play('land', clamp(this.vy / 1200, .25, 1)); this.vx = this.vy = 0; this.target = null; this.desk.send('track', s.id > 0 ? s.id : 0); }
  fall(surprised) { if (this.mode === 'air') return; this.mode = 'air'; this.surf = null; this.goal = null; this.target = null; this.vx = this.cat.speed * Math.cos(this.cat.theta) * .6; this.vy = 0; this.cat.speed = 0; this.cat.air = true; this.cat.stop(); this.desk.send('track', 0); this.cat.set('fall', {}, 15); if (surprised) { this.endGames(); this.into = ''; this.sink.x = 0; this.ghostT = 0; this.emote('!'); this.leaveBox(); this.brain = this.recover(); this.wait = 0; this.cat.mood = 'alert'; } }

  // ---- brain plumbing: yield seconds, or yield a condition ------------------
  do(gen) { this.endGames(); this.aim = null; this.leaving = this.busy = false; this.into = ''; this.goal = null; this.lookAt = null; this.ghostT = 0; this.wait = 0; this.cat.stop(); this.cat.mood = 'calm'; this.brain = gen; }
  think(dt) {
    if (this.petting && this.mode === 'ground' && !this.busy) { this.goal = null; return; }
    for (let i = 0; i < 8; i++) {
      if (typeof this.wait === 'number') { this.wait -= dt; if (this.wait > 0) return; } else if (this.wait && !this.wait()) return;
      const r = this.brain ? this.brain.next() : { done: true }; if (r.done) { this.brain = this.free(); this.wait = 0; this.busy = false; } else this.wait = r.value ?? 0; dt = 0;
    }
  }
  *until(p, max = 5) { let v, ok = false; p.then((r) => { v = r; ok = true; }, () => { ok = true; }); const t = this.t + max; yield () => ok || this.t > t; return v; }
  *sit(secs, over) { this.cat.set('sit', over); this.cat.mood = 'calm'; yield secs; }
  *walkTo(x, speed = 56, free) {
    const S = this.surf; if (!S) { yield () => this.mode === 'ground'; return; } const m = 26 * this.cat.scale; if (!free) x = clamp(x, S.x1 + Math.min(m, (S.x2 - S.x1) / 2), S.x2 - Math.min(m, (S.x2 - S.x1) / 2)); if (Math.abs(x - this.cat.x) < 5) return;
    const low = this.cat.cur.hy > -25; this.cat.set('stand', speed > 190 ? { yaw: .5, ta: -2.7, pitch: -.05 } : {}, 12); this.cat.face = Math.sign(x - this.cat.x); if (low) yield .2; this.goal = { x, speed: speed * this.pace * (speed < 130 ? this.nat.walk || 1 : 1) }; const T = this.t + 30; yield () => !this.goal || this.t > T; this.goal = null;
  }
  launch(x, y, target) { const c = this.cat, h = Math.max(c.y - y, 0) + 40 * c.scale, vy = -Math.sqrt(2 * G * h), T = -vy / G + Math.sqrt(2 * Math.max(1, y - (c.y - h)) / G); this.vx = (x - c.x) / T; this.vy = vy; this.mode = 'air'; this.surf = null; this.target = target; c.air = true; c.speed = 0; this.goal = null; this.desk.send('track', 0); c.stop(); c.set('leap', {}, 17); c.squash.v = -4.2; }
  *jumpTo(s, x) {
    const c = this.cat, cur = this.surf; if (!cur) return; x = clamp(x, s.x1 + 34 * c.scale, s.x2 - 34 * c.scale); const near = 70 + Math.abs(s.y - c.y) * .22, side = Math.sign(c.x - x) || pick([-1, 1]);
    let from = Math.abs(c.x - x) > near + 60 ? x + side * near : c.x; if (from < cur.x1 + 30 || from > cur.x2 - 30) from = clamp(x - side * near, cur.x1 + 30, cur.x2 - 30); yield* this.walkTo(from, rnd(60, 95)); if (!this.surf) return;
    c.face = Math.sign(x - c.x) || c.face; this.lookAt = () => [x, s.y - 30]; c.set('crouch', { pitch: s.y < c.y ? -.3 : .2 }); c.play('wiggle', 0, ACTS.wiggle); c.mood = 'alert'; yield rnd(.5, .85); c.stop(); c.set('crouch', { hy: -18, my: -16, cy: -14, Hy: -29 }, 26); yield .1;
    const live = s.icon ? s : this.surfaces.find((q) => q.id === s.id && x > q.x1 && x < q.x2); this.lookAt = null; if (!live) { yield* this.sit(1.2); return; } this.launch(x, live.y, live); yield () => this.mode === 'ground'; yield* this.settle();
  }
  *settle() { this.cat.set('crouch', { Hy: -36, wide: 0, eye: 1 }, 20); yield .13; this.cat.set('stand', {}, 11); this.cat.mood = 'calm'; yield .22; }
  *recover() { yield () => this.mode === 'ground'; yield* this.settle(); this.cat.play('shake', .7, ACTS.shake); yield .8; yield* this.sit(rnd(.6, 1.4)); }

  // ---- moods and choices ----------------------------------------------------
  get night() { const h = new Date().getHours(); return h >= 23 || h < 7; }
  *free() {
    for (;;) {
      this.aim = null; const den = this.prop('box'); if (den?.home && den.owner === this && !this.cat.inBox) { this.busy = false; yield .3; yield* this.hopIn(den); den.home = false; continue; }
      yield* this.room();
      if (this.prop('fish') && !this.busy) { yield* this.snacks(); continue; } if (this.giftDue()) { yield* this.bring(); this.lookAt = null; continue; }
      const up = !!this.surf?.id, others = this.heights(), tired = 1 - this.energy, share = Math.min(1, 2 / this.all.length), w = { wander: 3, hang: 3.2, groom: 1.6, stretch: 1, loaf: 1.8, nap: .3 + tired * 3.4 + (this.night ? 2.5 : 0), visit: 1.1, climb: others.length ? 2.6 : 0, down: up ? 1.5 : 0, zoomies: this.energy * .8, butterfly: this.prop('fly') ? 0 : .6, yarn: this.ballBusy() ? 0 : .6, box: up ? 0 : .5, mug: up && !this.prop('mug') ? 1.3 : 0, iconSurf: this.settings.icons ? .8 * share : 0, travel: this.geo.others?.length ? .3 * share : 0, watch: this.working ? 2.2 : 0, hunt: this.mouseHere && this.mouse.still < 5 && !this.typing ? 2.4 : 0, lounge: this.thing('bed') ? .8 : 0, scratch: this.thing('post') ? 1.1 : 0, ...this.duoChoices() }, N = this.nat;
      if (N.own) w[N.own[0]] = N.own[1]; for (const n in w) w[n] *= N.w[n] ?? 1; if (this.surf?.perch) for (const n in w) if (!ON_PERCH.has(n)) w[n] = 0;
      w[this.last] = (w[this.last] || 0) * .15; let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0), k = 'hang'; for (const n in w) { r -= w[n]; if (r <= 0) { k = n; break; } } this.last = k; this.busy = false; this.into = PLAY.has(k) ? k : ''; if (k !== 'box') this.tell(k); yield* this[k](); this.into = ''; this.lookAt = null; this.cat.stop(); this.cat.mood = 'calm'; if (this.mode === 'air') yield () => this.mode === 'ground'; yield rnd(.2, .7);
    }
  }
  *room() { const k = this.cat.scale, s = this.surf, b = s && this.rest().find((w) => this.able(w, true, true) && w.surf.id === s.id && Math.abs(w.cat.x - this.cat.x) < 58 * k); if (b) yield* this.walkTo(this.slot(b.cat.x, rnd(80, 150) * k, Math.sign(this.cat.x - b.cat.x) || pick([-1, 1])), 60); } // a little personal space
  *wander() { const S = this.surf; for (let i = rnd(1, 3) | 0; i >= 0 && this.surf === S; i--) { yield* this.walkTo(rnd(S.x1, S.x2), rnd(44, 74)); this.lookAt = chance(.5) ? this.glance() : null; yield rnd(.4, 1.6); } }
  glance() { const x = this.cat.x + rnd(-400, 400), y = this.cat.y - rnd(20, 420); return () => [x, y]; }
  *hang() { yield* this.sit(rnd(1.5, 4)); if (chance(.5)) { this.lookAt = this.glance(); yield rnd(.8, 2); this.lookAt = null; } if (chance(.18)) yield* this.meow(); yield rnd(2, 6); }
  *meow(v = .8) { this.cat.play('meow', .6, ACTS.meow); play('meow', v); yield .8; }
  *stretch() { this.cat.set('stand'); yield .4; this.cat.set('stretch', {}, 6.5); yield 1.7; this.cat.set('stand', {}, 8); yield .5; if (chance(.6)) { this.cat.set('sit'); yield .5; this.cat.play('yawn', 1.95, ACTS.yawn); yield 2.1; } }
  *loaf() { this.cat.set('loaf', {}, 8); yield rnd(3, 6); this.lookAt = chance(.4) ? this.glance() : null; yield rnd(4, 12); }
  *nap(secs, down, here) { // down: he is lying there already. here: not in his bed
    const c = this.cat; if (!down) { yield* this.stepOut(); if (!here && !this.surf?.perch && chance(.8)) yield* this.toBed(); yield* this.room(); c.set('sit'); yield .5; c.play('yawn', 1.95, ACTS.yawn); yield 2.1; c.set('loaf', {}, 7); yield 1.3; for (const e of [.35, 1, .2]) { c.set('loaf', { eye: e, Hy: -42 + (1 - e) * 6 }, 5); yield .8; } }
    c.set('sleep', {}, 5); c.mood = 'asleep'; this.asleep = true; const end = this.t + ((secs || rnd(45, 130) * (this.night ? 2.5 : 1)) * (this.nat.naps || 1));
    try { while (this.t < end || this.idle > 200) { yield rnd(2.2, 3.2); this.zzz(); if (chance(.035)) { c.set('belly', { happy: 0 }, 5); yield 1; for (let i = 0; i < 5; i++) { this.zzz(); yield 2.8; } c.set('sleep', {}, 4.5); yield 1.2; } } } finally { this.asleep = false; }
    this.energy = 1; yield* this.wake(); this.leaveSpot();
  }
  *wake() { const c = this.cat; this.asleep = false; c.mood = 'calm'; c.set('loaf', { eye: .5 }, 6); yield .9; c.set('loaf', {}, 7); yield .7; yield* this.stretch(); }
  *visit() { const S = this.surf, x = this.mouse.x; if (x < S.x1 || x > S.x2) return yield* this.hang(); yield* this.walkTo(x + pick([-46, 46]), rnd(60, 85)); this.cat.face = Math.sign(x - this.cat.x) || 1; yield* this.sit(1); if (chance(.45)) { yield* this.meow(.6); this.heart(); } yield rnd(2, 5); }
  heights() { return this.surfaces.filter((s) => s.id && s.id !== this.surf?.id && !(s.perch && this.rest().some((w) => w.surf?.id === s.id || w.target?.id === s.id))); } // a post has room for one
  *climb() { const o = this.heights(); if (!o.length) return; const s = pick(o); yield* this.jumpTo(s, clamp(this.cat.x + rnd(-300, 300), s.x1 + 40, s.x2 - 40)); if (this.surf?.id) { yield* this.walkTo(rnd(this.surf.x1, this.surf.x2), 50); yield .4; this.into = ''; yield* this.room(); if (chance(.35 + (1 - this.energy) * .5)) yield* this.nap(); else yield* pick([() => this.loaf(), () => this.groom(), () => this.hang(), () => this.mug()])(); } }
  *down() { const S = this.surf; if (!S?.id) return; const L = S.x1 > 60, R = S.x2 < this.geo.w - 60; if (!L && !R) { const x = this.cat.x; this.cat.set('peek'); yield .8; this.cat.set('crouch'); yield .25; this.launch(x + 20, this.geo.floor, this.floor); yield () => this.mode === 'ground'; return yield* this.settle(); }
    const dir = L && R ? (this.cat.x - S.x1 < S.x2 - this.cat.x ? -1 : 1) : L ? -1 : 1; yield* this.walkTo(dir < 0 ? S.x1 : S.x2, 56); if (this.surf !== S && this.surf?.id !== S.id) return; this.cat.face = dir; this.cat.set('peek', {}, 8); this.lookAt = () => [this.cat.x + dir * 40, this.geo.floor]; yield rnd(.8, 1.5); this.cat.set('crouch', {}, 14); yield .3; this.lookAt = null; const fx = clamp(this.cat.x + dir * 90, 40, this.geo.w - 40); this.launch(fx, this.geo.floor, this.floor); yield () => this.mode === 'ground'; yield* this.settle(); }
  *zoomies() { this.cat.set('crouch'); this.cat.mood = 'alert'; this.cat.play('wiggle', .6, ACTS.wiggle); yield .7; const S = this.surf; for (let i = rnd(2, 4) | 0, d = this.cat.x - S.x1 < S.x2 - this.cat.x ? 1 : -1; i > 0 && this.surf === S; i--, d = -d) yield* this.walkTo(d > 0 ? S.x2 - rnd(30, 160) : S.x1 + rnd(30, 160), rnd(280, 360)); this.energy -= .22; yield* this.sit(1.2); this.cat.play('meow', .6, ACTS.meow); yield 1; }
  *travel() { const o = this.geo.others || []; if (!o.length) return; this.busy = true; yield* this.goTo(pick(o)); this.busy = false; yield* this.walkTo(clamp(this.cat.x + rnd(-260, 260), 90, this.geo.w - 90), 70); yield* this.sit(2); }
  *follow(kind) { this.asleep = false; this.enter(this.mouse.x < this.geo.w / 2 ? -90 : this.geo.w + 90); yield* (kind === 'fish' ? this.snacks() : this.chase()); } // you took his toy to the other screen
  enter(x) { this.surf = this.floor; this.mode = 'ground'; this.cat.air = false; this.cat.x = x; this.cat.y = this.geo.floor; }

  *call() {
    this.busy = true; if (this.asleep) { this.asleep = false; this.cat.mood = 'calm'; } yield* this.stepOut(); if (this.mode === 'air') yield () => this.mode === 'ground'; this.emote('!');
    const far = this.beyond(this.mouse.x, this.mouse.y); if (far) { this.busy = false; yield* this.goTo(far, 200); this.busy = true; }
    const x = clamp(this.mouse.x, 60, this.geo.w - 60), below = this.surfaces.filter((s) => s.y > this.mouse.y - 10 && x > s.x1 + 40 && x < s.x2 - 40).sort((a, b) => a.y - b.y)[0] || this.floor;
    if (below.id !== this.surf?.id) { if (!below.id && this.surf?.id) yield* this.down(); else yield* this.jumpTo(below, x - 40); } yield* this.walkTo(this.slot(x, 44, this.cat.x < x ? -1 : 1), 250); this.cat.face = Math.sign(x - this.cat.x) || 1; this.cat.set('sit'); this.cat.mood = 'happy'; yield .35; this.busy = false; yield* this.meow(); this.heart(); this.cat.blissT = 0; yield rnd(4, 7);
  }
  *greet() { if (this.asleep) yield* this.wake(); yield* this.call(); for (let i = 0; i < 3; i++) { this.heart(); yield .3; } }

  // ---- company: watching you work --------------------------------------------
  // Main says that you typed (never what) and which window you are in.
  setWork({ n, fg }) {
    this.fg = fg; if (!n) return; this.keys += n; this.keyT = this.t; this.read = (this.read + n / 46) % 1; // his eyes read along, a line every 46 keys
    if (this.t < this.watchT) { this.cat.headY.v += Math.min(n, 3) * 6; if (chance(.05)) this.cat.earTwitch[Math.random() * 2 | 0] = .5; }
  }
  get typing() { return this.keys > 3.5; } // leaky count: about two keys a second, for a few seconds
  get quiet() { return Math.min(this.mouse.still, this.t - this.keyT); }
  get working() { return this.quiet < 8; }
  // Where the work is: the line you are writing, or else the cursor.
  work() { const m = this.mouse, W = this.typing && this.windows.find((w) => w.id === this.fg); return W ? [W.x + W.w * (.12 + .76 * this.read), W.y + W.h * .45] : [m.x, m.y]; }
  *watch(secs = rnd(30, 75)) {
    const c = this.cat, m = this.mouse; this.busy = true; if (this.asleep) yield* this.wake(); yield* this.stepOut(); if (this.mode === 'air') yield () => this.mode === 'ground';
    const far = this.beyond(m.x, m.y); if (far) yield* this.goTo(far); // you are on the other screen: go and see
    this.busy = false; const near = (s) => Math.abs(clamp(m.x, s.x1, s.x2) - m.x), ledge = this.surfaces.filter((s) => s.id && s.id === this.fg && s.x2 - s.x1 > 300 * c.scale).sort((a, b) => near(a) - near(b))[0], s = ledge && chance(.6) ? ledge : this.floor;
    const mx = clamp(m.x, s.x1, s.x2), gap = rnd(110, 180); let d = Math.sign(c.x - mx) || 1; if (mx + d * gap > s.x2 - 40 || mx + d * gap < s.x1 + 40) d = -d; const x = mx + d * gap; // beside the cursor, not in its way
    if (s.id && this.surf?.id !== s.id) yield* this.jumpTo(s, x); else if (!s.id && this.surf?.id) yield* this.down(); if (this.surf?.id !== s.id) return; yield* this.walkTo(x, Math.abs(x - c.x) > 400 ? 150 : rnd(62, 90));
    const rest = chance(.4) ? ['loaf', { yaw: .34, Hy: -44 }] : ['sit', { yaw: .34, Hx: 10, cx: 5 }], pose = (o, w = 9) => c.set(rest[0], { ...rest[1], ...o }, w), t0 = this.t; let asked = false;
    while (this.t < t0 + secs && this.surf?.id === s.id) {
      this.watchT = this.t + 3.5; this.lookAt = () => this.work(); const [wx] = this.work(), q = this.quiet, r = Math.random(); if (Math.abs(wx - c.x) > 50) c.face = Math.sign(wx - c.x); if (q > 40) break; if (q < 3) asked = false;
      if (q > 7 && !asked) { asked = true; this.lookAt = () => this.headPos(); pose({ yaw: .04, tilt: .2 }); yield .7; this.emote('?'); yield 1.6; pose({ yaw: .04, tilt: -.12 }); yield 1.3; } // you stopped: he checks on you
      else if (r < .15) yield* this.slowBlink(pose);
      else if (r < .33) { pose({ tilt: pick([-.2, .22]), wide: .7 }, 11); yield rnd(1.2, 2.2); } // hm, interesting
      else if (r < .39 && this.t - t0 > 25) { pose({}); c.play('yawn', 1.95, ACTS.yawn); yield 2.2; }
      else { pose({ wide: this.typing ? .55 : .1 }); yield rnd(1.8, 3.4); }
    }
    this.lookAt = null; this.watchT = 0; if (this.surf?.id !== s.id) return; if (this.t >= t0 + secs && chance(.2 + (1 - this.energy) * .5)) yield* this.nap(rnd(40, 80)); else if (chance(.5)) yield* this.stretch();
  }
  // Looks straight at you and closes his eyes slowly. In cat, that means "I love you".
  *slowBlink(pose) { this.lookAt = () => this.headPos(); pose({ yaw: .04 }, 8); yield 1; pose({ yaw: .04, eye: 0 }, 5.5); yield 1.1; this.heart(); pose({ yaw: .04 }, 5); yield 1.2; }

  // ---- hunting your cursor --------------------------------------------------
  // Clicks go through him until he is done with it. If you allow it, he really gets hold of it (paws.js).
  get mouseHere() { const m = this.mouse; return m.x > 0 && m.x < this.geo.w && m.y > 0 && m.y < this.geo.h; }
  *hunt(eager, may = eager || this.t > (this.pawNext || 0)) { // eager: you teased him. Left to himself, he only bothers your real cursor every few minutes
    this.mayPaw = may; let toy = rnd(1, 4) | 0, touched = false; const c = this.cat, m = this.mouse, k = c.scale, turn = () => { if (Math.abs(m.x - c.x) > 14) c.face = Math.sign(m.x - c.x); }; this.huntT = this.t; if (!this.surf || !this.mouseHere) return yield* this.hang();
    const eye = () => [m.x, m.y]; this.lookAt = eye; turn(); c.mood = 'alert'; c.set('sit', { wide: .8, yaw: .3, Hx: 9 }); yield eager ? .4 : rnd(1.6, 3.4); let got = false;
    for (let i = rnd(2, 5) | 0; i > 0 && !got && this.mouseHere; i--) {
      if (!this.surf) return; const S = this.surf, T = this.t + (eager ? 1.6 : 3), want = 62 * k; this.lookAt = eye; c.mood = 'alert';
      while (this.t < T && this.surf) { // creep closer, belly low; run first if it is far
        const s = this.surf, x = clamp(m.x - Math.sign(m.x - c.x) * want, s.x1 + 26 * k, s.x2 - 26 * k), d = Math.abs(x - c.x); if (d < 16) break; const run = d > 300; c.set(run ? 'stand' : 'crouch', run ? { yaw: .5, ta: -2.7, wide: 1 } : { Hy: -39, hy: -25, my: -21, cy: -20, wide: 1 }, 11); this.goal = { x, speed: (run ? 290 : 52) * this.pace }; const t = this.t + .22; yield () => !this.goal || this.t > t;
      }
      this.goal = null; turn(); const up = clamp((c.y - m.y) / 400, 0, 1); c.set('crouch', { wide: 1, pitch: .06 - up * .38 }, 12); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.55, 1.1); c.stop(); if (this.surf?.id !== S.id) return; if (!this.mouseHere) break;
      const h = c.y - m.y, dx = Math.abs(m.x - c.x); turn();
      if (h > 420) { c.set('sit', { wide: 1, pitch: -.25, yaw: .25 }); yield .3; c.play('chatter', rnd(1, 1.7), ACTS.chatter); yield 1.9; if (chance(.5)) continue; } // too high: tells it off, and may try anyway
      got = h < 62 * k && dx < 84 * k ? yield* this.swat() : yield* this.pounce(); if (this.mode === 'held') return;
      if (got && this.toyed) { touched = true; if (!eager) this.pawNext = this.t + rnd(120, 260); if (toy-- > 0 && this.surf) { got = false; i++; } } // it moves! Again!
    }
    this.energy -= .1; this.huntT = this.t; c.stop(); c.mood = 'happy'; got ||= touched;
    if (got && (touched || Math.hypot(m.x - c.x, m.y - c.y + 30 * k) < 110)) { c.set('sit', { happy: 1 }); this.heart(); yield .4; this.emote('♪'); yield 1.4; } // got it!
    else if (got) { this.lookAt = () => [c.x + c.face * 40 * k, c.y]; c.set('crouch', { pitch: .34, Hy: -30, yaw: .3 }); yield 1.1; this.emote('?'); yield .5; this.lookAt = eye; c.set('sit', { tilt: .2, wide: .7 }); yield 1.6; } // but... it was right here
    this.lookAt = null; if (!got && chance(.6)) yield* this.groom(); else yield* this.sit(rnd(.8, 2)); // never wanted it anyway
  }
  *swat() { const c = this.cat, m = this.mouse, k = c.scale; this.toyed = false; this.ghostT = this.t + 2; let hit = false; for (let i = 0; i < 2 && !hit; i++) { c.set('bat', {}, 17); yield .16; c.play('bat', .62, ACTS.bat); yield .28; hit = Math.hypot(c.x + c.face * 48 * k - m.x, c.y - 24 * k - m.y) < 34; if (hit) { play('tap', .5); this.toyed = this.nudgeCursor(); } yield this.toyed ? .5 : .28; } this.ghostT = this.t + 1.2; return hit; }
  // t: what to jump at (your cursor, the feathers, a flying treat). grab: a prop to hold on to if he gets it.
  *pounce(t = this.mouse, { r = 20, grab, quick } = {}) {
    const c = this.cat, m = { get x() { return t.x + (grab ? clamp(t.vx || 0, -500, 500) * .22 : 0); }, get y() { return t.y; } }, hold = () => { if (t === this.mouse) this.toyed = this.clasp(); else if (grab?.kind === 'wand') { if (!grab.grip) this.grab(grab); } else if (grab && !grab.mouth) { grab.free = grab.held = false; grab.mouth = this; } }, k = c.scale, S = this.surf, d = c.face, low = (this.toyed = false, c.y - m.y < 74 * k), x = clamp(m.x - d * (low ? 30 : 36) * k, S.x1 + 30 * k, S.x2 - 30 * k), h = clamp(c.y - m.y - 72 * k, 16 * k, 300); this.ghostT = this.t + 9; c.set('crouch', { hy: -18, my: -16, cy: -14, Hy: -29, wide: 1 }, 26); yield quick ? .05 : .1; if (this.surf?.id !== S.id) return false;
    if (low) { this.launch(x, S.y, S); c.set('leap', { wide: 1, pitch: .12 }, 18); yield () => this.mode !== 'air'; this.ghostT = this.t + 1.2; if (this.mode !== 'ground') return false; const hit = Math.hypot(c.x + d * 30 * k - t.x, (c.y - t.y) * .5) < 30; if (hit) hold(); c.set('crouch', { pitch: .3, Hy: -30, wide: hit ? 1 : 0 }, 18); if (hit) play('tap', .5); yield .7; this.letGo(); return hit; } // on the ground: both paws on it
    this.launch(x, S.y, S); this.vy = -Math.sqrt(2 * G * h); this.vx = clamp((x - c.x) * G / -this.vy, -950, 950); c.set('snatch', {}, 20); let got = false;
    yield () => { if (!got && (Math.hypot(c.x + d * 37 * k - t.x, c.y - 72 * k - t.y) < r || (grab && Math.hypot(c.x + d * 26 * k - t.x, c.y - 62 * k - t.y) < r))) { got = true; hold(); } return got || this.vy > 0 || this.mode !== 'air'; }; if (this.mode === 'air') { const T = Math.sqrt(2 * Math.max(8, S.y - c.y) / G); this.vx = clamp(this.vx * .25, (S.x1 + 26 * k - c.x) / T, (S.x2 - 26 * k - c.x) / T); if (got) { this.vy = Math.max(this.vy, -140); play('tap', .5); } }
    yield () => this.mode !== 'air'; this.ghostT = this.t + (this.paw ? 2.4 : 1.2); if (this.mode === 'ground') yield* this.settle(); if (this.paw) { c.set('crouch', { pitch: .3, Hy: -30, wide: 1 }, 18); yield rnd(.5, .9); this.letGo(); } return got;
  }

  // ---- toys and mischief ----------------------------------------------------
  sprite(...a) { return sprite(...a); }
  drop(kind, x, y, w, h, ox, oy, draw, z, extra = {}) { const o = Object.assign(sprite(w, h, ox, oy, draw, this.cat.scale, z), { kind, x, y, owner: this, gen: this.brain, vx: 0, vy: 0, born: this.t, r: 12 * this.cat.scale }, extra); this.props.add(o); this.root.append(o.el); o.put(); return o; }
  remove(o, quick) { if (!o || o.dying) return; o.dying = quick ? .01 : .3; }
  prop(kind, whose) { for (const o of this.props) if (o.kind === kind && !o.dying && (!whose || o.owner === whose)) return o; return null; }
  throwBall(x, y, vx, vy) { const b = this.prop('ball'); if (b) { Object.assign(b, { born: this.t }); return b; } play('pop'); return this.drop('ball', x, y, 30, 30, 15, 15, A.yarn, 6, { vx, vy, free: true }); }
  ballBusy() { return !!this.prop('ball') && this.all.some((w) => w !== this && (w.scene?.ball || w.into === 'yarn')); }
  ballgame() { // whoever is closest to the ball plays, the others watch
    if (this.all.some((w) => w.scene?.ball)) return; const B = this.prop('ball'), far = (w) => (B ? Math.hypot(w.cat.x - B.x, w.cat.y - B.y) : 0), [a, b] = this.all.filter((w) => this.able(w)).sort((p, q) => far(p) - far(q)); if (a) a.do(b ? a.rally(b) : a.chase()); else if (!this.busy) this.do(this.chase());
  }
  *yarn() { const d = this.cat.x < this.geo.w / 2 ? 1 : -1; if (!this.prop('ball')) this.throwBall(clamp(this.cat.x + d * rnd(160, 340), 40, this.geo.w - 40), Math.max(40, this.cat.y - 420), d * 60, 0); yield* this.chase(); }
  *chase() {
    const c = this.cat; if (this.asleep) { this.asleep = false; yield* this.wake(); } yield* this.stepOut(); let plays = rnd(4, 8) | 0; const stop = this.t + 70;
    while (plays > 0 && this.t < stop) {
      const b = this.prop('ball'); if (!b) break; this.lookAt = () => [b.x, b.y]; const s = this.surf; if (!s) { yield () => this.mode === 'ground'; continue; }
      if (b.held || Math.abs(b.y + b.r - s.y) > 26) { if (b.held) { c.set('sit', { wide: 1 }); yield .3; continue; } c.set('crouch', { wide: 1 }); yield .25; if (Math.hypot(b.vx, b.vy) > 40) continue; const t = this.surfaces.find((q) => Math.abs(q.y - b.y - b.r) < 8 && b.x > q.x1 && b.x < q.x2); if (!t || t.id === s.id) { yield .4; continue; } if (!t.id && s.id) yield* this.down(); else yield* this.jumpTo(t, b.x - 40); continue; }
      const side = Math.sign(c.x - b.x) || 1; const gap = 40 * c.scale; if (Math.abs(b.x - c.x) > gap + 26) { const d = Math.abs(b.x - c.x); this.goal = null; c.face = -side; c.set('stand', d > 200 ? { yaw: .5, ta: -2.7 } : {}, 13); this.goal = { x: clamp(b.x + side * gap, s.x1 + 20, s.x2 - 20), speed: (d > 200 ? 300 : 110) * this.pace }; const T = this.t + .22; yield () => !this.goal || this.t > T; if (Math.abs(b.x + side * gap - c.x) > 30 && !(b.x < s.x1 + 50 || b.x > s.x2 - 50)) continue; }
      this.goal = null; c.face = -side; if (Math.abs(b.vx) < 60 && chance(.5)) { c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); c.mood = 'alert'; yield rnd(.5, 1); c.stop(); }
      c.set('bat', {}, 17); yield .16; c.play('bat', .62, ACTS.bat); yield .27; const dir = b.x < s.x1 + 70 ? 1 : b.x > s.x2 - 70 ? -1 : -side; if (!b.held && Math.abs(b.x - c.x) < gap + 50) { b.vx = dir * rnd(230, 560); b.vy = -rnd(120, 360); b.free = true; play('bounce'); } plays--; yield .3;
    }
    this.lookAt = null; this.energy -= .15; yield* this.sit(rnd(1, 2)); const b = this.prop('ball'); if (b && !b.held && this.t - b.born > 20) this.remove(b);
  }
  *feed() { // to each his own bowl, and not on top of somebody else
    this.busy = true; if (this.asleep) yield* this.wake(); yield* this.stepOut(); const c = this.cat, S = this.surf || this.floor, den = this.prop('box'); const taken = [...this.rest().filter((w) => w.surf?.id === S.id && !w.hidden).map((w) => w.dish ?? w.cat.x), ...(den ? [den.x] : [])], spots = [1, -1].flatMap((d) => [110, 170, 240, 320].map((l) => { const bx = clamp(c.x + d * l, S.x1 + 40, S.x2 - 40); return { d: Math.sign(bx - c.x) || d, bx, free: Math.min(130 * c.scale, ...taken.map((x) => Math.abs(bx - d * 20 * c.scale - x))) - l * .05 }; })), { d, bx } = spots.reduce((a, b) => (b.free > a.free ? b : a)); this.dish = bx - d * 20 * c.scale; let left = 1; const o = this.drop('bowl', bx, S.y, 44, 34, 22, 30, (g) => A.bowl(g, left), 7, { on: S.id, spring: new Spring(16, .4, .2) }); play('pop'); this.emote('!'); this.lookAt = () => [o.x, o.y]; yield .4;
    yield* this.walkTo(bx - d * 38 * c.scale, 130); c.face = d; this.lookAt = null; c.set('eat', {}, 10); c.mood = 'happy'; yield .45; c.play('eat', 0, ACTS.eat); for (let i = 0; i < 13; i++) { yield .33; play('crunch'); left = 1 - (i + 1) / 13; o.paint(); if (i % 3 === 1) this.crumb(o.x, o.y - 12); } c.stop(); yield .2; c.set('sit'); this.heart(); yield .5; this.heart(); this.remove(o); this.energy = Math.min(1, this.energy + .3); this.busy = false; this.dish = undefined; yield* this.groom();
  }
  *box() {
    if (this.cat.inBox) return yield* this.boxLife(); if (this.prop('box') && (this.all.some((w) => w.cat.inBox) || this.prop('box').home)) return yield* this.hang(); this.busy = true; if (this.asleep) yield* this.wake(); if (this.surf?.id) yield* this.down(); const c = this.cat, S = this.surf || this.floor, d = c.x < S.x2 - 220 ? 1 : -1, x = clamp(c.x + d * 165, S.x1 + 70, S.x2 - 70), dr = (g) => { A.boxBack(g); A.boxFront(g); };
    const o = this.prop('box') || this.drop('box', x, -60, 96, 46, 48, 42, dr, 4, { heavy: true, vy: 200, spring: new Spring(17, .35, 0) }); this.lookAt = () => [o.x, o.y - 20]; c.set('crouch', { wide: 1 }); Object.assign(o, { owner: this, gen: this.brain, leave: 0 }); yield () => o.rest; c.set('stand'); yield .5; yield* this.hopIn(o, true); if (!c.inBox && !o.home) o.leave ||= this.t + 6;
  }
  *hopIn(o, curious) {
    const c = this.cat, gone = () => o.dying || !this.props.has(o); if (this.surf?.id) yield* this.down(); if (!this.surf || gone()) return; const d = Math.sign(o.x - c.x) || 1; yield* this.walkTo(o.x - d * 78 * c.scale, curious ? 60 : 95); c.face = d; this.lookAt = () => [o.x, o.y - 20];
    if (curious) { c.set('peek', { pitch: .1, Hy: -40 }); yield 1; this.emote('?'); yield .7; } c.set('crouch'); c.play('wiggle', .6, ACTS.wiggle); yield .65; if (!this.surf || gone()) { this.busy = false; return; }
    this.launch(o.x, this.floor.y, this.floor); yield () => this.mode === 'ground'; c.x = o.x; c.inBox = true; o.home = false; o.owner = this; o.leave = 0; o.el.style.display = 'none'; this.boxProp = o; o.spring.v = 5; c.set('box', {}, 16); this.lookAt = null; this.busy = false; yield 1.2; yield* this.boxLife();
  }
  *boxLife(quiet) {
    const c = this.cat; c.set('box', {}, 16); c.mood = 'happy'; const end = this.t + rnd(22, 50); if (!quiet) { yield rnd(2, 5); this.tell('box'); } while (this.t < end) { yield rnd(3, 6); const m = Math.random(); if (m < .4) { c.set('box', { hy: -8, my: -12, cy: -14, Hy: -24, tbx: -14, tby: -8, tl: 10, wide: 1 }, 12); yield rnd(.9, 2); c.set('box', {}, 15); yield .5; } else if (m < .6) { c.play('yawn', 1.95, ACTS.yawn); yield 2.2; } else if (m < .7) yield* this.meow(.5); else { this.lookAt = this.glance(); yield 1.6; this.lookAt = null; } }
    yield* this.outOfBox();
  }
  // Asked to do something while in his box: he hops out, does it, and then goes back in (see free).
  *stepOut() { if (!this.cat.inBox) return; if (this.boxProp) this.boxProp.home = true; yield* this.outOfBox(); }
  *outOfBox() { if (!this.cat.inBox) return; const d = this.cat.x < this.geo.w - 200 ? 1 : -1; this.cat.face = d; this.cat.set('box', { hy: -10, my: -16, cy: -22, Hy: -42 }, 18); yield .22; this.leaveBox(); this.launch(this.cat.x + d * 120, this.geo.floor, this.floor); yield () => this.mode === 'ground'; yield* this.settle(); }
  leaveBox() { const c = this.cat; if (!c.inBox) return; c.inBox = null; if (this.boxProp) { this.boxProp.el.style.display = ''; this.boxProp.spring.v = -4; this.boxProp.leave = this.boxProp.home ? 0 : this.t + 9; this.boxProp = null; } }
  *mug() {
    const S = this.surf, c = this.cat; if (!S?.id || S.perch) return yield* this.hang(); const L = S.x1 > 50, R = S.x2 < this.geo.w - 50; if (!L && !R) return yield* this.loaf(); const d = L && R ? (c.x < (S.x1 + S.x2) / 2 ? -1 : 1) : L ? -1 : 1, edge = d < 0 ? S.x1 : S.x2, k = c.scale;
    const o = this.drop('mug', edge - d * 17 * k, S.y, 34, 32, 14, 28, A.mug, 5, { on: S.id, spring: new Spring(16, .4, .2) }); play('pop'); yield .5; yield* this.walkTo(edge - d * 66 * k, 60); if (this.surf?.id !== S.id) return this.remove(o); c.face = d; c.set('sit', { yaw: .4 }); this.lookAt = () => [o.x, o.y - 10]; yield 1.3; this.lookAt = null; yield 1.1; // checks that you are watching
    for (let i = 0; i < 3; i++) { this.lookAt = () => [o.x, o.y - 10]; c.set('bat', {}, 13); yield .35; c.play('bat', .62, ACTS.bat); yield .28; if (this.surf?.id !== S.id) return this.remove(o); play('tap'); if (i < 2) { o.x += d * 7 * k; o.rot = d * .16; yield .12; o.rot = 0; yield .2; c.set('sit', { yaw: .1 }); this.lookAt = null; yield rnd(.7, 1.4); } else { o.on = null; o.vx = d * 95; o.vy = -60; o.vr = d * 5.5; o.fragile = true; } }
    yield .15; c.set('peek', {}, 9); this.lookAt = () => [o.x, o.y]; const T = this.t + 2.5; yield () => o.broken || this.t > T; yield 1.1; this.lookAt = null; c.set('sit'); yield 1; c.set('shy', {}, 9); yield 1.6; yield* this.sit(rnd(1, 3));
  }
  newFly() { return this.drop('fly', this.geo.w * Math.random(), -30, 28, 28, 14, 14, (g) => A.butterfly(g, 1), 8, { ph: rnd(0, 9), high: 120, fly: true, leave: this.t + 60 }); }
  *butterfly() {
    const c = this.cat, s = this.cat.scale; yield* this.stepOut(); const o = this.newFly(); o.goal = () => [c.x + Math.cos(c.theta) * 34 * s, c.y - (o.high + 60) * s]; this.lookAt = () => [o.x, o.y]; c.set('sit', { wide: 1 }); c.mood = 'alert'; yield 4.2;
    for (let i = rnd(2, 4) | 0; i > 0 && this.surf; i--) { yield* this.leapAt(o); if (!this.surf) return this.remove(o); c.set('sit', { wide: .6 }); yield rnd(.7, 1.6); o.high = 115; yield 1; }
    o.goal = () => [o.x + 260, -160]; o.leave = this.t + 5; yield 2.2; this.lookAt = null; yield* pick([() => this.meow(.5), () => this.sit(1)])();
  }
  *leapAt(o) {
    const c = this.cat, s = c.scale; if (Math.abs(o.x - c.x) > 20) c.face = Math.sign(o.x - c.x); c.set('crouch', { pitch: -.32, wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.7, 1.2); if (!this.surf) return; const S = this.surf; c.face = Math.sign(o.x - c.x) || c.face; const to = clamp(o.x - c.face * 30 * s, S.x1 + 30, S.x2 - 30); this.launch(to, S.y, S); this.vy = -Math.sqrt(2 * G * 88 * s); this.vx = clamp((to - c.x) * 1.4, -130, 130); c.set('snatch', {}, 19); yield () => this.vy > -230 || this.mode === 'ground'; if (this.mode === 'air') { c.play('snatch', .3, ACTS.snatch); o.high = rnd(150, 210); yield () => this.vy > 70 || this.mode === 'ground'; if (this.mode === 'air') c.set('fall', { pitch: -.12 }, 13); } yield () => this.mode === 'ground'; yield* this.settle(); c.set('sit', { wide: .6 });
  }
  *rideIcon(o, spots) {
    const c = this.cat, s = { id: -1, icon: true, x1: o.x - 20, x2: o.x + 68, y: o.y + 3 }; s.x1 = o.x + 24 - 40 * c.scale; s.x2 = o.x + 24 + 40 * c.scale; yield* this.jumpTo(s, o.x + 24); if (!this.surf?.icon) return; const S = this.surf; c.set('sit'); yield rnd(1, 2); c.set('peek', {}, 9); yield .9;
    const cell = o.w > 50 ? o.w : 76, free = [-1, 1].flatMap((d) => [3, 2, 1].map((l) => d * l * cell)).filter((l) => { const nx = o.x + l; return nx > this.geo.left + 14 && nx < this.geo.right - 80 && !this.coverAt(nx + 24, o.y + 30) && !spots.some((q) => q !== o && Math.abs(q.x - nx) < 76 && Math.abs(q.y - o.y) < 88); }); if (!free.length || this.surf !== S) return; const dx = pick(free.slice(0, 2)), d = Math.sign(dx);
    c.face = d; c.set('crouch', { hx: -14, cx: 12, fnx: 18, ffx: 8, bnx: -18, bfx: -9, wide: 1 }, 14); c.play('wiggle', .7, ACTS.wiggle); yield .75; c.mood = 'happy'; const x0 = o.x, t0 = this.t, D = .55 + Math.abs(dx) / 330; let lastSent = 0; c.squash.v = 2;
    yield () => { const u = clamp((this.t - t0) / D), k = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, nx = x0 + dx * k; if (this.surf !== S) return true; c.headX.v -= (nx - o.x) * .8; c.x += nx - o.x; S.x1 += nx - o.x; S.x2 += nx - o.x; o.x = nx; if (this.t - lastSent > .022 || u >= 1) { lastSent = this.t; this.desk.ask('icon-move', { i: o.i, x: nx, y: o.y, last: u >= 1 }); } return u >= 1; };
    c.set('sit', { happy: 1 }); this.heart(); yield 1.5;
  }
  coverAt(x, y) { return this.windows.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h); }
  *iconSurf() {
    const all = yield* this.until(this.desk.ask('icons'), 2), k = this.cat.scale; const ok = (all || []).filter((o) => o.x > this.geo.left && o.x < this.geo.right - 60 && o.y > 105 * k && o.y < this.geo.floor - 80 && !this.coverAt(o.x + 24, o.y + 24) && !this.coverAt(o.x + 24, o.y - 50)); if (!ok.length) return yield* this.wander();
    yield* this.rideIcon(pick(ok), all); if (this.surf?.icon) { this.cat.set('crouch'); yield .3; const x = clamp(this.cat.x + this.cat.face * 80, 50, this.geo.w - 50); this.launch(x, this.geo.floor, this.floor); yield () => this.mode === 'ground'; yield* this.settle(); }
  }

  // ---- entrances and exits --------------------------------------------------
  *arrive() {
    this.surf = this.floor; this.busy = true; if (this.settings.visits < 1) return yield* this.unwrap(); // a present, only the very first time
    const s = pick([-1, 1]); this.enter(s < 0 ? -100 : this.geo.w + 100); this.hidden = false; this.cat.snap('stand'); this.cat.theta = s < 0 ? 0 : Math.PI; this.cat.face = -s; yield .6; yield* this.walkTo(this.geo.w / 2 + s * rnd(120, 420), 86, true); this.busy = false; yield* this.sit(.8); yield* this.meow(); this.heart(); yield 2;
  }
  *unwrap() { // a present falls from the sky, and something inside is wriggling
    this.hidden = true; this.busy = true; yield 1; const k = this.cat.scale, m = this.geo.w * .5, x = [0, 1, -1, 2, -2, 3, -3].map((i) => m + i * 120 * k).find((q) => ![...this.props].some((o) => /gift|box|bed|post/.test(o.kind) && Math.abs(o.x - q) < 105 * k)) ?? m; const o = this.drop('gift', x, -80, 74, 80, 37, 74, (g) => { A.gift(g); g.translate(0, -39); A.giftLid(g); }, 5, { heavy: true, vy: 100, spring: new Spring(16, .3, 0) }); yield () => o.rest; play('land', 1); yield .9; const T = this.t + 11;
    while (!o.opened && this.t < T) { const t1 = this.t + .55; play('tap', .5); yield () => { o.rot = Math.sin((this.t - t1) * 34) * .055 * clamp((t1 - this.t) / .3); return this.t > t1 || o.opened; }; o.rot = 0; o.spring.v = 1.6; const t2 = this.t + rnd(.6, 1.2); yield () => this.t > t2 || o.opened; }
    o.spring.v = 7; yield .16; o.paint((g) => A.gift(g)); this.drop('lid', x, o.y - 39 * k, 74, 44, 37, 32, A.giftLid, 6, { vx: -150, vy: -640, vr: -6, heavy: true, loose: true }); play('chime'); this.confetti(x, o.y - 40 * k); this.hidden = false; const c = this.cat; c.x = x; c.y = this.geo.floor; this.surf = this.floor; this.mode = 'ground'; c.theta = 0; c.face = 1; this.el.style.zIndex = 4; this.rim = o.y - 39 * k; const inside = (Hy, over = {}, w = 9) => c.set('box', { hy: -8, my: -12, cy: Math.max(-26, Hy + 14), Hy, tbx: -12, tby: -8, tl: 8, ta: 0, yaw: 0, wide: 1, ...over }, w);
    inside(-12); Object.assign(c.cur, c.over); yield .7; inside(-31, {}, 7); yield .5; c.earTwitch[0] = .6; yield .35; c.earTwitch[1] = .6; yield .5; // first, two ears
    inside(-52, {}, 11); this.lookAt = () => [c.x - 300, c.y - 60]; yield .9; this.lookAt = () => [c.x + 300, c.y - 60]; yield .8; this.lookAt = () => this.headPos(); yield .7; inside(-24, {}, 20); o.spring.v = 2.5; yield .8; // looks left, looks right, sees you, hides
    inside(-50, { tilt: .16 }, 7); yield 1; c.set('box', { hy: -14, my: -22, cy: -34, Hy: -62, tbx: -12, tby: -10, tl: 8, ta: 0, yaw: .04 }, 10); yield .5; yield* this.meow(); yield .3; // then decides that you are all right
    c.set('box', { hy: -8, my: -12, cy: -18, Hy: -38 }, 20); yield .16; this.launch(x + 105 * Math.max(.7, k), this.geo.floor, this.floor); this.vy = -Math.sqrt(2 * G * 88 * k); this.vx = 105 * Math.max(.7, k) / (2 * -this.vy / G); o.spring.v = 4; yield () => this.vy > -60 || this.mode !== 'air'; this.rim = null; this.el.style.zIndex = ''; yield () => this.mode === 'ground'; yield* this.settle(); this.busy = false;
    c.play('shake', .7, ACTS.shake); yield .9; this.lookAt = null; c.play('sniff', 1.8, ACTS.sniff); yield 1.9; yield* this.walkTo(c.x + 70, 46); this.lookAt = this.glance(); yield .9; this.lookAt = null; yield* this.stretch(); c.set('sit'); yield .5; // a new place: shakes off the paper, has a sniff, a stretch
    yield* this.slowBlink((o2, w = 9) => c.set('sit', o2, w)); this.lookAt = null; yield* this.meow(.6); yield* this.nuzzled();
  }
  *bye() { this.busy = this.leaving = true; this.asleep = false; yield* this.outOfBox(); if (this.mode === 'air') yield () => this.mode === 'ground'; this.cat.set('sit'); yield .3; yield* this.meow(); this.heart(); yield .5; for (const o of this.props) if (o.kind === 'find') this.collect(o, true); else if (!o.keep) this.remove(o); if (this.surf?.id) yield* this.down(); yield* this.walkTo(this.cat.x > this.geo.w / 2 ? this.geo.w + 110 : -110, 420, true); yield* this.quit(); }
  *quit() { this.gone = true; if (this.all.every((w) => w.gone)) this.desk.send('bye'); for (;;) yield 9; }

  // ---- little things that float ---------------------------------------------
  puff(draw, w, x, y, o) { if (this.fx.length > 90) return; const s = Object.assign(sprite(w, w, w / 2, w / 2, draw, this.cat.scale, 9), { x, y, vx: 0, vy: 0, g: 0, life: 1.4, t: 0, vr: 0, grow: .25, wob: 0 }, o); this.fx.push(s); this.root.append(s.el); s.put(); }
  headPos() { const c = this.cat, p = c.final; return [c.x + p.Hx * c.scale * (c.dir ?? 1), c.y + (p.Hy + this.sink.x) * c.scale]; }
  heart(n = 1) { const [x, y] = this.headPos(); for (let i = 0; i < n; i++) this.puff((g) => A.heart(g, 0, 0, .95), 26, x + rnd(-22, 22), y - 30 * this.cat.scale, { vy: -rnd(34, 52), wob: rnd(5, 10), life: 1.7, rot: rnd(-.2, .2) }); }
  glyph(ch, size, o) { const [x, y] = this.headPos(); this.puff((g) => { g.font = `800 ${size}px 'Segoe UI', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 4.4; g.strokeStyle = '#5a3423'; g.strokeText(ch, 0, 0); g.fillStyle = '#fff3dc'; g.fillText(ch, 0, 0); }, 34, x + o.dx * this.cat.dir, y + o.dy, o); }
  zzz() { this.glyph('z', rnd(13, 19), { dx: 18, dy: -26 * this.cat.scale, vy: -20, vx: 9, life: 2.6, wob: 6 }); }
  emote(ch) { this.glyph(ch, 21, { dx: rnd(14, 30), dy: -40 * this.cat.scale, vy: -26, life: 1.1, wob: 2, rot: rnd(-.15, .25) }); }
  crumb(x, y) { for (let i = 0; i < 3; i++) this.puff((g) => { g.fillStyle = '#b87848'; g.beginPath(); g.arc(0, 0, 1.6, 0, 7); g.fill(); }, 6, x, y, { vx: rnd(-50, 50), vy: -rnd(60, 120), g: 500, life: .5, grow: .01 }); }
  confetti(x, y, n = 64) { const C = ['#f2797f', '#f8d06a', '#9fd0d2', '#b9a6f2', '#a8d59a', '#fff3dc']; for (let i = 0; i < n; i++) { const c = C[i % 6], k = i % 9 === 0; this.puff((g) => { if (k) return A.heart(g, 0, 0, .7, c, 0); g.fillStyle = c; g.beginPath(); g.roundRect(-2.4, -4, 4.8, 8, 1.4); g.fill(); }, 14, x, y, { vx: rnd(-330, 330), vy: -rnd(260, 780), g: 880, drag: 1.5, vr: rnd(-9, 9), life: rnd(1.8, 3), wob: 10, grow: .02 }); } }
  shatter(o) { o.broken = true; o.dying = .001; play('crash'); for (let i = 0; i < 9; i++) this.puff((g) => A.shard(g, i), 18, o.x + rnd(-6, 6), this.geo.floor - 8, { vx: rnd(-190, 190), vy: -rnd(120, 330), g: 1100, bounce: this.geo.floor - 5, vr: rnd(-10, 10), life: rnd(2, 3), grow: .01 }); for (let i = 0; i < 9; i++) this.puff((g) => { g.fillStyle = '#7a4a35'; g.beginPath(); g.arc(0, 0, rnd(1.4, 2.8), 0, 7); g.fill(); }, 8, o.x, this.geo.floor - 8, { vx: rnd(-150, 150), vy: -rnd(100, 280), g: 1000, life: .8, grow: .01 }); }

  // ---- frame ----------------------------------------------------------------
  step(dt) {
    this.t += dt; const c = this.cat, m = this.mouse; if (m.nx !== undefined) { const vx = (m.nx - m.x) / dt, vy = (m.ny - m.y) / dt, k = 1 - Math.exp(-dt * 22); if (m.x > -900) { m.vx += (vx - m.vx) * k; m.vy += (vy - m.vy) * k; } m.x = m.nx; m.y = m.ny; m.still = Math.hypot(m.vx, m.vy) < 12 ? m.still + dt : 0; }
    this.energy = clamp(this.energy + (this.asleep ? dt / 90 : -dt / 900 * (this.nat.tires || 1)), .05, 1); this.ride = Math.max(0, (this.ride || 0) - dt * 1.3); this.keys *= Math.exp(-dt / 1.8);

    // petting: move the cursor over the cat, no click needed
    this.sink.step(dt); const ghost = this.t < this.ghostT || this.seek || this.sink.x > 4 || this.prop('wand'), over = !this.hidden && this.mode === 'ground' && !this.menuOpen && !ghost && !!c.hit(m.x - c.x, m.y - c.y), sp = Math.hypot(m.vx, m.vy); this.over = over;
    this.petAcc = clamp(this.petAcc + (over && sp > 25 && sp < 1600 ? dt : -dt * .7), 0, .9); if (this.petAcc > .45) this.petT = 1; this.petT = Math.max(0, this.petT - dt); const was = this.petting; this.petting = this.petT > 0 && !this.pressed;
    if (this.petting) { if (!was) { this.heartT = 0; this.petStart = this.t; } this.heartT -= dt; if (this.heartT < 0) { this.heart(); this.heartT = rnd(.45, .8); this.settings.pets++; this.dirty = true; } if (this.t - this.petStart > 1.6 && !this.told) { this.told = true; this.tell('petted'); } if (this.t - this.petStart > 6 && !this.asleep && !c.inBox && c.pose !== 'belly' && !this.busy) { c.set('belly', {}, 6); c.play('squirm', 0, ACTS.squirm); } } else if (was) { this.told = false; if (c.pose === 'belly' && !this.asleep) { c.stop(); c.set('sit', {}, 8); } if (this.dirty) { this.dirty = false; this.desk.send('set', { pets: this.settings.pets }); } }
    if (this.petting && this.nat.timid && this.t - this.petStart > 3) this.trust = true; if (this.nat.timid && !this.trust && sp > 1500 && this.mode === 'ground' && !this.busy && !this.asleep && !c.inBox && !this.menuOpen && !ghost && this.surf && !this.surf.perch && this.t > (this.flinchT || 0) && Math.hypot(m.x - c.x, m.y - c.y + 30 * c.scale) < 170) { this.flinchT = this.t + 40; this.do(this.flinch()); }
    // wiggle the cursor next to him and he can't help it
    const ws = Math.abs(m.vx) > 220 ? Math.sign(m.vx) : 0; if (ws && ws !== this.wigS) { this.wigS = ws; this.wig++; } this.wig = over || this.petting ? 0 : this.wig * Math.exp(-dt / .7);
    if (this.wig > 3 && this.mode === 'ground' && !this.busy && !this.asleep && !this.pressed && !this.menuOpen && !c.inBox && !this.typing && this.t - this.huntT > 10 && Math.hypot(m.x - c.x, m.y - c.y + 30 * c.scale) < 330) { this.wig = 0; this.do(this.hunt(true)); }
    c.blissT = this.petting ? 1 : 0; this.purring = this.petting ? .38 : this.asleep && over ? .16 : 0;

    this.think(dt); this.stepPaw(dt); if (c.inBox && (this.goal || this.mode !== 'ground')) this.leaveBox(); // the box stays put, whatever happens
    if (this.mode === 'ground') {
      const g = this.goal; let v = 0, dir = c.face; if (g) { const d = g.x - c.x; if (Math.abs(d) < 3 || (Math.sign(d) !== dir && !c.turning && Math.abs(d) < 30)) this.goal = null; else { if (Math.sign(d) !== dir) c.face = Math.sign(d); v = Math.min(g.speed, 14 + Math.sqrt(2 * (g.speed > 120 ? 900 : 210) * Math.abs(d))); } }
      const acc = c.speed < v ? (v > 120 ? 900 : 210) : (c.speed > 120 ? 1300 : 420); c.speed += clamp(v - c.speed, -acc * dt, acc * dt); c.x += c.speed * Math.cos(c.theta) * dt; const S = this.surf;
      if (S?.id && (c.x < S.x1 - 10 || c.x > S.x2 + 10)) this.fall(true); if (this.ride > .5) c.cur.wide = Math.max(c.cur.wide, .9);
    } else if (this.mode === 'air') {
      const py = c.y; this.vy = Math.min(this.vy + G * dt, 2300); c.x += this.vx * dt; c.y += this.vy * dt; const pad = 34 * c.scale, mid = c.y - pad; if (!this.target) { if (c.x < pad && !this.beyond(-5, mid)) { c.x = pad; this.vx = Math.abs(this.vx) * .4; } if (c.x > this.geo.w - pad && !this.beyond(this.geo.w + 5, mid)) { c.x = this.geo.w - pad; this.vx = -Math.abs(this.vx) * .4; } }
      c.rot.w = 11; c.rot.t = clamp(Math.atan2(this.vy, Math.abs(this.vx) + 420) * .55, -.5, .38) * c.dir; if (this.vy > 60 && c.pose === 'leap') c.set('fall', { wide: 0, earL: 0, earR: 0 }, 9);
      if (this.vy > 0 && !this.target?.beyond) { const list = this.target ? [this.target.icon ? this.target : this.surfaces.find((q) => q.id === this.target.id && c.x > q.x1 - 25 && c.x < q.x2 + 25) || this.floor, this.floor] : this.surfaces; let hit = null; for (const s of list) if (py <= s.y + 2 && c.y >= s.y && c.x > s.x1 - (s.id ? 9 : 25) && c.x < s.x2 + (s.id ? 9 : 25) && (!hit || s.y < hit.y)) hit = s; if (!hit && c.y > this.geo.floor) hit = this.floor; if (hit) this.land(hit); }
    } else if (this.mode === 'held') {
      const k = 1 - Math.exp(-dt * 38); const no = this.t < (this.crossWait || 0), hx = no ? clamp(m.x, 20, this.geo.w - 20) : m.x, hy = no ? clamp(m.y, 20, this.geo.h - 20) : m.y; c.x += (hx - c.x) * k; c.y += (hy + 62 * c.scale - c.y) * k; c.swing.step(dt, clamp(m.vx * -.00085, -.95, .95)); if (Math.abs(m.vx) > 420) c.face = Math.sign(m.vx);
    }
    if (this.mode !== 'held') c.swing.step(dt, 0); c.rot.step(dt, this.mode === 'air' ? c.rot.t : 0);

    this.cross();

    // where the cat looks
    const [hx, hy] = this.headPos(); let L = this.lookAt?.(); if (!L && !this.goal && m.x > -900 && this.mode !== 'air') { const d = Math.hypot(m.x - hx, m.y - hy); if (d < 700 && (m.still < 6 || d < 160)) L = [m.x, m.y]; } if (L && !this.asleep) { const dx = L[0] - hx, dy = L[1] - hy, q = Math.hypot(dx, dy) || 1, w = Math.min(1, q / 130); c.look.tx = clamp(dx / q * w * 1.25, -1, 1); c.look.ty = clamp(dy / q * w * 1.1, -1, 1); if (!this.goal && this.mode === 'ground' && !this.busy && !this.lookAt && c.pose === 'sit' && Math.abs(dx) > 130 && Math.sign(dx) !== c.face && this.t - (this.lastTurn || 0) > 1.6) { c.face = Math.sign(dx); this.lastTurn = this.t; } } else { c.look.tx = 0; c.look.ty = 0; }

    this.stepProps(dt); c.step(dt);
  }
  // Nothing outstays its story. Whatever cuts it short (you pick him up, call him, feed him), what he was using goes away by itself: in how many seconds, or 0 to stay.
  stray(o) {
    const w = o.owner, cut = w.brain !== o.gen, k = o.kind; if (o.keep) return 0;
    if (k === 'find') { if (o.mouth && cut) Object.assign(o, { mouth: null, free: true, vx: 0, vy: 0 }); if (o.held || o.mouth || o.vx || o.vy || o.still === undefined) o.still = this.t; if (this.t - o.still > 45) this.collect(o, true); return 0; }
    if (k === 'gift') return cut || (!w.hidden && w.rim == null) ? 3.5 : 0; // he is out
    if (k === 'box') return o.home ? +!!w.dismissed : cut && !w.all.some((q) => q.boxProp === o) ? 9 : 0;
    if (k === 'bowl' || k === 'mug') return cut ? 6 : 0;
    if (k === 'jar') return this.t - Math.max(o.used || 0, o.born) > 48 ? 1 : 0;
    if (k === 'ball' || k === 'fish') { if (o.held || o.mouth || o.vx || o.vy || o.still === undefined) o.still = this.t; return this.t - o.still > 30 ? 1 : 0; }
    return 0;
  }
  stepProps(dt) {
    const F = this.geo.floor; if (this.lead) { const q = this.props.seen; if (!q || q[0] !== this.settings.things || q[1] !== this.geo || q[2] !== this.cat.scale) this.furnish(); }
    if (this.lead) for (const o of this.props) {
      if (o.keep) { this.stepThing(o, dt); continue; }
      if (o.dying) { o.dying -= dt; const k = clamp(o.dying / .3); o.sx = o.sy = k; o.a = k; if (o.dying <= 0) { o.el.remove(); this.props.delete(o); continue; } }
      const s = o.leave || o.dying ? 0 : this.stray(o); if (s) o.leave = this.t + s; if (o.leave && this.t > o.leave) this.remove(o);
      if (o.kind === 'wand') this.stepWand(o, dt);
      else if (o.mouth) { const w = o.mouth, [x, y] = w.headPos(), k = w.cat.scale; o.x = x + w.cat.dir * 9 * k; o.y = y + 11 * k; o.rot = w.cat.dir > 0 ? .1 : -.1; }
      else if (o.held) { const k = 1 - Math.exp(-dt * 40); o.x += (this.mouse.x - o.x) * k; o.y += (this.mouse.y - o.y) * k; o.rot += this.mouse.vx * dt * .03; }
      else if (o.perch) { const q = o.perch, [x, y] = q.headPos(), z = q.cat.scale, tx = x + 3 * z * q.cat.dir, ty = y - 25 * z, k = 1 - Math.exp(-dt * 4.5); o.x += (tx - o.x) * k; o.y += (ty - o.y) * k; o.landed ||= Math.hypot(tx - o.x, ty - o.y) < 2.5; o.ph += dt; o.vx = o.vy = 0; o.rot *= .95; o.sx = o.landed ? .55 + .45 * Math.abs(Math.sin(o.ph * 2.2)) : .3 + .7 * Math.abs(Math.sin(o.ph * 17)); } // sitting on somebody's head
      else if (o.fly) { o.landed = false; o.ph += dt; const [gx, gy] = o.goal(), wx = Math.sin(o.ph * 1.7) * 46 + Math.sin(o.ph * 3.1) * 16, wy = Math.sin(o.ph * 2.6) * 24 + Math.sin(o.ph * 9) * 5; o.vx += ((gx + wx - o.x) * 5 - o.vx * 3.6) * dt; o.vy += ((gy + wy - o.y) * 5 - o.vy * 3.6) * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot = clamp(o.vx * .002, -.5, .5); o.sx = .3 + .7 * Math.abs(Math.sin(o.ph * 17)); }
      else if ((o.kind === 'ball' || o.kind === 'fish' || o.kind === 'find') && o.free) { const py = o.y; o.vy += G * .8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; const r = o.r; let S = null; for (const s of this.surfaces) if (o.vy > 0 && py + r <= s.y + 3 && o.y + r >= s.y && o.x > s.x1 && o.x < s.x2 && (!S || s.y < S.y)) S = s; if (!S && o.y + r > F) S = this.floor; if (S) { o.y = S.y - r; if (o.vy > 130) { play('bounce', clamp(o.vy / 900)); o.vy *= o.kind === 'ball' ? -.52 : -.3; } else o.vy = 0; o.vx *= Math.exp(-dt * (o.kind === 'ball' ? .9 : 5)); if (o.kind !== 'ball') o.rot *= Math.exp(-dt * 9); if (Math.abs(o.vx) < 7) o.vx = 0; } if (o.x < r) { o.x = r; o.vx = Math.abs(o.vx) * .7; } if (o.x > this.geo.w - r) { o.x = this.geo.w - r; o.vx = -Math.abs(o.vx) * .7; } o.rot += o.vx * dt / r; }
      else if (o.fragile) { o.vy += G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt; if (o.y > F && !o.broken) this.shatter(o); }
      else if (o.loose) { o.vy += 1300 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += (o.vr || 0) * dt; if (o.y > F && o.vy > 0) { o.y = F; o.vy *= -.3; o.vx *= .5; o.vr *= .3; if (Math.abs(o.vy) < 60) { o.loose = false; o.rot = Math.round(o.rot / Math.PI) * Math.PI; o.leave = this.t + 9; } } }
      else if (o.heavy && !o.rest) { o.vy += G * dt; o.y += o.vy * dt; if (o.y >= F) { o.y = F; o.rest = true; if (o.spring) o.spring.v = 4.5; play('land'); } }
      if (o.spring) { const target = o.kind === 'box' || o.kind === 'gift' || o.kind === 'jar' ? 0 : 1, v = o.spring.step(dt, target); if (target) { o.sx = o.sy = Math.max(.01, v) * (o.dying ? clamp(o.dying / .3) : 1); } else if (!o.dying) { o.sx = 1 + clamp(v, -.3, .3) * .7; o.sy = 1 - clamp(v, -.3, .3); } }
    }
    this.fx = this.fx.filter((f) => { f.t += dt; const u = f.t / f.life; if (u >= 1) { f.el.remove(); return false; } f.vy += f.g * dt; if (f.drag) { const k = Math.exp(-dt * f.drag); f.vx *= k; f.vy *= k; } f.x += (f.vx + Math.sin(f.t * 4) * f.wob) * dt; f.y += f.vy * dt; if (f.bounce && f.y > f.bounce) { f.y = f.bounce; f.vy *= -.35; f.vx *= .6; f.vr *= .4; } f.rot += f.vr * dt; const s = Math.min(1, f.t / Math.max(.001, f.grow)); f.sx = f.sy = s < 1 ? s * (1.7 - .7 * s) : 1; f.a = u > .7 ? (1 - u) / .3 : 1; return true; });
  }
  render(redraw = true) { // or only put him where he is now, with the drawing he has
    const c = this.cat, s = c.scale, d = dots(), key = s + '|' + d; if (key !== this.canvasKey) { this.canvasKey = key; this.el.width = Math.ceil(CW * s * d); this.el.height = Math.ceil((UP + DOWN) * s * d); this.el.style.width = CW * s + 'px'; this.el.style.height = (UP + DOWN) * s + 'px'; }
    this.el.style.display = this.hidden ? 'none' : ''; const g = this.el.getContext('2d', PEN); if (redraw) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.el.width, this.el.height); }
    if (!this.hidden) { const px = Math.round((c.x - CW * s / 2) * d) / d, py = Math.round((c.y - UP * s) * d) / d; this.el.style.transform = `translate3d(${px}px,${py}px,0)`; if (redraw) this.sketch(g, d, px, py); }
    if (this.lead) for (const o of this.props) o.put(); for (const f of this.fx) f.put();
  }
  sketch(g, d, px, py) {
    const c = this.cat, s = c.scale; g.setTransform(d, 0, 0, d, (c.x - px) * d, (c.y - py) * d); const down = this.sink.x, cut = this.rim != null || Math.abs(down) > .3; if (cut) { g.save(); if (down > 0 || this.rim != null) { g.beginPath(); g.rect(-CW, -UP * 2, CW * 2, UP * 2 + (this.rim != null ? this.rim - c.y : 0)); g.clip(); } g.translate(0, down * s); } const b = this.boxProp; if (b) { c.squash.x = 0; const v = clamp(b.spring.x, -.3, .3); c.draw(g, this.wearF, (q) => { q.save(); q.scale(1 + v * .7, 1 - v); A.boxBack(q); q.restore(); }, (q) => { q.save(); q.scale(1 + v * .7, 1 - v); A.boxFront(q); q.restore(); }); } else c.draw(g, this.wearF); if (cut) g.restore();
  }
  get calm() { return this.mode === 'ground' && !this.goal && !this.petting && this.cat.speed < 1 && !this.fx.length && !this.cat.act && Math.abs(this.sink.v) < 2 && ![...this.props].some((o) => o.fly || o.rope || o.vx || (o.vy && !o.rest) || o.held); }

  // ---- hands ----------------------------------------------------------------
  under(x, y) {
    const c = this.cat, down = this.sink.x * c.scale; if (this.seek && down > 20 * c.scale) return Math.abs(x - c.x) < 34 * c.scale && y < c.y + 4 && y > c.y + down - 104 * c.scale ? c : null;
    for (const o of this.props) { if (o.kind === 'find' && !o.mouth && !o.dying && Math.hypot(x - o.x, y - o.y) < o.r + 10) return o; if (o.kind === 'fish' && !o.mouth && Math.hypot(x - o.x, y - o.y) < o.r + 7) return o; if (o.kind === 'jar' && Math.abs(x - o.x) < 19 * c.scale && y < o.y && y > o.y - 50 * c.scale) return o; if (o.kind === 'ball' && Math.hypot(x - o.x, y - o.y) < o.r + 7) return o; if (o.kind === 'gift' && !o.opened && Math.abs(x - o.x) < 34 * c.scale && y < o.y && y > o.y - 66 * c.scale) return o; } if (this.t < this.ghostT || this.sink.x > 20) return null; if (!this.hidden && c.hit(x - c.x, y - c.y)) return c; if (c.inBox && Math.abs(x - c.x) < 34 * c.scale && y < c.y && y > c.y - 36 * c.scale) return c; for (const o of this.props) { const k = c.scale; if (o.kind === 'bed' && Math.abs(x - o.x) < 54 * k && y < o.y + 1 && y > o.y - 24 * k) return o; if (o.kind === 'post' && y < o.y + 1 && y > o.y - 93 * k && Math.abs(x - o.x) < (y < o.y - 78 * k ? 31 : y > o.y - 9 * k ? 25 : 9) * k) return o; } return null; }
  press(x, y) { const u = this.under(x, y); this.pressed = u; this.pressAt = [x, y]; if (u?.kind === 'find') { this.pressed = null; this.collect(u); return u; } if (u && (u.kind === 'ball' || u.kind === 'fish')) { u.held = true; u.free = false; this.desk.send('carry', true); } if (u && u.kind === 'jar') return this.takeTreat(u, x, y); if (u && u.kind === 'gift') u.opened = true; return u; }
  takeTreat(jar, x, y) { // out of the jar and into your hand
    if (jar.left < 1) { this.pressed = null; return jar; } jar.left--; jar.used = this.t; jar.leave = 0; jar.spring.v = 3; jar.paint((g) => A.jar(g, jar.left)); play('pop'); this.pressed = this.drop('fish', x, y, 40, 26, 20, 13, A.fish, 8, { held: true, r: 7 * this.cat.scale }); this.desk.send('carry', true); return this.pressed;
  }
  drag(x, y) { const u = this.pressed; if (u?.keep && !u.held && Math.hypot(x - this.pressAt[0], y - this.pressAt[1]) > 5) { u.held = true; u.falling = false; this.vacate(u); for (const w of this.all) w.rebuild(); this.desk.send('carry', true); } if (this.t - (this.crossT ?? -9) > .25) { this.mouse.nx = x; this.mouse.ny = y; } if (u === this.cat && !this.seek && this.mode !== 'held' && !(this.busy && this.hidden) && Math.hypot(x - this.pressAt[0], y - this.pressAt[1]) > 6) this.pickUp(); }
  pickUp() { const c = this.cat; this.endGames(); this.into = ''; this.tell('held'); this.asleep = false; this.leaveBox(); this.mode = 'held'; this.surf = null; this.goal = null; this.target = null; this.lookAt = null; this.busy = false; this.brain = null; this.desk.send('carry', true); this.wait = () => this.mode !== 'held'; c.speed = 0; c.held = true; c.air = false; c.mood = 'calm'; c.set('hang', {}, 13); c.play('dangle', 0, ACTS.dangle); this.desk.send('track', 0); }
  release() {
    const u = this.pressed, c = this.cat, m = this.mouse; this.pressed = null; if (!u) return; this.desk.send('carry', false);
    if (u.keep) { if (u.held) { u.held = false; u.falling = true; u.vy = 0; } }
    else if (u.kind === 'fish') { Object.assign(u, { held: false, free: true, vx: clamp(m.vx, -1300, 1300), vy: clamp(m.vy, -1300, 1000) }); }
    else if (u.kind === 'ball') { u.held = false; u.free = true; u.vx = clamp(m.vx, -1500, 1500); u.vy = clamp(m.vy, -1500, 1200); u.born = this.t; this.ballgame(); }
    else if (this.mode === 'held') { c.held = false; c.rot.x = c.swing.x; c.swing.x = 0; c.stop(); this.mode = 'air'; c.air = true; this.vx = clamp(m.vx * .8, -1100, 1100); this.vy = clamp(m.vy * .8, -1300, 900); c.set('fall', {}, 14); this.brain = this.recover(); this.wait = 0; }
    else if (u === c && !this.petting) this.poke();
  }
  poke() { if (this.seek) { this.seek.found = true; return; } if (this.busy) return; if (this.cat.inBox) return this.do(this.outOfBox()); if (this.asleep) return this.do(this.sleepy()); this.do(pick([() => this.boop(), () => this.boop(), () => this.shyly(), () => this.nuzzled()])()); }
  *sleepy() { this.asleep = false; this.cat.set('sleep', { eye: .55, Hy: -25 }, 9); yield 1.1; if (chance(.6)) { this.cat.set('sleep', {}, 5); this.cat.mood = 'asleep'; yield 1; yield* this.nap(rnd(20, 50), true); } else yield* this.wake(); }
  *boop() { this.cat.squash.v = 3; this.cat.set('sit'); this.emote(pick(['!', '♥', '?'])); yield* this.meow(); yield* this.sit(rnd(1.5, 3)); }
  *shyly() { this.cat.set('shy', {}, 12); this.heart(); yield 1.8; yield* this.sit(1.5); }
}

Object.assign(World.prototype, games, duo, notice, paws, home, nature);
