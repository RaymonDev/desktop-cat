// Things to do together: the feather wand, treats from the jar, hide-and-seek.
// These are methods of World; they live here to keep the everyday cat readable.
import { ACTS } from './cat.js';
import * as A from './props-art.js';
import { play } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], chance = (p) => Math.random() < p;
const H = 1 / 240; // the string is solved in small fixed steps, so it swings the same on any screen
// upright on the hind legs, paws up: begging, or reaching for feathers
const REACH = { wide: 1, pitch: -.28, yaw: .24, tilt: 0, spread: 3 };

export const games = {
  *ready() { if (this.asleep) yield* this.wake(); yield* this.stepOut(); if (this.mode === 'air') yield () => this.mode === 'ground'; const m = this.mouse, far = this.beyond(m.x, m.y); if (far) yield* this.goTo(far, 200); },
  endGames() {
    this.letGo(); this.leaveSpot(); for (const o of this.props) if (o.kind === 'wand') { if (o.holder === this) o.grip = null; if (o.owner === this) this.remove(o); } if (this.scene) { this.scene.over = true; this.scene = null; } this.seek = null; this.sink.t = 0; this.rim = null; this.el.style.zIndex = ''; },
  grab(o) { o.holder = this; o.strain = 0; o.grip = () => this.pawPos(); },
  pawPos() { const c = this.cat, p = c.final, d = c.dir || 1; return [c.x + p.fnx * c.scale * d, c.y + p.fny * c.scale]; },
  // Keeps moving towards x for a moment; false when there is nowhere left to go.
  *near(x, fast) {
    const c = this.cat, k = c.scale, S = this.surf; if (!S) return false; const to = clamp(x, S.x1 + 26 * k, S.x2 - 26 * k), d = Math.abs(to - c.x); if (d < 10) { this.goal = null; return false; }
    c.set('stand', fast ? { yaw: .5, ta: -2.7, wide: 1 } : { wide: 1 }, 13); this.goal = { x: to, speed: (fast ? 300 : 120) * this.pace }; const T = this.t + .2; yield () => !this.goal || this.t > T; return true;
  },

  // ---- feather wand: feathers on a string that hangs from your cursor --------
  *wand() {
    yield* this.ready(); const c = this.cat, m = this.mouse, k = c.scale, L = 90 + 110 * k, N = 11, R = L + 34, h = R * 2 / k;
    const shared = this.prop('wand'), o = shared || this.drop('wand', m.x, m.y, h, h, h / 2, h / 2, () => {}, 8, { rope: Array.from({ length: N }, (_, i) => ({ x: m.x, y: m.y + i * 2, px: m.x, py: m.y + i * 2 })), seg: L / (N - 1), acc: 0, strain: 0, lure: { x: m.x, y: m.y, vx: 0, vy: 0 } }), lure = o.lure, on = () => this.props.has(o) && !o.dying;
    if (!shared) { play('pop'); this.join('wand'); } this.emote('!'); c.mood = 'alert'; const end = this.t + 90; let caught = 0;
    while (on() && this.t < end && m.still < 10) {
      if (!this.surf) { yield () => this.mode === 'ground'; continue; } const out = this.beyond(m.x, m.y); if (out) { yield* this.goTo(out, 200); continue; } this.lookAt = () => [lure.x, lure.y]; c.mood = 'alert'; if (o.grip) { this.goal = null; c.set('crouch', { wide: 1 }); yield .3; continue; } // the other one has it
      const dx = lure.x - c.x, far = Math.abs(dx), up = c.y - lure.y, side = Math.sign(dx) || 1; let got = false;
      if (far > 100 * k + 24 && (yield* this.near(lure.x - side * (50 + 22 * this.all.indexOf(this)) * k, far > 230))) continue; this.goal = null; if (far > 12) c.face = side;
      if (up < -30 && this.surf.id) { yield* this.down(); continue; }
      if (far > 200 * k + 60) { c.set('sit', { wide: 1 }); yield .3; continue; } // off the edge of his window: waits for it
      if (up < 46 * k) { if (Math.hypot(lure.vx, lure.vy) < 240 && chance(.65)) { c.set('crouch', { wide: 1 }); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.3, .8); c.stop(); if (this.surf && on()) got = yield* this.pounce(lure, { r: 24, grab: o }); } else got = yield* this.reach(o, false); }
      else if (up < 112 * k) got = yield* this.reach(o, true);
      else if (up < 340) { c.set('crouch', { pitch: -.32, wide: 1 }, 14); c.play('wiggle', 0, ACTS.wiggle); yield rnd(.25, .7); c.stop(); if (this.surf && on()) got = yield* this.pounce(lure, { r: 24, grab: o }); }
      else { c.set('sit', { wide: 1, pitch: -.2 }); if (chance(.35)) { c.play('chatter', 1.1, ACTS.chatter); yield 1; } yield .4; }
      if (got && on()) { caught++; yield* this.keepHold(o); } yield rnd(.04, .25);
    }
    if (!shared) this.remove(o); this.lookAt = null; this.energy -= .15; c.stop(); c.mood = 'happy'; c.set('sit', { happy: 1 }); for (let i = 0; i < Math.min(4, caught); i++) { this.heart(); yield .22; } yield 1.2; yield* this.sit(rnd(1, 2));
  },
  // Quick paws: low swats on all fours, or up on the hind legs.
  *reach(o, tall) {
    const c = this.cat, k = c.scale, l = o.lure; let hit = false;
    if (tall) { c.set('upright', { ...REACH, Hx: -5, tilt: -.16, pitch: -.4, yaw: .4, fnx: 34, fny: -76, ffx: 29, ffy: -84 }, 14); yield .2; c.play('paws', 0, ACTS.paws); } else { c.set('bat', {}, 17); yield .14; c.play('bat', .62, ACTS.bat); yield .12; }
    const T = this.t + (tall ? rnd(.7, 1.3) : .4); yield () => { const [x, y] = this.pawPos(); if (Math.hypot(x - l.x, y - l.y) < 24 * k + 6) hit = true; return hit || this.t > T || !this.surf; }; c.stop();
    if (!hit || o.grip) return false; play('tap', .5); if (chance(.45)) { this.grab(o); return true; } const n = o.rope.at(-1); n.px -= c.face * rnd(260, 520) * H; n.py += rnd(80, 260) * H; yield .12; return false; // batted away
  },
  // Got it! Holds on, or rolls over and gives it the bunny kicks. Pull and he lets go.
  *keepHold(o) {
    const c = this.cat; if (!o.grip) this.grab(o); else if (o.holder !== this) return; o.strain = 0; this.lookAt = null; if (this.mode === 'air') yield () => this.mode === 'ground'; if (!this.surf) return;
    if (chance(.6)) { c.set('belly', { happy: 0, eye: 1, wide: .5 }, 8); yield .3; c.play('kick', 0, ACTS.kick); } else { c.set('crouch', { pitch: .3, Hy: -30, wide: .4 }); c.play('wiggle', 0, ACTS.wiggle); }
    const T = this.t + rnd(1.8, 3.4); yield () => this.t > T || o.strain > .4 || o.dying; c.stop(); if (o.strain > .4) { this.emote('!'); c.squash.v = -2; } else this.heart(); o.grip = null; c.set('crouch', { wide: 1 }, 9); yield .35;
  },
  stepWand(o, dt) {
    const m = this.mouse, R = o.rope, n = R.length - 1, w = o.holder || this, c = w.cat; o.x = m.x; o.y = m.y; o.acc = Math.min(.05, o.acc + dt);
    while (o.acc >= H) {
      o.acc -= H; const g = o.grip?.(); for (let i = 1; i <= n; i++) { const p = R[i], vx = (p.x - p.px) * .9965, vy = (p.y - p.py) * .9965; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + 1500 * H * H; }
      for (let j = 0; j < 14; j++) { R[0].x = m.x; R[0].y = m.y; if (g) { R[n].x = g[0]; R[n].y = g[1]; } for (let i = 0; i < n; i++) { const a = R[i], b = R[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, e = (d - o.seg) / d, wa = i ? .5 : 0, wb = i ? .5 : 1; if (d < o.seg) continue; a.x += dx * e * wa; a.y += dy * e * wa; b.x -= dx * e * wb; b.y -= dy * e * wb; } }
      const F = this.geo.floor - 4; for (let i = 1; i <= n; i++) if (R[i].y > F) { R[i].y = F; R[i].px += (R[i].x - R[i].px) * .2; }
    }
    const e = R[n], b = R[n - 1], l = o.lure; l.vx += ((e.x - e.px) / H - l.vx) * .3; l.vy += ((e.y - e.py) / H - l.vy) * .3; l.x = e.x; l.y = e.y;
    if (o.grip) { const [x, y] = o.grip(), pull = Math.hypot(m.x - x, m.y - y) - o.seg * n; o.strain = pull > 6 ? o.strain + dt : Math.max(0, o.strain - dt); if (pull > 0 && w.surf && !w.goal) c.x = clamp(c.x + Math.sign(m.x - x) * Math.min(150, pull * 5) * dt, w.surf.x1 + 14, w.surf.x2 - 14); }
    o.ang = Math.atan2(e.y - b.y, e.x - b.x) - Math.PI / 2; const k = c.scale; o.paint((q) => A.wand(q, R.map((p) => [(p.x - o.x) / k, (p.y - o.y) / k]), o.ang, clamp(Math.hypot(l.vx, l.vy) / 900)));
  },

  // ---- treats: take one out of the jar and throw it, or let him beg for it ----
  *snacks() {
    yield* this.ready(); const c = this.cat, m = this.mouse, k = c.scale; if (this.surf?.id && !this.pressed) yield* this.down(); let jar = this.prop('jar');
    if (!jar) { this.join('snacks'); const x = clamp(c.x + (c.x < this.geo.w / 2 ? 1 : -1) * 130, 60, this.geo.w - 60); jar = this.drop('jar', x, -60, 50, 62, 25, 58, (g) => A.jar(g, jar?.left ?? 6), 6, { heavy: true, vy: 300, left: 6, spring: { x: 0, v: 0, step(dt, t) { this.v += (17 * 17 * (t - this.x) - 2 * .35 * 17 * this.v) * dt; return this.x += this.v * dt; } } }); jar.left = 6; this.emote('!'); }
    jar.used = this.t; jar.leave = 0; let ate = 0, beg = this.t + 3; const fishes = () => [...this.props].filter((p) => p.kind === 'fish' && !p.dying && !(p.mouth && p.mouth !== this)), here = () => this.props.has(jar) && !jar.dying && jar.left > 0 && this.t - jar.used < 45;
    while (here() || fishes().length) {
      if (!this.surf) { yield () => this.mode === 'ground'; continue; } const S = this.surf, f = fishes().sort((a, b) => !!b.held - !!a.held || Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0]; c.mood = 'alert';
      if (!f) { // no treat in sight: he knows exactly where they come from
        this.lookAt = null; if (Math.abs(jar.x - c.x) > 74 * k + 14 && !S.id) { if (yield* this.near(jar.x + Math.sign(c.x - jar.x) * 56 * k, false)) continue; } c.face = Math.sign(jar.x - c.x) || 1; c.set('sit', { wide: .5 });
        if (this.t > beg) { beg = this.t + rnd(5, 9); if (chance(.55)) { this.lookAt = () => [jar.x, jar.y - 20]; yield .4; c.set('bat', {}, 14); yield .2; c.play('bat', .62, ACTS.bat); yield .28; jar.spring.v = 3; play('tap', .7); yield .3; c.set('sit', { wide: .5 }); } else { this.lookAt = () => this.headPos(); yield .3; yield* this.meow(.6); } } yield .3; continue;
      }
      this.lookAt = () => [f.x, f.y]; const d = f.x - c.x, up = c.y - f.y, side = Math.sign(d) || 1, [hx, hy] = this.headPos(); let got = false;
      if (f.held) { // in your hand
        if (Math.hypot(f.x - hx, f.y - hy) < 30 * k + 8 && Math.hypot(m.vx, m.vy) < 700) { ate++; yield* this.munch(f); continue; }
        if (Math.abs(d) > 30 * k && (yield* this.near(f.x - side * 8 * k, Math.abs(d) > 240))) continue; this.goal = null; if (Math.abs(d) > 8) c.face = side;
        if (up > 62 * k && up < 190 * k) { c.set('upright', { ...REACH, Hx: 0, tilt: -.12, pitch: -.38, fnx: 25, fny: -48, ffx: 19, ffy: -52, spread: 1 }, 10); c.tailFree = false; yield .2; } else { c.set('sit', { wide: 1, pitch: clamp(.1 - up / 900, -.3, .1) }); yield .2; } continue;
      }
      if (f.free && (Math.abs(f.vy) > 60 || up > 40 * k)) { // in the air: run to where it will come down, and jump for it
        const land = clamp(f.x + f.vx * .35, 20, this.geo.w - 20); if (up > 50 * k && up < 250 && Math.abs(land - c.x) < 100 && f.vy > -160) { c.face = side; got = yield* this.pounce(f, { r: 26, quick: true, grab: f }); if (!got) continue; } else { if (!(yield* this.near(land, Math.abs(land - c.x) > 90))) yield .05; continue; }
      }
      if (!got) { const T = this.surfaces.find((q) => Math.abs(q.y - f.y - f.r) < 8 && f.x > q.x1 && f.x < q.x2); if (T && T.id !== S.id) { if (T.id) yield* this.jumpTo(T, f.x); else yield* this.down(); continue; } if (Math.abs(d) > 46 * k && (yield* this.near(f.x - side * 32 * k, Math.abs(d) > 200))) continue; c.face = side; }
      if (f.dying || !this.props.has(f) || (f.mouth && f.mouth !== this)) continue; ate++; yield* this.munch(f); // unless the other one was quicker
    }
    this.lookAt = null; c.mood = 'happy'; if (this.props.has(jar)) jar.leave = this.t + 3; this.energy = Math.min(1, this.energy + .05 * ate);
    if (ate > 4) { c.set('belly', { happy: 1 }, 6); yield .8; c.play('squirm', 0, ACTS.squirm); for (let i = 0; i < 4; i++) { this.heart(); yield .8; } c.stop(); yield .3; } if (ate) yield* this.groom(); else yield* this.sit(1); // so full
  },
  *munch(f) {
    const c = this.cat, low = f.y > c.y - 30 * c.scale; for (const w of this.all) if (w.pressed === f) { w.pressed = null; w.desk.send('carry', false); } f.held = f.free = false; f.mouth = this; this.goal = null; this.lookAt = null; if (this.mode === 'air') yield () => this.mode === 'ground'; if (!this.surf) return this.remove(f, true);
    c.set(low ? 'eat' : 'sit', low ? {} : { happy: 1 }, 11); yield .25; c.play('eat', 0, ACTS.eat); for (let i = 0; i < 5; i++) { yield .19; play('crunch'); if (i === 1) { this.remove(f, true); this.crumb(...this.headPos()); } } c.stop(); c.set('sit', { happy: 1 }); this.heart(); yield .45;
  },

  // ---- hide-and-seek: only the ears stick out ---------------------------------
  *hide() {
    yield* this.ready(); const c = this.cat, m = this.mouse, k = c.scale, me = this.seek = { found: false, n: 0 }; this.busy = true; this.lookAt = () => this.headPos(); c.set('sit', { wide: .7, yaw: .04 }); yield .5; this.emote('!'); c.play('wiggle', .7, ACTS.wiggle); yield .9; this.sink.t = 125; yield .8;
    for (let i = 0; i < 3; i++) {
      yield rnd(.7, 1.6); const S = this.spot(); this.surf = S; c.x = S.at; c.y = S.y; this.desk.send('track', S.id); c.face = pick([-1, 1]); c.theta = c.face > 0 ? 0 : Math.PI; c.snap('sit'); c.set('sit', { yaw: .06, wide: 1 }); me.found = false; const t0 = this.t, wait = (s) => { const T = this.t + s; return () => me.found || this.t > T; }; let hint = this.t + 16; this.lookAt = () => [m.x, m.y]; this.sink.t = 80; yield wait(1.2);
      while (!me.found && this.t - t0 < 75) {
        if (Math.hypot(m.x - c.x, m.y - c.y) < 120) { this.sink.t = 88; if (chance(.3)) c.earTwitch[Math.random() * 2 | 0] = .5; yield wait(.3); continue; } // you are close: he shrinks
        this.sink.t = 48; yield wait(rnd(.8, 1.7)); if (me.found) break; this.sink.t = 80; yield wait(rnd(1, 2.6)); if (this.t > hint) { hint = this.t + 11; yield* this.meow(.35); } // a peek, and a hint if it takes long
      }
      this.sink.t = 0; c.squash.v = -4.5; c.mood = 'happy'; this.lookAt = () => this.headPos(); if (me.found) { me.n++; this.emote('!'); play('pop'); } yield .35; yield* this.meow(.7); if (me.found) this.heart(); c.set('sit', { happy: 1 }); yield .7;
      if (!me.found) break; if (i < 2) { c.set('sit', { yaw: .04, wide: .6 }); yield .3; this.sink.t = 125; yield .7; }
    }
    this.seek = null; this.lookAt = null; if (me.n === 3) { this.confetti(c.x, c.y - 40 * k, 26); play('chime'); } this.busy = false; yield* this.nuzzled();
  },
  // Somewhere away from your cursor and from the last place.
  spot() {
    const m = this.mouse, all = []; for (const s of this.surfaces) for (let i = 0; i < 4; i++) if (s.x2 - s.x1 > 170 * this.cat.scale) all.push({ ...s, at: rnd(s.x1 + 60 * this.cat.scale, s.x2 - 60 * this.cat.scale) });
    const good = all.filter((s) => Math.hypot(s.at - m.x, s.y - m.y) > 260 && Math.hypot(s.at - this.cat.x, s.y - this.cat.y) > 220); return pick(good.length ? good : all);
  },
  *nuzzled() { const c = this.cat; c.mood = 'happy'; c.set('sit', { happy: 1, yaw: .1 }); yield .25; c.play('nuzzle', 1.7, ACTS.nuzzle); for (let i = 0; i < 3; i++) { this.heart(); yield .5; } yield* this.sit(1.2); },
};
