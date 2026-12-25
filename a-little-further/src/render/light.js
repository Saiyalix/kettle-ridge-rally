// Light and air for every shader in the game: shared values (U), sun shadows, haze, tone mapping and colour grading. Owner: graphics.
// Rules: colours in shaders are linear and not tone mapped. The last line of a shader of your own is  gl_FragColor = vec4(finish(c), a);
//   finish() does nothing where a last pass follows (best level) and does tone mapping, grading and screen colours where none does.
//   uSunCol / uSkyCol / uGroundCol = what a white matte thing sends back facing the sun / up / down (light divided by pi, without shadow).
//   sunShadow(world) = how much of the sun arrives, 0..1, clouds included. world = drawing space (after modelMatrix). Works in vertex shaders too.
import * as THREE from 'three';
import { CLOUDS, CU } from './clouds.js';

export const SOFT = 1;        // layer for dust, smoke, spray, water: drawn after the solid world and its ambient occlusion (best level)
const v3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) }), v4 = (x, y, z, w) => ({ value: new THREE.Vector4(x, y, z, w) }), v2 = (x, y) => ({ value: new THREE.Vector2(x, y) });
// Shared by every material (same objects, so setting .value once is enough).
export const U = {
  uPom: { value: new THREE.Vector4() }, uTime: { value: 0 }, uWind: { value: 0.4 }, uNight: { value: 0 }, uFar: { value: 700 }, uDens: { value: 0.002 },
  uHazeA: v3(0.6, 0.8, 0.9), uHazeB: v3(1, 0.8, 0.5), uGlow: v2(1, 0),
  uWet: { value: 0 }, uSunDir: v3(0, 1, 0), uSkyMid: v3(0.2, 0.45, 0.8), uDay: v3(1, 1, 1),
  uEye: v3(0, 0, 0), uBike: v3(0, 0, 0),                                   // uBike: from the camera to the middle of the bike
  uFast: { value: 0 }, uGo: v4(0, 0, 1, 0),                               // uFast: 0 up to 80 km/h, 1 at 155. uGo: where the bike is (x, z of the drawing space), metres ridden, wind it makes 0..1
  uDir: v2(0, 1),                                                         // which way it goes
  uSunCol: v3(0.97, 0.9, 0.75), uSkyCol: v3(0.25, 0.35, 0.45), uGroundCol: v3(0.2, 0.16, 0.1),
  uDepth: { value: null }, uRes: v2(1280, 720), uNearFar: v2(0.1, 1000),   // uDepth: depth of the solid world, only on the best level
  uGrade: { value: new Float32Array([1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0]) }, // exposure contrast saturation - | shadow tint | light tint
  uSh0: { value: null }, uSh1: { value: null }, uSh2: { value: null }, uShM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uShK: v4(0, 1, 0, 0),  // uShK: number of shadow maps, strength
  uShS: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uSd0: { value: null }, uSd1: { value: null },   // see shadows.js
  uSkyTop: v3(0.03, 0.25, 0.65), uMist: v4(0, 12, 0, 0),                   // uMist: height where the mist lies, how fast it thins out going up (m), how thick
  uHeadP: v4(0, 0, 0, 0), uHeadD: v3(0, 0, 1), uHeadC: v3(1, 0.82, 0.66),   // the headlamp: place and strength, direction, colour
  uLampP: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },   // up to four lamps and lit windows near by: place and reach, colour
  uThrough: v3(1, 1, 1),                                                  // colour of the light that comes through leaves and the like
  uDet: { value: null }, uDetOn: { value: 0 },                            // the relief of all surfaces (textures.js)
  uFoot: v4(0, 0, 0, 1), uFootY: v2(0, 0),                                 // the shade right under the bike: place, direction (sin, cos); height of the wheels, how strong
  uCoverFar: { value: 60 },                                               // how far the ground cover beside the road goes
  ...CU,
};
const lin1 = v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
// Screen colour [r, g, b] 0..1 -> linear, into a uniform.
export const setSrgb = (u, c, k = 1) => u.value.set(lin1(c[0]) * k, lin1(c[1]) * k, lin1(c[2]) * k);

