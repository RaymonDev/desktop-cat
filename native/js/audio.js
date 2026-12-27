// The sounds are made in native/src/audio.rs.
const N = globalThis.N; let on = true;
export const setSound = (v) => { on = v; if (v) N.soundReady(); else N.purr(0); };
export const purr = (v) => N.purr(on ? v : 0);
export const ambient = (v) => N.hum(v);
export const play = (name, vol = 1) => { if (on) N.play(name, vol); };
