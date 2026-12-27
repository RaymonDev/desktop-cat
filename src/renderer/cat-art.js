// The cat, drawn from scratch every frame with Canvas 2D.
//
// Units: the cat faces right, stands on y = 0 and is about 100 units tall.
// Everything soft (body, legs, tail) is a "sweep": circles strung along a curve.
// Drawing all the outlines first and all the fills afterwards melts the parts
// into one plush silhouette, the way an illustrator would ink it.

import { mixHex } from './cat-data.js';
export * from './cat-data.js';

const TAU = Math.PI * 2;
const OUT = 1.9; // ink thickness
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- sweeps ----------------------------------------------------------------
function bez(p0, p1, p2, t) { const u = 1 - t; return u * u * p0 + 2 * u * t * p1 + t * t * p2; }
// A shape is a function that traces itself onto the context. (Not Path2D: hundreds
// per frame is native memory the garbage collector never notices.)
// Only the circles that matter are traced, with straight tangents in between: the same shape
// to within a twentieth of a unit, for a fraction of the work.
function bones(pts) {
  if (pts.bones) return pts.bones; const n = pts.length - 1, o = [pts[0]]; let i = 0;
  while (i < n) {
    let j = i + 1; for (; j < n; j++) { const a = pts[i], b = pts[j + 1], m = pts[(i + j + 1) >> 1], u = ((i + j + 1 >> 1) - i) / (j + 1 - i), dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; if (Math.abs((m[0] - a[0]) * dy - (m[1] - a[1]) * dx) / d > .05 || Math.abs(lerp(a[2], b[2], u) - m[2]) > .05) break; }
    o.push(pts[i = j]);
  }
  return pts.bones = o;
}
const sweep = (pts, grow) => (g) => {
  let p = null, r = 0; for (const q of bones(pts)) {
    const R = Math.max(.1, q[2] + grow); g.moveTo(q[0] + R, q[1]); g.arc(q[0], q[1], R, 0, TAU);
    if (p) { const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy), s = (r - R) / d; if (d > .01 && Math.abs(s) < 1) { const c = Math.sqrt(1 - s * s), ux = dx / d, uy = dy / d, ax = ux * s - uy * c, ay = uy * s + ux * c, bx = ux * s + uy * c, by = uy * s - ux * c; g.moveTo(p[0] + ax * r, p[1] + ay * r); g.lineTo(p[0] + bx * r, p[1] + by * r); g.lineTo(q[0] + bx * R, q[1] + by * R); g.lineTo(q[0] + ax * R, q[1] + ay * R); g.closePath(); } }
    p = q; r = R;
  }
};
const fillS = (g, s, c) => { g.fillStyle = c; g.beginPath(); s(g); g.fill(); };
const strokeS = (g, s) => { g.beginPath(); s(g); g.stroke(); };
const clipS = (g, s) => { g.beginPath(); s(g); g.clip(); };
// Vertical gradients, made once per context on a 0..1 ramp and stretched into place.
const ramps = new WeakMap();
function ramp(g, key, stops, y0, y1) { let m = ramps.get(g); if (!m) ramps.set(g, m = {}); let q = m[key]; if (!q) { q = m[key] = g.createLinearGradient(0, 0, 0, 1); for (const [o, c] of stops) q.addColorStop(o, c); } g.save(); g.translate(0, y0); g.scale(1, y1 - y0); g.fillStyle = q; g.fillRect(-160, -2, 320, 5); g.restore(); }
function curve(x0, y0, r0, x1, y1, r1, x2, y2, r2, n = 26) {
  const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([bez(x0, x1, x2, t), bez(y0, y1, y2, t), bez(r0, r1, r2, t)]); } return o;
}
// Colours that melt into each other along a sweep: 48 steps, mixed once.
const blends = {};
const blend = (l, t) => { const key = l.join(), q = blends[key] ||= Array.from({ length: 48 }, (_, i) => { const u = i / 47 * (l.length - 1), k = Math.min(l.length - 2, u | 0); return mixHex(l[k], l[k + 1], u - k); }); return q[Math.round(clamp(t) * 47)]; };
const melt = (g, pts, l, from = 0, to = 1) => { const n = pts.length, c = (i) => blend(l, (i / (n - 1) - from) / (to - from)); for (let i = 0, j; i < n; i = j) { const k = c(i); for (j = i + 1; j < n && c(j) === k; j++); fillS(g, sweep(j - i === n ? pts : pts.slice(i, j), .4), k); } }; // a stretch of one colour goes in one go
const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), rot, 0, TAU); };

