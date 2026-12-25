// The owner's 2006 Honda XL650V Transalp, traced from their photo (docs/ref/README.md). Luggage off.
// Every shape below is written in photo pixels and turned into metres by P(): the photo is a square side view, 525 px = 1 m.
// Origin: on the ground midway between the wheels, +z forward, right side of the bike = -x.
// bikeShape(hi) makes all of it once detailed and once light; the light one also throws the shadow of the detailed one. Moving parts hang on bones.
import * as THREE from 'three';
import { Kit, Dirt, v3, at, along, sideways, lathe, rod, tube, box, ball, cyl, bbox, rbox, plate, ring, sweep, fineness, sheet, spl, mix, clamp, sm, line, curve } from './bike-parts.js';
import { makeSkin, picUv, sideUv, VENT, LEAF } from './decals.js';
import { U } from './materials.js';

const K = 525, Z = px => (px - 1026) / K, Y = py => (1343 - py) / K;
export const P = (px, py, x = 0) => v3(x, Y(py), Z(px));
const PL = pts => pts.map(p => [Z(p[0]), Y(p[1])]);
export const WHEEL = { front: P(1420, 1172), rear: P(631, 1170), rF: 0.329, rR: 0.327 };
export const RIDER = { seat: P(905, 868), grip: v3(0.4, Y(707), Z(1176)), peg: v3(0.17, Y(1118), Z(955)) };   // where the rider's body goes
export const HEAD = P(1262, 855), AXIS = P(1262, 855).sub(P(1386, 1092)).normalize(), PIVOT = P(868, 1140);
export const BONE = { body: 0, steer: 1, fork: 2, wheelF: 3, arm: 4, wheelR: 5, engine: 6, chainA: 7, chainB: 8, flag: 9, dog: 10 };
export const GEAR = { ids: ['topbox', 'panniers', 'tankbag', 'crashbars_plus', 'foglights', 'knobblies', 'handguards', 'flag', 'sidebag', 'basketdog', 'windscreen', 'jerrycan', 'surfboard', 'lantern', 'teddy'], flagAt: P(522, 515, 0.12), dogAt: P(604, 632) };
const PITCH = 0.032, SPROCKET = [0.098, 0.036];                  // two chain links; radius of the sprockets

// ---- painted panels, traced ----------------------------------------------------------------------------------------------------
// Tank: columns [top x, top y, bottom x, bottom y] of the photo.
const TANK = [[950, 858, 951, 866], [954, 843, 962, 878], [964, 818, 980, 892], [985, 796, 1002, 904], [1012, 780, 1024, 915], [1040, 769, 1036, 930], [1066, 765, 1048, 940], [1086, 764, 1075, 938], [1106, 767, 1100, 936], [1126, 777, 1124, 938], [1150, 790, 1146, 944], [1170, 800, 1168, 950]];
const tankW = (px, v) => curve([[949, 0.02], [956, 0.075], [972, 0.108], [1000, 0.135], [1060, 0.168], [1120, 0.192], [1170, 0.19]], px) * curve([[0, 0.88], [0.3, 1], [0.6, 0.93], [0.8, 0.72], [0.92, 0.46], [1, 0]], v);
// One-piece fairing: for every height, where it starts (towards the tank) and how far forward the nose reaches.
const REAR = [[722, 1330], [735, 1318], [752, 1308], [772, 1300], [784, 1284], [790, 1250], [793, 1190], [796, 1150], [806, 1132], [824, 1121], [850, 1119], [900, 1126], [932, 1129], [944, 1146], [961, 1155], [980, 1152], [996, 1146], [1030, 1131], [1041, 1136], [1050, 1156]];
const NOSE = [[722, 1343], [735, 1349], [760, 1367], [785, 1381], [805, 1389], [828, 1394], [850, 1391], [866, 1380], [885, 1370], [905, 1364], [925, 1352], [950, 1331], [989, 1277], [1037, 1219], [1050, 1168]];
const WIDE = [[722, 0.165], [765, 0.2], [800, 0.226], [860, 0.252], [920, 0.249], [985, 0.218], [1050, 0.165]];
const open = py => sm(868, 900, py) * 0.6;                                    // below the nose the two sides stay apart, with the fork between them
export function fairW(px, py) {
  const front = line(NOSE, py), D = 205, t = clamp((px - (front - D)) / D, 0, 1), o = open(py);
  const round = o + (1 - o) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.5), d = Math.hypot((px - 1200) / 46, (py - 930) / 70);
  return curve(WIDE, py) * round * (1 - 0.1 * (1 - sm(1118, 1165, px))) - 0.02 * Math.max(0, 1 - d * d);
}
const noseX = (x, py) => { const f = Math.pow(Math.min(1, Math.abs(x) / curve(WIDE, py)), 2); return line(NOSE, py) - 205 + 205 * Math.pow(1 - f, 1 / 2.6); };
// headlamp opening: half width at height py
const LAMP = [776, 868], lampW = py => { const v = (py - 822) / 46; return Math.abs(v) >= 1 ? 0 : 0.147 * Math.pow(1 - Math.pow(Math.abs(v), 3.2), 0.45); };
const SP = [[670, 883, 671, 886], [682, 858, 700, 915], [712, 866, 740, 954], [745, 877, 770, 984], [780, 889, 800, 1006], [815, 901, 832, 1016], [850, 914, 864, 1027], [885, 926, 893, 1037], [920, 939, 922, 1046], [944, 947, 935, 1046], [964, 956, 943, 1031]];
const panelW = (px, v) => curve([[670, 0.115], [760, 0.15], [860, 0.158], [930, 0.147], [966, 0.13]], px) * (0.93 + 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.1)));
const SEAT = [[592, 838, 592, 850], [606, 814, 612, 850], [650, 807, 650, 852], [700, 812, 690, 858], [742, 822, 730, 870], [775, 838, 770, 884], [806, 856, 806, 896], [845, 869, 850, 910], [885, 873, 893, 926], [915, 869, 930, 940], [936, 858, 965, 955], [952, 848, 1000, 957], [975, 864, 1024, 945], [1006, 888, 1036, 932], [1030, 912, 1038, 929]];
const seatW = (px, v) => curve([[592, 0.075], [640, 0.115], [740, 0.128], [850, 0.15], [930, 0.14], [1000, 0.128], [1036, 0.15]], px) * curve([[0, 0.97], [0.12, 1], [0.45, 1], [0.75, 0.88], [0.92, 0.55], [1, 0]], v);
// the point of a traced panel at u along, v up
const span = (L, w) => (u, v, s, o = 0) => { const c = spl(L, u), px = mix(c[2], c[0], v), py = mix(c[3], c[1], v); return { px, py, p: v3(s * (w(px, v) + o), Y(py), Z(px)) }; };
const tankP = span(TANK, tankW), panelP = span(SP, panelW), seatP = span(SEAT, seatW);

// ---- wheels ---------------------------------------------------------------------------------------------------------------------------
export function tyreShape(front) { const r = front ? WHEEL.rF : WHEEL.rR, lip = front ? 0.262 : 0.236, w = front ? 0.047 : 0.064, rm = (r + lip) / 2 + 0.002; return { r, lip, w, at: (th, a, lift = 0) => { const h = r - 0.007 - rm + lift, x = Math.sin(a) * (w + lift * 0.8) * (1 - 0.12 * Math.max(0, Math.abs(a) - 1.4)), q = rm + h * Math.cos(a); return v3(x, Math.cos(th) * q, Math.sin(th) * q); } }; }
export function treadBlocks(k, front, n, rows, M, mat, lift = 0.007) {
  const T = tyreShape(front); for (let i = 0; i < n; i++) for (const [a0, a1, off, len, skew] of rows) {
    const t0 = (i + off) / n * 6.28318, dt = len / n * 6.28318, q = (u, v, l, g) => T.at(t0 + dt * (u + (u - 0.5) * g) + skew * dt * (v - 0.5), mix(a0, a1, v) + (v - 0.5) * g * (a1 - a0), l), pos = [], idx = [], N = Math.abs(a1 - a0) > 0.5 && k.hi ? 2 : 1;
    for (let j = 0; j <= N; j++) for (const u of [0, 1]) pos.push(q(u, j / N, lift, 0)); for (let j = 0; j <= N; j++) for (const u of [0, 1]) pos.push(q(u, j / N, -0.001, 0.22)); const B = (N + 1) * 2;
    for (let j = 0; j < N; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3, a, a + B, a + 2, a + 2, a + B, a + B + 2, a + 1, a + 3, a + B + 1, a + 3, a + B + 3, a + B + 1); } const e = N * 2; idx.push(0, 1, B, 1, B + 1, B, e, e + B, e + 1, e + 1, e + B, e + B + 1);
    const c = pos[0].clone().add(pos[1]).add(pos[2]).add(pos[3]).multiplyScalar(0.25), nn = pos[2].clone().sub(pos[0]).cross(pos[1].clone().sub(pos[0])), up = v3(c.x * 3, c.y, c.z); if (nn.dot(up) < 0) for (let j = 0; j < idx.length; j += 3) { const t = idx[j]; idx[j] = idx[j + 1]; idx[j + 1] = t; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.flatMap(p => [p.x, p.y, p.z]), 3)); g.setIndex(idx); k.add(g, mat, { m: M, crease: 30 });
  }
}
function wheel(k, front) {
  const hi = k.hi, C = front ? WHEEL.front : WHEEL.rear, { r, lip, w, } = tyreShape(front), M = at(C), X = sideways(C, 1), seg = hi ? 46 : 18; k.bone(front ? BONE.wheelF : BONE.wheelR);
  const T = tyreShape(front), prof = []; for (let i = 0, n = hi ? 11 : 6; i <= n; i++) { const a = mix(2.45, -2.45, i / n), p = T.at(0, a); prof.push([p.y, p.x]); } if (hi) { for (const [i, d] of [[2, 0.0015], [9, 0.0015]]) prof[i][0] += d; } { const b = front ? 0.027 : 0.041; prof.unshift([lip - 0.014, prof[0][1] < 0 ? -b : b]); prof.push([lip - 0.014, prof[0][1] < 0 ? b : -b]); } prof.reverse();
  k.add(lathe(prof, seg, 60), 'tyre', { m: X });
  const c1 = [-0.26, 0.26, 0, 0.86, 0], o = s => [[s * 0.33, s * 0.68, 0.45, 0.8, s * 0.35], [s * 0.76, s * 1.2, 0.1, 0.66, s * 0.3]]; treadBlocks(k, front, hi ? (front ? 32 : 28) : 14, hi ? [c1, ...o(-1), ...o(1)] : [[-0.6, 0.6, 0, 0.7, 0.2], [-1.15, -0.7, 0.5, 0.6, 0], [0.7, 1.15, 0.5, 0.6, 0]], M, 'tread');
  // rim: two lips, a deep middle, a flat inside
  const b = front ? 0.027 : 0.041, l = lip; k.add(lathe(hi ? [[l - 0.03, -b + 0.006], [l - 0.022, -b], [l + 0.001, -b - 0.004], [l + 0.004, -b + 0.001], [l - 0.012, b - 0.004], [l + 0.004, b - 0.001], [l + 0.001, b + 0.004], [l - 0.022, b], [l - 0.03, b - 0.006], [l - 0.038, b * 0.35], [l - 0.038, -b * 0.35], [l - 0.03, -b + 0.006]] : [[l - 0.034, -b * 0.7], [l + 0.002, -b - 0.003], [l + 0.002, b + 0.003], [l - 0.034, b * 0.7], [l - 0.034, -b * 0.7]], seg, 30), 'rim', { m: X });
  // hub, spokes crossed in pairs, bright nipples
  const hw = front ? 0.05 : 0.066, hr = front ? 0.04 : 0.055; k.add(lathe([[0.014, -hw - 0.012], [0.024, -hw - 0.008], [hr, -hw], [hr, -hw + 0.007], [0.026, -hw + 0.018], [0.026, hw - 0.018], [hr, hw - 0.007], [hr, hw], [0.024, hw + 0.008], [0.014, hw + 0.012]], hi ? 20 : 10), 'castDark', { m: X });
  const n = hi ? 36 : 14, R = l - 0.037; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, d = i % 4 < 2 ? 1 : -1, a = (Math.floor(i / 2) * 2 + 0.5) / n * 6.28318 - d * 0.62, e = (i + 0.5) / n * 6.28318, A = v3(s * (hw - 0.004), Math.cos(a) * (hr - 0.004), Math.sin(a) * (hr - 0.004)), B = v3(s * 0.008, Math.cos(e) * R, Math.sin(e) * R); const g = new THREE.CylinderGeometry(0.0021, 0.0021, A.distanceTo(B), 3, 1, true); g.translate(0, A.distanceTo(B) / 2, 0); k.add(g, 'spoke', { m: M.clone().multiply(along(A, B)) }); if (k.full) k.add(rod(B.clone().lerp(A, 0.075), B, 0.0032, 0.0042, 4), 'steel', { m: M }); }
  if (hi) k.add(cyl(0.004, 0.036, 6), 'rubber', { m: M.clone().multiply(at(v3(0, R - 0.014, 0))) });                                       // valve
  // drilled discs on their carriers
  const disc = (x, s) => {
    const ro = front ? 0.128 : 0.122, ri = front ? 0.098 : 0.09, holes = [], N = 18; if (k.full) for (let i = 0; i < N; i++) { const a = i / N * 6.28318; holes.push(ring(0.0036, 4, Math.cos(a) * (i % 2 ? ro - 0.009 : ri + 0.0085), Math.sin(a) * (i % 2 ? ro - 0.009 : ri + 0.0085))); }
    k.add(plate(ring(ro, hi ? 36 : 18), x, 0.0045, 0, [ring(ri, hi ? 24 : 12), ...holes]), 'disc', { m: M });
    const cut = []; for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * 6.28318, h = []; for (const [rr, d] of [[0.086, -0.42], [0.09, 0], [0.086, 0.42], [0.06, 0.32], [0.06, -0.32]]) h.push([Math.cos(a + d) * rr * (ri / 0.098), Math.sin(a + d) * rr * (ri / 0.098)]); cut.push(h); }
    k.add(plate(ring(ri + 0.004, hi ? 24 : 12), x - s * 0.002, 0.005, 0, hi ? [ring(0.03, 12), ...cut] : []), front ? 'bronze' : 'plasticGrey', { m: M });
    if (hi) for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28318; k.add(cyl(0.0075, 0.012, 8), 'boltDark', { m: M.clone().multiply(at(v3(x, Math.sin(a) * (ri - 0.003), Math.cos(a) * (ri - 0.003)), 0, 0, Math.PI / 2)) }); }
  };
  if (front) { disc(-0.073, -1); disc(0.073, 1); } else {
    disc(-0.082, -1); const T2 = [], N = 42; for (let i = 0; i < N * (hi ? 2 : 1); i++) { const q = hi ? (i % 2 ? SPROCKET[0] - 0.004 : SPROCKET[0] + 0.004) : SPROCKET[0], a = i / (N * (hi ? 2 : 1)) * 6.28318; T2.push([Math.cos(a) * q, Math.sin(a) * q]); }
    k.add(plate(T2, 0.083, 0.006, 0, hi ? ring(0.066, 6).map(([a, b2]) => ring(0.012, 8, a, b2)) : []), 'castDark', { m: M }); if (hi) for (const [a, b2] of ring(0.046, 6, 0, 0, 0.5)) k.add(cyl(0.007, 0.01, 6), 'bolt', { m: M.clone().multiply(at(v3(0.09, b2, a), 0, 0, Math.PI / 2)) });
  }
}

