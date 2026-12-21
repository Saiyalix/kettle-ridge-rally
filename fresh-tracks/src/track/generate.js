// The track generator. Owner: tracks.
// generateTrack(worldId, kind, seed) -> a track, the same for the same three values on every device.
//   kind 'circuit': a closed loop, raced over laps.   kind 'sprint': point to point, start here, finish over there.
// Plain maths only (no three.js), so the Node tests can make thousands of tracks quickly.
//
// How a track is made:
//   1. Shape.  Circuits: a random star-shaped polygon whose corners are rounded with arcs of many sizes.
//              Point to point: a turtle walk of straights, corners and (snow) switchback pairs that keeps heading
//              roughly one way. Neon City: streets on a city grid (a block outline for circuits, a walk along
//              the streets for sprints), corners rounded off.
//   2. Checks. No corner tighter than minRadius; no two parts of the road (with their barriers) closer than a gap.
//              Up to 80 tries, then a safe shape, so a track always comes out.
//   3. Start.  Circuits: on the straightest stretch. Sprints: after a 30 m run-up; the finish has 170 m to stop.
//   4. Height. Rolling hills (closing up round a circuit; climbing or dropping on a sprint), dunes, a city
//              overpass, jumps on straights.
//   5. Ground. Main surface with patches (ice, wet, sand, dust ...).
//   6. Extras. Sectors for split times, corners (for warning boards), scenery spots, city blocks,
//              and a distance map that graphics uses to shape the ground around the road.

import { Rng, hashString, clamp, smoothstep, fbm2 } from './rng.js';
import { WORLDS } from '../world/worlds.js';
import { trackName, trackCode } from './names.js';

const TAU = Math.PI * 2;
export const RUN_UP = 30, RUN_OUT = 170;     // point to point: road before the start line and after the finish line

