// Everything that grows: trees, bushes, hedges, ferns, flowers, grass and the small cover on the ground. Owner: tracks. Used by models.js.
// Every plant has a near shape, a middle one and a far one of the same size and colour, so the change can't be seen.
// Leaf crowns: the normals point away from the middle of the whole crown, so light rolls over it softly and shines through its edge.
import * as THREE from 'three';
import { mixc, lin } from './geo.js';
import { hash2, lerp, TAU } from '../core/math.js';

const W = '#ffffff', BARK = '#7a5a42', BARK2 = '#5f4838';
const rnd = (i, s) => hash2(i, s, 977), rr = (i, s, a, b) => a + (b - a) * rnd(i, s);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, along = (p, a, k) => [p[0] + a[0] * k, p[1] + a[1] * k, p[2] + a[2] * k];
export const grey = (k, warm = 0) => [k * (1 + warm), k, k * (1 - warm)];             // white times k: leaves are white here, their colour comes from the region

// A triangle with a shade per corner: k = [ka, kb, kc] times the colour.
const triK = (g, a, b, c, na, nb, nc, k) => { const o = g.c.length; g.triN(a, b, c, na, nb, nc); if (g.c.length > o) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.c[o + i * 4 + j] *= k[i]; };

const ICO = {};
export const ico = d => ICO[d] || (ICO[d] = Array.from(new THREE.IcosahedronGeometry(1, d).attributes.position.array));

// ------------------------------------------------------------ leaves
// A clump is [x, y, z, rx, ry, rz]. Is point p deep inside another clump than `me`?
const inside = (p, clumps, me, k) => { for (const c of clumps) { if (c === me) continue; const x = (p[0] - c[0]) / c[3], y = (p[1] - c[1]) / c[4], z = (p[2] - c[2]) / c[5]; if (x * x + y * y + z * z < k) return true; } return false; };
const crownN = (p, c, C, k) => nrm(along([(p[0] - C[0]) * (1 - k), (p[1] - C[1]) * (1 - k), (p[2] - C[2]) * (1 - k)], nrm([(p[0] - c[0]) / c[3], (p[1] - c[1]) / c[4], (p[2] - c[2]) / c[5]]), k * 2));
const thin = (L, k) => L.map(c => [c[0], c[1], c[2], c[3] * k, c[4] * k, c[5] * k]);
// The body of a crown: lumpy balls, without the parts that sit inside each other.
function body(g, clumps, C, det, jit, seed, tone = 1, floor = -1e9, cull = 0.9) {
  const p = ico(det); clumps.forEach((c, q) => {
    const P = i => { const x = p[i], y = p[i + 1], z = p[i + 2], j = 1 + (hash2(Math.round(x * 97) + Math.round(y * 53) * 131, Math.round(z * 71), seed + q) - 0.5) * 2 * jit; return [c[0] + x * c[3] * j, c[1] + y * c[4] * j, c[2] + z * c[5] * j]; };
    g.col(grey(tone * (0.93 + 0.12 * rnd(q, seed + 5))), 1);
    for (let i = 0; i < p.length; i += 9) { const a = P(i), b = P(i + 3), d = P(i + 6); if ((a[1] < floor && b[1] < floor && d[1] < floor) || (inside(a, clumps, c, cull) && inside(b, clumps, c, cull) && inside(d, clumps, c, cull))) continue; g.triN(a, b, d, crownN(a, c, C, 0.35), crownN(b, c, C, 0.35), crownN(d, c, C, 0.35)); }
  });
}
// Sprays of leaves that lie on the body like shingles and stick out at the edge. fingers: 1 = a plain leaf shape (2 triangles), 2 = ragged (4), 3 = a bunch (6).
function sprays(g, clumps, C, n, size, seed, { fingers = 2, lift = 0.5, wide = 0.62, low = -0.45, down = 0, tilt = 0.18, vary = 0.18, root = 1 } = {}) {
  let sum = 0; for (const c of clumps) sum += c[3] * c[4]; let i = 0;
  clumps.forEach((c, q) => { const m = Math.round(n * 1.35 * c[3] * c[4] / sum), off = rnd(q, seed) * TAU; for (let k = 0; k < m; k++) {
    i++; const y = lerp(low, 0.99, (k + 0.2 + 0.6 * rnd(i, seed + 1)) / m), a = off + k * 2.39996 + (rnd(i, seed + 2) - 0.5) * 0.7, h = Math.sqrt(1 - y * y), d = [Math.cos(a) * h, y, Math.sin(a) * h], p = [c[0] + d[0] * c[3], c[1] + d[1] * c[4], c[2] + d[2] * c[5]];
    if (inside(p, clumps, c, 0.97)) continue;
    const N = nrm([d[0] / c[3], d[1] / c[4], d[2] / c[5]]); let t = cross(N, [Math.sin(i * 2.4), Math.cos(i * 1.7) - down * 3, Math.cos(i * 2.4)]); t = nrm(t); if (down && t[1] > 0) t = [-t[0], -t[1], -t[2]];
    const A = nrm(along([t[0], t[1], t[2]], N, lift)), S = nrm(cross(A, N)), L = size * (0.7 + 0.6 * rnd(i, seed + 3)), w = L * wide, B = along(p, A, -L * 0.42), T = along(p, A, L * 0.62), U = (k, s) => along(along(B, A, L * k), S, w * s), n1 = crownN(p, c, C, 0.25), n0 = nrm(along(n1, A, -tilt));
    g.col(grey(1 - vary * 0.5 + vary * rnd(i, seed + 4), (rnd(i, seed + 6) - 0.5) * 0.10), 1);
    if (fingers === 3) {                                              // a small bunch: three leaf shapes that open like a star, their tips away from the crown
      const S0 = nrm(cross(t, N)), hang = down ? [0, -0.55, 0] : [0, 0, 0], B0 = along(p, N, -size * 0.16);
      for (let j = 0; j < 3; j++) { const b = j * 2.0944 + rnd(i * 3 + j, seed + 7) * 0.8, D = [0, 1, 2].map(e => t[e] * Math.cos(b) + S0[e] * Math.sin(b)), A3 = nrm(along(along(D, N, lift * rr(i * 3 + j, seed + 8, 0.6, 1.7)), hang, 1)), S3 = nrm(cross(A3, N)), l = size * rr(i * 3 + j, seed + 9, 0.75, 1.25), T3 = along(B0, A3, l), M = along(B0, A3, l * 0.42), w3 = l * wide * 0.5, k = 1 - vary * 0.6 + vary * 1.2 * rnd(i * 3 + j, seed + 4);
        const nt = nrm(along(n1, A3, 0.25)), nb = nrm(along(n1, A3, -0.1)); g.col(grey(k, (rnd(i, seed + 6) - 0.5) * 0.10), 1); triK(g, B0, along(M, S3, w3), T3, nb, n1, nt, [root, 1, 1]); triK(g, B0, T3, along(M, S3, -w3), nb, nt, n1, [root, 1, 1]); }
      continue;
    }
    const f = (q, r, s) => g.triN(q, r, s, n0, n0, n0);
    if (fingers > 1) { f(B, U(0.42, 0.62), U(0.58, 0.24)); f(B, U(0.58, 0.24), T); f(B, T, U(0.62, -0.22)); f(B, U(0.62, -0.22), U(0.46, -0.6)); } else { f(B, U(0.5, 0.42), T); f(B, T, U(0.5, -0.42)); }
  } });
}