export const HAZE = /* glsl */`
#ifndef HAZE_ON
#define HAZE_ON
uniform float uFar; uniform float uDens; uniform vec3 uHazeA; uniform vec3 uHazeB; uniform vec2 uGlow;
vec3 hazeAt(vec3 dir) {
  vec2 h = dir.xz / max(length(dir.xz), 1e-4);
  float g = max(dot(h, uGlow), 0.0);
  return mix(uHazeA, uHazeB, g * g * 0.85);
}
float hazeAmount(float d) {
  float f = 1.0 - exp(-pow(d * uDens, 1.55));
  return max(f, smoothstep(uFar * 0.6, uFar * 0.97, d));
}
uniform vec4 uMist;
// Haze and low mist together for a point at ray r from the camera: 0 = clear, 1 = gone.
float hazeFor(vec3 r) {
  float d = length(r), h = hazeAmount(d); if (uMist.z < 0.00001) return h;
  float a = exp(-max(cameraPosition.y - uMist.x, 0.0) / uMist.y), k = r.y / uMist.y, m = uMist.z * a * d * (abs(k) < 0.001 ? 1.0 : (1.0 - exp(-clamp(k, -8.0, 40.0))) / k);
  return 1.0 - (1.0 - h) * exp(-min(m, 3.0));
}
#endif
`;
export const NOISE = /* glsl */`
float hsh(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.7); }
float vnoise(vec2 p, float wrap) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, wrap), b = mod(i + 1.0, wrap);
  return mix(mix(hsh(a), hsh(vec2(b.x, a.y)), f.x), mix(hsh(vec2(a.x, b.y)), hsh(b), f.x), f.y);
}`;

// ---- shadows of the sun -----------------------------------------------------------------------------
export const SUNLIGHT = /* glsl */`
#ifndef SUNLIGHT_ON
#define SUNLIGHT_ON
${CLOUDS}
uniform highp sampler2DShadow uSh0; uniform highp sampler2DShadow uSh1; uniform highp sampler2DShadow uSh2; uniform mat4 uShM[3]; uniform vec4 uShK;
bool shIn(vec3 p) { return all(greaterThan(p, vec3(0.01))) && all(lessThan(p, vec3(0.99))); }
float sunShadow(vec3 w) {
  float s = 1.0; vec3 p;
  if (uShK.x > 0.5) {
    p = (uShM[0] * vec4(w, 1.0)).xyz; if (shIn(p)) s = textureLod(uSh0, p, 0.0);
    else if (uShK.x > 1.5) { p = (uShM[1] * vec4(w, 1.0)).xyz; if (shIn(p)) s = textureLod(uSh1, p, 0.0); else if (uShK.x > 2.5) { p = (uShM[2] * vec4(w, 1.0)).xyz; if (shIn(p)) s = textureLod(uSh2, p, 0.0); } }
  }
  return mix(1.0, s, uShK.y) * cloudShade(w);
}
#endif
`;

