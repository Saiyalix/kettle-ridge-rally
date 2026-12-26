// The few materials of the whole world, with shared air: everything far away melts into the colour of the sky behind it.
import { WET_SHINE } from './reflect.js';
import * as THREE from 'three';
import { U, HAZE, NOISE, SUNLIGHT, ENV, FINISH, SOFT, setSrgb, share, level, teachThree } from './light.js';
import { SUNSOFT } from './shadows.js';
import { CLOUDS } from './clouds.js';
import { HIGH, SIZE, SLOPE } from './textures.js';
import { RELIEF_GLSL } from '../world/relief.js';
import { SURF, SURF_NAMES } from './surf.js';
import { LAND0, LIT_F, LIT_V, ROAD0, THING } from './simple.js';

export { U, HAZE, NOISE, SUNLIGHT, ENV, FINISH, SOFT, setSrgb, share };

// What stands right in front of the camera, or between the camera and the bike, thins out like a veil, so a porch post never hides the bike.
const SEE = /* glsl */`
uniform vec3 uBike;
bool seeThrough(vec3 r) {
  float d = length(r), k = 1.0 - smoothstep(1.0, 2.3, d), bl = length(uBike);
  if (d < bl) { vec3 n = uBike / max(bl, 0.1); float al = dot(r, n); k = max(k, 0.82 * (1.0 - smoothstep(0.75, 1.15, length(r - n * al) / mix(0.5, 1.0, al / max(bl, 0.1)))) * (1.0 - smoothstep(bl - 1.9, bl - 1.2, al))); }
  if (k <= 0.0) return false;
  ivec2 q = ivec2(gl_FragCoord.xy) & 3; int a = q.x ^ q.y, b = ((a & 1) << 3) | ((q.y & 1) << 2) | (a & 2) | ((q.y & 2) >> 1);
  return k > (float(b) + 0.5) / 16.0;
}`;

// ---- how a surface looks ------------------------------------------------------------------------------
const ALL = new Set(); teachThree(SUNSOFT);
export const LEVELS = { low: 0, mid: 1, high: 2 };
// Other level: every material gets another shader (view.setQuality).
export function setLevel(q) { const l = LEVELS[q] ?? 2; if (l === level.n) return; level.n = l; for (const m of ALL) m.needsUpdate = true; }

// Too fine or too thin for real depth: these keep to relief in the light.
const SHALLOW = new Set(['plain', 'wood', 'plaster', 'paint', 'metal', 'rust', 'cloth', 'skin', 'leather', 'rubber', 'glass']);
const T = SURF_NAMES.map(k => SURF[k]), f3 = x => x.toFixed(3), NS = T.length;
const TABLE = `const vec4 SA[${NS}] = vec4[${NS}](${T.map(t => `vec4(${f3(1 / t.m)}, ${f3(t.bump)}, ${f3(t.rough)}, ${f3(t.metal)})`).join(', ')});
const vec2 SS[${NS}] = vec2[${NS}](${T.map((t, i) => `vec2(${f3(t.soft)}, ${f3(SHALLOW.has(SURF_NAMES[i]) ? 0 : HIGH[SURF_NAMES[i]])})`).join(', ')});`;
export const LAYER = {}; for (const k of SURF_NAMES) LAYER[k] = SURF[k].layer.toFixed(1);

const DECL_V = /* glsl */`
varying vec3 vRay; varying float vTag; uniform float uTime; uniform float uWind;
#ifndef VLIT
uniform float uFar;
#endif
#ifndef OWN_SURF
attribute vec2 aSurf; varying vec3 vMp; varying float vAO; flat varying vec4 vSA; flat varying vec4 vSB;
${TABLE}
#endif
`;

