// How the bike rides. Owner: physics. 120 fixed steps per second, no three.js, no randomness, no garbage per step.
//
// The model, in plain words:
//   - The bike travels in a direction (`course`) at a speed (`speed`). The tail may hang out a little: `slide` (+ = tail out to the right).
//   - Steering asks for a bend. The tyres hold a lot (`grip`). Ask for more and they dig in: the back slides out, the bike turns up to
//     40% tighter still, and that scrubs off speed. So too fast into a corner = a slide and a slower exit, not straight on into the field.
//   - Weight matters: brake or shut the gas and the front bites (tighter), gas pushes the back. In a dip the tyres hold more, over a
//     crest less. Come out of a good slide on the gas and the bike shoots forward for a moment.
//   - On loose ground the back steps out sooner, on a soft spring, so it always comes back by itself.
//   - Each wheel has its own weight, tyre and spring, and rolls over route.height + route.relief (ruts, washboard, stones). The two ends of
//     the body hang on those springs. So the wheels chatter while the body floats; dips, dives, squats, take-offs and landings come by themselves.
//   - The ground answers a little: ruts guide you when you don't steer, rough ground costs some speed and makes the tail dance.
//   - Solid things are circles. Hard and straight into one = a fall (2 s). Everything else = a knock and you slide along it.
// Signs: + = right for steer, lean, slide. Turning right makes `heading` smaller. pitch + = nose up.
//
// events[] fills up as things happen. Whoever reads them empties the list: `bike.events.length = 0`.
//   v in m/s: land = how hard you touch down (7.5+ is a hard one, `air` = seconds flown); knock, crash = speed into the thing (`solid`);
//   bump = riding speed over a pothole or branch (`thing`); splash = riding speed (`surface`; `out` = true: a smaller one on leaving a ford); up = back on the wheels after a fall;
//   brush = through or along a line of something: `what` = 'fence' (it breaks, v = speed through it), 'hedge' (v = riding speed) or
//   'wall' (you scrape along it, v = speed into it; harder than 4 m/s it is a knock instead, or a crash). `piece` = the scatter item.
// Fields beyond the contract: course (direction of travel), turn (rad/s, + right), slide (radians, + = tail out to the right),
//   forkF, forkR (0 = normal height, 1 = fully squashed, about -0.7 = hanging; times bike.ride.strokeF / strokeR = metres), accel, depth (water, m), wobble, at (last route.locate).
// For eye, ear and camera: y and pitch are the wheels on the real ground, so they chatter. y - chatter = the height without the small bumps (for
//   the camera), pitch - nod = how the body itself stands (headlamp). roughF, roughR = relief under each wheel now, m. shake 0..1 = how rough it feels,
//   stand 0..1 = how far the rider wants to stand. kind, ride = which bike (src/core/bikes.js): new Bike({ kind }), bike.setKind(id).

import { clamp, wrapAngle, smoothstep } from '../core/math.js';
import { bikeOf } from '../core/bikes.js';
import { RELIEF } from '../world/relief.js';
import { SURFACES, surfaceOf, SOLID_KINDS, HARD, WEATHER_GRIP } from './surfaces.js';

const G = 9.81, DEG = Math.PI / 180, KMH = 1 / 3.6;
export const PHYSICS_HZ = 120;

export const TUNE = {
  // engine and rolling
  topSpeed: 135 * KMH,  // on tarmac, with mods.top = 1 (the trip starts well below that and ends above it)
  pull: 7.4,            // m/s2 from a standstill with full gas
  coast: 0.7, coastV: 0.045,                     // letting go of the gas: a gentle slowing down, m/s2
  slopePull: 0.5,       // share of real gravity that hills use on the speed
  reverse: 5 * KMH, reverseWait: 0.4,
  // steering
  steerRate: 24, steerFast: 13,   // how fast the handlebars follow the key: town speed, and at 150 km/h (calmer)
  turnRate: 15,         // how fast the bend follows the handlebars
  tightest: 2.8,        // m, smallest circle at walking pace
  // back stepping out
  slideMax: 24 * DEG, slideRate: 7, slideDamp: 0.86, slideCap: 32 * DEG,
  // the tyres past their grip: how much tighter they still turn, what it costs (m/s2 per unit too much), how far the back goes
  dig: 1.4, scrub: 26, scrubMax: 10, digSlide: 17 * DEG,
  brakeBite: 0.24, liftBite: 0.08, springBite: 0.28,        // extra grip from braking, from shutting the gas, from squashed springs
  shoot: 0.55,          // extra pull for a moment after a slide
  // springs. How far they go and how firm they are is in src/core/bikes.js
  wheelMass: 0.14,      // a wheel weighs this share of the body above it: light, so it follows the ground quickly
  tyre: 95,             // rad/s, how stiffly a wheel stands on its tyre
  dampKnee: 0.7,        // m/s, above this the dampers give way: quick chatter doesn't reach the body
  deep: 60, landing: 15, stopSpring: 42,         // deeper in, and just after a landing, the damper bites harder; the last bit is a rubber stop
  dive: 0.66, squat: 0.95, press: 0.30, hug: 2,  // braking, gas, bends press the body down; hug = holds on over small crests, m/s2
  // the ground answers
  rough: 0.9, dance: 3.4 * DEG, rutPull: 0.1, rutTurn: 0.03,    // m/s2 lost on rough ground, how far the tail dances, how ruts guide
  // body
  bodyR: 0.36, reach: 0.72,
  crashSpeed: 46 * KMH, downTime: 2.0,
  // fences, hedges, walls: half their thickness (m); a fence takes a little speed and only throws you off above fenceFall
  fence: 0.06, hedge: 0.55, wall: 0.28, fenceKeep: 0.86, fenceFall: 62 * KMH,
};
const T = TUNE;
const GEAR_TOP = [44, 72, 98, 124, 152].map(k => k * KMH);

const num = (v, d) => (typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : d);
const NO_MODS = {};
const BUMPY = { pothole: 1, branch: 1 };

// One end of the bike: b = height the body end would have with its spring fully out, v its speed; w = the wheel's lowest point, u its speed;
// g = the ground under it, relief and all.
const makeEnd = () => ({ b: 0, v: 0, w: 0, u: 0, g: 0, on: true, rate: 0, sag: 0.1, stroke: 0.1, travel: 0.2, W2: 100, cIn: 8, cOut: 15 });

export class Bike {
  constructor({ kind = 'transalp' } = {}) {
    this._F = makeEnd(); this._R = makeEnd(); this.setKind(kind);
    this.events = [];
    this.at = { leg: null, s: 0, d: 0, dist: 0, halfWidth: 3, onRoad: false, heading: 0, k: 0, surface: 'tarmac' };
    this.solids = []; this.bumps = []; this.lines = [];
    this._loc = { ...this.at }; this._spot = { x: 0, z: 0, heading: 0 }; this._good = new Float64Array(8);
    this._zero(0, 0, 0);
  }

  // Another bike under you, at any moment. Only the numbers change.
  setKind(id) {
    const B = bikeOf(id), r = B.ride; this.kind = B.id; this.ride = r; this._wb = r.wheelbase; this._half = r.wheelbase / 2;
    this._end(this._F, r.travelF, r.strokeF, r); this._end(this._R, r.travelR, r.strokeR, r); return this;
  }
  _end(E, travel, stroke, r) {
    E.travel = travel; E.stroke = stroke; E.sag = travel - stroke; E.W2 = G / E.sag; const W = Math.sqrt(E.W2);
    E.cIn = 2 * r.dampIn * W; E.cOut = 2 * r.dampOut * W; E.b = E.w - E.sag;
  }