// ---- the whole bike -----------------------------------------------------------------------------------------------------------------------
export function bikeShape(hi, full = hi) {
  const k = new Kit(hi); k.full = full; const glass = new Kit(hi), H = (a, b) => (hi ? a : b), side = (px, py, x, s) => sideways(P(px, py, x * s), s);
  const screw = (px, py, x, s, r = 0.0062, mat = 'bolt') => { if (!hi) return; k.add(cyl(r, 0.005, 9, r * 0.82), mat, { m: side(px, py, x, s) }); if (full) k.add(cyl(r * 0.45, 0.0056, 6), 'inner', { m: side(px, py, x, s) }); };
  const hex = (px, py, x, s, r = 0.0085, mat = 'bolt', h = 0.008) => { if (hi) { k.add(cyl(r, h, 6, r * 0.93), mat, { m: side(px, py, x, s) }); } };
  const pipe = (pts, r, mat, o = {}) => k.add(tube(pts, r, { ...o, sides: hi ? o.sides || 6 : 3, seg: o.seg ? Math.round(o.seg * H(0.62, 0.42)) : pts.length * H(3, 2) }), mat);

  // == paint ==
  k.bone(BONE.body);
  for (const s of [-1, 1]) {
    const L = s > 0, out = v3(s, 0.4, 0);
    k.add(sheet(H(24, 11), H(12, 5), (u, v) => { const q = tankP(u, v, s); return { p: q.p, uv: sideUv(L, Math.min(q.px, 1115), q.py) }; }, { out, lips: 'v0' }), 'paint', { pic: true });
    // fairing, open where the headlamp sits
    const rows = []; for (let py = 722; py < 1050; py += H(py < 800 || py > 862 && py < 950 ? 6.5 : 10, py < 790 ? 9 : 20)) rows.push(py); rows.push(1050); const N = H(19, 8);
    const fp = (py, t, o = 0) => { const b = lampW(py), b0 = b > 0 ? noseX(b, py) : line(NOSE, py), a = line(REAR, py), px = b0 - (b0 - a) * Math.pow(t, mix(1.9, 1.35, clamp(b / 0.1, 0, 1))); return { px, p: v3(s * Math.max(0, (t < 1e-6 && b === 0 && open(py) < 0.02 ? 0 : fairW(px, py)) - o), Y(py), Z(px)) }; };
    k.add(sheet(rows.length - 1, N, (u, v) => { const py = rows[Math.round(u * (rows.length - 1))], q = fp(py, v); return { p: q.p, uv: sideUv(L, q.px, py) }; }, { exact: true, out: v3(s, 0, 0.5), lips: H('u0 u1 v1', 'u1 v1'), t: 0.008 }), 'paint', { pic: true });
    if (hi) k.add(sheet(12, 5, (u, v) => ({ p: fp(mix(728, 1046, u), mix(0.03, 0.98, v), 0.009).p }), { out: v3(-s, 0, -0.5) }), 'inner');                      // its black inside
    // side panel
    k.add(sheet(H(24, 12), H(8, 4), (u, v) => { const q = panelP(u, v, s); return { p: q.p, uv: sideUv(L, q.px, q.py) }; }, { out: v3(s, 0, 0), lips: 'u0 u1 v0 v1', t: 0.012 }), 'paint', { pic: true });
    if (hi) {
      k.add(sheet(8, 3, (u, v) => ({ p: panelP(u, mix(0.04, 0.96, v), s, -0.012).p }), { out: v3(-s, 0, 0) }), 'inner'); k.add(sheet(8, 3, (u, v) => ({ p: panelP(mix(0.05, 0.95, u), mix(0.1, 0.9, v), s, -0.02).p }), { out: v3(s, 0, 0) }), 'inner');
      k.add(tube(VENT.map(([x, y]) => P(x, y, s * (fairW(x, y) - 0.0015))), 0.0032, { closed: true, seg: 32, sides: 4 }), 'paint');
      const pw = px => panelW(px, 0.5); k.add(tube(LEAF.map(([x, y]) => P(x, y, s * (pw(x, y) - 0.001))), 0.0022, { closed: true, seg: 24, sides: 4 }), 'plastic');
      // fan and radiator behind the vent
      for (const r of [0.02, 0.036, 0.052, 0.068]) k.add(new THREE.TorusGeometry(r, 0.0022, 3, 16), 'blackMetal', { m: at(P(1214, 922, s * 0.185), 0, Math.PI / 2, 0) }); for (let i = 0; i < 4; i++) k.add(box(0.002, 0.14, 0.004), 'blackMetal', { m: at(P(1214, 922, s * 0.184), i * 0.785) }); k.add(cyl(0.016, 0.01, 12), 'blackMetal', { m: side(1214, 922, 0.184, s) });
      screw(930, 1036, panelW(930, 0.2) + 0.001, s, 0.0075); screw(1151, 1037, fairW(1151, 1037) + 0.001, s, 0.0075); screw(700, 877, panelW(700, 0.8), s, 0.005, 'boltDark');
      k.add(lathe([[0, 0], [0.0035, 0], [0.0035, 0.004], [0.0085, 0.0045], [0.0095, 0]].reverse(), 14), 'gloss', { m: side(827, 975, panelW(827, 0.35) - 0.001, s) });                                     // power socket
      k.add(tube([P(1300, 772, s * fairW(1302, 772)), P(1252, 789, s * fairW(1252, 790)), P(1190, 793, s * fairW(1190, 793)), P(1150, 797, s * fairW(1151, 797))], 0.0045, { seg: 24, sides: 5 }), 'rubber');                       // rubber edge of the cockpit
    }
    // clear indicator let into the fairing
    const ind = [[847, 1311, 1314], [856, 1319, 1336], [868, 1331, 1351], [882, 1342, 1361], [896, 1348, 1364], [908, 1347, 1360], [922, 1340, 1351]], ip = (o, g) => (u, v) => { const [py, a, b] = spl(ind, u), px = mix(a - g, b + g, v); return { p: v3(s * (fairW(Math.min(px, line(NOSE, py) - 1), py) + o), Y(py), Z(px) + o * 0.6) }; };
    k.add(sheet(H(12, 7), H(4, 2), ip(H(0.0012, 0.008), 3), { exact: true, out: v3(s, 0, 0.4) }), 'gloss'); k.add(sheet(H(14, 7), H(5, 2), ip(H(0.0035, 0.013), 0), { exact: true, out: v3(s, 0, 0.4) }), 'reflectorGlass');
  }
  // lower mouth between the two halves, tail edge under the seat, airbox
  k.add(plate(PL([[1290, 868], [1362, 870], [1350, 905], [1322, 950], [1280, 960]]), 0, 0.25, 0.018), 'plasticSoft'); if (hi) for (let i = 0; i < 4; i++) k.add(bbox(0.2, 0.004, 0.012, 0.0015), 'plastic', { m: at(P(1356 - i * 7, 884 + i * 14, 0), -0.4) });
  k.add(plate(PL([[590, 850], [700, 862], [830, 905], [960, 960], [940, 975], [800, 925], [690, 885], [600, 872]]), 0, 0.23), 'plasticSoft');
  k.add(plate(PL([[960, 905], [1040, 928], [1180, 930], [1176, 960], [1120, 968], [1060, 962], [990, 975], [930, 1000], [880, 1000], [880, 945]]), 0, 0.17, 0.012), 'plastic');

  // == seat ==
  const cut = 0.31; for (const s of [-1, 1]) {
    for (const [a, b, mat] of [[0, cut, 'seatRear'], [cut, 1, 'seat']]) k.add(sheet(H(a ? 20 : 12, a ? 8 : 5), H(10, 4), (u, v) => ({ p: seatP(mix(a, b, u), v, s, a ? 0 : -0.001).p }), { out: v3(s, 0.6, 0), lips: a ? 'v0 u0' : 'v0 u1', t: 0.01 }), mat);
    if (hi) { const row = (v, a, b, o) => Array.from({ length: 15 }, (_, i) => { const q = seatP(mix(a, b, i / 14), v, s, o); return q.p; }); k.add(tube(row(0.5, 0.02, 0.98, 0.0005), 0.0026, { seg: 40, sides: 4 }), 'seam'); k.add(tube(row(0.04, 0.02, 0.98, 0), 0.004, { seg: 30, sides: 4 }), 'plastic');
      k.add(tube(Array.from({ length: 12 }, (_, j) => seatP(cut, j / 11, s, 0.0015).p), 0.0032, { seg: 24, sides: 5 }), 'seam'); }
    k.add(sheet(H(12, 6), H(3, 1), (u, v) => { const q = seatP(mix(0.1, 0.292, s < 0 ? u : 1 - u), mix(0.13, 0.42, v), s, 0.0022); return { p: q.p, uv: picUv('back', u, v) }; }, { out: v3(s, 0, 0) }), 'seatRear', { pic: true });
  }

  // == tail ==
  k.add(sweep([P(700, 872), P(600, 866), P(520, 890), P(462, 940), P(422, 985)], t => mix(0.045, 0.006, sm(0, 0.8, t)), t => mix(0.1, 0.075, t), { seg: H(16, 8), n: H(14, 8), k: 4 }), 'plasticSoft');
  k.add(sheet(H(14, 7), H(8, 4), (u, v) => { const a = mix(-0.75, 0.3, u), r = 0.375; return { p: v3(mix(-0.075, 0.075, v), WHEEL.rear.y + Math.cos(a) * r - 0.01 * Math.pow(v * 2 - 1, 2), WHEEL.rear.z - Math.sin(a) * r * 0.95) }; }, { out: v3(0, 1, -0.6), lips: 'u0 u1 v0 v1', t: 0.012 }), 'plastic');           // inner mudguard over the tyre
  k.add(plate(PL([[446, 744], [468, 738], [604, 792], [604, 803], [468, 758], [446, 754]]), 0, 0.185, 0.005, [], H(2, 1)), 'plastic');
  for (const x of [-0.05, 0, 0.05]) if (hi) k.add(bbox(0.016, 0.004, 0.2, 0.0015), 'plasticSoft', { m: at(P(530, 762.5, x), 0.377) });
  for (const x of [-0.08, 0.08]) { k.add(rod(P(508, 766, x), P(540, 850, x), 0.0095, 0.0095, H(10, 6)), 'alu'); k.add(rod(P(590, 794, x), P(612, 845, x), 0.0095, 0.0095, H(10, 6)), 'alu'); if (hi) { k.add(cyl(0.011, 0.006, 6), 'bolt', { m: at(P(505, 755, x), 0.377) }); k.add(cyl(0.011, 0.006, 6), 'bolt', { m: at(P(588, 788, x), 0.377) }); } }
  // lamp: a red glass in a dark frame, clear strip below
  const lampS = (out, prof, w, nu, nv) => sheet(nu, nv, (u, v) => { const q = spl(prof, u), a = (v * 2 - 1) * 1.5708, S = Math.sin(a), C = Math.max(0, Math.cos(a)); return { p: v3(Math.sign(S) * Math.pow(Math.abs(S), 0.55) * w * mix(1, 0.88, u), Y(q[1]), Z(q[0] + out) + (1 - Math.pow(C, 0.5)) * 0.055) }; }, { exact: true, out: v3(0, -0.4, -1), lips: 'u0 u1', t: 0.03 });
  k.add(lampS(0, [[479, 811], [474, 818], [476, 830], [487, 842], [505, 850], [524, 853]], 0.083, H(9, 5), H(16, 8)), 'tail'); if (hi) for (const [q, m] of [[[[478, 808.5], [477, 812]], 'plastic'], [[[471.5, 822.5], [471.8, 824]], 'red'], [[[475, 834], [476, 835.5]], 'red']]) k.add(lampS(-0.5, q, 0.0832, 1, 16), m);
  k.add(plate(PL([[486, 806], [530, 806], [600, 838], [600, 856], [524, 853]]), 0, 0.14, 0.006), 'plasticSoft');
  // plate on its holder, small lamp above, reflector below
  { const M = at(P(454, 903)).multiply(new THREE.Matrix4().makeRotationX(0.62)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)); const at2 = (x, y, z) => M.clone().multiply(at(v3(x, y, z)));
    k.add(bbox(0.215, 0.165, 0.01, 0.003), 'plastic', { m: at2(0, 0, 0) }); const g = new THREE.PlaneGeometry(0.2, 0.13), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, ...picUv('plate', u.getX(i), u.getY(i))); k.add(bbox(0.2, 0.13, 0.004, 0.001), 'white', { m: at2(0, 0, 0.0062) }); k.add(g, 'white', { m: at2(0, 0, 0.0088), pic: true });
    if (hi) { for (const x of [-0.07, 0.07]) k.add(cyl(0.005, 0.004, 6), 'bolt', { m: at2(x, 0.052, 0.0095).multiply(at(v3(0, 0, 0), Math.PI / 2)) }); k.add(rbox(0.06, 0.018, 0.018, 0.006, 1), 'plastic', { m: at2(0, 0.082, 0.011) }); k.add(bbox(0.07, 0.022, 0.008, 0.002), 'red', { m: at2(0, -0.095, 0.004) }); } k.add(rod(P(462, 897), P(510, 890), 0.02, 0.03, H(8, 5)), 'plastic'); }
  for (const s of [-1, 1]) { k.add(rod(P(520, 868, s * 0.06), P(515, 868, s * 0.125), 0.0075, 0.009, H(8, 5)), 'rubber'); k.add(rbox(0.055, 0.034, 0.05, 0.015, H(2, 1)), 'plastic', { m: at(P(514, 868, s * 0.15)) }); k.add(rbox(0.05, 0.029, 0.026, 0.012, H(2, 1)), 'amber', { m: at(P(503, 868, s * 0.15)) }); }

  // == silencers and heat shield (right side), like the photo ==
  for (const [ax, ay, bx, by, x] of [[568, 893, 664, 922, -0.155], [562, 933, 658, 964, -0.165]]) {
    const A = P(ax, ay, x), B = P(bx, by, x), Ln = A.distanceTo(B), R = 0.042; k.add(lathe([[0.017, -0.03], [0.021, -0.034], [0.0225, -0.03], [0.0225, -0.008], [0.03, -0.004], [R - 0.004, 0], [R - 0.001, 0.004], ...(hi ? [[R - 0.001, 0.05], [R + 0.0012, 0.051], [R + 0.0012, 0.062], [R, 0.063]] : []), [R, Ln - 0.004], [R - 0.004, Ln]], H(24, 10), 30), 'can', { m: along(A, B) });
    k.add(lathe([[0, -0.012], [0.017, -0.012], [0.017, -0.03]], H(14, 8)), 'inner', { m: along(A, B) }); if (hi) { k.add(lathe([[R + 0.0005, 0.12], [R + 0.004, 0.121], [R + 0.004, 0.139], [R + 0.0005, 0.14]], 24), 'steel', { m: along(A, B) }); k.add(bbox(0.014, 0.012, 0.016, 0.003), 'boltDark', { m: at(A.clone().lerp(B, 0.69).add(v3(-0.012, 0.044, 0))) }); }
  }
  k.add(sweep([P(662, 943, -0.15), P(690, 953, -0.153), P(725, 980, -0.153), P(765, 1014, -0.15), P(805, 1044, -0.146), P(848, 1080, -0.132)], t => curve([[0, 0.074], [0.2, 0.066], [0.45, 0.046], [0.75, 0.042], [1, 0.022]], t), t => mix(0.05, 0.034, t), { seg: H(18, 8), n: H(14, 8), k: 3.4, deg: 60 }), 'shield');
  if (hi) for (const [x, y] of [[678, 924], [678, 962], [698, 940], [705, 978], [733, 976], [742, 1006], [770, 1008], [782, 1040], [812, 1042], [826, 1066]]) k.add(new THREE.SphereGeometry(0.0062, 7, 3, 0, 6.3, 0, 1.57), 'shield', { m: side(x, y, 0.2015 - sm(740, 840, x) * 0.022, -1).multiply(at(v3(0, 0, 0), 0, 0, 0, [1, 0.5, 1])) });
  pipe([P(838, 1072, -0.125), P(862, 1105, -0.115), P(885, 1150, -0.09), P(930, 1185, -0.06)], 0.024, 'rust');

  // == frame ==
  for (const s of [-1, 1]) {
    const w = (px, py, x) => P(px, py, s * x); pipe([w(690, 890, 0.09), w(850, 1000, 0.1), w(945, 1040, 0.1), w(940, 1150, 0.1)], 0.015, 'frame'); pipe([w(1240, 850, 0.04), w(1130, 900, 0.08), w(960, 960, 0.1)], 0.019, 'frame'); pipe([w(1240, 860, 0.04), w(1200, 1000, 0.07), w(1150, 1130, 0.1)], 0.018, 'frame');
    k.add(plate(PL([[905, 1040], [958, 1010], [980, 1000], [985, 1012], [966, 1030], [962, 1160], [930, 1168], [905, 1120]]), s * 0.105, 0.022, 0.003), 'frame'); hex(947, 999, 0.119, s, 0.0085); hex(979, 1005, 0.119, s, 0.0085); hex(935, 1076, 0.119, s, 0.0085);
  }
  k.add(lathe([[0.022, -0.075], [0.028, -0.07], [0.026, 0.06], [0.03, 0.066], [0.022, 0.07]], H(14, 8)), 'frame', { m: at(HEAD).multiply(at(v3(0, 0, 0), Math.atan2(AXIS.z, AXIS.y))) });
  // rear spring and damper
  k.add(rod(P(838, 985, -0.01), P(872, 1125, -0.01), 0.018, 0.022, H(10, 6)), 'castDark'); if (hi) { const pts = []; for (let i = 0; i <= 63; i++) { const t = i / 63, a = t * 6.28318 * 6, c = P(841, 996, -0.01).lerp(P(868, 1106, -0.01), t); pts.push(v3(c.x + Math.cos(a) * 0.036, c.y, c.z + Math.sin(a) * 0.036)); } k.add(tube(pts, 0.0062, { seg: 72, sides: 4 }), 'white'); } else k.add(rod(P(841, 996, -0.01), P(868, 1106, -0.01), 0.036, 0.036, 7), 'white');

  // == swingarm, brake, chain ==
  k.bone(BONE.arm);
  for (const s of [-1, 1]) {
    k.add(plate(PL([[592, 1149], [720, 1132], [832, 1122], [880, 1122], [880, 1158], [832, 1158], [720, 1168], [594, 1184]]), s * 0.112, 0.03, 0.005, [], H(2, 1)), 'alu'); if (hi) { k.add(bbox(0.004, 0.034, 0.026, 0.001), 'boltDark', { m: at(P(626, 1166, s * 0.128), -0.12) }); k.add(cyl(0.0135, 0.018, 6, 0.0125, 0.002), 'boltDark', { m: side(626, 1166, 0.136, s) }); k.add(bbox(0.03, 0.064, 0.008, 0.002), 'steel', { m: at(P(589, 1167, s * 0.112), -0.02) }); k.add(rod(P(572, 1170, s * 0.112), P(592, 1168, s * 0.112), 0.004, 0.004, 6), 'bolt'); }
    if (hi) for (const [x, y] of [[666, 1158], [723, 1150]]) { k.add(cyl(0.031, 0.0014, 22), 'plastic', { m: side(x, y, 0.1276, s) }); k.add(box(0.0016, 0.026, 0.026), 'can', { m: at(P(x, y, s * 0.1278), 0.7) }); k.add(box(0.0018, 0.011, 0.05), 'plastic', { m: at(P(x, y, s * 0.1279), 0.08) }); }
  }
  k.add(bbox(0.24, 0.06, 0.075, 0.012), 'alu', { m: at(P(800, 1140)) }); k.add(rod(P(631, 1168, -0.125), P(631, 1168, 0.125), 0.009, 0.009, H(10, 6)), 'steel');
  k.add(rbox(0.042, 0.066, 0.078, 0.013, H(2, 1)), 'caliper', { m: at(P(668, 1108, -0.093), 0.45) }); if (hi) { for (const z of [-0.017, 0.017]) k.add(cyl(0.0145, 0.01, 14, 0.013, 0.002), 'caliper', { m: side(668 + z * 420, 1108 - z * 260, 0.116, -1) }); hex(650, 1097, 0.115, -1, 0.007); hex(690, 1122, 0.112, -1, 0.007); k.add(plate(PL([[638, 1100], [702, 1100], [716, 1142], [626, 1152]]), -0.099, 0.008, 0.002), 'alu'); } pipe([P(686, 1116, -0.105), P(740, 1118, -0.128), P(800, 1118, -0.128), P(860, 1100, -0.1), P(905, 1080, -0.09)], 0.0042, 'hose', { sides: 5 });
  k.add(plate(PL([[566, 1098], [600, 1078], [700, 1066], [800, 1082], [804, 1092], [720, 1084], [640, 1090], [572, 1106]]), 0.083, 0.045, 0.004), 'plastic');
  { // chain: two runs of links that slide by one pair and jump back, and the turns round the sprockets
    const a = P(631, 1170), b = P(893, 1140), up = (r, R) => [v3(0.083, a.y + R, a.z), v3(0.083, b.y + r, b.z)], run = (A, B, bone) => { const L = A.distanceTo(B), n = Math.floor(L / PITCH), M = along(A, B); k.bone(bone); for (let i = 0; i < n; i++) for (const h of [0, 1]) { const g = hi ? box(h ? 0.013 : 0.018, 0.0205, 0.0125) : box(0.016, 0.028, 0.012), y = (i + h * 0.5 + 0.25) * PITCH; if (hi || !h) k.add(g, 'chain', { m: M.clone().multiply(at(v3(0, y, 0))) }); } };
    if (hi) { run(...up(SPROCKET[1], SPROCKET[0]), BONE.chainA); const [A, B] = up(-SPROCKET[1], -SPROCKET[0]); run(A, B, BONE.chainB); k.bone(BONE.arm); } else for (const q of [1, -1]) k.add(rod(...up(q * SPROCKET[1], q * SPROCKET[0]), 0.008, 0.008, 4), 'chain');
    k.bone(BONE.wheelR); const n = 38; for (let i = 0; i < (hi ? n : 0); i++) { const q = i / n * 6.28318; k.add(box(0.017, 0.0125, 0.0165), 'chain', { m: at(v3(0.083, a.y + Math.cos(q) * SPROCKET[0], a.z + Math.sin(q) * SPROCKET[0]), q) }); } k.bone(BONE.arm);
  }

  // == footrest plates ==
  k.bone(BONE.body);
  for (const s of [-1, 1]) {
    const x = s < 0 ? 0.168 : 0.152; k.add(plate(PL([[733, 1056], [744, 1053], [782, 1062], [772, 1036], [784, 1034], [802, 1042], [822, 1070], [868, 1082], [953, 1094], [966, 1106], [970, 1120], [968, 1148], [900, 1132], [879, 1131], [840, 1118], [806, 1112], [790, 1118], [748, 1082]]), s * x, 0.012, 0.003, hi ? [[[787, 1056], [801, 1060], [804, 1066], [790, 1062]].map(p => [Z(p[0]), Y(p[1])])] : [], H(2, 1)), 'alu');
    k.add(cyl(0.0215, 0.01, H(18, 8), 0.0195, 0.002), 'rubber', { m: side(953, 1122, x + 0.009, s) }); hex(840, 1090, x + 0.007, s, 0.008); hex(742, 1064, x + 0.006, s, 0.007); pipe([P(950, 1052, s * x), P(945, 1080, s * x)], 0.008, 'frame', { sides: 6 });
    k.add(rod(P(748, 1064, s * (x + 0.02)), P(790, 1106, s * (x + 0.036)), 0.0155, 0.017, H(12, 6), 0.003), 'rubber'); if (hi) for (let i = 1; i < 9; i++) k.add(cyl(0.0185, 0.0035, 10), 'rubber', { m: along(P(748, 1064, s * (x + 0.02)), P(790, 1106, s * (x + 0.036))).multiply(at(v3(0, i * 0.0125, 0))) });
    // rider's peg: steel with teeth, and the lever in front of it
    const pg = P(957, 1132, s * (x + 0.05)); k.add(bbox(0.092, 0.016, 0.042, 0.004), 'castDark', { m: at(pg) }); if (hi) for (let i = 0; i < 5; i++) for (const z of [-0.018, 0.018]) k.add(new THREE.ConeGeometry(0.0055, 0.008, 4), 'castDark', { m: at(v3(pg.x + s * (i * 0.0155 - 0.04), pg.y + 0.012, pg.z + z)) });
    pipe([P(960, 1140, s * 0.12), P(1000, 1168, s * 0.165), P(1052, 1160, s * 0.175)], 0.0062, s > 0 ? 'steel' : 'blackMetal', { sides: 6 }); k.add(rod(P(1052, 1160, s * 0.17), P(1056, 1158, s * 0.215), 0.0085, 0.0085, H(8, 5), 0.002), 'rubber');
  }

  // == engine ==
  k.bone(BONE.engine);
  k.add(plate(PL([[935, 1080], [975, 1060], [1050, 1048], [1118, 1052], [1130, 1100], [1108, 1160], [1050, 1186], [960, 1186], [930, 1150]]), 0, 0.27, 0.02, [], H(3, 1)), 'castDark'); k.add(rbox(0.19, 0.085, 0.29, 0.025, H(2, 1)), 'cast', { m: at(P(1055, 1052)) });
  const cylinder = (ax, ay, bx, by, r) => {
    const a = P(ax, ay), b = P(bx, by), rot = Math.atan2(a.z - b.z, a.y - b.y), L = a.distanceTo(b), M = (t, x = 0, z = 0) => at(b.clone().lerp(a, t), rot).multiply(at(v3(x, 0, z))), nf = H(9, 4);
    k.add(rbox(r * 1.95, L * 0.7, r * 1.75, 0.022, H(2, 1)), 'cast', { m: M(0.3) }); for (let i = 0; i < nf; i++) k.add(hi ? bbox(r * 2.42, 0.0042, r * 2.2, 0.0018) : box(r * 2.4, 0.006, r * 2.2), 'cast', { m: M(0.06 + i * 0.52 / (nf - 1)) });
    k.add(rbox(r * 2.3, L * 0.32, r * 2.05, 0.024, H(3, 1)), 'cast', { m: M(0.78) }); k.add(rbox(r * 1.95, L * 0.2, r * 1.5, 0.03, H(3, 1)), 'cover', { m: M(1.0) });
    if (hi) for (const s of [-1, 1]) { k.add(cyl(r * 0.62, 0.012, 20, r * 0.56, 0.003), 'cover', { m: M(0.82).multiply(sideways(v3(s * r * 1.17, 0, 0), s)) }); for (const z of [-0.016, 0, 0.016]) k.add(bbox(0.006, L * 0.24, 0.0045, 0.0015), 'cast', { m: M(0.82, s * (r * 1.17 + 0.006), z) }); for (const z of [-1, 1]) for (const q of [0.66, 0.93]) k.add(cyl(0.006, 0.008, 6), 'bolt', { m: M(q, 0, z * r * 0.8).multiply(sideways(v3(s * r * 1.17, 0, 0), s)) }); }
  };
  cylinder(1026, 950, 1072, 1048, 0.068); cylinder(1142, 948, 1106, 1050, 0.06);
  // clutch cover (right), generator cover (left)
  k.add(plate(PL([[978, 1096], [990, 1070], [1030, 1056], [1070, 1062], [1096, 1086], [1100, 1130], [1070, 1158], [1010, 1160], [985, 1140]]), -0.135, 0.05, 0.007, [], H(2, 1)), 'cast'); k.add(lathe([[0.088, 0], [0.088, 0.012], [0.083, 0.017], [0.076, 0.017], [0.0745, 0.021], [0.0725, 0.03], [0.066, 0.0335], [0, 0.0345]], H(40, 18), 24), 'cover', { m: side(1044, 1108, 0.158, -1) });
  if (hi) { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; k.add(cyl(0.0058, 0.01, 6), 'boltDark', { m: at(v3(-0.163, Y(1108) + Math.sin(a) * 0.094, Z(1044) + Math.cos(a) * 0.094), 0, 0, Math.PI / 2) }); } const g = new THREE.PlaneGeometry(0.084, 0.0112, 6, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...picUv('small', u.getX(i), u.getY(i))); k.add(g, 'cover', { m: at(P(1044, 1106, -0.1932), 0, -Math.PI / 2), pic: true }); }
  k.add(lathe([[0.092, 0], [0.092, 0.02], [0.082, 0.034], [0.05, 0.04], [0, 0.041]], H(30, 14), 26), 'cast', { m: side(1040, 1110, 0.132, 1) }); if (hi) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; k.add(cyl(0.0055, 0.01, 6), 'bolt', { m: at(v3(0.153, Y(1110) + Math.sin(a) * 0.082, Z(1040) + Math.cos(a) * 0.082), 0, 0, Math.PI / 2) }); }
  k.add(plate(PL([[905, 1106], [930, 1098], [960, 1106], [968, 1140], [940, 1158], [908, 1150]]), 0.13, 0.04, 0.008), 'plasticSoft');                                         // sprocket cover
  // carburettors between the cylinders, hoses, pipes
  if (hi) for (const s of [-1, 1]) { k.add(rbox(0.05, 0.06, 0.07, 0.012, 1), 'castDark', { m: at(P(1088, 950, s * 0.045), 0.1) }); k.add(cyl(0.024, 0.02, 14), 'gloss', { m: side(1090, 944, 0.075, s) }); k.add(cyl(0.012, 0.03, 10), 'gold', { m: side(1080, 962, 0.075, s) }); pipe([P(1100, 940, s * 0.07), P(1116, 960, s * 0.09), P(1106, 1000, s * 0.08), P(1080, 1030, s * 0.085)], 0.0045, 'hose', { sides: 5 }); }
  pipe([P(1150, 980, 0.05), P(1190, 1000, 0.09), P(1206, 960, 0.1)], 0.015, 'hose'); pipe([P(1100, 1060, -0.1), P(1160, 1040, -0.12), P(1200, 990, -0.1)], 0.015, 'hose');
  pipe([P(1160, 1000, -0.03), P(1192, 1060, -0.03), P(1178, 1140, -0.04), P(1110, 1184, -0.05), P(990, 1194, -0.06), P(920, 1185, -0.06)], 0.0195, 'rust'); pipe([P(1008, 985, 0.02), P(970, 1010, 0.0), P(950, 1080, -0.05), P(930, 1170, -0.06)], 0.0195, 'rust');
  k.add(rod(P(1090, 1068, -0.13), P(1096, 1035, -0.15), 0.004, 0.004, 5), 'steel');
  k.bone(BONE.body);
  // radiators, skid plate, side stand
  for (const s of [-1, 1]) { k.add(bbox(0.13, 0.19, 0.035, 0.005), 'blackMetal', { m: at(P(1226, 930, s * 0.1), -0.12, s * 0.15) }); if (hi) for (let i = 0; i < 9; i++) k.add(box(0.11, 0.0025, 0.038), 'castDark', { m: at(P(1226, 930, s * 0.1), -0.12, s * 0.15).multiply(at(v3(0, -0.082 + i * 0.02, 0))) }); }
  k.add(plate(PL([[1112, 1091], [1162, 1070], [1222, 1056], [1212, 1096], [1196, 1130], [1148, 1184], [1060, 1213], [900, 1206], [834, 1196], [832, 1172], [860, 1166], [1000, 1172], [1086, 1158]]), 0, 0.286, 0.02, [], H(3, 1)), 'plastic');
  for (const s of [-1, 1]) { k.add(plate(PL([[840, 1170], [910, 1160], [960, 1168], [990, 1152], [1086, 1158], [1070, 1188], [1000, 1204], [840, 1196]]), s * 0.128, 0.04, 0.012, [], H(2, 1)), 'plasticSoft'); if (hi) { k.add(cyl(0.013, 0.006, 16), 'rubber', { m: side(1135, 1104, 0.1432, s) }); hex(1135, 1104, 0.147, s, 0.0085, 'gold'); hex(1040, 1188, 0.1495, s, 0.006, 'boltDark'); hex(987, 1190, 0.1495, s, 0.006, 'boltDark'); pipe([P(1150, 1085, s * 0.1425), P(1125, 1140, s * 0.1435), P(1128, 1162, s * 0.143)], 0.004, 'plastic', { sides: 5 }); pipe([P(1158, 1084, s * 0.1425), P(1152, 1130, s * 0.1435), P(1128, 1165, s * 0.143)], 0.004, 'plastic', { sides: 5 }); } }
  k.add(rod(P(905, 1192, 0.13), P(768, 1204, 0.178), 0.011, 0.009, H(8, 5)), 'blackMetal'); k.add(bbox(0.035, 0.006, 0.05, 0.002), 'blackMetal', { m: at(P(764, 1205, 0.182), 0, 0, 0.9) }); if (hi) { const pts = []; for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * 6.283 * 11, c = P(888, 1186, 0.146).lerp(P(812, 1196, 0.172), t); pts.push(c.add(v3(Math.cos(a) * 0.007, Math.sin(a) * 0.007, 0))); } k.add(tube(pts, 0.0016, { seg: 66, sides: 3 }), 'steel'); }

  // == crash bars and side racks ==
  for (const s of [-1, 1]) {
    const w = (px, py, x) => P(px, py, s * x);
    pipe([w(950, 1010, 0.09), w(979, 1003, 0.16), w(1030, 1019, 0.2), w(1078, 1054, 0.22), w(1125, 1061, 0.235), w(1219, 1057, 0.235), w(1290, 1000, 0.2), w(1324, 965, 0.12)], 0.0135, 'blackMetal', { seg: 36, tension: 0.15, sides: 7 });
    pipe([w(1128, 1060, 0.235), w(1160, 1008, 0.262), w(1192, 957, 0.285), w(1212, 946, 0.285), w(1280, 953, 0.262), w(1344, 960, 0.13)], 0.0135, 'blackMetal', { seg: 36, tension: 0.12, sides: 7 });
    pipe([w(784, 1194, 0.12), w(860, 1214, 0.16), w(959, 1226, 0.18), w(1066, 1218, 0.19), w(1106, 1188, 0.205), w(1162, 1122, 0.225), w(1200, 1062, 0.232)], 0.013, 'blackMetal', { seg: 36, tension: 0.12, sides: 7 });
    pipe([w(522, 850, 0.13), w(500, 870, 0.2), w(477, 934, 0.225), w(487, 954, 0.225), w(661, 993, 0.225), w(694, 905, 0.215), w(684, 884, 0.2), w(640, 872, 0.16), w(560, 855, 0.13)], 0.0095, 'blackMetal', { seg: 48, tension: 0.12, sides: 6 });
    k.add(rod(w(1160, 1130, 0.2), w(1205, 1140, 0.27), 0.012, 0.012, H(8, 5)), 'blackMetal'); k.add(rod(w(1186, 1137, 0.245), w(1206, 1141, 0.285), 0.0165, 0.0165, H(10, 6), 0.003), 'rubber');
    if (hi) { k.add(cyl(0.0175, 0.03, 10), 'blackMetal', { m: along(w(1118, 1060, 0.232), w(1138, 1060, 0.236)) }); hex(1128, 1060, 0.254, s, 0.007); k.add(cyl(0.0165, 0.024, 10), 'blackMetal', { m: along(w(1194, 1070, 0.232), w(1199, 1062, 0.233)) }); hex(684, 884, 0.21, s, 0.007); hex(522, 852, 0.142, s, 0.007); hex(981, 1003, 0.175, s, 0.008); k.add(bbox(0.03, 0.03, 0.03, 0.004), 'blackMetal', { m: at(w(684, 884, 0.185), 0.2) }); }
  }
  k.add(rod(P(1344, 960, -0.13), P(1344, 960, 0.13), 0.0125, 0.0125, H(9, 5)), 'blackMetal');

  // == cockpit ==
  k.add(sheet(H(10, 6), H(12, 6), (u, v) => { const e = v * 2 - 1, c = spl([[1346, 728], [1322, 734], [1296, 764], [1270, 796], [1244, 806]], u), x = curve([[0, 0.12], [0.5, 0.19], [1, 0.2]], u) * e; return { p: v3(x, Y(c[1]) + 0.012 * e * e, Z(c[0])) }; }, { out: v3(0, 1, -0.6) }), 'plasticGrey');
  k.add(plate(PL([[1296, 742], [1308, 732], [1322, 736], [1330, 780], [1306, 800]]), 0, 0.2, 0.016, [], H(3, 1)), 'plastic');
  { const D = at(P(1298, 762), 0.42).multiply(at(v3(0, 0, 0), 0, Math.PI, 0)), on = (x, y, z) => D.clone().multiply(at(v3(x, y, z))); k.add(rbox(0.21, 0.1, 0.05, 0.02, H(2, 1)), 'plastic', { m: on(0, 0, -0.01) });
    for (const [x, r, pic, na] of [[-0.052, 0.045, 'speedo', 0.9], [0.056, 0.04, 'revs', -1.5]]) { k.add(lathe([[r + 0.006, 0], [r + 0.006, 0.01], [r + 0.003, 0.013], [r, 0.012], [r - 0.001, 0.004]], H(28, 12)), 'gloss', { m: on(x, 0.004, 0.014).multiply(at(v3(0, 0, 0), Math.PI / 2)) }); const g = new THREE.CircleGeometry(r, H(28, 12)), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...picUv(pic, u.getX(i), u.getY(i))); k.add(g, 'dial', { m: on(x, 0.004, 0.0185), pic: true }); if (hi) { k.add(bbox(0.0022, r * 0.8, 0.0015, 0.0005), 'needle', { m: on(x, 0.004, 0.021).multiply(at(v3(0, 0, 0), 0, 0, -na - 1.4)).multiply(at(v3(0, r * 0.32, 0))) }); k.add(cyl(0.005, 0.004, 10), 'gloss', { m: on(x, 0.004, 0.0215).multiply(at(v3(0, 0, 0), Math.PI / 2)) }); } }
    if (hi) { const g = new THREE.PlaneGeometry(0.04, 0.0115), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, ...picUv('clock', u.getX(i), u.getY(i))); k.add(g, ['dial', '#aeb8a4'], { m: on(-0.052, -0.019, 0.0195), pic: true }); ['green', 'amber', 'red', 'green'].forEach((c, i) => k.add(cyl(0.0032, 0.002, 8), c, { m: on(-0.02 + i * 0.013, 0.047, 0.0155).multiply(at(v3(0, 0, 0), Math.PI / 2)) })); glass.add(new THREE.CircleGeometry(0.046, 24), 'dialGlass', { m: on(-0.052, 0.004, 0.0262) }); glass.add(new THREE.CircleGeometry(0.041, 24), 'dialGlass', { m: on(0.056, 0.004, 0.0262) }); } }
  // headlamp: two bowls with their bulbs behind one glass, in a dark ring
  const edge = Array.from({ length: H(40, 18) }, (_, i) => { const n = H(40, 18), a = i / n * 6.28318, py = 822 + 45.9 * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.8), x = lampW(py) * Math.sign(Math.cos(a)) * (Math.abs(Math.cos(a)) > 1e-6 ? 1 : 0); return v3(x, Y(py), Z(noseX(x, py)) - 0.002); });
  k.add(tube(edge, 0.0055, { closed: true, seg: H(48, 20), sides: H(5, 3), tension: 0.5 }), 'gloss');
  const lampP = f => (u, v) => { const py = mix(LAMP[0] + 0.6, LAMP[1] - 0.6, u), x = lampW(py) * (v * 2 - 1); return { p: v3(x, Y(py), Z(noseX(x, py)) + f(x, py)) }; };
  k.add(sheet(H(12, 6), H(22, 10), lampP((x, py) => { const e = lampW(py), r = Math.max(0, 1 - Math.pow(Math.abs(x) / Math.max(e, 0.001), 4)) * sm(0, 0.35, 1 - Math.abs(py - 822) / 46.5), q = Math.hypot((Math.abs(x) - 0.066) / 0.07, (py - 822) / 40); return -0.012 - r * (0.018 + 0.05 * Math.max(0, 1 - q * q)); }), { out: v3(0, 0, 1) }), 'head');
  if (hi) for (const s of [-1, 1]) { k.add(lathe([[0, 0.014], [0.009, 0.012], [0.012, 0.004], [0.012, -0.01], [0.006, -0.02]].reverse(), 14), 'head', { m: at(P(1366, 822, s * 0.066), Math.PI / 2) }); } if (hi) k.add(plate(PL([[1352, 788], [1375, 790], [1380, 822], [1373, 855], [1352, 856]]), 0, 0.0028), 'gloss');
  glass.add(sheet(H(12, 6), H(20, 8), lampP(() => 0.0015), { out: v3(0, 0, 1) }), 'lens');
  // screen: a tall curved sheet, clear with a dark edge
  const scr = (u, v0) => { const v = v0 * (1 - 0.24 * Math.pow(Math.abs(u), 5)), front = [mix(1350, 1259, Math.pow(v, 0.95)), mix(736, 584, v)], back = [mix(1296, 1216, v), mix(738, 642, v)], a = u * 1.25, w = mix(0.2, 0.135, v * v), q = (1 - Math.cos(a)) / (1 - Math.cos(1.25)); return v3(w * Math.sin(a) / Math.sin(1.25), Y(mix(front[1], back[1], q * q)), Z(mix(front[0], back[0], q))); };
  glass.add(sheet(H(10, 6), H(22, 10), (u, v) => ({ p: scr(v * 2 - 1, u) }), { out: v3(0, 0.3, 1) }), 'screen'); const ed = []; for (let j = 0; j <= 8; j++) ed.push(scr(-1, j / 8)); for (let i = 1; i <= 14; i++) ed.push(scr(i / 7 - 1, 1)); for (let j = 7; j >= 0; j--) ed.push(scr(1, j / 8)); k.add(tube(ed, 0.0034, { seg: H(48, 22), sides: 3 }), 'smoke');
  if (hi) for (const s of [-1, 1]) for (const [u, v] of [[0.35, 0.04], [0.82, 0.09]]) { const q = scr(s * u, v); k.add(ball(0.0065, 8, 6), 'gloss', { m: at(q.add(v3(0, 0.002, 0.002)), 0, 0, 0, [1, 1, 0.6]) }); }

  // == front end that turns with the bars ==
  k.bone(BONE.steer); const share = p => clamp(P(1318, 960).sub(p).dot(AXIS) / P(1318, 960).sub(P(1356, 1032)).dot(AXIS), 0, 1), drop = p => [BONE.fork, share(p)];
  for (const s of [-1, 1]) {
    const x = s * 0.098, F = (a, b, q = x) => P(a, b, q); k.add(rod(F(1254, 839), F(1392, 1102), 0.0205, 0.0205, H(14, 7)), 'steel');
    { const A = F(1318, 960), B = F(1356, 1032), L = A.distanceTo(B), n = H(8, 4), pr = [[0.03, -0.006], [0.037, -0.004], [0.037, 0.004]]; for (let i = 0; i < n; i++) { const y = 0.008 + i / n * (L - 0.02), d = (L - 0.02) / n; pr.push([0.0305, y + d * 0.2], [0.0385 - i * 0.0004, y + d * 0.55], [0.0385 - i * 0.0004, y + d * 0.72]); } pr.push([0.035, L - 0.006], [0.036, L + 0.004]); k.add(lathe(pr, H(14, 6), 50), 'rubber', { m: along(A, B), w: drop }); }
    if (hi) k.add(new THREE.TorusGeometry(0.0375, 0.0022, 4, 20), 'steel', { m: along(F(1318, 960), F(1356, 1032)).multiply(at(v3(0, 0.002, 0), Math.PI / 2)) });
    pipe([P(1262, 842, s * 0.06), P(1300, 950, s * 0.125), P(1334, 1040, s * 0.128), P(1350, 1100, s * 0.118), P(1368, 1136, s * 0.1)].map(p => p), 0.0045, 'hose', { sides: 5 });
    // lower leg: cast, with a flange, the axle clamp and lugs
    k.bone(BONE.fork); const A = F(1352, 1024), B = F(1443, 1200), L = A.distanceTo(B); k.add(lathe([[0.029, 0], [0.0335, 0.002], [0.0335, 0.016], [0.0305, 0.02], [0.0305, L * 0.3], [0.0285, L * 0.34], [0.027, L * 0.85], [0.024, L - 0.006], [0.016, L]], H(18, 8), 30), 'cast', { m: along(A, B) });
    k.add(lathe([[0.02, 0], [0.023, 0.003], [0.023, 0.028], [0.019, 0.032], [0, 0.032]], H(16, 8)), 'cast', { m: side(1420, 1172, 0.092, s) }); hex(1420, 1172, 0.127, s, 0.0125, 'boltDark', 0.006); if (hi) { k.add(bbox(0.02, 0.02, 0.07, 0.005), 'cast', { m: at(F(1404, 1182), 0.5) }); hex(1396, 1186, 0.113, s, 0.006); }
    // caliper: two pistons, pins, hose
    k.add(plate(PL([[1352, 1128], [1378, 1124], [1392, 1150], [1394, 1178], [1376, 1190], [1352, 1186], [1346, 1160]]), s * 0.086, 0.05, 0.01, [], H(3, 1)), 'caliper'); if (hi) { for (const [a, b] of [[1364, 1144], [1374, 1170]]) k.add(cyl(0.0145, 0.008, 16, 0.013, 0.002), 'caliper', { m: side(a, b, 0.113, s) }); hex(1384, 1136, 0.112, s, 0.0065); hex(1388, 1182, 0.11, s, 0.0065); k.add(plate(PL([[1384, 1120], [1404, 1132], [1410, 1186], [1388, 1192]]), s * 0.082, 0.012, 0.003), 'cast'); }
    k.bone(BONE.steer);
  }
  k.add(rbox(0.27, 0.028, 0.075, 0.012, H(2, 1)), 'cast', { m: at(P(1259, 848), 0.48) }); k.add(rbox(0.27, 0.034, 0.075, 0.012, H(2, 1)), 'blackMetal', { m: at(P(1308, 942), 0.48) }); if (hi) { k.add(cyl(0.017, 0.014, 6, 0.015, 0.002), 'bolt', { m: at(P(1255, 838), 0.48) }); for (const x of [-0.098, 0.098]) k.add(cyl(0.019, 0.012, 14, 0.016, 0.003), 'gloss', { m: at(P(1251, 834, x), 0.48) }); k.add(cyl(0.014, 0.012, 14), 'steel', { m: at(P(1276, 834), 0.48) }); }
  k.bone(BONE.fork); k.add(rod(P(1420, 1172, -0.1), P(1420, 1172, 0.1), 0.0095, 0.0095, H(10, 6)), 'steel');
  // mudguard: front blade and the flap behind the fork
  const mgA = [[1340, 976, 1342, 1000], [1362, 963, 1362, 1012], [1388, 958, 1391, 1033], [1416, 958, 1408, 1014], [1446, 961, 1440, 1000], [1474, 975, 1470, 995], [1497, 994, 1494, 997]], mgB = [[1330, 1003, 1331, 1052], [1312, 1002, 1312, 1056], [1290, 1008, 1294, 1062], [1266, 1026, 1280, 1080], [1249, 1055, 1262, 1101], [1238, 1090, 1240, 1102]], arch = [[0, 1], [0.35, 0.985], [0.6, 0.85], [0.8, 0.6], [0.92, 0.34], [1, 0]];
  const mg = (L, wide, mat) => { const f = s => (u, v) => { const c = spl(L, u); return { p: v3(s * wide(u) * curve(arch, v), Y(mix(c[3], c[1], v)), Z(mix(c[2], c[0], v))) }; }; for (const s of [-1, 1]) k.add(sheet(H(13, 5), H(8, 3), f(s), { out: v3(s, 0.6, 0), lips: 'u0 u1 v0', t: 0.007 }), mat); if (hi) for (const s of [-1, 1]) k.add(sheet(8, 5, (u, v) => { const q = f(s)(mix(0.02, 0.98, u), v); q.p.x *= 0.93; q.p.y -= 0.007; return q; }, { out: v3(-s, -0.6, 0) }), 'inner'); return f; };
  const mA = u => mix(0.085, 0.04, u * u), f1 = mg(mgA, mA, 'paint'); mg(mgB, u => mix(0.075, 0.058, u), 'paintDark');
  for (const c of [0.655, 0.735]) for (const s of [-1, 1]) k.add(sheet(1, H(10, 5), (u, v) => { const q = f1(s)(c + u * 0.052, v).p; return { p: v3(q.x * 1.006 + s * 0.0004 * (v < 1 ? 1 : 0), q.y + 0.0012, q.z) }; }, { out: v3(s, 0.6, 0) }), 'stripe');
  if (hi) { for (const s of [-1, 1]) { hex(1378, 1000, 0.083, s, 0.0055, 'boltDark'); hex(1352, 996, 0.086, s, 0.0055, 'boltDark'); } k.add(rbox(0.19, 0.02, 0.05, 0.008, 1), 'cast', { m: at(P(1366, 1000), 0.4) }); }

  // bars, grips, switches, levers, hand guards, mirrors
  k.bone(BONE.steer); pipe([P(1176, 707, -0.44), P(1184, 712, -0.27), P(1224, 768, -0.12), P(1236, 790, -0.05), P(1236, 790, 0.05), P(1224, 768, 0.12), P(1184, 712, 0.27), P(1176, 707, 0.44)], 0.0115, 'frame', { seg: 46, tension: 0.2, sides: H(10, 6) });
  for (const s of [-1, 1]) {
    const a = P(1183, 711, s * 0.315), b = P(1175, 706.5, s * 0.452), W = (px, py, x) => P(px, py, s * x); { const L = a.distanceTo(b), pr = [[0, 0], [0.021, 0.001], [0.022, 0.004], [0.0165, 0.008]]; if (hi) for (let i = 0; i < 7; i++) { const y = 0.014 + i * 0.016; pr.push([0.0165, y], [0.0178, y + 0.002], [0.0178, y + 0.007], [0.0165, y + 0.009]); } pr.push([0.0175, L - 0.006], [0.019, L], [0.012, L + 0.002]); k.add(lathe(pr, H(14, 7)), 'rubber', { m: along(a, b) }); k.add(lathe([[0.012, 0], [0.0175, 0.002], [0.0185, 0.012], [0.017, 0.024], [0, 0.027]], H(14, 7)), 'blackMetal', { m: along(b, b.clone().multiplyScalar(2).sub(a)) }); }
    k.add(rbox(0.05, 0.05, 0.046, 0.012, H(2, 1)), 'plastic', { m: at(W(1187, 713, 0.288), 0.2) }); k.add(rbox(0.055, 0.036, 0.034, 0.008, H(2, 1)), 'blackMetal', { m: at(W(1200, 700, 0.255), 0.2) });
    if (hi) { k.add(bbox(0.014, 0.01, 0.008, 0.002), s < 0 ? 'red' : 'plasticGrey', { m: at(W(1175, 706, 0.288), 0.2) }); k.add(bbox(0.018, 0.007, 0.006, 0.002), 'plasticGrey', { m: at(W(1174, 716, 0.288), 0.2) }); k.add(bbox(0.05, 0.004, 0.03, 0.001), 'castDark', { m: at(W(1200, 690, 0.255), 0.2) }); for (const q of [-0.016, 0.016]) k.add(cyl(0.0035, 0.004, 6), 'bolt', { m: at(W(1200, 688.5, 0.255 + q), 0.2) }); }
    k.add(tube([W(1204, 704, 0.272), W(1212, 706, 0.315), W(1208, 706, 0.38), W(1211, 705, 0.445)], t => 0.0062 - 0.0016 * t, { seg: H(16, 6), sides: H(7, 4) }), 'alu'); if (hi) k.add(ball(0.0072, 8, 6), 'alu', { m: at(W(1211, 705, 0.446)) });
    // cables and hoses down to the frame
    if (hi) { const e = [[1240, 742, 0.2], [1276, 790, 0.13], [1282, 850, 0.06], [1270, 900, 0.03]]; for (let i = 0; i < 3; i++) k.add(tube([W(1206, 704 + i * 5, 0.268 - i * 0.012), ...e.map(([x, y, q], j) => W(x + i * 5 - j * 2, y - 8 + i * 9, q + i * 0.012))], 0.0036, { seg: 10, sides: 3 }), 'hose'); }
    // guard: a deep shell in front of the hand
    const gd = (o) => (u, v) => { const a2 = (v - 0.45) * 2.5, d = Math.cos(a2), h = mix(0.075, 0.052, u * u); return { p: v3(s * (0.262 + 0.222 * u), Y(704) + 0.004 + Math.sin(a2) * h - 0.012 * u, Z(1200) + (0.03 + 0.076 * d) * (1 - 0.42 * u * u * u) - o) }; };
    k.add(sheet(H(9, 3), H(10, 4), gd(0), { out: v3(0, 0, 1), lips: 'u0 u1 v0 v1', t: 0.0035 }), 'plasticSoft'); k.add(sheet(H(6, 3), H(8, 4), gd(0.0035), { out: v3(0, 0, -1) }), 'plastic'); if (hi) { k.add(cyl(0.007, 0.006, 8), 'gloss', { m: at(W(1254, 706, 0.33), Math.PI / 2 - 0.1) }); k.add(cyl(0.007, 0.006, 8), 'gloss', { m: at(W(1251, 706, 0.42), Math.PI / 2 - 0.1) }); } k.add(rod(W(1196, 706, 0.268), W(1250, 706, 0.29), 0.007, 0.006, H(7, 4)), 'blackMetal');
    // mirror: stalk with its rubber boot, housing, glass that mirrors the sky behind
    k.add(tube([W(1200, 696, 0.262), W(1203, 668, 0.29), W(1194, 628, 0.35), W(1191, 606, 0.378)], 0.0056, { seg: H(18, 7), sides: H(7, 4) }), 'blackMetal'); if (hi) k.add(lathe([[0.007, 0], [0.012, 0.002], [0.0115, 0.01], [0.0125, 0.014], [0.0095, 0.022], [0.0065, 0.03]], 10), 'rubber', { m: along(W(1200, 698, 0.262), W(1203, 668, 0.29)) });
    { const M = at(W(1191, 588, 0.4), 0.12, s * 0.14, s * 0.08), n = H(20, 10), e = (q, z) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * 6.28318, C = Math.cos(t), S = Math.sin(t), r = Math.pow(Math.pow(Math.abs(C), 3.2) + Math.pow(Math.abs(S), 3.2), -1 / 3.2); return v3(C * r * 0.073 * q * (1 + 0.12 * S * s * 0), S * r * 0.05 * q, z); }), pos = [], idx = [], rs = [[0.88, -0.0125], [0.97, -0.0165], [1, -0.013], [1, -0.002], [0.9, 0.013], [0.65, 0.024], [0.3, 0.029], [0.001, 0.03]]; rs.forEach(([q, z]) => e(q, z).forEach(p => pos.push(p.x, p.y, p.z))); for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < n; i++) { const A = j * n + i, B2 = j * n + (i + 1) % n; idx.push(A, B2, A + n, B2, B2 + n, A + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); k.add(g, 'gloss', { m: M, crease: 40 });
      const f = e(0.9, 0), q = [0, 0, -0.0128], ix = []; f.forEach((p, i) => { q.push(p.x, p.y, -0.0128); ix.push(0, 1 + (i + 1) % n, 1 + i); }); const mg2 = new THREE.BufferGeometry(); mg2.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); mg2.setIndex(ix); k.add(mg2, 'mirror', { m: M, crease: 40 }); }
  }
  k.add(rbox(0.09, 0.03, 0.04, 0.008, H(2, 1)), 'blackMetal', { m: at(P(1238, 794), 0.4) }); k.add(rod(P(1240, 796, -0.035), P(1256, 840, -0.035), 0.012, 0.014, H(8, 5)), 'blackMetal'); k.add(rod(P(1240, 796, 0.035), P(1256, 840, 0.035), 0.012, 0.014, H(8, 5)), 'blackMetal');
  wheel(k, true); wheel(k, false);
  return { solid: k, glass };
}

