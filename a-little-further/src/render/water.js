// Water: lakes, streams, the sea, and puddles and ice on the road. Owner: sky and water.
// You see the bottom where it is shallow, colour deepens with depth. It keeps its own blue-green at every hour: the mirrored sky is capped, darker and
// bluer than the sky, clouds faint in it. Long flat ripples, a dark shore with the trees behind it, a road of glitter to the sun, foam creeps up the beach, rain draws rings, a puddle is a mirror.
// Mesh colour: water: r = how shallow (1 = shore), g = 0. A stream over land we know (ground.js): r = depth of the wheel tracks (m), g = metres of water + 2 (under 2: dry), b, a = metres along and across the road. puddle: rgb = what it is (screen colour), a = how much of it, 0 at the rim. What trickles down a wheel track: r = 2, g, b = which way it runs (x, z).
import * as THREE from 'three';
import { S, BASE, LIB, SKY, SHADE, level } from './soft.js';
import { TONE } from './light.js';
import { Ripples, RIPPLE, U_RIPPLE } from './ripples.js';
import { Mirror, MIRROR, U_MIRROR } from './mirror.js';
import { RELIEF_GLSL } from '../world/relief.js';
import { clamp, lerp } from '../core/math.js';

let mats = null;
export function makeWater() { return (mats = { water: water(false), puddle: water(true) }); }
export function setWaterQuality(q) { if (view?.ground && (q === 'high') !== (lv === 'high')) for (const [w, m] of view.ground.waters) if (w.type === 'stream') { view.ground.root.remove(m); m.geometry.dispose(); view.ground.waters.delete(w); }      // streams are made anew, finer or coarser (ground.js)
  if (mats) for (const m of [mats.water, mats.puddle]) level(m, q); ripples.setQuality(q); mirror.setQuality(q); lv = q; }

