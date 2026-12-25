// The robot rider: rides any road with the same three inputs a player has. The title screen and the tests use it.
// Owner: physics.
//
//   robot.pace      0.6 .. 1    how briskly it rides
//   robot.side      'left' | 'right' | 'random'    which road it takes at a fork (random comes from the seed)
//   robot.wantStop  true = roll into this stretch's stop and halt there; robot.stopped says it has. Set false to ride on.
//   robot.treats    true = bends its line a little to pick up coins and other finds
//
// How it rides: it keeps its own idea of where it is on the road (leg, s, d). Ten times a second it looks along the road,
// picks the best line across the width (clear of trouble, near treats, a bit to the right) and the fastest sensible speed
// (bends, surfaces, trouble it can't get round, the stop). In between it simply steers for a point down that line.

import { clamp, lerp, smoothstep, wrapAngle, approach, Rng, mixSeed } from '../core/math.js';
import { surfaceOf, SOLID_KINDS } from './surfaces.js';

const LINES = 13, EVEN = { gripSoft: 1, gripHard: 1 };         // each bike corners with what it has
// How badly it wants to stay off things, and how fast it is happy to go over them (m/s).
const TROUBLE = {
  pothole: [5, 14], branch: [4, 15], mud: [3, 13], puddle: [1.2, 19], ice: [6, 11], ford: [0, 11], sand: [1, 18], ramp: [2, 17],
};
const TREAT = { coin: 1.2, can: 4, tools: 4, parcel: 4, photo: 0.5 };

export class Robot {
  constructor(opts = {}) {
    this.pace = opts.pace ?? 0.85; this.side = opts.side || 'random'; this.wantStop = !!opts.wantStop; this.treats = opts.treats ?? true;
    this.seed = opts.seed ?? 1;
    this.out = { steer: 0, gas: 0, brake: 0 };
    this._p = { x: 0, y: 0, z: 0, heading: 0 }; this._cost = new Float64Array(LINES); this._near = []; this._loc = {};
    this.reset();
  }
  reset() {
    this.leg = null; this.s = 0; this.d = 0; this.next = null; this.stopped = false; this.line = 0; this.goal = 0; this.vGoal = 10;
    this._t = 0; this._plan = 0; this._still = 0; this._back = 0; this._backs = 0; this._backSide = 1; this._steer = 0; this._i = 0; this._ok = 0;
    this._park = null; this._parkS = 0; this._parkD = 0; this._force = 0;
    this.out.steer = this.out.gas = this.out.brake = 0;
  }

  chosen(leg) {                                            // which road after this one
    if (!leg.next) return null;
    let i = this.side === 'left' ? 0 : 1;
    if (this.side === 'random') i = new Rng(mixSeed(this.seed, leg.depth || 0, 77)).chance(0.5) ? 0 : 1;
    return leg.next[i] || leg.next[1 - i] || null;
  }

