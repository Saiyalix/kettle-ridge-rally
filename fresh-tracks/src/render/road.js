// The road and everything along it: road surface per ground type, shoulders, barriers (a different kind per
// world), posts and lamps, start and finish gates, corner warning boards, jump stripes. Owner: graphics
// (where things stand comes from the track: tracks department).

import * as THREE from 'three';
import { canvasTexture, mergeParts, prng, softDot } from './util.js';

const css = h => '#' + new THREE.Color(h).getHexString();

export function buildRoad(track, ground, look, quality) {
  const group = new THREE.Group();
  const hw = track.halfWidth, wall = track.wall, n = track.n;
  const last = track.closed ? n : n - 1;         // index of the final vertex along a strip (wraps on a circuit)

  // ---- road surface, one strip per run of the same ground
  const runs = surfaceRuns(track);
  for (const r of runs) {
    const name = track.surfList[r.surf];
    const mat = new THREE.MeshLambertMaterial({ map: roadTexture(look, name, r.surf === 0, track) });
    if (look.night) { mat.emissiveMap = mat.map; mat.emissive = new THREE.Color(0x8a86a8); mat.emissiveIntensity = 0.55; }
    const g = ribbon(track, r.i0, r.count, -hw, hw, 0.03, hw * 2);
    group.add(new THREE.Mesh(g, mat));
  }

  // ---- shoulders: from the road edge to just past the barrier, with a skirt down to the ground
  const shoulderMat = new THREE.MeshLambertMaterial({ color: look.shoulder, map: shoulderTexture(look) });
  for (const side of [-1, 1]) {
    const g = ribbon(track, 0, last + 1, side < 0 ? -(wall + 1.6) : hw - 0.02, side < 0 ? -hw + 0.02 : wall + 1.6, 0.0, 6);
    group.add(new THREE.Mesh(g, shoulderMat));
    group.add(new THREE.Mesh(skirt(track, ground, side * (wall + 1.6), side), shoulderMat));
  }

  // ---- barriers
  group.add(barriers(track, ground, look));

  // ---- posts, lamps, beacons (outside the barriers)
  group.add(trackside(track, ground, look, quality));

  // ---- start / finish
  if (track.closed) group.add(gate(track, ground, look, 0, 'START   FINISH'));
  else { group.add(gate(track, ground, look, track.startI, 'START')); group.add(gate(track, ground, look, track.finishI, 'FINISH')); }

  // ---- corner boards
  group.add(chevrons(track, ground, look));

  // ---- jump stripes
  if (track.jumps.length) {
    const tex = canvasTexture(64, 16, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#111111' : '#ffcc22'; g.beginPath(); g.moveTo(i * 8, 0); g.lineTo(i * 8 + 8, 0); g.lineTo(i * 8, h); g.lineTo(i * 8 - 8, h); g.fill(); }
    }, { repeat: true });
    tex.repeat.set(4, 1);
    const mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const j of track.jumps) {
      const i = Math.max(0, j.lip - 1);
      group.add(new THREE.Mesh(ribbon(track, i, 2, -hw, hw, 0.05, 999, true), mat));
    }
  }
  return group;
}

// ---------- strips ----------

// Runs of the same surface along the road: { i0, count (vertices), surf }
function surfaceRuns(track) {
  const n = track.n, s = track.surf, out = [];
  if (track.closed) {
    let start = 0;
    while (start < n && s[start] === s[(start - 1 + n) % n]) start++;
    if (start >= n) return [{ i0: 0, count: n + 1, surf: s[0] }];
    let i0 = start;
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (k === n || s[i] !== s[i0]) { out.push({ i0, count: ((i - i0 + n) % n || n) + 1, surf: s[i0] }); i0 = i; }
    }
  } else {
    let i0 = 0;
    for (let i = 1; i <= n; i++) {
      if (i === n || s[i] !== s[i0]) { out.push({ i0, count: Math.min(i, n - 1) - i0 + 1, surf: s[i0] }); i0 = i; }
    }
  }
  return out;
}

