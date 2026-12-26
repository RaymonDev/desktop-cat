// Every cat has a character. It bends what he likes to do, and gives him one habit of his own.
// Also here: the bath, which they all take. Methods of World.
import { ACTS } from './cat.js';
import { play } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// w: how much more, or less, he feels like it. own: his habit, and how often. join: how easily the others talk him into things.
export const NATURES = {
  easy: { w: {} },
  rascal: { own: ['prank', 2.4], join: 1.2, tires: .7, walk: 1.1, w: { zoomies: 1.9, mug: 2.6, hunt: 1.7, iconSurf: 1.8, box: 1.4, ambush: 2, tag: 1.7, spar: 1.6, pester: 2.4, nap: .5, loaf: .5, cuddle: .5, groom: .7, visit: .7 } },
  sleepy: { own: ['doze', 2.6], join: .6, tires: 2.2, walk: .86, naps: 1.6, w: { nap: 2.4, loaf: 1.8, stretch: 1.6, lounge: 2, cuddle: 1.7, zoomies: .25, tag: .4, spar: .4, rally: .5, hunt: .45, climb: .7, travel: .5 } },
  cuddly: { own: ['rub', 2.8], join: 1.1, w: { visit: 2.2, cuddle: 2, lick: 2, nose: 1.8, watch: 1.6, patrol: 1.3, mug: .4, ambush: .4, zoomies: .7 } },
  shy: { own: ['peep', 2.6], join: .6, timid: true, w: { visit: .15, loaf: 1.4, box: 2.4, climb: 1.5, lounge: 1.5, hunt: .5, zoomies: .6, tag: .7, spar: .4, ambush: .5, nose: .6, watch: .7 } },
};

