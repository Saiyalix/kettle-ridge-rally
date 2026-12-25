// Fork signposts and name boards: enamel boards with a raised rim and bolts, the text drawn on a canvas, big enough to read from about 40 m.
import * as THREE from 'three';
import { REGIONS } from './palettes.js';
import { make } from './geo.js';
import { stone } from './props.js';

const REGION = { meadow: 'Green Hills', pines: 'Pine Woods', coast: 'The Coast', autumn: 'Amber Valley', canyon: 'Red Canyon', snow: 'High Pass' };
const ROAD = { tarmac: 'tarmac', gravel: 'gravel', dirt: 'dirt', sand: 'sand', snow: 'snow' };
const FONT = 'Overpass, "Trebuchet MS", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const stopColor = { fuel: '#e2583e', garage: '#3f7fae', cafe: '#c9862f', market: '#b0508a', camp: '#4f8f52', view: '#6a6fb0' };

// Measured once: every new font size costs the browser milliseconds, and width grows with size.
function fit(c, text, max, size, weight = 700) { c.font = `${weight} ${size}px ${FONT}`; const w = c.measureText(text).width; if (w > max) c.font = `${weight} ${Math.max(14, Math.floor(size * max / w * 0.99))}px ${FONT}`; }
// Little pictures, drawn in a 100 x 100 box.
export function icon(c, kind, x, y, s, col = '#fff', bg = '#333') {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round';
  const R = (a, b, w, h, r = 6) => { c.beginPath(); c.roundRect(a, b, w, h, r); c.fill(); };
  if (kind === 'fuel') { R(18, 14, 42, 74); c.fillStyle = bg; R(26, 23, 26, 20, 3); c.beginPath(); c.moveTo(62, 50); c.lineTo(72, 50); c.lineTo(72, 72); c.quadraticCurveTo(80, 82, 86, 70); c.lineTo(86, 36); c.lineTo(74, 24); c.stroke(); }
  else if (kind === 'garage') { c.lineWidth = 17; c.beginPath(); c.moveTo(26, 78); c.lineTo(62, 40); c.stroke(); c.lineWidth = 13; c.beginPath(); c.arc(69, 31, 17, 0.5, 5.0); c.stroke(); }
  else if (kind === 'cafe') { R(20, 40, 46, 40, 12); c.beginPath(); c.arc(68, 56, 12, -1.4, 1.4); c.stroke(); c.lineWidth = 6; for (const q of [32, 46, 58]) { c.beginPath(); c.moveTo(q, 30); c.quadraticCurveTo(q - 8, 22, q, 12); c.stroke(); } }
  else if (kind === 'market') { c.beginPath(); c.moveTo(12, 44); c.lineTo(24, 16); c.lineTo(76, 16); c.lineTo(88, 44); c.closePath(); c.fill(); R(20, 50, 8, 38, 2); R(72, 50, 8, 38, 2); R(20, 62, 60, 12, 2); }
  else if (kind === 'camp') { c.beginPath(); c.moveTo(50, 14); c.lineTo(92, 86); c.lineTo(8, 86); c.closePath(); c.fill(); c.fillStyle = bg; c.beginPath(); c.moveTo(50, 44); c.lineTo(66, 86); c.lineTo(34, 86); c.closePath(); c.fill(); }
  else { c.beginPath(); c.moveTo(6, 82); c.lineTo(36, 30); c.lineTo(54, 60); c.lineTo(66, 42); c.lineTo(94, 82); c.closePath(); c.fill(); c.beginPath(); c.arc(74, 22, 10, 0, 7); c.fill(); }
  c.restore();
}
const km = m => (m / 1000).toFixed(1).replace(/\.0$/, '') + ' km';

