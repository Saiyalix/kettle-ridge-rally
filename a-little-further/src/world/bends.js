// How bends fit the bike of that moment. Owner: tracks.
// The bike gets faster with every fork, so a road is made for the speed its rider can have on it: first every bend is easy at full gas,
// later some ask you to shut the gas, and further on a few ask for the brakes.
//
// demand = the sideways pull a bend asks at that road's top speed, as a share of what the tyres hold there:
//   under 1 = full gas, no slide   1 to 1.4 = shut the gas, or slide through   above = brake first
// leg.bends = [{ s0, s1, mid, side, R, demand, safe, brake }]: the bends that do not go flat out. side = 1 right, -1 left; R = metres;
//   safe = speed (m/s) that goes round without a slide; brake = metres of full braking needed before s0 (0 = shutting the gas will do).
// Their signs stand in leg.furniture (kind 'arrow'): yellow arrow boards along the outside, and one yellow diamond before the bend, on the right.

import { clamp, lerp } from '../core/math.js';
import { paceAt } from '../game/balance.js';
import { surfaceOf, WEATHER_GRIP } from '../physics/surfaces.js';

const REACT = 1.0, FROM = 1.03;             // seconds before a rider reacts; signs from this demand up
export const FLAT = 0.8;                    // bends meant for full gas ask at most this much

// What a rider can do on a road: top speed v (m/s), grip and brake (m/s2), R0 = the tightest bend that goes flat out, sight = how far
// ahead a rider must see something to stop for it.
export function paceOf(spec, depth) {
  const S = surfaceOf(spec.road), wet = spec.road === 'tarmac' ? WEATHER_GRIP[spec.weather] || 1 : 1;
  const v = paceAt(depth) / 3.6 * S.pace, grip = S.grip * wet, brake = S.brake * (0.5 + 0.5 * wet);
  return { v, grip, brake, R0: v * v / grip, sight: v * REACT + v * v / (2 * brake) + 4 };
}

// How many bends of a road ask for less gas, and for the brakes. twist = 0 easy .. 1 winding.
export function hardBends(rng, depth, twist, length) {
  const L = clamp((length - 500) / 1500, 0.4, 2);
  const lift = depth < 2 ? 0 : depth === 2 ? (twist > 0.35 ? 1 : 0) : 1 + Math.round((0.5 + 1.9 * twist) * L + rng.range(-0.3, 0.3));
  const brake = depth < 5 ? 0 : depth === 5 ? (twist > 0.45 ? 1 : 0) : Math.round((0.3 + 2.4 * twist + 0.06 * Math.min(depth - 6, 12)) * L + rng.range(-0.3, 0.3));
  return { lift: Math.min(5, lift), brake: clamp(brake, 0, 5) };
}
// How much a hard bend asks: shut the gas, or really brake (tighter further from home).
export const liftDemand = rng => rng.range(1.12, 1.34);
export const brakeDemand = (rng, depth) => rng.range(1.65, lerp(2.2, 3.4, clamp((depth - 5) / 9, 0, 1)));

export function findBends(leg) {
  const P = leg.pace = paceOf(leg.spec, leg.depth), lim = FROM / P.R0, out = leg.bends = [], n = leg.n; let b = null;
  for (let i = 0; i <= n; i++) {
    const k = i < n ? leg.k[i] : 0, a = Math.abs(k);
    if (a > lim && b && Math.sign(k) !== b.side) { b.s1 = i * leg.step; b = null; }
    if (a > lim) { if (!b) { b = { s0: i * leg.step, s1: 0, mid: 0, side: Math.sign(k), R: 1e9, turn: 0 }; out.push(b); } b.R = Math.min(b.R, 1 / a); b.turn += a * leg.step; }
    else if (b) { b.s1 = i * leg.step; b = null; }
  }
  // a stretch only just over the limit for a few metres is nothing to warn for
  leg.bends = out.filter(q => q.turn > 0.12 || P.R0 / q.R > 1.12);
  for (const q of leg.bends) {
    q.mid = (q.s0 + q.s1) / 2; q.demand = P.R0 / q.R; q.safe = Math.sqrt(P.grip * q.R);
    q.brake = q.demand > 1.45 ? (P.v * P.v - q.safe * q.safe) / (2 * P.brake) : 0;
  }
  return leg.bends;
}

// The signs: returns pieces for leg.furniture. pitch = PI turns the shape over, which shows the diamond instead of the arrow board.
export function bendSigns(leg, rng) {
  const out = [], p = {}, back = {}, put = (s, d, h, right, o) => {
    leg.at(s, d, p); out.push({ kind: 'arrow', x: p.x, z: p.z, rot: h + (right ? Math.PI : 0), scale: 1, tint: 0.5, long: false, big: false, sign: true, ...o });
  };
  let last = -1e9;
  for (const b of leg.bends) {
    const R = b.side > 0, wAt = s => leg.w[clamp(Math.round(s / leg.step), 0, leg.n - 1)];
    const len = b.s1 - b.s0, m = clamp(Math.round(len / 12) + 1, 3, 7), off = 2.5, scale = b.brake ? 2.0 : 1.65;   // bigger where you must brake
    for (let i = 0; i < m; i++) {
      const s = b.s0 + len * (i + 0.35) / (m - 0.3); if (s > leg.length - 4) break;
      const d = -b.side * (wAt(s) + off);
      leg.at(s, d, p); leg.at(Math.max(0, s - 38), 0, back);                 // it looks at the riders who come up to the bend
      put(s, d, Math.atan2(p.x - back.x, p.z - back.z), R, { e: off, pitch: 0, scale });
    }
    // the diamond: far enough before the bend to read it, react and slow down
    const need = leg.pace.v * REACT + Math.max(b.brake, leg.pace.v * 0.6) + 12, s = Math.max(b.s0 - need, last + 6, leg.prev ? 24 : 6);
    if (b.s0 - s > 22) { leg.at(s, 0, p); b.sign = s; put(s, wAt(s) + 2.2, p.heading, R, { e: 2.2, pitch: Math.PI, scale: scale * 0.88 }); }
    last = b.s1;
  }
  return out;
}
