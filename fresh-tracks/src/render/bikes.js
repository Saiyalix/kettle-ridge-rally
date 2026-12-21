// Bike and rider models, built from simple shapes. Owner: graphics.
// Local axes: x = forward, y = up, z = right. Wheels are separate so they can spin; the front end turns
// with the steering. The player's colour paints the main panels and the helmet.

import * as THREE from 'three';
import { mergeParts, softDot } from './util.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const P = (geo, color, o = {}) => ({ geo, color, ...o });

// Each model: wheels [{ x, r, w, studs }], ski / track flags, body parts (colours: 'paint', 'trim', 'accent' or a hex)
const BUILDS = {
  icer: {   // studded ice racer: long, low, no brakes, spiky tyres
    wheels: [{ x: 0.74, r: 0.31, w: 0.09, studs: true }, { x: -0.72, r: 0.32, w: 0.11, studs: true }],
    seatY: 0.86, bar: [0.42, 1.0],
    body: () => [
      P(box(0.9, 0.16, 0.12), 'trim', { x: -0.05, y: 0.55 }),
      P(box(0.6, 0.28, 0.3), 'paint', { x: 0.12, y: 0.82 }),              // tank
      P(box(0.55, 0.08, 0.26), 0x15151a, { x: -0.32, y: 0.9 }),            // seat
      P(box(0.42, 0.22, 0.24), 'paint', { x: -0.62, y: 0.86, rz: 0.15 }),  // tail
      P(box(0.34, 0.3, 0.26), 0x2e2e34, { x: -0.05, y: 0.52 }),            // engine
      P(cyl(0.05, 0.05, 0.6, 6), 0xb9b9c0, { x: -0.45, y: 0.5, rz: 1.35 }),// exhaust
      P(box(0.04, 0.22, 0.3), 'accent', { x: 0.62, y: 0.95 }),              // number plate
    ],
  },
  snowbike: {   // a ski at the front, a track at the back
    ski: true, track: true, wheels: [], seatY: 0.92, bar: [0.42, 1.08],
    body: () => [
      P(box(1.1, 0.3, 0.34), 'trim', { x: -0.55, y: 0.32 }),               // track housing
      P(box(1.14, 0.08, 0.36), 0x111114, { x: -0.55, y: 0.15 }),            // track belt
      P(box(0.7, 0.32, 0.32), 'paint', { x: 0.05, y: 0.82 }),
      P(box(0.6, 0.1, 0.28), 0x15151a, { x: -0.4, y: 0.98 }),
      P(box(0.42, 0.24, 0.28), 'paint', { x: -0.78, y: 0.86, rz: 0.2 }),
      P(box(0.34, 0.36, 0.3), 0x2e2e34, { x: -0.05, y: 0.52 }),
      P(box(0.05, 0.26, 0.34), 'accent', { x: 0.5, y: 1.0 }),
    ],
  },
  superbike: {   // full fairing, low screen
    wheels: [{ x: 0.72, r: 0.31, w: 0.13 }, { x: -0.7, r: 0.32, w: 0.19 }],
    seatY: 0.8, bar: [0.48, 0.86],
    body: () => [
      P(box(1.0, 0.42, 0.34), 'paint', { x: 0.18, y: 0.66 }),              // fairing
      P(box(0.46, 0.2, 0.36), 'paint', { x: 0.62, y: 0.74, rz: -0.35 }),   // nose
      P(box(0.22, 0.16, 0.3), 0x99ccee, { x: 0.52, y: 0.95, rz: -0.6 }),   // screen
      P(box(0.6, 0.2, 0.32), 'paint', { x: 0.05, y: 0.92 }),               // tank
      P(box(0.5, 0.08, 0.26), 0x15151a, { x: -0.32, y: 0.86 }),
      P(box(0.5, 0.2, 0.22), 'paint', { x: -0.62, y: 0.88, rz: 0.22 }),    // tail
      P(box(0.3, 0.12, 0.36), 'accent', { x: 0.26, y: 0.5 }),              // belly stripe
      P(cyl(0.06, 0.07, 0.45, 8), 0xb9b9c0, { x: -0.52, y: 0.62, rz: 1.25 }),
    ],
  },
  supermoto: {   // tall and slim, beak-less, high front mudguard
    wheels: [{ x: 0.74, r: 0.3, w: 0.11 }, { x: -0.7, r: 0.3, w: 0.15 }],
    seatY: 0.95, bar: [0.42, 1.12],
    body: () => [
      P(box(0.54, 0.24, 0.26), 'paint', { x: 0.14, y: 0.92 }),
      P(box(0.8, 0.07, 0.24), 0x15151a, { x: -0.25, y: 1.02, rz: 0.04 }),
      P(box(0.5, 0.12, 0.22), 'paint', { x: -0.62, y: 1.0, rz: 0.12 }),
      P(box(0.3, 0.3, 0.22), 0x2e2e34, { x: -0.02, y: 0.58 }),
      P(box(0.42, 0.05, 0.2), 'accent', { x: 0.74, y: 0.66 }),              // front mudguard
      P(box(0.05, 0.24, 0.24), 'accent', { x: 0.52, y: 1.06 }),
      P(cyl(0.05, 0.06, 0.5, 6), 0xb9b9c0, { x: -0.5, y: 0.82, rz: 1.1 }),
    ],
  },
  rally: {   // rally raid: navigation tower, big tanks, twin lights
    wheels: [{ x: 0.76, r: 0.34, w: 0.11 }, { x: -0.72, r: 0.33, w: 0.14 }],
    seatY: 1.0, bar: [0.44, 1.16],
    body: () => [
      P(box(0.7, 0.36, 0.44), 'paint', { x: 0.1, y: 0.86 }),               // big tanks
      P(box(0.3, 0.42, 0.34), 'paint', { x: 0.52, y: 1.06, rz: -0.18 }),   // tower fairing
      P(box(0.1, 0.22, 0.28), 0x99ccee, { x: 0.66, y: 1.32, rz: -0.25 }),  // screen
      P(box(0.04, 0.09, 0.09), 0xfff6d8, { x: 0.69, y: 1.02, z: -0.08 }), P(box(0.04, 0.09, 0.09), 0xfff6d8, { x: 0.69, y: 1.02, z: 0.08 }),
      P(box(0.7, 0.08, 0.26), 0x15151a, { x: -0.3, y: 1.08 }),
      P(box(0.42, 0.16, 0.3), 'trim', { x: -0.68, y: 1.0 }),               // rear tank / rack
      P(box(0.34, 0.32, 0.26), 0x2e2e34, { x: -0.05, y: 0.58 }),
      P(box(0.44, 0.05, 0.2), 'accent', { x: 0.78, y: 0.72 }),
      P(cyl(0.06, 0.07, 0.5, 8), 0xb9b9c0, { x: -0.5, y: 0.8, rz: 1.2 }),
    ],
  },
  mx: {   // motocross: minimal, high fenders, number boards
    wheels: [{ x: 0.78, r: 0.35, w: 0.09 }, { x: -0.7, r: 0.33, w: 0.12 }],
    seatY: 1.0, bar: [0.44, 1.18],
    body: () => [
      P(box(0.46, 0.22, 0.26), 'paint', { x: 0.12, y: 0.95 }),
      P(box(0.9, 0.06, 0.22), 0x15151a, { x: -0.25, y: 1.06, rz: 0.04 }),
      P(box(0.56, 0.06, 0.2), 'paint', { x: -0.74, y: 1.06, rz: 0.22 }),   // rear fender
      P(box(0.46, 0.05, 0.2), 'accent', { x: 0.82, y: 0.86, rz: -0.1 }),   // front fender
      P(box(0.04, 0.24, 0.26), 'accent', { x: 0.54, y: 1.08 }),            // number board
      P(box(0.28, 0.3, 0.2), 0x2e2e34, { x: -0.02, y: 0.6 }),
      P(cyl(0.045, 0.05, 0.55, 6), 0xb9b9c0, { x: -0.5, y: 0.86, rz: 1.1 }),
    ],
  },
  rover: {   // fat balloon tyres, battery box, antenna
    wheels: [{ x: 0.74, r: 0.38, w: 0.3, fat: true }, { x: -0.72, r: 0.38, w: 0.32, fat: true }],
    seatY: 0.98, bar: [0.42, 1.12],
    body: () => [
      P(box(0.8, 0.4, 0.42), 'trim', { x: 0.0, y: 0.72 }),                 // battery
      P(box(0.62, 0.14, 0.44), 'paint', { x: 0.08, y: 0.98 }),
      P(box(0.6, 0.08, 0.28), 0x15151a, { x: -0.34, y: 1.07 }),
      P(box(0.36, 0.24, 0.36), 'paint', { x: -0.66, y: 0.95 }),
      P(cyl(0.012, 0.012, 1.1, 4), 0xd8d8d8, { x: -0.8, y: 1.6, rz: 0.1 }),
      P(box(0.06, 0.06, 0.06), 'accent', { x: -0.86, y: 2.15 }),
      P(box(0.04, 0.1, 0.34), 'accent', { x: 0.43, y: 0.78 }),
    ],
  },
  hover: {   // no wheels: a sleek hull on glowing pads
    hover: true, wheels: [], seatY: 0.95, bar: [0.5, 1.06],
    body: () => [
      P(box(1.7, 0.26, 0.5), 'paint', { x: 0.0, y: 0.6 }),
      P(box(0.6, 0.18, 0.46), 'paint', { x: 0.8, y: 0.68, rz: -0.3 }),
      P(box(0.5, 0.2, 0.42), 'trim', { x: 0.1, y: 0.82 }),
      P(box(0.7, 0.08, 0.3), 0x15151a, { x: -0.32, y: 0.9 }),
      P(box(0.14, 0.12, 0.34), 0x99ccee, { x: 0.62, y: 0.92, rz: -0.5 }),
      P(box(1.5, 0.05, 0.54), 'accent', { x: -0.05, y: 0.46 }),
      P(cyl(0.14, 0.18, 0.12, 12), 0x30343c, { x: 0.6, y: 0.42 }), P(cyl(0.14, 0.18, 0.12, 12), 0x30343c, { x: -0.6, y: 0.42 }),
    ],
  },
};

