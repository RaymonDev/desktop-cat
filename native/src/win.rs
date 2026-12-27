//! The few things the cats need to know about your desktop: which windows are where, where the icons
//! are, and *when* there was input. No titles, contents or keys are ever read.
use std::{ffi::c_void, ptr::{null, null_mut}};
use windows_sys::{w, Win32::{Foundation::*, Graphics::{Dwm::*, Gdi::*}, System::{Diagnostics::Debug::ReadProcessMemory, Memory::*, Registry::*, Threading::*}, UI::{HiDpi::*, Input::KeyboardAndMouse::*, WindowsAndMessaging::*}}};

pub type R4 = [f64; 4];
fn class_is(h: HWND, l: &[&str]) -> bool { let mut b = [0u16; 128]; let n = unsafe { GetClassNameW(h, b.as_mut_ptr(), 127) } as usize; l.iter().any(|c| c.len() == n && c.encode_utf16().eq(b[..n].iter().copied())) }
const SHELL: &[&str] = &["Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Progman", "WorkerW", "Windows.UI.Core.CoreWindow", "XamlExplorerHostIslandWindow", "TopLevelWindowForOverflowXamlIsland"];
pub fn frame(h: HWND) -> Option<R4> { let mut r: RECT = unsafe { std::mem::zeroed() }; unsafe { if DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS as u32, &mut r as *mut _ as _, 16) != 0 && GetWindowRect(h, &mut r) == 0 { return None; } } Some([r.left as f64, r.top as f64, (r.right - r.left) as f64, (r.bottom - r.top) as f64]) }
fn cloaked(h: HWND) -> bool { let mut v = 0u32; unsafe { DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, &mut v as *mut _ as _, 4) == 0 && v != 0 } }
pub fn pid(h: HWND) -> u32 { let mut p = 0; if !h.is_null() { unsafe { GetWindowThreadProcessId(h, &mut p); } } p }

/// Real application windows, topmost first, in pixels: id, x, y, w, h.
pub fn list(own: u32) -> Vec<[f64; 5]> {
    let mut out = vec![]; let mut h = unsafe { GetTopWindow(null_mut()) };
    for _ in 0..2000 {
        if h.is_null() { break; } let cur = h; unsafe { h = GetWindow(cur, GW_HWNDNEXT); if IsWindowVisible(cur) == 0 || IsIconic(cur) != 0 { continue; } let ex = GetWindowLongW(cur, GWL_EXSTYLE) as u32; if (ex & WS_EX_TOOLWINDOW != 0 && ex & WS_EX_APPWINDOW == 0) || ex & WS_EX_TRANSPARENT != 0 { continue; } }
        let mut q: RECT = unsafe { std::mem::zeroed() }; unsafe { GetWindowRect(cur, &mut q); } if q.right - q.left < 140 || q.bottom - q.top < 70 { continue; } // the cheap questions first
        if pid(cur) == own || cloaked(cur) || class_is(cur, SHELL) { continue; } let Some(r) = frame(cur) else { continue }; if r[2] < 140. || r[3] < 70. { continue; } out.push([cur as usize as f64, r[0], r[1], r[2], r[3]]);
    }
    out
}
pub fn track(h: f64) -> Option<R4> { let h = h as usize as HWND; unsafe { if IsWindow(h) != 0 && IsWindowVisible(h) != 0 && IsIconic(h) == 0 && !cloaked(h) { frame(h) } else { None } } }
/// A borderless window covering a whole monitor: a game, a video, a presentation.
pub fn fullscreen(own: u32) -> Option<R4> { let h = unsafe { GetForegroundWindow() }; if h.is_null() || pid(h) == own || class_is(h, SHELL) || unsafe { GetWindowLongW(h, GWL_STYLE) } as u32 & 0xc00000 == 0xc00000 { return None; } frame(h) }
pub fn cursor() -> (i32, i32) { let mut p = POINT { x: 0, y: 0 }; unsafe { GetCursorPos(&mut p); } (p.x, p.y) }
pub fn last_input() -> u32 { let mut o = LASTINPUTINFO { cbSize: 8, dwTime: 0 }; unsafe { GetLastInputInfo(&mut o); } o.dwTime }
/// Seconds without a key or a movement.
pub fn idle() -> f64 { unsafe { (windows_sys::Win32::System::SystemInformation::GetTickCount().wrapping_sub(last_input()) / 1000) as f64 } }
/// The window you are working in, unless it is one of ours.
pub fn foreground(panel: u32) -> f64 { let h = unsafe { GetForegroundWindow() }; let p = pid(h); if h.is_null() || p == std::process::id() || (panel != 0 && p == panel) { 0. } else { h as usize as f64 } }
pub fn languages() -> String { use windows_sys::Win32::Globalization::*; let (mut n, mut c) = (0u32, 0u32); unsafe { GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut n, null_mut(), &mut c); let mut b = vec![0u16; c as usize + 1]; GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut n, b.as_mut_ptr(), &mut c); b[..c as usize].split(|v| *v == 0).filter(|v| !v.is_empty()).map(String::from_utf16_lossy).collect::<Vec<_>>().join(",") } }
/// Is the main button still down? Only asked while you are carrying something. all: any of them?
pub fn button(all: bool) -> bool { unsafe { let d = |k: i32| (GetAsyncKeyState(k) as u16 & 0x8000) != 0; if all { d(1) || d(2) || d(4) } else { d(if GetSystemMetrics(SM_SWAPBUTTON) != 0 { 2 } else { 1 }) } } }
pub fn move_cursor(x: i32, y: i32) { unsafe { SetCursorPos(x, y); } }

