// The curtain of water a wheel throws up: to both sides of both wheels a thin sheet that opens like a fan, tears into streaks and falls back. Owner: sound (water).
//   curtain.feed(wheel, side, x, y, z, vx, vz, out, up, dt)   one more piece of the sheet leaves the tyre here. y = the water. vx, vz: speed of the bike, out, up: how hard it is thrown (m/s)
// Four ribbons in one draw call. Along a ribbon: pieces, the newest at the wheel; across: from the water up to the crest, each row thrown a bit further than the one below.
import * as THREE from 'three';
import { S, BASE, LIB, SHADE, SOFT } from './soft.js';

const COLS = 26, ROWS = 7, RIB = 4, G = 9.8, N = COLS * ROWS * RIB;
const VS = /* glsl */`
attribute vec4 aS; varying vec4 vS; varying vec3 vR; varying float vSh; varying vec3 vN;
${BASE}${SHADE}
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vS = aS; vR = w.xyz - cameraPosition; vN = normal; vSh = sunShadow(w.xyz + uSunDir * 0.2); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS = /* glsl */`
varying vec4 vS; varying vec3 vR; varying float vSh; varying vec3 vN;                                        // vS: metres along the ribbon, 0 water .. 1 crest, age 0..1, how much
${LIB}
void main() {
  float d = length(vR), age = vS.z, h = vS.y; vec3 dir = vR / d, n = normalize(vN);
  // streaks along the way the water flies: long in h, narrow along the ribbon
  float a1 = texture(uNoise3, vec3(vS.x * 0.62 + h * 0.10, h * 0.34 - age * 0.25, 0.2)).g, a2 = texture(uNoise3, vec3(vS.x * 2.1 + h * 0.35, h * 0.62 - age * 0.5, 0.6)).r;
  #if LEVEL > 0
    float a3 = texture(uNoise3, vec3(vS.x * 3.4 + 4.0, h * 2.4 - age * 1.1, 0.85)).b;
  #else
    float a3 = 0.5;
  #endif
  float body = (a1 * 0.46 + a2 * 0.30 + a3 * 0.24 - 0.5) * 2.2 + 0.5, tear = 0.12 + 0.48 * age + 0.34 * h * h, k = body - tear, sheet = smoothstep(0.0, 0.07, k), edge = sheet * (1.0 - smoothstep(0.05, 0.24, k));
  float crest = smoothstep(0.55, 0.95, h + (a2 - 0.5) * 0.5) * sheet, thin = 1.0 - abs(dot(n, dir)); thin = thin * thin;
  float a = sheet * (0.20 + 0.22 * thin) + edge * 0.30 + crest * 0.16; a *= vS.w * smoothstep(1.0, 0.7, age) * smoothstep(0.0, 0.05, h) * smoothstep(0.35, 1.1, d); if (a < 0.006) discard;
  float back = pow(max(dot(dir, uSunDir), 0.0), 4.0), white = clamp(edge * 0.65 + crest * 0.7 + 0.12, 0.0, 1.0); vec3 sun = mix(uSunL, vec3(dot(uSunL, vec3(0.2126, 0.7152, 0.0722))), 0.55);
  vec3 r = reflect(dir, dot(n, dir) > 0.0 ? -n : n); r.y = abs(r.y); vec3 col = mix(hazeAt(r) * 0.55 + uSkyL * vec3(0.30, 0.42, 0.46), uSkyL * vec3(1.05, 1.15, 1.22) + sun * vSh * 0.85, white);
  col += sun * vSh * back * (0.9 + 1.6 * edge + 0.8 * crest); float hz = hazeAmount(d); gl_FragColor = vec4(finish(mix(col, hazeAt(vR), hz)) * a, a);
}`;
export class Curtain {
  constructor(root) {
    const g = this.g = new THREE.BufferGeometry(), A = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(N * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.pos = A('position', 3); this.nor = A('normal', 3); this.s = A('aS', 4);
    const idx = []; for (let r = 0; r < RIB; r++) for (let c = 0; c < COLS - 1; c++) for (let j = 0; j < ROWS - 1; j++) { const o = (r * COLS + c) * ROWS + j; idx.push(o, o + 1, o + ROWS, o + 1, o + ROWS + 1, o + ROWS); } g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ name: 'curtain', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...S }, defines: { LEVEL: 2 }, vertexShader: VS, fragmentShader: FS });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 11; m.visible = false; m.layers.set(SOFT); root.add(m); this.r = Array.from({ length: RIB }, () => []); this.at = new Float32Array(RIB);
  }
  clear() { for (const r of this.r) r.length = 0; this.mesh.visible = false; }
  feed(wheel, side, x, y, z, vx, vz, sx, sz, out, up, k) {
    const i = wheel * 2 + (side > 0 ? 1 : 0), r = this.r[i], n = r[0], far = n ? Math.hypot(x - n.x, z - n.z) : 9; if (n && far < 0.13 && n.t < 0.05) return; const w = Math.sin(this.at[i] * 5.1) * 0.5 + Math.sin(this.at[i] * 11.7 + i) * 0.3 + (Math.random() - 0.5) * 0.4;
    this.at[i] = (this.at[i] + Math.min(far, 1)) % 512; if (r.length >= COLS) r.pop(); r.unshift({ x, y, z, vx, vz, sx, sz, out: out * (1 + 0.16 * w), up: up * (1 + 0.30 * w), k, t: 0, u: this.at[i], gap: far > 1.6, life: 0.24 + up * 0.165 });
  }
  update(dt, ox, oz) {
    let any = false; for (const r of this.r) { for (const c of r) c.t += dt; while (r.length && r[r.length - 1].t > r[r.length - 1].life) r.pop(); if (r.length > 1) any = true; } this.mesh.visible = any; if (!any) return;
    const P = this.pos.array, T = this.s.array, M = this.nor.array;
    for (let i = 0; i < RIB; i++) {
      const r = this.r[i]; for (let c = 0; c < COLS; c++) {
        const q = r[Math.min(c, r.length - 1)], o = (i * COLS + c) * ROWS; if (!q) { for (let j = 0; j < ROWS; j++) { T[(o + j) * 4 + 3] = 0; P[(o + j) * 3 + 1] = -9e3; } continue; }
        const t = q.t, slow = (1 - Math.exp(-1.5 * t)) / 1.5, on = c < r.length && !q.gap && !(r[c - 1] && r[c - 1].gap) ? q.k : 0;
        for (let j = 0; j < ROWS; j++) {
          const f = j / (ROWS - 1), e = 0.10 + slow * q.out * (0.30 + 0.70 * f), y = q.y + 0.01 + Math.max(0, t * q.up * Math.pow(f, 0.8) - 0.5 * G * t * t * (0.35 + 0.65 * f)) + 0.015 * f, p = (o + j) * 3, s = (o + j) * 4, go = slow * (0.42 + 0.20 * f);
          P[p] = q.x + q.sx * e + q.vx * go - ox; P[p + 1] = y; P[p + 2] = q.z + q.sz * e + q.vz * go - oz; T[s] = q.u; T[s + 1] = f; T[s + 2] = t / q.life; T[s + 3] = on; M[p] = q.sx * 0.8; M[p + 1] = 0.5 - f * 0.3; M[p + 2] = q.sz * 0.8;
        }
      }
    }
    this.mesh.position.set(ox, 0, oz); for (const a of [this.pos, this.nor, this.s]) a.needsUpdate = true;
  }
}
