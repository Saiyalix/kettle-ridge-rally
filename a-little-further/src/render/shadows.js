// Shadows of the sun and the moon. Best level: three maps (near, middle, far), sharp where a thing touches the ground and softer the further
// away the thing is that throws the shadow. Balanced: one soft map. Smoothest: none (the dark spots under things come from the models).
// three draws the maps (WebGLShadowMap, so castShadow, onBeforeShadow and onAfterShadow work as usual); reading them is done here and in light.js.
import * as THREE from 'three';
import { U } from './light.js';

// half = half the width of the square (m), ahead = its middle is this far in front of the camera, size = pixels, reach = how far towards the light things are caught
const SETS = {
  high: [{ half: 12, ahead: 8.5, size: 2048, reach: 60 }, { half: 42, ahead: 32, size: 2048, reach: 120 }, { half: 150, ahead: 120, size: 2048, reach: 220 }],
  mid: [{ half: 44, ahead: 30, size: 2048, reach: 120 }], low: [],
};
const NONE = new THREE.DepthTexture(1, 1); NONE.compareFunction = THREE.LessEqualCompare; NONE.needsUpdate = true; for (const k of ['uSh0', 'uSh1', 'uSh2']) U[k].value = NONE;      // an empty slot must hold a texture of the right kind, or nothing is drawn
const _d = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();

export class Shadows {
  constructor(scene, sun, renderer) {
    this.sun = sun; this.lights = [sun, new THREE.DirectionalLight(0, 0), new THREE.DirectionalLight(0, 0)]; scene.add(this.lights[1], this.lights[2]); this.set = []; this.turn = 0;
    this.fine = renderer.extensions.has('EXT_color_buffer_float'); this.raw = this.fine || renderer.extensions.has('EXT_color_buffer_half_float');
    for (const l of this.lights) { scene.add(l.target); l.castShadow = false; l.shadow.autoUpdate = false; l.shadow.camera.near = 1; } this.lights[1].visible = this.lights[2].visible = false;
    for (let i = 0; i < 3; i++) U['uSd' + i] = U['uSd' + i] || { value: null };
  }
  setQuality(q) {
    this.set = SETS[q] || []; const n = this.set.length;
    this.lights.forEach((l, i) => {
      const S = this.set[i], on = !!S; l.castShadow = on; if (i) l.visible = on; U['uSh' + i].value = NONE; U['uSd' + i].value = null; if (l.shadow.map) { l.shadow.map.depthTexture?.dispose(); l.shadow.map.dispose(); l.shadow.map = null; } if (!on) return;
      const m = l.shadow.map = new THREE.WebGLRenderTarget(S.size, S.size, this.raw ? { type: this.fine ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false } : {}), d = m.depthTexture = new THREE.DepthTexture(S.size, S.size, THREE.UnsignedIntType);
      d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; l.shadow.mapSize.set(S.size, S.size);
      const c = l.shadow.camera; c.left = c.bottom = -S.half; c.right = c.top = S.half; c.far = S.reach + S.half * 2 + 40; c.updateProjectionMatrix(); U['uSh' + i].value = d; if (i < 2 && this.raw) U['uSd' + i].value = m.texture;
      U.uShS.value[i].set(1 / S.size, S.half * 2, c.far - c.near, this.raw && i < 2 ? 1 : 0);
    });
    U.uShK.value.x = n; this.fresh = true;
  }
  // Every frame, after the camera is in place. L = direction to the light, y = height of the ground by the bike, strength 0..1.
  update(cam, L, y, strength) {
    U.uShK.value.y = strength; const n = this.set.length; if (!n) return; this.turn++; _d.set(0, 0, -1).transformDirection(cam.matrixWorld); _d.y = 0; _d.normalize();
    _r.set(L.z, 0, -L.x).normalize(); _u.crossVectors(L, _r).normalize();
    for (let i = 0; i < n; i++) {
      const S = this.set[i], l = this.lights[i], sh = l.shadow; if (!this.fresh && i && n > 2 && this.turn % 2 === i - 1) continue;           // the two big ones take turns
      _c.set(cam.position.x + _d.x * S.ahead, y, cam.position.z + _d.z * S.ahead); const t = S.half * 2 / S.size, a = _c.dot(_r), e = _c.dot(_u); _c.addScaledVector(_r, Math.round(a / t) * t - a).addScaledVector(_u, Math.round(e / t) * t - e);   // whole pixels, so edges don't crawl
      l.target.position.copy(_c); l.position.copy(_c).addScaledVector(L, S.reach + S.half); l.target.updateMatrixWorld(); l.updateMatrixWorld(); sh.needsUpdate = true; sh.updateMatrices(l); U.uShM.value[i].copy(sh.matrix);
    }
    this.fresh = false;
  }
}

