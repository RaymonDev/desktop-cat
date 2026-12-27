//! Fills shapes with smooth edges. A picture of a cat is some ninety small shapes, so what matters is
//! starting and finishing each one quickly: edges are walked in quarters of a row, coverage across
//! is exact, and pixels are blended a run at a time.
use tiny_skia::{PathSegment, Point, Transform};

const SUB: i32 = 4; // steps down in one pixel. Across, a pixel is 65536 wide
#[derive(Clone, Copy)] struct Edge { x: i32, dx: i32, end: i32, next: i32, dir: i32 }
#[derive(Clone, Copy)] struct Live { x: i32, dx: i32, end: i32, dir: i32 }

/// Which pixels may be painted, and how much. Nothing outside x0..x1, y0..y1.
#[derive(Clone, Default)]
pub struct Clip { pub x0: i32, pub y0: i32, pub x1: i32, pub y1: i32, pub m: Vec<u8> }

/// What the shape is filled with: premultiplied pixels, by place if it is a gradient.
pub enum Ink<'a> { Flat([u8; 4]), Ramp { map: Transform, r: [f32; 6], round: bool, table: &'a [[u8; 4]; 256] } }

#[derive(Default)]
pub struct Raster { edges: Vec<Edge>, heads: Vec<i32>, live: Vec<Live>, acc: Vec<i32>, bits: Vec<u64>, first: i32, last: i32, w: i32, h: i32, lo: f32, hi: f32, pub spare: Vec<Vec<u8>>, pub used: [i32; 4] }

#[inline] fn d255(v: u32) -> u32 { ((v + 128) * 257) >> 16 }

