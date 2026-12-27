//! The animator: the busy half of src/renderer/cat.js. Poses are only targets: every number of the
//! drawing is a damped spring, and gait, breathing, tail, ears and squash are layered on top.
//! The state is one Float64Array that JavaScript and Rust both look at (native/js/cat.js).
#![allow(non_snake_case)]
use crate::art::{clamp, lerp};
use crate::pose::{Pose, KEYS, N};
use std::cell::Cell;
use std::f64::consts::{PI, TAU};

macro_rules! fields { ($($k:ident)*) => {
    #[allow(non_camel_case_types, clippy::upper_case_acronyms, dead_code)] #[repr(usize)] #[derive(Clone, Copy)] pub enum F { $($k),*, LEN }
    pub const FIELDS: &[&str] = &[$(stringify!($k)),*];
} }
// tail and tailV are nine numbers each: tail..tail8, tailV..tailV8
fields!(pose stiff time speed phase gait trot run duty stride face theta thetaV scale lookX lookY lookTX lookTY blinkT blink blinkA tail tail1 tail2 tail3 tail4 tail5 tail6 tail7 tail8 tailV tailV1 tailV2 tailV3 tailV4 tailV5 tailV6 tailV7 tailV8
    tailPh tailA mood squashX squashV headXX headXV headYX headYV earsX earsV twitchL twitchR lastV bliss blissT breath held loose dir actOn actT actW actDur actOut rot swing sink rim lid atX atY blinkOpen breathe turn);
pub const SIZE: usize = N * 5 + F::LEN as usize; // cur, vel, over, final, scratch, fields

pub struct S<'a>(pub &'a mut [f64]);
impl S<'_> {
    pub fn g(&self, f: F) -> f64 { self.0[N * 5 + f as usize] }
    pub fn s(&mut self, f: F, v: f64) { self.0[N * 5 + f as usize] = v; }
    fn at(&mut self, f: F) -> &mut f64 { &mut self.0[N * 5 + f as usize] }
    fn chase(&mut self, f: F, to: f64, rate: f64, dt: f64) { let v = self.g(f); self.s(f, v + (to - v) * (1. - (-dt * rate).exp())); }
    fn spring(&mut self, xi: F, vi: F, w: f64, z: f64, to: f64, dt: f64) { let (p, q) = (self.g(xi), self.g(vi)); let q = q + (w * w * (to - p) - 2. * z * w * q) * dt; self.s(vi, q); self.s(xi, p + q * dt); }
}
thread_local!(static SEED: Cell<u64> = const { Cell::new(0x9E37_79B9_7F4A_7C15) });
pub fn seed(v: u64) { SEED.set(v | 1); }
pub fn random() -> f64 { SEED.with(|s| { let mut x = s.get(); x ^= x << 13; x ^= x >> 7; x ^= x << 17; s.set(x); (x >> 11) as f64 / (1u64 << 53) as f64 }) }
fn ease(t: f64) -> f64 { let t = clamp(t, 0., 1.); t * t * (3. - 2. * t) }
/// Numbers that must not overshoot.
fn rigid() -> [f64; N] { let mut o = [0.8; N]; for (i, k) in KEYS.iter().enumerate() { if ["tfront", "paws", "flip", "tum", "haunch", "hindpaw", "tuck", "tk", "legs", "spread", "happy", "eye", "tongue", "mouth", "blush"].contains(k) { o[i] = 1.; } } o }
thread_local!(static Z: [f64; N] = rigid());