export function generateTrack(worldId, kind, seed) {
  const W = WORLDS[worldId];
  if (!W) throw new Error('unknown world ' + worldId);
  kind = kind === 'sprint' ? 'sprint' : 'circuit';
  const closed = kind === 'circuit';
  const T = W.track, P = T.p2p;
  seed >>>= 0;
  const rng = new Rng(seed ^ hashString(worldId + ':' + kind));
  const hw = T.width / 2, wall = hw + T.runoff;

  let shape = null, grid = null, attempts = 0;
  while (!shape && attempts < 80) {
    attempts++;
    if (T.kind === 'grid') {
      const g = closed ? gridLoop(rng, T) : gridWalk(rng, T);
      if (g) { shape = finishShape(g.poly, T, wall, closed, null, closed ? T.length : P.length); if (shape) grid = g; }
    } else if (closed) {
      const target = rng.range(T.length[0], T.length[1]);
      const poly = circuitLoop(rng, T, target);
      if (poly) shape = finishShape(poly, T, wall, true, target, null);
    } else {
      const target = rng.range(P.length[0], P.length[1]);
      const poly = stagePath(rng, T, target);
      if (poly) shape = finishShape(poly, T, wall, false, null, [P.length[0] * 0.9, P.length[1] * 1.15]);
    }
  }
  let fallback = false;
  if (!shape) {
    fallback = true; grid = null;
    shape = closed ? finishShape(splineLoop(fallbackLoop()), T, wall, true, (T.length[0] + T.length[1]) / 2, null, true)
                   : finishShape(fallbackPath(), T, wall, false, null, null, true);
  }

  const { n, ds } = shape;
  let { x, z } = shape;
  const L = closed ? n * ds : (n - 1) * ds;

  // 3. start line
  let startI = 0, finishI = 0;
  if (closed) {
    const k0 = curvature(x, z, n, ds, true);
    let bestI = 0, bestCost = Infinity;
    const back = Math.round(40 / ds), ahead = Math.round(100 / ds);
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let j = -back; j <= ahead; j++) c += Math.abs(k0[(i + j + n) % n]);
      if (c < bestCost) { bestCost = c; bestI = i; }
    }
    x = rotate(x, bestI); z = rotate(z, bestI);
  } else {
    startI = Math.round(RUN_UP / ds);
    finishI = n - 1 - Math.round(RUN_OUT / ds);
  }
  const startS = startI * ds, finishS = closed ? L : finishI * ds;

  const { tx, tz } = tangents(x, z, n, closed);
  const k = curvature(x, z, n, ds, closed);
  const nx = new Float32Array(n), nz = new Float32Array(n);
  for (let i = 0; i < n; i++) { nx[i] = -tz[i]; nz[i] = tx[i]; }   // right-hand side of the road

  // 4. height
  const y = new Float32Array(n);
  if (T.hills > 0) {
    for (let h = 1; h <= 4; h++) {
      const amp = T.hills * rng.range(0.3, 1) / Math.pow(h, 0.8), ph = rng.range(0, TAU);
      const waves = closed ? h : rng.range(0.6, 1.4) * h * L / 1500;      // a sprint has no lap to close up
      for (let i = 0; i < n; i++) y[i] += amp * Math.sin(TAU * waves * i / n + ph);
    }
  }
  if (!closed && P && P.climb) {
    const climb = rng.range(P.climb[0], P.climb[1]);
    for (let i = 0; i < n; i++) y[i] += climb * (i / (n - 1));
  }
  if (T.dunes) {
    for (let h = 0; h < 3; h++) {
      const waves = rng.range(14, 26) * L / 1500, amp = T.dunes * rng.range(0.4, 1), ph = rng.range(0, TAU);
      const w = closed ? Math.round(waves) : waves;
      for (let i = 0; i < n; i++) y[i] += amp * Math.sin(TAU * w * i / n + ph);
    }
  }
  limitGrade(y, n, ds, T.maxGrade, closed);

  const straights = straightRuns(k, n, ds, 1 / 170);
  const features = [];                    // [i0, i1] already used (overpass, jumps)
  const sLo = closed ? 130 : startS + 110, sHi = closed ? L - 90 : finishS - 60;
  let overpass = null;
  if (T.overpass && rng.chance(T.overpass)) {
    const H = rng.range(T.overpassH[0], T.overpassH[1]);
    const ramp = 1.5 * H / T.maxGrade;          // smoothstep's steepest point is 1.5x its average slope
    const span = 2 * ramp + rng.range(40, 120);
    const s0 = rng.range(sLo, Math.max(sLo, sHi - span - 40));
    const s1 = s0 + span;
    if (s1 < sHi) {
      for (let i = 0; i < n; i++) {
        const s = i * ds; if (s < s0 || s > s1) continue;
        y[i] += H * smoothstep(s0, s0 + ramp, s) * (1 - smoothstep(s1 - ramp, s1, s));
      }
      overpass = { i0: Math.round(s0 / ds), i1: Math.round(s1 / ds), h: H };
      features.push([overpass.i0, overpass.i1]);
    }
  }

  const jumps = [];
  const nJumps = rng.int(T.jumps[0], T.jumps[1]) + (closed ? 0 : 1);
  const landing = W.gravity < 9 ? 150 : 110;              // metres of straight-ish road needed after the lip
  for (let j = 0; j < nJumps; j++) {
    const cands = [];
    for (const r of straights) {
      const lo = r.i0 + Math.round(30 / ds), hi = r.i0 + Math.round((r.len - landing) / ds);
      for (let i = lo; i <= hi; i += 3) {
        const s = i * ds;
        if (s < sLo || s > sHi - landing * 0.5) continue;
        if (features.some(([a, b]) => i > a - 110 / ds && i < b + 110 / ds)) continue;
        cands.push(i);
      }
    }
    if (!cands.length) break;
    const lip = rng.pick(cands);
    const H = rng.range(T.jumpH[0], T.jumpH[1]);
    const ramp = 2 * H / T.jumpSlope;                     // parabolic kicker: slope at the lip = jumpSlope
    const drop = Math.max(5, H * 2.6);
    const sL = lip * ds;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      if (s >= sL - ramp && s <= sL) { const u = (s - (sL - ramp)) / ramp; y[i] += H * u * u; }
      else if (s > sL && s < sL + drop) y[i] += H * (1 - smoothstep(0, drop, s - sL));
    }
    const jump = { i0: Math.max(0, Math.round((sL - ramp) / ds)), lip, i1: Math.round((sL + drop) / ds), h: H };
    jumps.push(jump);
    features.push([jump.i0, jump.i1]);
  }
  jumps.sort((a, b) => a.lip - b.lip);

  // 5. surfaces
  const surfList = [T.main];
  const surf = new Uint8Array(n);
  const pLo = closed ? Math.round(60 / ds) : startI + Math.round(40 / ds), pHi = closed ? n - 1 : finishI;
  for (const p of T.patches) {
    const idx = surfList.push(p.surface) - 1;
    const count = rng.int(p.count[0], p.count[1]) + (closed ? 0 : 1);
    for (let c = 0; c < count; c++) {
      const start = rng.int(pLo, Math.max(pLo, pHi - 10)), len = Math.round(rng.range(p.len[0], p.len[1]) / ds);
      for (let q = 0; q < len; q++) { const i = closed ? (start + q) % n : start + q; if (i < n) surf[i] = idx; }
    }
  }
  for (const jp of jumps) for (let i = jp.i0 - 5; i <= jp.i1 + 3; i++) surf[(i + n) % n] = 0;   // ramps stay plain
  const plain = Math.round(25 / ds);
  if (closed) for (let i = 0; i < plain; i++) { surf[i] = 0; surf[n - 1 - i] = 0; }
  else {
    for (let i = 0; i <= startI + plain; i++) surf[i] = 0;
    for (let i = finishI - plain; i < n; i++) surf[i] = 0;
  }

  // 6. extras
  const corners = findCorners(k, n, ds, closed);
  const chevrons = [];
  for (const c of corners) {
    if (c.radius > 48 || Math.abs(c.angle) < 0.85) continue;
    const side = c.dir > 0 ? -1 : 1;                      // outside of the corner
    const span = Math.max(2, Math.min(4, Math.round(Math.abs(c.angle) / 0.6)));
    for (let q = 0; q < span; q++) {
      let i = Math.round(c.apex + (q - (span - 1) / 2) * 7 / ds);
      i = closed ? (i + n) % n : clamp(i, 0, n - 1);
      chevrons.push({ i, side, dir: c.dir });
    }
  }
  const timed = finishS - startS;
  const sectors = [startS + timed / 3, startS + 2 * timed / 3].map(s => Math.round(s / ds));

  const track = {
    world: worldId, kind, closed, seed,
    code: trackCode(worldId, kind, seed), name: trackName(worldId, kind, seed),
    n, ds, length: L, x, z, y, tx, tz, nx, nz, k,
    halfWidth: hw, runoff: T.runoff, wall,
    surf, surfList, offroad: T.offroad,
    startI, finishI, startS, finishS, timed,
    jumps, overpass, corners, chevrons, sectors,
    attempts, fallback,
  };
  track.bounds = bounds(x, z, n);
  track.field = distanceField(track);
  track.blocks = grid ? cityBlocks(grid, rng, wall) : null;
  track.scenery = placeScenery(track, W, rng);
  track.stats = stats(track);
  return track;
}