// ---- the model ------------------------------------------------------------------------------------------------------------------------------
const SHAPES = {}, FINE = 0.45, shapeOf = q => { if (!SHAPES[q]) { fineness(q === 'mid' ? FINE : 1); SHAPES[q] = bikeShape(q !== 'low', q === 'high'); fineness(1); } return SHAPES[q]; };
// One mesh that draws the detailed shape and throws the shadow of the light one: both sit in the same buffers.
// The light copy that throws the shadow lies a little inside the detailed one: otherwise big smooth panels get speckled by their own shadow.
export function twoInOne(big, small, material, skeleton, cast = true) {
  const n = big.i.length; let k = big; if (small && small !== big) { const o = big.p.length / 3; k = Object.create(Kit.prototype); for (const a of ['p', 'n', 'c', 'm', 'uv', 'si', 'sw']) k[a] = big[a].concat(small[a]); for (let q = 0, V = small.p.length / 3; q < V; q++) { const t = small.m[q * 4 + 3], d = t === 1 ? 0.03 : t === 6 || t === 7 || small.m[q * 4 + 2] >> 4 === 2 ? 0.014 : small.m[q * 4 + 2] >> 4 === 6 ? 0.01 : 0.003; for (let e = 0; e < 3; e++) k.p[(o + q) * 3 + e] -= small.n[q * 3 + e] * d; } k.i = big.i.concat(small.i.map(i => i + o)); }
  const m = k.mesh(material, skeleton), g = m.geometry, N = k.i.length; g.setDrawRange(0, n); m.castShadow = cast; m.receiveShadow = true; if (N > n) { m.onBeforeShadow = () => g.setDrawRange(n, N - n); m.onAfterShadow = () => g.setDrawRange(0, n); } return m;
}
export function makeBike({ quality = null } = {}) {
  const group = new THREE.Group(), bones = Array.from({ length: 11 }, () => new THREE.Bone()), [body, steer, fork, wheelF, arm, wheelR, engine, chainA, chainB, flag, dog] = bones, link = (child, parent, p) => { child.userData.p = p; child.position.copy(p).sub(parent.userData.p); parent.add(child); };
  body.userData.p = v3(0, 0, 0); group.add(body); link(steer, body, HEAD); link(fork, steer, HEAD); link(wheelF, fork, WHEEL.front); link(arm, body, PIVOT); link(wheelR, arm, WHEEL.rear); link(engine, body, P(1040, 1100)); link(chainA, arm, PIVOT); link(chainB, arm, PIVOT); link(flag, body, GEAR.flagAt); link(dog, body, GEAR.dogAt);
  group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones), dirt = new Dirt(0.12, 0.95), q = new THREE.Quaternion(), run = new THREE.Vector3(), chainUp = v3(0, WHEEL.rear.y + SPROCKET[0], WHEEL.rear.z).sub(v3(0, Y(1140) + SPROCKET[1], Z(893))).normalize(), chainLow = v3(0, WHEEL.rear.y - SPROCKET[0], WHEEL.rear.z).sub(v3(0, Y(1140) - SPROCKET[1], Z(893))).normalize();
  let level = null, parts = [], skin = null, clear = null, ids = [], t = 0, lights = { head: 0.25, brake: 0 }, found = [];
  const attach = m => { group.add(m); m.bindMatrix.identity(); m.bindMatrixInverse.identity(); m.bindMode = 'attached'; return m; }, drop = list => { for (const m of list) { group.remove(m); m.geometry.dispose(); } list.length = 0; };
  const lamps = () => { if (!skin) return; for (const m of [skin, clear]) m.userData.u.uLamp.value.set(0.01 + lights.head * lights.head * 1.4, 0.05 + lights.head * 0.22 + lights.brake * 1.5, bikeModel.fog ? 0.15 + 1.6 * lights.head : 0.1, 0.12 + 1.4 * lights.head); };
  const build = quality => {
    if (quality === level) return; const old = [skin, clear]; drop(parts); level = quality; const S = shapeOf(quality), low = shapeOf('low'); for (const s of [S]) if (!s.baked) { s.solid.bakeShade([BONE.wheelF, BONE.wheelR]); s.baked = true; }
    skin = makeSkin(quality); clear = makeSkin(quality, { inks: false, glass: true }); parts.push(attach(twoInOne(S.solid, low.solid, skin, skeleton)), attach(twoInOne(S.glass, null, clear, skeleton, false))); parts[1].renderOrder = 3; bikeModel.tris = { solid: S.solid.tris, shadow: low.solid.tris, glass: S.glass.tris };
    for (const m of old) if (m) m.dispose(); findings(); lamps();
  };
  const findings = () => { drop(found); if (!ids.length) return; const hi = level !== 'low', G = (fineness(level === 'mid' ? FINE : 1), gearShape(ids, hi)); fineness(1); if (G.solid.i.length) { G.solid.bakeShade([], 0.12); found.push(attach(twoInOne(G.solid, null, skin, skeleton))); } if (G.glass.i.length) { const m = attach(twoInOne(G.glass, null, clear, skeleton, false)); m.renderOrder = 3; found.push(m); } bikeModel.tris.gear = G.solid.tris + G.glass.tris; };
  const bikeModel = {
    group, body, steer, rear: wheelR, frontWheel: wheelF, wheelbase: WHEEL.front.z - WHEEL.rear.z, fog: false, dirt, tris: {},
    setQuality(q2) { build(q2 === 'low' || q2 === 'mid' ? q2 : 'high'); },
    // pose: { steer, wheelF, wheelR, forkF, forkR, brake, gas, speed, slide, lean, surface, engine } ; lean, pitch and place belong to whoever owns the group
    update(pose, dt = 0) {
      if (!level) build('high'); t += dt; const dive = (pose.forkF || 0) * 0.115, squat = (pose.forkR || 0) * 0.095, sp = Math.abs(pose.speed || 0), on = pose.engine === false ? 0 : 1, u = skin.userData.u;
      body.position.y = -(dive + squat) / 2; body.rotation.x = (dive - squat) / bikeModel.wheelbase;
      // more bar turn when slow; at speed the lean does the work
      const a = -(pose.steer || 0) * mix(0.42, 0.05, sm(1, 18, sp)) + (pose.slide ? clamp(-pose.slide, -0.4, 0.4) : 0); steer.quaternion.copy(q.setFromAxisAngle(AXIS, a)); fork.position.copy(AXIS).multiplyScalar(dive); arm.rotation.x = Math.asin(clamp(squat / (PIVOT.z - WHEEL.rear.z), -0.6, 0.6));
      wheelF.rotation.x = pose.wheelF || 0; wheelR.rotation.x = (pose.wheelR || 0) - arm.rotation.x;
      const slip = (((pose.wheelR || 0) * SPROCKET[0]) % PITCH + PITCH) % PITCH; run.copy(chainUp).multiplyScalar(-slip); chainA.position.copy(run); run.copy(chainLow).multiplyScalar(slip); chainB.position.copy(run);
      // the engine shakes a little when idling
      const idle = Math.max(0, 1 - sp / 4) * on; body.position.x = Math.sin(t * 70) * 0.0005 * idle; engine.position.copy(engine.userData.p); engine.position.x += Math.sin(t * 70 + 1) * 0.0009 * idle; engine.position.y += Math.sin(t * 93) * 0.0009 * idle; engine.rotation.x = Math.sin(t * 81) * 0.0016 * idle;
      if (dt > 0) dirt.step(pose, dt, U.uWet.value, u); u.uClock.value = t % 1000; u.uFlap.value = 0.012 + 0.02 * Math.min(1, sp / 20);
      if (found.length) { flag.rotation.y = Math.sin(t * 9) * 0.16 + Math.sin(t * 14.3) * 0.08; dog.rotation.set(Math.sin(t * 3.1) * 0.05, Math.sin(t * 0.7) * 0.5, -(pose.lean || 0) * 0.7); }
    },
    setGear(list = []) { ids = list.filter(i => GEAR.ids.includes(i)); bikeModel.fog = ids.includes('foglights'); if (level) { findings(); lamps(); } },
    setLights({ head = 0, brake = 0 } = {}) { lights.head = head; lights.brake = brake; lamps(); },
    gearIds: GEAR.ids, lampPosition: P(1396, 826), dispose() { drop(parts); drop(found); skin?.dispose(); clear?.dispose(); skeleton.dispose(); },
  };
  if (quality) build(quality); return bikeModel;
}

