// Two to four cats: what they do to, with and for each other. Methods of World, like games.js.
// Each cat is a World with its own brain; toys, windows and the clock are shared.
import { ACTS } from './cat.js';
import { play } from './audio.js';
import { PLAY } from './notice.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p;
const UPRIGHT = { tilt: -.05, yaw: .42, Hx: 3 };

export const duo = {
  // Can b be asked for something right now?
  able(b, sleeping, boxed) { return !!b && b.active && !b.hidden && b.mode === 'ground' && !!b.surf && !b.surf.icon && !b.busy && !b.pressed && !b.petting && (boxed || !b.cat.inBox) && !b.seek && !b.scene && !b.crossing && (sleeping || !b.asleep); },
  // Another cat who is not in the middle of something of his own. Rather one who is close, and not always the same.
  mate(sleeping) {
    const ok = (b) => this.able(b, sleeping) && !PLAY.has(b.into) && !b.surf.perch && !b.spotAt; if (this.prop('wand')) return null; if (this.pal && ok(this.pal)) return this.pal;
    const r = this.rest().filter(ok), w = r.map((b) => (b === this.lastPal ? .45 : 1) * (this.same(b) ? 1.6 : 1) / (1 + Math.abs(b.cat.x - this.cat.x) / 500)); let q = Math.random() * w.reduce((a, b) => a + b, 0); return r.find((_b, i) => (q -= w[i]) <= 0) || null;
  },
  join(what) { for (const b of this.rest()) if (this.able(b) && !(this.prop('wand') && what !== 'wand')) b.do(b[what]()); },
  // A free place next to x: `gap` px away on one side or the other, or further out. It is his until he does something else.
  slot(x, gap, side = 1) {
    const S = this.surf || this.floor, k = this.cat.scale, lo = S.x1 + 26 * k, hi = S.x2 - 26 * k, step = Math.max(gap, 84 * k), at = this.rest().filter((w) => w.active && !w.hidden).map((w) => (w.aim?.id === S.id ? w.aim.x : w.surf?.id === S.id ? w.goal?.x ?? w.cat.x : -1e5));
    let to = null; for (let i = 0; i < 5 && to === null; i++) for (const d of [side, -side]) { const p = x + d * (gap + i * step); if (to === null && p > lo && p < hi && !at.some((q) => Math.abs(q - p) < 62 * k)) to = p; }
    to ??= clamp(x + side * gap, lo, hi); this.aim = { id: S.id, x: to }; return to;
  },
  *makeWay(x) { yield* this.walkTo(this.slot(x, 150 * this.cat.scale, Math.sign(this.cat.x - x) || 1), 85); yield* this.sit(rnd(1, 2)); },
  duoChoices() {
    this.pal = null; const b = this.pal = this.mate(true); if (!b) return {}; this.lastPal = b; const e = Math.min(this.energy, b.energy), tired = 1 - e, w = b.asleep ? { cuddle: .8 + tired * 3 + (this.night ? 2 : 0), pester: this.energy > .5 && !this.night ? 1.1 : 0 } : { nose: 1.2, lick: 1.3, patrol: 1.4, spar: 1.6 * e, tag: 2.2 * e, rally: this.ballBusy() ? 0 : 2 * e, ambush: 1.8 * e, seekHim: this.surf?.id || b.surf.id ? 0 : 1.9 * e, flutter: this.prop('fly') ? 0 : .7 * e, cuddle: tired * 2.6 + (this.night ? 1.6 : 0) };
    const k = this.t - Math.max(this.sceneT || -99, b.sceneT || -99) < 10 ? .35 : 2.7; for (const n in w) w[n] *= k * (n === b.last ? .3 : 1); return w; // a while each to his own, in between
  },

  // Goes to wherever the other one is and stands `gap` (cat units) away, facing him.
  *comeTo(b, gap) {
    const c = this.cat, k = c.scale, o = b.cat; if (!this.surf || !b.surf) return 0; const side0 = Math.sign(c.x - o.x) || 1;
    if (b.surf.id !== this.surf.id) { if (b.surf.id) { const s = this.surfaces.find((q) => q.id === b.surf.id && o.x > q.x1 && o.x < q.x2); if (!s) return 0; yield* this.jumpTo(s, o.x + side0 * gap * 1.5 * k); } else yield* this.down(); }
    if (!this.surf || this.surf.id !== b.surf?.id || !this.able(b, true) || this.surf.perch) return 0; const S = this.surf; let side = Math.sign(c.x - o.x) || 1; const fits = (d) => o.x + d * (gap + 30) * k < S.x2 && o.x + d * (gap + 30) * k > S.x1, third = (d) => this.rest().find((w) => w !== b && !w.hidden && w.mode === 'ground' && w.surf?.id === S.id && Math.abs((w.goal?.x ?? w.cat.x) - o.x - d * gap * k) < 54 * k);
    if (!fits(side) || (third(side) && !third(-side) && fits(-side))) side = -side; const w = third(side); if (w) { if (!this.able(w)) return 0; w.do(w.makeWay(o.x + side * gap * k)); } // excuse me
    this.lookAt = () => b.headPos(); yield* this.walkTo(o.x + side * gap * k, Math.abs(c.x - o.x) > 400 ? 170 : rnd(70, 100)); if (!this.able(b, true) || this.surf?.id !== b.surf?.id) return 0; c.face = -side; return side;
  },
  // One cat directs, the other follows cues. If either is interrupted (you pick one up, a window closes), both stop.
  *play2(b, script, max = 45) {
    const s = { pair: [this, b], over: false, cue: null, acting: false, cut: false, cast: (g) => { s.cue = g; s.acting = true; return () => !s.acting; }, now: (g) => { s.cut = true; return s.cast(g); } }, g = script.call(this, s, b), cap = this.t + max; b.do(b.extra(s)); b.scene = this.scene = s; this.busy = true; for (const w of this.rest()) if (w !== b && this.able(w) && !w.into && w.t > (w.calmT || 0) && chance(.55)) { w.calmT = w.t + rnd(12, 30); w.do(w.audience(this)); }
    while (!s.over && this.t < cap) { const r = g.next(); if (r.done) break; const w = r.value ?? 0, T = this.t + (typeof w === 'number' ? w : 30); yield () => s.over || this.t >= T || (typeof w === 'function' && w()); }
    s.over = true; this.scene = null; this.cat.stop(); this.goal = this.lookAt = null; this.busy = false; this.el.style.zIndex = ''; this.sceneT = b.sceneT = this.t;
  },
  *extra(s) { this.busy = true; if (this.asleep) yield* this.wake(); let g = null;
    while (!s.over) { // one cue after another; s.now() does not wait for the last one to finish
      if (s.cue && (!g || s.cut)) { g = s.cue; s.cue = null; s.cut = false; } if (!g) { yield .02; continue; }
      const r = g.next(); if (r.done) { g = null; s.acting = !!s.cue; continue; } const w = r.value ?? 0, T = this.t + (typeof w === 'number' ? w : 30); yield () => s.over || s.cut || this.t >= T || (typeof w === 'function' && w());
    }
    this.sink.t = 0; this.scene = null; this.cat.stop(); this.goal = this.lookAt = null; this.busy = false; this.cat.mood = 'calm'; if (this.cat.inBox) return yield* this.boxLife(true); yield rnd(.2, .9); },
  *face(side, pose = 'sit', over = {}, w = 9) { this.cat.face = side; this.cat.set(pose, over, w); yield .1; },

  // Nose to nose, then a head-bump.
  *nose(b = this.mate()) {
    if (!b) return; const side = yield* this.comeTo(b, 96); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, near = { yaw: .42, Hx: 13, cx: 7, pitch: .04 }; this.lookAt = () => b.headPos(); b.lookAt = () => this.headPos(); s.cast(b.face(side, 'sit', { yaw: .4 })); c.set('sit', { yaw: .4, tilt: .06 }); yield .8;
      yield* this.walkTo(o.x + side * 80 * k, 40); c.face = -side; c.set('sit', near, 7); s.cast(b.face(side, 'sit', near, 7)); yield .9; c.play('sniff', 1.1, ACTS.sniff); yield .3; o.play('sniff', 1.1, ACTS.sniff); yield 1.1;
      c.set('sit', { ...near, happy: 1, Hx: 17, tilt: .14 }, 8); o.set('sit', { ...near, happy: 1, Hx: 15, tilt: -.1 }, 8); c.mood = o.mood = 'happy'; c.play('nuzzle', 1.8, ACTS.nuzzle); this.heart(); yield .5; o.play('nuzzle', 1.4, ACTS.nuzzle); b.heart(); yield 1.6; if (chance(.5)) yield* b.meow(.45);
    });
  },
  // Grooms the other's head; then it is his turn.
  *lick(b = this.mate()) {
    if (!b) return; const side = yield* this.comeTo(b, 72); if (!side) return;
    yield* this.play2(b, function* (s) {
      this.el.style.zIndex = 6; s.cast(b.face(side, 'sit', { yaw: .3 })); yield .5;
      for (let i = 0; i < 2; i++) { const [x, y, sx] = i ? [b, this, side] : [this, b, -side]; x.cat.face = sx; x.el.style.zIndex = 6; y.el.style.zIndex = 5; y.cat.set('sit', { eye: 0, happy: 1, tilt: .16, Hy: -58, yaw: .2 }, 7); y.cat.mood = 'happy'; x.cat.set('sit', { yaw: .5, Hx: 19, Hy: -72, cx: 9, pitch: .3, eye: 0, tongue: 1 }, 7); yield .5; x.cat.play('groom', 0, ACTS.lick); for (let n = rnd(3, 6) | 0; n > 0; n--) { yield .8; if (chance(.6)) y.heart(); } x.cat.stop(); x.cat.set('sit', { yaw: .4 }); y.cat.set('sit', { yaw: .4, happy: 1 }); yield .7; if (i === 0 && chance(.3)) break; }
      b.el.style.zIndex = '';
    });
  },
  // Up on their hind legs, very serious, not one claw out. Somebody always falls over.
  *spar(b = this.mate()) {
    if (!b) return; const side = yield* this.comeTo(b, 150); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat; this.lookAt = () => b.headPos(); b.lookAt = () => this.headPos(); c.mood = o.mood = 'alert'; s.cast(b.face(side, 'crouch', { wide: 1 })); c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.7, 1.2); c.stop(); this.emote('!'); if (!this.surf || !b.surf) return;
      this.launch(clamp(o.x + side * 96 * c.scale, this.surf.x1 + 20, this.surf.x2 - 20), this.surf.y, this.surf); yield () => this.mode === 'ground'; c.face = -side; c.set('sit', { yaw: .4, wide: 1 }, 14); o.set('sit', { yaw: .4, wide: 1 }, 14); yield .25;
      for (let n = rnd(1, 3) | 0; n >= 0; n--) { c.set('upright', UPRIGHT, 13); yield .12; o.set('upright', UPRIGHT, 13); yield .22; c.play('paws', 0, ACTS.paws); yield .1; o.play('paws', 0, ACTS.paws); for (let i = rnd(3, 6) | 0; i > 0; i--) { yield .21; play('tap', .3); } c.stop(); o.stop(); c.set('sit', { yaw: .4, wide: .8 }, 12); o.set('sit', { yaw: .4, wide: .8 }, 12); yield rnd(.4, .9); }
      const [win, lose] = chance(.5) ? [this, b] : [b, this]; win.cat.set('bat', {}, 17); yield .15; win.cat.play('bat', .62, ACTS.bat); yield .27; play('tap', .5); lose.lookAt = null; lose.cat.set('belly', { happy: 0, eye: 1, wide: .4 }, 10); yield .25; lose.cat.play('kick', 0, ACTS.kick); yield 1.3; lose.cat.stop(); lose.cat.set('belly', { happy: 1 }, 8); win.cat.set('sit', { happy: 1, yaw: .3 }); win.heart(); yield 1.1; lose.cat.set('sit', { happy: 1, yaw: .3 }, 8); lose.heart(); yield .9;
    }); this.energy -= .08;
  },
  // Tag! One runs, the other chases; the runner jumps clean over the chaser to turn around.
  *tag(b = this.mate()) {
    if (!b) return; const side = yield* this.comeTo(b, 130); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, S = this.surf, lo = S.x1 + 40 * k, hi = S.x2 - 40 * k; if (hi - lo < 420 * k) return; b.lookAt = () => this.headPos(); this.lookAt = () => b.headPos(); s.cast(b.face(side)); c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); c.mood = 'alert'; yield rnd(.8, 1.3); c.stop(); b.emote('!'); o.set('crouch', { wide: 1 }); yield .25;
      let dir = -side; for (let n = rnd(2, 5) | 0; n > 0; n--) { // the runner takes off away from him
        const to = clamp(o.x + dir * rnd(420, 900), lo, hi), run = s.cast(b.walkTo(to, 330)); yield .3; this.lookAt = () => b.headPos(); const mine = this.walkTo(clamp(to - dir * 84 * k, lo, hi), 318); for (const w of mine) yield w; yield run; c.face = dir; o.face = -dir;
        if (n > 1) { o.set('crouch', { wide: 1 }, 18); c.set('crouch', { wide: 1 }, 14); yield rnd(.18, .4); if (!b.surf || !this.surf) return; const over = c.x - dir * 120 * k; if (over < lo || over > hi) break; b.launch(over, S.y, b.surf); yield .12; c.face = -dir; yield () => b.mode === 'ground'; dir = -dir; } // over his head
      }
      const last = this.pounceOn(b, dir); for (const w of last) yield w; c.set('sit', { happy: 1, yaw: .3 }); o.set('sit', { happy: 1, yaw: .3 }); c.mood = o.mood = 'happy'; this.heart(); yield .4; b.heart(); yield 1.4;
    }); this.energy -= .15; b.energy -= .15;
  },
  *pounceOn(b, dir) { const c = this.cat, k = c.scale; if (!this.surf || !b.surf) return; c.face = Math.sign(b.cat.x - c.x) || dir; c.set('crouch', { wide: 1 }, 16); c.play('wiggle', .4, ACTS.wiggle); yield .4; if (!this.surf || !b.surf) return; const S = this.surf; this.launch(clamp(b.cat.x - c.face * 74 * k, S.x1 + 26 * k, S.x2 - 26 * k), S.y, S); yield () => this.mode === 'ground'; c.face = Math.sign(b.cat.x - c.x) || c.face; b.cat.squash.v = 3; b.emote(pick(['!', '♪'])); play('tap', .4); yield .3; },
  // Curls up against the other one, head on his back.
  *cuddle(b = this.mate(true)) {
    if (!b) return; const side = yield* this.comeTo(b, 100); if (!side) return; const c = this.cat, o = b.cat, gap = o.face === side ? 98 : 64; if (!b.asleep) { b.do(b.nap(rnd(60, 100), false, true)); yield .6; }
    this.lookAt = null; yield* this.walkTo(o.x + side * gap * c.scale, 40); c.face = -side; this.el.style.zIndex = 6; if (chance(.6)) { c.set('sit', { yaw: .5, tongue: 1, eye: 0, Hx: 17, Hy: -60, cy: -30, pitch: .3 }); yield .4; c.play('groom', 1.6, ACTS.lick); yield 1.7; c.stop(); } this.heart(); try { yield* this.nap(rnd(50, 90), false, true); } finally { this.el.style.zIndex = ''; }
  },

  // ---- games for two ------------------------------------------------------------
  // Football with the yarn: each on his side, back and forth, until one of them kicks it wild.
  *rally(b = this.mate()) {
    if (!b) return yield* this.chase(); if (this.asleep) yield* this.wake(); yield* this.stepOut(); if (this.all.some((w) => w.scene?.ball)) return yield* this.sit(1); const c = this.cat, o = b.cat, k = c.scale, B = this.prop('ball') || this.throwBall(clamp((c.x + o.x) / 2, 60, this.geo.w - 60), Math.max(40, c.y - 380), rnd(-40, 40), 0); let after = false;
    yield* this.play2(b, function* (s) {
      s.ball = B; this.lookAt = b.lookAt = () => [B.x, B.y]; if (!this.same(b)) { yield s.cast(b.joinOn(this)); if (!this.same(b)) { after = true; return; } } s.hits = 0; s.max = rnd(7, 13) | 0; s.t = this.t;
      const left = c.x < o.x ? this : b; s.cast(b.keeper(B, s, b === left ? -1 : 1, this)); for (const w of this.keeper(B, s, this === left ? -1 : 1, b)) yield w; if (s.hits < 3) { after = true; return; }
      const [w, l] = Math.abs(B.x - c.x) < Math.abs(B.x - o.x) ? [this, b] : [b, this]; this.lookAt = b.lookAt = null; w.cat.mood = l.cat.mood = 'happy'; w.cat.set('sit', { happy: 1, yaw: .3 }); w.emote('♪'); l.turnTo(w.cat.x); l.cat.set('sit', { yaw: .4 }); w.heart(); yield .8; l.heart(); l.cat.set('sit', { happy: 1, yaw: .4 }); yield 1.2;
    }, 60); this.energy -= .12; b.energy -= .12; if (this.props.has(B) && !B.held) B.leave = this.t + 25; if (after && !this.busy && this.mode === 'ground') yield* this.chase();
  },
  *keeper(B, s, side, other) {
    const c = this.cat, k = c.scale, S = this.surf, lo = S.x1 + 30 * k, hi = S.x2 - 30 * k, D = Math.min(330 * k + 60, (hi - lo) * .6), end = this.t + 45; c.mood = 'alert'; let ready = false, lost = 0;
    while (!s.over && s.hits < s.max && this.t < end && this.props.has(B) && !B.dying && this.surf?.id === S.id) {
      B.leave = 0; if (B.held) { this.goal = null; this.turnTo(B.x); c.set('sit', { wide: 1, pitch: -.15 }); yield .2; continue; } // you have it
      const up = S.y - B.y - B.r, dx = B.x - c.x, mine = B.vx * side > 60 || (B.vx * side > -60 && Math.abs(dx) < Math.abs(B.x - other.cat.x)); if (Math.abs(up) > 40 * k && Math.abs(B.vx) + Math.abs(B.vy) < 30) { lost += .12; if (lost > 1) return; } // it's up on a window
      if (!mine) { // his turn: back to my place, ready to pounce
        const home = clamp(other.cat.x + side * D, lo, hi); if (Math.abs(home - c.x) > 60 * k) { ready = false; c.set('stand', { yaw: .4 }, 12); this.goal = { x: home, speed: 130 * this.pace }; } else if (!ready) { ready = true; this.goal = null; this.turnTo(B.x); c.set('crouch', { wide: 1 }, 12); c.play('wiggle', 0, ACTS.wiggle); } yield .12; continue;
      }
      ready = false; const reach = 48 * k + 14, at = clamp(B.x + side * 38 * k, lo, hi); if (Math.abs(dx) > reach + Math.abs(B.vx) * .05 || up > 46 * k) { c.stop(); if (Math.abs(at - c.x) > 8) { const d = Math.abs(at - c.x); c.set('stand', d > 120 ? { yaw: .5, ta: -2.7, wide: .6 } : { wide: .6 }, 13); this.goal = { x: at, speed: (d > 160 ? 330 : 190) * this.pace }; } else { this.goal = null; this.turnTo(B.x); } yield .08; continue; }
      this.goal = null; c.stop(); B.vx *= .1; B.vy = Math.max(0, B.vy); const to = Math.abs(other.cat.x - B.x) < 60 ? -side : Math.sign(other.cat.x - B.x); c.face = Math.abs(dx) > 8 ? Math.sign(dx) : to; c.set('bat', {}, 19); yield chance(.3) ? rnd(.4, .8) : .12; c.play('bat', .6, ACTS.bat); yield .24; // stops it with a paw, takes aim
      if (!B.held && Math.abs(B.x - c.x) < reach + 34 * k) { const last = ++s.hits >= s.max; B.vx = to * (last ? rnd(620, 820) : clamp(Math.abs(other.cat.x - B.x) * 1.05 + rnd(30, 130), 190, 620)); B.vy = -rnd(70, last ? 420 : 250); B.free = true; B.born = this.t; play('bounce'); if (chance(.22)) this.emote(pick(['♪', '!'])); } yield .2; c.set('sit', { wide: 1, yaw: .4 }, 14); yield .12;
    } this.goal = null; c.stop();
  },
  // One butterfly, two hunters. In the end it is the butterfly who sits down on somebody.
  *flutter(b = this.mate(), o = this.prop('fly', this) || this.prop('fly', b)) {
    if (!b) return yield* this.butterfly(); if (this.asleep) yield* this.wake(); yield* this.stepOut(); o ||= this.newFly(); yield* this.play2(b, function* (s) {
      const over = (w) => { const q = w.cat, z = q.scale; o.goal = () => [q.x + Math.cos(q.theta) * 34 * z, q.y - (o.high + 60) * z]; }, eye = () => [o.x, o.y]; o.leave = 0; s.fly = o; this.lookAt = b.lookAt = eye; for (const w of [this, b]) { w.cat.set('sit', { wide: 1 }); w.cat.mood = 'alert'; } let w = this, z = b; over(w); o.high = 120; yield rnd(1.4, 2.2);
      for (let n = rnd(2, 5) | 0; n > 0; n--) { z.turnTo(o.x); if (w === this) for (const q of this.leapAt(o)) yield q; else yield s.cast(b.leapAt(o)); if (!this.surf || !b.surf || !this.props.has(o)) return; [w, z] = [z, w]; over(w); o.high = 115; w.turnTo(o.x); yield rnd(1.1, 1.7); }
      const q = w.cat, r = z.cat; o.perch = w; w.cat.stop(); w.goal = null; q.set('sit', { wide: 1, yaw: .05 }); w.lookAt = () => [q.x, q.y - 300]; const T = this.t + 4; yield () => o.landed || this.t > T; yield 1.2; w.emote('?'); // on his head. Don't. Move.
      z.lookAt = eye; z.turnTo(q.x); r.set('crouch', { wide: 1, pitch: -.2 }); yield .8; if (this.same(b)) { const jump = z.pounceOn(w, Math.sign(q.x - r.x) || 1); if (z === this) for (const v of jump) yield v; else yield s.cast(jump); }
      o.perch = null; o.goal = () => [o.x + 240, -160]; o.leave = this.t + 5; w.lookAt = z.lookAt = eye; if (!this.surf || !b.surf) return; q.squash.v = 4; q.set('sit', { eye: 0, tilt: .1 }, 14); yield .5; q.set('sit', { wide: .7 }); r.set('sit', { wide: .7 }); yield 1.3; w.lookAt = () => z.headPos(); z.lookAt = () => w.headPos(); w.turnTo(r.x); z.turnTo(q.x); yield .6; q.set('sit', { happy: 1, yaw: .4 }); r.set('sit', { happy: 1, yaw: .4 }); w.heart(); yield .4; z.heart(); yield 1.2;
    }, 60); if (this.props.has(o)) { o.perch = null; o.goal = () => [o.x + 260, -160]; o.leave = this.t + 5; }
  },
  // Hide-and-seek between them. He counts with his paws over his eyes, and he does not peek.
  *seekHim(b = this.mate()) {
    if (!b || b.surf.id) return; if (this.surf?.id) yield* this.down(); const side = yield* this.comeTo(b, 120); if (!side || this.surf.id) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, S = this.surf, lo = S.x1 + 60 * k, hi = S.x2 - 60 * k; if (hi - lo < 700 * k) return; this.lookAt = () => b.headPos(); b.lookAt = () => this.headPos(); s.cast(b.face(side)); c.set('sit', { yaw: .4 }); this.emote('!'); yield .9; this.lookAt = b.lookAt = null;
      let dir = -side; if (dir > 0 ? hi - o.x < 260 : o.x - lo < 260) dir = -dir; const spot = clamp(o.x + dir * rnd(260, 620), lo, hi); c.set('shy', { happy: 0, eye: 0 }, 12); const gone = s.cast(b.tuckAway(spot)); for (const n of ['1', '2', '3']) { yield .85; this.emote(n); } yield .6; yield gone; if (!this.surf || !b.surf) return;
      c.set('sit', { wide: 1, yaw: .3 }); c.squash.v = -3; for (const d of [1, -1]) { this.lookAt = () => [c.x + d * 300, c.y - 40]; c.face = d; yield .8; } this.emote('?');
      const tries = [clamp(spot + pick([-1, 1]) * rnd(240, 460), lo, hi)]; if (chance(.4)) tries.push(clamp(c.x - dir * rnd(120, 300), lo, hi)); for (const x of tries) { if (Math.abs(x - spot) < 130 * k) continue; for (const w of this.walkTo(x, 110)) yield w; if (!this.surf) return; this.lookAt = () => [c.x + c.face * 30, c.y + 40]; c.set('peek', {}, 9); c.play('sniff', 1, ACTS.sniff); yield 1.2; this.lookAt = null; c.set('sit', { tilt: .18 }); this.emote('?'); b.sink.t = 50; yield .7; b.sink.t = 84; yield .3; } // the ears had to look
      const d = Math.sign(spot - c.x) || 1; for (const w of this.walkTo(spot - d * 96 * k, 92)) yield w; if (!this.surf || !b.surf) return; c.face = d; this.lookAt = () => [o.x, o.y - 14]; c.set('crouch', { wide: 1 }); b.sink.t = 52; yield .5; o.earTwitch[0] = .6; c.play('wiggle', 0, ACTS.wiggle); yield .9; c.stop(); this.emote('!');
      o.face = -d; b.sink.t = 0; o.squash.v = -4.5; play('pop'); b.lookAt = () => this.headPos(); this.lookAt = () => b.headPos(); o.set('sit', { wide: 1, yaw: .3 }, 14); yield .3; b.emote('!'); c.set('sit', { happy: 1, yaw: .4 }); c.mood = o.mood = 'happy'; yield .6; o.set('sit', { happy: 1, yaw: .4 }); this.heart(); yield .3; b.heart(); yield 1.4; if (chance(.5)) yield* b.meow(.5);
    }, 60); b.sink.t = 0; this.energy -= .06;
  },
  *tuckAway(x) { const c = this.cat; for (const w of this.walkTo(x, 290)) yield w; if (!this.surf) return; c.set('sit', { wide: 1 }); yield .3; c.play('wiggle', .4, ACTS.wiggle); yield .4; this.sink.t = 84; yield .5; },
  // He is washing himself and has no idea.
  *ambush(b = this.mate()) {
    if (!b) return; const side = yield* this.comeTo(b, 235); if (!side) return; yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, S = this.surf, low = { Hy: -31, hy: -23, my: -19, cy: -18, wide: 1 }; this.lookAt = () => b.headPos(); c.mood = 'alert'; s.cast(b.unaware(-side)); c.face = -side; c.set('crouch', low); yield .8;
      for (const d of [175, 118]) { this.goal = { x: clamp(o.x + side * d * k, S.x1 + 20, S.x2 - 20), speed: 40 * this.pace }; const T = this.t + 5; yield () => !this.goal || this.t > T; this.goal = null; if (!b.surf || !this.surf) return; o.earTwitch[side > 0 ? 0 : 1] = .7; c.set('crouch', { ...low, eye: 1 }); yield rnd(.6, 1.1); } // freeze!
      c.play('wiggle', 0, ACTS.wiggle); yield rnd(.9, 1.4); c.stop(); if (!b.surf || !this.surf) return; this.launch(clamp(o.x + side * 66 * k, S.x1 + 26 * k, S.x2 - 26 * k), S.y, S); yield () => this.vy > 40 || this.mode === 'ground'; yield s.now(b.startle(-side, 84)); if (!this.surf || !b.surf) return;
      b.lookAt = () => this.headPos(); b.turnTo(c.x); c.face = Math.sign(o.x - c.x) || 1; o.set('sit', { wide: 1, yaw: .4 }); c.set('belly', { happy: 1 }, 7); c.play('kick', 0, ACTS.kick); this.emote('♪'); yield 1.5; c.stop(); o.set('sit', { eye: .55, yaw: .4 }); yield 1.1; c.set('sit', { yaw: .4, happy: 1 }, 8); yield .5; o.set('sit', { happy: 1, yaw: .4 }); this.heart(); yield .3; b.heart(); yield .9;
    }); this.energy -= .08; if (!this.busy && this.able(b) && this.same(b) && chance(.35)) yield* this.tag(b);
  },
  *unaware(face) { const c = this.cat; this.lookAt = null; c.mood = 'calm'; c.face = face; c.set('groom', {}, 9); yield .3; for (let i = 0; i < 6; i++) { c.play('groom', 0, ACTS.groom); yield 2.2; c.play('wash', 0, ACTS.wash); yield 1.8; } },
  // Doing the rounds together, one behind the other, and then sitting down side by side.
  *patrol(b = this.mate()) {
    if (!b) return; const side = yield* this.comeTo(b, 120); if (!side) return; yield* this.play2(b, function* (s) {
      s.parade = true; s.dir = -side; const c = this.cat, o = b.cat, k = c.scale, S = this.surf, lo = S.x1 + 60 * k, hi = S.x2 - 60 * k; if (hi - lo < 300 * k) return; for (let n = rnd(2, 4) | 0, x = o.x; n > 0; n--) {
        let to = x + pick([-1, 1]) * rnd(240, 560); if (to < lo || to > hi) to = 2 * x - to; to = clamp(to, lo, hi); const d = s.dir = Math.sign(to - o.x) || 1, lead = s.cast(b.walkTo(to, 80)); this.lookAt = null; const T = this.t + 5; yield .4; yield () => (o.x - c.x) * d > 84 * k || this.t > T; // whoever is behind, stays a cat's length behind
        for (const w of this.walkTo(to - d * 96 * k, 80)) yield w; yield lead; if (!this.surf || !b.surf) return; x = to; c.face = o.face = d; const g = b.glance(); b.lookAt = g; o.set('sit'); yield .45; this.lookAt = g; c.set('sit'); yield rnd(1, 2); b.lookAt = this.lookAt = null;
      }
      const d = s.dir = Math.sign(o.x - c.x) || 1; s.rest = true; for (const w of this.walkTo(o.x - d * 58 * k, 46)) yield w; c.face = o.face = d; const g = this.glance(); this.lookAt = b.lookAt = g; c.set('sit', { tilt: .1 * d }); o.set('sit', { tilt: -.06 * d }); c.mood = o.mood = 'happy'; yield 1.6; this.heart(); yield 2; this.lookAt = b.lookAt = null; o.set('sit', { eye: 0 }, 6); c.set('sit', { eye: 0, tilt: .14 }, 6); yield 1.8; b.heart(); o.set('sit'); c.set('sit'); yield 1.2;
    }, 80);
  },
  // Are you asleep? And now? And now?
  *pester(b = this.mate(true)) {
    if (!b?.asleep) return; const side = yield* this.comeTo(b, 92); if (!side) return; const c = this.cat, o = b.cat; this.lookAt = () => b.headPos(); c.set('sit', { yaw: .4, tilt: .14 }); yield 1.2; yield* this.meow(.4); yield .6;
    for (let i = rnd(2, 4) | 0; i > 0; i--) { if (!b.asleep || !this.surf) break; c.set('bat', { fny: -20 }, 14); yield .2; c.play('bat', .62, ACTS.bat); yield .28; play('tap', .35); o.squash.v = 1.6; o.earTwitch[0] = .6; yield .5; c.set('sit', { yaw: .4 }); yield rnd(.7, 1.3); }
    if (!b.asleep || !this.surf) return; if (b.energy > .55 && chance(.6)) { b.do(b.wake()); yield 5; if (this.able(b) && this.same(b)) yield* pick([() => this.tag(b), () => this.rally(b), () => this.nose(b)])(); } else { b.do(b.stir(this)); yield 1.6; c.set('sit', { eye: 0, yaw: .3 }); yield 1; this.lookAt = null; yield* this.cuddle(b); } // fine, move over
  },

  // ---- coming, going, and keeping together on several screens -----------------
  // Those who come after the first: one by one, from both sides.
  *arrive2() { this.busy = true; const i = this.all.indexOf(this), a = this.all[0], b = this.all[i - 1] || a, T = this.t + 60; yield () => (!a.hidden && !a.busy && !b.hidden) || this.t > T; if (i > 1) yield rnd(1.5, 2.6); const g = this.geo, s = (a.cat.x > g.w / 2 ? 1 : -1) * (i % 2 ? 1 : -1); this.enter(s > 0 ? -100 : g.w + 100); this.leaving = true; this.hidden = false; this.cat.snap('stand'); this.cat.face = s; this.cat.theta = s > 0 ? 0 : Math.PI; yield .3; for (const w of this.rest()) if (this.able(w) && chance(w === a ? 1 : .6)) w.do(w.notice(this)); const x = s > 0 ? rnd(170, 330) : g.w - rnd(170, 330); yield* this.walkTo(this.slot(x, 1, s), 108, true); this.leaving = false; this.busy = false; yield* this.sit(.8); this.lookAt = this.glance(); yield 1; this.lookAt = null; yield* this.meow(.6); yield .5; yield* this.nose(); },
  *notice(b) { const c = this.cat; this.lookAt = () => b.headPos(); c.face = Math.sign(b.cat.x - c.x) || 1; c.set('sit', { wide: .7 }); this.emote('?'); const T = this.t + 14; yield () => !b.busy || this.t > T; yield rnd(4, 6); this.lookAt = null; }, // somebody new!
  *leave2() { this.busy = true; yield* this.outOfBox(); if (this.mode === 'air') yield () => this.mode === 'ground'; this.cat.set('sit'); yield .3; yield* this.meow(.6); this.heart(); if (this.surf?.id) yield* this.down(); this.leaving = true; yield* this.walkTo(this.cat.x > this.geo.w / 2 ? this.geo.w + 110 : -110, 300, true); this.hidden = true; this.active = false; this.gone = true; for (;;) yield 9; },
  *goneNow() { this.active = false; this.gone = true; for (;;) yield 9; },
  *tagAlong(o, i = 0) { yield rnd(.1, .22) + i * .28; yield* this.goTo(o, 110, true); yield* this.sit(1); },
  // The other one is on the next screen already: goes after him.
  *rejoin() {
    const c = this.cat, g = this.geo, o = this.beyond(clamp(c.x, -1e5, 1e5), c.y - 20), at = (a, b) => Math.abs(a - b) < 3; this.hidden = true; this.leaving = true; this.busy = true; this.asleep = false; this.mode = 'ground'; this.surf = this.floor; yield rnd(.6, 1.3);
    const x = clamp(c.x, o ? Math.max(0, o.x) + 60 : 60, o ? Math.min(g.w, o.x + o.w) - 60 : g.w - 60);
    if (o && at(o.y, g.h)) { c.x = x; c.y = this.geo.h + 70; c.snap('leap'); this.hidden = false; this.launch(x + c.face * 24, this.geo.floor, this.floor); yield () => this.mode === 'ground'; }
    else if (o && at(o.y + o.h, 0)) { c.x = x; c.y = -10; this.surf = null; this.mode = 'air'; this.vx = 20; this.vy = 80; c.air = true; c.snap('fall'); this.hidden = false; yield () => this.mode === 'ground'; }
    else { const r = o ? o.x > 0 : c.x > g.w / 2; this.enter(r ? g.w + 90 : -90); this.hidden = false; const x2 = rnd(100, 260); yield* this.walkTo(this.slot(r ? g.w - x2 : x2, 1, r ? -1 : 1), 150, true); }
    yield* this.settle(); this.leaving = this.busy = false; yield* this.sit(1);
  },
};
