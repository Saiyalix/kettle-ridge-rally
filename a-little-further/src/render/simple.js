// The shaders of the lowest level ("Smoothest"): light, air and screen colours are worked out per corner, a dot on the screen only reads one
// or two bits of relief and multiplies. Several times lighter than the other levels, with the same colours. Used by materials.js. Owner: graphics.
import { TONE } from './light.js';

// Behind everything else in the vertex shader. Needs LIGHT (lightUp) from materials.js, compiled with VLIT: no lamps, no shade of the bike.
export const LIT_V = both => /* glsl */`
${TONE}
vec3 screen(vec3 c, float h) {               // light -> what arrives at the eye -> screen colour
  c = mix(c, hazeAt(vRay), h);
  #ifdef TONED
    c = toneGrade(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(0.41666)) - 0.055, step(0.0031308, c));
  #endif
  return c;
}
void setN() { N = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz); ${both ? 'if (dot(N, vRay) > 0.0) N = -N;' : ''} gN = N; }
`;
export const LIT_F = /* glsl */`
#ifdef TONED
  #define FAC(f) sqrt(max(f, 0.0))
  vec3 more(vec3 c, vec3 a) { a *= max(uGrade[0].x, 0.01) * 1.3; return sqrt(c * c + a / (1.0 + a * 0.45)); }      // extra light on top of a screen colour
#else
  #define FAC(f) max(f, 0.0)
  vec3 more(vec3 c, vec3 a) { return c + a; }
#endif
bool lampsOn() { return uHeadP.w > 0.001 || uLampP[0].w > 1.5; }
vec4 rel(float layer, vec2 uv) { return texture(uDet, vec3(uv, layer)); }
uniform highp sampler3D uNoise3;
float wide(vec2 p) { return texture(uNoise3, vec3(p, 0.37)).g; }         // soft patches, one read
`;

