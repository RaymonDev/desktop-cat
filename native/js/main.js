// The Windows app. It does what src/main/main.js and src/renderer/app.js do elsewhere, with nothing but
// a small native program around it: N is what native/src/js.rs offers, and the functions on
// globalThis at the end are what it calls.
import { World } from '../../src/renderer/world.js';
import { Menu } from './menu.js';
import { motion } from './stage.js';
import { act, status } from '../../src/renderer/acts.js';
import { setSound, purr, ambient, play } from './audio.js';
import { load } from '../../src/main/settings.js';
import { system, langOf, article } from '../../src/main/lang.js';

const N = globalThis.N, STEALTH = N.stealth(), IO = new Float64Array(8), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let settings = load(null); try { settings = load(JSON.parse(N.readSettings())); } catch {}
const sys = system(N.languages().split(',')), lang = () => langOf(settings, sys);
const names = (plain) => { const ca = lang() === 'ca', l = settings.cats.filter((c) => c.in).map((c) => (ca && !plain ? article(c.name, c.sex) : c.name)); return l.length > 1 ? l.slice(0, -1).join(', ') + (ca ? ' i ' : ' and ') + l.at(-1) : l[0]; };

// ---- time ------------------------------------------------------------------
let timers = []; const later = (fn, ms) => { const t = { at: N.now() + ms, fn }; timers.push(t); return t; }, cancel = (t) => { timers = timers.filter((q) => q !== t); };
let raf = []; globalThis.requestAnimationFrame = (fn) => { raf.push(fn); return 0; };
let saveT; const saveNow = () => { cancel(saveT); N.writeSettings(JSON.stringify(settings, null, 1)); }, save = () => { cancel(saveT); saveT = later(saveNow, 400); };

// ---- screens: pixels ↔ this one's DIPs ---------------------------------------
let screens = [], display, ox = 0, oy = 0; // ox, oy: where this screen is, seen from the first one
const read = () => { screens = N.screens().map(([id, l, t, r, b, wl, wt, wr, wb, s, main]) => ({ id, l, t, r, b, wl, wt, wr, wb, s, main: !!main, w: (r - l) / s, h: (b - t) / s })); };
const beside = (a, b, c, d, sc, len) => (c >= b ? (b - a + c - b) / sc : d <= a ? -len - (a - d) / sc : (c - a) / sc); // edges that touch here, touch there, whatever the scales
const toLocal = (r) => ({ ...r, x: (r.x - display.l) / display.s, y: (r.y - display.t) / display.s, w: r.w / display.s, h: r.h / display.s });
const geometry = () => { const D = display, s = D.s; return { id: D.id, ox, oy, w: D.w, h: D.h, floor: (D.wb - D.t) / s, left: (D.wl - D.l) / s, right: (D.wr - D.l) / s, others: screens.filter((o) => o !== D).map((o) => { const x = beside(D.l, D.r, o.l, o.r, s, o.w), y = beside(D.t, D.b, o.t, o.b, s, o.h); return { id: o.id, x, y, w: o.w, h: o.h, floor: y + (o.wb - o.t) / o.s }; }) }; };
function place(d) { if (display && d.id !== display.id) { const o = geo.others.find((q) => q.id === d.id); if (o) { ox += o.x; oy += o.y; } } display = d; N.stage(d.l, d.t, d.s); lastWorld = ''; geo = geometry(); const who = cats.find((c) => c.crossing); for (const c of cats) c.setGeometry(geo, !!who && who !== c); }

