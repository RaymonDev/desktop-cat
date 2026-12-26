// The family meeting: five characters, each in its own little room, doing what it does best.
import { Cat, ACTS, Spring } from '../src/renderer/cat.js';
import * as A from '../src/renderer/props-art.js';
import { at, dress, paint, bedBack, bedFront, CLOTH } from './art.js';
import { calmly, whileSeen } from './loop.js';

const rnd = (a, b) => a + Math.random() * (b - a), S = 1.32; // cat units to room units
// A room is 380 wide and as high as it comes; the floor is at the bottom.
const ROOMS = {
  cuddly: { coat: 'ginger', wear: 'santa', wall: '#fbd5cd', floor: '#eeb3a8', back: (g, h) => { for (const [x, y, s] of [[62, .24, 2.2], [322, .2, 1.7], [334, .62, 1.3], [40, .66, 1.3]]) A.heart(g, x, h * y, s, '#f6bbb2', 0); } },
  rascal: { coat: 'smoky', wall: '#cfe7e6', floor: '#a5cfd0', back: (g, h) => { shelf(g, 20, h * .36, 104); at(g, 46, h * .36, 1.4, (q) => A.mug(q)); at(g, 90, h * .36, 1.4, (q) => A.mug(q)); } },
  sleepy: { coat: 'tuxedo', wall: '#d9cff4', floor: '#b9a9e4', back: (g, h) => { pane(g, 292, h * .34, '#6a5c94', (q) => { q.fillStyle = '#fff0c8'; A.E(q, 9, -6, 11, 11); q.fill(); q.fillStyle = '#6a5c94'; A.E(q, 14, -9, 9.5, 9.5); q.fill(); }); } },
  shy: { coat: 'calico', wear: 'bow', wall: '#d4e8c4', floor: '#aacf96', back: (g, h) => { plant(g, 318, h - 42); shelf(g, 40, h * .42, 84); at(g, 82, h * .42, .92, (q) => { A.boxBack(q); A.boxFront(q); }); } },
  easy: { coat: 'garralina', wall: '#fbe6ae', floor: '#eec878', back: (g, h) => { pane(g, 78, h * .36, '#bfe0e4', (q) => { q.fillStyle = '#fffaf0'; A.E(q, -8, 3, 12, 6); q.fill(); A.E(q, 2, -2, 9, 7); q.fill(); }); } },
};
const shelf = (g, x, y, w) => { A.rr(g, x, y, w, 9, 3); A.fill(g, '#e2ae70'); A.ink(g, 2.4); };
const pane = (g, x, y, sky, inside) => { A.rr(g, x - 39, y - 45, 78, 90, 6); A.fill(g, sky); g.save(); g.clip(); g.translate(x, y); g.scale(1.6, 1.6); inside(g); g.restore(); A.rr(g, x - 39, y - 45, 78, 90, 6); A.ink(g, 6.5); A.ink(g, 3, '#fff6e4'); g.beginPath(); g.moveTo(x, y - 42); g.lineTo(x, y + 42); g.moveTo(x - 36, y); g.lineTo(x + 36, y); A.ink(g, 4.6); A.ink(g, 1.6, '#fff6e4'); };
const plant = (g, x, y) => { for (const [a, l] of [[-.75, 62], [-.3, 84], [.18, 90], [.7, 66]]) { g.save(); g.translate(x, y - 28); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-17, -l * .4, -12, -l * .8, 0, -l); g.bezierCurveTo(12, -l * .8, 17, -l * .4, 0, 0); A.fill(g, '#86b872'); A.ink(g, 2.4); g.restore(); } g.beginPath(); g.moveTo(x - 25, y - 32); g.lineTo(x + 25, y - 32); g.lineTo(x + 19, y + 4); g.lineTo(x - 19, y + 4); g.closePath(); A.fill(g, '#e79a6b'); A.ink(g, 2.4); };

