//! The brain: a small JavaScript engine (QuickJS) running the very same files as on the website, on
//! Mac and on Linux. This is everything it can ask for, on `N` (used in native/js/).
use crate::{app, art::{self, Coat, Like, Now, Pattern, Wear}, audio, canvas::{Canvas, Fill, Rgba, Stops}, cat::{self, F, S, SIZE}, pose::{KEYS, N, Pose}, shell, text, win, App};
use rquickjs::{context::intrinsic, function::Rest, CatchResultExt, Context, Ctx, Function, Object, Result, Runtime, TypedArray, Value};
use std::rc::Rc;

pub struct Brain { rt: Runtime, cx: Context }
type Arr<'js> = TypedArray<'js, f64>;
#[allow(clippy::mut_from_ref)]
fn nums<'a>(a: &'a Arr) -> &'a mut [f64] { let r = a.as_raw().expect("an array"); unsafe { std::slice::from_raw_parts_mut(r.as_ptr() as *mut f64, r.len() / 8) } } // memory both sides look at; nobody else runs meanwhile

fn coat(o: &Object) -> Coat {
    let col = |k: &str| o.get::<_, Option<String>>(k).ok().flatten().map(|s| Rgba::parse(&s)); let get = |k: &str| col(k).unwrap_or(Rgba(0, 0, 0, 1.)); let word = |k: &str| o.get::<_, Option<String>>(k).ok().flatten().unwrap_or_default(); let yes = |k: &str| o.get::<_, Option<bool>>(k).ok().flatten().unwrap_or(false); let num = |k: &str| o.get::<_, Option<f64>>(k).ok().flatten().unwrap_or(1.);
    let like = |k: &str| match word(k).as_str() { "light" => Like::Light, "mark" => Like::Mark, _ => Like::None };
    Coat { ink: get("ink"), base: get("base"), far: get("far"), mark: get("mark"), mark2: get("mark2"), light: get("light"), ear: get("ear"), nose: get("nose"), iris: get("iris"), pupil: col("pupil"), glow: col("glow"), mouth: col("mouth"), cheek: col("cheek"), mask: col("mask"), crown: get("crown"), brow: get("brow"), thigh: get("thigh"),
        back: o.get::<_, Option<Vec<String>>>("back").ok().flatten().map(|l| l.iter().map(|s| Rgba::parse(s)).collect()), pattern: match word("pattern").as_str() { "tabby" => Pattern::Tabby, "tuxedo" => Pattern::Tuxedo, "calico" => Pattern::Calico, "siamese" => Pattern::Siamese, "snowshoe" => Pattern::Snowshoe, _ => Pattern::Plain },
        socks: like("socks"), tip: like("tip"), clean: yes("clean"), dark: yes("dark"), nick: yes("nick"), ears: num("ears"), tall: num("tall") }
}

/// What a cat looked like when it was last drawn, in numbers that are all worth about a pixel, so that
/// a drawing nobody could tell from the last one is not made at all.
#[derive(Default)]
pub struct Seen { v: Vec<f32>, who: (usize, i32, i32, i32, bool), at: f64, used: [i32; 4], pub drawn: u32, pub skipped: u32 }
thread_local!(static WEIGHT: [f32; N] = { let mut w = [45.; N]; for (i, k) in KEYS.iter().enumerate() { w[i] = match *k { "hx" | "hy" | "hr" | "mx" | "my" | "mr" | "cx" | "cy" | "cr" | "Hx" | "Hy" | "tbx" | "tby" | "tl" => 1., "fnx" | "fny" | "ffx" | "ffy" | "bnx" | "bny" | "bfx" | "bfy" => 0.45, "ta" | "tc" | "tw" => 25., "tilt" => 32., "yaw" | "pitch" | "sq" => 14., "spread" => 2., "blush" => 4., "wide" | "eye" | "happy" | "mouth" | "tongue" | "earL" | "earR" => 12., _ => 25. }; } w });

