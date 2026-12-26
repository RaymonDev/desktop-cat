// Real cats (see CREDITS.md) plus a few soft synthesised foley sounds.
let ctx, master, buffers = {}, purrGain, on = true;
const files = { meow1: 'sounds/meow1.ogg', meow2: 'sounds/meow2.ogg', meow3: 'sounds/meow3.ogg', purr: 'sounds/purr.ogg' };
export async function initAudio() {
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = .5; master.connect(ctx.destination);
  await Promise.all(Object.entries(files).map(async ([k, u]) => { try { buffers[k] = await ctx.decodeAudioData(await (await fetch(u)).arrayBuffer()); } catch (e) { console.log('sound', k, String(e)); } }));
  purrGain = ctx.createGain(); purrGain.gain.value = 0; purrGain.connect(master);
}
let purrNode;
export function purr(level) { // 0..1, starts and stops the loop by itself
  if (!ctx || !buffers.purr) return; const v = on ? level : 0;
  if (v > .01 && !purrNode) { ctx.resume(); purrNode = ctx.createBufferSource(); purrNode.buffer = buffers.purr; purrNode.loop = true; purrNode.connect(purrGain); purrNode.start(0, Math.random() * 3); }
  purrGain.gain.setTargetAtTime(v * .9, ctx.currentTime, .25);
  if (v <= .01 && purrNode && purrGain.gain.value < .004) { purrNode.stop(); purrNode = null; }
}
export const setSound = (v) => { on = v; if (!v) purr(0); };
// The purr in the background, to concentrate: the same cat, further away, breathing slowly. It has its own switch.
let amb;
export function ambient(level) {
  if (!ctx || !buffers.purr) return; if (level > 0 && !amb) {
    ctx.resume(); const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), breath = ctx.createGain(), out = ctx.createGain(), lfo = ctx.createOscillator(), deep = ctx.createGain(); src.buffer = buffers.purr; src.loop = true; src.playbackRate.value = .92; low.type = 'lowpass'; low.frequency.value = 900;
    breath.gain.value = .78; lfo.frequency.value = .24; deep.gain.value = .22; lfo.connect(deep).connect(breath.gain); out.gain.value = 0; src.connect(low).connect(breath).connect(out).connect(master); src.start(); lfo.start(); amb = { src, lfo, out };
  }
  if (!amb) return; amb.out.gain.setTargetAtTime(level * 1.1, ctx.currentTime, .5); if (!level) { const a = amb; amb = null; a.src.stop(ctx.currentTime + 2.5); a.lfo.stop(ctx.currentTime + 2.5); }
}
function env(g, a, peak, d) { const t = ctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0004, t + a + d); }
function tone(type, f0, f1, dur, vol, delay = 0) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05); }
function noise(dur, freq, q, vol) { const n = ctx.sampleRate * dur | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; env(g, .004, vol, dur); s.connect(f).connect(g).connect(master); s.start(); }
export function play(name, vol = 1) {
  if (!on || !ctx) return; ctx.resume();
  if (name === 'meow') { const k = 'meow' + (1 + (Math.random() * 3 | 0)), b = buffers[k]; if (!b) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = 1.08 + Math.random() * .16; g.gain.value = .55 * vol; s.connect(g).connect(master); s.start(); }
  else if (name === 'land') noise(.09, 190, .8, .32 * vol);
  else if (name === 'pop') tone('sine', 420, 900, .09, .16 * vol);
  else if (name === 'tap') { noise(.05, 900, 1.4, .2 * vol); tone('sine', 1250, 900, .07, .05 * vol); }
  else if (name === 'crash') { for (let i = 0; i < 7; i++) tone('triangle', 2100 + Math.random() * 2900, 1700 + Math.random() * 900, .12 + Math.random() * .22, .05 * vol, i * .022 + Math.random() * .02); noise(.16, 3200, .7, .3 * vol); }
  else if (name === 'scratch') noise(.09, 2300 + Math.random() * 900, 1.1, .1 * vol);
  else if (name === 'crunch') noise(.05, 1500 + Math.random() * 900, 2, .13 * vol);
  else if (name === 'chime') [660, 880, 1108, 1320].forEach((f, i) => tone('sine', f, f, .5, .06 * vol, i * .085));
  else if (name === 'bounce') tone('sine', 230, 130, .08, .12 * vol);
}
