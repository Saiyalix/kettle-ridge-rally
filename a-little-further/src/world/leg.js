// One stretch of road: its centre line, width and height. Owner: tracks. No three.js, no Math.random.
//
// How a leg is made:
//   1. Line.   A string of "phrases" (sweeper, S-bend, corner, hairpin, short straight) picked by spec.twist gives the wanted
//              curvature; it is eased in and out, then walked metre by metre. The road never turns more than ~80 degrees away from its
//              base heading (except inside a hairpin's apex), so it cannot bite its own tail.
//              Between them come the special bits that give a leg its face: `features` (esses, a view over a crest, an avenue,
//              a pair of hairpins, a causeway between two ponds), chosen by region.
//   2. Checks. Not too close to other live roads. Several tries, the best one wins.
//   3. Height. Long climb or drop towards the region's own altitude + rolling hills + now and then a crest, all kept inside the
//              grade limits. Level for the first ~100 m and the last ~190 m, so forks and stops are flat.

import { clamp, lerp, smoothstep, Rng, mixSeed, TAU } from '../core/math.js';
import { REGIONS, HALF_WIDTH, STOPS } from './regions.js';
import { FLAT, paceOf, hardBends, liftDemand, brakeDemand, findBends } from './bends.js';

export const STEP = 4;            // metres between samples (about)
export const FORK_FLAT = 100;     // the first metres of a leg are level: both roads of a fork share their height there
export const END_FLAT = 190;      // so are the last ones: stop, sign, fork
export const STOP_BEFORE_END = 126;
export const SIGN_BEFORE_END = 45;

export class Leg {
  constructor(id, spec, parent, side) {
    this.id = id; this.spec = spec; this.side = side;                 // side: 'left' | 'right' | null
    this.depth = spec.depth ?? (parent ? parent.depth + 1 : 0);
    this.prev = parent; this.next = null;
    this.startDist = parent ? parent.startDist + parent.length : 0;
    this.from = parent ? parent.spec.region : spec.region;            // region it comes out of
    this.fromRoad = parent ? parent.spec.road : spec.road;
    this.mouth = parent ? 90 : 0;                                     // set properly once both roads of the fork are there
    this.cant = null; this.dips = [];                                 // crossfall and dips, see dips.js
    this.n = 0; this.step = STEP; this.length = 0;
    this.things = []; this.patches = []; this.bumps = []; this.pads = []; this.furniture = []; this.waters = [];
    this.features = []; this.bends = []; this.pace = null; this.trails = []; this.detour = null; this.clear = []; this.used = []; this.closed = false;
    this.stop = null; this.sign = null; this.sea = 0; this.tilt = 0; this.ghost = false;
  }
  // Road surface at s, without patches. A new road starts with the old road's surface until the two have parted.
  surfaceAt(s) { return s < this.mouth ? this.fromRoad : this.spec.road; }
  // Point at s metres along, d metres right of the centre line.
  at(s, d = 0, out = {}) {
    const f = clamp(s / this.step, 0, this.n - 1.000001), i = Math.floor(f), t = f - i;
    const h = lerp(this.h[i], this.h[i + 1], t);                      // headings are stored without jumps
    const x = lerp(this.x[i], this.x[i + 1], t), z = lerp(this.z[i], this.z[i + 1], t);
    const over = s < 0 ? s : s > this.length ? s - this.length : 0;   // straight on beyond the ends
    out.x = x - Math.cos(h) * d + Math.sin(h) * over;
    out.z = z + Math.sin(h) * d + Math.cos(h) * over;
    out.heading = h; out.k = lerp(this.k[i], this.k[i + 1], t); out.w = lerp(this.w[i], this.w[i + 1], t);
    out.y = lerp(this.y[i], this.y[i + 1], t) - (this.cant ? lerp(this.cant[i], this.cant[i + 1], t) * clamp(d, -out.w, out.w) : 0);
    return out;
  }
}

// ---------------------------------------------------------------- 1. the line