function bodyPts(p) {
  // Middle control is pushed so the curve actually passes through m.
  const mx = 2 * p.mx - (p.hx + p.cx) / 2, my = 2 * p.my - (p.hy + p.cy) / 2, mr = 2 * p.mr - (p.hr + p.cr) / 2;
  return curve(p.hx, p.hy, p.hr, mx, my, mr, p.cx, p.cy, p.cr, 34);
}
function legPts(ax, ay, fx, fy, bend, r0, r1) {
  const kx = (ax + fx) / 2 + bend, ky = (ay + fy) / 2;
  const o = curve(ax, ay, r0, kx, ky, (r0 + r1) / 2, fx, fy - r1, r1, 30);
  o.push([fx + 1.6, fy - r1 + .2, r1], [fx + 2.8, fy - r1 + .5, r1 - .4]); // the little toe-bean end
  return o;
}
const TN = 66;
const sample = (a, s) => { const q = s * (a.length - 1), i = Math.min(a.length - 2, q | 0); return lerp(a[i], a[i + 1], q - i); };
export function tailPts(p, off, c = 1) { // off: angle offsets along the tail, base to tip
  const n = TN, o = []; let x = p.tbx, y = p.tby;
  for (let i = 0; i <= n; i++) {
    const s = i / n, a = p.ta + p.tc * smooth(0, p.tk, s) + p.tw * s * s + (off ? sample(off, s) : 0);
    o.push([x, y, lerp(5.4, 4.5, s)]);
    x += Math.cos(a) * c * p.tl / n; y += Math.sin(a) * p.tl / n;
  }
  return o;
}