/// Every screen: id, rect, work area, scale, whether it is the main one.
pub fn screens() -> Vec<[f64; 11]> {
    unsafe extern "system" fn one(m: HMONITOR, _: HDC, _: *mut RECT, l: LPARAM) -> i32 {
        let mut i: MONITORINFOEXW = std::mem::zeroed(); i.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32; if GetMonitorInfoW(m, &mut i as *mut _ as _) == 0 { return 1; } let (mut dx, mut dy) = (96, 96); GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut dx, &mut dy);
        let id = i.szDevice.iter().take_while(|c| **c != 0).fold(5381u32, |h, c| h.wrapping_mul(33) ^ *c as u32); let (r, w) = (i.monitorInfo.rcMonitor, i.monitorInfo.rcWork); // the id stays the same from one day to the next
        (*(l as *mut Vec<[f64; 11]>)).push([id as f64, r.left as f64, r.top as f64, r.right as f64, r.bottom as f64, w.left as f64, w.top as f64, w.right as f64, w.bottom as f64, dx as f64 / 96., (i.monitorInfo.dwFlags & MONITORINFOF_PRIMARY != 0) as i32 as f64]); 1
    }
    let mut v: Vec<[f64; 11]> = vec![]; unsafe { EnumDisplayMonitors(null_mut(), null(), Some(one), &mut v as *mut _ as LPARAM); } v
}