// ---------- shapes ----------

function circuitLoop(rng, T, target) {
  const n = rng.int(T.points[0], T.points[1]);
  const base = rng.range(0, TAU);
  const st = 1 + rng.range(-T.stretch, T.stretch);
  const sx = Math.sqrt(st), sz = 1 / Math.sqrt(st);
  const ring = [];
  for (let i = 0; i < n; i++) {
    const a = base + (i + rng.range(-0.3, 0.3)) * TAU / n;
    const r = rng.range(0.38, 1.0);
    ring.push([Math.cos(a) * r * sx, Math.sin(a) * r * sz]);
  }
  let pts = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    pts.push(p);
    if (rng.chance(T.wiggle)) {                           // a dent pulled towards the middle: hairpin pair or esses
      const t = rng.range(0.4, 0.6), pull = rng.range(0.22, 0.5);
      pts.push([(p[0] + (q[0] - p[0]) * t) * (1 - pull), (p[1] + (q[1] - p[1]) * t) * (1 - pull)]);
    }
  }
  if (rng.chance(0.5)) pts.reverse();
  const m = pts.length;
  let per = 0;
  for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % m]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const kk = target * 1.08 / per;
  pts = pts.map(p => [p[0] * kk, p[1] * kk]);
  const poly = [];
  for (let i = 0; i < m; i++) {
    const arc = fillet(rng, T, pts[(i - 1 + m) % m], pts[i], pts[(i + 1) % m]);
    if (!arc) return null;
    poly.push(...arc);
  }
  return poly;
}

// Round off corner v (coming from a, going to b) with an arc; returns its points, or null if it cannot fit.
function fillet(rng, T, a, v, b, fixedR) {
  const lin = Math.hypot(v[0] - a[0], v[1] - a[1]), lout = Math.hypot(b[0] - v[0], b[1] - v[1]);
  const din = norm(v[0] - a[0], v[1] - a[1]), dout = norm(b[0] - v[0], b[1] - v[1]);
  const theta = Math.atan2(din[0] * dout[1] - din[1] * dout[0], din[0] * dout[0] + din[1] * dout[1]);
  const th = Math.abs(theta), turn = Math.sign(theta) || 1;
  if (th < 0.03) return [v];
  if (th > 2.75) return null;                             // sharper than a hairpin
  const tanHalf = Math.tan(th / 2);
  let R = fixedR || (T.cornerR[0] + (T.cornerR[1] - T.cornerR[0]) * Math.pow(rng.next(), 1.6));
  R = Math.min(R, 0.46 * Math.min(lin, lout) / tanHalf);
  if (R < T.minRadius * 1.12) return null;                // does not fit between its straights
  const tl = R * tanHalf;
  const A = [v[0] - din[0] * tl, v[1] - din[1] * tl];
  const O = [A[0] - din[1] * R * turn, A[1] + din[0] * R * turn];
  const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]);
  const steps = Math.max(2, Math.ceil(th / 0.07));
  const out = [];
  for (let q = 0; q <= steps; q++) {
    const ang = a0 + turn * th * (q / steps);
    out.push([O[0] + Math.cos(ang) * R, O[1] + Math.sin(ang) * R]);
  }
  return out;
}

