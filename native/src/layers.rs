//! What you see: every cat and every toy is a tiny window of its own, as big as its picture, that
//! clicks go through. Moving one costs next to nothing, and nothing at all is spent on the rest of the screen.
use crate::canvas::Canvas;
use std::{collections::BTreeMap, ffi::c_void, ptr::null_mut};
use tiny_skia::{PixmapRef, Transform};
use windows_sys::Win32::{Foundation::*, Graphics::Gdi::*, UI::WindowsAndMessaging::*};

/// Pixels that Windows and we both can reach.
pub struct Bmp { h: HBITMAP, pub bits: *mut u8, pub w: i32, pub hgt: i32 }
impl Bmp {
    pub fn new(w: i32, hgt: i32) -> Bmp {
        let (w, hgt) = (w.clamp(1, 8192), hgt.clamp(1, 8192)); let mut bi: BITMAPINFO = unsafe { std::mem::zeroed() }; bi.bmiHeader = BITMAPINFOHEADER { biSize: 40, biWidth: w, biHeight: -hgt, biPlanes: 1, biBitCount: 32, ..bi.bmiHeader };
        let mut bits: *mut c_void = null_mut(); let h = unsafe { CreateDIBSection(null_mut(), &bi, DIB_RGB_COLORS, &mut bits, null_mut(), 0) }; assert!(!h.is_null()); Bmp { h, bits: bits as *mut u8, w, hgt }
    }
    pub fn handle(&self) -> HBITMAP { self.h }
    fn px(&self) -> PixmapRef<'static> { unsafe { PixmapRef::from_bytes(std::slice::from_raw_parts(self.bits, (self.w * self.hgt * 4) as usize), self.w as u32, self.hgt as u32).unwrap() } }
}
impl Drop for Bmp { fn drop(&mut self) { unsafe { DeleteObject(self.h as _); } } }

struct Win { h: HWND, tmp: Option<Bmp>, shown: bool }
pub struct Sprite { pub art: Bmp, ox: f64, oy: f64, d: f64, at: [f64; 6], z: i32, seq: u32, show: bool, group: u32, win: Option<Win>, fresh: bool, moved: bool, dirty: Option<[i32; 4]>, sent: bool }

pub struct Layers { dc: HDC, owner: HWND, sprites: BTreeMap<u32, Sprite>, groups: BTreeMap<u32, Win>, next: u32, order: bool, pub ox: f64, pub oy: f64, pub d: f64, pub visible: bool, pub stealth: bool, pub private: bool, spare: Vec<Win> }
pub const CLASS: *const u16 = windows_sys::w!("DesktopCatLayer");

