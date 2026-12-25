// The rider: touring jacket, adventure helmet with peak and mirrored visor, gloves, boots. Sits on the Transalp (same origin as bike-model.js).
// One soft skin over 15 bones, modelled in the normal riding pose, so that this is the pose that looks best. How the rider moves is all in update().
import * as THREE from 'three';
import { Kit, Dirt, v3, at, along, lathe, tube, ball, cyl, bbox, rbox, fineness, loft, sheet as skinOf, spl, mix, clamp, sm, curve, barAngle } from './bike-parts.js';
import { KINDS, twoInOne } from './bike-model.js';
import { makeSkin, picUv } from './decals.js';
import { U } from './materials.js';

const UP = v3(0, 1, 0), d = v3(0, 0, 0);
// Point a bone from a to b (its y axis runs along the limb)
function aim(bone, a, b) { d.copy(b).sub(a); bone.position.copy(a); bone.quaternion.setFromUnitVectors(UP, d.normalize()); }
// Where the elbow or knee goes, bending towards `pole`
const t1 = v3(0, 0, 0), t2 = v3(0, 0, 0);
function joint(out, a, b, la, lb, pole) {
  t1.copy(b).sub(a); const D = Math.min(t1.length(), la + lb - 0.001); t1.normalize();
  const x = (la * la - lb * lb + D * D) / (2 * D), h = Math.sqrt(Math.max(0, la * la - x * x));
  t2.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize(); return out.copy(a).addScaledVector(t1, x).addScaledVector(t2, h);
}
const sheet = (nu, nv, fn, o) => skinOf(nu, nv, fn, { ...o, exact: true });         // patches lie on each other here: they must keep the same steps
const drop = (x, ta) => ta * (Math.sqrt(x * x + 0.0016) - 0.04);                   // how far a bent limb falls away beside its joint
const S = { '-1': 3, 1: 9 };                                    // bones: 0 root, 1 torso, 2 head; per side: +0 upper arm, +1 forearm, +2 thigh, +3 shin, +4 hand, +5 boot

// ---- the shape, in the riding pose the bones are in now --------------------------------------------------------------------------------------
// Body: for every height above the hips: half width, front, back
const BODY = [[-0.075, 0.186, 0.146, -0.158], [0.0, 0.178, 0.137, -0.146], [0.08, 0.17, 0.128, -0.133], [0.17, 0.178, 0.13, -0.127], [0.27, 0.197, 0.138, -0.13], [0.35, 0.212, 0.135, -0.127], [0.41, 0.214, 0.12, -0.12], [0.455, 0.182, 0.1, -0.106], [0.487, 0.12, 0.082, -0.092], [0.508, 0.082, 0.074, -0.078]];
function bodyAt(y, a, o = 0) {
  const g = k => curveOf(k, y), C = Math.cos(a), Sn = Math.sin(a), p = 2.7, r = Math.pow(Math.pow(Math.abs(C), p) + Math.pow(Math.abs(Sn), p), -1 / p), w = g(1), z = Sn > 0 ? g(2) : -g(3);
  const crease = 0.0035 * Math.sin(y * 75 + Math.sin(a * 3) * 1.6) * sm(0.24, 0.02, y) + 0.003 * Math.sin(y * 52 + a * 5) * sm(0.2, 0.32, y) * sm(0.44, 0.36, y) * Math.abs(C); return v3(C * r * (w + o + crease), y, Sn * r * (z + o + crease) + 0.004);
}
const curveOf = (k, y) => { let i = 1; while (i < BODY.length - 1 && y > BODY[i][0]) i++; const a = BODY[Math.max(0, i - 2)], b = BODY[i - 1], c = BODY[i], e = BODY[Math.min(BODY.length - 1, i + 1)], u = clamp((y - b[0]) / (c[0] - b[0]), 0, 1), m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * (c[0] - b[0]), m1 = (e[k] - b[k]) / (e[0] - b[0]) * (c[0] - b[0]), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m1; };

