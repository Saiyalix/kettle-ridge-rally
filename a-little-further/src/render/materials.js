// The few materials of the whole world, with shared air: everything far away melts into the colour of the sky behind it.
import * as THREE from 'three';

// Shared by every material here (same objects, so setting .value once is enough).
export const U = {
  uTime: { value: 0 }, uWind: { value: 0.4 }, uNight: { value: 0 }, uFar: { value: 700 }, uDens: { value: 0.002 },
  uHazeA: { value: new THREE.Vector3(0.8, 0.9, 0.95) }, uHazeB: { value: new THREE.Vector3(1, 0.9, 0.7) }, uGlow: { value: new THREE.Vector2(1, 0) },
  uWet: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSkyMid: { value: new THREE.Vector3(0.5, 0.7, 0.9) }, uDay: { value: new THREE.Vector3(1, 1, 1) },
  uEye: { value: new THREE.Vector3() }, uBike: { value: new THREE.Vector3(0, 0, 0) },      // uBike: from the camera to the middle of the bike
  uFast: { value: 0 }, uGo: { value: new THREE.Vector4(0, 0, 1, 0) },      // uFast: 0 up to 80 km/h, 1 at 155. uGo: where the bike is (x, z of the drawing space), metres ridden, wind it makes 0..1
  uDir: { value: new THREE.Vector2(0, 1) },                                // which way it goes
};
export const setSrgb = (u, c) => u.value.set(c[0], c[1], c[2]);

export const HAZE = /* glsl */`
uniform float uFar; uniform float uDens; uniform vec3 uHazeA; uniform vec3 uHazeB; uniform vec2 uGlow;
vec3 hazeAt(vec3 dir) {
  vec2 h = dir.xz / max(length(dir.xz), 1e-4);
  float g = max(dot(h, uGlow), 0.0);
  return mix(uHazeA, uHazeB, g * g * 0.85);
}
float hazeAmount(float d) {
  float f = 1.0 - exp(-pow(d * uDens, 1.55));
  return max(f, smoothstep(uFar * 0.6, uFar * 0.97, d));
}`;
export const NOISE = /* glsl */`
float hsh(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.7); }
float vnoise(vec2 p, float wrap) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, wrap), b = mod(i + 1.0, wrap);
  return mix(mix(hsh(a), hsh(vec2(b.x, a.y)), f.x), mix(hsh(vec2(a.x, b.y)), hsh(b), f.x), f.y);
}`;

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

const DECL_V = /* glsl */`
varying vec3 vRay; varying float vTag; uniform float uTime; uniform float uWind;`;

// A Lambert material with our air, tags (see geo.js) and optional extra code.
export function lit(name, { sway = 0, vPars = '', vColor = '', vMove = '', vEnd = '', fPars = '', fColor = '', fEnd = '', fNormal = '', see = false, emissive = '', params = {} } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, ...params });
  m.name = name;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + DECL_V + vPars)
      .replace('#include <color_vertex>', /* glsl */`
        vColor = vec4(color.rgb, 1.0); vTag = color.a;
        #ifdef USE_INSTANCING_COLOR
          if ((vTag > 0.5 && vTag < 1.5) || vTag > 4.5) vColor.rgb *= instanceColor.rgb;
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
        ${vMove}`)
      .replace('#include <fog_vertex>', `vRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n${vEnd}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRay; varying float vTag; uniform float uTime; uniform float uNight; uniform vec3 uSkyMid; uniform float uWet;\n' + HAZE + NOISE + (see ? SEE : '') + fPars)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + (see ? '\nif (seeThrough(vRay)) discard;' : ''))
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + fNormal)
      .replace('#include <color_fragment>', `diffuseColor.rgb *= vColor.rgb;\n${fColor}`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        if (vTag < -0.5) { totalEmissiveRadiance += vTag < -1.5 ? diffuseColor.rgb * mix(0.55, 1.15, uNight) : vec3(1.0, 0.62, 0.24) * uNight * 1.1; if (vTag > -1.5) diffuseColor.rgb *= 1.0 - uNight * 0.7; }
        ${emissive}`)
      .replace('#include <fog_fragment>', /* glsl */`
        ${fEnd}
        { float hd = length(vRay); gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeAt(vRay), hazeAmount(hd)); }`);
  };
  m.customProgramCacheKey = () => 'alf-' + name;
  return m;
}

