//! The cat, drawn from scratch every frame: src/renderer/cat-art.js, line by line, in Rust.
//! If you change one, change the other (scripts/native-same.mjs compares them pixel by pixel).
//!
//! Units: the cat faces right, stands on y = 0 and is about 100 units tall. Everything soft is a
//! "sweep": circles strung along a curve. All outlines first and all fills afterwards melts the
//! parts into one plush silhouette, the way an illustrator would ink it.
#![allow(non_snake_case, clippy::too_many_arguments)]
use crate::canvas::{Canvas, Fill, Rgba, Stops, TAU};
use crate::pose::Pose;
use std::f64::consts::PI;
use std::rc::Rc;

const OUT: f64 = 1.9; // ink thickness
pub fn lerp(a: f64, b: f64, t: f64) -> f64 { a + (b - a) * t }
pub fn clamp(v: f64, a: f64, b: f64) -> f64 { v.max(a).min(b) }
fn c01(v: f64) -> f64 { clamp(v, 0., 1.) }
fn smooth(a: f64, b: f64, v: f64) -> f64 { let t = c01((v - a) / (b - a)); t * t * (3. - 2. * t) }
fn mix(a: Rgba, b: Rgba, t: f64) -> Rgba { let f = |x: u8, y: u8| lerp(x as f64, y as f64, t).round() as u8; Rgba(f(a.0, b.0), f(a.1, b.1), f(a.2, b.2), 1.) }
const fn hex(v: u32) -> Rgba { Rgba((v >> 16) as u8, (v >> 8) as u8, v as u8, 1.) }

