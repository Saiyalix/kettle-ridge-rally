// Mesh kit for the bike and rider. Every shape is added with a material name (MAT in decals.js), and goes into one mesh with bones,
// so a whole motorbike is drawn in two or three calls. All shapes are indexed and get smooth normals with crisp creases.
import * as THREE from 'three';
import { MAT } from './decals.js';

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0), _p = v3(0, 0, 0), _n = v3(0, 0, 0), _m3 = new THREE.Matrix3(), _c = new THREE.Color(), _w = [0, 0];
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Read a value off a list of [key, value] pairs: straight lines, or eased between the points.
export const line = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return mix(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
export const curve = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const u = (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return mix(t[i - 1][1], t[i][1], u * u * (3 - 2 * u)); } return t[t.length - 1][1]; };
// Matrix that puts something at a point, optionally turned (Euler) and scaled.
export function at(p, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? v3(s, s, s) : v3(...s));
}
// Matrix that lays the y axis of a shape along a -> b, starting at a.
export const along = (a, b) => new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), v3(1, 1, 1));
export const sideways = (p, s = 1) => at(p, 0, 0, s * -Math.PI / 2);            // y axis of a shape points to +x (s = 1) or -x (s = -1)

// ---- normals: smooth where faces meet gently, sharp where they meet at more than `deg` ---------------------------------------
export function crease(geo, deg = 40) {
  const pa = geo.attributes.position.array, ua = geo.attributes.uv ? geo.attributes.uv.array : null, ix = geo.index ? geo.index.array : null, nv = pa.length / 3, nc = ix ? ix.length : nv, nt = nc / 3, cos = Math.cos(deg * Math.PI / 180);
  const map = new Map(), wof = new Int32Array(nv), first = []; let nw = 0;                    // points in the same place
  for (let i = 0; i < nv; i++) { const k = ((Math.round(pa[i * 3] * 2e4) + 65536) * 131072 + Math.round(pa[i * 3 + 1] * 2e4) + 65536) * 131072 + Math.round(pa[i * 3 + 2] * 2e4) + 65536; let w = map.get(k); if (w === undefined) { w = nw++; map.set(k, w); first.push(i); } wof[i] = w; }
  const fn = new Float32Array(nt * 4), start = new Int32Array(nw + 1), vi = ix || Uint32Array.from({ length: nc }, (_, i) => i);
  for (let t = 0; t < nt; t++) {
    const a = first[wof[vi[t * 3]]] * 3, b = first[wof[vi[t * 3 + 1]]] * 3, c = first[wof[vi[t * 3 + 2]]] * 3, ux = pa[b] - pa[a], uy = pa[b + 1] - pa[a + 1], uz = pa[b + 2] - pa[a + 2], vx = pa[c] - pa[a], vy = pa[c + 1] - pa[a + 1], vz = pa[c + 2] - pa[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    fn[t * 4] = x; fn[t * 4 + 1] = y; fn[t * 4 + 2] = z; const l = fn[t * 4 + 3] = Math.sqrt(x * x + y * y + z * z); if (l > 1e-12) for (let k = 0; k < 3; k++) start[wof[vi[t * 3 + k]] + 1]++;
  }
  for (let i = 0; i < nw; i++) start[i + 1] += start[i]; const fill = start.slice(), use = new Int32Array(start[nw]); for (let t = 0; t < nt; t++) if (fn[t * 4 + 3] > 1e-12) for (let k = 0; k < 3; k++) use[fill[wof[vi[t * 3 + k]]]++] = t;
  const op = [], on = [], ou = [], oi = [], head = new Int32Array(nw).fill(-1), next = [];
  for (let t = 0; t < nt; t++) {
    const L = fn[t * 4 + 3]; if (L <= 1e-12) continue; const tx = fn[t * 4], ty = fn[t * 4 + 1], tz = fn[t * 4 + 2];
    for (let k = 0; k < 3; k++) {
      const i = vi[t * 3 + k], w = wof[i]; let x = 0, y = 0, z = 0; for (let e = start[w]; e < start[w + 1]; e++) { const q = use[e] * 4; if (fn[q] * tx + fn[q + 1] * ty + fn[q + 2] * tz >= cos * L * fn[q + 3]) { x += fn[q]; y += fn[q + 1]; z += fn[q + 2]; } }
      const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; const u = ua ? ua[i * 2] : 0, v = ua ? ua[i * 2 + 1] : 0; let o = head[w];
      while (o >= 0 && (Math.abs(on[o * 3] - x) + Math.abs(on[o * 3 + 1] - y) + Math.abs(on[o * 3 + 2] - z) > 0.03 || ua && Math.abs(ou[o * 2] - u) + Math.abs(ou[o * 2 + 1] - v) > 2e-4)) o = next[o];
      if (o < 0) { o = op.length / 3; next.push(head[w]); head[w] = o; const f = first[w] * 3; op.push(pa[f], pa[f + 1], pa[f + 2]); on.push(x, y, z); if (ua) ou.push(u, v); } oi.push(o);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(op, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(on, 3)); if (ua) g.setAttribute('uv', new THREE.Float32BufferAttribute(ou, 2)); g.setIndex(oi); return g;
}
const raw = (pos, idx, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };

// ---- shapes -----------------------------------------------------------------------------------------------------------------
// The balanced picture uses the detailed shapes with fewer steps round every curve. fine: 1 = all, 0.6 = the balanced version.
let fine = 1;
export const fineness = f => { fine = f; };
const few = (n, least) => (fine === 1 || n <= least ? n : Math.max(least, Math.round(n * fine)));
// Turned on a lathe round the y axis. profile: [radius, height] from bottom to top (outside).
export function lathe(profile, seg = 16, deg = 32, arc = Math.PI * 2) {
  if (seg > 6) seg = few(seg, 6); const n = profile.length, pos = [], idx = [], full = arc > 6.28, m = full ? seg : seg + 1;
  for (let i = 0; i < m; i++) { const a = i / seg * arc, s = Math.sin(a), c = Math.cos(a); for (const [r, y] of profile) pos.push(s * r, y, c * r); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = ((i + 1) % m) * n + j; if (profile[j][0] > 1e-6) idx.push(a, b, a + 1); if (profile[j + 1][0] > 1e-6) idx.push(b, b + 1, a + 1); }
  return crease(raw(pos, idx), seg >= 8 ? Math.max(deg, 360 / seg + 6) : deg);
}
// A rod from a to b (radius r at a, r2 at b), ends closed.
export function rod(a, b, r, r2 = r, seg = 8, bevel = 0) {
  const L = a.distanceTo(b), k = Math.min(bevel, L * 0.4), g = lathe(k ? [[0, 0], [r - k, 0], [r, k], [r2, L - k], [r2 - k, L], [0, L]] : [[0, 0], [r, 0], [r2, L], [0, L]], seg); g.applyMatrix4(along(a, b)); return g;
}
// A bent tube through points with rounded corners. r may be a function of 0..1 along it.
export function tube(points, r, { closed = false, seg = 0, sides = 6, tension = 0.25, caps = true } = {}) {
  const c = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', tension), n = few(seg || points.length * 5, 4); if (fine < 1 && sides > 4) sides--; c.arcLengthDivisions = Math.min(120, n * 2); const f = typeof r === 'function', g = new THREE.TubeGeometry(c, n, f ? 1 : r, sides, closed), p = g.attributes.position;
  if (f) { const q = v3(0, 0, 0); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const k = r(i / n); for (let j = 0; j <= sides; j++) { const o = i * (sides + 1) + j; p.setXYZ(o, q.x + (p.getX(o) - q.x) * k, q.y + (p.getY(o) - q.y) * k, q.z + (p.getZ(o) - q.z) * k); } } }
  if (caps && !closed) { const idx = Array.from(g.index.array); for (let j = 1; j < sides - 1; j++) { idx.push(0, j + 1, j); const o = n * (sides + 1); idx.push(o, o + j, o + j + 1); } g.setIndex(idx); }
  return g;
}
export const ball = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, few(a, 6), few(b, 4));
const KEEP = new Map(), keep = (key, fn) => { let g = KEEP.get(key); if (!g) KEEP.set(key, g = fn()); return g; };
export const cyl = (r, h, seg = 14, r2 = r, k = 0) => keep(`c${fine},${r},${h},${seg},${r2},${k}`, () => lathe(k ? [[0, -h / 2], [r - k, -h / 2], [r, -h / 2 + k], [r2, h / 2 - k], [r2 - k, h / 2], [0, h / 2]] : [[0, -h / 2], [r, -h / 2], [r2, h / 2], [0, h / 2]], seg));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// Box with cut edges: catches a line of light. 44 triangles.
export const bbox = (w, h, d, k = 0.004) => keep(`b${w},${h},${d},${k}`, () => cutBox(w, h, d, k));
function cutBox(w, h, d, k) {
  const pos = [], idx = [], X = w / 2, Y = h / 2, Z = d / 2; k = Math.min(k, X * 0.95, Y * 0.95, Z * 0.95); const id = {};
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let a = 0; a < 3; a++) { id[`${sx}${sy}${sz}${a}`] = pos.length / 3; pos.push(sx * (a === 0 ? X : X - k), sy * (a === 1 ? Y : Y - k), sz * (a === 2 ? Z : Z - k)); }
  const V = (s, a) => id[`${s[0]}${s[1]}${s[2]}${a}`], tri = (a, b, c) => { const g = i => v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), A = g(a), B = g(b), C = g(c), n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.dot(A.add(B).add(C)) < 0) idx.push(a, c, b); else idx.push(a, b, c); };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const o = [(a + 1) % 3, (a + 2) % 3], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(e => { const t = [0, 0, 0]; t[a] = s; t[o[0]] = e[0]; t[o[1]] = e[1]; return V(t, a); }); tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (const sb of [-1, 1]) for (const sc of [-1, 1]) { const t = e => { const q = [0, 0, 0]; q[a] = e; q[b] = sb; q[c] = sc; return q; }, A = V(t(-1), b), B = V(t(1), b), C = V(t(1), c), D = V(t(-1), c); tri(A, B, C); tri(A, C, D); } }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) tri(V([sx, sy, sz], 0), V([sx, sy, sz], 1), V([sx, sy, sz], 2));
  return crease(raw(pos, idx), 20);
}
// Box with properly round edges (n rows per corner).
export function rbox(w, h, d, r, n = 2) {
  if (n > 1 && fine < 1) n--; if (n < 2) return bbox(w, h, d, r * 0.6);
  const X = w / 2 - r, Y = h / 2 - r, Z = d / 2 - r, g = new THREE.BoxGeometry(1, 1, 1, n * 2 + 1, n * 2 + 1, n * 2 + 1), p = g.attributes.position, N = g.attributes.normal, s = (v, H) => { const i = Math.round((v + 0.5) * (n * 2 + 1)); return i <= n ? [-H, (i / n - 1)] : [H, (i - n - 1) / n]; };
  for (let i = 0; i < p.count; i++) { const [cx, ex] = s(p.getX(i), X), [cy, ey] = s(p.getY(i), Y), [cz, ez] = s(p.getZ(i), Z), k = v => Math.tan(v * Math.PI / 4); _n.set(k(ex), k(ey), k(ez)).normalize(); p.setXYZ(i, cx + _n.x * r, cy + _n.y * r, cz + _n.z * r); N.setXYZ(i, _n.x, _n.y, _n.z); }
  return g;
}
// A flat outline in the side view (points [z, y], holes too) given thickness across x, centred on x.
export function plate(pts, x, thick, bevel = 0, holes = [], bs = 1) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bs, curveSegments: 4 }); g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x + thick / 2 - bevel, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); return crease(g, bs > 1 ? 40 : 28);
}
export const ring = (r, n, cx = 0, cy = 0, a0 = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + i / n * 6.28318) * r, cy + Math.sin(a0 + i / n * 6.28318) * r]);
// A row of closed rings (each the same number of points) joined into a skin.
export function loft(rings, { deg = 50, caps = true, open = false } = {}) {
  const m = rings[0].length, pos = [], idx = [], w = open ? m - 1 : m; for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < w; j++) { const a = i * m + j, b = i * m + (j + 1) % m; idx.push(a, b, a + m, b, b + m, a + m); }
  if (caps && !open) for (const e of [0, rings.length - 1]) { const c = v3(0, 0, 0); for (const p of rings[e]) c.add(p); c.multiplyScalar(1 / m); const o = pos.length / 3; pos.push(c.x, c.y, c.z); for (let j = 0; j < m; j++) { const a = e * m + j, b = e * m + (j + 1) % m; if (e) idx.push(a, b, o); else idx.push(b, a, o); } }
  // make sure it is not inside out: the volume must come out positive
  let vol = 0; for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3; vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  return crease(raw(pos, idx), deg);
}
// Ring of n points round `c`: rounded rectangle-ish (k = 2 round .. 6 boxy), half sizes a along u and b along v.
export function oval(c, u, v, a, b, n, k = 2.6) { const out = []; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * Math.PI * 2, C = Math.cos(t), S = Math.sin(t), r = Math.pow(Math.pow(Math.abs(C), k) + Math.pow(Math.abs(S), k), -1 / k); out.push(c.clone().addScaledVector(u, C * r * a).addScaledVector(v, S * r * b)); } return out; }
// Swept along a path in the side view: sections half `hy` tall and `hx` wide.
export function sweep(points, hy, hx, { seg = 20, n = 12, k = 2.6, tension = 0.5, deg = 50 } = {}) {
  seg = few(seg, 6); n = few(n, 6);
  const c = new THREE.CatmullRomCurve3(points, false, 'catmullrom', tension); c.arcLengthDivisions = seg * 2; const rings = [], X = v3(1, 0, 0); for (let i = 0; i <= seg; i++) { const t = i / seg, p = c.getPointAt(t), d = c.getTangentAt(t), up = d.clone().cross(X).normalize(), sd = up.clone().cross(d).normalize(); rings.push(oval(p, up, sd, typeof hy === 'function' ? hy(t) : hy, typeof hx === 'function' ? hx(t) : hx, n, k)); }
  return loft(rings, { deg });
}
// An open skin fn(u, v) -> { p: Vector3, uv: [u, v] }, wound so that it faces `out`; its open edges in `lips` ('u0 u1 v0 v1') turn inwards by `t`.
export function sheet(nu, nv, fn, { out, lips = '', t = 0.006, deg = 60, su = x => x, sv = x => x, exact = false } = {}) {
  if (!exact) { nu = few(nu, 3); nv = few(nv, 3); }
  const pos = [], uv = [], idx = [], G = []; let hasUv = false;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = fn(su(i / nu), sv(j / nv)); G.push(q.p); pos.push(q.p.x, q.p.y, q.p.z); if (q.uv) { hasUv = true; uv.push(q.uv[0], q.uv[1]); } }
  const w = nv + 1; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j; idx.push(a, a + w, a + w + 1, a, a + w + 1, a + 1); }
  let g = raw(pos, idx, hasUv ? uv : null); g.computeVertexNormals(); const N = g.attributes.normal; let s = 0; for (let i = 0; i < N.count; i++) { _n.fromBufferAttribute(N, i); _p.copy(typeof out === 'function' ? out(G[i]) : out); s += _n.dot(_p); }
  const flip = s < 0; const nor = i => { _n.fromBufferAttribute(N, i); return flip ? _n.negate() : _n; };
  const edge = (list) => { const o = pos.length / 3; list.forEach(i => { const n = nor(i); pos.push(pos[i * 3] - n.x * t, pos[i * 3 + 1] - n.y * t, pos[i * 3 + 2] - n.z * t); if (hasUv) uv.push(uv[i * 2], uv[i * 2 + 1]); }); for (let k = 0; k < list.length - 1; k++) idx.push(list[k], o + k, list[k + 1], list[k + 1], o + k, o + k + 1); };
  const run = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i));
  if (lips.includes('u0')) edge(run(nv, j => nv - j)); if (lips.includes('u1')) edge(run(nv, j => nu * w + j)); if (lips.includes('v0')) edge(run(nu, i => i * w)); if (lips.includes('v1')) edge(run(nu, i => (nu - i) * w + nv));
  if (flip) for (let i = 0; i < idx.length; i += 3) { const a = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = a; }
  g = crease(raw(pos, idx, hasUv ? uv : null), deg);
  // where the left and right halves meet (x = 0) the light runs smoothly across
  const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 1e-4) { const l = Math.hypot(n.getY(i), n.getZ(i)) || 1; n.setXYZ(i, 0, n.getY(i) / l, n.getZ(i) / l); }
  return g;
}