// ---- the light of everything that is not the sun -------------------------------------------------------
// skyIn(dir, rough): what a shiny thing mirrors: our own sky, its glow near the sun, clouds, and the land below. softIn(n): light from sky and ground on a matt thing.
export const ENV = /* glsl */`
uniform vec3 uSkyTop; uniform vec3 uGroundCol; uniform vec3 uSkyCol; uniform vec4 uHeadP; uniform vec3 uHeadD; uniform vec3 uHeadC; uniform vec4 uLampP[4]; uniform vec3 uLampC[4];
vec3 skyIn(vec3 d, float rough) {
  vec3 hor = hazeAt(d); float b = 0.02 + rough * 0.55; vec3 s = mix(hor, uSkyMid, smoothstep(0.0, 0.32 + rough * 0.3, d.y)); s = mix(s, uSkyTop, smoothstep(0.28, 1.0, d.y));
  s = mix(s, (uGroundCol + uSunCol * 0.22) * vec3(0.62, 0.60, 0.50), smoothstep(b, -b, d.y));
  float g = max(dot(d, uSunDir), 0.0); return s + uSunCol * (0.35 * pow(g, 10.0 - 7.0 * rough));
}
vec3 softIn(vec3 n) {
  float g = dot(n.xz, uGlow) * 0.5 + 0.5; return mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5) + (uHazeB * 0.16 + uSunCol * 0.05) * g * g * (1.0 - abs(n.y) * 0.6);
}
// Headlamp and lamps on a surface: light arriving (times cosine), without shadows.
vec3 lampsIn(vec3 w, vec3 n, float wrap) {
  vec3 s = vec3(0.0);
  if (uHeadP.w > 0.001) {
    vec3 v = w - uHeadP.xyz; float d = length(v); v /= max(d, 0.01); float c = dot(v, uHeadD); vec3 q = v - uHeadD * c; float wide = length(q.xz);
    float beam = smoothstep(0.62, 0.05, wide) * smoothstep(0.16, -0.02, q.y) * smoothstep(-0.75, -0.02, q.y) * step(0.0, c) * (0.35 + 0.65 * smoothstep(0.34, 0.0, wide));      // wide and flat, cut off above
    s += uHeadC * (uHeadP.w * beam / (1.0 + d * d / 260.0) * smoothstep(110.0, 50.0, d) * (0.25 + 0.75 * max((dot(n, -v) + wrap) / (1.0 + wrap), 0.0)));
  }
  for (int i = 0; i < 4; i++) { float R = uLampP[i].w; if (R < 1.5) break; vec3 v = uLampP[i].xyz - w; float d2 = dot(v, v); if (d2 > R * R) continue; float k = 1.0 - d2 / (R * R); s += uLampC[i] * (k * k / (1.0 + d2 * 0.09) * (0.18 + 0.82 * max((dot(n, v / sqrt(d2 + 0.01)) + wrap) / (1.0 + wrap), 0.0))); }
  return s;
}`;

// ---- from light to screen colours -------------------------------------------------------------------
// Straight up to the middle tones (so the paint of the bike stays exactly itself), then a soft shoulder to white.
export const TONE = /* glsl */`
#ifndef TONE_ON
#define TONE_ON
uniform vec4 uGrade[3];
vec3 toneGrade(vec3 c) {
  vec4 g = uGrade[0].x > 0.0 ? uGrade[0] : vec4(1.0);
  c = max(c, 0.0) * g.x;
  vec3 hi = 1.0 - 0.468 * exp(-2.137 * (c - 0.532)); c = mix(c, hi, step(vec3(0.532), c));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (uGrade[1].x > 0.0) c *= mix(uGrade[1].rgb, uGrade[2].rgb, smoothstep(0.0, 0.6, l));
  c = mix(vec3(l), c, g.z);
  c = pow(max(c, 0.0) / 0.18, vec3(g.y)) * 0.18;
  return clamp(c, 0.0, 1.0);
}
#endif
`;
export const FINISH = /* glsl */`
#ifndef FINISH_ON
#define FINISH_ON
vec3 finish(vec3 c) {
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  return linearToOutputTexel(vec4(c, 1.0)).rgb;
}
#endif
`;

// three's own materials (bike, signs) get the same end of the picture and the same shared values.
const C = THREE.ShaderChunk;
C.tonemapping_pars_fragment = '#ifndef saturate\n#define saturate(a) clamp(a, 0.0, 1.0)\n#endif\nuniform float toneMappingExposure;\n' + TONE + '\nvec3 CustomToneMapping(vec3 color) { return toneGrade(color); }\n';
// How rich the shaders are: 0 smoothest, 1 balanced, 2 best. Goes into every shader as LEVEL (materials.js: setLevel).
export const level = { n: 2 };
// Any material without code of its own knows U. Materials with an onBeforeCompile of their own call share(shader) in it.
export const share = s => { for (const k in U) if (!(k in s.uniforms)) s.uniforms[k] = U[k]; if (s.fragmentShader.includes('#include <lights_pars_begin>')) s.fragmentShader = `#define LEVEL ${level.n}\n` + s.fragmentShader; };
THREE.Material.prototype.onBeforeCompile = function (s) { share(s); };
THREE.Material.prototype.customProgramCacheKey = function () { return this.onBeforeCompile.toString() + level.n; };

