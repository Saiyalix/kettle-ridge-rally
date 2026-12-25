// Finer tools on top of geo.js, for what lives and stands beside the road: bodies, sleeves, cloth, fleece. All smooth-shaded.
// LV.d = how finely things are made right now: 2 best looking, 1 balanced, 0 smoothest. N(a, b, c) picks a number by it.
import { lin } from './geo.js';
import { hash2, TAU } from '../core/math.js';

export const LV = { d: 2, name: 'high' };
export const setLevel = q => { LV.name = q; LV.d = q === 'low' ? 0 : q === 'mid' ? 1 : 2; };
export const N = (a, b = a, c = b) => (LV.d > 1 ? a : LV.d ? b : c);
// Make something finer or plainer than the rest: at(1, () => person(g, look))
export function at(d, fn) { const was = LV.d; LV.d = Math.max(0, Math.min(was, d)); fn(); LV.d = was; }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;

// A skin over rows of points P[row][col]. wrap: the last column joins the first. flip: turn it inside out. back: also a second side, that
// many metres behind the first (cloth). tint(row, col) -> colour of that point (a fourth number = its tag); without it the colour of g.
const _a = { x: 0, y: 0, z: 0 }, _n = { x: 0, y: 0, z: 0 };
export function skin(g, P, { wrap = false, flip = false, back = 0, tint = null } = {}) {
  const R = P.length, C = P[0].length, W = wrap ? C : C - 1, S = new Float64Array(R * C * 3), f = flip ? -1 : 1;
  for (let i = 0; i + 1 < R; i++) for (let j = 0; j < W; j++) {      // the slope of every little face, added up in its corners
    const k = (j + 1) % C, a = P[i][j], b = P[i + 1][j], c = P[i + 1][k], d = P[i][k], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    const x = (uy * vz - uz * vy) * f, y = (uz * vx - ux * vz) * f, z = (ux * vy - uy * vx) * f; for (const q of [i * C + j, (i + 1) * C + j, (i + 1) * C + k, i * C + k]) { S[q * 3] += x; S[q * 3 + 1] += y; S[q * 3 + 2] += z; }
  }
  for (const i of [0, R - 1]) if (same(P[i][0], P[i][C >> 1])) { let x = 0, y = 0, z = 0; for (let j = 0; j < C; j++) { const q = (i * C + j) * 3; x += S[q]; y += S[q + 1]; z += S[q + 2]; } for (let j = 0; j < C; j++) { const q = (i * C + j) * 3; S[q] = x; S[q + 1] = y; S[q + 2] = z; } }
  // into the space of g: points by its matrix, normals by the matrix of cofactors
  const e = g.m.elements, [a0, a1, a2, , b0, b1, b2, , c0, c1, c2, , tx, ty, tz] = e, n0 = b1 * c2 - b2 * c1, n1 = b2 * c0 - b0 * c2, n2 = b0 * c1 - b1 * c0, n3 = c1 * a2 - c2 * a1, n4 = c2 * a0 - c0 * a2, n5 = c0 * a1 - c1 * a0, n6 = a1 * b2 - a2 * b1, n7 = a2 * b0 - a0 * b2, n8 = a0 * b1 - a1 * b0;
  const rgb = g.rgb, tag = g.tag, col = tint ? P.map((r, i) => r.map((_, j) => tint(i, j) || rgb)) : null;
  const vert = (i, j, side, o) => {
    const p = P[i][j], q = (i * C + j) * 3; let x = S[q], y = S[q + 1], z = S[q + 2], l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const X = p[0] - x * o, Y = p[1] - y * o, Z = p[2] - z * o;
    _a.x = a0 * X + b0 * Y + c0 * Z + tx; _a.y = a1 * X + b1 * Y + c1 * Z + ty; _a.z = a2 * X + b2 * Y + c2 * Z + tz; const nx = (n0 * x + n3 * y + n6 * z) * side, ny = (n1 * x + n4 * y + n7 * z) * side, nz = (n2 * x + n5 * y + n8 * z) * side; l = Math.hypot(nx, ny, nz) || 1; _n.x = nx / l; _n.y = ny / l; _n.z = nz / l;
    if (col) { const c = g.rgb = col[i][j]; if (c.length > 3) g.tag = c[3]; } g._vert(_a, _n);
  };
  for (let i = 0; i + 1 < R; i++) { const lo = same(P[i][0], P[i][1]) && same(P[i][0], P[i][C >> 1]), hi = same(P[i + 1][0], P[i + 1][1]) && same(P[i + 1][0], P[i + 1][C >> 1]); if (lo && hi) continue;
    for (let j = 0; j < W; j++) { const k = (j + 1) % C, T = []; if (!hi) T.push([i, j, i + 1, j, i + 1, k]); if (!lo) T.push(hi ? [i, j, i + 1, j, i, k] : [i, j, i + 1, k, i, k]);
      for (const [p, q, r, s, t, u] of T) { if (flip) { vert(p, q, 1, 0); vert(t, u, 1, 0); vert(r, s, 1, 0); } else { vert(p, q, 1, 0); vert(r, s, 1, 0); vert(t, u, 1, 0); }
        if (back) { if (flip) { vert(p, q, -1, back); vert(r, s, -1, back); vert(t, u, -1, back); } else { vert(p, q, -1, back); vert(t, u, -1, back); vert(r, s, -1, back); } } } } }
  g.rgb = rgb; g.tag = tag; return g;
}
const pw = (v, p) => (p === 1 ? v : Math.sign(v) * Math.pow(Math.abs(v), p));
// A body standing up: rings [y, half width, half depth, x, z, p] from low to high (p < 1 = squarer). open: no closed ends.
// mod(angle, row) = how much further out that point lies (folds, curls); angle 0 = +x, a quarter turn = +z.
export function loft(g, rings, n, { mod = null, open = false, tint = null, from = 0, to = TAU } = {}) {
  const wrap = to - from > TAU - 1e-3, C = wrap ? n : n + 1, P = rings.map(([y, rx, rz, x = 0, z = 0, p = 1], i) => Array.from({ length: C }, (_, j) => { const a = from + (to - from) * j / n, k = mod ? mod(a, i) : 1; return [x + pw(Math.cos(a), p) * rx * k, y, z + pw(Math.sin(a), p) * rz * k]; }));
  if (!open) { const e = (r, i) => { const [y, , , x = 0, z = 0] = rings[i]; return P[r].map(() => [x, y, z]); }; P.unshift(e(0, 0)); P.push(e(P.length - 1, rings.length - 1)); }
  return skin(g, P, { wrap, tint: tint ? (i, j) => { const q = open ? i : Math.min(rings.length - 1, Math.max(0, i - 1)); return tint(from + (to - from) * j / n, q, P[i][j]); } : null });
}
// A body lying along z: rings [z, half width, half height, x, y, p] from back to front. Angle 0 = +x, a quarter turn = up.
export function loftZ(g, rings, n, { mod = null, open = false, tint = null } = {}) {
  const P = rings.map(([z, rx, ry, x = 0, y = 0, p = 1], i) => Array.from({ length: n }, (_, j) => { const a = TAU * j / n, k = mod ? mod(a, i) : 1; return [x + pw(Math.cos(a), p) * rx * k, y + pw(Math.sin(a), p) * ry * k, z]; }));
  if (!open) { const e = i => { const [z, , , x = 0, y = 0] = rings[i]; return P[0].map(() => [x, y, z]); }; P.unshift(e(0)); P.push(e(rings.length - 1)); }
  return skin(g, P, { wrap: true, flip: true, tint: tint ? (i, j) => tint(TAU * j / n, Math.min(rings.length - 1, Math.max(0, i - 1)), P[i][j]) : null });
}
// Smooth ball. n around, m from bottom to top.
export function ball(g, x, y, z, rx, ry = rx, rz = rx, n = N(10, 8, 6), m = N(6, 5, 4), mod = null, tint = null) {
  const P = []; for (let i = 0; i <= m; i++) { const t = Math.PI * (i / m - 0.5), c = Math.cos(t), s = Math.sin(t); P.push(Array.from({ length: n }, (_, j) => { const a = TAU * j / n, k = mod ? mod(a, i / m) : 1; return i === 0 || i === m ? [x, y + ry * s, z] : [x + Math.cos(a) * c * rx * k, y + s * ry * k, z + Math.sin(a) * c * rz * k]; })); }
  return skin(g, P, { wrap: true, tint });
}
// Cloth, paper, leaves: fn(u, v) -> [x, y, z], u and v 0..1. th > 0 = two sides. Seen from the side where u goes right and v goes up, it faces you.
export function sheet(g, fn, nu, nv, th = 0.004, tint = null) {
  return skin(g, Array.from({ length: nv + 1 }, (_, i) => Array.from({ length: nu + 1 }, (_, j) => fn(j / nu, i / nv))), { back: th, flip: true, tint: tint && ((i, j) => tint(j / nu, i / nv)) });
}
// Round rod or sleeve through points, with closed ends. r = radius, or one per point.
export function pipe(g, pts, r, n = N(7, 6, 5), caps = true, mod = null) {
  const R = i => (Array.isArray(r) ? r[i] : r), P = []; let up = null;
  pts.forEach((p, i) => {
    const T = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); if (!up) up = Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const side = unit(cross(T, up)); up = unit(cross(side, T));
    P.push(Array.from({ length: n }, (_, j) => { const a = TAU * j / n, c = Math.cos(a), s = Math.sin(a), k = R(i) * (mod ? mod(a, i) : 1); return [0, 1, 2].map(q => p[q] + (side[q] * c + up[q] * s) * k); }));
  });
  if (caps) { P.unshift(P[0].map(() => pts[0])); P.push(P[0].map(() => pts[pts.length - 1])); }
  return skin(g, P, { wrap: true, flip: true });
}
// Points on a curve between a and b that sags (or rises) by h in the middle.
export const sag = (a, b, h, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * h, a[2] + (b[2] - a[2]) * t]; });
export const ring = (r, n, y = 0, a0 = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + TAU * i / n; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
export const rnd = (i, k = 0) => hash2(i * 17 + 3, k * 31 + 7, 5);
export const shadeOf = (hex, k) => { const c = typeof hex === 'object' ? hex : lin(hex); return [c[0] * k, c[1] * k, c[2] * k]; };
// A wheel standing on its axle along x. Tyre with a rounded shoulder, rim, hub, bolts.
export function wheel(g, x, y, z, r, w, hub = '#e9dfc8', { n = N(18, 14, 10), rim = 0.58, dish = 0.35, bolts = 5, blocks = 0 } = {}) {
  g.in(x, y, z, 0, () => {
    const h = w / 2, q = Math.min(r * 0.14, h * 0.7); g.surf('rubber').col('#2b2c31'); g.lathe(0, 0, 0, [[r * rim, -h * 0.86], [r - q, -h], [r, -h + q], [r, h - q], [r - q, h], [r * rim, h * 0.86]], n, 0.9);
    if (blocks) for (let i = 0; i < blocks; i++) { const a = i / blocks * TAU, s = i % 2 ? 1 : -1; g.in(Math.cos(a) * (r + 0.012), s * h * 0.5, Math.sin(a) * (r + 0.012), -a, () => g.box(0, -h * 0.5, 0, 0.055, h * 1.02, 0.07, 0.8), 1, s * 0.55); }
    g.surf('paint').col(hub); for (const s of LV.d ? [1, -1] : [1]) g.in(0, 0, 0, 0, () => {
      g.lathe(0, 0, 0, [[0, h * dish], [r * 0.2, h * dish], [r * 0.24, h * (dish - 0.1)], [r * rim * 0.82, h * dish * 0.6], [r * rim * 0.92, h * 0.88], [r * rim, h * 0.93], [r * (rim + 0.03), h * 0.86]].slice().reverse().map(p => [p[0], p[1]]), n, 0.5);
      if (bolts && LV.d) { g.surf('metal').col('#c9ccd1'); for (let i = 0; i < bolts; i++) { const a = i / bolts * TAU; g.cyl(Math.cos(a) * r * 0.14, h * dish, Math.sin(a) * r * 0.14, 0.014, 0.012, 0.018, 5); } g.surf('paint').col(hub); }
    }, 1, s > 0 ? 0 : Math.PI);
  }, 1, 0, -Math.PI / 2 * Math.sign(x || 1));
}
