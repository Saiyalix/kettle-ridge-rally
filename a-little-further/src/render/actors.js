// Things on and beside the road: treats, trouble, animals, slow traffic, people in lay-bys. Refilled every frame from the live legs.
import * as THREE from 'three';
import { THINGS, LOOKS, PADDLERS, EXTRAS, JOINTS, thing, hasFar, van, camper, motorbike, stall } from './actor-models.js';
import { Geo, lin, make } from './geo.js';
import { Figure } from './figure.js';
import { lit, FINISH, SOFT } from './materials.js';
import { LV, N, pipe, rnd, setLevel, shadeOf } from './craft.js';
import { REGIONS } from './palettes.js';
import { plop } from './water.js';
import { stone } from './props.js';
import { hashString, hash2, clamp, damp, wrapAngle, TAU } from '../core/math.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _sph = new THREE.Sphere(), WHITE = [1, 1, 1];
// How an animal moves: legs swing from the hip and bend at the knee, the neck turns round its joint. aAnim: step, length of a step, head down 0..1,
// head sideways. aJoint: height of the hip, height and place of the neck joint, how far the neck sinks when the head goes down.
const MOVE = /* glsl */`
  #ifdef USE_INSTANCING
  { float leg = (T_ > 1.5 && T_ < 2.5) ? 0.0 : (T_ > 2.5 && T_ < 3.5) ? 3.14159 : -1.0, hip = aJoint.x;
    if (leg > -0.5 && position.y < hip) {
      float ph = aAnim.x + leg + (position.z < 0.0 ? 0.55 : 0.0), a = sin(ph) * aAnim.y, k = max(cos(ph), 0.0) * aAnim.y * 1.5, d = hip - position.y, e = max(hip * 0.48 - position.y, 0.0);
      transformed.z += sin(a) * d - sin(k) * e; transformed.y += (1.0 - cos(a)) * d + (1.0 - cos(k)) * e;
    } else if (T_ > 3.5 && T_ < 4.5) {
      vec3 q = position - vec3(0.0, aJoint.yz); float w = smoothstep(-0.06 * hip, 0.30 * hip, q.z), n = aAnim.z * 1.25 * w, y = aAnim.w * w, c = cos(n), s = sin(n), cy = cos(y), sy = sin(y); q *= 1.0 + 0.30 * aAnim.z * w;
      q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); q = vec3(q.x * cy + q.z * sy, q.y, q.z * cy - q.x * sy); transformed = q + vec3(0.0, aJoint.y - aJoint.w * aAnim.z * w, aJoint.z); NORMAL_
    } else if (T_ > 6.5) { float w = max(position.y - 0.5, 0.0); transformed.x += sin(uTime * 9.0) * w * 0.35 * aAnim.y + sin(uTime * 2.3) * w * 0.10; }
  }
  #endif`;
const TURN = 'vec3 m = normal; m = vec3(m.x, m.y * c - m.z * s, m.y * s + m.z * c); m = vec3(m.x * cy + m.z * sy, m.y, m.z * cy - m.x * sy); vNormal = normalize(normalMatrix * (mat3(instanceMatrix) * m));';
const walker = () => { const m = lit('walk', { vPars: 'attribute vec4 aAnim; attribute vec4 aJoint;', vMove: MOVE.replace(/T_/g, 'vTag').replace('NORMAL_', TURN) }); return m; };
const walkShade = () => { const m = new THREE.MeshDepthMaterial(), t = { value: 0 }; m.onBeforeCompile = s => { s.uniforms.uTime = t; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; attribute vec4 aAnim; attribute vec4 aJoint; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MOVE.replace(/T_/g, 'color.w').replace('NORMAL_', '')); }; m.customProgramCacheKey = () => 'alf-walk-shade'; m.userData.t = t; return m; };
const COWS = ['#a8623a', '#8a4a2e', '#c98a58', '#5a4038'].map(lin);

