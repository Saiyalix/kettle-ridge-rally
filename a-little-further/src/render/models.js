// Shapes of the scenery: trees, bushes, rocks, fences, houses. Each kind has a near shape and a plain far shape.
// 1 unit = 1 metre, standing on y = 0, front = +z. Leaves use tag 1 so each region (and each tree) can have its own colour.
import { Geo, lin, make } from './geo.js';
import { hash2, TAU } from '../core/math.js';

const W = '#ffffff', BARK = '#7a5a42', BARK2 = '#5f4838', WOOD = '#a57d55', WOOD2 = '#8a6646';

// One storey of a fir: a skirt with a zigzag hem.
function skirt(g, y, r, h, n, turn, dip = 0.16, under = false) {
  const N = n * 2, top = y + h;
  const P = i => { const a = turn + (i / N) * TAU, k = i % 2 ? 0.68 : 1; return [Math.cos(a) * r * k, y + (i % 2 ? dip * h : 0), Math.sin(a) * r * k]; };
  for (let i = 0; i < N; i++) { const a = P(i), b = P(i + 1); g.tri(...a, 0, top, 0, ...b); if (under) g.tri(0, y + h * 0.32, 0, ...a, ...b); }
}
function fir(g, H, R, tiers, n, snow) {
  g.col(BARK2).cyl(0, 0, 0, R * 0.13, R * 0.08, H * 0.24, 5, false);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, y = H * (0.13 + 0.70 * t), r = R * (1 - t * 0.80), h = H * (0.30 - 0.06 * t);
    g.shade(H * 0.1, H, 0.74, 1.22).col(W, 1); skirt(g, y, r, h, n, i * 1.1, 0.16, i === 0 && n > 4);
    if (snow) { g.shade().col('#f4f9fd'); g.in(0, h * 0.30, 0, 0, () => skirt(g, y, r * 0.80, h * 0.72, n, i * 1.1 + 0.25, 0.3)); }
  }
  g.shade();
}
function pineTall(g, H, R, near) {            // a scots-pine kind of tree: bare trunk, flat clouds of needles
  g.col('#9a6246').cyl(0, 0, 0, 0.26, 0.14, H * 0.8, near ? 6 : 4, false); g.shade(H * 0.5, H, 0.75, 1.15).col(W, 1);
  g.blob(0, H * 0.88, 0, R, R * 0.42, R, near ? 1 : 0, 0.14, 3); g.blob(R * 0.55, H * 0.7, 0.3, R * 0.62, R * 0.3, R * 0.6, near ? 1 : 0, 0.14, 5); if (near) g.blob(-R * 0.6, H * 0.76, -0.4, R * 0.55, R * 0.28, R * 0.5, 1, 0.14, 7); g.shade();
}
function broad(g, near, { h = 8, r = 2.7, trunk = 0.34, bark = BARK, lift = 0.6, seed = 1, flat = 0.82 }) {
  const cy = h - r * flat;
  g.col(bark).cyl(0, 0, 0, trunk, trunk * 0.62, cy, near ? 6 : near === null ? 3 : 4, false);
  if (near) { g.bar(0, cy * 0.55, 0, r * 0.5, cy, r * 0.2, trunk * 0.4, 4, trunk * 0.2); g.bar(0, cy * 0.62, 0, -r * 0.5, cy * 1.02, -r * 0.15, trunk * 0.36, 4, trunk * 0.2); }
  g.shade(cy - r * flat * 0.9, h, 0.66, 1.16).col(W, 1);
  if (near) {
    g.blob(0, cy + r * 0.12, 0, r * 0.86, r * flat * 0.88, r * 0.84, 1, 0.10, seed);
    g.blob(r * 0.62, cy - r * 0.16, r * 0.22, r * 0.55, r * 0.48, r * 0.55, 1, 0.12, seed + 1);
    g.blob(-r * 0.60, cy - r * 0.10, r * 0.10, r * 0.58, r * 0.50, r * 0.56, 1, 0.12, seed + 2);
    g.blob(r * 0.02, cy - r * 0.18, -r * 0.62, r * 0.56, r * 0.48, r * 0.52, 0, 0.10, seed + 3);
  } else { g.blob(0, cy, 0, r, r * flat, r * 0.96, near === null ? 0 : 1, near === null ? 0.05 : 0.13, seed); }
  g.shade();
}
function windowAt(g, x, y, z, w, h, frame = '#fbf5e6') {   // on a +z wall
  g.col(frame).box(x, y - 0.07, z, w + 0.16, h + 0.14, 0.05); g.col('#8fb4c4', -1).box(x, y, z + 0.03, w, h, 0.04);
  g.col(frame).box(x, y, z + 0.055, 0.05, h, 0.03); g.box(x, y + h * 0.5 - 0.025, z + 0.055, w, 0.05, 0.03);
}
export { windowAt };
export function cottage(g, { w = 8, d = 6, h = 2.7, rh = 2.3, wall = '#f4ead6', roof = W, roofTag = 1, chimney = true, back = true, door = '#4d7a78', beams = false } = {}) {
  g.shade(0, h + rh, 0.9, 1.04).col(wall).box(0, 0, 0, w, h, d); g.col(wall).gable(0, h, 0, w, rh, d);
  g.col('#b8ab98').box(0, 0, 0, w + 0.07, 0.35, d + 0.07); g.shade();
  g.col(roof, roofTag).roof(0, h, 0, w, rh, d, 0.42, 0.18);
  if (chimney) { g.col('#b0705a').box(w * 0.28, h + rh * 0.35, -d * 0.12, 0.7, rh * 0.95, 0.7); g.col('#8d5a49').box(w * 0.28, h + rh * 1.3, -d * 0.12, 0.84, 0.14, 0.84); }
  const face = (z) => { g.col('#fbf5e6').box(0, 0, z, 1.2, 2.15, 0.06); g.col(door).box(0, 0, z + 0.03, 0.95, 2.02, 0.06); windowAt(g, -w * 0.30, 0.95, z, 1.15, 1.05); windowAt(g, w * 0.30, 0.95, z, 1.15, 1.05); };
  g.in(0, 0, d / 2, 0, () => face(0)); if (back) g.in(0, 0, -d / 2, Math.PI, () => face(0));
  g.in(w / 2, 0, 0, Math.PI / 2, () => { windowAt(g, 0, 1, 0, 1.1, 1.05); windowAt(g, 0, h + 0.35, 0, 0.8, 0.8); });
  g.in(-w / 2, 0, 0, -Math.PI / 2, () => { windowAt(g, 0, h + 0.35, 0, 0.8, 0.8); windowAt(g, 0, 1, 0, 1.1, 1.05); });
  if (beams) { g.col('#6b4a38'); for (const x of [-w / 2, -w / 6, w / 6, w / 2]) g.box(x, 0.3, d / 2 + 0.02, 0.16, h - 0.3, 0.06); g.box(0, h - 0.18, d / 2 + 0.02, w, 0.16, 0.06); }
}
// Washing on a line beside the house.
function washing(g) {
  g.col('#7a5a45'); for (const x of [5.4, 10.2]) g.box(x, 0, -1.2, 0.12, 2.0, 0.12); g.col('#efe7d4').box(7.8, 1.9, -1.2, 4.8, 0.025, 0.025);
  [['#e8705a', 0.6, 0.75], ['#fbf4e2', 0.95, 1.05], ['#4f9db5', 0.5, 0.7], ['#fbf4e2', 0.55, 0.6], ['#f0c04e', 0.9, 0.95]].forEach(([c, w, h], i) => g.col(c).box(5.95 + i * 0.92, 1.9 - h, -1.2 + (i % 2) * 0.03, w * 0.92, h, 0.03, 1, 1.4));
}
function rockShape(g, r, seed, det) { g.shade(0, r * 1.2, 0.78, 1.12).col(W, 1).blob(0, r * 0.32, 0, r, r * 0.8, r * 0.86, det, 0.17, seed); g.shade(); }

