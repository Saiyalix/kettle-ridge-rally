// Everything of stone: rocks with chipped faces, boulders, mesas, arches, dry stone walls, pebbles. Owner: tracks. Used by models.js.
// top: what lies on it: 'moss', 'snow' or nothing (depends on the region).
import { hash2, lerp, TAU } from '../core/math.js';
import { ico, grey } from './plants.js';

const rnd = (i, s) => hash2(i, s, 733), rr = (i, s, a, b) => a + (b - a) * rnd(i, s);
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const face = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return nrm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); };
const MOSS = '#6f8a45', MOSS2 = '#86994f';

// A rock is a ball cut flat by a handful of planes, like a chisel did it. (x, y, z) = middle, rx ry rz = half sizes.
export function rock(g, x, y, z, rx, ry, rz, det, seed, { cuts = 11, top = null, floor = -0.02, rough = 0 } = {}) {
  const C = []; for (let i = 0; i < cuts; i++) { const u = 1 - 2 * (i + 0.5) / cuts, a = i * 2.4 + rnd(i, seed) * 1.2, h = Math.sqrt(1 - u * u); C.push([Math.cos(a) * h, u, Math.sin(a) * h, rr(i, seed + 1, 0.70, 0.92)]); }
  const p = ico(det), P = i => { const X = p[i], Y = p[i + 1], Z = p[i + 2]; let r = 1.06 + (hash2(Math.round(X * 97) + Math.round(Y * 53) * 131, Math.round(Z * 71), seed) - 0.5) * 2 * rough; for (const c of C) { const d = X * c[0] + Y * c[1] + Z * c[2]; if (d > 0.3) r = Math.min(r, c[3] / d); } return [x + X * r * rx, y + Y * r * ry, z + Z * r * rz]; };
  g.surf('rock'); const over = [];
  for (let i = 0; i < p.length; i += 9) {
    const a = P(i), b = P(i + 3), c = P(i + 6); if (a[1] < floor && b[1] < floor && c[1] < floor) continue; const n = face(a, b, c), k = 0.90 + 0.13 * rnd(Math.round(n[0] * 6 + n[1] * 17 + n[2] * 31), seed), u = n[1] + 0.35 * (rnd(i, seed + 3) - 0.5) - 0.25 * Math.max(0, 0.4 - (a[1] - y) / ry);
    if (top === 'moss' && u > 0.70) { g.surf('grass').col(rnd(i, seed + 4) < 0.5 ? MOSS : MOSS2).tri(...a, ...b, ...c); g.surf('rock'); } else { g.col(grey(k), 1).tri(...a, ...b, ...c); if (top === 'snow' && n[1] > 0.45) over.push(a, b, c); }
  }
  if (over.length) { g.surf('snow').col('#f4f9fd'); const m = v => { const q = [(v[0] - x) / rx, (v[1] - y) / ry, (v[2] - z) / rz], s = 0.94; return [x + (v[0] - x) * s, v[1] + 0.02 + 0.07 * ry * Math.max(0, q[1]), z + (v[2] - z) * s]; }, N = v => nrm([(v[0] - x) / rx * 0.5, 1, (v[2] - z) / rz * 0.5]); for (let i = 0; i < over.length; i += 3) g.triN(m(over[i]), m(over[i + 1]), m(over[i + 2]), N(over[i]), N(over[i + 1]), N(over[i + 2])); }
}
export const stone = (g, lod, top) => { rock(g, 0, 0.30, 0, 0.98, 0.72, 0.84, lod === 2 ? 0 : 1, 6, { cuts: 9, top: lod === 2 && top === 'moss' ? null : top }); if (!lod) { rock(g, 0.85, 0.10, 0.5, 0.34, 0.27, 0.3, 0, 3, { cuts: 6 }); rock(g, -0.78, 0.08, -0.55, 0.24, 0.2, 0.26, 0, 4, { cuts: 6 }); rock(g, 0.55, 0.04, -0.75, 0.17, 0.13, 0.15, 0, 8, { cuts: 6 }); } };
export function boulder(g, lod, top) {
  if (lod === 2) { rock(g, 0, 0.62, 0, 1.98, 1.55, 1.75, 1, 12, { cuts: 12, top }); return; }
  rock(g, 0, 0.62, 0, 1.98, 1.58, 1.75, lod ? 1 : 2, 12, { cuts: 14, top });
  rock(g, 1.7, 0.2, 0.95, 0.78, 0.64, 0.7, 1, 3, { cuts: 8, top }); if (!lod) { rock(g, -1.75, 0.12, 0.7, 0.5, 0.42, 0.46, 1, 5, { cuts: 8 }); rock(g, 0.5, 0.05, -1.95, 0.4, 0.3, 0.34, 0, 7, { cuts: 6 }); rock(g, 1.2, 0.03, 1.75, 0.22, 0.18, 0.2, 0, 9, { cuts: 6 }); }
}
// Table mountain: layers of harder and softer rock, gullies down the sides, rubble at the foot.
export function mesa(g, lod) {
  const n = lod ? 14 : 40, H = 48, R = 21, F = [1, 1, 1], S = [0.85, 0.63, 0.48], L = [0.95, 0.79, 0.65], M = [0.90, 0.71, 0.55];
  // [height 0..1, radius, colour of the band above]
  const near = [[-0.02, 1.62, S], [0.06, 1.36, S], [0.16, 1.14, F], [0.165, 1.07, F], [0.26, 1.045, M], [0.275, 1.02, M], [0.30, 1.03, F], [0.41, 1.0, F], [0.50, 0.985, L], [0.505, 1.03, L], [0.555, 1.03, L], [0.56, 0.98, F], [0.70, 0.95, M], [0.71, 0.93, M], [0.735, 0.945, F], [0.90, 0.91, S], [0.905, 0.94, L], [0.965, 0.93, L], [1, 0.86, null]], prof = lod ? [near[0], near[2], near[7], near[8], near[10], near[14], near[15], near[17], near[18]] : near;
  const wob = i => { const a = (i % n) / n * TAU; return 1 + 0.10 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5 + 2.4) + (lod ? 0 : 0.06 * Math.sin(a * 13 + 0.6) + 0.05 * (rnd(i % n, 5) - 0.5)); };
  const P = (i, k) => { const a = i / n * TAU, [y, r] = prof[k], t = Math.min(1, Math.max(0, y * 5)), q = R * r * lerp(1 + (wob(i) - 1) * 0.5, wob(i), t) * (1 + (lod ? 0 : 0.03 * (rnd(i % n, k + 9) - 0.5))); return [Math.cos(a) * q * 1.25, y * H + (k && !lod ? 0.5 * (rnd(i % n, k + 40) - 0.5) : 0), Math.sin(a) * q]; };
  g.surf('rock'); for (let k = 0; k + 1 < prof.length; k++) for (let i = 0; i < n; i++) { const c = prof[k][2], v = lod ? 1 : 0.93 + 0.12 * rnd(i, k); g.col([c[0] * v, c[1] * v, c[2] * v], 1); g.quad(P(i + 1, k), P(i, k), P(i, k + 1), P(i + 1, k + 1)); }
  g.col([L[0], L[1], L[2]], 1); const e = prof.length - 1; for (let i = 0; i < n; i++) g.tri(0, H * 1.005, 0, ...P(i + 1, e), ...P(i, e));
  if (!lod) for (let i = 0; i < 9; i++) { const a = i * 2.4, q = R * rr(i, 7, 1.45, 1.75), s = rr(i, 8, 0.8, 2.4); rock(g, Math.cos(a) * q * 1.2, 0.8, Math.sin(a) * q, s * 1.2, s, s, 0, i, { cuts: 7, floor: -3 }); }
}
export function arch(g, lod) {
  const n = lod ? 7 : 12, m = lod ? 9 : 18, bands = [[1, 1, 1], [0.93, 0.76, 0.62], [1, 1, 1], [0.88, 0.68, 0.52]];
  const at = t => { const a = Math.PI * t; return [-Math.cos(a) * 6.2 - 0.3 * Math.sin(a * 3), -0.6 + Math.pow(Math.sin(a), 0.6) * 10.0, Math.sin(a * 2 + 0.5) * 0.7]; }, rad = t => 1.35 + 1.45 * Math.pow(Math.abs(t - 0.5) * 2, 2.2);
  const ring = j => { const t = j / m, o = at(t), a = at(Math.max(0, t - 0.01)), b = at(Math.min(1, t + 0.01)), T = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), U = nrm([-T[1], T[0], 0]), q = rad(t); return Array.from({ length: n }, (_, k) => { const w = k / n * TAU, r = q * (1 + 0.22 * (rnd(k * 7 + j, 3) - 0.5)); return [o[0] + U[0] * Math.cos(w) * r, o[1] + U[1] * Math.cos(w) * r, o[2] + Math.sin(w) * r * 0.95]; }); };
  g.surf('rock'); let A = ring(0); for (let j = 0; j < m; j++) { const B = ring(j + 1); for (let k = 0; k < n; k++) { const l = (k + 1) % n, c = bands[Math.max(0, Math.floor(A[k][1] / 1.1)) % 4], v = 0.94 + 0.1 * rnd(k, j); g.col([c[0] * v, c[1] * v, c[2] * v], 1); g.quad(A[k], A[l], B[l], B[k]); } A = B; }
  for (let i = 0; i < (lod ? 2 : 7); i++) { const s = rr(i, 2, 0.5, 1.3); rock(g, (i % 2 ? 1 : -1) * rr(i, 3, 4, 8.6), 0.3, rr(i, 4, -3.2, 3.2), s * 1.2, s, s, lod ? 0 : 1, i + 20, { cuts: 8 }); }
}
// One dressed stone that you see from the front, the back and the top. e = how much its edges are worn.
function block(g, x, y, z, w, h, d, e, k) {
  const a = w / 2, b = d / 2, i = a - e, t = h - e, q = b - e; g.col([0.47 * k, 0.40 * k, 0.32 * k]);
  g.in(x, y, z, 0, () => {
    for (const s of [1, -1]) { const P = (X, Y, Z) => [X * s, Y, Z * s]; g.quad(P(-i, e, b), P(i, e, b), P(i, t, b), P(-i, t, b)); g.quad(P(-a, 0, q), P(a, 0, q), P(i, e, b), P(-i, e, b)); g.quad(P(i, e, b), P(a, 0, q), P(a, h, q), P(i, t, b)); g.quad(P(-a, 0, q), P(-i, e, b), P(-i, t, b), P(-a, h, q)); g.quad(P(-i, t, b), P(i, t, b), P(a, h, q), P(-a, h, q)); }
    g.quad([-a, h, q], [a, h, q], [a, h, -q], [-a, h, -q]); g.quad([a, 0, q], [a, 0, -q], [a, h, -q], [a, h, q]); g.quad([-a, 0, -q], [-a, 0, q], [-a, h, q], [-a, h, -q]);
  });
}
// Dry stone wall, 4 m along x: three courses that never line up, and cap stones on edge.
export function wall(g, lod) {
  if (lod) { g.surf('stone').col('#b0a595').box(0, 0, 0, 4.1, 0.64, 0.5, 1, 0.86); g.surf('rock').col('#a79c8c').box(0, 0.64, 0, 4.1, 0.2, 0.44, 1, 0.7); return; }
  g.surf('rock'); let q = 0;
  [[0, 0.25, 0.60, 6], [0.24, 0.21, 0.54, 7], [0.44, 0.20, 0.50, 6]].forEach(([y, h, d, n], r) => { const W = Array.from({ length: n }, (_, i) => rr(i, r + 5, 0.6, 1.5)), sum = W.reduce((a, b) => a + b, 0); let x = -2.05; for (let i = 0; i < n; i++, q++) { const w = W[i] / sum * 4.1; block(g, x + w / 2, y, rr(q, 1, -0.025, 0.025), w - 0.03, h - 0.02 + 0.05 * rnd(q, 2) - 0.02, d * rr(q, 9, 0.92, 1.04), rr(q, 7, 0.03, 0.055), rr(q, 4, 0.78, 1.10)); x += w; } });
  for (let i = 0, x = -2.03; i < 14; i++) { const w = 4.06 / 14; g.in(x + w / 2, 0.63, 0, rr(i, 13, -0.08, 0.08), () => block(g, 0, 0, 0, w - 0.03, rr(i, 11, 0.16, 0.25), rr(i, 12, 0.40, 0.50), 0.04, rr(i, 14, 0.80, 1.06)), 1, 0, rr(i, 15, -0.16, 0.12)); x += w; }
}
export const pebbles = g => { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.9 * Math.sqrt((i + 0.5) / 9), s = rr(i, 2, 0.03, 0.07) * (i % 4 ? 1 : 1.6), x = Math.cos(a) * r, z = Math.sin(a) * r, t = rnd(i, 3) * TAU, k = rr(i, 4, 0.78, 1.12), n = 4; g.surf('rock').col(grey(k), 1); const P = (j, q, y) => [x + Math.cos(t + j / n * TAU) * s * q * (1 + 0.35 * Math.cos(j * 2 * TAU / n)), y, z + Math.sin(t + j / n * TAU) * s * q]; for (let j = 0; j < n; j++) { g.quad(P(j + 1, 1, -0.01), P(j, 1, -0.01), P(j, 0.62, s * 0.8), P(j + 1, 0.62, s * 0.8)); if (j > 1) g.tri(...P(0, 0.62, s * 0.8), ...P(j, 0.62, s * 0.8), ...P(j - 1, 0.62, s * 0.8)); } } };
// Stones in a ford: y = 0 is the water, 1 unit = the radius there. Dark and wet from the water line down, dry on top.
const soak = (g, from, y0, y1) => { for (let i = from; i < g.p.length; i += 3) { const j = i / 3 * 4, t = Math.min(1, Math.max(0, (g.p[i + 1] - y0) / (y1 - y0))), k = lerp(0.34, 1, t * t * (3 - 2 * t)); g.c[j] *= k; g.c[j + 1] *= k * (t < 0.6 ? 1.06 : 1); g.c[j + 2] *= k; } };
export function wetstone(g, lod, seed = 4) { const n = g.p.length; rock(g, 0, -0.12, 0, 1.12, 0.74, 0.98, lod ? 1 : 2, seed, { cuts: 9, floor: -0.55 }); soak(g, n, 0.06, 0.34); if (!lod && seed === 12) { const m = g.p.length; rock(g, 1.15, -0.1, 0.5, 0.42, 0.34, 0.38, 1, 5, { cuts: 7, floor: -0.4 }); rock(g, -0.95, -0.1, -0.8, 0.3, 0.26, 0.32, 1, 9, { cuts: 7, floor: -0.4 }); soak(g, m, 0.02, 0.2); } }
export function stepstone(g, lod) {                          // a flat slab, worn by feet
  const n = lod ? 6 : 9, m = g.p.length, at = (i, q, y) => { const a = i / n * TAU, r = q * (0.94 + 0.16 * rnd(i % n, 5)); return [Math.cos(a) * r * 1.05, y, Math.sin(a) * r * 0.95]; }; g.surf('rock');
  for (let i = 0; i < n; i++) { const h = 0.33 + 0.05 * (rnd(i, 2) - 0.5), h2 = 0.33 + 0.05 * (rnd((i + 1) % n, 2) - 0.5); g.col(grey(0.86 + 0.1 * rnd(i, 3)), 1).quad(at(i + 1, 1.08, -0.8), at(i, 1.08, -0.8), at(i, 1, h - 0.10), at(i + 1, 1, h2 - 0.10)); g.col(grey(1.02), 1).quad(at(i + 1, 1, h2 - 0.10), at(i, 1, h - 0.10), at(i, 0.86, h), at(i + 1, 0.86, h2)); g.col(grey(0.97 + 0.05 * rnd(i, 7)), 1).tri(0, 0.34, 0, ...at(i + 1, 0.86, h2), ...at(i, 0.86, h)); }
  soak(g, m, 0.04, 0.26);
}
// A handful of lumps of size lo..hi (radius, metres) within R metres. n = how many, m = corners of each, flat = height against size.
function lumps(g, { n, R, lo, hi, m = 5, flat = 0.85, seed = 2, top = 0.55, k0 = 0.76, k1 = 1.12, long = 0.3, soft = 0 }) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed, r = R * Math.sqrt((i + 0.5) / n), s = lerp(lo, hi, rnd(i, seed) ** 2.2), x = Math.cos(a) * r, z = Math.sin(a) * r, t = rnd(i, seed + 1) * TAU, h = s * flat * rr(i, seed + 2, 0.75, 1.2), tilt = 0.3 * (rnd(i, seed + 4) - 0.5), c = rr(i, seed + 3, k0, k1);
    const P = (j, q, y) => { const b = t + j / m * TAU, e = s * q * (0.85 + 0.3 * rnd(j % m, i + seed)) * (1 + long * Math.cos(2 * (b - t))); return [x + Math.cos(b) * e, y * (1 + tilt * Math.cos(b)), z + Math.sin(b) * e]; };
    for (let j = 0; j < m; j++) { const A = P(j + 1, 1, -0.012), B = P(j, 1, -0.012), C = P(j, top + 0.12, h), D = P(j + 1, top + 0.12, h), from = soft ? [x, -s, z, soft] : undefined; g.col(grey(soft ? c * 0.95 : c * 0.80), 1).tri(...A, ...B, ...C, from).tri(...A, ...C, ...D, from); g.col(grey(c), 1).tri(x, h * 1.12, z, ...D, ...C, from); }
  }
}
export const shingle = (g, lod) => { g.surf('rock'); lumps(g, lod ? { n: 11, R: 1.45, lo: 0.06, hi: 0.17, m: 4, flat: 0.6, seed: 6 } : { n: 34, R: 1.5, lo: 0.035, hi: 0.16, m: 5, flat: 0.62, seed: 6 }); };
// What lies along a road, never higher than a few centimetres: loose stones, clods of earth, crumbs of snow, broken bits of tarmac. few = the version for further away.
const few = (o, n) => [g => { g.surf(o.surf); lumps(g, o); }, g => { g.surf(o.surf); lumps(g, { ...o, n, m: 4, lo: (o.lo + o.hi) / 2.4 }); }];
export const EDGE = {
  grit: few({ surf: 'rock', n: 16, R: 0.50, lo: 0.017, hi: 0.052, seed: 3, k0: 0.86, k1: 1.16 }, 5), clods: few({ surf: 'soil', n: 12, R: 0.50, lo: 0.022, hi: 0.062, flat: 0.72, seed: 8, long: 0.15 }, 4),
  crumbs: few({ surf: 'snow', n: 10, R: 0.50, lo: 0.020, hi: 0.085, flat: 0.7, seed: 5, k0: 0.97, k1: 1.03, long: 0.1, soft: 0.9 }, 4), chips: few({ surf: 'asphalt', n: 10, R: 0.42, lo: 0.030, hi: 0.095, m: 4, flat: 0.34, seed: 7, top: 0.80, k0: 0.7, k1: 1 }, 4),
};