export class Actors {
  constructor(root, M, fx) {
    this.root = root; this.M = M; this.fx = fx; this.pools = {}; this.meets = new Map(); this.ramps = new Map(); this.paddlers = new Map(); this.route = null; this.t = 0; this.low = false;
    this.walk = walker(); this.walkShade = walkShade(); this.fill();
    // soft round glow behind things worth picking up; it always faces you
    this.glowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uO: { value: 1 } },
      vertexShader: `varying vec2 vQ; void main() { vQ = position.xy; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0); float s = length(instanceMatrix[0].xyz); c.xyz *= 1.0 + 0.4 * s / max(length(c.xyz), 1.0); c.xy += position.xy * s * 2.0; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vQ; uniform float uO; ${FINISH} void main() { float d = 1.0 - min(length(vQ) * 2.0, 1.0); gl_FragColor = vec4(finish(vec3(1.35, 1.02, 0.42)), uO * d * d); }` });
    this.pool('halo', new THREE.PlaneGeometry(1, 1), this.glowMat, 40, false); this.pools.halo.mesh.receiveShadow = false; this.pools.halo.mesh.layers.set(SOFT); this.pools.halo.mesh.renderOrder = 8;
    // round shadow for phones
    const b = new Geo(); b.col([0.05, 0.07, 0.12]); for (let i = 0; i < 14; i++) { const u = i / 14 * TAU, v = (i + 1) / 14 * TAU; b.tri(0, 0, 0, Math.cos(v), 0, Math.sin(v), Math.cos(u), 0, Math.sin(u)); } const bg = b.build(), bc = bg.attributes.color; for (let i = 0; i < bc.count; i++) bc.setW(i, i % 3 ? 0 : 0.62);
    this.blobMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, fog: false }); this.pool('blob', bg, this.blobMat, 48, false); this.pools.blob.mesh.receiveShadow = false; this.pools.blob.mesh.renderOrder = 4;
  }
  // All models on the road, near and far version, in the detail of this level.
  fill() { for (const k in THINGS) { const T = THINGS[k], mat = T.mat === 'walk' ? this.walk : this.M[T.mat], max = T.max || 16; this.pool(k, thing(k), mat, max, T.shade !== false, JOINTS[k]); if (hasFar(k)) this.pool(k + '_far', thing(k, true), mat, max, T.shade !== false, JOINTS[k]); } }
  // 'high' | 'mid' | 'low': everything is made again in that detail.
  setQuality(q) {
    this.low = q === 'low'; if (q === LV.name) return; setLevel(q); for (const k in this.pools) if (k !== 'halo' && k !== 'blob') { const m = this.pools[k].mesh; this.root.remove(m); m.geometry.dispose(); m.dispose(); delete this.pools[k]; } this.fill(); this.clear();
  }
  pool(kind, geo, mat, cap, shade, joint) {
    const m = new THREE.InstancedMesh(geo, mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.name = kind;
    const a = joint ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) : null; if (a) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAnim', a); const j = new Float32Array(cap * 4); for (let i = 0; i < cap; i++) j.set(joint, i * 4); geo.setAttribute('aJoint', new THREE.InstancedBufferAttribute(j, 4)); m.customDepthMaterial = this.walkShade; }
    m.frustumCulled = false; m.castShadow = shade; m.receiveShadow = true; m.count = 0; m.visible = false; this.root.add(m); this.pools[kind] = { mesh: m, cap, n: 0, a };
  }
  put(kind, x, y, z, ry, s, col = WHITE, an = null, rx = 0, rz = 0) {
    const near = THINGS[kind]?.near, P = (near && Math.hypot(x - this.cx, z - this.cz) > near && this.pools[kind + '_far']) || this.pools[kind]; if (!P || P.n >= P.cap) return; _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x - this.ox, y, z - this.oz); if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    _m.compose(_p, _q, _s); P.mesh.instanceMatrix.array.set(_m.elements, P.n * 16); P.mesh.instanceColor.array.set(col, P.n * 3); if (P.a && an) P.a.array.set(an, P.n * 4); P.n++;
  }
  clear() { for (const m of [...this.meets.values(), ...this.paddlers.values()]) if (m) this.drop(m); this.meets.clear(); this.paddlers.clear(); for (const r of this.ramps.values()) { this.root.remove(r); r.geometry.dispose(); } this.ramps.clear(); }
  setRoute(r) { this.clear(); this.route = r; }
  drop(m) { this.root.remove(m.group); m.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  removeLeg(leg) { for (const [t, m] of this.paddlers) if (t.leg === leg) { if (m) this.drop(m); this.paddlers.delete(t); } for (const [t, m] of this.meets) if (t.leg === leg) { this.drop(m); this.meets.delete(t); } for (const [t, m] of this.ramps) if (t.leg === leg) { this.root.remove(m); m.geometry.dispose(); this.ramps.delete(t); } }

  // Fills all pools. v: { bike, camX, camZ, frustum, originX, originZ, night, slope }
  update(dt, v) {
    this.t += dt; const t = this.t, T = this.pools, fr = v.frustum; this.ox = v.originX; this.oz = v.originZ; this.cx = v.camX; this.cz = v.camZ; this.walkShade.userData.t.value = t; for (const k in T) T[k].n = 0;
    const far = this.low ? 230 : 330, day = 1 - v.night; this.glowMat.uniforms.uO.value = 0.75 - 0.2 * v.night; this.blobMat.opacity = 0.35 + 0.45 * day; let made = false;
    if (v.blob) { const b = v.bike; this.put('blob', b.x, b.y - (b.air || 0) + 0.03, b.z, b.heading, [0.52, 1, 1.35]); }
    for (const leg of this.route.legs) for (const o of leg.things) {
      const dx = o.x - v.camX, dz = o.z - v.camZ, d2 = dx * dx + dz * dz; if (d2 > far * far) continue; const d = Math.sqrt(d2);
      if (o._id === undefined) { o._id = hashString(String(o.id)); }
      const h = (o._id % 1000) / 1000, k = o.kind;
      if (o.gone) { if (o._seen) { o._seen = false; if (o.group === 'treat') this.fx.sparkle(o.x, o.y + (o.lift || 0) + 0.8, o.z, k === 'photo' ? [1, 1, 1] : [1, 0.86, 0.35], k === 'coin' ? 9 : 16); } continue; }
      if (k === 'meet') { if (!this.meets.has(o) && d < 260 && !made) { this.meets.set(o, this.meet(o)); made = true; } continue; }
      if (k === 'ford') { if (!this.paddlers.has(o) && d < 140 && !made) { const m = this.paddler(o, v); this.paddlers.set(o, m); made = !!m; } continue; }
      if (k === 'ramp') { if (!this.ramps.has(o) && d < 280 && !made) { this.ramps.set(o, this.ramp(o)); made = true; } continue; }
      _sph.center.set(o.x - v.originX, o.y + 1, o.z - v.originZ); _sph.radius = 4; if (!fr.intersectsSphere(_sph) && d > 25) continue; o._seen = true;
      if (k === 'coin') { const g = 1 + clamp((d - 25) / 95, 0, 1.3) * 1.5, y = o.y + (o.lift || 0) + 0.72 * (0.6 + 0.4 * g) + Math.sin(t * 2.4 + o.s * 0.35) * 0.07 * g; this.put('coin', o.x, y, o.z, t * 2.6 + o.s * 0.12, g); if (d > 14 && d < 210) this.glint(o, y, d, dt); if (this.low && d < 50) this.put('blob', o.x, o.y + 0.03, o.z, 0, 0.26); }
      else if (k === 'pothole') { if (d < 90) { this.put('rim', o.x, o.y + 0.005, o.z, o.heading, [o.data?.wide || 0.6, 1, o.data?.len || 0.8], ROAD_EDGE[leg.spec.road] || ROAD_EDGE.tarmac); } }
      else if (k === 'mud') { if (d < 90) this.put('clods', o.x, o.y, o.z, o.heading, [o.data?.wide || 1, 1, o.data?.len || 1.5]); }
      else if (k === 'can' || k === 'tools' || k === 'parcel') { const g = 1.25 * (1 + clamp((d - 25) / 95, 0, 1.3) * 0.9), y = o.y + 0.25 + 0.48 * g + Math.sin(t * 2 + h * 9) * 0.08 * g; this.put(k, o.x, y, o.z, t * 1.1 + h * 6, g); this.put('halo', o.x, y, o.z, 0, 0.9 * g + 0.12 * Math.sin(t * 2.2 + h * 9)); if (d > 14 && d < 230) this.glint(o, y + 0.25 * g, d, dt, 1.4); }
      else if (k === 'photo') { this.put('photo', o.x, this.route.height(o.x, o.z) - 0.05, o.z, o.heading + Math.PI - (o.data?.side || 1) * 0.35, 1.15); this.put('halo', o.x, o.y + 1.1, o.z, 0, 1.5 + 0.12 * Math.sin(t * 2.2)); if (d > 14 && d < 230) this.glint(o, o.y + 2.1, d, dt, 1.4); }
      else if (k === 'rock') { this.put('rock', o.x, o.y - 0.04, o.z, o.heading, (o.r || 0.42) / 0.42, onRoad(leg.spec.region, leg.spec.road)); if (this.low) this.put('blob', o.x, o.y + 0.03, o.z, 0, 0.75 * o.r / 0.42); }
      else if (k === 'log') this.put('log', o.x, o.y, o.z, o.heading, [o.data?.len || 3, 1, 1]);
      else if (k === 'branch') { const L = o.data?.len || 2.4; this.put('branch', o.x, o.y, o.z, o.heading + (h > 0.5 ? Math.PI : 0), [L, 1.15, 1.25], lin(REGIONS[leg.spec.region].leaf[leg.spec.region === 'pines' || leg.spec.region === 'snow' ? 'pine' : 'oak'])); }
      else if (k === 'cone') this.put('cone', o.x, o.y, o.z, h * 6, 1.05);
      else if (k === 'barrier') { const L = o.data?.len || 1.8; this.put('barrier', o.x, o.y, o.z, o.heading, [L, 1, 1]); this.put('feet', o.x, o.y, o.z, o.heading, [L * 0.82, 1, 1]); }
      else if (k === 'sheep' || k === 'cow') {
        const sp = Math.abs(o.v || 0), run = clamp(sp / 4, 0, 1); o._ph = (o._ph || h * 6) + dt * (sp * (k === 'cow' ? 3.2 : 4.6)); const seen = Math.hypot(o.x - v.bike.x, o.z - v.bike.z) < 34 + h * 16, graze = sp < 0.15 && !seen ? (Math.sin(t * 0.35 + h * 20) > -0.1 ? 1 : 0) : 0; o._nod = damp(o._nod || 0, graze, 2.2, dt); if (o._h === undefined) o._h = o.heading; o._h += wrapAngle(o.heading - o._h) * (1 - Math.exp(-7 * dt));
        const chew = o._nod * 0.06 * Math.sin(t * 5 + h * 9), hop = k === 'sheep' ? Math.abs(Math.sin(o._ph)) * 0.10 * run : Math.abs(Math.sin(o._ph)) * 0.03 * run;
        const look = seen && sp < 2 ? clamp(wrapAngle(Math.atan2(v.bike.x - o.x, v.bike.z - o.z) - o._h), k === 'cow' ? -0.6 : -0.95, k === 'cow' ? 0.6 : 0.95) : 0.25 * Math.sin(t * 0.4 + h * 30) * (1 - o._nod); o._look = damp(o._look || 0, look, 3, dt); o._st = damp(o._st || 0, sp > 0.15 ? 0.34 + run * 0.32 : 0, 6, dt);
        this.put(k, o.x, o.y + hop, o.z, o._h, o.scale || 1, k === 'cow' ? COWS[o._id % 4] : WHITE, [o._ph, o._st, o._nod * 0.95 + chew, o._look], 0, Math.sin(o._ph) * 0.025 * o._st); if (this.low) this.put('blob', o.x, o.y + 0.03, o.z, o._h, k === 'cow' ? [0.6, 1, 1.1] : [0.5, 1, 0.75]);
      } else if (k === 'tractor' || k === 'camper') {
        const sp = Math.abs(o.v || 0), b = 0.012 + 0.018 * clamp(sp / 5, 0, 1); o._tilt = v.slope ? v.slope(o) : 0; this.put(k, o.x, o.y + Math.sin(t * 17 + h) * b, o.z, o.heading, 1, WHITE, null, -o._tilt, Math.sin(t * 6.1) * 0.008); if (this.low) this.put('blob', o.x, o.y + 0.03, o.z, o.heading, [1.4, 1, k === 'camper' ? 3.6 : 2.6]);
        if (k === 'tractor' && d < 120) { o._sm = (o._sm || 0) + dt; if (o._sm > 0.3) { o._sm = 0; const s = Math.sin(o.heading), c = Math.cos(o.heading); this.fx.smoke(o.x + s * 0.95 + c * 0.28, o.y + 2.15, o.z + c * 0.95 - s * 0.28, [0.72, 0.72, 0.74], 0.35); } if (sp > 1 && leg.spec.road !== 'tarmac' && Math.random() < dt * 9) this.fx.puff(o.x - Math.sin(o.heading) * 0.8, o.y, o.z - Math.cos(o.heading) * 0.8, 0, 0, [0.78, 0.68, 0.52], 1); }
      }
    }
    for (const [o, m] of this.meets) { if (!this.route.legs.includes(o.leg)) { this.drop(m); this.meets.delete(o); continue; } this.moveMeet(o, m, dt, v); }
    for (const [o, m] of this.paddlers) if (m) this.movePaddler(o, m, dt, v);
    for (const k in T) { const P = T[k], m = P.mesh; m.count = P.n; m.visible = P.n > 0; if (!P.n) continue; m.position.set(this.ox, 0, this.oz); for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3], [P.a, 4]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, P.n * w); a.needsUpdate = true; } }
  }
  // Now and then a star of light runs along the treats, from one to the next, so a row of them leads your eye.
  glint(o, y, d, dt, big = 1) {
    const p = (this.t * 0.42 - o.s * 0.011 + (big > 1 ? 0.5 : 0)) % 1, q = p < 0 ? p + 1 : p; if (o._gl !== undefined && q < o._gl && dt > 0 && o._gl - q > 0.5) { const s = (0.5 + d * 0.011) * big; this.fx.add({ x: o.x, y: y + 0.12, z: o.z, vy: 0.25, r: 1, g: 0.96, b: 0.76, life: 0.6, s0: s * 0.5, s1: s * 1.5, a: 1, star: 1, glow: 1 }); } o._gl = q;
  }
  // ---- somebody in a lay-by. Made in pieces, one per frame: what stands there, then the people (body, head, arms), so nothing stutters.
  meet(o) {
    const id = o._id, L = LOOKS[o.data?.id] || { body: o.data?.body || 'person', p: { coat: ['#4f7fae', '#d9603f', '#5f8f6a', '#c9862f'][id % 4], hair: ['#5a3e2e', '#c9723c', '#2a2020', '#e0b050'][(id >> 3) % 4], hs: ['short', 'messy', 'long', 'bun', 'curly', 'bob'][(id >> 8) % 6], top: ['jacket', 'knit', 'shirt', 'coat'][(id >> 6) % 4], skin: (id >> 5) % 6 } };
    const G = new THREE.Group(), M = this.M, m = { L, group: G, who: null, twin: null, wave: 0, turn: 0, look: 0, h: (id % 100) / 16, todo: [] }, side = id % 2 ? 1 : -1, x = o.x, z = o.z;
    const still = (px, py, pz, ry, fn, rz = 0) => m.todo.push(() => { const s = new THREE.Mesh(make(fn), M.solid); s.position.set(px, py, pz); s.rotation.set(0, ry, rz); s.castShadow = s.receiveShadow = true; G.add(s); });
    if (L.body === 'person_van') still(side * 3.3, 0, -1.1, Math.PI / 2 * -side, g => (L.camper ? camper(g, '#fbf4e2', '#4f9db5') : van(g, ...(L.van || ['#4f9db5', '#fbf4e2'])))); else if (L.body === 'person_bike') { const [c, kind, miss] = L.bike || ['#3f7fae', 'small']; still(side * 1.35, 0, 0.1, Math.PI / 2 * -side + 0.35, g => motorbike(g, c, { kind, miss }), 0.12); if (miss) still(side * 0.55, 0, 0.75, 0.4, g => engineParts(g, miss)); } else if (L.body === 'stall') still(0, 0, 0.75, 0, g => stall(g, L.stall || ['#e2733f', '#fbf4e2', 'lemon']));
    if (L.extra && EXTRAS[L.extra]) { const mid = L.extra === 'shelter' || L.extra === 'picnic'; still(mid ? 0 : -side * 1.25, 0, L.extra === 'shelter' ? -0.1 : L.extra === 'blanket' ? 0.9 : mid ? 0 : 0.15, L.extra === 'bicycle' ? 1.2 : 0, EXTRAS[L.extra]); }
    const some = (look, key, px, pz, y = 0) => { const w = new Figure(look, M.solid, { h: key === 'twin' ? 1.7 : 0 }).place(px, y, pz); G.add(w.group); m.todo.push(...w.steps); m[key] = w; };
    if (L.p) { some(L.p, 'who', 0, L.body === 'stall' ? -0.15 : L.extra === 'shelter' ? 0.35 : 0, L.body === 'stall' && L.p.h < 0.8 ? 0.3 : 0); if (L.body === 'stall' && L.p.h < 0.8) still(0, 0, -0.15, 0, g => { g.surf('planks').col('#b98d5c'); g.rbox(0, 0, 0, 0.62, 0.30, 0.42, 0.012); }); if (L.twin) some(L.twin, 'twin', side * -0.85, 0.2); }
    const y = this.route.height(x, z); G.position.set(x, y, z); G.rotation.y = o.heading; this.root.add(G); m.y = y; return m;
  }
  moveMeet(o, m, dt, v) {
    if (m.todo.length) m.todo.shift()();
    const dx = v.bike.x - o.x, dz = v.bike.z - o.z, d = Math.hypot(dx, dz), face = wrapAngle(Math.atan2(dx, dz) - o.heading), near = d < 70 && !o.gone; m.group.visible = Math.hypot(o.x - v.camX, o.z - v.camZ) < 270;
    // first the eyes and the head, then slowly the rest of the body
    m.turn = damp(m.turn, near ? clamp(face, -1.35, 1.35) : 0, 2.2, dt); m.look = damp(m.look, near ? clamp(wrapAngle(face - m.turn), -0.95, 0.95) : 0, 7, dt); m.wave = damp(m.wave, near && d > 5 ? 1 : 0, 4, dt); const t = this.t + m.h;
    for (const w of [m.who, m.twin]) if (w) w.pose(t, { turn: m.turn, look: m.look, wave: m.wave, near, talk: near && d < 12, jump: w.h ? 1.6 : 1 });
    const b = m.L.body; if (b === 'sheep' || b === 'dog' || b === 'goat') { const low = Math.sin(t * 0.5) > 0.4, dog = b === 'dog'; m.nod = damp(m.nod || 0, !dog && !near && low ? 1 : 0, 2.2, dt); this.put(b, o.x, m.y + (b === 'goat' && m.L.extra ? 0.76 : 0) + (dog ? Math.abs(Math.sin(t * 7)) * 0.05 * m.wave : 0), o.z, o.heading + m.turn * (b === 'goat' ? 0.3 : 0.7), dog ? 1.25 : 1.05, WHITE, [0, 0, m.nod * (b === 'goat' ? 0.55 : 0.95) + 0.03 * Math.sin(t * 5) * m.nod, clamp(m.look + m.turn * (b === 'goat' ? 0.7 : 0.3), -1.1, 1.1)]); }
  }
  // ---- now and then somebody sits on a stone by a ford, feet in the water. Only to look at: no stop, no button. Not at night, in the rain, or where it freezes
  paddler(o, v) {
    const w = o.data?.stream, R = this.route, h = hashString(`${o.leg.spec.key} ford`); if (!w || h % 5 > 1 || v.night > 0.4 || ['rain', 'snow'].includes(o.leg.spec.weather) || o.leg.spec.region === 'snow') return null;
    const P = w.pts, mid = w.mid ?? P.length >> 1, L = {};
    for (let k = 0; k < 16; k++) {
      const i = mid + (((h >>> 3) + k) % 2 ? 0 : -1), a = P[i], b = P[i + 1]; if (!a || !b) continue; const near = i === mid ? a : b, far = i === mid ? b : a, u = 0.55 + 0.4 * (((h >>> 5) + k * 3) % 8) / 8, cx = near.x + (far.x - near.x) * u, cz = near.z + (far.z - near.z) * u, l = near.y + (far.y - near.y) * u;
      const len = Math.hypot(far.x - near.x, far.z - near.z), s = (k >> 1) % 2 ? 1 : -1, nx = -(far.z - near.z) / len * s, nz = (far.x - near.x) / len * s; let q = 0.6; while (q < 9 && R.height(cx + nx * q, cz + nz * q) < l) q += 0.1; if (q >= 9 || q < 0.9) continue;
      const x = cx + nx * (q + 0.12), z = cz + nz * (q + 0.12), y = R.height(x, z), tx = x - nx * 0.52, tz = z - nz * 0.52; if (y > l + 0.22 || R.height(tx, tz) > l - 0.03) continue;                  // the bank must be low, and the feet must get wet
      R.locate(x, z, L); if (L.dist - L.halfWidth < 4 || (R.solidsNear?.(x, z, []) || []).some(t => Math.hypot(t.x - x, t.z - z) < t.r + 0.9)) continue;
      const G = new THREE.Group(), look = PADDLERS[(h >>> 7) % PADDLERS.length], m = { group: G, who: new Figure({ ...look, sit: 0.43 }, this.M.solid, { h: (h % 100) / 16 }), todo: [], x, z, l, feet: [tx, tz], nx, nz, wave: 0, look: 0, kick: 1 }, H = look.h || 1, g0 = y - l;
      m.who.place(0, -0.06 - 0.37 * H, 0); G.add(m.who.group); m.todo.push(() => { const q = new THREE.Mesh(make(g => { const top = 0.43 * H - 0.02; g.surf('stone').col('#a9a294'); stone(g, 0, (g0 - 0.15 + top) / 2, -0.10, 0.36, (top - g0 + 0.15) / 2 + 0.03, 0.34, h % 9); for (const e of [0, 1]) g.in(0.62 + e * 0.17, g0 - 0.01, -0.22 + e * 0.05, 0.3 - e * 0.5, () => { g.surf('leather').col(look.boot || '#5a4636'); g.rbox(0, 0, 0.03, 0.10, 0.08, 0.26, 0.03); g.lathe(0, 0.05, -0.05, [[0.050, 0], [0.054, 0.10], [0.060, 0.17], [0.046, 0.17]], N(10, 8, 6)); }); }), this.M.solid); q.castShadow = q.receiveShadow = true; G.add(q); }, ...m.who.steps);
      G.position.set(x, l, z); G.rotation.y = Math.atan2(-nx, -nz); this.root.add(G); return m;
    }
    return null;
  }
  movePaddler(o, m, dt, v) {
    if (m.todo.length) m.todo.shift()(); const dx = v.bike.x - m.x, dz = v.bike.z - m.z, d = Math.hypot(dx, dz), near = d < 45, face = wrapAngle(Math.atan2(dx, dz) - m.group.rotation.y); m.group.visible = Math.hypot(m.x - v.camX, m.z - v.camZ) < 220;
    m.look = damp(m.look, near ? clamp(face, -1.15, 1.15) : 0, 5, dt); m.wave = damp(m.wave, near && d > 5 ? 1 : 0, 4, dt); m.who.pose(this.t + m.who.h, { look: m.look, wave: m.wave, near, jump: 0 });
    if (dt > 0 && d < 60 && (m.kick -= dt) < 0) { m.kick = 0.9 + Math.random() * 1.6; const e = Math.random() < 0.5 ? 0.12 : -0.12, x = m.feet[0] + m.nz * e, z = m.feet[1] - m.nx * e; if (!plop(x, z, 0.10)) this.fx.ring(x, m.l + 0.02, z, 0.8, 1.4, 0.35); }   // toes make rings: real waves near you, drawn ones further away
  }
  // ---- a ramp of planks on a bed of earth, exactly the shape you ride on
  ramp(o) {
    const D = o.data, g = new Geo(), L = D.up + D.top + D.down, n = 14, w = D.wide / 2, R = REGIONS[o.leg.spec.region], earth = shadeOf(R.road.dirt, 1), side = shadeOf(R.verge, 1), cols = [-w - 1.15, -w, -w * 0.34, w * 0.34, w, w + 1.15], sn = Math.sin(o.heading), cs = Math.cos(o.heading), y0 = o.y, lipA = D.up + D.top;
    const H = (al, ac) => this.route.height(o.x + sn * al - cs * ac, o.z + cs * al + sn * ac) - y0, P = []; for (let i = 0; i <= n; i++) { const al = -L / 2 + 0.02 + (L - 0.04) * i / n; P.push(cols.map((ac, j) => [-ac, H(al, ac) + (j === 0 || j === 5 || i === 0 || i === n ? -0.03 : 0.012), al])); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const top = j > 0 && j < 4; g.surf(top ? 'soil' : 'grass').col(top ? earth : side); const [a, b, c, d] = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]]; g.quad(a, b, c, d); }
    // the deck: planks across, each on the height of the ground there, on two beams
    const m = Math.round(lipA / N(0.27, 0.42, 0.7)), dl = (lipA - 0.06) / m; for (let i = 0; i < m; i++) {
      const a0 = -L / 2 + 0.05 + i * dl, a1 = a0 + dl - 0.016, stripe = i % 6 === 3, c = shadeOf(stripe ? '#fbf0d2' : '#b98850', 0.86 + 0.28 * rnd(i, 3)), out = LV.d ? 0.05 * (rnd(i, 4) - 0.3) : 0, X = w + 0.02 + out, th = 0.045, e = LV.d ? 0.012 : 0, lift = 0.034, y = (al, x) => H(al, clamp(x, -w + 0.02, w - 0.02)) + lift, V = (x, al, q = 0) => [x, y(al, -x) - q, al];
      g.surf(stripe ? 'paint' : 'wood').col(c); const A = [V(-X + e, a0 + e), V(-X + e, a1 - e), V(X - e, a1 - e), V(X - e, a0 + e)], B = [V(-X, a0, e), V(-X, a1, e), V(X, a1, e), V(X, a0, e)]; g.quad(...A); if (e) for (let k = 0; k < 4; k++) g.quad(B[k], B[(k + 1) % 4], A[(k + 1) % 4], A[k]); const C = B.map(p => [p[0], p[1] - th, p[2]]); for (let k = 0; k < 4; k++) if (LV.d || k % 2 === 0) g.quad(C[k], C[(k + 1) % 4], B[(k + 1) % 4], B[k]);
      if (LV.d > 1) { g.surf('metal').col('#5a5148'); for (const x of [-X + 0.12, X - 0.12]) { const p = V(x, (a0 + a1) / 2); g.cyl(p[0], p[1] - 0.002, p[2], 0.016, 0.013, 0.006, 6); } }
    }
    const lip = -L / 2 + D.up, iy = H(lip, w * 0.34) + 0.035; g.surf('wood').col('#8a6646'); for (const s of [1, -1]) { const x = s * (w + 0.07), pts = Array.from({ length: 7 }, (_, i) => { const al = -L / 2 + 0.05 + (lipA - 0.08) * i / 6; return [x, H(al, s * -(w - 0.02)) - 0.045, al]; }); pipe(g, pts, 0.055, 4, true); for (const q of [0.55, 0.98]) { const al = -L / 2 + lipA * q - 0.05, hy = H(al, s * -(w - 0.02)), h1 = Math.min(0.9, D.high * 0.9); g.rbox(x, hy - 0.05 - h1, al, 0.10, h1, 0.10, 0.015); } }
    // flags at the lip, so you see it coming
    for (const s of [1, -1]) { const x = s * (w + 0.12); g.surf('wood').col('#fbf4e2'); g.rbox(x, iy - 0.8, lip, 0.055, 2.05, 0.055, 0.012); g.surf('paint').col('#f0c544'); g.lathe(x, iy + 1.25, lip, [[0.04, 0], [0.045, 0.03], [0.02, 0.06], [0, 0.065]], N(9, 7, 5)); g.surf('cloth').col('#e2583e'); const k = N(6, 4, 1), W = i => [x + s * (0.03 + 0.55 * i / k), Math.sin(i / k * 5) * 0.045 * i / k], T = i => 0.20 * (1 - i / k); for (let i = 0; i < k; i++) { const [xa, za] = W(i), [xb, zb] = W(i + 1), q = [[xa, iy + 1.02 - T(i), lip + za], [xb, iy + 1.02 - T(i + 1), lip + zb], [xb, iy + 1.02 + T(i + 1), lip + zb], [xa, iy + 1.02 + T(i), lip + za]]; g.quad(...q); g.quad(...q.slice().reverse()); } }
    const q = new THREE.Mesh(g.build(), this.M.solid); q.position.set(o.x, y0, o.z); q.rotation.y = o.heading; q.castShadow = true; q.receiveShadow = true; this.root.add(q); return q;
  }
}
// Rocks on the road must stand out from it: clearly paler than a dark road, clearly darker than a pale one (sand, snow, light gravel).
const _rocks = {}, light = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function onRoad(region, road) {
  return _rocks[region + road] ||= (() => { const P = REGIONS[region], stone = lin(P.rock), way = lin(P.road[road] || P.road.tarmac), L = light(way), want = L < 0.36 ? Math.max(0.58, L * 2.0) : L * 0.34, k = want / light(stone); return stone.map((v, i) => { const c = v * k, grey = want * [1.08, 1, 0.78][i]; return Math.min(0.92, k > 1 ? c + (grey - c) * 0.45 : c); }); })();
}
const ROAD_EDGE = { tarmac: lin('#6e6d72'), gravel: lin('#a89a86'), dirt: lin('#8a6a4c') };
// What lies beside Walter's bike: its own engine, or its seat, on a cloth with tools.
function engineParts(g, miss) {
  g.surf('cloth').col('#6f8fae'); g.rbox(0, 0.004, 0, 0.75, 0.012, 0.55, 0.004); g.surf('metal').col('#9a9ea5'); if (miss === 'engine') { g.rbox(-0.05, 0.02, 0, 0.30, 0.20, 0.24, 0.04); for (let i = 0; i < 5; i++) { g.col(i % 2 ? '#7a7e85' : '#a9adb3'); g.rbox(-0.05, 0.20 + i * 0.028, 0, i % 2 ? 0.15 : 0.19, 0.03, i % 2 ? 0.13 : 0.17, 0.006); } } else { g.surf('leather').col('#33292a'); g.rbox(-0.05, 0.02, 0, 0.55, 0.11, 0.25, 0.05); }
  g.surf('metal').col('#c9ccd1'); for (let i = 0; i < 3; i++) g.in(0.24 + i * 0.05, 0.024, 0.08 - i * 0.02, 0.15 * i, () => { g.rbox(0, 0, 0, 0.018, 0.007, 0.16 + 0.03 * i, 0.003); g.cyl(0, 0, 0.09 + 0.015 * i, 0.020, 0.020, 0.008, 7); });
}
