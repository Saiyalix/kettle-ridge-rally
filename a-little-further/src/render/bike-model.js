// The owner's 2006 Honda XL650V Transalp, traced from their photo (docs/ref/README.md). Luggage off.
// Every shape below is written in photo pixels and turned into metres by P(): the photo is a square side view, 525 px = 1 m.
// Origin: on the ground midway between the wheels, +z forward, right side of the bike = -x.
import * as THREE from 'three';
import { Parts, v3, at, rod, tube, box, ball, cyl, plate, rbox, joinUv } from './bike-parts.js';
import { PAINT, SIDE, sideTexture, hondaTexture, plateTexture } from './decals.js';

const K = 525, Z = px => (px - 1026) / K, Y = py => (1343 - py) / K;
const P = (px, py, x = 0) => v3(x, Y(py), Z(px));
const PL = pts => pts.map(p => [Z(p[0]), Y(p[1])]);
export const WHEEL = { front: P(1420, 1172), rear: P(631, 1170), rF: 0.329, rR: 0.327 };
export const RIDER = { seat: P(905, 868), grip: v3(0.4, Y(707), Z(1176)), peg: v3(0.17, Y(1118), Z(955)) };   // where the rider's body goes

const C = { black: '#1b1c1f', soft: '#26282c', frame: '#2c2e33', tyre: '#2a2b2e', rim: '#1d222a', alu: '#c9ccd1', steel: '#a9a9a6', engine: '#8f9092', engineDark: '#5c5e62', cover: '#b4ac9c', seat: '#55565c', seatRear: '#3b3c41', shield: '#3a3b40', rust: '#6b5a50', disc: '#d2d4d8' };

// ---- body shells: a side outline, puffed out to a width -------------------------------------------------------
// top/bottom: matching lists of photo points (column i runs from bottom[i] to top[i]). width(px, py, v, u) = half width.
// uv: use the side picture, but nothing of it past this photo column (the tank runs on under the fairing's lettering).
function shell(top, bottom, width, rows, side, uv) {
  const n = top.length, pos = [], uvs = [], idx = [], L = side === 'left';
  for (let i = 0; i < n; i++) for (let j = 0; j <= rows; j++) {
    const v = j / rows, px = bottom[i][0] + (top[i][0] - bottom[i][0]) * v, py = bottom[i][1] + (top[i][1] - bottom[i][1]) * v;
    const x = width(px, py, v, i / (n - 1));
    pos.push(L ? x : -x, Y(py), Z(px));
    if (uv) { const q = Math.min(px, uv); uvs.push(L ? (SIDE.x1 - q) / (SIDE.x1 - SIDE.x0) : (q - SIDE.x0) / (SIDE.x1 - SIDE.x0), 1 - (py - SIDE.y0) / (SIDE.y1 - SIDE.y0)); }
  }
  const w = rows + 1;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < rows; j++) {
    const a = i * w + j, b = a + w, c = a + 1, d = b + 1;
    if (L) idx.push(a, d, b, a, c, d); else idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals(); return seam(g);
}
// Where the left and right halves meet (x = 0) let the light run smoothly across.
function seam(g) { const q = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 1e-4) { const l = Math.hypot(n.getY(i), n.getZ(i)) || 1; n.setXYZ(i, 0, n.getY(i) / l, n.getZ(i) / l); } return g; }
// Read a value off a list of [key, value] pairs
const curve = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const u = (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]), s = u * u * (3 - 2 * u); return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * s; } return t[t.length - 1][1]; };
const mix = (a, b, t) => a + (b - a) * t;
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function refine(list, k) { const out = []; for (let i = 0; i < list.length - 1; i++) for (let j = 0; j < k; j++) out.push(list[i].map((v, n) => mix(v, list[i + 1][n], j / k))); out.push(list[list.length - 1]); return out; }

