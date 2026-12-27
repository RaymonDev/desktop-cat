// The animator. Poses are only *targets*: every number of the drawing is a damped
// spring, and gait, breathing, tail, ears and squash are layered on top of it.
import { drawCat, POSES, STAND, COATS } from './cat-art.js';
import { Spring, ease } from './moves.js';
export * from './moves.js';

const KEYS = Object.keys(STAND), TAU = Math.PI * 2;
const RIGID = new Set(['tfront', 'paws', 'flip', 'tum', 'haunch', 'hindpaw', 'tuck', 'tk', 'legs', 'spread', 'happy', 'eye', 'tongue', 'mouth', 'blush']);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const frac = (v) => v - Math.floor(v);

export class Cat {
  constructor() {
    this.x = 0; this.y = 0; this.scale = 1.05; this.coat = 'ginger'; this.wear = null;
    this.cur = { ...POSES.sit }; this.vel = Object.fromEntries(KEYS.map((k) => [k, 0]));
    this.pose = 'sit'; this.over = {}; this.stiff = 11; this.act = null; this.time = 0;
    this.speed = 0; this.phase = 0; this.gait = 0; this.trot = 0; this.run = 0;
    this.face = 1; this.theta = 0; // 0 = right, PI = left
    this.look = { x: 0, y: 0, tx: 0, ty: 0 }; this.blinkT = 2; this.blink = 0; this.blinkA = -1;
    this.tail = new Float32Array(9); this.tailV = new Float32Array(9); this.mood = 'calm';
    this.squash = new Spring(19, .38); this.rot = new Spring(13, .8); this.swing = new Spring(8.5, .22);
    this.headX = new Spring(15, .5); this.headY = new Spring(17, .5); this.ears = new Spring(20, .34); this.earTwitch = [0, 0]; this.lastV = 0;
    this.purr = 0; this.bliss = 0; this.blissT = 0; this.breath = 0; this.held = false; this.inBox = null; this.f = {}; this.final = { ...this.cur };
  }
  set(pose, over = {}, stiff = 11) { this.pose = pose; this.over = over; this.stiff = stiff; }
  // A one-shot or looping layer: fn(p, t, dt) edits the finished pose. Fades in and out.
  play(name, dur, fn) { this.act = { name, dur, fn, t: 0, w: 0, out: false }; return this.act; }
  stop() { if (this.act) this.act.out = true; }
  get turning() { return Math.abs(this.theta - (this.face > 0 ? 0 : Math.PI)) > .05; }
  snap(pose) { this.set(pose); Object.assign(this.cur, POSES[pose]); for (const k of KEYS) this.vel[k] = 0; }

  step(dt) { // sub-stepped, so it behaves the same at 30, 60 or 144 Hz
    const n = Math.max(1, Math.ceil(dt / (1 / 240))); for (let i = 0; i < n; i++) this.#sub(dt / n);
  }
  #sub(dt) {
    this.time += dt; const T = POSES[this.pose], O = this.over, w = this.stiff;
    for (const k of KEYS) { const t = k in O ? O[k] : T[k], z = RIGID.has(k) ? 1 : .8; this.vel[k] += (w * w * (t - this.cur[k]) - 2 * z * w * this.vel[k]) * dt; this.cur[k] += this.vel[k] * dt; }

    // turning: constant-ish angular sweep, eased by a spring that cannot overshoot
    const goal = this.face > 0 ? 0 : Math.PI; this.thetaV = (this.thetaV || 0) + (170 * (goal - this.theta) - 26 * (this.thetaV || 0)) * dt; this.theta = clamp(this.theta + this.thetaV * dt, 0, Math.PI);

    // gait: a walk, a trot when in a hurry (legs in diagonal pairs, back level), and a gallop only when really running
    const v = Math.abs(this.speed), s = this.scale; const moving = v > 4 ? 1 : 0;
    this.gait += (moving - this.gait) * (1 - Math.exp(-dt * 10)); this.trot += ((v > 96 ? 1 : 0) - this.trot) * (1 - Math.exp(-dt * 7)); this.run += ((v > 190 ? 1 : 0) - this.run) * (1 - Math.exp(-dt * 9));
    this.duty = lerp(lerp(.62, .5, this.trot), .4, this.run); this.stride = lerp(lerp(clamp(6 + v * .055, 6, 10.5), clamp(8.5 + v * .042, 11, 16), this.trot), 17, this.run);
    this.phase += dt * v * this.duty / (2 * this.stride * s);

