// A Canvas 2D context as far as the drawings can tell. Every call goes straight to native/src/canvas.rs.
const N = globalThis.N, num = (v) => +v || 0;
globalThis.Path2D = class { // remembers the strokes and repeats them
  constructor() { this.ops = []; }
  use(fn) { N.pathSave(); N.beginPath(); for (const [k, a] of this.ops) pen[k](...a); fn(); N.pathRestore(); }
};
const strokes = ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'arc', 'ellipse', 'rect', 'roundRect'];
for (const k of strokes) Path2D.prototype[k] = function (...a) { this.ops.push([k, a]); };

export const pen = {
  save: N.save, restore: N.restore, translate: N.translate, scale: N.scaleBy, rotate: N.rotate, setTransform: N.setTransform, beginPath: N.beginPath, moveTo: N.moveTo, lineTo: N.lineTo, quadraticCurveTo: N.quadTo, bezierCurveTo: N.bezTo, closePath: N.closePath, rect: N.rect, roundRect: N.roundRect, fillRect: N.fillRect,
  arc(x, y, r, a, b, back) { (back ? N.ellipseBack : N.ellipse)(x, y, r, r, 0, a, b); }, ellipse(x, y, rx, ry, rot, a, b, back) { (back ? N.ellipseBack : N.ellipse)(x, y, rx, ry, rot, a, b); },
  fill(p) { if (p) p.use(N.fill); else N.fill(); }, stroke(p) { if (p) p.use(N.stroke); else N.stroke(); }, clip(p) { if (p?.use) p.use(() => N.clip(false)); else N.clip(p === 'evenodd'); },
  createRadialGradient(...a) { return { a, stops: [], addColorStop(o, c) { this.stops.push(o, c); } }; },
  set fillStyle(v) { if (typeof v === 'string') N.fillStyle(v); else N.radial(v.a, v.stops.map(String)); }, set strokeStyle(v) { N.strokeStyle(v); }, set lineWidth(v) { N.lineWidth(v); }, set lineCap(v) { N.round(v === 'round'); }, set lineJoin(v) { N.round(v === 'round'); },
  get globalAlpha() { return N.getAlpha(); }, set globalAlpha(v) { N.alpha(num(v)); },
  set font(v) { this.px = +/([\d.]+)px/.exec(v)[1]; }, textAlign: '', textBaseline: '', px: 12, strokeText(s) { N.glyph(s, this.px); N.stroke(); }, fillText(s) { N.glyph(s, this.px); N.fill(); },
  text(s, x, y, px = 13, weight = 400, line = 0) { N.text(s, x, y, px, weight, line); }, measure: (s, px = 13, weight = 400) => N.textWidth(s, px, weight),
};
