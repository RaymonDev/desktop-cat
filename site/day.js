// One day passes from the top of the page to the bottom: sun, dusk, moon, and the clock on the taskbar.
const $ = (s) => document.querySelector(s), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, soft = (t) => t * t * (3 - 2 * t);

export function day() {
  const scenes = [...document.querySelectorAll('.scene')].map((el) => ({ el, time: +el.dataset.time, sky: +el.dataset.sky, link: $(`#bar a[href="#${el.id}"]`) })), eve = $('#eve'), night = $('#night'), stars = $('#stars'), daily = $('.land'), dusky = $('.dusk'), darky = $('.dark'), clouds = $('#clouds'), [one, two] = clouds.children, sun = $('#sun'), moon = $('#moon'), clock = $('#clock'), theme = $('meta[name=theme-color]');
  let tops = [], end = 0, here = null, said = '';
  const measure = () => { tops = scenes.map((s) => s.el.getBoundingClientRect().top + scrollY); end = document.documentElement.scrollHeight - innerHeight; };
  // The sky holds still while a scene is in view, and changes while the next one comes up.
  const update = () => {
    const y = scrollY, H = innerHeight, W = innerWidth; let sky = scenes[0].sky, time = scenes[0].time, cur = scenes[0];
    for (let i = 1; i < scenes.length; i++) { const top = tops[i] - y, k = soft(clamp((H * 1.02 - top) / (H * .5))); sky = lerp(sky, scenes[i].sky, k); if (top < H * .5) cur = scenes[i]; const a = tops[i - 1], b = Math.max(a + 1, Math.min(tops[i], end)); if (y > a) time = lerp(scenes[i - 1].time, scenes[i].time, clamp((y - a) / (b - a))); }
    const dusk = clamp((sky - .3) / .42), dark = clamp((sky - .72) / .28);
    eve.style.opacity = dusky.style.opacity = soft(dusk).toFixed(3); night.style.opacity = darky.style.opacity = dark.toFixed(3); daily.classList.toggle('off', dusk === 1 || dark === 1); dusky.classList.toggle('off', dark === 1); document.documentElement.classList.toggle('dark-out', dark > .3); clouds.style.opacity = (1 - dusk * .45 - dark * .5).toFixed(3); sun.style.opacity = (1 - dark).toFixed(3); stars.style.opacity = clamp(dark * 2 - 1).toFixed(3);
    const a = clamp(sky / .8), trip = clamp(y / (end || 1)); one.style.transform = `translateX(${W * (.33 + trip * .9)}px)`; two.style.transform = `translateX(${W * (.81 + trip * .5)}px)`; sun.style.transform = `translate(${lerp(.86, .13, a) * W}px, ${(lerp(.25, .72, a ** 2.6) - .13 * Math.sin(a * Math.PI)) * H}px)`; moon.style.transform = `translate(${W * lerp(.95, .87, dark)}px, ${H * lerp(1.1, .17, soft(dark))}px)`;
    const m = Math.round(time * 60 / 5) * 5 % 1440, t = String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); if (t !== said) clock.textContent = said = t;
    if (cur !== here) { here?.link?.classList.remove('here'); here?.link?.removeAttribute('aria-current'); here = cur; here.link?.classList.add('here'); here.link?.setAttribute('aria-current', 'location'); theme.content = here.sky > .8 ? '#3a3252' : here.sky > .5 ? '#f3b18f' : '#fbefda'; }
  };
  let due = false; const ask = () => { if (!due) { due = true; requestAnimationFrame(() => { due = false; update(); }); } };
  addEventListener('scroll', ask, { passive: true }); new ResizeObserver(() => { measure(); ask(); }).observe(document.body); addEventListener('resize', () => { measure(); ask(); }); measure(); update();
}
