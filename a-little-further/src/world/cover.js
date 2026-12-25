// What covers the ground beside the road: hundreds of little patches of grass, clover, leaves, pebbles, twigs, drifts. Owner: tracks.
// Only to look at: nothing rides into it, nothing is saved, the rules never see it. Same place, same seed = same patches.
//   const job = coverJob(ground, cx, cz, items)   items = scatterChunk(...) of that chunk
//   while (coverStep(job));                       a piece of about half a millisecond each time
//   job.out -> [{ kind, x, y, z, nx, nz, rot, scale, tint, region, e, w }]  in a mixed order: the first half of the list is a thinner version of the whole.
//   nx, nz = slope of the ground (its normal is [-nx, 1, -nz]); e = metres from the road's edge (99 = far); w = weights of the six regions
import { clamp, lerp, smoothstep, hash2, noise2, TAU } from '../core/math.js';
import { REGION_IDS } from './regions.js';
import { weightsAt } from './terrain.js';
import { nearestRoad, onPad, wet } from './scatter.js';

const STEP = 64 / 46, ROWS = 6;
// share of each kind per region (the rest stays bare); wood = under trees, side = along fences and walls, stone = at the foot of rocks
const MIX = {
  meadow: { ground: { turf: 0.52, lush: 0.20, clover: 0.14, tall: 0.06, pebbles: 0.03 }, wood: ['lush', 'tall', 'turf', 'clover'], side: 'tall', stone: ['tall', 'lush'], open: 0.30 },
  pines: { ground: { turf: 0.46, lush: 0.18, clover: 0.16, tall: 0.07, pebbles: 0.04 }, wood: ['twigs', 'lush', 'tall', 'turf'], side: 'tall', stone: ['pebbles', 'tall'], open: 0.34 },
  coast: { ground: { turf: 0.42, dry: 0.20, lush: 0.14, tall: 0.10, pebbles: 0.05 }, wood: ['tall', 'dry', 'lush'], side: 'tall', stone: ['pebbles', 'dry'], open: 0.36 },
  autumn: { ground: { turf: 0.38, leaves: 0.30, lush: 0.14, tall: 0.08 }, wood: ['leaves', 'leaves', 'leaves', 'lush'], side: 'tall', stone: ['leaves', 'tall'], open: 0.28 },
  canyon: { ground: { dry: 0.62, pebbles: 0.16 }, wood: ['dry', 'pebbles', 'dry'], side: 'dry', stone: ['pebbles', 'dry', 'pebbles'], open: 0.60 },
  snow: { ground: { drift: 0.42, dry: 0.30 }, wood: ['drift', 'drift', 'dry'], side: 'drift', stone: ['drift', 'drift', 'dry'], open: 0.58 },
};
const T = REGION_IDS.map(id => { let a = 0; return { id, ...MIX[id], g: Object.entries(MIX[id].ground).map(([k, v]) => [k, (a += v)]) }; });
const TREES = { oak: 1, birch: 1, maple: 1, pine: 1, pineSnow: 1, scots: 1, deadtree: 1, stump: 1 }, LINES = { fence: 1, wall: 1, hedge: 1 }, ROCKS = { rock: 1, boulder: 1 }, BUSH = { bush: 1, cactus: 1 };

// What lies along the road and between its wheel tracks, per surface: [kind, chance, from, to (metres from the road's edge, + = outside), size]. Low things only: never higher than 7 cm, and 3 cm where you ride.
// Bits lie in heaps, and stay visible a shorter way than the plants do (`close`).
const ALONG = {
  tarmac: [['chips', 0.75, -0.08, 0.14, 1.05], ['grit', 0.70, 0.08, 0.50, 0.9], ['turf', 1, -0.10, 0.25, 0.60]],
  gravel: [['grit', 1, -0.55, 0.05, 1.05], ['grit', 0.75, 0, 0.5, 1.1], ['turf', 0.40, 0, 0.4, 0.5]],
  dirt: [['clods', 0.95, -0.45, 0.15, 1.1], ['grit', 0.50, -0.1, 0.5, 0.9], ['turf', 0.45, -0.05, 0.35, 0.55]],
  sand: [['grit', 0.30, -0.3, 0.8, 0.8], ['dry', 0.14, 0.1, 0.6, 0.5]],
  snow: [['crumbs', 0.80, -0.35, 0.35, 1.15], ['crumbs', 0.30, 0.3, 0.9, 0.9]],
}, MIDDLE = { gravel: ['grit', 0.42, 0.55], dirt: ['clods', 0.30, 0.45], snow: ['crumbs', 0.25, 0.4], sand: null, tarmac: null }, GRASSY = { meadow: 1, pines: 1, autumn: 1 }, WOODS = { pines: 1, autumn: 1 };
const rank = (x, z) => { const q = v => ((Math.floor(v * 8) % 512) + 512) % 512, a = q(x), b = q(z); return (a * 167 + b * 239 + (a * b) % 1021 * 37) % 1021; };       // how far a patch is seen (M.cover): 0 to 1020