const FEATURES = {
  meadow: { esses: 3, view: 3, avenue: 2.5, causeway: 1.5 }, pines: { esses: 3, view: 2, avenue: 2.5, causeway: 1.5 }, coast: { esses: 3, view: 4 },
  autumn: { avenue: 4, esses: 3, causeway: 2, view: 1.5 }, canyon: { hairpins: 4, esses: 3, view: 2 }, snow: { hairpins: 4, view: 3, esses: 2 },
};
const ROOM = { esses: 290, view: 360, avenue: 200, hairpins: 420, causeway: 210 };     // metres each one needs, about

// Which special bits a leg gets: about one per 450 m, all different; the first two legs get two when they fit.
function planFeatures(rng, spec, length, depth, wide) {
  const table = { ...FEATURES[spec.region] }, out = [], roomFor = f => ROOM[f] * (f === 'hairpins' ? 1 : wide); let left = length - 285 - 170;
  if ((spec.twist ?? 0.5) < 0.3) delete table.hairpins;
  if (depth === 0) delete table.causeway;
  const want = Math.max(depth < 2 ? 2 : 1, Math.round(left / (450 * wide)));
  while (out.length < want && Object.values(table).some(v => v > 0)) { const f = rng.weighted(table); delete table[f]; if (roomFor(f) <= left) { out.push(f); left -= roomFor(f); } }
  return out;
}