  _zero(x, z, h) {
    this.x = x; this.z = z; this.y = 0; this.heading = h; this.course = h;
    this.speed = 0; this.vx = this.vy = this.vz = 0;
    this.slide = this.slideV = 0; this.steer = this.steerV = 0; this.turn = 0;      // turn = rad/s, + right
    this.lean = this.leanV = 0; this.pitch = 0; this.grounded = true; this.airTime = 0;
    this.wheelF = this.wheelR = 0; this.forkF = this.forkR = 0; this.rpm = 0.12; this.gear = 1;
    this.gas = this.brake = 0; this.down = 0; this.surface = 'tarmac'; this.wobble = 0;
    this.accel = 0; this.depth = 0;
    this._t = 0; this._tick = 0; this._stop = 0; this._shift = 0; this._gasS = 0; this._brakeS = 0;
    this.chatter = this.nod = 0; this.roughF = this.roughR = 0; this.shake = 0; this.stand = 0;
    for (const E of [this._F, this._R]) { E.b = -E.sag; E.v = E.w = E.u = E.g = E.rate = 0; E.on = true; }
    this._gF = this._gR = 0; this._press0 = 0; this._shk = this._shkS = this._standV = 0; this._rode = 0; this._dance = this._danceV = 0; this._bank = 0; this._firm = 1; this._drip = 0; this._catch = this._soothe = 0; this._px = x; this._pz = z; this._slope = 0; this._climb = 0;
    this._swing = this._swingV = 0; this._wobT = 0; this._wobA = 0; this._wasWet = false; this._jumpHeld = false;
    this._touch = null; this._touchT = 0; this._slip = 0; this._stuck = 0; this._squeeze = 0; this._squeezing = false; this._ax = this._az = 1e9; this._grace = 0; this._knockT = 0;
    this._brushT = 0; this._brushOf = ''; this._press = 0;
    this._fallDir = 1; this._slideX = this._slideZ = 0; this._standing = false; this._level = null; this._lift = 0;
    this._lastBump = null; this._bumpT = 0; this._sx = 1e9; this._sz = 1e9;
    this._lat = this._latM = 15; this._over = 0; this._load = 1; this._charge = this._shoot = 0; this._vt = 37.5; this._brk = 11; this._topM = 1; this._loose = 0; this._spinny = 0;
  }

  // Put the bike somewhere, standing still. pose.speed is optional (m/s).
  reset(pose, route) {
    const p = pose || {};
    this._zero(num(p.x, 0), num(p.z, 0), wrapAngle(num(p.heading, 0)));
    this.speed = num(p.speed, 0);
    this.events.length = 0; this.solids.length = 0; this.bumps.length = 0; this.lines.length = 0;
    this._setGood();
    if (!route) return this;
    this._lookAround(route);
    this.surface = route.surface(this.x, this.z) || 'grass';
    this._settleGround(route);
    this._surfaceBlend(1, NO_MODS);
    return this;
  }

  _settleGround(route) {
    const F = this._F, R = this._R, sh = Math.sin(this.heading) * this._half, ch = Math.cos(this.heading) * this._half;
    this._gF = num(route.height(this.x + sh, this.z + ch), this.y); this._gR = num(route.height(this.x - sh, this.z - ch), this.y);
    this.roughF = route.relief ? num(route.relief(this.x + sh, this.z + ch), 0) : 0; this.roughR = route.relief ? num(route.relief(this.x - sh, this.z - ch), 0) : 0;
    F.g = F.w = this._gF + this.roughF; R.g = R.w = this._gR + this.roughR; F.b = F.w - F.sag; R.b = R.w - R.sag; F.v = R.v = F.u = R.u = F.rate = R.rate = 0; F.on = R.on = true;
    this.y = (F.w + R.w) / 2; this.chatter = this.y - (this._gF + this._gR) / 2; this.pitch = Math.atan2(F.w - R.w, this._wb); this.nod = 0; this._firm = 1;
    this._slope = this._climb = (this._gF - this._gR) / this._wb; this._px = this.x; this._pz = this.z;
    this.forkF = this.forkR = 0; this.grounded = true; this.airTime = 0;
  }

  _emit(type, v, extra, key) {
    if (this.events.length > 40) this.events.shift();        // nobody is listening
    const e = { type, v };
    if (key) e[key] = extra;
    this.events.push(e);
    return e;
  }

