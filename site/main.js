// The website of Desktop Cat. The cats are the real ones (pets.js); the rest is a desktop for them to live on.
import { COATS } from '../src/renderer/cat-art.js';
import { Cat } from '../src/renderer/cat.js';
import { CLOTH, TREASURE, art, bed, post, at, face, paint, treasure } from './art.js';
import { day } from './day.js';
import { calmly, whileSeen } from './loop.js';
import { meeting } from './meeting.js';
import { studio } from './studio.js';
import { Pets } from './pets.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], say = (el, t) => { el.textContent = t; };
document.documentElement.classList.add('js');

// ---- pictures
const drawAll = () => { for (const c of $$('[data-art]')) paint(c, art(c.dataset.art)); };
const NAMES = { leaf: 'Leaf', button: 'Button', mouse: 'Toy mouse', feather: 'Feather', cap: 'Bottle cap', paper: 'Paper ball', acorn: 'Acorn', pebble: 'Pebble', shell: 'Shell', marble: 'Marble', sock: 'Sock', flower: 'Flower', key: 'Key', star: 'Little star', gem: 'Gem', goldfish: 'Goldfish' }, shelf = { leaf: 1, button: 1, sock: 1, acorn: 1, goldfish: 1 };
const finds = $('#finds'), slots = {}; for (const k in TREASURE) { const li = document.createElement('li'), c = document.createElement('canvas'), t = document.createElement('span'); c.className = 'art'; t.className = 'vh'; li.append(c, t); finds.append(li); slots[k] = { li, c, t }; }
const drawFinds = () => { for (const k in slots) { const { li, c, t } = slots[k]; treasure(c, k, shelf[k]); t.textContent = shelf[k] ? NAMES[k] : 'Not found yet'; li.title = shelf[k] ? NAMES[k] : 'Not found yet'; } };
const PIECES = { bed: (g, w, h, c) => at(g, w / 2, h - 14, w / 122, (q) => bed(q, c)), post: (g, w, h, c) => at(g, w / 2, h - 3, h / 100, (q) => post(q, c)) }, cloth = { bed: 'rose', post: 'sky' }, CLOTHS = { rose: 'Pink', sky: 'Blue', sun: 'Yellow', leaf: 'Green', lilac: 'Lilac', cocoa: 'Brown' };
const drawPieces = () => { for (const p of $$('.piece')) paint($('canvas', p), (g, w, h) => PIECES[p.dataset.thing](g, w, h, CLOTH[cloth[p.dataset.thing]])); };

// Which computer is this?
const ua = navigator.userAgent, os = /android|iphone|ipad|ipod/i.test(ua) || (/mac/i.test(ua) && navigator.maxTouchPoints > 1) ? 'phone' : /windows/i.test(ua) ? 'win' : /mac/i.test(ua) ? 'mac' : /linux|x11/i.test(ua) ? 'linux' : '';
const system = async () => {
  const list = $('#systems'), top = $('#dl'), mine = (k, label) => { const li = $(`[data-os="${k}"]`, list), a = $('a', li); li.classList.add('mine'); a.classList.add('main'); list.prepend(li); top.href = a.href; say($('span', top), label); };
  if (os === 'win') mine('win', 'Download for Windows');
  else if (os === 'mac') { const chip = await navigator.userAgentData?.getHighEntropyValues?.(['architecture']).then((d) => d.architecture, () => '') || ''; list.prepend($('[data-os="mac-arm"]'), $('[data-os="mac-x64"]')); mine(chip === 'x86' ? 'mac-x64' : 'mac-arm', 'Download for Mac'); if (!chip) { top.href = '#get'; } }
  else if (os === 'linux') { list.prepend($('[data-os="deb"]'), $('[data-os="appimage"]')); $('[data-os="deb"]').classList.add('mine'); say($('span', top), 'Download for Linux'); }
  else if (os === 'phone') { say($('span', top), 'Get it on your computer'); say($('#get-lead'), 'It lives on computers, so open this page on yours. The first time, it arrives in a present.'); }
};
system();