const CW: f64 = 210.; const UP: f64 = 158.; const DOWN: f64 = 44.; // the cat's picture, in cat units
/// Gives how fast the picture is changing, in pixels a second. A third of a pixel is reason enough for
/// a new one, and so is anything at all after 40 ms; less than that nobody could tell. calm: at the
/// pace of the screen, one in two will do as long as nothing goes as far as a pixel.
fn draw_cat(a: &mut App, id: u32, s: &S, coat: usize, wear: i32, rest: f64) -> f64 {
    use F::*; let (d, k) = (a.layers.d, s.g(scale)); let (w, h) = ((CW * k * d).ceil() as i32, ((UP + DOWN) * k * d).ceil() as i32); let (x0, y0) = (s.g(atX) * d, s.g(atY) * d); let (px, py) = (((s.g(atX) - CW * k / 2.) * d + 0.5).floor(), ((s.g(atY) - UP * k) * d + 0.5).floor());
    let (rim_, lid_, down) = (s.g(rim), s.g(lid), s.g(sink)); let cut = !rim_.is_nan() || down.abs() > 0.3; let shake = if s.g(bliss) > 0.01 { (s.g(time) * 150.).sin() * 0.28 * s.g(bliss) } else { 0. }; let q = art::clamp(s.g(squashX), -0.3, 0.32); let swing_ = if s.g(held) > 0. { s.g(swing) } else { 0. };
    let look = (s.g(lookX) * s.g(dir), s.g(lookY)); let t0 = N * 5 + tail as usize; let off: [f64; 9] = std::array::from_fn(|i| s.0[t0 + i] as f32 as f64); let po = &s.0[N * 3..N * 4]; let u = (k * d) as f32;
    let who = (coat, wear, w, h, s.g(dir) < 0.); let seen = a.seen.entry(id).or_default(); let mut v = Vec::with_capacity(N + 24); WEIGHT.with(|m| v.extend(po.iter().zip(m).map(|(p, m)| *p as f32 * m * u)));
    v.extend(off.iter().map(|o| *o as f32 * 14. * u)); v.extend([(s.g(breathe) * 0.6) as f32 * u, look.0 as f32 * 5. * u, look.1 as f32 * 5. * u, s.g(blinkOpen) as f32 * 6. * u, s.g(turn) as f32 * 40. * u, x0 as f32, y0 as f32, shake as f32 * u, q as f32 * 80. * u, swing_ as f32 * 70. * u, s.g(rot) as f32 * 70. * u, if cut { down as f32 * u + 1000. } else { 0. }, if rim_.is_nan() { -1e6 } else { ((rim_ - s.g(atY)) * d) as f32 }, if lid_.is_nan() { -1e6 } else { lid_ as f32 * 40. * u }, s.g(loose) as f32 * 99., s.g(held) as f32 * 99.]);
    let t = shell::now(); let gone = (t - seen.at).max(1.); let mut fast = 1e4;
    if seen.who == who && seen.v.len() == v.len() { let far = seen.v.iter().zip(&v).fold(0f32, |m, (a, b)| m.max((a - b).abs())) as f64; fast = far / gone * 1000.; if far < 0.08 || (far < 0.35 && gone < 38.) || (far < 0.8 && gone < rest) { seen.skipped += 1; return fast; } } seen.who = who; seen.v = v; seen.at = t; seen.drawn += 1; let old = std::mem::replace(&mut seen.used, [0; 4]);

    a.layers.put(id, [px / d, py / d, 0., 1., 1., 1.]); a.layers.resize(id, w, h, 0., 0.); let sp = a.layers.get(id).unwrap(); let g = &mut a.cat_pen; g.target(sp.art.bits, w as u32, h as u32); g.wipe_part(old); g.used(); g.set_transform(d, 0., 0., d, x0 - px, y0 - py);
    if cut { if down > 0. || !rim_.is_nan() { g.begin(); g.rect(-CW, -UP * 2., CW * 2., UP * 2. + if rim_.is_nan() { 0. } else { rim_ - s.g(atY) }); g.clip(false); } g.translate(0., down * k); }
    g.scale(k, k); g.translate(shake, 0.); if s.g(held) > 0. { g.translate(0., -62.); g.rotate(swing_); g.translate(0., 62.); } let r = s.g(rot); if r.abs() > 0.001 { g.translate(0., -34.); g.rotate(r); g.translate(0., 34.); } g.scale(1. + q * 0.8, 1. - q);
    let lid_ = if lid_.is_nan() { None } else { Some(art::clamp(lid_, -0.3, 0.3)) }; if let Some(v) = lid_ { g.save(); g.scale(1. + v * 0.7, 1. - v); art::box_back(g); g.restore(); }
    let f = Now { tail: Some(off), turn: s.g(turn), breathe: s.g(breathe), look, blink: s.g(blinkOpen), floor: if s.g(loose) > 0. { None } else { Some(0.) }, mirror: s.g(dir) < 0., wear: wear_of(wear) }; g.save(); g.scale(s.g(dir), 1.); art::draw_cat(g, &Pose::of(po), &a.coats[coat], &f); g.restore();
    if let Some(v) = lid_ { g.save(); g.scale(1. + v * 0.7, 1. - v); art::box_front(g); g.restore(); } let new = g.used(); a.layers.painted_part(id, [old[0].min(new[0]), old[1].min(new[1]), old[2].max(new[2]), old[3].max(new[3])]); a.seen.get_mut(&id).unwrap().used = new; fast
}
fn wear_of(n: i32) -> Wear { [Wear::Nothing, Wear::Santa, Wear::Bow, Wear::Scarf, Wear::Bell][n.clamp(0, 4) as usize] }
fn stops(l: &[String]) -> Stops { l.chunks_exact(2).map(|c| (c[0].parse().unwrap_or(0.), Rgba::parse(&c[1]))).collect() }

