// A tiny shape kit: every model in the world is made of these few flat-coloured shapes, merged into one geometry.
// The fourth colour value ("tag") tells the material what a face is:
//   0 plain   1 takes the instance tint (leaves, wool, coats)   -1 window, glows at night   -2 lamp or fire, always glows
//   2 / 3 leg that swings (left / right phase)   4 head that nods   5 tinted leg/arm swinging with 2   6 same with 3
import * as THREE from 'three';
import { hash2, lerp } from '../core/math.js';
import { surfId } from './surf.js';

const _c = new THREE.Color();
const cache = new Map();
// '#rrggbb' or 0xrrggbb -> linear [r,g,b]
export function lin(hex) {
  let v = cache.get(hex);
  if (!v) { _c.set(hex); v = [_c.r, _c.g, _c.b]; cache.set(hex, v); }
  return v;
}
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

const ICO = {};
function ico(detail) {
  if (ICO[detail]) return ICO[detail];
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position.array;
  return (ICO[detail] = Float32Array.from(p));
}

export class Geo {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.s = []; this.layer = 0; this.ao = 1; this.dir = 0;
    this.m = new THREE.Matrix4(); this.stack = [];
    this.rgb = [1, 1, 1]; this.tag = 0; this.grade = null; this.smooth = null;
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this._e = new THREE.Vector3(); this._f = new THREE.Vector3();
  }
  col(hex, tag = 0) { this.rgb = typeof hex === 'object' ? hex : lin(hex); this.tag = tag; return this; }
  // What the next shapes are made of (surf.js): g.surf('bark'). Stays until the next surf().
  surf(name) { this.layer = surfId(name); this.way = null; return this; }
  // Which way the grain (planks, wood, bark, straw, brushed metal) of the next shapes runs: 'x' | 'y' | 'z' of the shape, or null = along its longest side.
  grain(way = null) { this.way = way; return this; }
  // Longest side (or `way`) of a shape w x h x d -> 0, 1/4, 1/2 = up, along x, along z of the finished model. Travels in the fraction of the layer number.
  _run(w, h, d) {
    const k = this.way ? 'xyz'.indexOf(this.way) : h >= w && h >= d ? 1 : w >= d ? 0 : 2, e = this.m.elements, x = Math.abs(e[k * 4]), y = Math.abs(e[k * 4 + 1]), z = Math.abs(e[k * 4 + 2]); this.dir = y >= x && y >= z ? 0 : x >= z ? 0.25 : 0.5;
  }
  // Baked light: colour multiplied from lo (at height y0) to hi (at y1).
  shade(y0, y1, lo, hi) { this.grade = y1 === undefined ? null : [y0, y1, lo, hi]; return this; }
  in(x, y, z, ry, fn, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.m.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry || 0, rz, 'YXZ'));
    const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, sc));
    fn(this); this.m = this.stack.pop(); return this;
  }
  _vert(v, n) {
    this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z);
    let k = 1; const g = this.grade;
    if (g) { const t = Math.min(1, Math.max(0, (v.y - g[0]) / (g[1] - g[0]))); k = lerp(g[2], g[3], t); }
    this.c.push(this.rgb[0] * k, this.rgb[1] * k, this.rgb[2] * k, this.tag); this.s.push(this.layer + this.dir, this.ao);
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, smoothFrom) {
    const [a, b, c] = this._v;
    a.set(ax, ay, az).applyMatrix4(this.m); b.set(bx, by, bz).applyMatrix4(this.m); c.set(cx, cy, cz).applyMatrix4(this.m);
    this._e.subVectors(b, a); this._f.subVectors(c, a); const n = this._e.cross(this._f);
    if (n.lengthSq() < 1e-14) return this;
    n.normalize();
    if (smoothFrom) {                       // softly rounded: lean the normal towards "away from the centre"
      const o = this._v[3].set(smoothFrom[0], smoothFrom[1], smoothFrom[2]).applyMatrix4(this.m), k = smoothFrom[3];
      for (const v of [a, b, c]) { this._f.subVectors(v, o).normalize().multiplyScalar(k).addScaledVector(n, 1 - k).normalize(); this._vert(v, this._f); }
    } else { this._vert(a, n); this._vert(b, n); this._vert(c, n); }
    return this;
  }
  quad(a, b, c, d) { this.tri(...a, ...b, ...c); this.tri(...a, ...c, ...d); return this; }
  // Box standing on (x, y, z); tx/tz = size of the top relative to the bottom.
  box(x, y, z, w, h, d, tx = 1, tz = tx) {
    const a = w / 2, b = d / 2, e = a * tx, f = b * tz, t = y + h; this._run(w, h, d);
    const A = [x - a, y, z - b], B = [x + a, y, z - b], C = [x + a, y, z + b], D = [x - a, y, z + b];
    const E = [x - e, t, z - f], F = [x + e, t, z - f], G = [x + e, t, z + f], H = [x - e, t, z + f];
    this.quad(D, C, G, H); this.quad(B, A, E, F); this.quad(C, B, F, G); this.quad(A, D, H, E); this.quad(H, G, F, E); this.quad(A, B, C, D);
    this.dir = 0; return this;
  }
  // Round post / cone along y, r0 at the bottom, r1 on top.
  cyl(x, y, z, r0, r1, h, n = 6, caps = true, turn = 0) {
    const t = y + h; this._run(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const u = (i / n) * Math.PI * 2 + turn, v = ((i + 1) / n) * Math.PI * 2 + turn;
      const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
      const a = [x + cu * r0, y, z + su * r0], b = [x + cv * r0, y, z + sv * r0], c = [x + cv * r1, t, z + sv * r1], d = [x + cu * r1, t, z + su * r1];
      if (r1 > 1e-4) this.tri(...a, ...d, ...c);
      if (r0 > 1e-4) this.tri(...a, ...c, ...b);
      if (caps && r1 > 1e-4) this.tri(x, t, z, ...c, ...d);
      if (caps && r0 > 1e-4) this.tri(x, y, z, ...a, ...b);
    }
    this.dir = 0; return this;
  }
  // Triangle with its own normal per corner (each [x, y, z]), for shapes that must look round.
  triN(a, b, c, na, nb, nc) {
    const P = [a, b, c], N = [na, nb, nc], nm = this._nm || (this._nm = new THREE.Matrix3()); nm.getNormalMatrix(this.m);
    const A = new THREE.Vector3(...a), e = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...c).sub(A)); if (e.lengthSq() < 1e-14) return this;
    for (let i = 0; i < 3; i++) this._vert(this._e.set(...P[i]).applyMatrix4(this.m), this._f.set(...N[i]).applyMatrix3(nm).normalize());
    return this;
  }
  // Round shape turned around y from a profile [[radius, y], ...] going up. Bends sharper than `crease` (radians) stay a hard edge.
  lathe(x, y, z, prof, n = 12, crease = 0.7) {
    const seg = []; for (let i = 0; i + 1 < prof.length; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; seg.push([dy / l, -dr / l]); }
    const mix = (i, j) => { const a = seg[i], b = seg[j]; if (!b || a[0] * b[0] + a[1] * b[1] < Math.cos(crease)) return a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    for (let i = 0; i < seg.length; i++) {
      const lo = mix(i, i - 1), hi = mix(i, i + 1), [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      for (let k = 0; k < n; k++) {
        const u = k / n * Math.PI * 2, v = (k + 1) / n * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
        const P = (r, h, c, s) => [x + c * r, y + h, z + s * r], N = (q, c, s) => [c * q[0], q[1], s * q[0]];
        this.triN(P(r0, y0, cu, su), P(r1, y1, cu, su), P(r1, y1, cv, sv), N(lo, cu, su), N(hi, cu, su), N(hi, cv, sv));
        this.triN(P(r0, y0, cu, su), P(r1, y1, cv, sv), P(r0, y0, cv, sv), N(lo, cu, su), N(hi, cv, sv), N(lo, cv, sv));
      }
    }
    return this;
  }
  // Box with soft edges that catch the light (r = size of the bevel). Stands on (x, y, z) like box(). 44 triangles.
  rbox(x, y, z, w, h, d, r = 0.03) {
    const H = [w / 2, h / 2, d / 2], c = [x, y + h / 2, z]; r = Math.min(r, H[0] * 0.95, H[1] * 0.95, H[2] * 0.95); this._run(w, h, d);
    // corner (sx, sy, sz) as it lies on the face of axis a
    const V = (s, a) => s.map((q, i) => c[i] + q * (i === a ? H[i] : H[i] - r)), ax = (a, q) => [0, 1, 2].map(i => (i === a ? q : 0));
    const put = (a, b, e, na, nb, ne) => { const u = b.map((q, i) => q - a[i]), v = e.map((q, i) => q - a[i]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], o = a.map((q, i) => q - c[i]);
      if (f[0] * o[0] + f[1] * o[1] + f[2] * o[2] >= 0) this.triN(a, b, e, na, nb, ne); else this.triN(a, e, b, na, ne, nb); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {                                        // faces
      const b = (a + 1) % 3, e = (a + 2) % 3, q = (i, j) => { const v = [0, 0, 0]; v[a] = s; v[b] = i; v[e] = j; return V(v, a); }, n = ax(a, s);
      put(q(-1, -1), q(1, -1), q(1, 1), n, n, n); put(q(-1, -1), q(1, 1), q(-1, 1), n, n, n);
    }
    for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) {   // edges
      const q = (k, f) => { const v = [0, 0, 0]; v[a] = s; v[b] = t; v[e] = k; return V(v, f); }, na = ax(a, s), nb = ax(b, t);
      put(q(-1, a), q(1, a), q(1, b), na, na, nb); put(q(-1, a), q(1, b), q(-1, b), na, nb, nb); } }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const v = [i, j, k]; put(V(v, 0), V(v, 1), V(v, 2), ax(0, i), ax(1, j), ax(2, k)); }
    this.dir = 0; return this;
  }
  // Round hose through points [[x, y, z], ...]; r = radius or a list with one radius per point.
  tube(pts, r = 0.05, n = 6) {
    const V = pts.map(p => new THREE.Vector3(...p)), R = i => (Array.isArray(r) ? r[i] : r), ring = [], T = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3();
    V.forEach((p, i) => {
      T.subVectors(V[Math.min(i + 1, V.length - 1)], V[Math.max(i - 1, 0)]).normalize();
      if (!i) up.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); side.crossVectors(T, up).normalize(); up.crossVectors(side, T).normalize();
      ring.push(Array.from({ length: n + 1 }, (_, k) => { const a = k / n * Math.PI * 2, nn = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); return [p.clone().addScaledVector(nn, R(i)).toArray(), nn.toArray()]; }));
    });
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < n; k++) { const [a, b, c, d] = [ring[i][k], ring[i][k + 1], ring[i + 1][k + 1], ring[i + 1][k]]; this.triN(a[0], c[0], b[0], a[1], c[1], b[1]); this.triN(a[0], d[0], c[0], a[1], d[1], c[1]); }
    return this;
  }
  // Stick between two points.
  bar(ax, ay, az, bx, by, bz, r = 0.05, n = 4, r1 = r) {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), d = b.clone().sub(a), l = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1)));
    this.cyl(0, 0, 0, r, r1, l, n, true, Math.PI / n); this.m = this.stack.pop(); return this;
  }
  // Lumpy ball. round 0 = facets, 1 = smooth.
  blob(x, y, z, rx, ry, rz, detail = 1, jitter = 0.1, seed = 1, round = 0) {
    const p = ico(detail), j = (X, Y, Z) => 1 + (hash2(Math.round(X * 97) + Math.round(Y * 53) * 131, Math.round(Z * 71), seed) - 0.5) * 2 * jitter;
    for (let i = 0; i < p.length; i += 9) {
      const k0 = j(p[i], p[i + 1], p[i + 2]), k1 = j(p[i + 3], p[i + 4], p[i + 5]), k2 = j(p[i + 6], p[i + 7], p[i + 8]);
      this.tri(x + p[i] * rx * k0, y + p[i + 1] * ry * k0, z + p[i + 2] * rz * k0, x + p[i + 3] * rx * k1, y + p[i + 4] * ry * k1, z + p[i + 5] * rz * k1,
        x + p[i + 6] * rx * k2, y + p[i + 7] * ry * k2, z + p[i + 8] * rz * k2, round ? [x, y, z, round] : null);
    }
    return this;
  }
  // Gable roof, ridge along x. o = overhang, th = thickness.
  roof(x, y, z, w, h, d, o = 0.3, th = 0.14) {
    const a = w / 2 + o, b = d / 2, s = h / b, e = b + o, yl = y - o * s;
    for (const k of [1, -1]) {
      const P = (X, Y, Z) => [x + X * k, Y, z + Z * k];
      this.quad(P(-a, yl, e), P(a, yl, e), P(a, y + h, 0), P(-a, y + h, 0));
      this.quad(P(-a, yl - th, e), P(-a, y + h - th, 0), P(a, y + h - th, 0), P(a, yl - th, e));
      this.quad(P(-a, yl - th, e), P(a, yl - th, e), P(a, yl, e), P(-a, yl, e));
      this.quad(P(a, yl - th, e), P(a, y + h - th, 0), P(a, y + h, 0), P(a, yl, e));
      this.quad(P(-a, yl - th, e), P(-a, yl, e), P(-a, y + h, 0), P(-a, y + h - th, 0));
    }
    return this;
  }
  // Wall triangle under a gable roof (both ends).
  gable(x, y, z, w, h, d) {
    const a = w / 2, b = d / 2;
    this.tri(x + a, y, z + b, x + a, y, z - b, x + a, y + h, z); this.tri(x - a, y, z - b, x - a, y, z + b, x - a, y + h, z); return this;
  }
  get tris() { return this.p.length / 9; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 4));
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(this.s), 2));      // surface layer, baked shade 0..1
    g.computeBoundingSphere();
    return g;
  }
}
// Baked shade: how much of the sky each corner sees past the rest of the model and the ground under it. The model is thrown into a coarse grid
// of small boxes; from every corner seven looks go out through that grid. A few milliseconds even for a house.
const LOOKS = (() => { const a = [[0, 0, 1, 1.3]]; for (let i = 0; i < 6; i++) { const u = i / 6 * Math.PI * 2, s = i % 2 ? 0.80 : 0.93; a.push([Math.cos(u) * s, Math.sin(u) * s, Math.sqrt(1 - s * s), i % 2 ? 0.75 : 0.45]); } const t = a.reduce((q, l) => q + l[3], 0); for (const l of a) l[3] /= t; return a; })();
const NX = 26, GRID = new Float32Array(NX * NX * NX), HALF = new Float32Array(13 * 13 * 13), KNOWN = new Int32Array(4096), SEEN = new Float32Array(4096);
export function bakeShade(p, n, s, stand = true) {
  const nv = p.length / 3; if (nv < 36) return; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const cell = Math.max((Math.max(x1 - x0, y1 - y0, z1 - z0)) / 22, 0.012), k = 1 / cell, ox = x0 - cell * 2, oy = y0 - cell * 2, oz = z0 - cell * 2, foot = Math.min(0.5, (y1 - y0) * 0.3) + 0.02; stand = stand && y0 > -1.2 && y0 < 0.35; GRID.fill(0); HALF.fill(0);
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i], ay = p[i + 1], az = p[i + 2], ux = p[i + 3] - ax, uy = p[i + 4] - ay, uz = p[i + 5] - az, vx = p[i + 6] - ax, vy = p[i + 7] - ay, vz = p[i + 8] - az, cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, area = Math.sqrt(cx * cx + cy * cy + cz * cz) * 0.5 * k * k;
    const m = Math.max(1, Math.min(24, Math.ceil(Math.sqrt(area * 2)))), w = area / (m * m);
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) { let u = (a + 0.5) / m, v = (b + 0.5) / m; if (u + v > 1) { u = 1 - u; v = 1 - v; } const X = (ax + ux * u + vx * v - ox) * k | 0, Y = (ay + uy * u + vy * v - oy) * k | 0, Z = (az + uz * u + vz * v - oz) * k | 0; GRID[(Z * NX + Y) * NX + X] += w; HALF[((Z >> 1) * 13 + (Y >> 1)) * 13 + (X >> 1)] += w * 0.25; }
  }
  KNOWN.fill(-1);                                              // corners that several triangles share are worked out once
  for (let i = 0; i < nv; i++) {
    const a = i * 3, nx = n[a], ny = n[a + 1], nz = n[a + 2], key = (Math.imul(p[a] * 4096 | 0, 73856093) ^ Math.imul(p[a + 1] * 4096 | 0, 19349663) ^ Math.imul(p[a + 2] * 4096 | 0, 83492791) ^ Math.imul(nx * 512 + ny * 7919 + nz * 104729 | 0, 2654435)) >>> 9 & 4095, was = KNOWN[key];
    if (was >= 0 && p[was] === p[a] && p[was + 1] === p[a + 1] && p[was + 2] === p[a + 2] && n[was] === nx && n[was + 1] === ny && n[was + 2] === nz) { s[i * 2 + 1] *= SEEN[key]; continue; }
    const px = (p[a] - ox) * k + nx * 0.9, py = (p[a + 1] - oy) * k + ny * 0.9, pz = (p[a + 2] - oz) * k + nz * 0.9;
    let tx, ty, tz; if (Math.abs(ny) < 0.9) { const l = 1 / Math.hypot(nx, nz); tx = nz * l; ty = 0; tz = -nx * l; } else { tx = 1; ty = 0; tz = 0; const d = nx; tx -= nx * d; ty -= ny * d; tz -= nz * d; const l = 1 / Math.hypot(tx, ty, tz); tx *= l; ty *= l; tz *= l; }
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let see = 0;
    for (const L of LOOKS) {
      const dx = tx * L[0] + bx * L[1] + nx * L[2], dy = ty * L[0] + by * L[1] + ny * L[2], dz = tz * L[0] + bz * L[1] + nz * L[2]; let t = 1;
      for (let q = 0; q < 5; q++) {
        const r = q < 2 ? 0.7 + q * 1.1 : 3.4 + (q - 2) * 2.6, X = px + dx * r, Y = py + dy * r, Z = pz + dz * r; if (X < 0 || Y < 0 || Z < 0 || X >= NX || Y >= NX || Z >= NX) break;
        const o = q < 2 ? GRID[((Z | 0) * NX + (Y | 0)) * NX + (X | 0)] : HALF[((Z >> 1) * 13 + (Y >> 1)) * 13 + (X >> 1)] * 1.2; t *= 1 - Math.min(o, 1) * (q < 2 ? 0.75 : 0.62 - (q - 2) * 0.13); if (t < 0.06) break;
      }
      see += t * L[3];
    }
    if (stand) { const h = (p[a + 1] - y0) / foot; if (h < 1) see *= 1 - 0.42 * (1 - h) * (1 - h) * (1 - Math.max(ny, 0) * 0.6); }
    KNOWN[key] = a; s[i * 2 + 1] *= SEEN[key] = Math.max(0.12, Math.min(1, see * 1.08));
  }
}
export const make = (fn, shade = true) => { const g = new Geo(); fn(g); if (shade) bakeShade(g.p, g.n, g.s); return g.build(); };
