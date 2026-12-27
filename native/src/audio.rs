//! Real cats (see CREDITS.md) plus a few soft synthesised noises, as in src/renderer/audio.js. A silent
//! cat costs nothing.
use std::f32::consts::TAU;
use std::sync::{atomic::{AtomicBool, AtomicIsize, Ordering::SeqCst}, Mutex};
use windows_sys::Win32::{Media::Audio::*, Media::Multimedia::WAVE_FORMAT_IEEE_FLOAT, System::Threading::*};

const RATE: f32 = 48000.; const LEN: usize = 720; const BUFS: usize = 3;
macro_rules! pcm { ($f:literal) => { include_bytes!(concat!("../sounds/", $f, ".pcm")) } }
static MEOWS: [&[u8]; 3] = [pcm!("meow1"), pcm!("meow2"), pcm!("meow3")]; static PURR: &[u8] = pcm!("purr");
fn at(b: &[u8], i: usize) -> f32 { i16::from_le_bytes([b[i * 2], b[i * 2 + 1]]) as f32 / 32768. }
/// Between two samples: 16 around it, each with its part of a sine wave. Anything less adds a hiss of its own.
fn read(b: &[u8], p: f64) -> f32 {
    const STEPS: usize = 64; static T: std::sync::OnceLock<Box<[[f32; 16]; STEPS + 1]>> = std::sync::OnceLock::new();
    let t = T.get_or_init(|| { let mut t = Box::new([[0f32; 16]; STEPS + 1]); for (s, r) in t.iter_mut().enumerate() { let f = s as f64 / STEPS as f64; let mut sum = 0.; let w: Vec<f64> = (0..16).map(|i| { let x = i as f64 - 7. - f; let k = (x / 8.).clamp(-1., 1.); let v = if x.abs() < 1e-9 { 1. } else { (std::f64::consts::PI * x).sin() / (std::f64::consts::PI * x) } * (0.42 + 0.5 * (std::f64::consts::PI * k).cos() + 0.08 * (2. * std::f64::consts::PI * k).cos()); sum += v; v }).collect(); for (o, v) in r.iter_mut().zip(w) { *o = (v / sum) as f32; } } t });
    let n = (b.len() / 2) as i64; let i = p.floor(); let r = &t[((p - i) * STEPS as f64).round() as usize]; let i = i as i64 - 7; let mut o = 0.; for (j, w) in r.iter().enumerate() { o += w * at(b, (i + j as i64).rem_euclid(n) as usize); } o
}

#[derive(Clone)]
enum Voice {
    Meow { which: usize, rate: f32, gain: f32 },
    Tone { tri: bool, f0: f32, f1: f32, dur: f32, vol: f32, phase: f64 },
    Noise { dur: f32, vol: f32, c: [f32; 5], z: [f32; 4] }, // through a band-pass
}
struct Mix { voices: Vec<(f64, Voice)>, purr: f32, purr_now: f32, purr_at: f64, hum: f32, hum_now: f32, hum_at: f64, lfo: f32, low: [f32; 4], seed: u32 }
static MIX: Mutex<Mix> = Mutex::new(Mix { voices: vec![], purr: 0., purr_now: 0., purr_at: 0., hum: 0., hum_now: 0., hum_at: 0., lfo: 0., low: [0.; 4], seed: 0x1234567 });
static OPEN: AtomicBool = AtomicBool::new(false); static WAKE: AtomicIsize = AtomicIsize::new(0);
pub static MUTE: AtomicBool = AtomicBool::new(false);

