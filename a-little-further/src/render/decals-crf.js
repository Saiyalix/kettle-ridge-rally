// The CRF300L's paint: one picture ("inks") with the orange map graphic, CRF, 300L, ACERBIS, HONDA, Barkbusters, RENTHAL, the plate and small labels.
// Same rules as decals.js, so both bikes run on the same shader: red = orange paint, blue = white, green = dark print, red + green = a hole,
// half blue on red = the yellow height lines, half green = the grey field on the side panel. Everything is drawn here in code, traced point by
// point from the owner's side photo and written in its pixels.
import * as THREE from 'three';
import { hondaText, HONDA_ASPECT } from './decals.js';

const W = 2048, H = 2560, ORANGE = '#ff0000', LINES = '#ff0080', WHITE = '#0000ff', DARK = '#00ff00', GREY = '#008000', BARE = '#000000', NET = '#00003a';
// the pieces of the photo that are painted: shroud with tank edge, and the lower side panel. Each once for the right and once for the left side.
export const SIDE = { x0: 645, x1: 1275, y0: 852, y1: 1130, k: W / 630 }, PANEL = { x0: 486, x1: 668, y0: 1160, y1: 1322, k: 2.5 };
const SH = Math.round((SIDE.y1 - SIDE.y0) * SIDE.k), PW = Math.round((PANEL.x1 - PANEL.x0) * PANEL.k), PH = Math.round((PANEL.y1 - PANEL.y0) * PANEL.k), PY = SH * 2 + 8;
export const PIC = { honda: [480, PY, 560, 76], acerbis: [1060, PY, 480, 96], bark: [480, PY + 104, 640, 100], renthal: [1140, PY + 104, 520, 100], dash: [480, PY + 226, 520, 300], plate: [1020, PY + 226, 460, 300], phi: [1500, PY + 226, 130, 170], usb: [1650, PY + 226, 150, 150], andreani: [1500, PY + 410, 260, 60], adventure: [1500, PY + 480, 300, 46], as: [1820, PY + 226, 150, 110], acerbisDark: [1560, PY, 440, 88], net: [60, 2360, 144, 144] };
const uv = (x, y) => [x / W, 1 - y / H];
export const picUv = (name, u, v) => { const [x, y, w, h] = PIC[name]; return uv(x + u * w, y + (1 - v) * h); };
export const sideUv = (left, px, py) => uv((left ? SIDE.x1 - px : px - SIDE.x0) * SIDE.k, (Math.min(py, SIDE.y1 - 1) - SIDE.y0) * SIDE.k + (left ? SH : 0));
export const panelUv = (px, py) => uv(8 + (Math.max(px, PANEL.x0 + 3) - PANEL.x0) * PANEL.k, PY + (Math.max(py, PANEL.y0 + 4) - PANEL.y0) * PANEL.k);   // above and behind the field: all white

const path = (g, p) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
const area = (g, colour, ...ps) => { g.fillStyle = colour; g.beginPath(); for (const p of ps) path(g, p); g.fill('evenodd'); };