// Wanted curvature per metre (+ = right) for a leg of `length` metres. Fills `features`.
function wantedCurvature(rng, spec, length, h0, base, side, runUp, plan, features, depth, pace) {
  const twist = clamp(spec.twist ?? 0.5, 0, 1), n = Math.ceil(length) + 1;
  const k = new Float32Array(n);
  const { R0, v } = pace, flatR = Math.max(34, R0 / FLAT), fast = clamp(v / 24, 1, 1.7), soft = clamp(v * 0.95, 26, 38);     // flatR = the tightest bend for full gas
  const minR = Math.max(flatR, lerp(68, 36, twist)), wide = clamp(flatR / 62, 1, 2.4);
  const maxDev = lerp(0.6, 1.05, twist);
  const endFrom = length - 285 - Math.max(0, flatR - 75) * 1.1;      // the last part is calm: stop, sign and fork
  let s = 0, h = h0, hairpins = 0, cap = endFrom;
  // a bend: angle in radians (+ = right), radius; eased in and out over `ease` metres
  const bend = (angle, R, ease) => {
    if (cap - s < 0.4 * R + ease) { R = Math.min(R, Math.max(105, flatR)); ease = Math.min(ease, 24); }   // little room left: a small bend
    const sg = Math.sign(angle), fits = (cap - s - ease) / R; if (fits < 0.12) { s = Math.max(s, cap); return; }
    const a = Math.min(Math.abs(angle), fits);
    let kk = 1 / R;
    let hold = a / kk - ease;                                        // each ease turns half as much as a full metre of bend
    if (hold < 4) { hold = 4; kk = a / (hold + ease); }
    const len = hold + 2 * ease;
    for (let q = 0; q < len; q++) {
      const i = Math.round(s + q); if (i >= n) break;
      k[i] = sg * kk * smoothstep(0, ease, q) * (1 - smoothstep(len - ease, len, q));
    }
    s += len; h -= sg * a;                                            // turning right makes the heading smaller
  };
  const straight = len => { s += len; };
  const easeFor = R => clamp(R * 0.42, clamp(v * 0.6, 14, 22), 60);
  const toward = () => {                                             // which way to bend: back when far off, else either way
    const dev = h - base;                                            // + = pointing left of the base heading
    return rng.chance(clamp(0.5 + dev / maxDev * 0.62, 0.04, 0.96)) ? 1 : -1;
  };
  const room = sg => maxDev + sg * (h - base);                       // radians we may still turn that way

  if (side) {                                                        // leaving a fork: ease apart at once
    const sg = side === 'left' ? -1 : 1;
    const want = Math.max(0.42, sg * (h0 - base) + rng.range(-0.05, 0.1));
    straight(6); { const R = clamp(flatR, 95, 145); bend(sg * Math.min(want, 0.85), R + rng.range(0, 20), soft); }
    straight(rng.range(40, 60));
  } else straight(rng.range(20, 45) + (runUp || 0));

  let last = '';
  const first = s, slots = plan.map((f, i) => first + (i + rng.range(0, 0.45)) / plan.length * Math.max(0, endFrom - first)), mark = (type, s0, s1) => features.push({ type, s0, s1 });
  const to = (dev, R, ease) => bend(h - (base + dev), R, ease);      // turn until this far off the base heading (+ = left of it)
  const special = {
    esses() {                                                        // left, right, left, right: one rhythm all the way
      let sg = toward(); const m = twist < 0.4 ? 4 : rng.int(4, 5), R = Math.max(flatR, lerp(76, 50, twist) + rng.range(-6, 8)), a = lerp(0.62, 0.9, twist) * clamp(Math.sqrt(64 / R), 0.62, 1), s0 = s;
      for (let q = 0; q < m; q++) { bend(sg * (q && q < m - 1 ? a * 1.35 : a * 0.8), R, clamp(R * 0.36, 16, 34)); sg = -sg; }
      mark('esses', s0, s);
    },
    view() {                                                         // a long sweeper; makeHeights lifts it over a crest
      const sg = toward(), R = Math.max(flatR * 1.2, rng.range(165, 215)); to(sg * 0.5, Math.max(105, flatR), 26); const s0 = s; to(-sg * rng.range(0.5, 0.65), R, 50); mark('view', s0, s); straight(12);
    },
    avenue() { const len = rng.range(115, 140); bend(toward() * rng.range(0.3, 0.5), Math.max(90, flatR), 24); mark('avenue', s, s + len); straight(len); bend(toward() * rng.range(0.55, 0.9), Math.max(flatR, rng.range(70, 100)), 26); },
    causeway() { const len = rng.range(108, 122); bend(toward() * rng.range(0.3, 0.5), Math.max(90, flatR), 24); mark('causeway', s, s + len); straight(len); bend(toward() * rng.range(0.4, 0.8), Math.max(flatR, rng.range(75, 110)), 26); },
    hairpins() {                                                     // two in a row, up the hillside
      const T = Math.abs(h - base) > 0.25 ? -Math.sign(h - base) : rng.sign(), s0 = s, out = Math.max(flatR, rng.range(45, 62));
      const R = () => (depth < 3 ? flatR * rng.range(1, 1.1) : depth < 6 ? R0 / rng.range(1.2, 1.36) : Math.max(15, Math.min(24, R0 / 1.7)) + rng.range(0, 4)), e = r => clamp(r * 0.5, 13, 22), r1 = R(), r2 = R();
      to(T * 1.25, out, 20); straight(rng.range(26, 40) * fast);
      to(-T * rng.range(1.12, 1.25), r1, e(r1)); straight(rng.range(48, 62) * fast);
      to(T * rng.range(1.0, 1.2), r2, e(r2)); straight(rng.range(30, 45));
      to(T * rng.range(0.1, 0.4), Math.max(flatR, rng.range(50, 75)), 22); hairpins += 2; mark('hairpins', s0, s);
    },
  };
  // the bends that ask something of the rider, spread over the road; the special bits may already bring two
  const need = hardBends(rng, depth, twist, length), pins = plan.includes('hairpins') ? 2 : 0;
  if (depth >= 6) need.brake = Math.max(0, need.brake - pins); else need.lift = Math.max(0, need.lift - pins);
  const hard = rng.shuffle([...Array(need.lift).fill('lift'), ...Array(need.brake).fill('brake')]), hardAt = hard.map((_, i) => first + (i + rng.range(0.15, 0.7)) / hard.length * Math.max(0, endFrom - 60 - first));
  let nh = 0;
  while (s < endFrom) {
    if (nh < hard.length && s >= hardAt[nh]) {
      const real = hard[nh++] === 'brake', R = Math.max(16, R0 / (real ? brakeDemand(rng, depth) : liftDemand(rng)));
      let sg = toward(), a = Math.min(rng.range(0.75, real ? 1.5 : 1.25), room(sg)); if (a < 0.6) { sg = -sg; a = Math.min(rng.range(0.75, 1.35), room(sg)); }
      if (endFrom - s > 60 && a > 0.4) { straight((real ? rng.range(26, 50) : rng.range(8, 30)) * fast); bend(sg * a, R, clamp(R * 0.42, 13, soft)); straight(rng.range(15, 40) * fast); last = 'corner'; continue; }
    }
    if (plan.length && s >= slots[plan.next | 0]) {
      const f = plan[plan.next | 0]; plan.next = (plan.next | 0) + 1;
      if (endFrom - s > ROOM[f] * (f === 'hairpins' ? 0.9 : wide) * 0.85) { special[f](); last = f === 'esses' ? 'esses' : f === 'avenue' || f === 'causeway' ? 'straight' : ''; continue; }
    }
    const w = {
      sweeper: 3.2 - 1.6 * twist, esses: 1.1 + 2.2 * twist, corner: 0.5 + 2.6 * twist, straight: last === 'straight' ? 0 : 1.0 - 0.5 * twist,
      hairpin: depth < 3 && twist > 0.55 && hairpins < 1 + twist * 3 && length > 900 && s > 150 ? (twist - 0.5) * 2.4 : 0,
      kink: 0.7,
    };
    if (last && last !== 'esses') w[last] *= 0.45; else if (last) w.esses *= 0.3;
    const phrase = rng.weighted(w); last = phrase;
    const left = endFrom - s;
    if (phrase === 'straight') straight(rng.range(35, lerp(120, 70, twist)) * Math.min(fast, 1.35));
    else if (phrase === 'kink') { bend(toward() * rng.range(0.12, 0.3), Math.max(flatR, 120) * rng.range(1, 1.8), 24); straight(rng.range(10, 40)); }
    else if (phrase === 'sweeper') {
      const sg = toward(), a = Math.min(rng.range(0.45, 1.15), room(sg)); if (a < 0.2) { last = ''; bend(-sg * rng.range(0.3, 0.7), Math.max(140, flatR), 40); continue; }
      const R = Math.max(flatR, 110) * rng.range(1.05, lerp(1.9, 1.5, twist)); bend(sg * a, R, easeFor(R)); straight(rng.range(5, 45));
    } else if (phrase === 'esses') {
      let sg = toward(); const m = rng.int(2, 4), R = Math.max(flatR * 1.14, rng.range(minR * 1.1, minR * 1.1 + 55));
      for (let q = 0; q < m && s < endFrom; q++) {
        const a = Math.min(rng.range(0.45, 0.95) * (q && q < m - 1 ? 1.25 : 1), room(sg)); if (a > 0.15) bend(sg * a, R * rng.range(0.88, 1.2), easeFor(R));
        sg = -sg;
      }
      straight(rng.range(10, 50));
    } else if (phrase === 'corner') {
      const sg = toward(), a = Math.min(rng.range(0.7, 1.5), room(sg)); if (a < 0.3) { last = ''; continue; }
      const R = rng.range(minR, minR + 45); bend(sg * a, R, easeFor(R)); straight(rng.range(12, 60));
    } else if (phrase === 'hairpin' && left > 330) {                 // swing out, short run, all the way round, and back
      const T = Math.abs(h - base) > 0.25 ? -Math.sign(h - base) : rng.sign();   // which way the hairpin turns (+ = right)
      to(-T * -1.28, Math.max(flatR, rng.range(42, 62)), 20); straight(rng.range(35, 65));
      to(-T * rng.range(1.05, 1.28), flatR * rng.range(1, 1.12), 16); straight(rng.range(40, 75)); hairpins++;
      to(-T * rng.range(0.1, 0.45), Math.max(flatR, rng.range(48, 75)), 22); straight(rng.range(8, 35));
    } else last = '';
  }
  // Ending: point roughly along the base heading, half turned back to straight ahead, so both roads of the next fork have room.
  const want = clamp(base * 0.45 + rng.range(-0.12, 0.12), -0.3, 0.3);
  const a = h - want; cap = length - 150; s = Math.min(s, endFrom + 20);   // + = turn right
  if (Math.abs(a) > 0.45) bend(a, Math.max(flatR, 55, Math.min(200, 95 / Math.abs(a))), Math.abs(a) > 0.8 ? 26 : 34);
  else { const w = rng.sign() * rng.range(0.16, 0.26), R = Math.max(120, flatR); bend(a / 2 + w, R, 26); bend(a / 2 - w, R, 26); }   // a last little S
  for (let i = Math.max(0, Math.ceil(length - 30)); i < n; i++) k[i] = 0;
  return k;
}

