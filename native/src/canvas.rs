//! A small Canvas 2D on top of tiny-skia: just what the drawings use. The cat is drawn with it from
//! Rust (art.rs), and everything else from the same JavaScript as on the website (js/pen.js).
//! Pixels are premultiplied BGRA, the way Windows wants them: red and blue swap places in the colours.
use crate::raster::{Clip, Ink, Raster};
use std::rc::Rc;
use tiny_skia::*;

pub const TAU: f64 = std::f64::consts::TAU;
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Rgba(pub u8, pub u8, pub u8, pub f32);
impl Rgba {
    /// Ready to be laid on the picture: premultiplied, blue first.
    pub fn pre(self, alpha: f32) -> [u8; 4] { let a = (self.3 * alpha).clamp(0., 1.); [(self.2 as f32 * a + 0.5) as u8, (self.1 as f32 * a + 0.5) as u8, (self.0 as f32 * a + 0.5) as u8, (a * 255. + 0.5) as u8] }
    /// `#rrggbb`, `#fff` or `rgba(r,g,b,a)`.
    pub fn parse(s: &str) -> Rgba {
        let s = s.trim();
        if let Some(h) = s.strip_prefix('#') {
            let v = u32::from_str_radix(h, 16).unwrap_or(0);
            return if h.len() == 3 { Rgba(((v >> 8) & 15) as u8 * 17, ((v >> 4) & 15) as u8 * 17, (v & 15) as u8 * 17, 1.) } else { Rgba((v >> 16) as u8, (v >> 8) as u8, v as u8, 1.) };
        }
        let n: Vec<f32> = s.trim_start_matches(|c: char| c != '(').trim_matches(|c| c == '(' || c == ')').split(',').map(|v| v.trim().parse().unwrap_or(0.)).collect();
        if n.len() < 3 { return Rgba(0, 0, 0, 1.); }
        Rgba(n[0] as u8, n[1] as u8, n[2] as u8, n.get(3).copied().unwrap_or(1.))
    }
}
pub type Stops = Vec<(f32, Rgba)>;
#[derive(Clone)]
pub enum Fill { Solid(Rgba), Radial(Rc<([f32; 6], Stops)>), Linear(Rc<([f32; 4], Stops)>) }

fn pt(x: f64, y: f64) -> Point { Point { x: x as f32, y: y as f32 } }
/// A gradient in 256 steps.
fn table(s: &Stops, alpha: f32) -> [[u8; 4]; 256] {
    let mut i = 0; std::array::from_fn(|n| { let t = n as f32 / 255.; while i + 1 < s.len() && s[i + 1].0 < t { i += 1; } let (a, b) = (s[i], s[(i + 1).min(s.len() - 1)]); let k = if b.0 > a.0 { ((t - a.0) / (b.0 - a.0)).clamp(0., 1.) } else { 0. };
        let f = |x: u8, y: u8| x as f32 + (y as f32 - x as f32) * k; let o = (a.1 .3 + (b.1 .3 - a.1 .3) * k) * alpha; [(f(a.1 .2, b.1 .2) * o + 0.5) as u8, (f(a.1 .1, b.1 .1) * o + 0.5) as u8, (f(a.1 .0, b.1 .0) * o + 0.5) as u8, (o * 255. + 0.5) as u8] })
}
#[derive(Clone)]
struct State { tf: Transform, fill: Fill, stroke: Rgba, alpha: f32, width: f32, round: bool, over: bool, clip: Option<Rc<Clip>> }

pub struct Canvas { data: *mut u8, w: u32, h: u32, st: State, stack: Vec<State>, pb: Vec<PathSegment>, ptf: Transform, ras: Raster, kept: Vec<(Vec<PathSegment>, Transform)> }

