// Everything that stands around: one instanced mesh per shape (near, middle and far shape of each kind), filled from the 64 m chunks in view.
// Chunks keep their matrices ready-made, so refilling is only copying numbers. Each thing chooses its shape by its own distance.
// Shadows: a near tree throws its shadow with the lighter middle shape (it stands in that mesh a second time, behind the drawn ones, and only
// the shadow pass counts that far). A small extra mesh does the same for the crisp shadows close by, without the trees further away.
// Ground cover (world/cover.js): only chunks around the camera; every patch shrinks away at its own distance (materials.js, M.cover).
import * as THREE from 'three';
import { KINDS, COVER, COVER2, geometryOf, rawOf, finish, versionOf } from './models.js';
import { REGIONS } from './palettes.js';
import { U, lit } from './materials.js';
import { surfId } from './surf.js';
import { groundColor } from './ground.js';
import { coverJob, coverStep } from '../world/cover.js';
import { lin, mixc } from './geo.js';
import { hash2, noise2, lerp, clamp } from '../core/math.js';

const CHUNK = 64, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _sph = new THREE.Sphere();
const ROOFS = { meadow: ['#c4654a', '#b85a42', '#8d6a58'], pines: ['#6f4f42', '#5a6a5c', '#8a4b3c'], coast: ['#e07a5a', '#5f93a8', '#d8a04c'], autumn: ['#7d4336', '#9a5a3c', '#5e5560'], canyon: ['#c98a5c', '#a85a3e', '#7a9088'], snow: ['#e8f0f6', '#dfe9f2', '#f4f8fb'] };
const PAINTS = { default: ['#e8705a', '#4f9db5', '#f0c04e', '#7fb58c', '#d987a8'], snow: ['#b5553f', '#7a5a45', '#4f6f8f'], pines: ['#7a5a45', '#8f6a4c', '#6a5548'] };
const STONE = { rock: 'rock', boulder: 'rock', mesa: 'cliff', arch: 'cliff', wetstone: 'rock', wetboulder: 'rock', stepstone: 'rock', shingle: 'rock' };
const WET = { wetstone: 1, wetboulder: 1, stepstone: 1 };                     // stand in a ford: their y is the water
const EDGE = { grit: 1, clods: 1, crumbs: 1, chips: 1 };                      // loose bits along the road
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

// How far each shape is used, per picture level: near and mid = shape by distance, dot = from here the simplest trees, small = the same for patches of plants, big = times this for landmarks,
// cover = how far the ground cover goes, share = how much of it, keep = share of the trees far away, more = extra patches beside a planted one, wire = metres,
// shade = how far away things throw a shadow, around = the same for what stands behind the camera.
const LEVELS = {
  high: { near: 46, mid: 112, small: 22, dot: 185, big: 2.4, shade: 230, cover: 62, share: 1, keep: 1, more: 3, wire: 230, around: 80, versions: true },
  mid: { near: 22, mid: 72, small: 11, dot: 110, big: 2.4, shade: 96, cover: 42, share: 0.62, keep: 0.85, more: 2, wire: 150, around: 60, versions: true },
  low: { near: 0, mid: 32, small: 0, dot: 75, big: 1.6, shade: 0, cover: 27, share: 0.42, keep: 0.6, more: 1, wire: 0, around: 0, versions: false },
};
const RING = [36, 102];               // things up to here are drawn into the crisp shadow map and the middle one (shadows.js); the wide one takes them all
const FEW = 15;                       // metres: from here on the ground cover has fewer, broader blades
// How far a patch of cover is seen, as a share of L.cover: the same sum as in the shader (M.cover in materials.js), in whole numbers so both agree.
const endOf = (x, z) => { const q = v => ((Math.floor(v * 8) % 512) + 512) % 512, a = q(x), b = q(z), n = (a * 167 + b * 239 + (a * b) % 1021 * 37) % 1021; return n ? 0.35 + 0.65 * n / 1021 : 1; };
const EVEN = { mesa: 1, arch: 1, pole: 1, fence: 1, house: 1, windmill: 1, church: 1, barn: 1, lighthouse: 1, wall: 1, hedge: 1, hut: 1, boat: 1, hay: 1, arrow: 1, post: 1, snowpole: 1, ...WET };   // built or cut to size: never squashed
const TREE = { oak: 1, birch: 1, maple: 1, pine: 1, pineSnow: 1, scots: 1 }, UNDER = { meadow: ['fern', 'grass'], pines: ['fern', 'fern', 'fireweed'], coast: ['grass'], autumn: ['fern', 'grass'], canyon: ['grass'], snow: [] };

