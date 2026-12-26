// The ground: 128 m tiles made of the 64 m chunks tracks hands out (world/terrain.js). Fine near the rider and along roads,
// coarse far away, coloured per corner by region, height, steepness and big soft patches. Also the sea, lakes and streams.
import { RELIEF } from '../world/relief.js';
import * as THREE from 'three';
import { REGIONS, REGION_IDS } from './palettes.js';
import { lin, mixc } from './geo.js';
import { SOFT } from './light.js';
import { clamp, lerp, noise2, smoothstep } from '../core/math.js';

export const TILE = 128, CHUNK = 64;
const NR = REGION_IDS.length;
const PAL = REGION_IDS.map(id => { const r = REGIONS[id]; return { id, g: r.ground.map(lin), high: lin(r.high), slope: lin(r.slope), cliff: lin(r.cliff), bed: lin(r.bed), shore: lin(r.shoreline), verge: lin(r.verge), wet: mixc(lin(r.shoreline), lin(r.water), 0.45) }; });
const GRAY = [0.55, 0.52, 0.46];

// What the land is made of there: out[3] rock, out[4] sand or soil, out[5] snow, the rest is grass.
const MADE = { canyon: 1, snow: 2 };
// Ground colour at a spot. w: weights array (offset o), ny: how flat (1 = flat), kind: see GROUND in terrain.js.
export function groundColor(w, o, x, y, z, ny, kind, out) {
  const a = noise2(x / 47, z / 47, 11), b = noise2(x / 110 + 5, z / 110, 23), c = noise2(x / 21, z / 21, 37);
  const light = smoothstep(0.42, 0.62, a * 0.75 + c * 0.25), deep = smoothstep(0.55, 0.72, b * 0.8 + c * 0.2);
  let r = 0, g = 0, bl = 0, rk = 0, sd = 0, sn = 0;
  for (let i = 0; i < NR; i++) {
    const k = w[o + i]; if (k < 0.004) continue; const P = PAL[i];
    const hi = smoothstep(30, 95, y) * 0.75, steep = 1 - smoothstep(P.id === 'canyon' ? 0.76 : 0.66, P.id === 'canyon' ? 0.90 : 0.86, ny);
    const s = kind === 4 ? Math.max(steep, 0.8) : steep;
    { const m = MADE[P.id] || 0, so = kind === 1 || kind === 2 ? 1 : kind === 3 ? 0.75 : 0, ro = Math.max(s, hi * 0.35 * (m === 2 ? 0 : 1)); rk += k * ro; sd += k * (1 - ro) * (m === 1 ? 1 : so); if (m === 2) sn += k * (1 - ro) * (1 - so); }
    for (let j = 0; j < 3; j++) {
      let v = lerp(P.g[0][j], P.g[1][j], light); v = lerp(v, P.g[2][j], deep * 0.75); v = lerp(v, P.high[j], hi);
      if (kind === 1) v = lerp(v, P.shore[j], 0.92); else if (kind === 2) v = P.wet[j]; else if (kind === 3) v = lerp(v, P.bed[j], 0.62);
      if (s > 0) { let q = lerp(P.slope[j], P.cliff[j], smoothstep(0.7, 0.5, ny)); if (P.id === 'canyon') { const t = (y * 0.16 + a * 0.8) % 1; q *= t < 0.28 ? 1.16 : t > 0.78 ? 0.86 : 1; } v = lerp(v, q, s); }
      if (j === 0) r += v * k; else if (j === 1) g += v * k; else bl += v * k;
    }
  }
  const n = 0.965 + c * 0.07; out[0] = r * n; out[1] = g * n; out[2] = bl * n; out[3] = rk; out[4] = sd; out[5] = sn; return out;
}
export const vergeColor = (w, o, out, key = 'verge') => { out[0] = out[1] = out[2] = 0; for (let i = 0; i < NR; i++) { const k = w[o + i]; if (k > 0.004) for (let j = 0; j < 3; j++) out[j] += PAL[i][key][j] * k; } return out; };

