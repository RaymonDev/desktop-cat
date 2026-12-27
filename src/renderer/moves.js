// Springs, and the performances: layers for Cat.play, fn(p, t), that edit the finished pose.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

export class Spring {
  constructor(w = 12, z = .7, v = 0) { this.w = w; this.z = z; this.x = v; this.v = 0; this.t = v; }
  step(dt, target = this.t) { this.t = target; this.v += (this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v) * dt; this.x += this.v * dt; return this.x; }
}

// ---- performances (layers for Cat.play) -------------------------------------
const S = Math.sin;
export const ACTS = {
  groom: (p, t) => { const l = S(t * 7.2); p.fny += l * 3.4; p.fnx += l * 1.2; p.Hy += l * 1.5; p.tilt += l * .035; p.tongue = clamp(.5 + l * .8); },
  lick: (p, t) => { const l = S(t * 6.4); p.Hy += l * 3.2; p.Hx += l * 1.4; p.pitch += l * .06; p.tongue = clamp(.55 + l * .7); },
  wash: (p, t) => { const l = S(t * 5.4); p.fnx += 3 + l * 4; p.fny += -13 + l * 9; p.tilt += l * .07; p.tongue = 0; },
  // the bath: long strokes, always the same way, tongue out on the way up
  flank: (p, t) => { const l = S(t * 6); p.Hy -= l * 4; p.Hx += l * 1.6; p.tilt += l * .06; p.tongue = clamp(.5 + l * .9) * 1.3; },
  chest: (p, t) => { const l = S(t * 6.6); p.Hy -= l * 3.6; p.pitch -= l * .1; p.tongue = clamp(.5 + l * .9) * 1.3; },
  legup: (p, t) => { const l = S(t * 6); p.Hx -= l * 2.6; p.Hy -= l * 4.4; p.tilt -= l * .05; p.tongue = clamp(.5 + l * .9) * 1.3; p.bnx += S(t * 1.9) * 1.6; p.bny += S(t * 2.6) * 1.8; },
  tailwash: (p, t) => { const l = S(t * 6.3); p.Hx += l * 3.4; p.Hy -= l * 1.2; p.tilt += l * .05; p.tongue = clamp(.5 + l * .9) * 1.3; p.tw += S(t * 1.7) * .16; },
  biscuits: (p, t) => { const k = S(t * 6.2), a = Math.max(0, k), b = Math.max(0, -k); p.fnx += 6 + b * 1.5; p.fny -= a * 6.5; p.ffx += 7 + a * 1.5; p.ffy -= b * 6.5; p.cy += Math.abs(k) * -1.2; p.cx += k * .8; p.Hy += Math.abs(k) * -1 + 1; p.tilt += k * .05; }, // left, right, left, right
  rake: (p, t) => { const k = S(t * 13.6); p.fny += k * 9; p.ffy -= k * 9; p.fnx -= Math.max(0, k) * 3; p.ffx -= Math.max(0, -k) * 3; p.tilt += k * .05; p.cy += Math.abs(k) * 1.2; p.hx += k * .8; },
  snatch: (p, t) => { const k = S(Math.min(1, t / .3) * Math.PI); p.fnx += k * 3; p.fny -= k * 7; p.ffx -= k * 1; p.ffy += k * 5; p.Hx += k * 2; }, // paws clap together
  yawn: (p, t) => { const k = ease(t / .5) * (1 - ease((t - 1.35) / .5)); p.mouth = k; p.eye = 1 - ease(k * 1.6); p.pitch -= .32 * k; p.Hy -= 2.5 * k; p.cy -= 1.5 * k; p.tilt -= .07 * k; p.earL -= .4 * k; p.earR -= .4 * k; },
  meow: (p, t) => { const k = S(Math.PI * clamp(t / .55)); p.mouth = k * .62; p.pitch -= .16 * k; p.Hy -= 1.5 * k; },
  eat: (p, t) => { const n = Math.max(0, S(t * 9)); p.Hy += n * 2.6; p.pitch += n * .06; p.mouth = n * .28; p.earL -= n * .05; },
  bat: (p, t) => { const k = t < .22 ? -ease(t / .22) * .45 : lerp(-.45, 1, ease((t - .22) / .09)) * (1 - ease((t - .34) / .26)); p.fnx += k * 15; p.fny -= Math.max(0, -k) * 16; p.cx += k * 3; p.Hx += k * 3; },
  chatter: (p, t) => { const k = Math.max(0, S(t * 38)) * ease(t * 4); p.mouth = .12 + k * .22; p.pitch -= .1; p.Hy += k * .7; p.earL += .12; p.earR -= .12; }, // what cats do at birds they can't reach
  wiggle: (p, t) => { const k = S(t * 21) * Math.min(1, t * 3); p.hx += k * 1.5; p.hy += Math.abs(k) * -.8; p.tbx += k * 1.6; p.bnx += k * .5; p.bfx -= k * .5; p.Hy += Math.min(2, t * 4); },
  knead: (p, t) => { const k = S(t * 5); p.cy += k * .8; p.Hy += k * 1.1; p.tilt += S(t * 2.5) * .05; p.Hx += k * .8; },
  nuzzle: (p, t) => { p.tilt += S(t * 4.2) * .13; p.Hx += S(t * 4.2 + .6) * 3; p.Hy += Math.abs(S(t * 4.2)) * 1.4; },
  shake: (p, t) => { const k = S(t * 42) * (1 - ease((t - .35) / .3)); p.tilt += k * .2; p.Hx += k * 1.8; p.earL += k * .4; p.earR -= k * .4; },
  dangle: (p, t) => { p.bnx += S(t * 6) * 2.4; p.bfx += S(t * 6 + 2) * 2.4; p.bny += S(t * 7.4) * 1.4; p.fny += S(t * 5) * 1.2; },
  kick: (p, t) => { const a = S(t * 21), b = S(t * 21 + 2.2); p.bnx += a * 5; p.bny += a * 5; p.bfx += b * 5; p.bfy += b * 5; p.Hx += S(t * 10) * 1.2; p.tilt += S(t * 7) * .05; }, // bunny kicks
  paws: (p, t) => { const k = S(t * 15); p.fny += k * 10; p.ffy -= k * 10; p.fnx += Math.max(0, -k) * 9; p.ffx += Math.max(0, k) * 9; p.tilt += k * .04; },
  sniff: (p, t) => { const k = ease(t * 3), n = Math.max(0, S(t * 20)); p.pitch -= .2 * k; p.Hy -= (1.5 + n * 1.1) * k; p.Hx += (2 + S(t * 2.2) * 2) * k; p.earL -= .06 * n; p.earR += .06 * n; },
  squirm: (p, t) => { p.fnx += S(t * 3.2) * 3; p.ffx += S(t * 3.2 + 1.6) * 3; p.bnx += S(t * 2.7) * 2.6; p.bfx += S(t * 2.7 + 2) * 2.6; p.Hx += S(t * 1.6) * 1.6; p.tilt += S(t * 1.6) * .06; },
};
