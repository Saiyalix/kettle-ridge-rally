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
vec2 gQ;      // where the nearest point of the last cell() lies, seen from here
vec3 cell(vec2 p, vec2 n, float jit) { p *= n; vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = mod(i + o, n), q = o + 0.5 + (h2(c) - 0.5) * jit - f; float d = dot(q, q); if (d < a) { b = a; a = d; id = h1(c + 5.3); gQ = q; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
float bump(float d, float r) { return sqrt(max(0.0, 1.0 - d * d / (r * r))); }
// Loose stones lying against each other: broken edges, flat tops, each with its own height, tilt and tone. fill = how many of the places hold one, gap = room between them. Returns height, tone.
vec2 stones(vec2 p, vec2 n, float fill, float gap) {
  vec3 c = cell(p, n, 0.92); if (fract(c.z * 7.31) > fill) return vec2(0.0, 0.3); float e = c.y - c.x, a = c.z * 41.0, r = fract(c.z * 17.7);
  return vec2(smoothstep(gap, gap + 0.20, e) * (0.80 + 0.20 * smoothstep(gap, 0.85, e)) * clamp(0.62 + 0.32 * r - dot(gQ, vec2(cos(a), sin(a))) * 0.42, 0.25, 1.0), fract(c.z * 29.3));
}
vec2 wob(vec2 p, float n, float k) { return p + (vec2(vn(p, vec2(n)), vn(p + 0.5, vec2(n))) - 0.5) * k; }
// thin lines that break a surface in plates: 0 in the crack, 1 away from it
float cracks(vec2 p, vec2 n, float wide) { vec3 c = cell(p, n, 0.95); return smoothstep(0.0, wide, c.y - c.x); }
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
  if (uK == 0) { float po = cell(p, vec2(26.0), 1.0).x; n = 0.62 + 0.55 * (fbm(p, vec2(6.0)) - 0.5) + 0.30 * (vn(p, vec2(80.0)) - 0.5) - 0.40 * smoothstep(0.20, 0.08, po) * vn(p, vec2(7.0)); t = fbm(p + 0.4, vec2(4.0)) + 0.25 * (vn(p, vec2(96.0)) - 0.5); }      // plain: like fine concrete, with small holes
  else if (uK == 1) { vec2 q = p + vec2((fbm(p, vec2(4.0, 2.0)) - 0.5) * 0.17, 0.0); vec3 c = cell(q, vec2(8.0, 2.0), 0.85); float e = c.y - c.x, r = smoothstep(0.03, 0.30, e), v = cracks(q + 0.31, vec2(17.0, 7.0), 0.16); n = r * (0.50 + 0.26 * c.z + 0.16 * smoothstep(0.2, 0.9, e)) * (0.78 + 0.22 * v) + 0.20 * (fbm(p, vec2(26.0, 7.0)) - 0.2); t = 0.22 + 0.42 * r * (0.4 + 0.6 * c.z) + 0.34 * (fbm(p, vec2(12.0)) - 0.2) * r; }           // bark: thick plates with deep grooves
  else if (uK == 2) { vec2 a = strokes(p, vec2(9.0), vec2(0.78, 0.95), 6.28, 1.0), b = strokes(p + 0.31, vec2(15.0), vec2(0.72, 0.9), 6.28, 1.0); n = max(a.x, b.x * 0.72); t = a.x > b.x * 0.72 ? a.y : b.y * 0.7; }          // leaves
  else if (uK == 3) { vec2 a = strokes(p, vec2(38.0, 15.0), vec2(0.27, 1.05), 1.7, 1.4), b = strokes(p + 0.23, vec2(47.0, 20.0), vec2(0.28, 1.0), 2.3, 1.4); float k = smoothstep(0.30, 0.62, fbm(p + 0.3, vec2(9.0, 5.0))); n = max(a.x, b.x * 0.8) * (0.35 + 0.65 * k); t = mix(a.y, b.y, 0.4) * (0.45 + 0.65 * k); }        // fine, in twigs with dark gaps: needles
  else if (uK == 4) { vec2 a = strokes(p, vec2(27.0, 24.0), vec2(0.17, 0.95), 6.28, 1.2), b = strokes(p + 0.19, vec2(37.0, 33.0), vec2(0.18, 0.95), 6.28, 1.2); float f = fbm(p, vec2(5.0)); n = max(a.x, b.x * 0.85) * (0.6 + 0.6 * f); t = mix(0.2, 0.75, max(a.x, b.x)) * (0.7 + 0.6 * f); }   // grass from above
  else if (uK == 5 || uK == 6) { float k = uK == 6 ? 6.0 : 3.0, i = floor(p.x * k), f = fract(p.x * k), r = h1(vec2(i, 3.0)), e = min(f, 1.0 - f) / k; vec2 q = vec2(p.x + r * 0.7, p.y + r); float w = (vn(q, vec2(6.0, 1.0)) - 0.5) * 0.13;
    float g = vn(vec2(q.x + w, q.y), vec2(48.0, 2.0)) * 0.55 + vn(vec2(q.x + w * 1.6, q.y), vec2(96.0, 3.0)) * 0.45, kn = 1.0 - smoothstep(0.0, 0.055, length((q - vec2(0.5 + r * 0.3, floor(q.y) + 0.5)) * vec2(1.0, 0.55)));
    float sp = vn(vec2(q.x * 1.0 + w * 1.2, q.y), vec2(64.0, 1.0)) * vn(vec2(q.x, q.y), vec2(5.0, 3.0)); n = 0.66 + 0.40 * (g - 0.5) - 0.2 * kn - 0.30 * smoothstep(0.50, 0.66, sp); t = 0.35 + 0.35 * r + 0.5 * (g - 0.5) - 0.3 * kn - 0.14 * smoothstep(0.50, 0.66, sp);
    if (uK == 6) { float y = p.y + h1(vec2(i, 8.0)), j = abs(fract(y) - 0.5) ; n = mix(0.0, n + 0.10 * (r - 0.5), smoothstep(0.004, 0.012, e) * smoothstep(0.0025, 0.009, j)); } else t = 0.5 + (t - 0.5) * 0.7; }        // sawn wood, planks
  else if (uK == 7) { vec2 q = p + (vec2(vn(p, vec2(7.0)), vn(p + 0.5, vec2(7.0))) - 0.5) * 0.05; float R = 6.0, r = floor(q.y * R); float o = h1(vec2(mod(r, R), 4.0)); float N = 3.0 + floor(h1(vec2(mod(r, R), 13.0)) * 2.99), x = q.x * N + o; float c = mod(floor(x), N), fx = fract(x), sp = 0.32 * (h1(vec2(c, mod(r, R) + 7.0)) - 0.5); float id = h1(vec2(c * 1.7, mod(r, R)));
    vec2 e = vec2(min(fx, 1.0 - fx) / N, min(fract(q.y * R), 1.0 - fract(q.y * R)) / R); float d = min(e.x, e.y) - 0.5 * max(0.0, 0.025 - max(e.x, e.y)); float b = smoothstep(0.004, 0.034, d + 0.008 * (fbm(p, vec2(16.0)) - 0.5)); n = b * (0.58 + 0.34 * id + sp * 0.2) + 0.42 * (fbm(p, vec2(12.0)) - 0.5) * b + 0.10 * (vn(p, vec2(70.0)) - 0.5) * b; t = mix(0.12, 0.35 + 0.5 * id, b); }        // stacked stones
  else if (uK == 8) { float a = fbm(p, vec2(3.0)), r = 1.0 - abs(2.0 * fbm(p + 0.3, vec2(4.0)) - 1.0), l = fbm(p + vec2(0.0, a * 0.2), vec2(2.0, 11.0)); vec2 q = p + (a - 0.5) * 0.14; vec3 c = cell(q, vec2(4.0), 0.92); float id = c.z, k1 = smoothstep(0.0, 0.11, c.y - c.x), tl = dot(gQ, vec2(cos(id * 40.0), sin(id * 40.0))), k2 = cracks(q + 0.37, vec2(9.0), 0.09); n = k1 * (0.34 + 0.30 * id + 0.22 * tl) * (0.84 + 0.16 * k2) + 0.30 * a + 0.20 * (l - 0.35) + 0.16 * (fbm(p, vec2(40.0)) - 0.5); t = 0.16 + 0.5 * l + 0.25 * id - 0.15 * r * r + 0.12 * k1; }      // rock: broken blocks, each at its own height
  else if (uK == 9) { vec2 q = wob(p, 5.0, 0.10); float tw = vn(q * vec2(1.0, 1.0), vec2(7.0, 26.0)) * 0.6 + vn(q.yx + 0.2, vec2(5.0, 22.0)) * 0.4, off = smoothstep(0.66, 0.72, fbm(p + 0.6, vec2(4.0))); n = 0.40 + 0.38 * tw + 0.36 * (fbm(p, vec2(16.0)) - 0.5) + 0.20 * (vn(p, vec2(96.0)) - 0.5) - 0.34 * off - 0.20 * (1.0 - cracks(q, vec2(3.0), 0.02)) * step(0.5, vn(p, vec2(3.0))); t = 0.52 + 0.7 * (fbm(p + 0.2, vec2(3.0)) - 0.5) + 0.2 * (tw - 0.5) - 0.3 * off; }     // plaster: strokes of the trowel, a crack, a bit that came off
  else if (uK == 10) { float R = 8.0, r = floor(p.y * R), x = p.x * 4.0 + 0.5 * mod(r, 2.0), fx = fract(x), fy = fract(p.y * R), id = h1(vec2(mod(floor(x), 4.0), r)); vec2 e = vec2(min(fx, 1.0 - fx) / 4.0, min(fy, 1.0 - fy) / R); float b = smoothstep(0.004, 0.013, min(e.x, e.y) + 0.004 * (fbm(p, vec2(24.0)) - 0.5)); n = b * (0.62 + 0.22 * id) + 0.42 * (fbm(p, vec2(22.0)) - 0.5) * (0.4 + 0.6 * b) + 0.14 - 0.35 * b * smoothstep(0.17, 0.06, cell(p, vec2(23.0), 1.0).x) * step(0.4, id); t = mix(0.75, 0.15 + 0.55 * id, b); }          // brick
  else if (uK == 11) { float R = 6.0, r = floor(p.y * R), fy = fract(p.y * R), x = p.x * 6.0 + 0.5 * mod(r, 2.0), fx = fract(x), id = h1(vec2(mod(floor(x), 6.0), r)); float e = min(fx, 1.0 - fx), cv = 1.0 - pow(abs(fx * 2.0 - 1.0), 3.0) * 0.5; n = (0.95 - 0.65 * fy) * cv * smoothstep(0.0, 0.05, e) + 0.1 * id; n *= smoothstep(0.0, 0.05, fy) * 0.75 + 0.25; n += 0.08 * (fbm(p, vec2(16.0)) - 0.5); t = 0.25 + 0.5 * id; }       // roof tiles
  else if (uK == 12) { float sc = cracks(p + 0.2, vec2(5.0, 3.0), 0.012) * cracks(p * vec2(1.0, 1.0) + 0.7, vec2(2.0, 7.0), 0.010), ch = smoothstep(0.80, 0.84, fbm(p + 0.7, vec2(13.0))); n = 0.55 + 0.42 * (vn(p, vec2(52.0)) - 0.5) * 0.6 + 0.22 * (fbm(p, vec2(3.0)) - 0.5) - 0.12 * (1.0 - sc) - 0.35 * ch; t = 0.52 + 0.45 * (fbm(p, vec2(5.0)) - 0.5) - 0.10 * (1.0 - sc) - 0.30 * ch - 0.16 * smoothstep(0.55, 0.75, fbm(p * vec2(1.0, 1.0) + 0.1, vec2(18.0, 3.0))); }     // paint: orange peel, hair scratches, chips, streaks of dust
  else if (uK == 13) { float sc = cracks(p + 0.2, vec2(4.0, 3.0), 0.014); n = 0.5 + 0.40 * (vn(p, vec2(110.0, 3.0)) - 0.5) + 0.30 * (vn(p + 0.3, vec2(53.0, 2.0)) - 0.5) - 0.22 * (1.0 - sc) - 0.3 * smoothstep(0.12, 0.05, cell(p, vec2(9.0), 1.0).x) * step(0.62, vn(p, vec2(4.0))); t = 0.5 + 0.3 * (n - 0.5) + 0.5 * (fbm(p, vec2(4.0)) - 0.5); }                // brushed metal with dents and scratches
  else if (uK == 14) { float a = fbm(p, vec2(5.0)), b = fbm(p + 0.4, vec2(20.0)), k = smoothstep(0.52, 0.56, a + 0.25 * (b - 0.5)); n = 0.30 + 0.34 * k + 0.55 * (b - 0.5) * mix(1.0, 0.45, k) + 0.12 * (vn(p, vec2(90.0)) - 0.5) - 0.30 * smoothstep(0.22, 0.10, cell(p, vec2(17.0), 1.0).x) * (1.0 - k); t = 0.15 + 0.62 * k + 0.4 * (b - 0.4); }    // rust: blistered, flaking, pitted
  else if (uK == 15) { vec2 q = p * 24.0; float c = mod(floor(q.x) + floor(q.y), 2.0); vec2 f = fract(q) * 2.0 - 1.0; float a = (1.0 - f.x * f.x) * (1.0 - 0.4 * f.y * f.y), b = (1.0 - f.y * f.y) * (1.0 - 0.4 * f.x * f.x); n = 0.35 + 0.35 * mix(a, b, c) + 0.3 * (fbm(p, vec2(3.0)) - 0.5); t = 0.45 + 0.2 * (h1(mod(floor(q), 24.0)) - 0.5) + 0.4 * (fbm(p, vec2(4.0)) - 0.5); }     // cloth
  else if (uK == 16) { vec3 a = cell(p, vec2(9.0), 0.9), b = cell(p + 0.3, vec2(19.0), 0.95); n = 0.65 * bump(a.x, 0.75) + 0.35 * bump(b.x, 0.75); t = 0.25 + 0.6 * n; }                    // wool
  else if (uK == 17) { vec3 a = cell(p, vec2(44.0), 1.0); n = 0.45 + 0.30 * smoothstep(0.0, 0.3, a.y - a.x) + 0.4 * (fbm(p, vec2(9.0)) - 0.5); t = 0.5 + 0.45 * (fbm(p, vec2(5.0)) - 0.5) + 0.08 * (a.z - 0.5); }                                                  // skin
  else if (uK == 18) { vec3 a = cell(p, vec2(20.0), 0.95); n = 0.25 + 0.6 * smoothstep(0.0, 0.28, a.y - a.x) + 0.3 * (fbm(p, vec2(4.0)) - 0.5); t = 0.3 + 0.3 * n + 0.3 * fbm(p + 0.3, vec2(5.0)); }     // leather
  else if (uK == 19) { vec3 a = cell(p, vec2(30.0), 1.0); n = 0.45 + 0.35 * (vn(p, vec2(72.0)) - 0.5) + 0.45 * (fbm(p, vec2(10.0)) - 0.5) - 0.25 * smoothstep(0.24, 0.10, a.x) - 0.2 * (1.0 - cracks(wob(p, 6.0, 0.06), vec2(7.0), 0.03)); t = 0.5 + 0.6 * (fbm(p, vec2(6.0)) - 0.5); }                      // rubber: scuffed, finely cracked
  else if (uK == 20) { n = 0.5 + 0.10 * (fbm(p, vec2(3.0)) - 0.5); t = 0.5 + 0.35 * (fbm(p + 0.3, vec2(4.0, 2.0)) - 0.5) - 0.22 * smoothstep(0.30, 0.16, cell(p, vec2(13.0), 1.0).x) * step(0.55, vn(p, vec2(3.0))); }                                                                      // glass: a little dust, dried drops
  else if (uK == 21) { vec2 a = strokes(p, vec2(16.0, 4.0), vec2(0.36, 1.2), 0.7, 0.2), b = strokes(p + 0.4, vec2(22.0, 6.0), vec2(0.36, 1.2), 1.0, 0.2); n = max(a.x, b.x * 0.85); t = 0.15 + 0.8 * (a.x > b.x * 0.85 ? a.y : b.y); }           // straw
  else if (uK == 22) { vec2 q = wob(p, 3.0, 0.20); float a = fbm(p, vec2(3.0)), w = pow(1.0 - abs(2.0 * fract((q.y * 6.0 + q.x * 2.0) + 0.6 * vn(p, vec2(4.0))) - 1.0), 1.6), m = smoothstep(0.40, 0.62, vn(p + 0.3, vec2(3.0))); vec2 l = stones(p, vec2(17.0), 0.22, 0.06); n = 0.52 * a + 0.24 * w * m + 0.10 + 0.20 * (fbm(p + 0.6, vec2(14.0)) - 0.5) + 0.12 * (vn(p, vec2(110.0)) - 0.5) + 0.16 * l.x; t = 0.38 + 0.38 * n + 0.18 * (vn(p + 0.2, vec2(120.0)) - 0.5); }                                            // snow: drifts with sharp crests, crumbs, crystals
  else if (uK == 23) { float w = fbm(p, vec2(3.0)), y = p.y * 9.0 + (w - 0.5) * 3.4 + 0.25 * vn(p, vec2(9.0)), f = fract(y), r = f < 0.72 ? smoothstep(0.0, 0.72, f) : smoothstep(1.0, 0.72, f); vec2 g = stones(p + 0.2, vec2(39.0), 0.10, 0.10); n = 0.10 + 0.46 * r * smoothstep(0.22, 0.62, w + 0.15) + 0.34 * w + 0.16 * (vn(p, vec2(110.0)) - 0.5) + 0.22 * g.x; t = 0.22 + 0.42 * n + 0.24 * vn(p, vec2(124.0)) + 0.2 * g.x * (g.y - 0.6); }   // sand: ripples, steep on one side, a pebble here and there
  else if (uK == 24) { vec2 q = wob(p, 23.0, 0.030); float f = fbm(p, vec2(4.0)), g = fbm(p + 0.7, vec2(24.0)); vec3 a = cell(q, vec2(8.0), 0.95), b = cell(q + 0.4, vec2(19.0), 0.95); vec2 k = stones(q + 0.15, vec2(15.0), 0.16, 0.08); float A = smoothstep(0.02, 0.62, a.y - a.x) * step(0.50, a.z), B = bump(b.x, 0.62) * step(0.35, b.z);      // clods, crumbs, now and then a stone
    n = 0.30 * f + 0.10 + A * (0.30 + 0.22 * fract(a.z * 9.0)) + 0.20 * B * (1.0 - 0.5 * A) + 0.26 * (g - 0.45); float S = k.x * 0.80; t = 0.16 + 0.34 * f + 0.26 * A * a.z + 0.32 * (g - 0.3); if (S > n) { n = S; t = 0.55 + 0.4 * k.y; } }    // soil
  else if (uK == 25) { vec2 q = wob(p, 37.0, 0.018); vec2 a = stones(q, vec2(9.0), 0.36, 0.10), b = stones(q + 0.4, vec2(19.0), 0.70, 0.07) * vec2(0.68, 1.0), c = stones(wob(p, 61.0, 0.008) + 0.13, vec2(41.0), 0.88, 0.04) * vec2(0.40, 1.0); float g = fbm(p, vec2(28.0));      // broken stone in three sizes, the small ones between the big ones, grit under them
    n = max(max(a.x, b.x), max(c.x, 0.06 + 0.12 * g)) ; t = n == a.x ? 0.34 + 0.60 * a.y : n == b.x ? 0.22 + 0.66 * b.y : n == c.x ? 0.16 + 0.52 * c.y : 0.12 + 0.2 * g; n += 0.10 * (fbm(p + 0.2, vec2(48.0)) - 0.5); }   // gravel
  else { vec2 q = wob(p, 90.0, 0.006); vec2 a = stones(q, vec2(43.0), 0.74, 0.05), b = stones(q + 0.3, vec2(74.0), 0.9, 0.03) * vec2(0.62, 1.0); float f = fbm(p, vec2(5.0)); n = 0.14 + 0.74 * max(a.x, b.x) + 0.18 * (f - 0.5); t = (a.x > b.x ? 0.24 + 0.62 * a.y : b.x > 0.1 ? 0.18 + 0.40 * b.y : 0.10) + 0.30 * (fbm(p + 0.6, vec2(3.0)) - 0.5); }     // tarmac: chippings pressed into black
  return vec2(n, t);
}
void main() { gl_FragColor = vec4(surf(vUv), 0.0, 1.0); }`;
// One shader with all surfaces takes long to prepare. So there are several, each with a few surfaces: the title needs only the first ones, the others are painted behind it (view.js, warm.js).
const GROUPS = [['grass', 'gravel', 'asphalt', 'soil', 'leaf'], ['needle', 'bark', 'plain', 'paint', 'metal', 'rubber', 'leather'], ['wood', 'planks', 'stone', 'rock'], ['plaster', 'brick', 'tile', 'rust', 'cloth'], ['wool', 'skin', 'glass', 'straw', 'snow', 'sand']], FIRST = 2;
const only = names => { const ids = names.map(n => SURF_NAMES.indexOf(n)), at = FRAG.indexOf('  if (uK == 0)'), end = FRAG.indexOf('  return vec2(n, t);\n}\nvoid main'), kinds = FRAG.slice(at, end).split(/\n  else (?=if \(uK|\{)/); // the last one (else) is tarmac
  const mine = kinds.filter(k => { const m = [...k.slice(0, k.indexOf('{')).matchAll(/uK == (\d+)/g)].map(q => +q[1]); return (m.length ? m : [SURF_NAMES.length - 1]).some(q => ids.includes(q)); }).map(k => (k.trim().startsWith('if') ? k.trim() : `if (uK == ${SURF_NAMES.length - 1}) ` + k));
  return FRAG.slice(0, at) + '  ' + mine.join('\n  else ') + '\n' + FRAG.slice(end); };
// second step: slopes from the heights around
const SLOPES = /* glsl */`
precision highp float; varying vec2 vUv; uniform highp sampler2D uT; uniform vec2 uM;
void main() {
  float e = 1.0 / ${SIZE}.0; vec2 a = texture2D(uT, vUv).rg, g = vec2(texture2D(uT, vUv + vec2(e, 0.0)).r - texture2D(uT, vUv - vec2(e, 0.0)).r, texture2D(uT, vUv + vec2(0.0, e)).r - texture2D(uT, vUv - vec2(0.0, e)).r) * uM.y / (2.0 * e * uM.x);
  gl_FragColor = vec4(clamp(g / ${(SLOPE * 2).toFixed(2)} + 0.5, 0.0, 1.0), clamp(a, 0.0, 1.0));
}`;
// How high the relief stands, in metres (surf.js says how wide the square is).
export const HIGH = { plain: 0.007, bark: 0.045, leaf: 0.06, needle: 0.03, grass: 0.055, wood: 0.009, planks: 0.016, stone: 0.06, rock: 0.15, plaster: 0.012, brick: 0.016, tile: 0.055, paint: 0.0016, metal: 0.0015, rust: 0.008, cloth: 0.006, wool: 0.02, skin: 0.002,
  leather: 0.004, rubber: 0.004, glass: 0.001, straw: 0.035, snow: 0.07, sand: 0.045, soil: 0.055, gravel: 0.036, asphalt: 0.008 };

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
  const paint = GROUPS.map(g => mat('relief ' + g[0], only(g))), of = SURF_NAMES.map(n => paint[GROUPS.findIndex(g => g.includes(n))]), B = mat('slopes', SLOPES), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), B); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q); const cam = new THREE.Camera(), t = rt.texture; t.colorSpace = THREE.NoColorSpace;
  const draw = (i, last) => {
    const was = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; t.generateMipmaps = !!last; u.uK.value = i; u.uM.value.set(table[SURF_NAMES[i]].m, HIGH[SURF_NAMES[i]] ?? 0.01);
    q.material = of[i]; renderer.setRenderTarget(half); renderer.render(sc, cam); q.material = B; renderer.setRenderTarget(rt, i); renderer.render(sc, cam); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = sh;
  };
  // Flat and grey: what a surface looks like that isn't painted yet.
  const blank = () => { const was = renderer.getRenderTarget(), c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha(); renderer.setClearColor(0x808080, 0.5); for (let i = 0; i < L; i++) { t.generateMipmaps = false; renderer.setRenderTarget(rt, i); renderer.clear(); } renderer.setRenderTarget(was); renderer.setClearColor(c, a); };
  const list = (from, to) => { const ids = GROUPS.slice(from, to).flat().map(n => SURF_NAMES.indexOf(n)); return ids.map((i, k) => () => draw(i, k === ids.length - 1)); };
  // The shaders start here, so a card that makes them on the side is done by the time they are wanted.
  const start = () => { const s = new THREE.Scene(); for (const m of [...paint, B]) s.add(new THREE.Mesh(q.geometry, m)); const was = renderer.getRenderTarget(); renderer.setRenderTarget(half); renderer.compile(s, cam); renderer.setRenderTarget(was); };
  return { texture: t, start, blank, jobs: (first = null) => (first === null ? list(0, GROUPS.length) : first ? list(0, FIRST) : list(FIRST, GROUPS.length)), rt };
}