// Reading the relief. bumpBy: tilt a normal by the slope of a height (metres) along two directions of the surface.
const DETAIL = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uDet; uniform float uDetOn;
vec4 det(float layer, vec2 uv, vec2 dx, vec2 dy) { vec4 c = textureGrad(uDet, vec3(uv, layer), dx, dy); return vec4((c.rg - 0.5) * ${(SLOPE * 2).toFixed(2)}, c.b, c.a); }
vec3 bumpBy(vec3 n, vec3 px, vec3 py, float hx, float hy) { vec3 r1 = cross(py, n), r2 = cross(n, px); float k = dot(px, r1); return normalize(abs(k) * n - sign(k) * (hx * r1 + hy * r2)); }
`;

// Real depth (parallax occlusion): where the eye's ray meets the surface we walk on down into the relief until it hits something, so stones hide each other, and from there
// back up towards the sun: is there one in the light? Heights are shares of the depth: 1 = top, 0 = bottom, ZERO = where the surface itself lies.
//   uPom: steps seen from above, steps at a flat angle, where it has faded out (m), steps towards the sun. View.setDepth turns it down; level low doesn't have it.
//   dig(layer, uv, go, sun, dx, dy, fade): go / sun = how far uv moves over the whole depth, along the view / towards the sun; dx, dy = of uv. Returns the height that was hit; sets sSelf (light that gets there).
const DEPTHS = { low: [0, 0, 0, 0], mid: [6, 10, 14, 2], high: [9, 24, 30, 6] };
export const deepOf = (q, k = 1) => { const d = DEPTHS[q] || DEPTHS.high; return k < 0.02 ? new THREE.Vector4(0, 0, 0, 0) : new THREE.Vector4(d[0] * (0.6 + 0.4 * k), d[1] * (0.45 + 0.55 * k), d[2] * (0.25 + 0.75 * k), Math.round(d[3] * k - 0.01)); };
const DEEP = /* glsl */`
uniform vec4 uPom; const float ZERO = 0.72;
float hgt(float layer, vec2 uv, float lod) { return textureLod(uDet, vec3(uv, layer), lod).b; }
// The view and the sun as they run over a surface with normal n: metres sideways for every metre of depth. Held back at a flat angle: there it would only smear.
void slants(vec3 n, out vec3 go, out vec3 sun) {
  vec3 v = normalize(vRay); float c = max(-dot(v, n), 0.03); go = v / c + n; go /= 1.0 + 0.10 * length(go); c = dot(uSunDir, n); sun = uSunDir / max(c, 0.05) - n; sun *= min(1.0, 2.6 / max(length(sun), 1e-3)) * step(0.02, c);
}
float dig(float layer, vec2 uv, vec2 go, vec2 sun, vec2 dx, vec2 dy, float fade) {
  float lod = max(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * ${(SIZE * SIZE).toFixed(1)}) - 0.7, 0.0), far = length(go) * ${SIZE}.0 * exp2(-lod), di = fract(dot(floor(gl_FragCoord.xy), vec2(0.75487766, 0.56984029)));      // starts every pixel's march a little differently, spread evenly over the picture
  #if LEVEL < 2
    di = 0.38 + 0.24 * di;      // nothing smooths the grain out here, so less of it
  #endif
  float n = ceil(clamp(far * 0.7, 3.0, mix(uPom.x, uPom.y, clamp(far * 0.035, 0.0, 1.0)) * (0.5 + 0.5 * fade))), st = 1.0 / n, h = 1.0 - st * (0.35 + 0.65 * di), ph = 1.0, pt = 1.0 - st, t = 0.0;
  for (int i = 0; i < 40; i++) { t = hgt(layer, uv + go * (ZERO - h), lod); if (t >= h || h <= 0.0) break; ph = h; pt = t; h -= st; }
  float a = max(ph - pt, 1e-4), b = max(t - h, 0.0), hit = mix(ph, h, a / (a + b));
  #if LEVEL > 1
    { float t2 = hgt(layer, uv + go * (ZERO - hit), lod); if (t2 < hit) hit = mix(hit, h, (hit - t2) / (hit - t2 + b + 1e-4)); else hit = mix(ph, hit, a / (a + t2 - hit + 1e-4)); }      // once more, between the last two
  #endif
  hit = clamp(hit, 0.0, 1.0);
  float dry = 1.0 - smoothstep(0.4, 0.8, uWet);      // under rain clouds stones throw no shadow of their own
  if (uPom.w > 0.5 && dry > 0.01 && dot(sun, sun) > 1e-8) {
    vec2 q = uv + go * (ZERO - hit); float o = 0.0; for (float i = 0.0; i < uPom.w; i += 1.0) { float f = (i + 0.35 + 0.65 * di) / uPom.w, up = f * f * (1.0 - hit) * 0.9 + 0.03; o = max(o, (hgt(layer, q + sun * up, lod) - hit - up) * (1.0 - 0.6 * f)); } sSelf = 1.0 - 0.88 * dry * fade * smoothstep(0.01, 0.13, o);
  }
  return hit;
}`;

// What fColor may change: diffuseColor.rgb, N (world), sRough, sMetal, sSoft, sAO, sHgt (height of the relief 0..1).
// Light: the sun with soft shadows, light that shines through thin things, sky and ground, mirrored sky, headlamp and lamps.
const LIGHT = /* glsl */`
#ifndef CLOUD_AT
#define CLOUD_AT(w) cloudShade(w)
#endif
#ifdef VLIT
float sunSoft(vec3 w, vec3 n, out float thick) { thick = 0.0; return cloudShade(w); }
#endif
float ggx(vec3 n, vec3 v, vec3 l, float r) {
  vec3 h = normalize(v + l); float a = r * r, a2 = a * a, nh = max(dot(n, h), 0.0), nv = max(dot(n, v), 0.02), nl = max(dot(n, l), 0.0), d = nh * nh * (a2 - 1.0) + 1.0, k = a * 0.5;
  return a2 / (d * d) * 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));       // without pi: our sun is already divided by it
}
vec2 envAB(float r, float nv) { vec4 q = r * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; return vec2(-1.04, 1.04) * a + q.zw; }
#if defined(OWN_SURF) && !defined(VLIT)
uniform vec4 uFoot; uniform vec2 uFootY;
float footShade(vec3 w) {                                                 // where the wheels stand and under the belly of the bike the sky is hidden
  if (uFootY.y < 0.01) return 1.0; vec2 p = w.xz - uFoot.xy, q = vec2(dot(p, vec2(uFoot.w, -uFoot.z)), dot(p, uFoot.zw)); if (dot(p, p) > 6.0 || abs(w.y - uFootY.x) > 1.5) return 1.0;
  float a = q.x * q.x, b = max(abs(q.y) - 0.62, 0.0), c = abs(q.y) - 0.74; return 1.0 - uFootY.y * (0.52 * exp(-a * 7.0 - b * b * 9.0) + 0.74 * exp(-a * 42.0 - c * c * 15.0));
}
#endif
vec3 lightUp(vec3 alb, vec3 emi, out float ambShare) {
  vec3 V = -normalize(vRay), W = vRay + cameraPosition, L = uSunDir; float nl = dot(N, L), thick, sh = 0.0, gl = dot(gN, L);
  if (gl > -0.12 || sSoft > 0.01) sh = sunSoft(W, gN * (gl < 0.0 ? 0.0 : 1.0), thick); else thick = 1.0;
  sh *= sSelf;
  #if LEVEL > 1
    sh = quadMean(sh);
  #endif
  float sun = sh * max(nl, 0.0), w = sSoft * 0.55; if (sSoft > 0.01) sun = sh * max((nl + w) / (1.0 + w), 0.0) / (1.0 + w * 0.6);
  sun *= mix(1.0, sAO, 0.35);
  #if defined(OWN_SURF) && !defined(VLIT)
    { float f = footShade(W); sAO *= f; sun *= mix(1.0, f, 0.75); }
  #endif
  float ndv = max(dot(N, V), 0.0); vec3 dif = alb * (1.0 - sMetal), dir = dif * uSunCol * sun;
  if (sSoft > 0.01) {                                                     // light from behind through leaves, grass, wool, snow, ears
    float to = max(dot(-V, L), 0.0), t = to * to; t = 0.16 * max(0.25 - nl, 0.0) + t * t * (0.55 + 0.65 * (1.0 - ndv));
    #if LEVEL > 1
      float through = mix(sh, 1.0, 0.75) * exp(-thick * 0.55);
    #else
      float through = mix(0.35, 1.0, sh) * sAO;
    #endif
    vec3 tint = alb / max(max(alb.r, max(alb.g, alb.b)), 0.04); dir += uSunCol * (alb * 0.45 + tint * tint * 0.30) * uThrough * (t * through * sSoft * 2.8 * CLOUD_AT(W));
  }
  float ao = sAO; vec3 aoc = mix(vec3(ao), vec3(1.0), alb * ao * 0.35), amb = dif * softIn(N) * aoc;
#ifndef VLIT
  dir += mix(dif, vec3(dot(dif, vec3(0.3, 0.55, 0.15))), 0.4) * lampsIn(W, N, 0.2 + sSoft) * mix(1.0, ao, 0.5);      // by lamplight colours are paler: khaki ground stays warm instead of turning yellow-green
#endif
  #if LEVEL > 0
    vec3 F0 = mix(vec3(0.04), alb, sMetal); float shiny = 1.0 - smoothstep(0.72, 0.9, sRough) * (1.0 - sMetal);
    if (shiny > 0.01) {
      vec3 R = reflect(-V, N); R = normalize(mix(R, N, sRough * sRough * 0.5)); vec2 ab = envAB(sRough, ndv);
      amb += skyIn(R, sRough) * (F0 * ab.x + ab.y) * shiny * clamp(ao * ao + (1.0 - sRough) * 0.35, 0.0, 1.0);
      if (nl > 0.0) { float fr = pow(1.0 - max(dot(normalize(V + L), V), 0.0), 5.0); dir += min(ggx(N, V, L, max(sRough, 0.09)), 24.0) * (F0 + (1.0 - F0) * fr) * uSunCol * sh * nl * shiny; }
    }
  #else
    if (sRough < 0.6) amb += uSkyMid * (0.05 + 0.5 * pow(1.0 - ndv, 4.0)) * (1.0 - sRough);
  #endif
  vec3 all = dir + amb + emi; const vec3 Y = vec3(0.3, 0.55, 0.15); ambShare = clamp(dot(amb, Y) / max(dot(all, Y), 1e-4), 0.0, 1.0); return all;
}`;

const FOOT = LIGHT.slice(LIGHT.indexOf('uniform vec4 uFoot;'), LIGHT.indexOf('#endif\nvec3 lightUp'));
const simpleFragment = (head, simple, own, see) => head + /* glsl */`
#include <common>
#include <color_pars_fragment>
varying vec3 vNormal; varying vec3 vRay; varying float vTag; uniform float uTime; uniform float uNight; uniform vec3 uSkyMid; uniform float uWet; uniform vec3 uSunDir; uniform vec3 uSunCol; precision highp sampler2DArray; uniform sampler2DArray uDet; uniform float uDetOn;
${own ? '' : 'varying vec3 vMp; flat varying vec4 vSA; flat varying vec4 vSB;'}
${HAZE}${NOISE}${ENV}${own ? FOOT : ''}${LIT_F}${see ? SEE : ''}${simple.fPars}
void main() {${simple.frag}
}`;

// A material with our light, our air, tags (see geo.js), surfaces (surf.js) and optional extra code.
//   own: it finds its own surface in fColor (ground, road) instead of reading aSurf.
export function lit(name, { sway = 0, vPars = '', vColor = '', vMove = '', vEnd = '', fPars = '', fColor = '', fEnd = '', fNormal = '', see = false, own = false, emissive = '', params = {} } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, ...params });
  if (params.transparent) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.name = name;
  m.onBeforeCompile = (s, R) => {
    const simple = level.n > 0 ? null : name === 'ground' ? LAND0(LAYER) : name === 'road' ? ROAD0(LAYER) : own ? null : { pars: THING.pars, vFun: '', vert: THING.vert(name === 'grass' || name === 'cover' ? '9.0, 20.0' : '35.0, 80.0'), fPars: THING.pars, frag: THING.frag(see) }, toned = simple && !R.getRenderTarget();
    share(s); const head = `#define LEVEL ${level.n}\n${own ? '#define OWN_SURF\n' : ''}${toned ? '#define TONED\n' : ''}`, cv = level.n === 1;      // balanced: the shadows of the clouds are big and soft, so once per corner is enough
    s.vertexShader = head + (simple ? '#define VLIT\n' : '') + s.vertexShader
      .replace('void main() {', () => (simple ? `uniform float uWet; uniform float uNight; uniform vec3 uSkyMid; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uThrough; uniform float uDetOn;
vec3 N, gN; float sRough = 0.85, sMetal = 0.0, sSoft = 0.0, sAO = 1.0, sSelf = 1.0;\n${HAZE}${NOISE}${SUNLIGHT}${ENV}${LIGHT}${LIT_V(params.side === THREE.DoubleSide)}${simple.vFun}` : '') + 'void main() {')
      .replace('#include <common>', '#include <common>\n' + DECL_V + (simple && own ? simple.pars : vPars + (simple ? simple.pars : '')) + (cv ? CLOUDS + '\nvarying float vCloud;\n' : ''))
      .replace('#include <color_vertex>', /* glsl */`
        vColor = vec4(color.rgb, 1.0); vTag = color.a;
        #ifdef USE_INSTANCING_COLOR
          if ((vTag > 0.5 && vTag < 1.5) || vTag > 4.5) vColor.rgb *= instanceColor.rgb;
        #endif
        #ifndef OWN_SURF
          { int l = int(aSurf.x + 0.01); vSA = SA[l]; vSB = vec4(float(l), SS[l].x, floor((aSurf.x - float(l)) * 4.0 + 0.5), SS[l].y); vAO = aSurf.y < 0.001 ? 1.0 : aSurf.y; vMp = position; if (vTag < -0.5 && vTag > -1.5) vSA = vec4(1.0, 0.02, 0.12, 0.0); }
        #endif
        ${vColor}`)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed = vec3(position);
        ${sway ? `
        #ifdef USE_INSTANCING
          vec2 swp = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
        #else
          vec2 swp = vec2(0.0);
        #endif
        if (vTag > 0.5) { float sw = sin(uTime * 1.7 + swp.x * 0.11 + swp.y * 0.07 + position.y * 0.35) + 0.45 * sin(uTime * 4.1 + swp.y * 0.7 + position.x);
          transformed.xz += vec2(0.8, 0.6) * sw * uWind * ${sway.toFixed(4)} * position.y; }` : ''}
        ${name === 'ground' || name === 'road' ? `
        // The last stretch of land sinks to the horizon, or a far ridge would stand as a pale block of haze in front of the hills and the sky.
        { vec3 fw = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition; transformed.y -= max(fw.y, 0.0) * smoothstep(uFar * 0.68, uFar * 0.92, length(fw.xz)); }` : ''}
        ${vMove}`)
      .replace('#include <fog_vertex>', `${see ? `
        { vec4 fo = vec4(0.0, 0.0, 0.0, 1.0);        // what stands on that last stretch of land sinks with it, measured at its foot
          #ifdef USE_INSTANCING
            fo = instanceMatrix * fo;
          #endif
          vec3 fw = (modelMatrix * fo).xyz - cameraPosition; float dn = max(fw.y, 0.0) * smoothstep(uFar * 0.68, uFar * 0.92, length(fw.xz)); if (dn > 0.0) { mvPosition.xyz -= (viewMatrix * vec4(0.0, dn, 0.0, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition; } }
        ` : ''}vRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n${cv ? 'vCloud = cloudShade(vRay + cameraPosition);' : ''}${simple ? simple.vert : vEnd}`);
    if (simple) { s.fragmentShader = simpleFragment(head, simple, own, see); return; }
    s.fragmentShader = head + (cv ? 'varying float vCloud;\n#define CLOUD_AT(w) vCloud\n' : '') + /* glsl */`
      uniform vec3 diffuse; uniform vec3 emissive; uniform float opacity;
      #include <common>
      #include <color_pars_fragment>
      varying vec3 vViewPosition;
      #include <normal_pars_fragment>
      varying vec3 vRay; varying float vTag; uniform float uTime; uniform float uNight; uniform vec3 uSkyMid; uniform float uWet; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uThrough;
      #ifndef OWN_SURF
        varying vec3 vMp; varying float vAO; flat varying vec4 vSA; flat varying vec4 vSB;
      #endif
      vec3 N, gN; float sRough = 0.85, sMetal = 0.0, sSoft = 0.0, sAO = 1.0, sHgt = 0.5, sSelf = 1.0;
      ${HAZE}${NOISE}${SUNLIGHT}${SUNSOFT}${ENV}${DETAIL}${DEEP}${see ? SEE : ''}${fPars}${LIGHT}
      void main() {
        vec4 diffuseColor = vec4(diffuse * vColor.rgb, opacity); vec3 totalEmissiveRadiance = emissive;
        ${see ? `if (seeThrough(vRay)) discard;
        // What stands up above the horizon would end as a pale block of haze in front of blue sky and far hills: it dissolves before that.
        { float d = length(vRay), k = smoothstep(uFar * 0.64, uFar * 0.90, d) * smoothstep(0.012, 0.04, vRay.y / d); if (k > 0.0 && k > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard; }` : ''}
        #include <normal_fragment_begin>
        ${fNormal}
        N = normalize((vec4(normal, 0.0) * viewMatrix).xyz); gN = N; vec3 rdx = dFdx(vRay), rdy = dFdy(vRay);
        #ifndef OWN_SURF
          sRough = vSA.z; sMetal = vSA.w; sSoft = vSB.y; sAO = vAO;
          { float dd = length(vRay), k = uDetOn * (1.0 - smoothstep(${name === 'grass' ? '9.0, 20.0' : '45.0, 110.0'}, dd));
            if (k > 0.01) {
              vec3 dx = dFdx(vMp), dy = dFdy(vMp), g = cross(dx, dy), a = abs(g), U_, V_; float gr = vSB.z;      // from which side we look at it, and which way the grain runs
              if (a.y > a.x && a.y > a.z) { if (gr > 1.5 || (gr < 0.5 && a.z >= a.x)) { U_ = vec3(1.0, 0.0, 0.0); V_ = vec3(0.0, 0.0, 1.0); } else { U_ = vec3(0.0, 0.0, 1.0); V_ = vec3(1.0, 0.0, 0.0); } }
              else if (a.x > a.z * 1.07) { if (gr > 1.5) { U_ = vec3(0.0, 1.0, 0.0); V_ = vec3(0.0, 0.0, 1.0); } else { U_ = vec3(0.0, 0.0, 1.0); V_ = vec3(0.0, 1.0, 0.0); } }
              else { if (gr > 0.5 && gr < 1.5) { U_ = vec3(0.0, 1.0, 0.0); V_ = vec3(1.0, 0.0, 0.0); } else { U_ = vec3(1.0, 0.0, 0.0); V_ = vec3(0.0, 1.0, 0.0); } }
              vec2 uv = vec2(dot(vMp, U_), dot(vMp, V_)) * vSA.x, ux = vec2(dot(dx, U_), dot(dx, V_)), uy = vec2(dot(dy, U_), dot(dy, V_));
${name === 'solid' || name === 'plant' ? `
              float dp = vSB.w * (1.0 - smoothstep(uPom.z * 0.55, uPom.z, dd)); if (dp > 0.002) {                              // only from the side we look at most
                vec3 fn = normalize(cross(rdx, rdy)), go, sun; if (dot(fn, vRay) > 0.0) fn = -fn; slants(fn, go, sun); vec3 r1 = cross(rdy, fn), r2 = cross(fn, rdx); float q = dp * vSA.x / dot(rdx, r1);
                vec2 g2 = (dot(go, r1) * ux + dot(go, r2) * uy) * q, s2 = (dot(sun, r1) * ux + dot(sun, r2) * uy) * q; float hit = dig(vSB.x, uv, g2, s2, ux * vSA.x, uy * vSA.x, dp / vSB.w); uv += g2 * (ZERO - hit); sAO *= 1.0 - 0.55 * smoothstep(0.55, 0.05, hit) * dp / vSB.w; }
` : ''}              vec4 t = det(vSB.x, uv, ux * vSA.x, uy * vSA.x); float amt = k * min(vSA.y * 1.2, 1.0);${name === 'grass' || name === 'cover' ? ` if (abs(vSB.x - ${LAYER.straw}) < 0.5) { t.xy = vec2(0.0); amt *= 0.45; }      // dry blades are a finger wide: straw relief would paint black specks on them` : ''}
              if (vSB.x > ${LAYER.sand - 0.5}) {      // loose ground on a wide flat yard: a second, turned copy in patches, so no grid shows, and calmer further off
                const mat2 TU = mat2(0.8, 0.6, -0.6, 0.8); vec4 o = det(vSB.x, TU * uv * 0.73 + 0.37, TU * ux * vSA.x * 0.73, TU * uy * vSA.x * 0.73); o.xy = o.xy * TU;
                t = mix(t, o, smoothstep(0.38, 0.62, vnoise(vMp.xz * 0.55 + 90.0, 512.0) + (o.z - t.z) * 0.25)); amt *= mix(1.0, 0.45, smoothstep(6.0, 20.0, dd)); k *= mix(1.0, 0.35, smoothstep(5.0, 16.0, dd)); diffuseColor.rgb *= 0.94 + 0.12 * vnoise(vMp.xz * 0.21 + 70.0, 512.0); } sHgt = t.z;
              diffuseColor.rgb *= 1.0 + ((t.w - 0.45) * 0.42 + (t.z - 0.55) * 0.45) * amt;
              #if LEVEL > 0
                vec2 sl = t.xy * vSA.y * k * 0.85; N = bumpBy(N, rdx, rdy, dot(sl, ux) * length(rdx) / max(length(dx), 1e-6), dot(sl, uy) * length(rdy) / max(length(dy), 1e-6)); sAO *= 1.0 - amt * 0.30 * smoothstep(0.45, 0.05, t.z); sRough = clamp(sRough + (0.5 - t.w) * 0.16 * amt, 0.05, 1.0);
              #endif
            } }
        #endif
        ${fColor}
        if (vTag < -0.5) { totalEmissiveRadiance += vTag < -1.5 ? diffuseColor.rgb * mix(0.7, 2.6, uNight) : vec3(1.0, 0.52, 0.16) * uNight * 1.9; if (vTag > -1.5) diffuseColor.rgb *= 1.0 - uNight * 0.7; }
        ${emissive}
        float amb; gl_FragColor = vec4(lightUp(diffuseColor.rgb, totalEmissiveRadiance, amb), diffuseColor.a);
        ${fEnd}
        { float h = hazeFor(vRay); gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeAt(vRay), h); ${params.transparent ? '' : 'gl_FragColor.a = amb * (1.0 - h);\n#ifdef TONE_MAPPING\ngl_FragColor.a = 1.0;\n#endif\n'} }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
  };
  m.customProgramCacheKey = () => 'alf-' + name + level.n; ALL.add(m); m.addEventListener('dispose', () => ALL.delete(m));
  return m;
}

