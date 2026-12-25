import { World } from './world.js';
import { Menu } from './ui.js';
import { initAudio, setSound, purr } from './audio.js';

const desk = window.desk;
(async () => {
  const init = await desk.ask('init'); initAudio().catch((e) => console.log('audio', String(e))); setSound(init.settings.sound);
  // One world per cat. The second one is only built when you ask for company.
  const stage = document.getElementById('stage'), line = (who) => ({ ask: desk.ask, send: (ch, d) => desk.send(ch, ch === 'track' ? { who, id: d } : d) });
  const world = new World(stage, line(0), init.settings, init.geometry), cats = [world]; let paused = false, hot = null, geo = init.geometry, held = null;
  const company = (s) => {
    let b = cats[1]; if (s.two && b?.dismissed) { b.el.remove(); cats.length = 1; b = world.buddy = null; } // he was leaving: starts again
    if (s.two && !b) { b = new World(stage, line(1), s, geo, world); cats.push(b); } else if (!s.two && b && !b.dismissed) { b.dismissed = true; b.do(b.hidden ? b.goneNow() : b.leave2()); }
  };
  const apply = (s) => { for (const c of cats) c.applySettings(s); setSound(s.sound); company(s); }, menu = new Menu(document.getElementById('ui'), world, desk, init.es, apply, init.windows); company(init.settings);
  desk.on('tick', (d) => cats.forEach((c, i) => c.tick({ x: d.x, y: d.y, r: d.r[i], id: d.id[i] }))); desk.on('world', (l) => cats.forEach((c) => c.setWindows(l))); desk.on('work', (d) => cats.forEach((c) => c.setWork(d))); desk.on('settings', apply);
  desk.on('geometry', (g) => { geo = g; const who = cats.find((c) => c.crossing); for (const c of cats) c.setGeometry(g, !!who && who !== c); });
  desk.on('pause', (p) => { paused = p; purr(0); last = performance.now(); });
  desk.on('do', (k) => { if (k === 'menu') menu.show(world.cat.x, world.cat.y - 60, world); else for (const c of cats) if (k === 'bye') c.do(c.hidden ? c.quit() : c.bye()); else if (!(c.busy && c.hidden) && !c.dismissed) c.do(c[k]()); });

  const setHot = (v) => { if (v !== hot) { hot = v; desk.send('hot', v); } }, over = (x, y) => [...cats].reverse().find((c) => c.under(x, y) === c.cat) || (world.under(x, y) ? world : null); // cats first, then the toys
  addEventListener('mousedown', (e) => { if (menu.open) { if (!e.target.closest('.menu')) menu.close(); return; } const c = over(e.clientX, e.clientY); if (e.button === 0) { held = c; c?.press(e.clientX, e.clientY); document.body.classList.toggle('grabbing', !!c?.pressed); } else if (e.button === 2 && c) menu.show(c.cat.x, c.cat.y - 60, c); });
  addEventListener('mousemove', (e) => { if (held?.pressed) { if (!(e.buttons & 1)) up(); else held.drag(e.clientX, e.clientY); } });
  const up = () => { held?.release(); held = null; document.body.classList.remove('grabbing'); }; addEventListener('mouseup', (e) => { if (e.button === 0) up(); }); desk.on('drop', up); addEventListener('contextmenu', (e) => e.preventDefault());

  // They notice when you leave, nap while you're gone, and come to say hi when you're back.
  setInterval(async () => { const s = await desk.ask('idle'); for (const c of cats) { const was = c.idle, free = !c.busy && c.mode === 'ground'; c.idle = s; if (was > 240 && s < 6 && free) c.do(c.greet()); else if (s > 240 && was <= 240 && free && !c.asleep && !c.cat.inBox) c.do(c.nap()); } }, 4000);

  let last = performance.now(), skip = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (paused) return; const dt = (now - last) / 1000; if (dt < 1 / 160) return; const pressed = !!held?.pressed;
    if (dt < (cats.every((c) => c.asleep && !c.petting) && !pressed ? 1 / 31 : cats.every((c) => c.calm) ? 1 / 62 : 0)) return; // full refresh rate when moving, gentle on the battery when not
    last = now; const d = Math.min(dt, .05); for (const c of cats) c.step(d); for (const c of cats) c.render(); purr(Math.max(...cats.map((c) => c.purring || 0))); if (++skip % 360 === 0) window.gc?.(); // canvas state is native memory V8 can't see; collecting it takes ~2 ms
    if (cats[1]?.gone && cats[1].dismissed) { cats[1].el.remove(); cats.length = 1; world.buddy = null; }
    setHot(menu.open || pressed || !!over(world.mouse.x, world.mouse.y)); document.body.classList.toggle('grab', !menu.open && !pressed && hot);
  }
  requestAnimationFrame(frame); window.__world = world; window.__cats = cats; window.__menu = menu; window.__frames = () => skip; window.__apply = apply;
})().catch((e) => console.log('FATAL', e.stack));
