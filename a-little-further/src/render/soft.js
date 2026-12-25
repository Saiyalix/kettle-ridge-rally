// What all soft things (dust, smoke, spray, rain, mist, sky, water) share: the light on them, the air, the depth of the world, the picture of the clouds.
// Owner: sky and effects. Light, haze, shadows and the end of a colour come from graphics (light.js, passed on by materials.js).
import * as THREE from 'three';
import { U, HAZE, SUNLIGHT, FINISH, SOFT, setSrgb } from './materials.js';
import { NOISE3 } from './clouds.js';

export { U, SOFT, setSrgb };
const V = () => ({ value: new THREE.Vector3(1, 1, 1) }), V4 = () => ({ value: new THREE.Vector4(0, 0, 0, 0) });
// Light, linear: what a white matte thing sends back. uSunL facing the sun, uSkyL facing up, uGndL facing down.
export const S = { ...U, uSunL: U.uSunCol, uSkyL: U.uSkyCol, uGndL: U.uGroundCol, uRain: { value: 0 },
  // the picture of the clouds (sky.js draws it, a slice per frame): two of them; K = from the first to the second, how clear; Off = how far the clouds went since each was made (km)
  uMapA: { value: null }, uMapB: { value: null }, uMapK: V4(), uMapOff: V4(), uCloudLit: V(), uCloudDark: V(), uSkyTop: V(), uSkyMidL: U.uSkyMid };
// For any shader: air, noise, light. (Shadows: add SHADE.)
export const BASE = HAZE + NOISE3 + /* glsl */`
uniform vec3 uSunL; uniform vec3 uSkyL; uniform vec3 uGndL; uniform vec3 uSunDir;
vec3 toLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;
export const LIB = BASE + FINISH + '\n', SHADE = SUNLIGHT + '\n';          // LIB: for fragment shaders, with finish()
// Distance to the solid world behind this pixel, metres. Only on the best level (define DEEP).
export const DEPTH = /* glsl */`
#ifdef DEEP
uniform highp sampler2D uDepth; uniform vec2 uRes; uniform vec2 uNearFar;
float solidAt(vec2 px) { float z = texture2D(uDepth, px / uRes).r; if (z <= 0.0) return 1e4; z = z * 2.0 - 1.0; return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
#endif`;
// The sky as others see it (water, puddles, chrome): clearSky = air without clouds, cloudAt = the clouds (rgb already times a), skyAt = both.
// The cloud picture: x = way round, y = height above the horizon; r = lit by the sun, g = lit by the sky, b = how thin, a = how much.
export const SKY = /* glsl */`
uniform sampler2D uMapA; uniform sampler2D uMapB; uniform vec4 uMapK; uniform vec4 uMapOff; uniform vec3 uCloudLit; uniform vec3 uCloudDark; uniform vec3 uSkyTop; uniform vec3 uSkyMidL;
vec3 clearSky(vec3 d) { float e = d.y; vec3 c = mix(hazeAt(d), uSkyMidL, smoothstep(0.005, 0.30, e)); return mix(c, uSkyTop, smoothstep(0.10, 0.80, e)); }
vec2 mapUv(vec3 d) { return vec2(atan(d.x, d.z) * 0.15915494 + 0.5, sqrt(clamp(d.y, 0.0, 1.0))); }
vec4 cloudTap(vec3 d, vec2 o) {           // o: a step aside in the picture
  if (d.y < 0.004 || uMapK.y < 0.004) return vec4(0.0); vec2 p = d.xz / max(d.y, 0.02) * 1.35;
  vec4 a = textureLod(uMapA, mapUv(normalize(vec3(p.x + uMapOff.x, 1.35, p.y + uMapOff.y))) + o, 0.0), b = textureLod(uMapB, mapUv(normalize(vec3(p.x + uMapOff.z, 1.35, p.y + uMapOff.w))) + o, 0.0);
  return mix(a, b, uMapK.x) * uMapK.y;
}
vec4 cloudRaw(vec3 d) { return cloudTap(d, vec2(0.0)); }
vec4 cloudLight(vec4 m, vec3 d) {          // turns the picture into light: rgb times a
  float s = max(dot(d, uSunDir), 0.0), thin = m.b; vec3 c = uCloudLit * (m.r * (1.0 + 0.5 * s * s) + thin * (pow(s, 6.0) * 0.7 + pow(s, 40.0) * 1.1)) + uCloudDark * m.g;
  float far = 1.0 - smoothstep(0.02, 0.22, d.y); return vec4(mix(c, hazeAt(d) * m.a, 0.75 * far), m.a) * (1.0 - 0.5 * far * far);
}
vec3 skyAt(vec3 d) { vec3 c = clearSky(d); vec4 q = cloudLight(cloudRaw(d), d); return c * (1.0 - q.a) + q.rgb; }
`;
// A quad that is drawn many times.
export function quads(n, attrs) {
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = n;
  for (const k in attrs) g.setAttribute(k, attrs[k]); return g;
}
export const soft = m => { m.layers.set(SOFT); return m; };       // drawn after the solid world, where there are passes for it
export const AIR = { air: null, hills: {} };                         // the air of now and the weight of each region, for whoever needs them (sky.js fills it in)
export const LEVEL = { low: 0, mid: 1, high: 2 };
// The level of a material: #define LEVEL 0..2, and DEEP (best level only) where it may look at the depth of the world. uDepth is filled just before the soft things are drawn.
export function level(m, q, deep) { const lv = LEVEL[q] ?? 2, d = !!deep && lv === 2, D = m.defines; if (D.LEVEL === lv && !!D.DEEP === d) return; D.LEVEL = lv; if (d) D.DEEP = 1; else delete D.DEEP; m.needsUpdate = true; }