fn install(ctx: &Ctx) -> Result<()> {
    let n = Object::new(ctx.clone())?; macro_rules! f { ($($k:literal: $v:expr),* $(,)?) => { $(n.set($k, Function::new(ctx.clone(), $v)?)?;)* } } fn g() -> &'static mut Canvas { &mut app().pen }
    f! { // drawing
        "save": || g().save(), "restore": || g().restore(), "translate": |x: f64, y: f64| g().translate(x, y), "scaleBy": |x: f64, y: f64| g().scale(x, y), "rotate": |a: f64| g().rotate(a), "setTransform": |a: f64, b: f64, c: f64, d: f64, e: f64, f: f64| g().set_transform(a, b, c, d, e, f),
        "beginPath": || g().begin(), "moveTo": |x: f64, y: f64| g().move_to(x, y), "lineTo": |x: f64, y: f64| g().line_to(x, y), "quadTo": |a: f64, b: f64, x: f64, y: f64| g().quad(a, b, x, y), "bezTo": |a: f64, b: f64, c: f64, d: f64, x: f64, y: f64| g().bez(a, b, c, d, x, y), "closePath": || g().close(),
        "rect": |x: f64, y: f64, w: f64, h: f64| g().rect(x, y, w, h), "roundRect": |x: f64, y: f64, w: f64, h: f64, r: f64| g().round_rect(x, y, w, h, r), "fillRect": |x: f64, y: f64, w: f64, h: f64| g().fill_rect(x, y, w, h), "ellipse": |x: f64, y: f64, rx: f64, ry: f64, rot: f64, a: f64, b: f64| g().ellipse(x, y, rx, ry, rot, a, b, false), "ellipseBack": |x: f64, y: f64, rx: f64, ry: f64, rot: f64, a: f64, b: f64| g().ellipse(x, y, rx, ry, rot, a, b, true),
        "fill": || g().fill(), "stroke": || g().stroke(), "clip": |eo: bool| g().clip(eo), "pathSave": || g().path_save(), "pathRestore": || g().path_restore(), "fillStyle": |s: String| g().color(Rgba::parse(&s)), "strokeStyle": |s: String| g().stroke_style(Rgba::parse(&s)), "lineWidth": |w: f64| g().line_width(w), "round": |on: bool| g().round(on), "getAlpha": || g().get_alpha(), "alpha": |a: f64| g().alpha(a),
        "radial": |v: Vec<f64>, s: Vec<String>| g().fill_style(Fill::Radial(Rc::new((std::array::from_fn(|i| v[i] as f32), stops(&s))))),
        "shadow": |x: f64, y: f64, w: f64, h: f64, r: f64, soft: f64, a: f64| g().shadow(x, y, w, h, r, soft, a),
        "glyph": |s: String, px: f64| text::glyph(g(), &s, px), "text": |s: String, x: f64, y: f64, px: f64, w: f64, line: f64| text::draw(g(), &s, x, y, px, w, line), "textWidth": |s: String, px: f64, w: f64| text::width(&s, px, w),
    }
    f! { // the cat
        "keys": || KEYS.join(" "), "fields": || cat::FIELDS.join(" "), "size": || SIZE as f64, "coat": |o: Object| { let c = &mut app().coats; c.push(coat(&o)); c.len() as f64 - 1. }, "poses": |a: Arr| { app().poses = nums(&a).chunks_exact(N).map(|c| c.try_into().unwrap()).collect(); },
        "step": |a: Arr, dt: f64| cat::step(&mut S(nums(&a)), &app().poses, dt), "compose1": |a: Arr| cat::compose1(&mut S(nums(&a))), "compose2": |a: Arr| cat::compose2(&mut S(nums(&a))), "hit": |a: Arr, x: f64, y: f64| cat::hit(&S(nums(&a)), x, y),
        "cat": |id: u32, a: Arr, coat: u32, wear: i32, rest: f64| { let t = shell::now(); let r = draw_cat(app(), id, &S(nums(&a)), coat as usize, wear, rest); app().spent[0] += shell::now() - t; r },
        "drawCat": |a: Arr, c: u32, turn: f64, floor: bool| { let ap = app(); ap.pen.save(); art::draw_cat(&mut ap.pen, &Pose::of(nums(&a)), &ap.coats[c as usize], &Now { turn, floor: if floor { Some(0.) } else { None }, ..Default::default() }); ap.pen.restore(); },
    }
    f! { // pictures
        "dpr": || app().layers.d, "stage": |x: f64, y: f64, d: f64| { let l = &mut app().layers; l.ox = x; l.oy = y; l.d = d; l.moved_all(); }, "add": |w: f64, h: f64, ox: f64, oy: f64, z: i32, group: u32| app().layers.add(w as i32, h as i32, ox, oy, z, group) as f64,
        "open": |id: u32| { let a = app(); if let Some(s) = a.layers.get(id) { a.pen.target(s.art.bits, s.art.w as u32, s.art.hgt as u32); a.pen.wipe(); } }, "done": |id: u32| app().layers.painted(id), "put": |id: u32, v: Rest<f64>| app().layers.put(id, std::array::from_fn(|i| v.0[i])),
        "z": |id: u32, z: i32| app().layers.set_z(id, z), "show": |id: u32, on: bool| app().layers.set_show(id, on), "drop": |id: u32| { let a = app(); a.layers.drop(id); a.seen.remove(&id); }, "visible": |on: bool| { let l = &mut app().layers; if l.visible != on { l.visible = on; l.moved_all(); } }, "commit": || { let t = shell::now(); app().layers.commit(); app().spent[1] += shell::now() - t; }, "private": |on: bool| { app().layers.set_private(on); },
    }
    f! { // sounds, time, files
        "purr": audio::purr, "hum": audio::hum, "purring": audio::purring, "play": audio::play, "soundReady": || audio::ready(), "now": shell::now, "stealth": || app().unseen, "languages": win::languages, "readSettings": || std::fs::read_to_string(app().dir.join("settings.json")).unwrap_or_default(),
        "writeSettings": |s: String| { let d = &app().dir; let _ = std::fs::create_dir_all(d); let t = d.join("settings.json.new"); if std::fs::write(&t, s).is_ok() { let _ = std::fs::rename(&t, d.join("settings.json")); } }, "version": || option_env!("DCAT_VERSION").unwrap_or(env!("CARGO_PKG_VERSION")), "log": |s: String| shell::log(&s), "quit": || app().quit = true,
    }
    f! { // your desktop
        "screens": || win::screens().iter().map(|s| s.to_vec()).collect::<Vec<_>>(), "windows": || win::list(std::process::id()).iter().map(|w| w.to_vec()).collect::<Vec<_>>(), "foreground": || win::foreground(app().panel.pid()), "track": |h: f64, o: Arr| win::track(h).map(|r| nums(&o)[..4].copy_from_slice(&r)).is_some(), "fullscreen": |o: Arr| win::fullscreen(std::process::id()).map(|r| nums(&o)[..4].copy_from_slice(&r)).is_some(),
        "cursor": |o: Arr| { let (x, y) = win::cursor(); nums(&o)[..3].copy_from_slice(&[x as f64, y as f64, win::last_input() as f64]); }, "button": win::button, "moveCursor": |x: f64, y: f64| if app().stealth.is_none() { win::move_cursor(x as i32, y as i32) }, "idle": win::idle, "startup": win::startup, "setStartup": win::set_startup,
        "icons": || app().icons.list().iter().map(|p| vec![p.0 as f64, p.1 as f64]).collect::<Vec<_>>(), "iconsUsable": || app().icons.usable(), "iconPitch": || app().icons.pitch(), "iconHold": |on: bool| app().icons.hold(on), "iconMove": |i: f64, x: f64, y: f64| app().icons.place(i as usize, x, y),
        "glove": |x: f64, y: f64, w: f64, h: f64, mode: i32| { let l = &app().layers; shell::glove((l.ox + x * l.d) as i32, (l.oy + y * l.d) as i32, (w * l.d).ceil() as i32, (h * l.d).ceil() as i32, mode) }, "tip": |s: String| shell::tip(&s), "popup": |s: Vec<Vec<Value>>| { app().popup = s.iter().map(|r| (r.first().and_then(|v| v.as_number()).unwrap_or(0.) as usize, r.get(1).and_then(|v| v.as_string()).and_then(|s| s.to_string().ok()).unwrap_or_default(), r.get(2).and_then(|v| v.as_bool()))).collect(); },
        "panel": |page: String, lang: String| app().panel.open(&page, &lang), "closePanel": || app().panel.close(), "testFile": |f: String| app().stealth.as_ref().and_then(|d| { let p = d.join(f); let s = std::fs::read_to_string(&p).ok()?; let _ = std::fs::remove_file(p); Some(s) }).unwrap_or_default(), "panelOpen": || app().panel.is_open(), "toPanel": |s: String| app().panel.tell(&s),
    }
    if app().stealth.is_some() { f! { // only for tests
        "dump": |id: u32, p: String| { if let Some(s) = app().layers.get(id) { let b = unsafe { std::slice::from_raw_parts(s.art.bits, (s.art.w * s.art.hgt * 4) as usize) }; let mut o = vec![]; for v in [s.art.w, s.art.hgt] { o.extend((v as u32).to_le_bytes()); } o.extend(b); let _ = std::fs::write(p, o); } },
        "snapshot": |p: String, w: u32, h: u32| { let mut o = vec![]; for v in [w, h] { o.extend(v.to_le_bytes()); } o.extend(app().layers.snapshot(w, h)); let _ = std::fs::write(p, o); },
        "memory": || app().mem, "drawn": || app().seen.values().map(|s| s.drawn as f64).sum::<f64>(), "skipped": || app().seen.values().map(|s| s.skipped as f64).sum::<f64>(), "spent": || { let a = app(); let s = std::mem::take(&mut a.spent); let (k, u) = crate::times(); let o = [s[0], s[1], s[2], k - a.was[0], u - a.was[1]]; a.was = [k, u]; o.map(|v| v.round()).to_vec() }, "write": |p: String, s: String| { let _ = std::fs::write(p, s); }, "render": |p: String, n: usize| { let _ = std::fs::write(p, audio::render(n).iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>()); },
    } }
    ctx.globals().set("N", n)?; ctx.eval::<(), _>("globalThis.console={log:(...a)=>N.log(a.join(' '))};globalThis.performance={now:N.now};")
}