export function makeMaterials() {
  const M = {};
  M.solid = lit('solid', { see: true });
  M.plant = lit('plant', { sway: 0.012, see: true });
  M.grass = lit('grass', { sway: 0.1, vPars: 'uniform vec4 uGo; uniform vec2 uDir;', vMove: `
      #ifdef USE_INSTANCING
        if (uGo.w > 0.01) { vec2 r = swp - uGo.xy; float ds = length(r), al = dot(r, uDir); // the wind of the bike: grass beside and just behind it whips away
          float w = uGo.w * smoothstep(7.5, 1.5, abs(ds - 1.0)) * smoothstep(4.0, -1.0, al) * (0.8 + 0.35 * sin(uTime * 21.0 + swp.x * 2.1 + swp.y)); vec2 o = normalize(r + vec2(0.001)) * 0.55 + uDir * 0.6;
          transformed.xz += normalize((vec4(o.x, 0.0, o.y, 0.0) * instanceMatrix).xz + vec2(1e-4)) * w * position.y * 0.85; transformed.y *= 1.0 - 0.32 * w; }
        { float gd = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz); transformed *= 1.0 - smoothstep(62.0, 96.0, gd); }
      #endif` });
  M.sails = lit('sails', { params: { side: THREE.DoubleSide } });
  // Animals and people: aAnim = (walk phase, stride, nod, breathe)
  M.actor = lit('actor', { vPars: 'attribute vec4 aAnim;', vMove: /* glsl */`
      float lg = (vTag > 1.5 && vTag < 2.5) || (vTag > 4.5 && vTag < 5.5) ? 1.0 : (vTag > 2.5 && vTag < 3.5) || vTag > 5.5 ? -1.0 : 0.0;
      #ifdef USE_INSTANCING
      if (lg != 0.0) { float hip = 0.9; transformed.z += sin(aAnim.x) * aAnim.y * lg * max(hip - position.y, 0.0); transformed.y += abs(sin(aAnim.x)) * aAnim.y * 0.08; }
      if (vTag > 3.5 && vTag < 4.5) { transformed.y -= aAnim.z * position.z * 0.75; transformed.z -= aAnim.z * position.y * 0.12; }
      #endif` });
  M.ground = lit('ground', {
    params: { flatShading: true }, vPars: 'varying vec2 vG;', vEnd: 'vG = (modelMatrix * vec4(position, 1.0)).xz;',
    fPars: 'varying vec2 vG; uniform float uFast; uniform vec4 uGo; uniform vec2 uDir;',
    // the skirts under the tile edges are upright; where a hair of one shows, light it like the ground beside it
    fNormal: '{ vec3 gu = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; if (abs(dot(normal, gu)) < 0.08) normal = gu; }',
    fColor: /* glsl */`
      { float gd = length(vRay);
        float n1 = vnoise(vG / 4.0, 16.0), n2 = vnoise(vG / 0.8 + 3.7, 80.0);
        float near = 1.0 - smoothstep(14.0, 80.0, gd);
        diffuseColor.rgb *= 1.0 + (smoothstep(0.42, 0.58, n1) - 0.5) * 0.055 + (smoothstep(0.62, 0.68, n2) * 0.085 - smoothstep(0.34, 0.28, n2) * 0.075) * near * (1.0 - 0.7 * uFast);
        // fast: the ground close by runs into long strokes
        if (uFast > 0.01 && gd < 26.0) { vec2 p = vG - uGo.xy; float st = vnoise(vec2(dot(p, vec2(uDir.y, -uDir.x)) * 3.2 + 300.0, dot(p, uDir) * 0.16 + uGo.z * 0.16), 640.0); diffuseColor.rgb *= 1.0 + (st - 0.5) * 0.30 * uFast * (1.0 - smoothstep(7.0, 26.0, gd)); } }`,
  });
  M.road = lit('road', {
    vPars: 'attribute vec4 aRoad; attribute vec4 aKind; attribute vec3 aTop; attribute vec3 aVerge; varying vec4 vRoad; varying vec4 vKind; varying vec3 vTop; varying vec3 vVerge;',
    vEnd: 'vRoad = aRoad; vKind = aKind; vTop = aTop; vVerge = aVerge;',
    fPars: /* glsl */`
      varying vec4 vRoad; varying vec4 vKind; varying vec3 vTop; varying vec3 vVerge; uniform float uFast;
      float stripe(float x, float w) { float fw = max(fwidth(x), 1e-4); return clamp((w - abs(x)) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.4 * w / fw); }`,
    fColor: /* glsl */`
      { float d = vRoad.x, s = vRoad.y, hw = vRoad.z, mark = vRoad.w, gd = length(vRay);
        float loose = 1.0 - vKind.x, near = 1.0 - smoothstep(18.0, 90.0, gd);
        vec2 q = vec2(d, s);
        float nE = vnoise(vec2(s * 0.7, sign(d) * 7.0 + 9.0), 4096.0) - 0.5, nF = vnoise(q * vec2(2.6, 1.7) + 40.0, 4096.0), nP = vnoise(q * 9.0 + 11.0, 4096.0), nB = vnoise(q * vec2(0.9, 0.22) + 5.0, 4096.0);
        float fine = 1.0 - smoothstep(6.0, 26.0, gd);
        float blur = uFast * (1.0 - smoothstep(6.0, 24.0, gd)), nS = 0.5; if (blur > 0.01) { nS = vnoise(vec2(d * 8.0 + 900.0, s * 0.14), 4096.0); nP = mix(nP, 0.5 + (nS - 0.5) * 0.8, blur); }   // fast: stones and cracks run into strokes
        float edge = hw + nE * mix(0.12, 0.75, loose);
        float ea = max(fwidth(d), 0.03) + 0.10 * loose;
        float on = 1.0 - smoothstep(edge - ea, edge + ea, abs(d));
        vec3 top = vTop;
        // tarmac: quiet, a hair darker where wheels go, crisp warm-white lines
        float lane = min(abs(abs(d) - hw * 0.5 - 0.75), abs(abs(d) - hw * 0.5 + 0.75));
        vec3 tar = top * (1.0 - 0.05 * (1.0 - smoothstep(0.2, 0.6, lane)) + (step(0.72, nF) * 0.035 - step(nF, 0.25) * 0.03) * near);
        tar *= 1.0 - uWet * 0.28; tar *= 1.0 + (nS - 0.5) * 0.24 * blur;
        float dash = smoothstep(0.0, max(fwidth(s), 0.02), abs(mod(s, 9.0) - 4.5) - 1.5);
        float ln = max(stripe(d, 0.085) * (1.0 - dash), stripe(abs(d) - hw + 0.34, 0.075)) * mark;
        tar = mix(tar, vec3(0.93, 0.89, 0.76), ln * 0.92);
        // gravel: two pale wheel tracks, pebbly in between
        float rut = 1.0 - smoothstep(0.22, 0.62, abs(abs(d + nE * 0.25) - 1.05));
        vec3 gra = top * (0.95 + 0.11 * rut + (nB - 0.5) * 0.07 + (smoothstep(0.66, 0.74, nP) * 0.10 - smoothstep(0.32, 0.24, nP) * 0.09) * fine * (1.0 - rut * 0.6));
        // dirt and sand: darker ruts, a grassy crown on dirt
        vec3 dir = top * (1.05 - 0.12 * rut + (nB - 0.5) * 0.08 + (step(0.74, nP) * 0.09 - step(nP, 0.24) * 0.08) * fine);
        // snow: packed blue tracks
        vec3 sno = top * mix(vec3(1.06), vec3(0.86, 0.92, 0.97), rut) * (1.0 + (nF - 0.5) * 0.05 * near);
        vec3 col = tar * vKind.x + gra * vKind.y + dir * vKind.z + sno * vKind.w;
        col *= 1.0 - uWet * 0.14 * loose; col *= 1.0 + (nS - 0.5) * 0.18 * blur * loose;
        float ve = hw + 0.62 + (vnoise(vec2(s * 0.45 + 60.0, sign(d) * 5.0 + 9.0), 4096.0) - 0.5) * 1.0 + (nE * 0.5);
        vec3 land = mix(diffuseColor.rgb, vVerge * (1.0 + (step(0.7, nP) * 0.08 - step(nP, 0.27) * 0.07) * fine), 1.0 - smoothstep(ve - max(fwidth(d), 0.09), ve + max(fwidth(d), 0.09), abs(d)));
        diffuseColor.rgb = mix(land, col, on); }`,
    fEnd: /* glsl */`
      { float ex = abs(vRoad.x) - vRoad.z, gn = uNight * (0.55 + 0.45 * (1.0 - vKind.x)); // moonlight along the edge of the road, so you see where it goes
        gl_FragColor.rgb += vec3(0.10, 0.135, 0.19) * gn * mix(0.30, 1.15, smoothstep(6.0, 40.0, length(vRay))) * smoothstep(-0.42, -0.04, ex) * smoothstep(0.42, 0.02, ex); }
      { float hw = vRoad.z, on = step(abs(vRoad.x), hw) * vKind.x * uWet; vec3 vd = normalize(vRay); float fr = pow(1.0 - clamp(-vd.y, 0.0, 1.0), 5.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeAt(vRay), on * fr * 0.5); }`,
    params: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 },
  });
  // Mud, holes, tyre marks: lies on the road. Alpha comes from the tag slot of the colour.
  M.patch = lit('patch', { params: { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 },
    vColor: 'vTag = 0.0; vPA = color.a;', vPars: 'varying float vPA; attribute vec2 aP; varying vec2 vP;', vEnd: 'vP = aP;', fPars: 'varying float vPA; varying vec2 vP;',
    fColor: `{ float n = vnoise(vP * 1.6, 512.0); diffuseColor.a = smoothstep(0.36, 0.5, vPA + (n - 0.5) * 0.35); diffuseColor.rgb *= 0.9 + 0.2 * step(0.55, vnoise(vP * 3.1 + 9.0, 512.0)) ; }` });
  M.water = waterMaterial(false); M.water.side = THREE.DoubleSide;
  M.puddle = waterMaterial(true);
  M.glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  return M;
}

