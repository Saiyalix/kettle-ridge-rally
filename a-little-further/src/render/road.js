// The road: ribbons from route.strip(), 48 samples each, drawn by the 'road' material (lines, ruts, edges are painted in the
// shader so they stay crisp). Plus everything flat on the road: mud, puddles, ice, potholes.
import * as THREE from 'three';
import { REGIONS, REGION_IDS } from './palettes.js';
import { lin } from './geo.js';
import { groundColor, vergeColor } from './ground.js';
import { clamp, lerp, smoothstep, hash2, hashString, TAU } from '../core/math.js';

const SEG = 48, NR = REGION_IDS.length;
const KIND = { tarmac: 0, gravel: 1, dirt: 2, sand: 2, snow: 3 };
const ROADC = {}; for (const id of REGION_IDS) { ROADC[id] = {}; for (const s in REGIONS[id].road) ROADC[id][s] = lin(REGIONS[id].road[s]); }

export class Road {
  constructor(root, M) { this.root = root; this.M = M; this.legs = new Map(); this.route = null; }
  setRoute(r) { this.clear(); this.route = r; }
  clear() { for (const l of [...this.legs.keys()]) this.remove(l); }
  add(leg) { if (!this.legs.has(leg)) this.legs.set(leg, { segs: new Map(), patches: null }); }
  remove(leg) { const e = this.legs.get(leg); if (!e) return; for (const m of e.segs.values()) this.kill(m); this.dropPatches(e); this.legs.delete(leg); }
  kill(m) { if (m) { this.root.remove(m); m.geometry.dispose(); } }
  dropPatches(e) { if (e.patches) for (const m of e.patches) this.kill(m); e.patches = null; }
  // Finds one missing piece within reach and builds it. False = nothing to do.
  step(x, z, far) {
    let best = null, bd = 1e9;
    for (const [leg, e] of this.legs) {
      const n = leg.n - 1;
      for (let i = 0, k = 0; i < n; i += SEG, k++) {
        const j = Math.min(i + SEG, n), m = (i + j) >> 1, half = (j - i) * leg.step * 0.5;
        const d = Math.max(Math.hypot(leg.x[m] - x, leg.z[m] - z) - half, 0), has = e.segs.get(k);
        if (!has && d < far && d < bd) { bd = d; best = [leg, e, k, i, j]; }
        if (has && d > far + 160) { this.kill(has); e.segs.delete(k); }
      }
      if (!e.patches && bd > 0 && Math.hypot(leg.x[0] - x, leg.z[0] - z) < far * 3) { if (!best) { this.buildPatches(leg, e); return true; } }
    }
    if (!best) return false;
    const [leg, e, k, i, j] = best; e.segs.set(k, this.build(leg, i, j)); return true;
  }
  build(leg, i0, i1) {
    const route = this.route, S = route.strip(leg, i0, i1), R = S.rows, C = S.cols, nv = R * C, ox = leg.x[i0], oy = leg.y[i0], oz = leg.z[i0];
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 4), road = new Float32Array(nv * 4), kind = new Float32Array(nv * 4), top = new Float32Array(nv * 3), ver = new Float32Array(nv * 3);
    const w = new Float32Array(NR), pd = [0, 0, 0], g = [0, 0, 0], v = [0, 0, 0], own = [0, 0, 0], mouth = leg.mouth || 0;
    for (let r = 0; r < R; r++) {
      const i = i0 + r, s = i * leg.step, hw = leg.w[i], surf = leg.surfaceAt ? leg.surfaceAt(s) : leg.spec.road;
      const o = r * C, cx = S.pos[(o + 3) * 3], cz = S.pos[(o + 3) * 3 + 2];
      route.regionWeights(cx, cz, w); own[0] = own[1] = own[2] = 0;
      for (let q = 0; q < NR; q++) if (w[q] > 0.004) { const c = ROADC[REGION_IDS[q]][surf]; for (let j = 0; j < 3; j++) own[j] += c[j] * w[q]; }
      // the last metres before the end wear in towards what comes next
      for (let c = 0; c < C; c++) {
        const p = o + c, x = S.pos[p * 3], y = S.pos[p * 3 + 1], z = S.pos[p * 3 + 2];
        pos[p * 3] = x - ox; pos[p * 3 + 1] = y - oy; pos[p * 3 + 2] = z - oz;
        groundColor(w, 0, x, y, z, 1, 0, g); vergeColor(w, 0, v);
        for (const P of leg.pads || []) { const dx = x - P.x, dz = z - P.z, al = Math.abs(dx * P.sin + dz * P.cos), ac = Math.abs(dz * P.sin - dx * P.cos); if (al < P.hl + 3 && ac < P.hw + 5) { groundColor(w, 0, x, y, z, 1, 3, pd); const f = smoothstep(P.hl + 3, P.hl - 1, al) * smoothstep(P.hw + 5, P.hw + 2.5, ac); for (let j = 0; j < 3; j++) g[j] = lerp(g[j], pd[j], f); } }
        for (let j = 0; j < 3; j++) { col[p * 4 + j] = g[j]; ver[p * 3 + j] = v[j]; top[p * 3 + j] = own[j]; }
        road[p * 4] = S.d[p]; road[p * 4 + 1] = s; road[p * 4 + 2] = hw; road[p * 4 + 3] = (leg.prev || leg.from ? smoothstep(mouth, mouth + 14, s) : 1);
        kind[p * 4 + KIND[surf]] = 1;
      }
    }
    const idx = new Uint16Array((R - 1) * (C - 1) * 6); let t = 0;
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c, b = a + 1, d = a + C, e = d + 1; idx[t++] = a; idx[t++] = b; idx[t++] = d; idx[t++] = e; idx[t++] = d; idx[t++] = b; }
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {               // smooth normals, so the road reads as one calm surface
      const a = r * C + c, l = Math.max(c - 1, 0) + r * C, q = Math.min(c + 1, C - 1) + r * C, u = Math.max(r - 1, 0) * C + c, d = Math.min(r + 1, R - 1) * C + c;
      const ax = pos[q * 3] - pos[l * 3], ay = pos[q * 3 + 1] - pos[l * 3 + 1], az = pos[q * 3 + 2] - pos[l * 3 + 2], bx = pos[d * 3] - pos[u * 3], by = pos[d * 3 + 1] - pos[u * 3 + 1], bz = pos[d * 3 + 2] - pos[u * 3 + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const L = Math.hypot(nx, ny, nz) || 1, sg = ny < 0 ? -1 / L : 1 / L; nor[a * 3] = nx * sg; nor[a * 3 + 1] = ny * sg; nor[a * 3 + 2] = nz * sg;
      if (c === 0 || c === C - 1) { const x = S.pos[a * 3], z = S.pos[a * 3 + 2], e = 4, gx = route.height(x - e, z) - route.height(x + e, z), gz = route.height(x, z - e) - route.height(x, z + e), q2 = 1 / Math.hypot(gx, 2 * e, gz); nor[a * 3] = gx * q2; nor[a * 3 + 1] = 2 * e * q2; nor[a * 3 + 2] = gz * q2; }   // the outer edge is lit like the land it meets
    }
    const G = new THREE.BufferGeometry(), A = (n, a, s) => G.setAttribute(n, new THREE.BufferAttribute(a, s));
    A('position', pos, 3); A('normal', nor, 3); A('color', col, 4); A('aRoad', road, 4); A('aKind', kind, 4); A('aTop', top, 3); A('aVerge', ver, 3); G.setIndex(new THREE.BufferAttribute(idx, 1)); G.computeBoundingSphere();
    const m = new THREE.Mesh(G, this.M.road); m.position.set(ox, oy, oz); m.receiveShadow = true; m.renderOrder = 1; m.matrixAutoUpdate = false; m.updateMatrix(); this.root.add(m); return m;
  }
  buildPatches(leg, e) {
    e.patches = []; const matte = { p: [], n: [], c: [], q: [], i: [] }, wet = { p: [], n: [], c: [], q: [], i: [] }, o = { x: 0, y: 0, z: 0, heading: 0 }, at = leg.at.bind(leg);
    const ox = leg.x[0], oy = leg.y[0], oz = leg.z[0];
    for (const t of leg.things) {
      const L = LOOK[t.kind]; if (!L) continue;
      const len = t.data?.len ?? t.r, wid = t.data?.wide ?? t.r, seed = hashString(String(t.id)) % 997;
      const B = L.wet ? wet : matte, base = B.p.length / 3, n = 14, rings = [0, 0.5, 0.82, 1.12], c = L.wet ? srgbArr(L.col) : lin(L.col);
      for (let k = 0; k < rings.length; k++) for (let i = 0; i < n; i++) {
        const a = i / n * TAU, wob = 1 + (hash2(i, seed, 5) - 0.5) * 0.24, rr = rings[k] * wob, ds = Math.cos(a) * rr * len, dd = Math.sin(a) * rr * wid;
        at(clamp(t.s + ds, 0, leg.length), t.d + dd, o); B.p.push(o.x - ox, o.y - oy + 0.025, o.z - oz); B.n.push(0, 1, 0);
        const al = [1, 0.95, 0.62, 0.0][k], kk = L.rim && k === 0 ? 0.62 : 1; B.c.push(c[0] * kk, c[1] * kk, c[2] * kk, al); B.q.push(t.s + ds + seed, t.d + dd);
      }
      for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = base + k * n + i, b = base + k * n + (i + 1) % n, d = a + n, f = b + n; B.i.push(a, b, d, b, f, d); }
    }
    for (const [B, mat, ord] of [[matte, this.M.patch, 2], [wet, this.M.puddle, 3]]) {
      if (!B.i.length) continue; const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
      A('position', B.p, 3); A('normal', B.n, 3); A('color', B.c, 4); A('aP', B.q, 2); g.setIndex(B.i); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.position.set(ox, oy, oz); m.renderOrder = ord; m.receiveShadow = !L0(mat); this.root.add(m); e.patches.push(m);
    }
  }
}
const L0 = mat => mat.isShaderMaterial;
const srgbArr = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const LOOK = {
  mud: { col: '#6b4a32' }, pothole: { col: '#3d3b40', rim: true }, sand: { col: '#e8cf98' }, puddle: { col: '#6d7f8c', wet: true }, ice: { col: '#d3ecf8', wet: true },
};