// ---- the water near you: waves (ripples.js), mirror (mirror.js), wheels and feet that stir it ------------------------------------------------------------
export const ripples = new Ripples(), mirror = new Mirror();
let lv = 'high', view = null, beats = 0, stones = [], beat = 0, turn = 0; const near = { level: 0, flow: [0, 0] }, _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), was = [{}, {}];
// How the bike stands in water. in: is it in; depth, front, back: how deep (m) in the middle and at the wheels; level: height of the water; wet: 1 in the water, dries after it (0..1)
export const seen = { level: null, d: 99 };
export const wade = { in: false, depth: 0, front: 0, back: 0, level: 0, wet: 0, out: 9, flow: near.flow };
// Everything richer (1) or cheaper (0): below 0.75 half as many mirror pictures, below 0.4 none, below 0.2 no waves either.
export function setWater(k) { ripples.k = mirror.k = k; }
const onSeg = (P, x, z, out) => { let bd = 1e9; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], ex = b.x - a.x, ez = b.z - a.z, L = ex * ex + ez * ez || 1, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / L, 0, 1), d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t) - lerp(a.w, b.w, t); if (d < bd) { bd = d; out.y = lerp(a.y, b.y, t); const l = Math.sqrt(L); out.dx = ex / l; out.dz = ez / l; } } return bd; }, _o = { y: 0, dx: 0, dz: 0 };
// Water within reach of (x, z): fills `to` with its height and stream. Metres to its edge, 1e9 = none.
function nearest(route, x, z, reach, to, look) {
  let bd = 1e9, fx = 0, fz = 0; for (const w of route.waters || []) {
    let d, y, a = 0, b = 0; if (w.type === 'lake') { d = Math.hypot(w.x - x, w.z - z) - w.r * 1.2; y = w.level; } else { const p = w.pts[w.pts.length >> 1]; if (Math.hypot(p.x - x, p.z - z) > 130 + reach) continue; d = onSeg(w.pts, x, z, _o) - 1; y = Math.abs(_o.y - w.level) < 0.3 ? w.level : _o.y; const v = (w.flow || 1) * (w.speed || 0.75); a = _o.dx * v; b = _o.dz * v; }
    if (d > reach || d > bd || look && !look(w)) continue; bd = d; to.level = y; fx = a; fz = b;
  }
  if (to.flow) { to.flow[0] = fx; to.flow[1] = fz; } return bd;
}
// Once per picture, before effects.js throws anything up: is the bike in the water?
export function wading(b, dt, V) {
  view = V; const R = V.route, s = Math.sin(b.heading), c = Math.cos(b.heading), W = wade; if (!R || dt <= 0) return W; const at = k => { const x = b.x + s * k, z = b.z + c * k, y = R.height(x, z), l = R.water ? R.water(x, z) : null; if (l === null || l === undefined || b.y - y > 0.5) return 0; W.level = l; return Math.max(0, l - y); };
  W.front = at(0.75); W.back = at(-0.75); W.depth = (W.front + W.back) / 2; W.in = Math.max(W.front, W.back) > 0.02; const v = Math.abs(b.speed || 0);
  if (W.in) { W.wet = 1; W.out = 0; } else { W.out += dt; W.wet = Math.max(0, W.wet - dt * (0.07 + v * 0.024)); } return W;
}
// Wheels, feet and whoever walks there, as pushes and rings.
function stir(b, dt, R) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading), v = b.speed || 0, a = Math.abs(v), crs = b.course ?? b.heading, dx = Math.sin(crs) * Math.sign(v || 1), dz = Math.cos(crs) * Math.sign(v || 1); beat += dt;
  [[0.75, wade.front], [-0.75, wade.back]].forEach(([k, d], i) => {
    const x = b.x + s * k, z = b.z + c * k, o = was[i], far = Math.hypot(x - o.x, z - o.z); if (d < 0.015 || !(far < 3)) { o.x = x; o.z = z; if (d < 0.015) return; }
    const q = Math.min(1, d / 0.16), n = Math.min(7, Math.floor((o.r = (o.r || 0) + (far < 3 ? far : 0)) / 0.11)); if (n) { o.r -= n * 0.11; if (o.r > 0.2) o.r = 0; } const h = q * (0.045 + 0.016 * Math.min(a, 10)) * (i ? 0.75 : 1);
    for (let j = 1; j <= n; j++) { const f = j / n; ripples.push(o.x + (x - o.x) * f, o.z + (z - o.z) * f, dx, dz, 0.24 + 0.010 * a, h, a > 3 ? 0.05 * q * Math.min(1, a / 9) : 0); } o.x = x; o.z = z;
  });
  if (beat > 0.17) { beat = 0; turn++; if (wade.in && a < 1.5) { if (b.engine !== false) ripples.drop(b.x + s * (turn & 1 ? 0.75 : -0.75), b.z + c * (turn & 1 ? 0.75 : -0.75), 0.13, 0.0035); if (turn % 3 === 0) { const e = turn % 6 ? 1 : -1; ripples.drop(b.x - c * 0.36 * e + s * 0.1, b.z + s * 0.36 * e + c * 0.1, 0.12, 0.004 + 0.012 * a); } }
    for (const l of R.legs) for (const t of l.things) { if (t.kind !== 'sheep' && t.kind !== 'cow' && t.group !== 'mover' && t.group !== 'meet' || Math.abs(t.x - b.x) > 12 || Math.abs(t.z - b.z) > 12) continue; const m = t.stirred; t.stirred = [t.x, t.z]; if (m && Math.hypot(m[0] - t.x, m[1] - t.z) > 0.03 && ripples.depthAt(t.x, t.z) > 0.03) ripples.drop(t.x, t.z, 0.18, 0.016); } }
  if (S.uRain.value > 0.1) { let n = dt * 55 * S.uRain.value; while (Math.random() < n--) { const x = b.x + (Math.random() - 0.4) * 20, z = b.z + (Math.random() - 0.4) * 20; if (ripples.depthAt(x, z) > 0.02) ripples.drop(x, z, 0.11, 0.009); } }
}
// Something fell on the water at (x, z). big: about 0.02 (a drop) .. 1 (a rider). True when there was water.
export function plop(x, z, big = 0.05) { if (!(ripples.depthAt(x, z) > 0.015)) return false; ripples.drop(x, z, 0.10 + 0.35 * big, 0.006 + 0.07 * big, big > 0.3 ? 0.4 : 0); return true; }
// view.js calls this once per picture, just before the world is drawn.
export function before(R, scene, camera, b, dt) {
  if (lv !== 'low') { if (!ripples.R) ripples.warm(R); if (!mirror.m) mirror.warm(R, scene); if (!(beats++ % 90)) mirror.ready_(scene); }        // the first call comes while the game still loads: everything is compiled here, nothing on the road
  const V = view, route = V && V.route; if (!route || lv === 'low') { ripples.on = 0; U_RIPPLE.uRipA.value.w = U_MIRROR.uMirA.value.y = 0; return; }
  // waves: the water within reach of the bike
  const far = Math.max(-4, Math.min(4, 3 + (b.speed || 0) * 0.08)), x = b.x + Math.sin(b.heading) * far, z = b.z + Math.cos(b.heading) * far; let d = nearest(route, b.x, b.z, 13, near); if (d > 12 && route.water && route.legs.some(l => l.sea) && (sea(route, b.x, b.z))) { d = 0; near.level = 0; near.flow[0] = near.flow[1] = 0; } if (wade.in) near.level = wade.level;
  const there = d < 12; if (there) { stones.length = 0; if (route.solidsNear) for (const [p, q] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) for (const o of route.solidsNear(x + p, z + q, _l)) stones.push(o); for (const w of route.waters) if (w.stones) for (const o of w.stones) if (Math.hypot(o.x - x, o.z - z) < 20) stones.push(o); stir(b, dt, route); }
  ripples.update(R, dt, there ? near : null, route, x, z, V.ox, V.oz, stones);
  // mirror: the nearest water you can see
  camera.updateMatrixWorld(); _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const ex = camera.position.x + V.ox, ez = camera.position.z + V.oz, sees = o => { o.updateWorldMatrix(true, false); const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return _f.intersectsSphere(_s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld)); };
  seen.level = null; seen.d = nearest(route, ex, ez, 60, seen, w => { const m = V.ground.waters?.get(w); return m && sees(m); }); if (seen.d > 60) seen.level = null;
  if (V.ground.tiles) for (const t of V.ground.tiles.values()) if (t.sea) { const g = t.sea.geometry; if (!sees(t.sea)) continue; if (!g.boundingBox) g.computeBoundingBox(); const B = g.boundingBox, q = Math.hypot(Math.max(B.min.x + t.sea.position.x - ex, 0, ex - t.sea.position.x - B.max.x), Math.max(B.min.z + t.sea.position.z - ez, 0, ez - t.sea.position.z - B.max.z)); if (q < 60 && q < seen.d) { seen.d = q; seen.level = 0; } }
  if (seen.level === null || seen.d > 30) pool(route, b, lv === 'high' ? 26 : 12);
  mirror.render(R, scene, camera, seen.level, dt);
}
const _l = [], _a = {};
const sea = (R, x, z) => { for (let i = 0; i < 8; i++) if (R.height(x + Math.sin(i * 0.785) * 11, z + Math.cos(i * 0.785) * 11) < 0) return true; return R.height(x, z) < 0; };
// No lake or stream: then the next puddle or sheet of ice on the road.
function pool(R, b, reach) { const L = R.current; let bd = reach; if (L) for (const t of L.things) { if (t.kind !== 'puddle' && t.kind !== 'ice') continue; const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz); if (d < bd && dx * Math.sin(b.heading) + dz * Math.cos(b.heading) > -4) { bd = d; seen.level = L.at(t.s, t.d, _a).y + 0.025; } } }

