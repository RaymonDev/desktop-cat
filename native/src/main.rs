//! Desktop Cat for Windows. One small program: the cats think in JavaScript (the same files as on the
//! website, on Mac and on Linux), and everything that has to happen many times a second is Rust.
#![windows_subsystem = "windows"]
#![allow(unsafe_op_in_unsafe_fn)]
mod art; mod audio; mod canvas; mod cat; mod js; mod layers; mod panel; mod pose; mod raster; mod shell; mod text; mod win;
use shell::Ev;
use std::{collections::HashMap, path::PathBuf, ptr::null_mut};
use windows_sys::{w, Win32::{Foundation::*, System::Threading::*, UI::{HiDpi::*, Shell::SetCurrentProcessExplicitAppUserModelID, WindowsAndMessaging::*}}};

pub struct App {
    pub brain: js::Brain, pub pen: canvas::Canvas, pub cat_pen: canvas::Canvas, pub coats: Vec<art::Coat>, pub poses: Vec<[f64; pose::N]>, pub layers: layers::Layers, pub seen: HashMap<u32, js::Seen>, pub icons: win::Icons, pub panel: panel::Panel,
    pub popup: Vec<(usize, String, Option<bool>)>, pub dir: PathBuf, pub stealth: Option<PathBuf>, pub unseen: bool, pub quit: bool, busy: bool, clock: shell::Clock, due: f64, frames: u32, pub mem: f64, pub spent: [f64; 3], pub was: [f64; 2], // for tests: where the time goes
   
}
static mut APP: *mut App = null_mut();
/// There is one thread and one of these.
pub fn app() -> &'static mut App { unsafe { &mut *APP } }

/// Whatever has happened, and the next picture if it is time for it.
pub fn beat() {
    let a = app(); if a.busy { return; } a.busy = true;
    for e in shell::events() { match e { Ev::Mouse(k, x, y) => a.brain.mouse(k, x, y), Ev::Key(k) => a.brain.key(k), Ev::Is(k, d) => a.brain.ev(k, &d) } a.due = a.due.min(shell::now() + 8.); }
    let t0 = shell::now(); let t = t0; if t >= a.due - 0.3 && !a.quit { let wait = a.brain.frame(a.due.max(t - 50.)); a.frames += 1; if a.stealth.is_some() && a.frames % 200 == 1 { a.mem = a.brain.memory() as f64; } let t = shell::now(); a.due = if wait > 200. { t + wait } else { a.clock.refresh(t.max(a.due + 1.), wait - (t - a.due).max(0.) - 1.) }; } a.spent[2] += shell::now() - t0; a.busy = false;
}

fn main() {
    if std::env::args().any(|a| a == "--panel") { return panel::run(); }
    let env = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()); let stealth = env("DCAT_STEALTH").map(PathBuf::from).map(|p| std::path::absolute(&p).unwrap_or(p)); // for tests: nothing visible or audible, in a throwaway profile
    unsafe {
        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); SetCurrentProcessExplicitAppUserModelID(w!("desktop.cat"));
        if stealth.is_none() { CreateMutexW(null_mut(), 0, w!("DesktopCat.OnlyOne")); if GetLastError() == ERROR_ALREADY_EXISTS { let h = FindWindowW(shell::MAIN_CLASS, null_mut()); if !h.is_null() { AllowSetForegroundWindow(win::pid(h)); PostMessageW(h, shell::CALL, 0, 0); } return; } }
    }
    let dir = stealth.clone().unwrap_or_else(|| PathBuf::from(env("APPDATA").unwrap_or_default()).join("Desktop Cat")); if stealth.is_some() { audio::MUTE.store(true, std::sync::atomic::Ordering::SeqCst); let _ = std::fs::create_dir_all(&dir); }
    let unseen = stealth.is_some() && env("DCAT_SEEN").is_none(); let mut seed = 0i64; unsafe { windows_sys::Win32::System::Performance::QueryPerformanceCounter(&mut seed); } cat::seed(seed as u64); let owner = shell::windows(unseen); let blank = || canvas::Canvas::new(std::ptr::NonNull::<u32>::dangling().as_ptr() as *mut u8, 1, 1);
    unsafe { APP = Box::into_raw(Box::new(App { brain: js::Brain::new(), pen: blank(), cat_pen: blank(), coats: vec![], poses: vec![], layers: layers::Layers::new(owner, unseen), seen: HashMap::new(), icons: win::Icons::new(), panel: panel::Panel::default(), popup: vec![], dir, stealth, unseen, quit: false, busy: true, clock: shell::Clock::new(), due: 0., frames: 0, mem: 0., spent: [0.; 3], was: [0.; 2] })); }
    std::panic::set_hook(Box::new(|e| { shell::log(&format!("{e}")); let _ = std::fs::write(app().dir.join("crash.txt"), format!("{} {e}", env!("CARGO_PKG_VERSION"))); }));
    let a = app(); shell::dark_menus(); if !a.brain.start() { std::process::exit(1); } a.busy = false; a.due = shell::now(); let born = shell::now(); let test = a.stealth.clone(); let mut noted = false;
    if let Some(d) = &test { let _ = std::fs::write(d.join("ready"), format!("{:.3}", uptime())); if let Ok(s) = std::fs::read_to_string(d.join("test.js")) { a.brain.eval(&s); } }
    while !a.quit && shell::messages() {
        beat(); if !a.popup.is_empty() { let l = std::mem::take(&mut a.popup); let id = shell::popup(l); if id > 0 { a.brain.ev("chosen", &id.to_string()); } } if a.quit { break; } a.clock.sleep(a.due);
        if let (Some(d), false) = (&test, noted) { if shell::now() - born > 4000. { noted = true; let _ = std::fs::write(d.join("frames"), a.frames.to_string()); } }
    }
    a.layers.visible = false; a.layers.commit(); shell::leave(); a.panel.close(); std::process::exit(0);
}
/// Milliseconds of processor so far: for the system, and for ourselves.
pub fn times() -> (f64, f64) { unsafe { let z = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 }; let (mut a, mut b, mut c, mut d) = (z, z, z, z); GetProcessTimes(GetCurrentProcess(), &mut a, &mut b, &mut c, &mut d); let v = |f: &FILETIME| ((f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64) as f64 / 1e4; (v(&c), v(&d)) } }
/// Seconds since this program was started.
fn uptime() -> f64 { unsafe { let mut t = [FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 }; 4]; let [a, b, c, d] = &mut t; GetProcessTimes(GetCurrentProcess(), a, b, c, d); let mut n = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 }; windows_sys::Win32::System::SystemInformation::GetSystemTimeAsFileTime(&mut n); let v = |f: &FILETIME| ((f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64) as f64 / 1e7; v(&n) - v(&t[0]) } }