// ---- the cat ---------------------------------------------------------------
// f: { tail, turn, breathe, lookX, lookY, blink, floor }
export function drawCat(g, p, coat, f = {}) {
  const C = coat, ink = C.ink;
  const br = (f.breathe || 0);
  p = { ...p, mr: p.mr + br * .55, my: p.my - br * .5, cr: p.cr + br * .25, Hy: p.Hy - br * .55 };
  g.lineJoin = g.lineCap = 'round';

  const floor = f.floor ?? 0; // tail may not sink below this (null = free)
  const c = f.turn ?? 1, side = 1 - c;
  if (side > .001) { // squeeze positions, never radii: the body reads as turning, not as flipping
    for (const k of ['hx', 'mx', 'cx', 'Hx', 'fnx', 'ffx', 'bnx', 'bfx', 'tbx']) p[k] *= c;
    p.fnx += 6 * side; p.ffx -= 6 * side; p.bnx += 8 * side; p.bfx -= 8 * side; p.yaw *= c; p.haunch *= smooth(.35, .8, c); p.hindpaw *= smooth(.35, .8, c);
  }
  const farC = side > .001 ? mixHex(C.far, C.base, side) : C.far;
  const tail = tailPts(p, f.tail, c);
  if (f.floor !== null) for (const q of tail) q[1] = Math.min(q[1], floor - q[2]);
  const body = bodyPts(p);
  const L = p.legs, rr = (r) => r * lerp(.55, 1, L);
  const ay = (y, k) => y + k;
  const farF = legPts(p.cx - 3 - p.spread, ay(p.cy, 5 - 3 * (p.paws > .5 ? 1 : 0)), p.ffx, p.ffy, 0, rr(7), rr(5.6));
  const farB = legPts(p.hx + 5, ay(p.hy, 5), p.bfx, p.bfy, -2, rr(8), rr(5.6));
  const nearF = legPts(p.cx + 1 + p.spread, ay(p.cy, p.paws > .5 ? 2 : -1), p.fnx, p.fny, 0, rr(7.4), rr(5.9));
  const nearB = legPts(p.hx - 1, ay(p.hy, 5), p.bnx, p.bny, -2.5, rr(9), rr(5.9));

  const fillP = (shape, c) => fillS(g, shape, c);
  const drawTail = (over) => {
    if (over) { // wrapped in front: no ink where the tail grows out of the body
      g.save(); g.globalCompositeOperation = 'destination-over'; fillP(sweep(tail, OUT), ink); g.restore();
      fillP(sweep(tail.slice(20), OUT), ink);
    } else fillP(sweep(tail, OUT), ink);
    const t = sweep(tail, 0); fillP(t, C.base);
    g.save(); clipS(g, t);
    if (C.back) melt(g, tail, [C.thigh, C.mark, C.mark, C.mask], over ? -.1 : 0, 1);
    if (C.pattern === 'tabby') for (const i of over ? [32, 42] : [18, 30, 42]) band(g, tail, i, 2.8, C.mark);
    if (C.tip) { g.fillStyle = C.tip === 'light' ? C.light : C.mark; for (const q of tail.slice(C.pattern === 'siamese' ? 20 : 52)) { ell(g, q[0], q[1], q[2] + 1, q[2] + 1); g.fill(); } }
    g.restore();
  };
  const leg = (pts, c, sockC, front) => {
    fillP(sweep(pts, 0), c); if (C.back) melt(g, pts, front ? [C.back[4], C.mark] : [C.thigh, C.mark], front ? .22 : .3, front ? .66 : .8);
    if (sockC) { g.save(); clipS(g, sweep(pts, 0)); const e = pts[pts.length - 1], k = pts[22]; g.fillStyle = sockC; ell(g, (e[0] + k[0]) / 2 + .8, (e[1] + k[1]) / 2 + 1.2, 9.5, 6.2); g.fill(); g.restore(); }
  };
  const sock = C.socks ? C[C.socks] : null;
  const sockOn = (pts) => { g.save(); clipS(g, sweep(pts, 0)); const e = pts[pts.length - 1], k = pts[22]; g.fillStyle = sock; ell(g, (e[0] + k[0]) / 2 + .8, (e[1] + k[1]) / 2 + 1.2, 9.5, 6.2); g.fill(); g.restore(); };
  const toes = (pts) => { const e = pts[pts.length - 1]; g.strokeStyle = ink; g.globalAlpha = .75; g.lineWidth = 1.05; g.beginPath(); for (const d of [-.4, 2.5]) { g.moveTo(e[0] + d, e[1] + 4.6); g.lineTo(e[0] + d + .25, e[1] + 2.2); } g.stroke(); g.globalAlpha = 1; };

  if (p.tfront < .5) drawTail();
  if (L > .03) for (const q of [farB, farF]) { if (q === farF && p.paws > .5 && p.ffy < -8) continue; fillP(sweep(q, OUT), ink); leg(q, farC, sock && mixHex(sock, farC, .28 * c * (C.back ? .4 : 1)), q === farF); }

  // body + near legs share one silhouette
  const up = p.paws > .5, nearLeg = !up && L > .03;
  fillP(sweep(body, OUT), ink);
  if (L > .03) { fillP(sweep(nearB, OUT), ink); if (nearLeg) fillP(sweep(nearF, OUT), ink); }
  const bp = sweep(body, 0);
  fillP(bp, C.base);
  g.save(); clipS(g, bp); paintBody(g, p, C, body, c); g.restore();
  if (L > .03) { leg(nearB, C.base); if (nearLeg) leg(nearF, C.base, null, true); }
  const uni = (q) => { bp(q); if (L > .03) { sweep(nearB, 0)(q); if (nearLeg) sweep(nearF, 0)(q); } };
  const shade = (shape) => { g.save(); clipS(g, shape); shadeBody(g, p); g.restore(); };
  if (p.haunch < .5) shade(uni);
  if (L > .03) { if (sock) { sockOn(nearB); if (nearLeg) sockOn(nearF); } toes(nearB); if (nearLeg) toes(nearF); }
  if (p.tuck > .08) for (const d of [3, -9]) { const k = p.tuck, r = 4.6 * k, x = p.cx + d * c, q = [[x, -r, r], [x + 5 * k * c, -r, r]]; fillP(sweep(q, OUT * k), ink); fillP(sweep(q, 0), sock || C.base); }

  // sitting: the round thigh and the hind paw peeking out
  if (p.haunch > .02) {
    g.save(); g.globalAlpha = p.haunch;
    const hx = p.hx + 3.5, hy = p.hy + 5.6, th = (q) => q.ellipse(hx, hy, 13, 13.6, 0, 0, TAU);
    const hk = p.hindpaw, pr = 4.6 * hk, pw = [0, .5, 1].map((u) => [hx + 5 + u * 8 * hk, -pr, pr]);
    if (hk > .08) { g.globalAlpha = 1; fillP(sweep(pw, OUT * hk), ink); fillP(sweep(pw, 0), sock || C.base); g.globalAlpha = p.haunch; }
    g.save(); clipS(g, bp); if (C.back) { clipS(g, th); melt(g, body, C.back, .05, .95); g.fillStyle = C.thigh; g.globalAlpha = p.haunch * .1; for (let r = 11; r > 5; r--) { ell(g, hx + .5, hy + 1.6, r, r); g.fill(); } g.globalAlpha = p.haunch; } else fillP(th, C.base);
    if (C.pattern === 'tabby') { g.strokeStyle = C.mark; g.lineWidth = 3.4; for (const k of [-3.5, 3]) { g.beginPath(); g.moveTo(hx - 17, hy + k - 2); g.quadraticCurveTo(hx - 11, hy + k + .6, hx - 6, hy + k - .8); g.stroke(); } }
    g.restore();
    shade(uni);
    g.strokeStyle = ink; g.lineWidth = OUT * .95; g.beginPath(); g.ellipse(hx, hy, 13, 13.6, 0, -1.2, .55); g.stroke();
    g.restore();
  }
  if (p.tfront >= .5) {
    drawTail(bp);
  }
  if (f.behindHead) f.behindHead(g, p);
  drawHead(g, p, C, f);
  if (up) for (const [q, c] of [[farF, C.base], [nearF, C.base]]) { if (q === farF && p.ffy > -8) continue; const cut = q.slice(p.ffy < -8 || p.fny < -40 ? 9 : 4); fillP(sweep(cut, OUT), ink); leg(q.slice(4), c, null, true); if (sock) { const e = q.slice(-9); g.save(); clipS(g, sweep(q, 0)); fillP(sweep(e, 1), sock); g.restore(); } }
  if (f.front) f.front(g, p);
}

