// Real cats and real noises (see sounds.js), through the speakers.
import { RATE, PURR, PURRING, HUM, pick, loud } from './sounds.js';
let ctx, bank, level = 0;
export async function initAudio() { ctx = new AudioContext(); bank = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await fetch('sounds/cat.ogg')).arrayBuffer()); }
// A purr that goes on for as long as it takes, joined to the speakers by whatever is in through.
function loop(rate, through) {
  const src = ctx.createBufferSource(), out = ctx.createGain(); ctx.resume(); Object.assign(src, { buffer: bank, loop: true, loopStart: PURR[0] / RATE, loopEnd: (PURR[0] + PURR[1]) / RATE }); src.playbackRate.value = rate; out.gain.value = 0;
  [src, ...through, out, ctx.destination].reduce((a, b) => a.connect(b)); src.start(0, (PURR[0] + Math.random() * PURR[1]) / RATE); return { src, out };
}
let near;
export function purr(v) { // 0..1, starts and stops by itself
  if (!bank) return; v *= level; if (v > .002 && !near) near = loop(1, []); if (!near) return;
  near.out.gain.setTargetAtTime(v * PURRING, ctx.currentTime, .25); if (v <= .002 && near.out.gain.value < .001) { near.src.stop(); near = null; }
}
export const setSound = (vol) => { level = loud(vol); if (!level) purr(0); }; // 0..1, and 0 is off
// The purr in the background, to concentrate: the same cat, further away, breathing slowly. It has its own
// switch and its own volume.
let far;
export function ambient(v) {
  if (!bank) return; if (v > 0 && !far) { const low = ctx.createBiquadFilter(), breath = ctx.createGain(), lfo = ctx.createOscillator(), deep = ctx.createGain(); low.type = 'lowpass'; low.frequency.value = 900; breath.gain.value = .78; lfo.frequency.value = .24; deep.gain.value = .22; lfo.connect(deep).connect(breath.gain); lfo.start(); far = { ...loop(.92, [low, breath]), lfo }; }
  if (!far) return; far.out.gain.setTargetAtTime(v * HUM, ctx.currentTime, .5); if (!v) { const a = far; far = null; a.src.stop(ctx.currentTime + 2.5); a.lfo.stop(ctx.currentTime + 2.5); }
}
export function play(name, vol, who) { // → how many seconds it lasts
  const p = level && bank && pick(name, vol, who); if (!p) return 0; const [at, len, rate, gain] = p, s = ctx.createBufferSource(), g = ctx.createGain(); ctx.resume(); s.buffer = bank; s.playbackRate.value = rate; g.gain.value = gain * level; s.connect(g).connect(ctx.destination); s.start(0, at / RATE, len / RATE); return len / RATE / rate;
}
