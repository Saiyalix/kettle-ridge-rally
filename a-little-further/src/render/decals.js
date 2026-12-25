// The Transalp's paint, and what everything on the bike and rider is made of.
// 1. One picture ("inks") with the green stripes, HONDA, the wing, XL 650V, plate and dials. It holds shapes, not colours: red = green paint,
//    green = dark grey, blue = light, red + green = a real hole in the panel. The material sharpens the edges, so letters stay crisp up close.
// 2. A stack of small relief pictures: plastic grain, seat leather, rubber, cast and brushed metal, cloth.
// 3. One material for all of it. Colour, shine, metal, relief and soft shade come with every point of the mesh (bike-parts.js).
import * as THREE from 'three';
import { U, share } from './materials.js';

export const PAINT = { sand: '#dcc69f', sandDark: '#c9b189', green: '#1c5a40', wing: '#5d5550', light: '#efece2' };
// The part of the photo (2000 x 1500, right side of the bike, nose to the right) that the side pictures cover
export const SIDE = { x0: 655, x1: 1400, y0: 700, y1: 1060 };
const GREEN = '#ff0000', GREY = '#00ff00', LIGHT = '#0000ff', HOLE = '#ffff00', BARE = '#000000';

// ---- 1. inks ----------------------------------------------------------------------------------------------------------------------
const INK_W = 2048, INK_H = 2560, S = INK_W / (SIDE.x1 - SIDE.x0), SH = Math.round((SIDE.y1 - SIDE.y0) * S);
// Other pictures below the two sides: x, y, width, height
export const PIC = { back: [16, 2010, 1100, 147], small: [16, 2180, 600, 80], plate: [1180, 2000, 460, 300], speedo: [1660, 2000, 240, 240], revs: [1660, 2260, 240, 240], clock: [16, 2290, 420, 120] };
export const picUv = (name, u, v) => { const [x, y, w, h] = PIC[name]; return [(x + u * w) / INK_W, 1 - (y + (1 - v) * h) / INK_H]; };
// uv of a photo point on a side picture
export const sideUv = (left, px, py) => [((left ? SIDE.x1 - px : px - SIDE.x0) * S) / INK_W, 1 - ((py - SIDE.y0) * S + (left ? SH : 0)) / INK_H];