pub fn step(s: &mut S, poses: &[[f64; N]], dt: f64) { let n = (dt * 240.).ceil().max(1.); for _ in 0..n as i32 { sub(s, poses, dt / n); } }
fn sub(s: &mut S, poses: &[[f64; N]], dt: f64) {
    use F::*; *s.at(time) += dt; let w = s.g(stiff); let T = &poses[s.g(pose) as usize];
    Z.with(|z| { let (cur, rest) = s.0.split_at_mut(N); let (vel, rest) = rest.split_at_mut(N); let over = &rest[..N]; for k in 0..N { let t = if over[k].is_nan() { T[k] } else { over[k] }; vel[k] += (w * w * (t - cur[k]) - 2. * z[k] * w * vel[k]) * dt; cur[k] += vel[k] * dt; } });

    // turning: a constant-ish sweep, eased by a spring that cannot overshoot
    let goal = if s.g(face) > 0. { 0. } else { PI }; let tv = s.g(thetaV) + (170. * (goal - s.g(theta)) - 26. * s.g(thetaV)) * dt; s.s(thetaV, tv); let th = clamp(s.g(theta) + tv * dt, 0., PI); s.s(theta, th);

    // gait: a walk, a trot when in a hurry, and a gallop only when really running
    let v = s.g(speed).abs(); let on = |b: bool| if b { 1. } else { 0. }; s.chase(gait, on(v > 4.), 10., dt); s.chase(trot, on(v > 96.), 7., dt); s.chase(run, on(v > 190.), 9., dt); let (tr, rn) = (s.g(trot), s.g(run));
    s.s(duty, lerp(lerp(0.62, 0.5, tr), 0.4, rn)); s.s(stride, lerp(lerp(clamp(6. + v * 0.055, 6., 10.5), clamp(8.5 + v * 0.042, 11., 16.), tr), 17., rn)); let d = dt * v * s.g(duty) / (2. * s.g(stride) * s.g(scale)); *s.at(phase) += d;

    // follow-through
    let acc = clamp((v - s.g(lastV)) / dt, -2600., 2600.); s.s(lastV, v); s.spring(headXX, headXV, 15., 0.5, clamp(-acc * 0.0035, -5., 5.), dt); s.spring(headYX, headYV, 17., 0.5, 0., dt); s.spring(squashX, squashV, 19., 0.38, 0., dt);
    let to = clamp(s.g(headYV) * 0.004 - acc * 0.00012, -0.4, 0.4); s.spring(earsX, earsV, 20., 0.34, to, dt); let (lx, ly) = (s.g(lookTX), s.g(lookTY)); s.chase(lookX, lx, 9., dt); s.chase(lookY, ly, 9., dt);

    // tail: the root is driven, every joint chases the one before it. Moods: calm happy alert asleep angry
    let m = [(1.3, 0.2), (3.4, 0.36), (7.5, 0.13), (0.55, 0.035), (6., 0.42)][s.g(mood) as usize]; *s.at(tailPh) += dt * m.0; s.chase(tailA, m.1, 3., dt); let (ph, am) = (s.g(tailPh), s.g(tailA));
    let drive = ph.sin() * am + (ph * 0.37 + 1.).sin() * am * 0.5 + clamp(acc * 0.00016, -0.4, 0.4) + (TAU * s.g(phase)).sin() * 0.1 * s.g(gait); let b = N * 5 + tail as usize;
    for i in 0..9 { let to = if i > 0 { s.0[b + i - 1] * 1.13 } else { drive * 0.35 }; let (x, q) = (s.0[b + i], s.0[b + 9 + i]); let q = q + ((to - x) * 420. - q * 26.) * dt; s.0[b + 9 + i] = q; s.0[b + i] = x + q * dt; }

    let bt = s.g(blissT); s.chase(bliss, bt, 8., dt);
    *s.at(blinkT) -= dt; if s.g(blinkT) < 0. && s.g(blinkA) < 0. { s.s(blinkA, 0.); s.s(blinkT, if random() < 0.18 { 0.22 } else { 2. + random() * 4.5 }); } // blinking, sometimes twice
    if s.g(blinkA) >= 0. { *s.at(blinkA) += dt / 0.17; let a = s.g(blinkA); s.s(blink, (PI * clamp(a, 0., 1.)).sin()); if a >= 1. { s.s(blinkA, -1.); s.s(blink, 0.); } }
    let k = (-dt * 9.).exp(); *s.at(twitchL) *= k; *s.at(twitchR) *= k; if random() < dt * 0.16 { s.s(if random() < 0.5 { twitchL } else { twitchR }, 0.55); }
    *s.at(breath) += dt * if s.g(mood) == 3. { 1.35 } else { 2.1 };
    if s.g(actOn) > 0. { *s.at(actT) += dt; if s.g(actDur) > 0. && s.g(actT) > s.g(actDur) - 0.18 { s.s(actOut, 1.); } let out = s.g(actOut) > 0.; s.s(actW, clamp(s.g(actW) + if out { -dt } else { dt } / 0.18, 0., 1.)); if out && s.g(actW) <= 0. { s.s(actOn, 0.); } }
}

