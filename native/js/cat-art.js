// The drawing itself is in native/src/art.rs.
import { STAND } from '../../src/renderer/cat-data.js';
export * from '../../src/renderer/cat-data.js';

const N = globalThis.N, KEYS = Object.keys(STAND), known = new Map();
if (N.keys() !== KEYS.join(' ')) throw new Error('pose.rs and cat-data.js do not agree');
export const coatId = (c) => { const k = JSON.stringify(c); let id = known.get(k); if (id === undefined) known.set(k, id = N.coat(c)); return id; };
export const drawCat = (_g, p, coat, f = {}) => N.drawCat(Float64Array.from(KEYS, (k) => p[k]), coatId(coat), f.turn ?? 1, f.floor !== null);
