// Everything that hangs in the air or flies up: dust, sand, powder snow, spray, smoke, steam, flames, sparks, drops. One pool, one draw call.
// A cloud is a ball, not a card: it has a thickness, billows from 3D noise, a lit side, a dark side, light shining through, the shadow of trees
// on it, and it goes soft where it meets the ground, things and the camera.
// Bits: planks, splinters, leaves, stones that fly up, bounce and lie still for a moment. A second pool, also one draw call.
import * as THREE from 'three';
import { lin, make } from './geo.js';
import { REGIONS } from './palettes.js';
import { clamp, lerp, smoothstep, TAU } from '../core/math.js';
import { U, S, BASE, LIB, SHADE, DEPTH, quads, soft, level } from './soft.js';
import { setWaterQuality, wading, plop, ripples } from './water.js';
import { Marks } from './marks.js';
import { Curtain } from './curtain.js';

const MAX = 700, ROOM = { high: 700, mid: 340, low: 170 }, BITS = 110;
const CLOUD = 0, STAR = 1, GRAIN = 2, DROP = 3, FLAME = 4, GLOW = 5, RING = 6;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const lin1 = v => v <= 0 ? 0 : v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4), R = Math.random, R1 = () => R() - 0.5, pick = a => a[R() * a.length | 0];
// What a wheel throws up. cloud = how much fine dust, hang = how long it stays in the air (s), grit = small grains, stone = real little stones, pale = dust is paler than the ground.
const THROW = {
  dirt: { cloud: 1.0, hang: 9, grit: 0.55, stone: 0.15, pale: 0.34, c: [0.72, 0.56, 0.40] }, gravel: { cloud: 0.72, hang: 7, grit: 1.0, stone: 1.0, pale: 0.42, c: [0.80, 0.74, 0.62] },
  sand: { cloud: 0.9, hang: 7, grit: 1.5, stone: 0, pale: 0.25, c: [0.92, 0.82, 0.62] }, snow: { cloud: 0.9, hang: 6, grit: 0.7, stone: 0, pale: 0.35, c: [0.95, 0.97, 1.0], glint: 1 },
  grass: { cloud: 0.16, hang: 4, grit: 0.6, stone: 0, pale: 0.2, c: [0.62, 0.60, 0.40] }, scree: { cloud: 0.6, hang: 6, grit: 1, stone: 1, pale: 0.3, c: [0.72, 0.68, 0.62] }, mud: { cloud: 0, hang: 3, grit: 1.0, stone: 0.1, pale: 0, c: [0.36, 0.26, 0.18], wet: 1 },
};
const WARM = [0.86, 0.80, 0.72], ICE = [0.90, 0.94, 1.0];
const LEAF = ['#d5792c', '#e6ad38', '#b8442b', '#c98f35', '#a8552c'].map(lin), HEX = {}, hex = h => HEX[h] || (HEX[h] = [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]);

