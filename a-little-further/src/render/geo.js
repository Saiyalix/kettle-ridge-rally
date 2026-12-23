// A tiny shape kit: every model in the world is made of these few flat-coloured shapes, merged into one geometry.
// The fourth colour value ("tag") tells the material what a face is:
//   0 plain   1 takes the instance tint (leaves, wool, coats)   -1 window, glows at night   -2 lamp or fire, always glows
//   2 / 3 leg that swings (left / right phase)   4 head that nods   5 tinted leg/arm swinging with 2   6 same with 3
import * as THREE from 'three';
import { hash2, lerp } from '../core/math.js';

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
    this.p = []; this.n = []; this.c = [];
    this.m = new THREE.Matrix4(); this.stack = [];
    this.rgb = [1, 1, 1]; this.tag = 0; this.grade = null; this.smooth = null;
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this._e = new THREE.Vector3(); this._f = new THREE.Vector3();
  }
  col(hex, tag = 0) { this.rgb = typeof hex === 'object' ? hex : lin(hex); this.tag = tag; return this; }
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
    this.c.push(this.rgb[0] * k, this.rgb[1] * k, this.rgb[2] * k, this.tag);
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
    const a = w / 2, b = d / 2, e = a * tx, f = b * tz, t = y + h;
    const A = [x - a, y, z - b], B = [x + a, y, z - b], C = [x + a, y, z + b], D = [x - a, y, z + b];
    const E = [x - e, t, z - f], F = [x + e, t, z - f], G = [x + e, t, z + f], H = [x - e, t, z + f];
    this.quad(D, C, G, H); this.quad(B, A, E, F); this.quad(C, B, F, G); this.quad(A, D, H, E); this.quad(H, G, F, E); this.quad(A, B, C, D);
    return this;
  }
  // Round post / cone along y, r0 at the bottom, r1 on top.
  cyl(x, y, z, r0, r1, h, n = 6, caps = true, turn = 0) {
    const t = y + h;
    for (let i = 0; i < n; i++) {
      const u = (i / n) * Math.PI * 2 + turn, v = ((i + 1) / n) * Math.PI * 2 + turn;
      const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
      const a = [x + cu * r0, y, z + su * r0], b = [x + cv * r0, y, z + sv * r0], c = [x + cv * r1, t, z + sv * r1], d = [x + cu * r1, t, z + su * r1];
      if (r1 > 1e-4) this.tri(...a, ...d, ...c);
      if (r0 > 1e-4) this.tri(...a, ...c, ...b);
      if (caps && r1 > 1e-4) this.tri(x, t, z, ...c, ...d);
      if (caps && r0 > 1e-4) this.tri(x, y, z, ...a, ...b);
    }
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
    g.computeBoundingSphere();
    return g;
  }
}
export const make = fn => { const g = new Geo(); fn(g); return g.build(); };
