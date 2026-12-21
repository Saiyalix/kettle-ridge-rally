// How a bike moves. Owner: physics. Runs at a fixed 120 steps per second (see src/main.js).
//
// The model (arcade, built to be easy to pick up; see the handling rules in CLAUDE.md):
//   - The bike has a travel direction (theta) and a slide angle (beta); it points at theta + beta.
//     Because the nose is always within slideMax of the travel direction, a bike can never spin round.
//   - Steering asks the path to bend. Grip decides how much of that it gets (grip x g, sideways).
//     Ask for more than the grip and the tail swings out: a slide that grows with how much you over-ask,
//     faster on loose ground, wider with more gas. Let go and the bike straightens up by itself.
//   - In a slide the engine pulls the bike round towards where the nose points (drift bikes most), and the
//     slide costs a little speed.
//   - Walls are soft: you slide along them and lose some speed. Jumps happen when the ground drops away
//     faster than gravity can pull the bike down.
// Lean, pitch and wheel spin are worked out here too (looks only, they never change the movement), so the
// ghost and the replay can store them.

import { SURFACES } from './surfaces.js';
import { locate, makeHit, nearestGlobal } from '../track/query.js';
import { clamp, wrapAngle } from '../track/rng.js';

const G = 9.81;          // grip is measured in real g on every world
const SLOPE_G = 4.9;     // hills speed you up / slow you down as if gravity were half of real (arcade)
const RADIUS = 0.55;     // how close the bike's middle gets to a barrier
const DEG = Math.PI / 180;
const WHEEL_R = 0.33;

export const PHYSICS_HZ = 120;

export class Bike {
  constructor(spec, track, world) {
    this.spec = spec; this.track = track; this.world = world;
    this.gravity = world.gravity;
    this.hit = makeHit();
    this.fx = { wall: 0, land: 0, takeoff: 0 };      // impacts since graphics/sound last looked (they reset them)
    this.surfCache = {};
    this.placeAt(0, 0);
  }

  // What the ground under the bike does to this bike (surface table + the bike's own tyres).
  surfaceFor(id) {
    let s = this.surfCache[id];
    if (s) return s;
    const B = this.spec, base = SURFACES[id] || SURFACES.asphalt;
    const own = B.hover ? B.terrain.all : B.terrain[id];
    s = { grip: base.grip, top: base.top, drag: base.drag, loose: base.loose, ...(own || {}) };
    if (B.hover) s.loose = false;
    return (this.surfCache[id] = s);
  }

  // Put the bike on the centre line at distance s along the lap, pointing along the road.
  placeAt(s, speed = 0) {
    const T = this.track;
    const i = T.closed ? Math.round(s / T.ds) % T.n : clamp(Math.round(s / T.ds), 0, T.n - 1);
    this.x = T.x[i]; this.z = T.z[i]; this.y = T.y[i];
    this.theta = Math.atan2(T.tz[i], T.tx[i]);
    this.beta = 0; this.v = speed; this.vy = 0;
    this.air = false; this.airTime = 0;
    this.steer = 0; this.throttle = 0; this.brake = 0;
    this.lean = 0; this.pitch = 0; this.spin = 0; this.yawRate = 0;
    this.hit.i = i;
    locate(T, this.x, this.z, i, this.hit);
    this.surface = this.hit.surface;
  }

  // Back on the road after a fall-off or getting stuck: nearest road point, facing the right way, standing still.
  rescue() {
    const i = nearestGlobal(this.track, this.x, this.z);
    this.placeAt(i * this.track.ds, 0);
  }

  get heading() { return this.theta + this.beta; }
  get speed() { return Math.abs(this.v); }