export function coverJob(ground, cx, cz, items) { const c = ground.chunk(cx, cz); return { ground, c, items, row: 0, k: 0, out: [], solid: items.filter(o => o.r > 1.2) }; }
const W = new Float32Array(6);
export function coverStep(job) {
  const { ground, c, out } = job, seed = ground.seed, H = c.heights, NV = c.n + 1; if (job.row > 46) return false;
  const put = (kind, x, z, e, scale, rot, tint, region) => {
    x = (Math.floor(x * 8) + 0.5) / 8; z = (Math.floor(z * 8) + 0.5) / 8; if (x < c.x0 || x >= c.x0 + 64 || z < c.z0 || z >= c.z0 + 64) return;
    const ix = Math.min(c.n - 1, (x - c.x0) / 4 | 0), iz = Math.min(c.n - 1, (z - c.z0) / 4 | 0), o = iz * NV + ix, u = (x - c.x0) / 4 - ix, v = (z - c.z0) / 4 - iz, up = u + v <= 1;
    if (c.kind && (c.kind[o] === 1 || c.kind[o] === 2)) return;                      // beach and under water stay bare
    const nx = (up ? H[o + 1] - H[o] : H[o + NV + 1] - H[o + NV]) / 4, nz = (up ? H[o + NV] - H[o] : H[o + NV + 1] - H[o + 1]) / 4; if (Math.abs(nx) > 0.75 || Math.abs(nz) > 0.75) return;
    const y = e < 2.6 ? ground.height(x, z) : ground.grid(x, z); if (y < 0.6 || wet(c, x, z, y, -2.2)) return;
    for (const s of job.solid) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (s.r * 0.95) ** 2) return;
    if (c.trails.length) for (const t of c.trails) for (const p of t.pts) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 2.4) return;
    const flat = e < 1.8 ? 0.4 : 1; out.push({ kind, x, y, z, nx: nx * flat, nz: nz * flat, rot, scale, tint, region, e, w: Float32Array.from(W), h: hash2(Math.round(x * 8), Math.round(z * 8), seed + 81) });
  };
  if (job.row === 46 && job.k < c.near.length) { along(job, put); return true; }
  if (job.row === 46) {                                            // last: company for trees, fences and stones; then mix the order
    for (const o of job.items) {
      const kindOf = TREES[o.kind] || BUSH[o.kind] ? 1 : LINES[o.kind] ? 2 : ROCKS[o.kind] ? 3 : 0; if (!kindOf) continue; const h = hash2(Math.round(o.x * 5), Math.round(o.z * 5), seed + 71), n = kindOf === 2 ? 4 : 4;
      weightsAt(c, o.x, o.z, W); const R = T[W.indexOf(Math.max(...W))];
      for (let q = 0; q < n; q++) {
        const a = h * 40 + q * 2.1, g = hash2(Math.round(o.x * 5) + q, Math.round(o.z * 5), seed + 72); let x, z, kind;
        if (kindOf === 2) { const l = (q + 0.5) / n * 4 - 2, s = (q % 2 ? 0.42 : -0.42) * (0.8 + g); x = o.x + Math.sin(o.rot) * l + Math.cos(o.rot) * s; z = o.z + Math.cos(o.rot) * l - Math.sin(o.rot) * s; kind = R.side; }
        else { const r = (kindOf === 1 ? (BUSH[o.kind] ? 0.9 : 0.45) : SIZE(o) * 0.92) + g * (kindOf === 1 ? 1.5 : 0.5); x = o.x + Math.cos(a) * r; z = o.z + Math.sin(a) * r; const L = kindOf === 1 ? R.wood : R.stone; kind = q === 3 && h < 0.3 && (kindOf === 1) ? 'twigs' : L[q % L.length]; }
        const near = nearestRoad(c, x, z); if (near.e < 0.7 || onPad(c, x, z, 0.2)) continue; put(kind, x, z, Math.min(99, near.e), 0.8 + 0.45 * g, a, g, R.id);
      }
    }
    out.sort((a, b) => a.h - b.h); job.row++; return false;
  }
  for (let b = job.row; b < Math.min(46, job.row + ROWS); b++) for (let a = 0; a < 46; a++) {
    const gx = c.cx * 46 + a, gz = c.cz * 46 + b, h = hash2(gx, gz, seed + 61); if (!c.near.length && h > 0.3) continue;
    const u = hash2(gx, gz, seed + 62), v = hash2(gx, gz, seed + 63), x = c.x0 + (a + u) * STEP, z = c.z0 + (b + v) * STEP, n = nearestRoad(c, x, z), e = n.leg ? n.e : 99; if (e < 0.35) continue;
    const thick = (e < 1.3 ? 0.6 : 1) * lerp(0.26, 1, 1 - smoothstep(9, 34, e)); if (h > thick) continue;
    weightsAt(c, x, z, W); let q = hash2(gx, gz, seed + 64), r = 5, k = 0; for (; k < 6; k++) { q -= W[k]; if (q < 0) { r = k; break; } } const R = T[r];
    // the same kinds lie together: a slow noise shifts the choice, a little chance blurs it
    const lie = noise2(x / 5.5, z / 5.5, seed + 67) * 0.7 + noise2(x / 2.3 + 9, z / 2.3, seed + 68) * 0.3, full = smoothstep(R.open - 0.10, R.open + 0.22, lie); if (full * 1.15 < hash2(gx, gz, seed + 69)) continue;                     // tufts stand together, with clearings between them
    const d = clamp(noise2(x / 6.5, z / 6.5, seed + 65) * 1.15 - 0.32 + hash2(gx, gz, seed + 66) * 0.5, 0, 0.9999); let kind = null; for (const t of R.g) if (d < t[1]) { kind = t[0]; break; }
    if (e < 1.3 && kind && kind !== 'dry' && kind !== 'leaves' && kind !== 'drift') kind = R.id === 'canyon' ? null : 'turf';           // the verge: only short things
    if (!kind || onPad(c, x, z, 0.3)) continue;
    put(kind, x, z, e, (e < 1.6 ? 0.62 : 0.72 + 0.32 * full) + 0.34 * v, h * 97 * TAU, u, R.id);
  }
  job.row = Math.min(46, job.row + ROWS); return true;
}
// One piece of about half a millisecond: a few metres of road, both edges and the strip between the wheel tracks.
function along(job, put) {
  const { ground, c } = job, seed = ground.seed; let left = 3;
  for (; job.k < c.near.length && left > 0; job.k += 2) {
    const L = c.near[job.k], i = c.near[job.k + 1], x0 = L.x[i], z0 = L.z[i], pad = L.w[i] + 6; if (L.ghost || x0 < c.x0 - pad || x0 > c.x0 + 64 + pad || z0 < c.z0 - pad || z0 > c.z0 + 64 + pad) continue; left--;
    const surf = L.surfaceAt(i * L.step), list = ALONG[surf], mid = MIDDLE[surf], sn = L.sin[i], cs = L.cos[i], w = L.w[i], N = 6;
    const lay = (kind, s, d, e, size, h, close) => {                  // s, d: along and across from sample i
      let x = x0 + sn * s - cs * d, z = z0 + cs * s + sn * d; const near = nearestRoad(c, x, z); if (Math.abs(near.e - e) > 0.25 || onPad(c, x, z, 0.1)) return;
      if (close) { let b = 9e9, bx = x, bz = z; for (let q = 0; q < 9; q++) { const X = x + (q % 3 - 1) * 0.125, Z = z + ((q / 3 | 0) - 1) * 0.125, r = rank(X, Z) || 1021; if (r < b) { b = r; bx = X; bz = Z; } } x = bx; z = bz; }
      weightsAt(c, x, z, W); const R = T[W.indexOf(Math.max(...W))]; if (kind === 'turf' && !GRASSY[R.id]) kind = R.id === 'snow' ? 'crumbs' : 'dry'; if (kind === 'dry' && close) return; if (kind === 'grit' && WOODS[R.id] && e > 0.15 && h > 0.72) { kind = 'twigs'; size *= 0.75; }      // under trees some of it is twigs
      const n = job.out.length; put(kind, x, z, e, size * (0.8 + 0.4 * h), h * 97 * TAU, h, R.id); if (job.out.length > n) job.out[n].road = surf;
    };
    for (let q = 0; q < N; q++) {
      const s = (q + hash2(i, q, seed + L.id * 7)) / N * L.step;
      for (const side of [-1, 1]) list.forEach(([kind, much, from, to, size], j) => {
        const h = hash2(i * 8 + q, j * 4 + side, seed + 91 + L.id), heap = smoothstep(0.30, 0.62, noise2((i * L.step + s) / 3.1, side * 9 + j * 5 + L.id, seed + 92)); if (h > much * (0.35 + 0.95 * heap)) return;
        const u = hash2(i * 8 + q, j * 4 + side, seed + 93 + L.id), e = lerp(from, to, u); lay(kind, s, side * (w + e), e, size, u, kind !== 'turf' && kind !== 'dry');
      });
      if (mid && q % 2 === 0) { const h = hash2(i * 8 + q, 77, seed + L.id), d = (u => (u - 0.5) * 0.9)(hash2(i * 8 + q, 78, seed + L.id)); if (h < mid[1]) lay(mid[0], s, d, Math.abs(d) - w, mid[2], h / mid[1], true); else if (surf === 'dirt' && h > 0.62) lay('turf', s, d * 0.7, Math.abs(d * 0.7) - w, 0.40, h, false); }
    }
  }
}
const SIZE = o => (o.kind === 'boulder' ? 1.9 : 0.95) * o.scale;
