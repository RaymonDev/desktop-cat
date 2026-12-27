// The menu on a cat, on a bed or on a scratching post: right-click. Small and quick, for the mouse or the
// keyboard. Everything there is to choose at leisure lives in the window (panel/).
import { h, icon, coatOf, CLOTH } from './kit.js';
import { DO, act, status } from './acts.js';
import { tr, langOf } from './text.js';
import { waves, notch } from './sounds.js';
import { setSound } from './audio.js';

export class Menu {
  constructor(root, cats, desk, onset) { Object.assign(this, { root, cats, desk, onset, t: tr('en'), el: null }); addEventListener('keydown', (e) => this.key(e)); }
  speak(settings, system) { this.t = tr(langOf(settings, system)); }
  get open() { return !!this.el; }
  close() { if (!this.el) return; const e = this.el; this.el = null; e.classList.add('out'); setTimeout(() => e.remove(), 110); for (const w of this.cats) w.menuOpen = false; this.desk.send('focus', false); }
  item(label, fn, { pic: p, key, sub, coat, cls = '' } = {}) {
    const b = h('button', { className: 'item ' + cls, role: 'menuitem', tabIndex: -1, onmouseenter: () => { b.focus({ preventScroll: true }); if (!b.closest('.sub')) this.fold(sub && b); }, onclick: () => { if (sub) return this.fold(b, true); this.close(); fn(); } }, p ? icon(p, 22, coat) : h('span', { className: 'gap' }), h('span', { className: 'txt' }, label), key && h('kbd', {}, key), sub && h('span', { className: 'more' }, '›'));
    if (sub) b.sub = sub; return b;
  }
  // How loud they are. The loudspeaker turns them off and on again.
  volume(w) {
    const t = this.t, tell = (done) => { if (!done) return setSound(v); const o = { sound: v > 0, vol: v || w.settings.vol }; this.onset({ ...w.settings, ...o }); this.desk.send('set', o); }, put = (to, done) => { v = notch(to); r.value = v * 100; r.style.setProperty('--v', v); b.replaceChildren(icon(waves(v), 22)); tell(done); }; let v = w.settings.sound ? w.settings.vol : 0;
    const r = h('input', { type: 'range', min: 0, max: 100, value: v * 100, tabIndex: -1, 'aria-label': t('vol'), oninput: () => put(r.value / 100), onchange: () => put(r.value / 100, true) }), b = h('button', { className: 'mute', tabIndex: -1, title: t('mute'), 'aria-label': t('mute'), onmousedown: (e) => e.preventDefault(), onclick: () => r.mute() }, icon(waves(v), 22)); r.style.setProperty('--v', v);
    r.mute = () => put(v ? 0 : w.settings.vol, true); r.nudge = (d) => put(Math.round((v + d) * 10) / 10, true); return h('div', { className: 'item vol', onmouseenter: () => { r.focus({ preventScroll: true }); this.fold(null); } }, b, r);
  }
  // Opens the submenu that belongs to b, or closes the one that is open.
  fold(b, enter) {
    const m = this.el; if (!m) return; if (m.fold !== b) { m.fold?.classList.remove('on'); m.subEl?.remove(); m.subEl = null; m.fold = b; } if (!b?.sub) { m.fold = null; return; } if (!m.subEl) { b.classList.add('on'); m.subEl = h('div', { className: 'ctx sub', role: 'menu' }, b.sub()); m.append(m.subEl); const r = m.getBoundingClientRect(), s = m.subEl, w = s.offsetWidth, H = s.offsetHeight, right = r.right + w - 6 < innerWidth; s.style.left = (right ? r.width - 7 : -w + 3) + 'px'; s.style.top = Math.min(b.offsetTop - 6, this.floor - r.top - H - 8) + 'px'; }
    if (enter) m.subEl.querySelector('button')?.focus({ preventScroll: true });
  }
  key(e) {
    if (!this.el) return; const inSub = document.activeElement?.closest('.sub'), box = inSub || this.el, l = [...box.querySelectorAll('button:not(.mute), input')].filter((b) => inSub || !b.closest('.sub')), i = l.indexOf(document.activeElement), go = (n) => { l[(n + l.length) % l.length]?.focus({ preventScroll: true }); };
    if (e.key === 'Escape') { if (inSub) { const b = this.el.fold; this.fold(null); b.focus(); } else this.close(); } else if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(-1); else if (l[i]?.nudge && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) l[i].nudge(e.key === 'ArrowRight' ? .1 : -.1); else if (l[i]?.mute && (e.key === 'Enter' || e.key === ' ')) l[i].mute(); else if (e.key === 'ArrowRight' && l[i]?.sub) this.fold(l[i], true); else if (e.key === 'ArrowLeft' && inSub) { const b = this.el.fold; this.fold(null); b.focus(); } else return; e.preventDefault();
  }
  put(kids, x, y, floor) {
    this.el?.remove(); this.floor = floor; const el = this.el = h('div', { className: 'ctx', role: 'menu' }, kids); this.root.append(el); const w = el.offsetWidth, H = el.offsetHeight; let L = x + 6; if (L + w > innerWidth - 8) L = x - w - 6; const top = Math.max(8, Math.min(floor - H - 8, y - 14));
    el.style.left = Math.max(8, L) + 'px'; el.style.top = top + 'px'; el.style.transformOrigin = `${x > L ? w : 0}px ${Math.max(0, Math.min(H, y - top))}px`; this.desk.send('focus', true);
  }
  // On a cat: his name, what he is doing, and what you can do together.
  show(x, y, w = this.cats[0]) {
    if (!w) return; for (const c of this.cats) c.menuOpen = c === w; const t = this.t, me = w.me, coat = coatOf(me), s = status([w])[0], run = (k) => () => { if (!(w.busy && w.hidden)) act(this.cats, k, w.n); }, line = () => h('hr'), more = this.cats.filter((c) => !c.dismissed).length > 1;
    const say = (d) => t(d.startsWith('x_') && t(d) === d ? 'x_' : d.startsWith('x_') ? d : 'd_' + d, { s: t.of(s.b || '', this.cats.find((c) => c.me.name === s.b)?.me.sex) }, me.sex), games = ['wand', 'snacks', 'yarn', 'hide', 'fly', 'box', 'gift'];
    this.put([
      h('div', { className: 'who' }, h('b', {}, me.name), me.sex ? h('span', { title: t(me.sex) }, me.sex === 'f' ? '♀\uFE0E' : '♂\uFE0E') : null, h('small', {}, say(s.d))),
      line(), this.item(t('come'), run('call'), { pic: 'call', coat, key: 'Ctrl+Alt+C' }), this.item(t('play'), null, { pic: 'yarn', sub: () => games.map((k) => this.item(t('g_' + k)[0], run(k), { pic: k, coat })) }), this.item(t('feed'), run('feed'), { pic: 'feed' }), this.item(w.asleep ? t('wake') : t('nap'), run(w.asleep ? 'wake' : 'nap'), { pic: 'nap', coat }), this.item(t('bath'), run('bath'), { pic: 'bath', coat }), this.item(t('watch'), run('watch'), { pic: 'watch', coat }),
      line(), this.volume(w), this.item(t('open'), () => this.desk.send('panel', 'cats/' + w.n), { cls: 'strong' }), more && this.item(t('home', { s: t.of(me.name, me.sex) }), () => { const cats = w.settings.cats.map((c, i) => (i === w.n ? { ...c, in: false } : c)); this.onset({ ...w.settings, cats }); this.desk.send('set', { cats }); }), this.item(t(more ? 'byeAll' : 'bye'), () => { for (const c of [...this.cats]) c.do(c.hidden ? c.quit() : c.bye()); }),
    ], x, y, w.geo.floor);
  }
  showThing(x, y, o, w) {
    const t = this.t, set = (f) => { const things = f(w.settings.things || []); this.onset({ ...w.settings, things }); this.desk.send('set', { things }); };
    this.put([h('div', { className: 'who' }, h('b', {}, t(o.kind))), h('div', { className: 'dots' }, Object.keys(CLOTH).map((c) => h('button', { className: 'dot' + (c === o.color ? ' on' : ''), style: `background:${CLOTH[c][0]}`, 'aria-label': c, onclick: () => { this.close(); set((l) => l.map((q) => (q.id === o.id ? { ...q, color: c } : q))); } }))), h('hr'), this.item(t('open'), () => this.desk.send('panel', 'home'), { cls: 'strong' }), this.item(t('put'), () => set((l) => l.filter((q) => q.id !== o.id)))], x, y, w.geo.floor);
  }
}
