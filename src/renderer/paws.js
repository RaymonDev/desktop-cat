// A paw on your real cursor: he pulls it down with him when he catches it, and knocks it along
// the floor like a toy. Only if you allow it, and it is a tug of war that you always win: main.js
// makes him lose it when you click, press a key or give it a firm pull. Methods of World.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a);

export const paws = {
  // Takes hold of the cursor. where() says where it belongs, every frame, until letGo().
  hook(where, exact) {
    if (!this.settings.paws || !this.mayPaw || !this.mouseHere || this.all.some((w) => w.paw) || this.t < (this.pawT || 0)) return false;
    this.paw = { x: this.mouse.x, y: this.mouse.y, where, exact }; return true;
  },
  letGo(lost) { if (!this.paw) return; this.paw = null; this.wig = 0; if (lost) this.pawT = this.t + 8; else this.desk.send('paw', null); }, // you wanted it back: for a while he only pretends
  stepPaw(dt) {
    const p = this.paw; if (!p) return; const g = this.geo, [x, y, end] = p.where(), k = p.exact ? 1 : 1 - Math.exp(-dt * 24); if (!this.settings.paws) return this.letGo();
    p.x += (clamp(x, 3, g.w - 14) - p.x) * k; p.y += (clamp(y, 3, g.h - 20) - p.y) * k; this.wig = 0; this.desk.send('paw', { x: p.x, y: p.y }); if (end) this.letGo();
  },
  // Between his paws, wherever they go.
  clasp() { return this.hook(() => { const [x, y] = this.pawPos(), s = this.surf; return [x - 3, s ? s.y - 17 : y - 9]; }); },
  // Off it goes, with a little hop.
  nudgeCursor() {
    const m = this.mouse, s = this.surf; if (!s) return false; const x0 = m.x, y0 = m.y, x1 = clamp(x0 + this.cat.face * rnd(80, 160), Math.max(s.x1, 0) + 24, Math.min(s.x2, this.geo.w) - 24), y1 = clamp(y0 + rnd(-4, 16), s.y - 60, s.y - 17), up = rnd(16, 36), t0 = this.t; if (Math.abs(x1 - x0) < 34) return false;
    return this.hook(() => { const u = Math.min(1, (this.t - t0) / .42), e = 1 - (1 - u) ** 2; return [x0 + (x1 - x0) * e, y0 + (y1 - y0) * e - up * 4 * u * (1 - u), u >= 1]; }, true);
  },
};