(async () => {
  await document.fonts.ready.catch(() => {}); drawAll(); drawFinds(); drawPieces(); day(); meeting();
  // Whoever is at the door looks at your cursor.
  const caller = $('#caller'), guest = new Cat(), eye = { x: 0, y: 0 }; guest.snap('sit'); const door = () => paint(caller, (g, w, h) => { const p = guest.compose(); face(COATS.ginger, null, { tilt: p.tilt * .6, earL: p.earL, earR: p.earR, eye: 1 - guest.f.blink, yaw: guest.look.x * .4, pitch: guest.look.y * .22 })(g, w, h); });
  door(); if (!calmly) { addEventListener('pointermove', (e) => { const r = caller.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 200); eye.x = x / d * k; eye.y = y / d * k; }, { passive: true }); whileSeen(caller, 30, (dt) => { guest.look.tx = eye.x; guest.look.ty = eye.y; guest.step(dt); door(); }); }

  // ---- the cats move in
  const pets = window.__pets = new Pets({
    still: calmly,
    onFound: (who, what) => say($('#fetch-say'), `${who} found something. ${matchMedia('(hover: none)').matches ? 'Tap' : 'Click'} it to keep it.`),
    onShelf: (s) => { for (const k in s) if (!shelf[k]) { shelf[k] = 1; drawFinds(); slots[k].li.classList.add('new'); setTimeout(() => slots[k].li.classList.remove('new'), 2500); say($('#fetch-say'), `${NAMES[k]}. ${Object.keys(shelf).length} of 16.`); } },
  });
  pets.settings.shelf = Object.fromEntries(Object.keys(shelf).map((k) => [k, { n: 1, by: 'Mochi' }]));
  pets.watch($$('[data-ledge]'), $('[data-letters]')); const wide = innerWidth >= 760;
  pets.open(wide ? [[105, .62, 'sit', 1, 5], [108, .5, 'loaf', -1, 9], [0, 0, 'sit', 1, 2]] : [[100, .5, 'sit', 1, 5], [105, .55, 'loaf', -1, 8], [0, 0, 'sit', 1, 2]]);
  const away = $('#away'), drawAway = () => { const gone = pets.away || pets.still; say($('span', away), pets.still ? 'Let the cats move' : gone ? 'Call the cats back' : 'Send the cats away'); away.title = $('span', away).textContent; $('canvas', away).dataset.art = gone ? 'come' : 'away'; paint($('canvas', away), art($('canvas', away).dataset.art)); away.removeAttribute('aria-pressed'); };
  drawAway(); pets.onHere = drawAway; away.addEventListener('click', () => { if (pets.away || pets.still) pets.here(); else { pets.bye(); room.left(); pets.settings.cats[3].in = false; } drawAway(); });

  // ---- things to press
  const middle = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const todo = $('#w-todo'), boxes = $$('input', todo), saying = $('#todo-say');
  for (const b of boxes) b.addEventListener('change', async () => {
    const note = $('em', b.closest('li')); if (!b.checked) return; if (b.dataset.do === 'scratch' && !pets.settings.things.some((t) => t.kind === 'post')) return; say(saying, 'Looking for a volunteer…'); const who = await pets.act(b.dataset.do, { x: middle(todo)[0], on: pets.ledge(todo).id });
    say(saying, who ? `${who} is on it.` : 'They are all busy. Try again in a moment.'); if (!who) { b.checked = false; return; } if (boxes.every((q) => q.checked)) setTimeout(() => { say(saying, 'That was the whole day. Tomorrow, the same again.'); for (const q of boxes) q.checked = false; }, 7000);
  });
  for (const b of $$('[data-toy]')) b.addEventListener('click', async () => {
    const k = b.dataset.toy, [x, y] = middle($('canvas', b)); if (k === 'yarn') return pets.yarn(x, y);
    if (k === 'wand') { if (pets.wand) return pets.dropWand(); if (matchMedia('(hover: none)').matches || pets.mouse.x < 0) { pets.mouse.x = innerWidth / 2; pets.mouse.y = innerHeight * .55; } b.classList.add('on'); await pets.act('wand', { x }); const t = setInterval(() => { const r = b.getBoundingClientRect(); if (pets.wand && (r.bottom < -300 || r.top > innerHeight + 300)) pets.dropWand(); if (!pets.wand) { clearInterval(t); b.classList.remove('on'); } }, 400); return; }
    pets.act(k, { x });
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') pets.dropWand(); });
  $('#together').addEventListener('click', async () => say($('#together-say'), (await pets.together()) || 'One of them is busy. Try again in a moment.'));
  $('#fetch').addEventListener('click', async () => { if (pets.cats[0]?.prop('find') && pets.found) return say($('#fetch-say'), 'Take the one on the bar first.'); const left = Object.keys(TREASURE).filter((k) => !shelf[k]), who = await pets.fetch(left[Math.random() * left.length | 0]); say($('#fetch-say'), who ? `${who} has gone to look. Give it a moment.` : 'Somebody is already out looking.'); });
  let typedN = 0; $('#pad').addEventListener('input', () => { typedN++; pets.typed(1, $('#w-notes')); });
  for (const p of $$('.piece')) { const k = p.dataset.thing, dots = $('.dots', p); for (const c in CLOTHS) { const b = document.createElement('button'); b.type = 'button'; b.ariaLabel = b.title = CLOTHS[c]; b.style.setProperty('--c', CLOTH[c][0]); b.setAttribute('aria-pressed', c === cloth[k]); b.addEventListener('click', () => { cloth[k] = c; for (const q of dots.children) q.setAttribute('aria-pressed', q === b); drawPieces(); pets.paintThing(k, c); }); dots.append(b); } }
  const room = studio({ letOut: (me, from) => pets.adopt(me, from), sendHome: () => pets.release3(), changed: (me, out) => { if (out && !pets.away) pets.adopt(me); } });
  for (const a of $$('#systems a, #dl')) a.addEventListener('click', () => { if (a.href.includes('/releases/')) pets.act('gift'); }); // the first time, it arrives in a present

  // ---- windows you can move, with whoever is on top
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) for (const w of $$('.win')) {
    const bar = $('.tbar', w); let from = null; bar.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); const r = w.getBoundingClientRect(); from = { x: e.clientX, y: e.clientY, dx: w.dx || 0, dy: w.dy || 0, r }; bar.setPointerCapture(e.pointerId); w.classList.add('moving'); w.style.zIndex = 1 + Math.max(...$$('.win', w.closest('.scene')).map((q) => +getComputedStyle(q).zIndex || 0)); });
    bar.addEventListener('pointermove', (e) => { if (!from) return; const { r } = from, x = Math.max(60 - r.width, Math.min(innerWidth - 60, r.left + e.clientX - from.x)), y = Math.max(8, Math.min(innerHeight - 110, r.top + e.clientY - from.y)); w.dx = from.dx + x - r.left; w.dy = from.dy + y - r.top; w.style.setProperty('--dx', w.dx + 'px'); w.style.setProperty('--dy', w.dy + 'px'); pets.stale = true; });
    const done = () => { from = null; w.classList.remove('moving'); }; bar.addEventListener('pointerup', done); bar.addEventListener('pointercancel', done);
  }
  let W = innerWidth, D = devicePixelRatio; addEventListener('resize', () => { if (innerWidth === W && devicePixelRatio === D) return; W = innerWidth; D = devicePixelRatio; for (const w of $$('.win')) { w.dx = w.dy = 0; w.style.removeProperty('--dx'); w.style.removeProperty('--dy'); } pets.stale = true; drawAll(); drawAway(); drawFinds(); drawPieces(); room.redraw(); });
})();