function riderShape(hi, B) {
  const k = new Kit(hi), H = (a, b) => (hi ? a : b), M = i => B[i].matrixWorld, W = (i, x, y, z) => v3(x, y, z).applyMatrix4(M(i)), T = M(1);
  // ---- body
  k.bone(1); const n = H(24, 14), ys = hi ? [-0.075, -0.045, -0.01, 0.025, 0.06, 0.095, 0.13, 0.17, 0.22, 0.27, 0.32, 0.365, 0.41, 0.435, 0.46, 0.487, 0.508] : [-0.075, 0.0, 0.08, 0.2, 0.3, 0.38, 0.43, 0.465, 0.508], N = ys.length - 1;
  const hem = q => sm(0.045, -0.075, q.clone().applyMatrix4(inv).y), inv = new THREE.Matrix4().copy(T).invert(), body = (y0, y1, a0, a1, nu, nv, o, mat, x = {}) => k.add(sheet(nu, nv, (u, v) => ({ p: bodyAt(mix(y0, y1, u), mix(a0, a1, v), (typeof o === 'function' ? o(u, v) : o) + (hi ? 0 : 0.007)) }), { out: p => v3(p.x, 0, p.z), ...x }), mat, { m: T });
  k.add(sheet(N, n, (u, v) => ({ p: bodyAt(ys[Math.round(u * N)], v * 6.28318) }), { out: p => v3(p.x, 0, p.z), exact: true, lips: 'u0', t: 0.012, deg: 70 }), 'jacket', { m: T, flex: hem });
  { const e = (y, x, f, b, m2 = H(18, 10)) => Array.from({ length: m2 }, (_, i) => { const a = (i + 0.5) / m2 * 6.28318, C = Math.cos(a), Q = Math.sin(a), r = Math.pow(Math.pow(Math.abs(C), 2.6) + Math.pow(Math.abs(Q), 2.6), -1 / 2.6); return v3(C * r * x, y, Q * r * (Q > 0 ? f : b)); }); k.add(loft([e(-0.13, 0.12, 0.09, 0.115), e(-0.108, 0.155, 0.12, 0.142), e(-0.05, 0.166, 0.128, 0.146), e(0.0, 0.16, 0.12, 0.13)]), 'pants', { m: T }); }
  // the name on the back: what you look at for most of the trip
  k.add(sheet(H(3, 1), H(12, 6), (u, v) => { const x = mix(-0.172, 0.172, v), y = mix(0.352, 0.414, u), w = curveOf(1, y), b = -curveOf(3, y), t = Math.min(0.999, Math.abs(x) / w), z = -b * Math.pow(1 - Math.pow(t, 2.7), 1 / 2.7); return { p: v3(-x, y, z + 0.004 - 0.0065), uv: picUv('back', v, u) }; }, { out: v3(0, 0, -1) }), 'jacket', { m: T, pic: true });
  // reflecting tape, waist, darker panels on shoulders and sides
  body(0.288, 0.312, 3.45, 5.97, 1, H(14, 7), 0.0024, 'tape'); body(-0.002, 0.03, 0, 6.28318, H(2, 1), H(28, 12), 0.0045, 'cloth');
  if (hi) {
    for (const s of [-1, 1]) { const c = s > 0 ? 0 : Math.PI, q = a => c + s * a; body(0.05, 0.36, q(-0.42), q(0.3), 8, 5, 0.0014, 'jacketDark'); body(0.425, 0.478, q(-1.25), q(0.95), 3, 10, 0.0022, 'jacketDark');
      body(0.1, 0.18, q(0.62), q(1.18), 4, 5, (u, v) => 0.011 * sm(0, 0.22, u) * sm(1, 0.8, u) * sm(0, 0.18, v) * sm(1, 0.82, v) + 0.0005, 'jacket'); body(0.166, 0.196, q(0.6), q(1.2), 2, 4, 0.0125, 'jacketDark', { lips: 'u0 u1 v0 v1', t: 0.008 });      // chest pockets with a flap
      k.add(tube(Array.from({ length: 12 }, (_, i) => bodyAt(mix(-0.07, 0.42, i / 11), q(-0.78 + 0.06 * Math.sin(i)), 0.0012)), 0.0021, { seg: 18, sides: 4 }), 'seam', { m: T }); k.add(bbox(0.028, 0.016, 0.006, 0.002), 'plastic', { m: T.clone().multiply(at(bodyAt(0.014, q(-0.62), 0.008), 0, s * -0.95 + (s > 0 ? Math.PI : Math.PI))) }); }
    body(0.04, 0.27, 4.34, 5.085, 8, 6, (u, v) => 0.006 * sm(0, 0.12, u) * sm(1, 0.88, u) * sm(0, 0.15, v) * sm(1, 0.85, v) + 0.0004, 'jacketDark');                                        // back protector under the cloth
    for (const y of [0.09, 0.145, 0.2]) body(y, y + 0.006, 4.4, 5.02, 1, 6, 0.0072, 'seam'); body(-0.055, 0.44, 1.553, 1.588, 12, 1, 0.003, 'plastic'); k.add(bbox(0.007, 0.022, 0.004, 0.0015), 'steel', { m: T.clone().multiply(at(bodyAt(0.42, 1.57, 0.006))) });
  }
  // collar, neck
  k.add(lathe([[0.076, 0.495], [0.086, 0.5], [0.083, 0.54], [0.078, 0.547], [0.071, 0.54], [0.068, 0.5]], H(20, 10), 40), 'jacketDark', { m: T.clone().multiply(at(v3(0, 0, 0.004), 0, 0, 0, [1, 1, 0.94])) }); { const a = W(1, 0, 0.47, 0.005), b = W(2, 0, 0.09, 0); k.add(lathe([[0.066, 0], [0.062, 0.05], [0.066, a.distanceTo(b)]], H(16, 8)), 'cloth', { m: along(a, b), w: p => [2, sm(0.02, 0.1, p.distanceTo(a))] }); }

  // ---- helmet, in the frame of the head bone
  k.bone(2); const h = m => (m ? M(2).clone().multiply(m) : M(2)), R = 0.142, shell = (th, ph, o = 0) => { const st = Math.sin(th), x = st * Math.cos(ph), y = Math.cos(th), z = st * Math.sin(ph), f = Math.max(0, z) * clamp(-0.12 - y * 1.7, 0, 1), b = Math.max(0, -z) * sm(0.2, -0.6, y); return v3(x * (0.935 - 0.06 * f) * (R + o), y * 1.04 * (R + o) + 0.13, z * (1.08 + 0.27 * f + 0.03 * b) * (R + o)); }, port = (th, ph) => { const a = Math.abs(ph - Math.PI / 2) / 1.18, b = Math.abs(th - 1.43) / 0.34; return Math.pow(Math.pow(a, 4) + Math.pow(b, 3), 0.28); };
  k.add(sheet(H(16, 9), H(28, 14), (u, v) => { const th = mix(0.001, 2.5, u), ph = v * 6.28318; return { p: shell(th, ph, hi ? -0.012 * sm(1.03, 0.95, port(th, ph)) : 0) }; }, { out: p => v3(p.x, p.y - 0.13, p.z), lips: 'u1', t: 0.014, deg: 50 }), 'helmet', { m: h() });
  k.add(sheet(H(8, 4), H(20, 8), (u, v) => { const a = (v * 2 - 1), b = (u * 2 - 1), th = 1.43 + b * 0.325 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 5)), 0.4), ph = Math.PI / 2 + a * 1.14; return { p: shell(th, ph, 0.0015 + 0.003 * (1 - a * a)) }; }, { out: v3(0, 0, 1) }), 'visor', { m: h() });
  const peak = (u, v, o = 0) => { const a = (v * 2 - 1), ph = Math.PI / 2 + a * 0.98, p = shell(mix(0.86, 1.06, u) + 0.12 * a * a, ph, 0.006 - o), r = Math.pow(u, 1.2) * (1 - 0.35 * a * a); return v3(p.x * (1 + 0.05 * r), p.y + 0.034 * r + 0.012 * u * (1 - a * a) , p.z + 0.108 * r); };
  k.add(sheet(H(7, 4), H(16, 8), (u, v) => ({ p: peak(u, v) }), { out: v3(0, 1, 0.3), lips: 'u0 u1 v0 v1', t: 0.0045 }), 'helmetGreen', { m: h() }); k.add(sheet(H(5, 3), H(12, 6), (u, v) => ({ p: peak(u, v, 0.0048).add(v3(0, -0.003, 0)) }), { out: v3(0, -1, 0) }), 'plastic', { m: h() });
  // two green stripes over the crown, dark edge below, vents
  for (const s of [-1, 1]) k.add(sheet(H(18, 8), 1, (u, v) => { const t = mix(0.5, -0.98, u), x = s * mix(0.016, 0.034, v), c = shell(Math.abs(t), t > 0 ? Math.PI / 2 : -Math.PI / 2, 0.0012); return { p: v3(x, c.y - 0.6 * x * x / R, c.z) }; }, { out: p => v3(p.x, p.y - 0.13, p.z) }), 'helmetGreen', { m: h() });
  k.add(tube(Array.from({ length: H(24, 12) }, (_, i) => shell(2.49, i / H(24, 12) * 6.28318, 0.001)), 0.0062, { closed: true, seg: H(30, 14), sides: H(5, 3) }), 'rubber', { m: h() });
  if (hi) {
    k.add(tube(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * 6.28318, c = Math.cos(a), q = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(q), 3), -0.28); return shell(1.43 - q * r * 0.345, Math.PI / 2 - c * r * 1.16, 0.0005); }), 0.0034, { closed: true, seg: 34, sides: 4 }), 'rubber', { m: h() });
    for (const s of [-1, 1]) { const p = shell(1.3, Math.PI / 2 - s * 1.36, 0.004); k.add(cyl(0.017, 0.009, 16, 0.014, 0.002), 'plastic', { m: h(at(p, 0, 0, s * -1.5)) }); k.add(cyl(0.006, 0.012, 8), 'steel', { m: h(at(p, 0, 0, s * -1.5)) }); const c = shell(2.03, Math.PI / 2 - s * 0.55, 0.002); k.add(rbox(0.034, 0.011, 0.008, 0.0035, 1), 'plastic', { m: h(at(c, 0.2, s * 0.5)) }); }
    k.add(rbox(0.07, 0.018, 0.016, 0.006, 1), 'plastic', { m: h(at(shell(2.05, Math.PI / 2, 0.001), 0.35)) }); for (const x of [-0.02, 0, 0.02]) k.add(bbox(0.012, 0.008, 0.004, 0.001), 'boltDark', { m: h(at(shell(2.05, Math.PI / 2, 0.009).add(v3(x, 0, 0)), 0.35)) });
    k.add(sheet(4, 10, (u, v) => { const a = v * 2 - 1, th = mix(0.95, 1.22, u), p = shell(th, -Math.PI / 2 + a * 0.62, 0.001 + 0.011 * sm(0, 0.3, u) * (1 - a * a * a * a)); return { p }; }, { out: v3(0, 0.3, -1), lips: 'u1', t: 0.01 }), 'helmet', { m: h() }); k.add(rbox(0.05, 0.008, 0.008, 0.003, 1), 'plastic', { m: h(at(shell(1.27, -Math.PI / 2, 0.003), -0.2)) });
    const e = shell(1.92, -Math.PI / 2, 0.0015); k.add(bbox(0.056, 0.014, 0.002, 0.0008), 'tape', { m: h(at(e, 0.32)) });
  }

  // ---- arms and legs: one sleeve from shoulder to wrist, one trouser leg from hip to ankle
  const limb = (A, E, C, rad, nr, sides, wrinkle) => { const La = A.distanceTo(E), Lb = E.distanceTo(C), L = La + Lb, rings = [], sideV = E.clone().sub(A).cross(C.clone().sub(E)).normalize(); for (let i = 0; i <= nr; i++) { const q = i / nr * L, b = 0.055, f = clamp((q - La + b) / (2 * b), 0, 1), pa = A.clone().lerp(E, Math.min(q, La) / La), pb = E.clone().lerp(C, Math.max(0, q - La) / Lb), p = q < La ? pa : pb, da = E.clone().sub(A).normalize(), db = C.clone().sub(E).normalize(), dir = da.clone().lerp(db, sm(0, 1, f)).normalize(), out = dir.clone().cross(sideV).normalize(); if (f > 0 && f < 1) { const o = b * f * (1 - f) * 0.9 * (1 - da.dot(db)); p.addScaledVector(da.clone().sub(db).normalize(), -o); } const [r, wide] = rad(q / L, q - La); rings.push(Array.from({ length: sides }, (_, j) => { const a = j / sides * 6.28318, c = Math.cos(a), s2 = Math.sin(a), fold = wrinkle ? wrinkle(q - La, a, q / L) : 0; return p.clone().addScaledVector(out, c * (r + fold)).addScaledVector(sideV, s2 * (r * wide + fold)); })); } return loft(rings, { deg: 75, caps: false }); };
  const near = (p, X, dir) => d.copy(p).sub(X).dot(dir);
  for (const s of [-1, 1]) {
    const b = S[s], A = W(b, 0, 0, 0), E = W(b + 1, 0, 0, 0), G = W(b + 4, 0, 0, 0), da = E.clone().sub(A).normalize(), db = G.clone().sub(E).normalize(), bi = da.clone().add(db).normalize(), C = E.clone().lerp(G, 0.8), x = v3(s, 0, 0);
    const armW = p => (near(p, A, da) < 0.13 ? [1, 1 - sm(0.0, 0.11, near(p, A, da))] : [b + 1, sm(-0.055, 0.055, near(p, E, bi))]);
    k.bone(b).add(limb(A.clone().addScaledVector(da, -0.058), E, C, (t, q) => [Math.sqrt(1 - Math.pow(clamp(1 - (q + 0.361) / 0.075, 0, 0.98), 2)) * curve([[0, 0.07], [0.12, 0.072], [0.3, 0.065], [0.55, 0.0575], [0.7, 0.0565], [0.92, 0.047], [1, 0.0445]], t), 1.04], H(17, 9), H(12, 7), hi ? (q, a, t) => 0.0032 * Math.sin(q * 150 + Math.cos(a) * 2.2) * sm(0.13, 0.02, Math.abs(q)) * (0.55 - 0.45 * Math.cos(a)) + 0.0025 * Math.sin(q * 95 + a * 2) * sm(0.62, 0.78, t) : null), 'jacket', { w: armW });
    { const q = A.clone().lerp(E, 0.5); k.add(lathe([[0.0655, 0], [0.0695, 0.0015], [0.0688, 0.0225], [0.0645, 0.024]], H(16, 9)), 'tape', { m: along(q, E), w: armW }); }
    if (hi) {
      // elbow and shoulder pads lie on the sleeve
      const pad = (P0, n0, u0, w0, h0, mat, wf) => k.add(sheet(4, 8, (u, v) => { const r = u, a = v * 6.28318, m2 = Math.pow(r, 0.8); return { p: P0.clone().addScaledVector(u0, Math.cos(a) * m2 * h0).addScaledVector(w0.v, Math.sin(a) * m2 * w0.w).addScaledVector(n0, 0.011 * (1 - Math.pow(r, 3)) - w0.c * m2 * m2 * Math.pow(Math.sin(a), 2) - drop(Math.cos(a) * m2 * h0, w0.ta) + 0.002) }; }, { out: n0 }), mat, { w: wf });
      const eo = da.clone().sub(db).normalize(), sv = bi.clone().cross(eo).normalize(); pad(E.clone().addScaledVector(eo, 0.054), eo, bi, { v: sv, w: 0.043, c: 0.022, ta: Math.tan(Math.acos(clamp(da.dot(db), -1, 1)) / 2) }, 0.06, 'jacketDark', armW); const up = v3(s * 0.55, 0.8, -0.1).addScaledVector(da, -v3(s * 0.55, 0.8, -0.1).dot(da)).normalize(); pad(A.clone().addScaledVector(da, 0.055).addScaledVector(up, 0.0655), up, da, { v: da.clone().cross(up), w: 0.05, c: 0.026, ta: 0.06 }, 0.062, 'jacketDark', armW);
      k.bone(b + 1); const cuff = E.clone().lerp(G, 0.72); k.add(lathe([[0.049, 0], [0.0525, 0.002], [0.0515, 0.017], [0.048, 0.019]], 16), 'cloth', { m: along(cuff, G) }); k.add(bbox(0.03, 0.014, 0.005, 0.0015), 'plastic', { m: along(cuff, G).multiply(at(v3(0, 0.0095, 0.052))) });
    }
    // glove: gauntlet, back of the hand, fingers round the grip
    const g0 = E.clone().lerp(G, 0.745), hd = p => [b + 4, sm(0.0, 0.075, near(p, g0, db))]; k.bone(b + 1); const bk = v3(0, 1, 0).addScaledVector(db, -db.y).normalize(), hr = (t, w, th, lift) => { const c = E.clone().lerp(G, t).addScaledVector(bk, lift); const m2 = H(12, 7); return Array.from({ length: m2 }, (_, i) => { const a = i / m2 * 6.28318, C2 = Math.cos(a), S2 = Math.sin(a), r = Math.pow(Math.pow(Math.abs(C2), 2.8) + Math.pow(Math.abs(S2), 2.8), -1 / 2.8); return c.clone().addScaledVector(x, C2 * r * w).addScaledVector(bk, S2 * r * th); }); };
    k.add(loft([hr(0.735, H(0.046, 0.038), H(0.043, 0.035), 0), hr(0.76, H(0.0465, 0.039), H(0.043, 0.036), 0.001), hr(0.83, 0.036, 0.031, 0.003), hr(0.89, 0.041, 0.026, 0.011), hr(0.96, 0.047, 0.021, 0.019), hr(1.02, 0.046, 0.014, 0.021)], { deg: 60 }), 'glove', { w: hd });
    k.bone(b + 4); const hm = M(b + 4), gc = [-0.012, 0.0], arc = (cx, r, a0, a1, sk = 0) => Array.from({ length: 6 }, (_, i) => { const a = mix(a0, a1, i / 5); return v3(cx + sk * i / 5, gc[0] + Math.sin(a) * r, gc[1] + Math.cos(a) * r); });
    if (hi) { for (let i = 0; i < 4; i++) { const cx = s * (-0.033 + i * 0.022), r = 0.0305 - Math.abs(i - 1.3) * 0.0008; k.add(tube(arc(cx, r, 1.75, -2.3), t => 0.0108 - 0.0022 * t, { seg: 7, sides: 5 }), 'glove', { m: hm }); k.add(ball(1, 6, 4), 'pad', { m: hm.clone().multiply(at(v3(cx, gc[0] + 0.0385, 0.007), 0, 0, 0, [0.0095, 0.006, 0.0125])) }); } k.add(tube(arc(s * -0.055, 0.03, 2.4, 4.6, s * 0.03), t => 0.0118 - 0.0025 * t, { seg: 6, sides: 5 }), 'glove', { m: hm }); k.add(bbox(0.036, 0.004, 0.016, 0.0015), 'pad', { m: along(E.clone().lerp(G, 0.815).addScaledVector(bk, 0.036), E.clone().lerp(G, 0.85).addScaledVector(bk, 0.039)).multiply(at(v3(0, 0, 0), Math.PI / 2)), bone: b + 1 }); }
    else k.add(tube(arc(0, 0.031, 1.9, -2.1), 0.0135, { seg: 5, sides: 5 }), 'glove', { m: hm.clone().multiply(at(v3(0, 0, 0), 0, 0, 0, [3.4, 1, 1])) });

    // leg
    const L0 = W(b + 2, 0, 0, 0), Kn = W(b + 3, 0, 0, 0), An = W(b + 3, 0, 0.33, 0), dl = Kn.clone().sub(L0).normalize(), ds = An.clone().sub(Kn).normalize(), bk2 = dl.clone().add(ds).normalize(), legW = p => (near(p, L0, dl) < 0.2 && near(p, Kn, bk2) < 0 ? [1, 1 - sm(-0.01, 0.17, near(p, L0, dl))] : [b + 3, sm(-0.065, 0.065, near(p, Kn, bk2))]);
    k.bone(b + 2).add(limb(L0.clone().addScaledVector(dl, -0.05), Kn, An, (t, q) => [Math.sqrt(1 - Math.pow(clamp(1 - (q + 0.473) / 0.08, 0, 0.97), 2)) * curve([[0, 0.088], [0.12, 0.094], [0.35, 0.084], [0.58, 0.072], [0.72, 0.07], [0.9, 0.056], [1, 0.052]], t), 0.98], H(17, 9), H(12, 7), hi ? (q, a, t) => 0.004 * Math.sin(q * 120 + Math.cos(a) * 2) * sm(0.15, 0.03, Math.abs(q)) * (0.6 + 0.4 * Math.cos(a)) + 0.003 * Math.sin(q * 70 + a * 2) * sm(0.7, 0.85, t) : null), 'pants', { w: legW });
    { const kf = dl.clone().sub(ds).normalize(), kv = bk2.clone().cross(kf).normalize(), ta = Math.tan(Math.acos(clamp(dl.dot(ds), -1, 1)) / 2), c = Kn.clone().addScaledVector(kf, 0.0625); k.add(sheet(H(6, 3), H(12, 7), (u, v) => { const a = v * 6.28318, m2 = Math.pow(u, 0.8), C2 = Math.cos(a), S2 = Math.sin(a), r = Math.pow(Math.pow(Math.abs(C2), 3) + Math.pow(Math.abs(S2), 3), -1 / 3) * m2; return { p: c.clone().addScaledVector(bk2, C2 * r * 0.08).addScaledVector(kv, S2 * r * 0.054).addScaledVector(kf, 0.013 * (1 - u * u * u * u) - 0.027 * r * r * S2 * S2 - drop(C2 * r * 0.08, ta) + 0.001) }; }, { out: kf, lips: '', t: 0.004 }), 'pad', { w: legW });
      if (hi) { for (const o of [-0.04, 0.05]) k.add(new THREE.TorusGeometry(0.0725 - o * 0.06, 0.005, 4, 14), 'cloth', { m: along(Kn.clone().addScaledVector(o < 0 ? dl : ds, Math.abs(o) * (o < 0 ? -1 : 1)), Kn.clone().addScaledVector(o < 0 ? dl : ds, 1)).multiply(at(v3(0, 0, 0), Math.PI / 2, 0, 0, [1, 1, 2])), w: legW }); for (const o of [-0.03, 0, 0.03]) k.add(tube([-1, -0.5, 0, 0.5, 1].map(q => c.clone().addScaledVector(bk2, o).addScaledVector(kv, q * 0.034).addScaledVector(kf, 0.0145 - 0.0115 * q * q - drop(o, ta))), 0.0025, { seg: 8, sides: 4 }), 'seam', { w: legW });
        const pk = L0.clone().addScaledVector(dl, 0.2).addScaledVector(x, 0.083); k.add(rbox(0.012, 0.11, 0.085, 0.005, 1), 'pants', { m: along(pk, pk.clone().add(dl)).multiply(at(v3(0, 0, 0))), w: legW }); } }
    // boot
    k.bone(b + 5); const bm = M(b + 5), o2 = (y, zc, w, f) => { const m2 = H(14, 8); return Array.from({ length: m2 }, (_, i) => { const a = i / m2 * 6.28318; return v3(Math.cos(a) * w, y, zc + Math.sin(a) * f); }); }; k.add(loft([o2(0.27, -0.034, 0.063, 0.068), o2(0.262, -0.034, 0.067, 0.072), o2(0.2, -0.035, 0.061, 0.065), o2(0.13, -0.037, 0.051, 0.057), o2(0.08, -0.035, 0.05, 0.062), o2(0.03, -0.02, 0.05, 0.075), o2(-0.004, -0.018, 0.051, 0.078)], { deg: 60 }), 'boot', { m: bm });
    const ft = [[-0.09, 0.036, 0.034, 0.05], [-0.06, 0.044, 0.05, 0.052], [0.0, 0.045, 0.052, 0.054], [0.05, 0.047, 0.047, 0.05], [0.1, 0.05, 0.038, 0.043], [0.145, 0.047, 0.032, 0.037], [0.175, 0.037, 0.026, 0.032], [0.19, 0.02, 0.016, 0.027]]; k.add(loft((hi ? ft : ft.filter((_, i) => i % 2 === 0 || i === 7)).map(([z, w, hh, c]) => { const m2 = H(12, 7); return Array.from({ length: m2 }, (_, i) => { const a = i / m2 * 6.28318; return v3(Math.cos(a) * w, c - 0.02 + Math.sin(a) * hh * (Math.sin(a) < 0 ? 0.75 : 1), z); }); }), { deg: 60 }), 'boot', { m: bm });
    const sole = [[-0.096, 0.03], [-0.06, 0.047], [0, 0.044], [0.05, 0.05], [0.11, 0.054], [0.16, 0.046], [0.194, 0.022]]; k.add(loft([-0.021, -0.006].map((y, j) => [...sole.map(([z, w]) => v3(w + j * 0.001, y, z)), ...sole.slice().reverse().map(([z, w]) => v3(-w - j * 0.001, y, z))]), { deg: 30 }), 'sole', { m: bm });
    if (hi) { for (let i = 0; i < 8; i++) if (i !== 3) k.add(bbox(0.082 - Math.abs(i - 4) * 0.004, 0.008, 0.016, 0.002), 'sole', { m: bm.clone().multiply(at(v3(0, -0.024, -0.075 + i * 0.033))) }); for (const [y, z, r] of [[0.226, 0.033, 0.066], [0.165, 0.024, 0.058], [0.108, 0.026, 0.053]]) { k.add(sheet(1, 10, (u, v) => { const a = mix(-0.5, 3.64, v); return { p: v3(Math.cos(a) * (r + 0.002), y - 0.008 + u * 0.017, -0.035 + Math.sin(a) * (r + 0.007)) }; }, { out: p => v3(p.x, 0, p.z + 0.035), lips: 'u0 u1 v0 v1', t: 0.003 }), 'pad', { m: bm }); k.add(bbox(0.007, 0.022, 0.03, 0.002), 'steel', { m: bm.clone().multiply(at(v3(s * (r + 0.003), y, -0.02), 0, s * -0.25)) }); }
      k.add(sheet(6, 6, (u, v) => { const a = mix(0.75, 2.4, v), y = mix(0.09, 0.255, u); return { p: v3(Math.cos(a) * curve([[0.08, 0.052], [0.27, 0.069]], y), y, -0.035 + Math.sin(a) * (curve([[0.08, 0.066], [0.13, 0.061], [0.27, 0.0745]], y) + 0.003)) }; }, { out: v3(0, 0, 1), lips: 'u0 u1 v0 v1', t: 0.004 }), 'pad', { m: bm }); k.add(rbox(0.07, 0.018, 0.05, 0.008, 2), 'pad', { m: bm.clone().multiply(at(v3(0, 0.063, 0.115), 0.28)) }); }
  }
  return k;
}