// Lakes, streams and the sea on the light level: everything that changes slowly (light, sky, haze, tone) is worked out once per corner, already as screen colours; a pixel
// only mixes them: one noise for the waves, one more at the shore. Both from one fixed step of the noise (1.0): choosing the step per pixel costs as much as the rest of the water.
const LOW_IO = /* glsl */`flat varying vec3 cS; flat varying vec3 cD; flat varying vec3 cR; flat varying vec3 cW; varying vec3 cH; varying vec3 cM; varying vec4 cA; varying vec3 vSun;`;
const LOW_V = /* glsl */`
  { float sh = cloudShade(vW); vec3 dir = normalize(vRay), l0 = uSkyL * 0.8, lit = l0 + uSunL * 0.55; const vec3 Y = vec3(0.2126, 0.7152, 0.0722), T = vec3(0.52, 1.08, 1.36), B = vec3(0.86, 1.04, 1.12);
    // the colours are those of full sun, the same at every corner; in the shade of a cloud all of them get darker together (vSun.y)
    cW = finish(mix(vec3(0.90, 0.93, 0.93), vec3(0.78, 0.92, 1.02), vIn.z) * (uSkyL * 0.9 + uSunL * 0.8)); lit = mix(lit, dot(lit, Y) * B, 0.70); l0 = mix(l0, dot(l0, Y) * B, 0.70);
    cS = finish(toLin(uShallow) * lit); cD = finish(toLin(uDeep) * lit); cR = finish(toLin(vec3(0.19, 0.30, 0.27)) * lit); vSun = vec3(sh, mix(min(pow(dot(l0, Y) / max(dot(lit, Y), 1e-3), 0.5), 1.0), 1.0, sh), 0.012 * sin(vW.x * 0.9 + 2.0 * sin(vW.z * 0.7))); vec3 h = hazeAt(dir), m = clearSky(vec3(dir.x, 0.62, dir.z)); cM = finish(mix(m, dot(m, Y) * T, 0.60) * 0.78);
    float hz = hazeAmount(length(vRay)); cA = vec4(finish(h), hz * (0.80 + 0.20 * hz)); cH = mix(cA.rgb, dot(cA.rgb, Y) * sqrt(T), 0.60) * 0.89; }`;
