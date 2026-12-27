//! Words: letters as shapes, for what the cats say (z, !, ♪) and for the menu. The fonts are the ones
//! that come with Windows, looked at in place.
use crate::canvas::Canvas;
use std::{cell::RefCell, collections::HashMap, ptr::{null, null_mut}};
use ttf_parser::{gpos::{PairAdjustment, PositioningSubtable}, Face, GlyphId, OutlineBuilder, Tag};
use windows_sys::Win32::{Foundation::*, Storage::FileSystem::*, System::Memory::*};

fn map(name: &str) -> Option<&'static [u8]> { // stays mapped: it is the system's memory, not ours
    let p = format!("{}\\Fonts\\{name}", std::env::var("WINDIR").unwrap_or("C:\\Windows".into())); let p: Vec<u16> = p.encode_utf16().chain([0]).collect();
    unsafe {
        let f = CreateFileW(p.as_ptr(), GENERIC_READ, FILE_SHARE_READ, null(), OPEN_EXISTING, 0, null_mut()); if f == INVALID_HANDLE_VALUE { return None; } let mut n = 0i64; GetFileSizeEx(f, &mut n); let m = CreateFileMappingW(f, null(), PAGE_READONLY, 0, 0, null()); CloseHandle(f); if m.is_null() { return None; }
        let v = MapViewOfFile(m, FILE_MAP_READ, 0, 0, 0).Value; CloseHandle(m); if v.is_null() { None } else { Some(std::slice::from_raw_parts(v as *const u8, n as usize)) }
    }
}
fn font(name: &'static str) -> Option<Face<'static>> { thread_local!(static F: RefCell<HashMap<&'static str, Option<&'static [u8]>>> = RefCell::new(HashMap::new())); let b = F.with(|f| *f.borrow_mut().entry(name).or_insert_with(|| map(name)))?; Face::parse(b, 0).ok() }

/// Puts a letter on the path: k pixels per font unit, from x on, on the line y.
struct Pen<'a> { g: &'a mut Canvas, k: f64, x: f64, y: f64 }
impl OutlineBuilder for Pen<'_> {
    fn move_to(&mut self, x: f32, y: f32) { self.g.move_to(self.x + x as f64 * self.k, self.y - y as f64 * self.k); }
    fn line_to(&mut self, x: f32, y: f32) { self.g.line_to(self.x + x as f64 * self.k, self.y - y as f64 * self.k); }
    fn quad_to(&mut self, a: f32, b: f32, x: f32, y: f32) { let (k, x0, y0) = (self.k, self.x, self.y); self.g.quad(x0 + a as f64 * k, y0 - b as f64 * k, x0 + x as f64 * k, y0 - y as f64 * k); }
    fn curve_to(&mut self, a: f32, b: f32, c: f32, d: f32, x: f32, y: f32) { let (k, x0, y0) = (self.k, self.x, self.y); self.g.bez(x0 + a as f64 * k, y0 - b as f64 * k, x0 + c as f64 * k, y0 - d as f64 * k, x0 + x as f64 * k, y0 - y as f64 * k); }
    fn close(&mut self) { self.g.close(); }
}
/// How far under the middle of the letters' box they stand, as a part of their size.
fn middle(f: &Face) -> f64 { let (a, d) = f.tables().os2.map_or((1491., 431.), |o| (o.typographic_ascender() as f64, -o.typographic_descender() as f64)); (a - d) / (a + d) / 2. }
/// One letter as a path, `size` units high and centred on 0,0. The path is left open for a stroke and a fill.
pub fn glyph(g: &mut Canvas, ch: &str, size: f64) {
    g.begin(); let Some(c) = ch.chars().next() else { return }; let Some((f, i)) = ["seguibl.ttf", "ariblk.ttf", "arialbd.ttf", "arial.ttf", "seguisym.ttf"].iter().find_map(|n| { let f = font(n)?; let i = f.glyph_index(c)?; Some((f, i)) }) else { return };
    let k = size / f.units_per_em() as f64; let (d, ty) = (g.tf().sy as f64, g.tf().ty as f64); let y = ((middle(&f) * size * d + ty).round() - ty) / d; let mut p = Pen { g, k, x: -(f.glyph_hor_advance(i).unwrap_or(0) as f64) * k / 2., y }; f.outline_glyph(i, &mut p);
}

