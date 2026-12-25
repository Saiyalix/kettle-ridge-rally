// Scenery: what grows and stands in each 64 m chunk, and what lines the road. Owner: tracks.
// Item: { kind, x, y, z, rot, scale, r, tint, pitch }.  rot = heading the thing faces; roadside pieces (fence, wall, hedge) are 4 m
// long along rot and tilt by `pitch` (+ = the far end is higher).  r > 0 = solid.  tint 0..1 = a little colour difference.
// Sizes at scale 1: SIZES in regions.js. The same chunk always gives the same scenery as long as the same roads are near.

import { clamp, lerp, smoothstep, hash2, noise2, fbm2, Rng, mixSeed, TAU } from '../core/math.js';
import { REGION_IDS, REGIONS, SIZES, AVENUE } from './regions.js';
import { weightsAt, lakeRim } from './terrain.js';
import { bendSigns } from './bends.js';
import { settleFlow, dressFord } from './fords.js';

const MAX = 118, MAX_SOLID = 60;
// kinds as cumulative tables, once
const table = o => { const ks = Object.keys(o); let sum = 0; for (const k of ks) sum += o[k]; let a = 0; return ks.map(k => [k, (a += o[k] / sum)]); };
const T = REGION_IDS.map(id => ({ ...REGIONS[id], treeT: table(REGIONS[id].trees), lowT: table(REGIONS[id].low) }));
const from = (t, u) => { for (const e of t) if (u < e[1]) return e[0]; return t[t.length - 1][0]; };

const NR = { i: 0, e: 0, d: 0, s: 0, k: 0, leg: null };      // nearest road to a candidate
export function nearestRoad(c, x, z) {
  let best = 1e9; NR.leg = null; NR.e = 1e9; const near = c.near;
  for (let q = 0; q < near.length; q += 2) {
    const L = near[q], i = near[q + 1], dx = x - L.x[i], dz = z - L.z[i], d2 = dx * dx + dz * dz;
    if (d2 < best) { best = d2; NR.leg = L; NR.i = i; }
  }
  if (!NR.leg) return NR;
  const L = NR.leg, i = NR.i, dx = x - L.x[i], dz = z - L.z[i], al = dx * L.sin[i] + dz * L.cos[i];
  NR.d = dz * L.sin[i] - dx * L.cos[i]; NR.s = i * L.step + al; NR.k = L.k[i];
  NR.e = Math.sqrt(best - Math.min(al * al, 4)) - L.w[i];
  return NR;
}

// How far from the road's edge something tall must stay here. Infinity = nothing tall at all.
function clearance(n, u) {
  const L = n.leg; if (!L) return 0;
  let need = 3 + u * u * 5;
  const out = n.d * n.k < 0; need += Math.min(out ? 7 : 4.5, Math.abs(n.k) * (out ? 260 : 170));   // more room outside a bend, a view across the inside
  if (n.s < 135 && L.side && (L.side === 'left' ? n.d > 0 : n.d < 0) && n.e < 60) return Infinity;       // the wedge between the two roads of a fork
  if (n.s > L.length - 95) need = Math.max(need, 8);                                                // stop and signpost in view
  if (L.clear) for (const z of L.clear) if (n.s > z.s0 && n.s < z.s1 && n.d * z.side > 0 && Math.abs(n.d) < z.d) return Infinity;
  return need;
}
export const onPad = (c, x, z, m) => { for (const p of c.pads) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * p.sin + dz * p.cos) < p.hl + m && Math.abs(dz * p.sin - dx * p.cos) < p.hw + m) return true; } return false; };
// On a trail, or between the road and what the trail leads to (so you can see it from the road)?
const onTrail = (c, x, z, m, look) => {
  for (const t of c.trails) {
    for (const p of t.pts) { const dx = p.x - x, dz = p.z - z, r = p.w + m + 2; if (dx * dx + dz * dz < r * r) return true; }
    if (look) { const ex = t.x - t.eye.x, ez = t.z - t.eye.z, u = clamp(((x - t.eye.x) * ex + (z - t.eye.z) * ez) / (ex * ex + ez * ez), 0, 1), dx = x - t.eye.x - ex * u, dz = z - t.eye.z - ez * u; if (dx * dx + dz * dz < (4 + 5 * u) ** 2) return true; }
  }
  return false;
};
export const wet = (c, x, z, h, m) => {
  if (h < 0.4) return true;
  for (const w of c.lakes) if (h < w.level + 0.35 && lakeRim(w, x, z) < 1.4) return true;
  for (const w of c.streams) for (const p of w.pts) { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < (p.w + 3.5 + m) ** 2) return true; }
  return false;
};