const VERT = /* glsl */`
  attribute vec4 aP; attribute vec4 aC; attribute vec4 aK; attribute vec4 aV;
  varying vec4 vC; varying vec2 vQ; varying vec4 vK; varying vec3 vR; varying float vSh; varying float vUp; varying float vSz;
  uniform vec3 uBike;
  ${BASE}${SHADE}
  void main() {
    vC = aC; vQ = position.xy * 2.0; vK = aK; vSz = aP.w; float kind = aK.x;
    vec3 c = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, to = c - cameraPosition; float d = length(to);
    vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 p;
    if (kind > 1.5 && kind < 3.5) {                                     // grains and drops: drawn out along the way they fly
      vec3 v = aV.xyz; float sp = length(v); vec3 a = sp > 0.3 ? v / sp : vec3(0.0, 1.0, 0.0), s = normalize(cross(a, to) + vec3(1e-4, 0.0, 0.0));
      float len = kind > 2.5 ? min(sp * 0.018, 0.09) : min(sp * 0.012, 0.22); p = c + s * position.x * max(aP.w, d * (kind > 2.5 ? 0.0016 : 0.0011)) + a * position.y * (aP.w + len);
      vC.a *= smoothstep(0.5, 1.6, d);
    } else if (kind > 5.5) { p = c + vec3(position.x, 0.0, position.y) * aP.w; vC.a *= 1.0 - smoothstep(10.0, 26.0, d); }
    else if (kind > 3.5 && kind < 4.5) p = c + X * position.x * aP.w * 0.62 + vec3(0.0, 1.0, 0.0) * position.y * aP.w * 1.5;
    else if (kind > 0.5) { float cs = cos(aK.y), sn = sin(aK.y); p = c + (X * (cs * position.x - sn * position.y) + Y * (sn * position.x + cs * position.y)) * aP.w; vC.a *= smoothstep(0.4, 1.4, d); }
    else { p = c + (X * position.x + Y * position.y) * aP.w; vC.a *= smoothstep(aP.w * 0.30 + 0.35, aP.w * 0.75 + 1.7, d); }        // no hard edge at the camera
    vR = p - cameraPosition; vUp = p.y - aV.w - modelMatrix[3][1];
    vSh = kind < 0.5 || kind > 1.5 && kind < 3.5 ? sunShadow(p + uSunDir * 0.15) : 1.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (vC.a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const FRAG = /* glsl */`
  varying vec4 vC; varying vec2 vQ; varying vec4 vK; varying vec3 vR; varying float vSh; varying float vUp; varying float vSz;
  uniform vec3 uBike; uniform float uTime; uniform float uWind;
  ${LIB}${DEPTH}
  void main() {
    float kind = vK.x, a, add = 0.0, d = length(vR); vec3 col, dir = vR / d;
    #ifdef DEEP
      float gap = solidAt(gl_FragCoord.xy) + (viewMatrix * vec4(vR, 0.0)).z;
    #else
      float gap = 9.0;
    #endif
    if (kind < 0.5) {
      float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
      float h = sqrt(1.0 - r2), age = vK.w; vec3 L = uSunDir;
      vec3 N = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * vQ.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * vQ.y + vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * h;
      vec3 pn = vK.z < 0.0 ? (cameraPosition + vR + N * vSz * 0.5) * vec3(0.30, 0.36, 0.30) - vec3(uWind * 0.30, 0.10, uWind * 0.18) * uTime * 0.5      // hanging dust: neighbours share their billows, so they grow into one cloud
                               : N * (0.17 + 0.045 * vSz) + vec3(vK.z, vK.z * 7.3 - age * 0.30, vK.z * 3.1 + age * 0.12);
      bool wet = vK.z > 1.5; if (wet) pn = pn * 1.7 + vec3(0.0, age * 0.3, 0.0);                                    // water: a fine even mist, no billows
      float n = texture(uNoise3, pn).r;
      #if LEVEL > 0
        n = n * 0.66 + texture(uNoise3, pn * 2.6 + 0.37).b * 0.34;
        float self = texture(uNoise3, pn).r - texture(uNoise3, pn + L * 0.10).r;
      #else
        float self = (n - 0.45) * 0.4;
      #endif
      float x = wet ? h * h * (0.75 + (n - 0.5) * 1.1) * (1.0 - 0.3 * age) : h * 1.35 + n * 1.3 - 0.98 - age * 0.40; a = clamp(x, 0.0, 1.0); a = a * a * (3.0 - 2.0 * a); if (wet) self *= 0.15; if (a * vC.a < 0.004) discard;
      a *= smoothstep(-0.04, 0.10 + 0.16 * vSz, vUp) * clamp(gap / (0.15 + 0.3 * vSz), 0.0, 1.0);
      // never in front of the bike: thin in the tunnel between the camera and the bike
      float bl = length(uBike), lat = length(dir * bl - uBike); a *= 1.0 - 0.88 * (1.0 - smoothstep(0.50, 1.35, lat)) * (1.0 - smoothstep(bl - 0.45, bl + 0.6, d));
      float thick = a * (0.35 + 0.65 * h), wrap = dot(N, L) * 0.5 + 0.5, through = pow(max(dot(dir, L), 0.0), 5.0);
      float low = mix(1.0, 0.42 + 0.58 * smoothstep(0.0, 0.9, vUp), clamp(vC.a * 1.4, 0.0, 1.0));                         // the bottom of a thick cloud lies in the shade of the top
      float sun = mix(exp(-2.8 * thick * (1.0 - wrap)), 1.0, 0.06) * (0.16 + 1.04 * wrap * wrap) * clamp(1.0 + self * 3.4, 0.35, 1.7) * low; if (wet) sun = 0.50 + 0.15 * wrap;
      sun += through * 1.5 * (1.0 - thick * 0.75);                                                                      // riding into the sun: it glows, most where it is thin
      vec3 amb = mix(uGndL * 0.8, uSkyL, clamp(N.y * 0.5 + 0.55, 0.0, 1.0)) * (1.0 - 0.34 * thick + self * 0.6) * (0.55 + 0.45 * low);
      vec3 sl = wet ? mix(uSunL, vec3(dot(uSunL, vec3(0.2126, 0.7152, 0.0722))), 0.6) : uSunL; col = vC.rgb * (sl * sun * vSh * 1.42 + amb * vec3(1.06, 1.0, 0.94)); a *= vC.a;
    } else if (kind < 1.5) {
      float q = length(vQ); a = smoothstep(0.30, 0.16, abs(vQ.x * vQ.y) * 3.6 + q * 0.28) * vC.a; col = vC.rgb; add = 1.0;
    } else if (kind < 2.5) {
      float q = dot(vQ, vQ); a = smoothstep(1.0, 0.7, q) * vC.a; float up = vQ.y * 0.3 + 0.7; col = vC.rgb * (uSunL * up * vSh * 0.75 + uSkyL * 0.8);
    } else if (kind < 3.5) {                                                                                             // a drop: a little lens, dark at the rim, bright where the light comes through
      float w = 1.0 - 0.75 * smoothstep(0.2, 1.0, abs(vQ.y - 0.15)), q = abs(vQ.x) / w; if (q > 1.0) discard; float th = pow(max(dot(dir, uSunDir), 0.0), 5.0), rim = smoothstep(0.35, 0.95, q); vec3 sun = mix(uSunL, vec3(dot(uSunL, vec3(0.2126, 0.7152, 0.0722))), 0.5);
      a = (0.30 + 0.38 * rim) * vC.a * smoothstep(1.0, 0.8, q) * smoothstep(1.0, 0.55, abs(vQ.y)); col = uSkyL * (0.75 + 0.6 * rim) + sun * vSh * (0.25 + 0.45 * rim + smoothstep(0.35, 0.0, length(vec2(vQ.x, (vQ.y - 0.3) * 0.6))) * 1.6 + th * 2.4);
    } else if (kind < 4.5) {
      vec2 q = vec2(vQ.x, vQ.y * 0.5 + 0.5); float n = texture(uNoise3, vec3(q.x * 0.22 + vK.z, q.y * 0.34 - uTime * 0.55, vK.z * 5.0)).r;
      float w = (1.0 - q.y) * (0.25 + 0.75 * smoothstep(0.0, 0.22, q.y)), f = smoothstep(0.0, 0.5, w - abs(q.x) * 0.95 + (n - 0.5) * 0.75 * (0.3 + q.y)) * smoothstep(0.0, 0.08, q.y);
      a = f * vC.a; col = mix(vec3(1.0, 0.13, 0.015), vec3(1.0, 0.62, 0.16), smoothstep(0.25, 0.95, f)) * 2.4; add = 0.85;
    } else if (kind < 5.5) { float q = length(vQ); a = pow(max(1.0 - q, 0.0), 2.2) * vC.a * clamp(gap / 0.5, 0.0, 1.0); col = vC.rgb; add = 1.0; }
    else { float q = length(vQ), t = vK.w; a = smoothstep(0.16, 0.0, abs(q - 0.35 - 0.55 * t)) * vC.a; col = hazeAt(reflect(dir, vec3(0.0, 1.0, 0.0))) * 0.9 + uSunL * 0.1; }
    if (kind < 0.5) { float m = max(col.r, max(col.g, col.b)); if (m > 0.7) col *= (0.7 + 0.8 * (1.0 - exp((0.7 - m) / 0.8))) / m; }                     // very bright dust keeps its own colour instead of burning out to yellow
    float hz = hazeAmount(d); col = mix(col, hazeAt(vR), hz * (1.0 - add)); a *= 1.0 - hz * add;
    gl_FragColor = vec4(finish(col) * a, a * (1.0 - add));
  }`;

const WET = [0.018, 0.017, 0.016], MIST = [0.80, 0.90, 0.98];
export class Effects {
  constructor(root, M) {
    this.free = []; this.live = []; this.room = ROOM.high; this.quality = 'high'; this.light = [1, 1, 1]; this.E = { kick: 0, tyre: 0, hang: 0, grit: 0, stone: 0, glint: 0, spray: 0, drop: 0, leaf: 0, smoke: 0, ex: 0, breath: 0, rain: 0, drift: 0, ring: 0, bow: 0, drip: 0 };
    for (let i = 0; i < MAX; i++) this.free.push({ i });
    const A = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.at = [A(), A(), A(), A()]; const g = quads(0, { aP: this.at[0], aC: this.at[1], aK: this.at[2], aV: this.at[3] });
    this.mat = new THREE.ShaderMaterial({ name: 'dust', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...S }, defines: { LEVEL: 2 }, vertexShader: VERT, fragmentShader: FRAG });
    this.mesh = soft(new THREE.Mesh(g, this.mat)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; root.add(this.mesh);
    this.bits = []; this.bi = 0; for (let i = 0; i < BITS; i++) this.bits.push({ life: 0 });
    const B = this.bitMesh = new THREE.InstancedMesh(make(g => g.col([1, 1, 1], 1).box(0, -0.5, 0, 1, 1, 1)), M.solid, BITS); B.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3); B.instanceMatrix.setUsage(THREE.DynamicDrawUsage); B.frustumCulled = false; B.count = 0; B.visible = false; root.add(B);
    this.track = new Marks(root);                       // wet wheel tracks after a ford
    this.curtain = new Curtain(root); this.boost = 0;   // the sheet of water a wheel throws up
    this.setQuality('high');
  }
  get low() { return this.quality === 'low'; }
  set low(v) { if (v !== this.low) this.setQuality(v ? 'low' : 'high'); }        // the old way to say it
  setQuality(q) { this.quality = q; this.room = ROOM[q] || ROOM.high; level(this.mat, q, true); level(this.curtain.mat, q); setWaterQuality(q); }
  // One particle. Colours r, g, b as you see them on the screen (pass `linear: 1` when they are linear already).
  add(o) {
    let p = this.live.length < this.room ? this.free.pop() : null;
    if (!p) { const L = this.live; let b = 0, s = 9e9; for (let k = 0; k < 12; k++) { const j = R() * L.length | 0, q = L[j].life / L[j].max * L[j].s1; if (q < s) { s = q; b = j; } } p = L[b]; L.splice(b, 1); }       // full: the one that matters least goes
    p.vx = p.vy = p.vz = p.drag = p.grav = p.star = p.glow = p.wind = p.delay = p.linear = p.roll = p.wet = 0; p.kind = undefined; p.a = 0.6; p.floor = -1e4; p.in = 8; p.r = p.g = p.b = 1; Object.assign(p, o); p.max = p.life; p.rot = R() * TAU; p.seed = R();
    if (p.kind === undefined) p.kind = p.star ? STAR : p.glow ? GRAIN : p.grav > 4 ? GRAIN : CLOUD;
    if (!p.linear) { p.r = lin1(p.r); p.g = lin1(p.g); p.b = lin1(p.b); } p.key = 0; this.live.push(p); return p;
  }
  cloud(x, y, z, vx, vy, vz, c, s0, s1, life, a, o) { return this.add({ kind: CLOUD, x, y, z, vx, vy, vz, r: c[0], g: c[1], b: c[2], linear: 1, s0, s1, life, a, drag: 1.4, wind: 0.6, floor: y - 0.25, ...o }); }
  // Dust or snow or spray thrown up somewhere. c: screen colour, k: how much
  puff(x, y, z, vx, vz, c, k = 1, up = 0.6, a = 0.30) { this.add({ x: x + R1() * 0.25, y: y + 0.10, z: z + R1() * 0.25, vx: vx + R1() * 1.1, vy: up * (0.4 + R() * 0.8), vz: vz + R1() * 1.1, r: Math.min(c[0], 1), g: Math.min(c[1], 1), b: Math.min(c[2], 1), life: 1.3 + R() * 1.5, s0: 0.35 * k, s1: 1.5 * k + R() * 0.8, a: Math.min(1, a * 1.5), drag: 1.9, wind: 0.5, floor: y - 0.05 }); }
  // ---- what the bike throws up -------------------------------------------------------------------------------------------------
  // Called once per frame. V = the view: takes route, weather (w), wetness, mix (region), hillsW, air, quality from it.
  ride(b, dt, V) {
    S.uRain.value = V.w.rain || 0; if (dt <= 0) return; const W = wading(b, dt, V), e = this.E, sp = Math.abs(b.speed || 0), s = Math.sin(b.heading), c = Math.cos(b.heading), crs = b.course ?? b.heading, v = b.speed || 0, bx = Math.sin(crs) * v, bz = Math.cos(crs) * v, surf = b.surface, down = b.down > 0;
    const few = this.quality === 'low' ? 0.36 : this.quality === 'mid' ? 0.55 : 1, wet = V.wetness > 0.5, id = V.mix.t > 0.5 ? V.mix.b : V.mix.a, rx = b.x - s * 0.8, rz = b.z - c * 0.8, y = b.y, T = THROW[surf], tar = !T && surf !== 'puddle' && surf !== 'ford' && surf !== 'ice';
    const slide = b.slide || 0, turn = Math.abs(b.turn || 0), over = b._over ?? clamp(sp * turn / 15 - 1, 0, 0.4), gas = b.gas || 0, brk = b.brake || 0, side = clamp(slide * 3, -1, 1);
    const slip = clamp(Math.max(over * 2.6, (Math.abs(slide) - 0.05) * 2.3), 0, 1) * smoothstep(2, 7, sp), pull = gas * (1 - smoothstep(8, 26, sp)) * smoothstep(0.5, 3, sp), go = clamp(slip * (0.55 + 0.45 * gas) + (tar ? 0 : pull * 0.45 + gas * 0.13) + (b._shoot || 0) * 0.35 * gas, 0, 1), fast = smoothstep(3, 24, sp), wild = smoothstep(0.12, 0.5, go);      // wild: 0 = riding straight on: only a thin veil at the wheel, the thick part hangs behind and beside; 1 = sliding or digging
    const often = (k, rate, f) => { e[k] += dt * rate; if (e[k] > 24) e[k] = 24; while (e[k] >= 1) { e[k] -= 1; f(); } };
    if (b.grounded !== false && !down && sp > 0.8) {
      if (T) {
        const G = REGIONS[id].road[surf] || (surf === 'grass' ? REGIONS[id].road.dirt : null), h = G ? hex(G) : T.c, f = G && surf !== 'snow' ? 0.6 : 0, C = [0, 1, 2].map(i => lin1(lerp(T.c[i], h[i], f))), P = C.map((q, i) => lerp(q, (T.glint ? ICE : WARM)[i], T.pale)), dry = surf === 'snow' ? 1 : wet ? 0.12 : 1;
        const K = T.cloud * dry * clamp(0.16 + 0.62 * fast + 0.8 * go, 0, 1.35) * smoothstep(0.8, 5, sp);
        if (K > 0.02) {
          // 1. what boils up at the tyre and comes along with the bike for a moment: this is what you see from the saddle
          often('kick', few * (9 + 28 * fast + 40 * go) * Math.min(1, K * 1.6), () => { const front = R() < 0.30 * (1 - go), px = front ? b.x + s * 0.72 : rx, pz = front ? b.z + c * 0.72 : rz, q = (R() < 0.5 ? 1 : -1) * (0.25 + 0.30 * (1 - wild) + 0.75 * R()) * (1 - 0.6 * Math.abs(side)) + side * 0.8, k = front ? 0.7 : 1, thr = 0.6 + R() * (1 + 2.6 * go), in_ = 0.62 + 0.14 * R();
            this.cloud(px - c * R1() * 0.18, y + 0.10, pz + s * R1() * 0.18, bx * in_ - s * thr - c * q * (1.5 + 0.8 * fast + 1.6 * go), 0.40 + R() * (0.6 + 0.9 * go), bz * in_ - c * thr + s * q * (1.5 + 0.8 * fast + 1.6 * go), P, 0.20 + 0.16 * R(), k * (1.2 + 1.1 * K + 0.8 * R()), 0.9 + 1.0 * R(), (0.50 + 0.38 * K) * k * (0.42 + 0.58 * wild), { drag: 1.5, floor: y, in: 30 }); });
          often('tyre', few * (5 + 16 * fast + 26 * go) * Math.min(1, K * 1.6), () => { const in_ = 0.80 + 0.16 * R(), q = R1() * 0.5 + side * 0.5; this.cloud(rx + s * 0.06 - c * R1() * 0.10, y + 0.06, rz + c * 0.06 + s * R1() * 0.10, bx * in_ - c * q * (1 + go), 0.35 + R() * (0.5 + 0.9 * go), bz * in_ + s * q * (1 + go), P, 0.14, 0.62 + 0.45 * R() + 0.3 * K, 0.30 + 0.25 * R(), 0.26 + 0.54 * wild, { drag: 2.2, floor: y, in: 60 }); });      // the root of the cloud, right at the tyre
          // 2. what stays hanging over the road: big, slow, thin; one every so many metres
          often('hang', few * (sp / (1.5 - 0.5 * go)) * Math.min(1, K * 1.4 + 0.15), () => { const back = R() * sp * dt, q = R1() * 1.6 + side * 1.3, g2 = 1 + 1.1 * K;
            this.cloud(rx - s * back - c * q * 0.5, y + 0.25, rz - c * back + s * q * 0.5, bx * 0.16 - c * q * 1.3, 0.35 + 0.6 * R() + 0.35 * go, bz * 0.16 + s * q * 1.3, P, 1.0 + 0.4 * R(), (2.8 + 1.8 * R()) * g2, T.hang * (0.6 + 0.6 * R()), 0.42 + 0.45 * K, { drag: 0.75, wind: 1, floor: y, in: 9, roll: 1 }); });
          if (T.glint) often('glint', few * (8 * fast + 40 * go) * (V.air.night > 0.6 ? 0.5 : 1), () => this.add({ kind: STAR, x: rx + R1() * 0.9, y: y + 0.2 + R() * 0.5, z: rz + R1() * 0.9, vx: bx * 0.5 + R1() * 3, vy: 0.8 + R() * 1.8, vz: bz * 0.5 + R1() * 3, r: 1.5, g: 1.6, b: 1.8, linear: 1, life: 0.5 + R() * 0.9, s0: 0.045 + R() * 0.05, s1: 0.03, a: 0.7 * (1 - V.air.grey * 0.8), drag: 1.8, grav: 1.6, twinkle: 1 }));
        }
        // 3. grains, clods and little stones
        const turf = surf === 'grass' ? lin(REGIONS[id].ground[2]) : C;
        often('grit', few * T.grit * (go * 130 + pull * 34 + fast * 9), () => { const q = R1() * 0.9 + side * 0.75, thr = 0.6 + R() * (1.8 + 4.4 * go), f = surf === 'snow' ? 0.95 : 0.55 + R() * 0.55, big = R(), k = surf === 'sand' ? 0.6 : 1; const C2 = R() < 0.6 ? turf : C;
          this.add({ kind: GRAIN, x: rx + R1() * 0.14, y: y + 0.05, z: rz + R1() * 0.14, vx: bx * 0.80 - s * thr - c * q * 3.4, vy: 1.0 + R() * (1.3 + 3.2 * go), vz: bz * 0.80 - c * thr + s * q * 3.4, r: C2[0] * f, g: C2[1] * f, b: C2[2] * f, linear: 1, life: 0.45 + R() * 0.5, s0: (0.018 + big * big * big * (0.03 + 0.05 * go)) * k, s1: 0.015, a: 1, grav: 9.8, floor: y, in: 60 }); });
        if (T.stone) often('stone', few * T.stone * (go * 9 + fast * 1.2), () => { const q = 0.016 + R() * 0.022, g3 = C.map(v => v * 0.75); this.bit(rx, y + 0.08, rz, bx * 0.6 - s * (1 + 3 * R()) - c * (R1() * 3 + side * 3), 1.4 + R() * 2.4, bz * 0.6 - c * (1 + 3 * R()) + s * (R1() * 3 + side * 3), [q * 1.3, q, q * 1.2], g3, y, 0, 1.6); });
        if (T.wet || wet && surf !== 'snow') often('drop', few * (fast * 22 + go * 46), () => this.drop(rx, y + 0.08, rz, bx * 0.62 - s * R() * 2.4 + R1() * 1.8, 1 + R() * 2.4, bz * 0.62 - c * R() * 2.4 + R1() * 1.8, 0.02 + R() * 0.03, y));
      } else if (tar && wet) {
        // a wet road: a fan of drops and a long low veil of mist
        often('drop', few * (fast * 60 + slip * 50), () => { const fr = R() < 0.35, k = fr ? 0.72 : -0.8, q = R1() * 1.3 + side; this.drop(b.x + s * k, y + 0.06, b.z + c * k, bx * 0.72 - s * R() * 2.6 - c * q * 1.6, 0.9 + R() * 2.4, bz * 0.72 - c * R() * 2.6 + s * q * 1.6, 0.014 + R() * 0.026, y); });
        often('spray', few * (fast * 20 + slip * 24), () => { const q = R1() * 2.0 + side; this.cloud(rx, y + 0.12, rz, bx * 0.55 - c * q * 1.5, 0.35 + R() * 0.8, bz * 0.55 + s * q * 1.5, [0.86, 0.90, 0.94], 0.25, 1.4 + 1.2 * R() + slip, 1.0 + R() * 1.2, 0.26 + 0.22 * fast + 0.2 * slip, { drag: 1.3, floor: y, in: 12 }); });
      } else if (tar && (slip > 0.12 || brk > 0.6 && sp > 9)) {
        const k = Math.max(slip, brk > 0.6 ? 0.18 : 0);
        often('smoke', few * (7 + 26 * k), () => { const q = R1() * 0.7 + side; this.cloud(rx + R1() * 0.15, y + 0.10, rz + R1() * 0.15, bx * 0.60 - c * q * 1.3, 0.25 + R() * 0.55, bz * 0.60 + s * q * 1.3, [0.80, 0.81, 0.84], 0.20, 1.2 + 1.6 * k + R(), 1.2 + 2.2 * R(), 0.20 + 0.42 * k, { drag: 1.5, wind: 1, floor: y, in: 12 }); });
      }
      if (W.in) this.wade(b, W.level, W.front, W.back, sp, s, c, bx, bz, few, often);
      else if (surf === 'puddle' && !down) this.wade(b, y + 0.02, 0.09, 0.09, sp, s, c, bx, bz, few, often, 0.25);
      if ((V.hillsW.autumn || 0) > 0.4 && !wet && surf !== 'ford' && surf !== 'puddle') often('leaf', few * V.hillsW.autumn * smoothstep(4, 16, sp) * (2.2 + 5 * slip), () => { const e2 = R() < 0.5 ? 1 : -1, o = 0.5 + R() * 1.6; this.bit(b.x - s * (0.6 + R()) - c * e2 * o, y + 0.12, b.z - c * (0.6 + R()) + s * e2 * o, bx * 0.55 - c * e2 * (0.6 + R()), 1.5 + R() * 2.2, bz * 0.55 + s * e2 * (0.6 + R()), [0.07 + R() * 0.05, 0.008, 0.08 + R() * 0.05], pick(LEAF), y, 1, 2.8); });
    }
    this.dry(b, W, V, s, c, sp, down, few, often); this.breath(b, dt, V, s, c, sp, often, few); this.air(b, dt, V, often, few);
  }
  // Riding through water: each wheel lifts a sheet to both sides that tears into drops, falls back and makes rings. Deeper and faster = higher and wider.
  wade(b, L, front, back, sp, s, c, bx, bz, few, often, wide = 1.2) {
    const f = clamp(sp / 13, 0, 1.3), go = smoothstep(0.8, 7, sp) * clamp(Math.max(front, back) / 0.2, 0.3, 1.2), hit = 1 + 0.7 * this.boost;
    if (go > 0.02) {
      for (const [i, q, d] of [[0, 0.74, front], [1, -0.70, back]]) if (d > 0.015) { const k = clamp(d / 0.2, 0.35, 1.15) * smoothstep(0.8, 5, sp) * (i ? 0.72 : 1) * hit; for (const e of [-1, 1]) this.curtain.feed(i, e, b.x + s * q, L, b.z + c * q, bx, bz, -c * e, s * e, (0.8 + 3.2 * f) * k, Math.min((1.2 + 2.1 * f * f) * k, 3.7), Math.min(1, 0.45 + 0.6 * k)); }
      often('drop', few * (36 + 200 * f) * go * hit, () => { const e = R() < 0.5 ? 1 : -1, q = R() < 0.6 ? 0.76 : -0.70, z = R(), o = (0.7 + 3.1 * f) * (0.35 + 0.8 * z), up = (1.0 + 1.5 * f) * (0.35 + 0.80 * z); this.drop(b.x + s * q - c * e * 0.14, L + 0.05, b.z + c * q + s * e * 0.14, bx * 0.50 - c * e * o, up, bz * 0.50 + s * e * o, 0.006 + R() * R() * 0.012, L, 1.3); });
      often('spray', few * (5 + 16 * f) * f * go * hit, () => { const e = R() < 0.5 ? 1 : -1, q = R() < 0.5 ? 0.5 : -0.8; this.cloud(b.x + s * q - c * e * 0.3, L + 0.16, b.z + c * q + s * e * 0.3, bx * 0.40 - c * e * (0.6 + 1.6 * f * R()), 0.6 + 1.0 * R(), bz * 0.40 + s * e * (0.6 + 1.6 * f * R()), MIST, 0.25, 1.1 + 1.0 * R(), 0.6 + 0.6 * R(), 0.20 * go, { drag: 1.6, floor: L, in: 9, wet: 1 }); });      // fine mist that stays behind
    }
    if (!ripples.on) often('ring', few * (4 + sp * 0.5), () => this.ring(b.x + s * R1() * 0.8 + R1() * wide, L + 0.03, b.z + c * R1() * 0.8 + R1() * wide, (0.9 + R() * 1.2) * Math.min(1, 0.3 + wide * 0.6)));
  }
  // Out again: dark wet tracks that get thinner, and water that drips off the bike.
  dry(b, W, V, s, c, sp, down, few, often) {
    const T = this.track, t = U.uTime.value, on = !W.in && W.wet > 0.02 && !down && b.grounded !== false && sp > 0.4 && V.route, crs = b.course ?? b.heading, dx = Math.sin(crs), dz = Math.cos(crs), a = Math.pow(W.wet, 1.4) * (V.wetness > 0.5 ? 0.25 : 0.62);
    if (on || T.used) for (const [k, q] of [[0, 0.75], [1, -0.75]]) { const x = b.x + s * q, z = b.z + c * q; T.put(k, x, on ? V.route.height(x, z) + 0.026 : 0, z, dx, dz, 0.075 + 0.05 * W.wet * W.wet, on ? a : 0, WET, 0, t); }
    if (W.in) { for (const w of T.w) w.on = false; } T.update(t);
    if (W.wet > 0.02 && !W.in) often('drip', few * 34 * W.wet * W.wet, () => { const q = R1() * 0.8, o = R1() * 0.22; this.drop(b.x + s * q - c * o, b.y + 0.28 + R() * 0.45, b.z + c * q + s * o, Math.sin(crs) * sp * 0.86, 0, Math.cos(crs) * sp * 0.86, 0.008 + 0.010 * R(), b.y, 0.6); });
  }
  // The exhaust, warm breath in the cold.
  breath(b, dt, V, s, c, sp, often, few) {
    if (b.down > 0) return; const cold = Math.max(V.hillsW.snow || 0, V.w.snow || 0);
    if (b.engine !== false) often('ex', (sp < 1 ? 3 : (b.gas || 0) > 0.5 && sp < 9 ? 7 : cold * 3) * few, () => this.cloud(b.x - s * 1.12 - c * 0.2, b.y + 0.78, b.z - c * 1.12 + s * 0.2, s * sp * 0.75 - s * 0.8, 0.22, c * sp * 0.75 - c * 0.8, [0.80, 0.81, 0.85], 0.06, 0.32 + 0.6 * cold, 0.7 + 1.2 * cold, 0.13 + 0.16 * cold, { drag: 1.2 }));
    if (cold > 0.4 && sp < 14) { this.E.breath += dt; const t = this.E.breath % 3.1; if (t < 0.9 && R() < dt * 16) this.cloud(b.x + s * 0.30, b.y + 1.42, b.z + c * 0.30, s * (sp * 0.9 + 0.9), 0.02, c * (sp * 0.9 + 0.9), [0.92, 0.94, 0.97], 0.05, 0.42, 1.1, 0.16 * cold, { drag: 1.6 }); }
  }
  // Weather that touches the ground near you: drops that burst, powder snow that creeps over the road.
  air(b, dt, V, often, few) {
    const rain = V.w.rain || 0, H = V.route && V.route.height ? (x, z) => { const g = V.route.height(x, z), w = V.route.water ? V.route.water(x, z) : null; return w === null || w === undefined ? g : Math.max(g, w); } : null; if (!H) return;
    const f = b.course ?? b.heading, S1 = Math.sin(f), C1 = Math.cos(f), sp = Math.max(0, b.speed || 0);
    if (rain > 0.15) often('rain', few * rain * 70, () => { const u = -2 + R() * 13 + sp * 0.35, q = R1() * (4 + u * 0.7), x = b.x + S1 * u + C1 * q, z = b.z + C1 * u - S1 * q, y = H(x, z); if (R() < 0.6) this.ring(x, y + 0.02, z, 0.16 + R() * 0.16, 0.30, 0.5); for (let i = 0; i < 2; i++) this.drop(x, y + 0.02, z, R1() * 0.9, 0.7 + R() * 0.8, R1() * 0.9, 0.011, y, 0.22); });
    const snow = Math.max(V.hillsW.snow || 0, V.w.snow || 0), w = U.uWind.value;
    if (snow > 0.3 && w > 0.5) often('drift', few * snow * Math.min(w, 1.6) * 3.4, () => { const u = 6 + R() * 26, q = -14 + R1() * 16, x = b.x + S1 * u + C1 * q, z = b.z + C1 * u - S1 * q, y = H(x, z); this.cloud(x, y + 0.10, z, 3.4 * w, 0.05, 2.0 * w, [0.94, 0.96, 0.98], 1.2, 3.4, 3 + R() * 1.6, 0.12 * snow, { drag: 0, floor: y - 0.12, in: 3, roll: 1 }); });
  }
  drop(x, y, z, vx, vy, vz, size, floor, life = 0.75) { this.add({ kind: DROP, x, y, z, vx, vy, vz, life: life * (0.8 + R() * 0.4), s0: size * 1.6, s1: size, a: 0.95, grav: 9.8, floor, in: 60 }); }
  ring(x, y, z, size = 1, life = 0.9, a = 0.5) { this.add({ kind: RING, x, y, z, life, s0: size * 0.3, s1: size, a }); }
  // Ground thrown up by a back wheel that digs. (Older name; ride() does this by itself.)
  roost(x, y, z, s, c, bx, bz, col, k, out, cloud) {
    const q = R1() * 0.9 + out * 0.7, thr = 0.8 + R() * (1.6 + 4.2 * k), C = [lin1(Math.min(col[0], 1)), lin1(Math.min(col[1], 1)), lin1(Math.min(col[2], 1))];
    if (!cloud) { const f = 0.6 + R() * 0.5; this.add({ kind: GRAIN, x: x + R1() * 0.15, y: y + 0.06, z: z + R1() * 0.15, vx: bx * 0.80 - s * thr - c * q * 3.4, vy: 1.3 + R() * (1.4 + 3.2 * k), vz: bz * 0.80 - c * thr + s * q * 3.4, r: C[0] * f, g: C[1] * f, b: C[2] * f, linear: 1, life: 0.5 + R() * 0.5, s0: 0.03 + R() * R() * 0.12, s1: 0.03, a: 1, grav: 9.8, floor: y, in: 60 }); return; }
    const P = C.map(v => lerp(v, 0.92, 0.22)); this.cloud(x, y + 0.10, z, bx * 0.68 - s * thr * 0.4 - c * q * 2.4, 0.35 + R() * (0.4 + 0.7 * k), bz * 0.68 - c * thr * 0.4 + s * q * 2.4, P, 0.25, 1.0 + 1.1 * k + R() * 0.6, 0.9 + R(), 0.34 + 0.3 * k, { floor: y, in: 14 });
    if (R() < 0.35) this.cloud(x, y + 0.2, z, bx * 0.16, 0.3 + 0.4 * R(), bz * 0.16, P, 0.6, 2.4 + 2 * R(), 5 + 4 * R(), 0.15 + 0.22 * k, { drag: 0.75, wind: 1, floor: y, in: 5 });
  }
  drops(x, y, z, vx, vz, n) { for (let i = 0; i < n; i++) { const a = R() * TAU, q = 0.6 + R() * 2.2; this.drop(x, y + 0.1, z, vx + Math.cos(a) * q, 1.4 + R() * 2.6, vz + Math.sin(a) * q, 0.02 + R() * 0.035, y); } }
  // Water thrown up to both sides, with mist and rings.
  splash(x, y, z, h, v, n) {
    if (plop(x + Math.sin(h) * 0.5, z + Math.cos(h) * 0.5, 0.35 + 0.65 * v)) y += ripples.depthAt(x, z); const s = Math.sin(h), q = Math.cos(h); this.boost = Math.max(this.boost, 0.4 + 0.6 * v);      // the curtain opens wider for a moment
    for (let i = 0; i < n * 4; i++) { const e = i % 2 ? 1 : -1, u = R(), o = 0.8 + u * (1.6 + 2.8 * v), f = R() * 4 * v; this.drop(x - q * e * 0.15 + s * (R() - 0.3), y + 0.08, z + s * e * 0.15 + q * (R() - 0.3), -q * e * o + s * f, 1.0 + (0.3 * R() + 0.7 * u) * (1.3 + 1.7 * v), s * e * o + q * f, 0.006 + R() * R() * 0.013, y, 0.9); }
    for (let i = 0; i < 10; i++) { const e = i % 2 ? 1 : -1, o = 0.9 + R() * (1.4 + 2.0 * v); this.cloud(x + s * R1() * 1.2, y + 0.15, z + q * R1() * 1.2, -q * e * o + s * 2 * v, 1.0 + R() * (0.8 + 1.4 * v), s * e * o + q * 2 * v, MIST, 0.25, 1.1 + v * 0.9 + R() * 0.6, 0.6 + R() * 0.5, 0.17, { drag: 1.6, floor: y, in: 14, wet: 1 }); }
    for (let i = 0; i < 4; i++) this.ring(x + R1() * 0.8, y + 0.03, z + R1() * 0.8, 1.6 + R() * 2, 1.2 + R() * 0.5);
  }
  sparkle(x, y, z, c = [1, 0.86, 0.35], n = 12) { this.add({ kind: GLOW, x, y, z, r: c[0], g: c[1], b: c[2], life: 0.45, s0: 0.6, s1: 2.6, a: 0.5 }); for (let i = 0; i < n; i++) { const a = i / n * TAU, q = 1.2 + R() * 1.8; this.add({ kind: STAR, x, y, z, vx: Math.cos(a) * q, vy: 0.8 + R() * 2.4, vz: Math.sin(a) * q, r: c[0], g: c[1], b: c[2], life: 0.5 + R() * 0.5, s0: 0.40, s1: 0.03, a: 1, drag: 2.4 }); } }
  // A chimney, a stove, an engine: a thin thread that opens up, bends with the wind and dissolves. c: screen colour.
  smoke(x, y, z, c = [0.93, 0.93, 0.93], k = 1) { const w = 0.35 + 0.65 * U.uWind.value; for (let i = 0; i < (this.low ? 1 : 2); i++) this.add({ kind: CLOUD, x: x + R1() * 0.1 * k, y: y + R1() * 0.2, z: z + R1() * 0.1 * k, vx: 0.35 * w + R1() * 0.12, vy: 1.0 + R() * 0.35, vz: 0.22 * w + R1() * 0.12, r: Math.min(c[0], 1) * 0.94, g: Math.min(c[1], 1) * 0.94, b: Math.min(c[2], 1) * 0.94, delay: i * 0.17, life: 4.5 + R() * 3, s0: 0.30 * k, s1: (2.4 + R()) * k, a: 0.36, drag: 0.10, wind: 0.9, in: 6 }); }
  // A camp fire: called about three times a second. Flames, a glow, sparks that ride on the hot air.
  ember(x, y, z) {
    for (let i = 0; i < (this.low ? 3 : 6); i++) this.add({ kind: FLAME, x: x + R1() * 0.34, y: y - 0.30 + R() * 0.14, z: z + R1() * 0.34, vy: 0.35, life: 0.42 + R() * 0.3, delay: i * 0.06, s0: 0.42 + R() * 0.3, s1: 0.30, a: 0.75, in: 5 });
    this.add({ kind: GLOW, x, y: y - 0.1, z, r: 1, g: 0.55, b: 0.22, life: 0.75, s0: 3.4, s1: 3.6, a: 0.10 + 0.22 * U.uNight.value, in: 2.4 });
    for (let i = 0; i < 2; i++) this.add({ kind: GRAIN, glow: 1, x: x + R1() * 0.4, y, z: z + R1() * 0.4, vx: R1() * 0.5, vy: 1.2 + R() * 1.4, vz: R1() * 0.5, r: 5, g: 1.7, b: 0.35, linear: 1, life: 1.0 + R() * 1.6, s0: 0.028, s1: 0.010, a: 1, delay: R() * 0.3, wind: 1, drag: 0.3, swirl: 1, in: 20 });
  }
  // One solid bit. size [w, h, l], c = linear colour, floor = where it lands, flutter = falls like a leaf.
  bit(x, y, z, vx, vy, vz, size, c, floor, flutter = 0, life = 3) {
    const b = this.bits[this.bi]; this.bi = (this.bi + 1) % BITS;
    Object.assign(b, { x, y, z, vx, vy, vz, size, c, floor, flutter, life: life * (0.8 + R() * 0.4), rx: R1() * 6, ry: R1() * 6, rz: R1() * 6, wx: R1() * 14, wy: R1() * 8, wz: R1() * 14, k: 0.85 + R() * 0.3 });
  }
  // A fence, hedge or wall got hit. sn, cs: which way things fly; v 0..1.
  brush(what, x, y, z, vx, vz, v, floor, leaf) {
    const low = this.low ? 0.5 : 1, wood = [lin('#b58c62'), lin('#8a6646'), lin('#d0a67a')], stone = [lin('#b3a898'), lin('#a2988a')];
    if (what === 'fence' || what === 'planks') {
      const big = what === 'planks';
      for (let i = 0, n = Math.round((big ? 5 : 4 + 6 * v) * low); i < n; i++) this.bit(x + R1() * 1.6, y + 0.5 + R() * 0.5, z + R1() * 1.6, vx * (0.35 + R() * 0.5) + R1() * 3, 2.2 + R() * (2 + 2.5 * v), vz * (0.35 + R() * 0.5) + R1() * 3, big ? [0.13, 0.05, 0.7 + R() * 1.0] : [0.045, 0.03, 0.18 + R() * 0.25], wood[i % 3], floor, 0, big ? 5 : 2.2);
      for (let i = 0; i < 6 * low; i++) this.puff(x + R1(), y + 0.3, z + R1(), vx * 0.15, vz * 0.15, [0.78, 0.68, 0.52], 0.8, 0.6);
    } else if (what === 'hedge') {
      for (let i = 0, n = Math.round((10 + 18 * v) * low); i < n; i++) this.bit(x + R1() * 1.2, y + 0.5 + R() * 0.9, z + R1() * 1.2, vx * 0.25 + R1() * 3.4, 1.2 + R() * 2.6, vz * 0.25 + R1() * 3.4, [0.07 + R() * 0.07, 0.010, 0.09 + R() * 0.07], leaf, floor, 1, 2.6);
      for (let i = 0; i < 3 * low; i++) this.puff(x + R1(), y + 0.6, z + R1(), vx * 0.1, vz * 0.1, [0.72, 0.72, 0.50], 0.7, 0.5, 0.16);
    } else {
      for (let i = 0, n = Math.round((3 + 6 * v) * low); i < n; i++) { const q = 0.05 + R() * 0.12; this.bit(x + R1() * 0.9, y + 0.5, z + R1() * 0.9, R1() * 3, 1.4 + R() * 2, R1() * 3, [q, q * 0.7, q * 1.2], stone[i % 2], floor, 0, 2.6); }
      for (let i = 0, n = (5 + 7 * v) * low; i < n; i++) this.puff(x + R1(), y + 0.25, z + R1(), vx * 0.1, vz * 0.1, [0.80, 0.77, 0.70], 0.8 + v * 0.5, 0.7);
      for (let i = 0; i < 10 * v * low; i++) this.add({ kind: GRAIN, x, y: y + 0.45, z, vx: vx * 0.5 + R1() * 3, vy: 1 + R() * 2, vz: vz * 0.5 + R1() * 3, r: 6, g: 3, b: 0.9, linear: 1, glow: 1, life: 0.3 + R() * 0.4, s0: 0.02, s1: 0.01, a: 1, grav: 9.8, in: 60 });
    }
  }
  bits_(dt, ox, oz) {
    let n = 0; const B = this.bitMesh, A = B.instanceMatrix.array, C = B.instanceColor.array;
    for (const b of this.bits) {
      if (b.life <= 0) continue; b.life -= dt; if (b.life <= 0) continue; const f = b.flutter;
      b.vy -= (f ? 3.2 : 11) * dt; if (f) { const d = Math.exp(-2.4 * dt), w = U.uWind.value; b.vx = b.vx * d + 0.8 * w * (1 - d); b.vz = b.vz * d + 0.5 * w * (1 - d); b.vy = Math.max(b.vy, -1.1); b.x += Math.sin(b.life * 7 + b.k * 40) * 0.6 * dt; b.z += Math.cos(b.life * 5.7 + b.k * 30) * 0.5 * dt; } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt; b.rz += b.wz * dt;
      const lo = b.floor + b.size[1] * 0.6; if (b.y < lo) { if (b.vy < -1.5 && ripples.on) plop(b.x, b.z, 0.12 + b.size[1] * 2); b.y = lo; b.vy = f || b.vy > -1.5 ? 0 : -b.vy * 0.32; const q = f ? 0 : 0.55; b.vx *= q; b.vz *= q; b.wx *= 0.3; b.wy *= 0.5; b.wz *= 0.3; b.rx = Math.round(b.rx / Math.PI) * Math.PI; b.rz = Math.round(b.rz / Math.PI) * Math.PI; }
      const k = Math.min(1, b.life / 0.5); _e.set(b.rx, b.ry, b.rz); _p.set(b.x - ox, b.y, b.z - oz); _s.set(b.size[0] * k, b.size[1] * k, b.size[2] * k); _m.compose(_p, _q.setFromEuler(_e), _s); A.set(_m.elements, n * 16); for (let j = 0; j < 3; j++) C[n * 3 + j] = b.c[j] * b.k; n++;
    }
    B.count = n; B.visible = n > 0; if (!n) return; B.position.set(ox, 0, oz); for (const [a, w] of [[B.instanceMatrix, 16], [B.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
  }
  clear() { this.track.clear(); this.curtain.clear(); for (const p of this.live) this.free.push(p); this.live.length = 0; for (const b of this.bits) b.life = 0; }
  update(dt, ox, oz) {

    this.boost = Math.max(0, this.boost - dt * 3.2); this.curtain.update(dt, ox, oz); this.bits_(dt, ox, oz); const L = this.live, W = U.uWind.value, wx = 1.5 * W, wz = 0.9 * W, ex = U.uEye.value.x + ox, ey = U.uEye.value.y, ez = U.uEye.value.z + oz, t0 = U.uTime.value; let n = 0;
    for (const p of L) {
      if (p.delay > 0) { p.delay -= dt; p.key = 1e9; L[n++] = p; continue; }
      p.life -= dt; if (p.life <= 0) { this.free.push(p); continue; } const d = Math.exp(-p.drag * dt), w = p.wind * (1 - Math.exp(-0.9 * dt));
      p.vx = p.vx * d + (p.wind ? (wx - p.vx) * w : 0); p.vz = p.vz * d + (p.wind ? (wz - p.vz) * w : 0); p.vy = p.vy * d - p.grav * dt; if (p.swirl) { p.vx += Math.sin(t0 * 5 + p.seed * 40) * 2 * dt; p.vz += Math.cos(t0 * 4.3 + p.seed * 70) * 2 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.grav > 4 && p.y < p.floor) { if (p.kind === DROP && ripples.on && p.life > 0.05 && p.max > 0.3 && R() < 0.4) plop(p.x, p.z, 0.02 + p.s1 * 3); if (p.kind === DROP || p.life > 0.12 && p.vy < 0) p.life = Math.min(p.life, 0.05); p.y = p.floor; p.vy = 0; }
      const X = p.x - ex, Y = p.y - ey, Z = p.z - ez; p.key = X * X + Y * Y + Z * Z; L[n++] = p;
    }
    L.length = n; for (let i = 1; i < n; i++) { const p = L[i], k = p.key; let j = i - 1; while (j >= 0 && L[j].key < k) { L[j + 1] = L[j]; j--; } L[j + 1] = p; }        // far ones first; nearly sorted already, so this is quick
    const [A, C, K, V] = this.at.map(a => a.array); let m = 0;
    for (const p of L) {
      if (p.delay > 0) continue; const t = 1 - p.life / p.max, i = m * 4; m++; A[i] = p.x - ox; A[i + 1] = p.y; A[i + 2] = p.z - oz; A[i + 3] = p.kind === RING ? lerp(p.s0, p.s1, t) : lerp(p.s0, p.s1, 1 - (1 - t) * (1 - t));
      C[i] = p.r; C[i + 1] = p.g; C[i + 2] = p.b; C[i + 3] = p.a * Math.min(1, t * p.in) * (1 - t * t) * (p.twinkle ? 0.5 + 0.5 * Math.sin(t0 * 30 + p.seed * 90) : 1); K[i] = p.glow && p.kind === GRAIN ? GLOW : p.kind; K[i + 1] = p.rot; K[i + 2] = p.roll ? -1 : p.wet ? p.seed + 2 : p.seed; K[i + 3] = t; V[i] = p.vx; V[i + 1] = p.vy; V[i + 2] = p.vz; V[i + 3] = p.floor;
    }
    this.count = m; this.mesh.position.set(ox, 0, oz); this.mesh.geometry.instanceCount = m; this.mesh.visible = m > 0; if (!m) return;
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, m * 4); a.needsUpdate = true; }
  }
}