const tyreCache = new Map();
function wheelMesh(w, trim) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(w.r - w.w * 0.5, w.fat ? w.w * 0.55 : w.w * 0.5, 8, 18),
    new THREE.MeshLambertMaterial({ color: 0x1b1b1e }));
  if (w.fat) tyre.scale.set(1, 1, 1.25);
  g.add(tyre);
  const rim = new THREE.Mesh(cyl(w.r * 0.62, w.r * 0.62, w.w * 0.7, 12), new THREE.MeshLambertMaterial({ color: trim }));
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(box(w.r * 1.1, 0.05, 0.02), new THREE.MeshLambertMaterial({ color: 0x777b84 }));   // spokes show the spin
  hub.position.z = w.w * 0.36; g.add(hub);
  const hub2 = hub.clone(); hub2.rotation.z = Math.PI / 2; g.add(hub2);
  if (w.studs) {
    const s = new THREE.InstancedMesh(new THREE.ConeGeometry(0.02, 0.06, 4), new THREE.MeshLambertMaterial({ color: 0xd8dde4 }), 20);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), z = new THREE.Vector3(0, 0, 1);
    for (let k = 0; k < 20; k++) {
      const a = k / 20 * Math.PI * 2;
      q.setFromAxisAngle(z, a - Math.PI / 2);
      p.set(Math.cos(a) * w.r, Math.sin(a) * w.r, (k % 2 ? 1 : -1) * w.w * 0.25);
      m.compose(p, q, one); s.setMatrixAt(k, m);
    }
    g.add(s);
  }
  return g;
}