function boxBlur(a, r, passes) {
  const n = a.length; let src = a;
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(n); let sum = 0;
    for (let i = -r; i <= r; i++) sum += i < 0 ? 0 : i >= n ? 0 : src[i];
    for (let i = 0; i < n; i++) { dst[i] = sum / (2 * r + 1); sum += (i + r + 1 < n ? src[i + r + 1] : 0) - (i - r >= 0 ? src[i - r] : 0); }
    src = dst;
  }
  return src;
}

function walk(leg, k1, x0, z0, h0, length) {
  const n = Math.round(length / STEP) + 1, step = length / (n - 1);
  const x = new Float64Array(n), z = new Float64Array(n), h = new Float32Array(n), k = new Float32Array(n);
  const sub = 4, ds = step / sub;
  let px = x0, pz = z0, hh = h0;
  const kAt = s => { const i = Math.min(k1.length - 2, Math.floor(s)), t = s - i; return k1[i] + (k1[i + 1] - k1[i]) * t; };
  for (let i = 0; i < n; i++) {
    x[i] = px; z[i] = pz; h[i] = hh; k[i] = kAt(i * step);
    for (let q = 0; q < sub; q++) {
      const s = i * step + (q + 0.5) * ds;
      const dh = -kAt(s) * ds;
      px += Math.sin(hh + dh / 2) * ds; pz += Math.cos(hh + dh / 2) * ds; hh += dh;
    }
  }
  k[0] = 0; k[n - 1] = 0;
  leg.x = x; leg.z = z; leg.h = h; leg.k = k; leg.n = n; leg.step = step; leg.length = length;
}