impl Canvas {
    /// `data` has to stay where it is, with room for w x h pixels, for as long as this is used.
    pub fn new(data: *mut u8, w: u32, h: u32) -> Self {
        let st = State { tf: Transform::identity(), fill: Fill::Solid(Rgba(0, 0, 0, 1.)), stroke: Rgba(0, 0, 0, 1.), alpha: 1., width: 1., round: false, over: true, clip: None };
        Canvas { data, w, h, st, stack: vec![], pb: vec![], ptf: Transform::identity(), ras: Raster::default(), kept: vec![] }
    }
    fn px(&self) -> PixmapMut<'static> { unsafe { PixmapMut::from_bytes(std::slice::from_raw_parts_mut(self.data, (self.w * self.h * 4) as usize), self.w, self.h).unwrap() } }
    /// Another picture, with everything as new.
    pub fn target(&mut self, data: *mut u8, w: u32, h: u32) { let ras = std::mem::take(&mut self.ras); *self = Canvas::new(data, w, h); self.ras = ras; }
    /// The part that was painted since the last time somebody asked: x0, y0, x1, y1.
    pub fn used(&mut self) -> [i32; 4] { std::mem::replace(&mut self.ras.used, [i32::MAX, i32::MAX, 0, 0]) }
    pub fn wipe_part(&mut self, r: [i32; 4]) { let (w, h) = (self.w as i32, self.h as i32); let (x0, x1) = (r[0].clamp(0, w), r[2].clamp(0, w)); for y in r[1].clamp(0, h)..r[3].clamp(0, h) { if x1 > x0 { unsafe { std::ptr::write_bytes(self.data.add(((y * w + x0) * 4) as usize), 0, ((x1 - x0) * 4) as usize) } } } }
    pub fn wipe(&mut self) { unsafe { std::ptr::write_bytes(self.data, 0, (self.w * self.h * 4) as usize) } }

    pub fn save(&mut self) { self.stack.push(self.st.clone()); }
    pub fn restore(&mut self) { if let Some(s) = self.stack.pop() { let old = std::mem::replace(&mut self.st, s); if let Some(m) = old.clip { if let Ok(m) = Rc::try_unwrap(m) { if self.ras.spare.len() < 4 { self.ras.spare.push(m.m); } } } } }
    pub fn set_transform(&mut self, a: f64, b: f64, c: f64, d: f64, e: f64, f: f64) { self.st.tf = Transform::from_row(a as f32, b as f32, c as f32, d as f32, e as f32, f as f32); }
    pub fn translate(&mut self, x: f64, y: f64) { self.st.tf = self.st.tf.pre_translate(x as f32, y as f32); }
    pub fn scale(&mut self, x: f64, y: f64) { self.st.tf = self.st.tf.pre_scale(x as f32, y as f32); }
    pub fn rotate(&mut self, a: f64) { let (s, c) = (a.sin() as f32, a.cos() as f32); self.st.tf = self.st.tf.pre_concat(Transform::from_row(c, s, -s, c, 0., 0.)); }
    pub fn alpha(&mut self, a: f64) { self.st.alpha = a.clamp(0., 1.) as f32; }
    pub fn get_alpha(&self) -> f64 { self.st.alpha as f64 }
    pub fn fill_style(&mut self, f: Fill) { self.st.fill = f; }
    pub fn color(&mut self, c: Rgba) { self.st.fill = Fill::Solid(c); }
    pub fn ink(&mut self, c: Rgba, w: f64) { self.st.stroke = c; self.st.width = w as f32; }
    pub fn stroke_style(&mut self, c: Rgba) { self.st.stroke = c; }
    pub fn line_width(&mut self, w: f64) { self.st.width = w as f32; }
    pub fn round(&mut self, on: bool) { self.st.round = on; }
    pub fn behind(&mut self, on: bool) { self.st.over = !on; }

