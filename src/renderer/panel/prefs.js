import { h } from '../kit.js';
import { seg, toggle, head } from './controls.js';

export function prefs(app) {
  let on = false; const { t, init } = app, el = h('div'), look = async () => { const v = await app.desk.ask('startup'); if (v !== on) { on = v; draw(); } }, row = (title, small, end) => h(end?.matches?.('.toggle') ? 'label' : 'div', {}, h('div', { className: 'txt' }, h('b', {}, title), small && h('small', {}, small)), end), sw = (k, title, small, then) => row(title, small, toggle(app.s[k], (v) => { app.set({ [k]: v }); then?.(v); }, title));
  const draw = () => {
    const vol = h('input', { type: 'range', min: 5, max: 100, value: Math.round(app.s.purrVol * 100), 'aria-label': t('vol'), oninput: (e) => { fill(e.target); app.set({ purrVol: e.target.value / 100 }); } }), fill = (r) => r.style.setProperty('--v', (r.value - 5) / 95 * 100 + '%'); fill(vol); const volRow = row(t('vol'), '', vol); volRow.hidden = !app.s.purr; const tidy = h('button', { className: 'btn', onclick: async () => { await app.desk.ask('icons-restore'); tidy.textContent = t('tidied'); setTimeout(() => { tidy.textContent = t('tidy'); }, 1600); } }, t('tidy'));
    const boot = toggle(on, async (v) => { on = boot.checked = await app.desk.ask('startup', v); }, t('boot'));
    el.replaceChildren(head(t('prefs')), h('h2', { className: 'st' }, t('look')), h('div', { className: 'group' }, row(t('size'), '', seg([[.42, 'S'], [.55, 'M'], [.75, 'L'], [1.05, 'XL']], app.s.size, (v) => app.set({ size: v }), t('size'))), row(t('lang'), '', seg([['auto', t('langA')], ['en', 'English'], ['ca', 'Català']], app.s.lang, (v) => app.set({ lang: v }), t('lang'))), sw('sound', t('sound'), t('soundS')), sw('purr', t('purr'), t('purrS'), (v) => { volRow.hidden = !v; }), volRow, row(t('boot'), t('bootS'), boot)),
      h('h2', { className: 'st' }, t('limits')), h('div', { className: 'group' }, ...(init.windows ? [sw('icons', t('icons'), t('iconsS')), sw('paws', t('paws'), t('pawsS')), sw('hideFullscreen', t('hideFull'), t('fullS'))] : []), sw('private', t('priv'), t('privS'))), init.windows ? h('div', { style: 'margin:-8px 0 22px' }, tidy) : '',
      h('h2', { className: 'st' }, t('about')), h('div', { className: 'group' }, row('Desktop Cat', t('version', { s: init.version }), h('button', { className: 'btn', onclick: () => app.desk.send('site') }, t('site')))));
  };
  draw(); look(); addEventListener('focus', look); return { el, close: () => removeEventListener('focus', look), settings: (s, old) => { if (['sound', 'purr', 'icons', 'paws', 'hideFullscreen', 'private', 'size'].some((k) => s[k] !== old[k])) draw(); } };
}