// Point to point: a walk made of straights and corners that keeps heading roughly one way
// (never more than `wander` off it, except inside a switchback pair).
function stagePath(rng, T, target) {
  const P = T.p2p;
  let x = 0, z = 0, h = 0, len = 0;
  const pts = [[0, 0]];
  const STEP = 4;
  const line = l => {
    const k = Math.max(1, Math.round(l / STEP));
    for (let i = 0; i < k; i++) { x += Math.cos(h) * l / k; z += Math.sin(h) * l / k; pts.push([x, z]); }
    len += l;
  };
  const arc = (R, ang) => {
    const k = Math.max(2, Math.ceil(Math.abs(ang) * R / STEP)), dA = ang / k, chord = 2 * R * Math.sin(Math.abs(dA) / 2);
    for (let i = 0; i < k; i++) { h += dA / 2; x += Math.cos(h) * chord; z += Math.sin(h) * chord; h += dA / 2; pts.push([x, z]); }
    len += Math.abs(ang) * R;
  };
  const cornerR = () => T.cornerR[0] + (T.cornerR[1] - T.cornerR[0]) * Math.pow(rng.next(), 1.6);
  line(RUN_UP + rng.range(50, 100));
  const goal = target - RUN_OUT - 40;
  let lastSwitch = -1e9;
  while (len < goal) {
    const r = rng.next();
    if (P.switchbacks && r < P.switchbacks && Math.abs(h) < 0.45 && len - lastSwitch > 250 && goal - len > 300) {
      const R = rng.range(T.minRadius * 1.15, T.minRadius * 1.5), side = rng.sign();
      arc(R, side * Math.PI); line(rng.range(45, 90)); arc(R, -side * Math.PI);
      line(rng.range(25, 60));
      lastSwitch = len;
      continue;
    }
    if (r < (P.switchbacks || 0) + 0.4) { line(rng.range(P.straight[0], P.straight[1])); continue; }
    const R = cornerR();
    let ang = rng.range(P.corner[0], P.corner[1]);
    if (R > 60) ang = Math.min(ang, 1.1);                 // big radius: a sweeper, not a loop
    let dir = rng.sign();
    if (Math.abs(h + dir * ang) > P.wander) dir = -Math.sign(h) || dir;
    if (Math.abs(h + dir * ang) > P.wander) ang = Math.max(0.3, P.wander - Math.abs(h));
    arc(R, dir * ang);
    if (rng.chance(0.55)) line(rng.range(15, 50));
  }
  if (Math.abs(h) > 0.5) arc(Math.max(T.minRadius * 2, 50), -h * 0.6);   // head home-ish for the finish
  line(RUN_OUT + 20);
  const rot = rng.range(0, TAU), c = Math.cos(rot), s = Math.sin(rot);
  return pts.map(([a, b]) => [a * c - b * s, a * s + b * c]);
}

// City circuit: grow a blob of grid cells, trace its outline, round the corners.
function gridLoop(rng, T) {
  const C = T.cell;
  const target = rng.int(T.cells[0], T.cells[1]);
  const has = new Set(['0,0']), list = [[0, 0]];
  const key = (a, b) => a + ',' + b;
  for (let guard = 0; list.length < target && guard < 500; guard++) {
    const [cx, cz] = rng.pick(list);
    const [dx, dz] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    const ax = cx + dx, az = cz + dz;
    if (has.has(key(ax, az))) continue;
    has.add(key(ax, az));
    if (pinched(has, ax, az) || holed(has, list.concat([[ax, az]]))) { has.delete(key(ax, az)); continue; }
    list.push([ax, az]);
  }
  const H = (a, b) => has.has(key(a, b));
  const edges = new Map();
  for (const [cx, cz] of list) {
    if (!H(cx, cz - 1)) edges.set(key(cx, cz), [cx + 1, cz]);
    if (!H(cx + 1, cz)) edges.set(key(cx + 1, cz), [cx + 1, cz + 1]);
    if (!H(cx, cz + 1)) edges.set(key(cx + 1, cz + 1), [cx, cz + 1]);
    if (!H(cx - 1, cz)) edges.set(key(cx, cz + 1), [cx, cz]);
  }
  const startK = edges.keys().next().value;
  let [px, pz] = startK.split(',').map(Number);
  const verts = [];
  for (let guard = 0; guard < 400; guard++) {
    verts.push([px, pz]);
    const nxt = edges.get(key(px, pz));
    if (!nxt) return null;
    [px, pz] = nxt;
    if (key(px, pz) === startK) break;
  }
  let corners = verts.filter((v, i) => {
    const a = verts[(i - 1 + verts.length) % verts.length], b = verts[(i + 1) % verts.length];
    return (v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0]) !== 0;
  });
  if (corners.length < 4) return null;
  let mx = 0, mz = 0;
  for (const [cx, cz] of list) { mx += cx + 0.5; mz += cz + 0.5; }
  mx = Math.round(mx / list.length); mz = Math.round(mz / list.length);
  corners = corners.map(([a, b]) => [(a - mx) * C, (b - mz) * C]);
  if (rng.chance(0.5)) corners.reverse();
  const m = corners.length, poly = [];
  for (let i = 0; i < m; i++) {
    const R = rng.range(T.cornerR[0], T.cornerR[1]);
    const arc = fillet(rng, T, corners[(i - 1 + m) % m], corners[i], corners[(i + 1) % m], R);
    if (!arc) return null;
    poly.push(...arc);
  }
  const cells = new Set();
  for (const [cx, cz] of list) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) cells.add(key(cx + a - mx, cz + b - mz));
  return { poly, cells, C };
}

