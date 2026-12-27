// What a cat is made of, in numbers: coats and poses. The drawing is in cat-art.js (web, Mac, Linux)
// and in native/src/art.rs (Windows); both read this.
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// clean: plain flanks. No pale patch on the side while walking; the white belly still
// shows when he rolls over, stands up or hangs from your hand.
export const COATS = {
  ginger: { ink: '#5a3423', base: '#f8ae57', far: '#e8954a', mark: '#e6853a', light: '#fff3e0', ear: '#f7a1a0', nose: '#e8787c', iris: '#3a221b', pattern: 'tabby', socks: 'light', tip: 'light' },
  biscuit:{ ink: '#5f4034', base: '#ffe3c6', far: '#f3cba6', mark: '#f3b98b', light: '#fffaf2', ear: '#f9a9a4', nose: '#ea868a', iris: '#3a221b', pattern: 'tabby', socks: null, tip: 'mark' },
  cloud:  { ink: '#5b4a47', base: '#fffaf2', far: '#eadfd3', mark: '#f0e4d6', light: '#ffffff', ear: '#f9b4b6', nose: '#ee8f97', iris: '#39465e', pattern: 'plain', socks: null, tip: null },
  smoky:  { ink: '#3b3a48', base: '#a9adbd', far: '#9196a9', mark: '#7b8095', light: '#f6f4f2', ear: '#eda9b1', nose: '#d97f8a', iris: '#2c2b38', pattern: 'tabby', socks: 'light', tip: 'mark', clean: true },
  tuxedo: { ink: '#25222e', base: '#4b4759', far: '#3b3848', mark: '#3f3b4d', light: '#fffaf3', ear: '#d98f9b', nose: '#f09aa2', iris: '#1d1a24', pattern: 'tuxedo', socks: 'light', tip: null, glow: '#fff0b8' },
  calico: { ink: '#54382d', base: '#fff6e9', far: '#ecdcc9', mark: '#f2a04e', mark2: '#5d4a47', light: '#ffffff', ear: '#f8adad', nose: '#ea8288', iris: '#33211c', pattern: 'calico', socks: null, tip: 'mark' },
  mocha:  { ink: '#4b332b', base: '#f6e6d1', far: '#dcc5ac', mark: '#7b5848', light: '#fff7ea', ear: '#a87468', nose: '#6d4a40', iris: '#4c86b8', pattern: 'siamese', socks: 'mark', tip: 'mark' },
  // Garralina is a real cat: dark mask and boots, a white bib, white gloves, and a back that goes from tan to russet.
  garralina: { ink: '#33221c', base: '#b37a4c', far: '#4a332b', mark: '#3d2a25', mask: '#2a1e1c', crown: '#8a6044', brow: '#b58a63', cheek: '#d6b08a', thigh: '#8c583a', light: '#fff9f1', ear: '#71514a', nose: '#1f1514', mouth: '#7d4d48', iris: '#8ba5b3', pupil: '#17100f', pattern: 'snowshoe', socks: 'light', tip: null, clean: true, dark: true, ears: 1.2, tall: 1.2, nick: true,
    back: ['#7f4e36', '#8f5a39', '#a5693d', '#b98351', '#cfa577', '#dcbd97'] },
};

// Your own cat: a few colours are enough, the rest follows from them.
const hsl = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), a = Math.max(r, g, b), z = Math.min(r, g, b), l = (a + z) / 2, d = a - z; return [!d ? 0 : a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
const hex = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2; return '#' + [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6].map((v) => Math.round(clamp(v + m) * 255).toString(16).padStart(2, '0')).join(''); };
export const FUR = { pattern: 'tabby', base: '#f0c08a', mark: '#c98a52', mark2: '#5d4a47', light: '#fff6ea', iris: '#4f7f4a', nose: '#e8878a', socks: 'light', tip: 'mark' };
export function makeCoat(o) {
  const f = { ...FUR, ...o }, [h, s, l] = hsl(f.base), dark = l < .42; // a dark coat needs light rings around the eyes, or they disappear
  return { ...f, ink: hex(s < .06 ? .4 : h, clamp(s * .5, .1, .42), clamp(l * .34, .13, .27)), far: hex(h, s * .95, l * .89), ear: mixHex('#f4a3a6', f.base, dark ? .72 : .82), clean: true, dark, glow: dark || hsl(f.iris)[2] > .42 ? (dark ? '#fff0b8' : null) : null };
}

