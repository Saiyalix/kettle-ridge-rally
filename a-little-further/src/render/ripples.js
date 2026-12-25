// Water that answers. The waves on a square of 24 m round the bike are really worked out, on the graphics chip, 60 times a second: a height and a speed for
// every spot, in two pictures that take turns. They spread, meet, run slower in the shallows, bounce off banks and stones and die away. Owner: sound (water).
//   ripples.drop(x, z, size, strength)   something small falls in (m, about 0.1 .. 1)        ripples.push(x, z, dx, dz, radius, strength)   something moves through it
//   ripples.update(...)                   once per picture (water.js does it)                 RIPPLE: the part for shaders, U_RIPPLE its values
// The square travels along in whole cells, so nothing swims; in a stream it drifts along with the water, so the rings do too. Where the chip can't draw into
// such pictures (and on low) nothing here runs: effects.js draws simple rings instead.
import * as THREE from 'three';

const SPAN = 24, SIZE = { high: 256, mid: 128 }, HZ = 60, BED = 0.25, BN = 112, BSPAN = BED * BN, MAX = 64, SPEED = 1.9;
const V4 = () => ({ value: new THREE.Vector4(0, 0, 0, 0) }), half = THREE.DataUtils.toHalfFloat;
const flat = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); flat.needsUpdate = true;
// uRip: height (m), its speed, wet, foam. uRipA: corner (x, z of the drawing space), 1 / 24 m, on 0..1. uBed: depth of the water (m), uBedA: how to find a place in it, height of the water.
export const U_RIPPLE = { uRip: { value: flat }, uRipA: V4(), uBed: { value: flat }, uBedA: V4(), uFlow: V4() };       // uFlow: how far the stream has carried the water (m)
export const RIPPLE = /* glsl */`
uniform sampler2D uRip; uniform vec4 uRipA; uniform sampler2D uBed; uniform vec4 uBedA; uniform vec4 uFlow;
// How much the worked-out waves count here, 0..1
float ripOn(vec3 w) { if (uRipA.w < 0.004 || abs(w.y - uBedA.w) > 0.35) return 0.0; vec2 u = (w.xz - uRipA.xy) * uRipA.z, e = min(u, 1.0 - u); return uRipA.w * smoothstep(0.02, 0.12, min(e.x, e.y)); }
// slope in x and z, height, foam
vec4 ripAt(vec3 w) {
  vec2 u = (w.xz - uRipA.xy) * uRipA.z; float e = 1.0 / float(textureSize(uRip, 0).x); vec4 c = textureLod(uRip, u, 0.0);
  float l = textureLod(uRip, u - vec2(e, 0.0), 0.0).r, r = textureLod(uRip, u + vec2(e, 0.0), 0.0).r, b = textureLod(uRip, u - vec2(0.0, e), 0.0).r, t = textureLod(uRip, u + vec2(0.0, e), 0.0).r;
  return vec4(vec2(r - l, t - b) * uRipA.z / (2.0 * e), c.r, c.a);
}
float bedAt(vec3 w) { return textureLod(uBed, (w.xz + uBedA.xy) * uBedA.z, 0.0).r; }
`;
const FULL = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const STEP = /* glsl */`
varying vec2 u; uniform sampler2D tA; uniform sampler2D uBed; uniform vec2 uShift; uniform vec3 uBedO; uniform vec4 uK;      // uK: speed of the waves, one cell (0..1), one cell (m), how long they last
vec4 at(vec2 p) { return textureLod(tA, p, 0.0); }
void main() {
  vec2 p = u + uShift; float e = uK.y, dep = textureLod(uBed, u * uBedO.z + uBedO.xy, 0.0).r, wet = smoothstep(0.0, 0.035, dep); vec4 c = at(p);
  if (min(p.x, p.y) < 0.0 || max(p.x, p.y) > 1.0) { gl_FragColor = vec4(0.0, 0.0, wet, 0.0); return; }
  vec4 l = at(p - vec2(e, 0.0)), r = at(p + vec2(e, 0.0)), b = at(p - vec2(0.0, e)), t = at(p + vec2(0.0, e)), q0 = at(p + vec2(-e, -e)), q1 = at(p + vec2(e, -e)), q2 = at(p + vec2(-e, e)), q3 = at(p + vec2(e, e));
  #define H(k) mix(c.r, k.r, k.b)      // a dry neighbour (bank, stone) throws the wave back
  float hl = H(l), hr = H(r), hb = H(b), ht = H(t), lap = (4.0 * (hl + hr + hb + ht) + H(q0) + H(q1) + H(q2) + H(q3) - 20.0 * c.r) / 6.0;
  float v = c.g + uK.x * clamp(dep * 3.5, 0.18, 1.0) * lap; v = mix(v, (l.g + r.g + b.g + t.g) * 0.25, 0.006) * uK.w;
  vec2 o = min(u, 1.0 - u); float rim = smoothstep(0.0, 0.10, min(o.x, o.y)); v *= mix(0.86, 1.0, rim);
  float h = clamp((c.r + v) * mix(0.93, 0.9985, rim), -0.22, 0.22), steep = length(vec2(hr - hl, ht - hb)) / (2.0 * uK.z);
  float f = (c.a * 0.86 + 0.035 * (l.a + r.a + b.a + t.a)) * 0.972 + 0.16 * smoothstep(0.40, 1.1, steep); gl_FragColor = vec4(h * wet, v * wet, wet, clamp(f, 0.0, 1.0) * wet);
}`;
const PUT_V = 'attribute vec4 aS; attribute vec4 aT; varying vec2 q; varying vec4 vS; varying vec4 vT; void main() { q = position.xy * 4.0; vS = aS; vT = aT; gl_Position = vec4((aS.xy + position.xy * 4.0 * aS.z) * 2.0 - 1.0, 0.0, 1.0); }';
const PUT_F = 'varying vec2 q; varying vec4 vS; varying vec4 vT; void main() { float r = dot(q, q), g = exp(-2.0 * r), k = mix(1.0 - 2.0 * r, dot(q, vT.xy) * 1.6 + 0.25 * (2.0 * r - 1.0), vT.z); gl_FragColor = vec4(vS.w * k * g, 0.0, 0.0, vT.w * g); }';

