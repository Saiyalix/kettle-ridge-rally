// The endless road: legs, forks, where am I, how high is it here. Owner: tracks. See src/README.md (Route) and the top of terrain.js.
//
// Beyond the contract:
//   route.legs holds the live legs; a leg's `ghost` turns true once its road is gone. The legs that exist when the Route is made are NOT announced
//   by events; later ones are, at most one per update call. `next` and `sign` are set before the first 'legAdded' of a fork is sent.
//   route.start lies about 120 m down the first leg, so there is road behind you; leg.startDist + s is still the distance ridden (0 at the start).
//   'legEntered' comes when it is clear which road you took (the two overlap for the first 50-80 m). Cutting across to the other one
//   while it still exists gives another 'legEntered'.
//   For a step or two a leg can be in route.legs before it is announced (leg.waiting is true then); its road is ignored until then.
//   route.near = the last update's locate(). route.thingsNear(x, z, r, out) = things within r metres.
//   updateThings also returns { type:'scare', thing } when a sheep or cow starts to run.
//
// FENCES, HEDGES, WALLS (scatter items of kind fence, hedge, wall: 4 m pieces, centred on x, z, along rot):
//   route.linesNear(x, z, out) -> the pieces within about 7 m that still stand. For the bike; solidsNear keeps to round things.
//   route.breakPiece(piece, vx = 0, vz = 0) -> true if it breaks now, false if it was broken already. The bike calls it for a fence.
//       vx, vz = where the bike was going. It sets piece.broken = true and piece.fall = 1 (tips over to the right of its rot) or -1 (left).
//   route.brokenCount    goes up by one every time: compare it with the number you saw last to know there is work.
//   route.brokenPieces   the broken pieces themselves, newest last: scatter items { kind, x, y, z, rot, pitch, scale, tint, broken, fall, key }
//       plus cx, cz (their 64 m chunk). The oldest go once they are far behind. scatter(cx, cz) keeps broken pieces in its list with broken = true,
//       also when a chunk is made again: draw them lying down (about 80 degrees over, towards `fall`) or leave them out.
//
// DETOURS: leg.detour = null or { s, side, x, z, prize, look, pts:[{x, y, z}] }: a flat trail off the road at s, its end (x, z), what lies there and the
//   kind of landmark behind it. Its coins and prize have data.detour = true, the first coin data.first = true. Extra to what spec.treats asks for.
// ROAD CLOSED: where the road behind you has been taken away, barriers and cones stand across it (group 'closed', data.closed = true).
// leg.features = [{ type:'esses'|'view'|'avenue'|'hairpins'|'causeway', s0, s1 }]: the special bits of a leg.
//   route.wayBack(x, z, out) -> { x, z, dist, heading, s, d, leg }: the nearest point of the road you were on; heading = which way the road goes there.

import { Rng, mixSeed, clamp, smoothstep } from '../core/math.js';
import { REGION_IDS } from './regions.js';
import { Leg, makeLine, makeHeights, makeStop, makeSign } from './leg.js';
import { placeThings, updateThings, inPatch, sortThings, closeRoad } from './things.js';
import { makeDips } from './dips.js';
import { placeDetour } from './detours.js';
import { Ground, chunkKey, weightsAt, lakeRim, CHUNK, CELL, SHOULDER, KERNEL, SPREAD } from './terrain.js';
import { RELIEF, reliefOf } from './relief.js';
import { TRACK } from './fords.js';
import { scatterChunk, placeRoadside, placeLake, settleStreams } from './scatter.js';

const RUN_UP = 120, MAKE_AHEAD = 850, LOSE_OTHER = 330, KEEP_BEHIND = 1000, GHOST_KEEP = 760, FORGET = 1700, LINES = { fence: 1, hedge: 1, wall: 1 };

