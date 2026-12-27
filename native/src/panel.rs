//! The window with everything there is to choose. It is the same web page as on Mac and on Linux
//! (src/renderer/panel/), shown by the web component that Windows itself brings, in another copy of
//! this program (`--panel`) that is only there while you have the window open. The two talk with
//! WM_COPYDATA, in JSON; js/main.js has the other end.
use crate::{canvas::{Canvas, Rgba}, shell::{class, wide}, win};
use std::{cell::RefCell, os::windows::process::CommandExt, path::PathBuf, process::{Child, Command}, ptr::{null, null_mut}};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{core::{Interface, HSTRING, PWSTR}, Win32::{System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED}, UI::Shell::{Common::COMDLG_FILTERSPEC, FileSaveDialog, FOLDERID_Pictures, IFileSaveDialog, IShellItem, SHCreateMemStream, SHGetKnownFolderItem, KF_FLAG_DEFAULT, SIGDN_FILESYSPATH}}};
use windows_sys::{w, Win32::{Foundation::*, Graphics::{Dwm::*, Gdi::*}, System::{DataExchange::COPYDATASTRUCT, LibraryLoader::GetModuleHandleW, Threading::GetCurrentProcessId}, UI::{HiDpi::*, Input::KeyboardAndMouse::*, Shell::{SetCurrentProcessExplicitAppUserModelID, ShellExecuteW}, WindowsAndMessaging::*}}};

// ---- the cats' side ------------------------------------------------------------
#[derive(Default)]
pub struct Panel { h: usize, job: Option<Child>, page: Option<String> }
impl Panel {
    pub fn pid(&self) -> u32 { if self.is_open() { self.job.as_ref().map_or(0, |j| j.id()) } else { 0 } }
    pub fn is_open(&self) -> bool { self.h != 0 && unsafe { IsWindow(self.h as HWND) != 0 } }
    /// Opens it, or brings it to the front. page: where to, or nothing to leave it where it is.
    pub fn open(&mut self, page: &str, lang: &str) {
        if let Some(j) = &mut self.job { if matches!(j.try_wait(), Ok(None)) { unsafe { AllowSetForegroundWindow(j.id()); } if self.is_open() { self.tell(&format!("!{page}")); } else { self.page = Some(page.into()); } return; } }
        self.h = 0; self.page = None; let Ok(exe) = std::env::current_exe() else { return }; let args = ["--panel", if page.is_empty() { "cats" } else { page }, lang, &(crate::shell::main_window() as usize).to_string()].map(String::from);
        self.job = Command::new(exe).args(args).creation_flags(0x0800_0000).spawn().ok(); if let Some(j) = &self.job { unsafe { AllowSetForegroundWindow(j.id()); } }
    }
    pub fn tell(&self, s: &str) { if self.is_open() { send(self.h as HWND, crate::shell::main_window(), s); } }
    /// It said something, so there it is.
    pub fn hello(&mut self, h: HWND) { if self.h != h as usize { self.h = h as usize; if let Some(p) = self.page.take() { self.tell(&format!("!{p}")); } } }
    pub fn close(&mut self) { if self.is_open() { unsafe { PostMessageW(self.h as HWND, WM_CLOSE, 0, 0); } } }
}
fn send(to: HWND, from: HWND, s: &str) { let c = COPYDATASTRUCT { dwData: 1, cbData: s.len() as u32, lpData: s.as_ptr() as _ }; let mut r = 0; unsafe { SendMessageTimeoutW(to, WM_COPYDATA, from as WPARAM, &c as *const _ as LPARAM, SMTO_ABORTIFHUNG, 2000, &mut r); } }