// ---- poses -----------------------------------------------------------------
// h = hips, m = middle, c = chest (x, y, radius). H = head. Feet are absolute;
// f/b = front/back leg, n/f = near/far side. t* = tail.
export const STAND = {
  hx: -19, hy: -28, hr: 17.5, mx: -1, my: -28, mr: 18, cx: 17, cy: -30, cr: 16.5,
  Hx: 25, Hy: -58, tilt: 0, yaw: .34, pitch: 0, sq: 0,
  fnx: 21, fny: 0, ffx: 11, ffy: 0, bnx: -23, bny: 0, bfx: -13, bfy: 0,
  legs: 1, haunch: 0, hindpaw: 0,
  ta: -2.15, tc: .95, tk: 1, tw: -.55, tl: 46, tbx: -32, tby: -34, tfront: 0,
  flip: 0, tum: 1, tuck: 0, paws: 0, spread: 0, eye: 1, happy: 0, wide: 0, mouth: 0, tongue: 0, earL: 0, earR: 0, blush: 1,
};
const P = (o) => ({ ...STAND, ...o });
const SIT = P({ hx: -9, hy: -19.5, hr: 19.5, mx: -3, my: -30, mr: 18, cx: 4, cy: -39, cr: 15, Hx: 7, Hy: -66, yaw: .2, tum: 0,
  fnx: 15, ffx: 6, bnx: -4, bfx: -4, haunch: 1, hindpaw: 1, tbx: -24, tby: -8, ta: 3.0, tc: -1.7, tk: .9, tw: -1.0, tl: 38 });