// Everything that is not land or road.
export const THING = {
  pars: 'varying vec4 vLit; varying float vRel; flat varying vec3 vU; flat varying vec3 vV; varying float vUp;',
  vert: far => /* glsl */`
    { setN(); float d = length(vRay); sRough = vSA.z; sMetal = vSA.w; sSoft = vSB.y; sAO = vAO; vec3 col = vColor.rgb, emi = vec3(0.0);
      if (vTag < -0.5) { emi = vTag < -1.5 ? col * mix(0.7, 2.6, uNight) : vec3(1.0, 0.52, 0.16) * uNight * 1.9; if (vTag > -1.5) col *= 1.0 - uNight * 0.7; }
      float amb; vLit = vec4(screen(lightUp(col, emi, amb), hazeFor(vRay)), vAO);
      vRel = uDetOn * (1.0 - smoothstep(${far}, d)) * min(vSA.y * 1.2, 1.0); vUp = smoothstep(uFar * 0.64, uFar * 0.90, d) * smoothstep(0.012, 0.04, vRay.y / d);
      vec3 a = abs(normal); float gr = vSB.z;                                // from which side the relief is laid on, and which way the grain runs
      if (a.y > a.x && a.y > a.z) { if (gr > 1.5 || (gr < 0.5 && a.z >= a.x)) { vU = vec3(1.0, 0.0, 0.0); vV = vec3(0.0, 0.0, 1.0); } else { vU = vec3(0.0, 0.0, 1.0); vV = vec3(1.0, 0.0, 0.0); } }
      else if (a.x > a.z) { vU = vec3(0.0, 0.0, 1.0); vV = vec3(0.0, 1.0, 0.0); if (gr > 1.5) { vU = vec3(0.0, 1.0, 0.0); vV = vec3(0.0, 0.0, 1.0); } }
      else { vU = vec3(1.0, 0.0, 0.0); vV = vec3(0.0, 1.0, 0.0); if (gr > 0.5 && gr < 1.5) { vU = vec3(0.0, 1.0, 0.0); vV = vec3(1.0, 0.0, 0.0); } }
      vU *= vSA.x; vV *= vSA.x; }`,
  frag: see => /* glsl */`
      ${see ? `if (seeThrough(vRay)) discard;
      if (vUp > 0.0 && vUp > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard;` : ''}
      float f = 1.0; if (vRel > 0.01) { vec4 t = rel(vSB.x, vec2(dot(vMp, vU), dot(vMp, vV))); f += ((t.w - 0.45) * 0.42 + (t.z - 0.55) * 0.45) * vRel; }
      vec3 c = vLit.rgb * FAC(f);
      if (lampsOn()) { vec3 n = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz), a = vColor.rgb * f; c = more(c, mix(a, vec3(dot(a, vec3(0.3, 0.55, 0.15))), 0.4) * lampsIn(vRay + cameraPosition, n, 0.2 + vSB.y) * mix(1.0, vLit.a, 0.5)); }
      gl_FragColor = vec4(c, 1.0);`,
};

// The land. One wide look at the relief for patches, one near look at whatever there is most of.
const LANDF = L => /* glsl */`
varying vec2 vG; varying vec4 vMat; varying vec3 vLit; uniform float uFast; uniform vec4 uGo; uniform vec2 uDir;
float relief(vec3 w, float verge, float gd, float big, vec3 n, bool flat_) {
  float gr = max(1.0 - w.x - w.y - w.z, 0.0), f = 1.0 + (big - 0.5) * mix(0.30, 0.12, w.z), k = uDetOn * (1.0 - smoothstep(45.0, 100.0, gd));
  if (k > 0.01) {
    float r = (big - 0.5) * 0.7, best = gr + 0.12, lay = ${L.grass}, amt = 0.25 + 0.75 * (1.0 - smoothstep(14.0, 46.0, gd)); vec2 uv = vG * ${(850 / 1024).toFixed(9)}, s = vec2(0.46, 0.45), h = vec2(0.10, 0.30);       // s: how much light and dark, around which middle. h: how much darker in the holes
    if (verge * 1.1 + r > best) { best = verge * 1.1 + r; lay = ${L.gravel}; uv = vG * 1.125; s = vec2(0.34, 0.47); h = vec2(0.20, 0.35); amt = 1.0; }
    if (w.y + r > best) { best = w.y + r; lay = ${L.sand}; uv = vG * ${(427 / 1024).toFixed(9)}; s = vec2(0.36, 0.5); h = vec2(0.0, 1.0); amt = 1.0; }
    if (w.z + r > best) { best = w.z + r; lay = ${L.snow}; uv = vG * 0.5; s = vec2(0.14, 0.5); h = vec2(0.0, 1.0); amt = 1.0; }
    if (!flat_ && w.x * 1.15 + r > best) { lay = ${L.rock}; vec3 a = abs(n), p = vec3(vG.x, vRay.y + cameraPosition.y, vG.y); uv = (a.y > 0.62 ? p.xz : a.x > a.z ? p.zy : p.xy) * ${(394 / 1024).toFixed(9)}; s = vec2(0.60, 0.5); h = vec2(0.20, 0.5); amt = 1.0; }
    vec4 t = rel(lay, uv); f *= 1.0 + ((t.w - s.y) * s.x - h.x * (1.0 - smoothstep(0.05, h.y, t.z))) * amt * k * (1.0 - 0.6 * uFast * (1.0 - smoothstep(8.0, 30.0, gd)));
  }
  if (uFast > 0.01 && gd < 26.0) { vec2 p = vG - uGo.xy; f *= 1.0 + (vnoise(vec2(dot(p, vec2(uDir.y, -uDir.x)) * 3.2 + 300.0, dot(p, uDir) * 0.16 + uGo.z * 0.16), 640.0) - 0.5) * 0.30 * uFast * (1.0 - smoothstep(7.0, 26.0, gd)); }   // fast: the ground close by runs into strokes
  return f;
}
float underBike() { vec2 p = vG - uFoot.xy; if (uFootY.y < 0.01 || dot(p, p) > 6.0) return 1.0; return mix(1.0, footShade(vRay + cameraPosition), 0.75); }
`;
const LANDV = /* glsl */`
vec3 patches(vec3 col, vec3 w) {              // lush here, dry there
  float gr = max(1.0 - w.x - w.y - w.z, 0.0), n2 = vnoise(vG / 16.0 + 3.0, 64.0), n3 = vnoise(vG / 32.0 + 17.0, 32.0);
  return col * (1.0 + (n2 - 0.5) * 0.14) * mix(vec3(1.0), mix(vec3(0.84, 0.97, 0.86), vec3(1.08, 1.0, 0.86), smoothstep(0.25, 0.75, n3 * 0.6 + n2 * 0.4)), gr * 0.8) * (1.0 - uWet * 0.22 * (1.0 - w.z));
}
vec3 lightOn(vec3 col, float rough, float h) { float amb; sRough = rough; return screen(lightUp(col, vec3(0.0), amb), h); }`;

export const LAND0 = L => ({
  pars: 'attribute vec4 aMat; varying vec2 vG; varying vec4 vMat; varying vec3 vLit;', fPars: LANDF(L), vFun: LANDV,
  vert: 'vG = (modelMatrix * vec4(position, 1.0)).xz; vMat = aMat; setN(); vColor.rgb = patches(vColor.rgb, aMat.rgb); vLit = lightOn(vColor.rgb, 0.93, hazeFor(vRay));',
  frag: /* glsl */`
      float gd = length(vRay), big = gd < 420.0 ? wide(vG / 32.0) : 0.5; vec3 n = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz); float f = relief(vMat.rgb, 0.0, gd, big, n, false);
      vec3 c = vLit * FAC(f * underBike()); if (lampsOn()) { vec3 a = vColor.rgb * f; c = more(c, mix(a, vec3(dot(a, vec3(0.3, 0.55, 0.15))), 0.4) * lampsIn(vRay + cameraPosition, n, 0.2)); }
      gl_FragColor = vec4(c, 1.0);`,
});

// The road: the same recipe as on the other levels with one look per surface and no cracks. Its own colour, the verge and the paint are lit at the corners too.
export const ROAD0 = L => ({
  pars: 'attribute vec4 aRoad; attribute vec4 aKind; attribute vec4 aTop; attribute vec3 aVerge; attribute vec4 aMat; varying vec4 vRoad; varying vec4 vKind; varying vec4 vTop; varying vec2 vG; varying vec4 vMat; varying vec3 vLit; varying vec3 vLitTop; varying vec3 vLitVerge; varying vec3 vPaint;', vFun: LANDV,
  vert: `vRoad = aRoad; vKind = aKind; vTop = aTop; vMat = aMat; vG = (modelMatrix * vec4(position, 1.0)).xz; setN(); { float h = hazeFor(vRay); vColor.rgb = patches(vColor.rgb, aMat.rgb);
      vLit = lightOn(vColor.rgb, 0.93, h); vLitVerge = lightOn(patches(aVerge, aMat.rgb), 0.93, h); vLitTop = lightOn(aTop.rgb, 0.9, h); vPaint = lightOn(vec3(0.90, 0.86, 0.74), 0.9, h); }`,
  fPars: LANDF(L) + /* glsl */`
varying vec4 vRoad; varying vec4 vKind; varying vec4 vTop; varying vec3 vLitTop; varying vec3 vLitVerge; varying vec3 vPaint;
float stripe(float x, float w) { float fw = max(fwidth(x), 1e-4); return clamp((w - abs(x)) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.4 * w / fw); }`,
  frag: /* glsl */`
      float d = vRoad.x, s = vRoad.y, hw = vRoad.z, mark = vRoad.w, ad = abs(d), gd = length(vRay), loose = 1.0 - vKind.x, near = 1.0 - smoothstep(18.0, 90.0, gd), big = wide(vG / 32.0);
      float nE = vnoise(vec2(s * 0.7, sign(d) * 7.0 + 9.0), 4096.0) - 0.5, edge = hw + nE * mix(0.12, 0.75, loose), ea = max(fwidth(d), 0.03) + 0.10 * loose, on = 1.0 - smoothstep(edge - ea, edge + ea, ad), ve = hw + 0.62 + nE * 0.9, vg = 1.0 - smoothstep(ve - 0.28, ve + 0.42, ad);
      vec2 q = vec2(d, s); vec3 n = vec3(0.0, 1.0, 0.0), c = vec3(0.0), a = vec3(0.0); float wetK = 0.0, under = underBike();
      if (on < 0.999) { float f = relief(vMat.rgb, vg * (1.0 - vMat.b), gd, big, n, true); c = mix(vLit, vLitVerge, vg) * FAC(f); a = vColor.rgb * f; }
      if (on > 0.001) {
        float k = uDetOn * (1.0 - smoothstep(35.0, 85.0, gd)), blur = uFast * (1.0 - smoothstep(6.0, 24.0, gd)), nS = 0.5, f, h, rut = 1.0 - smoothstep(0.22, 0.66, abs(ad + nE * 0.25 - 1.05)), ln = 0.0; if (blur > 0.01) nS = vnoise(vec2(d * 8.0 + 900.0, s * 0.14), 4096.0);
        if (vKind.x > 0.5) {
          float lane = min(abs(ad - hw * 0.5 - 0.75), abs(ad - hw * 0.5 + 0.75)), pol = 1.0 - smoothstep(0.15, 0.65, lane), cell = floor(s / 17.0), r1 = hsh(vec2(mod(cell, 512.0), 3.0)), patch_ = 0.0, seam = 0.0;
          if (r1 < 0.30) { float r2 = hsh(vec2(mod(cell, 512.0), 11.0)); vec2 pc = vec2((r2 - 0.5) * hw * 1.1, (cell + 0.3 + 0.4 * r1) * 17.0), pd = abs(q - pc) - vec2(0.5 + 0.9 * r2, 1.0 + 3.4 * fract(r1 * 7.0)); float pe = max(pd.x, pd.y), px = max(fwidth(pe), 0.004); patch_ = 1.0 - smoothstep(-px, px, pe); seam = (1.0 - smoothstep(0.02, 0.03 + px, abs(pe))) * min(1.0, 0.03 / px); }
          vec4 t = rel(${L.asphalt}, q * 0.8333); float amp = k * (1.0 - 0.75 * blur); h = t.z;
          f = (1.0 - 0.07 * pol + (big - 0.5) * 0.10 * near) * (1.0 - 0.17 * patch_) * (1.0 + ((t.w - 0.42) * 0.62 + (t.z - 0.55) * 0.25) * amp * (1.0 - 0.45 * pol)) * (1.0 - 0.38 * seam) * (1.0 - 0.18 * smoothstep(0.4, 0.1, t.z) * amp) * (1.0 + (nS - 0.5) * 0.24 * blur);
          ln = max(stripe(d, 0.085) * (1.0 - smoothstep(0.0, max(fwidth(s), 0.02), abs(mod(s, 9.0) - 4.5) - 1.5)), stripe(ad - hw + 0.34, 0.075)) * mark * (1.0 - 0.7 * patch_) * mix(1.0, smoothstep(0.05, 0.42, t.z + (big - 0.30) * 0.9), 0.75 * near) * 0.92;
          if (uWet > 0.01) { float pud = smoothstep(0.45, 0.57, wide(q * vec2(0.11, 0.027)) * 0.55 + (1.0 - t.z) * 0.18 * k + 0.24 * smoothstep(0.7, 0.05, lane) + (1.0 - smoothstep(0.0, 0.9, hw - ad)) * 0.10) * uWet; f *= 1.0 - uWet * 0.42 - 0.12 * pud; wetK = mix(uWet * 0.66, 0.95, pud); }
        } else if (vKind.w > 0.5) {
          vec4 t = rel(${L.snow}, q * 0.5); float tr = rut * (0.8 + 0.2 * big), print = (step(0.45, fract(s * 9.0 + (d > 0.0 ? 0.0 : 0.5) + floor(d * 11.0) * 0.5)) - 0.5) * tr * (1.0 - smoothstep(6.0, 16.0, gd)); h = t.z;
          f = mix(1.05, 0.89, tr) * (1.0 + (t.z - 0.5) * 0.16 * k * (1.0 - 0.6 * blur) + print * 0.05);
        } else {
          float gr = vKind.y, sa = vTop.w; vec4 t = gr > 0.5 ? rel(${L.gravel}, q * 1.125) : sa > 0.5 ? rel(${L.sand}, q * 0.4167) : rel(${L.soil}, q * 1.05); float press = rut * (gr > 0.5 ? 0.74 : 0.5), amp = k * (1.0 - 0.7 * blur) * (1.0 - press); h = t.z;
          f = (gr > 0.5 ? 0.91 + 0.17 * rut : 1.05 - 0.15 * rut) * (1.0 + (big - 0.5) * 0.12) * (1.0 + ((t.w - 0.45) * 0.72 + (t.z - 0.42) * 0.62) * amp) * (1.0 - (gr > 0.5 ? 0.16 : 0.34) * smoothstep(0.35, 0.05, t.z) * amp) * (1.0 + (nS - 0.5) * 0.18 * blur);
          float wet = uWet * (1.0 - sa); if (wet > 0.01) { float pud = smoothstep(0.52, 0.66, wide(q * vec2(0.11, 0.027)) * 0.5 + rut * 0.34 + (0.5 - h) * 0.25) * wet; f *= 1.0 - 0.36 * wet - 0.12 * pud; wetK = pud * 0.95; }
        }
        float e2 = clamp(on + (h - 0.5) * 0.9 * loose * (1.0 - abs(on * 2.0 - 1.0)), 0.0, 1.0); vec3 top = mix(vLitTop * FAC(f), vPaint * FAC(0.5 + 0.5 * f), ln);
        if (wetK > 0.01) { float up = max(-vRay.y / gd, 0.0), fr = 1.0 - up; fr *= fr; top = more(top, uSkyMid * (0.05 + 0.5 * fr * fr) * wetK); }
        c = mix(c, top, e2); a = mix(a, mix(vTop.rgb * f, vec3(0.90, 0.86, 0.74), ln), e2);
      }
      c *= FAC(under); if (lampsOn()) c = more(c, mix(a, vec3(dot(a, vec3(0.3, 0.55, 0.15))), 0.4) * lampsIn(vRay + cameraPosition, n, 0.2));
      if (uNight > 0.01) { float ex = ad - hw; c = more(c, vec3(0.030, 0.043, 0.070) * uNight * (0.55 + 0.45 * loose) * mix(0.30, 1.15, smoothstep(6.0, 40.0, gd)) * smoothstep(-0.42, -0.04, ex) * smoothstep(0.42, 0.02, ex)); }      // moonlight along the edge
      gl_FragColor = vec4(c, 1.0);`,
});
