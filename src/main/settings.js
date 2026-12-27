// What is remembered between visits: up to four cats, and how you like things.
const CATS = [
  { in: true, name: 'Mochi', coat: 'ginger', wear: 'auto', sex: '', nature: 'cuddly', fur: null },
  { in: false, name: 'Miso', coat: 'smoky', wear: 'none', sex: '', nature: 'rascal', fur: null },
  { in: false, name: 'Nori', coat: 'tuxedo', wear: 'none', sex: '', nature: 'sleepy', fur: null },
  { in: false, name: 'Tofu', coat: 'calico', wear: 'bow', sex: '', nature: 'shy', fur: null },
];
const REST = { size: .55, sound: true, vol: .6, purr: false, purrVol: .5, things: [], shelf: {}, nextGift: 0, lang: 'auto', icons: true, paws: true, hideFullscreen: true, private: false, pets: 0, visits: 0, met: null };

// saved: whatever was in the file, also from the days when there were at most two cats.
function load(saved) {
  const old = saved && typeof saved === 'object' ? saved : {}, s = { ...REST }, cats = CATS.map((c) => ({ ...c }));
  for (const k in REST) if (k in old) s[k] = old[k];
  if (Array.isArray(old.cats)) cats.forEach((c, i) => Object.assign(c, old.cats[i]));
  else for (const [i, n] of [[0, ''], [1, '2']]) for (const k of ['name', 'coat', 'wear', 'sex']) if (old[k + n] !== undefined) cats[i][k] = old[k + n];
  if (!Array.isArray(old.cats) && old.two) cats[1].in = true;
  if (!cats.some((c) => c.in)) cats[0].in = true;
  s.cats = cats; return s;
}
module.exports = { load, CATS };