const S = (o) => ({ ...SIT, ...o });
export const POSES = {
  stand: STAND,
  sit: SIT,
  loaf: P({ hx: -16, hy: -18.5, hr: 18.5, mx: 0, my: -20, mr: 20, cx: 16, cy: -18, cr: 18, Hx: 20, Hy: -42, yaw: .24, tum: 0, tuck: 1,
    fnx: 16, ffx: 10, bnx: -16, bfx: -10, legs: 0, tbx: -26, tby: -12, ta: 2.5, tc: -2.5, tk: .5, tw: 0, tl: 52, tfront: 1 }),
  sleep: P({ hx: -19, hy: -17.5, hr: 17.5, mx: -2, my: -20.5, mr: 20.5, cx: 15, cy: -16.5, cr: 16.5, Hx: 23, Hy: -22.5, tilt: .1, yaw: .06, pitch: .16, tum: 0,
    fnx: 10, ffx: 6, bnx: -16, bfx: -10, legs: 0, tbx: -27, tby: -12, ta: 2.5, tc: -2.5, tk: .46, tw: 0, tl: 60, tfront: 1, eye: 0 }),
  stretch: P({ hx: -20, hy: -36, hr: 17, mx: 1, my: -24, mr: 14.5, cx: 21, cy: -15, cr: 14, Hx: 29, Hy: -36, pitch: -.16, yaw: .3,
    fnx: 58, ffx: 50, bnx: -22, bfx: -14, ta: -1.9, tc: .9, tl: 48, tbx: -31, tby: -44, eye: 0, happy: 1 }),
  crouch: P({ hx: -21, hy: -23, hr: 17.5, mx: -2, my: -19, mr: 16.5, cx: 18, cy: -16, cr: 15, Hx: 30, Hy: -33, pitch: .1, yaw: .5,
    fnx: 28, ffx: 20, bnx: -25, bfx: -16, ta: 3.0, tc: .5, tw: -.5, tl: 44, tbx: -36, tby: -25, wide: 1 }),
  leap: P({ hx: -24, hy: -33, hr: 15.5, mx: -1, my: -38, mr: 15.5, cx: 22, cy: -43, cr: 15, Hx: 37, Hy: -63, yaw: .5, pitch: -.1,
    fnx: 45, fny: -31, ffx: 38, ffy: -28, bnx: -45, bny: -17, bfx: -39, bfy: -13, ta: 2.8, tc: -.5, tw: .3, tl: 46, tbx: -38, tby: -36, wide: .6 }),
  fall: P({ hx: -17, hy: -34, hr: 16.5, mx: 0, my: -34, mr: 16.5, cx: 17, cy: -31, cr: 15.5, Hx: 25, Hy: -55, yaw: .3, pitch: .14,
    fnx: 30, fny: -3, ffx: 17, ffy: -2, bnx: -29, bny: -7, bfx: -16, bfy: -5, ta: -2.2, tc: .4, tw: -.3, tl: 46, tbx: -29, tby: -42, wide: 1, earL: -.3, earR: -.3 }),
  hang: P({ hx: -3, hy: -21, hr: 17, mx: -1, my: -38, mr: 14.5, cx: 0, cy: -53, cr: 13.5, Hx: 2, Hy: -79, yaw: .06, pitch: .05, tum: 2,
    fnx: 12, fny: -38, ffx: -12, ffy: -38, bnx: 7, bny: 1, bfx: -13, bfy: 1, ta: 2.2, tc: -1.9, tw: .5, tl: 42, tbx: -13, tby: -12, wide: .5, earL: -.25, earR: -.25 }),
  belly: P({ hx: -19, hy: -17, hr: 17, mx: -1, my: -18.5, mr: 18.5, cx: 16, cy: -16.5, cr: 16, Hx: 39, Hy: -31, tilt: 2.75, yaw: 0, pitch: -.08, flip: 1, tum: 1,
    fnx: 17, fny: -36, ffx: 7, ffy: -36, bnx: -25, bny: -35, bfx: -15, bfy: -36, ta: 2.9, tc: .25, tw: 0, tl: 40, tbx: -33, tby: -9, happy: 1, eye: 0 }),
  yawn: S({ mouth: 1, eye: 0, pitch: -.3, Hy: -67.5, sq: -.5, tilt: -.06, earL: -.35, earR: -.35 }),
  groom: S({ paws: 1, fnx: 17, fny: -45, tilt: .2, pitch: .2, yaw: .12, eye: 0, happy: 0, tongue: 1, Hx: 8, Hy: -64 }),
  bat: S({ paws: 1, fnx: 40, fny: -27, cx: 8, cy: -37, Hx: 15, Hy: -62, yaw: .55, pitch: .15, wide: 1, tilt: .05 }),
  shy: S({ paws: 1, spread: 5, fnx: 20, fny: -47, ffx: -14, ffy: -47, eye: 0, happy: 1, yaw: 0, pitch: .06, Hx: 5, tilt: -.05 }),
  upright: P({ hx: -5, hy: -23, hr: 18, mx: -2, my: -34, mr: 17, cx: 1, cy: -45, cr: 14.5, Hx: 4, Hy: -73, yaw: .3, tum: 2, paws: 1,
    fnx: 33, fny: -47, ffx: 29, ffy: -56, spread: 3, bnx: 6, bny: 0, bfx: -14, bfy: 0, ta: 2.9, tc: -1.2, tw: -1.2, tl: 40, tbx: -20, tby: -14, wide: 1 }),
  // in mid-air, both paws out in front to clap something shut
  snatch: P({ hx: -11, hy: -27, hr: 16.5, mx: -5, my: -39, mr: 15.5, cx: 4, cy: -51, cr: 14.5, Hx: 2, Hy: -76, yaw: .5, pitch: -.46, tilt: -.2, tum: 2, paws: 1,
    fnx: 40, fny: -66, ffx: 36, ffy: -76, spread: 2, bnx: -12, bny: -2, bfx: -21, bfy: -4, ta: 2.5, tc: -.7, tw: .4, tl: 44, tbx: -25, tby: -20, wide: 1 }),
  // a proper bath: over the shoulder, the chest, one leg up in the air, and the tail held in front
  flank: S({ hx: -7, cx: 1, cy: -37, Hx: -15, Hy: -45, yaw: -.5, pitch: .3, tilt: -.34, tongue: 1, eye: 0, fnx: 13 }),
  chest: S({ Hx: 11, Hy: -57, yaw: .3, pitch: .48, tilt: .1, tongue: 1, eye: 0 }),
  legup: P({ hx: -8, hy: -17, hr: 18.5, mx: -3, my: -27, mr: 17, cx: 5, cy: -34, cr: 14.5, Hx: 9, Hy: -47, yaw: -.24, pitch: .46, tilt: -.2, tum: 2, haunch: 0, hindpaw: 0, legs: 1,
    fnx: 17, fny: 0, ffx: 8, ffy: 0, bnx: -34, bny: -61, bfx: 9, bfy: -2, ta: 3.0, tc: -.4, tw: -.4, tl: 40, tbx: -23, tby: -7, tongue: 1, eye: 0 }),
  tailwash: S({ hx: -8, cx: 6, cy: -34, Hx: 17, Hy: -39, yaw: .28, pitch: .4, tilt: .16, tongue: 1, eye: 0, tfront: 1, tbx: -22, tby: -8, ta: 2.6, tc: -2.7, tk: .55, tw: 0, tl: 66 }),
  eat: P({ hx: -20, hy: -26, hr: 18, mx: -1, my: -23, mr: 17.5, cx: 17, cy: -20, cr: 15.5, Hx: 32, Hy: -30, pitch: .42, yaw: .34, tilt: .12, fnx: 24, ffx: 14, bnx: -23, bfx: -13, eye: 0, happy: 1, tbx: -33, tby: -31 }),
  box: S({ hx: -4, mx: -2, cx: 1, Hx: 3, hr: 15, mr: 16.5, hy: -18, my: -26, cy: -34, Hy: -58, yaw: .05, haunch: 0, hindpaw: 0, legs: 0, tbx: -20, tby: -28, ta: -2.0, tc: .8, tw: -.6, tl: 40 }),
  peek: P({ hx: -22, hy: -32, hr: 17, mx: 0, my: -26, mr: 16, cx: 20, cy: -18, cr: 14.5, Hx: 34, Hy: -26, pitch: .46, yaw: .3, tilt: .2, fnx: 25, ffx: 16, tbx: -34, tby: -38, wide: .8 }),
};

export function mix(a, b, t, out = {}) { for (const k in b) out[k] = lerp(a[k], b[k], t); return out; }

export function mixHex(a, b, t) { const q = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = q(a), y = q(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join(''); }