    // follow-through
    const acc = clamp((v - this.lastV) / dt, -2600, 2600); this.lastV = v; this.headX.step(dt, clamp(-acc * .0035, -5, 5)); this.headY.step(dt, 0); this.squash.step(dt, 0);
    this.ears.step(dt, clamp(this.headY.v * .004 - acc * .00012, -.4, .4));
    this.look.x += (this.look.tx - this.look.x) * (1 - Math.exp(-dt * 9)); this.look.y += (this.look.ty - this.look.y) * (1 - Math.exp(-dt * 9));

    // tail: the root is driven, every joint chases the one before it
    const M = { calm: [1.3, .2], happy: [3.4, .36], alert: [7.5, .13], asleep: [.55, .035], angry: [6, .42] }[this.mood] || [1.3, .2];
    this.tailPh = (this.tailPh || 0) + dt * M[0]; this.tailA = (this.tailA ?? M[1]) + (M[1] - (this.tailA ?? M[1])) * (1 - Math.exp(-dt * 3));
    const drive = Math.sin(this.tailPh) * this.tailA + Math.sin(this.tailPh * .37 + 1) * this.tailA * .5 + clamp(acc * .00016, -.4, .4) + Math.sin(TAU * this.phase * (this.run > .5 ? 1 : 1)) * .1 * this.gait;
    for (let i = 0; i < 9; i++) { const tgt = i ? this.tail[i - 1] * 1.13 : drive * .35; this.tailV[i] += ((tgt - this.tail[i]) * 420 - this.tailV[i] * 26) * dt; this.tail[i] += this.tailV[i] * dt; }