export function scatterChunk(ground, c) {
  const items = [], seed = ground.seed, W = new Float32Array(6); let solid = 0;
  const x0 = c.x0, z0 = c.z0, NV = c.n + 1;
  const slope = (x, z) => { const ix = Math.min(c.n - 1, (x - x0) / 4 | 0), iz = Math.min(c.n - 1, (z - z0) / 4 | 0), o = iz * NV + ix, H = c.heights; return Math.max(Math.abs(H[o + 1] - H[o]), Math.abs(H[o + NV] - H[o]), Math.abs(H[o + NV + 1] - H[o])) / 4; };
  const put = (kind, x, z, y, rot, scale, tint, pitch = 0) => {
    const r = SIZES[kind].r * scale; if (r > 0) { if (solid >= MAX_SOLID) return; solid++; }
    const it = { kind, x, y, z, rot, scale, r, tint, pitch, ref: null }; items.push(it); return it;
  };
  const pickRegion = u => { let a = 0; for (let r = 0; r < 6; r++) { a += W[r]; if (u < a) return T[r]; } return T[W.indexOf(Math.max(...W))]; };

  // 1. what the roads brought along: fences, walls, hedges, poles, posts, landmarks
  const spots = [];
  for (const L of ground.legs) for (const f of L.furniture) {
    if (f.x < x0 || f.x >= x0 + 64 || f.z < z0 || f.z >= z0 + 64) continue;
    const n = nearestRoad(c, f.x, f.z); if (n.leg && n.e < f.e - 0.8) continue;                       // another road is in the way
    if (!f.keep && c.trails.length && onTrail(c, f.x, f.z, f.long ? 3.5 : 1.5, SIZES[f.kind].h > 2.5)) continue;
    const y = f.y ?? Math.max(f.floor ?? -9, ground.height(f.x, f.z)); if (y < 0.3) continue;      // y: stands in water, floor: never sinks lower than this
    if (!f.big && !f.wet && wet(c, f.x, f.z, y, 0)) continue;
    let pitch = f.sign ? f.pitch : 0;
    if (f.long) {
      const sn = Math.sin(f.rot), cs = Math.cos(f.rot), a = 1.6, xa = clamp(f.x - sn * a, x0, x0 + 63.99), za = clamp(f.z - cs * a, z0, z0 + 63.99), xb = clamp(f.x + sn * a, x0, x0 + 63.99), zb = clamp(f.z + cs * a, z0, z0 + 63.99);
      pitch = Math.atan2(ground.height(xb, zb) - ground.height(xa, za), Math.max(0.5, Math.hypot(xb - xa, zb - za))); if (Math.abs(pitch) > 0.55) continue;
    }
    if (items.length < 70 || f.big) { const it = put(f.kind, f.x, f.z, f.big && !f.long ? y - 0.06 : y, f.rot, f.scale, f.tint, pitch);
      if (it && f.long) { it.key = `${Math.round(f.x * 4)},${Math.round(f.z * 4)}`; it.sin = Math.sin(f.rot); it.cos = Math.cos(f.rot); it.half = 2.05; it.fall = ground.broken.get(it.key) || 0; it.broken = it.fall !== 0; }
      if (it && f.next) it.next = { x: f.next.x, z: f.next.z };
      if (it && f.big && !f.long) spots.push([f.x, f.z, SIZES[f.kind].w * 0.5 * f.scale + 4]); }
  }

  // 2. landmarks of the land itself
  const rg = new Rng(mixSeed(seed, 505, c.cx, c.cz));
  weightsAt(c, x0 + 32, z0 + 32, W);
  const reg = pickRegion(rg.next());
  for (const kind in reg.big) {
    if (!rg.chance(reg.big[kind])) { rg.next(); rg.next(); continue; }
    const x = x0 + rg.range(8, 56), z = z0 + rg.range(8, 56), many = kind === 'hay' ? 4 : kind === 'boulder' ? 2 : 1, sz = SIZES[kind];
    if (kind === 'mesa' && c.dist < 205) continue;
    for (let q = 0; q < many; q++) {
      const px = clamp(x + (q ? rg.range(-11, 11) : 0), x0 + 0.5, x0 + 63.5), pz = clamp(z + (q ? rg.range(-11, 11) : 0), z0 + 0.5, z0 + 63.5), h = ground.grid(px, pz);
      const n = nearestRoad(c, px, pz), need = kind === 'boulder' ? Math.max(5, clearance(n, 0.5)) : kind === 'hay' ? 9 : 24;
      if (n.e < need || clearance(n, 0) === Infinity || wet(c, px, pz, h, sz.r) || h < 2 || onPad(c, px, pz, sz.r + 5) || onTrail(c, px, pz, sz.r + 4, true)) continue;
      if (kind !== 'mesa' && kind !== 'boulder' && slope(px, pz) > (kind === 'hay' ? 0.2 : 0.13)) continue;
      if (spots.some(s => Math.hypot(s[0] - px, s[1] - pz) < s[2] * 0.5 + sz.r)) continue;
      const scale = kind === 'mesa' ? rg.range(0.6, 1.05) : kind === 'boulder' ? rg.range(0.5, 1.2) : rg.range(0.92, 1.1);
      const rot = n.leg && n.e < 60 && kind !== 'boulder' && kind !== 'hay' ? n.leg.h[n.i] + (n.d > 0 ? 1 : -1) * Math.PI / 2 : rg.range(0, TAU);
      put(kind, px, pz, h - (kind === 'mesa' ? 2 : kind === 'boulder' ? 0.25 : 0.05), rot, scale, rg.next()); spots.push([px, pz, sz.w * 0.5 * scale + 3]);
    }
  }

  // 3. trees and bushes: a jittered 8 m grid, thinned out by soft noise so there are woods, groves and clearings
  const far = smoothstep(260, 520, c.dist) * 0.45;
  for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) {
    const gx = c.cx * 8 + a, gz = c.cz * 8 + b, u = hash2(gx, gz, seed + 1), v = hash2(gx, gz, seed + 2);
    const x = x0 + (a + 0.06 + u * 0.88) * 8, z = z0 + (b + 0.06 + v * 0.88) * 8;
    weightsAt(c, x, z, W); const R = pickRegion(hash2(gx, gz, seed + 3));
    const grove = fbm2(x / 75, z / 75, seed + 4, 3), dice = hash2(gx, gz, seed + 5);
    if (dice > R.density * smoothstep(R.open - 0.13, R.open + 0.11, grove) * (1 - far)) continue;
    const n = nearestRoad(c, x, z), w = hash2(gx, gz, seed + 6);
    const kind = from(R.treeT, clamp(noise2(x / 55, z / 55, seed + 7) * 0.9 - 0.2 + w * 0.5, 0, 0.9999)), bush = kind === 'bush';
    const need = clearance(n, hash2(gx, gz, seed + 8)); if (n.e < (bush && need < 99 ? need * 0.7 : need)) continue;
    if (slope(x, z) > (bush ? 0.8 : 0.72)) continue;
    const h = ground.grid(x, z); if (h < 1.9 || wet(c, x, z, h, 1) || onPad(c, x, z, bush ? 2 : 5) || onTrail(c, x, z, bush ? 1.5 : 3, true)) continue;
    if (spots.some(s => (s[0] - x) ** 2 + (s[1] - z) ** 2 < s[2] * s[2])) continue;
    if (solid >= MAX_SOLID && SIZES[kind].r > 0) continue;
    const q = hash2(gx, gz, seed + 9); put(kind, x, z, h - 0.1, q * TAU, lerp(0.72, 1.28, w * 0.55 + q * 0.45), v);
  }

  // 4. small stuff on the ground, only where someone can see it
  const seenBy = 0.3 + 0.7 * (1 - smoothstep(50, 170, c.dist));                                     // thinner far out, never bare
  for (let b = 0; b < 11; b++) for (let a = 0; a < 11 && items.length < MAX; a++) {
    const gx = c.cx * 11 + a, gz = c.cz * 11 + b, u = hash2(gx, gz, seed + 11), v = hash2(gx, gz, seed + 12);
    const x = x0 + (a + u) * 5.8, z = z0 + (b + v) * 5.8;
    weightsAt(c, x, z, W); const R = pickRegion(hash2(gx, gz, seed + 13));
    const n = nearestRoad(c, x, z), roadside = n.leg ? 1 - smoothstep(6, 40, n.e) : 0;                // more of it along the road
    const patch = smoothstep(0.4, 0.62, noise2(x / 26, z / 26, seed + 14));
    if (hash2(gx, gz, seed + 15) > R.lowDensity * seenBy * (0.25 + 0.9 * patch) * (0.45 + 0.75 * roadside)) continue;
    if (n.e < 1.5) continue;
    const w = hash2(gx, gz, seed + 16);
    let kind = from(R.lowT, clamp(noise2(x / 34, z / 34, seed + 17) * 1.1 - 0.3 + w * 0.5, 0, 0.9999));
    if (kind === 'bush' && n.e < clearance(n, 0)) continue;
    const h = ground.grid(x, z); if (h < 1.2 || onPad(c, x, z, 0.5)) continue;
    if (wet(c, x, z, h, 0) || ((kind === 'rock' || kind === 'bush') && onTrail(c, x, z, 0.5, false))) continue;
    if (c.lakes.some(l => h < l.level + 1.3 && lakeRim(l, x, z) < 1.4)) kind = 'reed';
    if (spots.some(s => (s[0] - x) ** 2 + (s[1] - z) ** 2 < s[2] * s[2] * 0.7)) continue;
    put(kind, x, z, n.e < 8 ? ground.height(x, z) : h, w * TAU, lerp(0.7, 1.35, v), u);
  }
  if (items.length > 120) items.length = 120;
  return items;
}

