// Where the pictures go in the Windows app: each is a small window of its own (native/src/layers.rs).
// The same three things as src/renderer/stage.js.
import { pen } from './pen.js';
import { F } from './cat.js';

const N = globalThis.N, WEAR = { none: 0, santa: 1, bow: 2, scarf: 3, bell: 4 };
export const motion = { speed: 0, at: 0 }; // pixels a second: how fast the fastest thing on the screen is going
export const LOOK = { sharp: 4 };
class Style { constructor(id, z) { this.id = id; this.z = z; } set zIndex(v) { N.z(this.id, v === '' ? this.z : +v); } set display(v) { N.show(this.id, v !== 'none'); } }
const element = (id, z) => ({ id, style: new Style(id, z), remove() { N.drop(id); } });

export function sprite(w, h, ox, oy, draw, scale, z = 1, by) {
  const d = N.dpr(), k = d * scale, r = Math.max(w, h) * k / 2, id = N.add(Math.ceil(w * k), Math.ceil(h * k), ox * k, oy * k, z, z === 9 && by ? by.n + 1 : 0); // sparks and hearts share a window
  const o = { el: element(id, z), x: 0, y: 0, rot: 0, sx: 1, sy: 1, a: 1, paint(fn = draw) { N.open(id); N.setTransform(k, 0, 0, k, ox * k, oy * k); fn(pen); N.done(id); }, put() { // what nobody could see is not done
    const t = motion.at, far = Math.max(Math.abs(o.x - o.px) * d, Math.abs(o.y - o.py) * d, Math.abs(o.rot - o.pr) * r, Math.abs(o.sx - o.psx) * r, Math.abs(o.sy - o.psy) * r, Math.abs(o.a - o.pa) * 24); if (far < .1 && t - o.pt < 200) return; if (t > o.pt) motion.speed = Math.max(motion.speed, far / (t - o.pt) * 1000);
    o.px = o.x; o.py = o.y; o.pr = o.rot; o.psx = o.sx; o.psy = o.sy; o.pa = o.a; o.pt = t; N.put(id, o.x, o.y, o.rot, o.sx, o.sy, o.a);
  }, px: NaN, py: 0, pr: 0, psx: 1, psy: 1, pa: 1, pt: 0 };
  o.paint(); return o;
}
export const catEl = (_root, w) => { const id = N.add(1, 1, 0, 0, 5, 0); w.catId = id; return element(id, 5); };

export const stage = {
  render() {
    const c = this.cat, s = c.s, b = this.boxProp; N.show(this.catId, !this.hidden);
    if (!this.hidden) {
      if (b) c.squash.x = 0; s[F.atX] = c.x; s[F.atY] = c.y; s[F.rot] = c.rot.x; s[F.swing] = c.swing.x; s[F.sink] = this.sink.x; s[F.rim] = this.rim ?? NaN; s[F.lid] = b ? b.spring.x : NaN; s[F.loose] = c.held || c.inBox || c.air || c.tailFree ? 1 : 0;
      c.compose(); motion.speed = Math.max(motion.speed, N.cat(this.catId, s, c.coatId, WEAR[this.wear] || 0, this.mode !== 'ground' ? 0 : 12));
    }
  },
  putAll() { if (this.lead) for (const o of this.props) o.put(); for (const f of this.fx) f.put(); },
};