// float sunSoft(world, face normal, out how much stuff lies between here and the light in metres (0 = unknown or nothing))
export const SUNSOFT = /* glsl */`
uniform sampler2D uSd0; uniform sampler2D uSd1; uniform vec4 uShS[3];
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Four pixels side by side look at different spots (turn.x = angle, turn.y = 0..1 further out) and share what they found (quadMean, call it outside of any if): four times the samples, no speckles.
vec2 quadTurn() { vec2 f = floor(gl_FragCoord.xy), q = floor(f * 0.5), o = f - q * 2.0; float k = o.x + o.y * 2.0; return vec2(ign(q) * 6.2831853 + k * 1.5707963, (k + 0.5) * 0.25); }
float quadMean(float v) { vec2 o = 0.5 - mod(floor(gl_FragCoord.xy), 2.0); v = clamp(v + dFdx(v) * o.x, 0.0, 1.0); return clamp(v + dFdy(v) * o.y, 0.0, 1.0); }
vec2 vogel(float i, float n, vec2 a) { float r = sqrt((i + a.y) / n), t = i * 2.39996323 + a.x; return r * vec2(cos(t), sin(t)); }
#ifdef ALF_LIGHT
#define SH_BIAS 0.075
#else
#define SH_BIAS 0.012
#endif
#if LEVEL > 1
float shPick(int k, vec3 p) { return k == 0 ? textureLod(uSh0, p, 0.0) : k == 1 ? textureLod(uSh1, p, 0.0) : textureLod(uSh2, p, 0.0); }
float shOne(int k, vec3 w, vec3 n, float slope, inout float thick) {
  vec4 S = uShS[k]; float px = S.x * S.y; vec3 p = (uShM[k] * vec4(w + n * px * (1.2 + 1.6 * slope), 1.0)).xyz; if (!shIn(p)) return 1.0; p.z -= (SH_BIAS + px * 0.6) / S.z;
  vec2 a = quadTurn(); float wide = 1.3 * S.x;
  // the face we stand on goes on to all sides: how much nearer to the sun is it there? Without this every slope throws specks on itself
  mat4 M = uShM[k]; float nz = max(dot(n, uSunDir), 0.16); vec2 tilt = clamp(vec2(dot(n, vec3(M[0].x, M[1].x, M[2].x)), dot(n, vec3(M[0].y, M[1].y, M[2].y))) * S.y / nz, -4.0, 4.0) * S.y / S.z; float eps = (0.02 + px * 0.5) / S.z;
  if (S.w > 0.5) {                                                       // how far above is what throws the shadow? The further, the softer
    float seek = min((k == 0 ? 0.42 : 1.1) / S.y, 0.05), sum = 0.0, c = 0.0;
    for (int i = 0; i < 10; i++) { vec2 q = p.xy + (i == 0 ? vec2(0.0) : vogel(float(i), 10.0, a)) * seek; vec2 o = q - p.xy; float z = 1.0 - (k == 0 ? textureLod(uSd0, q, 0.0).r : textureLod(uSd1, q, 0.0).r); if (z > 0.0005 && z < p.z + min(dot(o, tilt), 0.0) - eps) { sum += z; c += 1.0; } }
    if (c < 0.5) return 1.0; float gap = (p.z - sum / c) * S.z; thick = max(thick, gap); wide = clamp(gap * 0.045 / S.y, 1.1 * S.x, k == 0 ? 26.0 * S.x : 14.0 * S.x);
  }
  float s = 0.0; for (int i = 0; i < 12; i++) { vec2 o = vogel(float(i), 12.0, a) * wide; s += shPick(k, vec3(p.xy + o, p.z + min(dot(o, tilt), 0.0))); } return s / 12.0;
}
float shEdge(int k, vec3 w) { vec2 p = abs((uShM[k] * vec4(w, 1.0)).xy * 2.0 - 1.0); return max(p.x, p.y); }
float sunSoft(vec3 w, vec3 n, out float thick) {
  thick = 0.0; float cl = cloudShade(w); if (uShK.x < 0.5) return cl; float slope = 1.0 - clamp(dot(n, uSunDir), 0.0, 1.0), e0 = shEdge(0, w), e1 = shEdge(1, w), e2 = shEdge(2, w), s, t = 0.0;
  if (e0 < 0.96) { s = shOne(0, w, n, slope, thick); if (e0 > 0.82) s = mix(s, shOne(1, w, n, slope, t), smoothstep(0.82, 0.96, e0)); }
  else if (e1 < 0.96) { s = shOne(1, w, n, slope, thick); if (e1 > 0.84) s = mix(s, shOne(2, w, n, slope, t), smoothstep(0.84, 0.96, e1)); }
  else s = mix(shOne(2, w, n, slope, thick), 1.0, smoothstep(0.86, 0.97, e2));
  return mix(1.0, s, uShK.y) * cl;
}
#elif LEVEL > 0
#ifndef CLOUD_AT
#define CLOUD_AT(w) cloudShade(w)
#endif
float sunSoft(vec3 w, vec3 n, out float thick) {
  thick = 0.0; float cl = CLOUD_AT(w); if (uShK.x < 0.5) return cl; vec4 S = uShS[0]; float px = S.x * S.y; vec3 p = (uShM[0] * vec4(w + n * px * (1.2 + 1.6 * (1.0 - clamp(dot(n, uSunDir), 0.0, 1.0))), 1.0)).xyz; if (!shIn(p)) return cl; p.z -= (SH_BIAS + px * 0.6) / S.z;
  float r = 1.35 * S.x, s = 0.25 * textureLod(uSh0, p, 0.0) + 0.1875 * (textureLod(uSh0, p + vec3(r, r * 0.4, 0.0), 0.0) + textureLod(uSh0, p + vec3(-r * 0.4, r, 0.0), 0.0) + textureLod(uSh0, p + vec3(-r, -r * 0.4, 0.0), 0.0) + textureLod(uSh0, p + vec3(r * 0.4, -r, 0.0), 0.0));
  vec2 q = abs(p.xy * 2.0 - 1.0); return mix(1.0, mix(s, 1.0, smoothstep(0.8, 0.97, max(q.x, q.y))), uShK.y) * cl;
}
#else
float sunSoft(vec3 w, vec3 n, out float thick) { thick = 0.0; return cloudShade(w); }
#endif
`;