// The land: grass, rock, sand and snow, blended by height so tufts and stones stand up through each other. Also used beside the road.
const LAND = /* glsl */`
varying vec2 vG; varying vec4 vMat; uniform float uFast; uniform vec4 uGo; uniform vec2 uDir;
${RELIEF_GLSL}
const mat2 TURN = mat2(-3.0, -4.0, 4.0, -3.0); vec3 bN, goW, sunW; float deepK = 0.0;      // bN: the normal with the big shape in it. goW, sunW: see slants(). deepK: how much real depth here
// The big shape of the ground, the same one the wheels feel (world/relief.js): ruts, washboard, bumps. r: its four numbers, road = (along, across), ax / al = which way across and along run in the world. Returns the height.
float shape(vec4 r, vec2 p, vec2 road, vec2 ax, vec2 al, float gd) {
  bN = gN; float dz = LEVEL > 1 ? uPom.z : uPom.z * (1.0 - 0.35 * uWet); deepK = uDetOn * (1.0 - smoothstep(dz * 0.55, dz, gd)); slants(gN, goW, sunW); float k = 1.0 - smoothstep(LEVEL > 1 ? 32.0 : 16.0, LEVEL > 1 ? 70.0 : 36.0, gd); if (k <= 0.0) return 0.0;
  float e = 0.03 + gd * 0.004, h = reliefAt(r, p, road); vec2 g = (ax * (reliefAt(r, p + ax * e, road + vec2(0.0, e)) - h) + al * (reliefAt(r, p + al * e, road + vec2(e, 0.0)) - h)) * (2.2 * k / e); bN = normalize(gN - vec3(g.x, 0.0, g.y)); return h * k;
}
// one layer, read twice (the second time turned and larger) so no pattern shows. n, k: how often it fits into 1024 m, where the drawing space jumps. g = slope in the world.
void ply(float layer, float n, float k, vec3 p, vec3 dx, vec3 dy, float mixer, out vec3 g, out vec2 ht) {
  #if LEVEL > 1
    g = vec3(0.0); ht = vec2(0.0); if (mixer < 0.99) { vec2 u = p.xz * n; vec4 t = det(layer, u, dx.xz * n, dy.xz * n); g = vec3(t.x, 0.0, t.y); ht = t.zw; }
    if (mixer > 0.01) { mat2 R = TURN * k; vec4 q = det(layer, R * p.xz, R * dx.xz, R * dy.xz); vec2 b = vec2(-3.0 * q.x - 4.0 * q.y, 4.0 * q.x - 3.0 * q.y) * 0.2; g = mix(g, vec3(b.x, 0.0, b.y), mixer); ht = mix(ht, q.zw, mixer); }
  #else
    vec2 u = p.xz * n; vec4 t = det(layer, u, dx.xz * n, dy.xz * n); g = vec3(t.x, 0.0, t.y); ht = t.zw;
  #endif
}
#define N_GRASS ${(850 / 1024).toFixed(9)}
#define K_GRASS ${(105 / 1024).toFixed(9)}
#define N_SAND ${(427 / 1024).toFixed(9)}
#define K_SAND ${(22 / 1024).toFixed(9)}
#define K_SNOW ${(26 / 1024).toFixed(9)}
#define N_ROCK ${(394 / 1024).toFixed(9)}
#define K_ROCK ${(20 / 1024).toFixed(9)}
#define K_GRAVEL ${(187 / 1024).toFixed(9)}
// Real depth in the kind of ground there is most of here. Moves P to the spot you really see.
float digLand(vec3 w, float gr, float verge, float mixer, inout vec3 P, vec3 dx, vec3 dy) {
  float b = gr, la = ${LAYER.grass}, n = N_GRASS, k = K_GRASS, D = ${HIGH.grass.toFixed(3)}; if (verge > b) { b = verge; la = ${LAYER.gravel}; n = 1.125; k = K_GRAVEL; D = ${HIGH.gravel.toFixed(3)}; }
  if (w.y > b) { b = w.y; la = ${LAYER.sand}; n = N_SAND; k = K_SAND; D = ${HIGH.sand.toFixed(3)}; } if (w.z > b) { b = w.z; la = ${LAYER.snow}; n = 0.5; k = K_SNOW; D = ${HIGH.snow.toFixed(3)}; } if (w.x * 1.15 > b) { b = w.x; la = ${LAYER.rock}; n = N_ROCK; k = K_ROCK; D = ${HIGH.rock.toFixed(3)}; }
  float f = deepK * smoothstep(0.40, 0.62, b); if (f < 0.03) return 0.6; vec3 A = abs(gN), g = goW * D * f, s = sunW * D * f; float hit;
  if (la > ${LAYER.rock} - 0.5 && la < ${LAYER.rock} + 0.5 && A.y <= 0.62) { if (A.x > A.z) hit = dig(la, P.zy * n, g.zy * n, s.zy * n, dx.zy * n, dy.zy * n, f); else hit = dig(la, P.xy * n, g.xy * n, s.xy * n, dx.xy * n, dy.xy * n, f); }
  else { mat2 R = mat2(n);
    #if LEVEL > 1
      if (mixer > 0.5) R = TURN * k;
    #endif
    hit = dig(la, R * P.xz, R * g.xz, R * s.xz, R * dx.xz, R * dy.xz, f); }
  P += g * (ZERO - hit); return mix(0.6, hit, f);
}
void land(inout vec3 col, vec3 w, vec3 dx, vec3 dy, float verge, float big) {
  float gd = length(vRay), k = uDetOn * (1.0 - smoothstep(55.0, 120.0, gd)); float gr = max(1.0 - w.x - w.y - w.z, 0.0);
  float n1 = vnoise(vG / 4.0, 256.0), n2 = vnoise(vG / 16.0 + 3.0, 64.0);
  col *= 1.0 + (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.14; col *= mix(vec3(1.0), mix(vec3(0.84, 0.97, 0.86), vec3(1.08, 1.0, 0.86), smoothstep(0.25, 0.75, vnoise(vG / 32.0 + 17.0, 32.0) * 0.6 + n1 * 0.4)), gr * 0.8);      // lush here, dry there
  sRough = 0.93; sSoft = 0.0; float hh = 0.5; vec3 g = vec3(0.0), G; vec2 t;
  if (k > 0.004) {
    vec3 P = vec3(vG.x, vRay.y + cameraPosition.y, vG.y); float mixer = smoothstep(0.46, 0.54, vnoise(vG / 4.0 + 9.0, 256.0) * 0.6 + vnoise(vG + 31.0, 1024.0) * 0.4), best = -1.0, ao = 1.0, lum = 1.0, hit = 0.6;
    #if LEVEL > 0
      if (deepK > 0.01) { P -= goW * big; hit = digLand(w, gr, verge, mixer, P, dx, dy); }
    #endif
    if (gr > 0.02) { ply(${LAYER.grass}, N_GRASS, K_GRASS, P, dx, dy, mixer, G, t); best = gr + t.x * 0.35; float gk = 1.0 - smoothstep(14.0, 46.0, gd); g = G * 0.62 * gk; hh = t.x; lum = mix(1.0, 0.74 + 0.54 * t.y, 0.25 + 0.75 * gk); ao = mix(1.0, 0.72 + 0.28 * smoothstep(0.05, 0.5, t.x), gk); }
    if (verge > 0.02) { ply(${LAYER.gravel}, 1.125, K_GRAVEL, P, dx, dy, mixer, G, t); float b = verge * 1.1 + (t.x - 0.5) * 0.9, m = smoothstep(-0.12, 0.12, b - best * 0.75); g = mix(g, G * 0.8, m); lum = mix(lum, 0.72 + 0.56 * t.y, m); ao = mix(ao, 0.62 + 0.38 * smoothstep(0.05, 0.35, t.x), m); hh = mix(hh, t.x, m); best = mix(best, b, m); }
    if (w.y > 0.02) { ply(${LAYER.sand}, N_SAND, K_SAND, P, dx, dy, mixer, G, t); float b = w.y + t.x * 0.35, m = smoothstep(-0.08, 0.08, b - best); g = mix(g, G, m); lum = mix(lum, 0.76 + 0.48 * t.y, m); ao = mix(ao, 0.85 + 0.15 * smoothstep(0.1, 0.5, t.x), m); hh = mix(hh, t.x, m); best = max(best, b); }
    if (w.z > 0.02) { ply(${LAYER.snow}, 0.5, K_SNOW, P, dx, dy, mixer, G, t); float b = w.z + t.x * 0.35, m = smoothstep(-0.10, 0.10, b - best); g = mix(g, G * 0.9, m); lum = mix(lum, 0.92 + 0.15 * t.x, m); ao = mix(ao, 0.88 + 0.12 * smoothstep(0.1, 0.5, t.x), m); hh = mix(hh, t.x, m); sRough = mix(sRough, 0.68, m); best = max(best, b); }
    if (w.x > 0.02) {
      vec3 a = abs(gN);
      if (a.y > 0.62) ply(${LAYER.rock}, N_ROCK, K_ROCK, P, dx, dy, mixer, G, t); else if (a.x > a.z) { vec4 q = det(${LAYER.rock}, P.zy * N_ROCK, dx.zy * N_ROCK, dy.zy * N_ROCK); G = vec3(0.0, q.y, q.x); t = q.zw; } else { vec4 q = det(${LAYER.rock}, P.xy * N_ROCK, dx.xy * N_ROCK, dy.xy * N_ROCK); G = vec3(q.x, q.y, 0.0); t = q.zw; }
      float b = w.x * 1.15 + (t.x - 0.4) * 0.5, m = smoothstep(-0.10, 0.10, b - best); g = mix(g, G, m); lum = mix(lum, 0.66 + 0.68 * t.y, m); ao = mix(ao, 0.62 + 0.38 * smoothstep(0.1, 0.5, t.x), m); hh = mix(hh, t.x, m); }
    float amp = k * (1.0 - 0.45 * uFast * (1.0 - smoothstep(8.0, 30.0, gd))); col *= mix(1.0, lum, amp); sAO = mix(1.0, ao, amp) * (1.0 - 0.5 * smoothstep(0.5, 0.0, hit));
    #if LEVEL > 0
      N = bumpBy(bN, dx, dy, dot(g, dx) * amp, dot(g, dy) * amp);
    #endif
  }
  sSoft = gr * 0.30 + w.z * 0.30; col = mix(col, col * vec3(0.93, 0.97, 1.05), w.z * 0.5 * (1.0 - hh)); sHgt = hh;
  if (uWet > 0.01) { col *= 1.0 - uWet * 0.22 * (1.0 - w.z); sRough = mix(sRough, 0.62, uWet * 0.7); }
  // fast: the ground close by runs into long strokes
  if (uFast > 0.01 && gd < 26.0) { vec2 p = vG - uGo.xy; float st = vnoise(vec2(dot(p, vec2(uDir.y, -uDir.x)) * 3.2 + 300.0, dot(p, uDir) * 0.16 + uGo.z * 0.16), 640.0); col *= 1.0 + (st - 0.5) * 0.30 * uFast * (1.0 - smoothstep(7.0, 26.0, gd)); }
}
vec4 wild(vec3 w) { return vec4(RELIEF_grass.xy * max(1.0 - w.x - w.y - w.z, 0.0) + RELIEF_scree.xy * w.x + RELIEF_sand.xy * w.y + RELIEF_snow.xy * w.z, 0.0, 0.0); }`;