impl Brain {
    pub fn new() -> Brain { let rt = Runtime::new().unwrap(); rt.set_gc_threshold(3 << 20); let cx = Context::custom::<(intrinsic::Eval, intrinsic::Date, intrinsic::RegExpCompiler, intrinsic::RegExp, intrinsic::Json, intrinsic::MapSet, intrinsic::TypedArrays, intrinsic::Promise)>(&rt).unwrap(); Brain { rt, cx } }
    pub fn start(&self) -> bool { self.go(|c| { install(c)?; match app().stealth.as_ref().and_then(|d| std::fs::read_to_string(d.join("brain.js")).ok()) { Some(s) => c.eval::<(), _>(s), None => c.eval::<(), _>(include_str!("../../build/brain.js")) } }).is_some() }
    pub fn go<T>(&self, f: impl for<'js> FnOnce(&Ctx<'js>) -> Result<T>) -> Option<T> {
        let r = self.cx.with(|c| match f(&c).catch(&c) { Ok(v) => Some(v), Err(e) => { shell::log(&format!("JS: {e}")); None } }); self.cx.with(|c| if let Err(e) = c.drain_jobs() { shell::log(&format!("JS, later: {e}")); }); r
    }
    pub fn eval(&self, s: &str) { self.go(|c| c.eval::<(), _>(s)); }
    pub fn frame(&self, t: f64) -> f64 { self.go(|c| c.globals().get::<_, Function>("__frame")?.call::<_, f64>((t,))).unwrap_or(100.) }
    pub fn mouse(&self, kind: &str, x: i32, y: i32) { self.go(|c| c.globals().get::<_, Function>("__mouse")?.call::<_, ()>((kind, x, y))); }
    pub fn ev(&self, kind: &str, d: &str) { self.go(|c| c.globals().get::<_, Function>("__ev")?.call::<_, ()>((kind, d))); }
    pub fn key(&self, k: &str) { self.go(|c| c.globals().get::<_, Function>("__key")?.call::<_, ()>((k,))); }
    pub fn memory(&self) -> i64 { self.rt.memory_usage().malloc_size }
}