export class Route {
  constructor({ seed = 1, firstSpec, makeFork }) {
    this.seed = seed >>> 0; this.makeFork = makeFork; this.nextId = 1; this.legs = []; this.ghosts = []; this.waters = [];
    this.ground = new Ground(mixSeed(this.seed, 9)); this.pending = null; this.queue = []; this.ticks = 0; this.brokenPieces = []; this.brokenCount = 0;
    this.near = { leg: null, s: 0, d: 0, dist: 0, halfWidth: 3, onRoad: true, heading: 0, k: 0, surface: 'tarmac' };
    this._loc = { ...this.near }; this._n = { x: 0, y: 1, z: 0 };
    const rng = new Rng(mixSeed(this.seed, 5)), heading = rng.range(-0.12, 0.12);
    this.heading0 = heading;
    const leg = this.makeLeg(firstSpec, null, null, null);
    const p = leg.at(RUN_UP, 0);
    this.current = leg; this.start = { x: p.x, z: p.z, heading: p.heading, y: p.y };
    if (leg.length - RUN_UP < MAKE_AHEAD) { this.fork(leg); while (this.pending) this.work(); this.queue.length = 0; }
    this.locate(p.x, p.z, this.near);
  }

  // ---------------------------------------------------------------- making and removing roads
  makeLeg(spec, parent, side, sibling) { const j = this.startLeg(spec, parent, side, sibling); while (!j.done) this.moreLeg(j); return j.leg; }
  // The same in three pieces, for a road made while you ride. Until the last one is done the leg is `waiting` and in no list.
  startLeg(spec, parent, side, sibling) {
    const leg = new Leg(this.nextId++, spec, parent, side), seed = mixSeed(this.seed, leg.depth, parent ? parent.seed : 0, side === 'left' ? 1 : side === 'right' ? 2 : 0);
    leg.seed = seed;
    if (!parent) { leg.runUp = RUN_UP; leg.startDist = -RUN_UP; }
    const rng = new Rng(mixSeed(seed, 11));
    // which side the sea is on: outside the fork, or where it already was
    if (spec.region === 'coast') leg.sea = side ? (side === 'left' ? -1 : 1) : rng.sign();
    leg.tilt = spec.region === 'coast' ? -leg.sea : rng.sign() * rng.range(0.5, 1);
    let pose = { x: 0, z: 0, heading: this.heading0 }, y0 = 0;
    if (parent) { const n = parent.n - 1; pose = { x: parent.x[n], z: parent.z[n], heading: parent.h[n] }; y0 = parent.y[n]; }
    else y0 = { coast: 9, snow: 80 }[spec.region] ?? 32;
    const others = this.legs.concat(this.ghosts);
    makeLine(leg, seed, pose, others, sibling, this.waters.filter(w => w.type === 'lake').concat(others.filter(l => l.detour).map(l => ({ x: l.detour.x, z: l.detour.z, r: 28 }))));
    makeHeights(leg, seed, y0);
    leg.waiting = !!parent;
    return { leg, seed, others, step: 0, done: false };
  }
  moreLeg(j) {
    const { leg, seed, others } = j; if (j.step++ === 0) {
    makeStop(leg, seed);
    placeThings(leg, seed); makeDips(leg, seed);
    leg.stop.y = leg.pads.find(p => p.kind === 'stop').y;
    placeLake(leg, seed, others.concat(leg));
    this.ground.addLeg(leg);
    settleStreams(leg, this.ground);
    for (const w of leg.waters) this.waters.push(w);
    return; }
    placeDetour(leg, this.ground, seed, others); if (leg.detour) sortThings(leg);
    placeRoadside(leg, this.ground, seed);
    this.legs.push(leg); j.done = true;
  }
  fork(leg) { const [L, R] = this.makeFork(leg); this.pending = { leg, specs: [L, R], step: 0, left: null, right: null }; }
  // One piece of the fork per call. update() calls it ten times a second, so no frame gets two.
  work() {
    const p = this.pending; if (!p) return;
    if (p.job && !p.job.done) { this.moreLeg(p.job); if (!p.job.done) return; }
    else if (p.step === 0) { p.job = this.startLeg(p.specs[0], p.leg, 'left', null); p.left = p.job.leg; return; }
    else if (p.step === 1) { p.job = this.startLeg(p.specs[1], p.leg, 'right', p.left); p.right = p.job.leg; return; }
    else {
      const { left, right, leg } = p; left.waiting = right.waiting = false;
      parted(left, right); leg.next = [left, right]; makeSign(leg, left.spec, right.spec);
      this.queue.push({ type: 'legAdded', leg: left }, { type: 'legAdded', leg: right }); this.pending = null;
    }
    p.step++;
  }
  remove(leg, keep) {
    const i = this.legs.indexOf(leg); if (i < 0) return;
    this.legs.splice(i, 1); this.ghosts.push(leg); this.ground.ghostLeg(leg, keep);
    this.waters = this.waters.filter(w => w.leg !== leg || leg.waters.includes(w));
    for (const o of this.legs) if (o.prev === leg) o.prev = null;
    this.queue.push({ type: 'legRemoved', leg });
  }