fn faces(weight: f64) -> Vec<Face<'static>> {
    let weight = if weight == 500. { 600. } else if weight == 650. { 700. } else { weight }; // the web picks from the weights that have a name
    let mut l = vec![]; if weight != 400. { if let Some(mut f) = font("SegUIVar.ttf") { f.set_variation(Tag::from_bytes(b"wght"), weight as f32); f.set_variation(Tag::from_bytes(b"opsz"), 10.5); l.push(f); } else { l.extend(font(if weight > 600. { "segoeuib.ttf" } else { "seguisb.ttf" })); } }
    l.extend(font("segoeui.ttf")); l.extend(font("seguisym.ttf")); l
}
fn kern(f: &Face, a: GlyphId, b: GlyphId) -> f64 {
    let Some(t) = f.tables().gpos else { return 0. }; let Some(k) = t.features.into_iter().find(|f| f.tag == Tag::from_bytes(b"kern")) else { return 0. };
    for i in k.lookup_indices { let Some(l) = t.lookups.get(i) else { continue }; for s in l.subtables.into_iter::<PositioningSubtable>() { if let PositioningSubtable::Pair(p) = s { match p {
        PairAdjustment::Format1 { coverage, sets } => if let Some((v, _)) = coverage.get(a).and_then(|i| sets.get(i)).and_then(|s| s.get(b)) { return v.x_advance as f64; },
        PairAdjustment::Format2 { coverage, classes, matrix } => if coverage.get(a).is_some() { if let Some((v, _)) = matrix.get((classes.0.get(a), classes.1.get(b))) { return v.x_advance as f64; } },
    } } } }
    0.
}
/// Walks a line of text: which letter of which font goes where. Gives its width.
fn walk(l: &[Face], s: &str, px: f64, mut each: impl FnMut(&Face, GlyphId, f64)) -> f64 {
    let mut x = 0.; let mut last: Option<(usize, GlyphId)> = None;
    for c in s.chars() { let Some((n, i)) = l.iter().enumerate().find_map(|(n, f)| f.glyph_index(c).map(|i| (n, i))) else { continue }; let f = &l[n]; let k = px / f.units_per_em() as f64; if let Some((m, j)) = last { if m == n { x += kern(f, j, i) * k; } } each(f, i, x); x += f.glyph_hor_advance(i).unwrap_or(0) as f64 * k; last = Some((n, i)); } x
}
pub fn width(s: &str, px: f64, weight: f64) -> f64 { walk(&faces(weight), s, px, |_, _, _| {}) }
/// A line of text, x on the left, y in the middle, in the current fill colour. line: how high a line is, or 0 for what the font says.
pub fn draw(g: &mut Canvas, s: &str, x: f64, y: f64, px: f64, weight: f64, line: f64) {
    let l = faces(weight); let Some(f) = l.first() else { return }; let k = px / f.units_per_em() as f64; let d = g.tf().sy as f64; let (a, b) = ((f.ascender() as f64 * k * d).round(), (-f.descender() as f64 * k * d).round()); let ty = g.tf().ty as f64; let line = if line > 0. { line * d } else { a + b }; let y = ((y * d + ty - line / 2. + a + ((line - a - b) / 2.).floor()).round() - ty) / d; g.begin();
    walk(&l, s, px, |f, i, dx| { f.outline_glyph(i, &mut Pen { g: &mut *g, k: px / f.units_per_em() as f64, x: x + dx, y }); }); g.fill();
}