// ---- luggage and finds: everything the rider has goes into one mesh ----------------------------------------------------------------------------
function gearShape(ids, hi) {
  const k = new Kit(hi), glass = new Kit(hi), H = (a, b) => (hi ? a : b), B = BONE, R = (w, h, d, r, n = 2) => rbox(w, h, d, r, H(n, 1)), pipe = (pts, r, mat, o = {}) => k.add(tube(pts, r, { sides: H(7, 4), ...o, seg: o.seg || pts.length * H(6, 3) }), mat);
  const G = {
    topbox() {
      const c = P(545, 688), A = (g, m, x, y, z, rx = 0, ry = 0) => k.add(g, m, { m: at(v3(c.x + x, c.y + y, c.z + z), rx, ry) }); A(R(0.4, 0.17, 0.33, 0.035, 3), 'plasticSoft', 0, -0.055, 0); A(R(0.405, 0.115, 0.335, 0.05, 3), 'plasticSoft', 0, 0.082, 0); A(R(0.392, 0.012, 0.322, 0.005, 1), 'gloss', 0, 0.029, 0);
      A(R(0.33, 0.012, 0.25, 0.005, 1), 'plastic', 0, 0.141, 0); A(R(0.26, 0.032, 0.008, 0.004, 1), 'red', 0, 0.055, -0.166); A(R(0.085, 0.05, 0.02, 0.008), 'plastic', 0, -0.005, -0.168); if (hi) { A(cyl(0.009, 0.012, 14), 'chrome', 0, 0, -0.178, Math.PI / 2); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) A(R(0.006, 0.008, 0.2, 0.0025, 1), 'plastic', s * 0.2, -0.1 + i * 0.03, 0); A(bbox(0.05, 0.02, 0.03, 0.004), 'boltDark', s * 0.13, -0.142, -0.05); } }
    },
    panniers() {
      for (const s of [-1, 1]) { const c = P(582, 925, s * 0.33), A = (g, m, x, y, z, rx = 0, rz = 0) => k.add(g, m, { m: at(v3(c.x + s * x, c.y + y, c.z + z), rx, 0, rz) }); A(R(0.19, 0.29, 0.4, 0.022, 2), 'can', 0, -0.02, 0); A(R(0.2, 0.045, 0.41, 0.014, 2), 'can', 0, 0.148, 0); A(R(0.194, 0.008, 0.404, 0.003, 1), 'rubber', 0, 0.124, 0);
        if (hi) { for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [-0.15, 0.09]) A(R(0.045, 0.045, 0.045, 0.012, 1), 'plastic', x * 0.077, y, z * 0.182); for (const z of [-0.1, 0.1]) { A(bbox(0.012, 0.07, 0.034, 0.003), 'boltDark', 0.1, 0.105, z); A(bbox(0.008, 0.03, 0.022, 0.002), 'steel', 0.106, 0.12, z); } A(R(0.003, 0.17, 0.3, 0.001, 1), 'can', 0.0955, -0.03, 0); for (const y of [-0.08, 0.02]) A(R(0.006, 0.012, 0.3, 0.002, 1), 'can', 0.0965, y, 0); for (const x of [-0.05, 0.05]) A(tube([v3(x * 0, 0, -0.07), v3(0, 0.022, -0.05), v3(0, 0.022, 0.05), v3(0, 0, 0.07)], 0.005, { sides: 5 }), 'plastic', x, 0.17, 0); } }
    },
    tankbag() { const c = P(1052, 746), M = (x, y, z) => at(c, 0.12).multiply(at(v3(x, y, z))); k.add(R(0.23, 0.1, 0.28, 0.04, 3), 'canvas', { m: M(0, -0.008, 0) }); k.add(R(0.215, 0.055, 0.25, 0.026, 3), 'canvas', { m: M(0, 0.055, 0) }); k.add(R(0.233, 0.006, 0.283, 0.0028, 1), 'seam', { m: M(0, 0.036, 0) }); k.add(bbox(0.165, 0.004, 0.19, 0.0015), 'white', { m: M(0, 0.083, 0) }); if (hi) { k.add(bbox(0.18, 0.003, 0.205, 0.001), 'plastic', { m: M(0, 0.082, 0) }); for (const [x, z, w, d, c2] of [[-0.03, 0.02, 0.05, 0.08, 'green'], [0.04, -0.03, 0.05, 0.09, 'strap'], [0.02, 0.06, 0.09, 0.012, 'amber'], [0, -0.01, 0.007, 0.17, 'red']]) k.add(bbox(w, 0.0015, d, 0.0004), c2, { m: M(x, 0.0855, z) }); for (const s of [-1, 1]) { k.add(bbox(0.006, 0.11, 0.028, 0.002), 'strap', { m: M(s * 0.116, 0.005, 0.06) }); k.add(bbox(0.006, 0.11, 0.028, 0.002), 'strap', { m: M(s * 0.116, 0.005, -0.07) }); k.add(R(0.02, 0.06, 0.15, 0.009, 2), 'canvas', { m: M(s * 0.115, -0.015, 0) }); } } glass.add(bbox(0.17, 0.002, 0.195, 0.0008), 'screen', { m: M(0, 0.088, 0) }); },
    crashbars_plus() { for (const s of [-1, 1]) { const w = (a, b, x) => P(a, b, s * x); pipe([w(1140, 1040, 0.25), w(1200, 1000, 0.29), w(1270, 905, 0.295), w(1330, 880, 0.2)], 0.014, ['blackMetal', '#d4623a'], { seg: H(28, 10), sides: 7 }); k.add(rod(w(1168, 1010, 0.275), w(1212, 980, 0.3), 0.023, 0.023, H(12, 6), 0.005), 'rubber'); if (hi) for (const [x, y, q] of [[1145, 1036, 0.252], [1324, 882, 0.21]]) k.add(cyl(0.0185, 0.028, 10), 'boltDark', { m: along(w(x, y, q), w(x + 12, y - 8, q + (x < 1200 ? 0.008 : -0.02))) }); } },
    foglights() { for (const s of [-1, 1]) { const c = P(1338, 962, s * 0.2), M = at(c, Math.PI / 2); k.add(lathe([[0, -0.034], [0.022, -0.032], [0.036, -0.018], [0.042, 0.004], [0.046, 0.012], [0.046, 0.024], [0.041, 0.027]], H(20, 10)), 'plastic', { m: M }); k.add(lathe([[0.041, 0.02], [0.03, 0.024], [0, 0.027]], H(18, 9)), 'fog', { m: M }); if (hi) { for (let i = 0; i < 4; i++) k.add(lathe([[0.036 - i * 0.004, -0.02 - i * 0.004], [0.04 - i * 0.004, -0.019 - i * 0.004], [0.04 - i * 0.004, -0.017 - i * 0.004], [0.036 - i * 0.004, -0.016 - i * 0.004]], 16), 'plastic', { m: M }); k.add(bbox(0.012, 0.03, 0.02, 0.003), 'boltDark', { m: at(c.clone().add(v3(0, 0.05, -0.005))) }); for (const z of [-0.013, 0.013]) k.add(bbox(0.086, 0.003, 0.003, 0.001), 'plastic', { m: at(c.clone().add(v3(0, z, 0.03))) }); } } },
    knobblies() { k.bone(B.wheelR); const o = s => [s * 0.42, s * 0.95, 0.5, 0.52, 0]; treadBlocks(k, false, H(20, 13), [[-0.32, 0.32, 0, 0.5, 0], o(-1), o(1)], at(WHEEL.rear), 'tread', 0.022); k.bone(B.wheelF); treadBlocks(k, true, H(22, 14), [[-0.32, 0.32, 0, 0.5, 0], o(-1), o(1)], at(WHEEL.front), 'tread', 0.019); },
    handguards() { k.bone(B.steer); for (const s of [-1, 1]) { pipe([P(1205, 716, s * 0.27), P(1264, 712, s * 0.3), P(1262, 704, s * 0.42), P(1178, 704, s * 0.485)], 0.01, ['blackMetal', '#d4623a'], { seg: H(24, 9), sides: H(8, 5) }); if (hi) { k.add(cyl(0.014, 0.014, 6, 0.012, 0.002), 'bolt', { m: sideways(P(1178, 704, s * 0.49), s) }); k.add(cyl(0.015, 0.02, 10), 'boltDark', { m: sideways(P(1205, 716, s * 0.272), s) }); } } },
    flag() { k.add(rod(P(560, 770, 0.12), P(520, 480, 0.12), 0.0055, 0.003, H(8, 4)), 'white'); if (hi) k.add(ball(0.009, 10, 8), 'gold', { m: at(P(519.5, 478, 0.12)) }); const o = GEAR.flagAt, f = q => clamp((o.z - q.z) / 0.34, 0, 1) * 0.9; k.bone(B.flag); for (const s of [-1, 1]) for (const [a, b, c] of [[0, 1, '#d4623a'], [0.36, 0.62, '#f3ead2']]) k.add(sheet(H(12, 6), 4, (u, v) => { const l = 0.34 * u, y = mix(a, b, v) - 0.5; return { p: v3(o.x + s * (a ? 0.0022 : 0.001), o.y + y * 0.2 * (1 - u * 0.55), o.z - l) }; }, { out: v3(s, 0, 0) }), ['canvas', c], { flex: f }); },
    sidebag() { const c = P(590, 925, 0.3), A = (g, m, x, y, z, rx = 0, rz = 0) => k.add(g, m, { m: at(v3(c.x + x, c.y + y, c.z + z), rx, 0, rz) }); A(R(0.125, 0.24, 0.3, 0.045, 3), 'leather', 0, 0, 0); A(R(0.14, 0.11, 0.31, 0.04, 3), ['leather', '#8e6b45'], 0.004, 0.072, 0); for (const z of [-0.075, 0.075]) { A(bbox(0.007, 0.17, 0.024, 0.002), ['leather', '#4d3823'], 0.073, 0.02, z); if (hi) { A(new THREE.TorusGeometry(0.016, 0.0028, 5, 14), 'gold', 0.079, -0.015, z, 0, 0); A(bbox(0.004, 0.004, 0.02, 0.001), 'gold', 0.08, -0.015, z); } } if (hi) { A(R(0.02, 0.09, 0.16, 0.009, 2), ['leather', '#6b4d30'], 0.062, -0.065, 0); A(tube([v3(0, 0, -0.05), v3(0, 0.03, -0.03), v3(0, 0.03, 0.03), v3(0, 0, 0.05)], 0.006, { sides: 5 }), ['leather', '#4d3823'], 0, 0.125, 0); } },
    basketdog() {
      const c = P(590, 738), w = (x, y, z) => v3(c.x + x, c.y + y, c.z + z), n = H(40, 18), rows = H(9, 4), wall = (t, a) => { const C = Math.cos(a), S = Math.sin(a), r = Math.pow(Math.pow(Math.abs(C), 5) + Math.pow(Math.abs(S), 5), -0.2), q = mix(0.88, 1.03, t); return w(C * r * 0.17 * q, -0.1 + 0.2 * t, S * r * 0.16 * q); };
      k.add(sheet(rows, n, (u, v) => ({ p: wall(u, v * 6.28318) }), { out: p => v3(p.x - c.x, 0, p.z - c.z), lips: 'u1', t: 0.012 }), 'wickerDark'); if (hi) for (let j = 0; j < rows; j++) k.add(tube(Array.from({ length: n }, (_, i) => { const p = wall((j + 0.5) / rows, i / n * 6.28318), o = (i + j) % 2 ? 0.0045 : -0.0025; return p.add(v3(p.x - c.x, 0, p.z - c.z).normalize().multiplyScalar(o)); }), 0.0095, { closed: true, seg: n * 2, sides: 4 }), 'wicker'); k.add(tube(Array.from({ length: 24 }, (_, i) => wall(1.02, i / 24 * 6.28318)), 0.013, { closed: true, seg: H(44, 20), sides: H(7, 4) }), 'wicker');
      k.add(R(0.29, 0.04, 0.27, 0.018, 1), ['canvas', '#7d9aa6'], { m: at(w(0, 0.055, 0)) }); k.add(R(0.155, 0.17, 0.17, 0.07, 3), 'fur', { m: at(P(594, 676)) }); k.add(R(0.12, 0.11, 0.05, 0.024, 2), ['fur', '#f4ede0'], { m: at(P(594, 672).add(v3(0, 0, 0.07))) }); for (const s of [-1, 1]) k.add(R(0.04, 0.03, 0.07, 0.014, 2), ['fur', '#f4ede0'], { m: at(w(s * 0.055, 0.112, 0.14)) });
      k.bone(B.dog); const o = GEAR.dogAt, D = (g, m, x, y, z, rx = 0, rz = 0, sc = 1) => k.add(g, m, { m: at(v3(o.x + x, o.y + y, o.z + z), rx, 0, rz, sc) }); D(ball(1, H(18, 9), H(14, 7)), 'fur', 0, 0.055, 0.015, 0, 0, [0.077, 0.071, 0.082]); D(ball(1, H(14, 8), H(10, 6)), ['fur', '#f4ede0'], 0, 0.032, 0.09, 0, 0, [0.039, 0.033, 0.062]); D(ball(0.0155, 10, 8), 'gloss', 0, 0.05, 0.15, 0, 0, [1.1, 0.85, 0.8]); D(ball(1, 10, 7), ['fur', '#a8753f'], 0.035, 0.085, 0.06, 0.5, 0, [0.03, 0.026, 0.02]);
      for (const s of [-1, 1]) { D(ball(0.0115, 10, 8), 'gloss', s * 0.034, 0.072, 0.082); if (hi) D(ball(0.003, 6, 4), 'white', s * 0.031, 0.077, 0.092); D(ball(1, H(12, 7), H(9, 5)), ['fur', '#8a5b36'], s * 0.08, 0.055, 0.0, 0.1, s * 0.3, [0.02, 0.058, 0.036]); } D(lathe([[0.06, -0.012], [0.068, -0.01], [0.068, 0.01], [0.06, 0.012]], H(20, 10)), 'red', 0, -0.008, 0); if (hi) { D(cyl(0.012, 0.003, 12), 'gold', 0, -0.03, 0.07, Math.PI / 2); D(ball(1, 8, 6), ['red', '#d9807c'], 0, 0.004, 0.115, 0.5, 0, [0.014, 0.006, 0.026]); }
    },
    windscreen() { const f = (u, v) => { const a = (v * 2 - 1) * 1.05, r = mix(0.2, 0.17, u); return { p: v3(Math.sin(a) * r, Y(610) + u * 0.17 - 0.02 * u * a * a, Z(1280) - u * 0.085 + (Math.cos(a) - 1) * r) }; }; glass.add(sheet(H(6, 3), H(16, 8), f, { out: v3(0, 0.3, 1) }), 'smoke'); k.add(tube(Array.from({ length: 17 }, (_, i) => f(1, i / 16).p), 0.0035, { seg: H(30, 12), sides: 4 }), 'gloss'); for (const s of [-1, 1]) k.add(rod(f(0.05, 0.5 + s * 0.28).p, f(0.05, 0.5 + s * 0.28).p.add(v3(0, -0.045, 0.05)), 0.006, 0.006, 6), 'blackMetal'); },
    jerrycan() { const c = P(640, 915, 0.31), A = (g, m, x, y, z, rx = 0) => k.add(g, m, { m: at(v3(c.x + x, c.y + y, c.z + z), rx) }), r = ['paint', '#a8322a'], d = ['paint', '#8a2720']; A(R(0.12, 0.25, 0.2, 0.028, 3), r, 0, -0.01, 0); for (const s of hi ? [-1, 1] : [1]) for (const q of [0.68, -0.68]) A(R(0.01, 0.21, 0.02, 0.005, 1), d, s * 0.06, -0.01, 0, q); if (hi) A(R(0.128, 0.008, 0.206, 0.003, 1), d, 0, -0.01, 0); for (const z of [-0.035, 0, 0.035]) A(tube([v3(-0.04, 0, 0), v3(-0.035, 0.026, 0), v3(0.035, 0.026, 0), v3(0.04, 0, 0)], 0.0065, { sides: H(6, 4) }), r, z * 0.9, 0.112, -0.03 * 0 - 0.02, 0); A(cyl(0.021, 0.035, H(16, 8), 0.019, 0.003), 'gold', 0, 0.128, 0.07, 0.4); for (const y of [-0.07, 0.05]) A(R(0.126, 0.02, 0.207, 0.003, 1), 'plastic', 0, y, 0); },
    surfboard() { const M = at(P(720, 890, 0.4), -0.1), n = H(40, 18), m = H(16, 8), S = (sc, z0, z1, mat, o) => k.add(sheet(n, m, (u, v) => { const z = mix(z0, z1, 0.5 - 0.5 * Math.cos(u * Math.PI)), a = v * 6.28318, w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z), 2.4)), 0.6), th = Math.pow(Math.max(0, 1 - z * z), 0.45); return { p: v3(Math.cos(a) * 0.036 * th * sc + 0.05 * z * z * z * z, Math.sin(a) * 0.23 * w * sc, z * 0.95) }; }, { out: p => v3(p.x, p.y, 0) }), mat, { m: M, ...o }); S(1, -1, 1, 'foam'); S(1.012, 0.42, 0.52, ['foam', '#3e8f8b']); S(1.012, 0.55, 0.6, ['foam', '#d4623a']); S(1.012, -0.7, -0.6, ['foam', '#3e8f8b']); k.add(sheet(H(14, 6), 1, (u, v) => { const z = mix(-0.97, 0.97, u) * 0.95; return { p: v3(0.0375 * Math.pow(1 - z * z / 0.9025, 0.45) + 0.05 * Math.pow(z / 0.95, 4), (v - 0.5) * 0.008, z) }; }, { out: v3(1, 0, 0) }), ['leather', '#7a5a36'], { m: M }); if (hi) for (const y of [-0.05, 0, 0.05]) k.add(plate([[-0.86, y - 0.003], [-0.8, y - 0.002], [-0.8, y + 0.002], [-0.87, y + 0.003]], -0.06, 0.075, 0.001), 'plastic', { m: M }); for (const z of [-0.3, 0.2]) k.add(tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.28318; return v3(Math.cos(a) * 0.042, Math.sin(a) * 0.236 * Math.pow(1 - Math.pow(Math.abs(z / 0.95), 2.4), 0.6), z); }), 0.007, { closed: true, seg: H(32, 16), sides: 4 }), 'strap', { m: M }); },
    lantern() { const c = P(478, 962, -0.23), A = (g, m, y) => k.add(g, m, { m: at(v3(c.x, c.y + y, c.z)) }); A(lathe([[0.04, -0.05], [0.043, -0.046], [0.043, -0.034], [0.034, -0.028]], H(18, 9)), ['paint', '#2b4f3d'], 0); A(lathe([[0.03, -0.03], [0.036, -0.012], [0.036, 0.014], [0.029, 0.032]], H(18, 9)), 'glow', 0); A(lathe([[0.034, 0.03], [0.042, 0.034], [0.03, 0.046], [0.014, 0.052], [0.014, 0.06], [0, 0.062]], H(18, 9)), ['paint', '#2b4f3d'], 0); if (hi) { for (const [z, x] of ring(0.038, 4)) k.add(rod(v3(c.x + x, c.y - 0.034, c.z + z), v3(c.x + x, c.y + 0.034, c.z + z), 0.0016, 0.0016, 4), 'gold'); A(tube([v3(-0.036, 0.03, 0), v3(-0.036, 0.075, 0), v3(0, 0.098, 0), v3(0.036, 0.075, 0), v3(0.036, 0.03, 0)], 0.002, { sides: 4 }), 'steel', 0); } },
    teddy() { const o = P(1300, 711), b = ['fur', '#a87443'], q = ['fur', '#d9b283'], A = (r, m, x, y, z, sc = 1) => k.add(ball(r, H(14, 8), H(11, 6)), m, { m: at(v3(o.x + 0.09 + x, o.y + y, o.z - 0.012 + z), 0, 0, 0, sc) }); A(0.045, b, 0, 0.02, 0.02, [0.95, 1.1, 0.85]); A(0.03, q, 0, 0.018, 0.034, [0.95, 1.1, 0.9]); A(0.037, b, 0, 0.088, 0.02, [1.08, 0.95, 0.95]); A(0.0165, q, 0, 0.08, 0.05, [1.15, 0.85, 0.9]); A(0.0055, 'gloss', 0, 0.086, 0.066, [1.3, 0.9, 0.8]); for (const s of [-1, 1]) { A(0.0145, b, s * 0.031, 0.118, 0.018, [1, 1, 0.55]); A(0.0095, q, s * 0.031, 0.118, 0.0245, [1, 1, 0.4]); A(0.0165, b, s * 0.047, 0.036, 0.034, [0.9, 1.5, 0.95]); A(0.0205, b, s * 0.031, -0.018, 0.045, [0.95, 0.9, 1.5]); A(0.013, q, s * 0.031, -0.018, 0.071, [1, 1, 0.4]); A(0.0048, 'gloss', s * 0.0145, 0.097, 0.051); } if (hi) { k.add(R(0.03, 0.017, 0.012, 0.006, 1), 'red', { m: at(v3(o.x + 0.09 - 0.017, o.y + 0.056, o.z + 0.046), 0, 0, 0.25) }); k.add(R(0.03, 0.017, 0.012, 0.006, 1), 'red', { m: at(v3(o.x + 0.09 + 0.017, o.y + 0.056, o.z + 0.046), 0, 0, -0.25) }); } },
  };
  for (const id of ids) { k.bone(B.body); G[id]?.(); } return { solid: k, glass };
}
