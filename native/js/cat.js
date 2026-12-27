// The cat as the brain knows it (src/renderer/cat.js), with its numbers in memory that native/src/cat.rs
// works on: it takes the 240 little steps a second, and JavaScript only says what to aim for.
import { POSES, STAND, COATS } from '../../src/renderer/cat-data.js';
import { ACTS, Spring } from '../../src/renderer/moves.js';
import { coatId } from './cat-art.js';
export * from '../../src/renderer/moves.js';

const N = globalThis.N, KEYS = Object.keys(STAND), n = KEYS.length, B = n * 5, FIELDS = N.fields().split(' '), F = Object.fromEntries(FIELDS.map((k, i) => [k, B + i])), KEY = Object.fromEntries(KEYS.map((k, i) => [k, i])), NAMES = Object.keys(POSES), MOODS = ['calm', 'happy', 'alert', 'asleep', 'angry'];
N.poses(Float64Array.from(NAMES.flatMap((p) => KEYS.map((k) => POSES[p][k]))));
const by = (proto, names, at) => { for (const [k, i] of names) Object.defineProperty(proto, k, at(i)); };
class View { constructor(s, at) { this.s = s; this.at = at; } } by(View.prototype, KEYS.map((k, i) => [k, i]), (i) => ({ get() { return this.s[this.at + i]; }, set(v) { this.s[this.at + i] = v; } })); // a pose, in there
class XV { constructor(s, at) { this.s = s; this.at = at; } get x() { return this.s[this.at]; } set x(v) { this.s[this.at] = v; } get v() { return this.s[this.at + 1]; } set v(v) { this.s[this.at + 1] = v; } } // a spring, in there
class Look { constructor(s) { this.s = s; } get tx() { return this.s[F.lookTX]; } set tx(v) { this.s[F.lookTX] = v; } get ty() { return this.s[F.lookTY]; } set ty(v) { this.s[F.lookTY] = v; } }
class Ears { constructor(s) { this.s = s; } get 0() { return this.s[F.twitchL]; } set 0(v) { this.s[F.twitchL] = v; } get 1() { return this.s[F.twitchR]; } set 1(v) { this.s[F.twitchR] = v; } }

export class Cat {
  constructor() {
    const s = this.s = new Float64Array(N.size()); this.x = this.y = 0; this.wear = null; this.air = this.tailFree = false; this.inBox = null; this.over = {}; this.fn = null; this.coat = 'ginger';
    this.cur = new View(s, 0); this.final = new View(s, n * 3); this.work = new View(s, n * 4); this.squash = new XV(s, F.squashX); this.headX = new XV(s, F.headXX); this.headY = new XV(s, F.headYX); this.look = new Look(s); this.earTwitch = new Ears(s);
    this.rot = new Spring(13, .8); this.swing = new Spring(8.5, .22); s.fill(NaN, n * 2, n * 3); KEYS.forEach((k, i) => { s[i] = s[n * 3 + i] = POSES.sit[k]; });
    this.set('sit'); this.scale = 1.05; this.face = 1; s[F.dir] = s[F.turn] = 1; s[F.duty] = .62; s[F.stride] = 6; s[F.blinkT] = 2; s[F.blinkA] = -1; s[F.tailA] = .2; s[F.rim] = s[F.lid] = NaN;
  }
  set(pose, over = {}, stiff = 11) { const s = this.s; this.pose = pose; this.over = over; s[F.pose] = NAMES.indexOf(pose); s[F.stiff] = stiff; s.fill(NaN, n * 2, n * 3); for (const k in over) s[n * 2 + KEY[k]] = over[k]; }
  play(_name, dur, fn) { const s = this.s; this.fn = fn; s[F.actOn] = 1; s[F.actT] = s[F.actW] = s[F.actOut] = 0; s[F.actDur] = dur; }
  stop() { this.s[F.actOut] = 1; }
  get act() { return this.s[F.actOn] ? this.fn : null; }
  get turning() { return Math.abs(this.theta - (this.face > 0 ? 0 : Math.PI)) > .05; }
  snap(pose) { this.set(pose); KEYS.forEach((k, i) => { this.s[i] = POSES[pose][k]; this.s[n + i] = 0; }); }
  get mood() { return MOODS[this.s[F.mood]]; } set mood(v) { this.s[F.mood] = Math.max(0, MOODS.indexOf(v)); }
  get held() { return !!this.s[F.held]; } set held(v) { this.s[F.held] = v ? 1 : 0; }
  get coat() { return this._coat; } set coat(v) { if (v === this._coat) return; this._coat = v; this.coatId = coatId(COATS[v] || v); }
  step(dt) { N.step(this.s, dt); }
  compose() { const s = this.s; N.compose1(s); if (s[F.actOn]) this.fn(this.work, s[F.actT]); N.compose2(s); }
  hit(x, y) { const h = N.hit(this.s, x, y); return h ? (h > 1 ? 'head' : 'body') : null; }
}
by(Cat.prototype, ['scale', 'speed', 'face', 'theta', 'time', 'bliss', 'blissT', 'dir', 'gait', 'phase'].map((k) => [k, F[k]]), (i) => ({ get() { return this.s[i]; }, set(v) { this.s[i] = v; } }));
export { F };
