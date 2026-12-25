// What fills the air round you: rain, snow, blown leaves, fireflies, pollen in the sun, midges in the evening, drifting banks of mist.
// Each is a box of small things that wraps round the camera, moved entirely in the shader. One draw call each, only while it is there.
import * as THREE from 'three';
import { Rng, clamp, smoothstep } from '../core/math.js';
import { S, U, AIR, LIB, BASE, SHADE, DEPTH, quads, soft, level } from './soft.js';

const BOX = 36, RAIN = 0, SNOW = 1, LEAF = 2, FLY = 3, POLLEN = 4, MIDGE = 5, MIST = 6;
const COUNT = { rain: [450, 900, 1300], snow: [650, 1200, 1800], leaf: [45, 80, 110], fly: [95, 150, 200], pollen: [0, 120, 240], midge: [0, 90, 160], mist: [4, 8, 13] };
const VERT = /* glsl */`
  attribute vec4 aR; varying vec2 vQ; varying float vA; varying vec4 vF; varying vec3 vR; varying float vS; uniform vec3 uOff; uniform float uK; uniform float uT; uniform float uWind; uniform vec3 uVel; uniform float uFloor;
  ${BASE}${SHADE}
  void main() {
    vQ = position.xy; vF = aR; vec3 v; vS = 1.0;
    #if MODE == 0
      v = vec3(uWind * 2.6, -13.0 - aR.w * 6.0, uWind * 1.2);
    #elif MODE == 1
      v = vec3(uWind * 1.6, -1.2 - aR.w * 1.1, uWind * 0.9);
    #elif MODE == 2
      v = vec3(1.2 + uWind * 3.4, -0.55 - aR.w * 0.5, 0.6 + uWind * 1.6);
    #elif MODE == 4
      v = vec3(uWind * 0.5, 0.03 - aR.w * 0.05, uWind * 0.3);
    #else
      v = vec3(0.25 * sin(aR.w * 60.0), 0.0, 0.25 * cos(aR.w * 60.0));
    #endif
    vec3 p = mod(aR.xyz * ${BOX}.0 + v * uT - uOff, ${BOX}.0) - ${BOX / 2}.0;
    #if MODE == 3
      p.xz = mod(aR.xz * 64.0 + v.xz * uT - uOff.xz, 64.0) - 32.0; p.y = uFloor + 0.35 + aR.y * aR.y * 2.4;
    #elif MODE == 5                                                          // midges: clouds of a few dozen that dance over one spot
      vec3 h = fract(floor(aR.w * 7.0) * vec3(0.618, 0.387, 0.731) + 0.13); p.xz = mod(h.xz * 64.0 - uOff.xz, 64.0) - 32.0; p.y = uFloor + 1.5 + h.y * 0.8;
      p += (aR.xyz - 0.5) * vec3(1.1, 1.5, 1.1) + vec3(sin(uT * (3.0 + aR.x * 4.0) + aR.y * 40.0), sin(uT * (4.0 + aR.z * 5.0) + aR.x * 40.0) * 1.3, cos(uT * (3.0 + aR.y * 4.0) + aR.z * 40.0)) * 0.22;
    #elif MODE == 6
      p.xz = mod(aR.xz * 128.0 + vec2(uWind * 0.9 + 0.25, uWind * 0.5 + 0.15) * uT * (0.7 + 0.6 * aR.w) - uOff.xz, 128.0) - 64.0; p.y = uFloor + 0.6 + aR.y * 2.2;
    #endif
    #if MODE > 0 && MODE < 5
      p.x += sin(uT * (0.8 + aR.w) + aR.w * 50.0) * 0.45; p.y += cos(uT * 1.1 + aR.z * 40.0) * 0.18;
    #endif
    float d = length(p); vA = smoothstep(${BOX / 2}.0, ${BOX / 2 - 6}.0, d) * smoothstep(0.7, 2.2, d) * step(aR.w, uK);
    #if MODE == 3
      vA = smoothstep(32.0, 24.0, d) * smoothstep(4.0, 7.0, d) * step(fract(aR.w * 7.3), uK) * smoothstep(0.15, 0.8, sin(uT * (0.7 + aR.x) + aR.z * 50.0));
    #elif MODE == 5
      vA = smoothstep(30.0, 20.0, d) * smoothstep(1.5, 3.0, d) * step(fract(aR.w * 7.0), uK);
    #elif MODE == 6
      vA = smoothstep(64.0, 44.0, d) * smoothstep(9.0, 24.0, d) * uK;
    #endif
    vec4 mv;
    #if MODE == 0
      vec3 dir = normalize(v - uVel * 0.55); vec3 a = p - dir * position.y * (0.8 + 0.7 * aR.w); mv = vec4(mat3(viewMatrix) * a, 1.0); mv.x += position.x * (0.008 + 0.0034 * d);
    #elif MODE == 1
      float bk = smoothstep(4.0, 1.2, d); mv = vec4(mat3(viewMatrix) * p, 1.0); mv.xy += position.xy * (0.05 + aR.w * aR.w * 0.07 + d * 0.0085 + bk * 0.05); vA *= 1.0 - 0.65 * bk;      // flakes right in front of your eyes are big and out of focus
    #elif MODE == 2
      float t1 = uT * (2.0 + aR.w * 3.0) + aR.x * 30.0; vec3 q = vec3(position.x * 0.19, position.y * 0.15, abs(position.x) * 0.07); float c = cos(t1), s = sin(t1), c2 = cos(t1 * 0.7), s2 = sin(t1 * 0.7); mat3 m = mat3(1.0, 0.0, 0.0, 0.0, c2, s2, 0.0, -s2, c2) * mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c); q = m * q; vec3 n = m * vec3(position.x > 0.0 ? -0.35 : 0.35, 0.0, 1.0);
      vS = dot(normalize(n), uSunDir) * -sign(dot(n, p)); mv = vec4(mat3(viewMatrix) * (p + q), 1.0);
    #elif MODE == 3
      mv = vec4(mat3(viewMatrix) * p, 1.0); mv.xy += position.xy * (0.22 + d * 0.021);
    #elif MODE == 6
      mv = vec4(mat3(viewMatrix) * (p + vec3(0.0, position.y * (6.0 + 3.0 * aR.w), 0.0)), 1.0); mv.x += position.x * (30.0 + 16.0 * aR.y);
    #else
      mv = vec4(mat3(viewMatrix) * p, 1.0); mv.xy += position.xy * (MODE == 5 ? 0.014 + 0.0014 * d : 0.012 + 0.0022 * d);
    #endif
    vR = p;
    #if MODE == 6
      vR = (vec4(mv.xyz, 0.0) * viewMatrix).xyz;
    #elif (MODE == 1 || MODE == 4 || MODE == 5 || MODE == 2) && LEVEL > 0
      vF.x = sunShadow(p + cameraPosition);
    #else
      vF.x = 1.0;
    #endif
    gl_Position = projectionMatrix * mv; if (vA <= 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const FRAG = /* glsl */`
  varying vec2 vQ; varying float vA; varying vec4 vF; varying vec3 vR; varying float vS; uniform float uT; uniform float uWind; ${LIB}${DEPTH}
  void main() {
    vec3 dir = normalize(vR), c; float a, add = 0.0, thr = max(dot(dir, uSunDir), 0.0);
    #if MODE == 0
      a = vA * 0.70 * (1.0 - vQ.x * vQ.x * 3.4) * smoothstep(0.5, 0.0, vQ.y) * smoothstep(-0.5, -0.38, vQ.y); c = uSkyL * 1.7 + uGndL * 0.5 + uSunL * (0.4 + pow(thr, 5.0) * 2.0);
    #elif MODE == 1
      float q = length(vQ) * 2.0; a = vA * smoothstep(1.0, 0.45, q); c = vec3(0.95, 0.97, 1.0) * (uSkyL * 1.45 + uGndL * 0.5 + uSunL * vF.x * (0.9 + 1.2 * pow(thr, 4.0)));
    #elif MODE == 2
      vec2 l = vec2(vQ.x * 2.0, vQ.y * 2.0); float w = 0.62 * (1.0 - l.y * l.y) * (0.75 + 0.25 * l.y) + 0.10 * sin(l.y * 14.0) * (1.0 - abs(l.y)); if (abs(l.x) > w) discard; float rib = smoothstep(0.05, 0.0, abs(l.x)) + 0.5 * smoothstep(0.10, 0.0, abs(fract(l.y * 3.0 - abs(l.x) * 1.4) - 0.5));
      float f = vF.w; vec3 k = f < 0.25 ? vec3(0.78, 0.27, 0.04) : f < 0.5 ? vec3(0.85, 0.52, 0.08) : f < 0.62 ? vec3(0.52, 0.08, 0.035) : vec3(0.62, 0.18, 0.03); k *= 1.0 - 0.22 * rib;
      c = k * (uSkyL * 0.9 + uGndL * 0.3 + uSunL * vF.x * (max(vS, 0.0) + max(-vS, 0.0) * 0.85)); a = min(vA * 2.0, 1.0);        // a leaf lets half of the light through
    #elif MODE == 3
      float q = length(vQ) * 2.0; c = mix(vec3(0.62, 0.90, 0.10), vec3(1.0, 1.0, 0.55), smoothstep(0.24, 0.05, q)) * 1.6; a = vA * (smoothstep(0.24, 0.08, q) * 1.2 + 0.30 * pow(max(1.0 - q, 0.0), 2.0)); add = 1.0;
    #elif MODE == 4
      float q = length(vQ) * 2.0; a = vA * smoothstep(1.0, 0.3, q) * (0.10 + 0.90 * pow(thr, 3.0)) * vF.x; c = uSunL * 1.5; add = 0.7;
    #elif MODE == 5
      float q = length(vQ) * 2.0; a = vA * smoothstep(1.0, 0.5, q) * 0.85; c = vec3(0.05) * uSkyL + uSunL * vF.x * pow(thr, 3.0) * 1.3;
    #else
      vec3 w = vec3(vQ.x * 1.1 + vF.w * 9.0 + uT * 0.004 * (1.0 + uWind), vQ.y * 0.34 + vF.y * 5.0, uT * 0.006 + vF.z * 7.0); float n = texture(uNoise3, w * 0.7).r * 0.65 + texture(uNoise3, w * 2.1).g * 0.35; vec2 e = 1.0 - vQ * vQ * 4.0;
      a = clamp(e.x * e.y * 1.3 + (n - 0.5) * 1.5 - 0.30, 0.0, 1.0); a = a * a * vA * smoothstep(-0.5, -0.25, vQ.y);
      #ifdef DEEP
        a *= clamp((solidAt(gl_FragCoord.xy) + (viewMatrix * vec4(vR, 0.0)).z) / 5.0, 0.0, 1.0);
      #endif
      c = hazeAt(vR) * 1.02 + uSunL * pow(thr, 6.0) * 0.25;
    #endif
    #if MODE == 0 || MODE == 1 || MODE == 2
      c = mix(c, hazeAt(vR), hazeAmount(length(vR)));
    #endif
    if (a < 0.003) discard; gl_FragColor = vec4(finish(c) * a, a * (1.0 - add));
  }`;

export class Weather {
  constructor(scene) {
    this.off = new THREE.Vector3(); this.off64 = new THREE.Vector3(); this.off128 = new THREE.Vector3(); this.items = {}; this.t = 0; this.v = new THREE.Vector3(); this.prev = null; this.floor = 0;
    const mk = (name, mode, seed, off) => {
      const n = COUNT[name][2], r = new Rng(seed), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r.next();
      const m = soft(new THREE.Mesh(quads(n, { aR: new THREE.InstancedBufferAttribute(a, 4) }), new THREE.ShaderMaterial({ name, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, defines: { MODE: mode, LEVEL: 2 }, uniforms: { ...S, uOff: { value: off }, uK: { value: 0 }, uT: { value: 0 }, uVel: { value: this.v }, uFloor: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG })));
      m.frustumCulled = false; m.renderOrder = mode === MIST ? 9 : 20 + mode; m.visible = false; scene.add(m); this.items[name] = m;
    };
    mk('rain', RAIN, 1, this.off); mk('snow', SNOW, 2, this.off); mk('leaf', LEAF, 3, this.off); mk('fly', FLY, 4, this.off64); mk('pollen', POLLEN, 5, this.off); mk('midge', MIDGE, 6, this.off64); mk('mist', MIST, 7, this.off128); this.setQuality('high');
  }
  setLow(low) { this.setQuality(low ? 'low' : 'high'); }
  setQuality(q) { this.quality = q; const i = q === 'low' ? 0 : q === 'mid' ? 1 : 2; for (const n in this.items) { const m = this.items[n]; m.geometry.instanceCount = COUNT[n][i]; level(m.material, q, n === 'mist' && !!U.uDepth.value); } }
  // k: { rain, snow, leaf, fly 0..1, ground: height of the land here }. The rest comes from the air itself.
  update(dt, cam, wx, wy, wz, k) {
    this.t = (this.t + dt) % 3600; const w = (v, b) => ((v % b) + b) % b, A = AIR.air, H = AIR.hills;
    if (this.prev && dt > 0) { const s = Math.min(1, dt * 5), P = this.prev, V = this.v; V.x += ((wx - P.x) / dt - V.x) * s; V.y += ((wy - P.y) / dt - V.y) * s; V.z += ((wz - P.z) / dt - V.z) * s; if (V.length() > 60) V.set(0, 0, 0); } else this.prev = { x: 0, y: 0, z: 0 };
    this.prev.x = wx; this.prev.y = wy; this.prev.z = wz; this.off.set(w(wx, BOX), w(wy, BOX), w(wz, BOX)); this.off64.set(w(wx, 64), 0, w(wz, 64)); this.off128.set(w(wx, 128), 0, w(wz, 128)); this.floor = k.ground ?? wy - 1.6;
    if (A) {
      const h = A.sunDir.y, dry = (1 - k.rain) * (1 - k.snow), clear = clamp(1 - A.veil * 1.4 - A.grey * 0.8, 0, 1), green = (H.meadow || 0) + (H.pines || 0) + 0.8 * (H.autumn || 0) + 0.5 * (H.coast || 0) + 0.3 * (H.canyon || 0), day = 1 - A.night;
      k.pollen = dry * clear * day * clamp(green, 0, 1) * (0.35 + 0.65 * smoothstep(0.75, 0.2, h)); k.midge = dry * clear * clamp(1.3 - A.wind * 1.4, 0, 1) * smoothstep(0.55, 0.30, h) * smoothstep(-0.02, 0.06, h) * clamp((H.meadow || 0) + (H.pines || 0) + (H.autumn || 0) * 0.6, 0, 1);
      const fog = smoothstep(520, 230, A.far) * (1 - k.rain * 0.55) * (1 - k.snow * 0.8), morning = dry * clear * smoothstep(0.34, 0.10, Math.abs(h - 0.06)) * (A.sunDir.x > 0 ? 0.5 : 0.18) * clamp((H.meadow || 0) + (H.pines || 0) + (H.autumn || 0) + (H.coast || 0) * 0.5, 0, 1); k.mist = Math.max(fog * 0.75, morning);
    }
    for (const id in this.items) { const m = this.items[id], q = k[id] || 0; m.visible = q > 0.01 && m.geometry.instanceCount > 0; if (!m.visible) continue; m.position.copy(cam.position); const u = m.material.uniforms; u.uK.value = q; u.uT.value = this.t; u.uFloor.value = this.floor - wy; }
    level(this.items.mist.material, this.quality, !!U.uDepth.value);
  }
}
