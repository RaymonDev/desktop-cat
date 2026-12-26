// Who lives here, and what each of them is like.
import { h, pic, icon, coatOf, face, at } from '../kit.js';
import { COATS, FUR, makeCoat } from '../cat-art.js';
import { Cat, ACTS } from '../cat.js';
import { dress, santaHat, scarf, bow, bell } from '../props-art.js';
import { NATURES } from '../nature.js';
import { seg, tiles, head, loop } from './controls.js';

const pick = (a) => a[Math.random() * a.length | 0], rnd = (a, b) => a + Math.random() * (b - a), hsl = (a, s, l) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = `hsl(${a} ${s}% ${l}%)`; return c.fillStyle; };
const WEAR = { auto: null, none: null, santa: (g) => at(16, 25, .66, (q) => { q.translate(0, 20); santaHat(q, 0, 0); })(g), scarf: (g) => at(20, 13, .8, (q) => scarf(q, { Hx: -1, Hy: -30, cx: -1, cy: -1, tilt: 0 }))(g), bell: (g) => at(20, 15, 1, (q) => bell(q, { Hx: -1, Hy: -30, cx: -1, cy: -1, tilt: 0 }))(g), bow: (g) => at(20, 18, 1.1, (q) => { q.translate(-15, 21); bow(q, 0, 0); })(g) };