function board(spec, left, w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), bg = REGIONS[spec.region].sign, tip = h * 0.42, x0 = left ? tip : 0, x1 = left ? w : w - tip, pad = 20;
  c.fillStyle = '#fbf4e2'; c.beginPath(); shape(c, w, h, tip, left, 0); c.fill(); c.fillStyle = bg; c.beginPath(); shape(c, w, h, tip, left, 13); c.fill();
  const tx = x0 + (left ? 6 : 34), tw = x1 - x0 - (left ? 40 : 40), is = h * 0.36;
  c.fillStyle = '#fffaf0'; c.textBaseline = 'middle'; c.textAlign = 'left'; const name = REGION[spec.region] || spec.region; fit(c, name, tw, Math.round(h * 0.42)); c.fillText(name, tx, h * 0.335);
  c.fillStyle = stopColor[spec.stop] || '#666'; c.beginPath(); c.roundRect(tx, h * 0.575, is, is * 0.86, 12); c.fill(); icon(c, spec.stop, tx + is * 0.12, h * 0.575 + is * 0.05, is * 0.76, '#fffaf0', stopColor[spec.stop]);
  c.fillStyle = '#fde9b8'; const right = km(spec.length); c.font = `700 ${Math.round(h * 0.235)}px ${FONT}`; const rw = c.measureText(right).width; c.fillText(right, tx + tw - rw, h * 0.735);
  const line = spec.stopName || spec.stop; c.fillStyle = '#fffaf0'; fit(c, line, tw - is - rw - 34, Math.round(h * 0.215), 600); c.fillText(line, tx + is + 14, h * 0.68 - 0); c.fillStyle = 'rgba(255,250,240,.78)'; c.font = `600 ${Math.round(h * 0.125)}px ${FONT}`; c.fillText(ROAD[spec.road] + (spec.weather && spec.weather !== 'clear' ? ' · ' + spec.weather : ''), tx + is + 14, h * 0.86);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function shape(c, w, h, tip, left, m) { const r = 16; if (left) { c.moveTo(m * 1.25, h / 2); c.lineTo(tip, m); c.lineTo(w - m - r, m); c.arcTo(w - m, m, w - m, h / 2, r); c.arcTo(w - m, h - m, w - m - r, h - m, r); c.lineTo(tip, h - m); } else { c.moveTo(w - m * 1.25, h / 2); c.lineTo(w - tip, m); c.lineTo(m + r, m); c.arcTo(m, m, m, h / 2, r); c.arcTo(m, h - m, m + r, h - m, r); c.lineTo(w - tip, h - m); } c.closePath(); }