function band(g, pts, i, w, c) { const a = pts[i - 3], b = pts[i + 3], an = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(pts[i][0] - Math.cos(an) * 8, pts[i][1] - Math.sin(an) * 8); g.lineTo(pts[i][0] + Math.cos(an) * 8, pts[i][1] + Math.sin(an) * 8); g.stroke(); }

function paintBody(g, p, C, pts, turn) {
  // tummy / bib. tum: 0 hidden, 1 seen from the side, 2 facing you (upright). It is a spring and
  // only ever *nearly* gets to 1, so the switch from one view to the other sits half-way, at 1.5.
  const up = p.tum > 1.5, flank = 1 - smooth(1.05, 1.5, p.tum);
  const at = (t) => pts[Math.round(t * (pts.length - 1))];
  const normal = (t) => { const a = at(clamp(t - .04)), b = at(clamp(t + .04)); const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const k = p.flip > .5 ? -1 : 1; return [k * (b[1] - a[1]) / d, -k * (b[0] - a[0]) / d]; };
  if (C.pattern === 'calico') {
    g.fillStyle = C.mark; let q = at(.12); ell(g, q[0] - 2, q[1] - 9, 15, 13, .3); g.fill();
    g.fillStyle = C.mark2; q = at(.6); ell(g, q[0] + 1, q[1] - 13, 13, 9, -.15); g.fill();
  }
  if (C.back) melt(g, pts, C.back, .05, .95);
  if (C.pattern !== 'siamese') {
    g.fillStyle = C.light;
    const c = at(1); if (p.flip < .5) { ell(g, c[0] + (8.5 + (C.clean ? 6.5 * (1 - p.haunch) * clamp(p.legs) * clamp(1 - p.paws) * clamp(2 - p.tum) : 0)) * turn, c[1] + 5, p.cr * .8, p.cr * 1.0, .1); g.fill(); }
    const k = up ? smooth(1.5, 1.95, p.tum) : flank * (C.clean ? clamp(p.flip) : clamp(p.tum) * smooth(.6, .95, turn)); // seen head-on it would be a stripe
    if (k > .02 && (C.pattern !== 'tuxedo' || up)) {
      const m = at(up ? .4 : .5), n = normal(.5), a = Math.atan2(-n[1], -n[0]) - Math.PI / 2;
      if (up) ell(g, m[0] + 3.5 * turn, m[1], p.mr * .62 * k, p.mr * 1.25 * k); else ell(g, m[0] - n[0] * p.mr * .98 + 3, m[1] - n[1] * p.mr * .98, p.mr * 1.15 * k, p.mr * .42 * k, a);
      g.fill();
    }
  }
  if (C.pattern === 'tabby' && flank > .02) {
    g.strokeStyle = C.mark; g.lineWidth = 4; const alpha = g.globalAlpha; g.globalAlpha = alpha * flank;
    for (const [t, len] of [[.1, .7], [.3, .82], [.5, .78], [.69, .6]]) {
      const q = at(t), n = normal(t), r = q[2];
      g.beginPath(); g.moveTo(q[0] + n[0] * (r + 3), q[1] + n[1] * (r + 3));
      g.quadraticCurveTo(q[0] + n[0] * r * .7 - 2.4, q[1] + n[1] * r * .7, q[0] + n[0] * r * (1 - len) - .4, q[1] + n[1] * r * (1 - len)); g.stroke();
    }
    g.globalAlpha = alpha;
  }
}