// City sprint: a walk along the streets that never visits a crossing twice, then corners rounded off.
function gridWalk(rng, T) {
  const C = T.cell, P = T.p2p;
  const edgesWanted = Math.round(rng.range(P.length[0], P.length[1]) / C);
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const key = (a, b) => a + ',' + b;
  const visited = new Set([key(0, 0)]), path = [[0, 0]];
  let dir = 0, run = 0;
  for (let e = 0; e < edgesWanted; e++) {
    const [lx, lz] = path[path.length - 1];
    const force = e < 2 || e >= edgesWanted - 3;            // straight start and a straight run-out
    const opts = [];
    for (const turn of force ? [0] : [0, 1, -1]) {
      const nd = (dir + turn + 4) % 4, ax = lx + D[nd][0], az = lz + D[nd][1];
      if (visited.has(key(ax, az))) continue;
      const w = turn === 0 ? (run >= 3 ? 0.25 : 0.5) : (nd === 2 ? 0.08 : 0.25);
      opts.push([nd, ax, az, w, turn]);
    }
    if (!opts.length) return null;
    let r = rng.next() * opts.reduce((t, o) => t + o[3], 0), pick = opts[0];
    for (const o of opts) { r -= o[3]; if (r <= 0) { pick = o; break; } }
    dir = pick[0]; run = pick[4] === 0 ? run + 1 : 0;
    visited.add(key(pick[1], pick[2])); path.push([pick[1], pick[2]]);
  }
  const corners = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], v = path[i], b = path[i + 1];
    if ((v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0]) !== 0) corners.push(v);
  }
  corners.push(path[path.length - 1]);
  const W = corners.map(([a, b]) => [a * C, b * C]);
  const poly = [W[0]];
  for (let i = 1; i < W.length - 1; i++) {
    const arc = fillet(rng, T, W[i - 1], W[i], W[i + 1], rng.range(T.cornerR[0], T.cornerR[1]));
    if (!arc) return null;
    poly.push(...arc);
  }
  poly.push(W[W.length - 1]);
  const cells = new Set();
  for (const [vx, vz] of path) for (let a = -2; a <= 1; a++) for (let b = -2; b <= 1; b++) cells.add(key(vx + a, vz + b));
  return { poly, cells, C };
}

function pinched(has, ax, az) {
  const H = (a, b) => has.has(a + ',' + b);
  for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
    const x0 = ax + ox, z0 = az + oz;
    const a = H(x0, z0), b = H(x0 + 1, z0), c = H(x0, z0 + 1), d = H(x0 + 1, z0 + 1);
    if ((a && d && !b && !c) || (b && c && !a && !d)) return true;
  }
  return false;
}

function holed(has, list) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [a, b] of list) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); }
  x0--; x1++; z0--; z1++;
  const seen = new Set([x0 + ',' + z0]), stack = [[x0, z0]];
  let empty = 0;
  for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) if (!has.has(a + ',' + b)) empty++;
  let reached = 0;
  while (stack.length) {
    const [a, b] = stack.pop(); reached++;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = a + dx, d = b + dz, kk = c + ',' + d;
      if (c < x0 || c > x1 || d < z0 || d > z1 || seen.has(kk) || has.has(kk)) continue;
      seen.add(kk); stack.push([c, d]);
    }
  }
  return reached !== empty;
}

function fallbackLoop() {
  const pts = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU;
    pts.push([Math.cos(a) * 320, Math.sin(a) * 220 + Math.sin(a * 3) * 18]);
  }
  return pts;
}

function fallbackPath() {
  const pts = [];
  for (let s = 0; s <= 2100; s += 4) pts.push([s, s < 120 || s > 1880 ? 0 : 90 * Math.sin((s - 120) / 1760 * TAU)]);
  return pts;
}

// Closed centripetal Catmull-Rom spline through the points -> dense polyline (used for the safe oval).
function splineLoop(pts) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < 24; j++) out.push(catmullRom(p0, p1, p2, p3, j / 24));
  }
  return out;
}