// ---- desktop icons (an ordinary list view that belongs to Explorer) ---------
const COUNT: u32 = 0x1004; const SETPOS: u32 = 0x100f; const GETPOS: u32 = 0x1010; const SPACING: u32 = 0x1033; const SETSTYLE: u32 = 0x1036; const STYLE: u32 = 0x1037; const SNAP: usize = 0x80000;
pub struct Icons { lv: HWND, held: bool }
impl Icons {
    pub const fn new() -> Icons { Icons { lv: null_mut(), held: false } }
    fn find(&mut self) -> bool {
        unsafe {
            if !self.lv.is_null() && IsWindow(self.lv) != 0 { return true; } self.lv = null_mut(); let mut def = FindWindowExW(FindWindowExW(null_mut(), null_mut(), w!("Progman"), null()), null_mut(), w!("SHELLDLL_DefView"), null()); let mut q = null_mut();
            for _ in 0..64 { if !def.is_null() { break; } q = FindWindowExW(null_mut(), q, w!("WorkerW"), null()); if q.is_null() { break; } def = FindWindowExW(q, null_mut(), w!("SHELLDLL_DefView"), null()); }
            if !def.is_null() { self.lv = FindWindowExW(def, null_mut(), w!("SysListView32"), null()); } !self.lv.is_null()
        }
    }
    fn send(&self, m: u32, a: usize, b: isize) -> Option<usize> { let mut r = 0usize; if unsafe { SendMessageTimeoutW(self.lv, m, a, b, SMTO_ABORTIFHUNG, 400, &mut r) } != 0 { Some(r) } else { None } }
    pub fn usable(&mut self) -> bool { self.find() && unsafe { IsWindowVisible(self.lv) != 0 && GetWindowLongW(self.lv, GWL_STYLE) & 0x100 == 0 } } // LVS_AUTOARRANGE pins them
    fn origin(&self) -> (i32, i32) { let mut r: RECT = unsafe { std::mem::zeroed() }; unsafe { GetWindowRect(self.lv, &mut r); } (r.left, r.top) }
    /// Positions in pixels on the screen. Read-only.
    pub fn list(&mut self) -> Vec<(i32, i32)> {
        if !self.find() { return vec![]; } let n = self.send(COUNT, 0, 0).unwrap_or(0); if n == 0 || n > 400 { return vec![]; } let (l, t) = self.origin(); let mut out = vec![];
        unsafe {
            let p = OpenProcess(PROCESS_VM_OPERATION | PROCESS_VM_READ, 0, pid(self.lv)); if p.is_null() { return out; } let mem = VirtualAllocEx(p, null(), 16, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
            if !mem.is_null() { for i in 0..n { let mut b = [i32::MIN; 2]; if self.send(GETPOS, i, mem as isize).unwrap_or(0) == 0 || ReadProcessMemory(p, mem, b.as_mut_ptr() as *mut c_void, 8, null_mut()) == 0 { b = [-99999; 2]; } out.push((b[0] + l, b[1] + t)); } VirtualFreeEx(p, mem, 0, MEM_RELEASE); } CloseHandle(p);
        }
        out
    }
    /// Width of one grid cell, so a ride can end exactly on your grid.
    pub fn pitch(&mut self) -> f64 { if self.find() { (self.send(SPACING, 0, 0).unwrap_or(0) & 0xffff) as f64 } else { 0. } }
    /// "Align icons to grid" would yank a sliding icon back to its cell, so it is lifted for the length of a ride.
    pub fn hold(&mut self, on: bool) { if !self.find() { return; } if on { if !self.held && self.send(STYLE, 0, 0).unwrap_or(0) & SNAP != 0 { self.held = true; self.send(SETSTYLE, SNAP, 0); } } else if self.held { self.held = false; self.send(SETSTYLE, SNAP, SNAP as isize); } }
    pub fn place(&mut self, i: usize, x: f64, y: f64) -> bool { if !self.find() { return false; } let (l, t) = self.origin(); let (x, y) = (x.round() as i32 - l, y.round() as i32 - t); if x < 0 || y < 0 || x > 32767 || y > 32767 { return false; } self.send(SETPOS, i, ((y << 16) | (x & 0xffff)) as isize).unwrap_or(0) != 0 }
}

// ---- opening with the computer: Windows keeps the answer, so switching it off in Task Manager counts too
const RUN: *const u16 = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run"); const OKAY: *const u16 = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run"); fn name() -> *const u16 { if crate::app().stealth.is_some() { w!("Desktop Cat (test)") } else { w!("Desktop Cat") } }
fn exe() -> Vec<u16> { let p = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default(); format!("\"{p}\"").encode_utf16().chain([0]).collect() }
pub fn startup() -> bool { unsafe { let mut n = 0u32; if RegGetValueW(HKEY_CURRENT_USER, RUN, name(), RRF_RT_REG_SZ, null_mut(), null_mut(), &mut n) != 0 { return false; } let mut b = [0u8; 12]; let mut n = 12u32; if RegGetValueW(HKEY_CURRENT_USER, OKAY, name(), RRF_RT_REG_BINARY, null_mut(), b.as_mut_ptr() as _, &mut n) != 0 { return true; } b[0] & 1 == 0 } }
pub fn set_startup(on: bool) -> bool { unsafe { if on { let e = exe(); RegSetKeyValueW(HKEY_CURRENT_USER, RUN, name(), REG_SZ, e.as_ptr() as _, e.len() as u32 * 2); } else { RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN, name()); } RegDeleteKeyValueW(HKEY_CURRENT_USER, OKAY, name()); } startup() }
