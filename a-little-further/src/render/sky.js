// The sky: a painted dome, sun and moon, stars, big soft clouds, and a ring of far hills or mountains for each region.
// All of it travels with the camera, so it is always "very far away".
import * as THREE from 'three';
import { REGIONS, REGION_IDS } from './palettes.js';
import { Geo, lin, make } from './geo.js';
import { U, HAZE, NOISE, setSrgb } from './materials.js';
import { hash2, noise2, Rng, clamp, lerp, smoothstep, TAU } from '../core/math.js';

const srgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

// Blended, but still drawn before the world (three draws `transparent` things last, over the trees).
const BLEND = { transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };

export class Sky {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.scene = scene; this.t = 0;
    const V = () => ({ value: new THREE.Vector3() });
    this.u = { ...U, uTop: V(), uMid: V(), uSunC: V(), uMoonDir: V(), uSunTrue: V(), uStar: { value: 0 }, uVeil: { value: 0 }, uLit: V(), uShade: V(), uCover: { value: 0.5 }, uTurn: { value: 0 }, uNightK: { value: 0 } };
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: this.u,
      vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_Position = p; }`,
      fragmentShader: /* glsl */`
        varying vec3 vD; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uSunC; uniform vec3 uMoonDir; uniform vec3 uSunTrue; uniform float uVeil; uniform float uNightK; uniform float uStar;
        ${HAZE}${NOISE}
        void main() {
          vec3 d = normalize(vD); float e = d.y;
          vec3 c = mix(hazeAt(d), uMid, smoothstep(0.005, 0.30, e)); c = mix(c, uTop, smoothstep(0.10, 0.80, e));
          float s = dot(d, uSunTrue), up = smoothstep(-0.12, 0.02, uSunTrue.y) * (1.0 - uVeil);
          c = mix(c, uSunC, (pow(max(s, 0.0), 9.0) * 0.16 + pow(max(s, 0.0), 60.0) * 0.30) * up);
          c = mix(c, mix(uSunC, vec3(1.0), 0.55), smoothstep(0.99875, 0.99905, s) * smoothstep(-0.05, 0.0, e) * up);
          float m = dot(d, uMoonDir), mu = uNightK * (1.0 - uVeil * 0.9);
          c = mix(c, vec3(0.62, 0.72, 0.95), (pow(max(m, 0.0), 40.0) * 0.16 + pow(max(m, 0.0), 400.0) * 0.22) * mu);
          if (uStar > 0.03) {                                              // the milky way
            vec3 bn = vec3(0.6203, 0.4202, -0.6623), bu = vec3(0.7299, 0.0, 0.6836); float b = dot(d, bn); vec2 q = vec2(atan(dot(d, bu), dot(d, cross(bn, bu))) * 5.0, b * 6.5) + 40.0;
            float n = vnoise(q, 1024.0) * 0.5 + vnoise(q * 2.3 + 9.0, 1024.0) * 0.32 + vnoise(q * 5.1 + 3.0, 1024.0) * 0.18, w = exp(-b * b * 26.0);
            c += (vec3(0.17, 0.20, 0.30) * w + vec3(0.30, 0.32, 0.42) * w * w * smoothstep(0.38, 0.72, n)) * smoothstep(0.05, 0.36, e) * uStar * 0.62;
          }
          vec3 md = d - uMoonDir * m; float disc = smoothstep(0.99930, 0.99942, m);
          float crater = smoothstep(0.0095, 0.0075, length(md - vec3(0.012, 0.010, 0.0))) + smoothstep(0.0065, 0.005, length(md - vec3(-0.012, -0.004, 0.004))) + smoothstep(0.0050, 0.0038, length(md - vec3(0.002, -0.016, 0.0)));
          c = mix(c, vec3(1.0, 0.975, 0.89) - clamp(crater, 0.0, 1.0) * 0.09, disc * mu);
          gl_FragColor = vec4(c, 1.0);
        }` }));
    dome.frustumCulled = false; dome.renderOrder = -10; this.group.add(dome); this.dome = dome;
    this.makeStars(); this.makeLights(); this.makeHills(); this.makeClouds(); this.makeBirds();
  }
  makeStars() {
    const r = new Rng(77), n = 980, p = new Float32Array(n * 3), s = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const a = r.range(0, TAU), y = Math.pow(r.next(), 0.8), q = Math.sqrt(1 - y * y); let X = Math.cos(a) * q, Y = y + 0.03, Z = Math.sin(a) * q; if (i > 620) { const k = X * 0.6203 + Y * 0.4202 - Z * 0.6623 - (r.next() + r.next() - 1) * 0.26; X -= 0.6203 * k; Y -= 0.4202 * k; Z += 0.6623 * k; if (Y < 0) { X = -X; Y = -Y; Z = -Z; } const l = Math.hypot(X, Y, Z); X /= l; Y /= l; Z /= l; } p[i * 3] = X; p[i * 3 + 1] = Y; p[i * 3 + 2] = Z; s[i * 2] = i < 90 ? r.range(3.4, 4.8) : i > 620 ? r.range(1.2, 2.2) : r.range(1.7, 2.7); s[i * 2 + 1] = r.next(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    this.uPx = { value: 1 };
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, depthTest: false, depthWrite: false, uniforms: { ...this.u, uPx: this.uPx },
      vertexShader: `attribute vec2 aS; varying float vA; uniform float uTime; uniform float uPx; uniform float uStar; void main() { gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_PointSize = aS.x * uPx; vA = uStar * (0.62 + 0.38 * sin(uTime * (1.0 + aS.y * 2.0) + aS.y * 40.0)) * smoothstep(0.02, 0.25, position.y); }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.97, 0.88, vA * smoothstep(0.5, 0.2, d)); }` }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; this.group.add(this.stars);
  }
  // Lights of farms and villages on the far hills.
  makeLights() {
    const r = new Rng(31), P = [], S = [], R = 840; for (let c = 0; c < 13; c++) { const a = (c + r.range(-0.3, 0.3)) / 13 * TAU, big = c % 3 === 0, y = r.range(9, 24); for (let i = 0, n = big ? 9 : r.int ? r.int(2, 4) : 3; i < n; i++) { const b = a + r.range(-1, 1) * (big ? 0.045 : 0.014); P.push(Math.sin(b) * R, y + r.range(-3, 3), Math.cos(b) * R); S.push(r.range(1.8, 3.2), r.next()); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(S), 2));
    this.farms = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, depthTest: false, depthWrite: false, uniforms: { ...this.u, uPx: this.uPx },
      vertexShader: `attribute vec2 aS; varying float vA; uniform float uTime; uniform float uPx; uniform float uNightK; uniform float uVeil; void main() { gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_PointSize = aS.x * uPx * 2.0; vA = uNightK * (1.0 - uVeil) * (0.85 + 0.15 * sin(uTime * (1.0 + aS.y * 3.0) + aS.y * 40.0)); }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.78, 0.42, vA * (smoothstep(0.24, 0.16, d) + 0.35 * smoothstep(0.5, 0.1, d))); }` }));
    this.farms.frustumCulled = false; this.farms.renderOrder = -7.5; this.group.add(this.farms);
  }
  // Far hills: two rings of simple facets per region. They rise and sink when you ride into another region.
  makeHills() {
    this.hills = {};
    this.hillMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.u, uRise: { value: 1 } },
      vertexShader: `attribute vec4 color; varying vec3 vC; varying float vL; varying vec3 vR; varying float vN; uniform float uRise; uniform vec3 uSunDir; void main() { vec3 p = position; p.y = p.y > 0.0 ? p.y * uRise : p.y; vC = color.rgb; vL = color.a; vR = p; vN = dot(normal, uSunDir); gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0); }`,
      fragmentShader: /* glsl */`varying vec3 vC; varying float vL; varying vec3 vR; varying float vN; uniform vec3 uLit; uniform vec3 uShade; uniform float uVeil; uniform float uRise; uniform float uNightK; ${HAZE}
        void main() { vec3 h = hazeAt(vR); vec3 c = vC * mix(uShade, uLit, smoothstep(-0.25, 0.75, vN)); float e = vR.y / length(vR.xz);
          float f = mix(vL, 1.0, 1.0 - smoothstep(-0.005, 0.085, e)); f = max(f, vL * 0.9); f = clamp(f + (1.0 - uRise) * 0.7, 0.0, 1.0); f = mix(f, 1.0, uVeil);
          gl_FragColor = vec4(mix(c, h, f), 1.0); }` });
    REGION_IDS.forEach((id, ri) => {
      const H = REGIONS[id].hills, g = new Geo();
      const layer = (R, n, amp, seed, col, haze, cap) => {
        const top = [], cap2 = [], mid = [], base = [], T = amp * R * 0.24;
        for (let i = 0; i < n; i++) {
          const u = i / n, a = u * TAU, per = f => noise2(u * f, 0.5, seed) * (1 - smoothstep(0.86, 1, u)) + noise2((u - 1) * f, 0.5, seed) * smoothstep(0.86, 1, u); let h;
          if (H.shape === 'peak') { const k = i % 2 ? 1 : 0.66; h = (0.22 + 0.95 * per(6)) * k * (0.80 + 0.35 * per(17)) + hash2(i, seed, 3) * 0.10; }
          else if (H.shape === 'mesa') { const q = per(15), t = per(6); h = q > 0.56 ? 0.72 + 0.28 * Math.round(t * 3) / 3 : q > 0.45 ? 0.34 : 0.14 + 0.06 * t; }
          else h = 0.10 + 0.72 * smoothstep(0.15, 0.85, per(6)) + 0.26 * smoothstep(0.2, 0.8, per(15));
          h *= T; const pk = H.shape === 'peak', ja = (hash2(i, 1, seed) - 0.5) * TAU / n * (pk ? 0.8 : 0.2), rr = R * (1 + (hash2(i, 2, seed) - 0.5) * 0.10);
          top.push([Math.cos(a + ja) * rr, h, Math.sin(a + ja) * rr]);
          const bb = a + (hash2(i, 5, seed) - 0.5) * TAU / n * 0.9, mr = R * (0.86 + hash2(i, 6, seed) * 0.08), mh = H.shape === 'mesa' ? h * 0.62 : h * lerp(0.30, 0.5, hash2(i, 7, seed)); mid.push([Math.cos(bb) * mr, mh, Math.sin(bb) * mr]);
          const cq = pk ? lerp(0.60, 0.86, hash2(i, 8, seed)) : 0.8, ca = lerp(bb, a + ja, 0.6), cr = lerp(mr, rr, 0.6); cap2.push([Math.cos(ca) * cr, lerp(mh, h, cq), Math.sin(ca) * cr]);
          base.push([Math.cos(a) * R * 0.78, -R * 0.05, Math.sin(a) * R * 0.78]);
        }
        const C = srgbOf(col), S = cap ? srgbOf(cap) : null;
        const face = (a, b, c, hi) => { g.col(S && hi && (a[1] + b[1] + c[1]) / 3 > T * 0.40 ? S : C, haze); g.tri(...a, ...b, ...c); };
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(top[i], top[j], cap2[i], true); face(top[j], cap2[j], cap2[i], true); face(cap2[i], cap2[j], mid[i]); face(cap2[j], mid[j], mid[i]); g.col(C, haze); g.tri(...mid[i], ...mid[j], ...base[i]); g.tri(...mid[j], ...base[j], ...base[i]); }
      };
      const peak = H.shape === 'peak';
      layer(1000, peak ? 110 : 96, H.height * (peak ? 1.25 : 1.0), 100 + ri * 7, H.far, peak ? 0.26 : 0.36, H.cap);
      layer(860, peak ? 96 : 96, H.height * (peak ? 0.42 : 0.5), 200 + ri * 7, H.near, peak ? 0.18 : 0.2, null);
      // the ring is seen from inside: make every face look inwards
      const N = g.n, P = g.p; for (let i = 0; i < N.length; i += 3) if (N[i] * P[i] + N[i + 2] * P[i + 2] > 0) { N[i] *= -1; N[i + 1] *= -1; N[i + 2] *= -1; }
      const m = new THREE.Mesh(g.build(), this.hillMat.clone()); m.material.uniforms = { ...this.hillMat.uniforms, uRise: { value: 0 } }; m.frustumCulled = false; m.renderOrder = -8; m.visible = false; this.group.add(m); this.hills[id] = m;
    });
  }
  makeClouds() {
    const shapes = [[[0, 0, 0, 1, 0.62], [0.95, -0.08, 0.1, 0.7, 0.42], [-0.9, -0.1, 0, 0.75, 0.40], [0.42, 0.38, 0, 0.62, 0.5], [-0.35, 0.28, 0.12, 0.6, 0.42], [1.55, -0.2, 0, 0.42, 0.22], [-1.5, -0.2, 0, 0.4, 0.2]],
      [[0, 0, 0, 0.8, 0.5], [0.75, 0.1, 0, 0.75, 0.62], [1.35, -0.12, 0, 0.6, 0.34], [-0.75, -0.12, 0.1, 0.6, 0.34], [0.95, 0.55, 0, 0.45, 0.4], [-1.35, -0.22, 0, 0.42, 0.18]]];
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, ...BLEND, uniforms: this.u,
      vertexShader: /* glsl */`attribute vec4 aC; varying vec3 vN; varying vec3 vR; varying float vS; varying float vY; uniform float uCover; uniform float uTurn; uniform float uTime;
        void main() { float on = smoothstep(aC.w, aC.w + 0.12, uCover); vS = on; float a = aC.x + uTurn; float c = cos(a), s = sin(a);
          vec3 p = position; p.y = max(p.y, -0.17); vY = p.y; p *= aC.z * on; mat3 r = mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
          vec3 q = r * (p + vec3(0.0, aC.y, 1000.0)); vR = q; vN = r * normal; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * q, 1.0); if (on < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: /* glsl */`varying vec3 vN; varying vec3 vR; varying float vS; varying float vY; uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uMid; uniform vec3 uSunDir; uniform float uVeil; ${HAZE}
        uniform vec3 uCl; uniform vec3 uCs;
        void main() { vec3 n = normalize(vN); float l = dot(n, uSunDir) * 0.55 + n.y * 0.5 + 0.12 + vY * 0.12; float e = vR.y / length(vR);
          vec3 c = mix(uCs, uCl, smoothstep(-0.12, 0.62, l)); c = mix(c, hazeAt(vR), 0.62 * (1.0 - smoothstep(0.03, 0.30, e))); c = mix(c, mix(hazeAt(vR), uMid, smoothstep(0.0, 0.3, e)), uVeil * 0.93); gl_FragColor = vec4(c, 1.0); }` });
    this.u.uCl = { value: new THREE.Vector3() }; this.u.uCs = { value: new THREE.Vector3() }; mat.uniforms = this.u;
    const r = new Rng(4242); this.clouds = [];
    shapes.forEach((S, si) => {
      const g0 = make(g => { S.forEach((b, i) => g.blob(b[0], b[1], b[2], b[3], b[4], b[3] * 0.8, 2, 0.05, i + 5, 0.72)); }); g0.deleteAttribute('color');
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', g0.attributes.position); g.setAttribute('normal', g0.attributes.normal);
      const n = 11, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const big = i < 5, k = big ? (i + si * 0.5) / 5 : (i - 5 + si * 0.5) / 6 + 0.05; a[i * 4] = (k + r.range(-0.018, 0.018)) * TAU; a[i * 4 + 1] = big ? r.range(150, 230) : r.range(330, 600); a[i * 4 + 2] = big ? r.range(115, 175) : r.range(50, 95); a[i * 4 + 3] = r.range(0.0, 0.85); }
      g.setAttribute('aC', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -9 + 0.5; this.group.add(m); this.clouds.push(m);
    });
  }
  makeBirds() {
    const g0 = make(g => { g.col('#ffffff').tri(0, 0, 0.25, 0, 0, -0.2, 1, 0, -0.1); g.tri(0, 0, 0.25, -1, 0, -0.1, 0, 0, -0.2); }), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', g0.attributes.position);
    const r = new Rng(9), n = 9, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = r.range(-22, 22); a[i * 4 + 1] = r.range(-5, 5); a[i * 4 + 2] = r.range(-16, 16); a[i * 4 + 3] = r.next(); }
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.birds = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, uC: { value: new THREE.Vector3(0.2, 0.24, 0.3) } },
      vertexShader: `attribute vec4 aB; varying vec3 vR; uniform float uTime; void main() { vec3 p = position; float f = sin(uTime * (6.0 + aB.w * 2.0) + aB.w * 30.0); f *= smoothstep(-0.4, 0.4, sin(uTime * 0.7 + aB.w * 20.0)); p.y += abs(p.x) * (0.18 + 0.6 * f); p = p * 0.75 + aB.xyz + vec3(0.0, f * -0.12, 0.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); vR = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vR; uniform vec3 uC; ${HAZE} void main() { gl_FragColor = vec4(mix(uC, hazeAt(vR), clamp(hazeAmount(length(vR)) + 0.1, 0.0, 1.0)), 1.0); }` }));
    this.birds.frustumCulled = false; this.scene.add(this.birds);
  }
  // air: from airAt(); w: region weights by id; px: pixel ratio
  update(air, w, dt, camPos, px) {
    const u = this.u; setSrgb(u.uTop, air.top); setSrgb(u.uMid, air.mid); setSrgb(u.uSunC, air.sun); setSrgb(u.uCl, air.cl); setSrgb(u.uCs, air.cs);
    u.uMoonDir.value.copy(air.moonDir); u.uSunTrue.value.copy(air.sunDir); u.uStar.value = air.star * clamp(1 - air.veil * 1.6, 0, 1) * (1 - air.grey * 0.7); u.uVeil.value = clamp(air.veil * 1.05, 0, 1); u.uCover.value = air.cloud; u.uNightK.value = smoothstep(0.3, 0.9, air.night); this.uPx.value = px;
    const b = 0.30 + 0.70 * (1 - air.night), d = air.grey; u.uLit.value.set(lerp(1, air.sun[0], 0.6) * b * 1.06, lerp(1, air.sun[1], 0.6) * b * 1.02, lerp(1, air.sun[2], 0.6) * b); if (air.night > 0.5) u.uLit.value.multiply(_n.set(0.8, 0.95, 1.35));
    u.uShade.value.set(lerp(0.70, air.amb[0], 0.5) * b, lerp(0.74, air.amb[1], 0.5) * b, lerp(0.84, air.amb[2], 0.5) * b).lerp(u.uLit.value, d * 0.5);
    this.t += dt; u.uTurn.value += dt * 0.0011 * (0.4 + air.wind * 1.4);
    this.group.position.copy(camPos);
    for (const id of REGION_IDS) { const m = this.hills[id], k = w[id] || 0; m.visible = k > 0.02 && air.veil < 0.98; m.material.uniforms.uRise.value = smoothstep(0, 1, k); m.renderOrder = -8 + k * 0.1; }
    this.stars.visible = u.uStar.value > 0.02; this.farms.visible = u.uNightK.value * (1 - u.uVeil.value) > 0.05; const bv = air.night < 0.6 && air.veil < 0.9; this.birds.visible = bv;
    if (bv) { const a = this.t * 0.035, R = 120; this.birds.position.set(camPos.x + Math.cos(a) * R, camPos.y + 38 + Math.sin(this.t * 0.13) * 6, camPos.z + Math.sin(a * 1.3) * R + 40); this.birds.rotation.y = -a + Math.PI; }
  }
}
const _n = new THREE.Vector3();
