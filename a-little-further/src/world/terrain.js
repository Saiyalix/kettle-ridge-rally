// The ground: its height everywhere, in 64 m chunks. Owner: tracks. No three.js here.
//
// ============================ WHAT GRAPHICS (AND OTHERS) CAN USE ============================
// All of these are methods of the Route object.
//
// GROUND GRID. The ground is a grid of 4 m triangles. Chunk (cx, cz) covers x = cx*64 .. cx*64+64, z = cz*64 .. cz*64+64.
//   route.groundChunk(cx, cz, res = 4) -> { cx, cz, x0, z0, res, n, heights, weights, kind, road, min, max, version }
//       Builds the chunk when needed (1-2 ms), else returns it from the cache. Don't write into it.
//       n = cells per side (64 / res). Vertex (ix, iz), 0..n, is number iz*(n+1)+ix, at x0 + ix*res, z0 + iz*res.
//       heights : Float32Array((n+1)^2), world y.
//       weights : Float32Array((n+1)^2 * 6), how much of each region is here, in the order REGION_IDS
//                 (meadow pines coast autumn canyon snow). Adds up to 1. Colour = sum of weight * your palette. Smooth.
//       kind    : Uint8Array((n+1)^2), see GROUND: 0 plain region ground, 1 beach, 2 under water, 3 stop or lay-by, 4 cliff / steep.
//       road    : true when a road runs through or right beside this chunk.
//       res 8 or 16 = every 2nd / 4th vertex of the same grid, for far away. Use res 4 where road is true, or the road sinks
//       into the ground. Neighbours with another res: hang a skirt a few metres down along the edges.
//   Triangles: each cell is cut from (ix+1, iz) to (ix, iz+1):  [00, 01, 10] and [11, 10, 01]  (first digit = ix, both wound
//       so they face up). Cut it the same way and wheels touch what is drawn.
//   route.groundReady(cx, cz) -> true when the chunk is built and up to date (then groundChunk and scatter are cheap).
//   route.changedChunks() -> [{cx, cz}, ...] chunks that were built before and are out of date since your last call (a road was
//       added or removed near them). Build their mesh and scatter again when you have time; keep the old mesh until then.
//       Nearly always 400+ m from the bike. Call it once a frame; [] mostly.
//   route.prepare(x, z, radius, max = 1) -> chunks still to do. Builds up to `max` missing chunks (ground + scatter), nearest first.
//
// ROAD. Lies as an exact surface over the grid; the grid is about 0.2 m lower under it. Beside it a shoulder of SHOULDER metres
// slopes from the road's edge down to the grid.
//   route.strip(leg, i0 = 0, i1 = leg.n-1) -> { rows, cols:7, pos:Float64Array(rows*cols*3), d:Float32Array(rows*cols) }
//       Ready-made vertices (world x, y, z) for the ribbon of samples i0..i1. Columns from left to right: outer shoulder, mid
//       shoulder, road edge, centre, road edge, mid shoulder, outer shoulder. The outer column is tucked 6 cm into the ground.
//       Subtract your own origin before you put them in a Float32Array.
//       The road leans over in bends (leg.cant, see dips.js): its height at d metres right of the middle is leg.at(s, d).y, not leg.y.
//   leg.mouth : up to this s (about 50-80 m) the two roads of a fork overlap. There both have the road surface of the leg before
//               (leg.surfaceAt(s)) and the same height, so give them the same colour there and start painted lines after it.
//   leg.surfaceAt(s) -> 'tarmac' | 'gravel' | ...  ;  leg.from = region id of the leg before (blend over the first ~200 m)
//
// WATER. The sea is always at y = 0, and everything that is not sea is above 0: one flat sheet at y = 0 near the bike is right.
//   leg.sea : 0, or the side the sea is on (-1 left, 1 right).
//   route.waters -> [{ type:'lake', leg, x, z, r, level }                a flat disc of radius r*1.35 at height `level` is right
//                    { type:'stream', leg, pts:[{x, y, z, w}], ford, ... }]   see fords.js
//   route.water(x, z) -> the level when this spot is under water, else null.
//
// COLOURS / REGIONS
//   route.regionMix(x, z, out) -> { a, b, t }     the two strongest regions here
//   route.regionWeights(x, z, out) -> Float32Array(6) in the order REGION_IDS (smooth, better for colours)
//
// THINGS that change the height: ramps, potholes (9 cm dips), branches (7 cm humps). They are in route.height, not in the
// strip or the grid. rampHeight(thing, along, across) (things.js) gives the ramp's shape so it can be drawn to match.
// SCENERY sizes at scale 1 are in regions.js (SIZES).
// =============================================================================================

