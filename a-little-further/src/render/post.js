// The picture on the best level: drawn in full light range, then: soft dark in corners (GTAO, only on the light from the sky), the soft layer
// (dust, water, rain), glow round bright things, sun shafts, film tones and colours, a hint of dark at the rim, dither against stripes in the sky.
// Balanced and smoothest don't come here: they do tones and colours at the end of every material (light.js, FINISH).
import * as THREE from 'three';
import { U, SOFT, TONE } from './light.js';

const VS = 'varying vec2 u; varying vec2 uv0; void main() { u = uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`
uniform highp sampler2D tD; uniform vec2 uNF; uniform vec2 uTan;
float lin(float d) { return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (d * 2.0 - 1.0) * (uNF.y - uNF.x)); }`;
// How much of the sky each spot sees, from the depth of the picture. r = 0..1, g = distance (for the blur).
const GTAO = DEPTH + /* glsl */`
varying vec2 uv0; uniform vec2 uPx; uniform vec4 uAo;     // uPx: one pixel of the big picture. uAo: radius (m), strength, fade from, fade to
vec3 at(vec2 p) { p = (floor(p / uPx) + 0.5) * uPx; float z = lin(texture2D(tD, p).r); return vec3((p * 2.0 - 1.0) * uTan * z, -z); }
void main() {
  vec2 u = (floor(uv0 / uPx - 0.25) + 0.5) * uPx; float d = texture2D(tD, u).r, z = lin(d); if (d > 0.99999 || z > uAo.w) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  vec3 P = vec3((u * 2.0 - 1.0) * uTan * z, -z), l = P - at(u - vec2(uPx.x, 0.0)), r = at(u + vec2(uPx.x, 0.0)) - P, b = P - at(u - vec2(0.0, uPx.y)), t = at(u + vec2(0.0, uPx.y)) - P;
  vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t)), V = normalize(-P); P += N * z * 0.0012;
  ivec2 q = ivec2(gl_FragCoord.xy) & 3; float n1 = float(((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + ((q.x ^ q.y) >> 1) * 2 + (q.y >> 1)) / 16.0, n2 = fract(n1 * 5.0 + 0.3), R = uAo.x * (1.0 + z * 0.035), rad = clamp(R / (z * uTan.y * 2.0), uPx.y * 6.0, 0.22), see = 0.0;
  for (int s = 0; s < 2; s++) {
    float ph = (float(s) + n1) * 1.5707963; vec2 dir = vec2(cos(ph), sin(ph)); vec3 D = vec3(dir, 0.0), O = D - V * dot(D, V), A = normalize(cross(D, V)), M = N - A * dot(N, A); float ml = length(M), cn = clamp(dot(M, V) / max(ml, 1e-4), -1.0, 1.0), n = sign(dot(O, M)) * acos(cn);
    vec2 lo = vec2(cos(n + 1.5707963), cos(n - 1.5707963)), h = lo;
    for (int j = 0; j < 4; j++) {
      float k = (float(j) + n2) / 4.0; vec2 o = dir * vec2(uPx.x / uPx.y, 1.0) * (rad * k * k + uPx.y * (1.5 + float(j)));
      vec3 a = at(u + o) - P, c = at(u - o) - P; float la = length(a), lc = length(c);
      h.x = max(h.x, mix(lo.x, dot(a, V) / la, clamp(1.6 - la * 1.6 / R, 0.0, 1.0))); h.y = max(h.y, mix(lo.y, dot(c, V) / lc, clamp(1.6 - lc * 1.6 / R, 0.0, 1.0)));
    }
    float a = acos(clamp(h.x, -1.0, 1.0)), c = -acos(clamp(h.y, -1.0, 1.0)), sn = sin(n); a = n + min(a - n, 1.5707963); c = n + max(c - n, -1.5707963);
    see += ml * 0.25 * (cn + 2.0 * a * sn - cos(2.0 * a - n) + cn + 2.0 * c * sn - cos(2.0 * c - n));
  }
  see = clamp(see * 0.5, 0.0, 1.0); see = mix(pow(see, uAo.y), 1.0, smoothstep(uAo.z, uAo.w, z)); gl_FragColor = vec4(see, z, 0.0, 1.0);
}`;
// Smooths the 4 x 4 grain away without running over edges.
const BLUR = /* glsl */`
varying vec2 u; uniform sampler2D t; uniform vec2 uStep;
void main() { vec2 c = texture2D(t, u).rg; float s = c.r, w = 1.0; for (int i = -2; i <= 2; i++) { if (i == 0) continue; vec2 q = texture2D(t, u + uStep * float(i)).rg; float k = exp(-abs(q.g - c.g) * 14.0 / (0.25 + c.g * 0.12)) * (abs(i) == 2 ? 0.7 : 1.0); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`;
// Picture x dark corners, and the depth handed on for the soft layer.
const JOIN = DEPTH + /* glsl */`
varying vec2 u; uniform sampler2D tC; uniform sampler2D tA; uniform vec2 uHalf; uniform float uShow;
void main() {
  vec4 c = texture2D(tC, u); float d = texture2D(tD, u).r, z = lin(d); gl_FragDepth = d;
  vec2 p = u / uHalf - 0.5, f = fract(p), b = (floor(p) + 0.5) * uHalf; float s = 0.0, w = 1e-4;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), a = texture2D(tA, b + o * uHalf).rg, q = mix(1.0 - f, f, o); float k = (q.x * q.y + 0.01) / (0.02 + abs(a.g - z) / (0.1 + z * 0.02)); s += a.r * k; w += k; }
  float ao = s / w; vec3 dark = mix(vec3(ao), vec3(1.0), clamp(c.rgb * ao * 0.25, 0.0, 0.3)); c.rgb = min(c.rgb * mix(vec3(1.0), dark, clamp(c.a, 0.0, 1.0)), vec3(60.0)); gl_FragColor = vec4(uShow > 0.5 ? vec3(ao) : c.rgb, 1.0);
}`;
const DOWN = /* glsl */`
varying vec2 u; uniform sampler2D t; uniform vec2 uStep; uniform float uFirst;
vec3 g(vec2 p) { vec3 c = max(texture2D(t, p).rgb, 0.0); if (uFirst > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uFirst, 0.0) / max(l, 1e-4); c /= 1.0 + 0.10 * l; } return c; }
void main() { vec3 c = g(u) * 4.0 + g(u + uStep) + g(u - uStep) + g(u + vec2(uStep.x, -uStep.y)) + g(u - vec2(uStep.x, -uStep.y)); gl_FragColor = vec4(c / 8.0, 1.0); }`;
const UP = /* glsl */`
varying vec2 u; uniform sampler2D t; uniform sampler2D t2; uniform vec2 uStep; uniform float uMix;
void main() { vec2 s = uStep; vec3 c = texture2D(t, u + vec2(-2.0, 0.0) * s).rgb + texture2D(t, u + vec2(2.0, 0.0) * s).rgb + texture2D(t, u + vec2(0.0, 2.0) * s).rgb + texture2D(t, u + vec2(0.0, -2.0) * s).rgb + 2.0 * (texture2D(t, u + s).rgb + texture2D(t, u - s).rgb + texture2D(t, u + vec2(s.x, -s.y)).rgb + texture2D(t, u - vec2(s.x, -s.y)).rgb); gl_FragColor = vec4(c / 12.0 * uMix + texture2D(t2, u).rgb, 1.0); }`;
// Sun shafts: the bright sky round the sun, smeared away from it; whatever stands in front leaves dark lanes.
const MASK = DEPTH + /* glsl */`
varying vec2 u; uniform sampler2D tC; uniform vec2 uSunAt; uniform float uAsp;
void main() { float z = lin(texture2D(tD, u).r), far = smoothstep(250.0, 700.0, z); vec2 d = (u - uSunAt) * vec2(uAsp, 1.0); float g = exp(-dot(d, d) * 7.0); gl_FragColor = vec4(vec3(far * g * min(dot(texture2D(tC, u).rgb, vec3(0.33)), 3.0)), 1.0); }`;
const RAYS = /* glsl */`
varying vec2 u; uniform sampler2D t; uniform vec2 uSunAt; uniform float uLong;
void main() { vec2 d = (uSunAt - u) * uLong / 8.0; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = 0.0, w = 0.0; for (int i = 0; i < 8; i++) { float k = 1.0 - float(i) * 0.09; s += texture2D(t, u + d * (float(i) + n)).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }`;
// Title, luggage and photo: what is far behind the bike goes a little out of focus. Only far things are gathered, so the bike keeps no halo.
const FAR = DEPTH + /* glsl */`
varying vec2 u; uniform sampler2D tC; uniform vec4 uDof;
void main() { vec4 s = vec4(0.0); for (int i = 0; i < 22; i++) { float r = sqrt((float(i) + 0.5) / 22.0), a = float(i) * 2.39996323; vec2 p = u + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * r * uDof.w; float k = smoothstep(uDof.y * 0.6, uDof.y, lin(texture2D(tD, p).r)) + 1e-4; vec3 c = texture2D(tC, p).rgb; k *= 1.0 + min(dot(c, vec3(0.25)), 2.0); s += vec4(c, 1.0) * k; } gl_FragColor = vec4(s.rgb / s.a, 1.0); }`;
const FINAL = TONE + DEPTH + /* glsl */`
varying vec2 u; uniform sampler2D tF; uniform vec4 uDof; uniform sampler2D t; uniform sampler2D tB; uniform sampler2D tR; uniform vec4 uMix; uniform vec3 uRayC; uniform vec2 uStep;       // uMix: glow, shafts, dark rim, time
vec3 pic(vec2 p) { vec3 c = texture2D(t, p).rgb; if (uDof.x > 0.01) c = mix(c, texture2D(tF, p).rgb, uDof.x * smoothstep(uDof.y, uDof.z, lin(texture2D(tD, p).r))); return c; }
vec3 see(vec2 p) { return toneGrade(pic(p) + texture2D(tB, p).rgb * uMix.x + uRayC * (texture2D(tR, p).r * uMix.y)); }
float lum(vec3 c) { return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }
void main() {
  // edges once more: where the brightness jumps, look along the edge. Only at the outline of things (the distance jumps too): print on a flat surface, HONDA on the jacket or the number plate, must stay sharp.
  float z0 = lin(texture2D(tD, u).r), z1 = lin(texture2D(tD, u + uStep * vec2(1.0, 0.0)).r), z2 = lin(texture2D(tD, u - uStep * vec2(1.0, 0.0)).r), z3 = lin(texture2D(tD, u + uStep * vec2(0.0, 1.0)).r), z4 = lin(texture2D(tD, u - uStep * vec2(0.0, 1.0)).r); float jump = max(abs(z1 + z2 - 2.0 * z0), abs(z3 + z4 - 2.0 * z0)) / z0;
  vec3 c = see(u), ca = see(u + uStep * vec2(-0.5, -0.5)), cb = see(u + uStep * vec2(0.5, -0.5)), cd = see(u + uStep * vec2(-0.5, 0.5)), ce = see(u + uStep * vec2(0.5, 0.5)); float m = lum(c), a = lum(ca), b = lum(cb), d = lum(cd), e = lum(ce), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
  if (jump > 0.02 && hi - lo > max(0.045, hi * 0.13)) { vec2 q = vec2(-(a + b - d - e), a + d - b - e); q = clamp(q / (min(abs(q.x), abs(q.y)) + 0.03), -5.0, 5.0) * uStep; vec3 A = 0.5 * (see(u - q / 6.0) + see(u + q / 6.0)), B = A * 0.5 + 0.25 * (see(u - q * 0.5) + see(u + q * 0.5)); float l = lum(B); c = l < lo || l > hi ? A : B; }
  else c = mix(c, (ca + cb + cd + ce) * 0.25, 0.85 * (1.0 - smoothstep(0.07, 0.14, hi - lo)));      // weak steps: the grain in soft shadows; letters are far stronger
  vec2 v = u - 0.5; c *= 1.0 - uMix.z * smoothstep(0.16, 0.62, dot(v, v) * 1.35);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uMix.w, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0);
}`;

const _v = new THREE.Vector3();
export class Post {
  constructor(renderer) {
    this.R = renderer; const m = (name, f, uni, o = {}) => new THREE.ShaderMaterial({ name, vertexShader: VS, fragmentShader: f, uniforms: uni, depthTest: false, depthWrite: false, toneMapped: false, ...o }), n = v => ({ value: v }), v2 = () => n(new THREE.Vector2()), D = this.D = { tD: n(null), uNF: U.uNearFar, uTan: v2() };
    this.sunAt = v2(); this.px = v2(); this.half = v2();
    this.dof = n(new THREE.Vector4(0, 9, 45, 0.011));      // how much, where it starts, where it is full (m), size
    this.m = {
      far: m('far', FAR, { ...D, tC: n(null), uDof: this.dof }),
      ao: m('ao', GTAO, { ...D, uPx: this.px, uAo: n(new THREE.Vector4(0.9, 1.35, 60, 110)) }), blur: m('ao blur', BLUR, { t: n(null), uStep: v2() }),
      join: m('join', JOIN, { ...D, tC: n(null), tA: n(null), uHalf: this.half, uShow: n(0) }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }),
      down: m('glow down', DOWN, { t: n(null), uStep: v2(), uFirst: n(0) }), up: m('glow up', UP, { t: n(null), t2: n(null), uStep: v2(), uMix: n(1) }),
      mask: m('sun mask', MASK, { ...D, tC: n(null), uSunAt: this.sunAt, uAsp: n(1) }), rays: m('sun rays', RAYS, { t: n(null), uSunAt: this.sunAt, uLong: n(1) }),
      final: m('final', FINAL, { ...D, tF: n(null), uDof: this.dof, t: n(null), tB: n(null), tR: n(null), uMix: n(new THREE.Vector4(1, 0, 0.2, 0)), uRayC: n(new THREE.Vector3()), uStep: this.px, uGrade: U.uGrade }),
    };
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m.final); this.q.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.q); this.cam = new THREE.Camera(); this.glow = 0.55; this.rim = 0.16; this.rayK = 0; this.rayC = new THREE.Vector3(1, 0.85, 0.6);
    const R = renderer; this.type = R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType; this.sets = {};
  }
  // The targets for one picture size. 'main' is the screen, 'small' the photo.
  size(name, w, h) {
    let T = this.sets[name]; if (!T || T.w !== w || T.h !== h) {
      this.drop(name); const o = (a, b, x = {}) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { type: this.type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...x }), hw = w >> 1, hh = h >> 1, near = { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      T = this.sets[name] = { w, h, A: o(w, h, { samples: 4, depthBuffer: true }), B: o(w, h, { depthBuffer: true }), a1: o(hw, hh, near), a2: o(hw, hh, near), far: null, g: [], r1: o(w >> 2, h >> 2, { format: THREE.RedFormat }), r2: o(w >> 2, h >> 2, { format: THREE.RedFormat }) };
      const dt = T.A.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter; for (let i = 1; i <= 6; i++) T.g.push([o(w >> i, h >> i), i < 6 ? o(w >> i, h >> i) : null]);
    }
    this.A = T.A; this.B = T.B; this.a1 = T.a1; this.a2 = T.a2; this.T = T; this.g = T.g; this.r1 = T.r1; this.r2 = T.r2; this.px.value.set(1 / w, 1 / h); this.half.value.set(1 / T.a1.width, 1 / T.a1.height);
  }
  drop(name) { const T = this.sets[name]; if (!T) return; T.A.depthTexture.dispose(); for (const t of [T.A, T.B, T.a1, T.a2, T.r1, T.r2, T.far, ...T.g.flat()]) t?.dispose(); delete this.sets[name]; }
  pass(m, to) { this.q.material = m; this.R.setRenderTarget(to); this.R.render(this.sc, this.cam); }
  // Draws the scene and all of the above onto the screen (or into the part of it that the viewport of the renderer shows).
  render(scene, cam, w, h, name = 'main') {
    const R = this.R, M = this.m, S = R.shadowMap, layers = cam.layers.mask, sh = S.autoUpdate, clear = R.autoClear; this.size(name, w, h);
    this.D.uTan.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]); this.D.tD.value = this.A.depthTexture; U.uDepth.value = null; U.uRes.value.set(w, h);
    try {
      cam.layers.set(0); R.setRenderTarget(this.A); R.render(scene, cam); S.autoUpdate = false;
      // corners
      this.pass(M.ao, this.a1); M.blur.uniforms.t.value = this.a1.texture; M.blur.uniforms.uStep.value.set(this.half.value.x, 0); this.pass(M.blur, this.a2); M.blur.uniforms.t.value = this.a2.texture; M.blur.uniforms.uStep.value.set(0, this.half.value.y); this.pass(M.blur, this.a1);
      M.join.uniforms.tC.value = this.A.texture; M.join.uniforms.tA.value = this.a1.texture; this.pass(M.join, this.B);
      // the soft layer
      cam.layers.set(SOFT); R.autoClear = false; U.uDepth.value = this.A.depthTexture; R.setRenderTarget(this.B); R.render(scene, cam); R.autoClear = clear; U.uDepth.value = null;
      // glow
      let src = this.B; for (let i = 0; i < 6; i++) { const u = M.down.uniforms; u.t.value = src.texture; u.uStep.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 0.85; this.pass(M.down, this.g[i][0]); src = this.g[i][0]; }
      for (let i = 4; i >= 0; i--) { const u = M.up.uniforms; u.t.value = src.texture; u.t2.value = this.g[i][0].texture; u.uStep.value.set(0.5 / src.width, 0.5 / src.height); u.uMix.value = 0.85; this.pass(M.up, this.g[i][1]); src = this.g[i][1]; }
      // shafts, while the sun is in front of us
      const L = U.uSunDir.value; _v.copy(L).transformDirection(cam.matrixWorldInverse); const front = -_v.z; let ray = 0;
      if (this.rayK > 0.01 && front > 0.15) { _v.multiplyScalar(500).applyMatrix4(cam.projectionMatrix); const x = _v.x * 0.5 + 0.5, y = _v.y * 0.5 + 0.5, out = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)); ray = this.rayK * Math.min(1, Math.max(0, (1.25 - out) / 0.7)); this.sunAt.value.set(x, y); }
      if (ray > 0.01 || this.all) { M.mask.uniforms.tC.value = this.B.texture; M.mask.uniforms.uAsp.value = w / h; this.pass(M.mask, this.r1); M.rays.uniforms.t.value = this.r1.texture; M.rays.uniforms.uLong.value = 0.75; this.pass(M.rays, this.r2); M.rays.uniforms.t.value = this.r2.texture; M.rays.uniforms.uLong.value = 0.12; this.pass(M.rays, this.r1); }
      if (this.dof.value.x > 0.01 || this.all) { const T = this.T; if (!T.far) { T.far = T.g[0][0].clone(); } M.far.uniforms.tC.value = this.B.texture; this.pass(M.far, T.far); } const FT = (this.T.far || this.T.g[0][0]).texture;
      const f = M.final.uniforms; f.tF.value = FT; f.t.value = this.B.texture; f.tB.value = src.texture; f.tR.value = this.r1.texture; f.uMix.value.set(this.glow, ray, this.rim, (this.n = ((this.n || 0) + 1) % 64) * 5.588); f.uRayC.value.copy(this.rayC); this.pass(M.final, null);
    } finally { cam.layers.mask = layers; S.autoUpdate = sh; R.autoClear = clear; R.setRenderTarget(null); }
  }
}
