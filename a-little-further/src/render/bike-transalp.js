// The owner's 2006 Honda XL650V Transalp, traced from their photo (docs/ref/README.md). Luggage off.
// This is one KIND for bike-model.js: see `TRANSALP` at the end of this file, and the head of bike-model.js for what a kind must give.
//
// How it was measured. The rims and brake discs in the photo are ellipses; their real sizes are known (21 and 17 inch rims, 256 and 240 mm discs, 1.505 m
// between the axles). From those the place, direction and lens of the camera were worked out: every rim and disc edge falls within half a millimetre to a
// millimetre and a half of the photo. So every shape below is written in photo pixels ("flat": the photo as 2000 x 1500, 525 px = 1 m), traced as seen, and
// un() then follows the ray of that pixel back to the plane it lies in: x metres to the side. That takes out the perspective, the camera's angle and the
// lean on the side stand. Kit.warp does it for every point; W() gives single points. Wheels and chain are made in real measures.
// Origin: on the ground midway between the wheels, +z forward, right side of the bike = -x.
import * as THREE from 'three';
import { Kit, Dirt, v3, at, along, sideways, lathe, rod, tube, box, ball, cyl, bbox, rbox, plate, ring, sweep, fineness, sheet, spl, mix, clamp, sm, line, curve, BONE, tyreForm, treadBlocks } from './bike-parts.js';
import { inkPicture, picUv, sideUv, VENT, LEAF } from './decals.js';
import { BIKE } from '../core/bikes.js';

const K = 525, Z = px => (px - 1026) / K, Y = py => (1343 - py) / K;
const P = (px, py, x = 0) => v3(x, Y(py), Z(px));
const PL = pts => pts.map(p => [Z(p[0]), Y(p[1])]);
// the photo's camera, in the bike's own space: where it stands, its three directions (right, down, ahead), its focal length in pixels
const EYE = [-2.73484, 0.48563, -0.33854], RIGHT = [-0.094604, 0.018996, 0.995334], DOWN = [0.227159, -0.973029, 0.040161], AHEAD = [0.969252, 0.229899, 0.087737], LENS = 1376.37;
const un = (x, y, z, out) => { const a = (1026 + K * z - 1000) / LENS, b = (1343 - K * y - 750) / LENS, t = (-(Math.sqrt(x * x + 1.44e-4) - 0.012) - EYE[0]) / (RIGHT[0] * a + DOWN[0] * b + AHEAD[0]); out[0] = EYE[1] + t * (RIGHT[1] * a + DOWN[1] * b + AHEAD[1]); out[1] = EYE[2] + t * (RIGHT[2] * a + DOWN[2] * b + AHEAD[2]); return out; };
const W = (px, py, x = 0, ref = x) => { const q = un(ref, Y(py), Z(px), [0, 0]); return v3(x, q[0], q[1]); };
const WHEEL = { front: v3(0, 0.3475, 0.7525), rear: v3(0, 0.324, -0.7525), rF: 0.3475, rR: 0.324 };
const HEAD = W(1262, 855, 0, 0.098), AXIS = W(1262, 855, 0, 0.098).sub(W(1386, 1092, 0, 0.098)).normalize(), PIVOT = W(954, 1121, 0, 0.16);
// The shock hangs between the frame and a rocker on the swingarm; a rod from the frame turns the rocker when the wheel comes up.
const about = (y, z) => v3(0, PIVOT.y + y, PIVOT.z + z), SHOCK = { top: about(0.3, -0.075), foot: about(-0.03, -0.125) }, LINK = { hinge: about(-0.05, -0.185), arm: about(-0.115, -0.13), tie: about(-0.1, 0.005) };
const flatAxis = P(1262, 855).sub(P(1386, 1092)).normalize();
const CHAIN = W(996, 1122, 0, 0.083), PITCH = 0.032, SPROCKET = [0.098, 0.036];                  // two chain links; radius of the sprockets

// ---- painted panels, traced ----------------------------------------------------------------------------------------------------
// Tank: columns [top x, top y, bottom x, bottom y] of the photo.
const TANK = [[950, 858, 951, 866], [954, 843, 962, 878], [964, 818, 980, 892], [985, 796, 1002, 904], [1012, 780, 1024, 915], [1040, 769, 1036, 927], [1066, 764, 1048, 938], [1086, 762, 1075, 932], [1106, 762, 1100, 928], [1126, 766, 1124, 929], [1146, 775, 1146, 944], [1162, 794, 1168, 950]];
const tankW = (px, v) => curve([[949, 0.02], [956, 0.075], [972, 0.108], [1000, 0.135], [1060, 0.168], [1120, 0.192], [1170, 0.19]], px) * curve([[0, 0.88], [0.3, 1], [0.6, 0.93], [0.8, 0.72], [0.92, 0.46], [1, 0]], v);
// One-piece fairing: for every height, where it starts (towards the tank) and how far forward the nose reaches.
const REAR = [[712, 1303], [722, 1309], [735, 1315], [752, 1320], [770, 1321], [779, 1316], [785, 1296], [790, 1250], [794, 1190], [796, 1150], [806, 1132], [824, 1121], [850, 1116], [870, 1121], [900, 1126], [929, 1129], [938, 1142], [950, 1150], [961, 1155], [980, 1152], [996, 1146], [1030, 1131], [1041, 1136], [1050, 1156]];
const NOSE = [[712, 1307], [722, 1327], [735, 1342], [748, 1353], [760, 1362], [772, 1370], [790, 1380], [806, 1388], [828, 1393], [844, 1392], [853, 1388], [860, 1381], [868, 1371], [885, 1366], [898, 1364], [914, 1355], [925, 1349], [950, 1331], [989, 1277], [1037, 1219], [1050, 1168]];
const WIDE = [[712, 0.15], [722, 0.165], [765, 0.2], [800, 0.226], [860, 0.252], [920, 0.249], [985, 0.218], [1050, 0.165]];
const open = py => sm(868, 900, py) * 0.6;                                    // below the nose the two sides stay apart, with the fork between them
const blunt = py => sm(745, 775, py) * sm(905, 868, py);                      // the nose is flatter where the headlamp sits
function fairW(px, py) {
  const front = line(NOSE, py), D = 205, t = clamp((px - (front - D)) / D, 0, 1), o = open(py);
  const b = blunt(py), round = o + (1 - o) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6 + 2 * b)), 1 / (2 + 1.2 * b)), d = Math.hypot((px - 1200) / 46, (py - 930) / 70);
  return curve(WIDE, py) * round * (1 - 0.1 * (1 - sm(1118, 1165, px))) - 0.02 * Math.max(0, 1 - d * d);
}
const noseX = (x, py) => { const f = Math.pow(Math.min(1, Math.abs(x) / curve(WIDE, py)), 2 + 1.2 * blunt(py)); return line(NOSE, py) - 205 + 205 * Math.pow(1 - f, 1 / (2.6 + 2 * blunt(py))); };
// headlamp opening: half width at height py
const LAMP = [776, 868], lampW = py => { const v = (py - 822) / 46; return Math.abs(v) >= 1 ? 0 : 0.147 * Math.pow(1 - Math.pow(Math.abs(v), 3.2), 0.45); };
const SP = [[670, 883, 671, 887], [686, 873, 692, 903], [704, 868, 700, 922], [718, 873, 720, 939], [745, 881, 750, 967], [772, 888, 768, 983], [799, 895, 787, 998], [826, 906, 817, 1014], [855, 916, 850, 1024], [885, 926, 885, 1033], [913, 935, 913, 1041], [938, 945, 931, 1047], [955, 953, 941, 1036], [966, 958, 940, 1010]];
const panelW = (px, v) => curve([[670, 0.115], [760, 0.15], [860, 0.158], [930, 0.147], [966, 0.13]], px) * (0.93 + 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.1)));
const SEAT = [[592, 838, 592, 850], [606, 814, 612, 850], [650, 807, 650, 852], [700, 812, 690, 858], [742, 822, 730, 870], [775, 838, 770, 884], [806, 856, 806, 896], [845, 869, 850, 910], [885, 873, 893, 926], [915, 869, 930, 940], [936, 858, 965, 955], [952, 848, 1000, 957], [975, 864, 1024, 945], [1006, 888, 1036, 932], [1030, 912, 1038, 929]];
const seatW = (px, v) => curve([[592, 0.075], [640, 0.115], [740, 0.128], [850, 0.15], [930, 0.14], [1000, 0.128], [1036, 0.15]], px) * curve([[0, 0.97], [0.12, 1], [0.45, 1], [0.75, 0.88], [0.92, 0.55], [1, 0]], v);
// the point of a traced panel at u along, v up
const span = (L, w) => (u, v, s, o = 0) => { const c = spl(L, u), px = mix(c[2], c[0], v), py = mix(c[3], c[1], v); return { px, py, p: v3(s * (w(px, v) + o), Y(py), Z(px)) }; };
const tankP = span(TANK, tankW), panel = span(SP, panelW), panelP = (u, v, s, o) => { const q = panel(u, v, s, o), d = 8 * sm(0.93, 1, u) * Math.sin(Math.PI * v); q.px += d; q.p.z += d / K; return q; }, seatP = span(SEAT, seatW);

