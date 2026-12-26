// A home on your taskbar: beds and scratching posts that stay where you leave them, and the
// little treasures the cats bring you. Methods of World; the first cat looks after the furniture.
import { ACTS, Spring } from './cat.js';
import { bedBack, bedFront, post, CLOTH, POST, TREASURE } from './home-art.js';
import * as A from './props-art.js';
import { play } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p, G = 1900;
const HALF = { bed: 56, post: POST.half + 2 };

export const home = {
  // ---- furniture -------------------------------------------------------------------
  // Puts out what settings.things says belongs on this screen, and takes away the rest.
  furnish() {
    const P = this.props, k = this.cat.scale, g = this.geo, ids = [g.id, ...(g.others || []).map((o) => o.id)], want = (this.settings.things || []).filter((t) => t.screen === g.id || !ids.includes(t.screen)); P.seen = [this.settings.things, g, k]; let moved = false;
    for (const o of [...P]) if (o.keep && !o.held) { const t = want.find((q) => q.id === o.id); if (!t || o.size !== k || o.color !== t.color) { this.vacate(o); this.discard(o); moved = true; } }
    for (const t of want) {
      let o = [...P].find((q) => q.keep && q.id === t.id); if (o?.held || o?.falling) continue; const lo = g.left + HALF[t.kind] * k, hi = g.right - HALF[t.kind] * k, x = t.x == null ? null : clamp(g.left + t.x * (g.right - g.left), lo, hi);
      if (!o) { const c = CLOTH[t.color] || CLOTH.rose, bed = t.kind === 'bed'; o = this.drop(t.kind, x ?? 0, g.floor, bed ? 124 : 72, bed ? 40 : 104, bed ? 62 : 36, bed ? 36 : 100, bed ? (q) => bedBack(q, c) : (q) => post(q, c), 3, { keep: true, id: t.id, color: t.color, size: k, gen: null, spring: new Spring(17, .3, 0) }); moved = true;
        if (bed) { const f = o.front = this.sprite(124, 40, 62, 36, (q) => bedFront(q, c), k, 3), put = o.put; this.root.append(f.el); o.put = () => { put(); Object.assign(f, { x: o.x, y: o.y, sx: o.sx, sy: o.sy }); f.put(); }; }
        if (x === null) { const taken = [...P].filter((q) => q.keep && q !== o).map((q) => q.x), from = g.left + (g.right - g.left) * .5; o.x = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((i) => clamp(from + i * 130 * k + i * 20, lo, hi)).find((q) => !taken.some((z) => Math.abs(z - q) < 112 * k)) ?? rnd(lo, hi); o.y = g.floor - 260; o.falling = true; o.vy = 0; play('pop'); } } // brand new: it drops in
      else if (Math.abs(o.x - x) > .5) { this.vacate(o); o.x = x; moved = true; } if (!o.falling) o.y = g.floor;
    }
    if (moved) for (const w of this.all) w.rebuild();
  },
  discard(o) { o.el.remove(); o.front?.el.remove(); this.props.delete(o); },
  vacate(o) { const w = o.user; if (w) { w.leaveSpot(); if (w.mode === 'ground') w.do(w.startle(pick([-1, 1]) * .6, 34)); } }, // hey!
  stepThing(o, dt) {
    const g = this.geo, k = this.cat.scale, h = HALF[o.kind] * k; if (o.held) { const q = 1 - Math.exp(-dt * 34); o.x += (this.mouse.x - o.x) * q; o.y += (this.mouse.y + (o.kind === 'bed' ? 9 : 46) * k - o.y) * q; }
    else if (o.falling) { o.vy += G * dt; o.y += o.vy * dt; o.x = clamp(o.x, g.left + h, g.right - h); if (o.y >= g.floor) { o.y = g.floor; o.falling = false; o.spring.v = clamp(o.vy / 160, 1, 5); o.vy = 0; play('land', .7); this.settleThing(o); } }
    const v = clamp(o.spring.step(dt, 0), -.3, .3); o.sx = 1 + v * .6; o.sy = 1 - v; if (o.kind === 'post') { o.sway ||= new Spring(7, .12); const s = o.sway.step(dt, 0); if (Math.abs(s - (o.drawn || 0)) > .012) { o.drawn = s; const c = CLOTH[o.color] || CLOTH.sky; o.paint((q) => post(q, c, s)); } }
  },
  settleThing(o) { // it is here now, on this screen
    const g = this.geo, things = (this.settings.things || []).map((t) => (t.id === o.id ? { ...t, screen: g.id, x: (o.x - g.left) / (g.right - g.left) } : t)); this.settings.things = things; this.props.seen = [things, g, this.cat.scale]; this.desk.send('set', { things }); for (const w of this.all) w.rebuild();
  },
  perches() { const k = this.cat.scale, out = []; for (const o of this.props) if (o.kind === 'post' && !o.held && !o.falling) out.push({ id: -10 - o.id, perch: true, x1: o.x - POST.half * k, x2: o.x + POST.half * k, y: o.y - POST.top * k, rx: o.x }); return out; },
  thing(kind) { let best = null; for (const o of this.props) if (o.kind === kind && o.keep && !o.user && !o.held && !o.falling && (!best || Math.abs(o.x - this.cat.x) < Math.abs(best.x - this.cat.x))) best = o; return best; },
  claim(o) { this.leaveSpot(); this.spotAt = o; o.user = this; return () => o.user === this && !!this.surf && !this.surf.id && this.props.has(o) && !o.held && !o.falling; },
  leaveSpot() { const o = this.spotAt; if (!o) return; this.spotAt = null; o.user = null; if (o.front) o.front.el.style.zIndex = 3; if (this.sink.t < 0) this.sink.t = 0; },

  // Sniffs it, hops in, turns round and round, and treads it until it is just right.
  *toBed(o = this.thing('bed')) {
    if (!o) return false; const ok = this.claim(o), c = this.cat, k = c.scale; if (this.surf?.id) yield* this.down(); if (!ok()) return this.leaveSpot(), false; const d = Math.sign(o.x - c.x) || 1; yield* this.walkTo(o.x - d * 84 * k, 72); if (!ok()) return this.leaveSpot(), false; c.face = d; if (chance(.5)) { c.play('sniff', 1.1, ACTS.sniff); yield 1.2; }
    c.set('crouch'); yield .25; if (!ok()) return this.leaveSpot(), false; this.launch(o.x - d * 5 * k, this.floor.y, this.floor); yield () => this.vy > 0 || this.mode !== 'air'; this.sink.t = -9; yield () => this.mode === 'ground'; if (!ok()) return this.leaveSpot(), false; o.front.el.style.zIndex = 7; o.spring.v = 3; c.set('stand', {}, 11); yield .3;
    for (let i = 2 + (Math.random() * 2 | 0); i > 0; i--) { c.face = -c.face; yield rnd(.5, .75); } c.face = d; if (chance(.7)) { yield* this.biscuits(rnd(2, 4)); o.spring.v = 1; } return ok();
  },
  *lounge() { if (!(yield* this.toBed())) return; const c = this.cat; if (chance(.45)) yield* this.groom(); else { c.set('loaf', {}, 8); yield rnd(5, 12); } if (this.spotAt && chance(.4)) yield* this.nap(rnd(40, 80), true); this.leaveSpot(); },

  // Claws out. Then, sometimes, up on top: the best seat in the house.
  *scratch(o = this.thing('post')) {
    if (!o) return; yield* this.stepOut(); const ok = this.claim(o), c = this.cat, k = c.scale; if (this.surf?.id) yield* this.down(); if (!ok()) return this.leaveSpot(); const d = Math.sign(o.x - c.x) || 1; yield* this.walkTo(o.x - d * 37 * k, 82); if (!ok()) return this.leaveSpot();
    c.face = d; this.lookAt = () => [o.x, o.y - 80 * k]; c.set('sit', { wide: .6 }); yield .5; const up = { fnx: 31, fny: -62, ffx: 29, ffy: -72, Hx: 2, pitch: -.18, tilt: -.1 };
    for (let n = rnd(2, 4) | 0; n > 0 && ok(); n--) { c.set('upright', up, 13); yield .3; c.play('rake', 0, ACTS.rake); for (let i = rnd(5, 10) | 0; i > 0 && ok(); i--) { yield .23; play('scratch', .8); (o.sway ||= new Spring(7, .12)).v += rnd(.6, 1.6) * d; if (chance(.5)) this.puff((g) => { g.strokeStyle = '#d3ae74'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(0, -2, 2, 0); g.stroke(); }, 8, o.x - d * 6 * k, o.y - rnd(40, 66) * k, { vx: -d * rnd(10, 60), vy: -rnd(10, 60), g: 420, life: .7, vr: rnd(-6, 6), grow: .01 }); } c.stop(); if (chance(.4)) { c.set('upright', { ...up, eye: 0, happy: 1 }, 10); yield .6; } }
    this.lookAt = null; if (!this.surf) return this.leaveSpot(); c.set('sit', { happy: 1 }); this.heart(); yield .9; const top = this.surfaces.find((s) => s.id === -10 - o.id); this.leaveSpot(); if (top && chance(.45) && !this.rest().some((w) => w.surf?.id === top.id)) yield* this.jumpTo(top, o.x); else if (chance(.5)) yield* this.stretch();
  },

  // ---- treasures -------------------------------------------------------------------
  giftDue() { const s = this.settings, now = Date.now(); if (!s.nextGift) { s.nextGift = now + rnd(3, 5) * 6e4; this.desk.send('set', { nextGift: s.nextGift }); } return now > s.nextGift && this.mouseHere && this.mouse.still < 90 && !this.typing && !this.prop('find') && !this.prop('wand'); },
  // Goes off to look for something, and comes back with it in his mouth. For you.
  *bring(kind) {
    this.settings.nextGift = Date.now() + rnd(25, 55) * 6e4; this.desk.send('set', { nextGift: this.settings.nextGift }); yield* this.stepOut(); if (this.surf?.id) yield* this.down(); if (!this.surf) return; const c = this.cat, k = c.scale, g = this.geo, r = c.x > g.w / 2, out = r ? g.w + 90 : -90;
    this.busy = true; this.emote('!'); c.set('sit', { wide: 1 }); yield .8; this.leaving = true; yield* this.walkTo(out, 135, true); this.hidden = true; yield rnd(5, 10);
    if (!kind) { const have = this.settings.shelf || {}, w = Object.entries(TREASURE).map(([n, [rare]]) => [n, [0, 1, .5, .16][rare] * (have[n] ? .35 : 1)]); let q = Math.random() * w.reduce((a, b) => a + b[1], 0); kind = w.find((e) => (q -= e[1]) <= 0)?.[0] || 'leaf'; }
    this.enter(out); this.hidden = false; const o = this.drop('find', c.x, c.y, 36, 36, 18, 18, (q) => { q.scale(1.3, 1.3); TREASURE[kind][1](q); }, 8, { item: kind, r: 13 * k, mouth: this, by: this.me.name }); c.mood = 'happy'; const x = clamp(this.mouseHere ? this.mouse.x : g.w / 2, 90, g.w - 90); yield* this.walkTo(this.slot(x, 60 * k, r ? 1 : -1), 92, true); this.leaving = this.busy = false; if (!this.surf) return;
    c.set('sit', { pitch: .1 }); this.turnTo(x); yield .5; o.mouth = null; Object.assign(o, { free: true, vx: c.face * 40, vy: -60, rot: 0, still: this.t }); play('tap', .4); yield .5; this.lookAt = () => this.headPos(); c.set('sit', { yaw: .05, wide: .7 }); yield* this.meow(.7); this.heart(); const T = this.t + 12; yield () => !this.props.has(o) || o.dying || this.t > T; if (o.dying || !this.props.has(o)) yield* this.nuzzled(); this.lookAt = null; // look what I found!
  },
  // It goes on the shelf: when you click it, or by itself if you are busy.
  collect(o, quiet) {
    if (o.taken) return; o.taken = true; const s = this.settings, shelf = { ...(s.shelf || {}) }, e = shelf[o.item], now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); shelf[o.item] = e ? { ...e, n: e.n + 1 } : { n: 1, by: o.by, at: now }; s.shelf = shelf; this.desk.send('set', { shelf }); this.remove(o);
    for (let i = 0; i < (quiet ? 5 : 12); i++) this.puff((g) => { g.fillStyle = i % 2 ? '#f8d06a' : '#fff3dc'; g.strokeStyle = '#5a3423'; g.lineWidth = .8; g.beginPath(); for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, r = j % 2 ? 1.5 : 5; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }, 13, o.x, o.y, { vx: rnd(-90, 90), vy: -rnd(40, 170), g: 260, life: rnd(.7, 1.2), vr: rnd(-4, 4), grow: .05 });
    if (!quiet) play('chime'); if (!e) { const w = this.all.find((q) => q.me.name === o.by && !q.hidden) || this; w.heart(2); }
  },
};
