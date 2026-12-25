// Fords: a stream across the road, with everything that belongs to it. Owner: tracks. No three.js here.
//
// A ford is flat water over a hollow in the road: from the rim it gets deeper bit by bit, deepest in the middle (18 cm in a narrow one, 34 cm in a wide one).
// The way through is the road itself: a white post at each of its four corners, no stone on it.
//
// WHAT THE WATER MAKERS GET: leg.waters / route.waters entries of type 'stream'
//   pts      [{ x, y, z, w, depth, far }]  the course. y = level of the water, w = half its width (where the banks rise out of it), depth = how deep the bed is there,
//            far = metres from the road. Point `mid` lies in the middle of the road. The ground has risen above the water from w + 6 on at the latest, so draw the
//            sheet that wide and let the land cut it off: the real depth anywhere is y - route.height(x, z).
//   flow     +1: runs from pts[0] to the last point, -1: the other way        speed   metres per second (0.4 to 1.6)
//   level    water level over the road        s, half   where on the leg, and half its length along the road (the rim of the water)      ford   the thing itself
//   stones   [{ x, z, r, y, top }]  what stands in the water: r = radius at the water line, y = level there, top = metres above it (ripples start and bounce here)
//   rills    [{ s0, s1, w, depth, pts: [{ x, y, z }] }]  water running down a wheel track towards the ford, 20 to 30 m, w = half width. Often empty. In riding order;
//            it runs downhill, towards the ford. y lies 6 mm above the road.
import { clamp, lerp, smoothstep, Rng, mixSeed, TAU } from '../core/math.js';
import { REGIONS } from './regions.js';

export const TRACK = 0.95;                                                   // the wheel tracks, metres from the middle of the road (as in relief.js)
const P = {}, Q = {};

// The hollow, the water and its course. s = the middle, on a sample of the leg. Called before the ground is shaped.
export function makeFord(leg, s, rng, add, used) {
  const n = leg.n, step = leg.step, i0 = Math.round(s / step), was = leg.y.slice(), at = q => { const f = clamp(q / step, 0, n - 1.001), i = f | 0; return lerp(was[i], was[i + 1], f - i); }; s = i0 * step;
  const half = leg.depth < 3 ? rng.range(5, 7.5) : rng.range(5, 9.5), deep = Math.min(half * 0.036, rng.range(0.22, 0.34)), level = Math.min(at(s - half), at(s), at(s + half)) - 0.07;
  used.push([s - half - 30, s + half + 30]);
  // from the rim the road climbs softly back to where it was, over as many metres as it takes to stay easy
  for (const back of [32, 44, 60, 82]) {
    const c = Math.ceil((half + back) / step) + 1, lo = Math.max(1, i0 - c), hi = Math.min(n - 2, i0 + c); let steep = 0;
    for (let i = lo; i <= hi; i++) {
      const q = Math.abs(i * step - s), u = q / half, y = u <= 1 ? level - deep * (1 - u * u) : level + 0.4 * (1 - Math.exp(-2 * deep / half * (q - half) / 0.4));
      leg.y[i] = lerp(y, was[i], smoothstep(half, half + back, q)); steep = Math.max(steep, Math.abs(leg.y[i] - leg.y[i - 1]) / step);
    }
    if (steep <= REGIONS[leg.spec.region].grade) break;
  }
  const a = leg.at(s, 0), t = add('ford', 'trouble', s, 0, { r: half, data: { len: half, wide: a.w + 3, level, deep, reach: Math.hypot(half, a.w + 4) } });
  leg.patches.push(t);
  // the stream: winding, 90 m or so on both sides, now wide and shallow, now narrow and deeper. Levels are settled when the land is known.
  const left = [], right = [], bend = rng.range(-0.3, 0.3);
  for (const side of [-1, 1]) {
    let h = a.heading - side * Math.PI / 2 + bend * side, x = a.x, z = a.z, turn = 0;
    for (let i = 0; i < 9; i++) {
      const wide = i === 0 ? half : i === 1 ? Math.max(3, half * 0.72) : lerp(3.2, 1.6, (i - 1) / 8) * rng.range(0.75, 1.35), depth = i === 0 ? deep : i === 1 ? 0.5 : clamp(1.5 / wide, 0.35, 0.85);
      (side < 0 ? left : right).push({ x, z, y: level, w: wide, depth, far: i * 11 }); if (i > 0) { turn = clamp(turn + rng.range(-0.25, 0.25), -0.35, 0.35); h += turn; } x += Math.sin(h) * 11; z += Math.cos(h) * 11;
    }
  }
  const pts = left.slice(1).reverse().concat(right), w = { type: 'stream', leg, s, half, pts, mid: left.length - 1, ford: t, flow: 1, speed: 0.8, level, stones: [], rills: [] };
  t.data.stream = w; leg.waters.push(w); t.data.len = half;
  // water that has found the wheel tracks: only on loose roads, where the road comes down to the ford
  if (leg.spec.road !== 'tarmac') {
    const up = leg.y[clamp(i0 + Math.round((half + 30) / step), 0, n - 1)] > leg.y[clamp(i0 - Math.round((half + 30) / step), 0, n - 1)] ? 1 : -1, long = rng.range(20, 30), want = rng.chance(0.6);
    let falls = true; for (let q = half; q < half + long; q += step) { const y0 = leg.at(s + up * q, 0, P).y, y1 = leg.at(s + up * (q + step), 0, Q).y; if (y1 < y0 + 0.004 * step) falls = false; }
    if (want && falls) for (const side of rng.chance(0.65) ? [-1, 1] : [rng.sign()]) {
      const l = long * rng.range(0.75, 1), s0 = up > 0 ? s + half - 1.5 : s - half - l, s1 = up > 0 ? s + half + l : s - half + 1.5, list = [], m = Math.ceil((s1 - s0) / 2);
      for (let q = 0; q <= m; q++) { const c = leg.at(lerp(s0, s1, q / m), side * (TRACK + 0.05 * Math.sin(q * 0.9)), P); list.push({ x: c.x, y: c.y + 0.006, z: c.z }); }
      w.rills.push({ s0, s1, side, w: rng.range(0.24, 0.32), depth: 0.03, pts: list });
    }
    if (w.rills.length) (leg.rills ||= []).push(...w.rills);
  }
}