// ---- wheels ---------------------------------------------------------------------------------------------------------------------------
const TYRE = [tyreForm(WHEEL.rR, 0.23, 0.062), tyreForm(WHEEL.rF, 0.2795, 0.046)], tyreShape = front => TYRE[front ? 1 : 0];
function wheel(k, front) {
  const hi = k.hi, C = front ? WHEEL.front : WHEEL.rear, { r, lip, w, } = tyreShape(front), M = at(C), X = sideways(C, 1), seg = hi ? 46 : 18; k.bone(front ? BONE.wheelF : BONE.wheelR);
  const T = tyreShape(front), prof = []; for (let i = 0, n = hi ? 11 : 6; i <= n; i++) { const a = mix(2.45, -2.45, i / n), p = T.at(0, a); prof.push([p.y, p.x]); } if (hi) { for (const [i, d] of [[2, 0.0015], [9, 0.0015]]) prof[i][0] += d; } { const b = front ? 0.027 : 0.041; prof.unshift([lip - 0.014, prof[0][1] < 0 ? -b : b]); prof.push([lip - 0.014, prof[0][1] < 0 ? b : -b]); } prof.reverse();
  k.add(lathe(prof, seg, 60), 'tyre', { m: X });
  const c1 = [-0.26, 0.26, 0, 0.86, 0], o = s => [[s * 0.33, s * 0.68, 0.45, 0.8, s * 0.35], [s * 0.76, s * 1.2, 0.1, 0.66, s * 0.3]]; treadBlocks(k, T, hi ? (k.full ? (front ? 32 : 28) : 24) : 13, hi ? [c1, ...o(-1), ...o(1)] : [[-0.6, 0.6, 0, 0.7, 0.2], [-1.15, -0.7, 0.5, 0.6, 0], [0.7, 1.15, 0.5, 0.6, 0]], M, 'tread');
  // rim: two lips, a deep middle, a flat inside
  const b = front ? 0.027 : 0.041, l = lip; k.add(lathe(hi ? [[l + 0.004, b - 0.001], [l + 0.001, b + 0.004], [l - 0.022, b], [l - 0.03, b - 0.006], [l - 0.036, b * 0.35], [l - 0.036, -b * 0.35], [l - 0.03, -b + 0.006], [l - 0.022, -b], [l + 0.001, -b - 0.004], [l + 0.004, -b + 0.001]] : [[l + 0.002, b + 0.003], [l - 0.034, b * 0.7], [l - 0.034, -b * 0.7], [l + 0.002, -b - 0.003]], seg, 30), 'rim', { m: X });
  // hub, spokes crossed in pairs, bright nipples
  const hw = front ? 0.05 : 0.066, hr = front ? 0.04 : 0.055; k.add(lathe(hi ? [[0.014, -hw - 0.012], [0.024, -hw - 0.008], [hr, -hw], [hr, -hw + 0.007], [0.026, -hw + 0.018], [0.026, hw - 0.018], [hr, hw - 0.007], [hr, hw], [0.024, hw + 0.008], [0.014, hw + 0.012]] : [[0.014, -hw - 0.01], [hr, -hw], [0.026, 0], [hr, hw], [0.014, hw + 0.01]], hi ? 20 : 8), 'castDark', { m: X });
  const n = hi ? 36 : 14, R = l - 0.035; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, d = i % 4 < 2 ? 1 : -1, a = (Math.floor(i / 2) * 2 + 0.5) / n * 6.28318 - d * 0.62, e = (i + 0.5) / n * 6.28318, A = v3(s * (hw - 0.004), Math.cos(a) * (hr - 0.004), Math.sin(a) * (hr - 0.004)), B = v3(s * 0.008, Math.cos(e) * R, Math.sin(e) * R); const g = new THREE.CylinderGeometry(0.0021, 0.0021, A.distanceTo(B), 3, 1, true); g.translate(0, A.distanceTo(B) / 2, 0); k.add(g, 'spoke', { m: M.clone().multiply(along(A, B)) }); if (k.full) k.add(rod(B.clone().lerp(A, 0.075), B, 0.0032, 0.0042, 4), 'steel', { m: M }); }
  if (hi) k.add(cyl(0.004, 0.036, 6), 'rubber', { m: M.clone().multiply(at(v3(0, R - 0.014, 0))) });                                       // valve
  // drilled discs (three holes in a slanting row, all the way round) on their carriers
  const disc = (x, s) => {
    const ro = front ? 0.128 : 0.12, ri = front ? 0.101 : 0.084, rh = front ? 0.072 : 0.05, holes = [], N = 11, on = (r, a) => [Math.cos(a) * r, Math.sin(a) * r]; if (k.full) for (let i = 0; i < N; i++) for (const q of [0, 1, 2]) holes.push(ring(0.0031, 4, ...on(mix(ri + 0.0055, ro - 0.0055, q / 2), (i + q * 0.3) / N * 6.28318)));
    k.add(plate(ring(ro, hi ? 36 : 18), x, 0.0045, 0, [ring(ri, hi ? 24 : 12), ...holes]), 'disc', { m: M });
    const cut = []; if (hi && front) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28318; cut.push([[0.094, -0.13], [0.096, 0], [0.094, 0.13], [0.081, 0.13], [0.0795, 0], [0.081, -0.13]].map(([rr, d]) => on(rr, a + d + (i % 2 ? 0.08 : 0)))); }
    k.add(plate(ring(ri + 0.004, hi ? 24 : 12), x - s * 0.002, 0.005, 0, hi ? [ring(rh, 16), ...cut] : []), front ? 'bronze' : ['plasticGrey', '#7b828d'], { m: M });
    if (hi) { const n = front ? 5 : 4; k.add(lathe([[rh + 0.006, 0], [rh + 0.004, 0.003], [0.03, 0.006], [0.02, 0.014], [0, 0.014]], 18), 'castDark', { m: M.clone().multiply(sideways(v3(x - s * 0.013, 0, 0), s)) }); for (let i = 0; i < n; i++) { const p = on(front ? 0.0875 : 0.066, (i + 0.5) / n * 6.28318); k.add(cyl(front ? 0.0072 : 0.0082, 0.009, 8, 0.0065, 0.0015), 'boltDark', { m: M.clone().multiply(sideways(v3(x + s * 0.001, p[1], p[0]), s)) }); if (k.full) k.add(cyl(0.0035, 0.0094, 6), 'inner', { m: M.clone().multiply(sideways(v3(x + s * 0.0012, p[1], p[0]), s)) }); } }
  };
  if (front) { disc(-0.073, -1); disc(0.073, 1); } else {
    disc(-0.078, -1); const T2 = [], N = 42; for (let i = 0; i < N * (hi ? 2 : 1); i++) { const q = hi ? (i % 2 ? SPROCKET[0] - 0.004 : SPROCKET[0] + 0.004) : SPROCKET[0], a = i / (N * (hi ? 2 : 1)) * 6.28318; T2.push([Math.cos(a) * q, Math.sin(a) * q]); }
    k.add(plate(T2, 0.083, 0.006, 0, hi ? ring(0.066, 6).map(([a, b2]) => ring(0.012, 8, a, b2)) : []), 'castDark', { m: M }); if (hi) for (const [a, b2] of ring(0.046, 6, 0, 0, 0.5)) k.add(cyl(0.007, 0.01, 6), 'bolt', { m: M.clone().multiply(at(v3(0.09, b2, a), 0, 0, Math.PI / 2)) });
  }
}

