// Puffs: dust, spray, sparkles, smoke. One pool of soft round cards, one draw call, light enough for a phone.
import * as THREE from 'three';
import { U, HAZE } from './materials.js';
import { lerp } from '../core/math.js';

const MAX = 260;
export class Effects {
  constructor(root) {
    this.list = []; this.i = 0; this.light = [1, 1, 1];
    for (let i = 0; i < MAX; i++) this.list.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, a: 1, r: 1, g: 1, b: 1, drag: 0, grav: 0, star: 0, glow: 0 });
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    for (const a of [this.p, this.c, this.k]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.p); g.setAttribute('aC', this.c); g.setAttribute('aK', this.k); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U },
      vertexShader: `attribute vec4 aP; attribute vec4 aC; attribute vec2 aK; varying vec4 vC; varying vec2 vQ; varying float vS; varying vec3 vR; void main() { vC = aC; vQ = position.xy; vS = aK.x; vec4 mv = modelViewMatrix * vec4(aP.xyz, 1.0); float c = cos(aK.y), s = sin(aK.y); mv.xy += mat2(c, s, -s, c) * position.xy * aP.w; vR = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; varying vec2 vQ; varying float vS; varying vec3 vR; ${HAZE} void main() { float d = length(vQ) * 2.0; float a = vS > 0.5 ? smoothstep(0.30, 0.22, abs(vQ.x * vQ.y) * 14.0 + d * 0.28) : smoothstep(1.0, 0.72, d); if (a * vC.a < 0.01) discard; gl_FragColor = vec4(mix(vC.rgb, hazeAt(vR), vS > 0.5 ? 0.0 : hazeAmount(length(vR))), a * vC.a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; root.add(this.mesh); this.ox = 0; this.oz = 0;
  }
  add(o) { const p = this.list[this.i]; this.i = (this.i + 1) % MAX; p.vx = p.vy = p.vz = p.drag = p.grav = p.star = p.glow = 0; p.a = 0.6; Object.assign(p, o); p.max = p.life; p.rot = Math.random() * 6.28; return p; }
  // Dust or snow or spray thrown by a wheel. c: srgb colour, k: how much
  puff(x, y, z, vx, vz, c, k = 1, up = 0.6) { const r = () => Math.random() - 0.5; this.add({ x: x + r() * 0.2, y: y + 0.08, z: z + r() * 0.2, vx: vx + r() * 1.1, vy: up * (0.5 + Math.random()), vz: vz + r() * 1.1, r: c[0], g: c[1], b: c[2], life: 0.7 + Math.random() * 0.7, s0: 0.16 * k, s1: 0.9 * k + Math.random() * 0.5, a: 0.30, drag: 2.2 }); }
  drops(x, y, z, vx, vz, n, c = [0.8, 0.9, 0.95]) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = 0.6 + Math.random() * 2.2; this.add({ x, y: y + 0.1, z, vx: vx + Math.cos(a) * q, vy: 1.4 + Math.random() * 2.6, vz: vz + Math.sin(a) * q, r: c[0], g: c[1], b: c[2], life: 0.45 + Math.random() * 0.35, s0: 0.12, s1: 0.05, a: 0.85, grav: 9 }); } }
  sparkle(x, y, z, c = [1, 0.86, 0.35], n = 12) { for (let i = 0; i < n; i++) { const a = i / n * 6.28, q = 1.2 + Math.random() * 1.8; this.add({ x, y, z, vx: Math.cos(a) * q, vy: 0.8 + Math.random() * 2.4, vz: Math.sin(a) * q, r: c[0], g: c[1], b: c[2], life: 0.5 + Math.random() * 0.45, s0: 0.42, s1: 0.03, a: 1, drag: 2.4, star: 1, glow: 1 }); } }
  smoke(x, y, z, c = [0.93, 0.93, 0.93], k = 1) { const r = () => Math.random() - 0.5, w = U.uWind.value; this.add({ x: x + r() * 0.1, y, z: z + r() * 0.1, vx: 0.8 * w + r() * 0.15, vy: 0.9 + Math.random() * 0.4, vz: 0.6 * w + r() * 0.15, r: c[0], g: c[1], b: c[2], life: 3.4 + Math.random() * 1.6, s0: 0.35 * k, s1: 1.9 * k, a: 0.42, drag: 0.15 }); }
  ember(x, y, z) { const r = () => Math.random() - 0.5; this.add({ x: x + r() * 0.4, y, z: z + r() * 0.4, vx: r() * 0.4, vy: 1 + Math.random(), vz: r() * 0.4, r: 1, g: 0.6, b: 0.2, life: 1 + Math.random(), s0: 0.06, s1: 0.02, a: 1, glow: 1 }); }
  update(dt, ox, oz) {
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