// What each of them does, as stage directions: seconds to wait, or something to wait for.
const SCRIPT = {
  * cuddly(r) { const c = r.cat; r.x = 184; r.scale = 1.75; r.down = 58; for (;;) { c.set('sit', { yaw: .1 }); c.mood = 'happy'; yield rnd(1.4, 2.6); c.set('sit', { happy: 1, yaw: .1 }); c.play('nuzzle', 2.6, ACTS.nuzzle); for (let i = 0; i < 4; i++) { r.puff('heart'); yield .6; } r.scaleTo = 2.25; r.downTo = 96; yield 1.2; c.set('sit', { yaw: 0, wide: .5 }); yield 1.6; c.play('meow', .6, ACTS.meow); yield 1.1; r.scaleTo = 1.75; r.downTo = 58; yield 1.4; } },
  * rascal(r) {
    const c = r.cat; r.x = 182; r.mug = null; for (;;) {
      c.set('sit', { yaw: .3 }); yield .6; r.mug = { x: 266, y: 0, rot: 0, s: new Spring(16, .4, .2) }; yield 1.2; r.look = [90, -10]; yield .9; r.look = [0, -60]; c.set('sit', { yaw: 0 }); yield 1.3; // checks that you are watching
      for (let i = 0; i < 3; i++) { r.look = [90, -10]; c.set('bat', {}, 13); yield .35; c.play('bat', .62, ACTS.bat); yield .28; if (i < 2) { r.mug.x += 26; r.mug.rot = .16; yield .12; r.mug.rot = 0; yield .3; c.set('sit', { yaw: 0 }); r.look = [0, -60]; yield 1; } else Object.assign(r.mug, { vx: 210, vy: -120, vr: 5 }); }
      yield .3; c.set('sit', { yaw: .4, wide: .7 }); r.look = [120, 20]; yield 1.1; r.look = null; c.set('sit', { happy: 1, yaw: .1 }); yield 1.8; r.mug = null; c.set('sit'); yield rnd(1, 2.4);
    }
  },
  * sleepy(r) { const c = r.cat; r.x = 176; r.bed = true; r.down = -9; for (;;) { c.mood = 'calm'; c.set('sit', { eye: .5 }, 4); yield 1.4; for (let i = 0; i < 2; i++) { c.set('sit', { eye: 0, Hy: -57, Hx: 11, pitch: .3, tilt: .2 }, 2.6); yield 2.2; c.set('sit', { eye: 1, wide: 1, Hy: -68 }, 22); c.headY.v = -70; c.earTwitch[0] = .5; yield .9; c.set('sit', { eye: .45 }, 4); yield 1.1; } c.set('loaf', { eye: .2 }, 5); yield 1.2; c.set('sleep', {}, 5); c.mood = 'asleep'; for (let i = 0; i < 6; i++) { yield 1.9; r.puff('z'); } c.set('loaf', { eye: .4 }, 6); yield 1; } },
  * shy(r) { const c = r.cat; r.x = 190; r.scale = 1.7; r.down = 146; c.set('sit', { yaw: .04, wide: 1 }); for (;;) { r.downTo = 146; yield rnd(1.2, 2); c.earTwitch[0] = .6; yield .6; if (!r.near) { r.downTo = 78; yield rnd(1.6, 2.6); c.earTwitch[1] = .5; if (!r.near) yield rnd(.8, 1.6); } if (!r.near) { r.downTo = 40; c.set('sit', { yaw: .04, wide: .4 }); yield 1.8; c.set('sit', { yaw: .04, eye: 0 }, 6); yield 1; c.set('sit', { yaw: .04, wide: 1 }); yield .7; } } },
  * easy(r) { const c = r.cat; r.x = 206; r.scale = 1.42; for (;;) { c.set('loaf', {}, 8); yield rnd(3, 5); c.play('yawn', 1.95, ACTS.yawn); yield 2.4; r.look = [-200, -90]; yield 1.8; r.look = null; yield 1; c.set('sit'); yield 1.4; c.set('groom', {}, 10); yield .3; c.play('groom', 0, ACTS.groom); yield 2.4; c.play('wash', 0, ACTS.wash); yield 2; c.stop(); c.set('sit', { happy: 1 }); yield 1.4; } },
};