  update(x, z) {
    const near = this.locate(x, z, this.near), cur = this.current; this.ticks++;
    // which leg are we on? The one we are on keeps us until another is clearly nearer.
    let entered = null;
    if (near.leg !== cur) {
      const other = near.leg, sib = other.prev && other.prev.next ? other.prev.next.find(l => l !== other) : null;
      if (sib && this.legs.includes(sib) && near.s < sib.length && (cur === other.prev || cur === sib)) {     // in a fork: the other road must be clearly further
        const d = distTo(sib, x, z, near.s); if (d - near.dist > (cur === sib ? 6 : 2.5)) entered = other;
      } else if (distTo(cur, x, z, near.leg === cur.prev ? 0 : cur.length) - near.dist > 3 || (near.leg === cur.prev && near.s < cur.prev.length - 8)) entered = other;
    }
    if (entered) { this.current = entered; this.queue.push({ type: 'legEntered', leg: entered, side: entered.side }); }
    const leg = this.current, s = near.leg === leg ? near.s : 0;
    // Far off the road the land follows roads far away as well (terrain.js: KERNEL, SPREAD), so the next ones are made before they count here: the ground under you never changes.
    if (!this.pending && !leg.next && near.leg === leg && (leg.length - s < MAKE_AHEAD || Math.hypot(leg.x[leg.n - 1] - x, leg.z[leg.n - 1] - z) < near.dist * (1 + SPREAD) + KERNEL + 300)) this.fork(leg);
    else if (this.pending && this.ticks % 12 === 0) this.work();
    // the road not taken, once we are well down the other
    if (near.leg === leg && !this.pending && near.dist < 150) {
      if (s > LOSE_OTHER && leg.prev && leg.prev.next) { const o = leg.prev.next.find(l => l !== leg); if (o && this.legs.includes(o)) this.remove(o, GHOST_KEEP); }
      for (let old = leg.prev, back = s; old; back += old.length, old = old.prev) if (back > KEEP_BEHIND && this.legs.includes(old)) { this.remove(old, Infinity); break; }
    }
    if (this.ticks % 30 === 1) for (const l of this.legs) if (!l.closed && !l.waiting && !l.prev && (l !== leg || s > 60)) closeRoad(l, (a, b) => this.height(a, b));
    if (this.ticks % 240 === 0) this.tidy(x, z);
    if (!this.queue.length) return NONE;
    return [this.queue.shift()];
  }
  tidy(x, z) {
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const g = this.ghosts[i], b = g.bb; if (Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) > FORGET) { this.ground.dropLeg(g); this.ghosts.splice(i, 1); this.waters = this.waters.filter(w => w.leg !== g); } }
    this.ground.forget(x, z, 1100);
    while (this.brokenPieces.length && (this.brokenPieces.length > 300 || Math.hypot(this.brokenPieces[0].x - x, this.brokenPieces[0].z - z) > FORGET)) this.ground.broken.delete(this.brokenPieces.shift().key);
  }

  // ---------------------------------------------------------------- questions
  locate(x, z, out = {}) {
    const G = this.ground; G.over(x, z, 0);
    let L = G.hit.leg, i, t, d, dist;
    if (L && !L.waiting) { i = G.hit.i; t = G.hit.t; d = G.hit.d; dist = Math.abs(d); }
    else {
      let best = Infinity, bi = 0; L = null;                         // off the road: look along every live leg
      for (const leg of this.legs) {
        if (leg.waiting) continue;
        const f = leg.field, b = leg.bb, bx = Math.max(b.x0 - x, 0, x - b.x1), bz = Math.max(b.z0 - z, 0, z - b.z1); if (bx * bx + bz * bz > best) continue;
        for (let j = 0; j < f.n; j++) { const dx = f.x[j] - x, dz = f.z[j] - z, q = dx * dx + dz * dz; if (q < best) { best = q; L = leg; bi = j; } }
      }
      // fine search on that leg, and on any other that comes nearly as close
      let bd = Infinity; const lim = Math.sqrt(best) + 9, X = L; let bl = L, bs = bi * 4;
      for (const leg of this.legs) {
        if (leg.waiting) continue; const f = leg.field, b = leg.bb, bx = Math.max(b.x0 - x, 0, x - b.x1), bz = Math.max(b.z0 - z, 0, z - b.z1); if (bx * bx + bz * bz > lim * lim) continue;
        let cj = -1, cq = lim * lim; for (let j = 0; j < f.n; j++) { const dx = f.x[j] - x, dz = f.z[j] - z, q = dx * dx + dz * dz; if (q < cq) { cq = q; cj = j; } }
        if (cj < 0) continue;
        for (let q = Math.max(0, cj * 4 - 5), e = Math.min(leg.n - 1, cj * 4 + 5); q <= e; q++) { const dx = leg.x[q] - x, dz = leg.z[q] - z, r = dx * dx + dz * dz; if (r < bd) { bd = r; bl = leg; bs = q; } }
      }
      L = bl || X; i = clamp(bs, 0, L.n - 2);
      const al = j => (x - L.x[j]) * L.sin[j] + (z - L.z[j]) * L.cos[j];
      if (al(i) < 0 && i > 0) i--;
      const a = al(i), b = al(i + 1); t = a - b > 1e-6 ? clamp(a / (a - b), 0, 1) : 0;
      const cx = L.x[i] + (L.x[i + 1] - L.x[i]) * t, cz = L.z[i] + (L.z[i + 1] - L.z[i]) * t, sn = L.sin[i] + (L.sin[i + 1] - L.sin[i]) * t, cs = L.cos[i] + (L.cos[i + 1] - L.cos[i]) * t;
      d = (z - cz) * sn - (x - cx) * cs; dist = Math.hypot(x - cx, z - cz);
    }
    out.leg = L; out.s = (i + t) * L.step; out.d = d; out.dist = dist; out.halfWidth = L.w[i] + (L.w[i + 1] - L.w[i]) * t;
    out.onRoad = dist <= out.halfWidth; out.heading = L.h[i] + (L.h[i + 1] - L.h[i]) * t; out.k = L.k[i] + (L.k[i + 1] - L.k[i]) * t; out.surface = L.surfaceAt(out.s);
    return out;
  }
  wayBack(x, z, out = {}) {
    let best = Infinity, L = this.current, bi = 0;
    for (const leg of this.legs) {
      if (leg.waiting || (leg !== this.current && leg !== this.current.prev && leg.prev !== this.current)) continue;
      const m = leg === this.current ? 1 : 1.1, f = leg.field;       // the one you were on, unless another is clearly nearer
      for (let j = 0; j < f.n; j++) { const dx = f.x[j] - x, dz = f.z[j] - z, q = (dx * dx + dz * dz) * m; if (q < best) { best = q; L = leg; bi = j; } }
    }
    let bs = 0, bd = Infinity;
    for (let q = Math.max(0, bi * 4 - 6), e = Math.min(L.n - 1, bi * 4 + 6); q < e; q++) {
      const ex = L.x[q + 1] - L.x[q], ez = L.z[q + 1] - L.z[q], t = clamp(((x - L.x[q]) * ex + (z - L.z[q]) * ez) / (ex * ex + ez * ez), 0, 1), dx = x - L.x[q] - ex * t, dz = z - L.z[q] - ez * t, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bs = q + t; out.x = L.x[q] + ex * t; out.z = L.z[q] + ez * t; }
    }
    const i = Math.min(L.n - 2, bs | 0); out.leg = L; out.s = bs * L.step; out.dist = Math.sqrt(bd); out.heading = L.h[i] + (L.h[i + 1] - L.h[i]) * (bs - i);
    out.d = (z - out.z) * Math.sin(out.heading) - (x - out.x) * Math.cos(out.heading); return out;
  }
  height(x, z) { const G = this.ground; return G.over(x, z, G.grid(x, z)); }
  normal(x, z, out = this._n) {
    const e = 0.4, a = this.height(x + e, z) - this.height(x - e, z), b = this.height(x, z + e) - this.height(x, z - e), l = Math.sqrt(a * a + b * b + 4 * e * e);
    out.x = -a / l; out.y = 2 * e / l; out.z = -b / l; return out;
  }
  surface(x, z) {
    const G = this.ground, cell = G.cells.get(chunkKey(Math.floor(x / 16), Math.floor(z / 16)));
    if (cell) {
      G.over(x, z, 0); const h = G.hit, on = h.leg && Math.abs(h.d) <= h.w + 0.3;
      if (cell.patches) for (const t of cell.patches) if ((on || t.kind === 'ford') && inPatch(t, x, z)) { if (t.kind !== 'ford' || on) return t.kind; }
      if (on) { const s = (h.i + h.t) * h.leg.step; if (h.leg.rills) for (const q of h.leg.rills) if (s > q.s0 && s < q.s1 && Math.abs(h.d - q.side * TRACK) < q.w) return 'puddle'; return h.leg.surfaceAt(s); }
    }
    const c = G.chunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
    for (const p of c.pads) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * p.sin + dz * p.cos) < p.hl + 0.5 && Math.abs(dz * p.sin - dx * p.cos) < p.hw + 0.5) return p.ground; }
    const n = c.n, ix = clamp(Math.round((x - c.x0) / CELL), 0, n), iz = clamp(Math.round((z - c.z0) / CELL), 0, n), o = iz * (n + 1) + ix, k = c.kind[o];
    if (k === 1 || k === 2) return c.weights[o * 6 + 5] > 0.5 ? 'snow' : 'sand';
    if (k === 4) return c.weights[o * 6 + 5] > 0.5 ? 'snow' : 'scree';
    let b = 0; for (let r = 1; r < 6; r++) if (c.weights[o * 6 + r] > c.weights[o * 6 + b]) b = r;
    return OFF[b];
  }
  // The small shape of the ground here (relief.js), metres above or below height(): what a wheel feels. Soft from one kind of ground into the next.
  // For two wheels 120 times a second: no garbage, about a millionth of a second. The camera, the robot and everything that stands keeps to height().
  relief(x, z) {
    const G = this.ground, h = G.hit, k = chunkKey(Math.floor(x / 16), Math.floor(z / 16)), cell = G.cells.get(k); G.over(x, z, 0);
    const L = h.leg; let w = h.w; if (L && L.side && L.prev && L.prev.next && h.i * L.step < L.mouth + 12 && (h.d > 0) === (L.side === 'left')) for (const o of L.prev.next) if (o.w[h.i] > w) w += (o.w[h.i] - w) * smoothstep(L.mouth + 12, L.mouth, h.i * L.step + h.t * L.step);      // where two roads part, the wider one says where the road ends
    const e = L ? Math.abs(h.d) - w : 9, off = e <= 0 ? 0 : e >= 0.6 ? 1 : smoothstep(0, 0.6, e); let along = 0, across = 99; Q[0] = Q[1] = Q[2] = Q[3] = 0;
    if (off < 1) {
      const s = (h.i + h.t) * L.step; along = L.startDist + s; across = h.d;
      const m = L.prev || L.fromRoad !== L.spec.road ? smoothstep(L.mouth - 2, L.mouth + 2, s) : 1; blend(RELIEF[L.spec.road], 1); if (m < 1) blend(RELIEF[L.fromRoad], 1 - m);
      Q[2] *= smoothstep(L.length, L.length - 14, s) * (L.side ? smoothstep(L.mouth, L.mouth + 14, s) : 1);                    // no washboard where two roads part
      if (cell && cell.patches) for (const t of cell.patches) if (t.kind !== 'ford') { const w = within(t, x, z); if (w > 0) blend(RELIEF[t.kind], w); }
    }
    if (off > 0) {
      const c = G.chunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK)), n = c.n, fx = clamp((x - c.x0) / CELL, 0, n - 1e-6), fz = clamp((z - c.z0) / CELL, 0, n - 1e-6), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz;
      let grass = 0, sand = 0, snow = 0, scree = 0;
      for (let q = 0; q < 4; q++) {
        const o = (iz + (q >> 1)) * (n + 1) + ix + (q & 1), w = (q & 1 ? u : 1 - u) * (q >> 1 ? v : 1 - v), K = c.kind[o], W = c.weights, white = W[o * 6 + 5], dry = W[o * 6 + 4];
        if (K === 4) { snow += w * white; scree += w * (1 - white); } else if (K === 1 || K === 2) { snow += w * white; sand += w * (1 - white); } else { snow += w * white; sand += w * dry; grass += w * (1 - white - dry); }
      }
      const g = RELIEF.grass, a = RELIEF.sand, b = RELIEF.snow, r = RELIEF.scree; let l = grass * g[0] + sand * a[0] + snow * b[0] + scree * r[0], i = grass * g[1] + sand * a[1] + snow * b[1] + scree * r[1];
      for (const p of c.pads) { const dx = x - p.x, dz = z - p.z, o = Math.max(Math.abs(dx * p.sin + dz * p.cos) - p.hl, Math.abs(dz * p.sin - dx * p.cos) - p.hw); if (o < 0.8) { const w = 1 - smoothstep(0.2, 0.8, o), R = RELIEF[p.ground] || g; l += (R[0] - l) * w; i += (R[1] - i) * w; } }
      Q[0] += (l - Q[0]) * off; Q[1] += (i - Q[1]) * off; Q[2] *= 1 - off; Q[3] *= 1 - off;
    }
    if (cell && cell.patches) for (const t of cell.patches) if (t.kind === 'ford') { const w = within(t, x, z); if (w > 0) blend(RELIEF.ford, w); }
    return reliefOf(Q[0], Q[1], Q[2], Q[3], x, z, along, across);
  }
  regionWeights(x, z, out = new Float32Array(6)) { return weightsAt(this.ground.chunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK)), x, z, out); }
  regionMix(x, z, out = {}) {
    const w = this.regionWeights(x, z, W); let a = 0, b = -1;
    for (let r = 1; r < 6; r++) if (w[r] > w[a]) a = r;
    for (let r = 0; r < 6; r++) if (r !== a && w[r] > 0 && (b < 0 || w[r] > w[b])) b = r;
    if (b < 0) b = a;
    if (b < a) { const q = a; a = b; b = q; }                        // fixed order, so t moves smoothly when the two swap places
    out.a = REGION_IDS[a]; out.b = REGION_IDS[b]; out.t = a === b ? 0 : w[b] / (w[a] + w[b]); return out;
  }
  water(x, z) {
    const c = this.ground.chunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
    if (c.min >= 0 && !c.lakes.length && !c.streams.length) return null;
    const h = this.height(x, z); if (h < 0) return 0;
    for (const l of c.lakes) if (h < l.level && lakeRim(l, x, z) < 1.3) return l.level;
    for (const s of c.streams) for (let i = 0; i < s.pts.length - 1; i++) {
      const a = s.pts[i], b = s.pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
      if (Math.hypot(x - a.x - ex * t, z - a.z - ez * t) < a.w + (b.w - a.w) * t + 3) { const y = a.y + (b.y - a.y) * t; if (h < y) return y; }
    }
    return null;
  }

  // ---------------------------------------------------------------- scenery, solids, things
  scatter(cx, cz) { const c = this.ground.chunk(cx, cz); return c.scatter || (c.scatter = scatterChunk(this.ground, c)); }
  solidsNear(x, z, out = []) {
    out.length = 0;
    const cx = Math.floor((x - 32) / CHUNK), cz = Math.floor((z - 32) / CHUNK);
    for (let b = cz; b <= cz + 1; b++) for (let a = cx; a <= cx + 1; a++) {
      const c = this.ground.chunk(a, b);
      if (!c.solids) { const list = c.scatter || this.scatter(a, b); c.solids = list.filter(i => i.r > 0).map(i => ({ x: i.x, z: i.z, r: i.r * (i.kind === 'mesa' ? 0.95 : 1), kind: i.kind, ref: i })); }
      for (const s of c.solids) { const dx = s.x - x, dz = s.z - z, r = s.r + 7; if (dx * dx + dz * dz < r * r) out.push(s); }
    }
    for (const leg of this.legs) {
      const b = leg.bb; if (x < b.x0 - 30 || x > b.x1 + 30 || z < b.z0 - 30 || z > b.z1 + 30) continue;
      for (const t of leg.solidThings) { if (t.gone) continue; const dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz > 150) continue; for (const s of t.solids) out.push(s); }
      const st = leg.stop, dx = st.x - x, dz = st.z - z; if (dx * dx + dz * dz < 300) for (const s of st.solids) out.push(s);
    }
    return out;
  }
  linesNear(x, z, out = []) {
    out.length = 0;
    const a0 = Math.floor((x - 10) / CHUNK), a1 = Math.floor((x + 10) / CHUNK), b0 = Math.floor((z - 10) / CHUNK), b1 = Math.floor((z + 10) / CHUNK);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const c = this.ground.chunk(a, b); if (!c.lines) c.lines = this.scatter(a, b).filter(i => LINES[i.kind] && i.half);
      for (const p of c.lines) { if (p.broken) continue; const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < 85) out.push(p); }
    }
    return out;
  }
  breakPiece(piece, vx = 0, vz = 0) {
    if (!piece || piece.broken || !piece.key) return false;
    piece.broken = true; piece.fall = vz * piece.sin - vx * piece.cos >= 0 ? 1 : -1; piece.cx = Math.floor(piece.x / CHUNK); piece.cz = Math.floor(piece.z / CHUNK);
    this.ground.broken.set(piece.key, piece.fall); this.brokenPieces.push(piece); this.brokenCount++; return true;
  }
  thingsNear(x, z, r, out = []) {
    out.length = 0;
    for (const leg of this.legs) for (const t of leg.things) { if (t.gone) continue; const dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < r * r) out.push(t); }
    return out;
  }
  updateThings(dt, bike) { const ev = []; updateThings(this, dt, bike, ev); return ev; }

  // ---------------------------------------------------------------- for drawing the ground (see terrain.js)
  groundReady(cx, cz) { const c = this.ground.chunks.get(chunkKey(cx, cz)); return !!c && !c.dirty; }
  changedChunks() { const c = this.ground.changed; if (!c.length) return NONE; this.ground.changed = []; return c; }
  groundChunk(cx, cz, res = CELL) {
    const c = this.ground.chunk(cx, cz); if (res === CELL) return c;
    const f = Math.round(res / CELL), n = c.n / f, V = n + 1, o = { cx, cz, x0: c.x0, z0: c.z0, res: CELL * f, n, heights: new Float32Array(V * V), weights: new Float32Array(V * V * 6), kind: new Uint8Array(V * V), road: c.road, min: c.min, max: c.max, version: c.version };
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const q = b * V + a, p = b * f * (c.n + 1) + a * f; o.heights[q] = c.heights[p]; o.kind[q] = c.kind[p]; for (let r = 0; r < 6; r++) o.weights[q * 6 + r] = c.weights[p * 6 + r]; }
    return o;
  }
  prepare(x, z, radius, max = 1) {
    const r = Math.ceil(radius / CHUNK), cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), todo = [];
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const d = Math.hypot((cx + a + 0.5) * CHUNK - x, (cz + b + 0.5) * CHUNK - z); if (d > radius + 45) continue;
      const c = this.ground.chunks.get(chunkKey(cx + a, cz + b)); if (!c || c.dirty || !c.scatter) todo.push([d, cx + a, cz + b]);
    }
    if (todo.length > 1) todo.sort((p, q) => p[0] - q[0]);
    const m = Math.min(max, todo.length); for (let i = 0; i < m; i++) this.scatter(todo[i][1], todo[i][2]);
    return todo.length - m;
  }
  strip(leg, i0 = 0, i1 = leg.n - 1) {
    const rows = i1 - i0 + 1, pos = new Float64Array(rows * 21), ds = new Float32Array(rows * 7), G = this.ground;
    for (let r = 0; r < rows; r++) {
      const i = i0 + r, w = leg.w[i], cols = [-w - SHOULDER, -w - SHOULDER / 2, -w, 0, w, w + SHOULDER / 2, w + SHOULDER];
      for (let c = 0; c < 7; c++) {
        const d = cols[c], x = leg.x[i] - leg.cos[i] * d, z = leg.z[i] + leg.sin[i] * d, o = (r * 7 + c) * 3;
        const on = leg.y[i] - leg.cant[i] * clamp(d, -w, w); let y = on;
        if (c < 2 || c > 4) { const g = G.grid(x, z); y = c === 0 || c === 6 ? g - 0.06 : Math.max(g, (g + on) / 2); }
        pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; ds[r * 7 + c] = d;
      }
    }
    return { rows, cols: 7, pos, d: ds };
  }
}