// Tank: columns [top x, top y, bottom x, bottom y] of the photo.
const TANK = [[950, 858, 951, 866], [954, 843, 962, 878], [964, 818, 980, 892], [985, 796, 1002, 904], [1012, 780, 1024, 915], [1040, 769, 1036, 930], [1066, 765, 1048, 940], [1086, 764, 1075, 938], [1106, 767, 1100, 936], [1126, 777, 1124, 938], [1150, 790, 1146, 944], [1170, 800, 1168, 950]];
const TOP = refine(TANK.map(c => [c[0], c[1]]), 2), BOT = refine(TANK.map(c => [c[2], c[3]]), 2);
const tankW = (px, py, v) => curve([[949, 0.02], [956, 0.075], [972, 0.108], [1000, 0.135], [1060, 0.168], [1120, 0.192], [1170, 0.19]], px) * curve([[0, 0.88], [0.3, 1], [0.6, 0.93], [0.8, 0.72], [0.92, 0.46], [1, 0]], v);
// One-piece fairing: for every height, where it starts (towards the tank) and how far forward the nose reaches.
const REAR = [[722, 1330], [735, 1318], [752, 1308], [772, 1300], [784, 1284], [790, 1250], [793, 1190], [796, 1150], [806, 1132], [824, 1121], [850, 1119], [900, 1126], [932, 1129], [944, 1146], [961, 1155], [980, 1152], [996, 1146], [1030, 1131], [1041, 1136], [1050, 1156]];
const NOSE = [[722, 1343], [735, 1349], [760, 1367], [785, 1381], [805, 1389], [828, 1394], [850, 1391], [866, 1380], [885, 1370], [905, 1364], [925, 1352], [950, 1331], [989, 1277], [1037, 1219], [1050, 1168]];
const line = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return mix(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
const WIDE = [[722, 0.165], [765, 0.2], [800, 0.226], [860, 0.252], [920, 0.249], [985, 0.218], [1050, 0.165]];
const open = py => sm(868, 900, py) * 0.6;                                    // below the nose the two sides stay apart, with the fork between them
function fairW(px, py) {
  const front = line(NOSE, py), D = 205, t = Math.max(0, Math.min(1, (px - (front - D)) / D)), o = open(py);
  const round = o + (1 - o) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.5), d = Math.hypot((px - 1200) / 46, (py - 930) / 70);
  const waist = 1 - 0.1 * (1 - sm(1118, 1165, px));                              // tucks in to meet the tank
  return curve(WIDE, py) * round * waist - 0.02 * Math.max(0, 1 - d * d);
}
// the point on the nose at height py and distance x from the centre line (for things that lie flush in it)
const noseX = (x, py) => { const f = Math.pow(Math.min(1, Math.abs(x) / curve(WIDE, py)), 2); return line(NOSE, py) - 205 + 205 * Math.pow(1 - f, 1 / 2.6); };
function fairing(side) {
  const L = side === 'left', pos = [], uv = [], idx = [], rows = [], N = 30;
  for (let py = 722; py < 1050; py += py < 800 ? 6 : 11) rows.push(py); rows.push(1050);
  for (const py of rows) for (let i = 0; i <= N; i++) {
    const a = line(REAR, py), b = line(NOSE, py), px = b - (b - a) * Math.pow(1 - i / N, 1.9), x = i === N && open(py) < 0.02 ? 0 : fairW(px, py);
    pos.push(L ? x : -x, Y(py), Z(px)); uv.push(L ? (SIDE.x1 - px) / (SIDE.x1 - SIDE.x0) : (px - SIDE.x0) / (SIDE.x1 - SIDE.x0), 1 - (py - SIDE.y0) / (SIDE.y1 - SIDE.y0));
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (L) idx.push(a, d, b, a, c, d); else idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the grid is wound for the right side; make sure the light falls on the outside
  const n = g.attributes.normal, m = Math.floor(rows.length * 0.45) * (N + 1) + 8; if ((L ? 1 : -1) * n.getX(m) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return seam(g);
}
// a patch lying on the fairing: rows of [py, px from, px to] on one side
function patch(rowsIn, s, out, nx = 4) {
  const rows = refine(rowsIn, 2).map((r, i, A) => r), pos = [], idx = [];
  rows.forEach(r => { for (let i = 0; i <= nx; i++) { const px = mix(r[1], r[2], i / nx); pos.push(s * (fairW(px, r[0]) + out), Y(r[0]), Z(px) + out * 0.6); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// side panels
const SP = [[670, 883, 671, 886], [682, 858, 700, 915], [712, 866, 740, 954], [745, 877, 770, 984], [780, 889, 800, 1006], [815, 901, 832, 1016], [850, 914, 864, 1027], [885, 926, 893, 1037], [920, 939, 922, 1046], [945, 948, 938, 1047], [962, 954, 942, 1036], [966, 966, 943, 1008]];
// seat, seen from the side: top edge and lower edge
const SEAT = [[592, 838, 592, 850], [606, 814, 612, 850], [650, 807, 650, 852], [700, 812, 690, 858], [742, 822, 730, 870], [775, 838, 770, 884], [806, 856, 806, 896], [845, 869, 850, 910], [885, 873, 893, 926], [915, 869, 930, 940], [936, 858, 965, 955], [952, 848, 1000, 957], [975, 864, 1024, 945], [1006, 888, 1036, 932], [1030, 912, 1038, 929]];

function wheel(front) {
  const g = new THREE.Group(), r = front ? WHEEL.rF : WHEEL.rR, tw = front ? 0.047 : 0.066, ts = front ? 0.052 : 0.07, p = new Parts();
  const turn = at(v3(0, 0, 0), 0, Math.PI / 2, 0);
  const tyre = new THREE.TorusGeometry(r - ts, ts, 8, 36); tyre.scale(1, 1, tw / ts); p.add(tyre, C.tyre, { m: turn });
  // tread blocks
  const n = front ? 34 : 30; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? 0.5 : 0)) / n * Math.PI * 2; p.add(box(tw * 0.62, 0.012, 0.034), '#222326', { m: new THREE.Matrix4().makeRotationX(a).multiply(at(v3(s * tw * 0.42, r - 0.003, 0), 0, s * 0.35, -s * 0.33)), flat: true }); }
  const rr = r - ts * 1.9; const rim = new THREE.TorusGeometry(rr, 0.013, 5, 36); rim.scale(1, 1, front ? 2.2 : 3); p.add(rim, C.rim, { m: turn });
  p.add(cyl(0.032, front ? 0.12 : 0.16, 10), C.engineDark, { m: at(v3(0, 0, 0), 0, 0, Math.PI / 2) });
  const spokes = front ? 18 : 16; for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2, s = i % 2 ? 1 : -1, b = a + s * 0.32; p.add(rod(v3(s * 0.045, Math.cos(a) * 0.03, Math.sin(a) * 0.03), v3(0, Math.cos(b) * rr, Math.sin(b) * rr), 0.0032, 0.0032, 4), '#33363c'); }
  // drilled discs
  const disc = x => {
    const ro = front ? 0.128 : 0.122, ri = front ? 0.09 : 0.08, circle = (r, n, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => new THREE.Vector2(cx + Math.cos(i / n * 6.2832) * r, cy + Math.sin(i / n * 6.2832) * r));
    const sh = new THREE.Shape(circle(ro, 26)); sh.holes.push(new THREE.Path(circle(ri, 18))); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rm = (ro + ri) / 2 + (i % 2 ? 0.009 : -0.009); sh.holes.push(new THREE.Path(circle(0.0052, 4, Math.cos(a) * rm, Math.sin(a) * rm))); }
    p.add(new THREE.ShapeGeometry(sh), C.disc, { m: at(v3(x, 0, 0), 0, Math.PI / 2, 0) });
    p.add(cyl(ri * 0.98, 0.006, 6), front ? '#8a7a55' : '#4a4c52', { m: at(v3(x, 0, 0), 0, 0, Math.PI / 2) });
  };
  if (front) { disc(-0.075); disc(0.07); } else { disc(-0.075); p.add(cyl(0.088, 0.008, 24), '#6b6d70', { m: at(v3(0.085, 0, 0), 0, 0, Math.PI / 2) }); }
  return { group: g, parts: p };
}

export function makeBike({ shadows = true } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(), steer = new THREE.Group();
  const metal = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 28, specular: 0x222222, side: THREE.DoubleSide });
  const dull = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const p = new Parts(), f = new Parts();                       // p = everything on the frame, f = everything that turns with the bars

  // -- painted panels, with their picture ---------------------------------------------------------------------
  const texR = sideTexture('right'), texL = sideTexture('left'), paint = {};
  for (const s of ['right', 'left']) {
    const m = new THREE.MeshPhongMaterial({ map: s === 'left' ? texL : texR, shininess: 14, specular: 0x1c1a16, side: THREE.DoubleSide }); paint[s] = m;
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.045, 0.046, 0.05);'); };   // black on the inside
    const rs = refine(SP.map(c => [c[0], c[1]]), 2), rb = refine(SP.map(c => [c[2], c[3]]), 2);
    const panelW = (px, py, v) => curve([[670, 0.115], [760, 0.15], [860, 0.158], [930, 0.145], [966, 0.125]], px) * (0.93 + 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.1)));
    const skin = new THREE.Mesh(joinUv([shell(TOP, BOT, tankW, 12, s, 1115), fairing(s), shell(rs, rb, panelW, 5, s, 9999)]), m); skin.castShadow = shadows; body.add(skin);
  }
  // the edge of the tail under the seat
  p.add(plate(PL([[590, 850], [700, 862], [830, 905], [960, 960], [940, 975], [800, 925], [690, 885], [600, 872]]), 0, 0.24), C.soft);
  p.add(plate(PL([[985, 900], [1040, 925], [1190, 925], [1180, 975], [1130, 985], [1060, 970], [990, 985], [940, 1010], [945, 950]]), 0, 0.15), '#202226');   // airbox: nothing to see through

  // -- seat ----------------------------------------------------------------------------------------------------
  const st = refine(SEAT.map(c => [c[0], c[1]]), 2), sb = refine(SEAT.map(c => [c[2], c[3]]), 2);
  const seatW = (px, py, v) => curve([[592, 0.075], [640, 0.115], [740, 0.128], [850, 0.15], [930, 0.14], [1000, 0.128], [1036, 0.15]], px) * curve([[0, 1], [0.45, 1], [0.75, 0.88], [0.92, 0.55], [1, 0]], v);
  for (const s of ['right', 'left']) { const g = shell(st, sb, seatW, 8, s); p.add(g, C.seat); }
  p.add(rbox(0.2, 0.05, 0.3, 0.02), C.seatRear, { m: at(P(668, 834), 0.02, 0, 0) });

  // -- tail: light, mudguard, plate, carrier ---------------------------------------------------------------------
  p.add(plate(PL([[512, 852], [600, 838], [690, 868], [672, 905], [575, 872], [500, 930], [440, 986], [415, 982], [470, 905]]), 0, 0.17, 0.006), C.soft);
  p.add(plate(PL([[446, 744], [468, 738], [604, 792], [604, 803], [468, 758], [446, 754]]), 0, 0.19, 0.004), C.black);          // small carrier plate
  for (const x of [-0.08, 0.08]) { p.add(rod(P(508, 768, x), P(540, 845, x), 0.009), C.alu); p.add(rod(P(596, 796, x), P(612, 838, x), 0.009), C.alu); }
  const bigTail = new THREE.Mesh(plate(PL([[473, 813], [488, 808], [524, 836], [528, 851], [510, 849], [480, 831]]), 0, 0.15, 0.013), new THREE.MeshPhongMaterial({ color: '#b5201c', emissive: '#7a0f0c', emissiveIntensity: 0.5, shininess: 60 })); body.add(bigTail);
  const plateM = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshLambertMaterial({ map: plateTexture(), side: THREE.DoubleSide })); plateM.position.copy(P(462, 905)); plateM.rotation.set(-0.62, Math.PI, 0, 'YXZ'); body.add(plateM);
  for (const s of [-1, 1]) { p.add(rod(P(520, 868, s * 0.06), P(515, 868, s * 0.14), 0.008), C.black); const g = ball(0.026, 8, 6); g.scale(1, 0.8, 1.2); p.add(g, '#d98a2b', { m: at(P(512, 868, s * 0.155)) }); }

  // -- silencers and heat shield (right side), like the photo ------------------------------------------------------
  for (const [ax, ay, bx, by, x] of [[568, 893, 664, 922, -0.155], [562, 933, 658, 964, -0.165]]) {
    p.add(rod(P(ax, ay, x), P(bx, by, x), 0.041, 0.043, 16), '#aeb0b2'); p.add(rod(P(ax - 16, ay - 5, x), P(ax, ay, x), 0.031, 0.041, 16), '#c4c6c7'); p.add(rod(P(ax - 18, ay - 5.5, x), P(ax - 15, ay - 4.6, x), 0.017, 0.017, 10), '#141414');
    p.add(rod(P(ax + 22, ay + 6.8, x), P(ax + 26, ay + 8, x), 0.0445, 0.0445, 16), '#8b8d90');
  }
  p.add(plate(PL([[664, 892], [700, 912], [740, 965], [800, 1012], [846, 1062], [838, 1082], [812, 1068], [782, 1036], [742, 1030], [690, 990], [662, 978], [656, 930]]), -0.155, 0.1, 0.02), C.shield);
  p.add(tube([P(830, 1066, -0.12), P(862, 1110, -0.11), P(885, 1160, -0.09)], 0.03), C.rust);

  // -- swingarm, chain side, footrest plates -----------------------------------------------------------------------
  for (const x of [-0.115, 0.115]) p.add(plate(PL([[592, 1149], [720, 1132], [832, 1122], [880, 1122], [880, 1158], [832, 1158], [720, 1168], [594, 1184]]), x, 0.03, 0.004), C.alu);
  p.add(box(0.24, 0.05, 0.07), C.alu, { m: at(P(800, 1138)) });
  p.add(plate(PL([[640, 1090], [720, 1074], [800, 1088], [800, 1096], [720, 1086], [645, 1100]]), 0.09, 0.05), C.black);        // chain guard
  p.add(tube([P(632, 1140, 0.085), P(760, 1118, 0.085), P(900, 1112, 0.085), P(905, 1140, 0.085), P(760, 1178, 0.085), P(632, 1206, 0.085)], 0.009, { closed: true, tension: 0.1 }), '#4a4238');
  for (const x of [-0.17, 0.15]) {
    p.add(plate(PL([[732, 1054], [772, 1047], [780, 1034], [799, 1040], [822, 1068], [953, 1094], [970, 1115], [969, 1163], [950, 1158], [879, 1131], [796, 1108]]), x, 0.018, 0.003), C.alu);
    const s = Math.sign(x); p.add(cyl(0.013, 0.012, 10), C.black, { m: at(P(953, 1122, x + s * 0.012), 0, 0, Math.PI / 2) });
    p.add(rod(P(955, 1120, x), P(955, 1120, x + s * 0.085), 0.013), C.black); p.add(rod(P(748, 1068, x + s * 0.012), P(792, 1104, x + s * 0.03), 0.015), C.black);
  }
  p.add(rod(P(845, 1000, -0.02), P(870, 1120, -0.02), 0.035), '#d8d3c4');                                                           // rear shock

  // -- frame and engine -------------------------------------------------------------------------------------------
  for (const x of [-0.1, 0.1]) { p.add(tube([P(690, 890, x * 0.9), P(850, 1000, x), P(945, 1040, x), P(940, 1150, x)], 0.016), C.frame); p.add(tube([P(1240, 850, x * 0.4), P(1130, 900, x * 0.8), P(960, 960, x)], 0.02), C.frame); p.add(tube([P(1240, 860, x * 0.4), P(1200, 1000, x * 0.7), P(1150, 1130, x)], 0.018), C.frame); }
  p.add(box(0.27, 0.19, 0.36), C.engineDark, { m: at(P(1030, 1110)) }); p.add(box(0.2, 0.1, 0.3), C.engine, { m: at(P(1050, 1052)) });
  const cylinder = (ax, ay, bx, by, r) => {
    const a = P(ax, ay), b = P(bx, by), rot = Math.atan2(a.z - b.z, a.y - b.y), L = a.distanceTo(b), M = k => at(b.clone().lerp(a, k), rot);
    p.add(rbox(r * 2.1, L * 0.62, r * 1.9, 0.02), C.engineDark, { m: M(0.3) }); for (let i = 0; i < 6; i++) p.add(rbox(r * 2.4, 0.007, r * 2.15, 0.003), C.engine, { m: M(0.08 + i * 0.09), flat: true });
    p.add(rbox(r * 2.3, L * 0.4, r * 2, 0.025), C.engine, { m: M(0.8) }); p.add(rbox(r * 2.0, 0.03, r * 1.6, 0.012), '#a9abad', { m: M(1.0) });
  };
  cylinder(1026, 950, 1072, 1048, 0.068); cylinder(1142, 948, 1106, 1050, 0.06);
  p.add(cyl(0.092, 0.035, 28), C.engine, { m: at(P(1044, 1105, -0.15), 0, 0, Math.PI / 2) }); p.add(cyl(0.074, 0.02, 28, 0.08), C.cover, { m: at(P(1044, 1105, -0.172), 0, 0, Math.PI / 2) });
  p.add(cyl(0.085, 0.05, 24), C.engine, { m: at(P(1040, 1110, 0.15), 0, 0, Math.PI / 2) });
  p.add(plate(PL([[1112, 1091], [1162, 1070], [1222, 1056], [1212, 1096], [1196, 1130], [1148, 1184], [1060, 1213], [900, 1206], [834, 1196], [832, 1160], [860, 1152], [1000, 1160], [1086, 1158]]), 0, 0.292, 0.018), C.black);
  p.add(plate(PL([[830, 1158], [910, 1150], [1010, 1156], [1088, 1150], [1090, 1186], [1000, 1204], [840, 1196]]), -0.125, 0.06, 0.012), '#232428');
  p.add(box(0.3, 0.17, 0.05), '#1d1f22', { m: at(P(1216, 925), -0.1) });                                                             // radiator behind the vents
  p.add(tube([P(1160, 1070, -0.03), P(1190, 1120, -0.04), P(1150, 1170, -0.05), P(1000, 1190, -0.06)], 0.02), C.rust);
  p.add(rod(P(900, 1190, 0.13), P(760, 1240, 0.2), 0.01), C.black);                                                                  // side stand, folded

  // -- crash bars and side racks -----------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const w = (px, py, x) => P(px, py, s * x);
    p.add(tube([w(950, 1010, 0.09), w(979, 1003, 0.16), w(1030, 1019, 0.2), w(1078, 1054, 0.22), w(1125, 1061, 0.235), w(1219, 1057, 0.235), w(1290, 1000, 0.2), w(1324, 965, 0.12)], 0.0135, { seg: 36, tension: 0.15 }), C.black);
    p.add(tube([w(1128, 1060, 0.235), w(1160, 1008, 0.262), w(1192, 957, 0.285), w(1212, 946, 0.285), w(1280, 953, 0.262), w(1344, 960, 0.13)], 0.0135, { seg: 36, tension: 0.12 }), C.black);
    p.add(tube([w(784, 1194, 0.12), w(860, 1214, 0.16), w(959, 1226, 0.18), w(1066, 1218, 0.19), w(1106, 1188, 0.205), w(1162, 1122, 0.225), w(1200, 1062, 0.232)], 0.013, { seg: 36, tension: 0.12 }), C.black);
    p.add(tube([w(522, 850, 0.13), w(500, 870, 0.2), w(477, 934, 0.225), w(487, 954, 0.225), w(661, 993, 0.225), w(694, 905, 0.215), w(684, 884, 0.2), w(640, 872, 0.16), w(560, 855, 0.13)], 0.0095, { seg: 44, tension: 0.12 }), C.black);
  }
  p.add(rod(P(1344, 960, -0.13), P(1344, 960, 0.13), 0.0125), C.black);

  // -- cockpit ------------------------------------------------------------------------------------------------------
  p.add(plate(PL([[1262, 806], [1300, 784], [1318, 748], [1308, 722], [1334, 728], [1340, 790], [1310, 830]]), 0, 0.23, 0.02), '#3b3d42');
  for (const [x, r] of [[0.062, 0.042], [-0.05, 0.05]]) { p.add(cyl(r, 0.02, 20), '#ececea', { m: at(P(1303, 752, x), Math.PI / 2 + 0.35) }); p.add(cyl(r + 0.006, 0.016, 20), C.black, { m: at(P(1304, 753, x), Math.PI / 2 + 0.35) }); }
  // clear indicators let into the fairing, big headlight in the nose
  for (const s of [-1, 1]) {
    const rows = [[848, 1311, 1316], [858, 1318, 1337], [870, 1333, 1352], [884, 1343, 1361], [898, 1348, 1363], [910, 1346, 1359], [922, 1341, 1351]];
    p.add(patch(rows.map(([y, a, b]) => [y, a - 2, b + 2]), s, 0.0015), '#5a5c5e'); p.add(patch(rows, s, 0.004), '#e6eaec'); p.add(patch([[900, 1349, 1361], [910, 1347, 1358], [920, 1342, 1351]], s, 0.0055), '#e79a3c');
  }
  const lampMat = new THREE.MeshPhongMaterial({ color: '#c4ced2', emissive: '#fff2cf', emissiveIntensity: 0.15, shininess: 90, specular: 0x888888 });
  const lens = (hw, y0, y1, out) => {          // lies flush in the nose, corners rounded off
    const pos = [], idx = [], nx = 16, ny = 8; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny * 2 - 1, u = i / nx * 2 - 1, x = hw * u * Math.sqrt(1 - 0.42 * v * v), py = mix(y0, y1, (v * Math.sqrt(1 - 0.35 * u * u) + 1) / 2); pos.push(x, Y(py), Z(noseX(x, py)) + out); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  p.add(lens(0.15, 775, 869, 0.002), '#2a2c30'); const lamp = new THREE.Mesh(lens(0.139, 780, 864, 0.005), lampMat); body.add(lamp);
  p.add(lens(0.139, 780, 795, 0.0075), '#93a0a6'); p.add(lens(0.004, 797, 862, 0.0075), '#93a0a6');                                       // chrome brow and the split in the glass
  p.add(plate(PL([[1290, 868], [1366, 868], [1352, 905], [1322, 952], [1280, 960]]), 0, 0.27, 0.02), '#232529');                          // dark mouth under the lamp
  // screen: a tall curved sheet, clear with a dark edge
  const sw = [], si = [], NX = 14, NY = 8, scr = (u, v0) => {   // u -1..1 across, v 0..1 up
    const v = v0 * (1 - 0.24 * Math.pow(Math.abs(u), 5));
    const front = [mix(1350, 1259, Math.pow(v, 0.95)), mix(736, 584, v)], back = [mix(1296, 1216, v), mix(738, 642, v)], a = u * 1.25, w = mix(0.2, 0.135, v * v);
    const k = (1 - Math.cos(a)) / (1 - Math.cos(1.25)); return v3(w * Math.sin(a) / Math.sin(1.25), Y(mix(front[1], back[1], k * k)), Z(mix(front[0], back[0], k)));
  };
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const q = scr(i / NX * 2 - 1, j / NY); sw.push(q.x, q.y, q.z); }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1; si.push(a, b, c, b, c + 1, c); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sw, 3)); sg.setIndex(si); sg.computeVertexNormals();
  const screen = new THREE.Mesh(sg, new THREE.MeshPhongMaterial({ color: '#b9c6c9', transparent: true, opacity: 0.3, side: THREE.DoubleSide, shininess: 90, specular: 0x666666, depthWrite: false })); screen.renderOrder = 3; body.add(screen);
  const edge = []; for (let j = 0; j <= NY; j++) edge.push(scr(-1, j / NY)); for (let i = 1; i <= NX; i++) edge.push(scr(i / NX * 2 - 1, 1)); for (let j = NY - 1; j >= 0; j--) edge.push(scr(1, j / NY));
  p.add(tube(edge, 0.0045, { seg: 60, sides: 4 }), '#2b2f33');

  // -- front end (turns with the bars) ------------------------------------------------------------------------------
  // The steering turns round an axis through the head stock, along the fork
  const head = P(1262, 855), axis = P(1262, 855).sub(P(1386, 1092)).normalize(), F = (px, py, x = 0) => P(px, py, x).sub(head);
  for (const x of [-0.098, 0.098]) {
    f.add(rod(F(1256, 843, x), F(1322, 968, x), 0.021), C.alu); f.add(rod(F(1322, 968, x), F(1356, 1032, x), 0.032, 0.03), C.black);
    for (let i = 0; i < 5; i++) { const t = 0.1 + i * 0.19; f.add(rod(F(mix(1322, 1356, t), mix(968, 1032, t), x), F(mix(1322, 1356, t + 0.07), mix(968, 1032, t + 0.07), x), 0.036, 0.036), '#141517'); }
    f.add(rod(F(1356, 1032, x), F(1443, 1200, x), 0.03, 0.026, 10), C.steel); f.add(cyl(0.02, 0.05, 10), C.alu, { m: at(F(1420, 1172, x), 0, 0, Math.PI / 2) });
    f.add(rbox(0.05, 0.1, 0.05, 0.012), '#9b9077', { m: at(F(1370, 1158, x * 0.95), 0.4) });                                           // calipers
    f.add(tube([F(1270, 850, x * 0.6), F(1318, 990, x * 1.2), F(1350, 1090, x * 1.15), F(1372, 1140, x)], 0.0045, { sides: 4 }), C.black);
  }
  f.add(box(0.25, 0.03, 0.07), C.frame, { m: at(F(1260, 846), 0.5) }); f.add(box(0.25, 0.035, 0.07), C.frame, { m: at(F(1310, 945), 0.5) });
  f.add(rod(F(1420, 1172, -0.1), F(1420, 1172, 0.1), 0.01), C.alu);
  // mudguard: front blade, and the flap behind the fork
  const mg = (cols, wide, col) => { const t = refine(cols.map(c => [c[0], c[1]]), 3), b = refine(cols.map(c => [c[2], c[3]]), 3); for (const s of ['right', 'left']) { const g = shell(t, b, (px, py, v, u) => wide(u) * curve([[0, 1], [0.35, 0.98], [0.7, 0.72], [0.9, 0.38], [1, 0]], v), 7, s); g.translate(0, -head.y, -head.z); f.add(g, col(s)); } };
  mg([[1340, 976, 1342, 1000], [1362, 963, 1362, 1012], [1388, 958, 1391, 1033], [1416, 958, 1408, 1014], [1446, 961, 1440, 1000], [1474, 975, 1470, 995], [1497, 994, 1494, 997]], u => mix(0.085, 0.045, u * u), () => PAINT.sand);
  mg([[1330, 1003, 1331, 1052], [1312, 1002, 1312, 1056], [1290, 1008, 1294, 1062], [1266, 1026, 1280, 1080], [1249, 1055, 1262, 1101], [1238, 1090, 1240, 1102]], u => mix(0.075, 0.06, u), () => PAINT.sandDark);
  for (const a of [1434, 1447]) {                                                                                                          // two white stripes over the mudguard
    const pts = []; for (let i = 0; i <= 10; i++) { const s = i / 10 * 2 - 1, v = 1 - Math.abs(s), w = 0.062 * curve([[0, 1], [0.35, 0.98], [0.7, 0.72], [0.9, 0.38], [1, 0]], v) + 0.0015; pts.push(F(a, mix(1000, 957.5, v), Math.sign(s) * w)); }
    const pos = [], ix = []; pts.forEach((q, i) => { const o = 1 + 0.045 * Math.abs(q.x) / 0.062; pos.push(q.x * o, q.y + 0.004, q.z, q.x * o, q.y + 0.0046, q.z + 0.013); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); f.add(g, '#f3f1ea');
  }
  // bars, grips, hand guards, mirrors
  f.add(tube([F(1176, 707, -0.44), F(1184, 712, -0.27), F(1224, 768, -0.12), F(1236, 790, -0.05), F(1236, 790, 0.05), F(1224, 768, 0.12), F(1184, 712, 0.27), F(1176, 707, 0.44)], 0.0115, { seg: 44, tension: 0.2 }), C.frame);
  for (const s of [-1, 1]) {
    f.add(rod(F(1176, 707, s * 0.45), F(1182, 710, s * 0.315), 0.0175, 0.0175, 10), C.black); f.add(cyl(0.018, 0.02, 10), C.black, { m: at(F(1175, 706, s * 0.46), 0, 0, Math.PI / 2) });
    f.add(box(0.05, 0.05, 0.06), C.black, { m: at(F(1190, 712, s * 0.29)) }); f.add(rod(F(1206, 704, s * 0.3), F(1210, 706, s * 0.45), 0.005), C.steel);
    // guard: a curved shell in front of the hand
    const pos = [], ix = []; for (let j = 0; j <= 5; j++) for (let i = 0; i <= 6; i++) { const u = i / 6, v = j / 5, a = (u - 0.35) * 1.9; const q = F(1238 + 24 * Math.cos(a) - 16 * Math.abs(v - 0.45), 742 - v * mix(78, 52, u), s * (0.275 + 0.2 * u)); pos.push(q.x, q.y, q.z - 0.03 * u * u); } for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const a = j * 7 + i; ix.push(a, a + 1, a + 7, a + 1, a + 8, a + 7); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); f.add(g, '#3a3d44');
    f.add(tube([F(1206, 700, s * 0.3), F(1204, 670, s * 0.31), F(1194, 625, s * 0.35), F(1191, 606, s * 0.37)], 0.0055, { sides: 5 }), C.black);
    f.add(rbox(0.142, 0.096, 0.035, 0.034), C.black, { m: at(F(1191, 586, s * 0.4), 0.1, s * 0.12, s * 0.1) }); f.add(rbox(0.122, 0.076, 0.012, 0.028), '#bccbd3', { m: at(F(1182, 586, s * 0.4), 0.1, s * 0.12, s * 0.1) });
  }
  steer.position.copy(head); body.add(p.build(metal), steer); steer.add(f.build(metal));

  // -- wheels ---------------------------------------------------------------------------------------------------------
  const wf = wheel(true), wr = wheel(false); wf.group.add(wf.parts.build(dull)); wr.group.add(wr.parts.build(dull));
  const front = new THREE.Group(); front.add(wf.group); front.position.copy(WHEEL.front).sub(head); steer.add(front);
  wr.group.position.copy(WHEEL.rear); body.add(wr.group);

  // -- small lettering: seat, engine cover ------------------------------------------------------------------------------
  const word = (color, w, pos, ry, rz, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.16), new THREE.MeshLambertMaterial({ map: hondaTexture(color), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.copy(pos); m.rotation.set(rx, ry, rz, 'YXZ'); m.renderOrder = 1; body.add(m); return m; };
  word('#8f9096', 0.19, P(724, 850, -0.1325), -Math.PI / 2, -0.13, -0.03); word('#8f9096', 0.19, P(724, 850, 0.1325), Math.PI / 2, 0.13, -0.03);
  word('#6f6a5e', 0.082, P(1044, 1105, -0.1835), -Math.PI / 2, 0);

  group.add(body);
  // ---- things found on the trip ------------------------------------------------------------------------------------------
  const gear = makeGear(dull), shown = {};
  for (const id in gear) { gear[id].visible = false; (gear[id].userData.steer ? steer : body).add(gear[id]); if (gear[id].userData.steer) gear[id].position.sub(head); shown[id] = gear[id]; }

  const q = new THREE.Quaternion(), qa = new THREE.Quaternion(); let t = 0;
  const bikeModel = {
    group, body, steer, rear: wr.group, frontWheel: wf.group, wheelbase: WHEEL.front.z - WHEEL.rear.z,
    // pose: { steer, wheelF, wheelR, forkF, forkR, brake, gas, speed, down } ; lean, pitch and place belong to whoever owns the group
    update(pose, dt = 0) {
      t += dt; const dive = (pose.forkF || 0) * 0.115, squat = (pose.forkR || 0) * 0.095;
      body.position.y = -(dive + squat) / 2; body.rotation.x = (dive - squat) / bikeModel.wheelbase;
      // more bar turn when slow; at speed the lean does the work
      const a = -(pose.steer || 0) * mix(0.42, 0.05, sm(1, 18, Math.abs(pose.speed || 0))) + (pose.slide ? Math.max(-0.4, Math.min(0.4, -pose.slide)) : 0);
      steer.quaternion.copy(q.setFromAxisAngle(axis, a));
      front.position.copy(WHEEL.front).sub(head).addScaledVector(axis, dive); wr.group.position.y = WHEEL.rear.y + squat;
      wf.group.rotation.x = pose.wheelF || 0; wr.group.rotation.x = pose.wheelR || 0;
      // engine shake at idle
      const idle = Math.max(0, 1 - Math.abs(pose.speed || 0) / 4) * (pose.engine === false ? 0 : 1); body.position.x = Math.sin(t * 70) * 0.0007 * idle;
      if (shown.flag.visible) shown.flag.children[1].rotation.y = Math.sin(t * 9) * 0.25 + Math.sin(t * 14.3) * 0.12;
      if (shown.basketdog.visible) { const h = shown.basketdog.userData.head; h.rotation.y = Math.sin(t * 0.7) * 0.5; h.rotation.x = Math.sin(t * 3.1) * 0.05; h.rotation.z = -(pose.lean || 0) * 0.7; }
    },
    setGear(ids = []) { const s = new Set(ids); for (const id in shown) shown[id].visible = s.has(id); if (s.has('foglights') !== bikeModel.fog) bikeModel.fog = s.has('foglights'); },
    setLights({ head: h = 0, brake = 0 } = {}) { lampMat.emissiveIntensity = 0.12 + h * 0.95; bigTail.material.emissiveIntensity = 0.35 + h * 0.4 + brake * 1.6; },
    gearIds: Object.keys(shown), lampPosition: P(1396, 826), dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); },
  };
  bikeModel.setGear([]); return bikeModel;
}

