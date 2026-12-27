import { World } from './world.js';
import { Menu } from './menu.js';
import { act, status } from './acts.js';
import { initAudio, setSound, purr, ambient, play } from './audio.js';

const desk = window.desk, hear = (s) => setSound(s.sound ? s.vol : 0);
(async () => {
  const init = await desk.ask('init'); initAudio().then(() => hum(), (e) => console.log('audio', String(e))); hear(init.settings);
  // One world per cat, and only for the cats that are in. The first of them looks after the toys.
  const stage = document.getElementById('stage'), line = (who) => ({ ask: desk.ask, send: (ch, d) => desk.send(ch, ch === 'track' ? { who, id: d } : d) });
  const cats = []; let paused = false, hot = null, geo = init.geometry, held = null; const drop = (c) => { c.el.remove(); for (const f of c.fx) f.el.remove(); cats.splice(cats.indexOf(c), 1); };
  const company = (s) => s.cats.forEach((o, n) => {
    let b = cats.find((c) => c.n === n); if (o.in && b?.dismissed) { drop(b); b = null; } // he was leaving: starts again
    if (o.in && !b) new World(stage, line(n), s, geo, cats, n); else if (!o.in && b && !b.dismissed) { b.dismissed = true; b.do(b.hidden ? b.goneNow() : b.leave2()); }
  });
  let now = init.settings; const hum = () => ambient(now.purr && !paused ? now.purrVol : 0);
  let sampleT; const sample = () => { clearTimeout(sampleT); sampleT = setTimeout(() => play('meow', .8, (cats.find((c) => c.menuOpen) || cats[0]).n), 200); }; // as loud as this
  const apply = (s) => { const was = now; now = s; for (const c of cats) c.applySettings(s); hear(s); if (s.sound && (!was.sound || s.vol !== was.vol)) sample(); company(s); hum(); menu.speak(s, init.lang); }; company(init.settings); const menu = new Menu(document.getElementById('ui'), cats, desk, apply); menu.speak(init.settings, init.lang);
  desk.on('tick', (d) => cats.forEach((c) => c.tick({ x: d.x, y: d.y, r: d.r[c.n], id: d.id[c.n] }))); desk.on('world', (l) => cats.forEach((c) => c.setWindows(l))); desk.on('work', (d) => cats.forEach((c) => c.setWork(d))); desk.on('settings', apply);
  desk.on('geometry', (g) => { geo = g; const who = cats.find((c) => c.crossing); for (const c of cats) c.setGeometry(g, !!who && who !== c); });
  desk.on('pause', (p) => { paused = p; purr(0); hum(); last = performance.now(); });
  desk.on('do', (k) => { for (const c of cats) if (k === 'bye') c.do(c.hidden ? c.quit() : c.bye()); else if (!(c.busy && c.hidden) && !c.dismissed) c.do(c[k]()); });

  const setHot = (v) => { if (v !== hot) { hot = v; desk.send('hot', v); } }, over = (x, y) => [...cats].reverse().find((c) => c.under(x, y) === c.cat) || (cats[0].under(x, y) ? cats[0] : null); // cats first, then the toys
  addEventListener('mousedown', (e) => { if (menu.open) { if (!e.target.closest('.ctx')) menu.close(); return; } const c = over(e.clientX, e.clientY); if (e.button === 0) { held = c; c?.press(e.clientX, e.clientY); document.body.classList.toggle('grabbing', !!c?.pressed); } else if (e.button === 2 && c) { const o = c.under(e.clientX, e.clientY); if (o?.keep) menu.showThing(e.clientX, e.clientY, o, c); else menu.show(e.clientX, e.clientY, c); } });
  desk.on('act', (d) => act(cats, d.what, d.who)); let told; desk.on('panel', (on) => { clearInterval(told); const say = () => desk.send('status', status(cats)); if (on) { told = setInterval(say, 600); say(); } }); // the window is open: it wants to know what they are up to
  addEventListener('mousemove', (e) => { if (held?.pressed) { if (!(e.buttons & 1)) up(); else held.drag(e.clientX, e.clientY); } });
  const up = () => { held?.release(); held = null; document.body.classList.remove('grabbing'); }; addEventListener('mouseup', (e) => { if (e.button === 0) up(); }); desk.on('drop', up); desk.on('paw', () => cats.forEach((c) => c.letGo(true))); addEventListener('contextmenu', (e) => e.preventDefault());

  // They notice when you leave, nap while you're gone, and come to say hi when you're back.
  setInterval(async () => { const s = await desk.ask('idle'); for (const c of cats) { const was = c.idle, free = !c.busy && c.mode === 'ground'; c.idle = s; if (was > 240 && s < 6 && free) c.do(c.greet()); else if (s > 240 && was <= 240 && free && !c.asleep && !c.cat.inBox) c.do(c.nap()); } }, 4000);

  let last = performance.now(), skip = 0, drawn = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (paused) return; const dt = (now - last) / 1000; if (dt < 1 / 160) return; const pressed = !!held?.pressed;
    if (dt < (cats.every((c) => c.asleep && !c.petting) && !pressed ? 1 / 31 : cats.every((c) => c.calm) ? 1 / 62 : 0)) return; // full refresh rate when moving, gentle on the battery when not
    last = now; const d = Math.min(dt, .05); for (const c of cats) c.step(d); for (const c of cats) if (!c.calm || now - (c.drawn || 0) > (c.asleep ? 30 : 15)) { c.drawn = now; c.render(); drawn++; } purr(Math.max(...cats.map((c) => c.purring || 0))); skip++; if (drawn > 160) { drawn = 0; window.gc?.(); } // every drawing leaves native memory behind that V8 can't see; collecting it takes ~1 ms and keeps some 20 MB off
    const out = cats.find((c) => c.gone && c.dismissed); if (out && cats.length > 1) drop(out); const m = cats[0].mouse;
    setHot(menu.open || pressed || !!over(m.x, m.y)); document.body.classList.toggle('grab', !menu.open && !pressed && hot);
  }
  requestAnimationFrame(frame); Object.defineProperty(window, '__world', { get: () => cats[0] }); window.__cats = cats; window.__menu = menu; window.__frames = () => skip; window.__apply = apply;
})().catch((e) => console.log('FATAL', e.stack));