// Returns { root, body, wheels, front, rider, glow, spec } ready to place with setPose().
export function makeBike(look, paint, opts = {}) {
  const B = BUILDS[look.model] || BUILDS.mx;
  const colors = { paint, trim: look.trim, accent: look.accent };
  const root = new THREE.Group();
  const body = new THREE.Group();             // leans and pitches
  root.add(body);
  const parts = B.body().map(p => ({ ...p, color: typeof p.color === 'string' ? colors[p.color] : p.color }));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  body.add(new THREE.Mesh(mergeParts(parts), mat));

  // front end: fork + wheel (or ski), turns with the steering about a raked axis
  const front = new THREE.Group();
  const fx = B.wheels[0] ? B.wheels[0].x : 0.72;
  front.position.set(fx - 0.18, B.bar[1] - 0.05, 0);
  body.add(front);
  const forkLen = B.bar[1] - (B.wheels[0] ? B.wheels[0].r : 0.25);
  const fork = mergeParts([
    P(cyl(0.035, 0.035, forkLen, 6), 0xb9bdc6, { x: 0.09, y: -forkLen / 2, z: -0.09, rz: 0.25 }),
    P(cyl(0.035, 0.035, forkLen, 6), 0xb9bdc6, { x: 0.09, y: -forkLen / 2, z: 0.09, rz: 0.25 }),
    P(box(0.06, 0.04, 0.66), 0x222226, { x: -0.12, y: 0.06 }),            // handlebar
  ]);
  front.add(new THREE.Mesh(fork, mat));
  const wheels = [];
  if (B.wheels[0]) {
    const w = wheelMesh(B.wheels[0], look.trim);
    w.position.set(0.18, -(B.bar[1] - 0.05) + B.wheels[0].r, 0);
    front.add(w); wheels.push(w);
  }
  if (B.ski) {
    const ski = new THREE.Mesh(mergeParts([
      P(box(0.9, 0.04, 0.2), look.accent, { y: 0.04 }), P(box(0.25, 0.04, 0.2), look.accent, { x: 0.52, y: 0.12, rz: 0.55 }),
      P(box(0.1, 0.3, 0.06), 0x222226, { y: 0.2 }),
    ]), mat);
    ski.position.set(0.2, -(B.bar[1] - 0.05), 0);
    front.add(ski);
  }
  if (B.wheels[1]) {
    const w = wheelMesh(B.wheels[1], look.trim);
    w.position.set(B.wheels[1].x, B.wheels[1].r, 0);
    body.add(w); wheels.push(w);
    const arm = new THREE.Mesh(mergeParts([P(box(0.62, 0.06, 0.05), 0x2a2a2e, { x: B.wheels[1].x / 2 - 0.05, y: B.wheels[1].r + 0.08, z: 0.1, rz: -0.12 }),
                                            P(box(0.62, 0.06, 0.05), 0x2a2a2e, { x: B.wheels[1].x / 2 - 0.05, y: B.wheels[1].r + 0.08, z: -0.1, rz: -0.12 })]), mat);
    body.add(arm);
  }

  // rider
  const rider = new THREE.Group();
  rider.position.set(-0.26, B.seatY, 0);
  const suit = paint, helmet = 0xf2f2f2, limbs = look.trim;
  rider.add(new THREE.Mesh(mergeParts([
    P(box(0.34, 0.5, 0.36), suit, { x: 0.1, y: 0.28, rz: -0.55 }),                    // torso, leaning forward
    P(box(0.12, 0.08, 0.38), look.accent, { x: 0.18, y: 0.38, rz: -0.55 }),            // chest stripe
    P(sph(0.16, 12, 9), helmet, { x: 0.32, y: 0.6 }),                                   // helmet
    P(box(0.3, 0.05, 0.05), paint, { x: 0.3, y: 0.74 }),                                 // helmet stripe
    P(box(0.1, 0.1, 0.24), 0x111318, { x: 0.45, y: 0.6 }),                              // visor
    P(box(0.44, 0.09, 0.09), limbs, { x: 0.38, y: 0.42, z: -0.2, rz: -0.35 }),         // arms
    P(box(0.44, 0.09, 0.09), limbs, { x: 0.38, y: 0.42, z: 0.2, rz: -0.35 }),
    P(box(0.44, 0.13, 0.13), limbs, { x: 0.12, y: 0.0, z: -0.17, rz: -0.25 }),         // thighs
    P(box(0.44, 0.13, 0.13), limbs, { x: 0.12, y: 0.0, z: 0.17, rz: -0.25 }),
    P(box(0.12, 0.42, 0.12), 0x1a1a1e, { x: 0.28, y: -0.22, z: -0.2, rz: 0.2 }),       // boots
    P(box(0.12, 0.42, 0.12), 0x1a1a1e, { x: 0.28, y: -0.22, z: 0.2, rz: 0.2 }),
  ]), mat));
  body.add(rider);

  // hover pads glow
  let glow = null;
  if (B.hover) {
    glow = new THREE.Group();
    for (const x of [0.6, -0.6]) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: look.accent, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(x, 0.3, 0); s.scale.set(1.2, 0.6, 1);
      glow.add(s);
    }
    body.add(glow);
  }
  const bike = { root, body, front, wheels, rider, glow, hover: !!B.hover, track: !!B.track, rearR: B.wheels[1] ? B.wheels[1].r : 0.3 };
  if (opts.ghost) makeGhost(root, opts.ghostColor ?? 0xffffff);
  body.scale.setScalar(1.12);
  root.traverse(o => { o.frustumCulled = false; });
  return bike;
}

function makeGhost(root, color) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false });
  root.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.material = mat; });
}

// Place a bike from a pose { x, y, z, h, lean, pitch, steer } and a wheel spin angle.
export function setPose(bike, pose, spin, time = 0) {
  const r = bike.root;
  r.position.set(pose.x, pose.y + (bike.hover ? 0.32 + Math.sin(time * 3.1) * 0.04 : 0), pose.z);
  r.rotation.set(0, -pose.h, 0);
  bike.body.rotation.order = 'YZX';
  bike.body.rotation.set(pose.lean, 0, pose.pitch);
  bike.front.rotation.y = -(pose.steer || 0) * 0.42;
  for (const w of bike.wheels) w.rotation.z = -spin;
  if (bike.rider) bike.rider.rotation.x = (pose.lean || 0) * 0.25;
}
