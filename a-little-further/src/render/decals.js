// The Transalp's paint: sand, green stripes, HONDA, the wing, XL 650V. Drawn onto one picture per side of the bike,
// in the coordinates of the owner's photo (2000 x 1500, right side of the bike, nose to the right).
import * as THREE from 'three';

export const PAINT = { sand: '#dcc69f', sandDark: '#c9b189', green: '#1c5a40', wing: '#5d5550', gap: '#a8926c', black: '#17181a' };
// The part of the photo that the picture covers
export const SIDE = { x0: 655, x1: 1400, y0: 700, y1: 1060 };
const S = 2.75;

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

// side: 'right' as in the photo, 'left' the mirror image with the lettering the right way round.
export function sideTexture(side) {
  const W = Math.round((SIDE.x1 - SIDE.x0) * S), H = Math.round((SIDE.y1 - SIDE.y0) * S);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), left = side === 'left';
  const base = () => { g.setTransform(S, 0, 0, S, -SIDE.x0 * S, -SIDE.y0 * S); if (left) g.transform(-1, 0, 0, 1, SIDE.x0 + SIDE.x1, 0); };
  g.fillStyle = PAINT.sand; g.fillRect(0, 0, W, H); base();
  // tank stripe
  g.fillStyle = PAINT.green; g.beginPath(); g.moveTo(1066, 700); g.lineTo(1064, 768);
  g.bezierCurveTo(1050, 795, 1042, 806, 1040, 830); g.lineTo(1033, 905); g.lineTo(1044, 945); g.lineTo(1062, 945); g.lineTo(1059, 905); g.lineTo(1066, 830); g.bezierCurveTo(1068, 806, 1080, 790, 1097, 764); g.lineTo(1100, 700); g.closePath(); g.fill();
  // panel gap between tank and fairing
  g.strokeStyle = PAINT.gap; g.lineWidth = 1.7; g.beginPath(); g.moveTo(1147, 786); g.bezierCurveTo(1128, 796, 1119, 822, 1119, 842); g.bezierCurveTo(1124, 870, 1128, 900, 1128, 934); g.stroke();
  // side panel stripe, in line with the tank stripe
  g.fillStyle = PAINT.green; g.beginPath(); g.moveTo(803, 880); g.lineTo(828, 880); g.lineTo(823, 905); g.lineTo(789, 1012); g.lineTo(752, 1012); g.lineTo(764, 979); g.closePath(); g.fill();
  // vents
  g.fillStyle = PAINT.black;
  g.beginPath(); g.moveTo(1190, 876); g.bezierCurveTo(1200, 868, 1226, 874, 1233, 886); g.bezierCurveTo(1238, 905, 1230, 930, 1219, 944); g.lineTo(1190, 984); g.bezierCurveTo(1200, 950, 1196, 905, 1190, 876); g.fill();
  g.strokeStyle = '#3a3c40'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(1203 + i, 888 + i * 13); g.lineTo(1227 - i * 2, 893 + i * 12); g.stroke(); }
  g.beginPath(); g.moveTo(871, 942); g.bezierCurveTo(884, 944, 899, 962, 903, 980); g.bezierCurveTo(893, 972, 880, 962, 871, 942); g.fill();
  g.beginPath(); g.arc(827, 975, 4.5, 0, 7); g.fill(); g.fillStyle = '#8d8f92'; for (const [x, y] of [[930, 1036], [1151, 1037]]) { g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); }
  // triangle emblem on the stripe
  g.lineJoin = 'miter'; g.beginPath(); g.moveTo(790, 914); g.lineTo(821, 922); g.lineTo(800, 950); g.closePath(); g.fillStyle = PAINT.sand; g.fill(); g.lineWidth = 7; g.strokeStyle = PAINT.sand; g.stroke(); g.lineWidth = 2.6; g.strokeStyle = PAINT.green; g.stroke();
  // lettering. Never mirrored: on the left side it runs from the nose back.
  const put = (x, y, fn) => { g.save(); g.translate(x, y); if (left) g.scale(-1, 1); fn(); g.restore(); };
  const size = 30, word = 'HONDA', total = HONDA_ASPECT * size; let along = 0;
  for (const c of word) {
    const w = GLYPH[c][0] * size, mid = (along + w / 2) / total, t = left ? 1 - mid : mid;
    const p = basePoint(t), q = basePoint(t + 0.02), r = basePoint(t - 0.02), a = Math.atan2(q[1] - r[1], q[0] - r[0]);
    put(p[0], p[1], () => { g.rotate(left ? -a : a); g.scale(size, size); g.translate(-GLYPH[c][0] / 2, -1); g.fillStyle = PAINT.green; GLYPH[c][1](g); });
    along += w + 0.12 * size;
  }
  wing(g, 1078, 796, 45, PAINT.wing, false);
  put(left ? 777 : 741, 899, () => { g.transform(1, left ? -0.12 : 0.12, 0, 1, 0, left ? 4 : 0); techText(g, 'XL', 0, 0, 20, PAINT.green, 4.6); });
  put(left ? 774 : 734, 927, () => { g.transform(1, left ? -0.12 : 0.12, 0, 1, 0, left ? 4 : 0); techText(g, '650V', 0, 0, 10.6, PAINT.green, 2.5); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; return t;
}
// Plain HONDA on a see-through ground, for the seat, engine cover and anything else.
export function hondaTexture(color, h = 64) {
  const cv = document.createElement('canvas'); cv.width = Math.ceil(HONDA_ASPECT * h) + 8; cv.height = h + 8;
  hondaText(cv.getContext('2d'), 4, 4, h, color);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function plateTexture(text = 'XL-650-V') {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 176; const g = cv.getContext('2d');
  g.fillStyle = '#eceae2'; g.fillRect(0, 0, 256, 176); g.strokeStyle = '#17181a'; g.lineWidth = 8; g.strokeRect(6, 6, 244, 164);
  g.fillStyle = '#17181a'; g.font = 'bold 66px Arial, sans-serif'; g.textAlign = 'center'; const [a, ...b] = text.split('-'); g.fillText(a, 128, 78); g.fillText(b.join('-'), 128, 146);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