    pub fn path_save(&mut self) { let p = std::mem::take(&mut self.pb); self.kept.push((p, self.ptf)); }
    pub fn path_restore(&mut self) { if let Some((p, t)) = self.kept.pop() { self.pb = p; self.ptf = t; } }
    pub fn begin(&mut self) { self.pb.clear(); self.ptf = self.st.tf; }
    fn here(&mut self) { if self.pb.is_empty() { self.ptf = self.st.tf; } }
    pub fn move_to(&mut self, x: f64, y: f64) { self.here(); self.pb.push(PathSegment::MoveTo(pt(x, y))); }
    pub fn line_to(&mut self, x: f64, y: f64) { if self.pb.is_empty() { return self.move_to(x, y); } self.pb.push(PathSegment::LineTo(pt(x, y))); }
    pub fn quad(&mut self, a: f64, b: f64, x: f64, y: f64) { self.pb.push(PathSegment::QuadTo(pt(a, b), pt(x, y))); }
    pub fn bez(&mut self, a: f64, b: f64, c: f64, d: f64, x: f64, y: f64) { self.pb.push(PathSegment::CubicTo(pt(a, b), pt(c, d), pt(x, y))); }
    pub fn close(&mut self) { self.pb.push(PathSegment::Close); }
    pub fn circle(&mut self, x: f64, y: f64, r: f64) {
        let k = r * 0.552_284_8; self.move_to(x + r, y); self.bez(x + r, y + k, x + k, y + r, x, y + r); self.bez(x - k, y + r, x - r, y + k, x - r, y); self.bez(x - r, y - k, x - k, y - r, x, y - r); self.bez(x + k, y - r, x + r, y - k, x + r, y); self.close();
    }
    #[allow(clippy::too_many_arguments)]
    pub fn ellipse(&mut self, x: f64, y: f64, rx: f64, ry: f64, rot: f64, a0: f64, a1: f64, ccw: bool) {
        let mut d = a1 - a0; if !ccw && d >= TAU { d = TAU } else if ccw && d <= -TAU { d = -TAU } else if ccw && d > 0. { d = d.rem_euclid(TAU) - TAU } else if !ccw && d < 0. { d = d.rem_euclid(TAU) }
        let n = (d.abs() / (TAU / 4.) - 1e-9).ceil().max(1.); let (s, c) = rot.sin_cos(); let st = d / n; let k = 4. / 3. * (st / 4.).tan();
        let at = |a: f64, t: f64| { let (q, p) = a.sin_cos(); let (u, v) = (rx * (p - t * q), ry * (q + t * p)); (x + u * c - v * s, y + u * s + v * c) };
        let p = at(a0, 0.); if self.pb.is_empty() { self.move_to(p.0, p.1) } else { self.line_to(p.0, p.1) }
        for i in 0..n as i32 { let a = a0 + st * i as f64; let (p1, p2, p3) = (at(a, k), at(a + st, -k), at(a + st, 0.)); self.bez(p1.0, p1.1, p2.0, p2.1, p3.0, p3.1); }
    }
    /// A whole ellipse as a path of its own.
    pub fn ell(&mut self, x: f64, y: f64, rx: f64, ry: f64, rot: f64) { self.begin(); let (rx, ry) = (rx.max(0.01), ry.max(0.01)); let (s, c) = if rot == 0. { (0., 1.) } else { rot.sin_cos() }; let k = 0.552_284_8; let at = |u: f64, v: f64| (x + u * rx * c - v * ry * s, y + u * rx * s + v * ry * c); let p = at(1., 0.); self.move_to(p.0, p.1);
        for (a, b, e) in [((1., k), (k, 1.), (0., 1.)), ((-k, 1.), (-1., k), (-1., 0.)), ((-1., -k), (-k, -1.), (0., -1.)), ((k, -1.), (1., -k), (1., 0.))] { let (a, b, e) = (at(a.0, a.1), at(b.0, b.1), at(e.0, e.1)); self.bez(a.0, a.1, b.0, b.1, e.0, e.1); } self.close(); }
    pub fn rect(&mut self, x: f64, y: f64, w: f64, h: f64) { self.move_to(x, y); self.line_to(x + w, y); self.line_to(x + w, y + h); self.line_to(x, y + h); self.close(); }
    pub fn round_rect(&mut self, x: f64, y: f64, w: f64, h: f64, r: f64) {
        let r = r.min(w / 2.).min(h / 2.); let k = r * (1. - 0.552_284_8); self.move_to(x + r, y); self.line_to(x + w - r, y); self.bez(x + w - k, y, x + w, y + k, x + w, y + r); self.line_to(x + w, y + h - r); self.bez(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h);
        self.line_to(x + r, y + h); self.bez(x + k, y + h, x, y + h - k, x, y + h - r); self.line_to(x, y + r); self.bez(x, y + k, x + k, y, x + r, y); self.close();
    }