// ---- the window's side ----------------------------------------------------------
const HOME: &str = "https://desktopcat.example/"; // never leaves this program: every request is answered below
const FILES: [(&str, &str, &[u8]); 3] = [("panel.html", "text/html; charset=utf-8", include_bytes!("../../build/panel.html")), ("panel.css", "text/css; charset=utf-8", include_bytes!("../../build/panel.css")), ("panel.js", "text/javascript; charset=utf-8", include_bytes!("../../build/panel.js"))];
const BRIDGE: &str = r#"(() => { const W = chrome.webview, on = {}, late = {}, wait = new Map(), post = (s) => W.postMessage(s); let n = 0;
  W.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.re) { wait.get(m.re)?.(m.d); wait.delete(m.re); } else if (on[m.ch]) for (const f of on[m.ch]) f(m.d); else late[m.ch] = m; });
  const ask = (k, s) => new Promise((r) => { wait.set(++n, r); post(k + s(n)); });
  window.desk = {
    on(ch, f) { (on[ch] ||= []).push(f); const m = late[ch]; delete late[ch]; if (m) setTimeout(f, 0, m.d); if (ch === 'status') post('m{"ch":"hello"}'); if (ch === 'page') setTimeout(post, 0, 'v'); },
    send(ch, d) { post(ch === 'site' ? 's' : 'm' + JSON.stringify({ ch, d })); },
    ask(ch, d) {
      if (ch !== 'photo') return ask('m', (i) => JSON.stringify({ ask: i, ch, d })); const png = new Blob([d.data], { type: 'image/png' });
      if (d.how === 'copy') return navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(() => true, () => false);
      return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(png); }).then((s) => ask('p', (i) => i + '\n' + d.name + '\n' + s.slice(s.indexOf(',') + 1)));
    },
  }; })();"#;

struct Win { h: HWND, main: HWND, buttons: HWND, edge: HWND, min: (f64, f64), hot: i32, down: i32, web: Option<(ICoreWebView2Controller, ICoreWebView2)>, stealth: bool, shown: bool }
thread_local!(static WIN: RefCell<Option<Win>> = const { RefCell::new(None) });
fn with<T>(f: impl FnOnce(&mut Win) -> T) -> Option<T> { WIN.with(|w| w.try_borrow_mut().ok()?.as_mut().map(f)) }
fn web() -> Option<(ICoreWebView2Controller, ICoreWebView2)> { with(|w| w.web.clone()).flatten() }
fn scale(h: HWND) -> f64 { unsafe { GetDpiForWindow(h) as f64 / 96. } }
/// How far the frame reaches out around what you see: left and right, bottom.
fn frame(dpi: u32) -> (i32, i32) { let mut r: RECT = unsafe { std::mem::zeroed() }; unsafe { AdjustWindowRectExForDpi(&mut r, WS_OVERLAPPEDWINDOW, 0, 0, dpi); } (r.right, r.bottom) }