  read(bike, route, dt) {
    const o = this.out;
    this._t += dt;
    if (bike.down > 0) { o.steer = o.gas = o.brake = 0; this._still = this._back = 0; this._plan = 0; return o; }
    this._where(bike, route);
    const L = this.leg;
    if (!L) { o.steer = 0; o.gas = 0.3; o.brake = 0; return o; }
    this._plan -= dt;
    if (this._plan <= 0) { this._plan = 0.1; this._think(bike, route); }
    const v = bike.speed;

    // ---- stuck? back off and try another way
    if (this._back > 0) {
      this._back -= dt; o.gas = 0; o.brake = 1; o.steer = this._backSide * 0.9;
      if (this._back <= 0) this._force = 1.6;
      return o;
    }
    const wantsToMove = !this.stopped && this.vGoal > 1;
    this._still = wantsToMove && Math.abs(v) < 0.8 ? this._still + dt : Math.max(0, this._still - 2 * dt);
    if (this._still > 1.6) { this._still = 0; this._backs++; this._backSide = this._backs % 3 === 0 ? -this._backSide : this._backSide; this._back = 2 + (this._backs % 4) * 0.8; }
    if (this._force > 0) this._force -= dt; else if (v > 5) this._backs = Math.max(0, this._backs - dt * 0.3);

    // ---- steer for a point down the line
    this.line = approach(this.line, this.goal, (1.2 + Math.min(4.5, Math.abs(v) * 0.16)) * dt);
    const toPark = this._park ? this._parkS - this.s : 1e9, parking = toPark < 60;
    let tx, tz;
    const look = clamp(4.5 + 0.55 * Math.abs(v), 5.5, 26);
    if (toPark < 7) { tx = this._park.x + Math.sin(this._park.heading) * 3; tz = this._park.z + Math.cos(this._park.heading) * 3; }
    else {
      const far = Math.max(0, Math.abs(this.d) - 8);                                  // a long way off the road: come back at a slant
      const p = this._ahead(this.s + look + far * 0.4, parking ? lerp(this.line, this._parkD, smoothstep(48, 12, toPark - look)) : this.line);
      tx = p.x; tz = p.z;
    }
    const dx = tx - bike.x, dz = tz - bike.z, dist = Math.max(3, Math.hypot(dx, dz));
    const off = -wrapAngle(Math.atan2(dx, dz) - bike.course);                         // + = it is to our right
    let steer;
    if (Math.abs(off) > 1.5) steer = Math.sign(off);
    else {
      const k = 2 * Math.sin(off) / dist, lat = Math.max(1, (bike._latM || 12) * 1.4);
      steer = clamp(k * (2.8 + v * v / lat), -1, 1);
    }
    if (this._force > 0 && this._backs > 1) steer = clamp(steer - this._backSide * 0.5, -1, 1);
    steer += this._dodge(bike);
    this._steer += (clamp(steer, -1, 1) - this._steer) * (1 - Math.exp(-9 * dt));
    o.steer = this._steer;

    // ---- speed
    let vT = this.vGoal;
    if (Math.abs(off) > 0.5) vT = Math.min(vT, 6 + 8 * Math.max(0, 1.4 - Math.abs(off)));
    if (Math.abs(this._steer) > 0.85) vT = Math.min(vT, Math.max(6, v - 1.5));                  // running wide: ease off
    if (toPark < 260 && toPark > -12) {
      const left = Math.hypot(this._park.x - bike.x, this._park.z - bike.z);
      vT = Math.min(vT, Math.sqrt(2 * 2 * Math.max(0, left - 0.8)) + 0.5);
      if (left < 1 || (left < 6 && toPark < 0.2)) vT = 0;
      if (vT === 0 && Math.abs(v) < 0.3) { this.stopped = true; o.gas = 0; o.brake = 0; return o; }
    }
    this.stopped = false;
    if (vT === 0) { o.gas = 0; o.brake = 0.7; }
    else if (v > vT + 1) { o.gas = 0; o.brake = clamp((v - vT - 0.6) / 5, 0, 1); }
    else { o.gas = clamp((vT - v) * 0.28 + 0.3 * (vT / 37) + 0.08, 0, 1); o.brake = 0; }
    return o;
  }

  // Our place on our own road. The route may think we are on the other road for a moment near a fork.
  _where(bike, route) {
    const legs = route.legs || [];
    if (!this.leg || (legs.length && legs.indexOf(this.leg) < 0)) this._sync(bike, route);
    if (!this.leg) return;
    this._project(this.leg, bike);
    if (this.s >= this.leg.length - 0.5) {
      const nx = this.chosen(this.leg);
      if (nx) { this.leg = nx; this._i = 0; this._park = null; this._project(nx, bike); this._plan = 0; }
    }
    const at = bike.at;                                                                 // lost, or put back somewhere else
    if (at && at.leg && at.leg !== this.leg && this.s > 70 && Math.abs(this.d) > 25 && Math.abs(at.d) < 12) this._sync(bike, route);
    else if (at && at.leg === this.leg && Math.abs(at.s - this.s) > 25 && Math.abs(at.d) < Math.abs(this.d)) { this._i = this._index(this.leg, at.s); this._project(this.leg, bike); }
  }
  _sync(bike, route) {
    const a = route.locate(bike.x, bike.z, this._loc) || this._loc;
    this.leg = a.leg || route.current || null; this._park = null;
    if (this.leg) { this._i = this._index(this.leg, a.s || 0); this.line = clamp(a.d || 0, -3, 3); }
  }
  _index(L, s) { return clamp(Math.floor(s / L.step), 0, L.n - 2); }
  _project(L, bike) {
    // walk to the nearest sample from where we were
    let i = clamp(this._i, 0, L.n - 2);
    const D = j => { const ex = bike.x - L.x[j], ez = bike.z - L.z[j]; return ex * ex + ez * ez; };
    let best = D(i);
    for (let go = 1; go;) {
      go = 0;
      for (let q = 3; q >= 1; q--) {
        if (i + q < L.n && D(i + q) < best) { i += q; best = D(i); go = 1; break; }
        if (i - q >= 0 && D(i - q) < best) { i -= q; best = D(i); go = 1; break; }
      }
    }
    this._i = i;
    const h = L.h[i], ex = bike.x - L.x[i], ez = bike.z - L.z[i];
    this.s = i * L.step + ex * Math.sin(h) + ez * Math.cos(h);
    this.d = -ex * Math.cos(h) + ez * Math.sin(h);
  }
  _ahead(s, d) {
    let L = this.leg;
    if (s > L.length) { const nx = this.chosen(L); if (nx) { s = Math.min(s - L.length, nx.length); L = nx; } else s = L.length; }
    return L.at(Math.max(0, s), d, this._p) || this._p;
  }