import { clamp, lerp, smoothstep, noise2, fbm2 } from '../core/math.js';
import { REGION_INDEX } from './regions.js';
import { bumpHeight } from './things.js';

export const CHUNK = 64, CELL = 4, SHOULDER = 1.6;
export const GROUND = { region: 0, beach: 1, water: 2, pad: 3, cliff: 4 };
const N = CHUNK / CELL, NV = N + 1;
const LAT = 16, NL = CHUNK / LAT + 1;       // coarse lattice for everything that changes slowly
export const KERNEL = 90, SPREAD = 0.35;           // roads up to KERNEL + SPREAD * distance further away than the nearest one still count (smooth borders)
const NEAR = 60;                            // pieces of road up to here from a chunk shape its ground
const BENCH = 5.8;                          // level ground beside the road's edge: one grid triangle's diagonal
const DROP = 0.22;                          // how far the grid lies under the road
const HASH = 16;                            // cell size of the road index
export const chunkKey = (cx, cz) => ((cx & 0x7fff) << 15) | (cz & 0x7fff);

export class Ground {
  constructor(seed) {
    this.seed = seed | 0;
    this.legs = [];                         // roads that shape the land: the live ones and the ones just left behind ("ghosts")
    this.chunks = new Map(); this.cells = new Map(); this.changed = [];
    this.last = null; this.version = 0; this.built = 0;
    this.hit = { leg: null, i: 0, t: 0, d: 0, w: 0, s: 0 };
    this.nearD = new Float32Array(NV * NV); this.nearY = new Float32Array(NV * NV); this.nearLow = new Float32Array(NV * NV);
    this.lat = { alt: new Float32Array(NL * NL), dist: new Float32Array(NL * NL), sea: new Float32Array(NL * NL), tilt: new Float32Array(NL * NL), w: new Float32Array(NL * NL * 6) };
    this.scratch = new Float32Array(4096);
    this.broken = new Map();                // fences ridden through: key -> which way they fell
  }

  // ------------------------------------------------------------ roads in and out
  // Every road gets a light version of itself (a point every 16 m) for the slow-changing things.
  addLeg(leg) {
    const every = 4, m = Math.ceil((leg.n - 1) / every) + 1, f = {
      n: m, x: new Float64Array(m), z: new Float64Array(m), rx: new Float32Array(m), rz: new Float32Array(m), alt: new Float32Array(m), mix: new Float32Array(m),
      sea: new Float32Array(m), tilt: new Float32Array(m), a: REGION_INDEX[leg.from], b: REGION_INDEX[leg.spec.region],
    };
    const p = leg.prev, sea0 = p ? p.sea : leg.sea, tilt0 = p ? p.tilt : leg.tilt;
    const stay = sea0 && ((leg.side === 'left') === (sea0 < 0));     // the fork's road on the sea side keeps the sea longer
    for (let j = 0; j < m; j++) {
      const i = Math.min(leg.n - 1, j * every), s = i * leg.step, h = leg.h[i];
      f.x[j] = leg.x[i]; f.z[j] = leg.z[i]; f.rx[j] = -Math.cos(h); f.rz[j] = Math.sin(h); f.alt[j] = leg.alt[i];
      f.mix[j] = smoothstep(10, 210, s);
      f.sea[j] = sea0 === leg.sea ? leg.sea : sea0 * (1 - smoothstep(0, stay ? 300 : 140, s)) + leg.sea * smoothstep(120, 420, s);
      f.tilt[j] = lerp(tilt0, leg.tilt, smoothstep(0, 320, s));
    }
    leg.field = f;
    leg.sin = new Float64Array(leg.n); leg.cos = new Float64Array(leg.n);
    for (let i = 0; i < leg.n; i++) { leg.sin[i] = Math.sin(leg.h[i]); leg.cos[i] = Math.cos(leg.h[i]); }
    this.box(leg);
    this.legs.push(leg);
    this.index(leg);
    // which finished chunks can feel it?
    for (const c of this.chunks.values()) {
      if (c.dirty) continue;
      const x = c.x0 + 32, z = c.z0 + 32, lim = reach(c.dist);
      if (boxDist(leg.bb, x, z) > lim) continue;
      for (let j = 0; j < m; j++) { const dx = f.x[j] - x, dz = f.z[j] - z; if (dx * dx + dz * dz < lim * lim) { this.spoil(c); break; } }
    }
  }
  box(leg) {
    const f = leg.field, bb = leg.bb = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (let j = 0; j < f.n; j++) { bb.x0 = Math.min(bb.x0, f.x[j]); bb.x1 = Math.max(bb.x1, f.x[j]); bb.z0 = Math.min(bb.z0, f.z[j]); bb.z1 = Math.max(bb.z1, f.z[j]); }
  }
  spoil(c) { if (!c.dirty) { c.dirty = true; this.changed.push({ cx: c.cx, cz: c.cz }); } }
  // The road itself is gone, but the land keeps its shape: nothing pops. Beyond `keep` metres the land forgets it.
  ghostLeg(leg, keep) {
    leg.ghost = true; this.unindex(leg);
    if (keep < leg.length) {
      const f = leg.field, m = Math.min(f.n, Math.max(2, Math.ceil(keep / (4 * leg.step)) + 1));
      const cut = new Set();
      for (const c of this.chunks.values()) if (!c.dirty && c.legs.includes(leg.id)) cut.add(c);
      for (const k of ['x', 'z', 'rx', 'rz', 'alt', 'mix', 'sea', 'tilt']) f[k] = f[k].subarray(0, m);
      const old = { n: f.n, x: leg.x, z: leg.z }; f.n = m; leg.keepN = Math.min(leg.n, (m - 1) * 4 + 1);
      leg.pads = leg.pads.filter(p => p.s < keep); leg.waters = leg.waters.filter(w => w.s < keep); leg.furniture = []; leg.trails = leg.trails.filter(t => t.s < keep);
      this.box(leg);
      for (const c of cut) {                                         // only where the part that is forgotten mattered
        const x = c.x0 + 32, z = c.z0 + 32, lim = reach(c.dist);
        for (let j = leg.keepN - 1; j < old.n * 4 && j < leg.n; j += 4) { const dx = old.x[j] - x, dz = old.z[j] - z; if (dx * dx + dz * dz < lim * lim) { this.spoil(c); break; } }
      }
    } else leg.keepN = leg.n;
  }
  dropLeg(leg) {
    const i = this.legs.indexOf(leg); if (i < 0) return;
    this.legs.splice(i, 1);
    if (!leg.ghost) this.unindex(leg);
    for (const c of this.chunks.values()) if (c.legs.includes(leg.id)) this.spoil(c);
  }
  forget(x, z, far) {
    for (const [k, c] of this.chunks) if (Math.abs(c.x0 + 32 - x) > far || Math.abs(c.z0 + 32 - z) > far) { this.chunks.delete(k); if (this.last === c) this.last = null; }
  }

