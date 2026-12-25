// Reading the mirror (mirror.js) in any shader, and the shine of a wet road and of wet stones: sky, trees and lamps, pulled long as on real wet ground. Owner: sound (water).
// No import from materials.js or soft.js, so materials.js may use it. The values are in U (light.js), so every material that calls share() has them.
import * as THREE from 'three';
import { U } from './light.js';

export const empty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); empty.needsUpdate = true;
// uMirM: from the drawing space to the picture. uMirA: height of the water it was made for, how much it counts, blur, 1 = a stream or lake (0 = only a puddle)
export const U_MIRROR = { uMir: { value: empty }, uMirM: { value: new THREE.Matrix4() }, uMirA: { value: new THREE.Vector4(-1e4, 0, 0, 0) } };
export const MIRROR = /* glsl */`
uniform sampler2D uMir; uniform mat4 uMirM; uniform vec4 uMirA;
// w: the place, n: slope of the water (x, z), lod: how blurred. rgb already times a; a = 0 where the sky is mirrored.
vec4 mirrorAt(vec3 w, vec2 n, float lod) {
  float on = uMirA.y * smoothstep(1.6, 0.25, abs(w.y - uMirA.x)); if (on < 0.004) return vec4(0.0);
  vec4 p = uMirM * vec4(w.x + n.x, w.y, w.z + n.y, 1.0); vec2 u = p.xy / p.w, s = vec2(0.0, 0.0035 * (1.0 + lod)); lod += uMirA.z;
  #if LEVEL > 1
    vec4 c = textureLod(uMir, u, lod) * 0.4 + (textureLod(uMir, u + s, lod) + textureLod(uMir, u - s, lod)) * 0.3;      // smeared up and down, as water does
  #else
    vec4 c = textureLod(uMir, u, lod);
  #endif
  return c * on;
}`;
Object.assign(U, U_MIRROR);
// Needs HAZE and ENV (light.js) before it, LEVEL, uSkyMid and uSunDir. Costs nothing where wet = 0.
//   c: the lit colour, w: the place (drawing space), ray: from the camera to it, n: the normal of the relief, wet: 0..1, 1 = a puddle
export const WET_SHINE = MIRROR + /* glsl */`
vec3 wetShine(vec3 c, vec3 w, vec3 ray, vec3 n, float wet) {
  if (wet < 0.02) return c; float d = length(ray); vec3 v = ray / d, up = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.72 + 0.2 * wet)); float nv = max(-dot(v, up), 0.0), f = wet * (0.05 + 0.80 * pow(1.0 - nv, 3.4));
  vec3 r = reflect(v, up); r.y = abs(r.y) + 0.01; vec3 r1 = normalize(vec3(r.x, r.y * 0.6, r.z)), r2 = normalize(vec3(r.x, r.y * 1.7 + 0.06, r.z)), m = (skyIn(r1, 0.05) + skyIn(r2, 0.05)) * 0.5;      // pulled long: a bit from below, a bit from above
  float rows = smoothstep(0.20, 0.04, r.y) * 0.55; m = mix(m, m * vec3(0.30, 0.36, 0.34), rows * (1.0 - uMirA.y * smoothstep(1.6, 0.25, abs(w.y - uMirA.x))));
  vec4 q = mirrorAt(w, up.xz * 0.5, 2.6); m = m * (1.0 - q.a) + q.rgb;
  vec3 s = vec3(0.0); vec2 h = normalize(v.xz);                                                               // lamps: a long streak towards you
  for (int i = 0; i < 4; i++) { float R = uLampP[i].w; if (R < 1.5) break; vec3 l = uLampP[i].xyz - w; float a = length(l.xz), side = dot(vec2(-h.y, h.x), l.xz) / max(a, 0.3) - dot(vec2(-h.y, h.x), up.xz) * 0.5, el = l.y / max(a, 0.3) + v.y / max(length(v.xz), 0.05); if (dot(h, l.xz) < 0.0) continue; s += uLampC[i] * exp(-side * side * 260.0 - el * el * (el > 0.0 ? 5.0 : 9.0)) * smoothstep(R * 3.0, R * 0.8, a); }
  return c * (1.0 - f * 0.75) + m * f + s * wet * (0.10 + 0.5 * f);
}`;

// Stones and walls in and beside a stream or lake: dark and shiny up to a hand above the water. 0..1.
export const WET_STONE = /* glsl */`
uniform vec4 uMirA;
float wetBy(vec3 w) { return uMirA.y * uMirA.w * smoothstep(0.24, 0.05, w.y - uMirA.x + 0.05 * sin(w.x * 7.0) * sin(w.z * 6.0)) * smoothstep(-1.5, -0.5, w.y - uMirA.x); }`;