class Room {
  constructor(el) {
    const name = el.dataset.tile; Object.assign(this, { el, name, ...ROOMS[name], cat: new Cat(), x: 190, scale: S, down: 0, fx: [], look: null, near: false, wait: 0 }); this.cat.scale = 1; this.cat.coat = this.coat; this.f = dress(this.wear); this.run = SCRIPT[name](this); this.cat.snap('sit'); this.run.next(); this.scaleTo = this.scale; this.downTo = this.down;
    const box = el.closest('.tile'); box.addEventListener('pointerenter', () => { this.near = true; if (name === 'shy') this.downTo = 150; }); box.addEventListener('pointerleave', () => { this.near = false; });
    for (let i = 0; i < 90; i++) this.step(1 / 30); this.draw(); if (calmly) { if (name === 'shy') { this.down = 78; this.draw(); } } else whileSeen(el, 30, (dt) => { this.step(dt); this.draw(); });
  }
  puff(kind) { const p = this.cat.final; this.fx.push({ kind, x: this.x + (p.Hx + rnd(-22, 22)) * this.scale, y: (p.Hy - 22) * this.scale + this.down, t: 0, a: rnd(-.25, .25) }); }
  step(dt) {
    const c = this.cat; this.wait -= dt; if (this.wait <= 0) this.wait = this.run.next().value ?? 0; const k = 1 - Math.exp(-dt * 6); this.scale += (this.scaleTo - this.scale) * k; this.down += (this.downTo - this.down) * k;
    const l = this.look; c.look.tx = l ? Math.max(-1, Math.min(1, l[0] / 100)) : 0; c.look.ty = l ? Math.max(-1, Math.min(1, l[1] / 100)) : 0; c.step(dt); const m = this.mug; if (m) { m.s.step(dt, 1); if (m.vx) { m.vy += 1500 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.rot += m.vr * dt; } } this.fx = this.fx.filter((f) => (f.t += dt) < 1.9);
  }
  draw() {
    paint(this.el, (g, w, h) => {
      const s = Math.max(w / 380, h / 238), H = h / s, F = H - 40; g.translate((w - 380 * s) * .5, 0); g.scale(s, s); g.fillStyle = this.wall; g.fillRect(0, 0, 380, H); this.back(g, H); g.fillStyle = this.floor; g.fillRect(0, F - 12, 380, 60);
      if (this.bed) at(g, this.x, F + 4, 2.05, (q) => bedBack(q, CLOTH.sun)); at(g, this.x, F + this.down, this.scale, (q) => this.cat.draw(q, this.f)); if (this.bed) at(g, this.x, F + 4, 2.05, (q) => bedFront(q, CLOTH.sun));
      const m = this.mug; if (m) at(g, m.x, F + m.y, 1.5 * Math.max(.01, m.s.x), (q) => { q.rotate(m.rot); A.mug(q); });
      for (const f of this.fx) { g.save(); g.globalAlpha = Math.min(1, (1.9 - f.t) * 2); g.translate(f.x + Math.sin(f.t * 4) * 5, F + f.y - f.t * 42); g.rotate(f.a); if (f.kind === 'heart') A.heart(g, 0, 0, 1.7); else { g.font = '700 26px Fredoka'; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = A.INK; g.strokeText('z', 0, 0); g.fillStyle = '#fff3dc'; g.fillText('z', 0, 0); } g.restore(); }
    });
  }
}
export const meeting = () => [...document.querySelectorAll('[data-tile]')].map((el) => new Room(el));