// How badly this line sits: 0 = fine. Others: legs that exist. sibling: the other road of the same fork.
function lineTrouble(leg, others, sibling, lakes) {
  let bad = 0;
  const every = 4, gap = every * leg.step;
  for (const o of others) {
    const kin = o === leg.prev, sib = o === sibling;
    for (let i = 0; i < leg.n; i += every) {
      const s = i * leg.step, x = leg.x[i], z = leg.z[i];
      if (kin && s < 130) continue;
      const need = sib ? (s < 150 ? 0 : 66) : 95;
      if (!need) continue;
      const x0 = o.x[0], z0 = o.z[0], x1 = o.x[o.n - 1], z1 = o.z[o.n - 1];
      for (let j = 0; j < o.n;) {
        const dx = o.x[j] - x, dz = o.z[j] - z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < need && !(kin && j * o.step > o.length - 130 && s < 260)) { bad += (need - d) / need; j += every; }
        else j += Math.max(every, Math.floor((d - need) / o.step));
      }
    }
  }
  // the leg with itself: only parts more than 150 m apart along the road, 36 m apart on the ground
  for (let i = 0; i < leg.n; i += every) for (let j = i + Math.round(150 / leg.step); j < leg.n;) {
    const dx = leg.x[j] - leg.x[i], dz = leg.z[j] - leg.z[i], d = Math.sqrt(dx * dx + dz * dz);
    if (d < 40) { bad += 1; j += every; } else j += Math.max(every, Math.floor((d - 40) / leg.step));
  }
  for (const w of lakes) for (let i = 0; i < leg.n; i += every) {
    const d = Math.hypot(leg.x[i] - w.x, leg.z[i] - w.z); if (d < w.r * 1.35 + 25) bad += 1;
  }
  return bad;
}