// ---- the collector --------------------------------------------------------------------------------------------------------------
const soft = x => { const a = Math.abs(x), k = 0.09; return -(a > k ? a : a * a / (2 * k) + k / 2); };
export class Kit {
  // hi: the detailed version, else the light one
  constructor(hi = true) { this.hi = hi; this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.si = []; this.sw = []; this.i = []; this.b = 0; this.warp = null; this.ref = null; }
  bone(b) { this.b = b; return this; }
  // warp: (x, y, z, out) => out = [y, z], for shapes traced from a photo: moves every point from the flat picture to where it really was. It goes by how far
  // to the side a point is; stiff parts that reach across the middle go as one piece by their near side (or by `ref`), unless { skin: true } (smooth skins: no crease in the middle).
  // mat: a name from MAT, or [name, '#colour']. opts: { m: matrix, bone, w: p -> [other bone, share], pic: uv is in the paint picture, flex: p -> 0..1 how much the wind moves it }
  add(geo, mat, o = {}) {
    if (!geo) return this; const g = geo.attributes.normal && !o.crease ? geo : crease(geo, o.crease || 40), P = g.attributes.position, N = g.attributes.normal, U = o.pic ? g.attributes.uv : null, base = this.p.length / 3, M = MAT[Array.isArray(mat) ? mat[0] : mat]; if (!M) throw new Error('unknown bike material ' + mat);
    _c.set(Array.isArray(mat) ? mat[1] : M.col); _c.convertLinearToSRGB(); const r = Math.round(_c.r * 255), G = Math.round(_c.g * 255), B = Math.round(_c.b * 255), b = o.bone ?? this.b; let det = 1; if (o.m) { _m3.getNormalMatrix(o.m); det = o.m.determinant(); }
    let X0 = null; const warp = o.exact ? null : this.warp; if (warp && !o.skin) { if (this.ref !== null || o.ref !== undefined) X0 = o.ref ?? this.ref; else { let a = 9, c = -9; for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i); if (o.m) _p.applyMatrix4(o.m); a = Math.min(a, _p.x); c = Math.max(c, _p.x); } if (a < -0.012 && c > 0.012) X0 = a; } }
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i); if (o.m) { _p.applyMatrix4(o.m); _n.applyMatrix3(_m3).normalize(); }
      const w = o.w ? o.w(_p) : null, fl = o.flex ? Math.round(15 * clamp(o.flex(_p), 0, 1)) : 0;
      if (warp) { const { x, y, z } = _p, e = 0.002, q = o.skin ? soft(x) : X0 ?? x; warp(q, y, z, _w); const Y = _w[0], Z = _w[1]; warp(q, y + e, z, _w); const yy = (_w[0] - Y) / e, zy = (_w[1] - Z) / e; warp(q, y, z + e, _w); const yz = (_w[0] - Y) / e, zz = (_w[1] - Z) / e; let yx = 0, zx = 0; if (X0 === null) { warp(o.skin ? soft(x + e) : q + e, y, z, _w); yx = (_w[0] - Y) / e; zx = (_w[1] - Z) / e; }
        const D = yy * zz - yz * zy, ny = (_n.y * zz - _n.z * zy) / D, nz = (_n.z * yy - _n.y * yz) / D; _n.set(_n.x - ny * yx - nz * zx, ny, nz).normalize(); _p.y = Y; _p.z = Z; }
      this.p.push(_p.x, _p.y, _p.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(r, G, B, 255); this.m.push(Math.round(M.rough * 255), Math.round(M.metal * 255), M.layer * 16 + fl, M.tag); if (U) this.uv.push(U.getX(i), U.getY(i)); else this.uv.push(0, 0);
      const k = w ? Math.round(clamp(w[1], 0, 1) * 255) : 0; this.si.push(b, w ? w[0] : 0, 0, 0); this.sw.push(255 - k, k, 0, 0);
    }
    const I = g.index ? g.index.array : null, n = I ? I.length : P.count; for (let i = 0; i < n; i += 3) { const a = I ? I[i] : i, q = I ? I[i + 1] : i + 1, d = I ? I[i + 2] : i + 2; if (det < 0) this.i.push(base + a, base + d, base + q); else this.i.push(base + a, base + q, base + d); }
    return this;
  }
  // the same shape on the other side as well
  both(fn) { fn(-1); fn(1); return this; }
  get tris() { return this.i.length / 3; }
  // Soft shade where parts sit close together, worked out once per point: rays through a coarse grid of what is solid.
  // own: bones that turn (wheels) only shade themselves.
  bakeShade(own = [], reach = 0.26, others = []) { for (const _ of this.shadeSteps(own, reach, others)); return this; }
  // the same in pieces
  *shadeSteps(own = [], reach = 0.26, others = []) {
    const S = 0.02, X0 = -0.56, Y0 = -0.06, Z0 = -1.3, NX = 56, NY = 84, NZ = 130, grids = new Map(), gridFor = b => { const k = own.includes(b) ? b : -1; let g = grids.get(k); if (!g) grids.set(k, g = new Uint8Array(NX * NY * NZ)); return g; };
    const mark = (g, x, y, z) => { const i = (x - X0) / S | 0, j = (y - Y0) / S | 0, k = (z - Z0) / S | 0; if (i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ) g[(i * NY + j) * NZ + k] = 1; };
    for (const K of [this, ...others]) for (let t = 0; t < K.i.length; t += 3) {
      if (t % 6000 === 5997) yield;
      const a = K.i[t] * 3, b = K.i[t + 1] * 3, c = K.i[t + 2] * 3, p = K.p, g = gridFor(K.si[K.i[t] * 4]), e = Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]), Math.hypot(p[c] - p[b], p[c + 1] - p[b + 1], p[c + 2] - p[b + 2])), n = Math.min(24, Math.ceil(e / 0.024));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; mark(g, p[a] * w + p[b] * u + p[c] * v, p[a + 1] * w + p[b + 1] * u + p[c + 1] * v, p[a + 2] * w + p[b + 2] * u + p[c + 2] * v); }
    }
    const D = []; for (let i = 0; i < 16; i++) { const y = 1 - (i + 0.5) / 8, r = Math.sqrt(1 - y * y), a = i * 2.39996; D.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    const memo = new Map(), n = this.p.length / 3, steps = [0.034, 0.06, 0.1, 0.155, 0.215].filter(s => s <= reach);
    for (let q = 0; q < n; q++) {
      if (q % 4000 === 3999) yield;
      const x = this.p[q * 3], y = this.p[q * 3 + 1], z = this.p[q * 3 + 2], nx = this.n[q * 3], ny = this.n[q * 3 + 1], nz = this.n[q * 3 + 2], bone = this.si[q * 4], key = ((((x + 1) * 70 | 0) * 256 + ((y + 0.5) * 70 | 0)) * 512 + ((z + 2) * 70 | 0)) * 64 + Math.round(nx + 1) * 9 + Math.round(ny + 1) * 3 + Math.round(nz + 1) + (own.includes(bone) ? bone * 7e9 : 0);
      let ao = memo.get(key);
      if (ao === undefined) {
        const g = gridFor(bone); let sum = 0, tot = 0;
        for (const d of D) { const f = d[0] * nx + d[1] * ny + d[2] * nz; if (f < 0.12) continue; const sky = f * (0.75 + 0.35 * d[1]); tot += sky; for (const s of steps) { const i = (x + nx * 0.014 + d[0] * s - X0) / S | 0, j = (y + ny * 0.014 + d[1] * s - Y0) / S | 0, k = (z + nz * 0.014 + d[2] * s - Z0) / S | 0; if (i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ && g[(i * NY + j) * NZ + k]) { sum += sky * (1 - 0.55 * s / 0.215); break; } } }
        ao = Math.pow(clamp(1 - 0.92 * sum / Math.max(tot, 0.01), 0.1, 1), 0.9); memo.set(key, ao);
      }
      this.c[q * 4 + 3] = Math.round(ao * 255);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, u8 = (a, s, norm = true) => new THREE.BufferAttribute(new Uint8Array(a), s, norm);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); const nn = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nn[i * 4 + k] = Math.round(this.n[i * 3 + k] * 127); const ib = new THREE.InterleavedBuffer(nn, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
    g.setAttribute('aCol', u8(this.c, 4)); g.setAttribute('aMat', u8(this.m, 4)); if (this.uv.some(v => v)) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('skinIndex', u8(this.si, 4, false)); g.setAttribute('skinWeight', u8(this.sw, 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); return g;
  }
  // A mesh that follows `skeleton`.
  mesh(material, skeleton) { const m = new THREE.SkinnedMesh(this.geometry(), material); m.frustumCulled = false; m.bind(skeleton, new THREE.Matrix4()); return m; }
}
// A smooth line through a list of points (each a list of numbers), t = 0..1 by position in the list.
export function spl(list, t) {
  const f = clamp(t, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(f)), u = f - i, n = list.length, a = list[Math.max(0, i - 1)], b = list[i], c = list[i + 1], d = list[Math.min(n - 1, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
}
// Dirt on bike and rider: builds up on loose ground with distance, sheds slowly on tarmac, washes off in rain, puddles and fords.
const GRIME = { gravel: [0.6, 0.012, '#a89472'], dirt: [0.75, 0.02, '#8f7048'], sand: [0.7, 0.016, '#c9ab78'], scree: [0.55, 0.01, '#9a948a'], grass: [0.45, 0.006, '#7d7146'], mud: [1, 0.06, '#5a432b'], snow: [0.3, 0.012, '#e6ebef'] };
export class Dirt {
  constructor(low, high) { this.low = low; this.high = high; this.a = 0.03; this.to = new THREE.Color(); }
  step(pose, dt, wet, u) {
    const g = GRIME[pose.surface], sp = Math.abs(pose.speed || 0), way = sp * dt;
    if (pose.surface === 'ford' || pose.surface === 'puddle') this.a += (0.02 - this.a) * (1 - Math.exp(-(pose.surface === 'ford' ? 1.6 : 0.8) * dt * Math.min(1, sp / 3)));
    else if (g && this.a < g[0]) { this.a = Math.min(g[0], this.a + way * g[1] * 0.09 * (1 - 0.5 * wet)); u.uDustCol.value.lerp(this.to.set(g[2]), Math.min(1, way * g[1] * 0.25)); }
    else this.a += (0.03 - this.a) * (1 - Math.exp(-way * 0.0004));
    if (wet > 0.2 && pose.surface !== 'mud') this.a += (0.02 - this.a) * (1 - Math.exp(-0.05 * wet * dt)); u.uDust.value.set(this.a, 0, this.low + 0.18 * this.a, this.high * (0.55 + 0.6 * this.a));
  }
}

// ---- the same on every bike --------------------------------------------------------------------------------------------------------
// The bones. What hangs where: bike-model.js. spring and damper: the shock (between a point on the body and one on the swingarm); link: its rocker.
export const BONE = { body: 0, steer: 1, fork: 2, wheelF: 3, arm: 4, wheelR: 5, engine: 6, chainA: 7, chainB: 8, flag: 9, dog: 10, spring: 11, damper: 12, shaft: 13, link: 14, tie: 15 };
// How far the handlebar is turned (radians, + = left). More when slow; at speed the lean does the work. Bike and rider both use this, so the hands stay on the grips.
export const barAngle = pose => { const sp = Math.abs(pose.speed || 0); return -(pose.steer || 0) * mix(0.42, 0.05, sm(1, 18, sp)) + (pose.slide ? clamp(-pose.slide, -0.4, 0.4) : 0); };
// A tyre: outer radius r, where the rim begins (lip), half width w. at(angle round the wheel, angle across the tread, lift) = a point on its skin, seen from the axle.
export function tyreForm(r, lip, w) { const rm = (r + lip) / 2 + 0.002; return { r, lip, w, at: (th, a, lift = 0) => { const h = r - 0.007 - rm + lift, x = Math.sin(a) * (w + lift * 0.8) * (1 - 0.12 * Math.max(0, Math.abs(a) - 1.4)), q = rm + h * Math.cos(a); return v3(x, Math.cos(th) * q, Math.sin(th) * q); } }; }
// Tread blocks: n times round, rows of [from angle, to angle, start 0..1, length 0..1, skew]. T = a tyreForm, M = the matrix of the axle.
export function treadBlocks(k, T, n, rows, M, mat, lift = 0.007) {
  for (let i = 0; i < n; i++) for (const [a0, a1, off, len, skew] of rows) {
    const t0 = (i + off) / n * 6.28318, dt = len / n * 6.28318, q = (u, v, l, g) => T.at(t0 + dt * (u + (u - 0.5) * g) + skew * dt * (v - 0.5), mix(a0, a1, v) + (v - 0.5) * g * (a1 - a0), l), pos = [], idx = [], N = Math.abs(a1 - a0) > 0.5 && k.hi ? 2 : 1;
    for (let j = 0; j <= N; j++) for (const u of [0, 1]) pos.push(q(u, j / N, lift, 0)); for (let j = 0; j <= N; j++) for (const u of [0, 1]) pos.push(q(u, j / N, -0.001, 0.22)); const B = (N + 1) * 2;
    for (let j = 0; j < N; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3, a, a + B, a + 2, a + 2, a + B, a + B + 2, a + 1, a + 3, a + B + 1, a + 3, a + B + 3, a + B + 1); } const e = N * 2; idx.push(0, 1, B, 1, B + 1, B, e, e + B, e + 1, e + 1, e + B, e + B + 1);
    const c = pos[0].clone().add(pos[1]).add(pos[2]).add(pos[3]).multiplyScalar(0.25), nn = pos[2].clone().sub(pos[0]).cross(pos[1].clone().sub(pos[0])), up = v3(c.x * 3, c.y, c.z); if (nn.dot(up) < 0) for (let j = 0; j < idx.length; j += 3) { const t = idx[j]; idx[j] = idx[j + 1]; idx[j + 1] = t; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.flatMap(p => [p.x, p.y, p.z]), 3)); g.setIndex(idx); k.add(g, mat, { m: M, crease: 30 });
  }
}