// ---------------------------------------------------------------- what lines a road (made once, with the leg)

export function placeRoadside(leg, ground, seed) {
  const rng = new Rng(mixSeed(seed, 606)), R = REGIONS[leg.spec.region], out = leg.furniture;
  const s0 = leg.prev ? 165 : 20, s1 = leg.stop.s - 32, P = {}, Q = {};
  const cleared = (s, side, d) => leg.clear.some(z => s > z.s0 && s < z.s1 && z.side === side && d < z.d) || leg.waters.some(w => w.type === 'stream' && Math.abs(w.s - s) < 16)
    || leg.pads.some(p => p.side === side && Math.abs(p.s - s) < p.hl + 5);
  const add = (kind, s, side, off, o = {}) => {
    leg.at(s, 0, P); const e = off, d = side * (P.w + off); leg.at(s, d, Q);
    out.push({ kind, x: Q.x, z: Q.z, rot: Q.heading, scale: 1, tint: rng.next(), e, long: false, big: false, ...o });
  };
  // avenues: a row of trees on both sides; causeways: a low wall on both sides
  const busy = (s, m) => leg.features.some(f => (f.type === 'avenue' || f.type === 'causeway' && f.lakes) && s > f.s0 - m && s < f.s1 + m);
  out.push(...bendSigns(leg, rng));                                  // first, so there is always room for them
  for (const f of leg.features) {
    if (f.type === 'avenue') { const every = AVENUE[leg.spec.region] === 'cactus' ? 9 : 11; for (let s = f.s0 + 4; s < f.s1; s += every) for (const side of [-1, 1]) if (!cleared(s, side, 6)) add(AVENUE[leg.spec.region], s, side, 3.5, { scale: rng.range(0.95, 1.12), rot: rng.range(0, 6) }); }
    if (f.type === 'causeway' && f.lakes) for (const side of [-1, 1]) for (let s = f.s0 + 14; s < f.s1 - 16; s += 4) { const p = leg.at(s + 2, side * (leg.at(s, 0, P).w + 2.3), Q); out.push({ kind: 'wall', x: p.x, z: p.z, rot: p.heading, scale: 1, tint: rng.next(), e: 2.3, long: true, big: false }); }
  }
  for (const side of [-1, 1]) {
    let s = s0 + rng.range(0, 90), last = '';
    while (s < s1) {
      const kind = rng.weighted(R.side), len = rng.range(50, 230) * (kind === last ? 0.6 : 1), end = Math.min(s1, s + len); last = kind;
      if (kind === 'pole' || kind === 'snowpole') {
        const every = kind === 'pole' ? 38 : 13, off = kind === 'pole' ? rng.range(4.5, 6.5) : 1.3, stop = Math.min(s1, s + len * (kind === 'pole' ? 2.2 : 1.6));
        let was = null; for (; s < stop; s += every) if (!cleared(s, side, 9) && !busy(s, 6)) { add(kind, s, side, off + Math.min(4, Math.abs(leg.at(s, 0, P).k) * 120)); const now = out[out.length - 1]; if (was) was.next = now; was = now; } else was = null;   // next = the pole its wires go to
      } else {
        const off = kind === 'hedge' ? rng.range(3.4, 5) : rng.range(2.6, 4.6);
        let gate = rng.range(24, 44);                                 // an open gate every 30 to 50 m
        while (s < end) {
          leg.at(s, 0, P); const d = side * (P.w + off), k = P.k, inside = d * k > 0;
          const ds = 4 / clamp(1 - k * d, 0.35, 2);
          if (!(kind === 'hedge' && inside && Math.abs(k) > 1 / 140) && !cleared(s, side, 9) && gate > 0 && !busy(s, 6)) {
            const a = leg.at(s, d, P), ax = a.x, az = a.z, b = leg.at(s + ds, d, Q);
            out.push({ kind, x: (ax + b.x) / 2, z: (az + b.z) / 2, rot: Math.atan2(b.x - ax, b.z - az), scale: 1, tint: rng.next(), e: off, long: true, big: false });
          }
          s += ds; gate -= 4; if (gate < -8) gate = rng.range(28, 44);
        }
      }
      s += rng.range(30, 210);
    }
  }
  // white posts on the outside of bends: they show where the road goes, also at night
  for (let s = s0; s < s1; s += 11) {
    const k = leg.at(s, 0, P).k; if (Math.abs(k) < 1 / Math.max(125, leg.pace.R0 * 1.6) || leg.bends.some(b => s > b.s0 - 12 && s < b.s1 + 12)) continue;
    const side = k > 0 ? -1 : 1; if (!leg.pads.some(p => p.side === side && Math.abs(p.s - s) < p.hl + 3) && !leg.waters.some(w => w.type === 'stream' && Math.abs(w.s - s) < 9)) add('post', s, side, 1.1);
  }
  for (const w of leg.waters) if (w.type === 'stream') dressFord(leg, w, seed);
  // home: where the trip starts
  if (leg.runUp) { add('house', leg.runUp - 22, 1, 17, { big: true, rot: leg.h[0] + Math.PI / 2 }); add('barn', leg.runUp + 14, 1, 27, { big: true, rot: leg.h[0] + Math.PI / 2 + 0.3 }); }
  // the sea side: beach huts in a row, and a lighthouse
  if (leg.sea) {
    const one = [leg], find = (s, lo, hi) => { for (let d = 40; d < 220; d += 6) { const p = leg.at(s, leg.sea * (3.4 + d), Q), h = ground.landAt(p.x, p.z, one); if (h < lo) return null; if (h < hi) return d; } return null; };
    let at = 0, d = null; for (let q = 0; q < 5 && d === null; q++) { at = rng.range(0.25, 0.75) * leg.length; d = find(at, 1.8, 7.5); }
    if (d !== null) add('lighthouse', at, leg.sea, d, { big: true });
    for (let q = 0; q < 2; q++) {
      let s = rng.range(0.15, 0.85) * leg.length; if (Math.abs(s - at) < 90) continue;
      for (let i = 0, m = rng.int(3, 5); i < m; i++, s += 7) { const e = find(s, 1.35, 2.3); if (e !== null) add('hut', s, leg.sea, e, { big: true, rot: leg.at(s, 0, P).heading - leg.sea * Math.PI / 2, tint: (i * 0.37 + 0.1) % 1 }); }
    }
  }
}

