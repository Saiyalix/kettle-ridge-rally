// The slow shape of the road itself: dips, rows of rollers and crossfall in bends. Owner: tracks. No three.js, no Math.random.
//
// All of it is in leg.y and leg.cant, so in route.height, the strip and the ground: eye, camera and springs get the same. (The small bumps are relief.js.)
//   leg.dips = [{ s, len, deep, n }]   n dips of `len` metres in a row, the middle of the first at s, `deep` metres deep
//   leg.cant[i] = how much the road leans over at sample i: height = leg.y - cant * metres right of the middle (up to the edge). + = right side low, as in a right-hand bend.
// Comfy: a dip is as long as the speed of its road asks for. LIFT is the most it may push or drop you there (m/s2); 9.8 would be a jump.
// They come last, after everything that stands on the road has its place, and keep away from all of it: nothing hides in a dip.
import { clamp, lerp, smoothstep, Rng, mixSeed, TAU } from '../core/math.js';
import { REGIONS } from './regions.js';

//            metres between them, depth from .. to, the push, chance of two or three in a row
const DIPS = {
  gravel: { every: 150, from: 0.14, to: 0.24, lift: 6.2, row: 0.34 }, dirt: { every: 130, from: 0.15, to: 0.26, lift: 6.4, row: 0.38 },
  sand: { every: 170, from: 0.14, to: 0.24, lift: 5.2, row: 0.4 }, snow: { every: 260, from: 0.10, to: 0.16, lift: 4, row: 0.2 }, tarmac: { every: 330, from: 0.08, to: 0.14, lift: 3.6, row: 0.2 },
};
const CANT = { tarmac: 0.045, gravel: 0.035, dirt: 0.035, sand: 0.025, snow: 0.025 };

export function makeDips(leg, seed) {
  const rng = new Rng(mixSeed(seed, 909)), R = DIPS[leg.spec.road], { n, step } = leg, v = leg.pace.v, lim = REGIONS[leg.spec.region].grade, was = leg.things.map(t => leg.at(t.s, t.d).y);
  const S0 = (leg.runUp || 0) + (leg.prev ? 150 : 70), S1 = leg.stop.s - 80, soft = clamp(0.85 + leg.depth * 0.03, 0.85, 1), list = leg.dips = [];
  const keep = leg.used.concat(leg.crests.map(c => [c - 36, c + 36]), leg.features.filter(f => f.type === 'causeway' || f.type === 'view').map(f => [f.s0, f.s1]));
  for (let s = S0 + rng.range(0, R.every * 0.6), tries = 0; s < S1; s += tries ? 12 : R.every * rng.range(0.55, 1.45)) {
    const deep = rng.range(R.from, R.to) * soft, m = rng.chance(R.row) ? rng.int(2, 3) : 1, H = m > 1 ? deep * 0.8 : deep, half = Math.max(2, Math.ceil(v * Math.sqrt(H * 2 * Math.PI ** 2 / R.lift) / step / 2)), len = half * 2 * step;
    const i0 = Math.round(s / step), at = i0 * step, a = at - len / 2, b = at + (m - 0.5) * len; let ok = b < S1 && !keep.some(u => a - 14 < u[1] && b + 26 > u[0]);
    const lower = i => H / 2 * (1 - Math.cos(TAU * (i - i0 + half) / (half * 2))), j0 = i0 - half, j1 = j0 + half * 2 * m, y = [];
    if (ok) { for (let j = j0 - 2; j <= j1 + 2; j++) y.push(leg.y[j] - (j > j0 && j < j1 ? lower(j) : 0)); for (let j = 1; j < y.length; j++) if (Math.abs(y[j] - y[j - 1]) / step > lim || (j > 1 && Math.abs(y[j] - 2 * y[j - 1] + y[j - 2]) / step ** 2 > 0.019)) ok = false; for (let j = j0; j <= j1; j++) if (Math.abs(leg.k[j]) > 1 / 70) ok = false; }
    if (!ok) { tries = 1; continue; }
    tries = 0; for (let j = j0 + 1; j < j1; j++) leg.y[j] -= lower(j); list.push({ s: at, len, deep: H, n: m }); s = b;
  }
  // crossfall: the road leans into its bends, level again where something stands, at both ends and in a ford
  const max = CANT[leg.spec.road], level = leg.pads.map(p => p.kind === 'meet' ? [p.s - 12, p.s + 12] : null).concat(leg.patches.filter(t => t.kind === 'ford').map(t => [t.s - t.data.len - 32, t.s + t.data.len + 32]), leg.bumps.filter(t => t.kind === 'ramp').map(t => [t.s - 16, t.s + 40])).filter(Boolean);
  let c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = clamp(leg.k[i] * 2.4, -max, max);
  for (let p = 0; p < 2; p++) { const d = new Float32Array(n); for (let i = 0; i < n; i++) { let q = 0; for (let j = -2; j <= 2; j++) q += c[clamp(i + j, 0, n - 1)]; d[i] = q / 5; } c = d; }
  for (let i = 0; i < n; i++) { const s = i * step; let f = (leg.prev ? smoothstep(104, 150, s) : 1) * smoothstep(leg.length - 160, leg.length - 215, s); for (const [a, b] of level) f = Math.min(f, smoothstep(0, 28, Math.max(a - s, s - b))); c[i] *= f; }
  leg.cant = c; leg.things.forEach((t, i) => { t.y += leg.at(t.s, t.d).y - was[i]; });
}