export class Ground {
  constructor(root, M) { this.root = root; this.M = M; this.tiles = new Map(); this.queue = []; this.job = null; this.route = null; this.waters = new Map(); this.stamp = 0; this.last = ''; this.rim = new Map(); }
  setRoute(route) { this.clear(); this.route = route; }
  clear() { this.rim.clear(); for (const t of this.tiles.values()) this.drop(t); this.tiles.clear(); for (const w of this.waters.values()) { this.root.remove(w); w.geometry.dispose(); } this.waters.clear(); this.job = null; this.last = ''; }
  drop(t) { for (const k of ['mesh', 'sea']) if (t[k]) { this.root.remove(t[k]); t[k].geometry.dispose(); t[k] = null; } }
  // How fine a chunk should be drawn: 4 m close by and along roads, then 8, then 16.
  lodOf(d, near) { return d < near ? 0 : d < near * 2.1 ? 1 : 2; }
  // Decide what is needed; cheap, called when the rider has moved a bit.
  plan(x, z, far, near) {
    this.near = near; this.stamp++; const R = far + 60, c0 = Math.floor((x - R) / TILE), c1 = Math.floor((x + R) / TILE), d0 = Math.floor((z - R) / TILE), d1 = Math.floor((z + R) / TILE);
    this.queue.length = 0;
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) {
      const dx = Math.max(Math.abs((i + 0.5) * TILE - x) - TILE / 2, 0), dz = Math.max(Math.abs((j + 0.5) * TILE - z) - TILE / 2, 0), d = Math.hypot(dx, dz);
      if (d > far) continue;
      const key = i + ',' + j; let t = this.tiles.get(key);
      if (!t) { t = { i, j, key, lod: -1, want: 0, mesh: null, sea: null, dirty: true, stamp: 0, d }; this.tiles.set(key, t); }
      t.stamp = this.stamp; t.d = d; let w = this.lodOf(d, near);
      if (t.lod >= 0 && w > t.lod && d < near * (t.lod ? 2.5 : 1.35)) w = t.lod;                  // don't flip back and forth
      t.want = w; if (t.dirty || t.lod !== w) this.queue.push(t);
    }
    for (const [k, t] of this.tiles) if (t.stamp !== this.stamp && Math.hypot((t.i + 0.5) * TILE - x, (t.j + 0.5) * TILE - z) > far + TILE * 1.3) { this.drop(t); this.tiles.delete(k); }
    this.queue.sort((a, b) => (a.lod < 0 ? 0 : 60) + a.d - (b.lod < 0 ? 0 : 60) - b.d);
  }
  dirty(cx, cz) { const t = this.tiles.get(Math.floor(cx / 2) + ',' + Math.floor(cz / 2)); if (t) t.dirty = true; }
  get busy() { return this.job !== null || this.queue.length > 0; }
  missingNear(d) { for (const t of this.queue) if (t.lod < 0 && t.d < d) return true; return !!(this.job && this.job.t.lod < 0 && this.job.t.d < d); }
  // One small piece of work. Returns false when there is nothing to do.
  step() {
    if (!this.job) { const t = this.queue.shift(); if (!t) return false; if (!this.tiles.has(t.key)) return true; this.job = { t, k: 0, parts: [], lod: t.want }; }
    const { t, parts, lod } = this.job;
    if (this.job.k < 4) { const cx = t.i * 2 + (this.job.k & 1), cz = t.j * 2 + (this.job.k >> 1); parts.push(this.chunkPart(cx, cz, lod)); this.job.k++; return true; }
    this.finish(t, parts); t.lod = lod; t.dirty = false; this.job = null; return true;
  }
  chunkPart(cx, cz, lod) {
    const route = this.route; let c = route.groundChunk(cx, cz, 4), res = 4;
    if (lod > 0 && !c.road) { res = lod === 1 ? 8 : 16; }
    const st = res / 4, n = 16 / st, N = 17, ox = (cx & 1) * CHUNK, oz = (cz & 1) * CHUNK, H = c.heights, K = c.kind, W = c.weights;
    const nv = (n + 1) * (n + 1), sk = 4 * (n + 1), pos = new Float32Array((nv + sk) * 3), col = new Float32Array((nv + sk) * 4), nor = new Float32Array((nv + sk) * 3), mat = new Uint8Array((nv + sk) * 4), out = [0, 0, 0, 0, 0, 0];
    // heights a step outside too, where the neighbour is there already: the light must not break at the seams
    const side = (a, b) => (route.groundReady && route.groundReady(cx + a, cz + b) ? route.groundChunk(cx + a, cz + b, 4).heights : null), HW = side(-1, 0), HE = side(1, 0), HN = side(0, -1), HS = side(0, 1), rim = this.rim; if (rim.size > 60000) rim.clear();
    const hAt = (ix, iz) => (ix < 0 ? (HW ? HW[iz * N + 16 + ix] : NaN) : ix > 16 ? (HE ? HE[iz * N + ix - 16] : NaN) : iz < 0 ? (HN ? HN[(16 + iz) * N + ix] : NaN) : iz > 16 ? (HS ? HS[(iz - 16) * N + ix] : NaN) : H[iz * N + ix]);
    let sea = false;
    // Where a stream crosses the road the land under and beside it is bed and bank too, not grass.
    const cross = (route.waters || []).filter(w => { const m = w.type === 'stream' && w.pts[w.mid]; return m && Math.abs(m.x - c.x0 - 32) < 32 + w.half + 16 && Math.abs(m.z - c.z0 - 32) < 32 + w.half + 16; });
    const bank = (x, y, z, k) => { if (!k) for (const w of cross) { const m = w.pts[w.mid], e = y - w.level; if (e < 0.4 && Math.hypot(x - m.x, z - m.z) < w.half + 16) return e < 0.05 ? 2 : 1; } return k; };
    for (let iz = 0; iz <= n; iz++) for (let ix = 0; ix <= n; ix++) {
      const q = iz * (n + 1) + ix, gx = ix * st, gz = iz * st, s = gz * N + gx, y = H[s], x = c.x0 + gx * 4, z = c.z0 + gz * 4;
      const slope = (a, b) => (a !== a ? (b !== b ? 0 : b - y) : b !== b ? y - a : (b - a) / 2) / (st * 4), sx = slope(hAt(gx - st, gz), hAt(gx + st, gz)), sz = slope(hAt(gx, gz - st), hAt(gx, gz + st)), ny = 1 / Math.sqrt(1 + sx * sx + sz * sz);
      let nx = -sx * ny, n1 = ny, nz = -sz * ny; if (!ix || !iz || ix === n || iz === n) { const k = (x / 4) * 1048576 + z / 4, o = rim.get(k); if (o) { nx = o[0]; n1 = o[1]; nz = o[2]; } else rim.set(k, [nx, n1, nz]); } nor[q * 3] = nx; nor[q * 3 + 1] = n1; nor[q * 3 + 2] = nz;
      pos[q * 3] = ox + gx * 4; pos[q * 3 + 1] = y; pos[q * 3 + 2] = oz + gz * 4; if (y < 0) sea = true;
      groundColor(W, s * NR, x, y, z, ny, bank(x, y, z, K ? K[s] : 0), out);
      col[q * 4] = out[0]; col[q * 4 + 1] = out[1]; col[q * 4 + 2] = out[2]; mat[q * 4] = out[3] * 255; mat[q * 4 + 1] = out[4] * 255; mat[q * 4 + 2] = out[5] * 255;
    }
    const idx = [], w = n + 1;
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) { const a = iz * w + ix, b = a + w, c2 = a + 1, d = b + 1; idx.push(a, b, c2, d, c2, b); }
    let v = nv; const drop = 0.8 + res * 0.25;
    const edge = (get, flip) => { const s0 = v; for (let i = 0; i <= n; i++) { const q = get(i); pos[v * 3] = pos[q * 3]; pos[v * 3 + 1] = pos[q * 3 + 1] - drop; pos[v * 3 + 2] = pos[q * 3 + 2]; for (let j = 0; j < 3; j++) { col[v * 4 + j] = col[q * 4 + j]; nor[v * 3 + j] = nor[q * 3 + j]; mat[v * 4 + j] = mat[q * 4 + j]; } v++; if (i) { const a = get(i - 1), b = q, c3 = s0 + i - 1, d = s0 + i; if (flip) idx.push(a, b, c3, b, d, c3); else idx.push(a, c3, b, b, c3, d); } } };
    edge(i => i, true); edge(i => n * w + i, false); edge(i => i * w, false); edge(i => i * w + n, true);
    let water = null;
    if (sea) {                                                     // sheet of sea over the wet cells, 8 m squares
      water = { pos: [], sh: [] }; const m = lod > 1 ? 4 : 2, sh = (ix, iz) => { const y = H[iz * N + ix]; return y >= 0 ? 1 : clamp(1 + y / 5.5, 0, 0.84); };
      for (let iz = 0; iz < 16; iz += m) for (let ix = 0; ix < 16; ix += m) {
        let wet = false; for (let a = 0; a <= m && !wet; a++) for (let b = 0; b <= m; b++) if (H[(iz + a) * N + ix + b] < 0.05) { wet = true; break; }
        if (!wet) continue; const X = ox + ix * 4, Z = oz + iz * 4, L = m * 4;
        const p = (a, b) => { water.pos.push(X + a * L, 0, Z + b * L); water.sh.push(sh(ix + a * m, iz + b * m)); };
        p(0, 0); p(0, 1); p(1, 0); p(1, 1); p(1, 0); p(0, 1);
      }
    }
    return { pos, col, nor, mat, idx, water };
  }
  finish(t, parts) {
    let nv = 0, ni = 0, nw = 0; for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; if (p.water) nw += p.water.sh.length; }
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), nor = new Float32Array(nv * 3), mat = new Uint8Array(nv * 4), idx = new Uint16Array(ni); let v = 0, i = 0;
    for (const p of parts) { pos.set(p.pos, v * 3); col.set(p.col, v * 4); nor.set(p.nor, v * 3); mat.set(p.mat, v * 4); for (let k = 0; k < p.idx.length; k++) idx[i++] = p.idx[k] + v; v += p.pos.length / 3; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    this.drop(t);
    t.mesh = new THREE.Mesh(g, this.M.ground); t.mesh.receiveShadow = true; t.mesh.position.set(t.i * TILE, 0, t.j * TILE); t.mesh.matrixAutoUpdate = false; t.mesh.updateMatrix(); let dry = !nw; for (let q = 1; q < pos.length && !dry; q += 3) if (pos[q] > -0.05) dry = true; t.mesh.visible = dry; this.root.add(t.mesh);   // all of it under the sea: nobody sees it
    if (nw) {
      const wp = new Float32Array(nw * 3), wc = new Float32Array(nw * 4); let o = 0;
      for (const p of parts) if (p.water) { wp.set(p.water.pos, o * 3); for (let k = 0; k < p.water.sh.length; k++) wc[(o + k) * 4] = p.water.sh[k]; o += p.water.sh.length; }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.BufferAttribute(wc, 4)); wg.computeBoundingSphere();
      t.sea = new THREE.Mesh(wg, this.M.water); t.sea.position.set(t.i * TILE, 0, t.j * TILE); t.sea.layers.set(SOFT); t.sea.matrixAutoUpdate = false; t.sea.updateMatrix(); this.root.add(t.sea);
    }
  }
  // Lakes and streams.
  updateWaters() {
    const list = this.route.waters || [], seen = new Set(); let built = false; this.moreWater = false;       // one at a time, and the land under it first, a piece per frame
    for (const w of list) { seen.add(w); if (this.waters.has(w)) continue; if (built || this.landUnder(w)) { built = this.moreWater = true; continue; } built = true; const m = w.type === 'stream' ? this.stream(w) : this.lake(w); this.waters.set(w, m); this.root.add(m); }
    for (const [w, m] of this.waters) if (!seen.has(w)) { this.root.remove(m); m.geometry.dispose(); this.waters.delete(w); }
  }
  // Is there land under this water yet? Makes one missing piece. True = made one, come again.
  landUnder(w) {
    const R = this.route; if (!R.groundReady || w.type === 'stream') return false; const r = w.r * 1.35 + 1, a = Math.floor((w.x - r) / CHUNK), b = Math.floor((w.x + r) / CHUNK), c = Math.floor((w.z - r) / CHUNK), d = Math.floor((w.z + r) / CHUNK);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) if (!R.groundReady(i, j)) { R.groundChunk(i, j); return true; } return false;
  }
  lake(w) {
    const R = w.r * 1.35, n = 40, rings = [0, 0.45, 0.7, 0.85, 1], p = [], c = [], P = (k, i) => { const a = i / n * Math.PI * 2, r = rings[k] * R, x = Math.cos(a) * r, z = Math.sin(a) * r; p.push(x, 0, z); const dep = w.level - this.route.height(w.x + x, w.z + z); c.push(clamp(1 - dep / 3, 0, 0.9), 0, 0, 1); };
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { P(k, i); P(k + 1, i + 1); P(k + 1, i); if (k) { P(k, i); P(k, i + 1); P(k + 1, i + 1); } }
    return this.waterMesh(p, c, w.x, w.level, w.z);
  }
  stream(w) {
    // A fine sheet, out to w + 6 m on both sides. Where the land rises out of the water it goes on, draped over the land, up to 0.25 m above the water: there the shader
    // (water.js) draws the living edge: lapping, foam, the dark wet strip. Colour: r = depth of the wheel tracks, g = depth in metres + 2 (0 = not known, under 2 = dry), b, a = along and across the road.
    // Balanced and light get cells twice as big: far away small ones are slivers thinner than a pixel, and every sliver costs a whole block of pixels.
    const p = [], c = [], o = w.pts[0], L = w.pts.length, fine = (this.M.water.defines?.LEVEL ?? 2) > 1, K = fine ? 24 : 12, R = this.route, H = R.ground.hit, rows = [], a0 = Math.floor((w.leg.startDist + w.s) / 1024) * 1024, DRY = -0.25, rut = (RELIEF[w.leg.spec.road] || RELIEF.gravel)[3];
    const side = i => { const a = w.pts[Math.max(i - 1, 0)], b = w.pts[Math.min(i + 1, L - 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [-(b.z - a.z) / l, (b.x - a.x) / l]; };
    for (let i = 0; i < L - 1; i++) {
      const a = w.pts[i], b = w.pts[i + 1], A = side(i), B = side(i + 1), n = Math.min(a.far ?? 0, b.far ?? 0) < 13 ? (fine ? 11 : 5) : Math.min(a.far ?? 0, b.far ?? 0) < 26 ? (fine ? 6 : 3) : fine ? 3 : 2;
      for (let q = 0; q < n + (i === L - 2 ? 1 : 0); q++) {
        const u = q / n, x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u), z = lerp(a.z, b.z, u), nx = lerp(A[0], B[0], u), nz = lerp(A[1], B[1], u), e = lerp(a.w, b.w, u) + 6, row = [];
        for (let k = 0; k <= K; k++) { const f = (k / K * 2 - 1) * e, X = x + nx * f, Z = z + nz * f, h = R.height(X, Z), d = Math.max(-1, Math.min(3, y - h)), on = H.leg === w.leg; row.push([X, Math.max(y, Math.min(h, y + 0.6) + (fine ? 0.02 : 0.04)), Z, rut, d + 2, on ? w.leg.startDist + (H.i + H.t) * w.leg.step - a0 : 0, on ? H.d : 99]); }
        rows.push(row);
      }
    }
    // Off the road (99) belongs to the side of the road it lies on: from -3 to +99 would run through both wheel tracks within one cell, and draw a thin double line of water there.
    for (let go = true; go;) { go = false; rows.forEach((r, i) => r.forEach((v, k) => { if (v[6] !== 99 || v.side) return; for (const m of [r[k - 1], r[k + 1], rows[i - 1]?.[k], rows[i + 1]?.[k]]) if (m && (m.side || Math.abs(m[6]) < 99)) { v.side = m.side || (m[6] < 0 ? -1 : 1); go = true; break; } })); }
    for (const r of rows) for (const v of r) if (v.side) v[6] = 99 * v.side;
    const ix = [], at_ = v => { if (v[7] === undefined) { v[7] = p.length / 3; p.push(v[0] - o.x, v[1] - o.y, v[2] - o.z); c.push(v[3], v[4], v[5], v[6]); } return v[7]; };
    for (let i = 0; i < rows.length - 1; i++) { const A = rows[i], B = rows[i + 1]; for (let k = 0; k < K; k++) { if (Math.max(A[k][4], A[k + 1][4], B[k][4], B[k + 1][4]) < 2 + DRY) continue; for (const v of [A[k + 1], A[k], B[k], B[k + 1], A[k + 1], B[k]]) ix.push(at_(v)); } }      // dry pieces are left out
    const m = this.waterMesh(p, c, o.x, o.y, o.z, true), rp = [], rc = []; m.geometry.setIndex(ix);
    // and what trickles down the wheel tracks towards the ford: thin, like a long puddle
    for (const r of w.rills || []) for (let i = 0, N = r.pts.length; i < N - 1; i++) {
      const at = j => { const a = r.pts[Math.max(j - 1, 0)], b = r.pts[Math.min(j + 1, N - 1)], q = r.pts[j], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, k = r.w * (0.8 + 0.25 * Math.sin(j * 2.1)), nx = -(b.z - a.z) / l * k, nz = (b.x - a.x) / l * k, u = (r.s0 + (r.s1 - r.s0) * j / (N - 1) - w.s), f = Math.min(1, Math.max(0, (Math.max(Math.abs(r.s0 - w.s), Math.abs(r.s1 - w.s)) - Math.abs(u)) / 6)); return [-1, 0, 1].map(e => [q.x + nx * e, q.y + 0.016, q.z + nz * e, e ? 0 : f]); };
      const A = at(i), B = at(i + 1), dn = r.pts[N - 1].y < r.pts[0].y ? 1 : -1, fx = (B[1][0] - A[1][0]) * dn, fz = (B[1][2] - A[1][2]) * dn; for (let k = 0; k < 2; k++) for (const v of [A[k], A[k + 1], B[k], A[k + 1], B[k + 1], B[k]]) { rp.push(v[0] - o.x, v[1] - o.y, v[2] - o.z); rc.push(2, fx, fz, v[3]); }
    }
    if (rp.length) { const n = this.waterMesh(rp, rc, 0, 0, 0); n.material = this.M.puddle; m.add(n); m.geometry.addEventListener('dispose', () => n.geometry.dispose()); }
    return m;
  }
  waterMesh(p, c, x, y, z, two) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 4)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.M.water); m.position.set(x, y, z); m.layers.set(SOFT); return m;
  }
}
