// Things on and beside the road: treats, trouble, animals, slow traffic, people in lay-bys. Refilled every frame from the live legs.
import * as THREE from 'three';
import { THINGS, LOOKS, EXTRAS, person, arm, van, camper, smallBike, stall } from './actor-models.js';
import { Geo, lin, make } from './geo.js';
import { REGIONS } from './palettes.js';
import { hashString, hash2, clamp, damp, wrapAngle, TAU } from '../core/math.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _sph = new THREE.Sphere(), WHITE = [1, 1, 1];
const MAXN = { coin: 90, halo: 40, blob: 48, cone: 40, sheep: 30, cow: 16 };
const COWS = ['#a8623a', '#8a4a2e', '#c98a58', '#5a4038'].map(lin);

export class Actors {
  constructor(root, M, fx) {
    this.root = root; this.M = M; this.fx = fx; this.pools = {}; this.meets = new Map(); this.ramps = new Map(); this.route = null; this.t = 0; this.low = false;
    for (const k in THINGS) if (THINGS[k].fn) this.pool(k, make(THINGS[k].fn), M[THINGS[k].mat], THINGS[k].mat === 'actor');
    // soft round glow behind things worth picking up; it always faces you
    this.glowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uO: { value: 1 } },
      vertexShader: `varying vec2 vQ; void main() { vQ = position.xy; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0); float s = length(instanceMatrix[0].xyz); c.xyz *= 1.0 + 0.4 * s / max(length(c.xyz), 1.0); c.xy += position.xy * s * 2.0; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vQ; uniform float uO; void main() { float d = 1.0 - min(length(vQ) * 2.0, 1.0); gl_FragColor = vec4(1.0, 0.90, 0.58, uO * d * d); }` });
    this.pool('halo', new THREE.PlaneGeometry(1, 1), this.glowMat, false); this.pools.halo.mesh.castShadow = false; this.pools.halo.mesh.renderOrder = 8;
    // round shadow for phones
    const b = new Geo(); b.col([0.05, 0.07, 0.12]); for (let i = 0; i < 14; i++) { const u = i / 14 * TAU, v = (i + 1) / 14 * TAU; b.tri(0, 0, 0, Math.cos(v), 0, Math.sin(v), Math.cos(u), 0, Math.sin(u)); } const bg = b.build(), bc = bg.attributes.color; for (let i = 0; i < bc.count; i++) bc.setW(i, i % 3 ? 0 : 0.62);
    this.blobMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, fog: false }); this.pool('blob', bg, this.blobMat, false); this.pools.blob.mesh.castShadow = false; this.pools.blob.mesh.receiveShadow = false; this.pools.blob.mesh.renderOrder = 4;
  }
  pool(kind, geo, mat, anim) {
    const cap = MAXN[kind] || 16, m = new THREE.InstancedMesh(geo, mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    const a = anim ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) : null; if (a) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAnim', a); }
    m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.count = 0; m.visible = false; this.root.add(m); this.pools[kind] = { mesh: m, cap, n: 0, a };
  }
  put(kind, x, y, z, ry, s, col = WHITE, an = null, rx = 0, rz = 0) {
    const P = this.pools[kind]; if (!P || P.n >= P.cap) return; _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x - this.ox, y, z - this.oz); if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    _m.compose(_p, _q, _s); P.mesh.instanceMatrix.array.set(_m.elements, P.n * 16); P.mesh.instanceColor.array.set(col, P.n * 3); if (P.a && an) P.a.array.set(an, P.n * 4); P.n++;
  }
  clear() { for (const m of this.meets.values()) this.drop(m); this.meets.clear(); for (const r of this.ramps.values()) { this.root.remove(r); r.geometry.dispose(); } this.ramps.clear(); }
  setRoute(r) { this.clear(); this.route = r; }
  drop(m) { this.root.remove(m.group); m.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  removeLeg(leg) { for (const [t, m] of this.meets) if (t.leg === leg) { this.drop(m); this.meets.delete(t); } for (const [t, m] of this.ramps) if (t.leg === leg) { this.root.remove(m); m.geometry.dispose(); this.ramps.delete(t); } }

  // Fills all pools. v: { bike, camX, camZ, frustum, originX, originZ, night, slope }
  update(dt, v) {
    this.t += dt; const t = this.t, T = this.pools, fr = v.frustum; this.ox = v.originX; this.oz = v.originZ; for (const k in T) T[k].n = 0;
    const far = this.low ? 230 : 330, day = 1 - v.night; this.glowMat.uniforms.uO.value = 0.75 - 0.2 * v.night; this.blobMat.opacity = 0.35 + 0.45 * day; let made = false;
    if (v.blob) { const b = v.bike; this.put('blob', b.x, b.y - (b.air || 0) + 0.03, b.z, b.heading, [0.52, 1, 1.35]); }
    for (const leg of this.route.legs) for (const o of leg.things) {
      const dx = o.x - v.camX, dz = o.z - v.camZ, d2 = dx * dx + dz * dz; if (d2 > far * far) continue; const d = Math.sqrt(d2);
      if (o._id === undefined) { o._id = hashString(String(o.id)); }
      const h = (o._id % 1000) / 1000, k = o.kind;
      if (o.gone) { if (o._seen) { o._seen = false; if (o.group === 'treat') this.fx.sparkle(o.x, o.y + (o.lift || 0) + 0.8, o.z, k === 'photo' ? [1, 1, 1] : [1, 0.86, 0.35], k === 'coin' ? 9 : 16); } continue; }
      if (k === 'meet') { if (!this.meets.has(o) && d < 260 && !made) { this.meets.set(o, this.meet(o)); made = true; } continue; }
      if (k === 'ramp') { if (!this.ramps.has(o) && d < 280 && !made) { this.ramps.set(o, this.ramp(o)); made = true; } continue; }
      _sph.center.set(o.x - v.originX, o.y + 1, o.z - v.originZ); _sph.radius = 4; if (!fr.intersectsSphere(_sph) && d > 25) continue; o._seen = true;
      if (k === 'coin') { const g = 1 + clamp((d - 25) / 95, 0, 1.3) * 1.5, y = o.y + (o.lift || 0) + 0.72 * (0.6 + 0.4 * g) + Math.sin(t * 2.4 + o.s * 0.35) * 0.07 * g; this.put('coin', o.x, y, o.z, t * 2.6 + o.s * 0.12, g); if (d > 14 && d < 210) this.glint(o, y, d, dt); if (this.low && d < 50) this.put('blob', o.x, o.y + 0.03, o.z, 0, 0.26); }
      else if (k === 'can' || k === 'tools' || k === 'parcel') { const g = 1.25 * (1 + clamp((d - 25) / 95, 0, 1.3) * 0.9), y = o.y + 0.25 + 0.48 * g + Math.sin(t * 2 + h * 9) * 0.08 * g; this.put(k, o.x, y, o.z, t * 1.1 + h * 6, g); this.put('halo', o.x, y, o.z, 0, 0.9 * g + 0.12 * Math.sin(t * 2.2 + h * 9)); if (d > 14 && d < 230) this.glint(o, y + 0.25 * g, d, dt, 1.4); }
      else if (k === 'photo') { this.put('photo', o.x, this.route.height(o.x, o.z) - 0.05, o.z, o.heading + Math.PI - (o.data?.side || 1) * 0.35, 1.15); this.put('halo', o.x, o.y + 1.1, o.z, 0, 1.5 + 0.12 * Math.sin(t * 2.2)); if (d > 14 && d < 230) this.glint(o, o.y + 2.1, d, dt, 1.4); }
      else if (k === 'rock') { const R = REGIONS[leg.spec.region].rock; this.put('rock', o.x, o.y - 0.04, o.z, o.heading, (o.r || 0.42) / 0.42, lin(R)); if (this.low) this.put('blob', o.x, o.y + 0.03, o.z, 0, 0.75 * o.r / 0.42); }
      else if (k === 'log') this.put('log', o.x, o.y, o.z, o.heading, [o.data?.len || 3, 1, 1]);
      else if (k === 'branch') { const L = o.data?.len || 2.4; this.put('branch', o.x, o.y, o.z, o.heading + (h > 0.5 ? Math.PI : 0), [L, 1.15, 1.25], lin(REGIONS[leg.spec.region].leaf[leg.spec.region === 'pines' || leg.spec.region === 'snow' ? 'pine' : 'oak'])); }
      else if (k === 'cone') this.put('cone', o.x, o.y, o.z, h * 6, 1.05);
      else if (k === 'barrier') { const L = o.data?.len || 1.8; this.put('barrier', o.x, o.y, o.z, o.heading, [L, 1, 1]); this.put('feet', o.x, o.y, o.z, o.heading, [L * 0.82, 1, 1]); }
      else if (k === 'sheep' || k === 'cow') {
        const sp = Math.abs(o.v || 0), run = clamp(sp / 4, 0, 1); o._ph = (o._ph || h * 6) + dt * (sp * (k === 'cow' ? 3.2 : 4.6)); const seen = Math.hypot(o.x - v.bike.x, o.z - v.bike.z) < 34 + h * 16, graze = sp < 0.15 && !seen ? (Math.sin(t * 0.35 + h * 20) > -0.1 ? 1 : 0) : 0; o._nod = damp(o._nod || 0, graze, 2.2, dt); if (o._h === undefined) o._h = o.heading; o._h += wrapAngle(o.heading - o._h) * (1 - Math.exp(-7 * dt));
        const chew = o._nod * 0.06 * Math.sin(t * 5 + h * 9), hop = k === 'sheep' ? Math.abs(Math.sin(o._ph)) * 0.10 * run : Math.abs(Math.sin(o._ph)) * 0.03 * run;
        this.put(k, o.x, o.y + hop, o.z, o._h, o.scale || 1, k === 'cow' ? COWS[o._id % 4] : WHITE, [o._ph, sp > 0.15 ? 0.32 + run * 0.35 : 0, o._nod * (k === 'cow' ? 0.95 : 1.1) + chew, 0]); if (this.low) this.put('blob', o.x, o.y + 0.03, o.z, o._h, k === 'cow' ? [0.6, 1, 1.1] : [0.5, 1, 0.75]);
      } else if (k === 'tractor' || k === 'camper') {
        const sp = Math.abs(o.v || 0), b = 0.012 + 0.018 * clamp(sp / 5, 0, 1); o._tilt = v.slope ? v.slope(o) : 0; this.put(k, o.x, o.y + Math.sin(t * 17 + h) * b, o.z, o.heading, 1, WHITE, null, -o._tilt, Math.sin(t * 6.1) * 0.008); if (this.low) this.put('blob', o.x, o.y + 0.03, o.z, o.heading, [1.4, 1, k === 'camper' ? 3.6 : 2.6]);
        if (k === 'tractor' && d < 120) { o._sm = (o._sm || 0) + dt; if (o._sm > 0.3) { o._sm = 0; const s = Math.sin(o.heading), c = Math.cos(o.heading); this.fx.smoke(o.x + s * 0.95 + c * 0.28, o.y + 2.15, o.z + c * 0.95 - s * 0.28, [0.72, 0.72, 0.74], 0.35); } if (sp > 1 && leg.spec.road !== 'tarmac' && Math.random() < dt * 9) this.fx.puff(o.x - Math.sin(o.heading) * 0.8, o.y, o.z - Math.cos(o.heading) * 0.8, 0, 0, [0.78, 0.68, 0.52], 1); }
      }
    }
    for (const [o, m] of this.meets) { if (!this.route.legs.includes(o.leg)) { this.drop(m); this.meets.delete(o); continue; } this.moveMeet(o, m, dt, v); }
    for (const k in T) { const P = T[k], m = P.mesh; m.count = P.n; m.visible = P.n > 0; if (!P.n) continue; m.position.set(this.ox, 0, this.oz); for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3], [P.a, 4]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, P.n * w); a.needsUpdate = true; } }
  }
  // Now and then a star of light runs along the treats, from one to the next, so a row of them leads your eye.
  glint(o, y, d, dt, big = 1) {
    const p = (this.t * 0.42 - o.s * 0.011 + (big > 1 ? 0.5 : 0)) % 1, q = p < 0 ? p + 1 : p; if (o._gl !== undefined && q < o._gl && dt > 0 && o._gl - q > 0.5) { const s = (0.5 + d * 0.011) * big; this.fx.add({ x: o.x, y: y + 0.12, z: o.z, vy: 0.25, r: 1, g: 0.96, b: 0.76, life: 0.6, s0: s * 0.5, s1: s * 1.5, a: 1, star: 1, glow: 1 }); } o._gl = q;
  }
  // ---- somebody in a lay-by
  meet(o) {
    const L = LOOKS[o.data?.id] || { body: o.data?.body || 'person', p: { coat: ['#4f7fae', '#d9603f', '#5f8f6a', '#c9862f'][o._id % 4], hair: ['#5a3e2e', '#c9723c', '#2a2020', '#e0b050'][(o._id >> 3) % 4], skin: (o._id >> 5) % 6, long: !!(o._id & 256) } };
    const G = new THREE.Group(), g = new Geo(), M = this.M, m = { L, group: G, who: null, arm: null, twin: null, wave: 0, turn: 0, h: (o._id % 100) / 16 }, side = o._id % 2 ? 1 : -1;
    if (L.body === 'person_van') g.in(side * 3.3, 0, -1.1, Math.PI / 2 * -side, () => (L.camper ? camper(g, '#fbf4e2', '#4f9db5') : van(g, ...(L.van || ['#4f9db5', '#fbf4e2'])))); else if (L.body === 'person_bike') g.in(side * 1.35, 0, 0.1, Math.PI / 2 * -side + 0.35, () => smallBike(g, L.bike || '#3f7fae'), 1, 0, 0.12); else if (L.body === 'stall') g.in(0, 0, 0.75, 0, () => stall(g, L.stall || ['#e2733f', '#fbf4e2', 'lemon']));
    if (L.extra && EXTRAS[L.extra]) g.in(L.extra === 'shelter' ? 0 : -side * 1.25, 0, L.extra === 'shelter' ? -0.1 : 0.15, L.extra === 'bicycle' ? 1.2 : 0, () => EXTRAS[L.extra](g));
    if (g.tris) { const s = new THREE.Mesh(g.build(), M.solid); s.castShadow = s.receiveShadow = true; G.add(s); }
    const some = look => { const w = new THREE.Group(), b = new THREE.Mesh(make(q => person(q, look)), M.solid), a = new THREE.Mesh(make(q => arm(q, look)), M.solid), s = look.h || 1; b.castShadow = true; a.position.set(-0.21 * s, 1.33 * s, 0); a.scale.setScalar(s); w.add(b, a); w.userData.arm = a; G.add(w); return w; };
    if (L.p && L.body !== 'sheep' && L.body !== 'dog' && L.body !== 'goat') { m.who = some(L.p); if (L.body === 'stall') { m.who.position.z = -0.15; if (L.p.h < 0.8) m.who.userData.y = 0.3; } if (L.twin) { m.twin = some(L.twin); m.twin.position.set(side * -0.85, 0, 0.2); } }
    const y = this.route.height(o.x, o.z); G.position.set(o.x, y, o.z); G.rotation.y = o.heading; this.root.add(G); m.y = y; return m;
  }
  moveMeet(o, m, dt, v) {
    const dx = v.bike.x - o.x, dz = v.bike.z - o.z, d = Math.hypot(dx, dz), face = clamp(wrapAngle(Math.atan2(dx, dz) - o.heading), -1.35, 1.35), near = d < 70 && !o.gone; m.group.visible = Math.hypot(o.x - v.camX, o.z - v.camZ) < 270;
    m.turn = damp(m.turn, near ? face : 0, 3, dt); m.wave = damp(m.wave, near && d > 5 ? 1 : 0, 4, dt); const t = this.t + m.h;
    for (const w of [m.who, m.twin]) if (w) { w.rotation.y = m.turn; w.position.y = (w.userData.y || 0) + Math.abs(Math.sin(t * 4.5)) * 0.05 * m.wave * (w === m.twin ? 1.6 : 1) + Math.sin(t * 1.7) * 0.004; const a = w.userData.arm; a.rotation.z = -m.wave * (2.55 + Math.sin(t * 9) * 0.32) - 0.12; a.rotation.x = Math.sin(t * 1.3) * 0.04; }
    const b = m.L.body; if (b === 'sheep' || b === 'dog' || b === 'goat') { const sit = Math.sin(t * 0.5) > 0.4; this.put(b, o.x, m.y + (b === 'dog' ? Math.abs(Math.sin(t * 7)) * 0.05 * m.wave : 0), o.z, o.heading + m.turn * 0.8, b === 'dog' ? 1.25 : 1.05, WHITE, [0, 0, b !== 'dog' && !near && sit ? 1 : 0, 0]); }
  }
  // ---- a ramp of earth and planks, exactly the shape you ride on
  ramp(o) {
    const D = o.data, g = new Geo(), L = D.up + D.top + D.down, n = 14, w = D.wide / 2, R = REGIONS[o.leg.spec.region], earth = lin(R.road.dirt), side = lin(R.verge), cols = [-w - 1.15, -w, -w * 0.34, w * 0.34, w, w + 1.15], sn = Math.sin(o.heading), cs = Math.cos(o.heading), y0 = o.y, pos = [];
    for (let i = 0; i <= n; i++) { const al = -L / 2 + 0.02 + (L - 0.04) * i / n; pos.push(cols.map((ac, j) => { const x = o.x + sn * al - cs * ac, z = o.z + cs * al + sn * ac; return [-ac, this.route.height(x, z) - y0 + (j === 0 || j === 5 || i === 0 || i === n ? -0.03 : 0.035), al]; })); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const top = j > 0 && j < 4, up = (i + 0.5) / n * L < D.up + D.top; if (!top) g.col(side); else if (up && i % 2 && j === 2) g.col('#fbf0d2'); else if (up) g.col(i % 2 ? '#c9965f' : '#bb8850'); else g.col(earth); g.quad(pos[i][j], pos[i + 1][j], pos[i + 1][j + 1], pos[i][j + 1]); }
    // little flags at the lip, so you see it coming
    const lip = -L / 2 + D.up, iy = pos[Math.round(D.up / L * n)][3][1]; for (const s of [1, -1]) { const x = s * (w + 0.12); g.col('#fbf4e2').box(x, iy - 0.8, lip, 0.05, 2.0, 0.05); g.col('#e2583e'); g.tri(x, iy + 1.2, lip, x, iy + 0.85, lip, x + s * 0.5, iy + 1.02, lip); g.tri(x, iy + 1.2, lip, x + s * 0.5, iy + 1.02, lip, x, iy + 0.85, lip); }
    const m = new THREE.Mesh(g.build(), this.M.solid); m.position.set(o.x, y0, o.z); m.rotation.y = o.heading; m.castShadow = true; m.receiveShadow = true; this.root.add(m); return m;
  }
}