impl Raster {
    fn line(&mut self, a: Point, b: Point) {
        let (t, u, dir) = if a.y < b.y { (a, b, 1) } else { (b, a, -1) }; let s = SUB as f32; let y0 = (t.y * s - 0.5).ceil().max(0.) as i32; let y1 = ((u.y * s - 0.5).ceil()).min((self.h * SUB) as f32) as i32; if y0 >= y1 { return; }
        let dx = (u.x - t.x) / ((u.y - t.y) * s); let x = t.x + (y0 as f32 + 0.5 - t.y * s) * dx; self.lo = self.lo.min(t.x.min(u.x)); self.hi = self.hi.max(t.x.max(u.x)); let i = self.edges.len() as i32; let q = &mut self.heads[y0 as usize]; let next = *q; *q = i; let fix = |v: f32| (v.clamp(-16000., 16000.) * 65536.) as i32; self.edges.push(Edge { x: fix(x), dx: fix(dx), end: y1, next, dir }); self.first = self.first.min(y0); self.last = self.last.max(y1);
    }
    /// Takes a path in, already in pixels: straight lines only from here on.
    fn load(&mut self, p: &[PathSegment], t: Transform, w: i32, h: i32) {
        self.w = w; self.h = h; self.edges.clear(); self.lo = f32::MAX; self.hi = f32::MIN; self.first = i32::MAX; self.last = 0; let n = (h * SUB) as usize; if self.heads.len() < n { self.heads.resize(n, -1); } if self.acc.len() < w as usize + 3 { self.acc.resize(w as usize + 3, 0); self.bits.resize((w as usize + 3) / 64 + 1, 0); }
        let m = |p: Point| Point { x: t.sx * p.x + t.kx * p.y + t.tx, y: t.ky * p.x + t.sy * p.y + t.ty }; let (mut at, mut from) = (Point::zero(), Point::zero()); let steps = |k: f32| (k.sqrt().ceil() as i32).clamp(1, 60); // never more than a sixteenth of a pixel off the curve
        for s in p { let s = *s; match s {
            PathSegment::MoveTo(q) => { if at != from { self.line(at, from); } at = m(q); from = at; }
            PathSegment::LineTo(q) => { let q = m(q); self.line(at, q); at = q; }
            PathSegment::QuadTo(a, b) => { let (a, b) = (m(a), m(b)); let n = steps((at.x - 2. * a.x + b.x).hypot(at.y - 2. * a.y + b.y) * 4.); let p0 = at; for i in 1..=n { let q = if i == n { b } else { let v = i as f32 / n as f32; let u = 1. - v; Point { x: u * u * p0.x + 2. * u * v * a.x + v * v * b.x, y: u * u * p0.y + 2. * u * v * a.y + v * v * b.y } }; self.line(at, q); at = q; } }
            PathSegment::CubicTo(a, b, c) => { let (a, b, c) = (m(a), m(b), m(c)); let bend = (at.x - 2. * a.x + b.x).hypot(at.y - 2. * a.y + b.y).max((a.x - 2. * b.x + c.x).hypot(a.y - 2. * b.y + c.y)); let n = steps(bend * 12.); let p0 = at;
                for i in 1..=n { let q = if i == n { c } else { let v = i as f32 / n as f32; let u = 1. - v; let (k0, k1, k2, k3) = (u * u * u, 3. * u * u * v, 3. * u * v * v, v * v * v); Point { x: k0 * p0.x + k1 * a.x + k2 * b.x + k3 * c.x, y: k0 * p0.y + k1 * a.y + k2 * b.y + k3 * c.y } }; self.line(at, q); at = q; } }
            PathSegment::Close => { if at != from { self.line(at, from); at = from; } }
        } }
        if at != from { self.line(at, from); }
    }
    /// Goes down the shape row by row: each(y, x, run, coverage 1..=255).
    fn walk(&mut self, even_odd: bool, y0: i32, y1: i32, mut each: impl FnMut(i32, i32, i32, u32)) {
        if self.first >= self.last { return; } let w = self.w; let right = w << 8; let mask = if even_odd { 1 } else { -1 }; let (live, acc, bits) = (&mut self.live, &mut self.acc[..w as usize + 3], &mut self.bits[..]); live.clear();
        for y in self.first / SUB..=(self.last - 1) / SUB {
            let paint = y >= y0 && y < y1; let mut any = false;
            for s in (y * SUB).max(self.first)..((y + 1) * SUB).min(self.last) {
                let mut e = std::mem::replace(&mut self.heads[s as usize], -1); while e >= 0 { let q = self.edges[e as usize]; live.push(Live { x: q.x, dx: q.dx, end: q.end, dir: q.dir }); e = q.next; }
                let (mut wind, mut a, mut k) = (0, 0, 0);
                for i in 1..live.len() { let v = live[i]; if live[i - 1].x > v.x { let mut j = i; while j > 0 && live[j - 1].x > v.x { live[j] = live[j - 1]; j -= 1; } live[j] = v; } } // hardly ever out of order
                for i in 0..live.len() {
                    let mut q = live[i]; let old = wind & mask; wind += q.dir; let new = wind & mask;
                    if old == 0 { if new != 0 { a = q.x; } } else if new == 0 && paint {
                        let (a, b) = ((a >> 8).clamp(0, right), (q.x >> 8).clamp(0, right));
                        if b > a { any = true; let (i, j, fa, fb) = ((a >> 8) as usize, (b >> 8) as usize, a & 255, b & 255); acc[i] += 256 - fa; acc[i + 1] += fa; acc[j] -= 256 - fb; acc[j + 1] -= fb; bits[i >> 6] |= 1 << (i & 63); bits[(i + 1) >> 6] |= 1 << ((i + 1) & 63); bits[j >> 6] |= 1 << (j & 63); bits[(j + 1) >> 6] |= 1 << ((j + 1) & 63); }
                    }
                    if q.end > s + 1 { q.x = q.x.wrapping_add(q.dx); live[k] = q; k += 1; }
                }
                live.truncate(k);
            }
            if any { // from one place where the cover changes to the next
                let mut sum = 0; let mut x = 0; for n in 0..bits.len() { let mut t = std::mem::take(&mut bits[n]); while t != 0 { let j = (n as i32) * 64 + t.trailing_zeros() as i32; t &= t - 1; if sum > 1 && j > x { let e = j.min(w); if e > x { each(y, x, e - x, ((sum * 255 + 128 * SUB) / (256 * SUB)) as u32); } } sum += std::mem::take(&mut acc[j as usize]); x = j; } }
            }
        }
    }
    pub fn fill(&mut self, px: &mut [u8], w: i32, h: i32, p: &[PathSegment], t: Transform, ink: &Ink, behind: bool, clip: Option<&Clip>) {
        self.load(p, t, w, h); if self.first >= self.last { return; } let (l, r) = clip.map_or((0, w), |c| (c.x0, c.x1)); let u = &mut self.used; *u = [u[0].min((self.lo.floor() as i32 - 1).max(l)), u[1].min(self.first / SUB), u[2].max((self.hi.ceil() as i32 + 1).min(r)), u[3].max((self.last - 1) / SUB + 1)]; // for whoever wants to know which part was painted
        let (y0, y1) = clip.map_or((0, h), |c| (c.y0, c.y1)); let px: &mut [[u8; 4]] = unsafe { std::slice::from_raw_parts_mut(px.as_mut_ptr() as *mut [u8; 4], px.len() / 4) };
        self.walk(false, y0, y1, |y, x, n, c| {
            let (mut x, mut e) = (x, x + n); let m = if let Some(q) = clip { x = x.max(q.x0); e = e.min(q.x1); if x >= e { return; } let o = ((y - q.y0) * (q.x1 - q.x0) - q.x0) as isize; Some(&q.m[(o + x as isize) as usize..(o + e as isize) as usize]) } else { None };
            let row = &mut px[(y * w + x) as usize..(y * w + e) as usize];
            match ink {
                Ink::Flat(s) => match m { None => run(row, *s, c, behind), Some(m) => pieces(row, m, *s, c, behind) },
                Ink::Ramp { map, r, table, .. } if r[5] < 0. && map.sx * (r[2] - r[0]) + map.ky * (r[3] - r[1]) == 0. => { // it only changes from row to row
                    let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5); let (u, v) = (map.sx * fx + map.kx * fy + map.tx, map.ky * fx + map.sy * fy + map.ty); let t = ((u - r[0]) * (r[2] - r[0]) + (v - r[1]) * (r[3] - r[1])) / r[4]; let s = table[(t.clamp(0., 1.) * 255. + 0.5) as usize]; if s[3] == 0 { return; }
                    match m { None => run(row, s, c, behind), Some(m) => pieces(row, m, s, c, behind) }
                }
                Ink::Ramp { map, r, round, table } => for (i, d) in row.iter_mut().enumerate() {
                    let c = m.map_or(c, |m| d255(c * m[i] as u32)); if c == 0 { continue; } let (fx, fy) = ((x + i as i32) as f32 + 0.5, y as f32 + 0.5); let (u, v) = (map.sx * fx + map.kx * fy + map.tx, map.ky * fx + map.sy * fy + map.ty);
                    let t = if *round { cone(r, u, v) } else { ((u - r[0]) * (r[2] - r[0]) + (v - r[1]) * (r[3] - r[1])) / r[4] }; run(std::slice::from_mut(d), table[(t.clamp(0., 1.) * 255. + 0.5) as usize], c, behind);
                },
            }
        });
    }
    /// The shape as a mask, inside another one if there is one.
    pub fn mask(&mut self, w: i32, h: i32, p: &[PathSegment], t: Transform, even_odd: bool, old: Option<&Clip>) -> Clip {
        self.load(p, t, w, h); if self.first >= self.last { return Clip::default(); } let mut c = Clip { x0: (self.lo.floor() as i32 - 1).clamp(0, w), x1: (self.hi.ceil() as i32 + 1).clamp(0, w), y0: self.first / SUB, y1: (self.last - 1) / SUB + 1, m: self.spare.pop().unwrap_or_default() };
        if let Some(o) = old { c.x0 = c.x0.max(o.x0); c.x1 = c.x1.min(o.x1); c.y0 = c.y0.max(o.y0); c.y1 = c.y1.min(o.y1); } let cw = c.x1 - c.x0; if cw <= 0 || c.y1 <= c.y0 { self.walk(even_odd, 0, 0, |_, _, _, _| {}); self.spare.push(std::mem::take(&mut c.m)); return Clip::default(); } c.m.clear(); c.m.resize((cw * (c.y1 - c.y0)) as usize, 0);
        let (x0, x1, y0, y1) = (c.x0, c.x1, c.y0, c.y1); let m = &mut c.m;
        self.walk(even_odd, y0, y1, |y, x, n, v| { let (a, b) = (x.max(x0), (x + n).min(x1)); if a >= b { return; } let i = ((y - y0) * cw - x0 + a) as usize; let row = &mut m[i..i + (b - a) as usize]; match old { None => row.fill(v as u8), Some(o) => { let k = ((y - o.y0) * (o.x1 - o.x0) - o.x0 + a) as usize; for (d, s) in row.iter_mut().zip(&o.m[k..]) { *d = d255(v * *s as u32) as u8; } } } }); c
    }
}
/// Where a point is between two circles: r = x0, y0, r0, x1, y1, r1.
fn cone(r: &[f32; 6], u: f32, v: f32) -> f32 { let (cx, cy, dr) = (r[3] - r[0], r[4] - r[1], r[5] - r[2]); let (x, y) = (u - r[0], v - r[1]); let a = cx * cx + cy * cy - dr * dr; let b = x * cx + y * cy + r[2] * dr; let c = x * x + y * y - r[2] * r[2]; if a.abs() < 1e-6 { return c / (2. * b); } let d = (b * b - a * c).max(0.).sqrt(); let (t1, t2) = ((b + d) / a, (b - d) / a); let (hi, lo) = (t1.max(t2), t1.min(t2)); if r[2] + hi * dr >= 0. { hi } else { lo } }

