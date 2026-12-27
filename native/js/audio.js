// The sounds of src/renderer/sounds.js, played by native/src/audio.rs.
import { RATE, PURR, PURRING, HUM, pick, loud } from '../../src/renderer/sounds.js';
const N = globalThis.N; let level = 0; N.purring(...PURR);
export const setSound = (vol) => { level = loud(vol); if (level) N.soundReady(); else N.purr(0); }; // 0..1, and 0 is off
export const purr = (v) => N.purr(v * level * PURRING);
export const ambient = (v) => N.hum(v * HUM);
export function play(name, vol, who) { const p = level && pick(name, vol, who); if (!p) return 0; const [at, len, rate, gain] = p; N.play(at, len, rate, gain * level); return len / RATE / rate; } // → how many seconds it lasts
