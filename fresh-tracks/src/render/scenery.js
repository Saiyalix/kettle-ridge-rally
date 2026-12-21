// Scenery models and where they stand. Owner: graphics (what it looks like); the spots come from the track
// generator (tracks department: where and how many). Every type is one instanced mesh: one draw call each.

import * as THREE from 'three';
import { mergeParts, canvasTexture, prng } from './util.js';
import { glowPoints } from './road.js';

const C = (geo, color, o = {}) => ({ geo, color, ...o });
const cyl = (rt, rb, h, seg = 7) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r, h, seg = 7) => new THREE.ConeGeometry(r, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);

// Each model stands on y = 0, about real size at scale 1.
const MODELS = {
  pine: () => mergeParts([
    C(cyl(0.22, 0.32, 2.4), 0x5a3d28, { y: 1.2 }),
    C(cone(2.6, 4.2), 0x2f5a3f, { y: 3.6 }), C(cone(2.62, 1.2), 0xf3f7fb, { y: 4.8 }),
    C(cone(2.0, 3.6), 0x2b5139, { y: 5.9 }), C(cone(2.02, 1.0), 0xf3f7fb, { y: 6.9 }),
    C(cone(1.3, 3.0), 0x2f5a3f, { y: 8.0 }), C(cone(0.7, 1.4), 0xf6f9fc, { y: 9.0 }),
  ]),
  rock: () => mergeParts([C(ico(1.4, 0), 0x8e939b, { y: 0.6, sy: 0.7 }), C(ico(1.05, 0), 0xf3f6f9, { y: 1.1, sy: 0.35, x: -0.1 })]),
  cabin: () => mergeParts([
    C(box(6, 3.2, 4.5), 0x6b4128, { y: 1.6 }),
    C(cyl(0.01, 3.9, 2.2, 4), 0xf4f7fa, { y: 4.3, ry: Math.PI / 4, sx: 1.12, sz: 0.85 }),
    C(box(0.9, 0.9, 0.05), 0xffd27a, { y: 1.8, x: 1.3, z: 2.26 }), C(box(0.9, 0.9, 0.05), 0xffd27a, { y: 1.8, x: -1.3, z: 2.26 }),
    C(box(0.6, 1.6, 0.6), 0x5a4a44, { y: 5.0, x: 1.6 }),
  ]),
  snowman: () => mergeParts([
    C(ico(0.75, 1), 0xf7f9fc, { y: 0.7 }), C(ico(0.52, 1), 0xf7f9fc, { y: 1.7 }), C(ico(0.36, 1), 0xf7f9fc, { y: 2.4 }),
    C(cone(0.07, 0.4, 5), 0xff7a1a, { y: 2.42, z: 0.45, rx: Math.PI / 2 }), C(cyl(0.3, 0.3, 0.35, 8), 0x1d1d22, { y: 2.85 }),
  ]),
  bush: () => mergeParts([C(ico(0.9, 0), 0x7b7d3c, { y: 0.5, sy: 0.6 }), C(ico(0.6, 0), 0x8a8a44, { y: 0.55, x: 0.7, sy: 0.6 }), C(ico(0.55, 0), 0x6e7034, { y: 0.45, x: -0.6, z: 0.3, sy: 0.6 })]),
  cactus: () => mergeParts([
    C(cyl(0.34, 0.4, 5, 8), 0x4c7a3c, { y: 2.5 }), C(cone(0.34, 0.5, 8), 0x4c7a3c, { y: 5.2 }),
    C(cyl(0.22, 0.22, 1.2, 7), 0x4c7a3c, { y: 2.2, x: 0.75, rz: Math.PI / 2 }), C(cyl(0.22, 0.22, 1.8, 7), 0x4c7a3c, { y: 3.0, x: 1.3 }),
    C(cyl(0.2, 0.2, 1.0, 7), 0x4c7a3c, { y: 2.9, x: -0.7, rz: Math.PI / 2 }), C(cyl(0.2, 0.2, 1.4, 7), 0x4c7a3c, { y: 3.5, x: -1.15 }),
  ]),
  mesa: () => mergeParts([
    C(cyl(36, 46, 22, 9), 0xb5683f, { y: 11 }), C(cyl(34, 36.5, 9, 9), 0xc97a4a, { y: 26 }), C(cyl(30, 34, 6, 9), 0xa95c39, { y: 33 }),
  ]),
  palm: () => {
    const parts = [];
    for (let k = 0; k < 6; k++) parts.push(C(cyl(0.22 - k * 0.015, 0.25 - k * 0.015, 1.4, 6), 0x8a6a45, { y: 0.7 + k * 1.35, x: k * k * 0.04 }));
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2;
      parts.push(C(box(3.4, 0.08, 0.7), 0x3f7a35, { x: 1.0 + Math.cos(a) * 1.5, y: 8.4, z: Math.sin(a) * 1.5, ry: -a, rz: -0.35 }));
    }
    return mergeParts(parts);
  },
  boulder: () => mergeParts([C(ico(1.5, 0), 0x6e3a28, { y: 0.6, sy: 0.65 }), C(ico(0.8, 0), 0x5c3022, { y: 0.4, x: 1.3, sy: 0.7 })]),
  dome: () => mergeParts([
    C(new THREE.SphereGeometry(7, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0xe6e9ee),
    C(cyl(7.3, 7.3, 0.8, 14), 0x8a8f98, { y: 0.4 }),
    C(box(3, 2.6, 4), 0xd0d4da, { x: 7.5, y: 1.3 }), C(box(1.2, 1.6, 0.1), 0x5cf2ff, { x: 8.0, y: 1.2, z: 2.02 }),
  ]),
  antenna: () => mergeParts([
    C(cyl(0.12, 0.2, 14, 5), 0xc9ccd2, { y: 7 }), C(cyl(0.08, 0.08, 6, 4), 0xc9ccd2, { y: 3, x: 0.8, rz: 0.15 }),
    C(new THREE.SphereGeometry(2.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), 0xeef0f3, { y: 13.5, rx: -0.9 }),
    C(box(0.3, 0.3, 0.3), 0xff4a2a, { y: 14.2 }),
  ]),
  panel: () => mergeParts([
    C(box(4.2, 0.1, 2.2), 0x1f2c5c, { y: 1.4, rx: -0.45 }), C(box(4.3, 0.06, 0.06), 0xc9ccd2, { y: 1.4, z: -0.95, rx: -0.45 }),
    C(box(0.12, 1.4, 0.12), 0x9aa0a8, { y: 0.7, x: -1.6 }), C(box(0.12, 1.4, 0.12), 0x9aa0a8, { y: 0.7, x: 1.6 }),
  ]),
  rocket: () => mergeParts([
    C(cyl(9, 9, 1.2, 16), 0x5c5f66, { y: 0.6 }),
    C(cyl(2.2, 2.2, 26, 14), 0xf1f2f4, { y: 14.5 }), C(cone(2.2, 7, 14), 0xf1f2f4, { y: 31 }),
    C(cyl(2.25, 2.25, 2.2, 14), 0x222428, { y: 6 }), C(cyl(2.25, 2.25, 1.0, 14), 0xff6a3d, { y: 22 }),
    C(box(0.3, 6, 3.2), 0x2b2e34, { y: 4.5, x: 2.8 }), C(box(0.3, 6, 3.2), 0x2b2e34, { y: 4.5, x: -2.8 }),
    C(box(3.2, 6, 0.3), 0x2b2e34, { y: 4.5, z: 2.8 }), C(box(3.2, 6, 0.3), 0x2b2e34, { y: 4.5, z: -2.8 }),
    C(box(1.2, 30, 1.2), 0x8a3a2a, { y: 15, x: 6 }),
  ]),
};