const HOME = { ...KINDS.transalp.places, head: KINDS.transalp.head, axis: KINDS.transalp.axis }, shapes = {};           // the pose the skin is made in, and the skins: the same for every bike
export function makeRider({ jacket = '#8a3b2e', quality = null, places = null } = {}) {
  let P = HOME;
  const group = new THREE.Group(), B = Array.from({ length: 15 }, () => new THREE.Bone()), [root, torso, head] = B; for (const b of B) if (b !== root) root.add(b); group.add(root);
  const dirt = new Dirt(0.1, 0.8), colour = new THREE.Color(jacket); let level = null, mesh = null, skin = null, skeleton = null, ride = null;
  const build = q => { if (q === level) return; if (mesh) { group.remove(mesh); mesh.geometry.dispose(); skin.dispose(); } level = q; const hi = q; if (!shapes[hi]) { fineness(hi === 'mid' ? 0.56 : 1); shapes[hi] = riderShape(hi !== 'low', ride); fineness(1); } const shape = h => shapes[h]; if (!shapes[hi].baked) { shapes[hi].bakeShade([], 0.17); shapes[hi].baked = true; } skin = makeSkin(q); skin.userData.u.uJacket.value = colour; mesh = twoInOne(shape(hi), shape('low'), skin, skeleton); group.add(mesh); R.tris = { solid: shapes[hi].tris, shadow: shapes.low.tris }; };
  const hip = v3(0, 0, 0), A = v3(0, 0, 0), E = v3(0, 0, 0), M = v3(0, 0, 0), pole = v3(0, 0, 0), grip = v3(0, 0, 0), foot = v3(0, 0, 0), up2 = v3(0, 0, 0), G2 = [v3(0, 0, 0), v3(0, 0, 0)]; let look = 0, hang = 0, stand = 0, down = 0, sit = 0, tuck = 0, kick = 0, t = 0, seatY = null, ry = 0, rv = 0, tipS = 0, vS = 0, foothold = 1, jolt = 0;
  const ramp = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, lim = (v, a) => Math.max(-a, Math.min(a, v));
  const R = {
    group,
    // pose: { steer, lean, speed, grounded, brake, slide, y (height of the bike), pitch, sink (how far the seat is pressed down) and where the springs tip the
    // body comes from group.rotation.x), stand 0..1 (how far off the seat), shake 0..1 (how rough it feels), chatter (the quick part of y, m), side (how
    // steeply the ground beside the bike rises to its left, m per m: for the foot that holds the bike up) }. Without stand: grounded and rough decide.
    // Off the seat the legs are the spring: the bike jumps about below, hips and head stay calm, knees and elbows make up the difference.
    // Into a bend: hips slide to the inside, knee and shoulder out, eyes on the exit. Braking: sits up. Fast: tucks in. In the air: stands on the
    // pegs. Slow and very sideways: the inside foot comes off the peg. The body has its own soft spring on the seat.
    update(pose, dt = 0) {
      const ease = r => (dt > 0 ? 1 - Math.exp(-r * dt) : 1), sp = Math.abs(pose.speed || 0), lean = pose.lean || 0, air = pose.grounded === false; t += dt; if (skeleton && !level) build('high'); if (skin) { const u = skin.userData.u; if (dt > 0) dirt.step(pose, dt, U.uWet.value, u); u.uClock.value = t % 1000; u.uFlap.value = 0.0055 * ramp(4, 30, sp); }
      look += ((pose.steer || 0) - look) * ease(6); hang += (lim(lean / 0.62, 1) * ramp(3, 10, sp) - hang) * ease(7); sit += ((pose.brake || 0) * ramp(2, 9, sp) - sit) * ease(7); tuck += (ramp(24, 42, sp) * (1 - 0.8 * (pose.brake || 0)) - tuck) * ease(2.5);
      if (pose.stand !== undefined) stand += (pose.stand - stand) * ease(16); else stand += ((air ? 1 : pose.rough || 0) - stand) * ease(air ? 9 : 6); down += ((sp < 0.6 ? 1 : 0) - down) * ease(9); kick += (ramp(0.24, 0.45, Math.abs(pose.slide || 0)) * ramp(3, 6, sp) * (1 - ramp(15, 21, sp)) * (air ? 0 : 1) - kick) * ease(8);
      const h = (pose.y || 0) - (pose.sink || 0), calm = h + ((pose.sink || 0) - (pose.chatter || 0)) * (0.5 + 0.45 * stand); if (dt > 0 && seatY !== null) { const d = Math.min(dt, 0.034), v = (calm - seatY) / dt; if (Math.abs(v) > 25) { ry = calm; rv = vS = 0; } else { vS += (v - vS) * ease(5); const n = d > 0.012 ? 2 : 1, e = d / n; for (let i = 0; i < n; i++) { rv += ((calm - ry) * (190 - 130 * stand) + (v - rv) * (9 - 7 * stand) + (vS - rv) * (6 + 2 * stand)) * e; ry += rv * e; } } } else { ry = calm; rv = 0; } seatY = calm; let off = ry - h; const deep = 0.09 + 0.07 * stand; if (off < -deep || off > 0.13) { off = Math.max(-deep, Math.min(0.13, off)); ry = h + off; }
      const nose = (pose.pitch || 0) - group.rotation.x; tipS += (nose - tipS) * ease(3.2); const quick = lim(nose - tipS, 0.3), keep = quick * (0.35 + 0.5 * stand); jolt += ((dt > 0 ? pose.shake || 0 : 0) - jolt) * ease(10); const J = jolt * (Math.sin(t * 41) + 0.6 * Math.sin(t * 27.3 + 1)) * 0.5;
      const H = Math.abs(hang), fl = ramp(28, 44, sp) * 0.008, crouch = Math.max(0, -off);
      hip.copy(P.seat); hip.y += 0.105 + stand * 0.13 - H * 0.02 + off * (0.55 + 0.45 * stand); hip.z += stand * 0.05 - sit * 0.05 - tuck * 0.05; hip.x = -hang * 0.125; hip.y += J * 0.004; if (hip.y < P.seat.y + 0.07) hip.y = P.seat.y + 0.07;
      // standing still: one foot flat on the ground. On a slope the one that is uphill, else the left. The higher the seat, the further the hips slide over.
      const side = pose.side || 0, slope = Math.atan(side) - lean, rise = Math.tan(lim(slope, 0.5)); if (down < 0.3) foothold = rise < -0.1 ? -1 : 1;
      const f = foothold, fx = f * (P.peg.x + 0.16), fz = P.peg.z + 0.09, fy = 0.026 + fx * rise; let tilt = 0, heel = 0;
      if (down > 0.01) { hip.y -= 0.03 * down; const need = Math.hypot(hip.x * 0.85 + f * 0.09 - fx, hip.y - 0.24 - fy, hip.z + 0.05 - fz) - 0.705; if (need > 0) { hip.x += f * Math.min(0.1, need * 1.6) * down; tilt = Math.min(0.05, need * 0.8) * down; heel = lim(Math.max(0, need - 0.075) * 1.2, 0.09) * down; } }
      torso.position.copy(hip); torso.rotation.set(0.2 + stand * 0.24 + tuck * 0.26 - sit * 0.17 + H * 0.08 + crouch * 1.6 + keep + Math.sin(t * 27) * fl + J * 0.012, -hang * 0.17 - look * 0.05, hang * 0.15 + f * tilt * 2.4 + Math.sin(t * 33) * fl);
      const bar = barAngle(pose); for (const s of [-1, 1]) G2[s > 0 ? 1 : 0].copy(P.grip).setX(s * P.grip.x).sub(P.head).applyAxisAngle(P.axis, bar).add(P.head);
      // arms are only so long: where they would let go of the bars, the body follows the hands
      for (let k = 0; k < 4; k++) { torso.updateMatrix(); for (const s of [-1, 1]) { A.set(s * 0.2, 0.42, 0.01).applyMatrix4(torso.matrix); grip.copy(G2[s > 0 ? 1 : 0]).sub(A); const l = grip.length(); if (l > 0.575) torso.position.addScaledVector(grip, 0.8 * (1 - 0.575 / l)); } } torso.updateMatrix(); hip.copy(torso.position);
      up2.set(0, 0.52, 0.03).applyMatrix4(torso.matrix); head.position.copy(up2); head.rotation.set(0.05 - tuck * 0.05 + stand * 0.04 + crouch * 0.6 + quick * 0.9 + J * 0.004, -hang * 0.46 - look * 0.25, -lean * 0.5);   // the head stays nearly level and looks into the bend
      for (const s of [-1, 1]) {
        const b = S[s], inn = Math.max(0, -s * hang); A.set(s * 0.2, 0.42, 0.01).applyMatrix4(torso.matrix);       // inn: this is the side of the bend
        grip.copy(G2[s > 0 ? 1 : 0]);
        pole.set(s * (0.9 + 0.5 * tuck + 0.5 * stand), -0.55 + 0.35 * inn + 0.45 * stand, -0.35); joint(M, A, grip, 0.3, 0.29, pole); aim(B[b], A, M); aim(B[b + 1], M, grip); B[b + 4].position.copy(grip); B[b + 4].rotation.set(0.25, 0, 0); R.reach = Math.max(R.reach || 0, A.distanceTo(grip));
        A.set(hip.x * 0.85 + s * 0.09, hip.y - 0.02 - (s === f ? tilt : -0.3 * tilt), hip.z + 0.02); foot.set(s * (P.peg.x + 0.05), P.peg.y + 0.035, P.peg.z - 0.03); let toe = 0, roll = 0;
        if (s === f && down > 0.01) { foot.x += (fx - foot.x) * down; foot.y += (fy + heel - foot.y) * down; foot.z += (fz - foot.z) * down; toe = heel * 5; roll = slope * down; }
        const out = kick * (-s * (Math.abs(lean) > 0.05 ? lean : -(pose.slide || 0)) > 0 ? 1 : 0); if (out > 0.01) { const x = 0.5; foot.x += (s * x - foot.x) * out; foot.y += (x * Math.tan(Math.min(0.75, Math.abs(lean))) + 0.09 - foot.y) * out; foot.z += 0.42 * out; toe = -0.3 * out; }
        B[b + 5].rotation.set(toe, s * (0.05 + 0.3 * inn), roll); E.set(0, 0.22, -0.03).applyEuler(B[b + 5].rotation).add(foot);
        { const l = A.distanceTo(E); if (l > 0.742) { grip.copy(A).sub(E).multiplyScalar(1 - 0.742 / l); E.add(grip); foot.add(grip); } R.leg = Math.max(R.leg || 0, l); }       // a leg is only so long: the foot comes along before the knee comes apart
        pole.set(s * (0.35 + 1.5 * inn + 0.5 * out + 0.25 * stand), 0.1 + 0.25 * inn, 1); joint(M, A, E, 0.42, 0.33, pole); aim(B[b + 2], A, M); aim(B[b + 3], M, E); B[b + 5].position.copy(foot);
      }
    },
    setQuality(q) { build(q === 'low' || q === 'mid' ? q : 'high'); },
    setLook({ jacket: c } = {}) { if (c) { colour.set(c); const l = colour.r * 0.3 + colour.g * 0.6 + colour.b * 0.1; if (l < 0.09) colour.addScalar((0.09 - l) * 0.4); } },
    setPlaces(p) { P = { ...HOME, ...p }; },                                          // sit on another bike: bike.places
    dirt, tris: {}, dispose() { if (mesh) { mesh.geometry.dispose(); skin.dispose(); skeleton.dispose(); } },
  };
  // the riding pose is the pose the skin is made in
  R.update({ speed: 12 }, 0); group.updateMatrixWorld(true); skeleton = new THREE.Skeleton(B); ride = B.map(b => ({ matrixWorld: b.matrixWorld.clone() })); shapes.low ||= riderShape(false, ride);
  if (places) { P = { ...HOME, ...places }; seatY = null; R.update({ speed: 12 }, 0); }
  if (quality) build(quality); return R;
}