// Luggage and finds. Each is its own small mesh, hidden until the rider has it.
function makeGear(mat) {
  const G = {}, make = (id, fn, steer = false) => { const p = new Parts(), g = new THREE.Group(); const extra = fn(p, g); g.add(p.build(mat)); if (extra) g.add(...extra); g.userData.steer = steer; G[id] = g; };
  const bag = '#3f4a3c', strap = '#c9a45c';
  make('topbox', p => { p.add(rbox(0.4, 0.27, 0.33, 0.05), '#33363b', { m: at(P(540, 690)) }); p.add(box(0.405, 0.012, 0.335), '#8b9096', { m: at(P(540, 672)) }); p.add(box(0.07, 0.04, 0.02), '#b5201c', { m: at(P(540, 690).add(v3(0, 0, -0.17))) }); });
  make('panniers', p => { for (const s of [-1, 1]) { p.add(rbox(0.19, 0.33, 0.4, 0.035), '#aeb2b5', { m: at(P(582, 925, s * 0.33)) }); p.add(box(0.2, 0.016, 0.41), '#6e7377', { m: at(P(582, 868, s * 0.33)) }); for (const z of [-0.1, 0.1]) p.add(box(0.012, 0.09, 0.03), '#3a3d41', { m: at(P(582, 880, s * 0.428).add(v3(0, 0, z))) }); } });
  make('tankbag', p => { p.add(rbox(0.23, 0.13, 0.27, 0.05), bag, { m: at(P(1050, 742), 0.12) }); p.add(box(0.235, 0.02, 0.05), strap, { m: at(P(1050, 742), 0.12) }); p.add(box(0.15, 0.006, 0.16), '#e9e2cd', { m: at(P(1052, 706), 0.12) }); });
  make('crashbars_plus', p => { for (const s of [-1, 1]) { const w = (a, b, x) => P(a, b, s * x); p.add(tube([w(1140, 1040, 0.25), w(1200, 1000, 0.29), w(1270, 905, 0.295), w(1330, 880, 0.2)], 0.014, { seg: 24 }), '#d4623a'); p.add(rod(w(1168, 1005, 0.275), w(1205, 985, 0.3), 0.024), '#1b1c1f'); } });
  make('foglights', p => { for (const s of [-1, 1]) { p.add(cyl(0.045, 0.05, 16), '#1b1c1f', { m: at(P(1338, 962, s * 0.2), Math.PI / 2) }); p.add(cyl(0.039, 0.052, 16), '#ffe9a6', { m: at(P(1339.5, 962, s * 0.2), Math.PI / 2) }); } });
  make('knobblies', p => { for (const [c, r, w, n] of [[WHEEL.rear, WHEEL.rR, 0.05, 18]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; for (const s of [-1, 1]) p.add(box(0.034, 0.02, 0.04), '#1f2022', { m: new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationX(a + s * 0.08)).multiply(at(v3(s * w * 0.6, r + 0.004, 0))), flat: true }); } });
  make('handguards', p => { for (const s of [-1, 1]) p.add(tube([P(1205, 716, s * 0.28), P(1262, 712, s * 0.3), P(1258, 704, s * 0.42), P(1180, 704, s * 0.485)], 0.011, { seg: 20 }), '#d4623a'); }, true);
  make('flag', (p, g) => { p.add(rod(P(560, 770, 0.12), P(520, 480, 0.12), 0.006, 0.003), '#e8e4d6'); const s = new THREE.PlaneGeometry(0.34, 0.2, 5, 2); s.translate(0.17, 0, 0); s.rotateY(Math.PI / 2); const q = s.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) * (1 + q.getZ(i) * 1.6)); s.computeVertexNormals(); const m = new THREE.Mesh(s, new THREE.MeshLambertMaterial({ color: '#d4623a', side: THREE.DoubleSide })); m.position.copy(P(522, 515, 0.12)); return [m]; });
  make('sidebag', p => { p.add(rbox(0.13, 0.24, 0.3, 0.05), '#7b5b3a', { m: at(P(590, 925, 0.3)) }); p.add(box(0.135, 0.1, 0.305), '#8e6b45', { m: at(P(590, 888, 0.3)) }); for (const z of [-0.07, 0.07]) p.add(box(0.14, 0.14, 0.022), '#4d3823', { m: at(P(590, 905, 0.3).add(v3(0, 0, z))) }); });
  make('basketdog', (p, g) => {
    p.add(rbox(0.34, 0.2, 0.32, 0.05), '#b98a4f', { m: at(P(590, 740)) }); p.add(rbox(0.36, 0.03, 0.34, 0.014), '#8f6634', { m: at(P(590, 688)) }); for (let i = 0; i < 3; i++) p.add(box(0.345, 0.008, 0.325), '#8f6634', { m: at(P(590, 768 - i * 24)) });
    p.add(rbox(0.16, 0.16, 0.18, 0.06), '#e7dcc6', { m: at(P(596, 676)) });
    const h = new Parts(); h.add(rbox(0.15, 0.13, 0.15, 0.05), '#e7dcc6', { m: at(v3(0, 0.05, 0.02)) }); h.add(rbox(0.075, 0.06, 0.1, 0.025), '#f4ede0', { m: at(v3(0, 0.03, 0.12)) }); h.add(ball(0.016, 8, 6), '#1c1c1e', { m: at(v3(0, 0.05, 0.172)) });
    for (const s of [-1, 1]) { h.add(rbox(0.05, 0.1, 0.03, 0.012), '#8a5b36', { m: at(v3(s * 0.085, 0.05, 0), 0, 0, s * 0.35) }); h.add(ball(0.013, 8, 6), '#1c1c1e', { m: at(v3(s * 0.04, 0.075, 0.093)) }); } h.add(box(0.16, 0.025, 0.14), '#b5201c', { m: at(v3(0, -0.02, 0)) });
    const head = new THREE.Group(); head.add(h.build(mat)); head.position.copy(P(604, 632)); g.userData.head = head; return [head];
  });
  make('windscreen', (p, g) => { const s = new THREE.CylinderGeometry(0.17, 0.2, 0.16, 14, 1, true, -1, 2); const m = new THREE.Mesh(s, new THREE.MeshPhongMaterial({ color: '#cfe0e2', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); m.position.copy(P(1190, 565)); m.rotation.x = -0.6; return [m]; });
  make('jerrycan', p => { p.add(rbox(0.12, 0.27, 0.2, 0.025), '#a8322a', { m: at(P(640, 915, 0.31)) }); p.add(box(0.125, 0.15, 0.025), '#8a2720', { m: at(P(640, 915, 0.31), 0.7) }); p.add(box(0.125, 0.15, 0.025), '#8a2720', { m: at(P(640, 915, 0.31), -0.7) }); p.add(cyl(0.022, 0.03, 10), '#e0c04a', { m: at(P(660, 835, 0.31)) }); });
  make('surfboard', p => { const g = ball(1, 16, 10); g.scale(0.04, 0.23, 0.95); p.add(g, '#efe7d2', { m: at(P(720, 890, 0.4), -0.1) }); const h = ball(1, 16, 8); h.scale(0.041, 0.04, 0.96); p.add(h, '#3e8f8b', { m: at(P(720, 890, 0.4), -0.1) }); });
  make('lantern', p => { p.add(cyl(0.035, 0.07, 10), '#ffd98a', { m: at(P(478, 960, -0.23)) }); p.add(cyl(0.042, 0.015, 10), '#2b4f3d', { m: at(P(478, 940, -0.23)) }); p.add(cyl(0.042, 0.015, 10), '#2b4f3d', { m: at(P(478, 981, -0.23)) }); });
  make('teddy', p => { const b = '#a87443', o = P(1322, 700); const A = (g, c, x, y, z) => p.add(g, c, { m: at(v3(o.x + x, o.y + y, o.z + z)) }); A(ball(0.045), b, 0.09, 0.02, 0.02); A(ball(0.037), b, 0.09, 0.085, 0.02); for (const s of [-1, 1]) { A(ball(0.014), b, 0.09 + s * 0.03, 0.115, 0.02); A(ball(0.018), b, 0.09 + s * 0.045, 0.03, 0.045); A(ball(0.02), b, 0.09 + s * 0.03, -0.015, 0.055); A(ball(0.006), '#1c1c1e', 0.09 + s * 0.014, 0.093, 0.052); } A(ball(0.016), '#d9b283', 0.09, 0.078, 0.05); });
  return G;
}
