// Everything that stands around: one instanced mesh per kind (near shape and far shape), filled from the 64 m chunks in view.
// Chunks keep their matrices ready-made, so refilling is only copying numbers.
import * as THREE from 'three';
import { KINDS, geometryOf } from './models.js';
import { REGIONS } from './palettes.js';
import { lin } from './geo.js';
import { hash2, noise2, lerp, clamp } from '../core/math.js';

const CHUNK = 64, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _sph = new THREE.Sphere();
const ROOFS = { meadow: ['#c4654a', '#b85a42', '#8d6a58'], pines: ['#6f4f42', '#5a6a5c', '#8a4b3c'], coast: ['#e07a5a', '#5f93a8', '#d8a04c'], autumn: ['#7d4336', '#9a5a3c', '#5e5560'], canyon: ['#c98a5c', '#a85a3e', '#7a9088'], snow: ['#e8f0f6', '#dfe9f2', '#f4f8fb'] };
const PAINTS = { default: ['#e8705a', '#4f9db5', '#f0c04e', '#7fb58c', '#d987a8'], snow: ['#b5553f', '#7a5a45', '#4f6f8f'], pines: ['#7a5a45', '#8f6a4c', '#6a5548'] };
const STONE = { rock: 'rock', boulder: 'rock', mesa: 'cliff', arch: 'cliff' };
const MORE = { grass: 2, flower: 3, fireweed: 3, fern: 2 };                 // extra patches beside each one tracks planted
const pickOf = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];

// Colour of one thing: from its region, with a small personal difference.
export function tintOf(kind, region, tint, x, z, out) {
  const R = REGIONS[region], h1 = hash2(Math.round(x * 3), Math.round(z * 3), 7); let c, vary = 0.10;
  if (kind === 'flower') { const patch = noise2(x / 14, z / 14, 5); c = lin(pickOf(R.flowers, (patch * 1.6 + h1 * 0.25) % 1)); vary = 0.04; }
  else if (kind === 'fireweed') { c = lin(pickOf(['#e667a8', '#dc5a9f', '#f08bbf', '#cf5fb0'], h1)); vary = 0.05; }
  else if (kind === 'house' || kind === 'church') { c = lin(pickOf(ROOFS[region], tint)); vary = 0.05; }
  else if (kind === 'hut' || kind === 'boat') { c = lin(pickOf(PAINTS[region] || PAINTS.default, tint)); vary = 0.03; }
  else if (STONE[kind]) c = lin(R[STONE[kind]]);
  else if (kind === 'reed') c = lin('#a9b06a');
  else c = lin(R.leaf[kind] || (kind === 'pineSnow' || kind === 'scots' ? R.leaf.pine : R.leaf.bush));
  const k = 1 + (tint - 0.5) * 2 * vary, w = (h1 - 0.5) * vary * 1.1;      // lighter/darker, warmer/cooler
  out[0] = c[0] * k * (1 + w); out[1] = c[1] * k; out[2] = c[2] * k * (1 - w * 1.4); return out;
}