  // The road under us and what stands near: a few times a second is plenty.
  _lookAround(route) {
    const at = route.locate(this.x, this.z, this.at);
    if (at && at !== this.at) Object.assign(this.at, at);
    this._sx = this.x; this._sz = this.z;
    // how much the road leans over here, + = low on our right (leg.cant is seen along the road; riding back it is the other way round)
    const C = this.at.leg && this.at.leg.cant; this._bank = C && Math.abs(this.at.d) < this.at.halfWidth ? num(C[Math.round(this.at.s / this.at.leg.step)], 0) * Math.cos(this.course - this.at.heading) : 0;
    this.solids.length = 0;
    if (route.solidsNear) {
      const got = route.solidsNear.length >= 4 ? route.solidsNear(this.x, this.z, 7, this.solids) : route.solidsNear(this.x, this.z, this.solids);
      if (Array.isArray(got) && got !== this.solids) for (let i = 0; i < got.length; i++) this.solids.push(got[i]);
    }
    if (route.linesNear) route.linesNear(this.x, this.z, this.lines);
    const list = this.at.leg && this.at.leg.things;
    this.bumps.length = 0;
    if (list) for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (BUMPY[t.kind] && !t.gone && !t.solid && Math.abs(t.x - this.x) < 9 && Math.abs(t.z - this.z) < 9) this.bumps.push(t);
    }
  }

  _surfaceBlend(k, mods) {
    const id = this.depth > 0.15 ? 'ford' : this.surface, S = surfaceOf(id);
    let g = mods.grip ? num(mods.grip[id], 1) : 1;
    const w = mods.weather || (this.at.leg && this.at.leg.spec && this.at.leg.spec.weather);
    const wg = id === 'tarmac' && w ? WEATHER_GRIP[w] || 1 : 1;
    g = clamp(g, 0.3, 2);
    const B = this.ride, soft = S.loose > 0.3 ? 1 : 0, top = T.topSpeed * B.top * clamp(num(mods.top, 1), 0.3, 2), tame = clamp((32 - top) / 28, 0, 0.5);        // soft ground hardly holds a slow bike back
    const pace = Math.min(1.05, (1 - (1 - S.pace) * (S.wet ? 1 : B.sink) * (1 - tame)) * (0.75 + 0.25 * g)) * (this.depth > 0.4 ? 0.7 : 1);
    this._lat += (S.grip * (0.4 + 0.6 * g) * wg * (soft ? B.gripSoft : B.gripHard) - this._lat) * k;
    this._vt += (top * pace - this._vt) * k;
    this._brk += (Math.min(13, S.brake * (0.5 + 0.5 * g) * wg) - this._brk) * k;
    this._loose += (S.loose / g - this._loose) * k;
    this._spinny += (S.spin - this._spinny) * k;
  }

  step(dt, input, route, mods) {
    if (!(dt > 0)) return;
    if (dt > 1 / 30) dt = 1 / 30;
    const inp = input || NO_MODS, M = mods || NO_MODS;
    this._t += dt; this._tick++;
    const dx = this.x - this._sx, dz = this.z - this._sz;
    if (this._tick % 6 === 0 || dx * dx + dz * dz > 4) this._lookAround(route);
    if (Math.abs(this.x - this._px) + Math.abs(this.z - this._pz) > 1) this._settleGround(route);          // somebody else moved it (rolling in to a stop)
    if (this.down > 0) { this._fallen(dt, route); this._guard(route); return; }

    // ---- hands
    const wantSteer = clamp(num(inp.steer, 0), -1, 1);
    let gas = clamp(num(inp.gas, 0), 0, 1), brk = clamp(num(inp.brake, 0), 0, 1);
    if (M.noFuel) gas = 0;
    this.gas = gas; this.brake = brk;
    const flick = this.ride.flick, w = flick * (T.steerRate + (T.steerFast - T.steerRate) * clamp((Math.abs(this.speed) - 14) / 28, 0, 1));   // smooth in, smooth out, never overshoots
    this.steerV += (w * w * (wantSteer - this.steer) - 2 * w * this.steerV) * dt;
    this.steer = clamp(this.steer + this.steerV * dt, -1, 1);
    this._gasS += (gas - this._gasS) * (1 - Math.exp(-(gas > this._gasS ? 9 : 14) * dt));
    this._brakeS += (brk - this._brakeS) * (1 - Math.exp(-14 * dt));

    // ---- ground
    this.surface = route.surface(this.x, this.z) || this.surface;
    if (route.water && this._tick % 8 === 0) this._level = route.water(this.x, this.z);
    this.depth = this._level != null && this._level === this._level ? Math.max(0, this._level - (this._gF + this._gR) / 2) : 0;
    this._surfaceBlend(1 - Math.exp(-11 * dt), M);
    const wet = this.depth > 0.15 || surfaceOf(this.surface).wet;
    if (wet && !this._wasWet && this.grounded && Math.abs(this.speed) > 2) this._emit('splash', Math.abs(this.speed), this.depth > 0.15 ? 'ford' : this.surface, 'surface');
    if (this.grounded) {
      if (this.depth > 0.1) this._drip = 1;
      else if (this._drip > 0 && !wet) {                                      // out of the water again: a last splash off the wheels, and it drips for a moment
        if (this._drip === 1 && this.speed > 3) this._emit('splash', this.speed * 0.5, this.surface, 'surface').out = true;
        this._drip = Math.max(0, this._drip - dt * 1.1);
      }
      this._wasWet = wet;
    }

    // ---- speed
    const v0 = this.speed;
    const grip = this.grounded || this.airTime < 0.06;       // a wheel skipping over a ripple still pulls
    let v = v0, a = 0;
    if (grip) {
      const sp = Math.abs(v), q = sp / this._vt;
      let push = T.pull * this.ride.pull * clamp(num(M.accel, 1), 0.3, 2) * (1 + T.shoot * this._shoot) * Math.max(0, 1 - Math.pow(q, 1.8)) * this._gasS;
      if (this._shift > 0) push *= 1 - 0.35 * Math.sin(Math.PI * clamp(this._shift / 0.26, 0, 1));
      if (M.limp) {
        push *= clamp(0.62 + 0.45 * Math.sin(this._t * 9.1) * Math.sin(this._t * 3.7 + 1), 0.1, 1);
        push *= clamp((45 * KMH - sp) / 2.2, 0, 1);
      }
      let drag = (T.coast + T.coastV * sp) * (M.noFuel ? 0.45 : 1 - this._gasS) * Math.min(1, sp / 2);
      if (q > 1) drag += Math.min(wet ? 9 : 5.5, (sp - this._vt) * (wet ? 0.9 : 0.55));                    // too fast for this ground: it eases you down
      drag += Math.min(T.scrubMax, T.scrub * this._over) + T.rough * this.ride.rough * this._shkS * clamp((sp - 5) / 8, 0, 1);
      if (this._drip > 0 && this._slope > 0) drag += (0.8 + Math.min(2.2, 16 * this._slope)) * this._drip * clamp((sp - 5) / 5, 0, 1);     // climbing out of the water, dripping
      const hill = -T.slopePull * G * this._slope / Math.sqrt(1 + this._slope * this._slope);   // + = pushes forward
      const brakePower = this._brk * clamp(num(M.brake, 1), 0.3, 1.5);
      if (sp < 0.25 && gas < 0.05) {
        // standing: feet on the ground, so no rolling away (an empty bike may be rolled downhill)
        this._stop = brk > 0.5 ? this._stop + dt : 0;
        if (this._stop > T.reverseWait) a = -2.2;
        else if (M.noFuel && brk < 0.1 && hill > 0.4) a = hill - 0.3;
        else a = sp < 0.01 ? -v / dt : -v / dt * 0.2;
      } else if (v < 0) {
        if (gas > 0.05) a = push + 4;
        else if (brk > 0.5) a = (-T.reverse - v) * 3;
        else a = Math.min(5, -v / dt);
      } else {
        a = push + hill - drag - brakePower * this._brakeS;
        if (sp > 0.5) this._stop = 0;
      }
      v += a * dt;
      if (v0 > 0 && v < 0 && this._stop <= T.reverseWait) v = 0;                    // brakes stop you, they don't throw you back
      if (v0 < 0 && v > 0 && gas < 0.05) v = 0;
    } else { a = -0.0006 * v * Math.abs(v); v += a * dt; }
    this.speed = v = clamp(v, -3, 75);
    this.accel += ((v - v0) / dt - this.accel) * (1 - Math.exp(-14 * dt));

    // ---- bend
    const sp = Math.abs(v);
    let want = 0;
    if (grip) {
      // weight on the tyres: squashed springs, braking and shutting the gas all make the front bite
      const load = clamp(1 + T.springBite * (0.6 * (this.forkF - this._press0 / (this._F.W2 * this._F.stroke)) + 0.4 * (this.forkR - this._press0 / (this._R.W2 * this._R.stroke))), 0.75, 1.25);
      this._load += (load - this._load) * (1 - Math.exp(-9 * dt));
      this._latM = this._lat * this._load * (1 + T.brakeBite * this._brakeS + T.liftBite * (1 - this._gasS)) + G * Math.max(0, this._bank * this.steer);      // a road that leans into the bend holds a little better
      want = this.steer * v / (T.tightest + v * v / (this._latM * T.dig));
      if (Math.abs(wantSteer) < 0.05) want += this._assist(inp, M, v);
      want += this._gust(M, sp);
      this.turn += (want - this.turn) * (1 - Math.exp(-T.turnRate * flick * dt));
      this._over += (Math.max(0, sp * Math.abs(this.turn) / this._latM - 1) - this._over) * (1 - Math.exp(-12 * dt));
    } else { this.turn *= Math.exp(-0.8 * dt); this._over *= Math.exp(-6 * dt); }                  // in the air it carries on, a bit

    // ---- the back steps out
    let slideT = 0;
    if (grip && v > 2) {
      const ask = -this.steer * smoothstep(4, 13, v), dig = smoothstep(0.03, 0.36, this._over);
      slideT = ask * (T.slideMax * Math.min(1.1, this._loose) * (0.25 + 0.75 * this._gasS) + T.digSlide * dig * (1 - 0.35 * Math.min(1, this._loose)) + 9 * DEG * this._brakeS * smoothstep(12, 24, v));
      slideT = clamp(slideT, -T.slideCap, T.slideCap);
      this.turn -= this._gasS * 2.2 * Math.sin(this.slide) / Math.max(8, sp) * dt * T.turnRate * 0.5;   // the back wheel pushes where the nose points
    }
    const sr = T.slideRate;
    this.slideV += (sr * sr * (slideT - this.slide) - 2 * T.slideDamp * sr * this.slideV) * dt;
    this.slide = clamp(this.slide + this.slideV * dt, -0.65, 0.65);
    // a held slide winds up a little extra pull, let go when you straighten up on the gas
    const out = Math.abs(this.slide);
    if (out > 9 * DEG && grip) this._charge = Math.min(1, this._charge + dt * 1.1); else if (out < 5 * DEG) { if (this._charge > 0.3 && this._gasS > 0.5) this._shoot = Math.max(this._shoot, this._charge); this._charge = 0; }
    this._shoot = Math.max(0, this._shoot - dt * 1.1);
    this.course = wrapAngle(this.course - this.turn * dt);
    this._swingV += (-100 * this._swing - 20 * this._swingV) * dt; this._swing += this._swingV * dt;
    // rough, loose ground: the tail dances a few degrees behind you. Only the nose moves; where you go stays yours
    this._rode += sp * dt;
    const lively = grip ? T.dance * this.ride.dance * this._shkS * Math.min(1, this._loose * 1.3) * smoothstep(7, 17, sp) * (0.6 + 0.4 * this._gasS) : 0;
    this._danceV += (64 * (lively * (0.62 * Math.sin(this._rode * 0.43) + 0.55 * Math.sin(this._rode * 0.71 + 1.3)) - this._dance) - 9 * this._danceV) * dt; this._dance += this._danceV * dt;
    this.heading = wrapAngle(this.course + this.slide + this._swing + this._dance);

    // ---- move
    const flat = 1 / Math.sqrt(1 + this._slope * this._slope);
    this.vx = Math.sin(this.course) * v * flat; this.vz = Math.cos(this.course) * v * flat;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (this.depth > 0.8) this._shore(dt, route);
    this._solids(dt, gas, brk, route);
    if (this.down > 0) { this._guard(route); return; }
    this._ground(dt, route, M, inp);
    this._looks(dt, M);
    this._guard(route);
  }

  // With hands off on the road, a very light nudge along it.
  _assist(inp, M, v) {
    const as = clamp(num(inp.assist, num(M.assist, 0.5)), 0, 1), at = this.at;
    if (!as || !at.leg || v < 6 || Math.abs(at.d) > at.halfWidth + 0.5) return 0;
    let e = wrapAngle(this.course - at.heading), k = at.k;                    // e > 0: we must turn right
    let way = 1; if (Math.abs(e) > Math.PI / 2) { e = wrapAngle(e + Math.PI); k = -k; way = -1; }     // riding back the way we came is fine too
    if (Math.abs(e) > 0.5) return 0;
    const rut = RELIEF[at.surface] ? RELIEF[at.surface][3] : 0;                 // the nearest wheel track draws you in, gently, if there is one
    if (rut > 0.01 && this.surface === at.surface) { const o = (at.d < 0 ? -0.95 : 0.95) - at.d; if (Math.abs(o) < 0.8) e += way * clamp(T.rutPull * o, -T.rutTurn, T.rutTurn) * clamp(rut / 0.035, 0, 1) * clamp((0.8 - Math.abs(o)) * 5, 0, 1); }
    const fade = 1 - smoothstep(0.25, 0.5, Math.abs(e)), cap = 1.6 / Math.max(v, 8);   // at most 1.6 m/s2 sideways
    return as * fade * clamp(1.6 * e + 0.6 * k * v, -cap, cap);
  }

  // Windy weather: slow gusts from the side. mods.wind = how much of it you feel (1 = normal).
  _gust(M, sp) {
    const w = M.weather || (this.at.leg && this.at.leg.spec && this.at.leg.spec.weather);
    if (w !== 'wind') { this._lift *= 0.98; return 0; }
    const t = this._t, g = 0.55 * Math.sin(t * 0.63) + 0.3 * Math.sin(t * 1.71 + 1.3) + 0.15 * Math.sin(t * 3.1 + 0.4);
    const f = g * clamp(num(M.wind, 1), 0, 2) * clamp(sp / 20, 0, 1);
    this._lift += (f - this._lift) * 0.03;
    return 0.012 * f;
  }

  // Deep water: wade along the shore, never further out.
  _shore(dt, route) {
    const e = 1.5, hx = num(route.height(this.x + e, this.z), 0) - num(route.height(this.x - e, this.z), 0);
    const hz = num(route.height(this.x, this.z + e), 0) - num(route.height(this.x, this.z - e), 0), l = Math.hypot(hx, hz);
    if (l < 1e-4) return;
    const nx = hx / l, nz = hz / l, out = -(this.vx * nx + this.vz * nz);       // out > 0: going deeper
    if (out > 0) {
      const f = Math.min(1, (this.depth - 0.8) / 0.4);
      this.x += nx * out * dt * f; this.z += nz * out * dt * f;
      this.speed -= Math.min(Math.abs(this.speed), 9 * f * dt) * Math.sign(this.speed);
    }
    if (this.speed > 0) this.course = wrapAngle(this.course + clamp(wrapAngle(Math.atan2(nx, nz) - this.course), -1.4 * dt, 1.4 * dt));
  }

  // ---- solid things: circles against the front and the back of the bike
  _solids(dt, gas, brk, route) {
    if (this._grace > 0) this._grace -= dt;
    if (this._knockT > 0) this._knockT -= dt;
    if (this._brushT > 0) this._brushT -= dt;
    if (this.lines.length) { this._brushes(dt, gas, route); if (this.down > 0) return; }
    let touching = false, near = false; this._nearWall = false;
    const shrink = 1 - this._squeeze;
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (let i = 0; i < this.solids.length; i++) {
        const o = this.solids[i], K = SOLID_KINDS[o.kind] || HARD;
        if (o.ref && o.ref.gone) continue;
        if (K.height && !this.grounded && this.y - (this._gF + this._gR) / 2 > K.height) continue;
        const ox = o.x, oz = o.z, rr = num(o.r, 0.3) + T.bodyR, bx = this.x - ox, bz = this.z - oz;
        if (bx * bx + bz * bz > (rr + T.reach) * (rr + T.reach)) continue;
        for (let e = 1; e >= -1; e -= 1) {                                    // nose, middle, tail
          const fx = Math.sin(this.heading) * T.reach * e, fz = Math.cos(this.heading) * T.reach * e;
          let nx = this.x + fx - ox, nz = this.z + fz - oz, d2 = nx * nx + nz * nz;
          if (d2 < rr * rr) near = true;
          const R = rr * shrink;
          if (d2 >= R * R) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-3) { nx = -Math.sin(this.course); nz = -Math.cos(this.course); d = 0; } else { nx /= d; nz /= d; }
          const push = Math.min(R - d, 0.5);
          this.x += nx * push; this.z += nz * push;
          touching = hit = true;
          this._meet(o, K, nx, nz, ox, oz, gas, dt);
          if (this.down > 0) return;
        }
      }
      if (this.lines.length && this._walls(shrink, gas, dt)) { touching = hit = true; if (this.down > 0) return; }
      if (!hit) break;
    }
    if (this._nearWall) near = true;
    if (touching) { this._touchT = 0; } else { this._touchT += dt; if (this._touchT > 0.4) { this._touch = null; this._slip = 0; } }
    // Tangled up: four seconds of trying near solid things without getting 4 m anywhere, and the branches give way.
    const ex = this.x - this._ax, ez = this.z - this._az;
    if (ex * ex + ez * ez > 16 || this._touchT > 2) { this._ax = this.x; this._az = this.z; this._stuck = 0; }
    else if (Math.max(gas, brk) > 0.1) this._stuck += dt;
    if (this._stuck > 4) this._squeezing = true;
    else if (!near) this._squeezing = false;
    this._squeeze = clamp(this._squeeze + (this._squeezing ? dt : -3 * dt), 0, 1);
  }

  // ---- fences give way, hedges drag. Lines of 4 m pieces { x, z, sin, cos, half }; you only touch what stands lower than you fly.
  _brushes(dt, gas, route) {
    const sh = Math.sin(this.heading), ch = Math.cos(this.heading), up = this.grounded ? 0 : this.y - (this._gF + this._gR) / 2;
    let hedge = null, press = false;
    for (let i = 0; i < this.lines.length; i++) {
      const o = this.lines[i];
      if (o.kind === 'wall' || o.broken || up > SOLID_KINDS[o.kind].height) continue;
      const bx = this.x - o.x, bz = this.z - o.z, al = bx * o.sin + bz * o.cos, ac = bz * o.sin - bx * o.cos;
      const hal = (sh * o.sin + ch * o.cos) * T.reach, hac = (ch * o.sin - sh * o.cos) * T.reach;      // nose = + , tail = -
      if (o.kind === 'hedge') {
        for (let e = -1; e <= 1; e++) if (Math.abs(ac + hac * e) < T.hedge + 0.15 && Math.abs(al + hal * e) < o.half) { hedge = o; break; }
        continue;
      }
      let e = 9, d = 9;                                                       // the end of the bike that touches the fence most
      for (let q = -1; q <= 1; q++) { const a = Math.abs(ac + hac * q); if (Math.abs(al + hal * q) < o.half + 0.1 && a < d) { d = a; e = q; } }
      const R = T.fence + T.bodyR; if (d >= R) continue;
      const vx = Math.sin(this.course) * this.speed, vz = Math.cos(this.course) * this.speed, side = ac + hac * e >= 0 ? 1 : -1;
      const nx = -o.cos * side, nz = o.sin * side, into = -(vx * nx + vz * nz);          // n points from the fence to us
      if (into > 1.2 || this._press > 0.5) {
        route.breakPiece(o, vx, vz); this._press = 0;
        if (into > T.fenceFall && this._grace <= 0) { this._brush('fence', into, o, true); this._crash(o, into, nx, nz, vx, vz); return; }
        const keep = 1 - (1 - T.fenceKeep) * clamp(into / 5, 0.3, 1);
        this.speed *= keep; this._brush('fence', into, o, true); this._shake(clamp(into / 14, 0.15, 1) * 0.1);
      } else {                                                                // only leaning on it: along it, until you push
        this.x += nx * (R - d); this.z += nz * (R - d);
        if (gas > 0.1 && into > -0.05) { this._press += dt; press = true; }
        if (into > 0 && Math.abs(this.speed) > 0.3) { const s = Math.sign(this.speed); this.course = Math.atan2((vx + nx * into) * s, (vz + nz * into) * s); this.speed = Math.hypot(vx + nx * into, vz + nz * into) * s; }
      }
    }
    if (!press) this._press = 0;
    if (hedge) {                                                              // it holds you back, down to a walk, never to a stop
      const v = Math.abs(this.speed); if (v > 2.6) this.speed -= Math.sign(this.speed) * Math.min(v - 2.6, (7 + 0.9 * v) * dt);
      if (v > 1) { this._brush('hedge', v, hedge); this._shake(clamp(v / 20, 0.1, 1) * 0.035); }
    }
  }

  // One event per touch; `always` for every piece of fence that breaks.
  _brush(what, v, piece, always) {
    if (this._brushOf !== what || this._brushT <= 0 || always) this._emit('brush', v, what, 'what').piece = piece;
    this._brushOf = what; this._brushT = 0.4;
  }

  // ---- stone walls: solid, but you slide along them
  _walls(shrink, gas, dt) {
    let any = false; const up = this.grounded ? 0 : this.y - (this._gF + this._gR) / 2, rr = T.wall + T.bodyR, R = rr * shrink;
    for (let i = 0; i < this.lines.length; i++) {
      const o = this.lines[i]; if (o.kind !== 'wall' || up > SOLID_KINDS.wall.height) continue;
      for (let e = 1; e >= -1; e--) {
        const px = this.x + Math.sin(this.heading) * T.reach * e, pz = this.z + Math.cos(this.heading) * T.reach * e;
        const al = clamp((px - o.x) * o.sin + (pz - o.z) * o.cos, -o.half, o.half), cx = o.x + o.sin * al, cz = o.z + o.cos * al;
        let nx = px - cx, nz = pz - cz; const d2 = nx * nx + nz * nz;
        if (d2 < rr * rr) this._nearWall = true;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-3) { const s = Math.sin(this.course) * -o.cos + Math.cos(this.course) * o.sin > 0 ? -1 : 1; nx = -o.cos * s; nz = o.sin * s; } else { nx /= d; nz /= d; }
        this.x += nx * (R - d); this.z += nz * (R - d); any = true;
        const into = -(Math.sin(this.course) * nx + Math.cos(this.course) * nz) * this.speed;
        if (into > 0.15 && into < 4) { this._brush('wall', into, o); this._knockT = 0.36; }             // a scrape, not a knock
        this._meet(o, SOLID_KINDS.wall, nx, nz, cx, cz, gas, dt);
        if (this.down > 0) return true;
      }
    }
    return any;
  }

  _meet(o, K, nx, nz, ox, oz, gas, dt) {
    const m = o.ref, mv = m && m.v && m.group === 'mover' ? num(m.v, 0) : 0;
    const mx = mv ? Math.sin(m.heading) * mv : 0, mz = mv ? Math.cos(m.heading) * mv : 0;
    let vx = Math.sin(this.course) * this.speed, vz = Math.cos(this.course) * this.speed;
    const into = -((vx - mx) * nx + (vz - mz) * nz);
    // slip round it by itself: turn away from its middle
    if (gas > 0.1 && this.speed > -0.2 && this.speed < 3) {
      const side = (ox - this.x) * -Math.cos(this.course) + (oz - this.z) * Math.sin(this.course);   // + = it is to our right
      const ahead = (ox - this.x) * Math.sin(this.course) + (oz - this.z) * Math.cos(this.course);
      if (ahead > 0) {
        if (!this._slip) this._slip = Math.abs(this.steer) > 0.3 ? Math.sign(this.steer) : Math.abs(side) > 0.02 ? -Math.sign(side) : this.at.d > 0 ? -1 : 1;
        this.course = wrapAngle(this.course - this._slip * 1.9 * dt);
      }
    }
    if (into <= 0) return;
    const felt = into * K.soft, h0 = this.heading;
    if (felt > T.crashSpeed && this._grace <= 0) { this._crash(o, into, nx, nz, vx, vz); return; }
    const give = K.soft < 0.2 ? 0.25 : 1;                                     // a cone just flies off
    vx += nx * into * give; vz += nz * into * give;
    const keep = 1 - 0.3 * Math.min(1, felt / 11);
    if (into > 0.8) { vx *= keep; vz *= keep; }
    const sp = Math.hypot(vx, vz);
    if (sp < 0.4) this.speed = 0;
    else if (this.speed >= 0) { this.course = Math.atan2(vx, vz); this.speed = sp; }
    else { this.course = Math.atan2(-vx, -vz); this.speed = -sp; }
    this._swing = wrapAngle(h0 - this.course - this.slide - this._dance);                   // the nose comes round smoothly, it doesn't jump
    if (into > 1 && (this._touch !== (o.ref || o) || this._knockT <= 0) && this._knockT < 0.35) {
      this._touch = o.ref || o; this._knockT = 0.6;
      this._emit('knock', into, o, 'solid');
      this._shake(clamp(felt / 11, 0.08, 1) * 0.16);
    }
  }

  _shake(a) { if (a > this._wobA * Math.exp(-3.2 * this._wobT)) { this._wobA = a; this._wobT = 0; } }

  _crash(o, into, nx, nz, vx, vz) {
    this._emit('crash', into, o, 'solid');
    this.down = T.downTime;
    vx += nx * into * 1.15; vz += nz * into * 1.15;                           // bounces off a little and slides on
    const sp = Math.hypot(vx, vz), cap = Math.min(1, 9 / Math.max(sp, 0.1));
    this._slideX = vx * cap * 0.8; this._slideZ = vz * cap * 0.8;
    const side = nx * -Math.cos(this.heading) + nz * Math.sin(this.heading);
    this._fallDir = Math.abs(side) > 0.05 ? Math.sign(side) : this.lean >= 0 ? 1 : -1;     // falls away from it
    this.gas = this.brake = 0; this._standing = false; this.leanV = 0; this._wobA = 0;
    this._gasS = this._brakeS = 0;
  }

  // Down: slide to a halt, lie there, get up beside it facing along the road.
  _fallen(dt, route) {
    const UP = 0.75;
    this.down -= dt; this.steer *= Math.exp(-8 * dt); this.steerV = 0; this.turn = 0; this.slideV = 0;
    const sp = Math.hypot(this._slideX, this._slideZ), cut = sp > 0 ? Math.max(0, 1 - 9 * dt / sp) : 0;
    this._slideX *= cut; this._slideZ *= cut;
    this.speed = sp * cut;                       // how fast it slides; course is left alone
    if (this.down > UP) {
      this.x += this._slideX * dt; this.z += this._slideZ * dt;
      for (let i = 0; i < this.solids.length; i++) {
        const o = this.solids[i], rr = num(o.r, 0.3) + 0.6, ex = this.x - o.x, ez = this.z - o.z, d = Math.hypot(ex, ez);
        if (d >= rr || d < 1e-3) continue;
        const p = Math.min(rr - d, 6 * dt);                                    // eased out, not thrown out
        this.x += ex / d * p; this.z += ez / d * p;
        const inw = -(this._slideX * ex + this._slideZ * ez) / d;
        if (inw > 0) { this._slideX += ex / d * inw; this._slideZ += ez / d * inw; }
      }
      for (let i = 0; i < this.lines.length; i++) {
        const o = this.lines[i]; if (o.kind !== 'wall') continue;
        const al = clamp((this.x - o.x) * o.sin + (this.z - o.z) * o.cos, -o.half, o.half), ex = this.x - o.x - o.sin * al, ez = this.z - o.z - o.cos * al, d = Math.hypot(ex, ez);
        if (d >= 0.7 || d < 1e-3) continue;
        const p = Math.min(0.7 - d, 6 * dt), inw = -(this._slideX * ex + this._slideZ * ez) / d; this.x += ex / d * p; this.z += ez / d * p;
        if (inw > 0) { this._slideX += ex / d * inw; this._slideZ += ez / d * inw; }
      }
      const W = 8.5;                             // tips over, soft at the end
      this.leanV += (W * W * (this._fallDir * 1.32 - this.lean) - 1.7 * W * this.leanV) * dt;
      this.lean += this.leanV * dt;
    } else {
      if (!this._standing) {
        this._standing = true; this._findSpot(route);
        this._x0 = this.x; this._z0 = this.z; this._h0 = this.heading; this._l0 = this.lean;
      }
      const S = this._spot, k = smoothstep(UP, 0.05, this.down);
      const t = 1 - k; this.x = this._x0 * t + S.x * k; this.z = this._z0 * t + S.z * k;
      this.heading = wrapAngle(this._h0 + wrapAngle(S.heading - this._h0) * k);
      this.lean = this._l0 * (1 - smoothstep(UP, 0.1, this.down)); this.leanV = 0; this.speed = 0;
    }
    this.vx = this._slideX; this.vz = this._slideZ;
    this.wheelF += this.speed * 0.4 * dt; this.wheelR += this.speed * 0.4 * dt;
    this.rpm += (0.12 - this.rpm) * (1 - Math.exp(-4 * dt)); this.gear = 1; this.accel = 0;
    this.surface = route.surface(this.x, this.z) || this.surface;
    this._ground(dt, route, NO_MODS, NO_MODS);
    if (this.down <= 0) {
      this.down = 0; this.lean = 0; this.speed = 0; this.course = this.heading; this.slide = 0; this._swing = this._swingV = 0; this._dance = this._danceV = 0;
      this._grace = 1.5; this._stop = 0; this._stuck = 0; this._squeeze = 0; this._squeezing = false;
      this._emit('up', 0);
    }
  }

  // A clear place to stand, close by, on the road's side if there is one.
  _findSpot(route) {
    this._lookAround(route);
    const at = this.at, S = this._spot, L = this._loc;
    let best = 1e9; S.x = this.x; S.z = this.z;
    for (let ring = 0; ring <= 6; ring++) {
      const n = ring ? 10 : 1;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + ring * 0.3, x = this.x + Math.sin(a) * ring, z = this.z + Math.cos(a) * ring;
        let gap = 9;
        for (let j = 0; j < this.solids.length; j++) { const o = this.solids[j]; gap = Math.min(gap, Math.hypot(x - o.x, z - o.z) - num(o.r, 0.3)); }
        for (let j = 0; j < this.lines.length; j++) { const o = this.lines[j]; if (o.broken) continue; const al = clamp((x - o.x) * o.sin + (z - o.z) * o.cos, -o.half, o.half); gap = Math.min(gap, Math.hypot(x - o.x - o.sin * al, z - o.z - o.cos * al) - T[o.kind]); }
        const q = Object.assign(L, route.locate(x, z, L)), off = Math.max(0, Math.abs(q.d) - q.halfWidth + 0.8);
        const cost = ring * 0.6 + Math.min(off, 12) * 0.5 + Math.max(0, 1.6 - gap) * 14 + (gap < 1.15 ? 60 : 0);
        if (cost < best) { best = cost; S.x = x; S.z = z; }
      }
    }
    const q = Object.assign(L, route.locate(S.x, S.z, L)), away = Math.max(0, Math.abs(q.d) - q.halfWidth * 0.6);
    // along the road, turned in towards it the further out we are (d > 0 = right of it, so turn left = bigger heading)
    S.heading = at.leg ? wrapAngle(num(q.heading, this.heading) + Math.sign(q.d) * Math.atan(away / 14)) : this.heading;
  }

  // ---- springs, take-off and landing. _gF, _gR = the smooth land under the wheels; the relief comes on top of it.
  _ground(dt, route, M, inp) {
    const F = this._F, R = this._R, sh = Math.sin(this.heading) * this._half, ch = Math.cos(this.heading) * this._half, up = this.down <= 0, sp = Math.abs(this.speed);
    const fx = this.x + sh, fz = this.z + ch, rx = this.x - sh, rz = this.z - ch, feel = clamp(num(M.bump, 1), 0, 2);
    let gF = num(route.height(fx, fz), this._gF), gR = num(route.height(rx, rz), this._gR);
    if (this.bumps.length && this.grounded && up) this._crossed(fx, fz, feel);
    this._bumpT += dt;
    const jF = gF - this._gF, jR = gR - this._gR, lim = sp * 1.6 + 3;
    if (Math.abs(jF) > 2 && Math.abs(jR) > 2 && Math.min(Math.abs(jF), Math.abs(jR)) > sp * dt * 8) {       // no hill is that steep: far from any road the land itself was made anew. Go along with it
      F.b += jF; F.w += jF; F.g += jF; R.b += jR; R.w += jR; R.g += jR; this._gF = gF; this._gR = gR;
    }
    gF = Math.max(gF - 0.6, Math.min(gF, this._gF + lim * dt)); gR = Math.max(gR - 0.6, Math.min(gR, this._gR + lim * dt));    // up a step: quickly, not at once (but never deep inside a cliff)
    this._gF = gF; this._gR = gR;
    if (route.relief) { this.roughF = num(route.relief(fx, fz), 0); this.roughR = num(route.relief(rx, rz), 0); }
    const nF = gF + this.roughF, nR = gR + this.roughR, gvF = clamp((nF - F.g) / dt, -lim - 3, lim + 3), gvR = clamp((nR - R.g) / dt, -lim - 3, lim + 3), wasAir = !this.grounded;
    const hitF = gvF - F.v, hitR = gvR - R.v;
    // braking pushes the front down, gas the back, a fast bend both
    const B = this.ride, held = this.grounded && up, shift = held ? this.accel : 0, press = this._press0 = held ? T.press * Math.min(18, Math.abs(this.speed * this.turn)) : 0;
    let dF = shift * (shift < 0 ? T.dive * B.dive : 0.25) - press, dR = -shift * (shift < 0 ? 0.35 : T.squat * B.dive) - press;
    if (inp.jump && !this._jumpHeld && this.grounded && up) { F.v += 3.4; R.v += 3.1; }
    this._jumpHeld = !!inp.jump;
    const cF = nF - F.b - F.v * dt, cR = nR - R.b - R.v * dt; if (cF <= 0) dF = 0; if (cR <= 0) dR = 0;
    if (cF < 0 && cR < 0) {
      // in the air: the nose slowly follows the way we fly
      const tgt = clamp((F.v + R.v) / 2 / Math.max(6, sp), -0.45, 0.45) * 0.7 * this._wb, tw = 7 * (tgt - (F.b - R.b)) - 4 * (F.v - R.v);
      dF += tw / 2; dR -= tw / 2;
const soft = this.vy > 4.5 ? -5 * (this.vy - 4.5) : this.vy < -4.5 ? 2.2 * (-4.5 - this.vy) : 0; dF += soft; dR += soft;      // not too high, not too hard: jumps invite, they don't hurt
    }
    // the bike hugs the ground over small crests: it takes a real jump to leave it
    if (this.airTime < 0.3 && up) {
      const hug = T.hug * B.hug; dF -= hug * clamp(1 - cF / F.sag, 0, 1) * clamp(1 + (cF + 0.05) / 0.25, 0, 1); dR -= hug * clamp(1 - cR / R.sag, 0, 1) * clamp(1 + (cR + 0.05) / 0.25, 0, 1);
    }
    this._catch = this.grounded ? Math.max(0, this._catch - dt * 4) : clamp(this.airTime * 8 - 0.4, 0, 1);
    this._soothe = this.grounded ? Math.max(0, this._soothe - dt * 1.2) : this._catch;                      // and it comes back up gently
    const most = Math.max(5.2, this._climb * sp);                         // the ground can't throw us up faster than we were climbing
    this._spring(F, nF, gvF, dF, most, dt); this._spring(R, nR, gvR, dR, most, dt);
    const on = F.on || R.on;
    if (on) {
      if (wasAir) {
        const hit = Math.max(F.on ? hitF : 0, R.on ? hitR : 0, 0);
        if (this.airTime > 0.14 && hit > 0.8 && up) {
          this._emit('land', hit, this.airTime, 'air');
          if (hit > 7.5) { this.speed *= 1 - clamp((hit - 7.5) * 0.02, 0, 0.12); this._shake(clamp((hit - 6.5) / 6, 0.1, 1) * 0.14); }
        }
        this.airTime = 0;
      }
    } else this.airTime += dt;
    this.grounded = on;
    this.y = (F.w + R.w) / 2; this.vy = (F.v + R.v) / 2;
    this.pitch = Math.atan2(F.w - R.w, this._wb); this.nod = this.pitch - Math.atan2(F.b + F.sag - R.b - R.sag, this._wb);
    // y - chatter = the land while we ride, the bike itself while we fly
    this._firm = clamp(this._firm + (on || this.airTime < 0.05 ? dt * 7 : -dt * 7), 0, 1);
    this.chatter = (this.y - (gF + gR) / 2) * this._firm;
    if (on) this._climb += (this._slope - this._climb) * (1 - Math.exp(-7 * dt));
    if (on) this._slope += (clamp((gF - gR) / this._wb, -2.5, 2.5) - this._slope) * (1 - Math.exp(-30 * dt));
    this.forkF = clamp((F.w - F.b - F.sag) / F.stroke, -F.sag / F.stroke, 1); this.forkR = clamp((R.w - R.b - R.sag) / R.stroke, -R.sag / R.stroke, 1);
    // how rough it feels, from how fast the springs work; the rider gets up when it goes on
    const q = Math.min(4, F.rate * F.rate + R.rate * R.rate) / 2 * feel; this._shk += (q - this._shk) * (1 - Math.exp(-(q > this._shk ? 9 : 4) * dt));
    this.shake += (Math.min(1, Math.sqrt(this._shk) / 0.9) - this.shake) * (1 - Math.exp(-12 * dt)); this._shkS += (this.shake - this._shkS) * (1 - Math.exp(-2.5 * dt));
    const air = !on && this.airTime > 0.1, st = !up ? 0 : air ? 1 : Math.max(smoothstep(0.22, 0.6, this._shkS), this.depth > 0.15 ? 0.6 : 0) * smoothstep(3, 9, sp) * (1 - 0.6 * this._brakeS), ws = air ? 9 : 4;
    this._standV += (ws * ws * (st - this.stand) - 2 * ws * this._standV) * dt; this.stand = clamp(this.stand + this._standV * dt, 0, 1);
    this._px = this.x; this._pz = this.z;
  }

  // One end for one step, in two halves: the tyre pushes the wheel up, the spring stands between wheel and body. to = the ground now, gv its
  // speed up or down, push = everything else on the body, most = how fast the body may be thrown up.
  _spring(E, to, gv, push, most, dt) {
    const m = T.wheelMass, K = T.tyre * T.tyre, C = 0.7 * T.tyre, rest = G * (1 + m) / m / K, h = dt / 2, from = Math.max(E.g, to - 0.6);
    for (let i = 1; i <= 2; i++) {
      const g = from + (to - from) * i / 2, c = E.w - E.b, rate = E.u - E.v; let f = 0;
      if (c > 0) {
        const q = Math.max(0, c - E.sag) / E.stroke, a = Math.abs(rate);
        f = E.W2 * c + ((rate > 0 ? E.cIn : E.cOut * (1 + 0.5 * this._soothe)) * rate / (1 + a / (rate > 0 ? T.dampKnee : 5 * T.dampKnee)) + (rate > 0 ? (T.deep * q * q + T.landing * this._catch) * rate : 0)) * Math.min(1, c / 0.03);
        if (q > 0.8) f += T.stopSpring * T.stopSpring * (q - 0.8) * E.stroke;
        f = clamp(f, 0, 260);
      }
      const touch = g - E.w + rest, tyre = touch > 0 ? Math.max(0, K * touch + C * (gv - E.u)) : 0;
      E.v += (f + push - G) * h; E.u += (tyre - f / m - G) * h; if (E.v > most) E.v = most;
      E.b += E.v * h; E.w += E.u * h;
      if (E.w < g - 0.012) { E.w = g - 0.012; if (E.u < gv) E.u = gv; }              // a tyre gives a centimetre, not more
      if (E.w < E.b) { E.w = E.b; if (E.u < E.v) E.u = E.v; }                        // hanging, all the way out
      if (E.w - E.b > E.travel) { E.b = E.w - E.travel; if (E.v < E.u) E.v = Math.min(most, E.u); }      // all the way in
    }
    E.g = to; E.rate = E.u - E.v; E.on = E.w < to + 0.012;
  }

  // The front wheel in a pothole or on a branch. (Their shape is part of route.height, so the springs feel it anyway.)
  _crossed(x, z, feel) {
    for (let i = 0; i < this.bumps.length; i++) {
      const t = this.bumps[i], D = t.data, dx = x - t.x, dz = z - t.z, r = num(t.r, 0.6);
      const sn = Math.sin(num(t.heading, 0)), cs = Math.cos(num(t.heading, 0)), al = dx * sn + dz * cs, ac = dz * sn - dx * cs;
      const long = t.kind === 'branch' ? 0.35 : num(D && D.len, r), wide = t.kind === 'branch' ? num(D && D.len, r * 2) / 2 : num(D && D.wide, r);
      if (Math.abs(al) > long * 0.85 || Math.abs(ac) > wide * 0.85) continue;
      if (this._lastBump === t && this._bumpT < 1.5) { this._bumpT = 0; continue; }
      this._lastBump = t; this._bumpT = 0;
      const v = Math.abs(this.speed);
      if (v < 1.5) continue;
      this._emit('bump', v * feel, t, 'thing');
      if (t.kind === 'branch') this.speed *= 0.93;
      this._shake(clamp(v * feel / 35, 0, 1) * 0.05);
    }
  }

  // ---- what you see and hear; never fed back into the ride
  _looks(dt, M) {
    const v = this.speed, sp = Math.abs(v), W = 13;
    // lean settles like something with weight: a touch past, then still
    const Wl = W * this.ride.flick, la = Math.atan(sp * (v < 0 ? 0 : this.turn) / G), leanT = la * (1 - 0.17 * Math.abs(la)) + 0.05 * this._lift;       // never quite flat on the ground
    if (this.grounded) this.leanV += (Wl * Wl * (leanT - this._leanB()) - 2 * 0.78 * Wl * this.leanV) * dt;
    else this.leanV += (-10 * this._leanB() - 5 * this.leanV) * dt;
    const base = this._leanB() + this.leanV * dt;
    this._wobT += dt;
    this.wobble = this._wobA * Math.exp(-3.2 * this._wobT) * Math.sin(this._wobT * 19);
    if (this._wobT > 2.5) { this._wobA = 0; this.wobble = 0; }
    this.lean = base + this.wobble;

    // gearbox
    let r = sp / GEAR_TOP[this.gear - 1];
    if (this._shift > 0) this._shift -= dt;
    else if (this.grounded) {
      const up = 0.62 + 0.24 * this._gasS;
      if (r > up && this.gear < 5) { this.gear++; this._shift = 0.26; }
      else if (this.gear > 1 && sp / GEAR_TOP[this.gear - 2] < 0.46 + 0.16 * this._gasS) { this.gear--; this._shift = 0.26; }
      r = sp / GEAR_TOP[this.gear - 1];
    }
    const spin = this._gasS * this._spinny * Math.max(0, 1 - sp / 16) * (this.grounded ? 1 : 0);
    let rpmT = Math.max(0.12 + 0.2 * this._gasS * (this.gear === 1 ? 1 : 0), 0.06 + 0.9 * r) + 0.18 * spin + (this.grounded ? 0 : 0.25 * this._gasS);
    if (M.limp) rpmT *= 0.85 + 0.2 * Math.sin(this._t * 23) * Math.sin(this._t * 3.7 + 1);
    if (M.noFuel) rpmT = 0;
    this.rpm += (clamp(rpmT, 0, 1) - this.rpm) * (1 - Math.exp(-(this._shift > 0 ? 11 : 16) * dt));
    this.wheelF = (this.wheelF + v / this.ride.wheelF * dt) % (Math.PI * 200);
    this.wheelR = (this.wheelR + (v + 5 * spin + (this.grounded ? 0 : 3 * this._gasS)) / this.ride.wheelR * dt) % (Math.PI * 200);
  }
  _leanB() { return this.lean - this.wobble; }

  // Whatever strange number comes in from outside, the bike is never lost.
  _setGood() { const g = this._good; g[0] = this.x; g[1] = this.z; g[2] = this.course; }
  _guard(route) {
    const s = this.x + this.y + this.z + this.heading + this.speed + this.lean + this.pitch + this.steer + this.slide + this.turn + this._F.b + this._R.b + this._F.v + this._R.v + this._F.w + this._R.w + this._F.u + this._R.u + this.rpm + this._lat + this._shk + this.stand + this._dance + this.chatter + this.nod;
    if (s - s === 0) { if (this._tick % 30 === 0) this._setGood(); return; }
    const g = this._good, ev = this.events, x = g[0], z = g[1], h = g[2];
    this._zero(x, z, h); this.events = ev; this._settleGround(route);
  }
}
