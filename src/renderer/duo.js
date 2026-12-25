// Two cats: what they do to, with and for each other. Methods of World, like games.js.
// Each cat is a World with its own brain; toys, windows and the clock are shared.
import { ACTS } from './cat.js';
import { play } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p;
const UPRIGHT = { tilt: -.05, yaw: .42, Hx: 3 };

export const duo = {
  // The other cat, if he is around and up for something.
  mate(sleeping) { const b = this.buddy; return b && b.active && !b.hidden && b.mode === 'ground' && b.surf && !b.surf.icon && !b.busy && !b.pressed && !b.petting && !b.cat.inBox && !b.seek && !b.scene && (sleeping || !b.asleep) && !this.prop('wand') ? b : null; },
  join(what) { const b = this.mate(); if (b) b.do(b[what]()); },
  duoChoices() { const b = this.mate(true); if (!b) return {}; const tired = 1 - Math.min(this.energy, b.energy); if (b.asleep) return { cuddle: .8 + tired * 2.5 + (this.night ? 2 : 0) }; return { nose: 1.5, tag: 2.4 * Math.min(this.energy, b.energy), lick: 1.5, spar: 1.1, cuddle: tired * 2.4 + (this.night ? 1.6 : 0) }; },

  // Goes to wherever the other one is and stands `gap` (cat units) away, facing him.
  *comeTo(b, gap) {
    const c = this.cat, k = c.scale, o = b.cat; if (!this.surf || !b.surf) return 0; const side0 = Math.sign(c.x - o.x) || 1;
    if (b.surf.id !== this.surf.id) { if (b.surf.id) { const s = this.surfaces.find((q) => q.id === b.surf.id && o.x > q.x1 && o.x < q.x2); if (!s) return 0; yield* this.jumpTo(s, o.x + side0 * gap * 1.5 * k); } else yield* this.down(); }
    if (!this.surf || this.surf.id !== b.surf?.id || this.mate(true) !== b) return 0; const S = this.surf; let side = Math.sign(c.x - o.x) || 1; if (o.x + side * (gap + 30) * k > S.x2 || o.x + side * (gap + 30) * k < S.x1) side = -side;
    this.lookAt = () => b.headPos(); yield* this.walkTo(o.x + side * gap * k, Math.abs(c.x - o.x) > 400 ? 170 : rnd(70, 100)); if (this.mate(true) !== b || this.surf?.id !== b.surf?.id) return 0; c.face = -side; return side;
  },
  // One cat directs, the other follows cues. If either is interrupted (you pick one up, a window closes), both stop.
  *play2(b, script) {
    const s = { over: false, cue: null, acting: false, cast: (g) => { s.cue = g; s.acting = true; return () => !s.acting; } }, g = script.call(this, s, b), cap = this.t + 45; b.do(b.extra(s)); b.scene = this.scene = s; this.busy = true;
    while (!s.over && this.t < cap) { const r = g.next(); if (r.done) break; const w = r.value ?? 0, T = this.t + (typeof w === 'number' ? w : 12); yield () => s.over || this.t >= T || (typeof w === 'function' && w()); }
    s.over = true; this.scene = null; this.cat.stop(); this.goal = this.lookAt = null; this.busy = false; this.el.style.zIndex = '';
  },
  *extra(s) { this.busy = true; if (this.asleep) yield* this.wake(); while (!s.over) { if (s.cue) { const g = s.cue; s.cue = null; yield* g; s.acting = !!s.cue; } else yield .02; } this.scene = null; this.cat.stop(); this.goal = this.lookAt = null; this.busy = false; this.cat.mood = 'calm'; yield rnd(.2, .9); },
  *face(side, pose = 'sit', over = {}, w = 9) { this.cat.face = side; this.cat.set(pose, over, w); yield .1; },

  // Nose to nose, then a head-bump.
  *nose() {
    const b = this.mate(); if (!b) return; const side = yield* this.comeTo(b, 96); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, near = { yaw: .42, Hx: 13, cx: 7, pitch: .04 }; this.lookAt = () => b.headPos(); b.lookAt = () => this.headPos(); s.cast(b.face(side, 'sit', { yaw: .4 })); c.set('sit', { yaw: .4, tilt: .06 }); yield .8;
      yield* this.walkTo(o.x + side * 80 * k, 40); c.face = -side; c.set('sit', near, 7); s.cast(b.face(side, 'sit', near, 7)); yield .9; c.play('sniff', 1.1, ACTS.sniff); yield .3; o.play('sniff', 1.1, ACTS.sniff); yield 1.1;
      c.set('sit', { ...near, happy: 1, Hx: 17, tilt: .14 }, 8); o.set('sit', { ...near, happy: 1, Hx: 15, tilt: -.1 }, 8); c.mood = o.mood = 'happy'; c.play('nuzzle', 1.8, ACTS.nuzzle); this.heart(); yield .5; o.play('nuzzle', 1.4, ACTS.nuzzle); b.heart(); yield 1.6; if (chance(.5)) yield* b.meow(.45);
    });
  },
  // Grooms the other's head; then it is his turn.
  *lick() {
    const b = this.mate(); if (!b) return; const side = yield* this.comeTo(b, 72); if (!side) return;
    yield* this.play2(b, function* (s) {
      this.el.style.zIndex = 6; s.cast(b.face(side, 'sit', { yaw: .3 })); yield .5;
      for (let i = 0; i < 2; i++) { const [x, y, sx] = i ? [b, this, side] : [this, b, -side]; x.cat.face = sx; x.el.style.zIndex = 6; y.el.style.zIndex = 5; y.cat.set('sit', { eye: 0, happy: 1, tilt: .16, Hy: -58, yaw: .2 }, 7); y.cat.mood = 'happy'; x.cat.set('sit', { yaw: .5, Hx: 19, Hy: -72, cx: 9, pitch: .3, eye: 0, tongue: 1 }, 7); yield .5; x.cat.play('groom', 0, ACTS.lick); for (let n = rnd(3, 6) | 0; n > 0; n--) { yield .8; if (chance(.6)) y.heart(); } x.cat.stop(); x.cat.set('sit', { yaw: .4 }); y.cat.set('sit', { yaw: .4, happy: 1 }); yield .7; if (i === 0 && chance(.3)) break; }
      b.el.style.zIndex = '';
    });
  },
  // Up on their hind legs, very serious, not one claw out. Somebody always falls over.
  *spar() {
    const b = this.mate(); if (!b) return; const side = yield* this.comeTo(b, 150); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat; this.lookAt = () => b.headPos(); b.lookAt = () => this.headPos(); c.mood = o.mood = 'alert'; s.cast(b.face(side, 'crouch', { wide: 1 })); c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.7, 1.2); c.stop(); this.emote('!'); if (!this.surf || !b.surf) return;
      this.launch(clamp(o.x + side * 96 * c.scale, this.surf.x1 + 20, this.surf.x2 - 20), this.surf.y, this.surf); yield () => this.mode === 'ground'; c.face = -side; c.set('sit', { yaw: .4, wide: 1 }, 14); o.set('sit', { yaw: .4, wide: 1 }, 14); yield .25;
      for (let n = rnd(1, 3) | 0; n >= 0; n--) { c.set('upright', UPRIGHT, 13); yield .12; o.set('upright', UPRIGHT, 13); yield .22; c.play('paws', 0, ACTS.paws); yield .1; o.play('paws', 0, ACTS.paws); for (let i = rnd(3, 6) | 0; i > 0; i--) { yield .21; play('tap', .3); } c.stop(); o.stop(); c.set('sit', { yaw: .4, wide: .8 }, 12); o.set('sit', { yaw: .4, wide: .8 }, 12); yield rnd(.4, .9); }
      const [win, lose] = chance(.5) ? [this, b] : [b, this]; win.cat.set('bat', {}, 17); yield .15; win.cat.play('bat', .62, ACTS.bat); yield .27; play('tap', .5); lose.lookAt = null; lose.cat.set('belly', { happy: 0, eye: 1, wide: .4 }, 10); yield .25; lose.cat.play('kick', 0, ACTS.kick); yield 1.3; lose.cat.stop(); lose.cat.set('belly', { happy: 1 }, 8); win.cat.set('sit', { happy: 1, yaw: .3 }); win.heart(); yield 1.1; lose.cat.set('sit', { happy: 1, yaw: .3 }, 8); lose.heart(); yield .9;
    }); this.energy -= .08;
  },
  // Tag! One runs, the other chases; the runner jumps clean over the chaser to turn around.
  *tag() {
    const b = this.mate(); if (!b) return; const side = yield* this.comeTo(b, 130); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, S = this.surf, lo = S.x1 + 40 * k, hi = S.x2 - 40 * k; if (hi - lo < 420 * k) return; b.lookAt = () => this.headPos(); this.lookAt = () => b.headPos(); s.cast(b.face(side)); c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); c.mood = 'alert'; yield rnd(.8, 1.3); c.stop(); b.emote('!'); o.set('crouch', { wide: 1 }); yield .25;
      let dir = -side; for (let n = rnd(2, 5) | 0; n > 0; n--) { // the runner takes off away from him
        const to = clamp(o.x + dir * rnd(420, 900), lo, hi), run = s.cast(b.walkTo(to, 330)); yield .3; this.lookAt = () => b.headPos(); const mine = this.walkTo(clamp(to - dir * 84 * k, lo, hi), 318); for (const w of mine) yield w; yield run; c.face = dir; o.face = -dir;
        if (n > 1) { o.set('crouch', { wide: 1 }, 18); c.set('crouch', { wide: 1 }, 14); yield rnd(.18, .4); if (!b.surf || !this.surf) return; const over = c.x - dir * 120 * k; if (over < lo || over > hi) break; b.launch(over, S.y, b.surf); yield .12; c.face = -dir; yield () => b.mode === 'ground'; dir = -dir; } // over his head
      }
      const last = this.pounceOn(b, dir); for (const w of last) yield w; c.set('sit', { happy: 1, yaw: .3 }); o.set('sit', { happy: 1, yaw: .3 }); c.mood = o.mood = 'happy'; this.heart(); yield .4; b.heart(); yield 1.4;
    }); this.energy -= .15; const e = this.buddy; if (e) e.energy -= .15;
  },
  *pounceOn(b, dir) { const c = this.cat, k = c.scale; if (!this.surf || !b.surf) return; c.face = Math.sign(b.cat.x - c.x) || dir; c.set('crouch', { wide: 1 }, 16); c.play('wiggle', .4, ACTS.wiggle); yield .4; if (!this.surf || !b.surf) return; const S = this.surf; this.launch(clamp(b.cat.x - c.face * 74 * k, S.x1 + 26 * k, S.x2 - 26 * k), S.y, S); yield () => this.mode === 'ground'; c.face = Math.sign(b.cat.x - c.x) || c.face; b.cat.squash.v = 3; b.emote(pick(['!', '♪'])); play('tap', .4); yield .3; },
  // Curls up against the other one, head on his back.
  *cuddle() {
    const b = this.mate(true); if (!b) return; const side = yield* this.comeTo(b, 100); if (!side) return; const c = this.cat, o = b.cat, gap = o.face === side ? 98 : 64; if (!b.asleep) { b.do(b.nap(rnd(60, 100))); yield .6; }
    this.lookAt = null; yield* this.walkTo(o.x + side * gap * c.scale, 40); c.face = -side; this.el.style.zIndex = 6; if (chance(.6)) { c.set('sit', { yaw: .5, tongue: 1, eye: 0, Hx: 17, Hy: -60, cy: -30, pitch: .3 }); yield .4; c.play('groom', 1.6, ACTS.lick); yield 1.7; c.stop(); } this.heart(); try { yield* this.nap(rnd(50, 90)); } finally { this.el.style.zIndex = ''; }
  },

  // ---- coming, going, and keeping together on several screens -----------------
  *arrive2() { const a = this.buddy, T = this.t + 60; yield () => (!a.hidden && !a.busy) || this.t > T; const g = this.geo, s = (a?.cat.x ?? 0) > g.w / 2 ? 1 : -1; this.busy = true; this.enter(s > 0 ? -100 : g.w + 100); this.leaving = true; this.hidden = false; this.cat.snap('stand'); this.cat.face = s; this.cat.theta = s > 0 ? 0 : Math.PI; yield .3; if (a && !a.busy && !a.asleep && a.mode === 'ground' && !a.surf.icon && !a.cat.inBox) a.do(a.notice()); yield* this.walkTo(s > 0 ? rnd(170, 330) : g.w - rnd(170, 330), 135, true); this.leaving = false; this.busy = false; yield* this.sit(.8); this.lookAt = this.glance(); yield 1; this.lookAt = null; yield* this.meow(.6); yield .5; yield* this.nose(); },
  *notice() { const b = this.buddy, c = this.cat; this.lookAt = () => b.headPos(); c.face = Math.sign(b.cat.x - c.x) || 1; c.set('sit', { wide: .7 }); this.emote('?'); const T = this.t + 14; yield () => !b.busy || this.t > T; yield rnd(4, 6); this.lookAt = null; }, // somebody new!
  *leave2() { this.busy = true; yield* this.outOfBox(); if (this.mode === 'air') yield () => this.mode === 'ground'; this.cat.set('sit'); yield .3; yield* this.meow(.6); this.heart(); if (this.surf?.id) yield* this.down(); this.leaving = true; yield* this.walkTo(this.cat.x > this.geo.w / 2 ? this.geo.w + 110 : -110, 300, true); this.hidden = true; this.active = false; this.gone = true; for (;;) yield 9; },
  *goneNow() { this.active = false; this.gone = true; for (;;) yield 9; },
  *tagAlong(o) { yield rnd(.1, .22); yield* this.goTo(o, 110, true); yield* this.sit(1); },
  // The other one is on the next screen already: goes after him.
  *rejoin() {
    const c = this.cat, g = this.geo, o = this.beyond(clamp(c.x, -1e5, 1e5), c.y - 20), at = (a, b) => Math.abs(a - b) < 3; this.hidden = true; this.leaving = true; this.busy = true; this.asleep = false; this.mode = 'ground'; this.surf = this.floor; yield rnd(.6, 1.3);
    const x = clamp(c.x, o ? Math.max(0, o.x) + 60 : 60, o ? Math.min(g.w, o.x + o.w) - 60 : g.w - 60);
    if (o && at(o.y, g.h)) { c.x = x; c.y = this.geo.h + 70; c.snap('leap'); this.hidden = false; this.launch(x + c.face * 24, this.geo.floor, this.floor); yield () => this.mode === 'ground'; }
    else if (o && at(o.y + o.h, 0)) { c.x = x; c.y = -10; this.surf = null; this.mode = 'air'; this.vx = 20; this.vy = 80; c.air = true; c.snap('fall'); this.hidden = false; yield () => this.mode === 'ground'; }
    else { const r = o ? o.x > 0 : c.x > g.w / 2; this.enter(r ? g.w + 90 : -90); this.hidden = false; yield* this.walkTo(r ? g.w - rnd(100, 260) : rnd(100, 260), 150, true); }
    yield* this.settle(); this.leaving = this.busy = false; yield* this.sit(1);
  },
};
