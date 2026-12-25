// Everything that stands around: one instanced mesh per shape (near, middle and far shape of each kind), filled from the 64 m chunks in view.
// Chunks keep their matrices ready-made, so refilling is only copying numbers. Each thing chooses its shape by its own distance.
// Shadows: a near tree throws its shadow with the lighter middle shape (it stands in that mesh a second time, behind the drawn ones, and only
// the shadow pass counts that far). A small extra mesh does the same for the crisp shadows close by, without the trees further away.
// Ground cover (world/cover.js): only chunks around the camera; every patch shrinks away at its own distance (materials.js, M.cover).
import * as THREE from 'three';
import { KINDS, COVER, geometryOf, versionOf } from './models.js';
import { REGIONS } from './palettes.js';
import { U } from './materials.js';
import { groundColor } from './ground.js';
import { coverJob, coverStep } from '../world/cover.js';
import { lin, mixc } from './geo.js';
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

// How far each shape is used, per picture level: near and mid = shape by distance, small = the same for patches of plants, big = times this for landmarks,
// cover = how far the ground cover goes, share = how much of it, keep = share of the trees far away, more = extra patches beside a planted one, wire = metres.
const LEVELS = {
  high: { near: 44, mid: 125, small: 26, big: 2.4, cover: 62, share: 1, keep: 1, more: 3, wire: 230, around: 80, versions: true },
  mid: { near: 24, mid: 84, small: 14, big: 2.4, cover: 42, share: 0.62, keep: 0.85, more: 2, wire: 150, around: 60, versions: true },
  low: { near: 0, mid: 46, small: 0, big: 1.6, cover: 27, share: 0.42, keep: 0.6, more: 1, wire: 0, around: 0, versions: false },
};
const EVEN = { mesa: 1, arch: 1, pole: 1, fence: 1, house: 1, windmill: 1, church: 1, barn: 1, lighthouse: 1, wall: 1, hedge: 1, hut: 1, boat: 1, hay: 1, arrow: 1, post: 1, snowpole: 1 };   // built or cut to size: never squashed
const TREE = { oak: 1, birch: 1, maple: 1, pine: 1, pineSnow: 1, scots: 1 }, UNDER = { meadow: ['fern', 'grass'], pines: ['fern', 'fern', 'fireweed'], coast: ['grass'], autumn: ['fern', 'grass'], canyon: ['grass'], snow: [] };