export function makeLine(leg, seed, pose, others, sibling, lakes) {
  const spec = leg.spec, side = leg.side;
  const length = Math.max(700, spec.length || 1500) + (leg.runUp || 0);
  const twist = Math.max(spec.twist ?? 0.5, leg.depth < 2 ? 0.4 : 0);   // the first two legs are easy, not dull
  const pace = paceOf(spec, leg.depth), wide = clamp(pace.R0 / FLAT / 62, 1, 2.4);
  let best = null, bestBad = Infinity;
  for (let t = 0; t < 24; t++) {
    const rng = new Rng(mixSeed(seed, 101, t));
    // base heading: where this road is going, in the world. +z = 0. Left roads lean left, right roads lean right.
    const away = rng.range(0.38, 0.6) + (t > 8 ? 0.12 : 0);
    leg.base = side === 'left' ? away : side === 'right' ? -away : pose.heading + rng.range(-0.15, 0.15);
    const calm = t > 14 ? 0.45 : 1;                                  // hard to fit: ask for a simpler road
    const plan = planFeatures(rng, spec, length - (leg.runUp || 0), leg.depth, wide), features = []; if (t > 14) plan.length = Math.min(1, plan.length);
    const k = boxBlur(wantedCurvature(rng, { ...spec, twist: twist * calm }, length, pose.heading, leg.base, side, leg.runUp, plan, features, leg.depth, pace), 3, 2);
    walk(leg, k, pose.x, pose.z, pose.heading, length);
    const bad = lineTrouble(leg, others, sibling, lakes);
    if (bad < bestBad) { bestBad = bad; best = { x: leg.x, z: leg.z, h: leg.h, k: leg.k, base: leg.base, features }; }
    if (bad === 0) { leg.tries = t + 1; break; }
  }
  Object.assign(leg, best); leg.lineBad = bestBad; findBends(leg);

  const w1 = HALF_WIDTH[spec.road] ?? 3, w0 = leg.prev ? leg.prev.w[leg.prev.n - 1] : w1;
  leg.w = new Float32Array(leg.n);
  for (let i = 0; i < leg.n; i++) leg.w[i] = lerp(w0, w1, smoothstep(15, 85, i * leg.step));
}

// ---------------------------------------------------------------- 3. the height