/// All four parts of a pixel times k / 255, rounded, two at a time.
#[inline(always)] fn dim(p: u32, k: u32) -> u32 { let a = (p & 0xff00ff) * k + 0x800080; let b = ((p >> 8) & 0xff00ff) * k + 0x800080; (((a + ((a >> 8) & 0xff00ff)) >> 8) & 0xff00ff) | ((b + ((b >> 8) & 0xff00ff)) & 0xff00ff00) }
#[inline]
fn run(row: &mut [[u8; 4]], s: [u8; 4], c: u32, behind: bool) {
    let ink = u32::from_ne_bytes(s); if behind { for d in row { let k = d255(c * (255 - d[3] as u32)); if k > 0 { *d = (u32::from_ne_bytes(*d) + dim(ink, k)).to_ne_bytes(); } } return; }
    if c == 255 && s[3] == 255 { row.fill(s); return; } if c == 0 { return; } let q = if c == 255 { ink } else { dim(ink, c) }; let k = 255 - (q >> 24); for d in row { *d = (q + dim(u32::from_ne_bytes(*d), k)).to_ne_bytes(); }
}
/// A run seen through a mask.
fn pieces(row: &mut [[u8; 4]], m: &[u8], s: [u8; 4], c: u32, behind: bool) { let mut i = 0; while i < row.len() { let k = m[i]; let mut j = i + 1; let all = [k; 16]; while j + 16 <= row.len() && m[j..j + 16] == all { j += 16; } while j < row.len() && m[j] == k { j += 1; } if k > 0 { run(&mut row[i..j], s, d255(c * k as u32), behind); } i = j; } }