    fn lay(&mut self, p: &[PathSegment], tf: Transform, ink: Ink) { let (w, h) = (self.w as i32, self.h as i32); let px = unsafe { std::slice::from_raw_parts_mut(self.data, (w * h * 4) as usize) }; self.ras.fill(px, w, h, p, tf, &ink, !self.st.over, self.st.clip.as_deref()); }
    pub fn fill(&mut self) {
        let a = self.st.alpha; if a <= 0. || self.pb.is_empty() { return; } let p = std::mem::take(&mut self.pb); let tf = self.ptf; let map = tf.invert().unwrap_or_default();
        match self.st.fill.clone() {
            Fill::Solid(c) => self.lay(&p, tf, Ink::Flat(c.pre(a))),
            Fill::Radial(q) => self.lay(&p, tf, Ink::Ramp { map, r: q.0, round: true, table: &table(&q.1, a) }),
            Fill::Linear(q) => { let v = q.0; let (dx, dy) = (v[2] - v[0], v[3] - v[1]); self.lay(&p, tf, Ink::Ramp { map, r: [v[0], v[1], v[2], v[3], dx * dx + dy * dy, -1.], round: false, table: &table(&q.1, a) }) }
        }
        self.pb = p;
    }
    pub fn fill_rect(&mut self, x: f64, y: f64, w: f64, h: f64) { let old = std::mem::take(&mut self.pb); let tf = self.ptf; self.begin(); self.rect(x, y, w, h); self.fill(); self.pb = old; self.ptf = tf; }
    pub fn stroke(&mut self) {
        if self.st.alpha <= 0. || self.pb.is_empty() { return; } let mut b = PathBuilder::new(); for q in &self.pb { match *q { PathSegment::MoveTo(p) => b.move_to(p.x, p.y), PathSegment::LineTo(p) => b.line_to(p.x, p.y), PathSegment::QuadTo(a, p) => b.quad_to(a.x, a.y, p.x, p.y), PathSegment::CubicTo(a, c, p) => b.cubic_to(a.x, a.y, c.x, c.y, p.x, p.y), PathSegment::Close => b.close() } } let Some(p) = b.finish() else { return }; let tf = self.ptf; let scale = (tf.sx * tf.sy - tf.kx * tf.ky).abs().sqrt();
        let s = Stroke { width: self.st.width, line_cap: if self.st.round { LineCap::Round } else { LineCap::Butt }, line_join: if self.st.round { LineJoin::Round } else { LineJoin::Miter }, miter_limit: 10., ..Default::default() };
        let c = self.st.stroke.pre(self.st.alpha); if let Some(o) = p.stroke(&s, scale) { let o: Vec<PathSegment> = o.segments().collect(); self.lay(&o, tf, Ink::Flat(c)); }
    }
    pub fn clip(&mut self, even_odd: bool) { let (w, h) = (self.w as i32, self.h as i32); let c = self.ras.mask(w, h, &self.pb, self.ptf, even_odd, self.st.clip.as_deref()); self.st.clip = Some(Rc::new(c)); }
    pub fn image(&mut self, src: PixmapRef, tf: Transform, alpha: f32) { let q = if tf.is_translate() || tf.is_identity() { FilterQuality::Nearest } else { FilterQuality::Bilinear }; self.px().draw_pixmap(0, 0, src, &PixmapPaint { opacity: alpha.clamp(0., 1.), blend_mode: BlendMode::SourceOver, quality: q }, tf, None); }
    /// The soft shadow of a rounded box: the box, blurred three times over.
    pub fn shadow(&mut self, x: f64, y: f64, w: f64, h: f64, r: f64, soft: f64, a: f64) {
        self.begin(); self.round_rect(x, y, w, h, r); let (cw, ch) = (self.w as usize, self.h as usize); let c = self.ras.mask(cw as i32, ch as i32, &self.pb, self.ptf, false, None); let mut m = vec![0f32; cw * ch]; for y in c.y0..c.y1 { for x in c.x0..c.x1 { m[y as usize * cw + x as usize] = c.m[((y - c.y0) * (c.x1 - c.x0) + x - c.x0) as usize] as f32; } }
        let s = soft * self.ptf.sx as f64; let d = (s * 3. * (std::f64::consts::TAU).sqrt() / 4. + 0.5).floor().max(1.) as usize; let mut line = vec![]; let mut blur = |get: &mut dyn FnMut(usize) -> usize, n: usize, m: &mut [f32], shift: usize| { line.clear(); line.extend((0..n).map(|i| m[get(i)])); let mut sum = 0f32; for i in 0..n + shift { if i < n { sum += line[i]; } if i >= d { sum -= line[i - d]; } if i >= shift && i - shift < n { m[get(i - shift)] = sum / d as f32; } } };
        for k in 0..3 { let shift = if d % 2 == 1 { d / 2 } else if k == 0 { d / 2 } else if k == 1 { d / 2 - 1 } else { d / 2 }; for y in 0..ch { blur(&mut |i| y * cw + i, cw, &mut m, shift); } for x in 0..cw { blur(&mut |i| i * cw + x, ch, &mut m, shift); } }
        let px = self.pixels(); for (d, v) in px.chunks_exact_mut(4).zip(&m) { let a = v / 255. * a as f32; for (o, s) in d.iter_mut().zip([15f32, 25., 50., 255.]) { *o = (s * a + *o as f32 * (1. - a) + 0.5) as u8; } }
    }
    pub fn tf(&self) -> Transform { self.st.tf }
    pub fn fill_color(&self) -> Rgba { match &self.st.fill { Fill::Solid(c) => *c, _ => Rgba(0, 0, 0, 1.) } }
    pub fn size(&self) -> (u32, u32) { (self.w, self.h) }
    pub fn pixels(&mut self) -> &mut [u8] { unsafe { std::slice::from_raw_parts_mut(self.data, (self.w * self.h * 4) as usize) } }
}