  // ------------------------------------------------------------ road index: which pieces of road touch a 16 m cell
  eachCell(leg, fn) {
    for (let i = 0; i < leg.n - 1; i++) {
      const r = Math.max(leg.w[i], leg.w[i + 1]) + SHOULDER + 0.6;
      const x0 = Math.floor((Math.min(leg.x[i], leg.x[i + 1]) - r) / HASH), x1 = Math.floor((Math.max(leg.x[i], leg.x[i + 1]) + r) / HASH);
      const z0 = Math.floor((Math.min(leg.z[i], leg.z[i + 1]) - r) / HASH), z1 = Math.floor((Math.max(leg.z[i], leg.z[i + 1]) + r) / HASH);
      for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) fn(chunkKey(a, b), i);
    }
  }
  cell(k) { let c = this.cells.get(k); if (!c) this.cells.set(k, c = { legs: [], idx: [], bumps: null, patches: null }); return c; }
  index(leg) {
    this.eachCell(leg, (k, i) => { const c = this.cell(k); c.legs.push(leg); c.idx.push(i); });
    const around = (t, r, list) => {
      for (let a = Math.floor((t.x - r) / HASH); a <= Math.floor((t.x + r) / HASH); a++) for (let b = Math.floor((t.z - r) / HASH); b <= Math.floor((t.z + r) / HASH); b++) {
        const c = this.cell(chunkKey(a, b)); (c[list] ||= []).push(t);
      }
    };
    for (const t of leg.bumps) around(t, t.data.reach, 'bumps');
    for (const t of leg.patches) around(t, t.data.reach, 'patches');
  }
  unindex(leg) {
    for (const [k, c] of this.cells) {
      let touched = false;
      for (let i = c.legs.length - 1; i >= 0; i--) if (c.legs[i] === leg) { c.legs.splice(i, 1); c.idx.splice(i, 1); touched = true; }
      if (c.bumps) { c.bumps = c.bumps.filter(t => t.leg !== leg); if (!c.bumps.length) c.bumps = null; }
      if (c.patches) { c.patches = c.patches.filter(t => t.leg !== leg); if (!c.patches.length) c.patches = null; }
      if (touched || !c.legs.length) if (!c.legs.length && !c.bumps && !c.patches) this.cells.delete(k);
    }
  }

  // ------------------------------------------------------------ heights
  chunk(cx, cz) {
    const k = chunkKey(cx, cz); let c = this.chunks.get(k);
    if (!c || c.dirty) c = this.build(cx, cz, k, c);
    return c;
  }
  // The bare grid.
  grid(x, z) {
    let c = this.last;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    if (!c || c.cx !== cx || c.cz !== cz || c.dirty) c = this.last = this.chunk(cx, cz);
    const fx = (x - c.x0) / CELL, fz = (z - c.z0) / CELL;
    const ix = Math.min(N - 1, fx | 0), iz = Math.min(N - 1, fz | 0), u = fx - ix, v = fz - iz, H = c.heights, a = iz * NV + ix;
    const h10 = H[a + 1], h01 = H[a + NV];
    if (u + v <= 1) { const h = H[a]; return h + (h10 - h) * u + (h01 - h) * v; }
    const h = H[a + NV + 1]; return h + (h01 - h) * (1 - u) + (h10 - h) * (1 - v);
  }
  // The road over it. Fills this.hit with the nearest piece of road under the point (hit.leg = null: none).
  over(x, z, g) {
    const hit = this.hit; hit.leg = null;
    const c = this.cells.get(chunkKey(Math.floor(x / HASH), Math.floor(z / HASH)));
    if (!c) return g;
    let sw = 0, sy = 0, cover = 0, best = 1e9;
    for (let q = 0; q < c.idx.length; q++) {
      const L = c.legs[q], i = c.idx[q], j = i + 1;
      const a = (x - L.x[i]) * L.sin[i] + (z - L.z[i]) * L.cos[i]; if (a < 0) continue;
      const b = (x - L.x[j]) * L.sin[j] + (z - L.z[j]) * L.cos[j]; if (b >= 0) continue;
      const t = a / (a - b), sn = L.sin[i] + (L.sin[j] - L.sin[i]) * t, cs = L.cos[i] + (L.cos[j] - L.cos[i]) * t;
      const d = (z - L.z[i] - (L.z[j] - L.z[i]) * t) * sn - (x - L.x[i] - (L.x[j] - L.x[i]) * t) * cs;
      const w = L.w[i] + (L.w[j] - L.w[i]) * t, ad = d < 0 ? -d : d;
      if (ad >= w + SHOULDER) continue;
      const cv = ad <= w ? 1 : 1 - (ad - w) / SHOULDER, ww = cv * cv;
      sw += ww; sy += ww * (L.y[i] + (L.y[j] - L.y[i]) * t - (L.cant[i] + (L.cant[j] - L.cant[i]) * t) * (d > w ? w : d < -w ? -w : d));
      if (cv > cover) cover = cv;
      if (ad < best) { best = ad; hit.leg = L; hit.i = i; hit.t = t; hit.d = d; hit.w = w; }
    }
    let h = g;
    if (sw > 0) { const y = sy / sw; h = cover >= 1 ? y : Math.max(g, g + (y - g) * cover); }
    if (c.bumps) for (let q = 0; q < c.bumps.length; q++) h += bumpHeight(c.bumps[q], x, z);
    return h;
  }
  height(x, z) { return this.over(x, z, this.grid(x, z)); }

  // The land at one point as if no road, pad or water were close by (for placing lakes, streams, a lighthouse).
  landAt(x, z, legs = this.legs) {
    let dm = Infinity; const seg = [];
    for (const L of legs) { const f = L.field; for (let j = 0; j < f.n - 1; j++) {
      const ex = f.x[j + 1] - f.x[j], ez = f.z[j + 1] - f.z[j], t = clamp(((x - f.x[j]) * ex + (z - f.z[j]) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1);
      const dx = x - f.x[j] - ex * t, dz = z - f.z[j] - ez * t, d = Math.sqrt(dx * dx + dz * dz); if (d < dm) dm = d; if (d < dm * (1 + SPREAD) + KERNEL) seg.push(f, j, d);
    } }
    let sw = 0, alt = 0, sea = 0, tilt = 0; const W = new Float32Array(6);
    for (let q = 0; q < seg.length; q += 3) {
      const f = seg[q], j = seg[q + 1], e = 1 - (seg[q + 2] - dm) / (KERNEL + SPREAD * dm); if (e <= 0) continue;
      const w = e * e, dx = x - (f.x[j] + f.x[j + 1]) / 2, dz = z - (f.z[j] + f.z[j + 1]) / 2, side = (dx * f.rx[j] + dz * f.rz[j]) / Math.sqrt(dx * dx + dz * dz + 64);
      sw += w; alt += w * f.alt[j]; sea += w * f.sea[j] * side; tilt += w * f.tilt[j] * side; W[f.a] += w * (1 - f.mix[j]); W[f.b] += w * f.mix[j];
    }
    for (let r = 0; r < 6; r++) W[r] /= sw;
    return natural(x, z, this.seed, alt / sw, dm, sea / sw, tilt / sw, W);
  }

  // ------------------------------------------------------------ building a chunk
  build(cx, cz, key, old) {
    const x0 = cx * CHUNK, z0 = cz * CHUNK, mx = x0 + CHUNK / 2, mz = z0 + CHUNK / 2, seed = this.seed;
    const c = old || { cx, cz, x0, z0, res: CELL, n: N, heights: null, weights: null, kind: null };
    c.heights = new Float32Array(NV * NV); c.weights = new Float32Array(NV * NV * 6); c.kind = new Uint8Array(NV * NV);
    c.dirty = false; c.scatter = null; c.solids = null; c.lines = null; c.version = ++this.version; this.built++;

    // 1. which pieces of road matter for the slow-changing things
    const cand = [], S = this.scratch; let dmin = Infinity;
    for (const L of this.legs) if (boxDist(L.bb, mx, mz) < dmin) { const f = L.field; for (let j = 0; j < f.n; j++) { const dx = f.x[j] - mx, dz = f.z[j] - mz, d = Math.sqrt(dx * dx + dz * dz); if (d < dmin) dmin = d; } }
    const lim = reach(dmin), ids = c.legs = [];
    for (const L of this.legs) {
      if (boxDist(L.bb, mx, mz) > lim) continue;
      const f = L.field; let any = false;
      for (let j = 0; j < f.n - 1; j++) { const dx = f.x[j] - mx, dz = f.z[j] - mz; if (dx * dx + dz * dz < lim * lim) { cand.push(f, j); any = true; } }
      if (any) ids.push(L.id);
    }
    c.dist = dmin;

    // 2. coarse lattice: altitude of the land, regions, distance to the road, sea side, mountain side
    const lat = this.lat, nc = cand.length / 2;
    if (S.length < nc) this.scratch = new Float32Array(nc * 2);
    const D = this.scratch;
    for (let b = 0, o = 0; b < NL; b++) for (let a = 0; a < NL; a++, o++) {
      const px = x0 + a * LAT, pz = z0 + b * LAT; let dm = Infinity;
      for (let q = 0; q < nc; q++) {
        const f = cand[q * 2], j = cand[q * 2 + 1], ax = f.x[j], az = f.z[j], ex = f.x[j + 1] - ax, ez = f.z[j + 1] - az;
        const t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1), dx = px - ax - ex * t, dz = pz - az - ez * t;
        const d = Math.sqrt(dx * dx + dz * dz); D[q] = d; if (d < dm) dm = d;
      }
      const span = KERNEL + SPREAD * dm; let sw = 0, alt = 0, sea = 0, tilt = 0; const W = lat.w, w0 = o * 6;
      for (let r = 0; r < 6; r++) W[w0 + r] = 0;
      for (let q = 0; q < nc; q++) {
        const e = 1 - (D[q] - dm) / span; if (e <= 0) continue;
        const w = e * e, f = cand[q * 2], j = cand[q * 2 + 1], dx = px - (f.x[j] + f.x[j + 1]) / 2, dz = pz - (f.z[j] + f.z[j + 1]) / 2;
        const side = (dx * f.rx[j] + dz * f.rz[j]) / Math.sqrt(dx * dx + dz * dz + 64);   // -1 .. 1, + = right of the road
        sw += w; alt += w * f.alt[j]; sea += w * f.sea[j] * side; tilt += w * f.tilt[j] * side;
        const m = f.mix[j]; W[w0 + f.a] += w * (1 - m); W[w0 + f.b] += w * m;
      }
      lat.alt[o] = alt / sw; lat.sea[o] = sea / sw; lat.tilt[o] = tilt / sw; lat.dist[o] = dm;
      for (let r = 0; r < 6; r++) W[w0 + r] /= sw;
    }

    // 3. the road close by: per vertex the distance to its edge and its height there
    const near = c.near = [], ND = this.nearD, NY = this.nearY, NLo = this.nearLow;
    ND.fill(1e9);
    if (dmin < CHUNK * 0.71 + NEAR + 16) {
      const bx0 = x0 - NEAR, bx1 = x0 + CHUNK + NEAR, bz0 = z0 - NEAR, bz1 = z0 + CHUNK + NEAR;
      for (const L of this.legs) {
        if (L.bb.x0 > bx1 || L.bb.x1 < bx0 || L.bb.z0 > bz1 || L.bb.z1 < bz0) continue;
        const n = L.ghost ? L.keepN : L.n;
        for (let i = 0; i < n - 1; i++) { const x = L.x[i], z = L.z[i]; if (x > bx0 && x < bx1 && z > bz0 && z < bz1) near.push(L, i); }
      }
      if (near.length) for (let iz = 0, o = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++, o++) {
        const px = x0 + ix * CELL, pz = z0 + iz * CELL; let sw = 0, sy = 0, dm = 1e9, lo = 0;
        for (let q = 0; q < near.length; q += 2) {
          const L = near[q], i = near[q + 1], ax = L.x[i], az = L.z[i], dx0 = px - ax, dz0 = pz - az;
          const d0 = dx0 * dx0 + dz0 * dz0; if (d0 > 2900) continue;
          const ex = L.x[i + 1] - ax, ez = L.z[i + 1] - az;
          let t = (dx0 * ex + dz0 * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = dx0 - ex * t, dz = dz0 - ez * t, d2 = dx * dx + dz * dz, wi = L.w[i], ac = dz * L.sin[i] - dx * L.cos[i], y = L.y[i] + (L.y[i + 1] - L.y[i]) * t - (L.cant[i] + (L.cant[i + 1] - L.cant[i]) * t) * (ac > wi ? wi : ac < -wi ? -wi : ac);
          const g = 1 / (d2 + 1), w = g * g * g * fade(d2); sw += w; sy += w * y;
          const d = Math.sqrt(d2) - L.w[i]; if (d < dm) { dm = d; lo = y; }
        }
        if (sw > 0) { ND[o] = dm; NY[o] = sy / sw; NLo[o] = lo; }
      }
    }
    c.road = dmin < CHUNK * 0.71 + 26;

    // 4. pads and water close by
    const pads = c.pads = [], lakes = [], streams = [];
    for (const L of this.legs) {
      for (const p of L.pads) if (Math.abs(p.x - mx) < 72 && Math.abs(p.z - mz) < 72) pads.push(p);
      for (const w of L.waters) {
        if (w.type === 'lake') { if (Math.hypot(w.x - mx, w.z - mz) < w.r * 1.8 + 46) lakes.push(w); }
        else if (w.pts.some(p => Math.abs(p.x - mx) < 60 && Math.abs(p.z - mz) < 60)) streams.push(w);
      }
    }
    c.lakes = lakes; c.streams = streams;
    const trails = c.trails = []; for (const L of this.legs) for (const t of L.trails) if (Math.hypot(t.x - mx, t.z - mz) < 190) trails.push(t);

    // 5. vertex by vertex
    const H = c.heights, W6 = c.weights, K = c.kind, wv = WV;
    let lo = Infinity, hi = -Infinity;
    for (let iz = 0, o = 0; iz <= N; iz++) {
      const fz = iz * CELL / LAT, bz = Math.min(NL - 2, fz | 0), v = fz - bz;
      for (let ix = 0; ix <= N; ix++, o++) {
        const px = x0 + ix * CELL, pz = z0 + iz * CELL;
        const fx = ix * CELL / LAT, bx = Math.min(NL - 2, fx | 0), u = fx - bx, q = bz * NL + bx;
        const a = (1 - u) * (1 - v), b = u * (1 - v), e = (1 - u) * v, f = u * v;
        const at = A => A[q] * a + A[q + 1] * b + A[q + NL] * e + A[q + NL + 1] * f;
        for (let r = 0; r < 6; r++) W6[o * 6 + r] = wv[r] = lat.w[q * 6 + r] * a + lat.w[q * 6 + 6 + r] * b + lat.w[(q + NL) * 6 + r] * e + lat.w[(q + NL) * 6 + 6 + r] * f;
        const edge = ND[o];
        let h, kind = 0;
        const t = smoothstep(BENCH, BENCH + 34, edge);
        if (t > 0) {
          h = natural(px, pz, seed, at(lat.alt), at(lat.dist), at(lat.sea), at(lat.tilt), wv); kind = KIND.v;
          for (const w of lakes) h = lakeShape(w, px, pz, h);
          if (t < 1) { const r = NY[o] - DROP; h = r + (h - r) * t; if (t < 0.5 && kind === 1) kind = 0; }
        } else h = NY[o] - DROP;
        BANK.v = 0; for (const w of streams) h = streamShape(w, px, pz, h, edge); if (BANK.v && kind !== 3) kind = BANK.v;
        if (trails.length && edge > BENCH) { const m = smoothstep(BENCH, BENCH + 7, edge); for (const q of trails) h += (trailShape(q, px, pz, h) - h) * m; }
        for (const p of pads) {
          const dx = px - p.x, dz = pz - p.z, al = dx * p.sin + dz * p.cos, ac = dz * p.sin - dx * p.cos;
          const out = Math.max(Math.abs(al) - p.hl, Math.abs(ac) - p.hw);
          if (out < 20) { const m = 1 - smoothstep(BENCH, 20, out); h += (p.y + (p.g || 0) * clamp(al, -p.hl - 6, p.hl + 6) - h) * m; if (out < 1) kind = 3; }
        }
        if (edge < BENCH) h = Math.min(h, NLo[o] - 0.05);
        if (h < 0) kind = 2;
        for (const w of lakes) if (h < w.level && Math.hypot(px - w.x, pz - w.z) < w.r * 1.4) kind = 2;
        H[o] = h; K[o] = kind; if (h < lo) lo = h; if (h > hi) hi = h;
      }
    }
    for (let iz = 1, o; iz < N; iz++) for (let ix = 1; ix < N; ix++) {
      o = iz * NV + ix; if (K[o]) continue;
      const gx = H[o + 1] - H[o - 1], gz = H[o + NV] - H[o - NV]; if (gx * gx + gz * gz > 34) K[o] = 4;   // steeper than ~36 degrees
    }
    c.min = lo; c.max = hi;
    this.chunks.set(key, c);
    return c;
  }
}