// Which way it runs and how fast; the levels are settled by now.
export function settleFlow(w) {
  const a = w.pts[0], b = w.pts[w.pts.length - 1]; let long = 0; for (let i = 1; i < w.pts.length; i++) long += Math.hypot(w.pts[i].x - w.pts[i - 1].x, w.pts[i].z - w.pts[i - 1].z);
  w.flow = a.y >= b.y ? 1 : -1; w.speed = clamp(0.45 + Math.abs(a.y - b.y) / long * 14, 0.4, 1.6);
}

// Stepping stones for walkers, boulders with a wet foot, gravel banks, reeds and the four posts. Into leg.furniture; stones in the water also into stream.stones.
export function dressFord(leg, w, seed) {
  const rng = new Rng(mixSeed(seed, 808)), out = leg.furniture, P0 = w.pts, m = w.mid, hw = leg.at(w.s, 0, P).w, dry = leg.spec.region === 'canyon';
  const put = (kind, x, z, o) => out.push({ kind, x, z, rot: rng.range(0, TAU), scale: 1, tint: rng.next(), e: 0, long: false, big: false, wet: true, ...o });
  // a spot by the stream: from point i on, u = 0..1 towards the next, d = metres to its right
  const by = (i, u, d) => { const a = P0[i], b = P0[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; return { x: lerp(a.x, b.x, u) - dz * d, z: lerp(a.z, b.z, u) + dx * d, y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, u) }; };
  const edge = (x, z) => { let best = 1e9; for (let i = Math.max(0, Math.round(w.s / leg.step) - 14), e = Math.min(leg.n - 1, i + 28); i <= e; i++) best = Math.min(best, Math.hypot(leg.x[i] - x, leg.z[i] - z)); return best - hw; };
  const stone = (kind, x, z, y, r, top, o) => { if (w.stones.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r + 0.1)) return; w.stones.push({ x, z, r, y, top }); put(kind, x, z, { scale: r, y, ...o }); };
  for (const e of [-1, 1]) for (const side of [-1, 1]) { const p = leg.at(w.s + e * (w.half + 2.4), side * (hw + 0.55), Q); put('post', p.x, p.z, { rot: p.heading }); }
  const side = rng.sign(), off = hw + rng.range(2.4, 3.2);                    // the stepping stones: a row beside the road, from bank to bank
  for (let q = -w.half - 0.3; q <= w.half + 0.4; q += rng.range(0.78, 0.98)) { const p = leg.at(w.s + q, side * (off + rng.range(-0.14, 0.14)), Q), r = rng.range(0.27, 0.36); stone('stepstone', p.x, p.z, w.level, r, 0.10, { rot: p.heading + rng.range(-0.5, 0.5) }); }
  const near = [m - 2, m - 1, m, m + 1];                                     // the stretches to the left and right of the road, out to about 22 m, then further
  for (let k = 0; k < 15; k++) {
    const i = k < 11 ? rng.pick(near) : rng.pick([m - 4, m - 3, m + 2, m + 3]), p = by(i, rng.next(), 0), big = k % 3 === 0, c = by(i, rng.next(), rng.sign() * p.w * rng.range(big ? 0.45 : 0.1, 0.95)), e = edge(c.x, c.z), r = big ? rng.range(0.5, 0.85) : rng.range(0.16, 0.38);
    if (e < (big ? 3.6 + r : 1.6)) continue; stone(big ? 'wetboulder' : 'wetstone', c.x, c.z, c.y, r, r * 0.55);
  }
  for (let k = 0; k < 18; k++) { const i = k < 12 ? rng.pick(near) : rng.int(1, P0.length - 3), u = rng.next(), s = rng.sign(), a = by(i, u, 0), c = by(i, u, s * (a.w + rng.range(0.2, 2.2))); if (edge(c.x, c.z) > 1.2) put('shingle', c.x, c.z, { scale: rng.range(0.8, 1.25) }); }
  if (!dry) for (let k = 0; k < 7; k++) {                                      // reeds stand together, in bunches at the water's edge
    const i = rng.int(1, P0.length - 3), u = rng.next(), s = rng.sign(); if (Math.abs(i - m + 0.5) < 1) continue;
    for (let q = 0; q < 3; q++) { const a = by(i, clamp(u + q * 0.09, 0, 1), 0), c = by(i, clamp(u + q * 0.09, 0, 1), s * (a.w * rng.range(0.92, 1.12))); if (edge(c.x, c.z) > 3) put('reed', c.x, c.z, { scale: rng.range(0.7, 1.15), floor: c.y - 0.2 }); }
  }
}