function waterMaterial(patch) {
  const m = new THREE.ShaderMaterial({
    name: patch ? 'puddle' : 'water', transparent: patch, depthWrite: !patch,
    polygonOffset: patch, polygonOffsetFactor: -5, polygonOffsetUnits: -10,
    uniforms: { ...U, uDeep: { value: new THREE.Vector3(0.15, 0.55, 0.65) }, uShallow: { value: new THREE.Vector3(0.5, 0.85, 0.8) }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uSunCol: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: /* glsl */`
      varying vec3 vRay; varying vec2 vW; varying vec4 vC;
      attribute vec4 color;
      void main() {
        #ifdef USE_INSTANCING
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec4 w = modelMatrix * vec4(position, 1.0);
        #endif
        vec4 mv = viewMatrix * w; vRay = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; vW = w.xz; vC = color;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vRay; varying vec2 vW; varying vec4 vC;
      uniform float uTime; uniform float uNight; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uLight; uniform vec3 uSunCol; uniform vec3 uSkyMid; uniform vec3 uSunDir;
      ${HAZE}${NOISE}
      void main() {
        vec3 vd = normalize(vRay); float d = length(vRay), fr = pow(1.0 - clamp(-vd.y, 0.0, 1.0), 4.0);
        float edge = 1.0; vec3 deep = uDeep;
        ${patch ? `
        float n0 = vnoise(vW * 1.3 + 5.0, 1024.0); float a = smoothstep(0.38, 0.46, vC.a + (n0 - 0.5) * 0.3); if (a < 0.01) discard;
        float rim = 1.0 - smoothstep(0.46, 0.62, vC.a + (n0 - 0.5) * 0.3);
        vec3 base = mix(vC.rgb, vec3(1.0), 0.0) * uLight; vec3 sky = mix(hazeAt(vRay), uSkyMid, 0.35);
        vec3 col = mix(base, sky, clamp(0.28 + fr * 0.8, 0.0, 0.92));
        float gl = smoothstep(0.70, 0.74, vnoise(vW * vec2(1.7, 0.9) + uTime * 0.25, 1024.0)); col += gl * 0.10 * uLight;
        col = mix(col, vC.rgb * uLight * 0.72, rim * 0.6);
        ` : `
        float a = 1.0;
        // long, flat, painted wave strokes that thin out with distance
        vec2 p = vW + vec2(sin(vW.y * 0.07 + uTime * 0.3) * 1.4, 0.0);
        float w1 = vnoise(p * vec2(0.10, 0.42) + vec2(uTime * 0.10, uTime * 0.32), 1024.0), w2 = vnoise(p * vec2(0.022, 0.06) - uTime * 0.03, 1024.0);
        vec3 col = mix(uDeep, uShallow, clamp(vC.r, 0.0, 1.0)) * uLight;
        col = mix(col, uSkyMid, 0.16 + fr * 0.55);
        float nr = 1.0 - smoothstep(60.0, 420.0, d);
        col = mix(col, mix(col, vec3(1.0) * uLight, 0.45), smoothstep(0.66, 0.70, w1) * (0.25 + 0.45 * nr));
        col *= 0.94 + 0.10 * w2;
        // foam where it meets the land
        float fo = smoothstep(0.80, 0.86, vC.r + 0.10 * sin(uTime * 0.8 + w2 * 9.0)); col = mix(col, vec3(0.98, 0.99, 0.96) * uLight, fo * 0.85);
        // the road of light under the sun or moon
        vec3 h = normalize(uSunDir - vd); float gl = pow(max(h.y, 0.0), 160.0); float sp = smoothstep(0.60, 0.70, w1 * 0.7 + 0.5 * vnoise(vW * vec2(0.5, 1.4) + uTime * 0.7, 1024.0));
        col += uSunCol * gl * (0.25 + sp * 1.1);
        `}
        col = mix(col, hazeAt(vRay), hazeAmount(d));
        gl_FragColor = vec4(col, a);
      }`,
  });
  return m;
}