// Which roads can matter to a chunk whose centre is `d` from the nearest one (half a chunk's diagonal of slack on both sides).
const reach = d => (d + 46) * (1 + SPREAD) + KERNEL + 46 + 24;
const WV = new Float32Array(6), KIND = { v: 0 }, BANK = { v: 0 };
const boxDist = (b, x, z) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
const fade = d2 => { const t = 1 - d2 / 2900; return t > 0 ? t * t : 0; };      // the road's say in the ground runs out before 54 m

// The land as it would be without roads close by. dist = metres to the nearest road, sea/tilt = -1..1 (which side, how much).
function natural(x, z, seed, alt, dist, sea, tilt, w) {
  KIND.v = 0;
  const near = smoothstep(8, 95, dist), far = smoothstep(50, 360, dist);
  let h = alt;
  if (w[0] > 0.002) {                       // Green Hills: long soft swells
    const big = fbm2(x / 270, z / 270, seed + 11, 3) - 0.48, small = noise2(x / 62, z / 62, seed + 12) - 0.5;
    h += w[0] * (big * (20 * near + 62 * far) + 7 * far + small * 3 * near);
  }
  if (w[1] > 0.002) {                       // Pine Woods: hillier, a slope up on one side, mountains behind
    const big = fbm2(x / 210, z / 210, seed + 21, 4) - 0.46, r = smoothstep(0.28, 0.92, fbm2(x / 300, z / 300, seed + 22, 2));
    h += w[1] * (big * (12 * near + 44 * far) + tilt * (5 * near + 20 * far) + r * 50 * far + (noise2(x / 38, z / 38, seed + 23) - 0.5) * 2 * near);
  }
  if (w[2] > 0.002) {                       // The Coast, land side: low dunes, then a green rise
    const big = fbm2(x / 190, z / 190, seed + 31, 3) - 0.42;
    h += w[2] * (big * (12 * near + 44 * far) + 14 * far + (noise2(x / 34, z / 34, seed + 32) - 0.5) * 2.2 * near);
  }
  if (w[3] > 0.002) {                       // Amber Valley: the land climbs away on both sides
    const big = fbm2(x / 230, z / 230, seed + 41, 4) - 0.47;
    h += w[3] * (big * (10 * near + 48 * far) + 26 * far * far + 3 * near + (noise2(x / 48, z / 48, seed + 42) - 0.5) * 2.2 * near);
  }
  if (w[4] > 0.002) {                       // Red Canyon: flat floor, stepped walls further off
    const n1 = noise2(x / 170, z / 170, seed + 51), n2 = noise2(x / 75, z / 75, seed + 52);
    const q = dist + (n1 - 0.5) * 130 + (n2 - 0.5) * 16;
    const wall = 19 * smoothstep(84, 127, q) + 19 * smoothstep(158, 201, q) + 22 * smoothstep(236, 286, q);
    h += w[4] * (wall + (noise2(x / 58, z / 58, seed + 53) - 0.5) * 2.4 * near);
  }
  if (w[5] > 0.002) {                       // High Pass: up on one side, down on the other, white giants behind
    const big = fbm2(x / 300, z / 300, seed + 61, 4) - 0.46, r = smoothstep(0.26, 0.92, fbm2(x / 310, z / 310, seed + 62, 2));
    h += w[5] * (big * (12 * near + 58 * far) + tilt * (13 * near + 34 * far) + r * 70 * far);
  }
  // never down to sea level by accident
  const floor = 2.2; if (h < floor + 4) h = floor + 4 * Math.exp((h - floor - 4) / 4);
  if (sea > 0.2 && alt < 200) {             // the sea side: a slope, a beach, and in
    const s = smoothstep(0.28, 0.66, sea), shore = 78 + (noise2(x / 165, z / 165, seed + 71) - 0.5) * 54 + (noise2(x / 45, z / 45, seed + 72) - 0.5) * 9 + Math.max(0, alt - 9) * 2.1;
    const q = dist - shore;                 // metres past the water's edge
    let b;
    if (q < -26) b = lerp(1.7, Math.min(h, alt + 2), smoothstep(-26, -26 - Math.max(30, shore * 0.6), q));
    else if (q < 0) b = -1.7 * q / 26; else b = -7 * smoothstep(-6, 90, q) + 7 * smoothstep(-6, 90, 0) * 1;
    h = lerp(h, b, s);
    if (h < 1.9 && s > 0.5) KIND.v = 1;
  }
  return h;
}