function catmullRom(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => { const w = (tt - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]; };
  const A1 = mix(p0, p1, t0, t1), A2 = mix(p1, p2, t1, t2), A3 = mix(p2, p3, t2, t3);
  const B1 = mix(A1, A2, t0, t2), B2 = mix(A2, A3, t1, t3);
  return mix(B1, B2, t1, t2);
}

// Resample to even ~2 m steps (scaled to targetLen if given), soften the joins, run the checks.
function finishShape(poly, T, wall, closed, targetLen, lenRange, force = false) {
  const m = poly.length, segs = closed ? m : m - 1;
  let L0 = 0;
  for (let i = 0; i < segs; i++) { const a = poly[i], b = poly[(i + 1) % m]; L0 += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const scale = targetLen ? targetLen / L0 : 1;
  const L = L0 * scale;
  if (!force && lenRange && (L < lenRange[0] || L > lenRange[1])) return null;
  const nSeg = Math.max(64, Math.round(L / 2)), ds = L / nSeg;
  const n = closed ? nSeg : nSeg + 1;
  const x = new Float32Array(n), z = new Float32Array(n);
  let seg = 0, segStart = 0;
  let a = poly[0], b = poly[1 % m], segLen = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale;
  for (let i = 0; i < n; i++) {
    const s = Math.min(i * ds, L);
    while (s > segStart + segLen && seg < segs - 1) {
      segStart += segLen; seg++;
      a = poly[seg]; b = poly[(seg + 1) % m]; segLen = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale;
    }
    const t = segLen > 0 ? clamp((s - segStart) / segLen, 0, 1) : 0;
    x[i] = (a[0] + (b[0] - a[0]) * t) * scale;
    z[i] = (a[1] + (b[1] - a[1]) * t) * scale;
  }
  for (let pass = 0; pass < (T.smooth || 0); pass++) {     // soften the straight-to-arc joins
    const px = Float32Array.from(x), pz = Float32Array.from(z);
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const ia = (i - 1 + n) % n, ib = (i + 1) % n;
      x[i] = 0.25 * px[ia] + 0.5 * px[i] + 0.25 * px[ib];
      z[i] = 0.25 * pz[ia] + 0.5 * pz[i] + 0.25 * pz[ib];
    }
  }
  if (!force) {
    const k = curvature(x, z, n, ds, closed);
    let maxK = 0;
    for (let i = 0; i < n; i++) maxK = Math.max(maxK, Math.abs(k[i]));
    if (maxK > 1 / T.minRadius) return null;
    if (!apartEnough(x, z, n, ds, 2 * wall + 7, Math.PI * (T.minRadius + wall) + 12, closed)) return null;
  }
  return { x, z, n, ds };
}

// No two parts of the road closer than `gap` (centre to centre), except neighbours along the road.
function apartEnough(x, z, n, ds, gap, skipLen, closed) {
  const cell = gap, grid = new Map();
  for (let i = 0; i < n; i++) {
    const kk = Math.floor(x[i] / cell) + ',' + Math.floor(z[i] / cell);
    let l = grid.get(kk); if (!l) grid.set(kk, l = []);
    l.push(i);
  }
  const skip = Math.ceil(skipLen / ds), g2 = gap * gap;
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(x[i] / cell), cz = Math.floor(z[i] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = grid.get((cx + dx) + ',' + (cz + dz));
      if (!l) continue;
      for (const j of l) {
        if (j <= i) continue;
        let sep = j - i; if (closed) sep = Math.min(sep, n - sep);
        if (sep <= skip) continue;
        const ex = x[i] - x[j], ez = z[i] - z[j];
        if (ex * ex + ez * ez < g2) return false;
      }
    }
  }
  return true;
}

// ---------- helpers ----------

function norm(a, b) { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; }

function rotate(arr, by) {
  const n = arr.length, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = arr[(i + by) % n];
  return out;
}

function tangents(x, z, n, closed) {
  const tx = new Float32Array(n), tz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = i - 1, b = i + 1;
    if (closed) { a = (a + n) % n; b = b % n; } else { a = Math.max(0, a); b = Math.min(n - 1, b); }
    const [u, v] = norm(x[b] - x[a], z[b] - z[a]);
    tx[i] = u; tz[i] = v;
  }
  return { tx, tz };
}

// Signed curvature (1/m): + turns right, - turns left. Lightly smoothed.
function curvature(x, z, n, ds, closed) {
  const raw = new Float32Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) continue;
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const ux = x[i] - x[a], uz = z[i] - z[a], vx = x[b] - x[i], vz = z[b] - z[i];
    raw[i] = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) / ds;
  }
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = -2; j <= 2; j++) {
      let q = i + j;
      if (closed) q = (q + n) % n; else if (q < 0 || q >= n) continue;
      s += raw[q]; c++;
    }
    out[i] = s / c;
  }
  return out;
}