export class Ripples {
  constructor() { this.q = 'high'; this.n = 0; this.k = 1; this.S = []; this.x = this.z = 0; this.fx = this.fz = 0; this.on = 0; this.acc = 0; this.last = new Map(); this.bed = null; this.t = 0; this.steps = 0; }
  get able() { return this.ready === true && this.n > 0; }
  setQuality(q) { this.q = q; if (this.R) this.size(this.R); }
  build(R) {
    this.R = R; this.ok = R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'); if (!this.ok) return;
    const o = { depthTest: false, depthWrite: false, toneMapped: false }, mk = (name, vs, fs, u, x = {}) => new THREE.ShaderMaterial({ name, vertexShader: vs, fragmentShader: fs, uniforms: u, ...o, ...x });
    this.step = mk('waves', FULL, STEP, { tA: { value: null }, uBed: U_RIPPLE.uBed, uShift: { value: new THREE.Vector2() }, uBedO: { value: new THREE.Vector3() }, uK: V4() });
    this.put = mk('waves in', PUT_V, PUT_F, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    this.cam = new THREE.Camera(); const sc = m => { const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; s.add(m); m.frustumCulled = false; return s; }; this.s1 = sc(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.step));
    const p = new THREE.PlaneGeometry(1, 1), g = this.g = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.attributes.position); this.at = ['aS', 'aT'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = 0; this.s2 = sc(new THREE.Mesh(g, this.put));
    this.depth = new Float32Array(BN * BN).fill(-1); this.cx = new Int32Array(BN).fill(1 << 30); this.bedData = new Uint16Array(BN * BN).fill(half(-1)); const b = this.bed = new THREE.DataTexture(this.bedData, BN, BN, THREE.RedFormat, THREE.HalfFloatType); b.wrapS = b.wrapT = THREE.RepeatWrapping; b.minFilter = b.magFilter = THREE.LinearFilter; b.needsUpdate = true; U_RIPPLE.uBed.value = b;
    this.size(R);
  }
  // While the game loads: make everything and have the two programs compiled in the background; until they are there the water has no waves.
  warm(R) {
    this.build(R); if (!this.ok) return; const G = new THREE.Group(), done = () => { this.ready = true; t.dispose(); }, t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); G.add(this.s1.children[0].clone(), this.s2.children[0].clone());
    R.setRenderTarget(t); try { R.compileAsync(G, this.cam, this.s1).then(done, done); } finally { R.setRenderTarget(null); }
  }
  size() {
    const n = this.ok ? SIZE[this.q] || 0 : 0; if (n === this.n) return; this.n = n; for (const t of this.T || []) t.dispose(); this.T = null; this.on = 0; U_RIPPLE.uRipA.value.w = 0; U_RIPPLE.uRip.value = flat; if (!n) return;
    this.T = [0, 1].map(() => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })); this.clean = false; this.step.uniforms.uK.value.set((SPEED / HZ / (SPAN / n)) ** 2, 1 / n, SPAN / n, 0.9925);
  }
  // A ring that spreads from here. size: radius (m), strength: height (m)
  drop(x, z, size, strength, foam = 0) { if (this.on && this.S.length < MAX) this.S.push([x, z, size, strength, 0, 0, 0, foam]); }
  // Something that ploughs through: water piles up in front (dx, dz, length 1) and is missing behind.
  push(x, z, dx, dz, size, strength, foam = 0) { if (this.on && this.S.length < MAX) this.S.push([x, z, size, strength, dx, dz, 1, foam]); }
  depthAt(x, z) { if (!this.on) return 0; const i = Math.floor(x / BED), j = Math.floor(z / BED), m = v => ((v % BN) + BN) % BN; return this.cx[m(i)] === i ? this.depth[m(j) * BN + m(i)] : 0; }
  // The bed under the square, a few columns per picture. level: height of the water, stones: circles that stick out.
  dig(route, x, z, level, stones, budget) {
    if (this.level === undefined || Math.abs(level - this.level) > 0.05 || route !== this.route) { this.cx.fill(1 << 30); this.cz = 1 << 30; this.level = level; this.route = route; this.on = 0; this.clean = false; }
    const i0 = Math.floor(x / BED) - (BN >> 1), j0 = Math.floor(z / BED) - (BN >> 1), m = v => ((v % BN) + BN) % BN, cell = (i, j) => { const X = (i + 0.5) * BED, Z = (j + 0.5) * BED; let d = level - route.height(X, Z); for (const s of stones) { const r = Math.hypot(s.x - X, s.z - Z) - s.r * 0.92; if (r < BED) d = Math.min(d, r * 0.6); } d = Math.max(-1, Math.min(3, d)); const o = m(j) * BN + m(i); this.depth[o] = d; this.bedData[o] = half(d); };
    let n = 0; if (this.cz !== j0) { const D = j0 - this.cz; if (Math.abs(D) >= BN) this.cx.fill(1 << 30); else for (let k = 0; k < Math.abs(D); k++) { const j = D > 0 ? this.cz + BN + k : this.cz - 1 - k; for (let i = i0; i < i0 + BN; i++) if (this.cx[m(i)] === i) cell(i, j); n++; } this.cz = j0; }
    let left = 0; for (let k = 0; k < BN; k++) { const i = i0 + ((k & 1) ? (BN >> 1) + (k >> 1) : (BN >> 1) - 1 - (k >> 1)); if (this.cx[m(i)] === i) continue; if (n >= budget) { left++; continue; } this.cx[m(i)] = i; for (let j = j0; j < j0 + BN; j++) cell(i, j); n++; }
    if (n) this.bed.needsUpdate = true; return left;
  }
  // near: the water by the bike { level, flow: [x, z] in m/s } or null. x, z: the middle of the square. ox, oz: the drawing space.
  update(R, dt, near, route, x, z, ox, oz, stones) {
    const A = U_RIPPLE.uRipA.value; if (!this.able || !near || this.k < 0.2) { this.on = 0; A.w = 0; this.S.length = 0; this.level = undefined; return; }
    const left = this.dig(route, x, z, near.level, stones, this.on ? 6 : 14); if (left > 2 && !this.on) { A.w = 0; return; }
    this.fx += near.flow[0] * dt; this.fz += near.flow[1] * dt; this.acc = Math.min(this.acc + dt * HZ, 3.2); const c = SPAN / this.n, n = this.clean ? Math.floor(this.acc) : 1;
    if (n > 0) { this.acc = Math.max(0, this.acc - n); this.work(R, n, c, x, z); }        // on a quick screen some pictures have no step: then what falls in waits for the next one
    const wm = v => ((v % BSPAN) + BSPAN) % BSPAN; this.on = 1; U_RIPPLE.uRip.value = this.T[0].texture; A.set(this.x * c + this.fx - ox, this.z * c + this.fz - oz, 1 / SPAN, 1); U_RIPPLE.uBedA.value.set(wm(ox), wm(oz), 1 / BSPAN, near.level); U_RIPPLE.uFlow.value.set(this.fx, this.fz, near.flow[0], near.flow[1]);
  }
  work(R, n, c, x, z) {
    const nx = Math.floor((x - SPAN / 2 - this.fx) / c), nz = Math.floor((z - SPAN / 2 - this.fz) / c); let sx = nx - this.x, sz = nz - this.z; this.x = nx; this.z = nz;
    if (!this.clean) { this.clean = true; const c0 = R.getClearColor(new THREE.Color()), a0 = R.getClearAlpha(); R.setClearColor(0, 0); for (const t of this.T) { R.setRenderTarget(t); R.clear(); } R.setClearColor(c0, a0); sx = sz = 0; }
    const U = this.step.uniforms, wx = nx * c + this.fx, wz = nz * c + this.fz, wrap = v => ((v % BSPAN) + BSPAN) % BSPAN / BSPAN; U.uBedO.value.set(wrap(wx), wrap(wz), SPAN / BSPAN);
    // what falls or pushes in, all at once
    const N = this.S.length; if (N) { const [a, b] = this.at.map(q => q.array); this.S.forEach((s, i) => { const k = i * 4; a[k] = (s[0] - wx) / SPAN; a[k + 1] = (s[1] - wz) / SPAN; a[k + 2] = Math.max(s[2], c * 1.15) / SPAN; a[k + 3] = s[3]; b[k] = s[4]; b[k + 1] = s[5]; b[k + 2] = s[6]; b[k + 3] = s[7]; }); for (const q of this.at) { q.clearUpdateRanges(); q.addUpdateRange(0, N * 4); q.needsUpdate = true; } this.g.instanceCount = N; this.S.length = 0; }
    const auto = R.autoClear, sh = R.shadowMap.autoUpdate; R.autoClear = false; R.shadowMap.autoUpdate = false;
    for (let i = 0; i < n; i++) { U.uShift.value.set(i ? 0 : sx / this.n, i ? 0 : sz / this.n); U.tA.value = this.T[0].texture; R.setRenderTarget(this.T[1]); R.render(this.s1, this.cam); if (!i && N) R.render(this.s2, this.cam); this.T.reverse(); this.steps++; }
    R.setRenderTarget(null); R.autoClear = auto; R.shadowMap.autoUpdate = sh;
  }
}