// Height lines as on a hiking map: a made-up hilly land, cut at equal heights.
const hill = (x, y, s) => { let v = 0; for (let i = 0; i < 5; i++) { const a = i * 2.1 + s, f = 0.035 + i * 0.019; v += Math.sin(x * f * Math.cos(a) + y * f * Math.sin(a) + i * 3.7 + s + 1.3 * Math.sin(y * 0.031 + i + x * 0.017)) / (1 + i * 0.45); } return v; };
function* heightLines(g, x0, y0, x1, y1, step, seed, gap, colour, width) {
  g.strokeStyle = colour; g.lineWidth = width; g.lineCap = 'round'; g.beginPath();
  const row = y => { const r = []; for (let x = x0; x < x1 + step; x += step) r.push(hill(x, y, seed)); return r; }; let up, dn = row(y0);
  for (let y = y0, k = 1; y < y1; y += step) { if (k++ % 20 === 0) yield; up = dn; dn = row(y + step); for (let x = x0, i = 0; x < x1; x += step, i++) {
    const a = up[i], b = up[i + 1], c = dn[i + 1], d = dn[i], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    for (let q = Math.ceil(lo / gap); q * gap < hi; q++) { const l = q * gap, p = [], cut = (u, v, ax, ay, bx, by) => { if ((u < l) !== (v < l)) { const t = (l - u) / (v - u); p.push(ax + (bx - ax) * t, ay + (by - ay) * t); } }; cut(a, b, x, y, x + step, y); cut(b, c, x + step, y, x + step, y + step); cut(c, d, x + step, y + step, x, y + step); cut(d, a, x, y + step, x, y); for (let i = 0; i + 3 < p.length; i += 4) { g.moveTo(p[i], p[i + 1]); g.lineTo(p[i + 2], p[i + 3]); } }
  } }
  g.stroke();
}
// The ACERBIS word mark in a box 5.6 wide and 1 high: thick strokes, open at the back
const ACERBIS = [[[0.04, 0.88], [0.72, 0.12], [0.94, 0.88]], [[0.42, 0.68], [0.9, 0.68]], [[1.86, 0.14], [1.4, 0.14], [1.18, 0.34], [1.14, 0.66], [1.3, 0.86], [1.78, 0.86]], [[2.62, 0.14], [2.04, 0.14]], [[2.56, 0.5], [2.0, 0.5]], [[2.5, 0.86], [1.96, 0.86]], [[2.8, 0.88], [2.88, 0.14], [3.34, 0.14], [3.42, 0.34], [3.3, 0.52], [2.98, 0.54]], [[3.2, 0.54], [3.4, 0.88]], [[3.66, 0.88], [3.74, 0.14], [4.14, 0.14], [4.24, 0.32], [4.1, 0.48], [3.84, 0.49], [4.12, 0.5], [4.22, 0.68], [4.06, 0.86], [3.64, 0.86]], [[4.56, 0.04], [4.54, 0.2]], [[4.52, 0.36], [4.46, 0.9]], [[5.52, 0.14], [4.98, 0.14], [4.86, 0.32], [4.98, 0.48], [5.3, 0.52], [5.4, 0.7], [5.26, 0.86], [4.72, 0.86]]];
function acerbis(g, x, y, h, colour, w = 0.2, slant = 0.08) { g.save(); g.transform(h, 0, -slant * h, h, x + slant * h, y); g.strokeStyle = colour; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'butt'; for (const l of ACERBIS) { g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); } g.restore(); }

// ---- traced graphics (photo pixels: x, y, x, y, ...) -------------------------------------------------------------------------------
const FIELD = [843, 975, 835, 983, 826, 1003, 815, 1018, 790, 1035, 760, 1056, 730, 1080, 706, 1098, 698, 1104.5, 716, 1104, 740, 1092, 770, 1074, 800, 1056, 832, 1038.5, 860, 1023, 900, 1006, 930, 993, 960, 987, 1000, 986, 1054, 991, 1000, 980, 965, 982];
const FRONT = [1122, 998, 1143, 985, 1205, 992, 1225, 1000, 1236, 1007, 1248, 1015, 1220, 1012, 1180, 1008, 1140, 1002], UNDER_R = [1000, 980, 1023, 970, 1028, 973.8, 1054, 991, 1000, 986, 965, 984], IN_C = [894, 971, 902, 966, 920, 961, 943, 956, 958, 959, 985, 964.5, 964, 976.5], IN_R = [1060, 976.5, 1088, 987.5, 1099, 982, 1084, 977.5];
const SILVER = [698, 1104.5, 716, 1104, 740, 1092, 770, 1074, 800, 1056, 832, 1038.5, 822, 1054, 812, 1066, 780, 1090, 735, 1120, 655, 1177, 640, 1180, 640, 1140, 694, 1103];
const CR = [843, 974, 851, 967, 865, 960, 908, 949, 920, 948.5, 995, 955, 982, 959.5, 943, 955.8, 920, 961, 902, 966, 894, 971, 964, 976.5, 972, 973, 1003, 957.5, 1007, 956.5, 1115, 966.5, 1095, 974, 1060, 976.5, 1088, 987.5, 1130, 969.5, 1200, 977, 1190, 980, 1163, 977.8, 1151, 982.5, 1207, 990.5, 1195, 992.5, 1143, 985, 1122, 998, 1054, 991, 1028, 973.8, 1000, 980, 965, 982];
const R_EYE = [1023, 970, 1035, 964, 1067, 967, 1058, 971, 1028, 973.8];
const N300 = [[888, 924.5, 917, 926.7, 908, 935.5, 877, 933, 879, 930.7, 898, 932.1, 900, 930.6, 885.5, 929.6, 887, 927.9, 903, 929.1, 904.5, 927.8, 886.5, 926.6], [919, 927, 949, 930, 939, 939, 909, 936], [927, 931, 922.5, 934.6, 930.5, 935.3, 936, 932], [950, 930.8, 982, 934, 971, 942, 941, 939.5], [959, 934.5, 954, 938.2, 962, 939, 967, 935.3], [987, 934, 999, 935.5, 990, 941.3, 1017, 944, 1012, 946.8, 974, 943]];
const flipX = (p, c) => p.map((v, i) => (i % 2 ? v : 2 * c - v));