export function cats(app) {
  const { t } = app, el = h('div'), slots = h('div', { className: 'slots' }), body = h('div'); el.append(head(t('cats')), slots, body); let small = [], stop = null, live = null; if (!app.s.cats[app.sel]?.in) app.sel = app.s.cats.findIndex((c) => c.in);
  const drawSlots = () => { small = []; slots.replaceChildren(...app.s.cats.map((c, n) => {
    if (!c.in) return h('button', { className: 'slot add', onclick: () => add(n) }, '+ ' + t('addCat')); const say = h('small', {}, app.doing(n)); small[n] = say; return h('button', { className: 'slot' + (n === app.sel ? ' on' : ''), 'aria-pressed': String(n === app.sel), onclick: () => { app.sel = n; draw(); } }, pic(46, 46, face(coatOf(c), c.wear)), h('div', {}, h('b', {}, c.name), say));
  })); };
  // A new one never looks like somebody who is already here.
  const add = (n) => { const used = app.in.map((c) => c.coat), me = app.s.cats[n], coat = me.met || !used.includes(me.coat) ? me.coat : Object.keys(COATS).find((k) => !used.includes(k)) || me.coat; app.sel = n; app.cat(n, { in: true, met: true, coat }); draw(); };
  const draw = () => { drawSlots(); edit(); };

  function edit() {
    stop?.(); const n = app.sel, me = () => app.s.cats[n], c = me(), f = c.sex, up = (o) => { app.cat(n, o); drawSlots(); };
    // ---- the portrait: click it
    const cv = pic(236, 262, null, 1.5), cat = live = new Cat(); cat.scale = 1.72; cat.snap('sit'); cat.x = 0; let next = 1.6, busy = 0; const dressed = () => { cat.coat = me().coat === 'own' ? makeCoat(me().fur) : me().coat; cat.wearF = dress(me().wear); }; dressed();
    const act = (k) => { const A = { groom: () => { cat.set('groom', {}, 10); cat.play('groom', 2.4, ACTS.groom); return 2.6; }, legup: () => { cat.set('legup', {}, 9); cat.play('bath', 3, ACTS.legup); return 3.2; }, loaf: () => { cat.set('loaf', {}, 8); return 3; }, happy: () => { cat.set('sit', { happy: 1 }, 9); cat.play('nuzzle', 1.6, ACTS.nuzzle); return 1.8; }, yawn: () => { cat.set('sit'); cat.play('yawn', 1.95, ACTS.yawn); return 2.2; }, tilt: () => { cat.set('sit', { tilt: pick([-.2, .2]), wide: .5 }, 10); return 1.6; }, stretch: () => { cat.set('stretch', {}, 7); return 2; }, sleep: () => { cat.set('sleep', {}, 6); return 3.6; }, bat: () => { cat.set('bat', {}, 14); cat.play('bat', .7, ACTS.bat); return 1; } }; busy = A[k](); };
    const likes = { rascal: ['bat', 'tilt', 'bat', 'groom'], sleepy: ['sleep', 'yawn', 'loaf', 'yawn'], cuddly: ['happy', 'groom', 'happy', 'loaf'], shy: ['loaf', 'tilt', 'groom'], easy: ['groom', 'tilt', 'yawn', 'legup', 'loaf', 'stretch'] };
    cv.onclick = () => { act('happy'); cat.squash.v = 3; }; cv.title = c.name; cv.onmousemove = (e) => { cat.look.tx = (e.offsetX / 236 - .5) * 1.6; cat.look.ty = (e.offsetY / 262 - .45) * 1.4; }; cv.onmouseleave = () => { cat.look.tx = cat.look.ty = 0; };
    stop = loop((dt) => { if (busy > 0) { busy -= dt; if (busy <= 0) { cat.stop(); cat.set('sit', {}, 9); next = rnd(1.5, 3.5); } } else if ((next -= dt) < 0) act(pick(likes[me().nature] || likes.easy)); cat.step(dt); cv.paint((g) => { g.fillStyle = '#eebf87'; g.fillRect(0, 214, 236, 60); g.fillStyle = 'rgba(90,52,35,.85)'; g.fillRect(0, 213, 236, 1.5); g.fillStyle = 'rgba(90,40,20,.14)'; g.beginPath(); g.ellipse(112, 232, 66, 9, 0, 0, 7); g.fill(); g.translate(108, 232); cat.draw(g, cat.wearF); }); });
    // ---- the form
    const name = h('input', { className: 'field', value: c.name, maxLength: 16, spellcheck: false, 'aria-label': t('name'), style: 'width:190px', onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = e.target.value.trim(); if (v) up({ name: v }); else e.target.value = me().name; } });
    const note = h('div', { className: 'note' }, t('n_' + c.nature, {}, f)[1]), own = h('div'), kinds = [...Object.keys(COATS), 'own'], ownPic = () => pic(46, 40, face(makeCoat(me().fur || FUR)));
    const coats = tiles(kinds.map((k) => [k, t('c_' + k), k === 'own' ? h('span', { className: 'mine' }, ownPic(), t('c_own')) : pic(46, 40, face(COATS[k])), k === 'own' ? 'height:46px;padding:0 13px 0 4px' : 'width:54px;height:46px']), c.coat, (k) => { up(k === 'own' && !me().fur ? { coat: k, fur: { ...FUR } } : { coat: k }); dressed(); cat.squash.v = 2; custom(); }, t('coat'));
    const custom = () => {
      if (me().coat !== 'own') return own.replaceChildren(); const fur = () => me().fur || FUR, change = (o) => { up({ fur: { ...fur(), ...o } }); dressed(); coats.querySelector('.mine canvas').replaceWith(ownPic()); }, well = (k) => h('label', { className: 'well' }, h('input', { type: 'color', value: fur()[k], oninput: (e) => { const v = e.target.value; clearTimeout(well.t); well.t = setTimeout(() => change({ [k]: v }), 40); } }), t('fur_' + k));
      own.replaceChildren(h('div', { className: 'own' }, h('div', { className: 'line', style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' }, seg(['tabby', 'plain', 'tuxedo', 'calico', 'siamese'].map((p) => [p, t('p_' + p)]), fur().pattern, (p) => { change({ pattern: p }); custom(); }, t('pattern')), h('button', { className: 'btn', onclick: () => { change(lucky()); custom(); cat.squash.v = 3; } }, t('surprise'))),
        h('div', { className: 'wells' }, ['base', ...(fur().pattern === 'plain' && fur().socks !== 'mark' && fur().tip !== 'mark' || fur().pattern === 'tuxedo' ? [] : ['mark']), ...(fur().pattern === 'calico' ? ['mark2'] : []), 'light', 'iris', 'nose'].map(well)),
        h('div', { style: 'display:flex;gap:12px;align-items:center' }, h('b', { style: 'font-weight:550' }, t('socks')), seg([[null, t('s_none')], ['light', t('s_light')], ['mark', t('s_mark')]], fur().socks, (v) => { change({ socks: v }); custom(); }, t('socks')))));
    };
    custom();
    const alone = app.in.length < 2;
    body.replaceChildren(h('div', { className: 'editor' }, h('div', {}, h('div', { className: 'stage' }, cv), h('div', { className: 'under' }, h('button', { className: 'btn', onclick: () => app.act('call', n) }, t('comeB')), h('button', { className: 'btn', disabled: alone, onclick: () => { app.cat(n, { in: false }); app.sel = app.s.cats.findIndex((q) => q.in); draw(); } }, t('homeB')))),
      h('div', { className: 'form' },
        h('span', {}, t('name')), h('div', { className: 'line' }, name, seg([['f', t('f')], ['m', t('m')], ['', t('none')]], c.sex, (v) => { up({ sex: v }); edit(); }, t('sex'))),
        h('span', {}, t('nature')), h('div', {}, seg(Object.keys(NATURES).map((k) => [k, t('n_' + k, {}, f)[0]]), c.nature || 'easy', (k) => { up({ nature: k }); note.textContent = t('n_' + k, {}, f)[1]; act(likes[k][0]); }, t('nature')), note),
        h('span', {}, t('coat')), h('div', {}, coats, own),
        h('span', {}, t('wear')), tiles(Object.keys(WEAR).map((k) => [k, t('w_' + k), WEAR[k] ? pic(40, 36, WEAR[k]) : k === 'auto' ? pic(40, 36, seasons) : pic(40, 36, (g) => { g.strokeStyle = '#a98a6d'; g.lineWidth = 1.6; g.beginPath(); g.arc(20, 18, 8, 0, 7); g.moveTo(14.4, 23.6); g.lineTo(25.6, 12.4); g.stroke(); }), 'width:54px;height:44px']), c.wear, (k) => { up({ wear: k }); dressed(); }, t('wear')))));
  }
  draw(); return { el, close: () => stop?.(), status: () => small.forEach((e, n) => { const s = app.doing(n); if (e && e.textContent !== s) e.textContent = s; }), settings: (s, old) => { if (s.cats.map((c) => c.in).join() !== old.cats.map((c) => c.in).join()) { if (!s.cats[app.sel]?.in) app.sel = s.cats.findIndex((c) => c.in); draw(); } } };
}
// A leaf, a snowflake and the sun: whatever it is time for.
function seasons(g) { g.save(); g.translate(20, 18); g.strokeStyle = '#5a3423'; g.lineWidth = 1.5; g.lineCap = 'round'; g.fillStyle = '#f8d06a'; g.beginPath(); g.arc(-6, -4, 5, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#e39a4c'; g.beginPath(); g.moveTo(8, -9); g.bezierCurveTo(14, -5, 12, 2, 7, 4); g.bezierCurveTo(2, 0, 3, -7, 8, -9); g.fill(); g.stroke(); g.strokeStyle = '#5b9bb5'; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.moveTo(Math.cos(a) * 6 - 1, Math.sin(a) * 6 + 8); g.lineTo(-Math.cos(a) * 6 - 1, -Math.sin(a) * 6 + 8); } g.stroke(); g.restore(); }
// Real cats come in these: ginger, cream, grey, brown, black, white. The eyes may be anything a cat has.
function lucky() {
  const [a, s, l] = pick([[rnd(24, 34), rnd(70, 92), rnd(62, 74)], [rnd(28, 40), rnd(40, 70), rnd(80, 90)], [rnd(210, 250), rnd(4, 14), rnd(52, 76)], [rnd(18, 30), rnd(25, 45), rnd(34, 55)], [rnd(230, 300), rnd(4, 12), rnd(20, 30)], [40, rnd(20, 60), rnd(93, 97)]]), light = hsl(38, 80, rnd(94, 98)), pattern = pick(['tabby', 'tabby', 'plain', 'tuxedo', 'calico', 'siamese']);
  return { pattern, base: hsl(a, s, l), mark: pattern === 'calico' ? hsl(rnd(24, 34), 80, rnd(58, 66)) : hsl(a - 5, s * .9, l < 40 ? l + 13 : l * (pattern === 'siamese' ? .42 : .78)), mark2: hsl(20, 14, rnd(24, 34)), light, iris: hsl(...pick([[rnd(95, 150), 35, rnd(30, 42)], [rnd(38, 48), 75, rnd(40, 48)], [rnd(200, 215), 45, rnd(42, 55)], [22, 45, 17]])), nose: hsl(rnd(350, 362) % 360, rnd(45, 70), rnd(58, 72)), socks: pattern === 'siamese' ? 'mark' : pick(['light', 'light', null, 'mark']), tip: pattern === 'siamese' ? 'mark' : pick(['light', 'mark', null]) };
}