// Lakes: beside the road where the region likes them.
const LAKES = { autumn: 0.75, meadow: 0.35, pines: 0.4, snow: 0.2, coast: 0, canyon: 0 };
export function placeLake(leg, seed, legs) {
  const rng = new Rng(mixSeed(seed, 707));
  // a causeway: one pond on either side of the road, close to it
  for (const f of leg.features) if (f.type === 'causeway') {
    const s = (f.s0 + f.s1) / 2, c = leg.at(s, 0), i = Math.round(s / leg.step), ponds = [];
    for (const side of [-1, 1]) {
      const r = rng.range(27, 34), p = leg.at(s + rng.range(-8, 8), side * (r * 1.22 + 9)); let ok = true;
      for (const L of legs) for (let q = 0; q < L.n && ok; q += 3) if (Math.hypot(L.x[q] - p.x, L.z[q] - p.z) < r * 1.22 + (L === leg && Math.abs(q - i) < 40 ? 6.5 : 14)) ok = false;
      if (ok) ponds.push({ type: 'lake', leg, s, x: p.x, z: p.z, r, level: c.y - rng.range(1.0, 1.4), wob: rng.range(0, 6) });
    }
    if (ponds.length === 2) { leg.waters.push(...ponds); f.lakes = true; } else leg.features.splice(leg.features.indexOf(f), 1);
    return;
  }
  if (!rng.chance(LAKES[leg.spec.region] || 0)) return;
  for (let t = 0; t < 14; t++) {
    const s = rng.range(280, leg.length - 430), r = rng.range(26, 58);
    const side = leg.side && s < 560 ? (leg.side === 'left' ? -1 : 1) : rng.sign();                  // not where the other road of the fork will come
    const p = leg.at(s, side * (r * 1.22 + rng.range(18, 34)));
    if (leg.length < 900) return;
    if (legs.some(L => L.detour && Math.hypot(L.detour.x - p.x, L.detour.z - p.z) < r * 1.5 + 30)) continue;
    let low = Infinity, ok = !leg.waters.some(w => w.type === 'stream' && Math.abs(w.s - s) < r * 1.6 + 110);
    for (const L of legs) for (let i = 0; i < L.n && ok; i += 3) {
      const d = Math.hypot(L.x[i] - p.x, L.z[i] - p.z); if (d < r * 1.22 + 12) ok = false; else if (d < r * 1.5 + 60) low = Math.min(low, L.y[i]);
    }
    if (!ok || low === Infinity || low < 8) continue;
    leg.waters.push({ type: 'lake', leg, s, x: p.x, z: p.z, r, level: low - rng.range(1.3, 2.4), wob: rng.range(0, 6) }); return;
  }
}

// Stream levels: downhill all the way, close to the land they run through.
export function settleStreams(leg, ground) {
  for (const w of leg.waters) if (w.type === 'stream') {
    const P = w.pts, mid = P.findIndex(p => p.far === 0), last = P.length - 1;
    const up = ground.landAt(P[0].x, P[0].z) > ground.landAt(P[last].x, P[last].z);                   // does it come from the left end?
    for (const dir of [-1, 1]) {
      const down = up ? dir === 1 : dir === -1; let y = w.level;
      for (let i = mid + dir; i >= 0 && i <= last; i += dir) {
        const land = ground.landAt(P[i].x, P[i].z);
        if (P[i].far > 11) y = down ? clamp(land - 0.5, y - 1.8, y) : clamp(land - 0.6, y, y + 1.3);
        P[i].y = P[i].far > 60 ? Math.min(y, land - 0.6) : y;                                        // the ends run into the ground
      }
    }
    settleFlow(w);
  }
}