function limitGrade(y, n, ds, maxGrade, closed) {
  let worst = 0;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) worst = Math.max(worst, Math.abs(y[(i + 1) % n] - y[i]) / ds);
  if (worst > maxGrade) { const f = maxGrade / worst; for (let i = 0; i < n; i++) y[i] *= f; }
}

function straightRuns(k, n, ds, kMax) {
  const runs = [];
  let start = -1;
  for (let i = 0; i <= n; i++) {
    const ok = i < n && Math.abs(k[i]) < kMax;
    if (ok && start < 0) start = i;
    if (!ok && start >= 0) { runs.push({ i0: start, len: (i - start) * ds }); start = -1; }
  }
  return runs;
}

function findCorners(k, n, ds, closed) {
  const out = [];
  const kOn = 1 / 90;
  let s0 = 0;
  if (closed) { while (s0 < n && Math.abs(k[s0]) >= kOn) s0++; if (s0 >= n) return out; }
  const at = i => closed ? (s0 + i) % n : i;
  let i = 0;
  while (i < n) {
    const idx = at(i);
    if (Math.abs(k[idx]) >= kOn) {
      const dir = Math.sign(k[idx]);
      let j = i, angle = 0, maxK = 0, apex = idx;
      while (j < n) {
        const q = at(j);
        if (Math.abs(k[q]) < kOn || Math.sign(k[q]) !== dir) break;
        angle += k[q] * ds;
        if (Math.abs(k[q]) > maxK) { maxK = Math.abs(k[q]); apex = q; }
        j++;
      }
      out.push({ i0: idx, i1: at(j - 1), apex, dir, angle, radius: 1 / maxK });
      i = j;
    } else i++;
  }
  return out;
}

function bounds(x, z, n) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); z0 = Math.min(z0, z[i]); z1 = Math.max(z1, z[i]); }
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, size: Math.max(x1 - x0, z1 - z0) };
}

// Distance from every 4 m cell to the nearest road centre (up to R), and that road point's height.
export const FIELD_R = 80;
function distanceField(track) {
  const cell = 4, margin = 240, R = FIELD_R;
  const b = track.bounds;
  const x0 = b.x0 - margin, z0 = b.z0 - margin;
  const cols = Math.ceil((b.x1 - b.x0 + 2 * margin) / cell) + 1, rows = Math.ceil((b.z1 - b.z0 + 2 * margin) / cell) + 1;
  const dist = new Float32Array(cols * rows).fill(R), h = new Float32Array(cols * rows), near = new Int32Array(cols * rows).fill(-1);
  const rc = Math.ceil(R / cell);
  const { x, z, y, n } = track;
  for (let i = 0; i < n; i++) {
    const ci = (x[i] - x0) / cell, cj = (z[i] - z0) / cell;
    const i0 = Math.max(0, Math.floor(ci - rc)), i1 = Math.min(cols - 1, Math.ceil(ci + rc));
    const j0 = Math.max(0, Math.floor(cj - rc)), j1 = Math.min(rows - 1, Math.ceil(cj + rc));
    for (let jj = j0; jj <= j1; jj++) {
      const dz = (jj - cj) * cell, row = jj * cols;
      for (let ii = i0; ii <= i1; ii++) {
        const dx = (ii - ci) * cell, d = Math.sqrt(dx * dx + dz * dz);
        if (d < dist[row + ii]) { dist[row + ii] = d; h[row + ii] = y[i]; near[row + ii] = i; }
      }
    }
  }
  return { x0, z0, cell, cols, rows, dist, h, near, R };
}

// Bilinear look-up in the distance map: { d, h } (d = R when far from the road, Infinity outside the map).
export function fieldAt(field, px, pz) {
  const fx = (px - field.x0) / field.cell, fz = (pz - field.z0) / field.cell;
  const i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= field.cols - 1 || j >= field.rows - 1) return { d: Infinity, h: 0 };
  const u = fx - i, v = fz - j, c = field.cols;
  const a = j * c + i, b2 = a + 1, c2 = a + c, d2 = a + c + 1;
  const D = field.dist, H = field.h;
  return {
    d: (D[a] * (1 - u) + D[b2] * u) * (1 - v) + (D[c2] * (1 - u) + D[d2] * u) * v,
    h: (H[a] * (1 - u) + H[b2] * u) * (1 - v) + (H[c2] * (1 - u) + H[d2] * u) * v,
  };
}