    this.bliss += (this.blissT - this.bliss) * (1 - Math.exp(-dt * 8)); this.purr = this.bliss;
    // blinking, sometimes twice
    this.blinkT -= dt; if (this.blinkT < 0 && this.blinkA < 0) { this.blinkA = 0; this.blinkT = Math.random() < .18 ? .22 : 2 + Math.random() * 4.5; }
    if (this.blinkA >= 0) { this.blinkA += dt / .17; this.blink = Math.sin(Math.PI * clamp(this.blinkA)); if (this.blinkA >= 1) { this.blinkA = -1; this.blink = 0; } }
    for (const i of [0, 1]) this.earTwitch[i] *= Math.exp(-dt * 9); if (Math.random() < dt * .16) this.earTwitch[Math.random() * 2 | 0] = .55;
    this.breath += dt * (this.mood === 'asleep' ? 1.35 : 2.1);
    if (this.act) { const a = this.act; a.t += dt; if (a.dur && a.t > a.dur - .18) a.out = true; a.w = clamp(a.w + (a.out ? -dt : dt) / .18); if (a.out && a.w <= 0) this.act = null; }
  }

  // Layers everything into the numbers that get drawn.
  compose() {
    const p = { ...this.cur }, g = this.gait, r = this.run, q = this.trot * (1 - r), S = this.stride, D = this.duty;
    if (g > .002) {
      const offs = [[0, 0, 0, 'bn'], [.25, .5, .52, 'fn'], [.5, .5, .1, 'bf'], [.75, 1, .62, 'ff']];
      for (const [wo, to, ro, leg] of offs) {
        const ph = frac(this.phase - lerp(lerp(wo, to, this.trot), ro, r)); let x, y = 0;
        if (ph < D) x = lerp(S, -S, ph / D);
        else { const u = (ph - D) / (1 - D), m = -2 * S * (1 - D) / D, u2 = u * u, u3 = u2 * u; x = (2 * u3 - 3 * u2 + 1) * -S + (u3 - 2 * u2 + u) * m + (-2 * u3 + 3 * u2) * S + (u3 - u2) * m; y = -Math.sin(Math.PI * u) * lerp(lerp(5.6, 7.4, q), 9, r); }
        p[leg + 'x'] += x * g; p[leg + 'y'] += y * g;
      }
      const a = TAU * this.phase, bob = (-Math.abs(Math.sin(a)) * 1.5 * (1 - q) + (Math.cos(a * 2 - .5) - 1) * 1.15 * q) * (1 - r), e = Math.sin(a + .6), hop = (-3.2 - 3.4 * Math.sin(a * 1 - .7)) * r;
      p.hy += (bob + hop - e * 1.6 * r) * g; p.my += (bob * .9 + hop * 1.1) * g; p.cy += (bob + hop + e * 1.6 * r) * g;
      p.hx -= 4 * e * r * g; p.cx += 4.5 * e * r * g; p.tbx -= 4 * e * r * g; p.tby += (bob + hop - e * 1.6 * r) * g; p.hy += Math.sin(a * 2) * .5 * g * (1 - r); 
      p.Hx += (Math.sin(a * 2 - .9) * (.9 - .5 * q) * (1 - r) + 4.5 * e * r) * g; p.Hy += ((-Math.abs(Math.sin(a - .45)) * 1.7 * (1 - q) + (Math.cos(a * 2 - 1.3) - 1) * .8 * q) * (1 - r) + hop * .8 + 2 * r) * g; p.tilt += Math.sin(a * 2 - 1.2) * .016 * (1 - q * .5) * g; p.ta += .55 * r * g * -1;
    }
    p.Hx += this.headX.x; p.Hy += this.headY.x; p.earL += this.ears.x - this.earTwitch[0]; p.earR += this.ears.x - this.earTwitch[1];
    if (this.act) { const a = this.act, q = { ...p }; a.fn(q, a.t); const k = ease(a.w); for (const n of KEYS) p[n] = lerp(p[n], q[n], k); }
    if (this.bliss > .01) { const k = this.bliss, w = this.mood === 'asleep' ? .3 : 1; p.happy = lerp(p.happy, 1, k); p.tilt += Math.sin(this.time * 4) * .1 * k * w; p.Hx += Math.sin(this.time * 4 + .6) * 2.4 * k * w; p.Hy += (Math.abs(Math.sin(this.time * 4)) * 1.6 - 1) * k * w; p.blush += .7 * k; }
    const br = Math.sin(this.breath), deep = this.mood === 'asleep' ? 1.7 : 1;
    const c = Math.cos(this.theta), dir = c < 0 ? -1 : 1;
    this.f = { breathe: br * deep, blink: this.blink * (this.cur.eye > .5 ? 1 : 0), lookX: this.look.x * dir, lookY: this.look.y, tail: this.tail, turn: Math.abs(c), floor: this.held || this.inBox || this.air || this.tailFree ? null : 0 };
    this.final = p; this.dir = dir; return p;
  }

  // g is already scaled to DIPs and translated so that (0,0) is where the cat stands.
  draw(g, wear, under, over) {
    const p = this.compose(), s = this.scale; if (wear) Object.assign(this.f, wear);
    g.save(); g.scale(s, s); if (this.purr > .01) g.translate(Math.sin(this.time * 150) * .28 * this.purr, 0);
    if (this.held) { g.translate(0, -62); g.rotate(this.swing.x); g.translate(0, 62); }
    if (Math.abs(this.rot.x) > .001) { g.translate(0, -34); g.rotate(this.rot.x); g.translate(0, 34); }
    const q = clamp(this.squash.x, -.3, .32); g.scale(1 + q * .8, 1 - q);
    if (under) under(g); g.scale(this.dir, 1); this.f.mirror = this.dir < 0; drawCat(g, p, COATS[this.coat] || this.coat, this.f); g.scale(this.dir, 1); if (over) over(g);
    g.restore();
  }
  // Is a point (DIPs, relative to the feet) on the cat?  Returns 'head', 'body' or null.
  hit(x, y) {
    const p = this.final, s = this.scale; x = x / s * this.dir; y /= s; if (this.held) return 'body';
    if (((x - p.Hx) / 32) ** 2 + ((y - p.Hy) / 30) ** 2 < 1) return 'head';
    for (const [a, b, r] of [[p.hx, p.hy, p.hr], [p.mx, p.my, p.mr], [p.cx, p.cy, p.cr]]) if (Math.hypot(x - a, y - b) < r + 3) return 'body';
    return null;
  }
}
