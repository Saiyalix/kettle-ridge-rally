// The sky: air, sun, moon, stars and the Milky Way, volumetric clouds, a rainbow after rain, and rings of far hills or mountains for each region.
// All of it travels with the camera, so it is always "very far away". It is drawn after the solid world, only where nothing stands in front of it.
// The clouds are real volumes (light marches through them), but nobody has to wait for that: they are drawn into a picture of the whole sky,
// one narrow slice per frame, and that picture drifts, so on the screen a cloud costs three texture reads.
import * as THREE from 'three';
import { REGIONS, REGION_IDS } from './palettes.js';
import { Geo, lin, make } from './geo.js';
import { CU } from './clouds.js';
import { S, U, AIR, LIB, BASE, SKY, setSrgb } from './soft.js';
import { hash2, noise2, Rng, clamp, damp, lerp, smoothstep, TAU } from '../core/math.js';

const srgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
// Blended, but still drawn before everything see-through (three draws `transparent` things last).
const BLEND = { transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const FAR = 'gl_Position = gl_Position.xyww;';                              // at the very back: hidden by everything solid
const MAP = { high: [2560, 512, 128, 28], mid: [1536, 384, 192, 24], low: [704, 176, 88, 16] };      // cloud picture: wide, high, slices, steps through a cloud
const _n = new THREE.Vector3();

export class Sky {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.scene = scene; this.t = 0; this.quality = 'high';
    const V = () => ({ value: new THREE.Vector3() });
    this.u = { ...S, uSunC: V(), uMoonDir: V(), uSunTrue: V(), uStar: { value: 0 }, uVeil: { value: 0 }, uNightK: { value: 0 }, uBow: { value: 0 }, uTexel: { value: new THREE.Vector2() }, uMoonC: { value: new THREE.Vector3(1.0, 0.95, 0.80) } };
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({ name: 'sky', side: THREE.BackSide, depthWrite: false, uniforms: this.u, defines: { LEVEL: 2 },
      vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); ${FAR} }`,
      fragmentShader: /* glsl */`
        varying vec3 vD; uniform vec3 uSunC; uniform vec3 uMoonDir; uniform vec3 uSunTrue; uniform vec3 uMoonC; uniform float uVeil; uniform float uNightK; uniform float uStar; uniform float uBow; uniform float uTime; uniform vec2 uTexel;
        ${LIB}${SKY}
        void main() {
          vec3 d = normalize(vD); float e = d.y; vec3 c = clearSky(d);
          float s = dot(d, uSunTrue), sp = max(s, 0.0), up = smoothstep(-0.12, 0.02, uSunTrue.y) * (1.0 - uVeil);
          c = mix(c, uSunC, (pow(sp, 9.0) * 0.14 + pow(sp, 60.0) * 0.26) * up); c += uSunC * (pow(sp, 700.0) * 0.9 + pow(sp, 160.0) * 0.18) * up;                    // the bright air round the sun
          float m = dot(d, uMoonDir), mp = max(m, 0.0), mu = uNightK * (1.0 - uVeil * 0.9);
          c += vec3(0.16, 0.24, 0.42) * (pow(mp, 40.0) * 0.16 + pow(mp, 500.0) * 0.35) * mu;
          if (uStar > 0.03) {                                              // the Milky Way: billows of light with dark lanes
            vec3 bn = vec3(0.6203, 0.4202, -0.6623); float b = dot(d, bn), w = exp(-b * b * 24.0);
            if (w > 0.02) { vec3 q = d * vec3(1.0, 1.0, 1.0) - bn * b * 0.45; float n = texture(uNoise3, q * 0.72 + 0.2).r * 0.55 + texture(uNoise3, q * 1.9 + 0.6).r * 0.30 + texture(uNoise3, q * 5.0).a * 0.15, dark = smoothstep(0.42, 0.60, texture(uNoise3, q * 1.05 + 0.71).r) * exp(-b * b * 160.0);
              c += (vec3(0.020, 0.026, 0.055) * w + (vec3(0.085, 0.095, 0.17) + vec3(0.10, 0.05, 0.02) * exp(-b * b * 90.0)) * w * w * smoothstep(0.34, 0.68, n)) * (1.0 - 0.75 * dark) * smoothstep(0.05, 0.36, e) * uStar; }
          }
          if (m > 0.9985 && mu > 0.01) {                                      // the moon: a ball with seas, craters and light from one side
            vec3 X = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), Y = cross(X, uMoonDir); vec2 q = vec2(dot(d, X), dot(d, Y)) / 0.0385; float r2 = dot(q, q);
            if (r2 < 1.1) { float h = sqrt(max(1.0 - r2, 0.0)); vec3 N = vec3(q, h); float sea = smoothstep(0.40, 0.58, texture(uNoise3, N * 0.27 + vec3(0.13, 0.42, 0.7)).r), cr = texture(uNoise3, N * 0.62 + 0.3).b, cr2 = texture(uNoise3, N * 0.62 + 0.3 + vec3(0.03, 0.017, 0.0)).b;
              float lit = smoothstep(-0.25, 0.55, dot(N, normalize(vec3(-0.55, 0.30, 0.72)))); vec3 mc = uMoonC * (1.0 - 0.42 * sea) * (1.0 + (cr - cr2) * 0.7) * (0.10 + 0.95 * lit); c = mix(c, mc * 1.15, smoothstep(1.0, 0.94, r2) * mu * smoothstep(-0.01, 0.03, e)); }
          }
          vec3 disc = uSunC * 9.0 * smoothstep(0.99868, 0.99902, s) * smoothstep(-0.05, 0.0, e) * up;
          vec4 q;
          #if LEVEL > 0                                                      // four looks, half a dot aside: exactly even out the 2 x 2 pattern the picture is sampled in
            { vec2 o = uTexel, k = vec2(o.x, -o.y); q = 0.25 * (cloudTap(d, o) + cloudTap(d, -o) + cloudTap(d, k) + cloudTap(d, -k)); }
            if (q.a > 0.004) { float cl = max(uMapK.y, 0.05); q /= cl;        // close by the picture is too coarse: soft billows with their own light and shade
              vec2 p = d.xz / max(e, 0.05) * 1.35 + uMapOff.xy, so = normalize(uSunDir.xz + 1e-4) * 0.12; float k = smoothstep(0.03, 0.14, e) * smoothstep(0.3, 0.9, cl), f = texture(uNoise3, vec3(p * 0.62, 0.5)).b * 0.65 + texture(uNoise3, vec3(p * 1.5, 0.2)).b * 0.35;
              float a2 = smoothstep(0.08, 0.92, clamp(q.a * 1.35 - 0.12 - (0.62 - f) * 0.75 * (1.0 - q.a), 0.0, 1.0)); q *= mix(1.0, a2 / max(q.a, 0.02), k);
              q.r *= 1.0 + (f - texture(uNoise3, vec3((p + so) * 0.62, 0.5)).b * 0.65 - texture(uNoise3, vec3((p + so * 0.5) * 1.5, 0.2)).b * 0.35) * 0.5 * k; q *= cl; }
          #else
            q = cloudRaw(d);
          #endif
          c += disc * (1.0 - q.a) * (1.0 - q.a);
          if (uBow > 0.01) {                                                // a rainbow: 42 degrees round the point opposite the sun, a weak second one outside it, brighter sky inside
            float a = acos(clamp(-s, -1.0, 1.0)) * 57.2958, x = (a - 39.6) / 2.6, y = (54.0 - a) / 4.0 + 1.0; vec3 k = exp(-pow(vec3(x) - vec3(0.86, 0.52, 0.20), vec3(2.0)) * vec3(18.0, 20.0, 16.0)), k2 = exp(-pow(vec3(y - 0.5) - vec3(0.86, 0.52, 0.20), vec3(2.0)) * 14.0);
            float g = uBow * smoothstep(-0.02, 0.08, e) * (0.75 + 0.5 * texture(uNoise3, d * 0.8).g); c = c * (1.0 - 0.10 * g) + (k * 0.34 + k2 * 0.07 + smoothstep(40.0, 30.0, a) * 0.05) * g * uSunC; }
          vec4 l = cloudLight(q, d); l.rgb += uSunC * q.b * (pow(sp, 14.0) * 0.3) * up; c = c * (1.0 - l.a) + l.rgb;
          gl_FragColor = vec4(finish(c), 1.0);
        }` }));
    dome.frustumCulled = false; dome.renderOrder = 90; this.group.add(dome); this.dome = dome;
    this.makeStars(); this.makeLights(); this.makeHills(); this.makeClouds(); this.makeBirds();
  }
  setQuality(q) { this.quality = q; const D = this.dome.material.defines, lv = q === 'low' ? 0 : q === 'mid' ? 1 : 2; if (D.LEVEL !== lv) { D.LEVEL = lv; this.dome.material.needsUpdate = true; } this.fresh = true; }
  makeStars() {
    const r = new Rng(77), n = 980, p = new Float32Array(n * 3), s = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const a = r.range(0, TAU), y = Math.pow(r.next(), 0.8), q = Math.sqrt(1 - y * y); let X = Math.cos(a) * q, Y = y + 0.03, Z = Math.sin(a) * q; if (i > 620) { const k = X * 0.6203 + Y * 0.4202 - Z * 0.6623 - (r.next() + r.next() - 1) * 0.26; X -= 0.6203 * k; Y -= 0.4202 * k; Z += 0.6623 * k; if (Y < 0) { X = -X; Y = -Y; Z = -Z; } const l = Math.hypot(X, Y, Z); X /= l; Y /= l; Z /= l; } p[i * 3] = X; p[i * 3 + 1] = Y; p[i * 3 + 2] = Z; s[i * 2] = i < 90 ? r.range(3.4, 4.8) : i > 620 ? r.range(1.2, 2.2) : r.range(1.7, 2.7); s[i * 2 + 1] = r.next(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    this.uPx = { value: 1 };
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, depthWrite: false, uniforms: { ...this.u, uPx: this.uPx },
      vertexShader: `attribute vec2 aS; varying float vA; uniform float uTime; uniform float uPx; uniform float uStar; varying float vT; uniform vec3 uMoonDir; ${BASE}${SKY} void main() { gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); ${FAR} vT = aS.y; gl_PointSize = aS.x * uPx; vA = uStar * (0.62 + 0.38 * sin(uTime * (1.0 + aS.y * 2.0) + aS.y * 40.0)) * smoothstep(0.02, 0.25, position.y) * (1.0 - cloudRaw(position).a) * step(dot(normalize(position), uMoonDir), 0.9991); }`,
      fragmentShader: `varying float vA; varying float vT; ${LIB} void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(finish(mix(vec3(0.75, 0.86, 1.25), vec3(1.25, 0.92, 0.62), smoothstep(0.3, 0.9, vT)) * 1.3), vA * smoothstep(0.5, 0.12, d)); }` }));
    this.stars.frustumCulled = false; this.stars.renderOrder = 91; this.group.add(this.stars);
  }
  // Lights of farms and villages on the far hills.
  makeLights() {
    const r = new Rng(31), P = [], S = [], R = 840; for (let c = 0; c < 13; c++) { const a = (c + r.range(-0.3, 0.3)) / 13 * TAU, big = c % 3 === 0, y = r.range(9, 24); for (let i = 0, n = big ? 9 : r.int ? r.int(2, 4) : 3; i < n; i++) { const b = a + r.range(-1, 1) * (big ? 0.045 : 0.014); P.push(Math.sin(b) * R, y + r.range(-3, 3), Math.cos(b) * R); S.push(r.range(1.8, 3.2), r.next()); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(S), 2));
    this.farms = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, depthWrite: false, uniforms: { ...this.u, uPx: this.uPx },
      vertexShader: `attribute vec2 aS; varying float vA; uniform float uTime; uniform float uPx; uniform float uNightK; uniform float uVeil; void main() { gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); ${FAR} gl_PointSize = aS.x * uPx * 2.0; vA = uNightK * (1.0 - uVeil) * (0.85 + 0.15 * sin(uTime * (1.0 + aS.y * 3.0) + aS.y * 40.0)); }`,
      fragmentShader: `varying float vA; ${LIB} void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(finish(vec3(2.2, 1.1, 0.32)), vA * (smoothstep(0.24, 0.16, d) + 0.35 * smoothstep(0.5, 0.1, d))); }` }));
    this.farms.frustumCulled = false; this.farms.renderOrder = 93; this.group.add(this.farms);
  }
  // Far hills: three rings per region, each behind the next, with mist lying between them. They rise and sink when you ride into another region.
  makeHills() {
    this.hills = {};
    this.hillMat = new THREE.ShaderMaterial({ name: 'hills', depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.u, uRise: { value: 1 }, uSoftK: { value: 1 } },
      vertexShader: `attribute vec4 color; varying vec3 vC; varying float vL; varying vec3 vR; varying vec3 vN; uniform float uRise; void main() { vec3 p = position; p.y = p.y > 0.0 ? p.y * uRise : p.y; vC = color.rgb; vL = color.a; vR = p; vN = normal; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0); ${FAR} }`,
      fragmentShader: /* glsl */`varying vec3 vC; varying float vL; varying vec3 vR; varying vec3 vN; uniform float uVeil; uniform float uRise; uniform float uSoftK; ${LIB}${SKY}      // uSoftK: 1 = rolling hills with woods and meadows, 0 = mountains: plain facets
        void main() { vec3 h = clearSky(normalize(vR)); float R = length(vR.xz), e = vR.y / R; vec3 w = vR * 0.0042; float n = texture(uNoise3, w).r, n1 = texture(uNoise3, w + uSunDir * 0.07).r, n2 = texture(uNoise3, w * 3.7).b, n3 = texture(uNoise3, w * 3.7 + uSunDir * 0.08).b, wood = smoothstep(0.44, 0.56, texture(uNoise3, w * 1.7 + 0.4).g + (n2 - 0.5) * 0.25);
          float dl = clamp(dot(normalize(vN * mix(vec3(0.55, 1.0, 0.55), vec3(0.18, 1.0, 0.18), uSoftK) + vec3(0.0, 0.35, 0.0)), uSunDir) * 0.70 + 0.22 + ((n - n1) * 0.5 + (n2 - n3) * 0.22 * wood) * uSoftK, 0.0, 1.0); vec3 c = vC * mix(1.0, mix(1.04, 0.80, wood), uSoftK) * (uSunL * dl * 1.05 + mix(uGndL, uSkyL, clamp(mix(vN.y, 0.5, 0.7 * uSoftK) * 0.5 + 0.6, 0.0, 1.0)) * (0.92 + 0.12 * (n - 0.5) * uSoftK));       // valleys, meadows and woods that catch the sun
          float mist = smoothstep(0.035 + 0.03 * n, -0.012, e - vL * 0.05);                                                                                  // lies at the foot of every ring, thicker further back
          float f = max(vL, mist * 0.92); f = clamp(f + (1.0 - uRise) * 0.7, 0.0, 1.0); f = mix(f, 1.0, uVeil); gl_FragColor = vec4(finish(mix(c, h, f)), 1.0); }` });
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
        const C = lin(col), S = cap ? lin(cap) : null;
        const face = (a, b, c, hi) => { g.col(S && hi && (a[1] + b[1] + c[1]) / 3 > T * 0.40 ? S : C, haze); g.tri(...a, ...b, ...c); };
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(top[i], top[j], cap2[i], true); face(top[j], cap2[j], cap2[i], true); face(cap2[i], cap2[j], mid[i]); face(cap2[j], mid[j], mid[i]); g.col(C, haze); g.tri(...mid[i], ...mid[j], ...base[i]); g.tri(...mid[j], ...base[j], ...base[i]); }
      };
      const peak = H.shape === 'peak';
      layer(1000, peak ? 84 : 150, H.height * (peak ? 1.15 : 0.9), 300 + ri * 7, H.far, peak ? 0.34 : 0.62, H.cap); layer(930, peak ? 92 : 170, H.height * (peak ? 1.05 : 0.62), 100 + ri * 7, H.far, peak ? 0.12 : 0.34, H.cap); layer(860, peak ? 96 : 150, H.height * (peak ? 0.42 : 0.36), 200 + ri * 7, H.near, peak ? 0.16 : 0.2, null);
      // the ring is seen from inside: make every face look inwards
      const N = g.n, P = g.p; for (let i = 0; i < N.length; i += 3) if (N[i] * P[i] + N[i + 2] * P[i + 2] > 0) { N[i] *= -1; N[i + 1] *= -1; N[i + 2] *= -1; }
      const m = new THREE.Mesh(g.build(), this.hillMat.clone()); m.material.uniforms = { ...this.hillMat.uniforms, uRise: { value: 0 }, uSoftK: { value: peak ? 0 : H.shape === 'mesa' ? 0.4 : 1 } }; m.frustumCulled = false; m.renderOrder = 92; m.visible = false; this.group.add(m); this.hills[id] = m;
    });
  }
  // The picture of the clouds: three of them, two on show (the older melts into the newer), one being drawn, slice by slice.
  makeClouds() {
    this.cu = { uNoise3: CU.uNoise3, uAt: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCover: { value: 0.5 }, uWisp: { value: 0.5 }, uBelly: { value: 0.6 } }; this.at = new THREE.Vector2(); this.stamp = [0, 1, 2].map(() => new THREE.Vector2()); this.slice = 0; this.made = 0; this.fresh = true;
    this.cm = new THREE.ShaderMaterial({ name: 'clouds', depthTest: false, depthWrite: false, defines: { STEPS: 24 }, uniforms: this.cu, vertexShader: 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`varying vec2 vU; uniform highp sampler3D uNoise3; uniform vec2 uAt; uniform vec3 uSun; uniform float uCover; uniform float uWisp; uniform float uBelly;
        const float LO = 0.95, HI = 2.35;                                   // km above you
        float dens(vec3 p, float lod, float fine) {
          float h = (p.y - LO) / (HI - LO); if (h < 0.0 || h > 1.0) return 0.0; vec3 q = vec3(p.x - uAt.x, p.y, p.z - uAt.y);
          vec4 big = textureLod(uNoise3, q * vec3(0.041, 0.05, 0.041), 0.0), a = textureLod(uNoise3, q * vec3(0.225, 0.22, 0.225) + vec3(0.0, 0.31, 0.0), lod);
          float th = mix(1.00, 0.40, uCover), v = a.r * 0.74 + big.g * 0.46 + 0.02, top = 0.35 + 0.65 * smoothstep(0.35, 0.75, big.g);
          float d = (v - th) * 3.1 - smoothstep(top * 0.30, top, h) * 1.35; if (d <= -0.12) return 0.0;      // flat below, heaped up above
          d += smoothstep(-0.12, 0.22, d) * (textureLod(uNoise3, q * vec3(0.43, 0.50, 0.43) + 0.17, lod).r - 0.52) * 1.0 * smoothstep(-0.05, 0.35, h);                   // the big heads of the cauliflower
          if (d > 0.0 && fine > 0.0) d -= (1.0 - textureLod(uNoise3, q * 1.05, lod).b) * 0.46 * (1.0 - 0.75 * min(d, 1.0)) * fine;
          return clamp(d * 1.7, 0.0, 1.0) * smoothstep(0.0, 0.045, h);
        }
        void main() {
          float y = max(vU.y * vU.y, 0.012), az = (vU.x - 0.5) * 6.2831853, c = sqrt(1.0 - y * y); vec3 d = vec3(sin(az) * c, y, cos(az) * c); float t0 = LO / y, len = min((HI - LO) / y, 7.0), st = len / float(STEPS), lod = clamp(log2(t0 * 0.10), 0.0, 2.5);
          float T = 1.0, lit = 0.0, amb = 0.0, t = t0 + st * (STEPS < 20 ? 0.5 : 0.125 + 0.25 * mod(floor(gl_FragCoord.x) * 2.0 + floor(gl_FragCoord.y) * 3.0, 4.0));       // 2 x 2 pattern: four times as many layers for the same work
          for (int i = 0; i < STEPS; i++) { vec3 p = d * t; float k = dens(p, lod, 1.0);
            if (k > 0.002) { float s = 0.0; for (int j = 1; j < 4; j++) s += dens(p + uSun * (0.075 * float(j * j)), lod + 0.4, j == 1 ? 1.0 : 0.0) * float(j) * 0.13; float h = (p.y - LO) / (HI - LO), a = 1.0 - exp(-k * st * 14.0);
              float l = exp(-s * 2.6) * 0.78 + exp(-s * 0.4) * 0.22; lit += T * a * l * (0.50 + 0.50 * smoothstep(0.0, 0.35, h)); amb += T * a * (uBelly + (1.0 - uBelly) * smoothstep(0.0, 0.55, h)); T *= 1.0 - a; if (T < 0.01) break; }
            t += st; }
          float A = 1.0 - T;
          if (uWisp > 0.02) { vec2 w = d.xz / y * 6.5; vec3 q = vec3((w.x - uAt.x * 0.4) * 0.021 + (w.y) * 0.013, 0.37, (w.y - uAt.y * 0.4) * 0.058 - w.x * 0.030); float n = textureLod(uNoise3, q, 0.0).r * 0.6 + textureLod(uNoise3, q * vec3(2.3, 1.0, 3.1) + 0.3, 0.0).a * 0.4, b = textureLod(uNoise3, vec3(w * 0.011, 0.8), 0.0).g;
            float a = smoothstep(0.50, 0.85, n) * smoothstep(0.42, 0.66, b) * uWisp * 0.62 * smoothstep(0.05, 0.25, y); lit += T * a * 0.95; amb += T * a * 0.8; A += T * a; }          // high up: thin feathers of ice
          gl_FragColor = vec4(lit, amb, A * (1.0 - A) * 2.4, A);
        }` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.cm); q.frustumCulled = false; this.cs = new THREE.Scene(); this.cs.matrixWorldAutoUpdate = false; this.cs.add(q); this.cc = new THREE.Camera(); this.maps = null;
  }
  // Once per frame, before the picture is drawn: the next slice. The first time (and after a change of quality) bigger ones, so the sky is there at once.
  prepare(R) { this.slice_(R); if (this.made === 0) this.slice_(R); }
  slice_(R) {
    const M = MAP[this.quality] || MAP.high; if (this.fresh || !this.maps) { this.fresh = false; if (this.size !== M) { this.size = M; this.maps?.forEach(m => m.dispose()); this.maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(M[0], M[1], { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false })); this.cm.defines.STEPS = M[3]; this.u.uTexel.value.set(0.5 / M[0], 0.5 / M[1]); this.cm.needsUpdate = true; this.slice = 0; this.made = 0; } }
    const m = this.maps[2], big = this.made === 0, w = M[0] / M[2] * (big ? 8 : 1); if (this.slice === 0) { this.stamp[2].copy(this.at); this.cu.uAt.value.copy(this.at); this.cu.uCover.value = this.cover; this.cu.uWisp.value = this.wisp; this.cu.uBelly.value = this.belly; this.cu.uSun.value.copy(this.sunAt); }
    m.scissor.set(this.slice * w, 0, w, M[1]); m.scissorTest = true; const was = R.getRenderTarget(), auto = R.autoClear, sh = R.shadowMap.autoUpdate, info = R.info.autoReset; R.autoClear = false; R.shadowMap.autoUpdate = false; R.info.autoReset = false; R.setRenderTarget(m); R.render(this.cs, this.cc); R.setRenderTarget(was); R.autoClear = auto; R.shadowMap.autoUpdate = sh; R.info.autoReset = info;
    if (++this.slice * w >= M[0]) { this.slice = 0; this.made++; this.maps = [this.maps[1], this.maps[2], this.maps[0]]; this.stamp = [this.stamp[1], this.stamp[2], this.stamp[0]]; S.uMapB.value = this.maps[1].texture; S.uMapA.value = (this.made > 1 ? this.maps[0] : this.maps[1]).texture; if (this.made === 1) this.stamp[0].copy(this.stamp[1]); }
    S.uMapK.value.x = smoothstep(0, 1, this.slice * w / M[0]); const A = this.at, a = this.stamp[0], b = this.stamp[1]; S.uMapOff.value.set(a.x - A.x, a.y - A.y, b.x - A.x, b.y - A.y); this.show = this.made ? Math.min(1, (this.show || 0) + 1 / 12) : 0; S.uMapK.value.y = this.clear * this.show;      // they fade in, never pop
  }
  // Birds high up: a body, and wings with an elbow, so they beat and glide like wings.
  makeBirds() {
    const g0 = make(g => { g.col('#ffffff'); for (const s of [1, -1]) { const T = (a, b, c) => s > 0 ? g.tri(...a, ...b, ...c) : g.tri(...a, ...c, ...b), P = [[0.04, 0, 0.20], [0.46, 0, 0.17], [0.40, 0, -0.10], [0.04, 0, -0.12], [1.0, 0, -0.06], [0.66, 0, -0.16]].map(p => [p[0] * s, p[1], p[2]]); T(P[0], P[1], P[2]); T(P[0], P[2], P[3]); T(P[1], P[4], P[5]); T(P[1], P[5], P[2]); T([0.05 * s, 0.02, 0.18], [0, 0.03, 0.42], [0, 0.07, 0.12]); T([0.05 * s, 0.02, 0.18], [0, 0.07, 0.12], [0, 0.03, -0.30]); T([0, 0.02, -0.25], [0.10 * s, 0.01, -0.46], [0, 0.02, -0.42]); } }), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', g0.attributes.position);
    const r = new Rng(9), n = 11, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = r.range(-22, 22); a[i * 4 + 1] = r.range(-5, 5); a[i * 4 + 2] = r.range(-16, 16); a[i * 4 + 3] = r.next(); }
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.birds = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'birds', side: THREE.DoubleSide, uniforms: { ...this.u, uC: { value: new THREE.Vector3(0.10, 0.11, 0.14) } },
      vertexShader: `attribute vec4 aB; varying vec3 vR; varying float vW; uniform float uTime; void main() { vec3 p = position; float ph = uTime * (6.0 + aB.w * 2.0) + aB.w * 30.0, on = smoothstep(-0.4, 0.4, sin(uTime * 0.7 + aB.w * 20.0)), f = sin(ph) * on, f2 = sin(ph - 1.1) * on, x = abs(p.x);
        p.y += min(x, 0.43) * (0.16 + 0.62 * f) + max(x - 0.43, 0.0) * (-0.10 + 0.95 * f2); p.x *= 1.0 - 0.10 * abs(f); vW = x; p = p * 0.72 + aB.xyz + vec3(0.0, f * -0.10, 0.0); vec4 w = modelMatrix * vec4(p, 1.0); vR = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vR; varying float vW; uniform vec3 uC; ${LIB} void main() { vec3 v = normalize(vR); vec3 c = uC * (uSkyL + uGndL + uSunL * (0.35 + vW * 1.6 * pow(max(dot(v, uSunDir), 0.0), 3.0))); gl_FragColor = vec4(finish(mix(c, hazeAt(vR), clamp(hazeAmount(length(vR)), 0.0, 1.0))), 1.0); }` }));
    this.birds.frustumCulled = false; this.scene.add(this.birds);
  }
  // air: from airAt(); w: region weights by id; px: pixel ratio
  update(air, w, dt, camPos, px) {
    AIR.air = air; AIR.hills = w; const u = this.u; setSrgb(S.uSkyTop, air.top); setSrgb(u.uSunC, air.sun); setSrgb(S.uCloudLit, air.cl, 1.00 - 0.40 * air.night); setSrgb(S.uCloudDark, air.cs, 0.98); S.uCloudDark.value.x *= 1 - 0.07 * (1 - air.grey); S.uCloudDark.value.z *= 1 + 0.08 * (1 - air.grey);
    u.uMoonDir.value.copy(air.moonDir); u.uSunTrue.value.copy(air.sunDir); u.uStar.value = air.star * clamp(1 - air.veil * 1.6, 0, 1) * (1 - air.grey * 0.7); u.uVeil.value = clamp(air.veil * 1.05, 0, 1); u.uNightK.value = smoothstep(0.3, 0.9, air.night); this.uPx.value = px;
    this.t += dt; this.group.position.copy(camPos);
    // the clouds: how many, how clear, and how far they went (their wind, and you riding under them)
    this.cover = clamp(air.cloud, 0, 1); this.wisp = clamp(1.1 - air.grey * 1.3, 0, 1) * (this.quality === 'low' ? 0.45 : 1); this.belly = lerp(0.55, 0.34, clamp(air.grey * 1.4, 0, 1)); this.clear = 1 - 0.72 * smoothstep(0.3, 1, air.veil); this.sunAt = (this.sunAt || new THREE.Vector3()).copy(air.isMoon ? air.moonDir : air.sunDir); this.sunAt.y = Math.max(this.sunAt.y, 0.10); this.sunAt.normalize();
    // another trip, or put in another place: weather or hour jump in one step (riding, they glide). Then the old picture is worth nothing: hide it and start again with big slices.
    const W = this.was || (this.was = { c: this.cover, v: air.veil, g: air.grey, n: air.night, s: air.sunDir.clone() }); if (Math.abs(W.c - this.cover) > 0.1 || Math.abs(W.v - air.veil) > 0.15 || Math.abs(W.g - air.grey) > 0.12 || Math.abs(W.n - air.night) > 0.12 || W.s.dot(air.sunDir) < 0.99) { this.made = this.slice = this.show = 0; }
    W.c = this.cover; W.v = air.veil; W.g = air.grey; W.n = air.night; W.s.copy(air.sunDir);
    const L = this.last || (this.last = camPos.clone()), dx = camPos.x - L.x, dz = camPos.z - L.z, wx = 0.012 * (0.5 + air.wind), wz = 0.007 * (0.5 + air.wind); L.copy(camPos); this.at.x += wx * dt; this.at.y += wz * dt; if (Math.abs(dx) < 60 && Math.abs(dz) < 60) { this.at.x -= dx / 1000; this.at.y -= dz / 1000; }
    // their shadows on the land
    const C = CU.uCloudAt.value; this.sx = ((this.sx || 0) - wx * 0.62 * dt / 1.024) % 1; this.sz = ((this.sz || 0) - wz * 0.62 * dt / 1.024) % 1; C.set(this.sx, this.sz, (this.t * 0.0012) % 1, 0); CU.uCloudK.value.set(0.66 - 0.20 * clamp(air.cloud, 0, 1), 0.50 * (1 - 0.8 * air.grey) * (1 - air.veil) * (1 - 0.4 * air.night));
    // a rainbow when it has just stopped raining and the sun is out and not too high
    const bow = U.uWet.value * smoothstep(0.85, 0.35, air.veil) * smoothstep(0.02, 0.10, air.sunDir.y) * smoothstep(0.68, 0.55, air.sunDir.y) * (1 - air.night); this.bow = damp(this.bow || 0, bow, 0.5, dt); u.uBow.value = this.bow;
    for (const id of REGION_IDS) { const m = this.hills[id], k = w[id] || 0; m.visible = k > 0.02 && air.veil < 0.98; m.material.uniforms.uRise.value = smoothstep(0, 1, k); m.renderOrder = 92 + k * 0.1; }
    this.stars.visible = u.uStar.value > 0.02; this.farms.visible = u.uNightK.value * (1 - u.uVeil.value) > 0.05; const bv = air.night < 0.6 && air.veil < 0.9; this.birds.visible = bv;
    if (bv) { const a = this.t * 0.035, R = 120; this.birds.position.set(camPos.x + Math.cos(a) * R, camPos.y + 38 + Math.sin(this.t * 0.13) * 6, camPos.z + Math.sin(a * 1.3) * R + 40); this.birds.rotation.y = -a + Math.PI; }
  }
}
void _n; void srgbOf;