function* shroud(g, left) {
  g.save(); g.beginPath(); g.rect(0, left ? SH : 0, W, SH); g.clip(); g.translate(0, left ? SH : 0); g.scale(SIDE.k, SIDE.k); g.translate(-SIDE.x0, -SIDE.y0); if (left) g.transform(-1, 0, 0, 1, SIDE.x0 + SIDE.x1, 0);
  area(g, WHITE, SILVER); g.save(); g.beginPath(); for (const p of [FIELD, FRONT, UNDER_R, IN_C, IN_R]) path(g, p); g.fillStyle = ORANGE; g.fill(); g.clip(); yield* heightLines(g, 694, 945, 1250, 1108, 2, 1.7, 0.42, LINES, 1.05); g.restore();
  // CRF: dark letters with a thin orange edge; on the left side the word is the right way round, not mirrored
  const letters = () => { g.lineJoin = 'round'; g.strokeStyle = ORANGE; g.lineWidth = 2.6; g.beginPath(); path(g, CR); path(g, R_EYE); g.stroke(); area(g, DARK, CR, R_EYE); };
  if (!left) letters(); else {
    // the same three letters set in the mirrored field: the slope of the field stays, so the word is sheared the other way
    g.save(); g.beginPath(); g.rect(836, 940, 376, 62); g.clip(); area(g, ORANGE, [843, 974, 851, 967, 865, 960, 908, 949, 920, 948.5, 1000, 956, 1115, 966, 1200, 977, 1206, 991, 1122, 998, 1054, 991, 965, 984]); g.restore();
    g.save(); g.translate(1024, 0); g.scale(-1, 1); g.transform(1, -0.085, 0, 1, 0, 0); g.translate(-1024, 0); g.translate(0, 0.5); g.lineJoin = 'round'; const L = CR.map((v, i) => (i % 2 ? v - (CR[i - 1] - 1024) * 0.055 : v)), E = R_EYE.map((v, i) => (i % 2 ? v - (R_EYE[i - 1] - 1024) * 0.055 : v)); g.strokeStyle = BARE; g.beginPath(); area(g, DARK, L, E); g.strokeStyle = ORANGE; g.lineWidth = 1.6; g.beginPath(); path(g, L); path(g, E); g.stroke(); g.restore();
  }
  if (!left) area(g, WHITE, ...N300); else { g.save(); g.translate(947, 0); g.scale(-1, 1); g.transform(1, -0.17, 0, 1, 0, 0); g.translate(-947, 0); area(g, WHITE, ...N300); g.restore(); }
  // ACERBIS on the tank, along its edge
  g.save(); g.translate(987, 881); if (left) { g.scale(-1, 1); g.rotate(-0.255); } else g.rotate(0.255); g.fillStyle = BARE; acerbis(g, -47, -8, 16.4, WHITE, 0.2); g.restore();
  g.restore();
}
function sidePanel(g) {
  g.save(); g.beginPath(); g.rect(8, PY, PW, PH); g.clip(); g.translate(8 - PANEL.x0 * PANEL.k, PY - PANEL.y0 * PANEL.k); g.scale(PANEL.k, PANEL.k);
  area(g, WHITE, [480, 1155, 675, 1155, 675, 1330, 480, 1330]);
  const F = [492, 1191, 498, 1193, 520, 1200, 545, 1204, 583, 1207, 598, 1204, 612, 1197, 628, 1187, 641, 1180, 642, 1206, 650, 1308.5, 624, 1307.5, 611, 1301, 592, 1284, 580, 1271, 568, 1268, 552, 1258, 492, 1240]; g.save(); g.beginPath(); path(g, F); g.fillStyle = BARE; g.fill(); g.clip(); for (const _ of heightLines(g, 480, 1178, 655, 1312, 1.8, 4.4, 0.36, DARK, 1.0)); g.restore(); g.restore();
}
let ink = null;
let run = null;
export function inkPicture() { while (!inkBit()); return ink; }
// A piece of painting. True when the picture is done.
export function inkBit() { if (!ink) { run ||= inkSteps(); if (run.next().done) run = null; } return !!ink; }
function* inkSteps() {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { alpha: false }); g.fillStyle = BARE; g.fillRect(0, 0, W, H);
  yield* shroud(g, false); yield; yield* shroud(g, true); yield; sidePanel(g); yield;
  const box = (n, fn) => { const [x, y, w, h] = PIC[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const text = (s, x, y, w, font, colour) => { g.font = font; g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, w); };
  const fit = (s, w, h, font, colour, squash = 1) => { g.save(); g.font = font; const m = g.measureText(s).width; g.translate(w / 2, h / 2); g.scale((w - 8) / m, squash); g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, h * 0.04); g.restore(); };
  box('acerbis', () => acerbis(g, 6, 8, 80, WHITE)); box('acerbisDark', () => acerbis(g, 6, 8, 74, DARK));
  box('bark', (w, h) => fit('Barkbusters', w, h, 'italic 900 88px Arial, Helvetica, sans-serif', WHITE)); box('renthal', (w, h) => fit('RENTHAL', w, h, 'italic 900 104px Arial, Helvetica, sans-serif', WHITE, 1.1));
  box('plate', (w, h) => { g.strokeStyle = DARK; g.lineWidth = 7; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 22); g.stroke(); for (const [s, y] of [['CRF', 92], ['300L', 216]]) { text(s, w / 2, y, w - 44, 'bold 138px Arial, Helvetica, sans-serif', DARK); } });
  box('phi', (w, h) => { g.translate(w / 2, h / 2); g.rotate(0.12); g.strokeStyle = WHITE; g.lineWidth = 8; g.beginPath(); g.ellipse(0, 0, 54, 58, 0, 0, 7); g.stroke(); g.fillStyle = WHITE; g.fillRect(-13, -82, 26, 164); g.lineWidth = 17; g.beginPath(); g.ellipse(0, 0, 33, 36, 0, 0, 7); g.stroke(); g.fillStyle = BARE; g.fillRect(-4, -60, 8, 120); });
  box('usb', (w, h) => { g.strokeStyle = WHITE; text('USB', w / 2, h / 2, w - 30, 'bold 62px Arial, Helvetica, sans-serif', WHITE); });
  box('andreani', (w, h) => { g.fillStyle = WHITE; g.fillRect(0, 0, w * 0.68, h); fit('andreani', w * 0.66, h, 'italic bold 52px Arial, Helvetica, sans-serif', DARK); });
  box('adventure', (w, h) => { g.strokeStyle = WHITE; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8); text('ADVENTURE', w / 2 + 14, h / 2 + 2, w - 60, 'bold 32px Arial, Helvetica, sans-serif', WHITE); });
  box('as', (w, h) => { g.strokeStyle = WHITE; g.lineWidth = 13; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); g.moveTo(14, h - 26); g.lineTo(48, 18); g.lineTo(70, h - 22); g.moveTo(132, 22); g.lineTo(96, 30); g.lineTo(88, 50); g.lineTo(122, 62); g.lineTo(112, h - 24); g.lineTo(74, h - 20); g.stroke(); });
  // net of the seat cover: threads between six-sided holes. One tile, with room round it so it doesn't smear far away; the same net lies under HONDA
  const net = (x, y, w, h, c) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = NET; g.fillRect(x, y, w, h); g.fillStyle = BARE; for (let i = -1; i <= w / c + 1; i++) for (let j = -1; j <= h / c + 1; j++) for (const a of [0, 0.5]) { const cx = x + (i + a) * c, cy = y + (j + a) * c; g.beginPath(); for (let q = 0; q < 6; q++) { const t = q / 6 * 6.28318; g.lineTo(cx + Math.cos(t) * c * 0.32, cy + Math.sin(t) * c * 0.235); } g.fill(); } g.restore(); };
  { const [x, y, w] = PIC.net; net(x - 45, y - 45, w + 90, w + 90, w / 4); const [a, b, c, d] = PIC.honda; net(a, b, c, d, 20); hondaText(g, a + 6, b + 4, (c - 12) / HONDA_ASPECT, '#0000a0'); }
  yield;
  // the phone on its holder: a dim map with the road ahead
  box('dash', (w, h) => { g.fillStyle = BARE; g.fillRect(0, 0, w, h); g.strokeStyle = GREY; for (const _ of heightLines(g, 0, 0, w, h, 6, 2.2, 0.5, GREY, 3)); g.strokeStyle = ORANGE; g.lineWidth = 11; g.lineJoin = 'round'; g.beginPath(); g.moveTo(w * 0.45, h); g.bezierCurveTo(w * 0.42, h * 0.7, w * 0.68, h * 0.62, w * 0.56, h * 0.4); g.bezierCurveTo(w * 0.5, h * 0.25, w * 0.62, h * 0.15, w * 0.7, 0); g.stroke(); g.fillStyle = WHITE; g.beginPath(); g.moveTo(w * 0.45, h * 0.7); g.lineTo(w * 0.5, h * 0.84); g.lineTo(w * 0.45, h * 0.8); g.lineTo(w * 0.4, h * 0.84); g.fill(); });
  ink = new THREE.CanvasTexture(cv); ink.anisotropy = 8; ink.generateMipmaps = true;
}