const LOW_F = /* glsl */`
      void main() {
        float d = length(vRay); vec3 v = vRay / d; float t = uTime, known = step(0.5, vC.g), inland = vIn.z, over = mix(9.0, vC.g - 2.0, known), skin = 1.0, thick = 1.0, rimL = 0.0, damp = 0.0, up = max(-v.y, 0.0);
        if (over + vC.r * 2.0 < -0.21) { gl_FragColor = vec4(0.0); return; }      // the water never gets this high
        if (over < 0.11) {                                                  // the living edge, as on the other levels, from one noise
          vec4 sn = textureLod(uNoise3, vec3(vW.xz * 0.55, 0.4), 1.0); float rq = (abs(vC.a) - 0.95) * 1.5; rq = max(1.0 - rq * rq, 0.0); over += vC.r * 2.0 * rq * rq - 0.040 * (sn.g - 0.5) + vSun.z + 0.005 * sin(t * 1.15 + sn.b * 9.0);
          if (over <= 0.0) {
            float band = 0.030 + 0.110 * smoothstep(0.25, 0.75, sn.a), w = smoothstep(-band, -band * 0.35, over + 0.012 * (sn.b - 0.5)); if (w < 0.01) { gl_FragColor = vec4(0.0); return; }
            float g = 1.0 - up; g *= g; g *= g * g; float a = 0.58 * w; gl_FragColor = vec4(mix(vec3(0.10) + cH * 0.55 * g, cA.rgb, cA.a) * a, a); return;
          }
          skin = smoothstep(0.0, 0.014, over); thick = mix(0.45, 1.0, smoothstep(0.0, 0.07, over)); rimL = skin * smoothstep(0.028, 0.010, over) * smoothstep(0.34, 0.54, sn.r) * (1.0 - smoothstep(25.0, 70.0, d)) * 0.55; damp = 0.58 * (1.0 - smoothstep(0.0, 0.05, over));
        }
        vec3 np = vec3(vW.xz * vec2(0.10, 0.15) + t * vec2(0.010, 0.017), t * 0.030); vec4 w1 = textureLod(uNoise3, np, 1.0); vec2 n = (w1.ga - 0.5) * (0.10 + 0.12 * uWind); float lean = dot(n, v.xz) / max(length(v.xz), 0.05), nv = clamp(up - lean, 0.0, 1.0), fl = 1.0 - nv, fr = fl * fl; fr = clamp(min(0.03 + 0.97 * fr * fr * fl, 0.46) * (1.0 + lean * 7.0), 0.02, 0.72);
        float s = mix(clamp(vC.r, 0.0, 1.0), clamp(1.0 - (vC.g - 2.0) * 0.9, 0.35, 1.0), known), real = max(vC.g - 2.0, 0.0), dep = mix((1.0 - s) * 4.2 * (0.9 + 0.35 * w1.r), real * (1.0 + 1.8 * smoothstep(0.24, 0.6, real)), known), murk = 1.0 - exp(-0.55 * dep / max(up, 0.22));
        vec3 trees = cR * vSun.y, white = cW * vSun.y, body = mix(cS, cD, smoothstep(0.10, 1.5, dep)) * vSun.y, mirror = mix(cH, cM, smoothstep(0.0, 0.55, up + 0.20 - lean));
        float rim = 0.55 - 0.55 * smoothstep(0.0, 0.10, real), far = 0.0; if (known < 0.5) { rim = smoothstep(0.66, 0.86, s) * inland; far = smoothstep(0.0, 0.7, dot(vIn.xy, v.xz) / (length(vIn.xy) + 4.0)) * smoothstep(0.02, 0.62, s + (w1.r - 0.5) * 0.5) * inland; }
        mirror = mix(mirror, trees, far * 0.85); body = mix(body, trees, max(rim * 0.75, far * 0.70)); murk = max(murk, rim * 0.8);
        float al = 1.0 - (1.0 - murk) * (1.0 - fr), foam = rimL; vec3 col = body * murk * (1.0 - fr) + mirror * fr;
        vec3 H = uSunDir - v; if (dot(H.xz, H.xz) < 1.6 * H.y * H.y) { H = normalize(H); float nh = max(H.y + dot(n, H.xz), 0.0), road = normalize(vec3(H.x, H.y * 2.6, H.z)).y, cl = inland * smoothstep(34.0, 7.0, d), th = 0.56 + 0.12 * cl; col += white * vSun.x * (pow(min(nh, 1.0), 200.0) * (0.2 + 0.8 * smoothstep(0.42, 0.62, w1.a)) * (1.0 - 0.75 * cl) + pow(road, 40.0) * smoothstep(th, th + 0.16, w1.a) * 0.9 * (1.0 - 0.7 * cl)); }
        if (s > 0.68 && inland < 0.5) { float wave = 0.5 + 0.5 * sin(t * 0.7 + w1.g * 9.0), torn = w1.b * 0.55 + w1.r * 0.55, line = smoothstep(0.82 + 0.05 * wave, 0.88 + 0.05 * wave, s + (torn - 0.5) * 0.12), lace = smoothstep(0.70, 0.84, s) * smoothstep(0.58, 0.66, torn + 0.06 * wave); foam = clamp(line * (0.50 + 0.50 * smoothstep(0.38, 0.55, torn)) + lace * 0.45, 0.0, 1.0); }
        if (uWind > 0.5) foam += (1.0 - s) * smoothstep(0.86, 0.95, w1.b * 1.15) * smoothstep(0.5, 1.4, uWind) * 0.7;
        col *= thick * skin; al *= thick * skin; damp *= 1.0 - al; col += 0.10 * damp; al += damp; col = mix(col, white, foam); al = max(mix(al, 1.0, foam), smoothstep(90.0, 260.0, d)); gl_FragColor = vec4(mix(col, cA.rgb * al, cA.a), al);
      }`;