// soft cel shading: a cooler underside and the shadow the head casts
function shadeBody(g, p) {
  const lo = Math.max(p.hy + p.hr, p.cy + p.cr), hi = Math.min(p.hy - p.hr, p.cy - p.cr);
  ramp(g, 'body', [[0, 'rgba(255,240,205,.20)'], [.35, 'rgba(255,240,205,0)'], [.62, 'rgba(120,50,40,0)'], [1, 'rgba(120,50,40,.17)']], hi, lo);
  g.fillStyle = 'rgba(110,45,40,.13)'; ell(g, p.Hx - 1, p.Hy + 6, 28, 22.5, p.tilt); g.fill();
}

// ---- head ------------------------------------------------------------------
const RX = 29, RY = 23.5;
function headPath(sq) {
  const w = RX * (1 + sq * .06), h = RY * (1 - sq * .08); return (p) => {
  // a mochi: flat-ish crown, cheeks widest below the middle
  p.moveTo(0, -h);
  p.bezierCurveTo(w * .62, -h * 1.02, w * 1.0, -h * .52, w * 1.02, h * .16);
  p.bezierCurveTo(w * 1.03, h * .74, w * .58, h * 1.0, 0, h);
  p.bezierCurveTo(-w * .58, h * 1.0, -w * 1.03, h * .74, -w * 1.02, h * .16);
  p.bezierCurveTo(-w * 1.0, -h * .52, -w * .62, -h * 1.02, 0, -h);
  p.closePath(); };
}
const earT = (x, y, a, s, sc = 1, tall = 1) => { const c = Math.cos(a), n = Math.sin(a); return (u, w) => { const v = w < -8 ? w * tall : w; return [x + (u * s * c - v * n) * sc, y + (u * s * n + v * c) * sc * (sc < 1 ? 1.06 : 1)]; }; };
function earPath(...at) {
  const T = earT(...at);
  return (p) => { p.moveTo(...T(-11, 7)); p.bezierCurveTo(...T(-9.8, -3), ...T(-4.4, -11.4), ...T(.8, -14));
  p.bezierCurveTo(...T(3.4, -14.9), ...T(5, -12.8), ...T(6.4, -10.4)); p.bezierCurveTo(...T(9.6, -5), ...T(11, 1), ...T(11.4, 7)); p.closePath(); };
}