// three's own lit materials: our soft sun, our mirrored sky, our lamps, our haze. (Called by materials.js; SUNSOFT comes from shadows.js.)
export function teachThree(SUNSOFT) {
  const swap = (k, a, b) => { if (!C[k].includes(a)) throw new Error('three changed: ' + k); C[k] = C[k].split(a).join(b); };
  for (const k of ['shadowmap_pars_vertex', 'shadowmap_vertex', 'shadowmap_pars_fragment']) swap(k, 'NUM_DIR_LIGHT_SHADOWS > 0', '0 > 1');
  C.lights_pars_begin += `\n#ifndef LEVEL\n#define LEVEL 1\n#endif\n#define ALF_LIGHT\nuniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyMid;\n${HAZE}${SUNLIGHT}${SUNSOFT}${ENV}\n`;
  const a = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS'); if (a < 0 || b < a) throw new Error('three changed: lights');
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + /* glsl */`
    vec3 alfN = normalize((vec4(normal, 0.0) * viewMatrix).xyz), alfP = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz, alfV = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
    #if NUM_DIR_LIGHTS > 0
      getDirectionalLightInfo(directionalLights[0], directLight); float alfT, alfS = 1.0; if (dot(alfN, uSunDir) > -0.1) alfS = sunSoft(alfP, alfN, alfT);
      #if LEVEL > 1
        alfS = quadMean(alfS);
      #endif
      directLight.color *= alfS;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    #endif
    reflectedLight.directDiffuse += material.diffuseColor * lampsIn(alfP, alfN, 0.2);
    { float f = max(dot(alfN, alfV), 0.0), rim = pow(1.0 - f, 3.0); reflectedLight.directDiffuse += material.diffuseColor * (uSkyCol * (0.22 * f + 0.25 * rim) + uSunCol * 0.045 * f) + (uSkyCol * 0.10 + uSunCol * 0.035) * rim * (0.6 + 0.4 * alfN.y); }   // a little light from where we stand and along the rim, so the bike stands out from the road
  ` + C.lights_fragment_begin.slice(b);
  C.lights_fragment_maps += /* glsl */`
    #if defined(RE_IndirectSpecular) && defined(STANDARD)
      { vec3 R = reflect(-alfV, alfN); R = normalize(mix(R, alfN, material.roughness * material.roughness * 0.5)); radiance += skyIn(R, material.roughness);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance += skyIn(reflect(-alfV, normalize((vec4(geometryClearcoatNormal, 0.0) * viewMatrix).xyz)), material.clearcoatRoughness);
        #endif
      }
    #endif
`;
  C.opaque_fragment = C.opaque_fragment.replace(/gl_FragColor = .*;/, m => m + /* glsl */`
    #if defined(OPAQUE) && !defined(TONE_MAPPING)
      #ifdef ALF_LIGHT
        gl_FragColor.a = clamp(dot(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, vec3(0.3, 0.55, 0.15)) / max(dot(outgoingLight, vec3(0.3, 0.55, 0.15)), 1e-4), 0.0, 1.0);   // how much of it is light from the sky: that is what corners darken
      #else
        gl_FragColor.a = 0.0;
      #endif
    #endif
`);
  C.fog_pars_fragment = '#ifdef USE_FOG\nvarying float vFogDepth;\n' + HAZE + '\n#endif'; C.fog_fragment = '';
  C.tonemapping_fragment = '#ifdef USE_FOG\n{ float h = hazeAmount(vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeA, h);\n#if defined(OPAQUE) && !defined(TONE_MAPPING)\ngl_FragColor.a *= 1.0 - h;\n#endif\n}\n#endif\n' + C.tonemapping_fragment;
}