  _think(bike, route) {
    const L = this.leg, v = Math.max(0, bike.speed), pace = clamp(this.pace, 0.4, 1.1);
    // where to halt
    if (this.wantStop && L.stop && L.stop.park && this.s < L.stop.s + 25) {
      if (this._park !== L.stop.park) {
        const P = this._park = L.stop.park;
        let j = this._index(L, L.stop.s), best = 1e18;
        for (let i = Math.max(0, j - 40); i < Math.min(L.n, j + 40); i++) { const q = (P.x - L.x[i]) ** 2 + (P.z - L.z[i]) ** 2; if (q < best) { best = q; j = i; } }
        this._parkS = j * L.step; this._parkD = -(P.x - L.x[j]) * Math.cos(L.h[j]) + (P.z - L.z[j]) * Math.sin(L.h[j]);
      }
    } else this._park = null;

    // ---- how fast: bends ahead, slowing down in time
    const own = bike.ride || EVEN, here = surfaceOf(bike.surface), sTop = bike._vt || 30;
    let vMax = sTop * (0.7 + 0.3 * pace), dec = 0.36 * Math.min(here.brake, surfaceOf(L.spec && L.spec.road).brake);
    const reach = v * v / (2 * dec) + 25;
    let Q = L, q0 = 0;
    for (let u = 0; u < reach; u += 4) {
      let s = this.s + u - q0;
      if (s > Q.length) { const nx = Q === L ? this.chosen(L) : null; if (!nx) break; q0 = Q.length; Q = nx; s = this.s + u - q0; }
      if (s < 0) continue;
      const i = this._index(Q, s), a = Math.max(0, i - 2), b = Math.min(Q.n - 1, i + 3);
      const k = Math.abs(wrapAngle(Q.h[b] - Q.h[a])) / Math.max(1, (b - a) * Q.step);     // bend averaged over a few metres
      const S = surfaceOf(Q.spec && Q.spec.road), lat = S.grip * (S.loose > 0.3 ? own.gripSoft : own.gripHard) * (0.30 + 0.25 * pace);
      const vb = Math.sqrt(lat / Math.max(k, 1e-4)), w = Q.w ? Q.w[i] : 6;
      const vw = Math.sqrt(vb * vb + 2 * dec * Math.max(0, u - 0.25 * v));
      if (vw < vMax) vMax = vw;
      this._hw = u < 8 ? w / 2 : Math.min(this._hw || w / 2, w / 2);
    }
    const onHw = bike.at && bike.at.leg === L ? bike.at.halfWidth : this._hw || 3;
    const hw = Math.max(1.5, onHw - 0.7);

    // ---- which line: cost for each line across the road
    const cost = this._cost, home = Math.min(hw * 0.45, 1.6);
    for (let i = 0; i < LINES; i++) { const d = -hw + 2 * hw * i / (LINES - 1); cost[i] = 0.12 * Math.abs(d - home) + 0.25 * Math.abs(d - this.line); }
    this._near.length = 0;
    const view = 18 + v * 3.2;
    this._things(L, 0, view, hw, v, dec);
    if (this.s + view > L.length) { const nx = this.chosen(L); if (nx) this._things(nx, L.length, view, hw, v, dec); }
    let b = 0; for (let i = 1; i < LINES; i++) if (cost[i] < cost[b]) b = i;
    this.goal = -hw + 2 * hw * b / (LINES - 1);
    // slow for what the line can't avoid
    for (let i = 0; i < this._near.length; i++) {
      const n = this._near[i], miss = Math.abs(n.d - this.goal), late = Math.abs(n.d - this.line);
      if (n.solid) {
        const room = Math.max(0, n.w - Math.min(miss, 9)), shift = Math.max(0, n.w - late);
        if (room > 0.25) vMax = Math.min(vMax, Math.sqrt((n.vs + 3) ** 2 + 2 * dec * Math.max(0, n.u - 4)));   // no way past: arrive gently
        else if (shift > 0) vMax = Math.min(vMax, Math.max(7, n.u / (shift / 3.2 + 0.7)));                       // time to move over
        if (miss < n.w + 0.8) vMax = Math.min(vMax, Math.sqrt((n.vs + 17) ** 2 + 2 * dec * Math.max(0, n.u - 4)));
      } else if (miss < n.w) vMax = Math.min(vMax, Math.sqrt(n.v ** 2 + 2 * dec * Math.max(0, n.u - 3)));
    }
    if (Math.abs(this.d) > onHw + 2) vMax = Math.min(vMax, 13);
    this.vGoal = Math.max(3, vMax);
  }