impl Layers {
    pub fn new(owner: HWND, stealth: bool) -> Layers { Layers { dc: unsafe { CreateCompatibleDC(null_mut()) }, owner, sprites: BTreeMap::new(), groups: BTreeMap::new(), next: 1, order: false, ox: 0., oy: 0., d: 1., visible: true, stealth, private: false, spare: vec![] } }
    fn open(&mut self) -> Win {
        if let Some(w) = self.spare.pop() { return w; }
        let h = unsafe { CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, CLASS, windows_sys::w!("Desktop Cat"), WS_POPUP, 0, 0, 1, 1, self.owner, null_mut(), null_mut(), null_mut()) };
        if self.private { unsafe { SetWindowDisplayAffinity(h, WDA_EXCLUDEFROMCAPTURE); } } Win { h, tmp: None, shown: false }
    }
    fn shut(&mut self, mut w: Win) { if w.shown { unsafe { ShowWindow(w.h, SW_HIDE); } } w.shown = false; w.tmp = None; if self.spare.len() < 3 { self.spare.push(w) } else { unsafe { DestroyWindow(w.h); } } }
    pub fn set_private(&mut self, on: bool) { self.private = on; let a = if on { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE }; for w in self.sprites.values().filter_map(|s| s.win.as_ref()).chain(self.groups.values()).chain(self.spare.iter()) { unsafe { SetWindowDisplayAffinity(w.h, a); } } }
    /// A picture of w x h pixels with its handle at ox, oy. group: pictures that share one window (sparks, hearts), or 0.
    pub fn add(&mut self, w: i32, h: i32, ox: f64, oy: f64, z: i32, group: u32) -> u32 {
        let id = self.next; self.next += 1; self.order = true; self.sprites.insert(id, Sprite { art: Bmp::new(w, h), ox, oy, d: self.d, at: [0., 0., 0., 1., 1., 1.], z, seq: id, show: true, group, win: None, fresh: true, moved: true, dirty: None, sent: false }); id
    }
    pub fn drop(&mut self, id: u32) { if let Some(mut s) = self.sprites.remove(&id) { if let Some(w) = s.win.take() { self.shut(w); } } }
    pub fn get(&mut self, id: u32) -> Option<&mut Sprite> { self.sprites.get_mut(&id) }
    /// Another size for the same picture.
    pub fn resize(&mut self, id: u32, w: i32, h: i32, ox: f64, oy: f64) { let d = self.d; if let Some(s) = self.sprites.get_mut(&id) { if s.art.w != w || s.art.hgt != h { s.art = Bmp::new(w, h); s.dirty = None; s.sent = false; } s.ox = ox; s.oy = oy; s.d = d; s.fresh = true; } }
    pub fn painted(&mut self, id: u32) { if let Some(s) = self.sprites.get_mut(&id) { s.fresh = true; s.dirty = None; } }
    /// Only this part of the picture is new.
    pub fn painted_part(&mut self, id: u32, r: [i32; 4]) { if let Some(s) = self.sprites.get_mut(&id) { let whole = s.fresh && s.dirty.is_none(); s.dirty = if whole || !s.sent { None } else { let d = s.dirty.unwrap_or(r); Some([d[0].min(r[0]), d[1].min(r[1]), d[2].max(r[2]), d[3].max(r[3])]) }; s.fresh = true; } }
    pub fn put(&mut self, id: u32, at: [f64; 6]) { if let Some(s) = self.sprites.get_mut(&id) { if s.at != at { s.at = at; s.moved = true; } } }
    pub fn set_z(&mut self, id: u32, z: i32) { if let Some(s) = self.sprites.get_mut(&id) { if s.z != z { s.z = z; self.order = true; } } }
    pub fn set_show(&mut self, id: u32, on: bool) { if let Some(s) = self.sprites.get_mut(&id) { if s.show != on { s.show = on; s.moved = true; } } }
    pub fn moved_all(&mut self) { for s in self.sprites.values_mut() { s.moved = true; } }
    pub fn count(&self) -> usize { self.sprites.values().filter(|s| s.win.as_ref().is_some_and(|w| w.shown)).count() + self.groups.len() }

    /// Hands a picture to Windows: where, how big, and how solid.
    fn present(dc: HDC, w: &mut Win, bmp: &Bmp, x: i32, y: i32, cx: i32, cy: i32, a: f64, stealth: bool, part: Option<[i32; 4]>) {
        unsafe {
            let old = SelectObject(dc, bmp.h as _); let blend = BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: (a.clamp(0., 1.) * 255.).round() as u8, AlphaFormat: AC_SRC_ALPHA as u8 };
            let r = part.map(|r| RECT { left: r[0].max(0), top: r[1].max(0), right: r[2].min(cx), bottom: r[3].min(cy) }); let (at, size, from) = (POINT { x, y }, SIZE { cx, cy }, POINT { x: 0, y: 0 });
            let info = UPDATELAYEREDWINDOWINFO { cbSize: std::mem::size_of::<UPDATELAYEREDWINDOWINFO>() as u32, hdcDst: null_mut(), pptDst: &at, psize: &size, hdcSrc: dc, pptSrc: &from, crKey: 0, pblend: &blend, dwFlags: ULW_ALPHA, prcDirty: r.as_ref().map_or(std::ptr::null(), |r| r) }; UpdateLayeredWindowIndirect(w.h, &info); SelectObject(dc, old);
            if !w.shown { w.shown = true; if !stealth { ShowWindow(w.h, SW_SHOWNOACTIVATE); } }
        }
    }
    fn matrix(s: &Sprite, d: f64) -> Transform { // art pixels → stage pixels
        let k = d / s.d; let (sn, cs) = s.at[2].sin_cos(); let (sx, sy) = (s.at[3] * k, s.at[4] * k); let (a, b, c, e) = (cs * sx, sn * sx, -sn * sy, cs * sy);
        Transform::from_row(a as f32, b as f32, c as f32, e as f32, (s.at[0] * d - a * s.ox - c * s.oy) as f32, (s.at[1] * d - b * s.ox - e * s.oy) as f32)
    }
    fn bounds(s: &Sprite, t: &Transform) -> [f32; 4] {
        let (w, h) = (s.art.w as f32, s.art.hgt as f32); let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
        for (x, y) in [(0., 0.), (w, 0.), (0., h), (w, h)] { let (px, py) = (t.sx * x + t.kx * y + t.tx, t.ky * x + t.sy * y + t.ty); b = [b[0].min(px), b[1].min(py), b[2].max(px), b[3].max(py)]; } b
    }
    /// Draws pictures onto one spare bitmap, and that one onto the screen.
    fn compose(&self, w: &mut Win, l: &[(&Sprite, Transform)]) {
        let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN]; for (s, t) in l { let q = Self::bounds(s, t); b = [b[0].min(q[0]), b[1].min(q[1]), b[2].max(q[2]), b[3].max(q[3])]; }
        let (x, y) = (b[0].floor() - 1., b[1].floor() - 1.); let (cx, cy) = (((b[2] - x).ceil() as i32 + 1).clamp(1, 4096), ((b[3] - y).ceil() as i32 + 1).clamp(1, 4096));
        if w.tmp.as_ref().is_none_or(|t| t.w < cx || t.hgt < cy) { let (ow, oh) = w.tmp.as_ref().map_or((0, 0), |t| (t.w, t.hgt)); w.tmp = Some(Bmp::new((cx + 15).max(ow) & !7, (cy + 15).max(oh) & !7)); }
        let t = w.tmp.as_ref().unwrap(); let mut c = Canvas::new(t.bits, t.w as u32, t.hgt as u32); c.wipe(); for (s, m) in l { let mut m = *m; m.tx -= x; m.ty -= y; c.image(s.art.px(), m, s.at[5] as f32); }
        let t = w.tmp.take().unwrap(); Self::present(self.dc, w, &t, self.ox as i32 + x as i32, self.oy as i32 + y as i32, cx, cy, 1., self.stealth, None); w.tmp = Some(t);
    }
    /// Everything that changed since last time.
    pub fn commit(&mut self) {
        let ids: Vec<u32> = self.sprites.iter().filter(|(_, s)| s.group == 0 && (s.fresh || s.moved)).map(|(k, _)| *k).collect();
        for id in ids {
            let mut s = self.sprites.remove(&id).unwrap(); let fresh = std::mem::take(&mut s.fresh); s.moved = false; let on = s.show && self.visible && s.at[5] > 0.004 && s.at[3].abs() > 0.004;
            if on {
                let mut w = match s.win.take() { Some(w) => w, None => { self.order = true; self.open() } };
                if s.at[2] == 0. && s.at[3] == 1. && s.at[4] == 1. && s.d == self.d {
                    let (x, y) = ((self.ox + s.at[0] * self.d - s.ox).round() as i32, (self.oy + s.at[1] * self.d - s.oy).round() as i32);
                    if !fresh && s.sent && w.shown && s.at[5] == 1. { let at = POINT { x, y }; unsafe { UpdateLayeredWindow(w.h, null_mut(), &at, std::ptr::null(), null_mut(), std::ptr::null(), 0, std::ptr::null(), 0); } } else { let part = if s.sent && w.shown { s.dirty } else { None }; Self::present(self.dc, &mut w, &s.art, x, y, s.art.w, s.art.hgt, s.at[5], self.stealth, part); }
                    w.tmp = None; s.sent = s.at[5] == 1.; s.dirty = None;
                }
                else { let m = Self::matrix(&s, self.d); self.compose(&mut w, &[(&s, m)]); s.sent = false; }
                s.win = Some(w);
            } else if let Some(w) = &mut s.win { if w.shown { w.shown = false; s.sent = false; unsafe { ShowWindow(w.h, SW_HIDE); } } }
            self.sprites.insert(id, s);
        }
        let mut by: BTreeMap<u32, Vec<u32>> = BTreeMap::new(); for (k, s) in &self.sprites { if s.group > 0 && s.show { by.entry(s.group).or_default().push(*k); } }
        for (g, l) in &by {
            if !self.visible { continue; } let mut w = match self.groups.remove(g) { Some(w) => w, None => { self.order = true; self.open() } };
            let l: Vec<_> = l.iter().map(|k| { let s = &self.sprites[k]; (s, Self::matrix(s, self.d)) }).filter(|(s, _)| s.at[3] > 0.004).collect(); if !l.is_empty() { self.compose(&mut w, &l); } self.groups.insert(*g, w);
        }
        let old: Vec<u32> = self.groups.keys().filter(|g| !self.visible || !by.contains_key(g)).copied().collect(); for g in old { let w = self.groups.remove(&g).unwrap(); self.shut(w); }
        if self.order { self.order = false; self.stack(); }
    }
    /// Who is in front of whom.
    pub fn stack(&mut self) {
        let mut l: Vec<(i32, u32, HWND)> = self.sprites.values().filter_map(|s| s.win.as_ref().map(|w| (s.z, s.seq, w.h))).collect(); l.extend(self.groups.iter().map(|(g, w)| (9, u32::MAX - 9 + g % 8, w.h))); l.sort_by_key(|q| std::cmp::Reverse((q.0, q.1)));
        let mut after = HWND_TOPMOST; for (_, _, h) in l { unsafe { SetWindowPos(h, after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_NOSENDCHANGING); } after = h; }
    }
    /// For tests: everything on one picture, the way it would look on the screen.
    pub fn snapshot(&self, w: u32, h: u32) -> Vec<u8> {
        let mut buf = vec![0u8; (w * h * 4) as usize]; let mut c = Canvas::new(buf.as_mut_ptr(), w, h); let mut l: Vec<&Sprite> = self.sprites.values().filter(|s| s.show).collect(); l.sort_by_key(|s| (s.z, s.seq));
        for s in l { let mut m = Self::matrix(s, self.d); if m.is_translate() && s.group == 0 { m.tx = (m.tx + 0.001).round(); m.ty = (m.ty + 0.001).round(); } c.image(s.art.px(), m, s.at[5] as f32); } for p in buf.chunks_exact_mut(4) { p.swap(0, 2); } buf
    }
}