function drawHead(g, p, C, f) {
  const ink = C.ink;
  g.save(); g.translate(p.Hx, p.Hy); g.rotate(p.tilt);
  const yaw = clamp(p.yaw + (f.lookX || 0) * .5, -.72, .72), pit = clamp(p.pitch + (f.lookY || 0) * .3, -.5, .5);
  const proj = (lon, lat) => { const a = lon + yaw * .82, b = lat + pit; return [RX * Math.sin(a) * Math.cos(b * .7), RY * Math.sin(b), Math.max(.25, Math.cos(a))]; };
  const head = headPath(p.sq);

  const ex = yaw * 4.2, ey = -pit * 5;
  const big = C.ears || 1, tall = C.tall || 1, m = f.mirror ? -1 : 1; // mirror: the drawing is about to be flipped, so what is on her left has to change sides
  const ears = [-1, 1].map((s) => { const a = s * .30 + (s < 0 ? p.earL : -p.earR) + yaw * .05, k = s * big * (1 - Math.max(0, s * yaw) * .18); return { s, k, a, x: s * 16.5 + ex * .55, out: earPath(s * 16.5 + ex * .55, -16.5 + ey * .3, a, k, 1, tall), inn: earPath(s * 16 + ex * .75, -18.2 + ey * .3, a, k, .58, tall) }; });
  // The little triangle vets take out of the ear of a cat that has been spayed.
  const nick = (o, fn) => { if (!C.nick || o.s !== m) return fn(); const T = earT(o.x, -16.5 + ey * .3, o.a, o.k, 1, tall), q = [T(14, -10.4), T(3.4, -7.1), T(15, -3.6)]; g.save(); g.beginPath(); g.rect(-90, -90, 180, 180); g.moveTo(...q[0]); g.lineTo(...q[1]); g.lineTo(...q[2]); g.closePath(); g.clip('evenodd'); fn(); g.restore(); return T; };
  const earC = C.pattern === 'siamese' || C.mask ? C.mark : C.base;
  g.lineWidth = OUT * 2; g.strokeStyle = ink; for (const o of ears) nick(o, () => strokeS(g, o.out)); strokeS(g, head);
  for (const o of ears) { const T = nick(o, () => { fillS(g, o.out, C.pattern === 'calico' ? (o.s < 0 ? C.mark2 : C.mark) : earC); fillS(g, o.inn, C.ear); }); if (T) { g.lineWidth = 1.5; g.beginPath(); g.moveTo(...T(8.4, -8.65)); g.lineTo(...T(3.4, -7.1)); g.lineTo(...T(10.2, -5.0)); g.stroke(); } }
  fillS(g, head, C.cheek || C.base);

  // markings
  g.save(); clipS(g, head);
  if (C.pattern === 'tabby') {
    g.strokeStyle = C.mark;
    for (const [lo, l1, l2, w] of [[0, -1.35, -.62, 3.7], [-.29, -1.3, -.76, 3.2], [.29, -1.3, -.76, 3.2]]) { const a = proj(lo * .9, l1), b = proj(lo, l2); g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1] - 2); g.lineTo(b[0], b[1]); g.stroke(); }
    g.lineWidth = 2.9;
    for (const s of [-1, 1]) for (const lat of [.06, .36]) { const a = proj(s * 1.62, lat - .06), b = proj(s * 1.2, lat); if (Math.cos(s * 1.35 + yaw * .82) < -.12) continue; g.beginPath(); g.moveTo(a[0] + s * 3, a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  }
  if (C.pattern === 'calico') {
    let a = proj(-.8, -.72); g.fillStyle = C.mark2; ell(g, a[0], a[1], 15, 13.5, -.2); g.fill();
    a = proj(.86, -.6); g.fillStyle = C.mark; ell(g, a[0], a[1], 16, 16, .3); g.fill();
  }
  const mz = proj(0, .5);
  if (C.mask) { // copied from her photo: soft brown brows, a dark forehead, and the mask, which runs down to the nose on one side only
    const spots = (l, from, to, n) => { for (let d = n; d >= 0; d--) { g.fillStyle = blend([to, from], d / (n + 1)); g.beginPath(); for (const [lon, lat, rx, ry, rot = 0] of l) { const e = proj(lon * m, lat), k = lerp(.72, 1, e[2]), R = (rx + d) * k; g.moveTo(e[0] + R * Math.cos(rot * m), e[1] + R * Math.sin(rot * m)); g.ellipse(e[0], e[1], R, ry + d, rot * m, 0, TAU); } g.fill(); } };
    { const a = proj(0, -.62); for (let d = 0; d < 6; d++) { g.fillStyle = blend([C.cheek, C.crown], (d + 1) / 6); ell(g, a[0], a[1], 36 - d * 1.2, 28.5 - d * 1.7); g.fill(); } }
    spots([[-.92, -.6, 5, 3, -.5], [.92, -.6, 5, 3, .5]], C.crown, C.brow, 4);
    spots([[-.5, .1, 9.6, 9.6], [.5, .1, 9.2, 9], [-.72, .02, 7, 7.4], [.7, 0, 6.4, 6.6], [0, -.12, 9, 8], [-.04, -.62, 3.4, 9], [-.24, .32, 8.4, 5.4]], C.crown, C.mask, 5);
  }
  if (C.pattern === 'siamese') { // a crisp cocoa mask, like a dipped cookie
    const t = proj(0, -.2), m2 = mixHex(C.mark, C.base, .3); g.fillStyle = m2;
    g.beginPath(); g.moveTo(t[0], t[1] - 3); g.bezierCurveTo(t[0] + 6, t[1] - 1, mz[0] + 15, mz[1] - 9, mz[0] + 14, mz[1] + 2); g.bezierCurveTo(mz[0] + 12, mz[1] + 11, mz[0] - 12, mz[1] + 11, mz[0] - 14, mz[1] + 2); g.bezierCurveTo(mz[0] - 15, mz[1] - 9, t[0] - 6, t[1] - 1, t[0], t[1] - 3); g.fill();
  }
  else {
    g.fillStyle = C.light;
    if (C.mask) { // a small white cheek on one side; on the other the white climbs beside the nose and ends in a thin streak
      const n = proj(0, .38), at = (lon, lat) => { const q = proj(lon * m, lat); return [q[0] * m, q[1]]; }, t = at(.07, -.34), j = at(.12, .08), r = at(.62, .42), x = mz[0] * m, y = mz[1], u = n[0] * m, v = n[1];
      g.save(); g.scale(m, 1); g.beginPath(); g.moveTo(x - 11.5, y + 16); g.bezierCurveTo(x - 14, y + 9, x - 15.5, y + 2.5, x - 10.5, y + .6); g.quadraticCurveTo(u - 5.5, v - .6, u - 2.6, v + .4);
      g.lineTo(u + 1.8, v - 1); g.quadraticCurveTo(u + 1.6, v - 4.4, j[0] - .7, j[1] + 1); g.quadraticCurveTo(j[0] - .7, j[1] - 4, t[0], t[1]); g.quadraticCurveTo(j[0] + .7, j[1] - 4, j[0] + 1.2, j[1] - .2);
      g.bezierCurveTo(j[0] + 5, j[1] + 3.6, r[0] - 1, r[1] - 5, r[0] + .4, r[1] + 3); g.quadraticCurveTo(r[0] + .6, y + 9, r[0] - 3, y + 16); g.closePath(); g.fill(); g.restore();
    }
    else if (C.pattern === 'tuxedo') { const t = proj(0, -.45); g.beginPath(); g.moveTo(t[0], t[1] - 5); g.bezierCurveTo(t[0] + 4, t[1] + 6, mz[0] + 17, mz[1] - 6, mz[0] + 15.5, mz[1] + 14); g.lineTo(mz[0] - 15.5, mz[1] + 14); g.bezierCurveTo(mz[0] - 17, mz[1] - 6, t[0] - 4, t[1] + 6, t[0], t[1] - 5); g.fill(); }
    else { for (const s of [-1, 1]) { ell(g, mz[0] + s * 5.4, mz[1] + 1.8, 8.6, 7.4, s * .12); g.fill(); } ell(g, mz[0], mz[1] + 7, 11, 6); g.fill(); }
  }
  ramp(g, 'head', [[0, 'rgba(255,244,214,.28)'], [.4, 'rgba(255,244,214,0)'], [.72, 'rgba(130,55,45,0)'], [1, 'rgba(130,55,45,.13)']], -RY, RY);
  // blush
  for (const s of [-1, 1]) { const b = proj(s * .86, .42); g.globalAlpha = (C.mask ? .13 : .5) * p.blush * smooth(-.1, .5, Math.cos(s * .86 + yaw * .82)); g.fillStyle = '#f98d8d'; ell(g, b[0], b[1], 5.4 * lerp(.7, 1, b[2]), 3.3); g.fill(); }
  g.globalAlpha = 1; g.restore();

  // eyes: dots with a sparkle; arcs when happy or asleep
  const open = clamp(p.eye * (1 - (f.blink || 0))) * (1 - p.happy);
  for (const s of [-1, 1]) {
    const e = proj(s * .47, .14), w = 3.75 * (C.mask ? 1.16 : 1) * (1 + p.wide * .24) * lerp(.72, 1, e[2]), h = 4.75 * (1 + p.wide * .2);
    const lx = clamp((f.lookX || 0)) * 0 + (f.lookX || 0) * .9, ly = (f.lookY || 0) * .8;
    if (open > .16) {
      const hh = h * open;
      if (C.glow) { g.fillStyle = C.glow; ell(g, e[0], e[1], w + 1.0, hh + .9); g.fill(); }
      g.fillStyle = C.iris; ell(g, e[0] + lx, e[1] + ly, w, hh); g.fill(); if (C.pupil) { g.fillStyle = C.pupil; ell(g, e[0] + lx * 1.3, e[1] + ly * 1.2, w * .52, hh * .72); g.fill(); }
      g.fillStyle = '#fff'; ell(g, e[0] + lx + 1.25, e[1] + ly - hh * .38, 1.5, 1.5 * Math.min(1, open * 1.2)); g.fill();
      g.globalAlpha = .75; ell(g, e[0] + lx - 1.2, e[1] + ly + hh * .42, .75, .75 * open); g.fill(); g.globalAlpha = 1;
    } else {
      const up = p.happy > .5 ? -1 : 1; // ^ ^ when happy, soft ‿ when asleep
      g.strokeStyle = C.dark ? '#f3e6da' : C.pattern === 'tuxedo' && !C.glow ? C.light : (C.pattern === 'tuxedo' ? '#f3e6da' : ink); g.lineWidth = 1.9; g.beginPath();
      g.moveTo(e[0] - w * 1.05, e[1] - up * .9); g.quadraticCurveTo(e[0], e[1] + up * 3.6, e[0] + w * 1.05, e[1] - up * .9); g.stroke();
    }
  }

  // nose, ω mouth, whiskers
  const n = proj(0, .38), nk = C.mask ? 1.3 : 1; const mc = C.mouth || (C.pattern === 'siamese' ? '#3c2822' : ink);
  const my = n[1] + 2.4;
  if (p.mouth > .04) { g.fillStyle = '#8f3f42'; g.strokeStyle = mc; g.lineWidth = 1.4; g.beginPath(); g.moveTo(n[0] - 3.4, my + 1.3); g.quadraticCurveTo(n[0], my + 2, n[0] + 3.4, my + 1.3); g.quadraticCurveTo(n[0] + 3.4, my + 2 + 9 * p.mouth, n[0], my + 2 + 9.4 * p.mouth); g.quadraticCurveTo(n[0] - 3.4, my + 2 + 9 * p.mouth, n[0] - 3.4, my + 1.3); g.fill(); g.stroke(); g.fillStyle = '#f59a9d'; ell(g, n[0], my + 1 + 7 * p.mouth, 2.1, 1.9 * p.mouth); g.fill(); }
  if (p.tongue > .04) { g.fillStyle = '#f59a9d'; g.strokeStyle = mc; g.lineWidth = 1.1; g.beginPath(); g.moveTo(n[0] - 2, my + 2.2); g.quadraticCurveTo(n[0] - 2.2, my + 2 + 5.4 * p.tongue, n[0], my + 2 + 5.6 * p.tongue); g.quadraticCurveTo(n[0] + 2.2, my + 2 + 5.4 * p.tongue, n[0] + 2, my + 2.2); g.fill(); g.stroke(); }
  g.strokeStyle = mc; g.lineWidth = 1.45; g.beginPath(); g.moveTo(n[0] - 5, my + .5); g.quadraticCurveTo(n[0] - 2.8, my + 3.6, n[0], my + .7); g.quadraticCurveTo(n[0] + 2.8, my + 3.6, n[0] + 5, my + .5); g.stroke();
  g.fillStyle = C.nose; g.beginPath(); g.moveTo(n[0] - 2.5 * nk, n[1] - 1.3 * nk); g.quadraticCurveTo(n[0], n[1] - 2.3 * nk, n[0] + 2.5 * nk, n[1] - 1.3 * nk); g.quadraticCurveTo(n[0] + 1.6 * nk, n[1] + 1.4, n[0], n[1] + 1.7 * nk); g.quadraticCurveTo(n[0] - 1.6 * nk, n[1] + 1.4, n[0] - 2.5 * nk, n[1] - 1.3 * nk); g.fill();
  g.strokeStyle = ink; g.globalAlpha = .7; g.lineWidth = 1;
  for (const s of [-1, 1]) { const vis = smooth(-.25, .3, Math.cos(s * 1.0 + yaw * .82)); if (vis < .05) continue; const b = proj(s * 1.02, .36); g.globalAlpha = .62 * vis; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(b[0] + s * 1.5, b[1] + k * 1.8); g.quadraticCurveTo(b[0] + s * 8, b[1] + k * 2.4 - .6, b[0] + s * 14.5, b[1] + k * 4.2 + .4); if (C.mask) { g.globalAlpha = .4 * vis; g.lineWidth = 1.7; g.stroke(); g.globalAlpha = vis; g.lineWidth = .9; g.strokeStyle = C.light; g.stroke(); g.strokeStyle = ink; } else g.stroke(); } }
  g.globalAlpha = 1;
  if (f.hat) f.hat(g, yaw, pit);
  g.restore();
}