// ---- the whole bike -----------------------------------------------------------------------------------------------------------------------
// In pieces: between two parts it can stop for a moment (yield), so building a bike never holds up a picture. See shapeSteps in bike-model.js.
function* bikeShape(hi, full = hi) {
  const k = new Kit(hi), glass = new Kit(hi); k.full = full; k.warp = glass.warp = un; const H = (a, b) => (hi ? a : b), side = (px, py, x, s) => sideways(P(px, py, x * s), s);
  const screw = (px, py, x, s, r = 0.0062, mat = 'bolt') => { if (!hi) return; k.add(cyl(r, 0.005, 9, r * 0.82), mat, { m: side(px, py, x, s) }); if (full) k.add(cyl(r * 0.45, 0.0056, 6), 'inner', { m: side(px, py, x, s) }); };
  const hex = (px, py, x, s, r = 0.0085, mat = 'bolt', h = 0.008) => { if (hi) { k.add(cyl(r, h, 6, r * 0.93), mat, { m: side(px, py, x, s) }); } };
  const pipe = (pts, r, mat, o = {}) => k.add(tube(pts, r, { ...o, sides: hi ? o.sides || 6 : 3, seg: o.seg ? Math.max(pts.length - 1, Math.round(o.seg * H(0.52, 0.28))) : Math.ceil(pts.length * H(2.5, 1.5)) }), mat, o);

  // == paint ==
  k.bone(BONE.body);
  for (const s of [-1, 1]) {
    const L = s > 0, out = v3(s, 0.4, 0);
    k.add(sheet(H(24, 11), H(12, 5), (u, v) => { const q = tankP(u, v, s); return { p: q.p, uv: sideUv(L, Math.min(q.px, 1115), q.py) }; }, { out, lips: 'v0' }), 'paint', { pic: true, skin: true });
    // fairing, open where the headlamp sits
    const rows = []; for (let py = 712; py < 1050; py += H(py < 800 || py > 862 && py < 950 ? (k.full ? 6.5 : 9) : k.full ? 10 : 15, py < 790 ? 9 : 20)) rows.push(py); rows.push(1050); const N = k.full ? 19 : H(13, 8);
    const fp = (py, t, o = 0) => { const b = lampW(py), b0 = b > 0 ? noseX(b, py) : line(NOSE, py), a = line(REAR, py), px = b0 - (b0 - a) * Math.pow(t, mix(1.9, 1.35, clamp(b / 0.1, 0, 1))); return { px, p: v3(s * Math.max(0, (t < 1e-6 && b === 0 && open(py) < 0.02 ? 0 : fairW(px, py)) - o), Y(py), Z(px)) }; };
    k.add(sheet(rows.length - 1, N, (u, v) => { const py = rows[Math.round(u * (rows.length - 1))], q = fp(py, v); return { p: q.p, uv: sideUv(L, q.px, py) }; }, { exact: true, out: v3(s, 0, 0.5), lips: H('u0 u1 v1', 'u1 v1'), t: 0.008 }), 'paint', { pic: true, skin: true });
    if (hi) k.add(sheet(12, 5, (u, v) => ({ p: fp(mix(718, 1046, u), mix(0.03, 0.98, v), 0.009).p }), { out: v3(-s, 0, -0.5) }), 'inner', { skin: true });                      // its black inside
    // side panel
    k.add(sheet(H(24, 12), H(8, 4), (u, v) => { const q = panelP(u, v, s); return { p: q.p, uv: sideUv(L, q.px, q.py) }; }, { out: v3(s, 0, 0), lips: 'u0 u1 v0 v1', t: 0.012 }), 'paint', { pic: true });
    if (hi) {
      k.add(sheet(8, 3, (u, v) => ({ p: panelP(u, mix(0.04, 0.96, v), s, -0.012).p }), { out: v3(-s, 0, 0) }), 'inner'); k.add(sheet(8, 3, (u, v) => ({ p: panelP(mix(0.05, 0.95, u), mix(0.1, 0.9, v), s, -0.02).p }), { out: v3(s, 0, 0) }), 'inner');
      k.add(tube(VENT.map(([x, y]) => P(x, y, s * (fairW(x, y) - 0.0015))), 0.0032, { closed: true, seg: 32, sides: 4 }), 'paint');
      const pw = px => panelW(px, 0.5); k.add(tube(LEAF.map(([x, y]) => P(x, y, s * (pw(x, y) - 0.001))), 0.0022, { closed: true, seg: 24, sides: 4 }), 'plastic');
      // fan and radiator behind the vent
      for (const r of k.full ? [0.02, 0.036, 0.052, 0.068] : [0.03, 0.06]) k.add(new THREE.TorusGeometry(r, 0.0022, 3, 12), 'blackMetal', { m: at(P(1214, 922, s * 0.185), 0, Math.PI / 2, 0) }); for (let i = 0; i < 4; i++) k.add(box(0.002, 0.14, 0.004), 'blackMetal', { m: at(P(1214, 922, s * 0.184), i * 0.785) }); k.add(cyl(0.016, 0.01, 12), 'blackMetal', { m: side(1214, 922, 0.184, s) });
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

  yield; // == seat ==
  const cut = 0.31; for (const s of [-1, 1]) {
    for (const [a, b, mat] of [[0, cut, 'seatRear'], [cut, 1, 'seat']]) k.add(sheet(H(a ? 20 : 12, a ? 8 : 5), H(10, 4), (u, v) => ({ p: seatP(mix(a, b, u), v, s, a ? 0 : -0.001).p }), { out: v3(s, 0.6, 0), lips: a ? 'v0 u0' : 'v0 u1', t: 0.01 }), mat, { skin: true });
    if (hi) { const row = (v, a, b, o) => Array.from({ length: 15 }, (_, i) => { const q = seatP(mix(a, b, i / 14), v, s, o); return q.p; }); k.add(tube(row(0.5, 0.02, 0.98, 0.0005), 0.0026, { seg: 40, sides: 4 }), 'seam'); k.add(tube(row(0.04, 0.02, 0.98, 0), 0.004, { seg: 20, sides: 3 }), 'plastic');
      k.add(tube(Array.from({ length: 12 }, (_, j) => seatP(cut, j / 11, s, 0.0015).p), 0.0032, { seg: 24, sides: 5 }), 'seam'); }
    k.add(sheet(H(12, 6), H(3, 1), (u, v) => { const q = seatP(mix(0.1, 0.292, s < 0 ? u : 1 - u), mix(0.13, 0.42, v), s, 0.0022); return { p: q.p, uv: picUv('back', u, v) }; }, { out: v3(s, 0, 0) }), 'seatRear', { pic: true });
  }

  yield; // == tail ==
  k.add(sweep([P(700, 872), P(600, 866), P(520, 890), P(456, 942), P(416, 988)], t => mix(0.045, 0.006, sm(0, 0.8, t)), t => mix(0.1, 0.075, t), { seg: H(16, 8), n: H(14, 8), k: 4 }), 'plasticSoft');
  k.add(sheet(H(14, 7), H(8, 4), (u, v) => { const a = mix(-0.75, 0.3, u), r = 0.375; return { p: v3(mix(-0.075, 0.075, v), WHEEL.rear.y + Math.cos(a) * r - 0.01 * Math.pow(v * 2 - 1, 2), WHEEL.rear.z - Math.sin(a) * r * 0.95) }; }, { out: v3(0, 1, -0.6), lips: 'u0 u1 v0 v1', t: 0.012 }), 'plastic', { exact: true });           // inner mudguard over the tyre
  k.add(plate(PL([[445, 747], [470, 738], [604, 789], [604, 800], [470, 755], [446, 755]]), 0, 0.135, 0.004, [], H(2, 1)), 'plastic');
  for (const x of [-0.05, 0, 0.05]) if (hi) k.add(bbox(0.016, 0.004, 0.2, 0.0015), 'plasticSoft', { m: at(P(530, 762.5, x), 0.377) });
  for (const x of [-0.08, 0.08]) { k.add(rod(P(508, 766, x), P(540, 850, x), 0.0095, 0.0095, H(10, 6)), 'alu'); k.add(rod(P(590, 794, x), P(612, 845, x), 0.0095, 0.0095, H(10, 6)), 'alu'); if (hi) { k.add(cyl(0.011, 0.006, 6), 'bolt', { m: at(P(505, 755, x), 0.377) }); k.add(cyl(0.011, 0.006, 6), 'bolt', { m: at(P(588, 788, x), 0.377) }); } }
  // lamp: a red glass in a dark frame, clear strip below
  const lampS = (out, prof, w, nu, nv) => sheet(nu, nv, (u, v) => { const q = spl(prof, u), a = (v * 2 - 1) * 1.5708, S = Math.sin(a), C = Math.max(0, Math.cos(a)); return { p: v3(Math.sign(S) * Math.pow(Math.abs(S), 0.55) * w * mix(1, 0.88, u), Y(q[1]), Z(q[0] + out) + (1 - Math.pow(C, 0.5)) * 0.055) }; }, { exact: true, out: v3(0, -0.4, -1), lips: 'u0 u1', t: 0.03 });
  k.add(lampS(0, [[476, 809.5], [476, 814], [479, 828], [487, 840], [505, 849.5], [524, 853]], 0.083, H(9, 5), H(16, 8)), 'tail'); if (hi) for (const [q, m] of [[[[478, 808.5], [477, 812]], 'plastic'], [[[471.5, 822.5], [471.8, 824]], 'red'], [[[475, 834], [476, 835.5]], 'red']]) k.add(lampS(-0.5, q, 0.0832, 1, 16), m);
  k.add(plate(PL([[486, 806], [530, 806], [600, 838], [600, 856], [524, 853]]), 0, 0.14, 0.006), 'plasticSoft');
  // plate on its holder, small lamp above, reflector below
  k.ref = -0.1; { const M = at(P(480, 897)).multiply(new THREE.Matrix4().makeRotationX(0.62)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)); const at2 = (x, y, z) => M.clone().multiply(at(v3(x, y, z)));
    k.add(bbox(0.215, 0.165, 0.01, 0.003), 'plastic', { m: at2(0, 0, 0) }); const g = new THREE.PlaneGeometry(0.2, 0.13), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, ...picUv('plate', u.getX(i), u.getY(i))); k.add(bbox(0.2, 0.13, 0.004, 0.001), 'white', { m: at2(0, 0, 0.0062) }); k.add(g, 'white', { m: at2(0, 0, 0.0112), pic: true });
    if (hi) { for (const x of [-0.07, 0.07]) k.add(cyl(0.005, 0.004, 6), 'bolt', { m: at2(x, 0.052, 0.012).multiply(at(v3(0, 0, 0), Math.PI / 2)) }); k.add(rbox(0.06, 0.018, 0.018, 0.006, 1), 'plastic', { m: at2(0, 0.082, 0.011) }); k.add(bbox(0.07, 0.022, 0.008, 0.002), 'red', { m: at2(0, -0.095, 0.004) }); } k.add(rod(P(486, 896), P(520, 888), 0.02, 0.03, H(8, 5)), 'plastic'); } k.ref = null;
  for (const s of [-1, 1]) { k.add(rod(P(520, 868, s * 0.06), P(515, 868, s * 0.125), 0.0075, 0.009, H(8, 5)), 'rubber'); k.add(bbox(0.055, 0.034, 0.05, 0.009), 'plastic', { m: at(P(514, 868, s * 0.15)) }); k.add(rbox(0.05, 0.029, 0.026, 0.012, H(2, 1)), 'amber', { m: at(P(503, 868, s * 0.15)) }); }

  yield; // == silencers and heat shield (right side), like the photo ==
  for (const [ax, ay, bx, by, x, R] of [[570.5, 884, 660, 908, -0.158, 0.0285], [567, 918, 655.5, 947.5, -0.168, 0.0298]]) {
    const A = P(ax, ay, x), B = P(bx, by, x), Ln = A.distanceTo(B); k.add(lathe([[0.0115, 0.004], [0.0115, -0.004], [0.014, -0.005], [0.015, -0.002], [R - 0.007, 0], [R - 0.0025, 0.0035], [R - 0.001, 0.01], ...(hi ? [[R - 0.0005, 0.05], [R + 0.0008, 0.051], [R + 0.0008, 0.0555], [R, 0.0565]] : []), [R, Ln - 0.004], [R - 0.004, Ln]], H(24, 10), 30), 'can', { m: along(A, B) });
    k.add(lathe([[0, 0.003], [0.0118, 0.003]], H(12, 7)), 'inner', { m: along(A, B) }); k.add(rod(A.clone().lerp(B, 0.985), B.clone().lerp(A, -0.09), 0.024, 0.021, H(14, 7)), 'plastic');
  }
  k.add(sweep([P(662, 943, -0.15), P(690, 953, -0.153), P(725, 980, -0.153), P(765, 1014, -0.15), P(805, 1044, -0.146), P(848, 1080, -0.132)], t => curve([[0, 0.074], [0.2, 0.066], [0.45, 0.046], [0.75, 0.042], [1, 0.022]], t), t => mix(0.05, 0.034, t), { seg: H(18, 8), n: H(14, 8), k: 3.4, deg: 60 }), 'shield');
  if (hi) for (const [x, y] of [[678, 924], [678, 962], [698, 940], [705, 978], [733, 976], [742, 1006], [770, 1008], [782, 1040], [812, 1042], [826, 1066]]) k.add(new THREE.SphereGeometry(0.0062, 7, 3, 0, 6.3, 0, 1.57), 'shield', { m: side(x, y, 0.2015 - sm(740, 840, x) * 0.022, -1).multiply(at(v3(0, 0, 0), 0, 0, 0, [1, 0.5, 1])) });
  pipe([P(838, 1072, -0.125), P(862, 1105, -0.115), P(885, 1150, -0.09), P(930, 1185, -0.06)], 0.024, 'rust');

  yield; // == frame ==
  for (const s of [-1, 1]) {
    const w = (px, py, x) => P(px, py, s * x); pipe([w(690, 890, 0.09), w(850, 1000, 0.1), w(945, 1040, 0.1), w(940, 1150, 0.1)], 0.015, 'frame'); pipe([w(1240, 850, 0.04), w(1130, 900, 0.08), w(960, 960, 0.1)], 0.019, 'frame'); pipe([w(1240, 860, 0.04), w(1200, 1000, 0.07), w(1150, 1130, 0.1)], 0.018, 'frame');
    k.add(plate(PL([[905, 1040], [958, 1010], [980, 1000], [985, 1012], [966, 1030], [962, 1160], [930, 1168], [905, 1120]]), s * 0.105, 0.022, 0.003), 'frame'); hex(947, 999, 0.119, s, 0.0085); hex(979, 1005, 0.119, s, 0.0085); hex(935, 1076, 0.119, s, 0.0085);
  }
  k.add(lathe([[0.022, -0.075], [0.028, -0.07], [0.026, 0.06], [0.03, 0.066], [0.022, 0.07]], H(14, 8)), 'frame', { m: at(HEAD).multiply(at(v3(0, 0, 0), Math.atan2(AXIS.z, AXIS.y))), exact: true });
  // rear shock on its rocker, in real measures: they move (see SHOCK and LINK)
  { k.warp = null; const { top, foot } = SHOCK, M = along(top, foot), L = top.distanceTo(foot), D = along(foot, top), f = (r, a, b, n = H(16, 8)) => lathe([[r - 0.003, a], [r, a + 0.002], [r, b - 0.002], [r - 0.003, b]], n);
    k.bone(BONE.damper); k.add(f(0.021, 0, L * 0.55), 'cast', { m: M }); k.add(f(0.04, 0.012, 0.02), 'castDark', { m: M }); if (hi) { k.add(f(0.033, 0.02, 0.034), 'gold', { m: M }); k.add(cyl(0.012, 0.05, 12), 'boltDark', { m: sideways(top.clone().add(v3(-0.025, 0, 0)), 1) }); k.add(cyl(0.019, 0.085, 16, 0.017, 0.004), 'cast', { m: at(top.clone().add(v3(-0.05, -0.03, 0.045)), 0.2) }); }
    k.bone(BONE.shaft); k.add(rod(foot, top.clone().lerp(foot, 0.42), 0.007, 0.007, H(8, 5)), 'chrome'); k.add(f(0.039, 0.016, 0.024), 'castDark', { m: D }); k.add(f(0.015, 0, 0.02), 'cast', { m: D });
    k.bone(BONE.spring); if (hi) { const pts = [], n = 7; for (let i = 0; i <= n * 10; i++) { const t = i / (n * 10), a = t * 6.28318 * n; pts.push(v3(Math.cos(a) * 0.0335, mix(0.024, L - 0.028, t), Math.sin(a) * 0.0335).applyMatrix4(M)); } k.add(tube(pts, 0.0058, { seg: n * 9, sides: 4 }), 'white'); } else k.add(f(0.034, 0.024, L - 0.026, 7), 'white', { m: M });
    if (hi) { k.bone(BONE.link); for (const s of [-1, 1]) k.add(plate([LINK.hinge, LINK.arm, foot].map(p => [p.z, p.y]).map(([z, y], i, a) => { const cz = (a[0][0] + a[1][0] + a[2][0]) / 3, cy = (a[0][1] + a[1][1] + a[2][1]) / 3, d = Math.hypot(z - cz, y - cy); return [z + (z - cz) / d * 0.016, y + (y - cy) / d * 0.016]; }), s * 0.026, 0.007, 0.002), 'cast'); for (const p of [LINK.hinge, LINK.arm, foot]) k.add(cyl(0.0085, 0.066, 10), 'boltDark', { m: sideways(p.clone().add(v3(-0.033, 0, 0)), 1) });
      k.bone(BONE.tie); for (const s of [-1, 1]) k.add(rod(LINK.tie.clone().setX(s * 0.038), LINK.arm.clone().setX(s * 0.038), 0.0075, 0.0075, 7), 'steel'); }
    k.warp = un; }

  yield; // == swingarm, brake, chain ==
  k.bone(BONE.arm);
  for (const s of [-1, 1]) {
    k.add(plate(PL([[592, 1149], [720, 1132], [832, 1122], [880, 1122], [880, 1158], [832, 1158], [720, 1168], [594, 1184]]), s * 0.112, 0.03, 0.005, [], H(2, 1)), 'alu'); if (hi) { k.add(bbox(0.004, 0.034, 0.026, 0.001), 'boltDark', { m: at(P(626, 1166, s * 0.128), -0.12) }); k.add(cyl(0.0135, 0.018, 6, 0.0125, 0.002), 'boltDark', { m: side(626, 1166, 0.136, s) }); k.add(bbox(0.03, 0.064, 0.008, 0.002), 'steel', { m: at(P(589, 1167, s * 0.112), -0.02) }); k.add(rod(P(572, 1170, s * 0.112), P(592, 1168, s * 0.112), 0.004, 0.004, 6), 'bolt'); }
    if (hi) for (const [x, y] of [[668.2, 1158.9], [724.8, 1151.3]]) { k.add(cyl(0.039, 0.0014, 26), 'plastic', { m: side(x, y, 0.1276, s) }); k.add(box(0.0016, 0.051, 0.051), 'white', { m: at(P(x, y, s * 0.1278), 0.785 - 0.08) }); k.add(box(0.0018, 0.0075, 0.056), 'plastic', { m: at(P(x, y - 4.4, s * 0.1279), 0.08 * -1) }); k.add(box(0.0018, 0.0075, 0.056), 'plastic', { m: at(P(x, y + 4.4, s * 0.1279), -0.08) }); }
  }
  k.add(bbox(0.24, 0.06, 0.075, 0.012), 'alu', { m: at(P(800, 1140)) }); k.add(rod(P(631, 1168, -0.125), P(631, 1168, 0.125), 0.009, 0.009, H(10, 6)), 'steel');
  k.add(plate(PL([[650, 1088], [660, 1085], [674, 1081], [686, 1088], [697, 1095], [699, 1110], [703, 1118], [693, 1123], [680, 1119], [675, 1125], [664, 1126], [654, 1121], [652, 1103]]), -0.1, 0.046, 0.008, [], H(3, 1)), 'caliper');
  k.add(plate(PL([[646, 1119], [655, 1123], [704, 1121], [708, 1137], [660, 1150], [634, 1150], [641, 1136]]), -0.098, 0.014, 0.003, hi ? [PL([[648, 1140], [650, 1132], [655, 1131], [655, 1139]]), PL([[660, 1138], [660, 1131], [670, 1130], [668, 1137]])] : []), 'alu');
  if (hi) { k.add(cyl(0.0235, 0.012, 20, 0.021, 0.003), 'caliper', { m: side(666.5, 1112, 0.12, -1) }); k.add(cyl(0.0105, 0.012, 14, 0.009, 0.002), 'rust', { m: side(645, 1114, 0.112, -1) }); for (const [x, y, r] of [[695, 1118, 0.0085], [653, 1090, 0.007], [696, 1098, 0.0075]]) k.add(cyl(r, 0.01, 12, r * 0.85, 0.0015), 'boltDark', { m: side(x, y, 0.121, -1) }); k.add(plate(PL([[668, 1086], [676, 1084], [690, 1102], [688, 1110], [680, 1106]]), -0.125, 0.008, 0.002), 'caliper');
    k.add(plate(PL([[619, 1156], [639, 1155], [640, 1178], [634, 1182], [621, 1181]]), -0.1285, 0.004, 0.001), 'steel'); k.add(cyl(0.0125, 0.016, 12, 0.0115, 0.002), 'bronze', { m: side(627.4, 1164.3, 0.131, -1) }); k.add(cyl(0.0065, 0.018, 10), 'castDark', { m: side(627.4, 1164.3, 0.131, -1) }); }
  pipe([P(699, 1106, -0.115), P(712, 1114, -0.125), P(728, 1119, -0.128), P(765, 1120, -0.126), P(820, 1112, -0.12), P(880, 1095, -0.1)], 0.0042, 'hose', { sides: 5 }); if (hi) k.add(bbox(0.012, 0.018, 0.012, 0.002), 'steel', { m: at(P(754, 1121, -0.122)) });
  k.add(plate(PL([[538, 1091], [562, 1079], [594, 1070], [636, 1063], [679, 1061], [740, 1066], [850, 1090], [850, 1106], [740, 1091], [689, 1089], [636, 1087], [594, 1090], [553, 1096]]), 0.083, 0.045, 0.004), 'plastic');
  k.warp = null; { // chain: two runs of links that slide by one pair and jump back, and the turns round the sprockets
    const a = WHEEL.rear, b = CHAIN, up = (r, R) => [v3(0.083, a.y + R, a.z), v3(0.083, b.y + r, b.z)], run = (A, B, bone) => { const L = A.distanceTo(B), n = Math.floor(L / PITCH), M = along(A, B); k.bone(bone); for (let i = 0; i < n; i++) for (const h of [0, 1]) { const g = hi ? box(h ? 0.013 : 0.018, 0.0205, 0.0125) : box(0.016, 0.028, 0.012), y = (i + h * 0.5 + 0.25) * PITCH; if (hi || !h) k.add(g, 'chain', { m: M.clone().multiply(at(v3(0, y, 0))) }); } };
    if (hi) { run(...up(SPROCKET[1], SPROCKET[0]), BONE.chainA); const [A, B] = up(-SPROCKET[1], -SPROCKET[0]); run(A, B, BONE.chainB); k.bone(BONE.arm); } else for (const q of [1, -1]) k.add(rod(...up(q * SPROCKET[1], q * SPROCKET[0]), 0.008, 0.008, 4), 'chain');
    k.bone(BONE.wheelR); const n = 38; for (let i = 0; i < (hi ? n : 0); i++) { const q = i / n * 6.28318; k.add(box(0.017, 0.0125, 0.0165), 'chain', { m: at(v3(0.083, a.y + Math.cos(q) * SPROCKET[0], a.z + Math.sin(q) * SPROCKET[0]), q) }); } k.bone(BONE.arm);
  } k.warp = un;

  yield; // == footrest plates ==
  k.bone(BONE.body);
  for (const s of [-1, 1]) {
    const x = s < 0 ? 0.168 : 0.152; k.add(plate(PL([[733, 1056], [744, 1053], [784, 1060], [776, 1035], [786, 1033], [800, 1038], [809, 1048], [821, 1067], [846, 1077], [870, 1082], [885, 1080], [910, 1083], [945, 1090], [958, 1093], [966, 1101], [971, 1114], [970, 1148], [961, 1142], [944, 1140], [921, 1133], [915, 1146], [900, 1141], [876, 1128], [840, 1112], [820, 1106], [806, 1109], [796, 1117], [788, 1118], [748, 1082]]), s * x, 0.012, H(0.003, 0), hi ? [PL([[791, 1053], [805, 1056], [808, 1060], [794, 1057]]), PL([[873, 1118], [880, 1115], [917, 1131], [912, 1139], [905, 1139], [877, 1123]])] : [], H(2, 1)), 'alu');
    k.add(cyl(0.0215, 0.01, H(18, 8), 0.0195, 0.002), 'rubber', { m: side(954, 1121, x + 0.009, s) }); hex(742, 1064, x + 0.006, s, 0.007); pipe([P(950, 1052, s * x), P(945, 1080, s * x)], 0.008, 'frame', { sides: 6 });
    k.add(rod(P(748, 1064, s * (x + 0.02)), P(790, 1106, s * (x + 0.036)), 0.0155, 0.017, H(12, 6), 0.003), 'rubber'); if (hi) for (let i = 1; i < 9; i++) k.add(cyl(0.0185, 0.0035, 10), 'rubber', { m: along(P(748, 1064, s * (x + 0.02)), P(790, 1106, s * (x + 0.036))).multiply(at(v3(0, i * 0.0125, 0))) });
    // rider's peg: steel with teeth, and the lever in front of it
    k.add(plate(PL([[914, 1140], [924, 1134], [945, 1142], [966, 1144], [972, 1160], [958, 1172], [934, 1170], [920, 1158]]), s * (x - 0.006), 0.014, 0.003), 'cast'); if (hi) k.add(cyl(0.0145, 0.012, 14, 0.0125, 0.003), 'rust', { m: side(924, 1148, x, s) });
    const pg = P(956, 1153, s * (x + 0.055)); k.add(bbox(0.1, 0.03, 0.05, 0.006), 'rubber', { m: at(pg) }); if (hi) { for (let i = 0; i < 6; i++) k.add(bbox(0.008, 0.005, 0.046, 0.0015), 'rubber', { m: at(v3(pg.x + s * (i * 0.0155 - 0.039), pg.y + 0.0165, pg.z)) }); k.add(cyl(0.011, 0.02, 8), 'castDark', { m: side(956, 1153, x - 0.004, s) }); }
    pipe([P(985, 1130, s * 0.14), P(1012, 1158, s * 0.17), P(1034, 1150, s * 0.176)], 0.0062, s > 0 ? 'steel' : 'blackMetal', { sides: 6 }); k.add(rod(P(1033, 1150, s * 0.17), P(1037, 1149, s * 0.215), 0.0085, 0.0085, H(8, 5), 0.002), 'rubber');
  }

  yield; // == engine ==
  k.bone(BONE.engine);
  k.add(plate(PL([[935, 1080], [975, 1060], [1050, 1048], [1118, 1052], [1130, 1100], [1108, 1160], [1050, 1186], [960, 1186], [930, 1150]]), 0, 0.27, 0.02, [], H(3, 1)), 'castDark'); k.add(rbox(0.19, 0.085, 0.29, 0.025, H(2, 1)), 'cast', { m: at(P(1055, 1052)) });
  const cylinder = (ax, ay, bx, by, r) => {
    const a = P(ax, ay), b = P(bx, by), rot = Math.atan2(a.z - b.z, a.y - b.y), L = a.distanceTo(b), M = (t, x = 0, z = 0) => at(b.clone().lerp(a, t), rot).multiply(at(v3(x, 0, z))), nf = H(9, 4);
    k.add(bbox(r * 1.95, L * 0.7, r * 1.75, 0.013), 'cast', { m: M(0.3) }); for (let i = 0; i < nf; i++) k.add(hi ? bbox(r * 2.42, 0.0042, r * 2.2, 0.0018) : box(r * 2.4, 0.006, r * 2.2), 'cast', { m: M(0.06 + i * 0.52 / (nf - 1)) });
    k.add(rbox(r * 2.3, L * 0.32, r * 2.05, 0.024, k.full ? 2 : 1), 'cast', { m: M(0.78) }); k.add(rbox(r * 1.95, L * 0.2, r * 1.5, 0.03, k.full ? 2 : 1), 'cover', { m: M(1.0) });
    if (hi) for (const s of [-1, 1]) { const pl = (pts, d, w, mat) => k.add(plate(pts.map(([z, y]) => [z * r, y * L]), 0, w, 0.003), mat, { m: M(0.62, s * (r * 1.15 + d), 0) }); pl([[-0.62, 0.02], [-0.62, 0.34], [-0.4, 0.52], [0, 0.56], [0.4, 0.52], [0.62, 0.34], [0.62, 0.02]], 0.004, 0.012, 'cover'); pl([[-0.98, -0.02], [-0.98, 0.3], [-0.74, 0.36], [-0.7, 0.02]], 0.001, 0.01, 'cast'); pl([[0.98, -0.02], [0.98, 0.3], [0.74, 0.36], [0.7, 0.02]], 0.001, 0.01, 'cast'); for (const z of [-1, 1]) for (const q of [0.66, 0.93]) k.add(cyl(0.006, 0.008, 6), 'bolt', { m: M(q, 0, z * r * 0.8).multiply(sideways(v3(s * r * 1.17, 0, 0), s)) }); }
  };
  cylinder(1026, 950, 1072, 1048, 0.068); cylinder(1142, 948, 1106, 1050, 0.06);
  // two bright pipes beside the front cylinder, with their rubber sleeves
  if (hi) for (const [a, b, c, d, x, r] of [[1124, 984, 1094, 1042, -0.098, 0.0125], [1140, 1006, 1112, 1056, -0.092, 0.0135]]) { const A = P(a, b, x), B = P(c, d, x), D = B.clone().sub(A); k.add(rod(A, B, r, r, 12, 0.002), 'cast'); k.add(rod(A.clone().addScaledVector(D, 0.42), A.clone().addScaledVector(D, 0.56), r + 0.0025, r + 0.0025, 12, 0.0015), 'gloss'); }
  // engine mount over the crankcase, with its slot and bolt
  k.add(plate(PL([[985, 1026], [1020, 1028], [1052, 1031], [1084, 1040], [1101, 1051], [1106, 1060], [1062, 1054], [1040, 1049], [1000, 1047], [986, 1041]]), -0.142, 0.016, 0.004, hi ? [PL([[1060, 1038], [1078, 1042], [1084, 1047], [1066, 1045]])] : []), 'frame'); hex(1022, 1038, 0.151, -1, 0.009, 'boltDark');
  // clutch cover (right), generator cover (left)
  k.add(lathe([[0.117, 0], [0.117, 0.02], [0.112, 0.026], [0.08, 0.029]], H(40, 18), 26), 'bronze', { m: side(1050, 1110, 0.122, -1) }); k.add(plate(PL([[977, 1105], [985, 1090], [993, 1077], [1016, 1068], [1040, 1064], [1040, 1152], [1012, 1149], [1002, 1140], [998, 1124], [988, 1112]]), -0.138, 0.05, H(0.007, 0), [], H(2, 1)), 'cover'); k.add(lathe([[0.082, 0], [0.082, 0.006], [0.079, 0.009], [0.077, 0.009], [0.0765, 0.026], [0.072, 0.0305], [0, 0.0325]], H(40, 18), 24), 'cover', { m: side(1041, 1108, 0.16, -1) });
  k.add(cyl(0.0265, 0.05, H(24, 12), 0.023, 0.006), 'gloss', { m: side(987, 1128, 0.118, -1) }); if (hi) for (let i = 0; i < 9; i++) k.add(bbox(0.006, 0.004, 0.012, 0.001), 'gloss', { m: side(987, 1128, 0.16, -1).multiply(at(v3(0, 0, 0), 0, i * 0.698)).multiply(at(v3(0, 0, 0.0245), 0, 1.57)) });
  if (hi) { for (const [x, y] of [[989, 1075], [1024, 1064], [1044, 1062], [1062, 1066], [1085, 1078], [1101, 1100], [1100, 1126], [1084, 1148], [981, 1104], [1006, 1146]]) k.add(cyl(0.0062, 0.012, 6), 'bolt', { m: side(x, y, 0.147, -1) }); const g = new THREE.PlaneGeometry(0.1, 0.0133, 6, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...picUv('small', u.getX(i), u.getY(i))); k.add(g, 'cover', { m: at(P(1041, 1110, -0.1932), 0, -Math.PI / 2), pic: true }); }
  k.add(lathe([[0.092, 0], [0.092, 0.02], [0.082, 0.034], [0.05, 0.04], [0, 0.041]], H(30, 14), 26), 'cast', { m: side(1040, 1110, 0.132, 1) }); if (hi) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; k.add(cyl(0.0055, 0.01, 6), 'bolt', { m: at(v3(0.153, Y(1110) + Math.sin(a) * 0.082, Z(1040) + Math.cos(a) * 0.082), 0, 0, Math.PI / 2) }); }
  k.add(plate(PL([[960, 1092], [990, 1084], [1022, 1092], [1030, 1126], [1004, 1146], [964, 1138]]), 0.13, 0.04, 0.008), 'plasticSoft');                                         // sprocket cover
  // carburettors between the cylinders, hoses, pipes
  if (hi) for (const s of [-1, 1]) { k.add(rbox(0.05, 0.06, 0.07, 0.012, 1), 'castDark', { m: at(P(1088, 950, s * 0.045), 0.1) }); k.add(cyl(0.024, 0.02, 14), 'gloss', { m: side(1090, 944, 0.075, s) }); k.add(cyl(0.012, 0.03, 10), 'gold', { m: side(1080, 962, 0.075, s) }); pipe([P(1100, 940, s * 0.07), P(1116, 960, s * 0.09), P(1106, 1000, s * 0.08), P(1080, 1030, s * 0.085)], 0.0045, 'hose', { sides: 5 }); }
  pipe([P(1150, 980, 0.05), P(1190, 1000, 0.09), P(1206, 960, 0.1)], 0.015, 'hose'); pipe([P(1100, 1060, -0.1), P(1160, 1040, -0.12), P(1200, 990, -0.1)], 0.015, 'hose');
  pipe([P(1160, 1000, -0.03), P(1192, 1060, -0.03), P(1178, 1140, -0.04), P(1110, 1184, -0.05), P(990, 1194, -0.06), P(920, 1185, -0.06)], 0.0195, 'rust'); pipe([P(1008, 985, 0.02), P(970, 1010, 0.0), P(950, 1080, -0.05), P(930, 1170, -0.06)], 0.0195, 'rust');
  k.add(rod(P(1090, 1068, -0.13), P(1096, 1035, -0.15), 0.004, 0.004, 5), 'steel');
  k.bone(BONE.body);
  // radiators, skid plate, side stand
  for (const s of [-1, 1]) { k.add(bbox(0.13, 0.19, 0.035, 0.005), 'blackMetal', { m: at(P(1226, 930, s * 0.1), -0.12, s * 0.15) }); if (hi) for (let i = 0; i < 9; i++) k.add(box(0.11, 0.0025, 0.038), 'castDark', { m: at(P(1226, 930, s * 0.1), -0.12, s * 0.15).multiply(at(v3(0, -0.082 + i * 0.02, 0))) }); }
  k.add(plate(PL([[1104, 1093], [1112, 1086], [1160, 1071], [1218, 1056], [1212, 1088], [1197, 1125], [1182, 1152], [1163, 1180], [1138, 1201], [1106, 1214], [1078, 1221], [1057, 1217], [1010, 1212], [935, 1206], [925, 1199], [925, 1176], [960, 1183], [985, 1179], [993, 1154], [1020, 1157], [1086, 1158], [1098, 1135], [1100, 1108]]), 0, 0.286, 0.02, [], H(3, 1)), 'plastic');
  for (const s of [-1, 1]) { k.add(plate(PL([[925, 1177], [960, 1184], [986, 1180], [996, 1156], [1086, 1160], [1064, 1200], [1050, 1210], [935, 1204]]), s * 0.132, 0.03, 0.01, [], H(2, 1)), 'plasticSoft'); if (hi) { k.add(cyl(0.0155, 0.005, 18), 'cast', { m: side(1136, 1102, 0.1432, s) }); k.add(cyl(0.0105, 0.005, 16), 'rubber', { m: side(1136, 1102, 0.1455, s) }); hex(1136, 1102, 0.1495, s, 0.0068, 'gold'); hex(1041, 1186, 0.147, s, 0.007, 'boltDark'); hex(988, 1188, 0.147, s, 0.007, 'boltDark'); pipe([P(1160, 1072, s * 0.1425), P(1160, 1118, s * 0.143), P(1150, 1150, s * 0.143), P(1122, 1185, s * 0.143), P(1092, 1210, s * 0.142)], 0.006, 'plastic', { sides: 5 }); pipe([P(1150, 1085, s * 0.1425), P(1125, 1140, s * 0.1435), P(1128, 1162, s * 0.143)], 0.004, 'plastic', { sides: 5 }); pipe([P(1158, 1084, s * 0.1425), P(1152, 1130, s * 0.1435), P(1128, 1165, s * 0.143)], 0.004, 'plastic', { sides: 5 }); } }
  // exhaust box behind the pegs, its dark shield, the brake cylinder and the tubes behind the side panel
  k.add(plate(PL([[830, 1176], [838, 1192], [860, 1200], [905, 1199], [926, 1203], [922, 1212], [905, 1216], [880, 1213], [846, 1206], [832, 1196]]), -0.02, 0.2, 0.012, [], H(2, 1)), 'rust'); k.add(plate(PL([[826, 1160], [832, 1143], [846, 1141], [880, 1146], [898, 1156], [906, 1176], [926, 1179], [926, 1199], [880, 1197], [848, 1189], [830, 1176]]), -0.1, 0.05, 0.01, [], H(2, 1)), 'plasticSoft');
  if (hi) { hex(862, 1180, 0.127, -1, 0.007, 'boltDark'); k.add(rod(P(929, 1041, -0.112), P(917, 1083, -0.112), 0.0115, 0.0115, 12, 0.002), 'cast'); k.add(rod(P(934, 1022, -0.11), P(929, 1042, -0.112), 0.0145, 0.0135, 12, 0.003), 'plastic'); k.add(rod(P(917, 1082, -0.112), P(914, 1096, -0.112), 0.004, 0.004, 6), 'steel'); hex(931, 1052, 0.126, -1, 0.005); hex(921, 1076, 0.126, -1, 0.005); k.add(plate(PL([[842, 1054], [853, 1048], [868, 1056], [872, 1064], [852, 1077], [844, 1070]]), -0.108, 0.006, 0.0015), 'frame'); hex(853, 1059, 0.112, -1, 0.0075); }
  pipe([P(816, 1016, -0.104), P(850, 1050, -0.104), P(902, 1086, -0.104)], 0.0125, 'frame'); pipe([P(872, 1040, -0.09), P(925, 1056, -0.09)], 0.012, 'frame');
  k.add(rod(P(905, 1192, 0.13), P(768, 1204, 0.178), 0.011, 0.009, H(8, 5)), 'blackMetal'); k.add(bbox(0.035, 0.006, 0.05, 0.002), 'blackMetal', { m: at(P(764, 1205, 0.182), 0, 0, 0.9) }); if (hi) { const pts = []; for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * 6.283 * 11, c = P(888, 1186, 0.146).lerp(P(812, 1196, 0.172), t); pts.push(c.add(v3(Math.cos(a) * 0.007, Math.sin(a) * 0.007, 0))); } k.add(tube(pts, 0.0016, { seg: 66, sides: 3 }), 'steel'); }

  yield; // == crash bars and side racks ==
  for (const s of [-1, 1]) {
    const w = (px, py, x) => P(px, py, s * x);
    pipe([w(950, 1010, 0.09), w(979, 1003, 0.16), w(1030, 1019, 0.2), w(1078, 1054, 0.22), w(1125, 1061, 0.235), w(1219, 1057, 0.235), w(1290, 1000, 0.2), w(1324, 965, 0.12)], 0.0135, 'blackMetal', { seg: 36, tension: 0.15, sides: 7 });
    pipe([w(1128, 1060, 0.235), w(1160, 1008, 0.262), w(1192, 957, 0.285), w(1212, 946, 0.285), w(1280, 953, 0.262), w(1344, 960, 0.13)], 0.0135, 'blackMetal', { seg: 36, tension: 0.12, sides: 7 });
    pipe([w(784, 1194, 0.12), w(860, 1214, 0.16), w(959, 1226, 0.18), w(1066, 1218, 0.19), w(1106, 1188, 0.205), w(1162, 1122, 0.225), w(1200, 1062, 0.232)], 0.013, 'blackMetal', { seg: 36, tension: 0.12, sides: 7 });
    pipe([w(522, 850, 0.13), w(500, 870, 0.2), w(477, 934, 0.225), w(487, 954, 0.225), w(661, 993, 0.225), w(694, 905, 0.215), w(684, 884, 0.2), w(640, 872, 0.16), w(560, 855, 0.13)], 0.0095, 'blackMetal', { seg: 48, tension: 0.12, sides: 6 });
    k.add(rod(w(1160, 1130, 0.2), w(1205, 1140, 0.27), 0.012, 0.012, H(8, 5)), 'blackMetal'); k.add(rod(w(1186, 1137, 0.245), w(1206, 1141, 0.285), 0.0165, 0.0165, H(10, 6), 0.003), 'rubber');
    if (hi) { k.add(cyl(0.0175, 0.03, 10), 'blackMetal', { m: along(w(1118, 1060, 0.232), w(1138, 1060, 0.236)) }); hex(1128, 1060, 0.254, s, 0.007); k.add(cyl(0.0165, 0.024, 10), 'blackMetal', { m: along(w(1194, 1070, 0.232), w(1199, 1062, 0.233)) }); hex(684, 884, 0.21, s, 0.007); hex(522, 852, 0.142, s, 0.007); hex(981, 1003, 0.175, s, 0.008); k.add(bbox(0.03, 0.03, 0.03, 0.004), 'blackMetal', { m: at(w(684, 884, 0.185), 0.2) }); }
  }
  if (hi) for (const s of [-1, 1]) k.add(plate(PL([[676, 889], [692, 877], [700, 866], [715, 866], [710, 880], [702, 893], [690, 898]]), s * 0.172, 0.006, 0.0015), 'frame');
  k.add(rod(P(1344, 960, -0.13), P(1344, 960, 0.13), 0.0125, 0.0125, H(9, 5)), 'blackMetal');

  yield; // == cockpit ==
  k.add(sheet(H(10, 6), H(12, 6), (u, v) => { const e = v * 2 - 1, c = spl([[1346, 728], [1318, 738], [1306, 766], [1276, 794], [1244, 806]], u), x = curve([[0, 0.12], [0.5, 0.19], [1, 0.2]], u) * e; return { p: v3(x, Y(c[1]) + 0.012 * e * e, Z(c[0])) }; }, { out: v3(0, 1, -0.6) }), ['plasticGrey', '#9da0a6'], { skin: true });
  k.add(plate(PL([[1290, 748], [1300, 740], [1310, 744], [1312, 776], [1294, 792]]), 0, 0.2, 0.016, [], H(3, 1)), 'plastic');
  k.ref = glass.ref = -0.12; { const D = at(P(1298, 762), 0.42).multiply(at(v3(0, 0, 0), 0, Math.PI, 0)), on = (x, y, z) => D.clone().multiply(at(v3(x, y, z))); k.add(rbox(0.21, 0.1, 0.05, 0.02, H(2, 1)), 'plastic', { m: on(0, 0, -0.01) });
    for (const [x, r, pic, na] of [[-0.052, 0.045, 'speedo', 0.9], [0.056, 0.04, 'revs', -1.5]]) { k.add(lathe([[r + 0.006, 0], [r + 0.006, 0.01], [r + 0.003, 0.013], [r, 0.012], [r - 0.001, 0.004]], H(24, 9)), 'gloss', { m: on(x, 0.004, 0.014).multiply(at(v3(0, 0, 0), Math.PI / 2)) }); const g = new THREE.CircleGeometry(r, H(24, 9)), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...picUv(pic, u.getX(i), u.getY(i))); k.add(g, 'dial', { m: on(x, 0.004, 0.0185), pic: true }); if (hi) { k.add(bbox(0.0022, r * 0.8, 0.0015, 0.0005), 'needle', { m: on(x, 0.004, 0.021).multiply(at(v3(0, 0, 0), 0, 0, -na - 1.4)).multiply(at(v3(0, r * 0.32, 0))) }); k.add(cyl(0.005, 0.004, 10), 'gloss', { m: on(x, 0.004, 0.0215).multiply(at(v3(0, 0, 0), Math.PI / 2)) }); } }
    if (hi) { const g = new THREE.PlaneGeometry(0.04, 0.0115), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, ...picUv('clock', u.getX(i), u.getY(i))); k.add(g, ['dial', '#aeb8a4'], { m: on(-0.052, -0.019, 0.0195), pic: true }); ['green', 'amber', 'red', 'green'].forEach((c, i) => k.add(cyl(0.0032, 0.002, 8), c, { m: on(-0.02 + i * 0.013, 0.047, 0.0155).multiply(at(v3(0, 0, 0), Math.PI / 2)) })); glass.add(new THREE.CircleGeometry(0.046, 24), 'dialGlass', { m: on(-0.052, 0.004, 0.0262) }); glass.add(new THREE.CircleGeometry(0.041, 24), 'dialGlass', { m: on(0.056, 0.004, 0.0262) }); } }
  k.ref = glass.ref = null;
  // headlamp: two bowls with their bulbs behind one glass, in a dark ring
  const edge = Array.from({ length: H(40, 18) }, (_, i) => { const n = H(40, 18), a = i / n * 6.28318, py = 822 + 45.9 * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.8), x = lampW(py) * Math.sign(Math.cos(a)) * (Math.abs(Math.cos(a)) > 1e-6 ? 1 : 0); return v3(x, Y(py), Z(noseX(x, py)) - 0.002); });
  k.add(tube(edge, 0.0055, { closed: true, seg: H(48, 20), sides: H(5, 3), tension: 0.5 }), 'gloss', { skin: true });
  const lampP = f => (u, v) => { const py = mix(LAMP[0] + 0.6, LAMP[1] - 0.6, u), x = lampW(py) * (v * 2 - 1); return { p: v3(x, Y(py), Z(noseX(x, py)) + f(x, py)) }; };
  k.add(sheet(H(12, 6), H(22, 10), lampP((x, py) => { const e = lampW(py), r = Math.max(0, 1 - Math.pow(Math.abs(x) / Math.max(e, 0.001), 4)) * sm(0, 0.35, 1 - Math.abs(py - 822) / 46.5), q = Math.hypot((Math.abs(x) - 0.066) / 0.07, (py - 822) / 40); return -0.012 - r * (0.018 + 0.05 * Math.max(0, 1 - q * q)); }), { out: v3(0, 0, 1) }), 'head', { skin: true });
  if (hi) for (const s of [-1, 1]) { k.add(lathe([[0, 0.014], [0.009, 0.012], [0.012, 0.004], [0.012, -0.01], [0.006, -0.02]].reverse(), 14), 'head', { m: at(P(1366, 822, s * 0.066), Math.PI / 2) }); }
  glass.add(sheet(H(12, 6), H(20, 8), lampP(() => 0.0015), { out: v3(0, 0, 1) }), 'lens', { skin: true });
  // screen: a tall curved sheet, clear with a dark edge
  const scr = (u, v0) => { const v = v0 * (1 - 0.24 * Math.pow(Math.abs(u), 5)), front = [mix(1351, 1261, Math.pow(v, 0.95)), mix(738, 587, v)], back = [mix(1296, 1216, v), mix(738, 642, v)], a = u * 1.25, w = mix(0.2, 0.135, v * v), q = (1 - Math.cos(a)) / (1 - Math.cos(1.25)); return v3(w * Math.sin(a) / Math.sin(1.25), Y(mix(front[1], back[1], q * q)), Z(mix(front[0], back[0], q))); };
  glass.add(sheet(H(10, 6), H(22, 10), (u, v) => ({ p: scr(v * 2 - 1, u) }), { out: v3(0, 0.3, 1) }), 'screen', { skin: true }); const ed = []; for (let j = 0; j <= 8; j++) ed.push(scr(-1, j / 8)); for (let i = 1; i <= 14; i++) ed.push(scr(i / 7 - 1, 1)); for (let j = 7; j >= 0; j--) ed.push(scr(1, j / 8)); k.add(tube(ed, 0.0034, { seg: H(48, 22), sides: 3 }), 'smoke', { skin: true });
  if (hi) for (const s of [-1, 1]) for (const [u, v] of [[0.35, 0.04], [0.82, 0.09]]) { const q = scr(s * u, v); k.add(ball(0.0065, 8, 6), 'gloss', { m: at(q.add(v3(0, 0.002, 0.002)), 0, 0, 0, [1, 1, 0.6]) }); }

  yield; // == front end that turns with the bars ==
  k.bone(BONE.steer); const share = p => clamp(P(1318, 960).sub(p).dot(flatAxis) / P(1318, 960).sub(P(1356, 1032)).dot(flatAxis), 0, 1), drop = p => [BONE.fork, share(p)];
  for (const s of [-1, 1]) {
    const x = s * 0.098, F = (a, b, q = x) => P(a, b, q); k.add(rod(F(1254, 839), F(1392, 1102), 0.0205, 0.0205, H(14, 7)), 'steel');
    { const A = F(1318, 960), B = F(1356, 1032), L = A.distanceTo(B), n = H(8, 4), pr = [[0.03, -0.006], [0.037, -0.004], [0.037, 0.004]]; for (let i = 0; i < n; i++) { const y = 0.008 + i / n * (L - 0.02), d = (L - 0.02) / n; pr.push([0.0305, y + d * 0.2], [0.0385 - i * 0.0004, y + d * 0.55], [0.0385 - i * 0.0004, y + d * 0.72]); } pr.push([0.035, L - 0.006], [0.036, L + 0.004]); k.add(lathe(pr, H(14, 6), 50), 'rubber', { m: along(A, B), w: drop }); }
    if (hi) k.add(new THREE.TorusGeometry(0.0375, 0.0022, 4, 20), 'steel', { m: along(F(1318, 960), F(1356, 1032)).multiply(at(v3(0, 0.002, 0), Math.PI / 2)) });
    pipe([P(1262, 842, s * 0.06), P(1286, 950, s * 0.115), P(1300, 1000, s * 0.128), P(1326, 1032, s * 0.13), P(1345, 1070, s * 0.128), P(1346, 1112, s * 0.12), P(1360, 1146, s * 0.105)], 0.0045, 'hose', { sides: 5, w: drop }); if (hi) pipe([P(1270, 846, s * 0.05), P(1296, 950, s * 0.11), P(1318, 1010, s * 0.122), P(1342, 1050, s * 0.124), P(1352, 1080, s * 0.12)], 0.0038, 'hose', { sides: 5, w: drop });
    // lower leg: cast, with a flange, the axle clamp and lugs
    k.bone(BONE.fork); const A = F(1352, 1024), B = F(1443, 1200), L = A.distanceTo(B); k.add(lathe([[0.029, 0], [0.0335, 0.002], [0.0335, 0.016], [0.0305, 0.02], [0.0305, L * 0.3], [0.0285, L * 0.34], [0.027, L * 0.85], [0.024, L - 0.006], [0.016, L]], H(18, 8), 30), 'leg', { m: along(A, B) });
    k.add(lathe([[0.02, 0], [0.024, 0.003], [0.024, 0.03], [0.02, 0.034], [0, 0.034]], H(16, 8)), 'cast', { m: side(1441, 1160, 0.086, s) }); k.add(cyl(0.0105, 0.006, 12), 'bronze', { m: side(1444, 1159, 0.121, s) }); hex(1444, 1159, 0.126, s, 0.0055, 'boltDark', 0.004); if (hi) for (const [x, y] of [[1447, 1143], [1456, 1160]]) k.add(rbox(0.018, 0.016, 0.026, 0.004, 1), 'cast', { m: at(P(x, y, s * 0.106), 0.5) }); if (hi) { k.add(bbox(0.02, 0.02, 0.07, 0.005), 'cast', { m: at(F(1404, 1182), 0.5) }); hex(1396, 1186, 0.113, s, 0.006); }
    // caliper: two pistons, pins, hose
    k.add(plate(PL([[1334, 1136], [1352, 1128], [1378, 1126], [1392, 1150], [1393, 1178], [1374, 1188], [1344, 1184], [1332, 1160]]), s * 0.074, 0.05, H(0.008, 0), [], 1), ['caliper', '#6b6252']); k.add(plate(PL([[1366, 1133], [1371, 1131], [1378, 1133], [1381, 1139], [1390, 1146], [1395, 1156], [1390, 1166], [1396, 1176], [1393, 1187], [1384, 1190], [1375, 1186], [1376, 1175], [1372, 1164], [1376, 1154], [1373, 1144], [1366, 1140]]), s * 0.103, 0.018, H(0.004, 0), k.full ? [PL([[1371.5, 1135], [1374.5, 1135], [1374.5, 1138], [1371.5, 1138]])] : [], k.full ? 2 : 1), 'caliper');
    if (hi) { for (const [a, b] of [[1384, 1155], [1386, 1179]]) k.add(cyl(0.0135, 0.007, 16, 0.012, 0.002), 'caliper', { m: side(a, b, 0.11, s) }); for (const y of [1170, 1177, 1184]) k.add(rod(P(1352, y - 1, s * 0.102), P(1378, y + 1, s * 0.102), 0.0036, 0.0036, 7), 'gold'); hex(1361, 1152, 0.099, s, 0.006); hex(1350, 1141, 0.099, s, 0.0055); k.add(rod(P(1355, 1148, s * 0.1), P(1366, 1158, s * 0.103), 0.005, 0.005, 8), 'gold'); k.add(plate(PL([[1392, 1130], [1402, 1136], [1420, 1180], [1424, 1194], [1408, 1192], [1394, 1176]]), s * 0.082, 0.014, 0.003), 'cast'); hex(1415, 1188, 0.093, s, 0.0068);
      k.add(plate(PL([[1379, 1093], [1396, 1086], [1404, 1089], [1402, 1094], [1384, 1101]]), s * 0.1, 0.062, 0.003), 'plastic'); }                                 // clamp that holds the hose
    k.bone(BONE.steer);
  }
  k.add(bbox(0.27, 0.028, 0.075, 0.007), 'cast', { m: at(P(1259, 848), 0.48) }); k.add(bbox(0.27, 0.034, 0.075, 0.007), 'blackMetal', { m: at(P(1308, 942), 0.48) }); if (hi) { k.add(cyl(0.017, 0.014, 6, 0.015, 0.002), 'bolt', { m: at(P(1255, 838), 0.48) }); for (const x of [-0.098, 0.098]) k.add(cyl(0.019, 0.012, 14, 0.016, 0.003), 'gloss', { m: at(P(1251, 834, x), 0.48) }); k.add(cyl(0.014, 0.012, 14), 'steel', { m: at(P(1276, 834), 0.48) }); }
  k.bone(BONE.fork); k.add(rod(P(1420, 1172, -0.1), P(1420, 1172, 0.1), 0.0095, 0.0095, H(10, 6)), 'steel');
  // mudguard: front blade and the flap behind the fork
  const mgA = [[1343, 974, 1346, 1003], [1362, 963, 1358, 1017], [1388, 958, 1388, 1032], [1416, 957, 1407, 1015], [1446, 961, 1440, 1000], [1474, 975, 1470, 995], [1497, 994, 1494, 997]], mgB = [[1330, 1003, 1333, 1053], [1312, 1002, 1312, 1055], [1292, 1008, 1295, 1063], [1273, 1026, 1280, 1081], [1257, 1055, 1265, 1101], [1247, 1088, 1246, 1103]], arch = [[0, 1], [0.35, 0.985], [0.6, 0.85], [0.8, 0.6], [0.92, 0.34], [1, 0]];
  const mg = (L, wide, mat) => { const f = s => (u, v) => { const c = spl(L, u); return { p: v3(s * wide(u) * curve(arch, v), Y(mix(c[3], c[1], v)), Z(mix(c[2], c[0], v))) }; }; for (const s of [-1, 1]) k.add(sheet(H(13, 5), H(8, 3), f(s), { out: v3(s, 0.6, 0), lips: 'u0 u1 v0', t: 0.007 }), mat, { skin: true }); if (hi) for (const s of [-1, 1]) k.add(sheet(8, 5, (u, v) => { const q = f(s)(mix(0.02, 0.98, u), v); q.p.x *= 0.93; q.p.y -= 0.007; return q; }, { out: v3(-s, -0.6, 0) }), 'inner', { skin: true }); return f; };
  const mA = u => mix(0.085, 0.04, u * u), f1 = mg(mgA, mA, 'paint'); mg(mgB, u => mix(0.075, 0.058, u), 'paintDark');
  for (const c of [0.593, 0.671]) for (const s of [-1, 1]) k.add(sheet(1, H(10, 5), (u, v) => { const q = f1(s)(c + u * 0.05, v).p; return { p: v3(q.x * 1.006 + s * 0.0004 * (v < 1 ? 1 : 0), q.y + 0.0012, q.z) }; }, { out: v3(s, 0.6, 0) }), 'stripe', { skin: true });
  if (hi) { for (const s of [-1, 1]) { hex(1350, 990, 0.082, s, 0.0055, 'boltDark'); } k.add(rbox(0.12, 0.02, 0.05, 0.008, 1), 'cast', { m: at(P(1366, 996), 0.4) }); }

  // bars, grips, switches, levers, hand guards, mirrors
  k.bone(BONE.steer); pipe([P(1176, 707, -0.44), P(1184, 712, -0.27), P(1208, 766, -0.12), P(1218, 786, -0.05), P(1218, 786, 0.05), P(1208, 766, 0.12), P(1184, 712, 0.27), P(1176, 707, 0.44)], 0.0115, 'frame', { seg: 46, tension: 0.2, sides: H(10, 6), skin: true });
  for (const s of [-1, 1]) {
    const a = P(1183, 711, s * 0.315), b = P(1175, 706.5, s * 0.452), W = (px, py, x) => P(px, py, s * x); { const L = a.distanceTo(b), pr = [[0, 0], [0.021, 0.001], [0.022, 0.004], [0.0165, 0.008]]; if (hi) for (let i = 0; i < 7; i++) { const y = 0.014 + i * 0.016; pr.push([0.0165, y], [0.0178, y + 0.002], [0.0178, y + 0.007], [0.0165, y + 0.009]); } pr.push([0.0175, L - 0.006], [0.019, L], [0.012, L + 0.002]); k.add(lathe(pr, H(12, 6)), 'rubber', { m: along(a, b) }); k.add(lathe([[0.012, 0], [0.0175, 0.002], [0.0185, 0.012], [0.017, 0.024], [0, 0.027]], H(12, 6)), 'blackMetal', { m: along(b, b.clone().multiplyScalar(2).sub(a)) }); }
    k.add(rbox(0.05, 0.05, 0.046, 0.012, H(2, 1)), 'plastic', { m: at(W(1187, 713, 0.288), 0.2) }); k.add(bbox(0.055, 0.036, 0.034, 0.005), 'blackMetal', { m: at(W(1200, 700, 0.255), 0.2) });
    if (hi) { k.add(bbox(0.014, 0.01, 0.008, 0.002), s < 0 ? 'red' : 'plasticGrey', { m: at(W(1175, 706, 0.288), 0.2) }); k.add(bbox(0.018, 0.007, 0.006, 0.002), 'plasticGrey', { m: at(W(1174, 716, 0.288), 0.2) }); k.add(bbox(0.05, 0.004, 0.03, 0.001), 'castDark', { m: at(W(1200, 690, 0.255), 0.2) }); for (const q of [-0.016, 0.016]) k.add(cyl(0.0035, 0.004, 6), 'bolt', { m: at(W(1200, 688.5, 0.255 + q), 0.2) }); }
    k.add(tube([W(1204, 704, 0.272), W(1212, 706, 0.315), W(1208, 706, 0.38), W(1211, 705, 0.445)], t => 0.0062 - 0.0016 * t, { seg: H(16, 6), sides: H(7, 4) }), 'alu'); if (hi) k.add(ball(0.0072, 8, 6), 'alu', { m: at(W(1211, 705, 0.446)) });
    // cables and hoses down to the frame
    if (hi) { const e = [[1240, 742, 0.2], [1276, 790, 0.13], [1282, 850, 0.06], [1270, 900, 0.03]]; for (let i = 0; i < 3; i++) k.add(tube([W(1206, 704 + i * 5, 0.268 - i * 0.012), ...e.map(([x, y, q], j) => W(x + i * 5 - j * 2, y - 8 + i * 9, q + i * 0.012))], 0.0036, { seg: 10, sides: 3 }), 'hose'); }
    // brake (right) and clutch fluid in a small pot
    if (hi) { k.add(lathe([[0.0145, 0], [0.0155, 0.002], [0.0155, 0.026], [0.0165, 0.027], [0.0165, 0.038], [0.014, 0.041], [0, 0.041]], 16), 'plastic', { m: at(W(1206, 690, 0.262), 0.1) }); k.add(rod(W(1206, 690, 0.262), W(1202, 703, 0.262), 0.008, 0.012, 8), 'blackMetal'); }
    // guard: a deep shell in front of the hand, traced along its outer edge, its bulge and its inner edge
    const GD = [[[1237, 648], [1246, 664], [1249, 686], [1246, 708], [1238, 726], [1226, 738]], [[1240, 647], [1262, 664], [1274, 690], [1270, 716], [1255, 735], [1236, 743]], [[1234, 660], [1246, 675], [1252, 692], [1249, 709], [1239, 723], [1227, 731]]], gd = o => (u, v) => { const [a, b, c] = GD.map(l => spl(l, v)), A = 2 * (u - 0.5) * (u - 1), B = 4 * u * (1 - u), C = 2 * u * (u - 0.5); return { p: v3(s * (mix(0.478, 0.258, u) - 0.03 * Math.pow(Math.abs(v - 0.5) * 2, 3) * (u < 0.5 ? 1 : 0)), Y(a[1] * A + b[1] * B + c[1] * C), Z(a[0] * A + b[0] * B + c[0] * C) - o) }; };
    k.add(sheet(H(10, 4), H(12, 5), gd(0), { out: v3(0, 0, 1), lips: 'u0 u1 v0 v1', t: 0.0035 }), 'plasticSoft'); k.add(sheet(H(8, 4), H(10, 5), gd(0.0035), { out: v3(0, 0, -1) }), 'plastic'); if (hi) for (const [x, y, q] of [[1272, 694, 0.4], [1268, 700, 0.31]]) k.add(cyl(0.007, 0.006, 8), 'gloss', { m: at(W(x, y, q), Math.PI / 2 - 0.1) }); k.add(rod(W(1196, 706, 0.268), W(1250, 700, 0.29), 0.007, 0.006, H(7, 4)), 'blackMetal');
    // mirror: stalk with its rubber boot, housing, glass that mirrors the sky behind
    k.add(tube([W(1200, 696, 0.262), W(1203, 668, 0.29), W(1194, 628, 0.35), W(1191, 606, 0.378)], 0.0056, { seg: H(18, 7), sides: H(7, 4) }), 'blackMetal'); if (hi) k.add(lathe([[0.007, 0], [0.012, 0.002], [0.0115, 0.01], [0.0125, 0.014], [0.0095, 0.022], [0.0065, 0.03]], 10), 'rubber', { m: along(W(1200, 698, 0.262), W(1203, 668, 0.29)) });
    { const M = at(W(1191, 585, 0.4), 0.05, s * -0.09, s * 0.08), n = H(20, 10), e = (q, z) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * 6.28318, C = Math.cos(t), S = Math.sin(t), r = Math.pow(Math.pow(Math.abs(C), 3.2) + Math.pow(Math.abs(S), 3.2), -1 / 3.2); return v3(C * r * 0.075 * q * (1 + 0.12 * S * s * 0), S * r * 0.058 * q, z); }), pos = [], idx = [], rs = [[0.88, -0.0125], [0.97, -0.0165], [1, -0.013], [1, -0.002], [0.9, 0.009], [0.65, 0.016], [0.3, 0.0195], [0.001, 0.02]]; rs.forEach(([q, z]) => e(q, z).forEach(p => pos.push(p.x, p.y, p.z))); for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < n; i++) { const A = j * n + i, B2 = j * n + (i + 1) % n; idx.push(A, B2, A + n, B2, B2 + n, A + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); k.add(g, 'gloss', { m: M, crease: 40 });
      const f = e(0.9, 0), q = [0, 0, -0.0128], ix = []; f.forEach((p, i) => { q.push(p.x, p.y, -0.0128); ix.push(0, 1 + (i + 1) % n, 1 + i); }); const mg2 = new THREE.BufferGeometry(); mg2.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); mg2.setIndex(ix); k.add(mg2, 'mirror', { m: M, crease: 40 }); }
  }
  k.add(rbox(0.09, 0.03, 0.04, 0.008, H(2, 1)), 'blackMetal', { m: at(P(1222, 791), 0.4) }); k.add(rod(P(1224, 794, -0.035), P(1250, 840, -0.035), 0.012, 0.014, H(8, 5)), 'blackMetal'); k.add(rod(P(1240, 796, 0.035), P(1256, 840, 0.035), 0.012, 0.014, H(8, 5)), 'blackMetal');
  k.warp = null; wheel(k, true); wheel(k, false);
  return { solid: k, glass };
}