export class Scenery {
  constructor(root, M) {
    this.root = root; this.M = M; this.route = null; this.chunks = new Map(); this.parts = new Map(); this.pools = new Map(); this.queue = []; this.wanted = []; this.falls = []; this.job = null;
    this.ox = 0; this.oz = 0; this.version = 0; this.last = { x: 1e9, z: 0, yaw: 0, v: -1 }; this.cx = 1e9; this.cz = 0; this.L = LEVELS.high; this.coverMat = null;
  }
  get low() { return this.L === LEVELS.low; }
  setRoute(r) { this.clear(); this.route = r; }
  clear() { this.chunks.clear(); this.falls.length = 0; this.queue.length = 0; this.job = null; this.version++; for (const p of this.parts.values()) if (p.mesh) for (const m of [p.mesh, p.shade]) if (m) { m.count = 0; m.visible = false; } }
  setLow(low) { this.setQuality(low ? 'low' : 'high'); }
  setQuality(q) {
    const L = LEVELS[q] || LEVELS.high; U.uCoverFar && (U.uCoverFar.value = L.cover); if (L === this.L) return; const v = this.L.versions !== L.versions || this.L.more !== L.more; this.L = L; this.version++;
    if (v) for (const c of this.chunks.values()) c.dirty = true; this.replan = true; for (const c of this.chunks.values()) for (const k of c.kinds) this.need(k.kind);
  }
  // ------------------------------------------------------------ meshes
  // A shape is made once, a piece of work of its own, before the first chunk that has it comes near.
  part(fn, mat, cast) { let p = this.parts.get(fn); if (!p) this.parts.set(fn, p = { fn, mat, cast, mesh: null, shade: null, list: [], n: 0, tail: [], t: 0, asked: false }); return p; }
  ask(p) { if (p && !p.asked) { p.asked = true; this.wanted.push(p); } return p; }
  mesh(geo, mat) { const m = new THREE.InstancedMesh(geo, this.M[mat] || this.M.grass, 32); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(32 * 3), 3); m.frustumCulled = false; m.count = 0; m.userData.cap = 32; m.visible = false; m.castShadow = m.receiveShadow = false; this.root.add(m); return m; }
  build1(p) {
    const geo = geometryOf(p.fn, p.mat !== 'cover'), m = p.mesh = this.mesh(geo, p.mat); m.receiveShadow = true; m.castShadow = p.cast; p.asked = true; if (!p.cast) return p;
    // which = how many of the list throw a shadow into this shadow map; right = half the width of what it covers (metres)
    const drawn = (o, which) => { o.onBeforeShadow = (r, s, c, sc) => { o.userData.n = o.count; o.count = which(Math.max(sc.right || 1e3, 1) * 2.1 + 9); }; o.onAfterShadow = () => { o.count = o.userData.n; }; };
    drawn(m, reach => (reach < p.lo ? 0 : p.n + p.t)); const s = p.shade = this.mesh(geo, p.mat); s.castShadow = true;
    drawn(s, reach => { if (reach >= p.from) return 0; let a = 0, b = s.userData.d ? Math.min(s.userData.n0 || 0, s.userData.d.length) : 0; while (a < b) { const q = (a + b) >> 1; if (s.userData.d[q] < reach) a = q + 1; else b = q; } return a; });
    return p;
  }
  pool(kind) {
    let p = this.pools.get(kind); if (p) return p; const K = KINDS[kind] || KINDS.bush, cast = K.cast !== false && !K.small && !K.sign, f = (fn, c) => (fn ? this.part(fn, K.mat, c) : null);
    p = { K, near: f(K.near, cast && !K.mid), mid: f(K.mid, cast), far: f(K.far, cast) }; if (p.far) p.far.far = true; this.pools.set(kind, p); return p;
  }
  need(kind) { const p = this.pool(kind); if (!this.low || !p.mid) this.ask(p.near); this.ask(p.mid); this.ask(p.far); }
  room(m, n) {                                      // make place for n instances
    if (n <= m.userData.cap) return; let cap = m.userData.cap; while (cap < n) cap = Math.ceil(cap * 1.6);
    m.dispose();
    m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.userData.cap = cap;
  }
  // ------------------------------------------------------------ chunks
  plan(x, z, far) {
    const R = far, c0 = Math.floor((x - R) / CHUNK), c1 = Math.floor((x + R) / CHUNK), d0 = Math.floor((z - R) / CHUNK), d1 = Math.floor((z + R) / CHUNK); this.queue.length = 0; this.cx = x; this.cz = z; this.replan = false;
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) { const d = Math.hypot((i + 0.5) * CHUNK - x, (j + 0.5) * CHUNK - z); if (d > R + 30) continue; const c = this.chunks.get(i + ',' + j); if (!c || c.dirty) this.queue.push({ i, j, d: d + (c ? 200 : 0) }); }
    for (const [k, c] of this.chunks) if (Math.hypot((c.i + 0.5) * CHUNK - x, (c.j + 0.5) * CHUNK - z) > R + 130) { this.chunks.delete(k); this.version++; }
    this.queue.sort((a, b) => b.d - a.d);
    if (Math.abs(x - this.ox) > 1200 || Math.abs(z - this.oz) > 1200) this.rebase(Math.round(x / 1024) * 1024, Math.round(z / 1024) * 1024);
  }
  rebase(ox, oz) {
    const dx = this.ox - ox, dz = this.oz - oz; this.ox = ox; this.oz = oz; this.version++;
    for (const c of this.chunks.values()) for (const L of [c.kinds, c.cover || []]) for (const k of L) for (let i = 0; i < k.n; i++) { k.m[i * 16 + 12] += dx; k.m[i * 16 + 14] += dz; }
  }
  // Where a piece stands. down 0..1 = how far a broken fence has tipped over, to the side it was hit towards.
  pose(o, s, sq, down = 0) {
    const h = o.broken ? hash2(Math.round(o.x * 3), Math.round(o.z * 3), 61) - 0.5 : 0, turn = o.key && hash2(Math.round(o.x * 3), Math.round(o.z * 3), 67) < 0.5 ? -1 : 1;      // every other piece of a fence stands the other way round
    _e.set((-(o.pitch || 0) + h * 0.10 * down) * turn, (o.rot || 0) + h * 0.35 * down + (turn < 0 ? Math.PI : 0), (o.fall || 0) * 1.42 * down * turn); _q.setFromEuler(_e); _p.set(o.x - this.ox, o.y - (o.r > 0 ? 0.12 : 0.04) + 0.10 * down, o.z - this.oz); _s.set(s, s * sq, s); return _m.compose(_p, _q, _s);
  }
  // Somebody rode through a fence: that piece tips over now.
  knock(o) {
    const c = this.chunks.get(o.cx + ',' + o.cz), k = c && c.kinds.find(k => k.kind === o.kind), i = k && k.keys ? k.keys.indexOf(o.key) : -1; if (i >= 0) this.falls.push({ o, k, i, t: 0 });
  }
  fall_(dt) {
    if (!this.falls.length) return; for (const f of this.falls) { f.t = Math.min(1, f.t + dt / 0.38); this.pose(f.o, f.o.scale || 1, 1, f.t * f.t); f.k.m.set(_m.elements, f.i * 16); } this.falls = this.falls.filter(f => f.t < 1); this.version++;
  }
  dirty(i, j) { const c = this.chunks.get(i + ',' + j); if (c) c.dirty = true; }
  // One small piece of work: a new shape, a chunk, or some ground cover. False when there is nothing to do.
  step() {
    if (this.wanted.length) { const p = this.wanted.shift(); if (!p.mesh) { this.build1(p); this.version++; } return true; }
    const q = this.queue[this.queue.length - 1];
    if (!q || q.d > 150) { if (this.coverWork()) return true; }
    if (!q) return false; this.queue.pop(); const c = this.build(q.i, q.j); this.chunks.set(q.i + ',' + q.j, c); this.version++; for (const k of c.kinds) this.need(k.kind); return true;
  }
  build(i, j) {
    const list = this.route.scatter(i, j) || [], by = new Map(), mix = { a: 'meadow', b: 'meadow', t: 0 }, col = [0, 0, 0]; let y0 = 1e9, y1 = -1e9;
    this.route.regionMix((i + 0.5) * CHUNK, (j + 0.5) * CHUNK, mix); const single = mix.t < 0.02 || mix.t > 0.98;
    const regionAt = o => { if (!single) this.route.regionMix(o.x, o.z, mix); return hash2(Math.round(o.x), Math.round(o.z), 19) < mix.t ? mix.b : mix.a; };
    const trails = []; for (const L of this.route.legs) for (const t of L.trails || []) if (Math.hypot(t.x - (i + 0.5) * CHUNK, t.z - (j + 0.5) * CHUNK) < 190) trails.push(t);
    const onTrail = (x, z) => { for (const t of trails) for (let k = 1; k < t.pts.length; k++) { const a = t.pts[k - 1], b = t.pts[k], ex = b.x - a.x, ez = b.z - a.z, u = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1), 0, 1), dx = x - a.x - ex * u, dz = z - a.z - ez * u; if (dx * dx + dz * dz < 5.3) return true; } return false; };
    const extras = [], own = [], wires = [], C = this.route.groundChunk ? this.route.groundChunk(i, j, 4) : null, loc = this._loc || (this._loc = {}), more = this.L.more;
    // may something small of our own grow here? Returns the height, or null
    const free = (x, z, y0, room) => {
      if (C && C.road) { this.route.locate(x, z, loc); if (loc.dist < loc.halfWidth + room) return null; if (loc.leg && loc.leg.stop && Math.hypot(loc.leg.stop.x - x, loc.leg.stop.z - z) < 17) return null; }
      const y = this.route.height(x, z); if (y < 0.3 || Math.abs(y - y0) > 1.4 || (this.route.water && this.route.water(x, z) !== null) || (trails.length && onTrail(x, z))) return null; return y;
    };
    for (const o of list) {
      if (MORE[o.kind]) for (let q = 0; q < Math.min(more, MORE[o.kind]); q++) {   // small plants grow in company
        const h = hash2(Math.round(o.x * 9), Math.round(o.z * 9) + q, 31), a = h * 40, r = 2.0 + 2.6 * hash2(Math.round(o.z * 7), q, 33), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, y = free(x, z, o.y, 1.5);
        if (y !== null) own.push({ kind: o.kind, x, y, z, rot: a, scale: (o.scale || 1) * (0.75 + 0.4 * h), r: 0, tint: h });
      } else if (C && C.road && more > 1 && (TREE[o.kind] || o.kind === 'boulder')) {          // plants under trees, small stones at the foot of a boulder
        const h = hash2(Math.round(o.x * 9), Math.round(o.z * 9), 35), U0 = o.kind === 'boulder' ? ['rock', 'rock'] : UNDER[regionAt(o)]; if (h > 0.62 || !U0 || !U0.length) continue; const kind = U0[Math.floor(h * 97) % U0.length], a = h * 71, r = (o.kind === 'boulder' ? 2.6 : 1.0) * (o.scale || 1) + h, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, y = free(x, z, o.y, 2.2);
        if (y !== null) own.push({ kind, x, y, z, rot: a, scale: kind === 'rock' ? 0.45 + 0.5 * h : 0.85 + 0.5 * h, r: 0, tint: h });
      }
      if (o.kind === 'pole' && o.next && this.L.wire) { const w = this.wire(o); if (w) wires.push(w); }
    }
    for (const o of own.length ? list.concat(own) : list) {
      if (trails.length && (KINDS[o.kind] || KINDS.bush).small && onTrail(o.x, o.z)) continue;                      // nothing grows on the footpath to a detour
      const region = regionAt(o); if (o.kind === 'house') { const h = hash2(Math.round(o.x), Math.round(o.z), 77); this.route.regionMix(o.x, o.z, mix); const R = mix.t > 0.5 ? mix.b : mix.a; o._k = (R === 'meadow' || R === 'coast') && h < 0.4 ? 'windmill' : R !== 'canyon' && h > 0.82 ? 'church' : 'house'; }
      const kd = o._k || o.kind; if (kd === 'windmill' || kd === 'lighthouse' || kd === 'house') extras.push({ kind: kd, x: o.x, y: o.y, z: o.z, rot: o.rot || 0, scale: o.scale || 1 });
      let v = versionOf(kd, region, hash2(Math.round(o.x * 2), Math.round(o.z * 2), 41)); if (!this.L.versions && v === kd + '2') v = kd; if (!KINDS[v]) v = KINDS[kd] ? kd : 'bush';
      let b = by.get(v); if (!b) by.set(v, b = { kind: kd, L: [] }); b.L.push([o, region]);
    }
    const kinds = [];
    for (const [kind, { kind: base, L }] of by) {
      const n = L.length, m = new Float32Array(n * 16), c = new Float32Array(n * 3);
      for (let q = 0; q < n; q++) {
        const [o, region] = L[q], s = o.scale || 1, sq = EVEN[base] ? 1 : 1 + (hash2(Math.round(o.x * 7), Math.round(o.z * 7), 3) - 0.5) * 0.22;
        this.pose(o, s, sq, o.broken ? 1 : 0); m.set(_m.elements, q * 16);
        tintOf(base, region, o.tint === undefined ? hash2(Math.round(o.x * 5), Math.round(o.z * 5), 2) : typeof o.tint === 'number' ? o.tint : 0.5, o.x, o.z, col); c.set(col, q * 3);
        if (o.y < y0) y0 = o.y; if (o.y + 14 * s > y1) y1 = o.y + 14 * s;
      }
      kinds.push({ kind, n, m, c, keys: L[0][0].key ? L.map(o => o[0].key) : null });
    }
    if (wires.length) { const n = wires.length, m = new Float32Array(n * 16), c = new Float32Array(n * 3).fill(1); wires.forEach((w, q) => m.set(w, q * 16)); kinds.push({ kind: 'wires', n, m, c, keys: null }); }
    if (!list.length) { y0 = 0; y1 = 1; }
    const was = this.chunks.get(i + ',' + j); if (this.job && this.job.c === was) this.job = null;
    return { i, j, kinds, extras, list, cover: null, old: was ? was.cover || was.old || null : null, cy: (y0 + y1) / 2, r: Math.hypot(46, (y1 - y0) / 2), dirty: false };
  }
  // The wires from this pole to the next one: the unit shape stretched from arm to arm, hanging through a bit.
  wire(o) {
    const n = o.next, near = this.route.scatter(Math.floor(n.x / CHUNK), Math.floor(n.z / CHUNK)) || [], t = near.find(q => q.kind === 'pole' && Math.abs(q.x - n.x) + Math.abs(q.z - n.z) < 0.1); if (!t) return null;
    const dx = t.x - o.x, dz = t.z - o.z, dy = t.y - o.y, l = Math.hypot(dx, dz), a = Math.atan2(dx, dz), r = a + Math.atan2(Math.sin(o.rot - a) + Math.sin(t.rot - a), Math.cos(o.rot - a) + Math.cos(t.rot - a)), k = 0.12; if (l > 70) return null;
    const f = q => [Math.sin(q) * k, Math.cos(q) * k], [ax, az] = f(o.rot), [bx, bz] = f(t.rot);
    return [Math.cos(r), 0, -Math.sin(r), 0, 0, 0.35 + l * 0.012, 0, 0, dx + bx - ax, dy, dz + bz - az, 0, o.x + ax - this.ox, o.y + 7.02, o.z + az - this.oz, 1];
  }
  // ------------------------------------------------------------ ground cover
  // Makes the cover of the chunks around the rider, a small piece at a time; forgets it where they have left.
  coverWork() {
    const R = this.route; if (!R || !R.ground) return false; const reach = this.L.cover + 58;
    if (!this.job) {
      let best = null, bd = reach; for (const c of this.chunks.values()) { const d = Math.hypot((c.i + 0.5) * CHUNK - this.cx, (c.j + 0.5) * CHUNK - this.cz); if (d > reach + 120 && c.cover) { c.cover = null; c.old = null; this.version++; } if (!c.cover && !c.dirty && d < bd) { bd = d; best = c; } }
      if (!best) return false; this.job = { c: best, w: coverJob(R.ground, best.i, best.j, best.list), at: -1, by: new Map() }; return true;
    }
    const J = this.job; if (J.at < 0) { if (!coverStep(J.w)) J.at = 0; return true; }
    const out = J.w.out, end = Math.min(out.length, J.at + 130), g = [0, 0, 0], b = [0, 0, 0];
    for (; J.at < end; J.at++) {
      const o = out[J.at]; let k = J.by.get(o.kind); if (!k) { J.by.set(o.kind, k = { kind: o.kind, n: 0, m: [], c: [] }); this.ask(this.part(COVER[o.kind], 'cover', false)); }
      const s = o.scale, c = Math.cos(o.rot) * s, d = Math.sin(o.rot) * s, l = 1 / Math.hypot(o.nx, 1, o.nz);
      k.m.push(c, c * o.nx - d * o.nz, -d, 0, -o.nx * l * s, l * s, -o.nz * l * s, 0, d, d * o.nx + c * o.nz, c, 0, o.x - this.ox, o.y - (o.e < 2 ? 0.02 : 0.01), o.z - this.oz, 1);
      this.coverTint(o, l, g, b); k.c.push(b[0], b[1], b[2]); k.n++;
    }
    if (J.at >= out.length) { J.c.cover = [...J.by.values()].map(k => ({ kind: k.kind, n: k.n, m: new Float32Array(k.m), c: new Float32Array(k.c) })); J.c.old = null; this.job = null; this.version++; }
    return true;
  }
  coverTint(o, ny, g, out) {
    const R = REGIONS[o.region], v = 0.96 + 0.08 * o.tint; let c, k = 0;                       // k = how much of its own colour, the rest is the ground it stands on
    groundColor(o.w, 0, o.x, o.y, o.z, ny, 0, g);
    if (o.kind === 'turf') { c = lin(R.leaf.grass); k = 0.10; } else if (o.kind === 'lush') { c = lin(R.leaf.grass); k = 0.18; } else if (o.kind === 'tall') { c = lin(R.leaf.grass); k = 0.32; } else if (o.kind === 'clover') { c = lin(R.leaf.fern); k = 0.45; } else if (o.kind === 'dry') { c = lin(o.region === 'snow' ? '#b9ab84' : o.region === 'canyon' ? '#d2ae6a' : R.leaf.grass); k = 0.85; }
    else if (o.kind === 'leaves') { c = lin([R.leaf.oak, R.leaf.birch, R.leaf.maple][Math.floor(o.tint * 2.99)]); k = 1; } else if (o.kind === 'pebbles') { c = mixc(lin(R.rock), lin(R.verge), 0.35); k = 0.9; } else { out[0] = out[1] = out[2] = 1; return; }
    for (let j = 0; j < 3; j++) out[j] = lerp(g[j], c[j], k) * v;
  }
  // ------------------------------------------------------------ what is drawn now
  // Refill the instance lists when the camera has turned or moved enough.
  gather(cam, camX, camZ, yaw, frustum, originX, originZ, far, force) {
    const S = this.last; let dy = Math.abs(yaw - S.yaw); if (dy > Math.PI) dy = Math.PI * 2 - dy;
    if (!force && S.v === this.version && dy < 0.09 && Math.hypot(camX - S.x, camZ - S.z) < 6) return; S.x = camX; S.z = camZ; S.yaw = yaw; S.v = this.version;
    const L = this.L, px = camX - this.ox, pz = camZ - this.oz, ready = (a, b, c) => (a && a.mesh ? a : b && b.mesh ? b : c && c.mesh ? c : a && this.build1(a));
    for (const p of this.parts.values()) { p.list.length = p.tail.length = 0; p.n = p.t = 0; }
    // adds the things of k that are between lo and hi metres away; whole when the chunk is
    const add = (p, k, lo, hi, d, n, tail) => {
      const put = (from, to) => { if (tail) { p.tail.push(k, from, to); p.t += to - from; } else { p.list.push(k, from, to); p.n += to - from; } }; if (d - 46 >= lo && d + 46 < hi) { put(0, n); return; }
      let run = -1; const m = k.m; for (let i = 0; i < n; i++) { const x = m[i * 16 + 12] - px, z = m[i * 16 + 14] - pz, q = x * x + z * z, ok = q >= lo * lo && q < hi * hi; if (ok) { if (run < 0) run = i; } else if (run >= 0) { put(run, i); run = -1; } } if (run >= 0) put(run, n);
    };
    for (const c of this.chunks.values()) {
      const x = (c.i + 0.5) * CHUNK, z = (c.j + 0.5) * CHUNK, d = Math.hypot(x - camX, z - camZ); if (d > far + 45) continue;
      _sph.center.set(x - originX, c.cy, z - originZ); _sph.radius = c.r + 10 + d * 0.06;
      const seen = frustum.intersectsSphere(_sph), around = d < L.around; if (!seen && !around) continue;
      for (const k of c.kinds) {
        const P = this.pool(k.kind), K = P.K, b = K.big ? L.big : 1;
        if (k.kind === 'wires') { if (seen && L.wire && P.near.mesh) add(P.near, k, 0, L.wire, d, k.n); continue; }
        if (K.small) {
          if (!seen) continue; const post = K.mat === 'solid', n = this.low ? Math.ceil(k.n * 0.6) : k.n, r = post ? L.mid * 0.6 : L.small, end = post ? (k.kind === 'post' ? 200 : 110) : 97;
          if (d - 46 < Math.min(r, end)) add(ready(P.near, P.mid), k, 0, r, d, n); if (d - 46 < end) add(ready(P.mid, P.near), k, r, end, d, n); continue;
        }
        if (K.sign) { if (seen) add(ready(P.near), k, 0, 230, d, k.n); continue; }
        const thin = d > 220 && !K.big ? Math.ceil(k.n * L.keep) : k.n, rN = P.mid ? L.near * b : P.far ? Math.max(L.near * b, 30) : 1e4, rM = P.far ? (P.mid ? L.mid * b : rN) : 1e4;
        if (d - 46 < rN) {
          if (seen) add(ready(P.near, P.mid, P.far), k, 0, rN, d, k.n);
          if (!L.around) { /* no shadows at this level */ } else if (P.mid) { if (P.mid.mesh) add(P.mid, k, 0, rN, d, k.n, true); } else if (!seen && P.near.mesh) add(P.near, k, 0, rN, d, k.n, true);      // near trees behind the drawn ones: shadow only
        }
        if (P.mid && d + 46 >= rN && d - 46 < rM) { if (seen) add(ready(P.mid, P.far, P.near), k, rN, rM, d, thin); else if (P.mid.mesh) add(P.mid, k, rN, L.around + 46, d, k.n, true); }
        if (P.far && seen && d + 46 >= rM) add(ready(P.far, P.mid, P.near), k, rM, 1e4, d, thin);
      }
      if (c.cover || c.old) if (seen && d < L.cover + 48) for (const k of c.cover || c.old) { const p = this.part(COVER[k.kind], 'cover', false); if (p.mesh) add(p, k, 0, L.cover + 5, d, Math.ceil(k.n * L.share)); else this.ask(p); }
    }
    for (const p of this.parts.values()) if (p.mesh) { this.fill(p); }
  }
  fill(p) {
    const m = p.mesh, all = p.n + p.t; p.from = this.L.near; p.lo = p.far ? this.L.mid : p.from; m.count = p.n; m.visible = all > 0; if (p.shade) p.shade.visible = false; if (!all) return; this.room(m, all); this.copy(m, p.list, 0); if (p.t) this.copy(m, p.tail, p.n); this.send(m, all);
    if (!p.shade || !this.L.around) return;
    // the crisp shadow map close by takes the nearest ones only: sorted by distance
    const s = p.shade, near = [], px = this.last.x - this.ox, pz = this.last.z - this.oz, A = m.instanceMatrix.array; for (let i = 0; i < all; i++) { const x = A[i * 16 + 12] - px, z = A[i * 16 + 14] - pz, d = Math.sqrt(x * x + z * z); if (d < p.from + 2) near.push([d, i]); }
    if (!near.length) return; near.sort((a, b) => a[0] - b[0]); this.room(s, near.length); const B = s.instanceMatrix.array; near.forEach((q, o) => { for (let k = 0; k < 16; k++) B[o * 16 + k] = A[q[1] * 16 + k]; }); s.userData.d = near.map(q => q[0]); s.userData.n0 = near.length; s.count = 0; s.visible = true; s.instanceMatrix.clearUpdateRanges(); s.instanceMatrix.addUpdateRange(0, near.length * 16); s.instanceMatrix.needsUpdate = true; s.position.set(this.ox, 0, this.oz);
  }
  copy(m, list, o) {
    const A = m.instanceMatrix.array, C = m.instanceColor.array;
    for (let i = 0; i < list.length; i += 3) { const k = list[i], a = list[i + 1], b = list[i + 2]; if (!a && b === k.n) { A.set(k.m, o * 16); C.set(k.c, o * 3); } else { A.set(k.m.subarray(a * 16, b * 16), o * 16); C.set(k.c.subarray(a * 3, b * 3), o * 3); } o += b - a; }
  }
  send(m, n) {
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true;
    m.position.set(this.ox, 0, this.oz);
  }
}