// ---- what the cats may ask for (paws.js, home.js, world.js) --------------------
const covered = (d) => N.fullscreen(IO) && IO[0] <= d.l && IO[1] <= d.t && IO[0] + IO[2] >= d.r && IO[1] + IO[3] >= d.b;
const moved = new Map(); let holdT; // index → where the icon was, and where the cat left it
const icons = () => (settings.icons && N.iconsUsable() ? N.icons() : []);
function restoreIcons() { N.iconHold(false); if (!moved.size) return 0; const now = N.icons(); let n = 0; for (const [i, m] of moved) { const o = now[i]; if (o && Math.abs(o[0] - m.x) < 12 && Math.abs(o[1] - m.y) < 12 && N.iconMove(i, m.ox, m.oy)) n++; } moved.clear(); return n; }
const ASK = {
  go: (id) => { const d = screens.find((q) => q.id === id); if (!d || d === display || (settings.hideFullscreen && covered(d))) return false; place(d); return true; },
  icons: () => { const w = N.iconPitch(); return icons().map(([x, y], i) => ({ i, ...toLocal({ x, y, w, h: 0 }) })).filter((o) => o.x > -9000); },
  'icon-move': (o) => { if (!settings.icons || !N.iconsUsable()) return false; const x = o.x * display.s + display.l, y = o.y * display.s + display.t; if (!moved.has(o.i)) { const cur = N.icons()[o.i]; if (!cur) return false; moved.set(o.i, { ox: cur[0], oy: cur[1] }); } N.iconHold(true); cancel(holdT); if (o.last) N.iconHold(false); else holdT = later(() => N.iconHold(false), 1500); const ok = N.iconMove(o.i, x, y); if (ok) Object.assign(moved.get(o.i), { x: Math.round(x), y: Math.round(y) }); return ok; },
};
// The cat's paw on your real cursor. A tug of war you always win: a click, a key, a firm pull or three
// seconds, and he loses it. If you haven't touched the mouse for a while he leaves it alone.
let paw = null, pawOff = 0;
function tug(o) {
  if (!o) { paw = null; return; } const now = N.now(), lose = () => { paw = null; pawOff = now + 400; for (const c of cats) c.letGo(true); }; if (now < pawOff) return; if (!settings.paws || paused || carrying || N.button(true)) return lose();
  N.cursor(IO); const cx = IO[0], cy = IO[1], D = display, s = D.s; if (!paw || now - paw.at > 200) { if (now - input.movedAt > 20000) return lose(); paw = { x: cx, y: cy, ux: 0, uy: 0, at: now, from: now }; }
  const k = Math.exp((paw.at - now) / 250), ux = (paw.ux + cx - paw.x) * k, uy = (paw.uy + cy - paw.y) * k; if (Math.hypot(ux, uy) > 110 * s || now - paw.from > 3000 || now - input.usedAt < 1200) return lose(); // u: how far you are pulling
  const at = (v, a, b) => Math.round(clamp(v, a + 2, b - 3)), x = at(o.x * s + D.l + ux * .35, D.l, D.r), y = at(o.y * s + D.t + uy * .35, D.t, D.b); N.moveCursor(x, y); paw = { ...paw, x, y, ux, uy, at: now }; N.cursor(IO); input.x = IO[0]; input.y = IO[1];
}
const tracked = [0, 0, 0, 0]; let carrying = false, saidPanel = '';
const SEND = { track: (id, who) => { tracked[who] = id || 0; }, carry: (on) => { carrying = !!on; }, focus: () => {}, set: (o) => set(o), bye: () => quit(), paw: tug, panel: (page) => openPanel(page) };
const line = (who) => ({ ask: (ch, d) => Promise.resolve(ASK[ch](d)), send: (ch, d) => SEND[ch]?.(d, who) });

// ---- settings and the window ---------------------------------------------------
const hum = () => ambient(settings.purr && !paused ? settings.purrVol : 0), tell = (ch, d) => { if (N.panelOpen()) N.toPanel(JSON.stringify({ ch, d })); };
const hear = () => setSound(settings.sound ? settings.vol : 0); let sampleT; const sample = () => { cancel(sampleT); sampleT = later(() => play('meow', .8, (cats.find((c) => c.menuOpen) || cats[0]).n), 200); }; // as loud as this
function set(o) { const was = settings; settings = { ...settings, ...o }; save(); hear(); if (settings.sound && (!was.sound || settings.vol !== was.vol)) sample(); if ('private' in o) N.private(!!settings.private); if ('icons' in o && !o.icons) restoreIcons(); if ('cats' in o || 'lang' in o) N.tip(names()); for (const c of cats) c.applySettings(settings); company(); hum(); menu.speak(settings, sys); if (!('pets' in o)) tell('settings', settings); }
function openPanel(page) { if (userHidden) { userHidden = false; show(); } N.panel(page || '', lang()); }
const PANEL = { init: () => ({ settings, geometry: geo, lang: sys, windows: true, packaged: true, version: N.version() }), startup: (on) => (on == null ? N.startup() : N.setStartup(!!on)), 'icons-restore': restoreIcons };

// ---- the cats ------------------------------------------------------------------
const cats = [], root = { append() {}, style: { set visibility(v) { shown.stage = v !== 'hidden'; visible(); } } }, shown = { stage: true, app: true }, visible = () => N.visible(shown.stage && shown.app);
let paused = false, hidden = false, userHidden = false, locked = false, asleep = false, geo, lastWorld = '', held = null, hot = null;
const drop = (c) => { c.el.remove(); for (const f of c.fx) f.el.remove(); cats.splice(cats.indexOf(c), 1); };
const company = () => settings.cats.forEach((o, n) => {
  let b = cats.find((c) => c.n === n); if (o.in && b?.dismissed) { drop(b); b = null; } // he was leaving: starts again
  if (o.in && !b) new World(root, line(n), settings, geo, cats, n); else if (!o.in && b && !b.dismissed) { b.dismissed = true; b.do(b.hidden ? b.goneNow() : b.leave2()); }
});
const all = (k) => { for (const c of cats) if (k === 'bye') c.do(c.hidden ? c.quit() : c.bye()); else if (!(c.busy && c.hidden) && !c.dismissed) c.do(c[k]()); };
const call = () => { userHidden = false; show(); all('call'); };
function show() { const off = hidden || userHidden || locked || asleep; if (off === paused) return; paused = off; shown.app = !off; visible(); purr(0); hum(); if (off) { menu.close(); up(); setHot(false); } last = N.now(); N.commit(); }
function quit() { restoreIcons(); saveNow(); N.quit(); }