// Road signs throw the light of the headlamp straight back, like real ones: yellow, white and red shine at night, black and grey do not. By day nothing changes.
// A little always, so the arrows of a bend show from far; most of it in the beam. Less than a lamp, and too little for the glow on high.
const REFLECT = /* glsl */`
        { float lt = smoothstep(0.42, 0.66, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))) * (abs(vSB.x - ${surfId('snow')}.0) < 0.5 ? 0.0 : 1.0);
          vec3 lv = cameraPosition + vRay - uHeadP.xyz; float ld = length(lv), lb = min(uHeadP.w, 1.0) * smoothstep(0.80, 0.985, dot(lv, uHeadD) / max(ld, 0.01)) / (1.0 + ld * ld / 12000.0);
          totalEmissiveRadiance += diffuseColor.rgb * lt * uNight * (0.16 + 0.42 * lb); }`;
// The lowest level works its light out per corner and has no place for a glow, so there the paint itself gets brighter at night: less where the headlamp is on it already.
const REFLECT0 = /* glsl */`
      #ifdef VLIT
      { float lt = smoothstep(0.42, 0.66, max(vColor.r, max(vColor.g, vColor.b))) * (abs(aSurf.x - ${surfId('snow')}.3) < 0.5 ? 0.0 : 1.0); mat4 lm = modelMatrix;
        #ifdef USE_INSTANCING
          lm = modelMatrix * instanceMatrix;
        #endif
        if (uNight > 0.0 && lt > 0.0) { vec3 ll = lampsIn((lm * vec4(transformed, 1.0)).xyz, normalize((lm * vec4(normal, 0.0)).xyz), 0.2); vColor.rgb *= 1.0 + uNight * lt * 0.42 / (0.11 + max(ll.r, max(ll.g, ll.b))); } }
      #endif`;