#[derive(Clone, Copy, PartialEq, Default, Debug)]
pub enum Pattern { #[default] Plain, Tabby, Tuxedo, Calico, Siamese, Snowshoe }
#[derive(Clone, Copy, PartialEq, Default, Debug)]
pub enum Like { #[default] None, Light, Mark }
#[derive(Clone, Debug)]
pub struct Coat {
    pub ink: Rgba, pub base: Rgba, pub far: Rgba, pub mark: Rgba, pub mark2: Rgba, pub light: Rgba, pub ear: Rgba, pub nose: Rgba, pub iris: Rgba,
    pub pupil: Option<Rgba>, pub glow: Option<Rgba>, pub mouth: Option<Rgba>, pub cheek: Option<Rgba>, pub mask: Option<Rgba>, pub crown: Rgba, pub brow: Rgba, pub thigh: Rgba, pub back: Option<Vec<Rgba>>,
    pub pattern: Pattern, pub socks: Like, pub tip: Like, pub clean: bool, pub dark: bool, pub nick: bool, pub ears: f64, pub tall: f64,
}
#[derive(Clone, Copy, PartialEq, Default, Debug)]
pub enum Wear { #[default] Nothing, Santa, Bow, Scarf, Bell }
/// What the moment adds to a pose.
#[derive(Clone, Copy, Default)]
pub struct Now { pub tail: Option<[f64; 9]>, pub turn: f64, pub breathe: f64, pub look: (f64, f64), pub blink: f64, pub floor: Option<f64>, pub mirror: bool, pub wear: Wear }

// ---- sweeps ----------------------------------------------------------------
type Dot = [f64; 3];
/// The circles, and the few of them that matter: with straight tangents in between it is the same
/// shape to within a twentieth of a unit.
struct Sweep { pts: Vec<Dot>, bones: Vec<Dot> }
impl Sweep {
    fn new(pts: Vec<Dot>) -> Sweep {
        let n = pts.len() - 1; let mut o = vec![pts[0]]; let mut i = 0;
        while i < n {
            let mut j = i + 1;
            while j < n {
                let (a, b, k) = (pts[i], pts[j + 1], (i + j + 1) >> 1); let m = pts[k]; let u = (k - i) as f64 / (j + 1 - i) as f64; let (dx, dy) = (b[0] - a[0], b[1] - a[1]); let mut d = dx.hypot(dy); if d == 0. { d = 1. }
                if ((m[0] - a[0]) * dy - (m[1] - a[1]) * dx).abs() / d > 0.05 || (lerp(a[2], b[2], u) - m[2]).abs() > 0.05 { break; } j += 1;
            }
            i = j; o.push(pts[i]);
        }
        Sweep { pts, bones: o }
    }
    fn slice(&self, a: usize, b: usize) -> Sweep { Sweep::new(self.pts[a..b].to_vec()) }
    fn from(&self, a: usize) -> Sweep { self.slice(a, self.pts.len()) }
    /// The outline of all of it: along one side, around the end, back along the other. A corner that
    /// folds inwards goes by way of its circle's centre, so that nothing inside is left out.
    fn trace(&self, g: &mut Canvas, grow: f64) {
        let b: Vec<Dot> = self.bones.iter().map(|q| [q[0], q[1], (q[2] + grow).max(0.1)]).collect(); let n = b.len(); let mut side = Vec::with_capacity(n);
        for w in b.windows(2) {
            let (p, q) = (w[0], w[1]); let (dx, dy) = (q[0] - p[0], q[1] - p[1]); let d = dx.hypot(dy); let s = (p[2] - q[2]) / d;
            if d <= 0.01 || s.abs() >= 1. { return self.dots(g, &b); } let c = (1. - s * s).sqrt(); let (ux, uy) = (dx / d, dy / d); side.push([ux * s - uy * c, uy * s + ux * c, ux * s + uy * c, uy * s - ux * c]);
        }
        if side.is_empty() { return self.dots(g, &b); } let at = |q: &Dot, x: f64, y: f64| (q[0] + x * q[2], q[1] + y * q[2]); let k = side.len(); let p = at(&b[0], side[0][0], side[0][1]); g.move_to(p.0, p.1);
        let quarter = |g: &mut Canvas, q: &Dot, ax: f64, ay: f64, bx: f64, by: f64| { let c = clamp(ax * bx + ay * by, -0.99, 1.); let half = ((1. + c) / 2.).sqrt(); let h = 4. / 3. * ((1. - c) / 2.).sqrt() / (1. + half); let (p, e) = (at(q, ax, ay), at(q, bx, by)); let r = h * q[2]; g.bez(p.0 + ay * r, p.1 - ax * r, e.0 - by * r, e.1 + bx * r, e.0, e.1); };
        let turn = |g: &mut Canvas, q: &Dot, ax: f64, ay: f64, bx: f64, by: f64| { // from one direction to another, on the circle
            let cross = ax * by - ay * bx; let e = at(q, bx, by); if cross > 1e-4 { g.line_to(q[0], q[1]); g.line_to(e.0, e.1); return; } let c = ax * bx + ay * by; if c > 0.9999 { g.line_to(e.0, e.1); return; }
            if c > 0.5 { let k = 1. / (1. + c); let m = at(q, (ax + bx) * k, (ay + by) * k); g.quad(m.0, m.1, e.0, e.1); return; }
            let (mx, my) = if c > -0.98 { let l = (2. + 2. * c).sqrt(); ((ax + bx) / l, (ay + by) / l) } else { (ay, -ax) }; quarter(g, q, ax, ay, mx, my); quarter(g, q, mx, my, bx, by);
        };
        let end = |g: &mut Canvas, q: &Dot, a: [f64; 2], b: [f64; 2], x: f64, y: f64| { quarter(g, q, a[0], a[1], x, y); quarter(g, q, x, y, b[0], b[1]); }; let front = |p: &Dot, q: &Dot| { let (x, y) = (q[0] - p[0], q[1] - p[1]); let d = x.hypot(y); (x / d, y / d) };
        for i in 0..k { let s = side[i]; let e = at(&b[i + 1], s[0], s[1]); g.line_to(e.0, e.1); if i + 1 < k { turn(g, &b[i + 1], s[0], s[1], side[i + 1][0], side[i + 1][1]); } }
        let s = side[k - 1]; let (x, y) = front(&b[k - 1], &b[k]); end(g, &b[k], [s[0], s[1]], [s[2], s[3]], x, y);
        for i in (0..k).rev() { let s = side[i]; let e = at(&b[i], s[2], s[3]); g.line_to(e.0, e.1); if i > 0 { turn(g, &b[i], s[2], s[3], side[i - 1][2], side[i - 1][3]); } }
        let s = side[0]; let (x, y) = front(&b[1], &b[0]); end(g, &b[0], [s[2], s[3]], [s[0], s[1]], x, y); g.close();
    }
    /// The same, one circle and one strip at a time: for sweeps where one circle swallows another.
    fn dots(&self, g: &mut Canvas, b: &[Dot]) {
        let mut p: Option<Dot> = None;
        for q in b {
            g.circle(q[0], q[1], q[2]);
            if let Some(p) = p {
                let (dx, dy) = (q[0] - p[0], q[1] - p[1]); let d = dx.hypot(dy); let s = (p[2] - q[2]) / d;
                if d > 0.01 && s.abs() < 1. {
                    let c = (1. - s * s).sqrt(); let (ux, uy) = (dx / d, dy / d); let (ax, ay, bx, by) = (ux * s - uy * c, uy * s + ux * c, ux * s + uy * c, uy * s - ux * c);
                    g.move_to(p[0] + ax * p[2], p[1] + ay * p[2]); g.line_to(p[0] + bx * p[2], p[1] + by * p[2]); g.line_to(q[0] + bx * q[2], q[1] + by * q[2]); g.line_to(q[0] + ax * q[2], q[1] + ay * q[2]); g.close();
                }
            }
            p = Some(*q);
        }
    }
    fn fill(&self, g: &mut Canvas, grow: f64, c: Rgba) { g.color(c); g.begin(); self.trace(g, grow); g.fill(); }
    fn clip(&self, g: &mut Canvas) { g.begin(); self.trace(g, 0.); g.clip(false); }
}
fn bezq(a: f64, b: f64, c: f64, t: f64) -> f64 { let u = 1. - t; u * u * a + 2. * u * t * b + t * t * c }
fn curve(a: Dot, b: Dot, c: Dot, n: usize) -> Vec<Dot> { (0..=n).map(|i| { let t = i as f64 / n as f64; [bezq(a[0], b[0], c[0], t), bezq(a[1], b[1], c[1], t), bezq(a[2], b[2], c[2], t)] }).collect() }
/// Colours that melt into each other, in 48 steps.
fn blend(l: &[Rgba], t: f64) -> Rgba { let u = (c01(t) * 47.).round() / 47. * (l.len() - 1) as f64; let k = (l.len() - 2).min(u as usize); mix(l[k], l[k + 1], u - k as f64) }
fn melt(g: &mut Canvas, s: &Sweep, l: &[Rgba], from: f64, to: f64) {
    let n = s.pts.len(); let c = |i: usize| blend(l, (i as f64 / (n - 1) as f64 - from) / (to - from)); let mut i = 0;
    while i < n { let k = c(i); let mut j = i + 1; while j < n && c(j) == k { j += 1 } if j - i == n { s.fill(g, 0.4, k) } else { s.slice(i, j).fill(g, 0.4, k) } i = j; }
}
fn ramp(g: &mut Canvas, stops: &Rc<([f32; 4], Stops)>, y0: f64, y1: f64) { g.save(); g.translate(0., y0); g.scale(1., y1 - y0); g.fill_style(Fill::Linear(stops.clone())); g.fill_rect(-160., -2., 320., 5.); g.restore(); }
thread_local! {
    static BODY: Rc<([f32; 4], Stops)> = Rc::new(([0., 0., 0., 1.], vec![(0., Rgba(255, 240, 205, 0.20)), (0.35, Rgba(255, 240, 205, 0.)), (0.62, Rgba(120, 50, 40, 0.)), (1., Rgba(120, 50, 40, 0.17))]));
    static HEAD: Rc<([f32; 4], Stops)> = Rc::new(([0., 0., 0., 1.], vec![(0., Rgba(255, 244, 214, 0.28)), (0.4, Rgba(255, 244, 214, 0.)), (0.72, Rgba(130, 55, 45, 0.)), (1., Rgba(130, 55, 45, 0.13))]));
}

fn body_pts(p: &Pose) -> Sweep { // the middle control is pushed so that the curve passes through m
    Sweep::new(curve([p.hx, p.hy, p.hr], [2. * p.mx - (p.hx + p.cx) / 2., 2. * p.my - (p.hy + p.cy) / 2., 2. * p.mr - (p.hr + p.cr) / 2.], [p.cx, p.cy, p.cr], 34))
}
fn leg_pts(ax: f64, ay: f64, fx: f64, fy: f64, bend: f64, r0: f64, r1: f64) -> Sweep {
    let mut o = curve([ax, ay, r0], [(ax + fx) / 2. + bend, (ay + fy) / 2., (r0 + r1) / 2.], [fx, fy - r1, r1], 30); o.push([fx + 1.6, fy - r1 + 0.2, r1]); o.push([fx + 2.8, fy - r1 + 0.5, r1 - 0.4]); Sweep::new(o)
}
fn sample(a: &[f64; 9], s: f64) -> f64 { let q = s * 8.; let i = (q as usize).min(7); lerp(a[i], a[i + 1], q - i as f64) }
fn tail_pts(p: &Pose, off: Option<[f64; 9]>, c: f64, floor: Option<f64>) -> Sweep {
    let n = 66; let (mut x, mut y) = (p.tbx, p.tby);
    Sweep::new((0..=n).map(|i| {
        let s = i as f64 / n as f64; let a = p.ta + p.tc * smooth(0., p.tk, s) + p.tw * s * s + off.map_or(0., |o| sample(&o, s)); let r = lerp(5.4, 4.5, s); let q = [x, floor.map_or(y, |f| y.min(f - r)), r];
        x += a.cos() * c * p.tl / n as f64; y += a.sin() * p.tl / n as f64; q
    }).collect())
}

// ---- the cat ---------------------------------------------------------------
pub fn draw_cat(g: &mut Canvas, pose: &Pose, C: &Coat, f: &Now) {
    let ink = C.ink; let br = f.breathe; let mut p = *pose; p.mr += br * 0.55; p.my -= br * 0.5; p.cr += br * 0.25; p.Hy -= br * 0.55; g.round(true);
    let c = f.turn; let side = 1. - c;
    if side > 0.001 { // squeeze positions, never radii: the body reads as turning, not as flipping
        for k in [&mut p.hx, &mut p.mx, &mut p.cx, &mut p.Hx, &mut p.fnx, &mut p.ffx, &mut p.bnx, &mut p.bfx, &mut p.tbx] { *k *= c; }
        p.fnx += 6. * side; p.ffx -= 6. * side; p.bnx += 8. * side; p.bfx -= 8. * side; p.yaw *= c; p.haunch *= smooth(0.35, 0.8, c); p.hindpaw *= smooth(0.35, 0.8, c);
    }
    let far = if side > 0.001 { mix(C.far, C.base, side) } else { C.far };
    let tail = tail_pts(&p, f.tail, c, f.floor); let body = body_pts(&p); let L = p.legs; let rr = |r: f64| r * lerp(0.55, 1., L); let up = p.paws > 0.5;
    let far_f = leg_pts(p.cx - 3. - p.spread, p.cy + if up { 2. } else { 5. }, p.ffx, p.ffy, 0., rr(7.), rr(5.6));
    let far_b = leg_pts(p.hx + 5., p.hy + 5., p.bfx, p.bfy, -2., rr(8.), rr(5.6));
    let near_f = leg_pts(p.cx + 1. + p.spread, p.cy + if up { 2. } else { -1. }, p.fnx, p.fny, 0., rr(7.4), rr(5.9));
    let near_b = leg_pts(p.hx - 1., p.hy + 5., p.bnx, p.bny, -2.5, rr(9.), rr(5.9));
    let pick = |l: Like| match l { Like::None => None, Like::Light => Some(C.light), Like::Mark => Some(C.mark) }; let sock = pick(C.socks); let mask = C.mask.unwrap_or(C.mark); let legs = L > 0.03;

    let draw_tail = |g: &mut Canvas, over: bool| {
        if over { g.save(); g.behind(true); tail.fill(g, OUT, ink); g.restore(); tail.from(20).fill(g, OUT, ink); } else { tail.fill(g, OUT, ink); } // wrapped in front: no ink where the tail grows out of the body
        tail.fill(g, 0., C.base); g.save(); tail.clip(g);
        if C.back.is_some() { melt(g, &tail, &[C.thigh, C.mark, C.mark, mask], if over { -0.1 } else { 0. }, 1.); }
        if C.pattern == Pattern::Tabby { for i in if over { &[32usize, 42][..] } else { &[18, 30, 42][..] } { band(g, &tail.pts, *i, 2.8, C.mark); } }
        if let Some(t) = pick(C.tip) { g.color(t); for q in &tail.pts[if C.pattern == Pattern::Siamese { 20 } else { 52 }..] { g.ell(q[0], q[1], q[2] + 1., q[2] + 1., 0.); g.fill(); } }
        g.restore();
    };
    let sock_on = |g: &mut Canvas, s: &Sweep, c: Rgba| { g.save(); s.clip(g); let (e, k) = (s.pts[s.pts.len() - 1], s.pts[22]); g.color(c); g.ell((e[0] + k[0]) / 2. + 0.8, (e[1] + k[1]) / 2. + 1.2, 9.5, 6.2, 0.); g.fill(); g.restore(); };
    let leg = |g: &mut Canvas, s: &Sweep, c: Rgba, sock: Option<Rgba>, front: bool| {
        s.fill(g, 0., c); if let Some(b) = &C.back { if front { melt(g, s, &[b[4], C.mark], 0.22, 0.66) } else { melt(g, s, &[C.thigh, C.mark], 0.3, 0.8) } }
        if let Some(k) = sock { sock_on(g, s, k); }
    };
    let toes = |g: &mut Canvas, s: &Sweep| { let e = s.pts[s.pts.len() - 1]; g.ink(ink, 1.05); g.alpha(0.75); g.begin(); for d in [-0.4, 2.5] { g.move_to(e[0] + d, e[1] + 4.6); g.line_to(e[0] + d + 0.25, e[1] + 2.2); } g.stroke(); g.alpha(1.); };

    if p.tfront < 0.5 { draw_tail(g, false); }
    if legs { for (q, front) in [(&far_b, false), (&far_f, true)] { if front && up && p.ffy < -8. { continue; } q.fill(g, OUT, ink); leg(g, q, far, sock.map(|s| mix(s, far, 0.28 * c * if C.back.is_some() { 0.4 } else { 1. })), front); } }

    // body + near legs share one silhouette
    let near_leg = !up && legs; body.fill(g, OUT, ink);
    if legs { near_b.fill(g, OUT, ink); if near_leg { near_f.fill(g, OUT, ink); } }
    body.fill(g, 0., C.base); g.save(); body.clip(g); paint_body(g, &p, C, &body, c); g.restore();
    if legs { leg(g, &near_b, C.base, None, false); if near_leg { leg(g, &near_f, C.base, None, true); } }
    let shade = |g: &mut Canvas| { g.save(); g.begin(); body.trace(g, 0.); if legs { near_b.trace(g, 0.); if near_leg { near_f.trace(g, 0.); } } g.clip(false); shade_body(g, &p); g.restore(); };
    if p.haunch < 0.5 { shade(g); }
    if legs { if let Some(s) = sock { sock_on(g, &near_b, s); if near_leg { sock_on(g, &near_f, s); } } toes(g, &near_b); if near_leg { toes(g, &near_f); } }
    if p.tuck > 0.08 { for d in [3., -9.] { let k = p.tuck; let r = 4.6 * k; let x = p.cx + d * c; let q = Sweep::new(vec![[x, -r, r], [x + 5. * k * c, -r, r]]); q.fill(g, OUT * k, ink); q.fill(g, 0., sock.unwrap_or(C.base)); } }

    // sitting: the round thigh and the hind paw peeking out
    if p.haunch > 0.02 {
        g.save(); g.alpha(p.haunch); let (hx, hy) = (p.hx + 3.5, p.hy + 5.6); let hk = p.hindpaw; let pr = 4.6 * hk;
        if hk > 0.08 { let pw = Sweep::new([0., 0.5, 1.].iter().map(|u| [hx + 5. + u * 8. * hk, -pr, pr]).collect()); g.alpha(1.); pw.fill(g, OUT * hk, ink); pw.fill(g, 0., sock.unwrap_or(C.base)); g.alpha(p.haunch); }
        g.save(); body.clip(g);
        if let Some(b) = &C.back { g.ell(hx, hy, 13., 13.6, 0.); g.clip(false); melt(g, &body, b, 0.05, 0.95); g.color(C.thigh); g.alpha(p.haunch * 0.1); for r in (6..=11).rev() { g.ell(hx + 0.5, hy + 1.6, r as f64, r as f64, 0.); g.fill(); } g.alpha(p.haunch); }
        else { g.color(C.base); g.ell(hx, hy, 13., 13.6, 0.); g.fill(); }
        if C.pattern == Pattern::Tabby { g.ink(C.mark, 3.4); for k in [-3.5, 3.] { g.begin(); g.move_to(hx - 17., hy + k - 2.); g.quad(hx - 11., hy + k + 0.6, hx - 6., hy + k - 0.8); g.stroke(); } }
        g.restore(); shade(g); g.ink(ink, OUT * 0.95); g.begin(); g.ellipse(hx, hy, 13., 13.6, 0., -1.2, 0.55, false); g.stroke(); g.restore();
    }
    if p.tfront >= 0.5 { draw_tail(g, true); }
    match f.wear { Wear::Scarf => scarf(g, &p), Wear::Bell => bell(g, &p), _ => {} }
    draw_head(g, &p, C, f);
    if up { for (far, q) in [(true, &far_f), (false, &near_f)] {
        if far && p.ffy > -8. { continue; } let cut = q.from(if p.ffy < -8. || p.fny < -40. { 9 } else { 4 }); cut.fill(g, OUT, ink); leg(g, &q.from(4), C.base, None, true);
        if let Some(s) = sock { let e = q.from(q.pts.len() - 9); g.save(); q.clip(g); e.fill(g, 1., s); g.restore(); }
    } }
}

fn band(g: &mut Canvas, pts: &[Dot], i: usize, w: f64, c: Rgba) { let (a, b, q) = (pts[i - 3], pts[i + 3], pts[i]); let an = (b[1] - a[1]).atan2(b[0] - a[0]) + PI / 2.; let (s, k) = an.sin_cos(); g.ink(c, w); g.begin(); g.move_to(q[0] - k * 8., q[1] - s * 8.); g.line_to(q[0] + k * 8., q[1] + s * 8.); g.stroke(); }

fn paint_body(g: &mut Canvas, p: &Pose, C: &Coat, s: &Sweep, turn: f64) {
    // tum: 0 hidden, 1 seen from the side, 2 facing you (upright). A spring only ever *nearly* gets to 1, so the switch sits half-way.
    let pts = &s.pts; let up = p.tum > 1.5; let flank = 1. - smooth(1.05, 1.5, p.tum); let at = |t: f64| pts[(t * (pts.len() - 1) as f64 + 0.5).floor() as usize];
    let normal = |t: f64| { let (a, b) = (at(c01(t - 0.04)), at(c01(t + 0.04))); let mut d = (b[0] - a[0]).hypot(b[1] - a[1]); if d == 0. { d = 1. } let k = if p.flip > 0.5 { -1. } else { 1. }; (k * (b[1] - a[1]) / d, -k * (b[0] - a[0]) / d) };
    if C.pattern == Pattern::Calico { let q = at(0.12); g.color(C.mark); g.ell(q[0] - 2., q[1] - 9., 15., 13., 0.3); g.fill(); let q = at(0.6); g.color(C.mark2); g.ell(q[0] + 1., q[1] - 13., 13., 9., -0.15); g.fill(); }
    if let Some(b) = &C.back { melt(g, s, b, 0.05, 0.95); }
    if C.pattern != Pattern::Siamese {
        g.color(C.light); let c = at(1.);
        if p.flip < 0.5 { g.ell(c[0] + (8.5 + if C.clean { 6.5 * (1. - p.haunch) * c01(p.legs) * c01(1. - p.paws) * c01(2. - p.tum) } else { 0. }) * turn, c[1] + 5., p.cr * 0.8, p.cr, 0.1); g.fill(); }
        let k = if up { smooth(1.5, 1.95, p.tum) } else { flank * if C.clean { c01(p.flip) } else { c01(p.tum) * smooth(0.6, 0.95, turn) } }; // seen head-on it would be a stripe
        if k > 0.02 && (C.pattern != Pattern::Tuxedo || up) {
            let (m, n) = (at(if up { 0.4 } else { 0.5 }), normal(0.5)); let a = (-n.1).atan2(-n.0) - PI / 2.;
            if up { g.ell(m[0] + 3.5 * turn, m[1], p.mr * 0.62 * k, p.mr * 1.25 * k, 0.) } else { g.ell(m[0] - n.0 * p.mr * 0.98 + 3., m[1] - n.1 * p.mr * 0.98, p.mr * 1.15 * k, p.mr * 0.42 * k, a) } g.fill();
        }
    }
    if C.pattern == Pattern::Tabby && flank > 0.02 {
        g.ink(C.mark, 4.); let alpha = g.get_alpha(); g.alpha(alpha * flank);
        for (t, len) in [(0.1, 0.7), (0.3, 0.82), (0.5, 0.78), (0.69, 0.6)] { let (q, n) = (at(t), normal(t)); let r = q[2]; g.begin(); g.move_to(q[0] + n.0 * (r + 3.), q[1] + n.1 * (r + 3.)); g.quad(q[0] + n.0 * r * 0.7 - 2.4, q[1] + n.1 * r * 0.7, q[0] + n.0 * r * (1. - len) - 0.4, q[1] + n.1 * r * (1. - len)); g.stroke(); }
        g.alpha(alpha);
    }
}
// soft cel shading: a cooler underside and the shadow the head casts
fn shade_body(g: &mut Canvas, p: &Pose) { let lo = (p.hy + p.hr).max(p.cy + p.cr); let hi = (p.hy - p.hr).min(p.cy - p.cr); BODY.with(|b| ramp(g, b, hi, lo)); g.color(Rgba(110, 45, 40, 0.13)); g.ell(p.Hx - 1., p.Hy + 6., 28., 22.5, p.tilt); g.fill(); }

// ---- head ------------------------------------------------------------------
const RX: f64 = 29.; const RY: f64 = 23.5;
fn head_path(g: &mut Canvas, sq: f64) { // a mochi: flat-ish crown, cheeks widest below the middle
    let (w, h) = (RX * (1. + sq * 0.06), RY * (1. - sq * 0.08)); g.move_to(0., -h); g.bez(w * 0.62, -h * 1.02, w, -h * 0.52, w * 1.02, h * 0.16); g.bez(w * 1.03, h * 0.74, w * 0.58, h, 0., h);
    g.bez(-w * 0.58, h, -w * 1.03, h * 0.74, -w * 1.02, h * 0.16); g.bez(-w, -h * 0.52, -w * 0.62, -h * 1.02, 0., -h); g.close();
}
#[derive(Clone, Copy)]
struct EarT { x: f64, y: f64, c: f64, n: f64, s: f64, sc: f64, tall: f64 }
impl EarT {
    fn new(x: f64, y: f64, a: f64, s: f64, sc: f64, tall: f64) -> EarT { EarT { x, y, c: a.cos(), n: a.sin(), s, sc, tall } }
    fn at(&self, u: f64, w: f64) -> (f64, f64) { let v = if w < -8. { w * self.tall } else { w }; (self.x + (u * self.s * self.c - v * self.n) * self.sc, self.y + (u * self.s * self.n + v * self.c) * self.sc * if self.sc < 1. { 1.06 } else { 1. }) }
    fn path(&self, g: &mut Canvas) {
        let t = |a, b| self.at(a, b); let p = t(-11., 7.); g.move_to(p.0, p.1);
        for q in [[(-9.8, -3.), (-4.4, -11.4), (0.8, -14.)], [(3.4, -14.9), (5., -12.8), (6.4, -10.4)], [(9.6, -5.), (11., 1.), (11.4, 7.)]] { let (a, b, c) = (t(q[0].0, q[0].1), t(q[1].0, q[1].1), t(q[2].0, q[2].1)); g.bez(a.0, a.1, b.0, b.1, c.0, c.1); } g.close();
    }
}
struct Ear { s: f64, out: EarT, inn: EarT }

fn draw_head(g: &mut Canvas, p: &Pose, C: &Coat, f: &Now) {
    let ink = C.ink; g.save(); g.translate(p.Hx, p.Hy); g.rotate(p.tilt); let (lx0, ly0) = f.look; let masked = C.mask.is_some();
    let yaw = clamp(p.yaw + lx0 * 0.5, -0.72, 0.72); let pit = clamp(p.pitch + ly0 * 0.3, -0.5, 0.5);
    let proj = |lon: f64, lat: f64| { let (a, b) = (lon + yaw * 0.82, lat + pit); (RX * a.sin() * (b * 0.7).cos(), RY * b.sin(), a.cos().max(0.25)) };
    let (ex, ey) = (yaw * 4.2, -pit * 5.); let (big, tall) = (C.ears, C.tall); let m = if f.mirror { -1. } else { 1. }; // mirror: the drawing is about to be flipped, so what is on her left has to change sides
    let ears = [-1., 1.].map(|s: f64| { let a = s * 0.30 + if s < 0. { p.earL } else { -p.earR } + yaw * 0.05; let k = s * big * (1. - (s * yaw).max(0.) * 0.18); Ear { s, out: EarT::new(s * 16.5 + ex * 0.55, -16.5 + ey * 0.3, a, k, 1., tall), inn: EarT::new(s * 16. + ex * 0.75, -18.2 + ey * 0.3, a, k, 0.58, tall) } });
    let nicked = |o: &Ear| C.nick && o.s == m; // the little triangle vets take out of the ear of a cat that has been spayed
    let nick = |g: &mut Canvas, o: &Ear| if nicked(o) { let q = [o.out.at(14., -10.4), o.out.at(3.4, -7.1), o.out.at(15., -3.6)]; g.begin(); g.rect(-90., -90., 180., 180.); g.move_to(q[0].0, q[0].1); g.line_to(q[1].0, q[1].1); g.line_to(q[2].0, q[2].1); g.close(); g.clip(true); };
    let head = |g: &mut Canvas| { g.begin(); head_path(g, p.sq); };
    for o in &ears { g.save(); nick(g, o); g.ink(ink, OUT * 2.); g.begin(); o.out.path(g); g.stroke(); g.restore(); } g.ink(ink, OUT * 2.); head(g); g.stroke();
    for o in &ears {
        g.save(); nick(g, o); g.color(if C.pattern == Pattern::Calico { if o.s < 0. { C.mark2 } else { C.mark } } else if C.pattern == Pattern::Siamese || masked { C.mark } else { C.base }); g.begin(); o.out.path(g); g.fill(); g.color(C.ear); g.begin(); o.inn.path(g); g.fill(); g.restore();
        if nicked(o) { g.ink(ink, 1.5); g.begin(); for (i, q) in [(8.4, -8.65), (3.4, -7.1), (10.2, -5.0)].iter().enumerate() { let t = o.out.at(q.0, q.1); if i == 0 { g.move_to(t.0, t.1) } else { g.line_to(t.0, t.1) } } g.stroke(); }
    }
    g.color(C.cheek.unwrap_or(C.base)); head(g); g.fill();

    // markings
    g.save(); head(g); g.clip(false);
    if C.pattern == Pattern::Tabby {
        for (lo, l1, l2, w) in [(0., -1.35, -0.62, 3.7), (-0.29, -1.3, -0.76, 3.2), (0.29, -1.3, -0.76, 3.2)] { let (a, b) = (proj(lo * 0.9, l1), proj(lo, l2)); g.ink(C.mark, w); g.begin(); g.move_to(a.0, a.1 - 2.); g.line_to(b.0, b.1); g.stroke(); }
        g.ink(C.mark, 2.9); for s in [-1., 1.] { for lat in [0.06, 0.36] { let (a, b) = (proj(s * 1.62, lat - 0.06), proj(s * 1.2, lat)); if (s * 1.35 + yaw * 0.82).cos() < -0.12 { continue; } g.begin(); g.move_to(a.0 + s * 3., a.1); g.line_to(b.0, b.1); g.stroke(); } }
    }
    if C.pattern == Pattern::Calico { let a = proj(-0.8, -0.72); g.color(C.mark2); g.ell(a.0, a.1, 15., 13.5, -0.2); g.fill(); let a = proj(0.86, -0.6); g.color(C.mark); g.ell(a.0, a.1, 16., 16., 0.3); g.fill(); }
    let mz = proj(0., 0.5);
    if let Some(mask) = C.mask { // copied from her photo: soft brown brows, a dark forehead, and the mask, which runs down to the nose on one side only
        let cheek = C.cheek.unwrap_or(C.base);
        let spots = |g: &mut Canvas, l: &[(f64, f64, f64, f64, f64)], from: Rgba, to: Rgba, n: i32| for d in (0..=n).rev() {
            let d = d as f64; g.color(blend(&[to, from], d / (n + 1) as f64)); g.begin(); for &(lon, lat, rx, ry, rot) in l { let e = proj(lon * m, lat); let R = (rx + d) * lerp(0.72, 1., e.2); g.move_to(e.0 + R * (rot * m).cos(), e.1 + R * (rot * m).sin()); g.ellipse(e.0, e.1, R, ry + d, rot * m, 0., TAU, false); } g.fill();
        };
        let a = proj(0., -0.62); for d in 0..6 { let d = d as f64; g.color(blend(&[cheek, C.crown], (d + 1.) / 6.)); g.ell(a.0, a.1, 36. - d * 1.2, 28.5 - d * 1.7, 0.); g.fill(); }
        spots(g, &[(-0.92, -0.6, 5., 3., -0.5), (0.92, -0.6, 5., 3., 0.5)], C.crown, C.brow, 4);
        spots(g, &[(-0.5, 0.1, 9.6, 9.6, 0.), (0.5, 0.1, 9.2, 9., 0.), (-0.72, 0.02, 7., 7.4, 0.), (0.7, 0., 6.4, 6.6, 0.), (0., -0.12, 9., 8., 0.), (-0.04, -0.62, 3.4, 9., 0.), (-0.24, 0.32, 8.4, 5.4, 0.)], C.crown, mask, 5);
    }
    if C.pattern == Pattern::Siamese { // a crisp cocoa mask, like a dipped cookie
        let t = proj(0., -0.2); g.color(mix(C.mark, C.base, 0.3)); g.begin(); g.move_to(t.0, t.1 - 3.); g.bez(t.0 + 6., t.1 - 1., mz.0 + 15., mz.1 - 9., mz.0 + 14., mz.1 + 2.); g.bez(mz.0 + 12., mz.1 + 11., mz.0 - 12., mz.1 + 11., mz.0 - 14., mz.1 + 2.); g.bez(mz.0 - 15., mz.1 - 9., t.0 - 6., t.1 - 1., t.0, t.1 - 3.); g.fill();
    } else {
        g.color(C.light);
        if masked { // a small white cheek on one side; on the other the white climbs beside the nose and ends in a thin streak
            let n = proj(0., 0.38); let at = |lon: f64, lat: f64| { let q = proj(lon * m, lat); (q.0 * m, q.1) }; let (t, j, r) = (at(0.07, -0.34), at(0.12, 0.08), at(0.62, 0.42)); let (x, y, u, v) = (mz.0 * m, mz.1, n.0 * m, n.1);
            g.save(); g.scale(m, 1.); g.begin(); g.move_to(x - 11.5, y + 16.); g.bez(x - 14., y + 9., x - 15.5, y + 2.5, x - 10.5, y + 0.6); g.quad(u - 5.5, v - 0.6, u - 2.6, v + 0.4);
            g.line_to(u + 1.8, v - 1.); g.quad(u + 1.6, v - 4.4, j.0 - 0.7, j.1 + 1.); g.quad(j.0 - 0.7, j.1 - 4., t.0, t.1); g.quad(j.0 + 0.7, j.1 - 4., j.0 + 1.2, j.1 - 0.2);
            g.bez(j.0 + 5., j.1 + 3.6, r.0 - 1., r.1 - 5., r.0 + 0.4, r.1 + 3.); g.quad(r.0 + 0.6, y + 9., r.0 - 3., y + 16.); g.close(); g.fill(); g.restore();
        } else if C.pattern == Pattern::Tuxedo { let t = proj(0., -0.45); g.begin(); g.move_to(t.0, t.1 - 5.); g.bez(t.0 + 4., t.1 + 6., mz.0 + 17., mz.1 - 6., mz.0 + 15.5, mz.1 + 14.); g.line_to(mz.0 - 15.5, mz.1 + 14.); g.bez(mz.0 - 17., mz.1 - 6., t.0 - 4., t.1 + 6., t.0, t.1 - 5.); g.fill(); }
        else { for s in [-1., 1.] { g.ell(mz.0 + s * 5.4, mz.1 + 1.8, 8.6, 7.4, s * 0.12); g.fill(); } g.ell(mz.0, mz.1 + 7., 11., 6., 0.); g.fill(); }
    }
    HEAD.with(|h| ramp(g, h, -RY, RY));
    for s in [-1., 1.] { let b = proj(s * 0.86, 0.42); g.alpha(if masked { 0.13 } else { 0.5 } * p.blush * smooth(-0.1, 0.5, (s * 0.86 + yaw * 0.82).cos())); g.color(hex(0xf98d8d)); g.ell(b.0, b.1, 5.4 * lerp(0.7, 1., b.2), 3.3, 0.); g.fill(); }
    g.alpha(1.); g.restore();

    // eyes: dots with a sparkle; arcs when happy or asleep
    let open = c01(p.eye * (1. - f.blink)) * (1. - p.happy); const WHITE: Rgba = Rgba(255, 255, 255, 1.); let pale = hex(0xf3e6da);
    for s in [-1., 1.] {
        let e = proj(s * 0.47, 0.14); let w = 3.75 * if masked { 1.16 } else { 1. } * (1. + p.wide * 0.24) * lerp(0.72, 1., e.2); let h = 4.75 * (1. + p.wide * 0.2); let (lx, ly) = (lx0 * 0.9, ly0 * 0.8);
        if open > 0.16 {
            let hh = h * open; if let Some(c) = C.glow { g.color(c); g.ell(e.0, e.1, w + 1., hh + 0.9, 0.); g.fill(); }
            g.color(C.iris); g.ell(e.0 + lx, e.1 + ly, w, hh, 0.); g.fill(); if let Some(c) = C.pupil { g.color(c); g.ell(e.0 + lx * 1.3, e.1 + ly * 1.2, w * 0.52, hh * 0.72, 0.); g.fill(); }
            g.color(WHITE); g.ell(e.0 + lx + 1.25, e.1 + ly - hh * 0.38, 1.5, 1.5 * (open * 1.2).min(1.), 0.); g.fill(); g.alpha(0.75); g.ell(e.0 + lx - 1.2, e.1 + ly + hh * 0.42, 0.75, 0.75 * open, 0.); g.fill(); g.alpha(1.);
        } else {
            let up = if p.happy > 0.5 { -1. } else { 1. }; // ^ ^ when happy, soft ‿ when asleep
            g.ink(if C.dark { pale } else if C.pattern == Pattern::Tuxedo { if C.glow.is_none() { C.light } else { pale } } else { ink }, 1.9); g.begin(); g.move_to(e.0 - w * 1.05, e.1 - up * 0.9); g.quad(e.0, e.1 + up * 3.6, e.0 + w * 1.05, e.1 - up * 0.9); g.stroke();
        }
    }

    // nose, ω mouth, whiskers
    let n = proj(0., 0.38); let nk = if masked { 1.3 } else { 1. }; let mc = C.mouth.unwrap_or(if C.pattern == Pattern::Siamese { hex(0x3c2822) } else { ink }); let (nx, my) = (n.0, n.1 + 2.4); let pink = hex(0xf59a9d);
    if p.mouth > 0.04 { let k = p.mouth; g.color(hex(0x8f3f42)); g.ink(mc, 1.4); g.begin(); g.move_to(nx - 3.4, my + 1.3); g.quad(nx, my + 2., nx + 3.4, my + 1.3); g.quad(nx + 3.4, my + 2. + 9. * k, nx, my + 2. + 9.4 * k); g.quad(nx - 3.4, my + 2. + 9. * k, nx - 3.4, my + 1.3); g.fill(); g.stroke(); g.color(pink); g.ell(nx, my + 1. + 7. * k, 2.1, 1.9 * k, 0.); g.fill(); }
    if p.tongue > 0.04 { let k = p.tongue; g.color(pink); g.ink(mc, 1.1); g.begin(); g.move_to(nx - 2., my + 2.2); g.quad(nx - 2.2, my + 2. + 5.4 * k, nx, my + 2. + 5.6 * k); g.quad(nx + 2.2, my + 2. + 5.4 * k, nx + 2., my + 2.2); g.fill(); g.stroke(); }
    g.ink(mc, 1.45); g.begin(); g.move_to(nx - 5., my + 0.5); g.quad(nx - 2.8, my + 3.6, nx, my + 0.7); g.quad(nx + 2.8, my + 3.6, nx + 5., my + 0.5); g.stroke();
    g.color(C.nose); g.begin(); g.move_to(nx - 2.5 * nk, n.1 - 1.3 * nk); g.quad(nx, n.1 - 2.3 * nk, nx + 2.5 * nk, n.1 - 1.3 * nk); g.quad(nx + 1.6 * nk, n.1 + 1.4, nx, n.1 + 1.7 * nk); g.quad(nx - 1.6 * nk, n.1 + 1.4, nx - 2.5 * nk, n.1 - 1.3 * nk); g.fill();
    for s in [-1., 1.] {
        let vis = smooth(-0.25, 0.3, (s + yaw * 0.82).cos()); if vis < 0.05 { continue; } let b = proj(s * 1.02, 0.36);
        for k in [-1., 1.] {
            g.begin(); g.move_to(b.0 + s * 1.5, b.1 + k * 1.8); g.quad(b.0 + s * 8., b.1 + k * 2.4 - 0.6, b.0 + s * 14.5, b.1 + k * 4.2 + 0.4);
            if masked { g.alpha(0.4 * vis); g.ink(ink, 1.7); g.stroke(); g.alpha(vis); g.ink(C.light, 0.9); g.stroke(); } else { g.alpha(0.62 * vis); g.ink(ink, 1.); g.stroke(); }
        }
    }
    g.alpha(1.); match f.wear { Wear::Santa => santa(g, yaw, pit), Wear::Bow => bow(g, yaw, pit), _ => {} } g.restore();
}

// ---- things to wear, and the box: props-art.js -----------------------------
const INK: Rgba = hex(0x5a3423); const W: f64 = 1.9;
fn filled(g: &mut Canvas, c: Rgba) { g.color(c); g.fill(); }
fn inked(g: &mut Canvas, w: f64) { g.ink(INK, w); g.round(true); g.stroke(); }
/// Fills a shape, paints inside it, and inks it.
fn solid(g: &mut Canvas, path: impl Fn(&mut Canvas), c: Rgba, inside: impl Fn(&mut Canvas)) { g.begin(); path(g); filled(g, c); g.save(); g.clip(false); inside(g); g.restore(); g.begin(); path(g); inked(g, W); }
fn poly(g: &mut Canvas, l: &[(f64, f64)]) { g.begin(); for (i, p) in l.iter().enumerate() { if i == 0 { g.move_to(p.0, p.1) } else { g.line_to(p.0, p.1) } } g.close(); }
fn santa(g: &mut Canvas, yaw: f64, pit: f64) {
    g.save(); g.translate(1. + yaw * 5., -20.5 - pit * 4.); g.rotate(-0.1 + yaw * 0.06);
    solid(g, |q| { q.move_to(-15., 0.); q.bez(-13., -15., -4., -25., 6., -25.); q.bez(17., -25., 25., -17., 26., -8.); q.bez(21., -13., 16., -13., 13.5, -10.5); q.quad(15., -5., 15.5, 0.); q.close(); }, hex(0xe25a5c), |g| { g.color(Rgba(100, 10, 40, 0.17)); g.ell(17., -6., 11., 9., 0.); g.fill(); });
    g.begin(); for x in [-14., -7., 0., 7., 14.] { g.round_rect(x - 5.6, -4.6, 11.2, 9.2, 4.6); } inked(g, W * 2.); filled(g, hex(0xfffaf2)); g.ell(26.5, -6., 5., 5., 0.); filled(g, hex(0xfffaf2)); inked(g, W); g.restore();
}
fn bow(g: &mut Canvas, yaw: f64, pit: f64) {
    g.save(); g.translate(15. + yaw * 3., -21. - pit * 3.); g.rotate(0.35);
    for s in [-1., 1.] { g.begin(); g.move_to(0., 0.); g.bez(s * 4., -9., s * 14., -8., s * 12.5, 0.); g.bez(s * 14., 8., s * 4., 8., 0., 0.); filled(g, hex(0xf0868c)); inked(g, W); g.begin(); g.move_to(s * 3.5, 0.); g.line_to(s * 7.5, -1.); inked(g, 1.2); }
    g.ell(0., 0., 3.4, 3.8, 0.); filled(g, hex(0xf7a5a6)); inked(g, W); g.restore();
}
fn neck(p: &Pose) -> (f64, f64, f64) { let (dx, dy) = (p.Hx - p.cx, p.Hy - p.cy); let mut d = dx.hypot(dy); if d == 0. { d = 1. } (p.Hx - dx / d * 23.5, p.Hy - dy / d * 23.5, dy.atan2(dx) + PI / 2.) }
fn scarf(g: &mut Canvas, p: &Pose) {
    let (x, y, a) = neck(p); if p.tilt > 1.5 { return; } g.save(); g.translate(x, y); g.rotate(a * 0.45); let cream = hex(0xfbe3ae);
    g.save(); g.rotate(0.12); solid(g, |q| q.round_rect(2., 1., 9.5, 19., 3.), hex(0xcf5b5e), |g| { g.color(cream); g.fill_rect(0., 10., 14., 3.); g.fill_rect(0., 15.2, 14., 1.6); }); g.restore();
    solid(g, |q| q.round_rect(-18., -6., 37., 12.5, 6.2), hex(0xe2696b), |g| { g.color(cream); for k in [-11., 0., 11.] { poly(g, &[(k - 1.5, -8.), (k + 2., -8.), (k + 0.5, 9.), (k - 3., 9.)]); g.fill(); } g.color(Rgba(100, 20, 40, 0.16)); g.fill_rect(-20., 3., 40., 6.); }); g.restore();
}
fn bell(g: &mut Canvas, p: &Pose) {
    let (x, y, a) = neck(p); if p.tilt > 1.5 { return; } g.save(); g.translate(x, y + 2.); g.rotate(a * 0.45); g.begin(); g.round_rect(-15., -2.6, 31., 5.6, 2.8); filled(g, hex(0x5b9bb5)); inked(g, W); g.ell(4., 5.4, 4.3, 4.3, 0.); filled(g, hex(0xf8d06a)); inked(g, 1.6);
    g.begin(); g.move_to(0.8, 5.4); g.line_to(7.2, 5.4); g.move_to(4., 6.6); g.line_to(4., 8.); inked(g, 1.2); g.restore();
}
pub fn box_back(g: &mut Canvas) { poly(g, &[(-32., -27.), (32., -27.), (30., -6.), (-30., -6.)]); filled(g, hex(0xa97345)); inked(g, W); poly(g, &[(-32., -27.), (-25., -36.), (25., -36.), (32., -27.)]); filled(g, hex(0xd9a468)); inked(g, W); }
pub fn box_front(g: &mut Canvas) {
    solid(g, |q| { q.move_to(-32., -27.); q.line_to(32., -27.); q.line_to(29.5, 0.); q.line_to(-29.5, 0.); q.close(); }, hex(0xe2ae70), |g| { g.color(Rgba(120, 60, 30, 0.13)); g.fill_rect(-40., -8., 80., 10.); g.color(hex(0xf0cc93)); g.fill_rect(-4.5, -28., 9., 30.); });
    for s in [-1., 1.] { poly(g, &[(s * 32., -27.), (s * 43., -17.), (s * 41., -12.5), (s * 31.4, -20.)]); filled(g, hex(0xedc083)); inked(g, W); }
    g.save(); g.translate(16.5, -11.); g.scale(0.62, 0.62); g.color(hex(0xc0834d)); g.ell(0., 2.4, 4.4, 3.6, 0.); g.fill(); for (a, b) in [(-5., -2.), (-1.8, -4.8), (1.8, -4.8), (5., -2.)] { g.ell(a, b, 1.7, 2.1, a * 0.06); g.fill(); } g.restore();
}
