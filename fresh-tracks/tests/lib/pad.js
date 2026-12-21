// The skid pad: a huge flat area of one surface, and the measurements the handling targets are written in.
// Pure Node (no browser). Used by tests/ride.test.js and the ride-check skill.

import { BIKES, KMH } from '../../src/physics/bikes.js';
import { WORLDS } from '../../src/world/worlds.js';
import { Bike, PHYSICS_HZ } from '../../src/physics/bike.js';

export const DT = 1 / PHYSICS_HZ;
const DEG = 180 / Math.PI;

// A straight "track" 6 km long and 6 km wide, all one surface. halfWidth / wall can be narrowed for the wall test.
export function padTrack(surface, { length = 6000, ds = 2, halfWidth = 3000, wall = 4000 } = {}) {
  const n = Math.round(length / ds) + 1;
  const f = () => new Float32Array(n);
  const T = { world: 'pad', kind: 'sprint', closed: false, n, ds, length: (n - 1) * ds,
    x: f(), z: f(), y: f(), tx: f().fill(1), tz: f(), nx: f(), nz: f().fill(1), k: f(),
    halfWidth, runoff: 0, wall, surf: new Uint8Array(n), surfList: [surface], offroad: surface,
    startI: 0, finishI: n - 1, startS: 0, finishS: (n - 1) * ds, jumps: [], sectors: [], timed: true };
  for (let i = 0; i < n; i++) T.x[i] = i * ds;
  return T;
}

export function bikeOn(bikeId, surface, kmh = 0, opts) {
  const spec = BIKES[bikeId], T = padTrack(surface, opts);
  const b = new Bike(spec, T, WORLDS[spec.world]);
  b.placeAt(T.length / 2, kmh / KMH);
  return b;
}

// The surfaces a bike meets in its world: the main road surface, the patches, and off the road.
export function surfacesOf(bikeId) {
  const W = WORLDS[BIKES[bikeId].world].track;
  return { main: W.main, patches: W.patches.map(p => p.surface), offroad: W.offroad };
}

const deg = b => Math.abs(b.beta) * DEG;

// Full gas from standing: top speed (km/h) and seconds to 100 km/h.
export function speedRun(bikeId, surface, secs = 60) {
  const b = bikeOn(bikeId, surface, 0);
  b.placeAt(100, 0);
  let t = 0, to100 = null, top = 0;
  for (; t < secs; t += DT) {
    b.step(DT, { throttle: 1 });
    const v = b.v * KMH;
    if (to100 == null && v >= 100) to100 = t;
    top = Math.max(top, v);
  }
  return { top, to100 };
}

// Full brake from a speed: metres to a standstill.
export function brakeRun(bikeId, surface, kmh = 100) {
  const b = bikeOn(bikeId, surface, kmh);
  const x0 = b.x;
  for (let t = 0; t < 20 && b.v > 0.05; t += DT) b.step(DT, { brake: 1 });
  return b.x - x0;
}

// Hold the steering (and some gas) from a speed: slide angle over time.
//   max = biggest slide (deg); held = average over the last 2 s; firstPeak = biggest in the first 1.5 s;
//   turned = degrees of heading change.
export function heldSlide(bikeId, surface, kmh, { secs = 4, steer = 1, throttle = 1 } = {}) {
  const b = bikeOn(bikeId, surface, kmh);
  const h0 = b.heading;
  let max = 0, sum = 0, cnt = 0, firstPeak = 0, turned = 0, last = b.heading;
  for (let t = 0; t < secs; t += DT) {
    b.step(DT, { steer, throttle });
    const d = deg(b);
    max = Math.max(max, d);
    if (t < 1.5) firstPeak = Math.max(firstPeak, d);
    if (t >= secs - 2) { sum += d; cnt++; }
    let dh = b.heading - last; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
    turned += dh; last = b.heading;
  }
  return { max, held: sum / cnt, firstPeak, turned: Math.abs(turned) * DEG, endKmh: b.v * KMH, h0 };
}

// Hold the steering 2 s, then let go (gas stays on): seconds until the slide is under 3 deg, and the
// overshoot past straight (deg, the other way).
export function letGo(bikeId, surface, kmh, { hold = 2, throttle = 1 } = {}) {
  const b = bikeOn(bikeId, surface, kmh);
  for (let t = 0; t < hold; t += DT) b.step(DT, { steer: 1, throttle });
  const from = deg(b), sign = Math.sign(b.beta) || 1;
  let back = null, over = 0;
  for (let t = 0; t < 3; t += DT) {
    b.step(DT, { steer: 0, throttle });
    if (back == null && deg(b) < 3) back = t;
    over = Math.max(over, -b.beta * sign * DEG);
  }
  return { from, back, over };
}

// Key press to full steering, in milliseconds.
export function windOn(bikeId, surface, kmh) {
  const b = bikeOn(bikeId, surface, kmh);
  for (let t = 0; t < 1; t += DT) { b.step(DT, { steer: 1, throttle: 0.5 }); if (b.steer >= 0.999) return (t + DT) * 1000; }
  return null;
}

// Ride into a wall: 100 km/h at 30 deg into a barrier 6 m from the centre line, no input.
//   kept = share of the speed left 0.5 s after the hit; through = metres past the barrier at worst.
export function wallHit(bikeId, kmh = 100, angleDeg = 30) {
  const spec = BIKES[bikeId];
  const surface = WORLDS[spec.world].track.main;
  const b = bikeOn(bikeId, surface, kmh, { halfWidth: 5, wall: 6 });
  b.theta = angleDeg / DEG;
  let hitAt = null, kept = null, through = 0;
  for (let t = 0; t < 3; t += DT) {
    b.step(DT, {});
    through = Math.max(through, Math.abs(b.hit.d) - 6);
    if (hitAt == null && b.fx.wall > 0) hitAt = t;
    if (hitAt != null && kept == null && t >= hitAt + 0.5) kept = b.v * KMH / kmh;
  }
  return { hit: hitAt != null, kept, through };
}

// Spin test: full lock + full gas for 4 s from a speed. Never past the bike's slide limit.
export function spinTest(bikeId, surface, kmh) {
  const r = heldSlide(bikeId, surface, kmh, { secs: 4 });
  return { max: r.max, limit: BIKES[bikeId].slideMax };
}

// Turning circle: full lock with the speed held near kmh (gas on and off), radius in metres of the path
// over the last second of 4.
export function turnCircle(bikeId, surface, kmh = 40) {
  const b = bikeOn(bikeId, surface, kmh), v0 = kmh / KMH;
  let th0 = null, vSum = 0, cnt = 0, turned = 0, last = 0;
  for (let t = 0; t < 4; t += DT) {
    const thr = Math.max(0, Math.min(1, 0.5 + (v0 - b.v) * 0.8)), brk = b.v > v0 + 1 ? 0.3 : 0;
    b.step(DT, { steer: 1, throttle: thr, brake: brk });
    if (t >= 3) {
      if (th0 == null) { th0 = b.theta; last = b.theta; }
      let d = b.theta - last; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      turned += d; last = b.theta; vSum += b.v; cnt++;
    }
  }
  const omega = Math.abs(turned) / (cnt * DT);
  return (vSum / cnt) / Math.max(omega, 1e-6);
}

export { BIKES, WORLDS, KMH };