export function makeHeights(leg, seed, y0) {
  const rng = new Rng(mixSeed(seed, 202)), spec = leg.spec, R = REGIONS[spec.region];
  const { n, step, length } = leg, hills = clamp(spec.hills ?? 0.5, 0, 1);
  const from = (leg.runUp || 0) + (leg.prev ? FORK_FLAT - 12 : 30), to = length - END_FLAT;
  // progress along the hills: slower in tight bends, so a hairpin is never steep
  const u = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const s = i * step, R1 = 1 / Math.max(1e-4, Math.abs(leg.k[i]));
    u[i] = u[i - 1] + step * smoothstep(from - 14, from + 40, s) * (1 - smoothstep(to - 30, to + 14, s)) * lerp(0.4, 1, smoothstep(18, 55, R1));
  }
  // smooth u's rate a little by blurring the increments
  { const du = new Float32Array(n); for (let i = 1; i < n; i++) du[i] = u[i] - u[i - 1]; const b = boxBlur(du, 3, 2); u[0] = 0; for (let i = 1; i < n; i++) u[i] = u[i - 1] + b[i]; }
  const U = u[n - 1];
  const coast = spec.region === 'coast';
  const goal = R.alt + (coast ? rng.range(-2, 3) : rng.range(-14, 14)) * (0.4 + 0.6 * hills);
  const maxRise = U * R.climb / 1.25;
  const y1 = y0 + clamp(goal - y0, -maxRise, maxRise);
  const alt = new Float32Array(n), wave = new Float32Array(n), y = new Float32Array(n);
  // trapezoid climb: grade eases in over the first fifth, out over the last fifth
  const prog = t => { t = clamp(t, 0, 1); const e = 0.2, top = 1 / (1 - e); return t < e ? top * t * t / (2 * e) : t > 1 - e ? 1 - top * (1 - t) * (1 - t) / (2 * e) : top * (t - e / 2); };
  for (let i = 0; i < n; i++) alt[i] = y0 + (y1 - y0) * prog(u[i] / U);
  // rolling hills: four waves that never line up the same way twice
  const amp = R.waves * lerp(0.35, 1.15, hills), parts = [];
  for (const [lo, hi, a] of [[520, 760, 1], [300, 420, 0.7], [170, 240, 0.34], [110, 150, 0.12]]) parts.push([TAU / rng.range(lo, hi), rng.range(0, TAU), a * rng.range(0.7, 1.2)]);
  for (let i = 0; i < n; i++) {
    let v = 0; for (const [f, p, a] of parts) v += a * Math.sin(u[i] * f + p);
    wave[i] = v * amp * smoothstep(0, 130, u[i]) * smoothstep(0, 130, U - u[i]);
  }
  // the special bits: a broad hill under a view, level ground on a causeway and (nearly) under an avenue
  for (const q of leg.features) {
    const mid = (q.s0 + q.s1) / 2, half = (q.s1 - q.s0) / 2, calm = q.type === 'causeway' ? 1 : q.type === 'avenue' ? 0.6 : q.type === 'view' ? 0.6 : 0; if (!calm) continue;
    const H = q.type === 'view' ? (coast ? 2.4 : 4.2) * rng.range(0.85, 1.15) : 0;
    let keep = 0, m = 0; for (let i = 0; i < n; i++) if (Math.abs(i * step - mid) < half) { keep += wave[i]; m++; } keep /= Math.max(1, m);
    for (let i = 0; i < n; i++) { const e = Math.abs(i * step - mid) - half, c = calm * (1 - smoothstep(0, 60, e)), g = (i * step - mid) / 52; wave[i] += (keep - wave[i]) * c + H * Math.exp(-g * g) * smoothstep(0, 60, u[i]) * smoothstep(0, 60, U - u[i]); }
  }
  // keep inside the grade limit by calming the waves
  const altGrade = Math.abs(y1 - y0) / U * 1.25;
  let g = 1e-6; for (let i = 1; i < n; i++) g = Math.max(g, Math.abs(wave[i] - wave[i - 1]) / step);
  const f = Math.min(1, Math.max(0.01, R.grade - 0.008 - altGrade) / g);
  for (let i = 0; i < n; i++) y[i] = alt[i] + wave[i] * f;
  if (coast) for (let i = 0; i < n; i++) { const lo = Math.min(5, alt[i]); if (y[i] < lo + 1) y[i] = lo + Math.exp(Math.min(0, y[i] - lo - 1)); }

  // final polish: round off, then a hard look at the grade
  let yy = boxBlurClamped(y, 1, 2);
  const lim = R.grade;
  for (let pass = 0; pass < 40; pass++) {
    let worst = 0;
    for (let i = 1; i < n; i++) worst = Math.max(worst, Math.abs(yy[i] - yy[i - 1]) / step);
    if (worst <= lim) break;
    yy = boxBlurClamped(yy, 3, 1);
  }
  // little crests that lift you off the seat at speed, on straightish bits
  leg.crests = [];
  const wanted = coast ? 0 : Math.floor(hills * 2.2 * Math.min(1.6, length / 1500) + rng.next() * 0.8);
  for (let t = 0; t < wanted * 8 && leg.crests.length < wanted; t++) {
    const s = rng.range(from + 90, to - 60), i = Math.round(s / step), at = i * step;
    if (leg.crests.some(c => Math.abs(c - at) < 260)) continue;
    let ok = i > 12 && i < n - 27 && !leg.features.some(q => at > q.s0 - 30 && at < q.s1 + 30);
    for (let j = i - 12; j <= i + 26 && ok; j++) if (Math.abs(leg.k[j]) > 1 / 110) ok = false;
    for (let j = i - 9; j <= i + 9 && ok; j++) if (Math.abs(yy[j] - yy[j - 1]) / step > lim - 0.072) ok = false;       // room for the bump on the steepest bit too
    if (!ok) continue;
    const H = rng.range(0.7, 0.92);
    for (let j = i - 9; j <= i + 9; j++) { const q = (j * step - at) / 11; yy[j] += H * Math.exp(-q * q); }
    leg.crests.push(at);
  }
  leg.crests.sort((a, b) => a - b);
  // level start, exactly
  const flat0 = Math.floor(FORK_FLAT * 0.7 / step);
  if (leg.prev) for (let i = 0; i <= flat0; i++) yy[i] = y0;
  leg.y = yy; leg.alt = alt;
}

