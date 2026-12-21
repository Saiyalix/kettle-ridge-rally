// The robot rider. Owner: physics (the tracks department uses it to check every new track).
// It rides a track with a given bike using the same physics and the same three inputs a player has
// (steer, gas, brake), so its time is a fair "par" and a track it cannot ride cleanly is thrown away.
//
// How it rides:
//   - A speed plan: for every road sample, the fastest speed the bike's grip allows through the bend there,
//     then a backwards pass so it brakes in time (and, on a circuit, a second lap so the plan joins up).
//   - Steering: pure pursuit, aiming at a point further down the road the faster it goes.

import { pointAt } from '../track/query.js';
import { clamp, wrapAngle } from '../track/rng.js';
import { SURFACES } from './surfaces.js';

const G = 9.81;

export class Bot {
  constructor(track, spec, opts = {}) {
    this.track = track; this.spec = spec;
    this.margin = opts.margin ?? 0.86;          // share of the grip it dares to use in a bend
    this.plan = speedPlan(track, spec, this.margin);
    this.tgt = {};
  }

  // input for the next physics step
  drive(bike, out = { steer: 0, throttle: 0, brake: 0 }) {
    const T = this.track, B = this.spec, hit = bike.hit;
    const v = Math.max(0, bike.v);
    const look = clamp(5 + 0.42 * v, 7, 30);
    const p = pointAt(T, hit.s + look, this.tgt);
    // aim a little to the inside of the bend ahead
    const o = clamp(p.k * 260, -1, 1) * T.halfWidth * 0.35;     // + = right; k > 0 is a right-hander
    const ax = p.x - p.tz * o, az = p.z + p.tx * o;
    const dx = ax - bike.x, dz = az - bike.z;
    const alpha = wrapAngle(Math.atan2(dz, dx) - bike.theta);
    const Ld = Math.max(4, Math.hypot(dx, dz));
    const kWant = 2 * Math.sin(alpha) / Ld;                       // pure pursuit
    const kMax = Math.min(1 / B.rMin, B.demand / Math.max(v * v, 1));
    out.steer = clamp(kWant / kMax, -1, 1);
    // speed: follow the plan, looking a little ahead
    const vT = Math.min(this.planAt(hit.s + v * 0.25), this.planAt(hit.s + 2));
    if (bike.air) { out.throttle = 0.6; out.brake = 0; }
    else if (v > vT + 0.8) { out.throttle = 0; out.brake = clamp((v - vT) / 3, 0.25, 1); }
    else if (v > vT - 0.6) { out.throttle = 0.45; out.brake = 0; }
    else { out.throttle = 1; out.brake = 0; }
    return out;
  }

  planAt(s) {
    const T = this.track, n = T.n;
    let i = Math.round(s / T.ds);
    i = T.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1);
    return this.plan[i];
  }
}

// Fastest safe speed at every sample for this bike.
export function speedPlan(T, B, margin) {
  const n = T.n, ds = T.ds, plan = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const sid = T.surfList[T.surf[i]];
    const base = SURFACES[sid] || SURFACES.asphalt;
    const own = B.hover ? B.terrain.all : B.terrain[sid];
    const grip = (own && own.grip) || base.grip, top = B.top * ((own && own.top) || base.top);
    // the bend over the next few metres (take the tightest)
    let k = 0;
    for (let j = -3; j <= 3; j++) {
      let q = i + j;
      q = T.closed ? (q + n) % n : clamp(q, 0, n - 1);
      k = Math.max(k, Math.abs(T.k[q]));
    }
    const lat = Math.min(B.grip * G * grip, B.demand) * margin;
    plan[i] = Math.min(top * 0.995, k > 1e-4 ? Math.sqrt(lat / k) : 1e9);
  }
  // brake in time: walk backwards, twice round on a circuit
  const dec = B.brake * 0.62;
  const passes = T.closed ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let i = n - 2 + (T.closed ? 1 : 0); i >= 0; i--) {
      const nx = T.closed ? (i + 1) % n : i + 1;
      const lim = Math.sqrt(plan[nx] * plan[nx] + 2 * dec * ds);
      if (plan[i] > lim) plan[i] = lim;
    }
  }
  // jumps: no braking needed in the air, but do not fly into a bend: cap the take-off speed if the landing bends
  for (const jp of T.jumps) {
    const land = Math.min(T.closed ? jp.i1 + 40 : Math.min(n - 1, jp.i1 + 40), n - 1);
    let worst = 1e9;
    for (let i = jp.lip; i <= land; i++) worst = Math.min(worst, plan[T.closed ? i % n : i]);
    for (let i = jp.i0; i <= jp.lip; i++) plan[i] = Math.min(plan[i], worst * 1.05);
  }
  return plan;
}
