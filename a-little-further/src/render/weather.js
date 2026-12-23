// Rain, snow, blown leaves and fireflies: a box of flakes that wraps round the camera, moved entirely in the shader. One draw call each.
import * as THREE from 'three';
import { U, HAZE } from './materials.js';
import { Rng } from '../core/math.js';

const BOX = 36;
export class Weather {
  constructor(scene) {
    this.scene = scene; this.off = new THREE.Vector3(); this.off2 = new THREE.Vector3(); this.items = {};
    const quad = new THREE.PlaneGeometry(1, 1);
    const mk = (n, mode, seed) => {
      const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); const r = new Rng(seed), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r.next(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { MODE: mode }, uniforms: { ...U, uOff: { value: mode === 3 ? this.off2 : this.off }, uK: { value: 0 }, uT: { value: 0 }, uCol: { value: new THREE.Vector3(1, 1, 1) }, uVel: { value: new THREE.Vector3() } },
        vertexShader: /* glsl */`
          attribute vec4 aR; varying vec2 vQ; varying float vA; varying float vF; varying vec3 vR; uniform vec3 uOff; uniform float uK; uniform float uT; uniform float uWind; uniform vec3 uVel;
          void main() {
            vQ = position.xy; vF = aR.w; vec3 v;
            #if MODE == 0
              v = vec3(uWind * 2.6, -15.0 - aR.w * 4.0, uWind * 1.2);
            #elif MODE == 1
              v = vec3(uWind * 1.6 + sin(uT * 0.9 + aR.w * 40.0) * 0.0, -1.5 - aR.w * 0.9, uWind * 0.9);
            #elif MODE == 3
              v = vec3(0.25 * sin(aR.w * 60.0), 0.0, 0.25 * cos(aR.w * 60.0));
            #else
              v = vec3(1.2 + uWind * 3.4, -0.55 - aR.w * 0.5, 0.6 + uWind * 1.6);
            #endif
            vec3 p = mod(aR.xyz * ${BOX}.0 + v * uT - uOff, ${BOX}.0) - ${BOX / 2}.0;
            #if MODE == 3
              p.xz = mod(aR.xz * 64.0 + v.xz * uT - uOff.xz, 64.0) - 32.0; p.y = uOff.y + 0.35 + aR.y * aR.y * 2.4;
            #endif
            #if MODE > 0
              p.x += sin(uT * (0.8 + aR.w) + aR.w * 50.0) * 0.45; p.y += cos(uT * 1.1 + aR.z * 40.0) * 0.18;
            #endif
            float d = length(p); vA = smoothstep(${BOX / 2}.0, ${BOX / 2 - 6}.0, d) * smoothstep(0.7, 2.2, d) * step(aR.w, uK);
            #if MODE == 3
              vA = smoothstep(32.0, 24.0, d) * smoothstep(5.0, 8.0, d) * step(fract(aR.w * 7.3), uK) * smoothstep(0.15, 0.8, sin(uT * (0.7 + aR.x) + aR.z * 50.0));
            #endif
            vec4 mv;
            #if MODE == 0
              vec3 dir = normalize(v - uVel * 0.55); vec3 a = p - dir * position.y * 1.15; mv = vec4(mat3(viewMatrix) * a, 1.0); mv.x += position.x * (0.012 + 0.0022 * d);
            #elif MODE == 3
              mv = vec4(mat3(viewMatrix) * p, 1.0); mv.xy += position.xy * (0.20 + d * 0.019);
            #elif MODE == 1
              mv = vec4(mat3(viewMatrix) * p, 1.0); mv.xy += position.xy * (0.06 + aR.w * 0.09 + d * 0.006);
            #else
              float t1 = uT * (2.0 + aR.w * 3.0) + aR.x * 30.0; vec3 q = vec3(position.x * 0.19, position.y * 0.12, 0.0); float c = cos(t1), s = sin(t1); q = vec3(q.x * c, q.y, q.x * s); float c2 = cos(t1 * 0.7), s2 = sin(t1 * 0.7); q = vec3(q.x, q.y * c2 - q.z * s2, q.y * s2 + q.z * c2); mv = vec4(mat3(viewMatrix) * (p + q), 1.0);
            #endif
            vR = p; gl_Position = projectionMatrix * mv; if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: /* glsl */`varying vec2 vQ; varying float vA; varying float vF; varying vec3 vR; uniform vec3 uCol; ${HAZE}
          void main() {
            #if MODE == 0
              gl_FragColor = vec4(uCol, vA * 0.6 * (1.0 - abs(vQ.x) * 2.0 * 0.4) * smoothstep(0.5, 0.1, abs(vQ.y)));
            #elif MODE == 1
              gl_FragColor = vec4(uCol, vA * smoothstep(0.5, 0.28, length(vQ)) * 0.95);
            #elif MODE == 3
              float q = length(vQ) * 2.0; gl_FragColor = vec4(mix(vec3(0.86, 0.95, 0.36), vec3(1.0, 1.0, 0.80), smoothstep(0.30, 0.18, q)), vA * (smoothstep(0.34, 0.22, q) + 0.30 * smoothstep(1.0, 0.1, q)));
            #else
              if (abs(vQ.x) + abs(vQ.y) * 0.9 > 0.5) discard; vec3 c = vF < 0.25 ? vec3(0.93, 0.55, 0.18) : vF < 0.5 ? vec3(0.96, 0.76, 0.28) : vF < 0.62 ? vec3(0.80, 0.30, 0.18) : vec3(0.85, 0.46, 0.17); gl_FragColor = vec4(c * uCol, min(vA * 2.0, 1.0));
            #endif
          }` }));
      m.frustumCulled = false; m.renderOrder = 20 + mode; m.visible = false; scene.add(m); return m;
    };
    this.items.rain = mk(900, 0, 1); this.items.snow = mk(1300, 1, 2); this.items.leaf = mk(90, 2, 3); this.items.fly = mk(190, 3, 4); this.setLow(false); this.t = 0; this.v = new THREE.Vector3(); this.prev = null;
  }
  setLow(low) { this.items.rain.geometry.instanceCount = low ? 450 : 900; this.items.snow.geometry.instanceCount = low ? 650 : 1300; this.items.leaf.geometry.instanceCount = low ? 45 : 90; this.items.fly.geometry.instanceCount = low ? 95 : 190; }
  // k: { rain, snow, leaf } 0..1, light: brightness colour (srgb)
  update(dt, cam, wx, wy, wz, k, light) {
    this.t = (this.t + dt) % 3600; const w = v => ((v % BOX) + BOX) % BOX;
    if (this.prev && dt > 0) { const s = Math.min(1, dt * 5); this.v.x += ((wx - this.prev.x) / dt - this.v.x) * s; this.v.y += ((wy - this.prev.y) / dt - this.v.y) * s; this.v.z += ((wz - this.prev.z) / dt - this.v.z) * s; if (this.v.length() > 60) this.v.set(0, 0, 0); } else this.prev = { x: 0, y: 0, z: 0 };
    this.prev.x = wx; this.prev.y = wy; this.prev.z = wz; this.off.set(w(wx), w(wy), w(wz)); this.off2.set(((wx % 64) + 64) % 64, (k.ground || 0) - wy, ((wz % 64) + 64) % 64);
    for (const id in this.items) { const m = this.items[id], q = k[id] || 0; m.visible = q > 0.01; if (!m.visible) continue; m.position.copy(cam.position); const u = m.material.uniforms; u.uK.value = q; u.uT.value = this.t; u.uVel.value.copy(this.v); { const h = id === 'leaf' ? 0 : 0.35; u.uCol.value.set(light[0] + (1 - light[0]) * h, light[1] + (1 - light[1]) * h, light[2] + (1 - light[2]) * h); } }
  }
}
