// Small signs of life that need nobody: birds that sit on the verge and fly up when you come by, butterflies over the flowers, and now and
// then a plane drawing its white line across the sky. Each is one draw call, and only while it is there.
import * as THREE from 'three';
import { make } from './geo.js';
import { S, U, AIR, LIB, SHADE } from './soft.js';
import { Rng, clamp, damp, smoothstep } from '../core/math.js';

const N = 9, _p = {}, _loc = {};
const COL = { coast: [0.86, 0.88, 0.88], snow: [0.075, 0.09, 0.13], canyon: [0.12, 0.065, 0.05], default: [0.105, 0.095, 0.13] };      // linear

export class Life {
  constructor(root, scene) {
    // ---- the flock
    const g0 = make(g => { g.col('#ffffff').blob(0, 0.11, 0, 0.075, 0.08, 0.17, 0, 0.02, 3).blob(0, 0.20, 0.14, 0.055, 0.055, 0.06, 0, 0.02, 4); g.tri(0.045, 0.12, -0.12, -0.045, 0.12, -0.12, 0, 0.13, -0.34); g.col('#f0a040').tri(0.02, 0.2, 0.18, -0.02, 0.2, 0.18, 0, 0.185, 0.26);
g.col('#ffffff', 1); for (const s of [1, -1]) { const w = (a, b, c) => s > 0 ? g.tri(...a, ...b, ...c) : g.tri(...a, ...c, ...b), P = [[0.035, 0.14, 0.12], [0.20, 0.14, 0.12], [0.19, 0.14, -0.06], [0.035, 0.14, -0.10], [0.47, 0.14, -0.04], [0.32, 0.14, -0.11]].map(p => [p[0] * s, p[1], p[2]]); w(P[0], P[1], P[2]); w(P[0], P[2], P[3]); w(P[1], P[4], P[5]); w(P[1], P[5], P[2]); } });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', g0.attributes.position); g.setAttribute('color', g0.attributes.color); this.at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('aB', this.at); g.instanceCount = N;
    this.fu = { ...S, uT: { value: 0 }, uAng: { value: 0 }, uC: { value: new THREE.Vector3() } };
    this.flock = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.fu,
      vertexShader: `attribute vec4 aB; attribute vec4 color; varying vec3 vR; varying float vY; varying vec3 vK; varying float vWg; uniform float uTime; uniform float uT; uniform float uAng;
        void main() { float t = max(uT - aB.w * 0.55, 0.0), f = smoothstep(0.0, 0.25, t); vec3 p = position; vY = p.y; vK = color.rgb; float wing = color.a;
          float fl = sin(uTime * (17.0 - 5.0 * min(t * 0.3, 1.0)) + aB.w * 30.0); float f2 = sin(uTime * (17.0 - 5.0 * min(t * 0.3, 1.0)) + aB.w * 30.0 - 1.1); vWg = wing > 0.5 ? abs(p.x) * f : 0.0;
          if (wing > 0.5) { float x = abs(p.x) - 0.04; p.y += (min(x, 0.16) * (0.2 + 1.1 * fl) + max(x - 0.16, 0.0) * (-0.1 + 1.6 * f2)) * f; p.x *= mix(0.3, 1.0, f); p.y -= (1.0 - f) * 0.04; }
          else if (p.z > 0.09) p.y -= (1.0 - f) * max(sin(uTime * 2.6 + aB.w * 40.0) - 0.3, 0.0) * 0.16;                         // pecking
          float a = uAng + (aB.w - 0.5) * mix(5.0, 1.1, f), c = cos(a), s = sin(a); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * 1.55;
          p += aB.xyz + vec3(s, 0.0, c) * (t * (3.4 + 2.6 * aB.w) + t * t * 0.7) + vec3(0.0, t * (1.7 + 1.5 * fract(aB.w * 5.0)) + t * t * 0.3 + 0.1 * fl * f, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vR = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vR; varying float vY; varying vec3 vK; varying float vWg; uniform vec3 uC; ${LIB} void main() { float up = clamp(0.35 + vY * 2.8, 0.0, 1.2), th = pow(max(dot(normalize(vR), uSunDir), 0.0), 3.0); vec3 c = uC * vK * (uSunL * (up * 0.8 + vWg * th * 3.0) + mix(uGndL, uSkyL, min(up, 1.0))); gl_FragColor = vec4(finish(mix(c, hazeAt(vR), hazeAmount(length(vR)))), 1.0); }` }));
    this.flock.frustumCulled = false; this.flock.visible = false; root.add(this.flock); this.state = 'none'; this.next = 160; this.ridden = 0; this.t = 0;
    // ---- butterflies: four wings that clap, over the flowers beside the road; they live in a square of 40 m that wraps round the bike
    const f0 = make(g => { for (const s of [1, -1]) { const w = (a, b, c) => s > 0 ? g.tri(...a, ...b, ...c) : g.tri(...a, ...c, ...b); g.col('#ffffff', 1); w([0, 0, 0.02], [0.24 * s, 0, 0.26], [0.30 * s, 0, 0.08]); w([0, 0, 0.02], [0.30 * s, 0, 0.08], [0.16 * s, 0, -0.02]); g.col('#ffffff', 0.7); w([0, 0, 0], [0.18 * s, 0, 0], [0.20 * s, 0, -0.18]); w([0, 0, 0], [0.20 * s, 0, -0.18], [0.07 * s, 0, -0.20]); } g.col('#1c1714', 0).box(0, -0.012, 0, 0.024, 0.024, 0.24); });
    const fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', f0.attributes.position); fg.setAttribute('color', f0.attributes.color); if (f0.index) fg.index = f0.index; const fr = new Rng(12), FN = 14, fa = new Float32Array(FN * 4); for (let i = 0; i < fa.length; i++) fa[i] = fr.next(); fg.setAttribute('aB', new THREE.InstancedBufferAttribute(fa, 4)); fg.instanceCount = FN;
    this.bu = { ...S, uAt: { value: new THREE.Vector4() }, uK: { value: 0 } };
    this.flies = new THREE.Mesh(fg, new THREE.ShaderMaterial({ name: 'butterflies', side: THREE.DoubleSide, uniforms: this.bu,
      vertexShader: `attribute vec4 aB; attribute vec4 color; varying vec3 vR; varying vec3 vK; varying float vS; varying vec2 vP; uniform float uTime; uniform vec4 uAt; uniform float uK; ${SHADE}
        void main() { float t = uTime + aB.w * 90.0, clap = 0.15 + 1.15 * abs(sin(t * (9.0 + aB.x * 4.0))) * smoothstep(-0.7, -0.2, sin(t * 0.9)), a = t * (0.5 + aB.y * 0.4) + sin(t * 0.7) * 2.0; vec3 p = position; vP = p.xz; if (color.a > 0.1) { float x = abs(p.x); p.x *= cos(clap); p.y = x * sin(clap); }
          vS = clap; float c = cos(a), s = sin(a); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * (0.17 + 0.07 * aB.z); vec2 q = mod(aB.xy * 40.0 - uAt.xy, 40.0) - 20.0; q += vec2(sin(t * 0.31), cos(t * 0.23)) * 1.8;
          p += vec3(q.x, 0.55 + aB.z * 0.8 + 0.28 * sin(t * 1.7) + 0.05 * sin(t * 18.0), q.y); p *= step(aB.w, uK); vec3 w = p + vec3(cameraPosition.x, uAt.w, cameraPosition.z); vR = w - cameraPosition;
          vec3 kc = aB.x < 0.3 ? vec3(0.92, 0.92, 0.80) : aB.x < 0.55 ? vec3(0.90, 0.52, 0.04) : aB.x < 0.75 ? vec3(0.13, 0.27, 0.80) : vec3(0.72, 0.13, 0.04); vK = color.a > 0.1 ? kc * color.a : vec3(0.02); vS = sunShadow(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `varying vec3 vR; varying vec3 vK; varying float vS; varying vec2 vP; ${LIB} void main() { vec3 k = vK * mix(1.0, 0.18, smoothstep(0.27, 0.31, length(vP) + 0.02 * sin(vP.x * 60.0))); vec3 c = k * (uSkyL + uGndL * 0.4 + uSunL * vS * 0.8); gl_FragColor = vec4(finish(mix(c, hazeAt(vR), hazeAmount(length(vR)))), 1.0); }` }));
    this.flies.frustumCulled = false; this.flies.visible = false; scene.add(this.flies); this.fk = 0;
    // ---- the plane: x = along the trail 0..1 (or plane shape), y = side, z = 0 trail / 1 plane
    const v = []; const seg = 14; for (let i = 0; i < seg; i++) { const a = i / seg, b = (i + 1) / seg; v.push(a, -1, 0, b, -1, 0, a, 1, 0, a, 1, 0, b, -1, 0, b, 1, 0); }
    const P = (...q) => { for (let i = 0; i < q.length; i += 2) v.push(q[i], q[i + 1], 1); }; P(9, 0, -8, 0.9, -8, -0.9, 2.5, 0, -3, 8.5, -1, 0, 2.5, 0, -1, 0, -3, -8.5, -6, 0, -8.6, 3, -7.6, 0, -6, 0, -7.6, 0, -8.6, -3);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    this.pu = { ...S, uHead: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uLen: { value: 0 }, uA: { value: 0 } };
    this.plane = new THREE.Mesh(q, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, uniforms: this.pu,
      vertexShader: `uniform vec3 uHead; uniform vec3 uDir; uniform float uLen; varying float vU; varying float vK; varying vec3 vR; void main() { vec3 sd = vec3(-uDir.z, 0.0, uDir.x); vU = position.x; vK = position.z; vec3 p = position.z > 0.5 ? uHead + (uDir * position.x + sd * position.y) * 1.5 : uHead - uDir * (12.0 + position.x * uLen) + sd * position.y * (1.8 + position.x * 6.0); vR = p; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0); gl_Position = gl_Position.xyww; }`,
      fragmentShader: `varying float vU; varying float vK; varying vec3 vR; uniform float uA; uniform vec3 uSkyMid; ${LIB} void main() { float e = smoothstep(0.03, 0.25, normalize(vR).y); vec3 c = vK > 0.5 ? vec3(0.9) * (uSkyL + uSunL * 0.6) : mix(uSkyMid, uSunL * 0.9 + 0.1, 0.8); gl_FragColor = vec4(finish(c), uA * e * (vK > 0.5 ? 1.0 : (1.0 - vU) * 0.75)); }` }));
    this.plane.frustumCulled = false; this.plane.visible = false; this.plane.renderOrder = 91.5; scene.add(this.plane); this.pt = -20; this.head = new THREE.Vector3(); this.dir = new THREE.Vector3(1, 0, 0);
  }
  reset() { this.state = 'none'; this.flock.visible = false; this.next = 160; }
  // look: brightness of unlit things; region: id
  update(dt, b, route, air, look, region, w) {
    const calm = air.night < 0.6 && (w.rain || 0) < 0.4 && (w.snow || 0) < 0.4 && (w.fog || 0) < 0.6; this.next -= Math.abs(b.speed || 0) * dt;
    if (this.state === 'none' && calm && this.next < 0 && (b.speed || 0) > 4) this.land(b, route, region);
    else if (this.state === 'sit') { const d = Math.hypot(b.x - this.x, b.z - this.z); if (d < 13 + (b.speed || 0) * 0.55) { this.state = 'fly'; this.t = 0; } else if (d > 130) this.gone(); }
    else if (this.state === 'fly') { this.t += dt; if (this.t > 8) this.gone(); }
    this.fu.uT.value = this.state === 'fly' ? this.t : 0; if (this.flock.visible) { const c = COL[region] || COL.default; this.fu.uC.value.set(c[0], c[1], c[2]); }
    // butterflies: sunny hours, where flowers grow
    const h = AIR.hills, warm = calm && air.veil < 0.4 ? clamp((h.meadow || 0) + (h.coast || 0) * 0.7 + (h.autumn || 0) * 0.4 + (h.pines || 0) * 0.6, 0, 1) * smoothstep(0.12, 0.3, air.sunDir.y) * clamp(1.4 - air.wind, 0, 1) : 0; this.fk = damp(this.fk, warm, 0.8, dt); this.flies.visible = this.fk > 0.05;
    if (this.flies.visible) { this.bu.uK.value = this.fk; const wrap = v => ((v % 40) + 40) % 40, B = U.uBike.value; this.bu.uAt.value.set(wrap(b.x - B.x), wrap(b.z - B.z), 0, b.y); }
    // the plane
    this.pt += dt; const T = 42, show = this.pt > 0 && this.pt < T && air.night < 0.75 && air.veil < 0.2 && air.grey < 0.4; this.plane.visible = show; if (this.pt > 170) { this.pt = 0; this.heading = undefined; }
    if (show) { if (this.heading === undefined) { const s = Math.sin(this.pt * 97 + b.x) > 0 ? 1 : -1; this.heading = (b.heading || 0) + s * 1.35; const f = b.heading || 0; this.head.set(Math.sin(f) * 640 - Math.sin(this.heading) * 800, 185, Math.cos(f) * 640 - Math.cos(this.heading) * 800); this.dir.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }
      this.pu.uHead.value.copy(this.head).addScaledVector(this.dir, this.pt * 40); this.pu.uDir.value.copy(this.dir); this.pu.uLen.value = Math.min(620, 40 + this.pt * 36); this.pu.uA.value = smoothstep(0, 3, this.pt) * smoothstep(T, T - 5, this.pt) * (1 - air.night); }
  }
  land(b, route, region) {
    route.locate(b.x, b.z, _loc); const L = _loc.leg, s = _loc.s + 62; this.next = 60; if (!L || s > L.length - 60 || _loc.dist > 8) return;
    const side = Math.sin(b.x * 3.1 + b.z) > 0 ? 1 : -1, c = L.at(s, side * ((_loc.halfWidth || 3) + 3.4), _p); if (route.water && route.water(c.x, c.z) !== null) return;
    this.x = c.x; this.z = c.z; const h = c.heading, A = this.at.array; for (let i = 0; i < N; i++) { const u = ((i * 0.618) % 1 - 0.5) * 11.5, v = ((i * 0.377 + 0.2) % 1 - 0.5) * 5, x = Math.sin(h) * u - Math.cos(h) * v, z = Math.cos(h) * u + Math.sin(h) * v; A[i * 4] = x; A[i * 4 + 1] = route.height(c.x + x, c.z + z) + 0.05; A[i * 4 + 2] = z; A[i * 4 + 3] = (i * 0.618 + 0.13) % 1; }
    this.at.needsUpdate = true; this.flock.position.set(c.x, 0, c.z); this.fu.uAng.value = h - side * 0.75; this.flock.visible = true; this.state = 'sit'; void region;
  }
  gone() { this.state = 'none'; this.flock.visible = false; this.next = 260 + 240 * clamp(Math.abs(Math.sin(this.x)), 0, 1); }
}