/// Layers everything into the numbers that get drawn. In between the two halves, whatever he is
/// performing (moves.js) edits the scratch copy.
pub fn compose1(s: &mut S) {
    use F::*; let mut p = Pose::of(&s.0[..N]); let (g, r) = (s.g(gait), s.g(run)); let q = s.g(trot) * (1. - r); let (st, du) = (s.g(stride), s.g(duty));
    if g > 0.002 {
        for (i, (wo, to, ro)) in [(0., 0., 0.), (0.25, 0.5, 0.52), (0.5, 0.5, 0.1), (0.75, 1., 0.62)].into_iter().enumerate() { // bn fn bf ff
            let a = s.g(phase) - lerp(lerp(wo, to, s.g(trot)), ro, r); let ph = a - a.floor(); let mut y = 0.;
            let x = if ph < du { lerp(st, -st, ph / du) } else { let u = (ph - du) / (1. - du); let m = -2. * st * (1. - du) / du; let (u2, u3) = (u * u, u * u * u); y = -(PI * u).sin() * lerp(lerp(5.6, 7.4, q), 9., r); (2. * u3 - 3. * u2 + 1.) * -st + (u3 - 2. * u2 + u) * m + (-2. * u3 + 3. * u2) * st + (u3 - u2) * m };
            let (fx, fy) = match i { 0 => (&mut p.bnx, &mut p.bny), 1 => (&mut p.fnx, &mut p.fny), 2 => (&mut p.bfx, &mut p.bfy), _ => (&mut p.ffx, &mut p.ffy) }; *fx += x * g; *fy += y * g;
        }
        let a = TAU * s.g(phase); let bob = (-a.sin().abs() * 1.5 * (1. - q) + ((a * 2. - 0.5).cos() - 1.) * 1.15 * q) * (1. - r); let e = (a + 0.6).sin(); let hop = (-3.2 - 3.4 * (a - 0.7).sin()) * r;
        p.hy += (bob + hop - e * 1.6 * r) * g; p.my += (bob * 0.9 + hop * 1.1) * g; p.cy += (bob + hop + e * 1.6 * r) * g; p.hx -= 4. * e * r * g; p.cx += 4.5 * e * r * g; p.tbx -= 4. * e * r * g; p.tby += (bob + hop - e * 1.6 * r) * g; p.hy += (a * 2.).sin() * 0.5 * g * (1. - r);
        p.Hx += ((a * 2. - 0.9).sin() * (0.9 - 0.5 * q) * (1. - r) + 4.5 * e * r) * g; p.Hy += ((-(a - 0.45).sin().abs() * 1.7 * (1. - q) + ((a * 2. - 1.3).cos() - 1.) * 0.8 * q) * (1. - r) + hop * 0.8 + 2. * r) * g; p.tilt += (a * 2. - 1.2).sin() * 0.016 * (1. - q * 0.5) * g; p.ta -= 0.55 * r * g;
    }
    p.Hx += s.g(headXX); p.Hy += s.g(headYX); p.earL += s.g(earsX) - s.g(twitchL); p.earR += s.g(earsX) - s.g(twitchR); let n = p.nums(); s.0[N * 3..N * 4].copy_from_slice(n); s.0[N * 4..N * 5].copy_from_slice(n);
}
pub fn compose2(s: &mut S) {
    use F::*; if s.g(actOn) > 0. { let k = ease(s.g(actW)); for i in 0..N { s.0[N * 3 + i] = lerp(s.0[N * 3 + i], s.0[N * 4 + i], k); } }
    let mut p = Pose::of(&s.0[N * 3..]); let k = s.g(bliss); let asleep = s.g(mood) == 3.;
    if k > 0.01 { let w = if asleep { 0.3 } else { 1. }; let t = s.g(time) * 4.; p.happy = lerp(p.happy, 1., k); p.tilt += t.sin() * 0.1 * k * w; p.Hx += (t + 0.6).sin() * 2.4 * k * w; p.Hy += (t.sin().abs() * 1.6 - 1.) * k * w; p.blush += 0.7 * k; }
    let c = s.g(theta).cos(); s.s(dir, if c < 0. { -1. } else { 1. }); s.s(turn, c.abs()); s.s(breathe, s.g(breath).sin() * if asleep { 1.7 } else { 1. }); s.s(blinkOpen, if s.0[KEYS.iter().position(|k| *k == "eye").unwrap()] > 0.5 { s.g(blink) } else { 0. });
    s.0[N * 3..N * 4].copy_from_slice(p.nums());
}
/// Is a point (DIPs, relative to the feet) on the cat? 2 head, 1 body, 0 no.
pub fn hit(s: &S, x: f64, y: f64) -> i32 {
    if s.g(F::held) > 0. { return 1; } let k = s.g(F::scale); let (x, y) = (x / k * s.g(F::dir), y / k); if x.abs() > 90. || !(-130. ..30.).contains(&y) { return 0; } let p = Pose::of(&s.0[N * 3..]);
    if ((x - p.Hx) / 32.).powi(2) + ((y - p.Hy) / 30.).powi(2) < 1. { return 2; } for (a, b, r) in [(p.hx, p.hy, p.hr), (p.mx, p.my, p.mr), (p.cx, p.cy, p.cr)] { if (x - a).hypot(y - b) < r + 3. { return 1; } } 0
}