// ------------------------------------------------------------ wood
function trunk(g, pts, r, n, roots, seed, base = r[0]) {
  g.tube(pts, r, n);
  for (let i = 0; i < roots; i++) { const a = (i + rr(i, seed, -0.3, 0.3)) / roots * TAU, l = base * rr(i, seed + 1, 1.5, 2.6), c = Math.cos(a), s = Math.sin(a); g.tube([[c * base * 0.45, base * 1.15, s * base * 0.45], [c * base * 1.05, base * 0.30, s * base * 1.05], [c * (base + l), -0.12, s * (base + l)]], [base * 0.36, base * 0.26, base * 0.08], 3); }
}
const branch = (g, a, b, r, n, sag = 0) => { const m = [lerp(a[0], b[0], 0.55), lerp(a[1], b[1], 0.42) - sag, lerp(a[2], b[2], 0.55)]; g.tube([a, m, b], [r, r * 0.7, r * 0.3], n); };

// Clumps of a broad crown: a ring of balls around the middle, a few on top, one or two hanging lower, with room between them.
function crownOf(seed, { h, r, flat }, ring, low = 1) {
  const H = r * flat, cy = h - H, L = []; const s = 0.5 - 0.022 * (ring - 4);
  for (let i = 0; i < ring; i++) { const a = (i + rr(i, seed, -0.22, 0.22)) / ring * TAU, k = rr(i, seed + 1, 0.88, 1.12) * s, q = r * (1 - k) * rr(i, seed + 2, 0.92, 1.04); L.push([Math.cos(a) * q, cy + H * rr(i, seed + 3, -0.34, 0.16), Math.sin(a) * q, r * k, H * k * 0.84, r * k]); }
  for (let i = 0; i < 2; i++) { const a = rnd(9, seed) * TAU + i * Math.PI, k = i ? 0.42 : 0.5; L.push([Math.cos(a) * r * 0.26, h - H * k * 0.92 - (i ? H * 0.16 : 0), Math.sin(a) * r * 0.26, r * k * 1.08, H * k * 0.92, r * k * 1.08]); }
  for (let i = 0; i < low; i++) { const a = rr(i, seed + 7, 0, TAU), k = 0.27; L.push([Math.cos(a) * r * 0.70, cy - H * 0.60, Math.sin(a) * r * 0.70, r * k, H * k * 0.7, r * k]); }
  return { L, cy, H, C: [0, cy - H * 0.25, 0] };
}
// lod 0 near, 1 middle, 2 far
export function broad(g, lod, o) {
  const { h = 8, r = 2.7, trunk: tr = 0.34, bark = BARK, seed = 1, flat = 0.82, ring = 5, low = 1, size = 0.62, far = 1 } = o, K = crownOf(seed, { h, r, flat }, ring, low), lean = rr(1, seed, -0.35, 0.35), base = K.cy - K.H * 0.5;
  if (lod === 3) {                                                   // only for shadows: a few balls, a little smaller than the crown
    g.cyl(0, 0, 0, tr * 0.9, tr * 0.5, K.cy, 3, false); body(g, [...K.L.filter((c, i) => i < ring && i % 2 === 0), K.L[ring], K.L[ring + 1]].map((c, i, A) => [c[0] * 0.92, c[1], c[2] * 0.92, c[3] * (i < A.length - 2 ? 1.12 : 1), c[4] * 1.0, c[5] * (i < A.length - 2 ? 1.12 : 1)]), K.C, 0, 0.04, seed, 1, -1e9, 0.7); return;
  }
  if (lod === 2) {
    g.surf('bark').col(bark).cyl(0, 0, 0, tr, tr * 0.6, K.cy, 3, false); g.surf('leaf');
    body(g, K.L.slice(0, ring + 2).map(c => [c[0], c[1], c[2], c[3] * 1.12, c[4] * 1.12, c[5] * 1.12]), K.C, 0, 0.04, seed, 1.02, -1e9, 0.8); return;
  }
  g.surf('bark').col(bark);
  if (!lod) trunk(g, [[0, -0.1, 0], [lean * 0.1, 0.5, 0], [lean * 0.35, base * 0.6, lean * 0.2], [lean * 0.4, K.cy, 0]], [tr * 1.45, tr * 1.02, tr * 0.86, tr * 0.5], 7, 5, seed, tr * 1.1);
  else g.tube([[0, -0.1, 0], [lean * 0.3, base * 0.5, lean * 0.15], [lean * 0.4, K.cy, 0]], [tr * 1.3, tr * 0.9, tr * 0.5], 4);
  K.L.forEach((c, i) => { if (lod && (i % 2 || i >= ring)) return; if (i >= ring && i < ring + 2) return; const y = base * rr(i, seed + 8, 0.62, 0.95); branch(g, [lean * 0.35, y, lean * 0.15], [c[0] * 0.86, c[1] - c[4] * 0.35, c[2] * 0.86], tr * 0.42, lod ? 3 : 4); });
  g.surf('leaf'); body(g, thin(K.L, lod ? 0.93 : 0.92), K.C, 0, 0.06, seed, lod ? 0.94 : 0.86, -1e9, lod ? 0.9 : 0.8);
  const F = thin(K.L, 0.96); if (lod) sprays(g, F, K.C, 60, size * 2.0, seed + 20, { fingers: 1, wide: 0.75, lift: 0.5 }); else sprays(g, F, K.C, 160, size * 1.2, seed + 20, { fingers: 3, lift: 0.34, wide: 0.54, low: -0.75 });
}
// A tree far away: two or three balls and a stem, about 40 triangles.
export function dot(g, { h, r, flat = 0.82, trunk: tr = 0.34, bark = BARK, seed = 1 }) {
  const H = r * flat, cy = h - H; g.surf('bark').col(bark).cyl(0, 0, 0, tr, tr * 0.7, cy - H * 0.4, 3, false); g.surf('leaf');
  body(g, [[r * 0.12, cy - H * 0.12, 0, r * 0.96, H * 0.66, r * 0.92], [-r * 0.16, h - H * 0.62, r * 0.1, r * 0.66, H * 0.62, r * 0.7]], [0, cy - H * 0.25, 0], 0, 0.10, seed, 1.02, -1e9, 0.9);
}
export function birchDot(g) { g.surf('bark').col('#ece7dc').cyl(0, 0, 0, 0.2, 0.14, 4, 3, false); g.surf('leaf'); body(g, [[0.1, 4.9, 0, 1.8, 1.7, 1.75], [0, 7.0, 0, 1.2, 1.95, 1.2]], [0, 5.4, 0], 0, 0.08, 9, 1.0, -1e9, 0.9); }
// A fir far away: three cones, 20 triangles (with snow 32).
export function firDot(g, { h, r, snow = false }) {
  g.surf('bark').col(BARK2).cyl(0, 0, 0, 0.3, 0.24, h * 0.16, 3, false);
  for (const [t0, t1, k] of [[0.11, 0.58, 0.96], [0.36, 0.80, 0.70], [0.62, 1.0, 0.44]]) { g.surf('needle').col(grey(0.79 + t0 * 0.3), 1).cyl(0, h * t0, 0, r * k, 0, h * (t1 - t0) * 1.04, 5, false, t0 * 17); if (snow) g.surf('snow').col('#f4f9fd').cyl(0, h * (t0 + (t1 - t0) * 0.18), 0, r * k * 0.86, 0, h * (t1 - t0) * 0.92, 5, false, t0 * 17 + 0.1); }
}
// Birch: a slim white stem, leaves hanging in veils around it.
export function birch(g, lod, seed) {
  const h = 9, r = 2.0, L = [], C = [0, 5.4, 0], lean = rr(0, seed, -0.3, 0.3);
  for (let i = 0; i < 8; i++) { const t = i / 7, y = lerp(3.9, 8.1, t), a = i * 2.4 + seed, w = r * (1 - 0.55 * t) * rr(i, seed, 0.46, 0.56), q = (r * (1.02 - 0.62 * t) - w) * (i === 7 ? 0.1 : 1); L.push([Math.cos(a) * q + lean * t, y, Math.sin(a) * q, w, w * 1.05, w]); }
  if (lod === 2) { g.surf('bark').col('#ece7dc').cyl(0, 0, 0, 0.2, 0.12, 6, 3, false); g.surf('leaf'); body(g, [[lean * 0.2, 4.5, 0, r * 0.92, 1.5, r * 0.92], [lean * 0.4 + 0.3, 6.1, 0.2, r * 0.74, 1.5, r * 0.74], [lean * 0.8 - 0.1, 7.6, 0, r * 0.52, 1.35, r * 0.52], [lean - 0.7, 5.6, -0.4, r * 0.55, 1.1, r * 0.55]], C, 0, 0.06, seed, 1.0, -1e9, 0.8); return; }
  g.surf('plain').col('#ece7dc');
  if (!lod) {
    trunk(g, [[0, -0.1, 0], [0, 0.4, 0], [lean * 0.4, 3, 0.05], [lean * 0.7, 5.6, 0], [lean, 8.2, 0]], [0.28, 0.2, 0.165, 0.11, 0.03], 7, 4, seed, 0.2);
    g.surf('bark').col('#4a4542'); for (let i = 0; i < 9; i++) { const y = 0.25 + i * 0.42 + 0.2 * rnd(i, seed), a = i * 2.2, R = lerp(0.215, 0.165, y / 4), x = lean * 0.4 * y / 3, w = 0.35 + 0.3 * rnd(i, 4); g.triN([x + Math.cos(a - w) * R, y, Math.sin(a - w) * R], [x + Math.cos(a) * R, y + 0.07, Math.sin(a) * R], [x + Math.cos(a + w) * R, y + 0.01, Math.sin(a + w) * R], [Math.cos(a), 0, Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], [Math.cos(a), 0, Math.sin(a)]); g.triN([x + Math.cos(a - w) * R, y, Math.sin(a - w) * R], [x + Math.cos(a + w) * R, y + 0.01, Math.sin(a + w) * R], [x + Math.cos(a) * R, y - 0.05, Math.sin(a) * R], [Math.cos(a), 0, Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], [Math.cos(a), 0, Math.sin(a)]); }
    g.surf('bark').col('#8a7a6c'); for (let i = 0; i < 6; i++) { const c = L[i]; branch(g, [lean * 0.5, c[1] - 1.1, 0], [c[0], c[1] + 0.2, c[2]], 0.05, 3, -0.2); }
  } else g.tube([[0, -0.1, 0], [lean * 0.5, 4, 0], [lean * 0.9, 7.5, 0]], [0.24, 0.16, 0.05], 4);
  g.surf('leaf'); body(g, thin(L, lod ? 0.9 : 0.8), C, 0, 0.06, seed, lod ? 0.93 : 0.84); sprays(g, thin(L, 0.95), C, lod ? 52 : 125, lod ? 1.0 : 0.62, seed + 9, { fingers: lod ? 1 : 3, lift: 0.3, wide: lod ? 0.85 : 0.5, low: -0.97, down: 1 });
}
// Fir: branches in layers, each one bent down by its own weight, darker inside. snow: a layer of snow lies on every branch.
export function fir(g, lod, { h: H, r: R, seed = 1, snow = false, tiers = 9, slim = 1 }) {
  const top = H, y0 = H * 0.11, tone = k => grey(k); const rad = t => R * slim * Math.pow(1 - t, 0.82) + 0.12;
  if (lod === 2) {
    g.surf('bark').col(BARK2).cyl(0, 0, 0, 0.3, 0.24, y0 * 1.5, 3, false);
    for (const [t0, t1, k] of [[0, 0.40, 0.98], [0.20, 0.58, 0.98], [0.40, 0.76, 0.98], [0.60, 0.92, 1.0], [0.78, 1.02, 1.0]]) { const y = lerp(y0, top, t0), y1 = lerp(y0, top, t1), r = rad(t0) * k; g.surf('needle').col(tone(0.77 + t0 * 0.3), 1).cyl(0, y, 0, r, r * 0.12, y1 - y, 5, false, t0 * 17); if (snow) g.surf('snow').col('#f4f9fd').cyl(0, y + (y1 - y) * 0.16, 0, r * 0.86, r * 0.10, (y1 - y) * 0.90, 5, false, t0 * 17 + 0.12); } return;
  }
  if (!lod) { g.surf('bark').col(BARK2); trunk(g, [[0, -0.1, 0], [0, 0.5, 0], [0, H * 0.6, 0]], [R * 0.17, R * 0.115, R * 0.05], 6, 4, seed, R * 0.13); } else g.surf('bark').col(BARK2).cyl(0, 0, 0, R * 0.13, R * 0.09, H * 0.3, 4, false);
  // the dark inside of the tree
  g.surf('needle').col(tone(0.6), 1); const inner = lod ? 5 : 6; g.cyl(0, y0 * 1.25, 0, R * slim * 0.52, 0.05, H * 0.84, inner, false); g.cyl(0, y0 * 1.05, 0, 0.1, R * slim * 0.52, y0 * 0.2, inner, false);
  const N = lod ? 7 : tiers;
  for (let q = 0; q < N; q++) {
    const t = q / N * 0.97, y = lerp(y0, top, t), r = rad(t), step = (top - y0) / N, n = lod ? 5 : Math.max(5, Math.round(11 - 6 * t)), rise = step * 1.05 + r * 0.10;
    for (let i = 0; i < n; i++) {
      const j = q * 17 + i, a = (i + (q % 2) * 0.5 + rr(j, seed, -0.2, 0.2)) / n * TAU, l = r * rr(j, seed + 1, 0.84, 1.1), w = (lod ? 0.74 : 0.66) * l * Math.sin(Math.PI / n) * 2, c = Math.cos(a), s = Math.sin(a), up = rise * rr(j, seed + 2, 0.85, 1.12), droop = l * 0.16;
      const A = [c * l * 0.08, y + up, s * l * 0.08], S = [c * l * 0.62, y + up * 0.40, s * l * 0.62], T = [c * l, y - droop * 0.4 + 0.10, s * l], Le = [c * l * 0.60 - s * w * 0.5, y + up * 0.20 - droop * 0.4, s * l * 0.60 + c * w * 0.5], Ri = [c * l * 0.60 + s * w * 0.5, y + up * 0.20 - droop * 0.4, s * l * 0.60 - c * w * 0.5];
      const nA = [c * 0.75, 0.75, s * 0.75], nT = [c, 0.45, s], nL = nrm([c - s * 0.55, 0.45, s + c * 0.55]), nR = nrm([c + s * 0.55, 0.45, s - c * 0.55]), v = 0.9 + 0.16 * rnd(j, seed + 3) + t * 0.12;
      const kA = 0.55, kM = 0.9, kT = 1.08;                    // dark at the trunk, light at the tip
      g.surf('needle').col(tone(v), 1); triK(g, A, Le, S, nA, nL, nT, [kA, kM, kM]); triK(g, A, S, Ri, nA, nT, nR, [kA, kM, kM]); triK(g, Le, T, S, nL, nT, nT, [kM, kT, kM]); triK(g, S, T, Ri, nT, nT, nR, [kM, kT, kM]);
      if (!lod || q < 2) { g.col(tone(v * 0.62), 1); const nD = [c * 0.4, -0.9, s * 0.4]; g.triN(A, T, Le, nD, nD, nD); g.triN(A, Ri, T, nD, nD, nD); }
      if (snow) { const e = (p, k, u) => [lerp(S[0], p[0], k), lerp(S[1], p[1], k) + u, lerp(S[2], p[2], k)], u = 0.085, sA = e(A, 0.85, u), sL = e(Le, 0.72, u * 0.5), sR = e(Ri, 0.72, u * 0.5), sT = e(T, 0.74, u * 0.6), sS = [S[0], S[1] + u * 1.7, S[2]], m = nrm([c * 0.35, 1, s * 0.35]); g.surf('snow').col('#f4f9fd'); g.triN(sA, sL, sS, m, nL, m); g.triN(sA, sS, sR, m, m, nR); g.triN(sL, sT, sS, nL, nT, m); g.triN(sS, sT, sR, m, nT, nR); }
    }
  }
}
// Scots pine: a bare trunk with a warm top half, flat clouds of needles.
export function scots(g, lod, seed) {
  const H = 10, b = rr(1, seed, -0.7, 0.7), L = [[b * 0.6, 8.9, 0, 2.15, 1.0, 2.0], [b + 1.5, 7.3, 0.5, 1.45, 0.72, 1.4], [b - 1.6, 7.75, -0.6, 1.35, 0.7, 1.3], [b * 0.8 + 0.2, 7.9, 1.55, 1.15, 0.6, 1.1], [b * 0.5 - 0.3, 6.5, -1.2, 0.85, 0.42, 0.8]], C = [0, 6.8, 0];
  const pts = [[0, -0.1, 0], [b * 0.1, 0.6, 0], [b * 0.6, 3.6, 0.1], [b * 0.35, 6.4, -0.1], [b * 0.6, 8.4, 0]];
  if (lod === 2) { g.surf('bark').col('#96634a').cyl(0, 0, 0, 0.26, 0.16, 8, 3, false); g.surf('needle'); body(g, [[b * 0.6, 8.75, 0, 2.3, 1.1, 2.1], [b + 1.4, 7.3, 0.5, 1.4, 0.72, 1.4], [b - 1.6, 7.6, -0.5, 1.4, 0.72, 1.4]], C, 0, 0.1, seed, 0.97); return; }
  if (!lod) { g.surf('bark').col('#7d5a48'); trunk(g, pts.slice(0, 3), [0.42, 0.29, 0.23], 7, 5, seed, 0.3); g.col('#b8714c').tube([[b * 0.57, 3.4, 0.09], ...pts.slice(3)], [0.23, 0.17, 0.08], 7); for (let i = 1; i < 5; i++) branch(g, [b * 0.4, 5.6 + i * 0.35, 0], [L[i][0] * 0.9, L[i][1] - 0.25, L[i][2] * 0.9], 0.1, 4); for (const [y, a] of [[3.4, 1], [4.3, 3.4], [5, 5]]) g.tube([[b * 0.55, y, 0], [b * 0.55 + Math.cos(a) * 0.7, y + 0.08, Math.sin(a) * 0.7]], [0.05, 0.015], 3); }
  else { g.surf('bark').col('#96634a').tube([pts[0], pts[2], pts[4]], [0.36, 0.22, 0.08], 4); for (let i = 1; i < 4; i++) branch(g, [b * 0.4, 5.8, 0], [L[i][0] * 0.9, L[i][1] - 0.25, L[i][2] * 0.9], 0.1, 3); }
  g.surf('needle'); body(g, thin(L, lod ? 0.93 : 0.84), C, 0, 0.07, seed, lod ? 0.9 : 0.8, -1e9, 0.8); sprays(g, thin(L, 0.96), C, lod ? 48 : 135, lod ? 1.0 : 0.58, seed + 3, { fingers: lod ? 1 : 3, lift: 0.8, wide: 0.6, root: 0.6, low: -0.3 });
}
export function bush(g, lod, seed) {
  const L = [[0, 0.66, 0, 0.92, 0.82, 0.88], [0.8, 0.42, 0.3, 0.64, 0.56, 0.6], [-0.74, 0.42, -0.24, 0.62, 0.54, 0.62], [0.1, 0.36, -0.72, 0.56, 0.46, 0.5]].map((c, i) => i ? [c[0] * rr(i, seed, 0.8, 1.15), c[1] * rr(i, seed + 1, 0.85, 1.2), c[2] * rr(i, seed + 2, 0.6, 1.4), c[3], c[4], c[5]] : c), C = [0, 0.1, 0];
  g.surf('leaf'); if (lod === 2) { body(g, [[0, 0.58, 0, 1.15, 0.84, 1.0], [0.6, 0.35, 0.1, 0.8, 0.55, 0.8]], C, 0, 0.10, seed, 0.98, -0.02); return; }
  if (!lod) { g.surf('bark').col(BARK2); for (let i = 0; i < 4; i++) { const a = i * 1.7 + seed; g.tube([[0, -0.05, 0], [Math.cos(a) * 0.5, 0.42, Math.sin(a) * 0.5]], [0.045, 0.02], 3); } g.surf('leaf'); }
  body(g, thin(L, lod ? 0.92 : 0.89), C, 0, 0.07, seed, lod ? 0.92 : 0.84, 0.0, 0.8); sprays(g, thin(L, 0.95), C, lod ? 20 : 56, lod ? 0.62 : 0.35, seed + 3, { fingers: lod ? 1 : 3, low: -0.15, lift: 0.38, wide: 0.54 });
}
// A clipped hedge, 4 m along x: flat top, bulging sides. Ends run into the next piece.
export function hedge(g, lod, seed = 5) {
  const nx = lod ? 2 : 6, prof = lod ? [[0.5, 0], [0.62, 0.7], [0.44, 1.32], [-0.44, 1.32], [-0.62, 0.7], [-0.5, 0]] : [[0.44, 0], [0.60, 0.35], [0.63, 0.8], [0.52, 1.2], [0.2, 1.38], [-0.2, 1.38], [-0.52, 1.2], [-0.63, 0.8], [-0.60, 0.35], [-0.44, 0]];
  const P = (i, k) => { const x = -2.06 + i / nx * 4.12, e = i % nx ? 1 : 0, j = lod ? 0 : (rnd((i % nx) * 31 + k, seed) - 0.5) * 0.16; return [x + e * j, prof[k][1] ? prof[k][1] + j : 0, prof[k][0] + Math.sign(prof[k][0]) * j * 0.8]; }, N = p => nrm([0, (p[1] - 0.5) * 1.1, p[2] * 1.5]);
  g.surf('leaf'); for (let i = 0; i < nx; i++) for (let k = 0; k + 1 < prof.length; k++) { const a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1); g.col(grey((lod ? 0.95 : 0.8) + 0.1 * rnd(i * 13 + k, seed)), 1); g.triN(a, b, c, N(a), N(b), N(c)); g.triN(a, c, d, N(a), N(c), N(d)); }
  for (const s of [0, 1]) for (let k = 1; k + 1 < prof.length; k++) { const a = P(s * nx, 0), b = P(s * nx, k), c = P(s * nx, k + 1), n = [s ? 1 : -1, 0.1, 0]; g.col(grey(0.8), 1); if (s) g.triN(a, c, b, n, n, n); else g.triN(a, b, c, n, n, n); }
  if (!lod) { const L = [-1.5, -0.5, 0.5, 1.5].map(x => [x, 0.72, 0, 0.62, 0.70, 0.64]); sprays(g, L, [0, 0.3, 0], 56, 0.27, seed, { fingers: 3, low: -0.35, lift: 0.36, wide: 0.54 }); g.surf('bark').col(BARK2); for (let i = 0; i < 4; i++) g.tube([[-1.6 + i, -0.05, 0.3], [-1.5 + i, 0.3, 0.46]], [0.04, 0.03], 3); }
}
export function deadtree(g, lod, seed) {
  g.surf('bark').col(W, 1); const n = lod === 0 ? 6 : 3, b = rr(3, seed, -0.3, 0.3);
  if (!lod) trunk(g, [[0, -0.1, 0], [0.02, 0.5, 0], [b * 0.6, 1.8, 0.1], [b, 3.3, 0]], [0.42, 0.29, 0.22, 0.13], 7, 5, seed, 0.3); else g.tube([[0, -0.1, 0], [b * 0.6, 1.8, 0.05], [b, 3.3, 0]], [0.36, 0.22, 0.12], lod === 1 ? 4 : 3);
  const go = (p, a, l, up, r, d, q) => { const e = [p[0] + Math.cos(a) * l * 0.75, p[1] + l * up, p[2] + Math.sin(a) * l * 0.75], m = [lerp(p[0], e[0], 0.5), lerp(p[1], e[1], 0.36), lerp(p[2], e[2], 0.5)]; if (lod === 2) g.tube([p, e], [r, r * 0.3], 3); else g.tube([p, m, e], [r, r * 0.72, r * 0.3], d ? 3 : n > 4 ? 5 : 3); if (d < (lod ? 0 : 2)) for (let i = 0; i < 2; i++) go(i ? m : e, a + (i ? -0.9 : 0.6) * (q % 2 ? 1 : -1), l * 0.5, up + 0.15 * (i ? 1 : -0.6), r * 0.42, d + 1, q + i + 1); };
  [[1.9, 0.3, 1.5, 0.75, 0.10], [2.6, 2.4, 1.9, 0.95, 0.12], [3.15, 4.3, 1.9, 1.0, 0.11], [3.25, 0.9, 1.6, 1.1, 0.09]].forEach(([y, a, l, up, r], i) => { if (lod === 2 && !i) return; go([b * y / 3.3, y, 0], a + seed, l, up, r, 0, i); });
}
export function stump(g, lod) {
  g.surf('bark').col(BARK); if (lod) g.cyl(0, 0, 0, 0.44, 0.35, 0.5, 6, false); else trunk(g, [[0, -0.1, 0], [0, 0.18, 0], [0.01, 0.5, 0]], [0.52, 0.39, 0.35], 9, 5, 3, 0.36);
  const n = lod ? 6 : 9; g.surf('wood').col('#d8b483').cyl(0, 0.495, 0, 0.35, 0.33, 0.012, n); if (!lod) { g.col('#c49a66').cyl(0, 0.505, 0, 0.23, 0.22, 0.006, 9); g.col('#dab98a').cyl(0, 0.508, 0, 0.12, 0.11, 0.006, 7); g.surf('leaf').col('#7f9a4c'); for (let i = 0; i < 5; i++) { const a = i * 1.1; g.tri(Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42, Math.cos(a + 0.1) * 0.40, 0.42, Math.sin(a + 0.1) * 0.40, Math.cos(a + 0.6) * 0.42, 0.10, Math.sin(a + 0.6) * 0.42); } }
}
// Saguaro: ribs all around, round heads, arms with an elbow, a few flowers.
export function cactus(g, lod, arms) {
  g.surf('plain'); const col = (x, z, y0, y1, r, n) => {
    const m = n * 2, rows = lod ? [[y0, 1], [y1, 0.94], [y1 + r * 0.8, 0.15]] : [[y0, 0.92], [lerp(y0, y1, 0.5), 1], [y1, 0.93], [y1 + r * 0.55, 0.66], [y1 + r * 0.86, 0.12]];
    for (let i = 0; i < m; i++) { const A = i / m * TAU, B = (i + 1) / m * TAU, ra = lod ? r : r * (i % 2 ? 0.80 : 1.06), rb = lod ? r : r * (i % 2 ? 1.06 : 0.80); g.col(grey(1), 1);
      for (let k = 0; k + 1 < rows.length; k++) { const P = (a, q, w) => [x + Math.cos(a) * q * w[1], w[0], z + Math.sin(a) * q * w[1]], u = k * 0.35, a = P(A, ra, rows[k]), b = P(B, rb, rows[k]), c = P(B, rb, rows[k + 1]), d = P(A, ra, rows[k + 1]), s = i % 2 ? -0.5 : 0.5, M = (A + B) / 2 + s * 0.8, nn = [Math.cos(M), u, Math.sin(M)]; g.triN(a, c, b, nn, nn, nn); g.triN(a, d, c, nn, nn, nn); } }
  };
  const n = lod === 0 ? 8 : lod === 1 ? 3 : 2; col(0, 0, -0.05, 3.35, 0.33, n);
  for (const [a, y, l, d] of arms) { const c = Math.cos(a), s = Math.sin(a), k = lod ? 3 : 7; g.col(grey(0.97), 1); if (lod === 2) g.bar(c * 0.2, y, s * 0.2, c * d, y + 0.12, s * d, 0.18, 3); else g.tube([[c * 0.2, y, s * 0.2], [c * d * 0.72, y + 0.02, s * d * 0.72], [c * d, y + 0.28, s * d]], [0.17, 0.19, 0.2], k); col(c * d, s * d, y + 0.2, y + l, 0.205, lod ? n : 6); }
  if (!lod) { g.surf('leaf'); const bloom = (x, y, z) => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.col('#f08aa0').tri(x, y, z, x + Math.cos(a + 0.9) * 0.13, y + 0.07, z + Math.sin(a + 0.9) * 0.13, x + Math.cos(a) * 0.13, y + 0.07, z + Math.sin(a) * 0.13); } g.col('#ffe08a').cyl(x, y + 0.02, z, 0.035, 0.03, 0.05, 4); }; bloom(0.05, 3.60, 0.04); bloom(-0.14, 3.53, -0.08); const [a, y, l, d] = arms[0]; bloom(Math.cos(a) * d, y + l + 0.16, Math.sin(a) * d); }
}