  step(dt, input) {
    const B = this.spec, T = this.track, hit = this.hit;
    // steering winds on in about 0.15 s and comes back a bit quicker
    const want = clamp(input.steer || 0, -1, 1);
    const growing = Math.abs(want) > Math.abs(this.steer) && Math.sign(want) === Math.sign(this.steer || want);
    const rate = growing ? 7 : 10;
    this.steer += clamp(want - this.steer, -rate * dt, rate * dt);
    const s = this.steer;
    const thr = clamp(input.throttle || 0, 0, 1), brk = clamp(input.brake || 0, 0, 1);
    this.throttle = thr; this.brake = brk;
    const surf = this.surfaceFor(hit.surface);
    const theta0 = this.theta;
    let v = this.v;
    let aLong = 0;

    if (!this.air) {
      // ---- speed
      const top = B.top * surf.top;
      let a = 0;
      if (v >= -0.3) {
        if (thr > 0) a += B.accel * thr * Math.max(0, 1 - (Math.max(0, v) / top) ** 2) * Math.cos(this.beta);
        if (brk > 0) a -= v > 0.3 ? B.brake * brk : (thr > 0 ? 0 : 4 * brk);   // at a standstill the brake reverses
      } else {
        if (brk > 0) a -= 3 * brk;
        if (thr > 0) a += B.brake * thr;
      }
      if (thr === 0 && brk === 0) a -= Math.sign(v) * (1.0 + 0.0006 * v * v);  // engine braking and air
      if (v > top) a -= (v - top) * 1.5;                                       // slow ground: settle to its top speed
      a -= surf.drag * v;
      const along = Math.cos(theta0) * hit.tx + Math.sin(theta0) * hit.tz;     // travelling with (+) or against the lap
      a -= SLOPE_G * hit.slope * along;
      a -= B.slipDrag * Math.abs(Math.sin(this.beta)) * v;
      const vOld = v;
      v += a * dt;
      if (vOld > 0 && v < 0 && !(brk > 0 && vOld < 0.35)) v = 0;              // braking stops you; it doesn't throw you back
      if (v < -5) v = -5;
      aLong = (v - vOld) / dt;

      // ---- turning
      const sp = Math.abs(v);
      const aLat = B.grip * G * surf.grip * (1 - (v > 0.3 ? 0.35 * brk : 0));
      const kMax = Math.min(1 / B.rMin, B.demand / Math.max(sp * sp, 1));
      const ask = s * v * kMax;                       // how fast steering wants the path to turn, rad/s
      const can = aLat / Math.max(sp, 1);              // how fast the grip lets it
      const turn = clamp(ask, -can, can);
      let betaT = 0;
      if (v > 4) {
        const over = Math.max(0, Math.abs(ask) - can) / can;
        const ease = 1 - Math.exp(-over * B.ease * (surf.loose ? 1.3 : 1));
        const gas = 1 - B.gasSlide + 2 * B.gasSlide * thr;
        const fade = clamp((v - 4) / 8, 0, 1);
        betaT = clamp(Math.sign(s) * B.slideMax * DEG * ease * gas * fade, -B.slideMax * DEG, B.slideMax * DEG);
      }
      const swing = Math.abs(betaT) > Math.abs(this.beta) ? 4.5 : 5.5;
      this.beta += (betaT - this.beta) * Math.min(1, swing * dt);
      const pull = v > 2 ? B.accel * thr * B.pull * Math.sin(this.beta) / Math.max(sp, 1) : 0;
      this.theta = wrapAngle(this.theta + (turn + pull) * dt);
    } else {
      // ---- in the air: the travel direction stays, the bike can twist a little
      this.beta = clamp(this.beta + s * B.airYaw * dt, -B.slideMax * DEG, B.slideMax * DEG);
      v *= 1 - 0.02 * dt;
    }
    this.v = v;

    // ---- move
    let vx = Math.cos(this.theta) * v, vz = Math.sin(this.theta) * v;
    this.x += vx * dt; this.z += vz * dt;
    locate(T, this.x, this.z, hit.i, hit);

    // ---- barriers (both sides; on a point-to-point track also a wall across each end of the road)
    const lim = T.wall - RADIUS;
    let vel = this._wall(Math.abs(hit.d) - lim, hit.nx * Math.sign(hit.d), hit.nz * Math.sign(hit.d), vx, vz);
    if (vel) { vx = vel[0]; vz = vel[1]; }
    if (!T.closed && hit.over > 0.6) {
      const sgn = hit.s < 0 ? -1 : 1;
      vel = this._wall(hit.over - 0.6, hit.tx * sgn, hit.tz * sgn, vx, vz);
    }

    // ---- up and down
    const g = this.gravity, gy = hit.y;
    if (!this.air) {
      const yBall = this.y + this.vy * dt - 0.5 * g * dt * dt;
      if (yBall > gy + (this.vy > 0.5 ? 0.04 : 0.12)) {
        this.air = true; this.airTime = 0; this.y = yBall; this.vy -= g * dt; this.fx.takeoff = 1;
      } else { this.vy = (gy - this.y) / dt; this.y = gy; }
    } else {
      this.vy -= g * dt; this.y += this.vy * dt; this.airTime += dt;
      if (this.y <= gy) {
        const along = Math.cos(this.theta) * hit.tx + Math.sin(this.theta) * hit.tz;
        const groundVy = hit.slope * this.v * along;
        const impact = Math.max(0, groundVy - this.vy);
        this.fx.land = Math.max(this.fx.land, impact);
        this.y = gy; this.vy = groundVy; this.air = false;
        this.v *= 1 - clamp((impact - 7) * 0.012, 0, 0.12);   // only hard landings cost speed
      }
    }
    this.surface = hit.surface;

    // ---- looks (never fed back into the movement)
    this.yawRate = wrapAngle(this.theta - theta0) / dt;
    const leanT = this.air ? this.lean * 0.97 : clamp(Math.atan2(this.v * this.yawRate, G) * 0.8, -0.72, 0.72);
    this.lean += (leanT - this.lean) * Math.min(1, 9 * dt);
    const slopeAlong = hit.slope * (Math.cos(this.heading) * hit.tx + Math.sin(this.heading) * hit.tz);
    const pitchT = this.air ? Math.atan2(this.vy, Math.max(4, Math.abs(this.v))) * 0.8
                            : Math.atan(slopeAlong) - clamp(aLong * 0.006, -0.06, 0.06);
    this.pitch += (pitchT - this.pitch) * Math.min(1, (this.air ? 3 : 12) * dt);
    this.spin += this.v * dt / WHEEL_R;
  }