function boxBlurClamped(a, r, passes) {
  const n = a.length; let src = a;
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(n);
    for (let i = 0; i < n; i++) { let q = 0; for (let j = -r; j <= r; j++) q += src[clamp(i + j, 0, n - 1)]; dst[i] = q / (2 * r + 1); }
    src = dst;
  }
  return src;
}

// ---------------------------------------------------------------- the stop beside the road

export function makeStop(leg, seed) {
  const spec = leg.spec, rng = new Rng(mixSeed(seed, 303));
  const s = leg.length - STOP_BEFORE_END, kind = spec.stop || 'view';
  let side = rng.sign();
  if (leg.sea) side = kind === 'view' ? leg.sea : -leg.sea;         // look out over the sea, build on the land side
  const size = STOPS[kind] || STOPS.view, hw = leg.w[Math.round(s / leg.step)];
  const a = leg.at(s, 0), y = a.y;
  const b = leg.at(s, side * (hw + 13)), p = leg.at(s - 3, side * (hw + 4.2));
  const face = a.heading + side * Math.PI / 2;                       // from the building towards the road
  leg.stop = {
    s, x: b.x, y, z: b.z, heading: face, side, kind, name: spec.stopName || '', visited: false, w: size.w, d: size.d, ground: size.ground,
    park: { x: p.x, z: p.z, heading: a.heading - side * 0.22 }, solids: [],
  };
  // forecourt: flat, 26 m along the road, 18 m deep from the road's edge
  const c = leg.at(s, side * (hw + 9));
  leg.pads.push({ x: c.x, z: c.z, sin: Math.sin(a.heading), cos: Math.cos(a.heading), hl: 13, hw: 9, y: y - 0.05, side, ground: size.ground, kind: 'stop' });
  if (size.w) {
    const r = size.d / 2, m = Math.max(1, Math.ceil(size.w / (r * 1.5)));
    for (let i = 0; i < m; i++) {
      const o = m === 1 ? 0 : (i / (m - 1) - 0.5) * (size.w - 2 * r);
      leg.stop.solids.push({ x: b.x + Math.sin(a.heading) * o, z: b.z + Math.cos(a.heading) * o, r, kind: 'stop', ref: leg.stop });
    }
  }
}

export function makeSign(leg, left, right) {
  const s = leg.length - SIGN_BEFORE_END, hw = leg.w[leg.n - 1];
  const p = leg.at(s, hw + 2.1);
  leg.sign = { s, d: hw + 2.1, x: p.x, y: p.y - 0.1, z: p.z, heading: p.heading, left, right };
}
