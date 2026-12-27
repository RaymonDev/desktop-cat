//! The speakers. What to play, at what pitch and how loud is decided in src/renderer/sounds.js; the recordings
//! are all in one file, and only the piece that sounds is ever read. A silent cat costs nothing.
use std::f32::consts::TAU;
use std::sync::{atomic::{AtomicBool, AtomicIsize, Ordering::SeqCst}, Mutex};
use windows_sys::Win32::{Media::Audio::*, Media::Multimedia::WAVE_FORMAT_IEEE_FLOAT, System::Threading::*};

const RATE: f32 = 48000.; const FROM: f64 = 32000. / RATE as f64; const LEN: usize = 720; const BUFS: usize = 3;
static BANK: &[u8] = include_bytes!("../sounds/cat.pcm");
/// A piece of the file: (where, how long).
fn part((at, len): (usize, usize)) -> &'static [u8] { let end = BANK.len() / 2; let at = at.min(end); &BANK[at * 2..(at + len).min(end) * 2] }
fn at(b: &[u8], i: usize) -> f32 { i16::from_le_bytes([b[i * 2], b[i * 2 + 1]]) as f32 / 32768. }
/// Between two samples: 16 around it, each with its part of a sine wave. Anything less adds a hiss of its own.
fn read(b: &[u8], p: f64) -> f32 {
    const STEPS: usize = 64; static T: std::sync::OnceLock<Box<[[f32; 16]; STEPS + 1]>> = std::sync::OnceLock::new();
    let t = T.get_or_init(|| { let mut t = Box::new([[0f32; 16]; STEPS + 1]); for (s, r) in t.iter_mut().enumerate() { let f = s as f64 / STEPS as f64; let mut sum = 0.; let w: Vec<f64> = (0..16).map(|i| { let x = i as f64 - 7. - f; let k = (x / 8.).clamp(-1., 1.); let v = if x.abs() < 1e-9 { 1. } else { (std::f64::consts::PI * x).sin() / (std::f64::consts::PI * x) } * (0.42 + 0.5 * (std::f64::consts::PI * k).cos() + 0.08 * (2. * std::f64::consts::PI * k).cos()); sum += v; v }).collect(); for (o, v) in r.iter_mut().zip(w) { *o = (v / sum) as f32; } } t });
    let n = (b.len() / 2) as i64; let i = p.floor(); let r = &t[((p - i) * STEPS as f64).round() as usize]; let i = i as i64 - 7; let mut o = 0.; for (j, w) in r.iter().enumerate() { o += w * at(b, (i + j as i64).rem_euclid(n) as usize); } o
}

struct Voice { of: &'static [u8], at: f64, rate: f64, gain: f32 }
struct Mix { voices: Vec<Voice>, cat: &'static [u8], purr: f32, purr_now: f32, purr_at: f64, hum: f32, hum_now: f32, hum_at: f64, lfo: f32, low: [f32; 4] }
static MIX: Mutex<Mix> = Mutex::new(Mix { voices: vec![], cat: &[], purr: 0., purr_now: 0., purr_at: 0., hum: 0., hum_now: 0., hum_at: 0., lfo: 0., low: [0.; 4] });
static OPEN: AtomicBool = AtomicBool::new(false); static WAKE: AtomicIsize = AtomicIsize::new(0);
pub static MUTE: AtomicBool = AtomicBool::new(false);

/// The low-pass filter of the web, at 900 Hz.
fn low() -> [f32; 5] { let w = TAU * 900. / RATE; let al = w.sin() / (2. * 10f32.powf(1. / 20.)); let a0 = 1. + al; let b = (1. - w.cos()) / 2. / a0; [b, 2. * b, b, -2. * w.cos() / a0, (1. - al) / a0] }
impl Mix {
    fn quiet(&self) -> bool { self.voices.is_empty() && self.purr <= 0. && self.purr_now < 0.0005 && self.hum <= 0. && self.hum_now < 0.0005 }
    fn next(&mut self) -> f32 {
        const DT: f32 = 1. / RATE; let mut o = 0.; let n = (self.cat.len() / 2) as f64;
        self.voices.retain_mut(|v| { if v.at + 1. >= (v.of.len() / 2) as f64 { return false; } o += read(v.of, v.at) * v.gain; v.at += FROM * v.rate; true });
        self.purr_now += (self.purr - self.purr_now) * DT / 0.25; if self.purr_now > 0.0002 { self.purr_at = (self.purr_at + FROM) % n; o += read(self.cat, self.purr_at) * self.purr_now; }
        self.hum_now += (self.hum - self.hum_now) * DT / 0.5;
        if self.hum_now > 0.0002 { // the same cat, further away, breathing slowly
            self.hum_at = (self.hum_at + FROM * 0.92) % n; self.lfo = (self.lfo + 0.24 * DT).fract(); let (x, c, z) = (read(self.cat, self.hum_at), low(), self.low); let y = c[0] * x + c[1] * z[0] + c[2] * z[1] - c[3] * z[2] - c[4] * z[3]; self.low = [x, z[0], y, z[2]]; o += y * (0.78 + 0.22 * (self.lfo * TAU).sin()) * self.hum_now;
        }
        o.clamp(-1., 1.)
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
/// Which piece is the purr. It is a loop.
pub fn purring(at: usize, len: usize) { MIX.lock().unwrap().cat = part((at, len)); }
pub fn purr(v: f64) { let mut m = MIX.lock().unwrap(); let v = v as f32; if m.purr == v { return; } m.purr = v; drop(m); if v > 0. { start(); } }
pub fn hum(v: f64) { let mut m = MIX.lock().unwrap(); let v = v as f32; if m.hum == v { return; } m.hum = v; drop(m); if v > 0. { start(); } }
pub fn play(at: usize, len: usize, rate: f64, gain: f64) { let mut m = MIX.lock().unwrap(); if m.voices.len() > 24 { return; } m.voices.push(Voice { of: part((at, len)), at: 0., rate, gain: gain as f32 }); drop(m); start(); }
/// For tests: what would sound next, without any speaker.
pub fn render(n: usize) -> Vec<f32> { let mut m = MIX.lock().unwrap(); (0..n).map(|_| m.next()).collect() }