read(); display = screens.find((d) => d.main) || screens[0]; N.stage(display.l, display.t, display.s); geo = geometry(); hear(); if (settings.private) N.private(true);
const menu = new Menu(cats, { send: (ch, d) => { if (ch === 'panel') openPanel(d); } }, set); menu.speak(settings, sys); company();
settings.visits++; settings.met ||= new Date().toISOString(); save(); N.tip(names()); if (N.startup()) N.setStartup(true); hum();

// ---- hands -----------------------------------------------------------------------
const mouse = { x: -999, y: -999 }, over = (x, y) => { for (let i = cats.length - 1; i >= 0; i--) if (cats[i].under(x, y) === cats[i].cat) return cats[i]; return cats[0].under(x, y) ? cats[0] : null; }; // cats first, then the toys
function setHot(v) { if (menu.open) { N.glove(0, 0, geo.w, geo.h, menu.hand(mouse.x, mouse.y) ? 4 : 2); hot = 2; return; } if (v && !STEALTH) N.glove(mouse.x - 20, mouse.y - 20, 40, 40, held?.pressed ? 3 : 1); else if (hot || hot === null) N.glove(0, 0, 0, 0, 0); hot = v ? 1 : 0; }
function up() { held?.release(); held = null; }
globalThis.__mouse = (kind, x, y) => {
  x = mouse.x = (x - display.l) / display.s; y = mouse.y = (y - display.t) / display.s; if (kind === 'up') { if (menu.open) menu.lift(x, y); up(); return; }
  if (menu.open) { menu.press(x, y, kind === 'down'); return; } const c = over(x, y); if (kind === 'down') { held = c; c?.press(x, y); } else if (c) { const o = c.under(x, y); if (o?.keep) menu.showThing(x, y, o, c); else menu.show(x, y, c); setHot(true); }
};
globalThis.__key = (k) => { if (menu.open) menu.key(k); };

// ---- what goes on around them -------------------------------------------------------
// Notices *that* you are typing, never what: Windows only tells the time of the last input, and input
// that doesn't move the cursor is a key, a click or the wheel.
const input = { t: undefined, x: 0, y: 0, n: 0, movedAt: 0, usedAt: 0 };
function sense(now) { N.cursor(IO); const [x, y, t] = IO; if (t !== input.t) { const first = input.t === undefined; input.t = t; if (x !== input.x || y !== input.y) { input.x = x; input.y = y; input.movedAt = now; } else if (!first && now - input.movedAt > 150) { input.n++; input.usedAt = now; } } mouse.x = (x - display.l) / display.s; mouse.y = (y - display.t) / display.s; }
let lastFg = 0;
function around() {
  if (settings.hideFullscreen || hidden) { const c = settings.hideFullscreen && !!covered(display); if (c !== hidden) { hidden = c; show(); } } if (paused) return;
  const l = N.windows(), key = l.join('|'); if (key !== lastWorld) { lastWorld = key; const D = geo, list = l.map(([id, x, y, w, h]) => toLocal({ id, x, y, w, h })).filter((r) => r.x < D.w && r.x + r.w > 0 && r.y < D.h && r.y + r.h > 0); for (const c of cats) c.setWindows(list); }
  const n = input.n, fg = N.foreground() || lastFg; input.n = 0; if (n || fg !== lastFg) { lastFg = fg; for (const c of cats) c.setWork({ n, fg }); }
}
// They notice when you leave, nap while you're gone, and come to say hi when you're back.
function idle() { const s = STEALTH ? 0 : N.idle(); for (const c of cats) { const was = c.idle, free = !c.busy && c.mode === 'ground'; c.idle = s; if (was > 240 && s < 6 && free) c.do(c.greet()); else if (s > 240 && was <= 240 && free && !c.asleep && !c.cat.inBox) c.do(c.nap()); } }