// A flat strip along the road between sideways offsets dL..dR (metres, + = right), raised yOff.
// uvLen: metres of road per texture repeat along. fixedV: stretch the texture once over the strip.
function ribbon(track, i0, count, dL, dR, yOff, uvLen, fixedV = false) {
  const n = track.n, pos = new Float32Array(count * 6), uv = new Float32Array(count * 4), nor = new Float32Array(count * 6);
  for (let k = 0; k < count; k++) {
    const i = track.closed ? (i0 + k) % n : Math.min(n - 1, i0 + k);
    const x = track.x[i], z = track.z[i], y = track.y[i] + yOff, nx = track.nx[i], nz = track.nz[i];
    pos.set([x + nx * dL, y, z + nz * dL, x + nx * dR, y, z + nz * dR], k * 6);
    const v = fixedV ? k / Math.max(1, count - 1) : (i0 + k) * track.ds / uvLen;
    uv.set([0, v, 1, v], k * 4);
    nor.set([0, 1, 0, 0, 1, 0], k * 6);
  }
  const idx = [];
  for (let k = 0; k < count - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }   // faces up
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// A vertical strip at offset d from the road level down to (just below) the ground.
function skirt(track, ground, d, side) {
  const n = track.n, count = track.closed ? n + 1 : n;
  const pos = new Float32Array(count * 6), uv = new Float32Array(count * 4);
  for (let k = 0; k < count; k++) {
    const i = k % n, x = track.x[i] + track.nx[i] * d, z = track.z[i] + track.nz[i] * d, y = track.y[i];
    const gy = Math.min(y - 0.6, ground.height(x, z) - 0.3);
    pos.set([x, y, z, x, gy, z], k * 6);
    uv.set([k * track.ds / 6, 0, k * track.ds / 6, (y - gy) / 6], k * 4);
  }
  const idx = [];
  for (let k = 0; k < count - 1; k++) {
    const a = k * 2;
    if (side > 0) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Sweep a cross-section along a line of points. pts: [{ x, y, z, ox, oz }] (ox, oz = outward, level).
// profile: [[out, up], ...] from the inner bottom round to the outer bottom.
function extrude(pts, profile) {
  const P = profile.length, N = pts.length;
  const pos = new Float32Array(N * P * 3);
  for (let k = 0; k < N; k++) {
    const p = pts[k];
    for (let j = 0; j < P; j++) {
      const [o, u] = profile[j], q = (k * P + j) * 3;
      pos[q] = p.x + p.ox * o; pos[q + 1] = p.y + u; pos[q + 2] = p.z + p.oz * o;
    }
  }
  const idx = [];
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < P - 1; j++) {
    const a = k * P + j, b = a + 1, c = a + P, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The points along one side of the road at sideways offset side*off (outward = away from the road).
function sideLine(track, side, off, step = 1) {
  const n = track.n, pts = [], count = track.closed ? n : n - 1;
  for (let k = 0; k <= count; k += step) {
    const i = Math.min(k, count) % n;
    pts.push({ x: track.x[i] + track.nx[i] * side * off, y: track.y[i], z: track.z[i] + track.nz[i] * side * off, ox: track.nx[i] * side, oz: track.nz[i] * side });
  }
  if (!track.closed && pts.length && (count % step)) {
    const i = n - 1;
    pts.push({ x: track.x[i] + track.nx[i] * side * off, y: track.y[i], z: track.z[i] + track.nz[i] * side * off, ox: track.nx[i] * side, oz: track.nz[i] * side });
  }
  if (side < 0) pts.reverse();                     // keep the faces pointing at the road on both sides
  return pts;
}

// Across the road at one end of a point-to-point track (outward = further past the end).
function endLine(track, atEnd, off) {
  const i = atEnd ? track.n - 1 : 0, sgn = atEnd ? 1 : -1;
  const tx = track.tx[i] * sgn, tz = track.tz[i] * sgn, pts = [];
  const cx = track.x[i] + tx * 0.9, cz = track.z[i] + tz * 0.9;
  for (let k = 0; k <= 8; k++) {
    const d = -off + (2 * off) * k / 8;
    pts.push({ x: cx + track.nx[i] * d, y: track.y[i], z: cz + track.nz[i] * d, ox: tx, oz: tz });
  }
  if (atEnd) pts.reverse();
  return pts;
}

// ---------- barriers ----------

function barriers(track, ground, look) {
  const g = new THREE.Group(), wall = track.wall;
  const lines = [sideLine(track, 1, wall), sideLine(track, -1, wall)];
  if (!track.closed) lines.push(endLine(track, true, wall + 0.4), endLine(track, false, wall + 0.4));
  const style = look.barrier;
  if (style === 'snowbank') {
    const prof = [[-0.35, -0.4], [-0.15, 0.45], [0.35, 0.85], [1.1, 0.95], [2.0, 0.55], [2.8, -0.6]];
    const mat = new THREE.MeshLambertMaterial({ color: 0xf4f8fc });
    for (const l of lines) g.add(new THREE.Mesh(extrude(l, prof), mat));
  } else if (style === 'neonwall') {
    const concrete = new THREE.MeshLambertMaterial({ color: 0x3a3946, emissive: 0x0c0b14 });
    const prof = [[0, -0.4], [0, 1.05], [0.45, 1.05], [0.45, -0.4]];
    const cols = look.neon;
    lines.forEach((l, k) => {
      g.add(new THREE.Mesh(extrude(l, prof), concrete));
      const c = cols[k % 2 ? 1 : 0];
      g.add(new THREE.Mesh(extrude(l, [[-0.02, 0.5], [-0.02, 0.66]]), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })));
      g.add(new THREE.Mesh(extrude(l, [[-0.05, 0.2], [-0.05, 0.96]]), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    });
  } else if (style === 'tape') {
    const tex = canvasTexture(64, 8, (c, w, h) => { for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#e8322a'; c.fillRect(i * 16, 0, 16, h); } });
    tex.repeat.set(1, 1);
    const tape = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
    for (const l of lines) {
      const ge = extrude(l, [[0, 0.72], [0, 0.88]]);
      addAlongUV(ge, l, 2, 4);
      g.add(new THREE.Mesh(ge, tape));
    }
    g.add(postsAlong(lines, 6, new THREE.CylinderGeometry(0.05, 0.06, 1.1, 5), 0x6b4a2b, 0.5));
    const berm = new THREE.MeshLambertMaterial({ color: look.shoulder });
    for (const l of lines) g.add(new THREE.Mesh(extrude(l, [[0.1, -0.4], [0.5, 0.25], [1.4, 0.3], [2.2, -0.5]]), berm));
  } else if (style === 'rail') {
    const steel = new THREE.MeshLambertMaterial({ color: 0xb9c0c8, side: THREE.DoubleSide });
    for (const l of lines) g.add(new THREE.Mesh(extrude(l, [[0, 0.42], [-0.06, 0.6], [0, 0.78]]), steel));
    g.add(postsAlong(lines, 2, new THREE.BoxGeometry(0.12, 0.85, 0.12), 0x6d737c, 0.42));
  }
  return g;
}

// copy a "distance along" u coordinate onto an extruded strip (profile of P points)
function addAlongUV(geo, pts, P, metres) {
  const uv = new Float32Array(pts.length * P * 2);
  let s = 0;
  for (let k = 0; k < pts.length; k++) {
    if (k) s += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
    for (let j = 0; j < P; j++) { uv[(k * P + j) * 2] = s / metres; uv[(k * P + j) * 2 + 1] = j / (P - 1); }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Instanced posts every `every` points along barrier lines.
function postsAlong(lines, every, geo, color, yMid) {
  const spots = [];
  for (const l of lines) for (let k = 0; k < l.length; k += every) spots.push(l[k]);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((p, k) => { m.makeTranslation(p.x + p.ox * 0.1, p.y + yMid, p.z + p.oz * 0.1); mesh.setMatrixAt(k, m); });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// ---------- trackside: poles, lamps, stakes, beacons ----------

function trackside(track, ground, look, quality) {
  const group = new THREE.Group();
  const kind = { snowbank: 'pole', neonwall: 'lamp', tape: 'stake', rail: 'beacon' }[look.barrier];
  const spacing = { pole: 14, lamp: 26, stake: 10, beacon: 16 }[kind];
  const off = track.wall + (kind === 'lamp' ? 1.0 : 2.6);
  const every = Math.max(1, Math.round(spacing / track.ds));
  const spots = [];
  const count = track.closed ? track.n : track.n;
  for (let i = 0; i < count; i += every) for (const side of [-1, 1]) {
    const x = track.x[i] + track.nx[i] * side * off, z = track.z[i] + track.nz[i] * side * off;
    spots.push({ x, z, y: kind === 'lamp' ? track.y[i] : Math.max(ground.height(x, z), track.y[i] - 1.2), side, i });
  }
  let geo, glowY = 0, glowSize = 0, glowColors = null;
  if (kind === 'pole') {
    geo = mergeParts([
      { geo: new THREE.CylinderGeometry(0.045, 0.05, 1.7, 6), color: 0xff7a2f, y: 0.85 },
      { geo: new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), color: 0x222222, y: 1.55 },
    ]);
  } else if (kind === 'lamp') {
    geo = mergeParts([
      { geo: new THREE.CylinderGeometry(0.09, 0.13, 7.2, 6), color: 0x2a2a34, y: 3.6 },
      { geo: new THREE.BoxGeometry(0.16, 0.12, 2.2), color: 0x2a2a34, y: 7.1, z: -1.0 },
      { geo: new THREE.BoxGeometry(0.5, 0.12, 0.9), color: 0xfff3d0, y: 7.0, z: -2.0 },
    ]);
    glowY = 6.9; glowSize = 5; glowColors = look.neon;
  } else if (kind === 'stake') {
    geo = mergeParts([
      { geo: new THREE.BoxGeometry(0.07, 1.0, 0.07), color: 0x7a5533, y: 0.5 },
      { geo: new THREE.BoxGeometry(0.02, 0.28, 0.42), color: 0xff6a1a, y: 0.86, z: 0.2 },
    ]);
  } else {
    geo = mergeParts([
      { geo: new THREE.CylinderGeometry(0.07, 0.09, 1.2, 6), color: 0x8b9098, y: 0.6 },
      { geo: new THREE.BoxGeometry(0.22, 0.16, 0.22), color: 0xffb640, y: 1.28 },
    ]);
    glowY = 1.3; glowSize = 1.8; glowColors = [0xffa030];
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (kind === 'lamp' || kind === 'beacon') mat.emissive = new THREE.Color(0x000000);
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  spots.forEach((s, k) => {
    const i = s.i, ang = Math.atan2(track.nz[i] * s.side, track.nx[i] * s.side);   // the lamp arm reaches over the road
    q.setFromAxisAngle(up, -ang + Math.PI / 2);
    p.set(s.x, s.y, s.z);
    m.compose(p, q, one);
    mesh.setMatrixAt(k, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);

  if (glowColors) {                               // glowing heads (and pools of light on the city road)
    const r = prng(track.seed);
    const pts = [], cols = [];
    const c = new THREE.Color();
    spots.forEach(s => {
      const i = s.i, reach = kind === 'lamp' ? 2.0 : 0;
      pts.push(s.x - track.nx[i] * s.side * reach, s.y + glowY, s.z - track.nz[i] * s.side * reach);
      c.set(glowColors[Math.floor(r() * glowColors.length)]); cols.push(c.r, c.g, c.b);
    });
    group.add(glowPoints(pts, cols, glowSize));
    if (kind === 'lamp') group.add(lightPools(track, spots, look));
  }
  return group;
}

export function glowPoints(pts, cols, size, opacity = 0.9) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const mat = new THREE.PointsMaterial({ size, map: softDot(), vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  return new THREE.Points(g, mat);
}

function lightPools(track, spots, look) {
  const geo = new THREE.PlaneGeometry(9, 9);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: softDot(), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), c = new THREE.Color(), r = prng(track.seed + 3);
  spots.forEach((s, k) => {
    const i = s.i, d = s.side * (track.halfWidth - 2.5);
    m.makeTranslation(track.x[i] + track.nx[i] * d, track.y[i] + 0.06, track.z[i] + track.nz[i] * d);
    mesh.setMatrixAt(k, m);
    mesh.setColorAt(k, c.set(r() < 0.5 ? 0xffe2b0 : look.neon[Math.floor(r() * look.neon.length)]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

// ---------- start and finish ----------

function gate(track, ground, look, i, text) {
  const g = new THREE.Group();
  const span = track.wall + 0.8, x = track.x[i], z = track.z[i], y = track.y[i];
  const ang = Math.atan2(track.tz[i], track.tx[i]);
  // chequered line across the road
  const chk = canvasTexture(64, 8, (c, w, h) => {
    for (let a = 0; a < 16; a++) for (let b = 0; b < 2; b++) { c.fillStyle = (a + b) % 2 ? '#111' : '#fff'; c.fillRect(a * 4, b * 4, 4, 4); }
  }, { repeat: false });
  chk.magFilter = THREE.NearestFilter;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(2 * track.halfWidth, 1.6), new THREE.MeshLambertMaterial({ map: chk, polygonOffset: true, polygonOffsetFactor: -3 }));
  line.rotation.set(-Math.PI / 2, 0, 0);
  const holder = new THREE.Group();
  holder.position.set(x, y + 0.05, z);
  holder.rotation.y = -ang;
  line.rotation.z = Math.PI / 2;
  holder.add(line);
  // pillars and banner
  const accent = look.night ? look.neon[0] : 0xffffff;
  const pillarMat = new THREE.MeshLambertMaterial({ color: look.night ? 0x262433 : 0x2b2f38 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.2, 0.6), pillarMat);
    p.position.set(0, 3.1 - 0.3, s * span);
    holder.add(p);
  }
  const banner = canvasTexture(1024, 128, (c, w, h) => {
    c.fillStyle = '#16161c'; c.fillRect(0, 0, w, h);
    for (let a = 0; a < 64; a++) for (let b = 0; b < 2; b++) { c.fillStyle = (a + b) % 2 ? '#16161c' : '#f4f4f4'; c.fillRect(a * 16, b * 16 + (b ? h - 32 : 0), 16, 16); }
    c.fillStyle = css(accent); c.font = 'bold 64px "Russo One", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 2);
  }, { repeat: false });
  const face = new THREE.MeshBasicMaterial({ map: banner });
  const bm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.3, 2 * span + 0.6), [face, face, pillarMat, pillarMat, pillarMat, pillarMat]);
  bm.position.set(0, 5.6, 0);
  holder.add(bm);
  g.add(holder);
  return g;
}

// ---------- corner boards ----------

function chevrons(track, ground, look) {
  const group = new THREE.Group();
  const col = look.night ? css(look.neon[1]) : '#ffd21f';
  const mk = dir => canvasTexture(128, 64, (c, w, h) => {
    c.fillStyle = '#121212'; c.fillRect(0, 0, w, h);
    c.fillStyle = col;
    for (let k = 0; k < 3; k++) {
      const x0 = 14 + k * 38;
      c.beginPath();
      if (dir > 0) { c.moveTo(x0, 8); c.lineTo(x0 + 16, 8); c.lineTo(x0 + 36, 32); c.lineTo(x0 + 16, 56); c.lineTo(x0, 56); c.lineTo(x0 + 20, 32); }
      else { c.moveTo(x0 + 36, 8); c.lineTo(x0 + 20, 8); c.lineTo(x0, 32); c.lineTo(x0 + 20, 56); c.lineTo(x0 + 36, 56); c.lineTo(x0 + 16, 32); }
      c.closePath(); c.fill();
    }
  }, { repeat: false });
  for (const dir of [1, -1]) {
    const list = track.chevrons.filter(c => c.dir === dir);
    if (!list.length) continue;
    const board = new THREE.PlaneGeometry(2.0, 1.0);
    board.translate(0, 1.25, 0);
    const mat = new THREE.MeshBasicMaterial({ map: mk(dir), side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(board, mat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    list.forEach((c, k) => {
      const i = c.i, d = c.side * (track.wall + 0.9);
      const x = track.x[i] + track.nx[i] * d, z = track.z[i] + track.nz[i] * d;
      // the board faces riders coming along the road: its front (+z of the plane) points back down the road
      const ang = Math.atan2(-track.tz[i], -track.tx[i]);
      q.setFromAxisAngle(up, Math.PI / 2 - ang);
      p.set(x, Math.max(track.y[i] - 0.3, ground.height(x, z)), z);
      m.compose(p, q, one);
      mesh.setMatrixAt(k, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), new THREE.MeshLambertMaterial({ color: 0x333333 }), list.length);
    list.forEach((c, k) => {
      const i = c.i, d = c.side * (track.wall + 0.9);
      const x = track.x[i] + track.nx[i] * d, z = track.z[i] + track.nz[i] * d;
      m.makeTranslation(x, Math.max(track.y[i] - 0.3, ground.height(x, z)) + 0.4, z);
      posts.setMatrixAt(k, m);
    });
    posts.instanceMatrix.needsUpdate = true;
    group.add(posts);
  }
  return group;
}

// ---------- textures ----------

const roadCache = new Map();
function roadTexture(look, name, isMain, track) {
  const key = look.road.base + name + isMain;
  if (roadCache.has(key)) return roadCache.get(key);
  const r = prng(name.length * 977 + 3);
  const base = isMain ? look.road.base : css((look.patch && look.patch[name]) || 0x888888);
  const tex = canvasTexture(256, 512, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {                           // big soft blotches so the repeat does not show
      const x = r() * w, y = r() * h, rad = 20 + r() * 60, a = r() < 0.5 ? 0 : 255;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${a},${a},${a},0.07)`); g.addColorStop(1, `rgba(${a},${a},${a},0)`);
      c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 9000; i++) {                         // fine grain
      const a = r() < 0.5 ? 0 : 255;
      c.fillStyle = `rgba(${a},${a},${a},${0.04 + r() * 0.08})`;
      c.fillRect(r() * w, r() * h, 1, 1 + (r() < 0.2 ? 1 : 0));
    }
    if (look.night) {
      if (name === 'wet') {                                   // shiny puddle streaks
        for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(150,200,255,${0.06 + r() * 0.1})`; c.fillRect(r() * w, r() * h, 1 + r() * 4, 30 + r() * 120); }
      }
      c.fillStyle = look.road.mark;
      c.fillRect(8, 0, 5, h); c.fillRect(w - 13, 0, 5, h);   // edge lines
      c.fillRect(w / 2 - 3, 0, 6, h * 0.42);                 // centre dashes
      c.fillStyle = look.road.edge; c.globalAlpha = 0.5; c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h); c.globalAlpha = 1;
    } else {
      for (const u of [0.33, 0.67]) {                         // two worn tyre lines with streaks
        const g = c.createLinearGradient(w * (u - 0.09), 0, w * (u + 0.09), 0);
        const k = name === 'ice' ? 0.06 : 0.18;
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(0,0,0,${k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(w * (u - 0.09), 0, w * 0.18, h);
        for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; c.fillRect(w * (u + (r() - 0.5) * 0.12), r() * h, 1, 20 + r() * 80); }
      }
      if (name === 'ice') for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.25})`; c.fillRect(r() * w, r() * h, 1 + r() * 8, 2 + r() * 50); }
      if (isMain) {                                           // edges marked in the world's colour
        c.fillStyle = look.road.edge;
        for (let y = 0; y < h; y += 64) { c.fillRect(0, y, 7, 40); c.fillRect(w - 7, y, 7, 40); }
      }
      const e = c.createLinearGradient(0, 0, w, 0);             // darker edges: the road blends into its shoulder
      e.addColorStop(0, 'rgba(0,0,0,0.16)'); e.addColorStop(0.08, 'rgba(0,0,0,0)'); e.addColorStop(0.92, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,0.16)');
      c.fillStyle = e; c.fillRect(0, 0, w, h);
    }
  });
  tex.userData.shared = true;
  roadCache.set(key, tex);
  return tex;
}

let shoulderCache = new Map();
function shoulderTexture(look) {
  const key = look.shoulder + ':' + !!look.night;
  if (shoulderCache.has(key)) return shoulderCache.get(key);
  const r = prng(31);
  const tex = canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    if (look.night) {                                         // paving slabs
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2;
      for (let k = 0; k <= 4; k++) { c.beginPath(); c.moveTo(0, k * 32); c.lineTo(w, k * 32); c.stroke(); c.beginPath(); c.moveTo(k * 32, 0); c.lineTo(k * 32, h); c.stroke(); }
    }
    for (let i = 0; i < 700; i++) { const v = Math.floor(255 * (0.85 + r() * 0.15)); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(r() * w, r() * h, 2, 2); }
  });
  tex.userData.shared = true;
  shoulderCache.set(key, tex);
  return tex;
}