export function buildScenery(track, ground, look, quality) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const keep = quality === 'low' ? 0.55 : 1;
  for (const [type, arr] of Object.entries(track.scenery)) {
    if (type === 'billboard') { group.add(billboards(track, ground, look, arr)); continue; }
    const make = MODELS[type];
    if (!make) continue;
    const total = arr.length / 4, count = type === 'mesa' || type === 'rocket' || type === 'dome' ? total : Math.floor(total * keep);
    if (!count) continue;
    const geo = make();
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    for (let k = 0; k < count; k++) {
      const x = arr[k * 4], z = arr[k * 4 + 1], sc = arr[k * 4 + 2], ang = arr[k * 4 + 3];
      let y = ground.height(x, z);
      if (type === 'mesa') y -= 4;
      q.setFromAxisAngle(up, ang);
      p.set(x, y - (type === 'rock' || type === 'boulder' ? 0.3 * sc : 0), z);
      s.setScalar(sc * (type === 'pine' ? 1.0 : 1));
      m.compose(p, q, s);
      mesh.setMatrixAt(k, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  if (track.blocks) group.add(city(track, look, quality));
  return group;
}

// ---------- the city ----------

function city(track, look, quality) {
  const group = new THREE.Group();
  const win = windowTexture(look);
  const pos = [], nor = [], uv = [], col = [];
  const c = new THREE.Color(), tint = look.neon.map(h => new THREE.Color(h));
  const roofC = new THREE.Color(0x15141c);
  const r = prng(track.seed + 11);
  const push = (ax, ay, az, nx, ny, nz, u, v, cc) => { pos.push(ax, ay, az); nor.push(nx, ny, nz); uv.push(u, v); col.push(cc.r, cc.g, cc.b); };
  for (const b of track.blocks) {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, y0 = -0.4, y1 = b.h;
    c.set(0x9a98b0).lerp(tint[b.hue], 0.18);
    const ou = Math.floor(r() * 8) / 8, ov = Math.floor(r() * 8) / 8;
    const fu = w => w / 32, fv = y1 / 48;            // 8 windows across 32 m, 16 floors over 48 m
    // four walls: [corner a, corner b, normal]
    const walls = [[x0, z1, x1, z1, 0, 1], [x1, z1, x1, z0, 1, 0], [x1, z0, x0, z0, 0, -1], [x0, z0, x0, z1, -1, 0]];
    for (const [ax, az, bx, bz, nx, nz] of walls) {
      const w = Math.hypot(bx - ax, bz - az), u0 = ou, u1 = ou + fu(w), v0 = ov, v1 = ov + fv;
      push(ax, y0, az, nx, 0, nz, u0, v0, c); push(bx, y0, bz, nx, 0, nz, u1, v0, c); push(bx, y1, bz, nx, 0, nz, u1, v1, c);
      push(ax, y0, az, nx, 0, nz, u0, v0, c); push(bx, y1, bz, nx, 0, nz, u1, v1, c); push(ax, y1, az, nx, 0, nz, u0, v1, c);
    }
    // roof (uses a dark, unlit corner of the texture)
    push(x0, y1, z0, 0, 1, 0, 0.999, 0.999, roofC); push(x0, y1, z1, 0, 1, 0, 0.999, 0.999, roofC); push(x1, y1, z1, 0, 1, 0, 0.999, 0.999, roofC);
    push(x0, y1, z0, 0, 1, 0, 0.999, 0.999, roofC); push(x1, y1, z1, 0, 1, 0, 0.999, 0.999, roofC); push(x1, y1, z0, 0, 1, 0, 0.999, 0.999, roofC);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshLambertMaterial({ map: win, emissiveMap: win, emissive: 0xffffff, emissiveIntensity: 0.9, vertexColors: true });
  group.add(new THREE.Mesh(g, mat));
  // neon rooftop lights
  const pts = [], cols = [];
  for (const b of track.blocks) {
    if (r() > 0.35) continue;
    const t = tint[Math.floor(r() * tint.length)];
    pts.push(b.x + (r() - 0.5) * b.w * 0.6, b.h + 1.2, b.z + (r() - 0.5) * b.d * 0.6); cols.push(t.r, t.g, t.b);
  }
  if (pts.length) group.add(glowPoints(pts, cols, 9, 0.8));
  return group;
}

function windowTexture(look) {
  const r = prng(4242);
  const t = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#0d0c14'; g.fillRect(0, 0, w, h);
    const lit = ['#ffd9a0', '#fff0c8', '#9fe8ff', '#ff9ad8', '#c8b0ff'];
    for (let fy = 0; fy < 16; fy++) for (let fx = 0; fx < 8; fx++) {
      const on = r() < 0.42;
      g.fillStyle = on ? lit[Math.floor(r() * lit.length)] : `rgba(40,44,66,${0.6 + r() * 0.4})`;
      if (on) g.globalAlpha = 0.55 + r() * 0.45;
      g.fillRect(fx * 32 + 6, fy * 16 + 4, 20, 9);
      g.globalAlpha = 1;
    }
    g.fillStyle = '#000000'; g.fillRect(w - 4, 0, 4, 4);                        // roof corner (uv 1,1)
  });
  return t;
}

const SIGNS = ['FRESH', 'RIDE', 'NEON', 'GO', 'TURBO', '24H', 'SYNTH', 'VOLT'];
function billboards(track, ground, look, arr) {
  const group = new THREE.Group();
  const count = arr.length / 4, r = prng(track.seed + 5);
  const mats = [0, 1, 2, 3].map(k => {
    const ca = '#' + new THREE.Color(look.neon[k % look.neon.length]).getHexString();
    const cb = '#' + new THREE.Color(look.neon[(k + 2) % look.neon.length]).getHexString();
    const tex = canvasTexture(256, 128, (g, w, h) => {
      g.fillStyle = '#07060d'; g.fillRect(0, 0, w, h);
      g.strokeStyle = ca; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = cb; g.font = 'bold 64px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(SIGNS[(k * 3 + track.seed) % SIGNS.length], w / 2, h / 2 + 4);
    }, { repeat: false });
    return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  });
  const pole = new THREE.MeshLambertMaterial({ color: 0x2a2833 });
  for (let k = 0; k < count; k++) {
    const x = arr[k * 4], z = arr[k * 4 + 1], sc = arr[k * 4 + 2];
    const b = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), mats[Math.floor(r() * 4)]);
    board.position.y = 11;
    b.add(board);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8, 0.5), pole);
    p.position.y = 4;
    b.add(p);
    // face the nearest bit of road
    let best = 0, bd = Infinity;
    for (let i = 0; i < track.n; i += 4) { const d = (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    b.position.set(x, ground.height(x, z), z);
    b.rotation.y = Math.atan2(track.x[best] - x, track.z[best] - z);
    b.scale.setScalar(0.8 + sc * 0.3);
    group.add(b);
  }
  return group;
}
