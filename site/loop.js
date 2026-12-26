// One clock for everything that moves. Whoever is called says in how many milliseconds it needs to be
// called again (nothing: next frame), so with calm cats the page rests in between, and with none it stops.
const all = new Set(); let raf = 0, timer = 0;
const frame = (now) => { raf = 0; let wait = 1e9; for (const fn of [...all]) wait = Math.min(wait, fn(now) ?? 0); if (!all.size) return; if (wait > 14) timer = setTimeout(kick, wait - 9); else kick(); };
export const kick = () => { clearTimeout(timer); if (!raf && all.size) raf = requestAnimationFrame(frame); };
export const start = (fn) => { all.add(fn); kick(); };
export const stop = (fn) => all.delete(fn);
export const calmly = matchMedia('(prefers-reduced-motion: reduce)').matches;
// fn(dt) at `fps`, only while `el` is on the screen.
export function whileSeen(el, fps, fn) {
  let last = 0; const each = 1000 / fps, tick = (now) => { const dt = now - last; if (dt < each - 8) return each - dt; last = now; fn(Math.min(dt / 1000, .05)); return each; };
  new IntersectionObserver((l) => (l.at(-1).isIntersecting ? start(tick) : stop(tick)), { rootMargin: '40px' }).observe(el);
}