// ------------------------------------------------------------ small plants. Their normals look up: they take the light of the ground they stand on.
const UP = [0, 1, 0];
function blade(g, x, z, a, h, l, w, bend = 2, y = -0.05) {                       // a leaf of grass, bowing towards a; you see it from one side
  if (few) { if (nth++ % few) return; w *= 0.4 + 0.75 * few; bend = 1; }
  const c = Math.cos(a), s = Math.sin(a), px = -s * w, pz = c * w, n = nrm([c * 0.45, 1, s * 0.45]), B0 = [x - px, y, z - pz], B1 = [x + px, y, z + pz], T = [x + c * l, h, z + s * l];
  if (bend < 2) { g.triN(B0, T, B1, UP, n, UP); return; }
  const m = [x + c * l * 0.32, h * 0.64, z + s * l * 0.32], M0 = [m[0] - px * 0.72, m[1], m[2] - pz * 0.72], M1 = [m[0] + px * 0.72, m[1], m[2] + pz * 0.72]; g.triN(B0, M0, M1, UP, n, n); g.triN(B0, M1, B1, UP, n, UP); g.triN(M0, T, M1, n, n, n);
}
// Cover further away: one blade in two or three, broader, so the ground keeps its colour with fewer triangles.
let few = 0, nth = 0;
export const sparse = (f, k = 2) => g => { few = k; nth = 0; try { f(g); } finally { few = 0; } };
const ramp = (g, y, h) => g.shade(0, h, 0.94, 1.30);                              // at the root the colour of the ground itself, lighter towards the tip
export function grass(g, lod) {
  g.surf('grass'); ramp(g, 0, 0.55); const T = lod ? 4 : 6, B = lod ? 6 : 13;
  for (let c = 0; c < T; c++) { const ca = c * 2.4 + 0.3, cr = c ? 0.5 + 0.7 * rnd(c, 3) : 0, X = Math.cos(ca) * cr, Z = Math.sin(ca) * cr; for (let i = 0; i < B; i++) { const q = c * 20 + i, a = i * 2.4 + c; g.col(grey(0.92 + 0.2 * rnd(q, 8), 0.05 * rnd(q, 9)), 1); blade(g, X + Math.cos(a) * 0.10 * rnd(q, 1), Z + Math.sin(a) * 0.10 * rnd(q, 1), a, rr(q, 2, 0.26, 0.58), rr(q, 4, 0.08, 0.30), lod ? 0.07 : 0.042, lod ? 1 : 2); }
    if (!lod && c % 2) { g.col('#c9b46a'); for (let i = 0; i < 2; i++) { const a = i * 3 + c, x = X + Math.cos(a) * 0.05, z = Z + Math.sin(a) * 0.05, h = rr(c * 3 + i, 5, 0.55, 0.78); g.tri(x - 0.008, 0, z, x + 0.06, h, z, x + 0.008, 0, z); g.cyl(x + 0.06, h - 0.04, z, 0.018, 0.004, 0.15, 3, false); } } }
  g.shade();
}
export function flower(g, lod, cup) {
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + 0.4 + cup, r = 0.2 + 1.0 * Math.sqrt(i / 11), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.24 + 0.24 * rnd(i, 3), t = 0.35 * rnd(i, 5), tx = Math.cos(a * 2) * t * 0.1, tz = Math.sin(a * 2) * t * 0.1, X = x + tx, Z = z + tz;
    g.surf('grass').col('#7fa552').tri(x - 0.012, -0.05, z, X, h, Z, x + 0.012, -0.05, z); if (!lod) { g.tri(x, -0.05, z - 0.012, X, h, Z, x, -0.05, z + 0.012); blade(g, x, z, a + 1, 0.2, 0.16, 0.036, 1); blade(g, x, z, a + 4, 0.17, 0.15, 0.036, 1); }
    if (lod) { const R = cup ? 0.115 : 0.14, u = i * 0.7, y = h + (cup ? 0.07 : 0.015), P = q => [X + Math.cos(u + q) * R, y, Z + Math.sin(u + q) * R]; g.surf('leaf').col(grey(0.97), 1).quad(P(4.71), P(3.14), P(1.57), P(0)); if (cup) for (const q of [0, 2.09, 4.19]) g.tri(X, h - 0.05, Z, ...P(q), ...P(q + 2.09)); else g.surf('grass').col('#f3c23c').quad(...[4.71, 3.14, 1.57, 0].map(q => { const p = P(q); return [lerp(X, p[0], 0.36), y + 0.012, lerp(Z, p[2], 0.36)]; })); continue; }
    g.surf('leaf'); const P = cup ? 5 : 7, R = cup ? 0.10 : 0.125, up = cup ? 0.085 : 0.018, turn = i * 0.7;
    for (let k = 0; k < P; k++) { const u = turn + k / P * TAU, v = TAU / P * (cup ? 0.62 : 0.44), at = (q, l, y) => [X + Math.cos(q) * l, h + y, Z + Math.sin(q) * l], n = nrm([Math.cos(u) * (cup ? -0.4 : 0.3), 1, Math.sin(u) * (cup ? -0.4 : 0.3)]); g.col(grey(0.95 + 0.1 * (k % 2)), 1); g.triN([X, h, Z], at(u + v, R * 0.86, up), at(u - v, R * 0.86, up), n, n, n); if (!lod) g.triN(at(u + v, R * 0.86, up), at(u, R * 1.16, up * 1.15), at(u - v, R * 0.86, up), n, n, n); if (cup) { const m = [Math.cos(u), 0.3, Math.sin(u)]; g.col(grey(0.86), 1).triN([X, h - 0.01, Z], at(u - v, R * 0.88, up), at(u + v, R * 0.88, up), m, m, m); } }
    g.col(cup ? '#4a4038' : '#f3c23c').cyl(X, h, Z, 0.042, 0.026, cup ? 0.05 : 0.03, lod ? 3 : 5);
  }
}
export function fireweed(g, lod) {
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.4, r = 0.10 + 1.0 * Math.sqrt(i / 9), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.85 + 0.6 * rnd(i, 3), lx = Math.cos(a) * 0.08, lz = Math.sin(a) * 0.08, at = t => [x + lx * t, h * t, z + lz * t];
    g.surf('grass').col('#6b7a4a'); g.tri(x - 0.02, -0.05, z, ...at(0.95), x + 0.02, -0.05, z); if (lod) { g.surf('leaf').col(grey(0.92), 1).cyl(...at(0.42), 0.10, 0.012, h * 0.58, 3, false, i); if (i % 2) g.surf('grass').col('#5d8a4a').tri(x - 0.2, h * 0.34, z, x, h * 0.1, z, x + 0.2, h * 0.36, z + 0.05); continue; } g.tri(x, -0.05, z - 0.02, ...at(0.95), x, -0.05, z + 0.02);
    g.col('#5d8a4a'); for (let k = 0; k < 6; k++) { const t = 0.08 + k / 6 * 0.4, p = at(t), u = k * 2.4 + i, l = 0.26 * (1 - t * 0.5), c = Math.cos(u), s = Math.sin(u), w = 0.035; g.triN([p[0], p[1], p[2]], [p[0] + c * l * 0.5 - s * w, p[1] + 0.09, p[2] + s * l * 0.5 + c * w], [p[0] + c * l, p[1] + 0.05, p[2] + s * l], UP, UP, UP); g.triN([p[0], p[1], p[2]], [p[0] + c * l, p[1] + 0.05, p[2] + s * l], [p[0] + c * l * 0.5 + s * w, p[1] + 0.09, p[2] + s * l * 0.5 - c * w], UP, UP, UP); }
    g.surf('leaf').col(grey(0.8), 1).cyl(...at(0.46), 0.03, 0.075, h * 0.12, 4, false, i); g.cyl(...at(0.58), 0.075, 0.012, h * 0.42, 4, false, i);
    for (let k = 0; k < 11; k++) { const t = 0.47 + k / 11 * 0.5, p = at(t), u = k * 2.4 + i, q = 0.085 * (1 - (t - 0.46) / 0.62) + 0.015, c = Math.cos(u), s = Math.sin(u), w = q * 0.85, n = nrm([c, 0.5, s]), O = [p[0] + c * q * 1.9, p[1] + 0.02, p[2] + s * q * 1.9], L = [p[0] - s * w + c * q * 0.6, p[1] + 0.03, p[2] + c * w + s * q * 0.6], M = [p[0] + s * w + c * q * 0.6, p[1] + 0.03, p[2] - c * w + s * q * 0.6]; g.col(grey(0.96 + 0.22 * rnd(k, i)), 1); g.triN(L, O, M, n, n, n); g.triN(L, M, [p[0] + c * q * 0.7, p[1] + 0.12, p[2] + s * q * 0.7], n, n, n); }
    g.col(grey(0.8), 1).cyl(x + lx, h * 0.96, z + lz, 0.018, 0, h * 0.09, 3, false);
  }
}
export function fern(g, lod) {
  g.surf('leaf'); ramp(g, 0, 0.7); const F = lod ? 6 : 9;
  for (let i = 0; i < F; i++) {
    const a = i / F * TAU + 0.2 + 0.3 * rnd(i, 1), c = Math.cos(a), s = Math.sin(a), l = rr(i, 2, 0.72, 1.0), H = rr(i, 3, 0.46, 0.64), at = t => [c * l * t, H * Math.sin(Math.min(1, t * 1.12) * 2.45) + 0.02, s * l * t], wd = t => 0.17 * Math.sin(Math.min(1, 0.18 + t * 0.95) * Math.PI) + 0.012, n = nrm([c * 0.35, 1, s * 0.35]), K = lod ? 3 : 7;
    for (let k = 0; k < K; k++) { const p = at(k / K), q = at((k + (lod ? 1 : 0.72)) / K), w = wd((k + 0.6) / K), m = [lerp(p[0], q[0], 1.25), lerp(p[1], q[1], 1.1) - 0.03, lerp(p[2], q[2], 1.25)], A = [m[0] - s * w, m[1], m[2] + c * w], B = [m[0] + s * w, m[1], m[2] - c * w]; g.col(grey(0.92 + 0.14 * rnd(i, k)), 1); g.triN(p, A, q, n, n, n); g.triN(p, q, B, n, n, n); }
  }
  g.shade();
}
export function reed(g, lod) {
  for (let i = 0; i < (lod ? 8 : 15); i++) { const a = i * 2.4, r = 0.55 * Math.sqrt(rnd(i, 1)), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1.1 + 0.6 * rnd(i, 2); g.surf('grass').col(grey(0.88 + 0.2 * rnd(i, 3)), 1); blade(g, x, z, a, h, 0.12 + 0.3 * rnd(i, 4), 0.045, lod ? 1 : 2); blade(g, x, z, a + 2.6, h * 0.7, 0.3, 0.04, lod ? 1 : 2); if (i % 3 === 0) { g.col('#8d8f5a').tri(x - 0.012, 0, z, x + 0.04, h + 0.12, z, x + 0.012, 0, z); g.tri(x, 0, z - 0.012, x + 0.04, h + 0.12, z, x, 0, z + 0.012); g.surf('cloth').col('#7a4f34').cyl(x + 0.032, h * 0.84, z, 0.038, 0.036, 0.24, lod ? 3 : 6); } }
}