// Gets the shaders of another level ready in the background with copies of everything that is lit. Resolves when the graphics card has them.
export function precompile(view, q) {
  const n = LEVELS[q], old = level.n, R = view.renderer, tmp = new THREE.Scene(), seen = new Map(), sh = q === 'high' ? 3 : q === 'mid' ? 1 : 0, t0 = R.getRenderTarget(); tmp.fog = view.scene.fog; tmp.add(view.hemi.clone());
  const air = new THREE.Scene(), pass = new THREE.Scene(), last = new THREE.Scene(); air.fog = tmp.fog;                // high: the soft layer is drawn without lights, and the passes of the picture (post.js) without anything
  if (q === 'high') for (const k in view.post.m) (k === 'final' ? last : pass).add(new THREE.Mesh(view.post.q.geometry, view.post.m[k]));
  for (let i = 0; i < Math.max(sh, 1); i++) { const l = new THREE.DirectionalLight(); l.castShadow = i < sh; tmp.add(l); }
  view.scene.traverse(o => { const m = o.material; if (!m?.isMaterial || !o.geometry) return; const k = m.uuid + !!o.isInstancedMesh + !!o.receiveShadow + !!o.instanceColor; if (seen.has(k)) return; const c = new m.constructor(); for (const p of Object.keys(m)) if (p !== 'uuid' && p !== 'version' && p !== '_listeners') c[p] = p === 'userData' ? { ...m[p] } : m[p]; if (m.defines) { c.defines = { ...m.defines }; if ('LEVEL' in c.defines) c.defines.LEVEL = n; } if (m.name === 'dust' || m.name === 'mist') { c.defines = { ...c.defines }; if (n > 1) c.defines.DEEP = 1; else delete c.defines.DEEP; }
    const w = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, c, 1) : new (o.isSkinnedMesh ? THREE.SkinnedMesh : THREE.Mesh)(o.geometry, c); if (o.instanceColor) w.instanceColor = o.instanceColor; w.receiveShadow = o.receiveShadow; seen.set(k, w); (q === 'high' && o.layers.mask === 1 << SOFT ? air : tmp).add(w); });
  let done; level.n = n; try { R.setRenderTarget(q === 'high' ? view.warmTarget || (view.warmTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })) : null); const all = [tmp, air, pass].map(s => R.compileAsync(s, view.camera)); R.setRenderTarget(null); if (q === 'high') all.push(R.compileAsync(last, view.camera)); done = Promise.all(all); } catch (e) { done = Promise.reject(e); } finally { level.n = old; R.setRenderTarget(t0); }
  // The copies stay until the real materials have taken over their shaders: a copy that goes too soon takes its shader with it, and everything is made again.
  view.twins = tmp; const clear = () => { if (view.warm.step < 3 && view.loading || view.warm.rest.length) { setTimeout(clear, 500); return; } for (const w of seen.values()) w.material.dispose(); if (view.twins === tmp) view.twins = null; };
  return Promise.race([done, new Promise(r => setTimeout(r, 6000))]).then(() => { setTimeout(clear, 1500); });
}

