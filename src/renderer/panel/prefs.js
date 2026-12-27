import { h } from '../kit.js';
import { seg, toggle, head } from './controls.js';

export function prefs(app) {
  let on = false, volRow; const { t, init } = app, el = h('div'), look = async () => { const v = await app.desk.ask('startup'); if (v !== on) { on = v; draw(); } }, row = (title, small, end) => h(end?.matches?.('.toggle') ? 'label' : 'div', {}, h('div', { className: 'txt' }, h('b', {}, title), small && h('small', {}, small)), end), sw = (k, title, small, then) => row(title, small, toggle(app.s[k], (v) => { app.set({ [k]: v }); then?.(v); }, title));
  const draw = () => {
    const slide = (k, on, name) => { const r = h('input', { type: 'range', min: 5, max: 100, value: Math.round(app.s[k] * 100), 'aria-label': `${name}: ${t('vol')}`, oninput: () => { fill(); app.set({ [k]: r.value / 100 }); } }), fill = () => r.style.setProperty('--v', (r.value - 5) / 95 * 100 + '%'), line = row(t('vol'), '', r); fill(); line.hidden = !app.s[on]; line.move = () => { if (!r.matches(':active')) { r.value = Math.round(app.s[k] * 100); fill(); } }; return line; };
    volRow = slide('vol', 'sound', t('sound')); const purrVol = slide('purrVol', 'purr', t('purr')), tidy = h('button', { className: 'btn', onclick: async () => { await app.desk.ask('icons-restore'); tidy.textContent = t('tidied'); setTimeout(() => { tidy.textContent = t('tidy'); }, 1600); } }, t('tidy'));
    const boot = toggle(on, async (v) => { on = boot.checked = await app.desk.ask('startup', v); }, t('boot'));
    el.replaceChildren(head(t('prefs')), h('h2', { className: 'st' }, t('look')), h('div', { className: 'group' }, row(t('size'), '', seg([[.42, 'S'], [.55, 'M'], [.75, 'L'], [1.05, 'XL']], app.s.size, (v) => app.set({ size: v }), t('size'))), row(t('lang'), '', seg([['auto', t('langA')], ['en', 'English'], ['ca', 'Català']], app.s.lang, (v) => app.set({ lang: v }), t('lang'))), sw('sound', t('sound'), t('soundS'), (v) => { volRow.hidden = !v; }), volRow, sw('purr', t('purr'), t('purrS'), (v) => { purrVol.hidden = !v; }), purrVol, row(t('boot'), t('bootS'), boot)),
      h('h2', { className: 'st' }, t('limits')), h('div', { className: 'group' }, ...(init.windows ? [sw('icons', t('icons'), t('iconsS')), sw('paws', t('paws'), t('pawsS')), sw('hideFullscreen', t('hideFull'), t('fullS'))] : []), sw('private', t('priv'), t('privS'))), init.windows ? h('div', { style: 'margin:-8px 0 22px' }, tidy) : '',
      h('h2', { className: 'st' }, t('about')), h('div', { className: 'group' }, row('Desktop Cat', t('version', { s: init.version }), h('button', { className: 'btn', onclick: () => app.desk.send('site') }, t('site')))));
  };
  draw(); look(); addEventListener('focus', look); return { el, close: () => removeEventListener('focus', look), settings: (s, old) => { if (['sound', 'purr', 'icons', 'paws', 'hideFullscreen', 'private', 'size'].some((k) => s[k] !== old[k])) draw(); else if (s.vol !== old.vol) volRow.move(); } };
}
