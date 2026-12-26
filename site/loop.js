// One clock for everything that moves. Whoever is called says in how many milliseconds it needs to be
// called again (nothing: next frame), so with calm cats the page rests in between, and with none it stops.
const all = new Set(); let raf = 0, timer = 0, before = 0, late = 0;
// How hard this computer finds it: 1 when the frames come on time, up to 5 when they are late. Everybody draws that much less often.
export let load = 1; const feel = (now) => { const d = now - before; before = now; if (d > 200) return; late += ((d > 22 ? 1 : 0) - late) * .12; if (late > .3) load = Math.min(5, load * 1.06); else if (late < .08) load = Math.max(1, load * .995); };
export const scrolling = (now) => now - scrolled < 140; let scrolled = -999; addEventListener('scroll', () => { scrolled = performance.now(); if (load > 1 || !scrolling(before)) kick(); }, { passive: true });
const frame = (now) => { raf = 0; if (scrolling(now)) { feel(now); } else before = now; let wait = 1e9; for (const fn of [...all]) wait = Math.min(wait, fn(now) ?? 0); if (!all.size) return; if (scrolling(now)) return kick(); if (wait > 14) timer = setTimeout(kick, wait - 9); else kick(); };
export const kick = () => { clearTimeout(timer); if (!raf && all.size) raf = requestAnimationFrame(frame); };
export const start = (fn) => { all.add(fn); kick(); };
export const stop = (fn) => all.delete(fn);
export const calmly = matchMedia('(prefers-reduced-motion: reduce)').matches;
// fn(dt) at `fps`, only while `el` is on the screen. At most two of them draw in the same frame, the ones that have
// waited longest, and while you scroll they take it easy: nobody looks at a paw then, and everybody notices a stutter.
const seen = new Set();
const round = (now) => { const slow = (scrolling(now) ? 2.5 : 1) * load; let wait = 1e9, n = 0; for (const o of [...seen].sort((a, b) => a.last - b.last)) { const left = o.each * slow - (now - o.last); if (left < 5 && n < (load > 1.5 ? 1 : 2)) { n++; const dt = now - o.last; o.last = now; o.fn(Math.min(dt / 1000, .07)); wait = Math.min(wait, o.each * slow); } else wait = Math.min(wait, Math.max(0, left)); } return wait; };
export function whileSeen(el, fps, fn) {
  const o = { fn, each: 1000 / fps, last: 0 };
  new IntersectionObserver((l) => { if (l.at(-1).isIntersecting) seen.add(o); else seen.delete(o); if (seen.size) start(round); else stop(round); }).observe(el);
}