/// The low-pass filter of the web, at 900 Hz.
fn low() -> [f32; 5] { let w = TAU * 900. / RATE; let al = w.sin() / (2. * 10f32.powf(1. / 20.)); let a0 = 1. + al; let b = (1. - w.cos()) / 2. / a0; [b, 2. * b, b, -2. * w.cos() / a0, (1. - al) / a0] }
fn band(f: f32, q: f32) -> [f32; 5] { let w = TAU * f / RATE; let al = w.sin() / (2. * q); let a0 = 1. + al; [al / a0, 0., -al / a0, -2. * w.cos() / a0, (1. - al) / a0] }
impl Mix {
    fn rnd(&mut self) -> f32 { self.seed ^= self.seed << 13; self.seed ^= self.seed >> 17; self.seed ^= self.seed << 5; self.seed as f32 / u32::MAX as f32 }
    fn quiet(&self) -> bool { self.voices.is_empty() && self.purr <= 0.01 && self.purr_now < 0.002 && self.hum <= 0. && self.hum_now < 0.002 }
    fn next(&mut self) -> f32 {
        const DT: f32 = 1. / RATE; let mut o = 0.; let noise = self.rnd() * 2. - 1.;
        self.voices.retain_mut(|(t, v)| {
            *t += 1. / RATE as f64; if *t < 0. { return true; } let from = *t; let t = from as f32; let env = |a: f32, peak: f32, end: f32| if t < a { peak * t / a } else { peak * (0.0004 / peak).powf(((t - a) / (end - a)).min(1.)) };
            match v {
                Voice::Meow { which, rate, gain } => { let b = MEOWS[*which]; let p = from * 24000. * *rate as f64; if p as usize + 1 >= b.len() / 2 { return false; } o += read(b, p) * *gain; true }
                Voice::Tone { tri, f0, f1, dur, vol, phase } => { if t > *dur { return false; } *phase += (*f0 * (*f1 / *f0).powf(t / *dur)) as f64 / RATE as f64; let x = phase.fract() as f32; o += if *tri { 4. * (x - (x + 0.5).floor()).abs() - 1. } else { (x * TAU).sin() } * env(0.006, *vol, *dur); true }
                Voice::Noise { dur, vol, c, z } => { if t > *dur { return false; } let y = c[0] * noise + c[2] * z[1] - c[3] * z[2] - c[4] * z[3]; *z = [noise, z[0], y, z[2]]; o += y * env(0.004, *vol, 0.004 + *dur); true }
            }
        });
        self.purr_now += (self.purr - self.purr_now) * DT / 0.25; if self.purr_now > 0.0005 { self.purr_at = (self.purr_at + 16000. / RATE as f64) % (PURR.len() / 2) as f64; o += read(PURR, self.purr_at) * self.purr_now * 0.9; }
        self.hum_now += (self.hum - self.hum_now) * DT / 0.5;
        if self.hum_now > 0.0005 { // the same cat, further away, breathing slowly
            self.hum_at = (self.hum_at + 16000. * 0.92 / RATE as f64) % (PURR.len() / 2) as f64; self.lfo = (self.lfo + 0.24 * DT).fract(); let (x, c, z) = (read(PURR, self.hum_at), low(), self.low); let y = c[0] * x + c[1] * z[0] + c[2] * z[1] - c[3] * z[2] - c[4] * z[3]; self.low = [x, z[0], y, z[2]]; o += y * (0.78 + 0.22 * (self.lfo * TAU).sin()) * self.hum_now * 1.1;
        }
        (o * 0.5).clamp(-1., 1.)
    }
}
/// Opening the speakers takes Windows half a second, so it happens once, on a thread that sleeps for as long
/// as nothing sounds: nothing is played then, and nothing is spent.
pub fn ready() { if MUTE.load(SeqCst) || OPEN.swap(true, SeqCst) { return; } let _ = std::thread::Builder::new().stack_size(128 << 10).spawn(|| unsafe { run() }); }
fn start() { ready(); let e = WAKE.load(SeqCst); if e != 0 { unsafe { SetEvent(e as _); } } }
unsafe fn run() {
    let ev = CreateEventW(std::ptr::null(), 0, 0, std::ptr::null()); WAKE.store(ev as isize, SeqCst); SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST); let fmt = WAVEFORMATEX { wFormatTag: WAVE_FORMAT_IEEE_FLOAT as u16, nChannels: 1, nSamplesPerSec: RATE as u32, nAvgBytesPerSec: RATE as u32 * 4, nBlockAlign: 4, wBitsPerSample: 32, cbSize: 0 };
    loop {
        let mut h: HWAVEOUT = std::ptr::null_mut(); if waveOutOpen(&mut h, WAVE_MAPPER, &fmt, ev as usize, 0, CALLBACK_EVENT) != 0 { MIX.lock().unwrap().voices.clear(); Sleep(3000); WaitForSingleObject(ev, INFINITE); continue; } // no speakers: try again when there is something to hear
        let mut data = vec![[0f32; LEN]; BUFS]; let mut hdr: Vec<WAVEHDR> = data.iter_mut().map(|b| { let mut q: WAVEHDR = std::mem::zeroed(); q.lpData = b.as_mut_ptr() as _; q.dwBufferLength = (LEN * 4) as u32; q }).collect(); let sz = std::mem::size_of::<WAVEHDR>() as u32;
        for q in &mut hdr { waveOutPrepareHeader(h, q, sz); q.dwFlags |= WHDR_DONE; } let (mut silent, mut good) = (0, true);
        while good {
            silent = if MIX.lock().unwrap().quiet() { silent + 1 } else { 0 };
            if silent < 40 { for q in hdr.iter_mut() { if q.dwFlags & WHDR_DONE != 0 { let mut m = MIX.lock().unwrap(); let buf = std::slice::from_raw_parts_mut(q.lpData as *mut f32, LEN); for v in buf { *v = m.next(); } drop(m); q.dwFlags &= !WHDR_DONE; good &= waveOutWrite(h, q, sz) == 0; } } }
            WaitForSingleObject(ev, if silent < 40 { 200 } else { INFINITE });
        }
        waveOutReset(h); for q in &mut hdr { waveOutUnprepareHeader(h, q, sz); } waveOutClose(h); // unplugged: look for others
    }
}
pub fn purr(v: f64) { let mut m = MIX.lock().unwrap(); let v = v as f32; if m.purr == v { return; } m.purr = v; drop(m); if v > 0.01 { start(); } }
pub fn hum(v: f64) { let mut m = MIX.lock().unwrap(); let v = v as f32; if m.hum == v { return; } m.hum = v; drop(m); if v > 0. { start(); } }
pub fn play(name: &str, vol: f64) {
    let vol = vol as f32; let mut m = MIX.lock().unwrap(); if m.voices.len() > 40 { return; } let r = [m.rnd(), m.rnd()];
    let tone = |tri, f0, f1, dur, vol, delay: f32| (-delay as f64, Voice::Tone { tri, f0, f1, dur, vol, phase: 0. }); let noise = |dur, f: f32, q: f32, vol| (0., Voice::Noise { dur, vol, c: band(f, q), z: [0.; 4] });
    match name {
        "meow" => m.voices.push((0., Voice::Meow { which: (r[0] * 2.999) as usize, rate: 1.08 + r[1] * 0.16, gain: 0.55 * vol })),
        "land" => m.voices.push(noise(0.09, 190., 0.8, 0.32 * vol)), "pop" => m.voices.push(tone(false, 420., 900., 0.09, 0.16 * vol, 0.)),
        "tap" => { m.voices.push(noise(0.05, 900., 1.4, 0.2 * vol)); m.voices.push(tone(false, 1250., 900., 0.07, 0.05 * vol, 0.)); }
        "crash" => { for i in 0..7 { let q = [m.rnd(), m.rnd(), m.rnd(), m.rnd()]; m.voices.push(tone(true, 2100. + q[0] * 2900., 1700. + q[1] * 900., 0.12 + q[2] * 0.22, 0.05 * vol, i as f32 * 0.022 + q[3] * 0.02)); } m.voices.push(noise(0.16, 3200., 0.7, 0.3 * vol)); }
        "scratch" => m.voices.push(noise(0.09, 2300. + r[0] * 900., 1.1, 0.1 * vol)), "crunch" => m.voices.push(noise(0.05, 1500. + r[0] * 900., 2., 0.13 * vol)),
        "chime" => for (i, f) in [660., 880., 1108., 1320.].into_iter().enumerate() { m.voices.push(tone(false, f, f, 0.5, 0.06 * vol, i as f32 * 0.085)); },
        "bounce" => m.voices.push(tone(false, 230., 130., 0.08, 0.12 * vol, 0.)), _ => return,
    }
    drop(m); start();
}
/// For tests: a few seconds of sound, without any speaker.
pub fn solo(name: &str, n: usize) -> Vec<f64> { { let mut m = MIX.lock().unwrap(); m.voices.clear(); m.purr = 0.; m.purr_now = 0.; m.hum = 0.; m.hum_now = 0.; m.purr_at = 0.; m.hum_at = 0.; m.lfo = 0.; m.low = [0.; 4]; if name == "purr" { m.purr = 1.; } if name == "hum" { m.hum = 1.; } } if name == "meow" { MIX.lock().unwrap().voices.push((0., Voice::Meow { which: 1, rate: 1.16, gain: 0.55 })); } else { play(name, 1.); } render(n).into_iter().map(|v| v as f64).collect() }
pub fn render(n: usize) -> Vec<f32> { let mut m = MIX.lock().unwrap(); (0..n).map(|_| m.next()).collect() }