// Letters in a box 1 high; y goes down. Heavy slab serifs like the real lettering.
const R = (g, x, y, w, h) => g.rect(x, y, w, h);
const poly = (g, p) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
const GLYPH = {
  H: [1.42, g => { g.beginPath(); for (const x of [0, 0.82]) { R(g, x, 0, 0.6, 0.19); R(g, x, 0.81, 0.6, 0.19); R(g, x + 0.14, 0.1, 0.32, 0.8); } R(g, 0.4, 0.4, 0.62, 0.2); g.fill(); }],
  O: [1.34, g => { g.beginPath(); g.ellipse(0.67, 0.5, 0.67, 0.52, 0, 0, 7); g.ellipse(0.67, 0.5, 0.3, 0.32, 0, 0, 7); g.fill('evenodd'); }],
  N: [1.46, g => {
    g.beginPath(); R(g, 0, 0, 0.42, 0.19); R(g, 0.14, 0.1, 0.18, 0.8); R(g, 0, 0.81, 0.48, 0.19);
    R(g, 0.98, 0, 0.48, 0.19); R(g, 1.14, 0.1, 0.18, 0.9); g.fill(); g.beginPath(); poly(g, [0.1, 0, 0.56, 0, 1.32, 1, 0.92, 1]); g.fill();
  }],
  D: [1.32, g => {
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0.7, 0); g.bezierCurveTo(1.12, 0, 1.32, 0.2, 1.32, 0.5); g.bezierCurveTo(1.32, 0.8, 1.12, 1, 0.7, 1); g.lineTo(0, 1); g.lineTo(0, 0.81); g.lineTo(0.14, 0.81); g.lineTo(0.14, 0.19); g.lineTo(0, 0.19); g.closePath();
    g.moveTo(0.48, 0.2); g.lineTo(0.66, 0.2); g.bezierCurveTo(0.88, 0.2, 0.96, 0.32, 0.96, 0.5); g.bezierCurveTo(0.96, 0.68, 0.88, 0.8, 0.66, 0.8); g.lineTo(0.48, 0.8); g.closePath(); g.fill('evenodd');
  }],
  A: [1.5, g => {
    g.beginPath(); poly(g, [0.52, 0, 0.94, 0, 1.36, 0.85, 0.96, 0.85, 0.66, 0.2, 0.36, 0.85, 0.16, 0.85]); g.fill();
    g.beginPath(); R(g, 0, 0.81, 0.52, 0.19); R(g, 0.86, 0.81, 0.64, 0.19); R(g, 0.36, 0.52, 0.66, 0.16); g.fill();
  }],
};
// Plain technical letters for XL 650V (stroked)
const STROKE = {
  X: [0.8, [[0, 0, 0.8, 1], [0.8, 0, 0, 1]]], L: [0.7, [[0, 0, 0, 1, 0.7, 1]]], 6: [0.72, [[0.7, 0, 0.12, 0, 0, 0.12, 0, 0.88, 0.12, 1, 0.6, 1, 0.72, 0.88, 0.72, 0.56, 0.6, 0.45, 0, 0.45]]],
  5: [0.72, [[0.7, 0, 0.04, 0, 0, 0.44, 0.6, 0.44, 0.72, 0.56, 0.72, 0.88, 0.6, 1, 0, 1]]], 0: [0.72, [[0.12, 0, 0.6, 0, 0.72, 0.12, 0.72, 0.88, 0.6, 1, 0.12, 1, 0, 0.88, 0, 0.12, 0.12, 0]]], V: [0.8, [[0, 0, 0.4, 1, 0.8, 0]]],
  ' ': [0.4, []],
};
export function hondaText(g, x, y, h, color, gap = 0.12) {       // straight lettering, top-left at x, y; returns its width
  g.save(); g.fillStyle = color; g.translate(x, y); g.scale(h, h);
  let w = 0; for (const c of 'HONDA') { GLYPH[c][1](g); const a = GLYPH[c][0] + gap; g.translate(a, 0); w += a; }
  g.restore(); return (w - gap) * h;
}
export const HONDA_ASPECT = 'HONDA'.split('').reduce((s, c) => s + GLYPH[c][0] + 0.12, -0.12);
function techText(g, str, x, y, h, color, lw) {
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round'; g.translate(x, y);
  for (const c of str) { for (const l of STROKE[c][1]) { g.beginPath(); for (let i = 0; i < l.length; i += 2) g[i ? 'lineTo' : 'moveTo'](l[i] * h, l[i + 1] * h); g.stroke(); } g.translate((STROKE[c][0] + 0.26) * h, 0); }
  g.restore();
}
// The Honda wing, root at the right (x = 1), tips at the left; about 1 wide, 0.72 high.
export function wing(g, x, y, w, color, flip) {
  g.save(); g.translate(x, y); g.scale(flip ? -w : w, w); g.fillStyle = color;
  // five feathers: tip x, tip y, where it joins the root (x, y), thickness
  for (const [ax, ay, bx, by, t] of [[0, 0, 1, 0.56, 0.1], [0.07, 0.17, 0.985, 0.6, 0.085], [0.15, 0.33, 0.96, 0.64, 0.075], [0.25, 0.475, 0.92, 0.68, 0.065], [0.37, 0.6, 0.86, 0.72, 0.055]]) {
    const mx = ax + (bx - ax) * 0.55, my = ay + (by - ay) * 0.42; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by);
    g.quadraticCurveTo(mx - 0.02, my + t * 1.5, ax + 0.05, ay + t); g.closePath(); g.fill();
  }
  g.restore();
}
// A point on the lettering's base line. t: 0 = H (towards the tank), 1 = end of A (towards the nose)
const BASE = [[1126, 834], [1186, 845], [1240, 860], [1290, 881], [1336, 904]];
function basePoint(t) {
  const f = Math.max(0, Math.min(0.9999, t)) * (BASE.length - 1), i = Math.floor(f), u = f - i;
  const p = k => BASE[Math.max(0, Math.min(BASE.length - 1, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
  const cr = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  return [cr(0), cr(1)];
}

// Outline of the big air vent in the fairing and the leaf in the side panel (photo points), also used for their rims.
export const VENT = [[1190, 876], [1199, 873], [1212, 873], [1225, 879], [1233, 889], [1234, 903], [1230, 921], [1223, 937], [1213, 952], [1201, 968], [1190, 984], [1195, 962], [1197, 938], [1196, 912], [1193, 892]];
export const LEAF = [[870, 942], [881, 946], [892, 957], [900, 970], [904, 982], [893, 974], [882, 963], [874, 952]];
const area = (g, pts) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fill(); };

// Right side as in the photo, or (left) the mirror image with the lettering the right way round.
function sidePicture(g, left) {
  g.save(); g.beginPath(); g.rect(0, left ? SH : 0, INK_W, SH); g.clip(); g.translate(0, left ? SH : 0); g.scale(S, S); g.translate(-SIDE.x0, -SIDE.y0); if (left) g.transform(-1, 0, 0, 1, SIDE.x0 + SIDE.x1, 0);
  // tank stripe
  g.fillStyle = GREEN; g.beginPath(); g.moveTo(1066, 700); g.lineTo(1064, 768);
  g.bezierCurveTo(1050, 795, 1042, 806, 1040, 830); g.lineTo(1033, 905); g.lineTo(1044, 945); g.lineTo(1062, 945); g.lineTo(1059, 905); g.lineTo(1066, 830); g.bezierCurveTo(1068, 806, 1080, 790, 1097, 764); g.lineTo(1100, 700); g.closePath(); g.fill();
  // side panel stripe, in line with the tank stripe
  g.beginPath(); g.moveTo(803, 880); g.lineTo(828, 880); g.lineTo(823, 905); g.lineTo(789, 1012); g.lineTo(752, 1012); g.lineTo(764, 979); g.closePath(); g.fill();
  // holes: the big vent, the leaf, the little slot
  g.fillStyle = HOLE; area(g, VENT); area(g, LEAF); g.save(); g.translate(824, 942); g.rotate(0.12); g.beginPath(); g.ellipse(0, 0, 2.6, 5.4, 0, 0, 7); g.fill(); g.restore();
  // triangle emblem on the stripe
  g.lineJoin = 'miter'; g.beginPath(); g.moveTo(790, 914); g.lineTo(821, 922); g.lineTo(800, 950); g.closePath(); g.fillStyle = BARE; g.fill(); g.lineWidth = 8; g.strokeStyle = BARE; g.stroke(); g.lineWidth = 2.8; g.strokeStyle = GREY; g.stroke();
  // lettering. Never mirrored: on the left side it runs from the nose back.
  const put = (x, y, fn) => { g.save(); g.translate(x, y); if (left) g.scale(-1, 1); fn(); g.restore(); };
  const size = 30, word = 'HONDA', total = HONDA_ASPECT * size; let run = 0;
  for (const c of word) {
    const w = GLYPH[c][0] * size, mid = (run + w / 2) / total, t = left ? 1 - mid : mid;
    const p = basePoint(t), q = basePoint(t + 0.02), r = basePoint(t - 0.02), a = Math.atan2(q[1] - r[1], q[0] - r[0]);
    put(p[0], p[1], () => { g.rotate(left ? -a : a); g.scale(size, size); g.translate(-GLYPH[c][0] / 2, -1);
      for (const [ink, r] of [[LIGHT, 0.075], [GREEN, 0.02]]) for (let i = 0; i < 12; i++) { g.save(); g.translate(Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r); g.fillStyle = ink; GLYPH[c][1](g); g.restore(); } });   // a hair bolder than the drawing, with a thin light edge
    run += w + 0.12 * size;
  }
  wing(g, 1078, 796, 45, GREY, false);
  put(left ? 777 : 741, 899, () => { g.transform(1, left ? -0.12 : 0.12, 0, 1, 0, left ? 4 : 0); techText(g, 'XL', 0, 0, 20, GREEN, 4.6); });
  put(left ? 774 : 734, 927, () => { g.transform(1, left ? -0.12 : 0.12, 0, 1, 0, left ? 4 : 0); techText(g, '650V', 0, 0, 10.6, GREEN, 2.5); });
  put(left ? 838 : 811, 988, () => { g.fillStyle = GREY; g.font = '4px Arial, sans-serif'; g.rotate(left ? -0.2 : 0.2); g.fillText('EXTERNAL', 0, 0); g.fillText('POWER', 4, 4.4); });
  g.restore();
}
function dial(g, name, top, step, red, n) {
  const [x, y, w] = PIC[name]; g.save(); g.translate(x + w / 2, y + w / 2); g.fillStyle = LIGHT; g.lineWidth = 4; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 25px Arial, sans-serif';
  for (let i = 0; i <= n * 2; i++) { const a = -2.3 + i / (n * 2) * 4.6, s = Math.sin(a), c = -Math.cos(a), big = i % 2 === 0; g.strokeStyle = LIGHT; g.lineWidth = red && i / 2 >= red ? 9 : 4; g.beginPath(); g.moveTo(s * 108, c * 108); g.lineTo(s * (big ? 88 : 98), c * (big ? 88 : 98)); g.stroke(); if (big) g.fillText(String(top + i / 2 * step), s * 68, c * 68); }
  g.restore();
}
let ink = null;
export function inkPicture() {
  if (ink) return ink; const cv = document.createElement('canvas'); cv.width = INK_W; cv.height = INK_H; const g = cv.getContext('2d', { alpha: false }); g.fillStyle = BARE; g.fillRect(0, 0, INK_W, INK_H);
  sidePicture(g, false); sidePicture(g, true);
  const honda = (name, c) => { const [x, y, w] = PIC[name]; hondaText(g, x + 6, y + 6, (w - 12) / HONDA_ASPECT, c); }; honda('back', LIGHT); honda('small', GREY);
  { const [x, y, w, h] = PIC.plate; g.strokeStyle = GREY; g.lineWidth = 7; g.beginPath(); g.roundRect(x + 9, y + 9, w - 18, h - 18, 22); g.stroke(); g.fillStyle = GREY; g.font = 'bold 142px Arial, sans-serif'; g.lineWidth = 11; g.lineJoin = 'round'; g.textAlign = 'center'; for (const [s, ty] of [['XL', 137], ['650-V', 264]]) { g.fillText(s, x + w / 2, y + ty, w - 44); g.strokeText(s, x + w / 2, y + ty, w - 44); } g.textAlign = 'left'; }
  dial(g, 'speedo', 0, 20, 0, 10); dial(g, 'revs', 0, 1, 8, 10);
  { const [x, y] = PIC.clock; g.fillStyle = GREY; g.font = 'bold 84px monospace'; g.fillText('12045 km', x + 8, y + 86); }
  ink = new THREE.CanvasTexture(cv); ink.anisotropy = 8; ink.generateMipmaps = true; return ink;
}

// ---- 2. relief ---------------------------------------------------------------------------------------------------------------------
// Layers: 0 blotches (for dust), 1 plastic grain, 2 seat leather, 3 rubber, 4 cast metal, 5 brushed metal, 6 cloth, 7 soft leather
let relief = null;
export function reliefPictures() {
  if (relief) return relief; const N = 128, L = 8, out = new Uint8Array(N * N * L * 4), h = new Float32Array(N * N);
  const hash = (x, y, s) => { let v = Math.imul(x * 374761 + y * 668265 + s * 144269 | 0, 1274126177); v ^= v >>> 13; v = Math.imul(v, 1103515245); return ((v ^ v >>> 16) >>> 0) / 4294967296; };
  const noise = (u, v, fx, fy, s) => { const x = u * fx, y = v * fy, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const p = (q, r) => hash((i + q) % fx, (j + r) % fy, s); return (p(0, 0) * (1 - a) + p(1, 0) * a) * (1 - b) + (p(0, 1) * (1 - a) + p(1, 1) * a) * b; };
  const cells = (f, s) => { const pts = new Float32Array(f * f * 2); for (let i = 0; i < f * f; i++) { pts[i * 2] = hash(i, 1, s); pts[i * 2 + 1] = hash(i, 2, s); } return (u, v) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const o = (((j + b + f) % f) * f + (i + a + f) % f) * 2, dx = i + a + pts[o] - x, dy = j + b + pts[o + 1] - y, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return Math.sqrt(d2) - Math.sqrt(d1); }; };
  const c1 = cells(26, 3), c2 = cells(13, 5), c7 = cells(9, 7), T = Math.PI * 2;
  const F = [
    (u, v) => noise(u, v, 5, 5, 1) * 0.55 + noise(u, v, 13, 13, 2) * 0.3 + noise(u, v, 37, 37, 3) * 0.15,
    (u, v) => Math.min(c1(u, v) * 1.8, 0.7) * 1.1,
    (u, v) => Math.min(c2(u, v) * 2.4, 0.8) * 2 + noise(u, v, 50, 50, 4) * 0.35,
    (u, v) => noise(u, v, 44, 44, 5) * 0.7 + noise(u, v, 12, 12, 6) * 0.5,
    (u, v) => noise(u, v, 40, 40, 7) + noise(u, v, 20, 20, 8) * 0.8,
    (u, v) => noise(u, v, 4, 64, 9) * 0.8 + noise(u, v, 9, 64, 10) * 0.5,
    (u, v) => Math.abs(Math.sin(u * T * 12)) * (Math.sin(v * T * 12) > 0 ? 1 : 0.25) + Math.abs(Math.sin(v * T * 12)) * (Math.sin(u * T * 12) > 0 ? 0.25 : 1),
    (u, v) => Math.min(c7(u, v) * 2, 0.6) * 1.6 + noise(u, v, 10, 22, 11) * 1.4 + noise(u, v, 48, 48, 12) * 0.25,
  ];
  for (let l = 0; l < L; l++) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = F[l](i / N, j / N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (l * N * N + j * N + i) * 4, x = (h[j * N + (i + N - 1) % N] - h[j * N + (i + 1) % N]) * 1.4, y = (h[((j + N - 1) % N) * N + i] - h[((j + 1) % N) * N + i]) * 1.4, k = 127 / Math.sqrt(x * x + y * y + 1); out[o] = 128 + x * k; out[o + 1] = 128 + y * k; out[o + 2] = Math.min(255, h[j * N + i] * (l ? 110 : 255)); out[o + 3] = 255; }
  }
  const t = new THREE.DataArrayTexture(out, N, N, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (relief = t);
}

// ---- 3. what things are made of ----------------------------------------------------------------------------------------------------
const T = { PLAIN: 0, COAT: 1, TAIL: 2, HEAD: 3, FOG: 4, GLOW: 5, JACKET: 6, JACKET2: 7 };
const m = (col, rough, metal, layer = 0, tag = 0) => ({ col, rough, metal, layer, tag });
export const MAT = {
  paint: m(PAINT.sand, 0.5, 0, 0, T.COAT), paintDark: m(PAINT.sandDark, 0.5, 0, 0, T.COAT), stripe: m('#f4f2ea', 0.5, 0, 0, T.COAT), inner: m('#1b1c1e', 0.85, 0, 1),
  plastic: m('#27282c', 0.55, 0, 1), plasticGrey: m('#62656c', 0.6, 0, 1), plasticSoft: m('#3d3f45', 0.6, 0, 1), gloss: m('#131416', 0.22, 0),
  blackMetal: m('#292a2f', 0.34, 0.15, 4), frame: m('#33353b', 0.4, 0.2, 4), rim: m('#262c36', 0.28, 0.4), alu: m('#cdd0d5', 0.36, 0.55, 5), cast: m('#a8a9ab', 0.48, 0.45, 4), castDark: m('#66686b', 0.55, 0.65, 4), cover: m('#c0bdb5', 0.4, 0.4, 4),
  steel: m('#c4c5c6', 0.3, 0.7, 5), can: m('#c2c1be', 0.32, 0.65, 5), chrome: m('#e4e8ea', 0.08, 1), mirror: m('#f2f5f6', 0.02, 1), bolt: m('#a5a7aa', 0.35, 0.9), boltDark: m('#3a3c40', 0.4, 0.7), disc: m('#cfd1d4', 0.3, 0.55, 5), bronze: m('#6f5d49', 0.5, 0.7, 4), caliper: m('#978a70', 0.48, 0.6, 4), rust: m('#6b4f3f', 0.75, 0.35, 4), chain: m('#4c4740', 0.45, 0.8), spoke: m('#3d4046', 0.32, 0.8), gold: m('#b58f3e', 0.35, 0.85),
  tyre: m('#3a3a3d', 0.8, 0, 3), tread: m('#333336', 0.85, 0, 3), rubber: m('#232428', 0.78, 0, 3), hose: m('#1c1d21', 0.42, 0), seat: m('#706f78', 0.58, 0, 2), seatRear: m('#4b4c53', 0.6, 0, 2), seam: m('#7b7c82', 0.7, 0), shield: m('#595c64', 0.5, 0.1, 4),
  tail: m('#a01410', 0.12, 0, 0, T.TAIL), reflectorGlass: m('#d8dee0', 0.06, 0.35), head: m('#dfe6e8', 0.05, 0.75, 0, T.HEAD), amber: m('#d9822b', 0.15, 0), fog: m('#ffeeb8', 0.1, 0.2, 0, T.FOG), glow: m('#ffd98a', 0.4, 0, 0, T.GLOW), white: m('#e9e7df', 0.45, 0), dial: m('#0e0f11', 0.35, 0), needle: m('#e0452b', 0.5, 0), red: m('#b3211c', 0.4, 0), green: m('#2f8f4e', 0.4, 0),
  screen: m('#aebcc2', 0.06, 0, 4), smoke: m('#66757a', 0.08, 0, 8), lens: m('#e6ecee', 0.04, 0, 1), dialGlass: m('#aebcc2', 0.05, 0, 1),   // glass: the layer says how milky
  // rider and finds
  jacket: m('#8a3b2e', 0.82, 0, 6, T.JACKET), jacketDark: m('#8a3b2e', 0.85, 0, 6, T.JACKET2), cloth: m('#383a40', 0.85, 0, 6), pants: m('#625f57', 0.88, 0, 6), pad: m('#4d4f55', 0.6, 0, 1), glove: m('#4a4c53', 0.52, 0, 7), boot: m('#40392f', 0.48, 0, 7), sole: m('#151412', 0.9, 0, 3), helmet: m('#ece6d8', 0.22, 0, 0, T.COAT), helmetGreen: m('#1c5a40', 0.25, 0, 0, T.COAT), visor: m('#1b2229', 0.05, 0.55), tape: m('#e4e5e2', 0.3, 0.1), canvas: m('#3f4a3c', 0.9, 0, 6), leather: m('#7b5b3a', 0.62, 0, 7), strap: m('#c9a45c', 0.8, 0, 6), wicker: m('#b98a4f', 0.8, 0, 6), wickerDark: m('#8f6634', 0.8, 0, 6), fur: m('#e7dcc6', 0.95, 0, 6), foam: m('#efe7d2', 0.25, 0, 0, T.COAT),
};
// Relief per layer: how many times per metre it repeats, how deep it looks
const TILE = [1.6, 22, 13, 34, 26, 16, 26, 15], DEEP = [0, 0.22, 0.5, 0.35, 0.22, 0.13, 0.28, 0.4];
const F1 = a => `float[8](${a.map(v => v.toFixed(2)).join(',')})`;

const VERT_HEAD = /* glsl */`
attribute vec4 aCol; attribute vec4 aMat; varying vec4 vCol; varying vec4 vMat; varying vec3 vObj; varying vec3 vObjN; uniform float uClock; uniform float uFlap;
#ifdef INKS
varying vec2 vInk;
#endif
`;
const VERT = /* glsl */`
#include <begin_vertex>
vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); float kz = floor(aMat.z * 255.0 + 0.5), kl = floor(kz / 16.0), kf = (kz - kl * 16.0) / 15.0; vMat = vec4(aMat.xy, kl, aMat.w * 255.0); vObj = position; vObjN = normal;
#ifdef INKS
vInk = uv;
#endif
if (kf > 0.0) transformed += normal * kf * uFlap * (sin(uClock * 21.0 + position.x * 9.0 + position.z * 17.0 + position.y * 11.0) + 0.6 * sin(uClock * 33.0 - position.z * 26.0));
`;
const FRAG_HEAD = /* glsl */`
varying vec4 vCol; varying vec4 vMat; varying vec3 vObj; varying vec3 vObjN; uniform sampler2D uInk; uniform sampler2DArray uRelief; uniform vec4 uDust; uniform vec3 uDustCol; uniform vec3 uJacket; uniform vec4 uLamp; uniform float uWet; uniform vec3 uInkR; uniform vec4 uInkG; uniform vec3 uInkB; uniform vec3 uBulb;
#ifdef INKS
varying vec2 vInk;
#endif
float kDust; float kInk = 0.0; float kGreen = 0.0;
`;
// colour, inks, dust
const FRAG_COLOR = /* glsl */`
#include <color_fragment>
int tag = int(vMat.w + 0.5); int layer = int(vMat.z + 0.5); diffuseColor.rgb = vCol.rgb; if (tag == 6) diffuseColor.rgb = uJacket; else if (tag == 7) diffuseColor.rgb = uJacket * 0.7 + 0.004;
#ifdef INKS
{ vec3 k = texture2D(uInk, vInk, -0.4).rgb; vec2 px = fwidth(vInk) * vec2(${INK_W}.0, ${INK_H}.0); float sharp = clamp(1.2 / max(max(px.x, px.y), 0.01), 1.25, 5.0); kInk = max(k.r, max(k.g, k.b)); k = clamp((k - 0.5) * sharp + 0.5, 0.0, 1.0);
  float hole = k.r * k.g;
  #ifdef HOLES
  if (hole > 0.5) discard;
  #endif
  vec3 grey = tag == 1 ? uInkG.rgb : diffuseColor.rgb * (layer == 0 && vMat.y < 0.05 ? 0.006 : 0.2);          // the number plate is printed in real black
  diffuseColor.rgb = mix(diffuseColor.rgb, uInkR, k.r); kGreen = k.r * (1.0 - k.g); diffuseColor.rgb = mix(diffuseColor.rgb, grey, k.g); diffuseColor.rgb = mix(diffuseColor.rgb, uInkB, k.b * (layer == 2 ? 0.32 : tag == 1 ? uInkG.w : 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008), hole); }
#endif
#if defined(RELIEF) || defined(GLASS)                    // the smoothest level looks at the dust once
#define NEAR_DUST textureGrad(uRelief, vec3(kU * 7.0, 0.0), kUx * 7.0, kUy * 7.0).b
#else
#define NEAR_DUST n
#endif
vec3 kA = abs(vObjN), kX = dFdx(vObj), kY = dFdy(vObj); vec2 kU, kUx, kUy;
if (kA.x > kA.y && kA.x > kA.z) { kU = vObj.zy; kUx = kX.zy; kUy = kY.zy; } else if (kA.y > kA.z) { kU = vObj.zx; kUx = kX.zx; kUy = kY.zx; } else { kU = vObj.xy; kUx = kX.xy; kUy = kY.xy; }
{ float n = textureGrad(uRelief, vec3(kU * 1.6, 0.0), kUx * 1.6, kUy * 1.6).b, n2 = NEAR_DUST, low = 1.0 - smoothstep(uDust.z, uDust.w, vObj.y + (n - 0.5) * 0.45);
  kDust = clamp(uDust.x * (low * 1.15 + 0.22 * max(vObjN.y, 0.0) + 0.16 * (1.0 - vCol.a)) * smoothstep(0.12, 0.75, n * 0.5 + n2 * 0.5 + uDust.x * 0.32 * low), 0.0, 0.92); if (tag > 1 && tag < 6) kDust *= 0.35;
  diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol * (0.7 + 0.5 * n2), kDust); diffuseColor.rgb *= 1.0 - 0.28 * uWet * step(vMat.y, 0.5); }
`;
const FRAG_ROUGH = /* glsl */`
float roughnessFactor = vMat.x; roughnessFactor = mix(roughnessFactor, 0.95, kDust); roughnessFactor *= 1.0 - 0.45 * uWet * smoothstep(0.1, 0.5, roughnessFactor);
`;
const FRAG_METAL = /* glsl */`
float metalnessFactor = vMat.y * (1.0 - kDust);
`;
const FRAG_NORMAL = /* glsl */`
#include <normal_fragment_maps>
#ifdef RELIEF
if (layer > 0) { float tile = ${F1(TILE)}[layer], deep = ${F1(DEEP)}[layer] * (1.0 - 0.6 * kDust) * (1.0 - smoothstep(0.0, 0.3, kInk)); vec2 q = (textureGrad(uRelief, vec3(kU * tile, float(layer)), kUx * tile, kUy * tile).xy * 2.0 - 1.0) * deep;
  vec3 e0 = dFdx(vViewPosition), e1 = dFdy(vViewPosition), p0 = cross(e1, normal), p1 = cross(normal, e0), tx = p0 * kUx.x + p1 * kUy.x, ty = p0 * kUx.y + p1 * kUy.y; float d = max(dot(tx, tx), dot(ty, ty)); normal = normalize(normal - (tx * q.x + ty * q.y) * (d > 0.0 ? inversesqrt(d) : 0.0)); }
#endif
`;
const FRAG_GLOW = /* glsl */`
#include <emissivemap_fragment>
if (tag == 2) totalEmissiveRadiance += vec3(1.0, 0.035, 0.02) * uLamp.y; else if (tag == 3) totalEmissiveRadiance += vec3(1.0, 0.86, 0.6) * uLamp.x * (0.3 + 1.5 * exp(-600.0 * dot(vec2(abs(vObj.x), vObj.y) - uBulb.xy, vec2(abs(vObj.x), vObj.y) - uBulb.xy))); else if (tag == 4) totalEmissiveRadiance += vec3(1.0, 0.78, 0.4) * uLamp.z; else if (tag == 5) totalEmissiveRadiance += vec3(1.0, 0.55, 0.18) * uLamp.w;
`;
const FRAG_SHADE = /* glsl */`
{ float a = vCol.a, sp = saturate(a * 1.25 - 0.12); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= mix(sp, 1.0, 0.1); reflectedLight.directDiffuse *= mix(1.0, a, 0.4); reflectedLight.directSpecular *= sp;
float dull = 1.0 - 0.95 * kGreen; reflectedLight.indirectSpecular *= dull; reflectedLight.directSpecular *= dull;   // the sky does not wash out the green letters
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= sp * dull; clearcoatSpecularDirect *= dull;
#endif
}
`;
// The colours of the inks on the Transalp; another bike gives its own as { r, g, b: '#rrggbb', light: how strongly b covers the paint, 0..1 }.
const INKS = { r: [0.001, 0.088, 0.041], g: [0.108, 0.090, 0.078], b: [0.86, 0.83, 0.74], light: 0.5 }, tint = c => { const v = new THREE.Color(); return typeof c === 'string' ? v.set(c) : v.setRGB(...c); };
// inks: true = the Transalp's picture and colours (rider), or a kind of bike with its own { picture(), inks, bulb }.
// quality 'high' | 'mid' | 'low'. Each material has its own lamps, dust and jacket colour: material.userData.u
export function makeSkin(quality = 'high', { inks = true, glass = false, coat = quality === 'high' && !glass } = {}) {
  const own = { picture: inkPicture, bulb: null, ...(inks && inks !== true ? inks : {}) }, ink = { ...INKS, ...(own.inks || {}) }, gr = tint(ink.g), k = { side: glass ? THREE.DoubleSide : THREE.FrontSide }, mat = coat ? new THREE.MeshPhysicalMaterial({ ...k, clearcoat: 1, clearcoatRoughness: 0.16 }) : new THREE.MeshStandardMaterial(k);
  mat.defines = { ...mat.defines }; if (inks) mat.defines.INKS = ''; if (quality !== 'low') { if (!glass) mat.defines.RELIEF = ''; if (inks) mat.defines.HOLES = ''; } if (coat) mat.defines.COAT = ''; if (glass) { mat.defines.GLASS = ''; mat.transparent = true; mat.depthWrite = false; }
  const u = mat.userData.u = { uClock: { value: 0 }, uFlap: { value: 0 }, uInk: { value: inks ? own.picture() : null }, uRelief: { value: reliefPictures() }, uDust: { value: new THREE.Vector4(0.03, 0, 0.15, 0.85) }, uDustCol: { value: new THREE.Color('#a48a66') }, uJacket: { value: new THREE.Color('#8a3b2e') }, uLamp: { value: new THREE.Vector4(0.1, 0.1, 0, 0) }, uWet: U.uWet,
    uInkR: { value: tint(ink.r) }, uInkG: { value: new THREE.Vector4(gr.r, gr.g, gr.b, ink.light) }, uInkB: { value: tint(ink.b) }, uBulb: { value: own.bulb || new THREE.Vector3(0.066, 0.992, 0) } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); share?.(s); s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', VERT);
    let f = FRAG_HEAD + s.fragmentShader; const r = (a, b) => { if (!f.includes(a)) console.warn('bike material: no ' + a); f = f.replace(a, () => b); };
    r('#include <color_fragment>', FRAG_COLOR); r('#include <roughnessmap_fragment>', FRAG_ROUGH); r('#include <metalnessmap_fragment>', FRAG_METAL); r('#include <normal_fragment_maps>', FRAG_NORMAL); r('#include <emissivemap_fragment>', FRAG_GLOW); r('#include <aomap_fragment>', FRAG_SHADE);
    r('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef COAT\nmaterial.clearcoat *= tag == 1 ? 0.55 * (1.0 - kDust) : 0.0;\n#endif');
    r('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef GLASS\n{ vec3 g = totalSpecular; gl_FragColor.a = clamp(vMat.z * 0.07 + max(g.r, max(g.g, g.b)) * 1.6, 0.0, 0.95); }\n#endif');
    s.fragmentShader = f;
  };
  return mat;
}