// City blocks: each listed grid cell gets 1 to 4 buildings, set back from the streets so they never touch the
// road or its barriers (the road always runs along cell edges).
function cityBlocks(grid, rng, wall) {
  const { C, cells } = grid;
  const inset = wall + 3.5, out = [];
  const list = [...cells].map(k => k.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cx0 = 0, cz0 = 0;
  for (const [a, b] of list) { cx0 += a; cz0 += b; }
  cx0 /= list.length; cz0 /= list.length;
  for (const [cx, cz] of list) {
    const bx0 = cx * C + inset, bx1 = (cx + 1) * C - inset, bz0 = cz * C + inset, bz1 = (cz + 1) * C - inset;
    const far = Math.hypot(cx + 0.5 - cx0, cz + 0.5 - cz0);
    const split = rng.pick([1, 2, 2, 4]);
    const lots = [];
    if (split === 1) lots.push([bx0, bz0, bx1, bz1]);
    else if (split === 2) {
      const cut = rng.range(0.35, 0.65);
      if (rng.chance(0.5)) { const xm = bx0 + (bx1 - bx0) * cut; lots.push([bx0, bz0, xm - 2, bz1], [xm + 2, bz0, bx1, bz1]); }
      else { const zm = bz0 + (bz1 - bz0) * cut; lots.push([bx0, bz0, bx1, zm - 2], [bx0, zm + 2, bx1, bz1]); }
    } else {
      const xm = (bx0 + bx1) / 2, zm = (bz0 + bz1) / 2;
      lots.push([bx0, bz0, xm - 2, zm - 2], [xm + 2, bz0, bx1, zm - 2], [bx0, zm + 2, xm - 2, bz1], [xm + 2, zm + 2, bx1, bz1]);
    }
    for (const [a, b, c, d] of lots) {
      if (rng.chance(0.08)) continue;                     // a little plaza now and then
      let h = rng.range(14, 55);
      if (rng.chance(0.18)) h = rng.range(70, 150);       // towers
      h *= 1 + Math.min(0.6, far * 0.06);                 // the skyline rises further out
      out.push({ x: (a + c) / 2, z: (b + d) / 2, w: c - a, d: d - b, h, hue: rng.int(0, 4), seed: rng.int(0, 1e6) });
    }
  }
  return out;
}

// Scenery spots per type: Float32Array of [x, z, scale, angle] * count. Nothing lands on the road or its barriers.
function placeScenery(track, W, rng) {
  const out = {};
  const { n, x, z, nx, nz, wall } = track;
  const noiseSeed = rng.int(1, 1e6);
  W.scenery.forEach((layer, li) => {
    const list = [];
    const far = wall + layer.near >= track.field.R - 2;   // beyond the distance map: measure directly
    let tries = 0;
    while (list.length < layer.count * 4 && tries < layer.count * 14) {
      tries++;
      const i = rng.int(0, n - 1), side = rng.sign();
      const dist = wall + layer.near + (layer.far - layer.near) * Math.pow(rng.next(), 1.5);
      const px = x[i] + nx[i] * side * dist + rng.range(-6, 6), pz = z[i] + nz[i] * side * dist + rng.range(-6, 6);
      const d = far ? nearestDist(track, px, pz) : fieldAt(track.field, px, pz).d;
      if (d < wall + layer.near) continue;
      if (!track.closed && beyondEnds(track, px, pz, wall + layer.near)) continue;
      if (layer.clump > 0) {
        const m = smoothstep(0.38, 0.62, fbm2(px / 110, pz / 110, noiseSeed + li * 101, 3));
        if (rng.next() > 1 - layer.clump + layer.clump * m) continue;
      }
      list.push(px, pz, rng.range(0.7, 1.35), rng.range(0, TAU));
    }
    out[layer.type] = new Float32Array(list);
  });
  return out;
}

// Point to point: keep the strip straight past each end of the road clear (the view down the run-up and run-out).
function beyondEnds(track, px, pz, clear) {
  const { n, x, z, tx, tz } = track;
  for (const [i, sgn] of [[0, -1], [n - 1, 1]]) {
    const ax = (px - x[i]) * tx[i] * sgn + (pz - z[i]) * tz[i] * sgn;     // distance past the end
    const side = Math.abs(-(px - x[i]) * tz[i] + (pz - z[i]) * tx[i]);
    if (ax > -2 && ax < 60 && side < clear) return true;
  }
  return false;
}

function nearestDist(track, px, pz) {
  let best = Infinity;
  for (let i = 0; i < track.n; i += 2) best = Math.min(best, Math.hypot(px - track.x[i], pz - track.z[i]));
  return best;
}

function stats(track) {
  const { n, y, surf, surfList, corners, jumps } = track;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
  const mix = {};
  for (let i = 0; i < n; i++) { const s = surfList[surf[i]]; mix[s] = (mix[s] || 0) + 1; }
  for (const s in mix) mix[s] = Math.round(mix[s] / n * 100);
  const real = corners.filter(c => Math.abs(c.angle) > 0.5);
  return {
    length: Math.round(track.timed),
    corners: real.length,
    hairpins: real.filter(c => Math.abs(c.angle) > 2.2 && c.radius < 32).length,
    jumps: jumps.length,
    climb: Math.round(hi - lo),
    mix,
  };
}