export const nature = {
  // ---- a proper bath ------------------------------------------------------------
  *groom() {
    const c = this.cat, parts = shuffle(['flank', 'chest', 'legup', 'tailwash']).slice(0, chance(.35) ? 1 : chance(.6) ? 2 : 3); this.lookAt = null; c.set('sit'); yield .5; if (chance(.7)) parts.unshift('paw'); else parts.push('paw');
    for (const p of parts) {
      if (!this.surf) return; if (p === 'paw') { for (let i = chance(.4) ? 2 : 1; i > 0; i--) { c.set('groom', {}, 10); yield .3; c.play('groom', 0, ACTS.groom); yield rnd(1.8, 3); c.play('wash', 0, ACTS.wash); yield rnd(1.4, 2.6); c.stop(); yield .2; } c.set('sit'); yield .4; continue; }
      if (p === 'flank' && chance(.4)) { c.face = -c.face; yield .4; } c.set(p, {}, 8.5); yield .55; for (let i = rnd(1, 3) | 0; i >= 0; i--) { c.play('bath', 0, ACTS[p]); yield rnd(1.7, 3); c.stop(); yield rnd(.15, .4); }
      if (p === 'legup' && chance(.45)) { c.set('legup', { eye: 1, tongue: .8, yaw: .02, pitch: 0, tilt: -.06, Hy: -53, Hx: 6 }, 13); this.lookAt = () => this.headPos(); yield rnd(1.4, 2.4); this.lookAt = null; c.set('legup', {}, 9); yield .3; c.play('bath', 0, ACTS.legup); yield rnd(1, 1.8); c.stop(); yield .2; } // caught in the act: stares at you, leg in the air
      c.set('sit'); yield rnd(.35, .7);
    }
    if (chance(.4)) { c.play('shake', .7, ACTS.shake); yield .8; } yield* this.sit(rnd(.6, 1.6));
  },
  // He is having a bath: I'll do your ears.
  *helpWash(a) { this.lookAt = () => a.headPos(); this.turnTo(a.cat.x); this.cat.set('sit', { tilt: .12 }); yield rnd(1, 2.2); if (this.able(a) && (yield* this.joinOn(a))) yield* this.lick(a); },

  // ---- rascal: somebody's tail is too good to leave alone -------------------------
  *prank(b = this.mate()) {
    if (!b) return yield* (this.mouseHere && this.mouse.still < 9 ? this.hunt() : this.zoomies()); const side = yield* this.comeTo(b, 150); if (!side) return;
    yield* this.play2(b, function* (s) {
      const c = this.cat, o = b.cat, k = c.scale, S = this.surf, low = { Hy: -31, hy: -23, my: -19, cy: -18, wide: 1 }; this.lookAt = () => b.headPos(); c.mood = 'alert'; s.cast(b.unaware(-side)); c.face = -side; c.set('crouch', low); yield .7; this.goal = { x: clamp(o.x + side * 74 * k, S.x1 + 20, S.x2 - 20), speed: 44 * this.pace }; const T = this.t + 4; yield () => !this.goal || this.t > T; this.goal = null; if (!this.surf || !b.surf) return;
      c.face = -side; c.set('bat', {}, 16); yield rnd(.35, .8); c.play('bat', .62, ACTS.bat); yield .27; play('tap', .5); const jump = s.now(b.startle(-side * .3, 40)); let to = c.x + side * rnd(260, 470); if (to < S.x1 + 40 || to > S.x2 - 40) to = c.x - side * rnd(320, 520); this.lookAt = null; for (const w of this.walkTo(to, 350)) yield w; if (!this.surf) return; c.face = Math.sign(o.x - c.x) || 1; c.set('sit'); if (!this.surf.id) this.sink.t = 86; yield jump;
      if (!b.surf || !this.surf) return; o.set('sit', { wide: 1, yaw: .2 }); for (const d of [1, -1, 1]) { b.lookAt = () => [o.x + d * 300, o.y - 40]; o.face = d; yield rnd(.45, .8); } b.emote('?'); this.sink.t = this.sink.t && 44; this.lookAt = () => b.headPos(); yield 1.3; this.sink.t = 0; c.squash.v = -3; this.emote('♪'); c.set('sit', { happy: 1 }); yield .5; b.turnTo(c.x); b.lookAt = () => this.headPos(); o.set('sit', { eye: .55, yaw: .4 }); yield 1.6; // it was you
    }); this.sink.t = 0; this.energy -= .05; if (!this.busy && this.able(b) && this.same(b) && chance(.4)) yield* this.tag(b);
  },

  // ---- sleepy: I'm not asleep. I'm not as... --------------------------------------
  *doze() {
    const c = this.cat; this.lookAt = null; c.set('sit'); yield rnd(.8, 1.6);
    for (let i = rnd(1, 4) | 0; i >= 0; i--) { c.set('sit', { eye: .45 }, 4); yield rnd(.8, 1.5); c.set('sit', { eye: 0, Hy: -57, Hx: 11, pitch: .3, tilt: rnd(.12, .26) }, 2.6); yield rnd(1.6, 2.8); if (!this.surf) return; if (!i) break; c.set('sit', { eye: 1, wide: 1, Hy: -68 }, 22); c.headY.v = -70; c.earTwitch[0] = .5; if (chance(.5)) this.emote(pick(['!', '…'])); yield rnd(.6, 1.1); }
    if (chance(.75)) { c.set('sleep', {}, 6); c.squash.v = 2; yield .6; yield* this.nap(rnd(30, 70), true); } else yield* this.stretch();
  },

  // ---- cuddly: rubs his cheeks on your cursor, and makes biscuits --------------------
  *rub() {
    const c = this.cat, m = this.mouse, k = c.scale, S = this.surf; if (!S) return; const here = this.mouseHere && !this.typing && m.still < 40 && m.x > S.x1 + 60 && m.x < S.x2 - 60 && c.y - m.y < 260 && c.y - m.y > -60;
    if (!here) { const b = this.mate(); if (b && chance(.7)) return yield* (chance(.5) ? this.nose(b) : this.lick(b)); return yield* this.biscuits(); }
    const x = m.x, d = Math.sign(x - c.x) || 1, far = () => Math.abs(m.x - x) > 130; this.lookAt = () => [m.x, m.y]; yield* this.walkTo(x - d * 46 * k, 84); this.ghostT = this.t + 9; let e = d;
    for (let i = 0; i < 3 && this.surf === S && !far(); i++) { c.face = e; c.mood = 'happy'; c.set('stand', { happy: 1, yaw: .5, Hx: 28, tilt: .16, ta: -1.62, tc: .3 }, 9); c.play('nuzzle', 1.2, ACTS.nuzzle); yield 1; this.heart(); this.goal = { x: clamp(x + e * 46 * k, S.x1 + 26 * k, S.x2 - 26 * k), speed: 38 * this.pace }; const T = this.t + 3; yield () => !this.goal || this.t > T; this.goal = null; e = -e; }
    this.ghostT = 0; if (!this.surf) return; this.lookAt = () => this.headPos(); yield* this.biscuits();
  },
  *biscuits(secs = rnd(3, 6)) { const c = this.cat; c.set('loaf', { happy: 1, tuck: 0, legs: .6, cy: -21, Hy: -45 }, 8); c.mood = 'happy'; yield .5; c.play('knead', 0, ACTS.biscuits); const end = this.t + secs; while (this.t < end) { yield 1.3; if (chance(.5)) this.heart(); } c.stop(); yield .3; },

  // ---- shy: only the ears, and then the eyes ------------------------------------------
  *peep() {
    const c = this.cat, m = this.mouse, g = this.geo; if (this.surf?.id) yield* this.down(); if (!this.surf) return; const k = c.scale, S = this.surf, x = clamp((m.x > g.w / 2 ? .25 : .75) * g.w + rnd(-.18, .18) * g.w, S.x1 + 60 * k, S.x2 - 60 * k); yield* this.walkTo(this.slot(x, 1), 125); if (!this.surf) return;
    const eye = () => [m.x, m.y], close = () => Math.hypot(m.x - c.x, m.y - c.y) < 170; c.set('sit', { yaw: .06, wide: 1 }); this.lookAt = eye; yield rnd(.7, 1.4); this.sink.t = 90; yield rnd(1.4, 2.4);
    for (let i = rnd(2, 5) | 0; i > 0; i--) { this.sink.t = 62; yield .7; c.earTwitch[Math.random() * 2 | 0] = .6; yield rnd(.4, 1); if (!close()) { this.sink.t = 42; const T = this.t + rnd(1.4, 3.6); yield () => close() || this.t > T; } this.sink.t = 90; yield rnd(.8, 2); }
    this.sink.t = 0; c.squash.v = -2; yield .5; if (close()) return yield* this.shyly(); yield* this.slowBlink((o, w = 9) => c.set('sit', o, w)); this.lookAt = null; // it was only you
  },
  // The cursor came rushing at him. Once you have stroked him for a while he no longer minds.
  *flinch() { const c = this.cat, m = this.mouse, d = Math.sign(c.x - m.x) || 1; yield* this.startle(d, 40); if (!this.surf) return; yield* this.walkTo(c.x + d * rnd(120, 220), 260); if (!this.surf) return; this.turnTo(m.x); this.lookAt = () => [m.x, m.y]; c.set('sit', { wide: 1 }); yield rnd(1.4, 2.4); c.set('sit'); yield 1; this.lookAt = null; },
};
