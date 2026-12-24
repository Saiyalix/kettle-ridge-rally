// Puffs: dust, spray, sparkles, smoke. One pool of soft round cards, one draw call, light enough for a phone.
// Bits: planks, splinters, leaves, stones that fly up, bounce and lie still for a moment. A second pool, also one draw call.
import * as THREE from 'three';
import { U, HAZE } from './materials.js';
import { lin, make } from './geo.js';
import { lerp } from '../core/math.js';

const MAX = 380, BITS = 64;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export class Effects {
  constructor(root, M) {
    this.list = []; this.i = 0; this.light = [1, 1, 1];
    for (let i = 0; i < MAX; i++) this.list.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, a: 1, r: 1, g: 1, b: 1, drag: 0, grav: 0, star: 0, glow: 0 });
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    for (const a of [this.p, this.c, this.k]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.p); g.setAttribute('aC', this.c); g.setAttribute('aK', this.k); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U },
      vertexShader: `attribute vec4 aP; attribute vec4 aC; attribute vec2 aK; varying vec4 vC; varying vec2 vQ; varying float vS; varying vec3 vR; void main() { vC = aC; vQ = position.xy; vS = aK.x; vec4 mv = modelViewMatrix * vec4(aP.xyz, 1.0); vC.a *= mix(smoothstep(0.7, 2.6, -mv.z), smoothstep(1.6, 6.5, -mv.z), smoothstep(0.4, 1.0, aP.w)); float c = cos(aK.y), s = sin(aK.y); mv.xy += mat2(c, s, -s, c) * position.xy * aP.w; vR = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; varying vec2 vQ; varying float vS; varying vec3 vR; ${HAZE} void main() { float d = length(vQ) * 2.0; float a = vS > 0.5 ? smoothstep(0.30, 0.22, abs(vQ.x * vQ.y) * 14.0 + d * 0.28) : smoothstep(1.0, 0.72, d); if (a * vC.a < 0.01) discard; gl_FragColor = vec4(mix(vC.rgb, hazeAt(vR), vS > 0.5 ? 0.0 : hazeAmount(length(vR))), a * vC.a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; root.add(this.mesh); this.ox = 0; this.oz = 0;
    this.bits = []; this.bi = 0; for (let i = 0; i < BITS; i++) this.bits.push({ life: 0 });
    const B = this.bitMesh = new THREE.InstancedMesh(make(g => g.col([1, 1, 1], 1).box(0, -0.5, 0, 1, 1, 1)), M.solid, BITS); B.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3); B.instanceMatrix.setUsage(THREE.DynamicDrawUsage); B.frustumCulled = false; B.count = 0; B.visible = false; root.add(B);
  }
  add(o) { const p = this.list[this.i]; this.i = (this.i + 1) % MAX; p.vx = p.vy = p.vz = p.drag = p.grav = p.star = p.glow = 0; p.a = 0.6; Object.assign(p, o); p.max = p.life; p.rot = Math.random() * 6.28; return p; }
  // Dust or snow or spray thrown by a wheel. c: srgb colour, k: how much
  puff(x, y, z, vx, vz, c, k = 1, up = 0.6, a = 0.30) { const r = () => Math.random() - 0.5; this.add({ x: x + r() * 0.2, y: y + 0.08, z: z + r() * 0.2, vx: vx + r() * 1.1, vy: up * (0.5 + Math.random()), vz: vz + r() * 1.1, r: c[0], g: c[1], b: c[2], life: 0.7 + Math.random() * 0.7, s0: 0.16 * k, s1: 0.9 * k + Math.random() * 0.5, a, drag: 2.2 }); }
  // Ground thrown up by a back wheel that digs: a fan of clods and a cloud. s, c = where the nose points; bx, bz = how the bike moves;
  // k 0..1 how hard, out = which side the tail hangs out (-1..1).
  roost(x, y, z, s, c, bx, bz, col, k, out, cloud) {
    const r = Math.random, q = (r() - 0.5) * 0.9 + out * 0.7, thr = 0.8 + r() * (1.6 + 4.2 * k), f = col[2] > 0.9 ? 0.94 + r() * 0.08 : r() < 0.5 ? 0.78 : 1.0, w = 0.30;       // it flies along with the bike for a moment, so you see it from the saddle
    if (!cloud) this.add({ x: x + (r() - 0.5) * 0.15, y: y + 0.06, z: z + (r() - 0.5) * 0.15, vx: bx * 0.80 - s * thr - c * q * 3.4, vy: 1.3 + r() * (1.4 + 3.2 * k), vz: bz * 0.80 - c * thr + s * q * 3.4, r: col[0] * f, g: col[1] * f, b: col[2] * f, life: 0.5 + r() * 0.5, s0: 0.06 + r() * (0.06 + 0.13 * k), s1: 0.05, a: 1, grav: 9.8 });
    else this.add({ x, y: y + 0.10, z, vx: bx * 0.74 - s * thr * 0.4 - c * q * 2.6, vy: 0.35 + r() * (0.4 + 0.7 * k), vz: bz * 0.74 - c * thr * 0.4 + s * q * 2.6, r: lerp(col[0], 1, w), g: lerp(col[1], 0.98, w), b: lerp(col[2], 0.94, w), life: 0.7 + r() * 0.8, s0: 0.30 + 0.45 * k, s1: 0.9 + 1.5 * k + r() * 0.6, a: 0.20 + 0.24 * k, drag: 0.8 });
  }
  drops(x, y, z, vx, vz, n, c = [0.8, 0.9, 0.95]) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = 0.6 + Math.random() * 2.2; this.add({ x, y: y + 0.1, z, vx: vx + Math.cos(a) * q, vy: 1.4 + Math.random() * 2.6, vz: vz + Math.sin(a) * q, r: c[0], g: c[1], b: c[2], life: 0.45 + Math.random() * 0.35, s0: 0.12, s1: 0.05, a: 0.85, grav: 9 }); } }
  // Water thrown up to both sides, with a bit of mist.
  splash(x, y, z, h, v, n) {
    const s = Math.sin(h), q = Math.cos(h), r = Math.random; for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1, o = 0.8 + r() * (1.4 + 2.2 * v), f = r() * 3 * v, w = r() > 0.5 ? [0.96, 0.98, 1] : [0.72, 0.86, 0.93]; this.add({ x: x - q * e * 0.15 + s * (r() - 0.3), y: y + 0.08, z: z + s * e * 0.15 + q * (r() - 0.3), vx: -q * e * o + s * f, vy: 1.6 + r() * (1.6 + 2.6 * v), vz: s * e * o + q * f, r: w[0], g: w[1], b: w[2], life: 0.5 + r() * 0.45, s0: 0.10 + r() * 0.14, s1: 0.05, a: 0.95, grav: 9 }); }
    for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1; this.puff(x, y + 0.1, z, -q * e * (1 + v), s * e * (1 + v), [0.93, 0.97, 1], 0.7 + v * 0.7, 1.2, 0.42); }
  }
  sparkle(x, y, z, c = [1, 0.86, 0.35], n = 12) { for (let i = 0; i < n; i++) { const a = i / n * 6.28, q = 1.2 + Math.random() * 1.8; this.add({ x, y, z, vx: Math.cos(a) * q, vy: 0.8 + Math.random() * 2.4, vz: Math.sin(a) * q, r: c[0], g: c[1], b: c[2], life: 0.5 + Math.random() * 0.45, s0: 0.42, s1: 0.03, a: 1, drag: 2.4, star: 1, glow: 1 }); } }
  smoke(x, y, z, c = [0.93, 0.93, 0.93], k = 1) { const r = () => Math.random() - 0.5, w = U.uWind.value; this.add({ x: x + r() * 0.1, y, z: z + r() * 0.1, vx: 0.8 * w + r() * 0.15, vy: 0.9 + Math.random() * 0.4, vz: 0.6 * w + r() * 0.15, r: c[0], g: c[1], b: c[2], life: 3.4 + Math.random() * 1.6, s0: 0.35 * k, s1: 1.9 * k, a: 0.42, drag: 0.15 }); }
  ember(x, y, z) { const r = () => Math.random() - 0.5; this.add({ x: x + r() * 0.4, y, z: z + r() * 0.4, vx: r() * 0.4, vy: 1 + Math.random(), vz: r() * 0.4, r: 1, g: 0.6, b: 0.2, life: 1 + Math.random(), s0: 0.06, s1: 0.02, a: 1, glow: 1 }); }
  // One solid bit. size [w, h, l], c = linear colour, floor = where it lands, flutter = falls like a leaf.
  bit(x, y, z, vx, vy, vz, size, c, floor, flutter = 0, life = 3) {
    const r = () => Math.random() - 0.5, b = this.bits[this.bi]; this.bi = (this.bi + 1) % BITS;
    Object.assign(b, { x, y, z, vx, vy, vz, size, c, floor, flutter, life: life * (0.8 + Math.random() * 0.4), rx: r() * 6, ry: r() * 6, rz: r() * 6, wx: r() * 14, wy: r() * 8, wz: r() * 14, k: 0.85 + Math.random() * 0.3 });
  }
  // A fence, hedge or wall got hit. sn, cs: which way things fly; v 0..1.
  brush(what, x, y, z, vx, vz, v, floor, leaf) {
    const r = () => Math.random() - 0.5, low = this.low ? 0.5 : 1, wood = [lin('#b58c62'), lin('#8a6646'), lin('#d0a67a')], stone = [lin('#b3a898'), lin('#a2988a')];
    if (what === 'fence' || what === 'planks') {
      const big = what === 'planks';
      for (let i = 0, n = Math.round((big ? 5 : 4 + 6 * v) * low); i < n; i++) this.bit(x + r() * 1.6, y + 0.5 + Math.random() * 0.5, z + r() * 1.6, vx * (0.35 + Math.random() * 0.5) + r() * 3, 2.2 + Math.random() * (2 + 2.5 * v), vz * (0.35 + Math.random() * 0.5) + r() * 3, big ? [0.13, 0.05, 0.7 + Math.random() * 1.0] : [0.045, 0.03, 0.18 + Math.random() * 0.25], wood[i % 3], floor, 0, big ? 5 : 2.2);
      for (let i = 0; i < 5 * low; i++) this.puff(x + r(), y + 0.3, z + r(), vx * 0.15, vz * 0.15, [0.78, 0.68, 0.52], 0.8, 0.6);
    } else if (what === 'hedge') {
      for (let i = 0, n = Math.round((8 + 14 * v) * low); i < n; i++) this.bit(x + r() * 1.2, y + 0.5 + Math.random() * 0.9, z + r() * 1.2, vx * 0.25 + r() * 3.4, 1.2 + Math.random() * 2.6, vz * 0.25 + r() * 3.4, [0.10 + Math.random() * 0.08, 0.012, 0.13 + Math.random() * 0.07], leaf, floor, 1, 2.6);
    } else {
      for (let i = 0, n = Math.round((2 + 5 * v) * low); i < n; i++) { const q = 0.07 + Math.random() * 0.12; this.bit(x + r() * 0.9, y + 0.5, z + r() * 0.9, r() * 3, 1.4 + Math.random() * 2, r() * 3, [q, q * 0.7, q * 1.2], stone[i % 2], floor, 0, 2.6); }
      for (let i = 0, n = (4 + 6 * v) * low; i < n; i++) this.puff(x + r(), y + 0.25, z + r(), vx * 0.1, vz * 0.1, [0.80, 0.77, 0.70], 0.8 + v * 0.5, 0.7);
    }
  }
  bits_(dt, ox, oz) {
    let n = 0; const B = this.bitMesh, A = B.instanceMatrix.array, C = B.instanceColor.array;
    for (const b of this.bits) {
      if (b.life <= 0) continue; b.life -= dt; if (b.life <= 0) continue; const f = b.flutter;
      b.vy -= (f ? 3.2 : 11) * dt; if (f) { const d = Math.exp(-2.4 * dt); b.vx *= d; b.vz *= d; b.vy = Math.max(b.vy, -1.3); b.x += Math.sin(b.life * 7 + b.k * 40) * 0.5 * dt; } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt; b.rz += b.wz * dt;
      const lo = b.floor + b.size[1] * 0.6; if (b.y < lo) { b.y = lo; b.vy = f || b.vy > -1.5 ? 0 : -b.vy * 0.32; const q = f ? 0 : 0.55; b.vx *= q; b.vz *= q; b.wx *= 0.3; b.wy *= 0.5; b.wz *= 0.3; b.rx = Math.round(b.rx / Math.PI) * Math.PI; b.rz = Math.round(b.rz / Math.PI) * Math.PI; }
      const k = Math.min(1, b.life / 0.5); _e.set(b.rx, b.ry, b.rz); _p.set(b.x - ox, b.y, b.z - oz); _s.set(b.size[0] * k, b.size[1] * k, b.size[2] * k); _m.compose(_p, _q.setFromEuler(_e), _s); A.set(_m.elements, n * 16); for (let j = 0; j < 3; j++) C[n * 3 + j] = b.c[j] * b.k; n++;
    }
    B.count = n; B.visible = n > 0; if (!n) return; B.position.set(ox, 0, oz); for (const [a, w] of [[B.instanceMatrix, 16], [B.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
  }
  update(dt, ox, oz) {
    this.bits_(dt, ox, oz);
    const P = this.p.array, C = this.c.array, K = this.k.array, L = this.light; let n = 0;
    for (const p of this.list) {
      if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue; const t = 1 - p.life / p.max, d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P[n * 4] = p.x - ox; P[n * 4 + 1] = p.y; P[n * 4 + 2] = p.z - oz; P[n * 4 + 3] = lerp(p.s0, p.s1, 1 - (1 - t) * (1 - t));
      const k = p.glow; C[n * 4] = p.r * lerp(L[0], 1, k); C[n * 4 + 1] = p.g * lerp(L[1], 1, k); C[n * 4 + 2] = p.b * lerp(L[2], 1, k); C[n * 4 + 3] = p.a * Math.min(1, t * 8) * (1 - t * t); K[n * 2] = p.star; K[n * 2 + 1] = p.rot; n++;
    }
    this.mesh.position.set(ox, 0, oz); this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (!n) return;
    for (const a of [this.p, this.c, this.k]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