export function makeMaterials() {
  const M = {};
  M.solid = lit('solid', { see: true });
  M.plant = lit('plant', { sway: 0.012, see: true });
  const grass = (name, far) => lit(name, { sway: 0.1, vPars: 'uniform vec4 uGo; uniform vec2 uDir; uniform float uCoverFar;', vMove: `
      #ifdef USE_INSTANCING
        if (uGo.w > 0.01) { vec2 r = swp - uGo.xy; float ds = length(r), al = dot(r, uDir); // the wind of the bike: grass beside and just behind it whips away
          float w = uGo.w * smoothstep(7.5, 1.5, abs(ds - 1.0)) * smoothstep(4.0, -1.0, al) * (0.8 + 0.35 * sin(uTime * 21.0 + swp.x * 2.1 + swp.y)); vec2 o = normalize(r + vec2(0.001)) * 0.55 + uDir * 0.6;
          transformed.xz += normalize((vec4(o.x, 0.0, o.y, 0.0) * instanceMatrix).xz + vec2(1e-4)) * w * position.y * 0.85; transformed.y *= 1.0 - 0.32 * w; }
        { float gd = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz); ${far} }
      #endif` });
  M.grass = grass('grass', 'transformed *= 1.0 - smoothstep(62.0, 96.0, gd);');
  // Dense ground cover beside the road: every patch shrinks away at its own distance, so it thins out without popping (U.uCoverFar).
  M.cover = grass('cover', 'vec2 q = mod(floor(instanceMatrix[3].xz * 8.0), 512.0); float h = mod(q.x * 167.0 + q.y * 239.0 + mod(q.x * q.y, 1021.0) * 37.0, 1021.0) / 1021.0, end = uCoverFar * mix(0.35, 1.0, h); transformed *= 1.0 - smoothstep(end * 0.8, end, gd);');
  M.sails = lit('sails', { params: { side: THREE.DoubleSide } });
  // Animals and people: aAnim = (walk phase, stride, nod, breathe)
  M.actor = lit('actor', { vPars: 'attribute vec4 aAnim;', vMove: /* glsl */`
      float lg = (vTag > 1.5 && vTag < 2.5) || (vTag > 4.5 && vTag < 5.5) ? 1.0 : (vTag > 2.5 && vTag < 3.5) || vTag > 5.5 ? -1.0 : 0.0;
      #ifdef USE_INSTANCING
      if (lg != 0.0) { float hip = 0.9; transformed.z += sin(aAnim.x) * aAnim.y * lg * max(hip - position.y, 0.0); transformed.y += abs(sin(aAnim.x)) * aAnim.y * 0.08; }
      if (vTag > 3.5 && vTag < 4.5) { transformed.y -= aAnim.z * position.z * 0.75; transformed.z -= aAnim.z * position.y * 0.12; }
      #endif` });
  M.ground = lit('ground', { own: true,
    vPars: 'attribute vec4 aMat; varying vec2 vG; varying vec4 vMat;', vEnd: 'vG = (modelMatrix * vec4(position, 1.0)).xz; vMat = aMat;',
    fPars: LAND, fColor: 'float big = shape(wild(vMat.rgb), vG, vec2(0.0, 99.0), vec2(1.0, 0.0), vec2(0.0, 1.0), length(vRay)); land(diffuseColor.rgb, vMat.rgb, rdx, rdy, 0.0, big);',
  });
  M.road = lit('road', { own: true,
    vPars: 'attribute vec4 aRoad; attribute vec4 aKind; attribute vec4 aTop; attribute vec3 aVerge; attribute vec4 aMat; attribute vec3 aWay; varying vec3 vWay; varying vec4 vRoad; varying vec4 vKind; varying vec4 vTop; varying vec3 vVerge; varying vec2 vG; varying vec4 vMat;',
    vEnd: 'vRoad = aRoad; vKind = aKind; vTop = aTop; vVerge = aVerge; vMat = aMat; vWay = aWay; vG = (modelMatrix * vec4(position, 1.0)).xz;',
    fPars: LAND + /* glsl */`
      varying vec4 vRoad; varying vec4 vKind; varying vec4 vTop; varying vec3 vVerge; varying vec3 vWay; float vWetRoad = 0.0;
        ${WET_SHINE}
      float stripe(float x, float w) { float fw = max(fwidth(x), 1e-4); return clamp((w - abs(x)) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.4 * w / fw); }
      vec4 rdet(float layer, float n, vec2 q, vec2 dx, vec2 dy) { return det(layer, q * n, dx * n, dy * n); }`,
    fColor: /* glsl */`
      { float d = vRoad.x, s = vRoad.y, hw = vRoad.z, mark = vRoad.w, gd = length(vRay), loose = 1.0 - vKind.x, near = 1.0 - smoothstep(18.0, 90.0, gd);
        vec2 q = vec2(d, s), qx = dFdx(q), qy = dFdy(q);
        // the big shape under the wheels, and where we really look in it. vWay: cos and sin of the way the road runs, metres before this road
        vec2 al2 = normalize(vWay.yx), ax2 = vec2(-al2.y, al2.x); vec4 wr = RELIEF_tarmac * vKind.x + RELIEF_gravel * vKind.y + mix(RELIEF_dirt, RELIEF_sand, step(0.5, vTop.w)) * vKind.z + RELIEF_snow * vKind.w; wr.z *= mark; wr = mix(wr, wild(vMat.rgb), smoothstep(0.0, 0.6, abs(d) - hw));
        float big = shape(wr, vG, vec2(s + vWay.z, d), ax2, al2, gd), hit = 0.6; vec2 goQ = vec2(dot(goW.xz, ax2), dot(goW.xz, al2)), sunQ = vec2(dot(sunW.xz, ax2), dot(sunW.xz, al2)); if (deepK > 0.01) { q -= goQ * big; d = q.x; s = q.y; }
        float nE = vnoise(vec2(s * 0.7, sign(d) * 7.0 + 9.0), 4096.0) - 0.5, nF = vnoise(q * vec2(0.8, 0.5) + 40.0, 4096.0), nB = vnoise(q * vec2(0.9, 0.22) + 5.0, 4096.0);
        float blur = uFast * (1.0 - smoothstep(6.0, 24.0, gd)), nS = 0.5; if (blur > 0.01) nS = vnoise(vec2(d * 8.0 + 900.0, s * 0.14), 4096.0);   // fast: stones and cracks run into strokes
        float edge = hw + nE * mix(0.12, 0.75, loose), ea = max(fwidth(d), 0.03) + 0.10 * loose;
        float on = 1.0 - smoothstep(edge - ea, edge + ea, abs(d)), ad = abs(d), dk = deepK; if (on > 0.5) deepK = 0.0;
        // beside the road: the land, with a worn verge of grit and short grass next to it
        float ve = hw + 0.62 + (vnoise(vec2(s * 0.45 + 60.0, sign(d) * 5.0 + 9.0), 4096.0) - 0.5) + nE * 0.5, vg = 1.0 - smoothstep(ve - 0.28, ve + 0.42, ad);
        if (on < 0.999) { vec3 c0 = mix(diffuseColor.rgb, vVerge, vg); diffuseColor.rgb = c0; land(diffuseColor.rgb, vMat.rgb, rdx, rdy, vg * (1.0 - vMat.b), big); } deepK = on > 0.5 ? dk : 0.0; float grd = vKind.y, sa = vTop.w;
        if (on > 0.001) {
          vec3 top = vTop.rgb, col = top; float k = uDetOn * (1.0 - smoothstep(35.0, 85.0, gd)), rgh = 0.9, sft = 0.0, ao = 1.0, h = 0.5, eh = 0.0; vec2 sl = vec2(0.0);
          float rut = 1.0 - smoothstep(0.22, 0.66, abs(ad + nE * 0.25 - 1.05));
          // which relief lies here, how wide and how deep: two copies in turn, the second one turned and larger, so no pattern shows; the big loose stones lie where no wheel comes
          vec2 bt = vKind.x > 0.5 ? vec2(${LAYER.asphalt}, 0.8333) : vKind.w > 0.5 ? vec2(${LAYER.snow}, 0.5) : grd > 0.5 ? vec2(${LAYER.gravel}, 1.125) : sa > 0.5 ? vec2(${LAYER.sand}, 0.4167) : vec2(${LAYER.soil}, 1.05); float D = vKind.x > 0.5 ? ${HIGH.asphalt.toFixed(3)} : vKind.w > 0.5 ? ${HIGH.snow.toFixed(3)} : grd > 0.5 ? ${HIGH.gravel.toFixed(3)} : sa > 0.5 ? ${HIGH.sand.toFixed(3)} : ${HIGH.soil.toFixed(3)};
          float lie = grd > 0.5 ? (1.0 - rut) * (max(smoothstep(0.6, 0.15, ad), smoothstep(1.6, hw, ad)) * 0.7 + 0.3) : 0.5, pick = smoothstep(0.47, 0.53, nF * 0.7 + nB * 0.3 + (lie - 0.5) * 0.30 - (grd > 0.5 ? 0.06 : 0.0)) * (sa > 0.5 ? 0.0 : 1.0), grow = vKind.x > 0.5 ? 1.22 : grd > 0.5 ? 0.65 : 0.72, press = vKind.x > 0.5 ? 0.0 : rut * (grd > 0.5 ? 0.45 : vKind.w > 0.5 ? 0.6 : 0.35);
          #if LEVEL > 0
            #if LEVEL < 2
              if (vKind.x > 0.5) deepK *= 1.0 - smoothstep(4.5, 8.5, gd);      // chippings are 8 mm high: further off you can't see how deep they are, only their light and shade
            #endif
            if (deepK > 0.02) { bool two = pick > 0.5; float n = bt.y * (two ? grow : 1.0), f = deepK * (1.0 - press) * D * (two ? 1.0 / grow : 1.0) * n; vec2 q2 = (two ? q.yx + 3.3 : q) * n, g2 = (two ? goQ.yx : goQ) * f, s2 = (two ? sunQ.yx : sunQ) * f;
              hit = dig(bt.x, q2, g2, s2, (two ? qx.yx : qx) * n, (two ? qy.yx : qy) * n, deepK); g2 *= (ZERO - hit) / n; q += two ? g2.yx : g2; d = q.x; s = q.y; ad = abs(d); }
          #endif
          vec4 t = vec4(0.0); if (pick < 0.99) t = rdet(bt.x, bt.y, q, qx, qy); if (pick > 0.01) { vec4 u = rdet(bt.x, bt.y * grow, q.yx + 3.3, qx.yx, qy.yx); t = pick < 0.99 ? mix(t, vec4(u.yx, u.zw), pick) : vec4(u.yx, u.zw); }
          if (vKind.x > 0.5) {
            // tarmac: stones in bitumen, polished where the wheels go, patched and cracked, worn paint
            float lane = min(abs(ad - hw * 0.5 - 0.75), abs(ad - hw * 0.5 + 0.75)), pol = 1.0 - smoothstep(0.15, 0.65, lane);
            float cell = floor(s / 17.0), r1 = hsh(vec2(mod(cell, 512.0), 3.0)), r2 = hsh(vec2(mod(cell, 512.0), 11.0)); vec2 pc = vec2((r2 - 0.5) * hw * 1.1, (cell + 0.3 + 0.4 * r1) * 17.0), pw = vec2(0.5 + 0.9 * r2, 1.0 + 3.4 * fract(r1 * 7.0)), pd = abs(q - pc) - pw;
            float pe = max(pd.x, pd.y), px = max(fwidth(pe), 0.004), patch_ = r1 < 0.30 ? 1.0 - smoothstep(-px, px, pe) : 0.0, seam = r1 < 0.30 ? (1.0 - smoothstep(0.02, 0.03 + px, abs(pe))) * min(1.0, 0.03 / px) : 0.0;
            // cracks: the seams between broken plates, only where the road is tired; and now and then one right across
            float crack = 0.0, tired = smoothstep(0.66, 0.78, vnoise(q * vec2(0.28, 0.14) + 71.0, 4096.0)) * (1.0 - patch_);
            if (gd < (LEVEL > 1 ? 45.0 : 28.0)) {
              float w = 0.006, fade = 1.0 - smoothstep(LEVEL > 1 ? 14.0 : 11.0, LEVEL > 1 ? 42.0 : 27.0, gd), pw2 = max(length(qx), length(qy) * 0.5);
              if (tired > 0.01) { vec2 g2 = q * vec2(1.15, 0.85) + (vec2(vnoise(q * 3.1, 4096.0), vnoise(q * 3.1 + 50.0, 4096.0)) - 0.5) * 0.34, ic = floor(g2); float d1 = 9.0, d2 = 9.0; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 o = ic + vec2(i, j), h2 = vec2(hsh(mod(o, 4096.0)), hsh(mod(o, 4096.0) + 37.0)), v = o + 0.15 + 0.7 * h2 - g2; float dd = dot(v, v); if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd; } float e = (sqrt(d2) - sqrt(d1)) * 0.5; crack = (1.0 - smoothstep(w * 0.4, w + pw2, e)) * min(0.85, w * 2.6 / pw2) * tired * step(0.3, nF + tired * 0.25); }
              float ca = floor(s / 41.0), cy = (ca + 0.2 + 0.6 * hsh(vec2(mod(ca, 512.0), 5.0))) * 41.0, across = abs(s - cy + (vnoise(vec2(d * 1.7 + 80.0, ca), 4096.0) - 0.5) * 0.9 + (vnoise(vec2(d * 6.0 + 20.0, ca), 4096.0) - 0.5) * 0.16); if (hsh(vec2(mod(ca, 512.0), 8.0)) < 0.45) crack = max(crack, (1.0 - smoothstep(w * 0.4, w + pw2, across)) * min(0.85, w * 2.6 / pw2) * smoothstep(-1.0, 1.0, d * (hsh(vec2(ca, 2.0)) - 0.5) * 4.0 + 1.0));
              crack *= fade;
            }
            float amp = k * (1.0 - 0.6 * blur);
            col = top * (1.0 - 0.07 * pol + (nF - 0.5) * 0.10 * near) * (1.0 - 0.17 * patch_) * (1.0 + ((t.w - 0.40) * 0.62 + (t.z - 0.55) * 0.36) * amp * (1.0 - 0.35 * pol));
            col *= 1.0 - 0.45 * seam - 0.72 * crack; sl = t.xy * amp * (0.95 - 0.40 * pol); h = t.z; rgh = mix(0.86, 0.60, pol) - 0.12 * seam; ao = 1.0 - 0.38 * smoothstep(0.45, 0.1, t.z) * amp;
            float dash = smoothstep(0.0, max(fwidth(s), 0.02), abs(mod(s, 9.0) - 4.5) - 1.5), ln = max(stripe(d, 0.085) * (1.0 - dash), stripe(ad - hw + 0.34, 0.075)) * mark * (1.0 - 0.7 * patch_);
            float worn = smoothstep(0.05, 0.42, t.z + (vnoise(q * vec2(3.0, 0.8) + 19.0, 4096.0) - 0.34) * 1.1); ln *= mix(1.0, worn, 0.75 * near) * (1.0 - 0.8 * crack);
            eh = (patch_ * 0.005 - seam * 0.006 + ln * 0.003) * (1.0 - smoothstep(8.0, 20.0, gd)); col = mix(col, vec3(0.90, 0.86, 0.74), ln * 0.92); rgh = mix(rgh, 0.55, ln); sl *= 1.0 - 0.5 * ln; col *= 1.0 + (nS - 0.5) * 0.24 * blur;
            float wet = uWet; if (wet > 0.01) { float pud = smoothstep(0.50, 0.62, nB * 0.55 + (1.0 - t.z) * 0.18 * k + 0.24 * smoothstep(0.7, 0.05, lane) + (1.0 - smoothstep(0.0, 0.9, hw - ad)) * 0.10) * wet; vWetRoad = max(wet * 0.55, pud); col *= 1.0 - wet * 0.42 - 0.12 * pud; rgh = mix(mix(rgh, 0.34, wet), 0.05, pud); sl *= 1.0 - 0.9 * pud - 0.3 * wet; }
          } else if (vKind.w > 0.5) {
            // snow: two packed, bluish tracks with the print of tyres, soft banks beside them
            float tr = rut * (0.8 + 0.2 * nF), amp = k * (1.0 - 0.6 * blur), print = (step(0.45, fract(s * 9.0 + (d > 0.0 ? 0.0 : 0.5) + floor(d * 11.0) * 0.5)) - 0.5) * tr * (1.0 - smoothstep(6.0, 16.0, gd));
            col = top * mix(vec3(1.05), vec3(0.84, 0.90, 0.97), tr) * (1.0 + (t.z - 0.5) * 0.20 * amp + print * 0.09); sl = t.xy * amp * (1.0 - 0.5 * tr); sl.x += -sign(d) * sign(ad - 1.0) * 0.30 * smoothstep(0.75, 0.5, abs(ad - 1.0)) * smoothstep(0.2, 0.45, abs(ad - 1.0)) * near; rgh = mix(0.72, 0.42, tr); sft = 0.35 * (1.0 - tr); ao = 1.0 - 0.1 * tr; h = t.z;
          } else {
            // gravel: stones, two pale tracks where they are pressed in. dirt: clods and dark ruts, puddles after rain. sand: ripples.
            float amp = k * (1.0 - 0.55 * blur) * (grd > 0.5 ? mix(1.0, 0.55, smoothstep(12.0, 40.0, gd)) : 1.0); h = t.z;
            col = top * (grd > 0.5 ? 0.95 + 0.11 * rut : 1.05 - 0.15 * rut) * (1.0 + (nB - 0.5) * 0.14) * (1.0 + ((t.w - 0.45) * (grd > 0.5 ? 0.95 : 0.80) + (t.z - 0.42) * 0.55) * amp * (1.0 - press * 0.8));
            sl = t.xy * amp * (1.0 - press); ao = 1.0 - (grd > 0.5 ? 0.50 : 0.42) * smoothstep(0.38, 0.05, t.z) * amp * (1.0 - press); rgh = 0.94;
            col *= 1.0 + (nS - 0.5) * 0.18 * blur; float wet = uWet * (1.0 - sa); if (wet > 0.01) { float pud = smoothstep(0.52, 0.66, nB * 0.5 + rut * 0.34 + (0.5 - h) * 0.35) * wet; vWetRoad = max(wet * 0.3, pud); col *= 1.0 - 0.36 * wet - 0.12 * pud; rgh = mix(mix(rgh, 0.55, wet), 0.05, pud); sl *= 1.0 - pud; hit = mix(hit, 0.6, pud); sSelf = mix(sSelf, 1.0, pud); }
          }
          ao *= 1.0 - 0.40 * smoothstep(0.5, 0.0, hit);
          vec3 landN = N; N = bumpBy(bN, rdx, rdy, dot(sl, qx) + clamp(dFdx(eh) / length(rdx), -0.9, 0.9) * length(rdx), dot(sl, qy) + clamp(dFdy(eh) / length(rdy), -0.9, 0.9) * length(rdy));      // eh: edges of patches, the thickness of the paint
          float e2 = clamp(on + (h - 0.5) * 0.9 * loose * (1.0 - abs(on * 2.0 - 1.0)), 0.0, 1.0); N = normalize(mix(landN, N, e2)); diffuseColor.rgb = mix(diffuseColor.rgb, col, e2); sRough = mix(sRough, rgh, e2); sSoft = mix(sSoft, sft, e2); sAO = mix(sAO, ao, e2); vWetRoad *= e2;
        } }`,
    fEnd: /* glsl */`
      gl_FragColor.rgb = wetShine(gl_FragColor.rgb, vRay + cameraPosition, vRay, N, vWetRoad);
      { float ex = abs(vRoad.x) - vRoad.z, gn = uNight * (0.55 + 0.45 * (1.0 - vKind.x)); // moonlight along the edge of the road, so you see where it goes
        gl_FragColor.rgb += vec3(0.030, 0.043, 0.070) * gn * mix(0.30, 1.15, smoothstep(6.0, 40.0, length(vRay))) * smoothstep(-0.42, -0.04, ex) * smoothstep(0.42, 0.02, ex); }`,
    params: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 },
  });
  // Mud, holes, tyre marks: lies on the road. Alpha comes from the tag slot of the colour.
  M.patch = lit('patch', { own: true, params: { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 },
    vColor: 'vTag = 0.0; vPA = color.a;', vPars: 'varying float vPA; attribute vec2 aP; varying vec2 vP;', vEnd: 'vP = aP;', fPars: 'varying float vPA; varying vec2 vP;',
    fColor: /* glsl */`{ vec2 qx = dFdx(vP), qy = dFdy(vP); vec4 t = det(${LAYER.soil}, vP * 0.6, qx * 0.6, qy * 0.6); float k = uDetOn * (1.0 - smoothstep(25.0, 60.0, length(vRay))), n = vnoise(vP * 1.6, 512.0), al = vPA + (n - 0.5) * 0.35 + (t.z - 0.45) * 0.30 * k; diffuseColor.a = smoothstep(0.36, 0.5, al);
      diffuseColor.rgb *= 1.0 + ((t.w - 0.45) * 0.6 + (t.z - 0.45) * 0.5) * k; vec2 sl = t.xy * k; N = bumpBy(gN, rdx, rdy, dot(sl, qx), dot(sl, qy)); sAO = 1.0 - 0.35 * smoothstep(0.35, 0.05, t.z) * k; float deep = smoothstep(0.62, 0.95, al); sRough = mix(0.9, 0.42, deep * (0.35 + 0.65 * uWet)); }` });
  M.glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  return M;
}