// Enamel on steel: a soft shine, and a little light of its own so the words can always be read.
const enamel = (t, glow) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, metalness: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow });
const W = 4.7, H = 1.62;
function armGeo(left) {                                    // a flat arrow-shaped plate; uv covers the canvas
  const tip = H * 0.42, a = W / 2, b = H / 2, pts = left ? [[-a, 0], [-a + tip, -b], [a, -b], [a, b], [-a + tip, b]] : [[a, 0], [a - tip, b], [-a, b], [-a, -b], [a - tip, -b]];
  const p = [], uv = [], n = []; const add = (x, y, z, nz) => { p.push(x, y, z); n.push(0, 0, nz); uv.push(nz > 0 ? x / W + 0.5 : 0.5, nz > 0 ? y / H + 0.5 : 0.965); };
  for (let i = 1; i < 4; i++) { add(...pts[0], 0.05, 1); add(...pts[i], 0.05, 1); add(...pts[i + 1], 0.05, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// The plate behind the picture: sides, back with two battens, a rounded rim all round, bolts through the board.
const up = (g, x, y, z, fn) => g.in(x, y, z, 0, fn, 1, Math.PI / 2);
function backGeo(left) { return make(g => { const tip = H * 0.42, a = W / 2, b = H / 2, s = left ? -1 : 1, P = [[s * a, 0], [s * (a - tip), b], [-s * a, b], [-s * a, -b], [s * (a - tip), -b]], q = s < 0 ? P.slice().reverse() : P;
  g.surf('paint').col('#c9bda2'); for (let i = 1; i < 4; i++) g.tri(...q[0], -0.05, ...q[i], -0.05, ...q[i + 1], -0.05); 
  g.col('#fbf4e2'); for (let i = 0; i < 5; i++) { const A = q[i], B = q[(i + 1) % 5]; g.quad([...A, 0.049], [...A, -0.05], [...B, -0.05], [...B, 0.049]); g.bar(...A, 0.046, ...B, 0.046, 0.030, 6); }
  for (const A of q) g.blob(A[0], A[1], 0.046, 0.032, 0.032, 0.032, 0, 0, 1);
  g.surf('wood').col('#8a6646'); for (const x of [-0.95, 0.95]) g.rbox(x + (left ? 0.28 : -0.28), -0.62, -0.085, 0.14, 1.24, 0.06, 0.012);
  g.surf('metal').col('#d9dbdc'); for (const x of [-0.95, 0.95]) for (const y of [-0.70, 0.70]) up(g, x + (left ? 0.28 : -0.28), y, 0.050, () => g.lathe(0, 0, 0, [[0.040, 0], [0.036, 0.014], [0.018, 0.024], [0, 0.026]], 9)); }); }
const postGeo = () => make(g => { for (const x of [-0.95, 0.95]) {
  g.surf('wood').col('#8a6646'); g.rbox(x, -0.6, -0.20, 0.20, 5.62, 0.20, 0.030); g.col('#75563b'); g.lathe(x, 5.02, -0.20, [[0.19, 0], [0.20, 0.03], [0.19, 0.07], [0.06, 0.18], [0, 0.19]], 4, 0.2); g.surf('metal').col('#5a5e66'); for (const y of [2.05, 2.45, 3.78, 4.18]) g.rbox(x, y, -0.20, 0.225, 0.055, 0.225, 0.008);
  g.surf('stone'); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + x, r = 0.15 + 0.05 * ((i * 7) % 3); g.col(['#b5a994', '#a39782', '#c2b7a3'][i % 3]); stone(g, x + Math.cos(a) * 0.25, r * 0.35, -0.20 + Math.sin(a) * 0.25, r, r * 0.7, r, i + (x > 0 ? 9 : 0), 8, 5); } g.surf('leaf'); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.40 + 0.1 * (i % 2); g.col(i % 2 ? '#7fa648' : '#5f8f42'); g.bar(x + Math.cos(a) * r, -0.02, -0.2 + Math.sin(a) * r, x + Math.cos(a) * (r + 0.08), 0.22 + 0.06 * (i % 3), -0.2 + Math.sin(a) * (r + 0.08), 0.018, 3, 0.002); } } });

let shared = null;
// sign: { x, y, z, heading, left: spec, right: spec }. Faces the rider who comes along `heading`.
export function makeForkSign(sign, M) {
  if (!shared) shared = { l: armGeo(true), r: armGeo(false), lb: backGeo(true), rb: backGeo(false), post: postGeo() };
  const G = new THREE.Group(), post = new THREE.Mesh(shared.post, M.solid); post.castShadow = post.receiveShadow = true; G.add(post); const tex = [];
  for (const [spec, left, y] of [[sign.left, true, 3.95], [sign.right, false, 2.22]]) {
    const t = board(spec, left, 1024, Math.round(1024 * H / W)); tex.push(t); const m = new THREE.Mesh(left ? shared.l : shared.r, enamel(t, 0.12));
    const x = left ? -0.28 : 0.28; m.position.set(x, y, 0.0); G.add(m); const b = new THREE.Mesh(left ? shared.lb : shared.rb, M.solid); b.position.copy(m.position); b.castShadow = b.receiveShadow = true; G.add(b); m.userData.sign = true; tex.push(m.material);
  }
  G.position.set(sign.x, sign.y, sign.z); G.rotation.y = sign.heading + Math.PI - 0.10; G.scale.setScalar(1.0);
  // shift away from the road so the boards don't hang over it
  G.position.x += -Math.cos(sign.heading) * 1.1; G.position.z += Math.sin(sign.heading) * 1.1;
  return { group: G, setNight(n) { for (const o of tex) if (o.isMaterial) o.emissiveIntensity = 0.10 + 0.42 * n; }, dispose() { for (const o of tex) o.dispose(); } };
}
// A name board above a door. w metres wide.
export function nameBoard(name, kind, w = 4, bg = '#2f5f58', M = null) {
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#fbf4e2'; c.fillRect(0, 0, 768, 128); c.fillStyle = bg; c.fillRect(8, 8, 752, 112);
  c.fillStyle = '#fff6e0'; c.textBaseline = 'middle'; icon(c, kind, 26, 20, 88, '#ffe2a0', bg); c.textAlign = 'center'; fit(c, name, 600, 78); c.fillText(name, 432, 68);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const h = w / 6, G = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), enamel(t, 0.12)); G.add(m);
  const f = new THREE.Mesh(make(g => { const a = w / 2, b = h / 2, d = 0.028; g.surf('paint').col('#fbf4e2'); g.rbox(0, -b - 0.02, -0.045, w + 0.04, h + 0.04, 0.08, 0.012); for (const s of [1, -1]) { g.rbox(0, s * b - d, 0.004, w + 0.10, d * 2, 0.06, 0.020); g.rbox(s * a, -b - d, 0.004, d * 2, h + d * 2, 0.06, 0.020); } g.surf('metal').col('#d9a843'); for (const x of [-a + 0.10, a - 0.10]) for (const y of [-b + 0.10, b - 0.10]) up(g, x, y, 0, () => g.lathe(0, 0, 0, [[0.026, 0], [0.022, 0.012], [0, 0.018]], 8)); }), M || new THREE.MeshLambertMaterial({ vertexColors: true })); f.castShadow = f.receiveShadow = true; G.add(f);
  return { mesh: G, dispose() { t.dispose(); m.geometry.dispose(); f.geometry.dispose(); m.material.dispose(); }, setNight(n) { m.material.emissiveIntensity = 0.1 + 0.6 * n; } };
}