export function lakeRim(w, x, z) {          // 1 at the water's edge, less inside, more outside
  const dx = x - w.x, dz = z - w.z, a = Math.atan2(dx, dz);
  const r = w.r * (1 + 0.13 * Math.sin(a * 2 + w.wob) + 0.08 * Math.sin(a * 3 + w.wob * 2.3));
  return Math.sqrt(dx * dx + dz * dz) / r;
}
function lakeShape(w, x, z, h) {
  if (Math.abs(x - w.x) > w.r * 2 || Math.abs(z - w.z) > w.r * 2) return h;
  const q = lakeRim(w, x, z); if (q >= 1.6) return h;
  const land = Math.max(h, w.level + 0.6);
  if (q < 1) return w.level - 3 * (1 - q * q) * Math.min(1, w.r / 25);
  return lerp(w.level, lerp(land, h, smoothstep(1.35, 1.6, q)), smoothstep(1, 1.45, q));
}
// A trail is level across, 3 m wide with soft sides, and ends in a flat spot.
function trailShape(q, x, z, h) {
  let best = 1e9, y = 0; const P = q.pts;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], ex = b.x - a.x, ez = b.z - a.z, dx = x - a.x, dz = z - a.z; if (dx * dx + dz * dz > 1000) continue;
    const t = clamp((dx * ex + dz * ez) / (ex * ex + ez * ez), 0, 1), px = dx - ex * t, pz = dz - ez * t, d = Math.sqrt(px * px + pz * pz) - (a.w + (b.w - a.w) * t);
    if (d < best) { best = d; y = a.y + (b.y - a.y) * t; }
  }
  return best < 17 ? h + (y - h) * (1 - smoothstep(2.5, 17, best)) : h;
}
function streamShape(w, x, z, h, edge) {
  let best = 1e9, y = 0, hw = 0, far = 0, deep = 0.55;
  const P = w.pts;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], ex = b.x - a.x, ez = b.z - a.z;
    const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1), d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t);
    if (d < best) { best = d; y = lerp(a.y, b.y, t); hw = lerp(a.w, b.w, t); far = lerp(a.far, b.far, t); deep = lerp(a.depth, b.depth, t); }
  }
  if (best > hw + 17) return h;
  const bed = y - deep, c = 1 - smoothstep(hw + 5, hw + 17, best), k = smoothstep(0, 3, edge) * (1 - smoothstep(50, 86, far));   // it peters out
  if (c * k > 0.35 && best < hw + 5.5) BANK.v = best < hw ? 2 : BANK.v || 1;                 // wet bed, bare gravel bank
  // inside: the bed. On the banks: pulled towards just above the water.
  const want = best < hw + 1 ? bed : lerp(bed, y + 0.5, smoothstep(hw + 1, hw + 5, best));
  return h + (want - h) * c * k;
}

export function weightsAt(c, x, z, out) {   // region weights inside a finished chunk
  const fx = clamp((x - c.x0) / CELL, 0, N - 1e-6), fz = clamp((z - c.z0) / CELL, 0, N - 1e-6), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, W = c.weights, o = (iz * NV + ix) * 6;
  for (let r = 0; r < 6; r++) out[r] = (W[o + r] * (1 - u) + W[o + 6 + r] * u) * (1 - v) + (W[o + NV * 6 + r] * (1 - u) + W[o + NV * 6 + 6 + r] * u) * v;
  return out;
}
