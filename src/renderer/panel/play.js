// Things to do together.
import { h, icon, coatOf } from '../kit.js';
import { seg, head } from './controls.js';

export function play(app) {
  const { t } = app, el = h('div'); let who = null, stage = h('div');
  const draw = () => {
    if (who !== null && !app.s.cats[who].in) who = null; const lead = coatOf(app.s.cats[who ?? app.in[0].n]), things = app.s.things || [], has = (k) => things.some((o) => o.kind === k), card = (k) => { const [name, what] = t('g_' + k); return h('button', { className: 'game', onclick: () => app.act(k, who) }, icon(k, 48, lead), h('div', {}, h('b', {}, name), h('small', {}, what))); };
    stage.replaceChildren(app.in.length > 1 ? h('div', { className: 'who' }, h('b', { style: 'font-weight:550' }, t('who')), seg([[null, t('all')], ...app.in.map((c) => [c.n, c.name])], who, (v) => { who = v; draw(); }, t('who'))) : '',
      h('div', { className: 'games' }, ['wand', 'snacks', 'yarn', 'hide', 'fly', 'box'].map(card)), h('div', { className: 'gh' }), h('div', { className: 'games' }, ['call', 'gift', 'feed', 'bath', 'nap', 'watch', ...(has('bed') ? ['bed'] : []), ...(has('post') ? ['scratch'] : [])].map(card)));
  };
  el.append(head(t('playT'), t('playLead')), stage); draw(); return { el, settings: (s, old) => { if (JSON.stringify(s.cats) !== JSON.stringify(old.cats)) draw(); } };
}