  _things(L, s0, view, hw, v, dec) {
    const list = L.things, cost = this._cost;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.gone) continue;
      let u = t.s + s0 - this.s;
      const r = this._halfWidth(t);
      if (u < -r - 2 || u > view + r) continue;
      let td = t.d;
      const treat = TREAT[t.kind];
      if (t.group === 'treat' || treat) {
        if (!this.treats || Math.abs(td) > hw + 0.6 || u < 3) continue;
        const want = (treat || 1) * clamp(1.2 - u / view, 0.2, 1);
        for (let j = 0; j < LINES; j++) { const g = Math.abs(-hw + 2 * hw * j / (LINES - 1) - td); if (g < 0.9) cost[j] -= want * (1 - g / 0.9); }
        continue;
      }
      const T = TROUBLE[t.kind], solid = !!t.solid && !(T && !SOLID_KINDS[t.kind]);
      if (!solid && !T) continue;
      let vs = 0;
      if (solid && t.v) {                                    // it moves: think where it will be
        vs = t.v * Math.cos(wrapAngle((t.heading || 0) - L.h[this._index(L, t.s)]));
        const across = -t.v * Math.sin(wrapAngle((t.heading || 0) - L.h[this._index(L, t.s)])), tm = clamp(u / Math.max(3, v - vs), 0, 2.5);
        td += across * tm; u += Math.max(-u, vs * tm * 0.5); vs = Math.max(0, vs);
      }
      const w = r + (solid ? 1.0 : 0.35), weight = (solid ? 60 : T[0]) * clamp(1.3 - u / view, 0.25, 1);
      for (let j = 0; j < LINES; j++) {
        const g = Math.abs(-hw + 2 * hw * j / (LINES - 1) - td);
        if (g < w) cost[j] += weight * (0.6 + 0.4 * (1 - g / w)); else if (solid && g < w + 0.7) cost[j] += 1.5 * (w + 0.7 - g);
      }
      this._near.push({ d: td, w, u, solid, vs, v: T ? T[1] : 0 });
    }
  }

  // How far a thing reaches to the side, metres.
  _halfWidth(t) {
    const D = t.data || {}, r = t.r || 0.5;
    if (t.kind === 'branch' || t.kind === 'log' || t.kind === 'barrier') return Math.max(r, (D.len || 0) / 2);
    return D.wide ? (t.kind === 'ramp' ? D.wide / 2 : D.wide) : r;
  }

  // Off the road among the trees: lean away from whatever is right in front.
  _dodge(bike) {
    if (Math.abs(this.d) < (this._hw || 3) + 0.5 && this._force <= 0) return 0;
    const v = Math.max(3, bike.speed), sx = Math.sin(bike.course), cz = Math.cos(bike.course);
    let push = 0, close = 1e9;
    for (let i = 0; i < bike.solids.length; i++) {
      const o = bike.solids[i], ex = o.x - bike.x, ez = o.z - bike.z, f = ex * sx + ez * cz, side = -ex * cz + ez * sx, w = (o.r || 0.4) + 0.9;
      if (f < 0 || f > 3 + v * 0.7 || Math.abs(side) > w || f >= close) continue;
      close = f; push = -(side >= 0 ? 1 : -1) * (1 - Math.abs(side) / w) * 1.4;
    }
    return push;
  }
}