  // A barrier: push the bike pen metres back along (ox, oz) (which points into the barrier), take away the speed
  // going into it plus a little, scrub some of the rest. Returns the new velocity, or null if not touching.
  _wall(pen, ox, oz, vx, vz) {
    if (!(pen > 0)) return null;
    const B = this.spec, T = this.track, hit = this.hit;
    this.x -= ox * pen; this.z -= oz * pen;
    const into = vx * ox + vz * oz;
    if (into > 0) {
      vx -= ox * (into + 0.6); vz -= oz * (into + 0.6);
      const scrub = 1 - Math.min(0.45, 0.05 * into);
      vx *= scrub; vz *= scrub;
      this.fx.wall = Math.max(this.fx.wall, into);
      const nv = Math.hypot(vx, vz), psi = this.heading;
      if (nv < 1.5) { this.v = 0; this.theta = psi; this.beta = 0; }
      else if (this.v >= 0) {
        this.theta = Math.atan2(vz, vx); this.v = nv;
        this.beta = clamp(wrapAngle(psi - this.theta), -B.slideMax * DEG, B.slideMax * DEG);
      } else { this.theta = wrapAngle(Math.atan2(vz, vx) + Math.PI); this.v = -nv; this.beta = 0; }
    }
    locate(T, this.x, this.z, hit.i, hit);
    return [vx, vz];
  }

  // The few numbers the ghost, the replay and the renderer need, at this moment.
  pose() {
    return { x: this.x, y: this.y, z: this.z, h: this.heading, lean: this.lean, pitch: this.pitch, spin: this.spin, steer: this.steer };
  }
}