export class Scenery {
  constructor(root, M) {
    this.root = root; this.M = M; this.route = null; this.chunks = new Map(); this.pools = new Map(); this.queue = []; this.falls = [];
    this.ox = 0; this.oz = 0; this.version = 0; this.last = { x: 1e9, z: 0, yaw: 0, v: -1 }; this.low = false; this.nearR = 50; this.midR = 118;
  }
  setRoute(r) { this.clear(); this.route = r; }
  clear() { this.chunks.clear(); this.falls.length = 0; this.queue.length = 0; this.version++; for (const p of this.pools.values()) for (const m of [p.near, p.far, p.dot]) if (m) m.count = 0; }
  setLow(low) { this.low = low; this.nearR = low ? 34 : 50; this.midR = low ? 110 : 118; this.version++; }
  pool(kind) {
    let p = this.pools.get(kind); if (p) return p; const K = KINDS[kind] || KINDS.bush;
    const mk = (fn, cast) => { if (!fn) return null; const m = new THREE.InstancedMesh(geometryOf(fn), this.M[K.mat], 64); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3); m.frustumCulled = false; m.count = 0; m.castShadow = cast; m.receiveShadow = cast; m.userData.cap = 64; m.visible = false; this.root.add(m); return m; };
    p = { K, near: mk(K.near, !K.small && !K.plain), far: mk(K.far, true), dot: mk(K.dot, false) }; this.pools.set(kind, p); return p;
  }
  room(m, n) {                                      // make place for n instances
    if (n <= m.userData.cap) return; let cap = m.userData.cap; while (cap < n) cap = Math.ceil(cap * 1.6);
    m.dispose();
    m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.userData.cap = cap;
  }
  plan(x, z, far) {
    const R = far, c0 = Math.floor((x - R) / CHUNK), c1 = Math.floor((x + R) / CHUNK), d0 = Math.floor((z - R) / CHUNK), d1 = Math.floor((z + R) / CHUNK); this.queue.length = 0;
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) { const d = Math.hypot((i + 0.5) * CHUNK - x, (j + 0.5) * CHUNK - z); if (d > R + 30) continue; const c = this.chunks.get(i + ',' + j); if (!c || c.dirty) this.queue.push({ i, j, d: d + (c ? 200 : 0) }); }
    for (const [k, c] of this.chunks) if (Math.hypot((c.i + 0.5) * CHUNK - x, (c.j + 0.5) * CHUNK - z) > R + 130) { this.chunks.delete(k); this.version++; }
    this.queue.sort((a, b) => b.d - a.d);
    if (Math.abs(x - this.ox) > 1200 || Math.abs(z - this.oz) > 1200) this.rebase(Math.round(x / 1024) * 1024, Math.round(z / 1024) * 1024);
  }
  rebase(ox, oz) {
    const dx = this.ox - ox, dz = this.oz - oz; this.ox = ox; this.oz = oz; this.version++;
    for (const c of this.chunks.values()) for (const k of c.kinds) for (let i = 0; i < k.n; i++) { k.m[i * 16 + 12] += dx; k.m[i * 16 + 14] += dz; }
  }
  // Where a piece stands. down 0..1 = how far a broken fence has tipped over, to the side it was hit towards.
  pose(o, s, sq, down = 0) {
    const h = o.broken ? hash2(Math.round(o.x * 3), Math.round(o.z * 3), 61) - 0.5 : 0;
    _e.set(-(o.pitch || 0) + h * 0.10 * down, (o.rot || 0) + h * 0.35 * down, (o.fall || 0) * 1.42 * down); _q.setFromEuler(_e); _p.set(o.x - this.ox, o.y - (o.r > 0 ? 0.12 : 0.04) + 0.10 * down, o.z - this.oz); _s.set(s, s * sq, s); return _m.compose(_p, _q, _s);
  }
  // Somebody rode through a fence: that piece tips over now.
  knock(o) {
    const c = this.chunks.get(o.cx + ',' + o.cz), k = c && c.kinds.find(k => k.kind === o.kind), i = k && k.keys ? k.keys.indexOf(o.key) : -1; if (i >= 0) this.falls.push({ o, k, i, t: 0 });
  }
  fall_(dt) {
    if (!this.falls.length) return; for (const f of this.falls) { f.t = Math.min(1, f.t + dt / 0.38); this.pose(f.o, f.o.scale || 1, 1, f.t * f.t); f.k.m.set(_m.elements, f.i * 16); } this.falls = this.falls.filter(f => f.t < 1); this.version++;
  }
  dirty(i, j) { const c = this.chunks.get(i + ',' + j); if (c) c.dirty = true; }
  step() { const q = this.queue.pop(); if (!q) return false; this.chunks.set(q.i + ',' + q.j, this.build(q.i, q.j)); this.version++; return true; }
  build(i, j) {
    const list = this.route.scatter(i, j) || [], by = new Map(), mix = { a: 'meadow', b: 'meadow', t: 0 }, col = [0, 0, 0]; let y0 = 1e9, y1 = -1e9;
    this.route.regionMix((i + 0.5) * CHUNK, (j + 0.5) * CHUNK, mix); const single = mix.t < 0.02 || mix.t > 0.98;
    const trails = []; for (const L of this.route.legs) for (const t of L.trails || []) if (Math.hypot(t.x - (i + 0.5) * CHUNK, t.z - (j + 0.5) * CHUNK) < 190) trails.push(t);
    const onTrail = (x, z) => { for (const t of trails) for (let k = 1; k < t.pts.length; k++) { const a = t.pts[k - 1], b = t.pts[k], ex = b.x - a.x, ez = b.z - a.z, u = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1), 0, 1), dx = x - a.x - ex * u, dz = z - a.z - ez * u; if (dx * dx + dz * dz < 5.3) return true; } return false; };
    const extras = [], own = [], C = this.route.groundChunk ? this.route.groundChunk(i, j, 4) : null, loc = this._loc || (this._loc = {}), more = this.low ? 1 : 3;
    for (const o of list) if (MORE[o.kind]) for (let q = 0; q < Math.min(more, MORE[o.kind]); q++) {   // small plants grow in company
      const h = hash2(Math.round(o.x * 9), Math.round(o.z * 9) + q, 31), a = h * 40, r = 2.0 + 2.6 * hash2(Math.round(o.z * 7), q, 33), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
      if (C && C.road) { this.route.locate(x, z, loc); if (loc.dist < loc.halfWidth + 1.5) continue; if (loc.leg && loc.leg.stop && Math.hypot(loc.leg.stop.x - x, loc.leg.stop.z - z) < 17) continue; }
      const y = this.route.height(x, z); if (y < 0.3 || Math.abs(y - o.y) > 1.4 || (this.route.water && this.route.water(x, z) !== null)) continue; if (trails.length && onTrail(x, z)) continue; own.push({ kind: o.kind, x, y, z, rot: a, scale: (o.scale || 1) * (0.75 + 0.4 * h), r: 0, tint: h });
    }
    for (const o of own.length ? list.concat(own) : list) {
      if (trails.length && (KINDS[o.kind] || KINDS.bush).small && onTrail(o.x, o.z)) continue;                      // nothing grows on the footpath to a detour
      if (o.kind === 'house') { const h = hash2(Math.round(o.x), Math.round(o.z), 77); this.route.regionMix(o.x, o.z, mix); const R = mix.t > 0.5 ? mix.b : mix.a; o._k = (R === 'meadow' || R === 'coast') && h < 0.4 ? 'windmill' : R !== 'canyon' && h > 0.82 ? 'church' : 'house'; }
      const kd = o._k || o.kind; if (kd === 'windmill' || kd === 'lighthouse' || kd === 'house') extras.push({ kind: kd, x: o.x, y: o.y, z: o.z, rot: o.rot || 0, scale: o.scale || 1 });
      let b = by.get(kd); if (!b) by.set(kd, b = []); b.push(o);
    }
    const kinds = [];
    for (const [kind, L] of by) {
      const n = L.length, m = new Float32Array(n * 16), c = new Float32Array(n * 3);
      for (let q = 0; q < n; q++) {
        const o = L[q], s = o.scale || 1, sq = kind === 'mesa' || kind === 'pole' || kind === 'fence' || kind === 'house' || kind === 'windmill' || kind === 'church' || kind === 'barn' || kind === 'lighthouse' || kind === 'wall' || kind === 'hedge' ? 1 : 1 + (hash2(Math.round(o.x * 7), Math.round(o.z * 7), 3) - 0.5) * 0.22;
        this.pose(o, s, sq, o.broken ? 1 : 0); m.set(_m.elements, q * 16);
        if (!single) this.route.regionMix(o.x, o.z, mix);
        const region = hash2(Math.round(o.x), Math.round(o.z), 19) < mix.t ? mix.b : mix.a;
        tintOf(kind, region, o.tint === undefined ? hash2(Math.round(o.x * 5), Math.round(o.z * 5), 2) : typeof o.tint === 'number' ? o.tint : 0.5, o.x, o.z, col); c.set(col, q * 3);
        if (o.y < y0) y0 = o.y; if (o.y + 14 * s > y1) y1 = o.y + 14 * s;
      }
      kinds.push({ kind, n, m, c, keys: L[0].key ? L.map(o => o.key) : null });
    }
    if (!list.length) { y0 = 0; y1 = 1; }
    return { i, j, kinds, extras, cy: (y0 + y1) / 2, r: Math.hypot(46, (y1 - y0) / 2), dirty: false };
  }
  // Refill the instance lists when the camera has turned or moved enough.
  gather(cam, camX, camZ, yaw, frustum, originX, originZ, far, force) {
    const L = this.last; let dy = Math.abs(yaw - L.yaw); if (dy > Math.PI) dy = Math.PI * 2 - dy;
    if (!force && L.v === this.version && dy < 0.09 && Math.hypot(camX - L.x, camZ - L.z) < 9) return; L.x = camX; L.z = camZ; L.yaw = yaw; L.v = this.version;
    for (const p of this.pools.values()) { p.nn = p.nf = p.nd = 0; p.ln = p.ln || []; p.lf = p.lf || []; p.ld = p.ld || []; p.ln.length = p.lf.length = p.ld.length = 0; }
    const nearR = this.nearR, keep = this.low ? 0.6 : 1;
    for (const c of this.chunks.values()) {
      const x = (c.i + 0.5) * CHUNK, z = (c.j + 0.5) * CHUNK, d = Math.hypot(x - camX, z - camZ); if (d > far + 45) continue;
      _sph.center.set(x - originX, c.cy, z - originZ); _sph.radius = c.r + 12 + d * 0.10;
      const seen = frustum.intersectsSphere(_sph), around = d < (this.low ? 40 : 80); if (!seen && !around) continue;
      for (const k of c.kinds) {
        const p = this.pool(k.kind); if (!p.ln) { p.ln = []; p.lf = []; p.ld = []; p.nn = p.nf = p.nd = 0; }
        if (p.K.small) { if (seen && d < 145) { const n = this.low ? Math.ceil(k.n * 0.55) : k.n; p.ln.push(k, n); p.nn += n; } continue; }
        if (!seen && (this.low || p.K.big && d > 60)) continue;
        if (d < nearR || !p.far) { if (!p.far && d > 180) continue; p.ln.push(k, k.n); p.nn += k.n; } else if (p.dot && d > this.midR) { const n = Math.ceil(k.n * keep); p.ld.push(k, n); p.nd += n; } else { const n = p.K.big || d < 220 ? k.n : Math.ceil(k.n * keep); p.lf.push(k, n); p.nf += n; }
      }
    }
    for (const p of this.pools.values()) { this.fill(p.near, p.ln, p.nn); if (p.far) this.fill(p.far, p.lf, p.nf); if (p.dot) this.fill(p.dot, p.ld, p.nd); }
  }
  fill(m, list, n) {
    m.count = n; m.visible = n > 0; if (!n) return; this.room(m, n); const A = m.instanceMatrix.array, C = m.instanceColor.array; let o = 0;
    for (let i = 0; i < list.length; i += 2) { const k = list[i], c = list[i + 1]; if (c === k.n) { A.set(k.m, o * 16); C.set(k.c, o * 3); } else { A.set(k.m.subarray(0, c * 16), o * 16); C.set(k.c.subarray(0, c * 3), o * 3); } o += c; }
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true;
    m.position.set(this.ox, 0, this.oz);
  }
}
