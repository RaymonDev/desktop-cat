// The little pictures of the menu and the window.
import { drawCat, POSES, COATS, makeCoat } from './cat-art.js';
import * as A from './props-art.js';
import { bedBack, bedFront, post, CLOTH } from './home-art.js';

export const coatOf = (me) => (me.coat === 'own' && me.fur ? makeCoat(me.fur) : COATS[me.coat] || COATS.smoky);
export const at = (x, y, s, f) => (g) => { g.save(); g.translate(x, y); g.scale(s, s); f(g); g.restore(); };

// A loudspeaker, with as many waves as it is loud. 0: crossed out.
const speaker = (n) => (g) => {
  g.lineWidth = 2.6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#5a3423'; g.fillStyle = n ? '#f2b56b' : '#ecdcc2'; g.beginPath(); g.moveTo(6, 15.5); g.lineTo(11.5, 15.5); g.lineTo(19, 9); g.lineTo(19, 31); g.lineTo(11.5, 24.5); g.lineTo(6, 24.5); g.closePath(); g.fill(); g.stroke();
  for (let i = 1; i <= n; i++) { g.beginPath(); g.arc(19.5, 20, i * 5 + 1, -.8, .8); g.stroke(); } if (!n) { g.beginPath(); g.moveTo(25.5, 16); g.lineTo(33.5, 24); g.moveTo(33.5, 16); g.lineTo(25.5, 24); g.stroke(); }
};

// One little picture for everything you can do.
export const ICON = {
  vol0: speaker(0), vol1: speaker(1), vol2: speaker(2), vol3: speaker(3),
  wand: (g) => at(24, 7, .82, (q) => A.wand(q, [[-14, -4], [-7, -5], [0, 0]], .12, 0))(g), snacks: at(20, 37, .72, (g) => A.jar(g, 6)), yarn: at(20, 21, 1.2, (g) => A.yarn(g)), box: at(20, 34, .44, (g) => { A.boxBack(g); A.boxFront(g); }), fly: at(20, 21, 1.75, (g) => A.butterfly(g, 1)), gift: at(20, 37, .48, (g) => { A.gift(g); g.translate(0, -39); A.giftLid(g); }),
  feed: at(20, 30, .98, (g) => A.bowl(g)), bed: at(20, 33, .34, (g) => { bedBack(g, CLOTH.rose); bedFront(g, CLOTH.rose); }), scratch: at(19, 38, .37, (g) => post(g, CLOTH.sky)),
  hide: (g, w, H, coat = COATS.smoky) => { g.save(); g.beginPath(); g.rect(0, 0, 40, 30); g.clip(); at(17, 53, .5, (q) => drawCat(q, { ...POSES.sit, yaw: 0, wide: 1 }, coat, { turn: 1 }))(g); g.restore(); g.fillStyle = '#5a3423'; g.beginPath(); g.roundRect(3, 29, 34, 3, 1.5); g.fill(); },
  call: (g, w, H, coat = COATS.smoky) => at(17, 37, .42, (q) => drawCat(q, POSES.sit, coat, { turn: 1, floor: 0 }))(g), nap: (g, w, H, coat = COATS.smoky) => at(18, 33, .43, (q) => drawCat(q, POSES.sleep, coat, { turn: 1, floor: 0 }))(g), bath: (g, w, H, coat = COATS.smoky) => at(23, 37, .44, (q) => drawCat(q, POSES.legup, coat, { turn: 1, floor: 0 }))(g), watch: (g, w, H, coat = COATS.smoky) => at(17, 34, .44, (q) => drawCat(q, POSES.loaf, coat, { turn: 1, floor: 0 }))(g),
};