// ---- what the machinery needs to know ------------------------------------------------------------------------------------------------------
export const TRANSALP = {
  id: 'transalp', ride: BIKE.transalp.ride, shape: bikeShape, picture: inkPicture, inks: null,
  wheel: { front: WHEEL.front, rear: WHEEL.rear }, tyres: { front: TYRE[1], rear: TYRE[0] }, head: HEAD, axis: AXIS, pivot: PIVOT, engine: W(1040, 1100, 0, 0.1),
  chain: { x: 0.083, pitch: PITCH, rear: SPROCKET[0], front: SPROCKET[1], at: CHAIN }, shock: SHOCK, link: LINK,
  lamp: W(1396, 826), bulb: v3(0.066, W(1366, 822, 0.066).y, 0),
  places: { seat: W(905, 868), grip: W(1179, 709, 0.385), peg: W(957, 1118, 0.17, 0.2), lean: 0.2 },
  gear: {
    topbox: { at: W(545, 688, 0, 0.09) }, panniers: { at: W(582, 925, 0.33) }, tankbag: { at: W(1052, 746), tilt: 0.12 },
    crashbars_plus: { bar: [W(1140, 1040, 0.25), W(1200, 1000, 0.29), W(1268, 930, 0.295), W(1336, 926, 0.2)], slider: [W(1168, 1010, 0.275), W(1212, 980, 0.3)], clamps: [[W(1145, 1036, 0.252), W(1157, 1028, 0.26)], [W(1330, 928, 0.21), W(1342, 924, 0.19)]] },
    foglights: { at: W(1338, 962, 0.2) }, handguards: { bar: [W(1205, 716, 0.27), W(1280, 706, 0.3), W(1277, 700, 0.43), W(1178, 704, 0.488)] },
    flag: { foot: W(560, 770, 0.12), top: W(520, 480, 0.12) }, sidebag: { at: W(590, 925, 0.3) }, basketdog: { at: W(590, 738, 0, 0.09) },
    windscreen: { at: W(1292, 640), wide: 0.13 }, jerrycan: { at: W(640, 915, 0.31) }, surfboard: { at: W(720, 890, 0.4), tilt: -0.1 }, lantern: { at: W(478, 962, -0.23) }, teddy: { at: W(1300, 711, 0.09) },
  },
};
