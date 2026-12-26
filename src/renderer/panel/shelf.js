// What they have brought you so far.
import { h, pic } from '../kit.js';
import { TREASURE } from '../home-art.js';
import { head } from './controls.js';

export function shelf(app) {
  const { t } = app, el = h('div'), total = Object.keys(TREASURE).length;
  const draw = () => { const have = app.s.shelf || {}, n = Object.keys(have).length, day = (d) => new Date(d + 'T12:00').toLocaleDateString(document.documentElement.lang, { day: 'numeric', month: 'long' });
    el.replaceChildren(head(t('shelf'), t('shelfLead'), h('b', { style: 'white-space:nowrap' }, t('shelfN', { a: n, b: total }))), h('div', { className: 'shelf' }, Object.entries(TREASURE).map(([k, [rare, art]]) => { const e = have[k];
      return h('div', { className: 'find' + (e ? '' : ' no') }, e && e.n > 1 && h('span', { className: 'x2' }, '×' + e.n), pic(58, 54, (g) => { g.save(); g.translate(29, 27.5); g.scale(1.92, 1.92); art(g); g.restore(); if (!e) { g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(122,84,52,.24)'; g.fillRect(0, 0, 80, 80); } }), h('b', {}, e ? t('t_' + k) : t('notYet')), h('small', {}, e ? t('by', { s: app.called(e.by), d: day(e.at) }) : rare === 3 ? t('rare') : '')); }))); };
  draw(); return { el, settings: (s, old) => { if (JSON.stringify(s.shelf) !== JSON.stringify(old.shelf)) draw(); } };
}