// kind: { near(g), far(g) | null (only drawn close by), mat, small: true = only near the camera, cast: shadows }
export const KINDS = {
  oak: { near: g => broad(g, true, { h: 8.6, r: 3.3, trunk: 0.42, seed: 3 }), far: g => broad(g, false, { h: 8.6, r: 3.5, trunk: 0.42, seed: 3 }), mat: 'plant' },
  birch: { near: g => { broad(g, true, { h: 9, r: 2.0, trunk: 0.19, bark: '#ece7dc', seed: 9, flat: 1.45 }); g.col('#5b5550'); for (let i = 0; i < 4; i++) g.box(0.08 * (i % 2 ? 1 : -1), 0.7 + i * 0.75, 0.12, 0.2, 0.1, 0.16); },
    far: g => broad(g, false, { h: 9, r: 2.05, trunk: 0.2, bark: '#ece7dc', seed: 9, flat: 1.45 }), mat: 'plant' },
  maple: { near: g => broad(g, true, { h: 7.8, r: 3.0, trunk: 0.32, bark: BARK2, seed: 21, flat: 0.92 }), far: g => broad(g, false, { h: 7.8, r: 3.15, trunk: 0.32, bark: BARK2, seed: 21, flat: 0.92 }), mat: 'plant' },
  pine: { near: g => fir(g, 13, 2.7, 6, 6), far: g => fir(g, 13, 2.6, 3, 3), mat: 'plant' },
  pineSnow: { near: g => fir(g, 12.5, 2.8, 5, 6, true), far: g => { fir(g, 12.5, 2.7, 3, 3, true); }, mat: 'plant' },
  scots: { near: g => pineTall(g, 10, 2.7, true), far: g => pineTall(g, 10, 2.7, false), mat: 'plant' },
  bush: { near: g => { g.shade(0, 1.6, 0.66, 1.14).col(W, 1).blob(0, 0.62, 0, 1.0, 0.85, 0.95, 1, 0.13, 4).blob(0.85, 0.42, 0.25, 0.62, 0.55, 0.6, 1, 0.13, 5).blob(-0.75, 0.38, -0.2, 0.6, 0.5, 0.62, 0, 0.1, 6); g.shade(); },
    far: g => { g.shade(0, 1.6, 0.7, 1.12).col(W, 1).blob(0, 0.55, 0, 1.35, 0.9, 1.0, 0, 0.1, 4); g.shade(); }, mat: 'plant' },
  hedge: { near: g => { g.shade(0, 1.6, 0.66, 1.12).col(W, 1); for (let i = 0; i < 3; i++) g.blob(-1.45 + i * 1.45, 0.62, (i % 2) * 0.14 - 0.07, 1.05, 0.86, 0.68, 1, 0.09, 30 + i); g.shade(); },
    far: g => { g.shade(0, 1.5, 0.7, 1.08).col(W, 1).box(0, 0, 0, 4.4, 1.35, 1.2, 0.95, 0.72); g.shade(); }, mat: 'plant' },
  fern: { near: g => { g.shade(0, 0.8, 0.7, 1.15).col(W, 1); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2, c = Math.cos(a), s = Math.sin(a), l = 0.75 + 0.2 * (i % 2);
      const A = [c * l * 0.55, 0.62, s * l * 0.55], B = [c * l, 0.32, s * l], q = 0.15; g.tri(0, 0, 0, A[0] - s * q, A[1], A[2] + c * q, A[0] + s * q, A[1], A[2] - c * q); g.tri(A[0] - s * q, A[1], A[2] + c * q, B[0], B[1], B[2], A[0] + s * q, A[1], A[2] - c * q); } g.shade(); }, mat: 'grass', small: true },
  // these three are little patches, about 2.5 m across
  grass: { near: g => { g.shade(0, 0.6, 0.90, 1.14).col(W, 1); for (let c = 0; c < 5; c++) { const ca = c * 2.4 + 0.3, cr = c ? 0.55 + 0.7 * ((c * 37 % 10) / 10) : 0, X = Math.cos(ca) * cr, Z = Math.sin(ca) * cr; for (let i = 0; i < 5; i++) { const a = i * 1.257 + c, x = X + Math.cos(a) * 0.09, z = Z + Math.sin(a) * 0.09, h = 0.30 + 0.24 * (((i + c) * 53 % 10) / 10), l = 0.17, b = a + 1.4, w = 0.05; g.tri(x - Math.cos(b) * w, -0.08, z - Math.sin(b) * w, x + Math.cos(a) * l, h, z + Math.sin(a) * l, x + Math.cos(b) * w, -0.08, z + Math.sin(b) * w); g.tri(x + Math.cos(b) * w, -0.08, z + Math.sin(b) * w, x + Math.cos(a) * l, h, z + Math.sin(a) * l, x - Math.cos(b) * w, -0.08, z - Math.sin(b) * w); } } g.shade(); }, mat: 'grass', small: true },
  flower: { near: g => { for (let i = 0; i < 11; i++) { const a = i * 2.4 + 0.4, r = 0.2 + 1.0 * Math.sqrt(i / 11), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.24 + 0.24 * ((i * 53 % 10) / 10);
      g.col('#7fa552', 0).tri(x - 0.03, -0.05, z, x, h, z, x + 0.03, -0.05, z); g.col(W, 1).cyl(x, h - 0.05, z, 0.025, 0.088, 0.075, 5, false, i); g.cyl(x, h + 0.025, z, 0.088, 0.03, 0.055, 5, true, i); } }, mat: 'grass', small: true },
  fireweed: { near: g => { for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.4, r = 0.10 + 1.0 * Math.sqrt(i / 9), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.85 + 0.6 * ((i * 53 % 10) / 10), lx = Math.cos(a) * 0.12, lz = Math.sin(a) * 0.12, y = h * 0.46;
      g.col('#5d8a4a', 0); g.tri(x - 0.05, -0.05, z, x + lx * 0.5, h * 0.55, z + lz * 0.5, x + 0.05, -0.05, z); g.tri(x, h * 0.10, z - 0.03, x + 0.26, h * 0.36, z, x, h * 0.24, z + 0.03); g.tri(x, h * 0.14, z + 0.03, x - 0.26, h * 0.42, z, x, h * 0.28, z - 0.03);
      g.shade(h * 0.4, h, 1.04, 0.84).col(W, 1); g.cyl(x + lx * 0.5, y, z + lz * 0.5, 0.05, 0.145, h * 0.10, 5, false, i); g.cyl(x + lx * 0.5, y + h * 0.10, z + lz * 0.5, 0.145, 0.012, h * 0.46, 5, false, i); g.shade(); } }, mat: 'grass', small: true },
  reed: { near: g => { for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.4 * ((i * 37 % 10) / 10), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1.2 + 0.5 * ((i * 53 % 10) / 10); g.col(W, 1).tri(x - 0.05, 0, z, x + 0.1, h, z, x + 0.05, 0, z); g.col('#8a5f3e').cyl(x + 0.08, h * 0.8, z, 0.05, 0.05, 0.25, 4); } }, mat: 'grass', small: true },
  rock: { near: g => rockShape(g, 0.9, 6, 1), far: g => rockShape(g, 0.9, 6, 0), mat: 'solid' },
  boulder: { near: g => { rockShape(g, 1.9, 12, 1); g.in(1.7, 0, 0.9, 1, () => rockShape(g, 0.7, 3, 0)); }, far: g => rockShape(g, 2, 12, 0), mat: 'solid' },
  mesa: { near: g => mesa(g, 11), far: g => mesa(g, 7), mat: 'solid', big: true },
  arch: { near: g => { for (const s of [-1, 1]) g.shade(0, 12, 0.85, 1.1).col(W, 1).blob(s * 6, 4, 0, 2.6, 6, 2.4, 1, 0.12, 8 + s); g.blob(0, 9.6, 0, 7.4, 2.2, 2.2, 1, 0.1, 4); g.shade(); }, far: null, mat: 'solid', big: true },
  cactus: { near: g => { g.shade(0, 4, 0.8, 1.12).col(W, 1).cyl(0, 0, 0, 0.34, 0.3, 3.4, 7).cyl(0, 3.4, 0, 0.3, 0.1, 0.25, 7); for (const [s, y, l] of [[1, 1.4, 1.3], [-1, 1.9, 0.9]]) { g.bar(s * 0.2, y, 0, s * 0.95, y + 0.12, 0, 0.2, 6); g.cyl(s * 0.95, y - 0.02, 0, 0.21, 0.19, l, 6).cyl(s * 0.95, y + l - 0.02, 0, 0.19, 0.06, 0.16, 6); } g.shade(); g.col('#f08aa0').blob(0, 3.72, 0, 0.14, 0.1, 0.14, 0, 0, 1); },
    far: g => { g.col(W, 1).cyl(0, 0, 0, 0.36, 0.26, 3.6, 4); for (const s of [1, -1]) { g.bar(s * 0.2, 1.7, 0, s * 0.95, 1.8, 0, 0.2, 3); g.cyl(s * 0.95, 1.7, 0, 0.2, 0.16, 1.1, 4); } }, mat: 'solid' },
  deadtree: { near: g => { g.col(W, 1).cyl(0, 0, 0, 0.28, 0.17, 3.2, 6); g.bar(0, 2.6, 0, 1.2, 4.6, 0.3, 0.13, 4, 0.04); g.bar(0, 3.1, 0, -0.8, 5, -0.3, 0.14, 4, 0.04); g.bar(0, 1.9, 0, -1.2, 3.1, 0.5, 0.1, 4, 0.03); g.bar(0.7, 3.8, 0.2, 0.5, 4.9, 0.7, 0.06, 3, 0.02); g.bar(-0.45, 4.1, -0.2, -1.2, 4.7, -0.5, 0.06, 3, 0.02); },
    far: g => { g.col(W, 1).cyl(0, 0, 0, 0.28, 0.14, 3.4, 4, false); g.bar(0, 2.6, 0, 1.2, 4.6, 0.3, 0.13, 3, 0.04); g.bar(0, 3.1, 0, -0.8, 5, -0.3, 0.14, 3, 0.04); }, mat: 'solid' },
  stump: { near: g => { g.col(BARK).cyl(0, 0, 0, 0.42, 0.34, 0.5, 7, false); g.col('#d8b483').cyl(0, 0.49, 0, 0.34, 0.33, 0.02, 7); }, far: null, mat: 'solid', small: true },
  pole: { near: g => { g.col('#7d6a58').cyl(0, 0, 0, 0.14, 0.1, 7.6, 5); g.box(0, 6.9, 0, 1.9, 0.12, 0.12); g.box(0, 6.3, 0, 1.5, 0.12, 0.12); g.col('#e9efe9'); for (const x of [-0.85, -0.4, 0.4, 0.85]) g.cyl(x, 7.02, 0, 0.05, 0.06, 0.16, 4); }, far: g => { g.col('#7d6a58').cyl(0, 0, 0, 0.14, 0.1, 7.6, 3); g.box(0, 6.8, 0, 1.9, 0.14, 0.14); }, mat: 'solid' },
  snowpole: { near: g => { for (let i = 0; i < 5; i++) g.col(i % 2 ? '#f4efe6' : '#e2583e').cyl(0, i * 0.5, 0, 0.06, 0.06, 0.5, 5, i === 4); }, far: g => { g.col('#e2583e').cyl(0, 0, 0, 0.07, 0.07, 2.5, 3, false); }, mat: 'solid' },
  fence: { near: g => { g.col(WOOD); for (const x of [-2, 0, 2]) g.box(x, 0, 0, 0.14, 1.15, 0.14, 0.8); g.col('#b58c62').box(0, 0.42, 0.07, 4.1, 0.13, 0.06); g.box(0, 0.82, 0.07, 4.1, 0.13, 0.06); }, far: g => { g.col('#b58c62').box(0, 0.42, 0, 4.1, 0.13, 0.08); g.box(0, 0.82, 0, 4.1, 0.13, 0.08); g.box(0, 0, 0, 0.16, 1.1, 0.12); }, mat: 'solid' },
  wall: { near: g => { for (let i = 0; i < 6; i++) { g.col(['#b3a898', '#a2988a', '#beb4a4'][i % 3]); g.box(-1.75 + i * 0.7, 0, 0, 0.7, 0.62, 0.55, 0.94); g.col(['#a2988a', '#beb4a4', '#aca090'][i % 3]); g.box(-1.6 + i * 0.66, 0.6, 0, 0.62, 0.22 + 0.06 * (i % 2), 0.48, 0.86); } }, far: g => { g.shade(0, 0.9, 0.85, 1.05).col('#b0a595').box(0, 0, 0, 4.2, 0.82, 0.55, 1, 0.8); g.shade(); }, mat: 'solid' },
  hay: { near: g => { g.in(0, 0.72, 0, 0, () => g.in(0, 0, 0, 0, () => { g.col('#e2bd62').cyl(0, -0.62, 0, 0.74, 0.74, 1.24, 12, false); g.col('#f0d58a').cyl(0, 0.60, 0, 0.74, 0.7, 0.03, 12); g.cyl(0, -0.63, 0, 0.7, 0.74, 0.02, 12); g.col('#cfa650').cyl(0, 0.62, 0, 0.36, 0.34, 0.03, 8); g.cyl(0, -0.65, 0, 0.34, 0.36, 0.02, 8); }, 1, 0, Math.PI / 2)); }, far: g => { g.in(0, 0.72, 0, 0, () => g.col('#e2bd62').cyl(0, -0.62, 0, 0.74, 0.74, 1.24, 7), 1, 0, Math.PI / 2); }, mat: 'solid' },
  house: { near: g => { cottage(g, {}); washing(g); }, far: g => { g.col('#f1e7d3').box(0, 0, 0, 8, 2.7, 6).gable(0, 2.7, 0, 8, 2.3, 6); g.col(W, 1).roof(0, 2.7, 0, 8, 2.3, 6, 0.42, 0.18); g.col('#b0705a').box(2.2, 3.5, -0.7, 0.7, 2.2, 0.7); g.col('#8fb4c4', -1); for (const z of [3.02, -3.02]) for (const x of [-2.4, 2.4]) g.box(x, 0.95, z, 1.1, 1, 0.04); }, mat: 'solid', big: true },
  barn: { near: g => barn(g, true), far: g => barn(g, false), mat: 'solid', big: true },
  hut: { near: g => { g.col('#8d7a62'); for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x, 0, z, 0.2, 0.5, 0.2); for (let i = 0; i < 6; i++) { g.col(i % 2 ? '#fdf8ec' : W, i % 2 ? 0 : 1); g.box(-1.0 + i * 0.4, 0.45, 0, 0.4, 2.0, 2.4); } g.col('#fdf8ec').gable(0, 2.45, 0, 2.4, 0, 0.01); g.in(0, 0, 0, Math.PI / 2, () => { g.col('#fdf8ec').gable(0, 2.45, 0, 2.4, 0.95, 2.4); g.col('#8a99a3').roof(0, 2.45, 0, 2.4, 0.95, 2.4, 0.22, 0.1); }); g.col('#fdf8ec').box(0, 0.45, 1.2, 0.95, 1.8, 0.05); g.col('#6f8a96').box(0, 0.5, 1.23, 0.78, 1.65, 0.05); g.col('#a08a6c').box(0, 0.2, 1.55, 1.3, 0.12, 0.7); },
    far: g => { g.col(W, 1).box(0, 0, 0, 2.4, 2.45, 2.4); g.in(0, 0, 0, Math.PI / 2, () => { g.col('#fdf8ec').gable(0, 2.45, 0, 2.4, 0.95, 2.4); g.col('#8a99a3').roof(0, 2.45, 0, 2.4, 0.95, 2.4, 0.22, 0.1); }); }, mat: 'solid' },
  lighthouse: { near: g => lighthouse(g, 10), far: g => lighthouse(g, 7), mat: 'solid', big: true, far2: true },
  windmill: { near: g => windmill(g, 8), far: g => windmill(g, 6), mat: 'solid', big: true },
  church: { near: g => { g.in(0, 0, -3, Math.PI / 2, () => cottage(g, { w: 11, d: 6.4, h: 4, rh: 3.2, chimney: false, back: false })); g.col('#efe5d2').box(0, 0, 4.4, 3.6, 9.5, 3.6); g.col(W, 1).cyl(0, 9.5, 4.4, 2.85, 0.02, 5.2, 4, true, Math.PI / 4); windowAt(g, 0, 6.6, 6.2, 1, 1.6); }, far: g => { g.col('#efe5d2').box(0, 0, -3, 6.4, 4, 11); g.in(0, 0, -3, Math.PI / 2, () => { g.gable(0, 4, 0, 11, 3.2, 6.4); g.col(W, 1).roof(0, 4, 0, 11, 3.2, 6.4, 0.3, 0.2); }); g.col('#efe5d2').box(0, 0, 4.4, 3.6, 9.5, 3.6); g.col(W, 1).cyl(0, 9.5, 4.4, 2.85, 0.02, 5.2, 4, true, Math.PI / 4); }, mat: 'solid', big: true },
  // Two signs in one shape, so they share a draw call: standing up an arrow board pointing to +x, turned over (pitch PI) the diamond before a bend.
  arrow: { near: g => bendSign(g), far: null, mat: 'solid', plain: true },
  post: { near: g => { g.col('#f4efe6').box(0, 0, 0, 0.12, 0.9, 0.12, 0.9); g.col('#d9583f').box(0, 0.62, 0, 0.13, 0.13, 0.13); }, far: null, mat: 'solid', small: true },
  boat: { near: g => boat(g), far: g => boat(g), mat: 'solid' },
};
function boat(g) { g.col(W, 1); const L = 2.6, w = 0.95; for (const s of [1, -1]) { const a = [0, 0, -L], b = [s * w, 0.75, -L * 0.8], c = [s * w, 0.85, L * 0.3], d = [0, 1.05, L], e = [0, 0, L * 0.6]; const q = (p, r, t) => s > 0 ? g.tri(...p, ...r, ...t) : g.tri(...p, ...t, ...r); q(a, b, c); q(a, c, e); q(e, c, d); } g.col('#c39a6c'); g.tri(-0.95, 0.72, -2.08, 0.95, 0.8, 0.78, 0.95, 0.72, -2.08); g.tri(-0.95, 0.72, -2.08, -0.95, 0.8, 0.78, 0.95, 0.8, 0.78); g.tri(-0.95, 0.8, 0.78, 0, 0.98, 2.5, 0.95, 0.8, 0.78); g.col('#f5efe0').box(0, 0.72, -1.95, 1.7, 0.1, 0.35); }
function mesa(g, n) {
  const bands = [['#d9a07a', 0, 0.16, 1.32, 1.12], ['#ffffff', 0.16, 0.5, 1.06, 0.98], ['#f2c9a6', 0.5, 0.58, 1.0, 0.99], ['#ffffff', 0.58, 0.92, 0.97, 0.90], ['#e9b48e', 0.92, 1, 0.93, 0.90]];
  const H = 48, R = 21, wob = (i, k) => 1 + 0.17 * (hash2(i % n, 3, 5) - 0.5) * 2 + 0.05 * (hash2(i % n, k, 9) - 0.5);
  const P = (i, y, r, k) => { const a = (i / n) * TAU, q = R * r * wob(i, k); return [Math.cos(a) * q * 1.25, y * H, Math.sin(a) * q]; };
  for (const [c, y0, y1, r0, r1] of bands) { g.col(lin(c), 1); for (let i = 0; i < n; i++) g.quad(P(i + 1, y0, r0, 1), P(i, y0, r0, 1), P(i, y1, r1, 1), P(i + 1, y1, r1, 1)); }
  g.col(lin('#f4cfa6'), 1); for (let i = 0; i < n; i++) g.tri(0, H, 0, ...P(i + 1, 1, 0.9, 1), ...P(i, 1, 0.9, 1));
}
function barn(g, near) {
  g.shade(0, 7, 0.9, 1.05).col('#a94434').box(0, 0, 0, 11, 3.6, 7.5).gable(0, 3.6, 0, 11, 3.1, 7.5); g.shade();
  g.col('#6e6a6c').roof(0, 3.6, 0, 11, 3.1, 7.5, 0.4, 0.2);
  for (const s of [1, -1]) g.in(s * 5.5, 0, 0, s * Math.PI / 2, () => { g.col('#f2e9d8').box(0, 0, 0, 3.3, 3.2, 0.08); g.col('#8f3829').box(0, 0, 0.03, 3.0, 3.0, 0.08); if (near) { g.col('#f2e9d8').bar(-1.45, 0.1, 0.1, 1.45, 2.9, 0.1, 0.09); g.bar(1.45, 0.1, 0.1, -1.45, 2.9, 0.1, 0.09); g.box(0, 4.3, 0.02, 1.1, 1.1, 0.06); g.col('#3d3430', -1).box(0, 4.42, 0.05, 0.85, 0.85, 0.06); } });
  if (near) for (const x of [-3.2, 0, 3.2]) { windowAt(g, x, 1.4, 3.75, 1, 0.8); }
}
function lighthouse(g, n) {
  const H = 17; g.col('#cbbfa9').cyl(0, 0, 0, 3.8, 3.5, 0.9, n);
  for (let i = 0; i < 5; i++) { const a = i / 5, b = (i + 1) / 5, r = t => 2.5 - 0.95 * t; g.col(i % 2 ? '#fbf6ea' : '#df5542').cyl(0, 0.9 + a * H, 0, r(a), r(b), H / 5, n, false); }
  g.col('#4a5560').cyl(0, H + 0.9, 0, 2.15, 2.15, 0.25, n); g.col('#ffe9a8', -2).cyl(0, H + 1.15, 0, 1.0, 1.0, 1.7, n, false); g.col('#4a5560'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.bar(Math.cos(a) * 1.08, H + 1.15, Math.sin(a) * 1.08, Math.cos(a) * 1.08, H + 2.85, Math.sin(a) * 1.08, 0.05, 3); }
  g.col('#df5542').cyl(0, H + 2.85, 0, 1.5, 0.1, 1.3, n); g.col('#6f8a96').box(0, 0.9, 2.42, 0.95, 1.9, 0.2); g.col('#8fb4c4', -1).box(0, 6.6, 2.12, 0.6, 0.9, 0.2); g.box(0, 11.2, 1.88, 0.55, 0.8, 0.2);
  g.in(5, 0, -1, 0.3, () => cottage(g, { w: 5.2, d: 4.2, h: 2.4, rh: 1.7, roof: '#c65744', roofTag: 0, chimney: false }));
}
function bendSign(g) {
  const Y = '#ffcc33', K = '#2b2a33', P = '#8a8580';
  // an arrow of two bars on both faces, pointing to +x; c = middle height, s = size
  const arrow = (c, s, x0, z) => { for (const f of [1, -1]) for (const u of [1, -1]) { const w = s * 0.62, a = [x0 - s * 0.5, c + u * s, f * z], b = [x0 - s * 0.5 + w, c + u * s, f * z], d = [x0 + s * 0.5 + w, c, f * z], e = [x0 + s * 0.5, c, f * z]; if (u * f > 0) g.quad(a, e, d, b); else g.quad(b, d, e, a); } };
  g.col(P); for (const x of [-0.5, 0.5]) g.box(x, 0, 0, 0.09, 0.65, 0.07);
  g.col(K).box(0, 0.6, 0, 1.5, 1.2, 0.07); g.col(Y).box(0, 0.66, 0, 1.38, 1.08, 0.1); g.col(K); arrow(1.2, 0.44, -0.13, 0.056);
  // the diamond, upside down in the ground
  g.in(0, 0, 0, 0, () => {
    g.col(P).box(0, 0, 0, 0.1, 1.7, 0.08); const D = (r, z, col) => { g.col(col); for (const f of [1, -1]) { const A = [0, 2.1 + r, f * z], B = [f * r, 2.1, f * z], C = [0, 2.1 - r, f * z], E = [-f * r, 2.1, f * z]; g.quad(A, E, C, B); } };
    D(0.95, 0.045, K); D(0.85, 0.055, Y); g.col(K); arrow(2.1, 0.42, -0.13, 0.065);
  }, 1, Math.PI);
}
function windmill(g, n) {
  g.shade(0, 10, 0.86, 1.05).col('#f2e8d4').cyl(0, 0, 0, 3.1, 2.1, 9, n, false); g.shade(); g.col('#8c5b46').cyl(0, 9, 0, 2.5, 0.2, 2.3, n); g.col('#b8ab98').cyl(0, 0, 0, 3.35, 3.3, 0.6, n);
  g.col('#7a5a42').box(0, 0, 2.95, 1.1, 2.1, 0.3); g.col('#8fb4c4', -1).box(0, 4.2, 2.55, 0.8, 0.9, 0.2); g.col('#6f5747').bar(0, 9.4, 1.6, 0, 9.5, 3.1, 0.16, 5);
}
export const sails = g => { for (let i = 0; i < 4; i++) g.in(0, 0, 0, 0, () => { g.col('#8a6646').box(0, 0, 0, 0.16, 6.6, 0.12); g.col('#fbf3e0', 0).quad([0.1, 1.2, 0.05], [1.35, 1.2, 0.05], [1.35, 6.5, 0.05], [0.1, 6.5, 0.05]); g.col('#8a6646'); for (let k = 0; k < 5; k++) g.box(0.7, 1.2 + k * 1.3, 0.08, 1.35, 0.06, 0.05); }, 1, 0, i * Math.PI / 2); };
// These are drawn along x above, but the world lays them along their own forward direction (+z).
for (const k of ['hedge', 'fence', 'wall']) for (const lod of ['near', 'far']) { const f = KINDS[k][lod]; KINDS[k][lod] = g => g.in(0, 0, 0, Math.PI / 2, () => f(g)); }
// Third, very plain shape for the distance; the middle one is `far` above.
KINDS.oak.dot = g => broad(g, null, { h: 8.6, r: 3.6, trunk: 0.42, seed: 3 }); KINDS.birch.dot = g => broad(g, null, { h: 9, r: 2.1, trunk: 0.2, bark: '#ece7dc', seed: 9, flat: 1.45 }); KINDS.maple.dot = g => broad(g, null, { h: 7.8, r: 3.25, trunk: 0.32, bark: BARK2, seed: 21, flat: 0.92 });
KINDS.pine.dot = g => plainFir(g, 13, 2.35, false); KINDS.pineSnow.dot = g => plainFir(g, 12.5, 2.45, true);
function plainFir(g, H, R, snow) { g.col(BARK2).cyl(0, 0, 0, 0.3, 0.3, H * 0.16, 3, false); for (const [y, r, t] of [[0.13, 1, 0.66], [0.44, 0.66, 1]]) { g.shade(H * 0.1, H, 0.74, 1.2).col(W, 1).cyl(0, H * y, 0, R * r, 0, H * (t - y), 5, false, y * 9); if (snow) g.shade().col('#f4f9fd').cyl(0, H * lerp3(y, t, 0.42), 0, R * r * 0.62, 0, H * (t - y) * 0.6, 5, false, y * 9 + 0.6); } g.shade(); }
function lerp3(a, b, t) { return a + (b - a) * t; }
export const geometryOf = fn => make(fn);
