// The fine relief of everything: one texture array, a repeating square per surface kind (surf.js), drawn once at the start by the graphics card.
// r, g = slope of the surface across and up (0.5 = flat, full range +-SLOPE), b = height (stones up, joints down), a = lighter or darker, bit by bit.
// Everything repeats without a seam. In a square "up" is the grain: bark, planks, brushed metal and straw run that way.
import * as THREE from 'three';
import { SURF_NAMES } from './surf.js';

export const SIZE = 256, SLOPE = 1.6;
const FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform int uK; uniform vec2 uM;      // uM: metres of the square, relief in metres
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.7); }
vec2 h2(vec2 p) { return vec2(h1(p + 0.37), h1(p * 1.31 + 17.9)); }
// value noise and cells on a grid of n squares that repeats
float vn(vec2 p, vec2 n) { p *= n; vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); vec2 a = mod(i, n), b = mod(i + 1.0, n); return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
float fbm(vec2 p, vec2 n) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p + float(i) * 0.137, n); n *= 2.0; a *= 0.5; } return s / 0.97; }
// nearest and second nearest point, and the number of the nearest cell
vec3 cell(vec2 p, vec2 n, float jit) { p *= n; vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = mod(i + o, n), q = o + 0.5 + (h2(c) - 0.5) * jit - f; float d = dot(q, q); if (d < a) { b = a; a = d; id = h1(c + 5.3); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
float bump(float d, float r) { return sqrt(max(0.0, 1.0 - d * d / (r * r))); }
// leaves, blades, needles: many small strokes, the highest one wins. Returns height, tone.
vec2 strokes(vec2 p, vec2 n, vec2 size, float turn, float lean) {
  vec2 q = p * n, i = floor(q), f = fract(q), best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = mod(i + o, n), r = h2(c + 2.7); float an = (h1(c + 9.1) - 0.5) * turn, z = h1(c + 21.7); vec2 d = f - o - r; d = vec2(cos(an) * d.x + sin(an) * d.y, cos(an) * d.y - sin(an) * d.x) / size;
    d.x *= 1.0 + 0.8 * d.y * d.y; float e = max(0.0, 1.0 - dot(d, d)); if (e > 0.0) { float hh = z * 0.75 + 0.25 * sqrt(e) + lean * d.y * 0.15 - 0.10 * smoothstep(0.25, 0.0, abs(d.x)); if (hh > best.x) best = vec2(hh, z); } }
  return best;
}
// height 0..1 and tone 0..1 at a point
vec2 surf(vec2 p) {
  float n = 0.0, t = 0.5;
  if (uK == 0) { n = 0.5 + 0.35 * (fbm(p, vec2(6.0)) - 0.5) + 0.2 * (vn(p, vec2(48.0)) - 0.5); t = fbm(p + 0.4, vec2(4.0)); }
  else if (uK == 1) { float w = (fbm(p, vec2(4.0, 2.0)) - 0.5) * 0.16; vec3 c = cell(p + vec2(w, 0.0), vec2(9.0, 2.0), 0.85); float r = smoothstep(0.02, 0.35, c.y - c.x); n = r * (0.62 + 0.25 * c.z) + 0.22 * fbm(p, vec2(24.0, 6.0)); t = 0.35 + 0.4 * r * c.z + 0.3 * fbm(p, vec2(12.0)); }           // bark
  else if (uK == 2) { vec2 a = strokes(p, vec2(9.0), vec2(0.78, 0.95), 6.28, 1.0), b = strokes(p + 0.31, vec2(15.0), vec2(0.72, 0.9), 6.28, 1.0); n = max(a.x, b.x * 0.72); t = a.x > b.x * 0.72 ? a.y : b.y * 0.7; }          // leaves
  else if (uK == 3) { vec2 a = strokes(p, vec2(38.0, 15.0), vec2(0.27, 1.05), 1.7, 1.4), b = strokes(p + 0.23, vec2(47.0, 20.0), vec2(0.28, 1.0), 2.3, 1.4); float k = smoothstep(0.30, 0.62, fbm(p + 0.3, vec2(9.0, 5.0))); n = max(a.x, b.x * 0.8) * (0.35 + 0.65 * k); t = mix(a.y, b.y, 0.4) * (0.45 + 0.65 * k); }        // fine, in twigs with dark gaps: needles
  else if (uK == 4) { vec2 a = strokes(p, vec2(17.0, 15.0), vec2(0.24, 0.85), 6.28, 1.2), b = strokes(p + 0.19, vec2(23.0, 21.0), vec2(0.24, 0.85), 6.28, 1.2); float f = fbm(p, vec2(5.0)); n = max(a.x, b.x * 0.85) * (0.6 + 0.6 * f); t = mix(0.2, 0.75, max(a.x, b.x)) * (0.7 + 0.6 * f); }   // grass from above
  else if (uK == 5 || uK == 6) { float k = uK == 6 ? 6.0 : 3.0, i = floor(p.x * k), f = fract(p.x * k), r = h1(vec2(i, 3.0)), e = min(f, 1.0 - f) / k; vec2 q = vec2(p.x + r * 0.7, p.y + r); float w = (vn(q, vec2(6.0, 1.0)) - 0.5) * 0.13;
    float g = vn(vec2(q.x + w, q.y), vec2(48.0, 2.0)) * 0.55 + vn(vec2(q.x + w * 1.6, q.y), vec2(96.0, 3.0)) * 0.45, kn = 1.0 - smoothstep(0.0, 0.055, length((q - vec2(0.5 + r * 0.3, floor(q.y) + 0.5)) * vec2(1.0, 0.55)));
    n = 0.62 + 0.26 * (g - 0.5) - 0.2 * kn; t = 0.35 + 0.35 * r + 0.4 * (g - 0.5) - 0.3 * kn;
    if (uK == 6) { float y = p.y + h1(vec2(i, 8.0)), j = abs(fract(y) - 0.5) ; n = mix(0.0, n + 0.10 * (r - 0.5), smoothstep(0.004, 0.012, e) * smoothstep(0.0025, 0.009, j)); } else t = 0.5 + (t - 0.5) * 0.7; }        // sawn wood, planks
  else if (uK == 7) { vec2 q = p + (vec2(vn(p, vec2(7.0)), vn(p + 0.5, vec2(7.0))) - 0.5) * 0.05; float R = 6.0, r = floor(q.y * R); float o = h1(vec2(mod(r, R), 4.0)); float N = 3.0 + floor(h1(vec2(mod(r, R), 13.0)) * 2.99), x = q.x * N + o; float c = mod(floor(x), N), fx = fract(x), sp = 0.32 * (h1(vec2(c, mod(r, R) + 7.0)) - 0.5); float id = h1(vec2(c * 1.7, mod(r, R)));
    vec2 e = vec2(min(fx, 1.0 - fx) / N, min(fract(q.y * R), 1.0 - fract(q.y * R)) / R); float d = min(e.x, e.y) - 0.5 * max(0.0, 0.025 - max(e.x, e.y)); float b = smoothstep(0.004, 0.034, d + 0.008 * (fbm(p, vec2(16.0)) - 0.5)); n = b * (0.62 + 0.3 * id + sp * 0.2) + 0.2 * (fbm(p, vec2(12.0)) - 0.5) * b; t = mix(0.12, 0.35 + 0.5 * id, b); }        // stacked stones
  else if (uK == 8) { float a = fbm(p, vec2(3.0)), r = 1.0 - abs(2.0 * fbm(p + 0.3, vec2(4.0)) - 1.0), l = fbm(p + vec2(0.0, a * 0.2), vec2(2.0, 11.0)); vec3 c = cell(p + (a - 0.5) * 0.12, vec2(4.0), 0.9); n = 0.40 * a + 0.24 * l + 0.24 * smoothstep(0.0, 0.16, c.y - c.x) + 0.18 * c.z + 0.12 * vn(p, vec2(64.0)); t = 0.25 + 0.5 * l + 0.25 * c.z - 0.2 * r * r; }      // rock
  else if (uK == 9) { n = 0.5 + 0.6 * (fbm(p, vec2(9.0)) - 0.5) + 0.12 * (vn(p, vec2(80.0)) - 0.5); t = fbm(p + 0.2, vec2(3.0)); }     // plaster
  else if (uK == 10) { float R = 8.0, r = floor(p.y * R), x = p.x * 4.0 + 0.5 * mod(r, 2.0), fx = fract(x), fy = fract(p.y * R), id = h1(vec2(mod(floor(x), 4.0), r)); vec2 e = vec2(min(fx, 1.0 - fx) / 4.0, min(fy, 1.0 - fy) / R); float b = smoothstep(0.004, 0.013, min(e.x, e.y) + 0.004 * (fbm(p, vec2(24.0)) - 0.5)); n = b * (0.75 + 0.12 * id) + 0.18 * (fbm(p, vec2(20.0)) - 0.5); t = mix(0.75, 0.15 + 0.55 * id, b); }          // brick
  else if (uK == 11) { float R = 6.0, r = floor(p.y * R), fy = fract(p.y * R), x = p.x * 6.0 + 0.5 * mod(r, 2.0), fx = fract(x), id = h1(vec2(mod(floor(x), 6.0), r)); float e = min(fx, 1.0 - fx), cv = 1.0 - pow(abs(fx * 2.0 - 1.0), 3.0) * 0.5; n = (0.95 - 0.65 * fy) * cv * smoothstep(0.0, 0.05, e) + 0.1 * id; n *= smoothstep(0.0, 0.05, fy) * 0.75 + 0.25; n += 0.08 * (fbm(p, vec2(16.0)) - 0.5); t = 0.25 + 0.5 * id; }       // roof tiles
  else if (uK == 12) { n = 0.5 + 0.12 * (vn(p, vec2(70.0)) - 0.5) + 0.2 * (fbm(p, vec2(3.0)) - 0.5); t = 0.5 + 0.25 * (fbm(p, vec2(5.0)) - 0.5) - 0.25 * smoothstep(0.80, 0.86, fbm(p + 0.7, vec2(13.0))); }     // paint
  else if (uK == 13) { n = 0.5 + 0.35 * (vn(p, vec2(110.0, 3.0)) - 0.5) + 0.25 * (vn(p + 0.3, vec2(53.0, 2.0)) - 0.5); t = 0.5 + 0.3 * (n - 0.5) + 0.3 * (fbm(p, vec2(4.0)) - 0.5); }                // brushed metal
  else if (uK == 14) { float a = fbm(p, vec2(5.0)), b = fbm(p + 0.4, vec2(18.0)); n = 0.45 + 0.35 * (a - 0.5) + 0.4 * (b - 0.5) - 0.25 * smoothstep(0.56, 0.66, a) * b; t = 0.2 + 0.7 * smoothstep(0.35, 0.65, a * 0.6 + b * 0.4); }    // rust
  else if (uK == 15) { vec2 q = p * 24.0; float c = mod(floor(q.x) + floor(q.y), 2.0); vec2 f = fract(q) * 2.0 - 1.0; float a = (1.0 - f.x * f.x) * (1.0 - 0.4 * f.y * f.y), b = (1.0 - f.y * f.y) * (1.0 - 0.4 * f.x * f.x); n = 0.35 + 0.35 * mix(a, b, c) + 0.3 * (fbm(p, vec2(3.0)) - 0.5); t = 0.45 + 0.2 * (h1(mod(floor(q), 24.0)) - 0.5) + 0.4 * (fbm(p, vec2(4.0)) - 0.5); }     // cloth
  else if (uK == 16) { vec3 a = cell(p, vec2(9.0), 0.9), b = cell(p + 0.3, vec2(19.0), 0.95); n = 0.65 * bump(a.x, 0.75) + 0.35 * bump(b.x, 0.75); t = 0.25 + 0.6 * n; }                    // wool
  else if (uK == 17) { n = 0.5 + 0.2 * (vn(p, vec2(60.0)) - 0.5); t = 0.5 + 0.3 * (fbm(p, vec2(4.0)) - 0.5); }                                                  // skin
  else if (uK == 18) { vec3 a = cell(p, vec2(20.0), 0.95); n = 0.25 + 0.6 * smoothstep(0.0, 0.28, a.y - a.x) + 0.3 * (fbm(p, vec2(4.0)) - 0.5); t = 0.3 + 0.3 * n + 0.3 * fbm(p + 0.3, vec2(5.0)); }     // leather
  else if (uK == 19) { n = 0.5 + 0.35 * (vn(p, vec2(64.0)) - 0.5) + 0.2 * (fbm(p, vec2(10.0)) - 0.5); t = 0.5 + 0.35 * (fbm(p, vec2(6.0)) - 0.5); }                      // rubber
  else if (uK == 20) { n = 0.5; t = 0.5 + 0.12 * (fbm(p, vec2(3.0)) - 0.5); }                                                                      // glass
  else if (uK == 21) { vec2 a = strokes(p, vec2(16.0, 4.0), vec2(0.36, 1.2), 0.7, 0.2), b = strokes(p + 0.4, vec2(22.0, 6.0), vec2(0.36, 1.2), 1.0, 0.2); n = max(a.x, b.x * 0.85); t = 0.15 + 0.8 * (a.x > b.x * 0.85 ? a.y : b.y); }           // straw
  else if (uK == 22) { n = 0.5 + 0.8 * (fbm(p, vec2(3.0)) - 0.5) + 0.10 * (vn(p, vec2(90.0)) - 0.5); t = 0.4 + 0.3 * n; }                                            // snow
  else if (uK == 23) { float w = fbm(p, vec2(3.0)); float r = sin((p.y * 9.0 + (w - 0.5) * 3.2) * 6.2832) * 0.5 + 0.5; n = 0.22 + 0.36 * pow(r, 0.7) * smoothstep(0.25, 0.65, w) + 0.3 * w + 0.12 * (vn(p, vec2(100.0)) - 0.5); t = 0.35 + 0.35 * n + 0.2 * vn(p, vec2(120.0)); }   // sand
  else if (uK == 24) { vec3 a = cell(p, vec2(11.0), 0.95), b = cell(p + 0.4, vec2(27.0), 0.95); float f = fbm(p, vec2(4.0)); n = 0.40 * f + 0.34 * bump(a.x, 0.62) * step(0.45, a.z) + 0.22 * bump(b.x, 0.66) * step(0.35, b.z) + 0.1 * vn(p, vec2(60.0)); t = 0.2 + 0.4 * f + 0.4 * a.z * step(0.45, a.z) * bump(a.x, 0.62); }    // soil
  else if (uK == 25) { vec2 q = p + (vec2(vn(p, vec2(41.0)), vn(p + 0.5, vec2(41.0))) - 0.5) * 0.014; vec3 a = cell(q, vec2(13.0), 0.95), b = cell(q + 0.4, vec2(31.0), 0.95), c = cell(p + 0.13, vec2(61.0), 1.0); float g = fbm(p, vec2(24.0)), ra = 0.20 + 0.26 * fract(a.z * 13.0), rb = 0.24 + 0.36 * fract(b.z * 17.0);      // crushed stone: a few chips, more small ones, and most of it grit; flat tops, uneven outlines
    float A = min(1.0, bump(a.x, ra) * 1.7) * step(0.74, a.z) * (0.72 + 0.28 * fract(a.z * 31.0)), B = min(1.0, bump(b.x, rb) * 1.5) * step(0.48, b.z) * (0.40 + 0.22 * fract(b.z * 29.0)), D = 0.10 + 0.20 * g + 0.12 * bump(c.x, 0.6) * c.z; n = max(D, max(A, B)); t = n == A ? 0.30 + 0.62 * fract(a.z * 7.0) : n == B ? 0.24 + 0.60 * fract(b.z * 7.0) : 0.22 + 0.22 * c.z + 0.28 * g; }   // gravel
  else { vec3 a = cell(p, vec2(34.0), 0.85), b = cell(p + 0.3, vec2(58.0), 0.9); float A = bump(a.x, 0.62) * step(0.25, a.z), B = bump(b.x, 0.62) * 0.6; n = 0.25 + 0.6 * max(A, B) + 0.25 * (fbm(p, vec2(5.0)) - 0.5); t = 0.22 + 0.55 * (A > B ? fract(a.z * 9.0) : 0.5 * b.z) + 0.25 * (fbm(p + 0.6, vec2(3.0)) - 0.5); }     // tarmac
  return vec2(n, t);
}
void main() { gl_FragColor = vec4(surf(vUv), 0.0, 1.0); }`;
// second step: slopes from the heights around
const SLOPES = /* glsl */`
precision highp float; varying vec2 vUv; uniform highp sampler2D uT; uniform vec2 uM;
void main() {
  float e = 1.0 / ${SIZE}.0; vec2 a = texture2D(uT, vUv).rg, g = vec2(texture2D(uT, vUv + vec2(e, 0.0)).r - texture2D(uT, vUv - vec2(e, 0.0)).r, texture2D(uT, vUv + vec2(0.0, e)).r - texture2D(uT, vUv - vec2(0.0, e)).r) * uM.y / (2.0 * e * uM.x);
  gl_FragColor = vec4(clamp(g / ${(SLOPE * 2).toFixed(2)} + 0.5, 0.0, 1.0), clamp(a, 0.0, 1.0));
}`;
// How high the relief stands, in metres (surf.js says how wide the square is).
const HIGH = { plain: 0.006, bark: 0.035, leaf: 0.06, needle: 0.03, grass: 0.05, wood: 0.008, planks: 0.012, stone: 0.05, rock: 0.13, plaster: 0.012, brick: 0.012, tile: 0.05, paint: 0.002, metal: 0.0015, rust: 0.006, cloth: 0.006, wool: 0.02, skin: 0.002,
  leather: 0.004, rubber: 0.003, glass: 0.001, straw: 0.03, snow: 0.05, sand: 0.035, soil: 0.05, gravel: 0.016, asphalt: 0.012 };

// How sharp a relief stays when you look along it. Costs much on slow devices, so it goes with the level. Cheap: call it every frame.
export function sharp(R, t, T, n) {
  const h = t && R.properties.get(t).__webglTexture; if (!h || t.sharp_ === n && t.held_ === h) return; const gl = R.getContext(), e = R.extensions.get('EXT_texture_filter_anisotropic'); t.sharp_ = n; t.held_ = h; if (!e) return;
  R.state.activeTexture(gl.TEXTURE0); R.state.bindTexture(T, h); gl.texParameterf(T, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, R.capabilities.getMaxAnisotropy())); R.state.unbindTexture();
}
// Makes the array. Returns { texture, jobs }: call the jobs one by one (one per surface), also again after the graphics card lost everything.
export function makeDetail(renderer, table) {
  const L = SURF_NAMES.length, rt = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, L, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  const half = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, type: renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const u = { uK: { value: 0 }, uM: { value: new THREE.Vector2() }, uT: { value: half.texture } }, vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', mat = (name, f) => new THREE.ShaderMaterial({ name, depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: vs, fragmentShader: f });
  const A = mat('relief', FRAG), B = mat('slopes', SLOPES), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), A); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q); const cam = new THREE.Camera(), t = rt.texture; t.colorSpace = THREE.NoColorSpace;
  const draw = i => {
    const was = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; t.generateMipmaps = i === 0 || i === L - 1; u.uK.value = i; u.uM.value.set(table[SURF_NAMES[i]].m, HIGH[SURF_NAMES[i]] ?? 0.01);
    q.material = A; renderer.setRenderTarget(half); renderer.render(sc, cam); q.material = B; renderer.setRenderTarget(rt, i); renderer.render(sc, cam); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = sh;
  };
  return { texture: t, jobs: () => Array.from({ length: L }, (_, i) => () => draw(i)), rt };
}
