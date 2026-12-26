// Make your own cat: a small paint program whose only picture is a cat, and it moves.
import { Cat, ACTS } from '../src/renderer/cat.js';
import { COATS, FUR, makeCoat } from '../src/renderer/cat-art.js';
import { at, dress, face, paint } from './art.js';
import { calmly, whileSeen } from './loop.js';

const $ = (s) => document.querySelector(s), pick = (a) => a[Math.random() * a.length | 0], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const PATTERNS = { tabby: 'Tabby', plain: 'Plain', tuxedo: 'Tuxedo', calico: 'Patches', siamese: 'Siamese' }, WEAR = { none: 'Nothing', bell: 'Bell', bow: 'Bow', scarf: 'Scarf', santa: 'Santa hat' };
const NAMES = { ginger: 'Ginger', biscuit: 'Biscuit', cloud: 'Cloud', smoky: 'Smoky', tuxedo: 'Tuxedo', calico: 'Calico', mocha: 'Mocha', garralina: 'Garralina' };
const HAIR = { Snow: '#fffaf2', Cream: '#f6e6d1', Sand: '#f0c08a', Ginger: '#f8ae57', Caramel: '#c98a52', Cocoa: '#7b5848', Silver: '#b9bdc9', Slate: '#7b8095', Midnight: '#4b4759' }, EYES = { Hazel: '#3a221b', Green: '#4f8a4a', Olive: '#8a8f35', Amber: '#c98516', Blue: '#4c86b8', Navy: '#39465e' };
// Which colours a pattern uses, and what they are called.
const PARTS = { tabby: { base: 'Fur', mark: 'Stripes', light: 'Chest and muzzle' }, plain: { base: 'Fur', light: 'Chest and muzzle' }, tuxedo: { base: 'Suit', light: 'Shirt' }, calico: { base: 'Fur', mark: 'One patch', mark2: 'Another patch' }, siamese: { base: 'Fur', mark: 'Mask and paws' } };
const TIPS = { tabby: 'mark', plain: null, tuxedo: null, calico: 'mark', siamese: 'mark' }, SOCKS = { tabby: 'light', plain: null, tuxedo: 'light', calico: null, siamese: 'mark' };