// ------------------------------------------------------------ cover: little patches on the ground beside the road, about 1.6 m across, by the hundred
export const cover = {
  // turf: many short soft blades that stand in little tufts; lush: one full tuft; tall: long grass where nobody mows
  turf: g => { g.surf('grass'); ramp(g, 0, 0.24); for (let c = 0; c < 9; c++) { const ca = c * 2.4, cr = 0.95 * Math.sqrt((c + 0.4) / 9), X = Math.cos(ca) * cr, Z = Math.sin(ca) * cr, H = rr(c, 9, 0.7, 1.25); for (let i = 0; i < 7; i++) { const q = c * 9 + i, a = i * 2.4 + c, r = 0.16 * Math.sqrt((i + 0.3) / 7); g.col(grey(0.97 + 0.08 * rnd(q, 2), 0.04 * rnd(q, 7)), 1); blade(g, X + Math.cos(a) * r, Z + Math.sin(a) * r, a + rnd(q, 3), rr(q, 4, 0.10, 0.20) * H, rr(q, 5, 0.05, 0.15), 0.024, 1); } } g.shade(); },
  lush: g => { g.surf('grass'); ramp(g, 0, 0.42); for (let i = 0; i < 46; i++) { const a = i * 2.4, t = (i + 0.5) / 46, r = 0.42 * Math.sqrt(t); g.col(grey(0.96 + 0.1 * rnd(i, 2), 0.05 * rnd(i, 7)), 1); blade(g, Math.cos(a) * r, Math.sin(a) * r, a + rnd(i, 3) * 0.8, lerp(0.44, 0.16, t) * rr(i, 4, 0.8, 1.15), 0.05 + 0.24 * t, 0.026, i % 3 ? 1 : 2); } g.shade(); },
  tall: g => { g.surf('grass'); ramp(g, 0, 0.62); for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 0.55 * Math.sqrt((i + 0.5) / 34); g.col(grey(0.95 + 0.12 * rnd(i, 2), 0.05 * rnd(i, 7)), 1); blade(g, Math.cos(a) * r, Math.sin(a) * r, a + rnd(i, 3), rr(i, 4, 0.30, 0.64), rr(i, 5, 0.08, 0.32), 0.026, i % 3 ? 1 : 2); } g.shade(); },
  dry: g => { g.surf('straw'); ramp(g, 0, 0.45); for (let i = 0; i < 28; i++) { const a = i * 2.4, r = 0.18 * Math.sqrt((i + 0.5) / 28); g.col(grey(0.9 + 0.22 * rnd(i, 2)), 1); blade(g, Math.cos(a) * r, Math.sin(a) * r, a, rr(i, 4, 0.2, 0.52), rr(i, 5, 0.12, 0.36), 0.024, i % 4 ? 1 : 2); } g.shade(); },
  clover: g => { g.surf('leaf'); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.66 * Math.sqrt((i + 0.5) / 16), x = Math.cos(a) * r, z = Math.sin(a) * r, y = rr(i, 2, 0.04, 0.10); if (i % 6 === 2) { g.col('#f7ecf0').cyl(x, y + 0.03, z, 0.04, 0.01, 0.045, 4, false); continue; } for (let k = 0; k < 3; k++) { const u = i + k * TAU / 3, l = 0.095, P = (q, m) => [x + Math.cos(q) * m, y + 0.012, z + Math.sin(q) * m]; g.col(grey(0.95 + 0.2 * rnd(i, k)), 1); g.triN([x, y, z], P(u + 0.55, l), P(u - 0.55, l), UP, UP, UP); } } },
  leaves: g => { g.surf('leaf'); for (let i = 0; i < 32; i++) { const a = i * 2.4, r = 1.0 * Math.sqrt((i + 0.5) / 32), x = Math.cos(a) * r, z = Math.sin(a) * r, u = rnd(i, 2) * TAU, l = rr(i, 3, 0.055, 0.10), c = Math.cos(u) * l, s = Math.sin(u) * l, y = 0.02 + 0.03 * rnd(i, 4), e = 0.035 * rnd(i, 5); g.col(mixc(lin('#ffd9a0'), lin('#ffffff'), rnd(i, 6)), 1); g.triN([x - c, y, z - s], [x + c, y + e * 0.4, z + s], [x + s * 0.62, y + e, z - c * 0.62], UP, UP, UP); g.triN([x - c, y, z - s], [x - s * 0.62, y + e, z + c * 0.62], [x + c, y + e * 0.4, z + s], UP, UP, UP); } },
  twigs: g => { g.surf('bark'); for (let i = 0; i < 4; i++) { const a = i * 2.4, r = 0.8 * Math.sqrt((i + 0.5) / 4), x = Math.cos(a) * r, z = Math.sin(a) * r, u = rnd(i, 2) * TAU, l = rr(i, 3, 0.14, 0.34), c = Math.cos(u), s = Math.sin(u); g.col(i % 2 ? '#8a6c52' : '#73583f').tube([[x - c * l, 0.015, z - s * l], [x + c * l, 0.045, z + s * l]], [0.015, 0.007], 3); g.tube([[x, 0.03, z], [x + s * l * 0.5 + c * l * 0.4, 0.05, z - c * l * 0.5 + s * l * 0.4]], [0.009, 0.004], 3); } g.surf('wood').col('#8f6748').cyl(0.42, 0, 0.3, 0.035, 0.05, 0.05, 4, false); g.cyl(0.42, 0.05, 0.3, 0.05, 0.01, 0.075, 4, false); },
  drift: g => { g.surf('snow').col('#f6fafd'); const n = 9, at = (i, k) => { const a = i / n * TAU, q = [0, 0.5, 1][k] * (1 + 0.18 * (rnd(i % n, 3) - 0.5)); return [Math.cos(a) * q * 1.15, [0.17, 0.115, -0.05][k], Math.sin(a) * q * 0.62 + (k ? 0 : 0.1)]; }, N = p => nrm([p[0] * 0.35, 1, p[2] * 0.6]); for (let i = 0; i < n; i++) { const o = at(0, 0), a = at(i, 1), b = at(i + 1, 1), c = at(i, 2), d = at(i + 1, 2); g.triN(o, b, a, N(o), N(b), N(a)); g.triN(a, b, d, N(a), N(b), N(d)); g.triN(a, d, c, N(a), N(d), N(c)); } },
};