/// The three buttons, in whole pixels: where each starts and ends, seen from the left of the window.
fn spots(cw: i32, s: f64) -> [(i32, i32); 3] { let ow = (cw as f64 / s - 1e-6).ceil(); [3., 2., 1.].map(|k| { let x = ((ow - 46. * k) * s + 0.5).floor(); let gap = if k == 1. { 0. } else { s.floor() }; ((x + gap) as i32, (x + (46. * s).ceil()) as i32) }) }
fn layout() {
    let Some((h, b, e)) = with(|w| (w.h, w.buttons, w.edge)) else { return }; let mut r: RECT = unsafe { std::mem::zeroed() }; unsafe { GetClientRect(h, &mut r); } let s = scale(h); let left = spots(r.right, s)[0].0; let high = (39. * s).floor() as i32;
    if let Some((c, _)) = web() { unsafe { let _ = c.SetBounds(windows::Win32::Foundation::RECT { left: 0, top: 0, right: r.right, bottom: r.bottom }); let _ = c.SetIsVisible(IsIconic(h) == 0); } }
    unsafe { SetWindowPos(b, HWND_TOP, left, 0, r.right - left, high, SWP_NOACTIVATE); InvalidateRect(b, null(), 0); SetWindowPos(e, HWND_TOP, 0, 0, left, if IsZoomed(h) != 0 { 0 } else { (4. * s) as i32 }, SWP_NOACTIVATE); }
}
unsafe extern "system" fn window_proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT {
    match m {
        WM_NCCALCSIZE if wp != 0 => { let p = &mut *(l as *mut NCCALCSIZE_PARAMS); let top = p.rgrc[0].top; let r = DefWindowProcW(h, m, wp, l); if r != 0 { return r; } let d = GetDpiForWindow(h); p.rgrc[0].top = top + if IsZoomed(h) != 0 { GetSystemMetricsForDpi(SM_CYSIZEFRAME, d) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, d) } else { 0 }; 0 }
        WM_GETMINMAXINFO => { let d = GetDpiForWindow(h); let (x, y) = frame(d); if let Some((a, b)) = with(|w| w.min) { let i = &mut *(l as *mut MINMAXINFO); let s = d as f64 / 96.; i.ptMinTrackSize = POINT { x: (a * s) as i32 + x * 2, y: (b * s) as i32 + y }; } 0 }
        WM_SIZE => { layout(); 0 }
        WM_MOVE => { if let Some((c, _)) = web() { let _ = c.NotifyParentWindowPositionChanged(); } 0 }
        WM_DPICHANGED => { let r = &*(l as *const RECT); SetWindowPos(h, null_mut(), r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE); 0 }
        WM_SETFOCUS => { if let Some((c, _)) = web() { let _ = c.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC); } 0 }
        WM_ERASEBKGND => { let mut r: RECT = std::mem::zeroed(); GetClientRect(h, &mut r); let b = CreateSolidBrush(0xe9f6fd); FillRect(wp as HDC, &r, b); DeleteObject(b as _); 1 }
        WM_SETTINGCHANGE => { dark(h); 0 }
        WM_COPYDATA => { // from the cats: JSON for the page, or !page to come to the front
            let c = &*(l as *const COPYDATASTRUCT); let s = String::from_utf8_lossy(std::slice::from_raw_parts(c.lpData as *const u8, c.cbData as usize)).into_owned(); let page = s.strip_prefix('!').map(String::from); if page.is_some() { PostMessageW(h, WM_APP, 0, 0); }
            let s = match page { Some(p) if p.is_empty() => return 1, Some(p) => format!("{{\"ch\":\"page\",\"d\":\"{}\"}}", p.replace(['"', '\\'], "")), None => s }; if let Some((_, v)) = web() { let _ = v.PostWebMessageAsString(&HSTRING::from(s)); } 1
        }
        WM_APP => { if IsIconic(h) != 0 { ShowWindow(h, SW_RESTORE); } if with(|w| w.stealth) == Some(false) { SetForegroundWindow(h); } 0 }
        WM_TIMER => { if wp == 2 { KillTimer(h, 2); show(h); } else if with(|w| IsWindow(w.main)) == Some(0) { DestroyWindow(h); } 0 } // no cats, no window
        WM_CLOSE => { DestroyWindow(h); 0 }
        WM_DESTROY => { ShowWindow(h, SW_HIDE); if let Some((c, _)) = web() { let _ = c.Close(); } PostQuitMessage(0); 0 }
        _ => DefWindowProcW(h, m, wp, l),
    }
}
fn show(h: HWND) { let Some((was, stealth)) = with(|w| (std::mem::replace(&mut w.shown, true), w.stealth)) else { return }; if was { return; } unsafe { ShowWindow(h, if stealth { SW_SHOWNOACTIVATE } else { SW_SHOW }); if !stealth { SetForegroundWindow(h); SetFocus(h); } } }
/// The thin line around the window goes with the rest of Windows.
fn dark(h: HWND) { use windows_sys::Win32::System::Registry::*; let (mut v, mut n) = (1u32, 4u32); unsafe { RegGetValueW(HKEY_CURRENT_USER, w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"), w!("AppsUseLightTheme"), RRF_RT_REG_DWORD, null_mut(), &mut v as *mut _ as _, &mut n); let on = (v == 0) as i32; DwmSetWindowAttribute(h, DWMWA_USE_IMMERSIVE_DARK_MODE as u32, &on as *const _ as _, 4); } }

/// Over the top edge, where the page would otherwise get the mouse: pull to resize.
unsafe extern "system" fn edge_proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT {
    match m { WM_NCHITTEST => { let mut r: RECT = std::mem::zeroed(); GetWindowRect(h, &mut r); if (l as i16 as i32) < r.left + 12 { HTTOPLEFT as isize } else { HTTOP as isize } } WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => { let p = GetParent(h); SendMessageW(p, m, wp, l) } _ => DefWindowProcW(h, m, wp, l) }
}
const NONE: i32 = -1;
unsafe extern "system" fn buttons_proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT {
    let p = GetParent(h); let which = |x: i32| { let mut r: RECT = std::mem::zeroed(); GetClientRect(p, &mut r); let mut o = POINT { x: 0, y: 0 }; ClientToScreen(p, &mut o); let q = spots(r.right, scale(p)); let x = x - o.x; if x < q[0].1 { 0 } else if x < q[1].1 { 1 } else { 2 } };
    let code = |i: i32| match i { 0 => HTMINBUTTON, 1 => HTMAXBUTTON, _ => HTCLOSE } as isize; let of = |w: WPARAM| match w as u32 { HTMINBUTTON => 0, HTMAXBUTTON => 1, HTCLOSE => 2, _ => NONE }; let set = |hot: Option<i32>, down: Option<i32>| { if with(|w| { let old = (w.hot, w.down); if let Some(v) = hot { w.hot = v; } if let Some(v) = down { w.down = v; } old != (w.hot, w.down) }) == Some(true) { InvalidateRect(h, null(), 0); } };
    match m {
        WM_NCHITTEST => { let mut r: RECT = std::mem::zeroed(); GetWindowRect(h, &mut r); if IsZoomed(p) == 0 && ((l >> 16) as i16 as i32) < r.top + scale(p) as i32 { return HTTOP as isize; } code(which(l as i16 as i32)) }
        WM_NCMOUSEMOVE => { let i = of(wp); set(Some(i), if with(|w| w.down != i) == Some(true) { Some(NONE) } else { None }); let mut t = TRACKMOUSEEVENT { cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32, dwFlags: TME_LEAVE | TME_NONCLIENT, hwndTrack: h, dwHoverTime: 0 }; TrackMouseEvent(&mut t); 0 }
        WM_NCMOUSELEAVE => { set(Some(NONE), Some(NONE)); 0 }
        WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => { if of(wp) == NONE { return SendMessageW(p, WM_NCLBUTTONDOWN, wp, l); } set(Some(of(wp)), Some(of(wp))); 0 }
        WM_NCLBUTTONUP => { let i = of(wp); let go = with(|w| w.down == i && i != NONE) == Some(true); set(None, Some(NONE)); if go { set(Some(NONE), None); PostMessageW(p, WM_SYSCOMMAND, match i { 0 => SC_MINIMIZE, 1 => if IsZoomed(p) != 0 { SC_RESTORE } else { SC_MAXIMIZE }, _ => SC_CLOSE } as usize, l); } 0 }
        WM_PAINT => { let mut ps: PAINTSTRUCT = std::mem::zeroed(); let dc = BeginPaint(h, &mut ps); draw(h, p, dc); EndPaint(h, &ps); 0 }
        WM_ERASEBKGND => 1, _ => DefWindowProcW(h, m, wp, l),
    }
}
/// The same three as everywhere else in Windows, in the colours of the page.
unsafe fn draw(h: HWND, p: HWND, dc: HDC) {
    let (mut r, mut c): (RECT, RECT) = std::mem::zeroed(); GetClientRect(h, &mut r); GetClientRect(p, &mut c); let (w, hh) = (r.right, r.bottom); if w < 1 || hh < 1 { return; } let mut px = vec![0u32; (w * hh) as usize]; let mut g = Canvas::new(px.as_mut_ptr() as *mut u8, w as u32, hh as u32); let s = scale(p); let q = spots(c.right, s); let left = q[0].0; let (hot, down) = with(|w| (w.hot, w.down)).unwrap_or((NONE, NONE));
    g.color(Rgba(0xf5, 0xe8, 0xd0, 1.)); g.fill_rect(0., 0., w as f64, hh as f64); let n = (10. * s + 0.5).floor() as i32; let st = s.floor().max(1.); let y0 = ((40. * s).floor() as i32 - n) / 2; let big = IsZoomed(p) != 0;
    for (i, (a, b)) in q.iter().enumerate() {
        let i = i as i32; let (x, wide) = (a - left, b - a); let (on, press) = (hot == i, down == i); let ink = if i == 2 && on { Rgba(255, 255, 255, 1.) } else { Rgba(0x4a, 0x2c, 0x1e, 1.) };
        if on || press { g.color(if i == 2 { Rgba(0xe8, 0x11, 0x23, if press { 152. / 255. } else { 1. }) } else { Rgba(0x20, 0x21, 0x24, if press { 66. / 255. } else { 34. / 255. }) }); g.fill_rect(x as f64, 0., wide as f64, hh as f64); }
        let (x, y, k) = ((x + (wide - n) / 2) as f64, y0 as f64, n as f64); g.color(ink); g.ink(ink, st); let soft = if s.fract() != 0. { 0.75 } else { 0. };
        match i {
            0 => g.fill_rect(x, y + (n / 2) as f64, k, st),
            1 if !big => { let e = st / 2.; g.begin(); g.round_rect(x - soft + e, y + e, k - st, k - st, 1.5 * s); g.stroke(); }
            1 => { let (e, o) = (st / 2., (2. * s).floor()); g.begin(); g.round_rect(x - soft + e, y + o + e, k - o - st, k - o - st, 1.5 * s); g.stroke(); g.begin(); let (l, t, r, b, c) = (x - soft + o + s, y + e, x - soft + k - e, y + k - o - s, 2.5 * s); g.move_to(l, t); g.line_to(r - c, t); g.quad(r, t, r, t + c); g.line_to(r, b); g.stroke(); }
            _ => for j in 0..n { let j2 = j as f64; let thick = if n % 2 == 1 && j > 1 { 1. } else { 0. }; g.fill_rect(x + j2 - thick, y + j2, st + thick, 1.); g.fill_rect(x + k - st - j2, y + j2, st, 1.); },
        }
    }
    let mut bi: BITMAPINFO = std::mem::zeroed(); bi.bmiHeader = BITMAPINFOHEADER { biSize: 40, biWidth: w, biHeight: -hh, biPlanes: 1, biBitCount: 32, ..bi.bmiHeader }; SetDIBitsToDevice(dc, 0, 0, w as u32, hh as u32, 0, 0, 0, hh as u32, px.as_ptr() as _, &bi, DIB_RGB_COLORS);
}

fn text(f: impl FnOnce(*mut PWSTR) -> windows::core::Result<()>) -> String { let mut p = PWSTR::null(); match f(&mut p) { Ok(()) => take_pwstr(p), Err(_) => String::new() } }
fn base64(s: &str) -> Vec<u8> { let mut out = Vec::with_capacity(s.len() / 4 * 3); let (mut b, mut n) = (0u32, 0); for c in s.bytes() { let v = match c { b'A'..=b'Z' => c - b'A', b'a'..=b'z' => c - b'a' + 26, b'0'..=b'9' => c - b'0' + 52, b'+' => 62, b'/' => 63, _ => continue }; b = b << 6 | v as u32; n += 6; if n >= 8 { n -= 8; out.push((b >> n) as u8); } } out }
/// A picture of your cats, only where you say.
fn save(h: HWND, name: &str, png: &[u8]) -> bool {
    unsafe {
        let Ok(d) = CoCreateInstance::<_, IFileSaveDialog>(&FileSaveDialog, None, CLSCTX_INPROC_SERVER) else { return false }; let kinds = [COMDLG_FILTERSPEC { pszName: windows::core::w!("PNG"), pszSpec: windows::core::w!("*.png") }]; let _ = d.SetFileTypes(&kinds); let _ = d.SetDefaultExtension(windows::core::w!("png")); let _ = d.SetFileName(&HSTRING::from(format!("{name}.png")));
        if let Ok(f) = SHGetKnownFolderItem::<IShellItem>(&FOLDERID_Pictures, KF_FLAG_DEFAULT, None) { let _ = d.SetFolder(&f); } if d.Show(Some(windows::Win32::Foundation::HWND(h as _))).is_err() { return false; }
        let Ok(p) = d.GetResult().and_then(|i| i.GetDisplayName(SIGDN_FILESYSPATH)) else { return false }; std::fs::write(take_pwstr(p), png).is_ok()
    }
}
/// What the page says: m, for the cats; s, the website; p, a picture to keep; v, there is something to see.
fn said(s: &str) {
    let Some((h, main)) = with(|w| (w.h, w.main)) else { return }; let (k, s) = s.split_at(s.chars().next().map_or(0, |c| c.len_utf8()));
    match k {
        "m" => send(main, h, s), "v" => show(h), "s" => unsafe { ShellExecuteW(h, null(), w!("https://github.com/RaymonDev/desktop-cat"), null(), null(), SW_SHOWNORMAL); },
        "p" => { let mut l = s.splitn(3, '\n'); if let (Some(id), Some(name), Some(d)) = (l.next(), l.next(), l.next()) { let ok = save(h, name, &base64(d)); if let (Ok(id), Some((_, v))) = (id.parse::<u32>(), web()) { let _ = unsafe { v.PostWebMessageAsString(&HSTRING::from(format!("{{\"re\":{id},\"d\":{ok}}}"))) }; } } }
        _ => {}
    }
}
fn open(h: HWND, dir: PathBuf, lang: &str, page: &str) -> Result<()> {
    // Left alone, WebView2 phones Microsoft by itself. Everything here comes from inside this program, so it gets no way out.
    let args = "--disable-gpu --in-process-gpu --renderer-process-limit=1 --disable-background-networking --disable-component-update --disable-domain-reliability --disable-sync --no-pings --proxy-server=127.0.0.1:9 --host-resolver-rules=\"MAP * ~NOTFOUND\" --disable-features=DnsOverHttps,AsyncDns,msSmartScreenProtection,msWebOOUI,msPdfOOUI,Translate,MediaRouter,SpareRendererForSitePerProcess,CalculateNativeWinOcclusion --js-flags=--max-old-space-size=64"; let (dir, lang) = (HSTRING::from(dir.as_os_str()), lang.to_string());
    let (tx, rx) = std::sync::mpsc::channel(); CreateCoreWebView2EnvironmentCompletedHandler::wait_for_async_operation(Box::new(move |done| unsafe { let o = CoreWebView2EnvironmentOptions::default(); o.set_additional_browser_arguments(args.into()); o.set_language(lang); o.set_exclusive_user_data_folder_access(false); o.set_is_custom_crash_reporting_enabled(true); let o: ICoreWebView2EnvironmentOptions = o.into(); CreateCoreWebView2EnvironmentWithOptions(windows::core::PCWSTR::null(), &dir, &o, &done).map_err(Error::WindowsError) }), Box::new(move |e, env| { e?; let _ = tx.send(env); Ok(()) }))?;
    let env = rx.recv().ok().flatten().ok_or(Error::TaskCanceled)?; let e2 = env.clone(); let (tx, rx) = std::sync::mpsc::channel();
    CreateCoreWebView2ControllerCompletedHandler::wait_for_async_operation(Box::new(move |done| unsafe { e2.CreateCoreWebView2Controller(windows::Win32::Foundation::HWND(h as _), &done).map_err(Error::WindowsError) }), Box::new(move |e, c| { e?; let _ = tx.send(c); Ok(()) }))?;
    let c = rx.recv().ok().flatten().ok_or(Error::TaskCanceled)?; let mut t = 0i64;
    unsafe {
        let v = c.CoreWebView2()?; if let Ok(c) = c.cast::<ICoreWebView2Controller2>() { let _ = c.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR { A: 255, R: 0xfd, G: 0xf6, B: 0xe9 }); }
        let s = v.Settings()?; let _ = s.SetAreDefaultContextMenusEnabled(false); let _ = s.SetAreDevToolsEnabled(false); let _ = s.SetIsStatusBarEnabled(false); let _ = s.SetIsZoomControlEnabled(false); let _ = s.SetIsBuiltInErrorPageEnabled(false); let _ = s.SetAreHostObjectsAllowed(false);
        if let Ok(s) = s.cast::<ICoreWebView2Settings3>() { let _ = s.SetAreBrowserAcceleratorKeysEnabled(false); } if let Ok(s) = s.cast::<ICoreWebView2Settings4>() { let _ = s.SetIsGeneralAutofillEnabled(false); let _ = s.SetIsPasswordAutosaveEnabled(false); } if let Ok(s) = s.cast::<ICoreWebView2Settings5>() { let _ = s.SetIsPinchZoomEnabled(false); } if let Ok(s) = s.cast::<ICoreWebView2Settings6>() { let _ = s.SetIsSwipeNavigationEnabled(false); } if let Ok(s) = s.cast::<ICoreWebView2Settings8>() { let _ = s.SetIsReputationCheckingRequired(false); } if let Ok(s) = s.cast::<ICoreWebView2Settings9>() { let _ = s.SetIsNonClientRegionSupportEnabled(true); }
        v.AddWebResourceRequestedFilter(&HSTRING::from(format!("{HOME}*")), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        v.add_WebResourceRequested(&WebResourceRequestedEventHandler::create(Box::new(move |_, a| { let Some(a) = a else { return Ok(()) }; let u = a.Request().map(|r| text(|p| r.Uri(p))).unwrap_or_default(); let name = u.strip_prefix(HOME).unwrap_or("").split(['#', '?']).next().unwrap_or("").to_string(); let (code, kind, body) = FILES.iter().find(|f| f.0 == name).map_or((404, "text/plain", &b""[..]), |f| (200, f.1, f.2)); let r = env.CreateWebResourceResponse(SHCreateMemStream(Some(body)).as_ref(), code, windows::core::w!("OK"), &HSTRING::from(format!("Content-Type: {kind}\r\nCache-Control: no-store")))?; a.SetResponse(&r) })), &mut t)?;
        v.add_WebMessageReceived(&WebMessageReceivedEventHandler::create(Box::new(|_, a| { if let Some(a) = a { if text(|p| a.Source(p)).starts_with(HOME) { said(&text(|p| a.TryGetWebMessageAsString(p))); } } Ok(()) })), &mut t)?;
        v.add_NavigationStarting(&NavigationStartingEventHandler::create(Box::new(|_, a| { if let Some(a) = a { if !text(|p| a.Uri(p)).starts_with(HOME) { a.SetCancel(true)?; } } Ok(()) })), &mut t)?; v.add_NewWindowRequested(&NewWindowRequestedEventHandler::create(Box::new(|_, a| { if let Some(a) = a { a.SetHandled(true)?; } Ok(()) })), &mut t)?;
        v.add_PermissionRequested(&PermissionRequestedEventHandler::create(Box::new(|_, a| { if let Some(a) = a { a.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY)?; } Ok(()) })), &mut t)?; v.add_ProcessFailed(&ProcessFailedEventHandler::create(Box::new(move |_, _| { PostMessageW(h, WM_CLOSE, 0, 0); Ok(()) })), &mut t)?;
        c.add_AcceleratorKeyPressed(&AcceleratorKeyPressedEventHandler::create(Box::new(move |_, a| { if let Some(a) = a { let (mut k, mut e) = (0u32, COREWEBVIEW2_KEY_EVENT_KIND::default()); a.VirtualKey(&mut k)?; a.KeyEventKind(&mut e)?; if k == VK_F4 as u32 && e == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN { PostMessageW(h, WM_CLOSE, 0, 0); a.SetHandled(true)?; } } Ok(()) })), &mut t)?;
        let v2 = v.clone(); AddScriptToExecuteOnDocumentCreatedCompletedHandler::wait_for_async_operation(Box::new(move |done| v2.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(BRIDGE), &done).map_err(Error::WindowsError)), Box::new(|e, _| e))?;
        with(|w| w.web = Some((c, v.clone()))); layout(); v.Navigate(&HSTRING::from(format!("{HOME}panel.html#{page}")))?;
    }
    Ok(())
}

pub fn run() {
    let a: Vec<String> = std::env::args().skip_while(|a| a != "--panel").skip(1).collect(); let get = |i: usize| a.get(i).cloned().unwrap_or_default(); let (page, lang) = (get(0), get(1)); let main = get(2).parse::<usize>().unwrap_or(0) as HWND; let test = std::env::var_os("DCAT_STEALTH").filter(|v| !v.is_empty()).map(PathBuf::from); let stealth = test.is_some() && std::env::var_os("DCAT_SEEN").is_none();
    if unsafe { IsWindow(main) } == 0 || page.contains(|c: char| !c.is_ascii_alphanumeric() && c != '/') { return; }
    let h = unsafe {
        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); SetCurrentProcessExplicitAppUserModelID(w!("desktop.cat")); let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED); let me = GetModuleHandleW(null()); let icon = |i| LoadImageW(me, 1 as _, IMAGE_ICON, GetSystemMetrics(i), GetSystemMetrics(i), LR_SHARED);
        let k = WNDCLASSW { style: 0, lpfnWndProc: Some(window_proc), cbClsExtra: 0, cbWndExtra: 0, hInstance: me, hIcon: icon(SM_CXICON) as _, hCursor: LoadCursorW(null_mut(), IDC_ARROW), hbrBackground: null_mut(), lpszMenuName: null(), lpszClassName: w!("DesktopCatPanel") }; RegisterClassW(&k); class(w!("DesktopCatEdge"), Some(edge_proc)); class(w!("DesktopCatButtons"), Some(buttons_proc));
        let (cx, cy) = win::cursor(); let l = win::screens(); let far = |s: &[f64; 11]| { let (x, y) = (cx as f64, cy as f64); (s[1] - x).max(x - s[3] + 1.).max(0.) + (s[2] - y).max(y - s[4] + 1.).max(0.) }; let Some(s) = l.iter().min_by(|a, b| far(a).total_cmp(&far(b))) else { return }; let k = s[9];
        let (aw, ah) = ((s[7] - s[5]) / k, (s[8] - s[6]) / k); let (w, hh) = (1080f64.min(aw - 40.), 720f64.min(ah - 40.)); let (x, y) = (s[5] + ((aw - w) / 2.).round() * k, s[6] + ((ah - hh) / 2.).round() * k); let (fx, fy) = frame((k * 96.).round() as u32);
        WIN.set(Some(Win { h: null_mut(), main, buttons: null_mut(), edge: null_mut(), min: (800f64.min(w), 540f64.min(hh)), hot: NONE, down: NONE, web: None, stealth, shown: false }));
        let r = if stealth { [-4000 - fx, -3000, 1082 + fx * 2, 722 + fy] } else { [x as i32 - fx, y as i32, (w * k).round() as i32 + fx * 2, (hh * k).round() as i32 + fy] };
        let h = CreateWindowExW(if stealth { WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE } else { 0 }, w!("DesktopCatPanel"), w!("Desktop Cat"), WS_OVERLAPPEDWINDOW, r[0], r[1], r[2], r[3], null_mut(), null_mut(), me, null()); SendMessageW(h, WM_SETICON, ICON_SMALL as usize, icon(SM_CXSMICON) as isize); dark(h);
        let e = CreateWindowExW(WS_EX_LAYERED, w!("DesktopCatEdge"), null(), WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS, 0, 0, 1, 1, h, null_mut(), me, null()); SetLayeredWindowAttributes(e, 0, 1, LWA_ALPHA); let b = CreateWindowExW(0, w!("DesktopCatButtons"), null(), WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS, 0, 0, 1, 1, h, null_mut(), me, null());
        with(|w| { w.h = h; w.edge = e; w.buttons = b; }); SetWindowPos(h, null_mut(), 0, 0, 0, 0, SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE); SetTimer(h, 1, 1000, None); SetTimer(h, 2, 5000, None); h
    };
    let dir = test.map(|d| d.join("WebView")).unwrap_or_else(|| PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Desktop Cat").join("WebView"));
    if let Err(e) = open(h, dir, if lang == "ca" { "ca" } else { "en-US" }, &page) {
        eprintln!("{e}"); let (t, b) = if lang == "ca" { ("Per obrir aquesta finestra cal el WebView2 de Microsoft Edge, que normalment ja ve amb el Windows. El vols descarregar?", "Desktop Cat") } else { ("This window needs Microsoft Edge WebView2, which usually comes with Windows. Do you want to download it?", "Desktop Cat") };
        unsafe { KillTimer(h, 2); if with(|w| w.stealth) == Some(false) && MessageBoxW(null_mut(), wide(t).as_ptr(), wide(b).as_ptr(), MB_YESNO | MB_ICONINFORMATION) == IDYES { ShellExecuteW(null_mut(), null(), w!("https://go.microsoft.com/fwlink/p/?LinkId=2124703"), null(), null(), SW_SHOWNORMAL); } DestroyWindow(h); } std::process::exit(1);
    }
    unsafe { let mut m: MSG = std::mem::zeroed(); while GetMessageW(&mut m, null_mut(), 0, 0) > 0 { TranslateMessage(&m); DispatchMessageW(&m); } let _ = GetCurrentProcessId(); } std::process::exit(0);
}
