//! The outside of the program: its hidden windows, the tray, the hotkey, the mouse, and a clock that
//! wakes it exactly as often as there is something to see.
use crate::{app, win};
use std::{cell::{Cell, RefCell}, ptr::{null, null_mut}};
use windows_sys::{core::GUID, w, Win32::{Foundation::*, Graphics::{Dwm::*, Gdi::*}, System::{DataExchange::COPYDATASTRUCT, LibraryLoader::*, Performance::*, Power::*, RemoteDesktop::*, Threading::*}, UI::{Input::KeyboardAndMouse::*, Shell::*, WindowsAndMessaging::*}}};

pub enum Ev { Mouse(&'static str, i32, i32), Key(&'static str), Is(&'static str, String) }
thread_local! {
    static EVENTS: RefCell<Vec<Ev>> = const { RefCell::new(vec![]) }; // the windows only write down what happened; the main loop deals with it
    static GLOVE: Cell<(HWND, i32, [i32; 4])> = const { Cell::new((null_mut(), 0, [0; 4])) }; static BEFORE: Cell<HWND> = const { Cell::new(null_mut()) }; static MAIN: Cell<HWND> = const { Cell::new(null_mut()) }; static HANDS: Cell<[HCURSOR; 2]> = const { Cell::new([null_mut(); 2]) }; static TASKBAR: Cell<u32> = const { Cell::new(0) }; static IN_MENU: Cell<bool> = const { Cell::new(false) };
}
pub const CALL: u32 = WM_APP + 2; const TRAY: u32 = WM_APP + 1; pub const MAIN_CLASS: *const u16 = w!("DesktopCatMain"); const GLOVE_CLASS: *const u16 = w!("DesktopCatGlove");
pub fn push(e: Ev) { EVENTS.with(|v| v.borrow_mut().push(e)); }
fn is(k: &'static str) { push(Ev::Is(k, String::new())); }
pub fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain([0]).collect() }
pub fn main_window() -> HWND { MAIN.get() }

pub fn qpc() -> f64 { thread_local!(static F: f64 = { let mut f = 0; unsafe { QueryPerformanceFrequency(&mut f); } f as f64 / 1000. }); let mut t = 0; unsafe { QueryPerformanceCounter(&mut t); } t as f64 / F.with(|f| *f) }
/// Milliseconds; only differences mean anything.
pub fn now() -> f64 { qpc() }
pub fn log(s: &str) { eprintln!("{s}"); if let Some(d) = &app().stealth { use std::io::Write; if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(d.join("log.txt")) { let _ = writeln!(f, "{s}"); } } }

// ---- the mouse ---------------------------------------------------------------
// The cats' windows let every click through. While the cursor is over one, this small and all but
// invisible window goes under it and takes the clicks meant for the cat.
// mode: 0 away, 1 over a cat, 2 a menu is open (it covers the screen, and takes the keyboard), 3 holding, 4 over a button of the menu
pub fn glove(x: i32, y: i32, w: i32, h: i32, mode: i32) {
    if app().unseen { return; } let (g, old, was) = GLOVE.get(); if mode == 0 { if old != 0 { GLOVE.set((g, 0, [0; 4])); unsafe { ShowWindow(g, SW_HIDE); } let b = BEFORE.replace(null_mut()); if !b.is_null() { unsafe { SetForegroundWindow(b); } } } return; }
    let r = [x, y, w, h]; if old == mode && r == was { return; } GLOVE.set((g, mode, r)); unsafe { SetWindowPos(g, HWND_TOPMOST, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOSENDCHANGING | SWP_NOREDRAW); }
    let menu = |m| m == 2 || m == 4; if menu(mode) && !menu(old) { unsafe { BEFORE.set(GetForegroundWindow()); SetForegroundWindow(g); SetFocus(g); } } if menu(old) && !menu(mode) { let b = BEFORE.replace(null_mut()); if !b.is_null() { unsafe { SetForegroundWindow(b); } } } if old != mode { unsafe { SetCursor(shape(mode)); } }
}
fn shape(mode: i32) -> HCURSOR { let h = HANDS.get(); match mode { 1 => h[0], 3 => h[1], 4 => unsafe { LoadCursorW(null_mut(), IDC_HAND) }, _ => unsafe { LoadCursorW(null_mut(), IDC_ARROW) } } }
fn screen(l: LPARAM, h: HWND) -> (i32, i32) { let mut p = POINT { x: l as i16 as i32, y: (l >> 16) as i16 as i32 }; unsafe { ClientToScreen(h, &mut p); } (p.x, p.y) }
unsafe extern "system" fn glove_proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT {
    let menu = matches!(GLOVE.get().1, 2 | 4);
    match m {
        WM_LBUTTONDOWN | WM_LBUTTONDBLCLK => { let (x, y) = screen(l, h); SetCapture(h); push(Ev::Mouse("down", x, y)); 0 }
        WM_LBUTTONUP => { let (x, y) = screen(l, h); if GetCapture() == h { ReleaseCapture(); } push(Ev::Mouse("up", x, y)); 0 }
        WM_RBUTTONDOWN => { let (x, y) = screen(l, h); push(Ev::Mouse("ctx", x, y)); 0 }
        WM_CAPTURECHANGED => { if l as HWND != h { is("release"); } 0 }
        WM_SETCURSOR => { SetCursor(shape(GLOVE.get().1)); 1 }
        WM_MOUSEACTIVATE => if menu { MA_ACTIVATE as isize } else { MA_NOACTIVATE as isize },
        WM_ACTIVATE => { if wp & 0xffff == 0 && menu { BEFORE.set(null_mut()); is("blur"); } 0 }
        WM_KEYDOWN => { let k = match wp as u16 { VK_ESCAPE => "esc", VK_UP => "up", VK_DOWN => "down", VK_LEFT => "left", VK_RIGHT => "right", VK_HOME => "home", VK_END => "end", VK_RETURN | VK_SPACE => "enter", _ => "" }; if !k.is_empty() { push(Ev::Key(k)); } 0 }
        WM_ERASEBKGND => 1, _ => DefWindowProcW(h, m, wp, l),
    }
}

// ---- the tray ------------------------------------------------------------------
fn note(id: u32, tip: Option<&str>) {
    unsafe {
        let mut n: NOTIFYICONDATAW = std::mem::zeroed(); n.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32; n.hWnd = MAIN.get(); n.uID = 1; n.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP; n.uCallbackMessage = TRAY; let (cx, cy) = (GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON)); let ico = LoadImageW(GetModuleHandleW(null()), 1 as _, IMAGE_ICON, cx, cy, LR_SHARED); n.hIcon = ico as _;
        thread_local!(static TIP: RefCell<String> = const { RefCell::new(String::new()) }); if let Some(t) = tip { TIP.set(t.into()); } TIP.with(|t| { for (a, b) in n.szTip.iter_mut().take(127).zip(t.borrow().encode_utf16()) { *a = b; } }); if Shell_NotifyIconW(id, &n) == 0 && id == NIM_MODIFY { Shell_NotifyIconW(NIM_ADD, &n); }
    }
}
pub fn tip(s: &str) { if !app().unseen { note(NIM_MODIFY, Some(s)); } }
/// The menu of the tray. The cats keep going meanwhile (WM_TIMER).
pub fn popup(l: Vec<(usize, String, Option<bool>)>) -> usize {
    unsafe {
        let m = CreatePopupMenu(); for (id, s, on) in &l { if *id == 0 { AppendMenuW(m, MF_SEPARATOR, 0, null()); } else { AppendMenuW(m, MF_STRING | if *on == Some(true) { MF_CHECKED } else { 0 }, *id, wide(&s.replace('&', "&&")).as_ptr()); } }
        let h = MAIN.get(); let (x, y) = win::cursor(); SetForegroundWindow(h); SetTimer(h, 1, 10, None); IN_MENU.set(true); let id = TrackPopupMenu(m, TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_BOTTOMALIGN, x, y, 0, h, null()); IN_MENU.set(false); KillTimer(h, 1); PostMessageW(h, WM_NULL, 0, 0); DestroyMenu(m); id as usize
    }
}
unsafe extern "system" fn main_proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT {
    match m {
        TRAY => { match l as u32 { WM_LBUTTONUP => is("call"), WM_RBUTTONUP | WM_CONTEXTMENU => is("tray"), _ => {} } 0 }
        WM_HOTKEY | CALL => { is("call"); 0 }
        WM_TIMER => { if IN_MENU.get() { crate::beat(); } 0 }
        WM_DISPLAYCHANGE | WM_DPICHANGED => { is("screens"); 0 }
        WM_SETTINGCHANGE => { if wp == SPI_SETWORKAREA as usize { is("screens"); } 0 }
        WM_WTSSESSION_CHANGE => { if wp as u32 == WTS_SESSION_LOCK { push(Ev::Is("lock", "1".into())); } else if wp as u32 == WTS_SESSION_UNLOCK { push(Ev::Is("lock", "0".into())); } 0 }
        WM_POWERBROADCAST => { if wp as u32 == PBT_POWERSETTINGCHANGE { let s = &*(l as *const POWERBROADCAST_SETTING); push(Ev::Is("dark", if s.Data[0] == 0 { "1" } else { "0" }.into())); } 1 }
        WM_COPYDATA => { let c = &*(l as *const COPYDATASTRUCT); let b = std::slice::from_raw_parts(c.lpData as *const u8, c.cbData as usize); app().panel.hello(wp as HWND); push(Ev::Is("panel", String::from_utf8_lossy(b).into_owned())); 1 }
        WM_CLOSE => { is("bye"); 0 }
        WM_QUERYENDSESSION => 1, WM_ENDSESSION => { if wp != 0 { app().brain.ev("close", ""); } 0 }
        _ => { if m == TASKBAR.get() && m != 0 { if !app().unseen { note(NIM_ADD, None); } } DefWindowProcW(h, m, wp, l) }
    }
}
unsafe extern "system" fn plain_proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT { if m == WM_NCHITTEST { return HTTRANSPARENT as isize; } DefWindowProcW(h, m, wp, l) }

pub fn class(name: *const u16, f: WNDPROC) { unsafe { let c = WNDCLASSW { style: 0, lpfnWndProc: f, cbClsExtra: 0, cbWndExtra: 0, hInstance: GetModuleHandleW(null()), hIcon: null_mut(), hCursor: null_mut(), hbrBackground: null_mut(), lpszMenuName: null(), lpszClassName: name }; RegisterClassW(&c); } }
pub fn windows(stealth: bool) -> HWND {
    unsafe {
        class(MAIN_CLASS, Some(main_proc)); class(GLOVE_CLASS, Some(glove_proc)); class(crate::layers::CLASS, Some(plain_proc)); let me = GetModuleHandleW(null());
        let h = CreateWindowExW(WS_EX_TOOLWINDOW, MAIN_CLASS, w!("Desktop Cat"), WS_POPUP, 0, 0, 0, 0, null_mut(), null_mut(), me, null()); MAIN.set(h); if stealth { return h; }
        let g = CreateWindowExW(WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, GLOVE_CLASS, w!("Desktop Cat"), WS_POPUP, 0, 0, 1, 1, h, null_mut(), me, null()); SetLayeredWindowAttributes(g, 0, 1, LWA_ALPHA); GLOVE.set((g, 0, [0; 4]));
        HANDS.set([10usize, 11].map(|i| LoadCursorW(me, i as _))); TASKBAR.set(RegisterWindowMessageW(w!("TaskbarCreated"))); RegisterHotKey(h, 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, b'C' as u32); WTSRegisterSessionNotification(h, NOTIFY_FOR_THIS_SESSION);
        const DISPLAY: GUID = GUID::from_u128(0x6fe69556_704a_47a0_8f24_c28d936fda47); RegisterPowerSettingNotification(h as _, &DISPLAY, DEVICE_NOTIFY_WINDOW_HANDLE); note(NIM_ADD, Some("Desktop Cat")); h
    }
}
/// The tray menu follows the dark mode of Windows, like the menus of other programs.
pub fn dark_menus() { unsafe { let u = LoadLibraryExW(w!("uxtheme.dll"), null_mut(), LOAD_LIBRARY_SEARCH_SYSTEM32); if u.is_null() { return; } if let Some(f) = GetProcAddress(u, 135 as _) { let f: unsafe extern "system" fn(i32) -> i32 = std::mem::transmute(f); f(1); } } }
pub fn leave() { if !app().unseen { note(NIM_DELETE, None); } }

// ---- the clock -------------------------------------------------------------------
pub struct Clock { timer: HANDLE, asked: f64, vb: f64, pub period: f64 }
impl Clock {
    pub fn new() -> Clock { unsafe { let mut t = CreateWaitableTimerExW(null(), null(), CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS); if t.is_null() { t = CreateWaitableTimerExW(null(), null(), 0, TIMER_ALL_ACCESS); } Clock { timer: t, asked: 0., vb: 0., period: 1000. / 60. } } }
    /// When the screen shows its next pictures: the first refresh that is at least `ms` away.
    pub fn refresh(&mut self, t: f64, ms: f64) -> f64 {
        if t - self.asked > 1000. { self.asked = t; let mut i: DWM_TIMING_INFO = unsafe { std::mem::zeroed() }; i.cbSize = std::mem::size_of::<DWM_TIMING_INFO>() as u32; if unsafe { DwmGetCompositionTimingInfo(null_mut(), &mut i) } == 0 && i.qpcRefreshPeriod > 0 { let k = t / { let mut c = 0; unsafe { QueryPerformanceCounter(&mut c); } c as f64 }; let (vb, p) = (i.qpcVBlank, i.qpcRefreshPeriod); self.vb = vb as f64 * k; self.period = (p as f64 * k).clamp(2., 50.); } }
        self.vb + ((t + ms.max(0.5) - self.vb) / self.period - 0.02).ceil() * self.period
    }
    /// Sleeps until `at`, or until somebody wants something.
    pub fn sleep(&self, at: f64) { unsafe { let d = ((at - now()) * -10000.) as i64; if d >= 0 { return; } SetWaitableTimer(self.timer, &d, 0, None, null(), 0); MsgWaitForMultipleObjectsEx(1, &self.timer, INFINITE, QS_ALLINPUT, MWMO_INPUTAVAILABLE); } }
}
/// Lets every window have its say. False: time to go.
pub fn messages() -> bool { unsafe { let mut m: MSG = std::mem::zeroed(); while PeekMessageW(&mut m, null_mut(), 0, 0, PM_REMOVE) != 0 { if m.message == WM_QUIT { return false; } TranslateMessage(&m); DispatchMessageW(&m); } } true }
pub fn events() -> Vec<Ev> { EVENTS.with(|v| std::mem::take(&mut *v.borrow_mut())) }
#[allow(dead_code)] fn _unused(_: HDC) {}
