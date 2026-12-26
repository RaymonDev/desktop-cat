// What you can ask of a cat, from its menu or from the window. And what each one is up to.
export const DO = {
  call: (w) => w.do(w.call()), watch: (w) => w.do(w.as('watch', w.watch(180))), nap: (w) => w.do(w.nap(90)), wake: (w) => { if (w.asleep) w.do(w.wake()); }, bath: (w) => w.do(w.groom()), feed: (w) => w.do(w.feed()),
  wand: (w) => w.do(w.prop('wand') ? w.sit(2) : w.wand()), snacks: (w) => w.do(w.snacks()), hide: (w) => w.do(w.hide()), box: (w) => w.do(w.box()), fly: (w) => { const b = w.mate(); w.do(b ? w.flutter(b) : w.butterfly()); },
  yarn: (w) => { w.throwBall(w.cat.x + 160 * (w.cat.x < w.geo.w / 2 ? 1 : -1), Math.max(60, w.cat.y - 380), 0, 0); w.ballgame(); }, gift: (w) => w.do(w.surf && !w.surf.id && !w.cat.inBox ? w.unwrap() : w.call()), bed: (w) => w.do(w.lounge()), scratch: (w) => w.do(w.scratch()),
};
const EACH = new Set(['call', 'watch', 'nap', 'wake', 'bath', 'feed', 'bed', 'scratch']), SAY = { feed: 'eat', wand: 'wand', snacks: 'snacks', hide: 'hide', box: 'box', fly: 'butterfly', yarn: 'yarn', bed: 'lounge', scratch: 'scratch', bath: 'groom', watch: 'watch', call: 'call' };

// who: which of settings.cats, or null for everyone. One starts a game, and the others see to it that they are not left out.
export function act(cats, what, who = null) {
  if (!DO[what]) return; const free = cats.filter((w) => !w.dismissed && !w.gone && !(w.busy && w.hidden) && w.mode !== 'held'), l = who === null ? free : free.filter((w) => w.n === who); if (!l.length) return;
  for (const w of who === null && !EACH.has(what) ? [l.find((w) => !w.asleep && !w.busy) || l[0]] : l) { DO[what](w); w.last = SAY[what] || w.last; }
}

export const status = (cats) => cats.filter((w) => !w.dismissed).map((w) => {
  const b = w.scene?.pair?.find((q) => q !== w), d = w.mode === 'held' ? 'held' : w.petting ? 'petted' : w.asleep ? 'asleep' : w.cat.inBox ? 'box' : null, name = w.scene?.pair?.[0]?.last; return { n: w.n, d: d || (b ? 'x_' + name : w.last || 'hang'), b: b && !d ? b.me.name : null };
});