// ---- a frame -----------------------------------------------------------------------
// Full refresh rate when something moves a pixel or more from one picture to the next. Slower than that,
// nobody can tell half as many from all of them. Gentler when calm, and more so when they sleep.
const pace = (pressed) => (pressed || cats.some((c) => c.mode !== 'ground') || motion.speed > 100 ? 6 : cats.every((c) => c.asleep && !c.petting) ? (cats.some((c) => c.fx.length) ? 32 : 54) : cats.every((c) => c.calm) ? 26 : 12.6);
let last = N.now(), aroundAt = 0, idleAt = 0, statusAt = 0, frames = 0;
globalThis.__frames = () => frames;
globalThis.__frame = (now) => {
  if (timers.length) for (const t of timers.filter((q) => q.at <= now)) { cancel(t); t.fn(); } if (now - idleAt > 4000) { idleAt = now; idle(); }
  if (paused) { if (now - aroundAt > 450) { aroundAt = now; if (!userHidden && !locked && !asleep) around(); } return 500; }
  if (raf.length) { const l = raf; raf = []; for (const f of l) f(now); } sense(now); if (carrying && !N.button(false)) { carrying = false; up(); }
  if (now - aroundAt > 110) { aroundAt = now; around(); if (paused) return 500; }
  for (const c of cats) { const id = tracked[c.n], ok = id && N.track(id, IO), D = display; c.tick({ x: mouse.x, y: mouse.y, id, r: ok ? { x: (IO[0] - D.l) / D.s, y: (IO[1] - D.t) / D.s, w: IO[2] / D.s, h: IO[3] / D.s } : null }); } if (held?.pressed) held.drag(mouse.x, mouse.y);
  const dt = clamp((now - last) / 1000, .001, .05); last = now; motion.speed = 0; motion.at = now; for (const c of cats) c.step(dt);
  for (const c of cats) { if (!c.calm || now - (c.drawn || 0) > (c.asleep ? 30 : 15)) { c.drawn = now; c.render(); } c.putAll(); } frames++;
  purr(Math.max(...cats.map((c) => c.purring || 0))); const out = cats.find((c) => c.gone && c.dismissed); if (out && cats.length > 1) drop(out);
  if (menu.open) menu.hover(mouse.x, mouse.y); const lively = menu.tick(); setHot(!!held?.pressed || !!over(mouse.x, mouse.y));
  N.commit(); if (N.panelOpen() && now - statusAt > 600) { statusAt = now; tell('status', status(cats)); } return pace(!!held?.pressed) - (lively || menu.open ? 100 : 0);
};

// ---- the rest of the computer ---------------------------------------------------------
const tray = () => { const t = (a, b) => (lang() === 'ca' ? a : b), n = names(); N.popup([[1, t(`Crida ${n}`, `Call ${n}`) + '\tCtrl+Alt+C'], [2, userHidden ? t(`Mostra ${n}`, `Show ${n}`) : t(`Amaga ${n}`, `Hide ${n}`)], [3, t('Obre Desktop Cat…', 'Open Desktop Cat…')], [4, t('Sons', 'Sounds'), settings.sound], [5, t('Rum-rum de fons', 'Background purr'), settings.purr], [0], [6, t('Torna les meves icones al seu lloc', 'Put my icons back')], [0], [7, t('Adeu, fins després', 'Goodbye for now')]]); };
const CHOSEN = { 1: call, 2: () => { userHidden = !userHidden; show(); }, 3: () => openPanel(), 4: () => set({ sound: !settings.sound }), 5: () => set({ purr: !settings.purr }), 6: restoreIcons, 7: () => { if (paused) quit(); else all('bye'); } };
let screensT; const EV = {
  call, tray, bye: () => CHOSEN[7](), chosen: (k) => CHOSEN[k]?.(), blur: () => { menu.close(); setHot(false); }, lock: (on) => { locked = on === '1'; show(); }, dark: (on) => { asleep = on === '1'; show(); }, close: () => { restoreIcons(); saveNow(); }, release: () => up(),
  screens: () => { cancel(screensT); screensT = later(() => { const id = display.id; read(); const d = screens.find((q) => q.id === id) || screens.find((q) => q.main) || screens[0]; if (d) place(d); }, 300); },
  panel: (s) => { const m = JSON.parse(s); if (m.ask) N.toPanel(JSON.stringify({ re: m.ask, d: PANEL[m.ch]?.(m.d) ?? null })); else if (m.ch === 'set') set(m.d); else if (m.ch === 'act') { if (userHidden) { userHidden = false; show(); } act(cats, m.d.what, m.d.who); } else if (m.ch === 'hello') tell('status', status(cats)); },
};
globalThis.__ev = (k, d) => EV[k]?.(d);
Object.assign(globalThis, { __cats: cats, __menu: menu, __set: set, __get: () => settings, __geo: () => geo, __openPanel: openPanel, __closePanel: N.closePanel });