export class Scenery {
  constructor(root, M) {
    this.root = root; this.M = M; if (!M.sign) M.sign = lit('sign', { see: true, emissive: REFLECT, vMove: REFLECT0 }); this.route = null; this.chunks = new Map(); this.parts = new Map(); this.shades = new Map(); this.pools = new Map(); this.queue = []; this.wanted = []; this.falls = []; this.job = null;
    this.ox = 0; this.oz = 0; this.version = 0; this.last = { x: 1e9, z: 0, yaw: 0, v: -1 }; this.cx = 1e9; this.cz = 0; this.L = LEVELS.high; this.coverMat = null; this.hint();
  }
  // An empty shape, drawn once after loading and after a change of level, so the signs have their shader before the first one comes up.
  hint() {
    if (!this.first) { const g = new THREE.BufferGeometry(), a = (n, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * s), s)); a('position', 3); a('normal', 3); a('color', 4); a('aSurf', 2); const m = this.first = this.mesh(g, 'sign'); m.receiveShadow = true; m.frustumCulled = false; m.onAfterRender = (r, sc, cam, geo, mat) => { if (mat === this.M.sign) m.visible = false; }; }
    this.first.count = 1; this.first.visible = true;
  }
  get low() { return this.L === LEVELS.low; }
  setRoute(r) { this.clear(); this.route = r; }
  clear() { this.chunks.clear(); this.falls.length = 0; this.queue.length = 0; this.job = null; this.version++; for (const p of this.parts.values()) if (p.mesh) { p.mesh.count = 0; p.mesh.visible = false; } for (const h of this.shades.values()) for (const m of [h.simple, h.close]) if (m) { m.count = 0; m.visible = false; } }
  setLow(low) { this.setQuality(low ? 'low' : 'high'); }
  setQuality(q) {
    const L = LEVELS[q] || LEVELS.high; U.uCoverFar && (U.uCoverFar.value = L.cover); if (L === this.L) return; this.hint(); const v = this.L.versions !== L.versions || this.L.more !== L.more; this.L = L; this.version++;
    if (v) for (const c of this.chunks.values()) c.dirty = true; this.replan = true; for (const c of this.chunks.values()) for (const k of c.kinds) this.need(k.kind);
  }
  // ------------------------------------------------------------ meshes
  // A shape is made once, a piece of work of its own, before the first chunk that has it comes near.
  part(fn, mat) { let p = this.parts.get(fn); if (!p) this.parts.set(fn, p = { fn, mat, mesh: null, list: [], n: 0, asked: false }); return p; }
  ask(p) { if (p && !p.asked) { p.asked = true; this.wanted.push(p); } return p; }
  mesh(geo, mat) { const m = new THREE.InstancedMesh(geo, this.M[mat] || this.M.grass, 32); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(32 * 3), 3); m.frustumCulled = false; m.count = 0; m.userData.cap = 32; m.visible = false; m.castShadow = m.receiveShadow = false; this.root.add(m); return m; }
  build1(p) {
    if (p.shadow) return this.buildShade(p); const m = p.mesh = this.mesh(p.raw ? finish(p.raw, p.mat !== 'cover') : geometryOf(p.fn, p.mat !== 'cover'), p.mat); p.raw = null; m.receiveShadow = true; p.asked = true; return p;
  }
  // Shadows have shapes of their own: a simple one for the wide shadow maps and, for the crisp one right around the bike, the middle version. Only drawn into the shadow maps.
  shadeOf(kind, K) {
    if (K.cast === false || K.small || K.sign) return null; let h = this.shades.get(kind); if (h) return h; const far = K.far || K.mid || K.near, k = K.mat === 'plant' ? 0.94 : 0.96;
    h = { shadow: true, fn: K.dark || (EVEN[kind] ? (K.big && K.mid) || far : g => g.in(0, 0, 0, 0, () => far(g), [k, 0.98, k])), fine: K.mid || K.near, mat: K.mat, simple: null, close: null, mesh: null, rings: [0, 1, 2].map(() => ({ list: [], n: 0 })), asked: false }; this.shades.set(kind, h); return h;
  }
  buildShade(h) {
    const make = (fn, count) => { const m = this.mesh(geometryOf(fn, false), h.mat); m.castShadow = true; m.onBeforeShadow = (r, s, c, sc) => { m.count = count(sc.right || 1e3); }; m.onAfterShadow = () => { m.count = 0; }; return m; }, R = h.rings;
    if (!h.simple) { h.simple = h.mesh = make(h.fn, w => (w < 20 ? 0 : w < 60 ? R[0].n + R[1].n : R[0].n + R[1].n + R[2].n)); if (this.L === LEVELS.high) this.wanted.push(h); } else if (!h.close) h.close = make(h.fine, w => (w < 20 ? R[0].n : 0));
    h.asked = true; return h;
  }
  pool(kind) {
    let p = this.pools.get(kind); if (p) return p; const K = KINDS[kind] || KINDS.bush, f = fn => (fn ? this.part(fn, K.mat) : null);
    p = { K, near: f(K.near), mid: f(K.mid), far: f(K.far), dot: f(K.dot), shade: this.shadeOf(kind, K) }; this.pools.set(kind, p); return p;
  }
  need(kind) { const p = this.pool(kind), h = p.shade; if (!this.low || !p.mid) this.ask(p.near); this.ask(p.mid); this.ask(p.far); this.ask(p.dot); if (h && this.L.shade) { this.ask(h); if (h.simple && !h.close && this.L === LEVELS.high) this.wanted.push(h); } }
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
    _e.set((-(o.pitch || 0) + h * 0.10 * down) * turn, (o.rot || 0) + h * 0.35 * down + (turn < 0 ? Math.PI : 0), (o.fall || 0) * 1.42 * down * turn); _q.setFromEuler(_e); _p.set(o.x - this.ox, o.y - (WET[o.kind] ? 0 : o.r > 0 ? 0.12 : 0.04) + 0.10 * down, o.z - this.oz); _s.set(s, s * sq, s); return _m.compose(_p, _q, _s);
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
    if (this.wanted.length) { const p = this.wanted[0]; if (!p.shadow && !p.mesh && !p.raw && p.mat !== 'cover') { p.raw = rawOf(p.fn); return true; } this.wanted.shift(); if (!p.mesh || (p.shadow && !p.close)) { this.build1(p); this.version++; } return true; }
    const q = this.queue[this.queue.length - 1];
    if (!q || q.d > 150) { if (this.coverWork()) return true; }
    if (!q) return false; if (!q.list) { q.list = this.route.scatter(q.i, q.j) || []; return true; } this.queue.pop(); const c = this.build(q.i, q.j); this.chunks.set(q.i + ',' + q.j, c); this.version++; for (const k of c.kinds) this.need(k.kind); return true;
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
      const o = out[J.at]; let k = J.by.get(o.kind); if (!k) { J.by.set(o.kind, k = { kind: o.kind, n: 0, m: [], c: [], e: [] }); this.ask(this.part(COVER[o.kind], 'cover')); }
      const s = o.scale, c = Math.cos(o.rot) * s, d = Math.sin(o.rot) * s, l = 1 / Math.hypot(o.nx, 1, o.nz);
      k.m.push(c, c * o.nx - d * o.nz, -d, 0, -o.nx * l * s, l * s, -o.nz * l * s, 0, d, d * o.nx + c * o.nz, c, 0, o.x - this.ox, o.y - (EDGE[o.kind] ? 0.003 : o.e < 2 ? 0.02 : 0.01), o.z - this.oz, 1);
      this.coverTint(o, l, g, b); k.c.push(b[0], b[1], b[2]); k.e.push(endOf(o.x, o.z)); k.n++;
    }
    if (J.at >= out.length) { J.c.cover = [...J.by.values()].map(k => ({ kind: k.kind, n: k.n, m: new Float32Array(k.m), c: new Float32Array(k.c), e: new Float32Array(k.e) })); J.c.old = null; this.job = null; this.version++; }
    return true;
  }
  coverTint(o, ny, g, out) {
    const R = REGIONS[o.region], v = 0.96 + 0.08 * o.tint; let c, k = 0; if (EDGE[o.kind]) { c = o.kind === 'grit' ? mixc(lin(R.rock), lin(o.road === 'gravel' || o.road === 'sand' ? R.road[o.road] : R.road.gravel), 0.45 + 0.4 * o.tint) : o.kind === 'clods' ? lin(R.road.dirt) : o.kind === 'chips' ? lin(R.road.tarmac) : lin(R.road.snow); for (let j = 0; j < 3; j++) out[j] = c[j] * v * (o.kind === 'clods' ? 0.82 : o.kind === 'chips' ? 0.80 : 1); return; }                       // k = how much of its own colour, the rest is the ground it stands on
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
    for (const p of this.parts.values()) { p.list.length = 0; p.n = 0; } for (const h of this.shades.values()) for (const q of h.rings) { q.list.length = 0; q.n = 0; }
    // adds the things of k that are between lo and hi metres away; whole when the chunk is
    const add = (p, k, lo, hi, d, n) => {
      const put = (from, to) => { p.list.push(k, from, to); p.n += to - from; }, e = k.e; if (!e && d - 46 >= lo && d + 46 < hi) { put(0, n); return; }
      let run = -1; const m = k.m; for (let i = 0; i < n; i++) { const x = m[i * 16 + 12] - px, z = m[i * 16 + 14] - pz, q = x * x + z * z, h = e ? Math.min(hi, e[i] * L.cover + 6) : hi, ok = q >= lo * lo && q < h * h; if (ok) { if (run < 0) run = i; } else if (run >= 0) { put(run, i); run = -1; } } if (run >= 0) put(run, n);
    };
    for (const c of this.chunks.values()) {
      const x = (c.i + 0.5) * CHUNK, z = (c.j + 0.5) * CHUNK, d = Math.hypot(x - camX, z - camZ); if (d > far + 45) continue;
      _sph.center.set(x - originX, c.cy, z - originZ); _sph.radius = c.r + 10 + d * 0.06;
      const seen = frustum.intersectsSphere(_sph), around = d < L.around; if (!seen && !around) continue;
      for (const k of c.kinds) {
        const P = this.pool(k.kind), K = P.K, b = K.big ? L.big : 1;
        if (k.kind === 'wires') { if (seen && L.wire && P.near.mesh) add(P.near, k, 0, L.wire, d, k.n); continue; }
        if (K.small) {
          if (!seen) continue; const post = K.mat !== 'grass', n = this.low ? Math.ceil(k.n * 0.6) : k.n, r = post ? L.mid * 0.6 : L.small, end = post ? (k.kind === 'post' ? 200 : 110) : 97;
          if (d - 46 < Math.min(r, end)) add(ready(P.near, P.mid), k, 0, r, d, n); if (d - 46 < end) add(ready(P.mid, P.near), k, r, end, d, n); continue;
        }
        if (K.sign) { if (seen) add(ready(P.near), k, 0, 230, d, k.n); continue; }
        const thin = d > 220 && !K.big ? Math.ceil(k.n * L.keep) : k.n, rN = P.mid ? L.near * b : P.far ? Math.max(L.near * b, 30) : 1e4, rM = P.far ? (P.mid ? L.mid * b : rN) : 1e4;
        if (d - 46 < rN && seen) add(ready(P.near, P.mid, P.far), k, 0, rN, d, k.n);
        if (P.mid && seen && d + 46 >= rN && d - 46 < rM) add(ready(P.mid, P.far, P.near), k, rN, rM, d, thin);
        if (P.far && seen && d + 46 >= rM) { const rD = P.dot && P.dot.mesh ? L.dot : 1e4; if (d - 46 < rD) add(ready(P.far, P.mid, P.near), k, rM, rD, d, thin); if (rD < 1e4 && d + 46 >= rD) add(P.dot, k, rD, 1e4, d, thin); }
        const h = P.shade; if (h && h.simple && d - 46 < L.shade) { let lo = 0; for (let i = 0; i < 3 && lo < L.shade; i++) { const hi = Math.min(i < 2 ? RING[i] : 1e4, L.shade); if (d + 46 >= lo && d - 46 < hi) add(h.rings[i], k, lo, hi, d, k.n); lo = hi; } }
      }
      if (c.cover || c.old) if (seen && d < L.cover + 48) for (const k of c.cover || c.old) { const p = this.part(COVER[k.kind], 'cover'), q = this.part(COVER2[k.kind], 'cover'), n = Math.ceil(k.n * (EDGE[k.kind] && this.low ? 0.12 : L.share)), end = L.cover + 5; if (!p.mesh) { this.ask(p); continue; } if (!q.mesh) this.ask(q); const cut = q === p || !q.mesh ? end : L.share < 1 ? FEW * 0.6 : FEW; if (d - 46 < cut) add(p, k, 0, cut, d, n); if (cut < end) add(q, k, cut, end, d, n); }
    }
    for (const p of this.parts.values()) if (p.mesh) this.fill(p);
    for (const h of this.shades.values()) for (const m of [h.simple, h.close]) if (m) { let n = 0; for (const q of m === h.close ? h.rings.slice(0, 1) : h.rings) n += q.n; m.count = 0; m.visible = n > 0 && L.shade > 0; if (!m.visible) continue; this.room(m, n); n = 0; for (const q of h.rings) { this.copy(m, q.list, n, true); n += q.n; if (m === h.close) break; } m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.position.set(this.ox, 0, this.oz); }
  }
  fill(p) { const m = p.mesh; m.count = p.n; m.visible = p.n > 0; if (!p.n) return; this.room(m, p.n); this.copy(m, p.list, 0); this.send(m, p.n); }
  copy(m, list, o, bare) {
    const A = m.instanceMatrix.array, C = m.instanceColor.array;
    for (let i = 0; i < list.length; i += 3) { const k = list[i], a = list[i + 1], b = list[i + 2], all = !a && b * 16 === k.m.length; A.set(all ? k.m : k.m.subarray(a * 16, b * 16), o * 16); if (!bare) C.set(all ? k.c : k.c.subarray(a * 3, b * 3), o * 3); o += b - a; }
  }
  send(m, n) {
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true;
    m.position.set(this.ox, 0, this.oz);
  }
}
