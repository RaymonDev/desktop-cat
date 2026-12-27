// Where the pictures go: every cat and every toy is a small canvas of its own on the page.
// The Windows app has another one, native/js/stage.js, where each is a small window of its own.
import * as A from './props-art.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const CW = 210, UP = 158, DOWN = 44; // cat canvas, in cat units

export const LOOK = { sharp: 4 }; const dots = () => Math.min(LOOK.sharp, window.devicePixelRatio || 1); // pixels drawn for each one you see
const PEN = { willReadFrequently: true }; // small pictures made of many strokes: quicker for the processor than for a graphics card

export function sprite(w, h, ox, oy, draw, scale, z = 1) {
  const el = document.createElement('canvas'), d = dots(); el.width = Math.ceil(w * scale * d); el.height = Math.ceil(h * scale * d);
  el.style.cssText = `width:${w * scale}px;height:${h * scale}px;transform-origin:${ox * scale}px ${oy * scale}px;z-index:${z}`;
  const o = { el, x: 0, y: 0, rot: 0, sx: 1, sy: 1, a: 1, ox: ox * scale, oy: oy * scale, paint(fn = draw) { const g = el.getContext('2d', PEN); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.setTransform(d * scale, 0, 0, d * scale, ox * d * scale, oy * d * scale); fn(g); },
    put() { el.style.transform = `translate3d(${o.x - o.ox}px,${o.y - o.oy}px,0) rotate(${o.rot}rad) scale(${o.sx},${o.sy})`; el.style.opacity = o.a; } };
  o.paint(); return o;
}

export const catEl = (root) => { const el = document.createElement('canvas'); el.className = 'cat'; root.append(el); return el; };

// Methods of World.
export const stage = {
  render(redraw = true) { // or only put him where he is now, with the drawing he has
    const c = this.cat, s = c.scale, d = dots(), key = s + '|' + d; if (key !== this.canvasKey) { this.canvasKey = key; this.el.width = Math.ceil(CW * s * d); this.el.height = Math.ceil((UP + DOWN) * s * d); this.el.style.width = CW * s + 'px'; this.el.style.height = (UP + DOWN) * s + 'px'; }
    this.el.style.display = this.hidden ? 'none' : ''; const g = this.el.getContext('2d', PEN); if (redraw) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.el.width, this.el.height); }
    if (!this.hidden) { const px = Math.round((c.x - CW * s / 2) * d) / d, py = Math.round((c.y - UP * s) * d) / d; this.el.style.transform = `translate3d(${px}px,${py}px,0)`; if (redraw) this.sketch(g, d, px, py); }
    if (this.lead) for (const o of this.props) o.put(); for (const f of this.fx) f.put();
  },
  sketch(g, d, px, py) {
    const c = this.cat, s = c.scale; g.setTransform(d, 0, 0, d, (c.x - px) * d, (c.y - py) * d); const down = this.sink.x, cut = this.rim != null || Math.abs(down) > .3; if (cut) { g.save(); if (down > 0 || this.rim != null) { g.beginPath(); g.rect(-CW, -UP * 2, CW * 2, UP * 2 + (this.rim != null ? this.rim - c.y : 0)); g.clip(); } g.translate(0, down * s); } const b = this.boxProp; if (b) { c.squash.x = 0; const v = clamp(b.spring.x, -.3, .3); c.draw(g, this.wearF, (q) => { q.save(); q.scale(1 + v * .7, 1 - v); A.boxBack(q); q.restore(); }, (q) => { q.save(); q.scale(1 + v * .7, 1 - v); A.boxFront(q); q.restore(); }); } else c.draw(g, this.wearF); if (cut) g.restore();
  },
};