export function studio({ letOut, sendHome, changed }) {
  const me = { name: 'Bean', nature: 'easy', wear: 'none', coat: 'own', sex: '', fur: { ...FUR, light: HAIR.Snow, iris: EYES.Green } }, cat = new Cat(), model = $('#model'), out = $('#letout'); let isOut = false, zoom = 1, hop = 0;
  const from = (n) => { const c = COATS[n]; return { pattern: c.pattern, base: c.base, mark: c.mark, mark2: c.mark2 || FUR.mark2, light: c.light, iris: c.iris, nose: c.nose, socks: c.socks, tip: c.tip }; };
  const coat = () => (me.coat === 'own' ? makeCoat(me.fur) : COATS[me.coat]);
  const button = (box, label, on, click, draw) => { const b = document.createElement('button'); b.type = 'button'; b.ariaLabel = label; b.title = label; b.setAttribute('aria-pressed', on); const c = document.createElement('canvas'); c.className = 'art'; b.append(c); b.addEventListener('click', click); box.append(b); if (draw) { b.draw = () => paint(c, draw()); b.draw(); } return b; };
  const press = (box, i) => [...box.children].forEach((b, j) => b.setAttribute('aria-pressed', i === j));

  // ---- the tools
  const pats = $('.patterns'), starts = $('#starts'), wears = $('#wears'), paints = $('#paints');
  for (const p in PATTERNS) { const b = button(pats, PATTERNS[p], p === me.fur.pattern, () => { me.coat = 'own'; me.fur = { ...me.fur, pattern: p, socks: SOCKS[p], tip: TIPS[p] }; apply(true); }, () => face(makeCoat({ ...me.fur, pattern: p, socks: SOCKS[p], tip: TIPS[p] }))); b.append(PATTERNS[p]); b.removeAttribute('title'); b.removeAttribute('aria-label'); }
  for (const n in NAMES) button(starts, NAMES[n], false, () => { if (PATTERNS[COATS[n].pattern]) { me.coat = 'own'; me.fur = from(n); } else me.coat = n; me.start = n; apply(true); }, () => face(COATS[n]));
  for (const k in WEAR) button(wears, WEAR[k], k === me.wear, () => { me.wear = k; press(wears, Object.keys(WEAR).indexOf(k)); apply(); }, () => face(coat(), k));
  // One row of colours for each part of the pattern, and a last one to mix.
  const rows = () => {
    if (me.coat !== 'own') { const p = document.createElement('p'); p.className = 'small'; p.textContent = `${NAMES[me.coat]} is a real cat, so there is nothing to repaint: this is how she is. Pick a pattern to go back to your own.`; return paints.replaceChildren(p); }
    const parts = { ...PARTS[me.fur.pattern], iris: 'Eyes' }; paints.replaceChildren(...Object.entries(parts).map(([k, label]) => {
      const row = document.createElement('div'), lab = document.createElement('span'), dots = document.createElement('div'), set = k === 'iris' ? EYES : HAIR, known = Object.values(set).includes(me.fur[k]); row.className = 'row'; lab.className = 'lab'; lab.textContent = label; dots.className = 'dots'; dots.setAttribute('role', 'group'); dots.ariaLabel = label;
      for (const n in set) { const b = document.createElement('button'); b.type = 'button'; b.ariaLabel = n; b.title = n; b.style.setProperty('--c', set[n]); b.setAttribute('aria-pressed', me.fur[k] === set[n]); b.addEventListener('click', () => { me.fur = { ...me.fur, [k]: set[n] }; [...dots.children].forEach((q) => { q.setAttribute('aria-pressed', q === b); q.classList.remove('on'); }); own.style.removeProperty('--c'); own.removeAttribute('aria-pressed'); apply(); }); dots.append(b); }
      const own = document.createElement('label'), input = document.createElement('input'); own.title = 'Any other colour'; input.type = 'color'; input.ariaLabel = `${label}: any other colour`; input.value = me.fur[k]; own.append(input); if (!known) { own.classList.add('on'); own.style.setProperty('--c', me.fur[k]); }
      input.addEventListener('input', () => { me.fur = { ...me.fur, [k]: input.value }; own.classList.add('on'); own.style.setProperty('--c', input.value); for (const q of dots.querySelectorAll('button')) q.setAttribute('aria-pressed', false); apply(); }); dots.append(own); row.append(lab, dots); return row;
    }));
  };
  const apply = (fresh) => { cat.coat = coat(); cat.wearing = dress(me.wear); if (fresh) { cat.squash.v = 3; rows(); press(pats, me.coat === 'own' ? Object.keys(PATTERNS).indexOf(me.fur.pattern) : -1); press(starts, me.start ? Object.keys(NAMES).indexOf(me.start) : -1); } else press(starts, -1); me.start = null; for (const b of [...pats.children, ...wears.children]) b.draw(); if (calmly) draw(); changed(me, isOut); };

  $('#random').addEventListener('click', () => {
    const p = pick(Object.keys(PATTERNS)), hair = Object.values(HAIR), any = () => (Math.random() < .3 ? '#' + (Math.random() * 0xffffff | 0).toString(16).padStart(6, '0') : pick(hair)), base = pick(hair); let mark = pick(hair); while (mark === base) mark = pick(hair);
    me.coat = 'own'; me.fur = { ...FUR, pattern: p, base, mark, mark2: any(), light: p === 'tuxedo' ? pick(['#fffaf2', '#f6e6d1', '#f9d987']) : pick(['#fffaf2', '#f6e6d1', base]), iris: pick(Object.values(EYES)), socks: SOCKS[p], tip: TIPS[p] }; me.wear = pick(Object.keys(WEAR)); press(wears, Object.keys(WEAR).indexOf(me.wear)); apply(true); hop = 1;
  });
  $('#nm').addEventListener('input', (e) => { me.name = e.target.value.trim() || 'Bean'; changed(me, isOut); }); $('#nat').addEventListener('change', (e) => { me.nature = e.target.value; changed(me, isOut); });
  out.addEventListener('click', () => { isOut = !isOut; out.textContent = isOut ? 'Send it home' : 'Let it out'; if (!isOut) return sendHome(); const r = model.getBoundingClientRect(); hop = 1; letOut(me, { x: r.left + r.width / 2, y: clamp(r.top + r.height * .8, 120, innerHeight - 90) }); });

  // ---- the model
  const m = { x: 0, y: 0, on: false }; addEventListener('pointermove', (e) => { const r = model.getBoundingClientRect(); m.x = e.clientX - r.left - r.width / 2; m.y = e.clientY - r.top - r.height * .45; m.on = true; }, { passive: true });
  const draw = () => paint(model, (g, w, h) => { zoom = Math.min(h / 150, w / 130); at(g, w / 2 - 4 * zoom, h - 30, zoom, (q) => { q.fillStyle = 'rgba(120, 70, 40, .13)'; q.beginPath(); q.ellipse(0, 1, 40, 5, 0, 0, 7); q.fill(); cat.draw(q, cat.wearing); }); });
  let brain = (function* () { for (;;) { cat.set('sit', { yaw: .12 }); yield 3 + Math.random() * 4; const k = pick(['yawn', 'meow', 'paw', 'happy', 'turn']); if (k === 'yawn') { cat.play('yawn', 1.95, ACTS.yawn); yield 2.2; } else if (k === 'meow') { cat.play('meow', .6, ACTS.meow); yield 1; } else if (k === 'paw') { cat.set('groom', {}, 10); yield .3; cat.play('groom', 0, ACTS.groom); yield 2.4; cat.stop(); } else if (k === 'happy') { cat.set('sit', { happy: 1, yaw: .1 }); yield 1.6; } else { cat.set('stand'); yield .5; cat.face = -cat.face; yield .9; } } })(), wait = 0;
  cat.scale = 1; cat.snap('sit'); apply(true); draw(); if (!calmly) whileSeen(model, 60, (dt) => { if (hop) { hop = 0; cat.squash.v = 5; cat.headY.v = -120; cat.earTwitch[0] = .6; } wait -= dt; if (wait <= 0) wait = brain.next().value; const d = Math.hypot(m.x, m.y) || 1, k = Math.min(1, d / 160); cat.look.tx = m.on ? m.x / d * k : 0; cat.look.ty = m.on ? m.y / d * k : 0; cat.step(dt); draw(); });
  return { left() { isOut = false; out.textContent = 'Let it out'; }, redraw() { for (const b of [...pats.children, ...starts.children, ...wears.children]) b.draw(); draw(); } };
}
