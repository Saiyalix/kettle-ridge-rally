// The feeling of speed: thin streaks of wind past the camera. Nothing below about 95 km/h, clear at 150. One draw call, no work per frame.
import * as THREE from 'three';

const BOX = 46, BACK = 3;
export class Speed {
  constructor(scene) {
    const n = this.n = 54, q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
    const s = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1; s[i * 4] = e * (2.6 + Math.pow(Math.random(), 1.4) * 9); s[i * 4 + 1] = -0.9 + Math.pow(Math.random(), 1.3) * 5.5; s[i * 4 + 2] = Math.random() * BOX; s[i * 4 + 3] = Math.random(); }
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; this.g = g;
    this.u = { uD: { value: new THREE.Vector3(0, 0, 1) }, uGo: { value: 0 }, uLen: { value: 1 }, uO: { value: 0 }, uC: { value: new THREE.Vector3(1, 1, 1) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec4 aS; uniform vec3 uD; uniform float uGo; uniform float uLen; varying float vA; varying vec2 vQ;
        void main() { vec3 r = normalize(cross(uD, vec3(0.0, 1.0, 0.0))); float z = mod(aS.z - uGo * (0.9 + 0.2 * aS.w), ${BOX.toFixed(1)}) - ${BACK.toFixed(1)}; vQ = position.xy * 2.0;
          vec3 c = r * aS.x + vec3(0.0, aS.y, 0.0) + uD * z, w = normalize(cross(uD, c)); vec3 p = c + uD * position.y * uLen * (0.6 + 0.8 * aS.w) + w * position.x * (0.020 + 0.0018 * max(z, 0.0));
          vA = smoothstep(${(BOX - BACK).toFixed(1)}, ${(BOX * 0.55).toFixed(1)}, z) * smoothstep(${(-BACK).toFixed(1)}, 1.5, z) * (0.45 + 0.55 * aS.w); gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0); }`,
      fragmentShader: `varying float vA; varying vec2 vQ; uniform float uO; uniform vec3 uC; void main() { gl_FragColor = vec4(uC, uO * vA * (1.0 - vQ.y * vQ.y) * (1.0 - abs(vQ.x) * 0.7)); }` }));
    m.frustumCulled = false; m.renderOrder = 13; m.visible = false; scene.add(m); this.k = 0;
  }
  // v m/s, dir = which way we go (radians), show = riding right now, look = light on unlit things
  update(dt, v, dir, slope, show, look) {
    const k = show ? Math.min(1, Math.max(0, (v - 26) / 17)) : 0; this.k += (k - this.k) * (1 - Math.exp(-3 * dt)); const u = this.u; u.uGo.value = (u.uGo.value + v * dt) % (BOX * 100);
    this.mesh.visible = this.k > 0.02; if (!this.mesh.visible) return; const c = Math.cos(slope); u.uD.value.set(Math.sin(dir) * c, Math.sin(slope), Math.cos(dir) * c); u.uLen.value = 1.2 + 4.2 * this.k; u.uO.value = 0.6 * this.k; u.uC.value.set(look[0], look[1], look[2]).lerp(ONE, 0.35);
  }
}
const ONE = new THREE.Vector3(1, 1, 1);