function water(patch) {
  return new THREE.ShaderMaterial({
    name: patch ? 'puddle' : 'water', transparent: true, depthWrite: !patch, side: patch ? THREE.FrontSide : THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: patch ? -5 : -2.5, polygonOffsetUnits: patch ? -10 : -5, defines: { LEVEL: 2 },
    uniforms: { ...S, ...U_RIPPLE, ...U_MIRROR, uDeep: { value: new THREE.Vector3(0.15, 0.55, 0.65) }, uShallow: { value: new THREE.Vector3(0.5, 0.85, 0.8) } },
    vertexShader: /* glsl */`
      varying vec3 vRay; varying vec3 vW; varying vec4 vC; attribute vec4 color; ${patch ? '' : `varying vec3 vIn;
      #if LEVEL == 0
        uniform vec3 uDeep; uniform vec3 uShallow; ${BASE}${TONE}${SKY}${SHADE}${LOW_IO}
        vec3 finish(vec3 c) { c = toneGrade(c); return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(0.41666)) - 0.055, step(vec3(0.0031308), c)); }      // light draws straight to the screen
      #endif`}
      void main() {
        #ifdef USE_INSTANCING
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec4 w = modelMatrix * vec4(position, 1.0);
        #endif
        vRay = w.xyz - cameraPosition; vW = w.xyz; vC = color; ${patch ? '' : 'vIn = vec3(position.xz, abs(modelMatrix[3].y) < 0.001 ? 0.0 : 1.0);'} gl_Position = projectionMatrix * viewMatrix * w;${patch ? '' : `
        #if LEVEL == 0
${LOW_V}
        #endif`}
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vRay; varying vec3 vW; varying vec4 vC; ${patch ? '' : 'varying vec3 vIn;   // place in the lake from its middle; z: 1 = lake or stream, 0 = sea'}
      uniform float uTime; uniform float uWind; uniform float uRain; uniform vec3 uDeep; uniform vec3 uShallow;
      ${LIB}${SKY}${SHADE}${MIRROR}${patch ? '' : RIPPLE + RELIEF_GLSL}
${patch ? '' : `#if LEVEL == 0
      ${LOW_IO}${LOW_F}
      #else`}
      // Rings where drops fall: one drop per square of the grid, each at its own moment.
      vec2 drops(vec2 p) {
        vec2 c = floor(p), f = fract(p) - 0.5; vec4 h = fract(sin(vec4(dot(c, vec2(12.99, 78.23)), dot(c, vec2(39.35, 11.13)), dot(c, vec2(73.16, 52.24)), dot(c, vec2(27.17, 61.7)))) * 43758.5453);
        float t = fract(uTime * (0.7 + 0.5 * h.x) + h.y); vec2 q = f - (h.zw - 0.5) * 0.5; float r = length(q), w = r - t * 0.45; return q / max(r, 0.02) * sin(w * 46.0) * exp(-w * w * 260.0) * (1.0 - t) * step(h.x, uRain);
      }
      ${patch ? '' : `#if LEVEL > 1
      // The net of light on the bottom.
      float caustic(vec2 p, float t) {
        p = mod(p * 6.2831853, 6.2831853) - 250.0; vec2 i = p; float c = 1.0;
        for (int k = 0; k < 3 + LEVEL / 2; k++) { float a = t * (1.0 - 3.5 / float(k + 1)); i = p + vec2(cos(a - i.x) + sin(a + i.y), sin(a - i.y) + cos(a + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + a) * 200.0), p.y / (cos(i.y + a) * 200.0))); }
        c = 1.17 - pow(c / float(3 + LEVEL / 2), 1.4); c = c * c; c = c * c; return min(c * c, 1.5);
      }
      #endif`}
      void main() {
        #if LEVEL > 1
          const float EDGE = 0.30;
        #elif LEVEL > 0
          const float EDGE = 0.17;
        #else
          const float EDGE = 0.13;
        #endif
        float d = length(vRay); vec3 v = vRay / d; float t = uTime, near = 1.0 - smoothstep(20.0, 160.0, d);
        ${patch ? `
          float rill = step(1.5, vC.r), n0 = texture(uNoise3, vec3(vW.xz * 0.21, 0.3)).g, m = vC.a + (n0 - 0.5) * 0.30; vec2 run = normalize(vC.gb + 1e-4), rq = vec2(dot(vW.xz, run) - t * 0.9, dot(vW.xz, vec2(-run.y, run.x)));
          if (rill > 0.5) m = vC.a - 0.12 + (n0 - 0.5) * 0.8 + (texture(uNoise3, vec3(vW.xz * 0.9, 0.5)).b - 0.5) * 1.3 + (texture(uNoise3, vec3(vW.zx * 3.1, 0.7)).r - 0.5) * 0.7;
          float a = smoothstep(0.36, 0.46, m), damp = rill * smoothstep(0.0, 0.30, m) * smoothstep(0.0, 0.25, vC.a); if (max(a, damp) < 0.01) discard; float ice = smoothstep(0.86, 0.92, vC.b) * (1.0 - rill), rim = 1.0 - smoothstep(0.42, 0.66, m);
          vec4 w1 = texture(uNoise3, vec3(mix(vW.xz * 0.55 + t * 0.012, vec2(rq.x * 0.9, rq.y * 2.6), rill), t * 0.05)); vec2 n = (w1.ga - 0.5) * mix(mix(0.030 + 0.05 * min(uWind, 1.2), 0.012, ice), 0.34, rill);
        ` : `
          float known = step(0.5, vC.g), ro = 0.0, bed = 9.0, over = 9.0, band = 0.1; vec4 rp = vec4(0.0), sn = vec4(0.5), sm = vec4(0.5);
          #if LEVEL > 0
            ro = ripOn(vW); if (ro > 0.0) { rp = ripAt(vW) * ro; bed = mix(9.0, bedAt(vW) + rp.z, step(0.003, ro)); }
          #endif
          // the living edge. over: metres of water above the ground right here: the wheel tracks hold it longer, stones stick out, and it breathes in and out
          over = mix(mix(9.0, vC.g - 2.0, known), bed, ro);
          #if LEVEL < 2
            if (over + known * vC.r * 2.0 < -0.26) { gl_FragColor = vec4(0.0); return; }      // the water never gets this high
          #endif
          if (over < EDGE) {
            sn = texture(uNoise3, vec3(vW.xz * 0.55, 0.4)); float rq = (abs(vC.a) - 0.95) / 0.42; over += known * vC.r * 2.0 * exp(-rq * rq) - 0.045 * (sn.g - 0.5) + 0.004 * sin(t * 1.15 + sn.b * 14.0) + 0.003 * sin(t * 2.1 + sn.r * 17.0);
            #if LEVEL > 1
              over -= 0.110 * (texture(uNoise3, vec3(vW.xz * 0.13, 0.8)).g - 0.5); sm = texture(uNoise3, vec3(vW.xz * 2.7, 0.15)); over -= 0.016 * reliefLong(vW.xz) + 0.006 * reliefShort(vW.xz) + 0.034 * smoothstep(0.50, 0.72, sm.g);
            #elif LEVEL > 0
              sm = texture(uNoise3, vec3(vW.xz * 2.7, 0.15)); over -= 0.110 * (texture(uNoise3, vec3(vW.xz * 0.13, 0.8)).g - 0.5) + 0.034 * smoothstep(0.50, 0.72, sm.g);
            #else
              sm = sn.brga; over -= 0.06 * (sn.a - 0.5);
            #endif
            band = 0.030 + 0.110 * smoothstep(0.25, 0.75, sn.a);
            #if LEVEL < 2
              if (over <= 0.0) {                                          // dry land: only what the water wetted before. Dark, with a dull shine of the sky
                float w = known * smoothstep(-band, -band * 0.35, over + 0.012 * (sm.r - 0.5)); if (w < 0.01) { gl_FragColor = vec4(0.0); return; }
                vec3 c = vec3(0.007) * uSkyL + hazeAt(v) * w * (0.012 + 0.42 * pow(1.0 - max(-v.y, 0.0), 7.0)) * (0.4 + 1.2 * sm.g) * 0.7; float a = 0.58 * w, hz = hazeAmount(d); c = mix(c, hazeAt(vRay) * a, hz); gl_FragColor = vec4(finish(c / a) * a, a); return;
              }
            #endif
          }
          vec2 q = vW.xz - (abs(vW.y - uBedA.w) < 0.35 ? uFlow.xy : vec2(0.0)); vec4 w1 = texture(uNoise3, vec3(q * vec2(0.10, 0.15) + t * vec2(0.010, 0.017), t * 0.030)); vec2 n = (w1.ga - 0.5) * (0.10 + 0.12 * uWind);
          #if LEVEL > 0
            vec4 w2 = texture(uNoise3, vec3(q.yx * vec2(0.27, 0.36) - t * vec2(0.035, 0.022), t * 0.06 + 0.4)); n += (w2.ag - 0.5) * (0.12 + 0.16 * uWind);
          #else
            vec4 w2 = w1;
          #endif
          #if LEVEL > 1
            n += (texture(uNoise3, vec3(q * 1.15 + t * 0.10, t * 0.13)).ga - 0.5) * 0.16 * near;
          #endif
        `}
        ${patch ? '' : `vec2 n0 = n; if (ro > 0.0) n = n * (1.0 - 0.3 * ro) - rp.xy * 1.7;       // the waves that were really worked out`}
        #if LEVEL > 0
          if (uRain > 0.05 && d < 30.0) n += (drops(vW.xz * 2.3) + drops(vW.xz * 3.7 + 7.7)) * 0.55 * (1.0 - smoothstep(${patch ? '14.0, 30.0' : '7.0, 20.0'}, d))${patch ? ' * (1.0 - ice)' : ''};
          float sh = sunShadow(vW);
        #else
          float sh = cloudShade(vW);
        #endif
        vec3 N = normalize(vec3(n.x, v.y > 0.0 ? -1.0 : 1.0, n.y)); float nv = max(-dot(v, N), 0.0), fl = 1.0 - nv, fr = 0.03 + 0.97 * fl * fl * fl * fl * fl;
        vec3 r = reflect(v, N); r.y = abs(r.y) + 0.012; r = normalize(r);
        ${patch ? `
        #if LEVEL > 0
          vec3 mirror = skyAt(r);
          #if LEVEL == 1
            { vec3 r2 = reflect(v, normalize(vec3(n.x * 0.3, N.y, n.y * 0.3 + 0.02))); r2.y = abs(r2.y) + 0.012; mirror = mix(mirror, skyAt(normalize(r2)), 0.5); }
          #elif LEVEL > 1
            { vec3 r2 = reflect(v, normalize(vec3(n.x * 0.35, N.y, n.y * 0.35 + 0.02))), r3 = reflect(v, normalize(vec3(n.x * 1.7, N.y, n.y * 1.7))); r2.y = abs(r2.y) + 0.012; r3.y = abs(r3.y) + 0.012; mirror = mirror * 0.4 + skyAt(normalize(r2)) * 0.3 + skyAt(normalize(r3)) * 0.3; }       // rough water smears what it mirrors
          #endif
        #else
          vec3 mirror = clearSky(r);
        #endif
        // what stands along the road: a dark, uneven line above the horizon, wherever the mirror (mirror.js) does not know better
        #if LEVEL == 0
        if (rill < 0.5)
        #endif
        { float az = atan(r.x, r.z) * 3.0, up = 0.05 + 0.10 * texture(uNoise3, vec3(az * 0.40, 0.2, 0.9)).g + 0.07 * texture(uNoise3, vec3(az * 1.9, 0.6, 0.1)).r; vec3 line = mix(uGndL * vec3(0.20, 0.24, 0.22) + uSkyL * 0.05, hazeAt(r), 0.22); float ln = smoothstep(up + 0.035, up - 0.02, r.y) * 0.85;
          #if LEVEL > 0
            vec4 wm = rill > 0.5 ? vec4(0.0) : mirrorAt(vW, n * 1.2, ice * 1.8); ln *= 1.0 - (1.0 - rill) * uMirA.y * smoothstep(1.6, 0.25, abs(vW.y - uMirA.x)); mirror = mix(mirror, line, ln); mirror = mirror * (1.0 - wm.a) + wm.rgb;
          #else
            mirror = mix(mirror, line, ln);
          #endif
        }
        ` : `
          // waves lean towards you, so far water mirrors the sky higher up, not the bright rim; the backs of the ripples show the water itself
          r = normalize(vec3(r.x, r.y + 0.20, r.z)); vec3 mirror = clearSky(r);
          #if LEVEL > 0
            vec4 wm = mirrorAt(vW, n * 1.4, 0.6 + 1.2 * smoothstep(8.0, 50.0, d) + 1.6 * min(length(rp.xy) * 2.0, 1.0)); if (wm.a < 0.98) { vec4 c = cloudLight(cloudRaw(r), r) * 0.30; mirror = mirror * (1.0 - c.a) + c.rgb; }
          #endif
          mirror = mix(mirror, dot(mirror, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.52, 1.08, 1.36), 0.60) * 0.78;
          fr = clamp(min(fr, 0.46) * (1.0 + dot(mix(n0, n, 0.2), normalize(vRay.xz)) * 7.0) - dot(rp.xy, normalize(vRay.xz)) * 1.6 + 0.05 * ro, 0.02, 0.72);
        `}
        vec3 H = normalize(uSunDir - v), lit = uSkyL * 0.8 + uSunL * sh * 0.55; float nh = max(dot(N, H), 0.0);
        vec3 spec = vec3(0.0); if (nh > 0.86) spec = uSunL * sh * (pow(nh, 260.0) * 9.0 + pow(nh, 40.0) * 0.25);
        ${patch ? `
          vec3 base = toLin(vC.rgb); float crack = 0.0; if (ice > 0.01) crack = smoothstep(0.035, 0.0, abs(texture(uNoise3, vec3(vW.xz * 0.16, 0.7)).r - 0.5)) + 0.5 * smoothstep(0.03, 0.0, abs(texture(uNoise3, vec3(vW.zx * 0.4, 0.2)).g - 0.5));
          base = mix(base, vec3(0.16, 0.20, 0.22), rill); float f2 = mix(clamp(0.14 + 0.98 * pow(1.0 - nv, 2.9), 0.0, 0.90), 0.06 + 0.60 * fr, ice); vec3 body = mix(base * lit * 0.16, base * lit * (0.85 + 0.25 * crack), ice);
          vec3 col = body * (1.0 - f2) + mirror * f2 + spec * mix(1.0, 0.35, ice); float al = a * mix(mix(0.55, 0.28, rill) + 0.45 * f2, 0.90, ice); col = mix(col, body, rim * 0.55 * (1.0 - rill)); if (rill > 0.5) { col = mirror * min(f2 * 0.80, 0.62) / max(al / max(a, 0.01), 0.1) + spec * 1.5 + base * lit * 0.10; } col *= al; al += damp * 0.42 * (1.0 - al);      // a rill: clear and thin, wet ground beside it
        ` : `
          float s = mix(clamp(vC.r, 0.0, 1.0), clamp(1.0 - (vC.g - 2.0) * 0.9, 0.35, 1.0), known), real = max(mix(vC.g - 2.0, bed, ro), 0.0), dep = mix((1.0 - s) * 4.2 * (0.9 + 0.35 * w1.r), real * (1.0 + 1.8 * smoothstep(0.24, 0.6, real)), max(known, ro));      // metres of water
          float path = dep / max(-v.y, 0.22), murk = 1.0 - exp(-path * 0.55);
          lit = mix(lit, dot(lit, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.86, 1.04, 1.12), 0.70);             // a low yellow sun must not turn it to sand
          vec3 body = mix(toLin(uShallow), toLin(uDeep), smoothstep(0.10, 1.5, dep)) * lit;
          // a lake: dark wet rim all round, and the trees behind the far shore as a soft dark band
          float inland = vIn.z, rim = mix(smoothstep(0.66, 0.86, s), 0.55 - 0.55 * smoothstep(0.0, 0.10, real), max(known, ro)) * inland, far = (1.0 - known) * smoothstep(0.0, 0.7, dot(vIn.xy, normalize(vRay.xz)) / (length(vIn.xy) + 4.0)) * smoothstep(0.02, 0.62, s + (w1.r - 0.5) * 0.5) * inland;
          vec3 trees = toLin(vec3(0.19, 0.30, 0.27)) * lit;
          #if LEVEL > 0
            far *= 1.0 - uMirA.y * smoothstep(1.6, 0.25, abs(vW.y - uMirA.x));
          #endif
          mirror = mix(mirror, trees, far * 0.85); body = mix(body, trees, max(rim * 0.75, far * 0.70)); murk = max(murk, rim * 0.8);
          #if LEVEL > 0
            mirror = mirror * (1.0 - wm.a) + wm.rgb * vec3(0.84, 0.96, 0.98); fr = mix(fr, clamp(fr * 1.1 + 0.24, 0.0, 0.80), wm.a);       // the real world in it: a bit clearer than nature does it
          #endif
          float bk = max(dot(v.xz, uSunDir.xz), 0.0); body += toLin(uShallow) * uSunL * sh * bk * bk * bk * max(n.x + n.y + 0.05, 0.0) * 0.5;       // light through the backs of the waves
          // glitter: tiny facets that catch the sun for a moment, a road of light towards it
          float road = normalize(vec3(H.x, H.y * 2.6, H.z)).y; road = road > 0.86 ? pow(road, 40.0) : 0.0;
          #if LEVEL > 0
            float gl = 0.0; if (sh * (road + dot(spec, vec3(0.3))) > 0.004) gl = texture(uNoise3, vec3(mat2(0.87, 0.43, -0.52, 0.77) * q + t * vec2(0.05, 0.08), t * 0.55)).a * texture(uNoise3, vec3(mat2(0.57, -1.16, 1.29, 0.50) * q - t * 0.06, t * 0.4)).b + (w2.b - 0.5) * 0.30 + (w1.b - 0.5) * 0.15;   // turned differently, so no pattern repeats
            if (gl > 0.0) { gl = mix(gl, 0.31, smoothstep(50.0, 160.0, d) * 0.7); float cl = inland * smoothstep(34.0, 7.0, d), th = 0.24 + 0.17 * cl + 0.10 * smoothstep(12.0, 2.5, d); spec *= (0.12 + 0.88 * smoothstep(th, th + 0.16, gl)) * (1.0 - 0.7 * cl); spec += uSunL * sh * road * smoothstep(th, th + 0.14, gl) * 7.0 * (1.0 - 0.75 * smoothstep(0.55, 0.9, uSunDir.y)) * (1.0 - 0.6 * cl); }      // close by, small sparks only: the worked-out waves do the rest
          #else
            if (nh > 0.86 || road > 0.0) { float cl = inland * smoothstep(34.0, 7.0, d), th = 0.56 + 0.12 * cl; spec *= (0.2 + 0.8 * smoothstep(0.42, 0.62, w1.a)) * (1.0 - 0.75 * cl); spec += uSunL * sh * road * smoothstep(th, th + 0.16, w1.a) * 1.6 * (1.0 - 0.7 * cl); }
          #endif
          // foam: a line that breathes up and down the shore, and torn patches behind it
          float foam = 0.0; if (s > 0.68 && inland < 0.5) { float wave = 0.5 + 0.5 * sin(t * 0.7 + w1.g * 9.0), torn = w1.b * 0.55 + w2.r * 0.55, line = smoothstep(0.82 + 0.05 * wave, 0.88 + 0.05 * wave, s + (torn - 0.5) * 0.12), lace = smoothstep(0.70, 0.84, s) * smoothstep(0.58, 0.66, torn + 0.06 * wave); foam = clamp(line * (0.50 + 0.50 * smoothstep(0.38, 0.55, torn)) + lace * 0.45, 0.0, 1.0); }
          if (uWind > 0.5) foam += (1.0 - s) * smoothstep(0.86, 0.95, w2.b * 0.6 + w1.b * 0.55) * smoothstep(0.5, 1.4, uWind) * 0.7;      // white caps in the wind
          #if LEVEL > 0
            if (rp.a > 0.02) { float lac = texture(uNoise3, vec3(q * 1.3 + n * 0.1, t * 0.10)).g * 0.55 + texture(uNoise3, vec3(q.yx * 0.45, 0.6)).b * 0.45; foam = clamp(foam + smoothstep(0.0, 0.34, rp.a * 0.62 + lac - 0.80) * smoothstep(0.02, 0.3, rp.a) * 0.75, 0.0, 1.0); }        // lace, not paint
          #endif
          float al = max(mix(1.0 - (1.0 - murk) * (1.0 - fr), 1.0, foam), smoothstep(90.0, 260.0, d)); vec3 col = mix(body * murk * (1.0 - fr) + mirror * fr + spec, mix(vec3(0.90, 0.93, 0.93), vec3(0.78, 0.92, 1.02), inland) * (uSkyL * 0.9 + uSunL * sh * 0.8), foam);
          #if LEVEL > 0
            if (dep < 1.6 && sh * (1.0 - murk) * (1.0 - fr) > 0.03) {                                              // light that the waves gather on the bottom
              #if LEVEL > 1
                float net = caustic(q * 0.62 + w1.rb * 0.22 + n * 0.10, t * 0.55);
              #else
                vec4 cn = texture(uNoise3, vec3(q * 0.75 + w1.rb * 0.30 + n * 0.10, t * 0.09)); float net = 1.0 - abs(cn.r - cn.g) * 5.0; net = max(net, 0.0); net = net * net * net * 0.5;
              #endif
              col += uSunL * sh * vec3(0.30, 0.40, 0.40) * (1.0 - murk) * (1.0 - fr) * (net * 0.8 + clamp(rp.z * 9.0, -0.12, 0.5) * ro) * smoothstep(0.02, 0.16, dep) * (1.0 - foam);
            }
          #endif
float wetS = 0.0;
          if (over < 0.3) {
            float skin = smoothstep(0.0, 0.010, over), thick = smoothstep(0.0, 0.07, over);
            float rimL = smoothstep(0.0, 0.004, over) * smoothstep(0.018, 0.006, over) * smoothstep(0.36, 0.60, sm.b * 0.6 + sn.r * 0.4) * (1.0 - smoothstep(25.0, 70.0, d));
            col *= mix(0.45, 1.0, thick) * skin; al *= mix(0.45, 1.0, thick) * skin; float fa = rimL * 0.42; col = col * (1.0 - fa) + (uSkyL * 0.8 + uSunL * sh * 0.55) * fa; al = al * (1.0 - fa) + fa;
            // what it wetted before: dark, with a dull shine of the sky
            wetS = known * smoothstep(-band, -band * 0.35, over + 0.012 * (sm.r - 0.5)) * (1.0 - smoothstep(0.0, 0.05, over)); float wa = wetS * 0.58; vec3 wet = (mirror * (0.012 + 0.42 * pow(1.0 - max(-v.y, 0.0), 7.0)) + uSunL * sh * pow(nh, 24.0) * 0.08) * (0.4 + 1.2 * sm.g);
            col += (vec3(lit * 0.012) * wa + wet * wetS) * (1.0 - al); al += wa * (1.0 - al);
          }
        `}
        float hz = hazeAmount(d);${patch ? '' : ' hz *= 0.80 + 0.20 * hz;'} col = mix(col, hazeAt(vRay) * al, hz); gl_FragColor = vec4(finish(col / max(al, 1e-3)) * al, al);
      }${patch ? '' : '\n      #endif'}`,
  });
}
