// Several cats, part two: noticing. Whenever one starts something, the others hear about it
// and may come and look, join in, get jealous, or keep out of the way. Methods of World.
import { ACTS } from './cat.js';
import { play } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p, G = 1900; // as in world.js
// what he does: [how the other one answers, how often]
const REPLY = { zoomies: ['joinRun', .95], yarn: ['joinBall', .9], butterfly: ['joinFly', .9], mug: ['witness', .9], climb: ['joinUp', .75], watch: ['watchToo', .7], hunt: ['huntToo', .75], stretch: ['yawnBack', .65], box: ['knock', .8], petted: ['jealous', .85], held: ['worry', 1], groom: ['helpWash', .3] };
const LOUD = { zoomies: .6, mug: .9, yarn: .4 }; // enough to wake somebody up
export const PLAY = new Set(['zoomies', 'yarn', 'butterfly', 'mug', 'climb', 'hunt', 'watch', 'box']); // while he is into this, the other one joins in instead of starting something else

export const notice = {
  tell(what) {
    if (this.prop('wand') || this.prop('fish')) return; const now = what === 'petted' || what === 'held', [f, p] = REPLY[what] || []; let i = 0; if (!f) return;
    for (const b of this.rest()) {
      if (!this.able(b, true) || b.menuOpen) continue; if (b.asleep) { if (chance(now ? 0 : LOUD[what] || 0)) b.do(b.stir(this)); continue; } if (!now && (b.t < (b.calmT || 0) || b.into)) continue;
      if (chance(p * .7 ** i * (now ? 1 : b.nat.join || 1))) { b.calmT = b.t + rnd(4, 9); b.do(b[f](this, i++)); } // i: how many were quicker
    }
  },
  *as(what, g) { this.into = what; this.tell(what); yield* g; this.into = ''; }, // you asked for it from the menu
  near2(a, d = 60) { return a.surf && this.surf && a.surf.id === this.surf.id && Math.abs(a.cat.x - this.cat.x) < d * this.cat.scale; },
  same(a) { return !!this.surf && this.surf.id === a.surf?.id; },
  turnTo(x) { this.cat.face = Math.sign(x - this.cat.x) || this.cat.face; },
  // Gets onto whatever the other one is standing on. False if there is no way.
  *joinOn(a, dx = 120) {
    if (this.mode === 'air') yield () => this.mode === 'ground'; if (!this.surf || !a.surf || a.surf.icon) return false; if (this.same(a)) return true;
    if (!a.surf.id) yield* this.down(); else { const s = this.surfaces.find((q) => q.id === a.surf.id && a.cat.x > q.x1 - 5 && a.cat.x < q.x2 + 5); if (!s || s.x2 - s.x1 < 190 * this.cat.scale) return false; const x = a.cat.x + (Math.sign(this.cat.x - a.cat.x) || 1) * dx * this.cat.scale; yield* this.jumpTo(s, x < s.x1 + 30 || x > s.x2 - 30 ? 2 * a.cat.x - x : x); }
    return this.same(a);
  },
  // Straight up in the air, all four legs out.
  *startle(dir = 0, high = 62) {
    if (!this.surf) return; const c = this.cat, k = c.scale, S = this.surf, x = clamp(c.x + dir * 70 * k, S.x1 + 26 * k, S.x2 - 26 * k); this.emote('!'); c.mood = 'alert'; this.launch(x, S.y, S); this.vy = -Math.sqrt(2 * G * high * k); this.vx = (x - c.x) * G / (-2 * this.vy);
    c.set('fall', { wide: 1, fnx: 33, ffx: 23, bnx: -33, bfx: -23, ta: -1.7, earL: -.4, earR: -.4 }, 22); yield () => this.mode === 'ground'; yield* this.settle(); c.mood = 'alert';
  },
  *stir(a) { const c = this.cat; this.asleep = false; c.mood = 'calm'; c.earTwitch[0] = .6; c.set('sleep', { eye: .5, Hy: -26 }, 9); this.lookAt = () => a.headPos(); yield 1; c.earTwitch[1] = .6; yield rnd(.7, 1.3); this.lookAt = null; if (this.energy > .5 && chance(.45)) yield* this.wake(); else yield* this.nap(rnd(25, 70), true); },

  // ---- answers ----------------------------------------------------------------
  // The other one has the zoomies. Catching, isn't it?
  *joinRun(a, i = 0) {
    const c = this.cat, o = a.cat, k = c.scale, on = () => a.into === 'zoomies' && a.mode !== 'held' && !a.hidden; this.lookAt = () => a.headPos(); this.turnTo(o.x); c.set('sit', { wide: 1 }); c.mood = 'alert'; yield .35; this.emote('!'); yield rnd(.3, .6);
    if (!this.same(a) || chance(.25 + (1 - this.energy) * .5)) return yield* this.tennis(a, on);
    this.into = 'zoomies'; const end = this.t + 11; let jumped = -9;
    while (on() && this.t < end && this.same(a) && (a.goal || o.speed > 20 || c.speed > 20 || this.t < end - 9)) {
      const S = this.surf, dir = a.goal ? Math.sign(a.goal.x - o.x) : Math.sign(o.x - c.x), gap = (o.x - c.x) * -dir; // gap > 0: he is coming straight at me
      if (a.goal && gap > 40 * k && gap < 190 * k && this.t - jumped > .8) { jumped = this.t; this.goal = null; const to = clamp(c.x - dir * 230 * k, S.x1 + 30 * k, S.x2 - 30 * k); this.launch(to, S.y, S); this.vy = -Math.sqrt(2 * G * 95 * k); this.vx = (to - c.x) * G / (-2 * this.vy); yield () => this.mode === 'ground'; c.face = dir; continue; } // over his head
      c.set('stand', { yaw: .5, ta: -2.7, pitch: -.05, wide: .6 }, 12); const to = clamp(o.x - dir * (92 + 78 * i) * k, S.x1 + 26 * k, S.x2 - 26 * k); this.goal = Math.abs(to - c.x) > 6 ? { x: to, speed: (Math.abs(to - c.x) > 130 ? 370 : 300) * this.pace } : null; const T = this.t + .1; yield () => this.t > T;
    }
    this.goal = null; this.into = ''; this.energy -= .15; if (!this.surf) return; this.turnTo(o.x); c.mood = 'happy'; c.set('sit', { mouth: .35, wide: .5 }); yield 1.1; if (this.same(a) && this.able(a) && chance(.6)) yield* pick([() => this.lick(a), () => this.nose(a), () => this.spar(a)])(); else { c.set('sit', { happy: 1 }); this.heart(); yield 1.5; }
  },
  // Not joining: follows him with the head, left, right, left, and jumps when he comes too close.
  *tennis(a, on, max = 12) {
    const c = this.cat, o = a.cat, k = c.scale, end = this.t + max; let hop = false; this.lookAt = () => a.headPos();
    while (on() && this.t < end && this.surf) { const d = o.x - c.x; if (Math.abs(d) > 40 * k) this.turnTo(o.x); if (!hop && this.near2(a, 105) && o.speed > 130) { hop = true; yield* this.startle(-Math.sign(d) * .4); this.lookAt = () => a.headPos(); } c.set('sit', { wide: .8, yaw: .4 }, 12); yield .12; }
    if (!this.surf) return; this.turnTo(o.x); c.set('sit', { tilt: .22, yaw: .3 }); this.emote('?'); yield 1.6; if (chance(.4)) yield* this.groom();
  },
  // Two of them are at it. Steps out of the way and follows the match, or falls in behind them.
  *audience(a) {
    yield rnd(.2, .7); const s = a.scene, c = this.cat, k = c.scale; if (!s?.pair || !this.surf) return yield* this.sit(1); const [p, q] = s.pair, mid = () => (p.cat.x + q.cat.x) / 2, on = () => !s.over && this.surf && this.t < end, eye = () => { const o = s.ball || s.fly; return o ? [o.x, o.y] : [mid(), p.cat.y - 40 * k]; }; let end = this.t + 45, hop = 0;
    if (s.parade && this.same(p)) { // single file
      const i = s.tail = (s.tail || 0) + 1; end += 40; while (on()) { const gap = s.dir * (s.rest ? 72 : 94) * i * k, x = clamp(p.cat.x - gap, this.surf.x1 + 26 * k, this.surf.x2 - 26 * k), d = x - c.x; this.lookAt = p.lookAt; if (Math.abs(d) > 16 * k) { c.set('stand', {}, 12); this.goal = { x, speed: (Math.abs(d) > 170 * k ? 170 : 92) * this.pace }; yield .12; } else { this.goal = null; if (Math.sign(s.dir) !== c.face) c.face = s.dir; if (p.cat.pose !== 'stand') c.set('sit', p.cat.pose === 'sit' ? { eye: p.cat.over.eye ?? 1, tilt: p.cat.over.tilt || 0 } : {}, 8); yield rnd(.12, .3); } }
      this.goal = this.lookAt = null; if (!this.surf) return; c.set('sit', { happy: 1 }); this.heart(); yield rnd(1, 2); return;
    }
    while (on()) {
      const [x] = eye(), half = Math.abs(p.cat.x - q.cat.x) / 2, runner = [p, q].find((w) => this.near2(w, 100) && w.cat.speed > 130); this.lookAt = eye; if (Math.abs(x - c.x) > 40 * k) this.turnTo(x);
      if (runner && this.t > hop) { hop = this.t + 5; yield* this.startle((Math.sign(c.x - runner.cat.x) || 1) * .5); continue; } // mind the tail!
      if (this.same(p) && Math.abs(mid() - c.x) < half + 62 * k && p.cat.speed < 20 && q.cat.speed < 20) { this.lookAt = null; yield* this.walkTo(this.slot(mid(), half + 125 * k, Math.sign(c.x - mid()) || 1), 95); continue; }
      c.set('sit', { wide: s.ball ? .8 : .4, yaw: .4 }, 12); yield .15;
    }
    if (!this.surf) return; this.lookAt = null; this.turnTo(mid()); c.set('sit', { happy: 1, yaw: .3 }); if (chance(.6)) this.heart(); yield rnd(.8, 1.8);
  },
  *joinBall(a) {
    const B = this.prop('ball'), c = this.cat; if (!B) return; this.lookAt = () => [B.x, B.y]; this.turnTo(B.x); c.set('sit', { wide: 1 }); c.mood = 'alert'; yield rnd(.8, 1.6); this.emote('!'); c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.6, 1); c.stop();
    if (!(yield* this.joinOn(a)) || !this.able(a) || !this.prop('ball')) return yield* this.audience(a); yield* this.rally(a);
  },
  *joinFly(a) {
    const c = this.cat; yield .5; const f = this.prop('fly', a); if (!f) return; this.lookAt = () => [f.x, f.y]; this.turnTo(f.x); c.set('sit', { wide: 1, pitch: -.15 }); c.mood = 'alert'; yield rnd(1.2, 2); c.play('chatter', 1.2, ACTS.chatter); yield 1.3;
    if (!(yield* this.joinOn(a)) || !this.able(a) || !this.props.has(f) || f.leave < this.t + 6) return yield* this.audience(a); yield* this.flutter(a, f);
  },
  // He is about to push that mug. He is going to do it. He did it.
  *witness(a, i = 0) {
    const c = this.cat, k = c.scale, T = this.t + 2; yield () => this.prop('mug', a) || this.t > T; const o = this.prop('mug', a); if (!o) return; this.lookAt = () => [o.x, o.y - 10]; this.turnTo(o.x); c.set('sit', { wide: .8 }); yield 1;
    if (!this.surf?.id) { const d = Math.sign(o.x - a.cat.x) || 1; yield* this.walkTo(this.slot(o.x + d * 50, rnd(80, 130), d), 84); this.lookAt = () => [o.x, o.y - 10]; this.turnTo(o.x); } c.set('sit', { wide: 1, pitch: -.12 }); let warned = false; const end = this.t + 14;
    while (!o.broken && this.props.has(o) && this.t < end) { if (!warned && o.rot) { warned = true; yield* this.meow(.6); } yield .1; } this.lookAt = null; if (!o.broken) return;
    if (!this.surf?.id && Math.abs(o.x - c.x) < 420) yield* this.startle(Math.sign(c.x - o.x)); if (!this.surf) return; this.lookAt = () => a.headPos(); this.turnTo(a.cat.x); c.set('sit', { eye: .55, yaw: .3 }); yield 1.8; this.emote('…'); yield 1.6; // we saw that
  },
  *joinUp(a) {
    const c = this.cat, o = a.cat; this.turnTo(o.x); c.set('sit'); this.lookAt = () => a.headPos(); const T = this.t + 9; yield () => (a.surf?.id && a.mode === 'ground') || a.into !== 'climb' || this.t > T; if (!a.surf?.id || this.same(a)) return; yield rnd(.6, 1.6);
    if (chance(.7) && (yield* this.joinOn(a, 130))) { this.turnTo(o.x); c.set('sit', { happy: 1 }); this.heart(); yield 1.4; return; } if (!this.surf) return; this.turnTo(o.x); this.lookAt = () => a.headPos(); yield* this.meow(.7); this.emote('?'); yield 1.6;
  },
  // Sits down on his other side, and the two of them watch you work.
  *watchToo(a) {
    const c = this.cat, o = a.cat, k = c.scale, m = this.mouse, T = this.t + 12; yield () => (a.t < a.watchT && !a.goal) || a.into !== 'watch' || this.t > T; if (a.into !== 'watch' || !(yield* this.joinOn(a))) return; const d = Math.sign(o.x - m.x) || 1; yield* this.walkTo(this.slot(o.x, 80 * k, d), 78);
    while (a.into === 'watch' && this.same(a) && this.surf) { this.watchT = this.t + 1; this.lookAt = () => this.work(); const [wx] = this.work(); if (Math.abs(wx - c.x) > 50) this.turnTo(wx); const r = Math.random(); if (r < .025) { this.turnTo(o.x); this.lookAt = () => a.headPos(); c.set('sit', { yaw: .4 }); yield 1.2; if (chance(.5)) this.heart(); yield .5; } else { c.set('sit', { yaw: .34, Hx: 10, cx: 5, tilt: o.over.tilt || 0, wide: o.over.wide || 0 }, 10); yield .35; } } // the same thoughts, a moment later
    this.lookAt = null; this.watchT = 0; if (this.surf && chance(.5)) yield* this.stretch();
  },
  *huntToo(a) {
    const c = this.cat, m = this.mouse; this.lookAt = () => [m.x, m.y]; this.turnTo(m.x); c.set('sit', { wide: 1 }); yield rnd(.7, 1.5); if (chance(.5) && this.mouseHere && this.all.filter((w) => w.into === 'hunt').length < 2) { this.emote('!'); return yield* this.hunt(true, a.mayPaw); }
    const end = this.t + 14; while (a.into === 'hunt' && this.t < end && this.surf) { this.turnTo(a.cat.x); this.lookAt = () => a.headPos(); c.set('sit', { wide: a.mode === 'air' ? 1 : .4, yaw: .4 }, 12); yield .15; } if (!this.surf) return; c.set('sit', { tilt: .2 }); yield 1.4;
  },
  // Yawning is contagious.
  *yawnBack(a) { const c = this.cat; this.turnTo(a.cat.x); this.lookAt = () => a.headPos(); c.set('sit'); yield rnd(3.4, 4); c.play('yawn', 1.95, ACTS.yawn); yield 2.2; c.set('sit', { yaw: .4, eye: 0 }, 6); yield .9; this.heart(); c.set('sit', { yaw: .4 }); yield .8; },
  // You are stroking the other one. What about me?
  *jealous(a) {
    const c = this.cat, o = a.cat, k = c.scale, m = this.mouse; this.turnTo(o.x); this.lookAt = () => a.headPos(); c.set('sit', { wide: .8 }); yield .5; this.emote('!'); yield .3; if (!(yield* this.joinOn(a))) { if (this.surf) yield* this.meow(.8); return; }
    yield* this.walkTo(this.slot(o.x, 78 * k, Math.sign(c.x - o.x) || 1), 170); if (!this.surf) return; this.turnTo(o.x); this.lookAt = () => [m.x, m.y]; yield* this.meow(.8); const end = this.t + 12; let n = 0;
    while (this.surf && this.t < end && (a.petting || n < 2)) { n++; c.set('sit', { yaw: .42, Hx: 14, cx: 7, happy: n % 2, tilt: .1 }, 8); c.play('nuzzle', 1.4, ACTS.nuzzle); yield 1.5; if (n % 3 === 2) { this.lookAt = () => this.headPos(); c.set('sit', { yaw: .04, tilt: -.14 }); yield .9; yield* this.meow(.6); this.lookAt = () => [m.x, m.y]; } }
    this.lookAt = null; yield* this.sit(1.4);
  },
  // Put him down! They follow underneath (not all on the same spot), reaching up, and checks him over afterwards.
  *worry(a, i = 0) {
    const c = this.cat, o = a.cat, k = c.scale, off = [0, -70, 70][i] * k; this.lookAt = () => a.headPos(); this.turnTo(o.x); c.set('sit', { wide: 1, pitch: -.15 }); c.mood = 'alert'; yield .4; const end = this.t + 25; let said = this.t + rnd(1, 2);
    while (a.mode === 'held' && this.t < end && this.surf && !this.beyond(o.x, o.y - 30)) { const d = o.x + off - c.x, up = c.y - o.y; if (Math.abs(d) > 60 * k && (yield* this.near(o.x + off - Math.sign(d) * 16 * k, Math.abs(d) > 260))) continue; if (!this.surf) return; this.goal = null; if (Math.abs(d) > 10) this.turnTo(o.x); if (up > 20 && up < 330) c.set('upright', { Hx: -3, tilt: -.14, pitch: -.4, fnx: 29, fny: -66, ffx: 23, ffy: -73 }, 11); else c.set('sit', { wide: 1, pitch: -.15 }); if (this.t > said) { said = this.t + rnd(3, 6); c.play('meow', .6, ACTS.meow); play('meow', .7); } yield .25; }
    const T = this.t + 4; yield () => a.mode === 'ground' || a.mode === 'held' || this.t > T; if (!this.surf || a.mode !== 'ground') return; c.set('stand'); if (!this.same(a) || a.crossing) return yield* this.sit(1); yield .3; yield* this.walkTo(this.slot(o.x, 92 * k, Math.sign(c.x - o.x) || 1), 200); if (!this.surf) return; this.turnTo(o.x); c.play('sniff', 1.2, ACTS.sniff); yield 1.3; const T2 = this.t + 3; yield () => this.able(a) || this.t > T2; if (this.able(a) && this.same(a)) yield* (chance(.6) ? this.lick(a) : this.nose(a)); else this.heart();
  },
  // Who's in there? A pat on the box... and sometimes a new owner.
  *knock(a) {
    const c = this.cat, k = c.scale, o = a.boxProp; if (!o) return; this.lookAt = () => [o.x, o.y - 20]; this.turnTo(o.x); c.set('sit', { tilt: .15 }); yield .8; this.emote('?'); if (this.surf?.id) yield* this.down(); if (!this.surf) return; const side = Math.sign(c.x - o.x) || 1; yield* this.walkTo(o.x + side * 92 * k, 68); if (!this.surf || !a.cat.inBox || a.boxProp !== o || !this.able(a, false, true)) return; let mine = false;
    yield* this.play2(a, function* (s) {
      const low = { hy: -8, my: -12, cy: -14, Hy: -24, tbx: -14, tby: -8, tl: 10, wide: 1 }, A = a.cat; c.face = -side; A.face = side; c.set('peek', { pitch: .1, Hy: -40 }); A.set('box', low, 14); yield .3; c.play('sniff', 1.4, ACTS.sniff); yield 1.6;
      for (let i = 0; i < 2; i++) { c.set('bat', {}, 17); yield .2; c.play('bat', .62, ACTS.bat); yield .28; play('tap'); o.spring.v = 4; yield .3; A.set('box', { ...low, Hy: -36 }, 16); yield .45; A.set('box', low, 18); yield .3; }
      this.lookAt = () => a.headPos(); a.lookAt = () => this.headPos(); A.set('box', { wide: 1, Hy: -62 }, 24); play('pop'); for (const w of this.startle(side * .8, 44)) yield w; if (!this.surf || !A.inBox) return; c.face = -side; c.set('sit', { yaw: .4 }); yield .8; this.heart(); a.heart(); A.set('box', { happy: 1 }); c.set('sit', { yaw: .4, happy: 1 }); yield 1.1;
      if ((o.swaps || 0) < 2 && chance(.45)) { mine = true; o.swaps = (o.swaps || 0) + 1; yield s.cast(a.outOfBox()); a.lookAt = () => this.headPos(); A.face = Math.sign(c.x - A.x) || 1; } // his turn
    }); if (mine && this.props.has(o) && !o.dying) { yield* this.hopIn(o); }
  },
};