const NONE = Object.freeze([]), W = new Float32Array(6), OFF = REGION_IDS.map(id => ({ canyon: 'sand', snow: 'snow' })[id] || 'grass');

// relief(): the four numbers of the ground here, and how far something counts, 0 at the rim to 1 from 0.6 m inside.
const Q = new Float64Array(4);
const blend = (r, w) => { for (let j = 0; j < 4; j++) Q[j] += (r[j] - Q[j]) * w; };
function within(t, x, z) {
  const D = t.data, dx = x - t.x, dz = z - t.z, al = dx * D.sin + dz * D.cos, ac = dz * D.sin - dx * D.cos; let e;
  if (t.kind === 'ford') e = Math.min(D.len - Math.abs(al), D.wide - Math.abs(ac)); else { const a = al / D.len, b = ac / D.wide; e = (1 - Math.sqrt(a * a + b * b)) * Math.min(D.len, D.wide); }
  return e <= 0 ? 0 : e >= 0.6 ? 1 : smoothstep(0, 0.6, e);
}

// Distance from a point to a leg near s.
function distTo(leg, x, z, s) {
  const m = Math.round(clamp(s, 0, leg.length) / leg.step), a = Math.max(0, m - 45), b = Math.min(leg.n - 1, m + 45); let best = Infinity;
  for (let i = a; i <= b; i++) { const dx = leg.x[i] - x, dz = leg.z[i] - z, d = dx * dx + dz * dz; if (d < best) best = d; }
  return Math.sqrt(best);
}
// Where the two roads of a fork have come apart (ribbons and shoulders).
function parted(L, R) {
  for (const [a, b] of [[L, R], [R, L]]) {
    let i = 0; for (; i < Math.min(a.n, b.n) - 1; i++) { const x = a.x[i], z = a.z[i]; let d = Infinity; for (let j = Math.max(0, i - 8); j < Math.min(b.n, i + 9); j++) d = Math.min(d, Math.hypot(b.x[j] - x, b.z[j] - z)); if (d > a.w[i] + b.w[i] + 2 * SHOULDER) break; }
    a.mouth = i * a.step;
  }
}
