// Test helpers without a browser: real trips on real roads, a flat test ground, and the checks' own little list.
import { Route } from '../../src/world/route.js';
import { Bike } from '../../src/physics/bike.js';
import { Robot } from '../../src/physics/robot.js';
import { Trip } from '../../src/game/trip.js';
import { newMeta } from '../../src/game/scrapbook.js';
import { firstRoad, makeForkSpecs } from '../../src/game/director.js';
import { REGIONS, REGION_IDS } from '../../src/world/regions.js';
import { Rng, mixSeed, wrapAngle } from '../../src/core/math.js';
export { Route, Bike, Robot, Trip, newMeta, firstRoad, makeForkSpecs, REGIONS, REGION_IDS, Rng, mixSeed, wrapAngle };
export const DT = 1 / 120, DEG = 180 / Math.PI, KMH = 3.6;

// checks.add('plain name', true/false, 'what was measured')
export class Checks {
  constructor() { this.list = []; }
  add(name, pass, detail = '') { this.list.push({ name, pass: !!pass, detail: String(detail) }); }
  // bad: a list of problems; the first few go in the report
  none(name, bad, ok = '') { this.add(name, !bad.length, bad.length ? `${bad.length}: ${[...new Set(bad)].slice(0, 4).join('; ')}` : ok); }
}

// The hardest roads the game could ask for, all regions and surfaces.
const ALL = ['rocks', 'branches', 'potholes', 'mud', 'puddles', 'ice', 'sheep', 'cows', 'works', 'ford', 'tractor'];
export function wildSpec(rng, depth, region = rng.pick(REGION_IDS)) {
  return { region, road: rng.weighted(REGIONS[region].roads), length: Math.round(rng.range(1100, 2800)), twist: rng.range(0.1, 1), hills: rng.range(0.1, 1), weather: 'clear',
    trouble: rng.shuffle(ALL.slice()).slice(0, rng.int(1, 3)), amount: rng.range(0.3, 1), treats: { coin: rng.int(5, 15), can: rng.int(0, 3), tools: rng.int(0, 1), parcel: rng.int(0, 1), photo: rng.int(0, 1), ramp: rng.int(0, 1) },
    meets: rng.chance(0.6) ? ['dog'] : [], stop: rng.pick(['fuel', 'garage', 'cafe', 'market', 'camp', 'view']), stopName: 'X', depth };
}
// real = the roads players get (game/director.js); else wild ones
export function newRoute(seed, real = true) {
  if (real) return new Route({ seed, firstSpec: firstRoad(seed), makeFork: leg => makeForkSpecs(seed, leg.spec) });
  return new Route({ seed, firstSpec: wildSpec(new Rng(seed * 7 + 1), 0), makeFork: leg => { const r = new Rng(mixSeed(seed, 1, leg.seed)); return [wildSpec(r, leg.depth + 1), wildSpec(r, leg.depth + 1)]; } });
}

const ROLL = { steer: 0, gas: 0, brake: 0.3 };
// One whole trip the way main.js runs it, with a rider: ride(trip, bike, route, t) -> input, or the robot. hooks: step, event, scene, end.
export function rideTrip(seed, { kind = 'transalp', seconds = 600, rider = null, hooks = {}, keepGoing = false, side = 'random' } = {}) {
  const trip = new Trip({ seed, bike: kind, meta: newMeta() }), route = new Route({ seed: trip.seed, firstSpec: trip.firstSpec(), makeFork: l => trip.makeFork(l) });
  const bike = new Bike({ kind }), robot = new Robot({ seed, side }), loc = {}; bike.reset(route.start, route);
  const o = { trip, route, bike, robot, t: 0, metres: 0, longest: 0, where: '', legs: 0, events: {} }; let ax = bike.x, az = bike.z, at = 0, px = bike.x, pz = bike.z;
  while (o.t < seconds && !trip.over) {
    const input = trip.mods.noFuel ? ROLL : rider ? rider(o) : robot.read(bike, route, DT);        // dry tank or tired bike: let it roll out
    bike.step(DT, input, route, trip.mods); o.t += DT; route.locate(bike.x, bike.z, loc); o.loc = loc;
    for (const e of route.update(bike.x, bike.z)) { if (e.type === 'legEntered') { o.legs++; hooks.leg?.(o, e.leg); } }
    for (const e of route.updateThings(DT, bike)) if (e.type === 'take') { trip.take(e.thing); hooks.take?.(o, e.thing); }
    for (const e of bike.events) { const k = `${e.type} ${(e.solid || e.thing || {}).kind || e.surface || ''}`.trim(); o.events[k] = (o.events[k] || 0) + 1; hooks.event?.(o, e); trip.hit(e); } bike.events.length = 0;
    if (keepGoing) { trip.fuel = Math.max(trip.fuel, 60); trip.health = Math.max(trip.health, 60); }
    for (const e of trip.tick(DT, bike, route)) if (e.type === 'trouble') { hooks.trouble?.(o, e); at = o.t; }
    o.metres += Math.hypot(bike.x - px, bike.z - pz); px = bike.x; pz = bike.z;
    if (Math.hypot(bike.x - ax, bike.z - az) > 6) { ax = bike.x; az = bike.z; at = o.t; }
    if (o.t - at > o.longest) { o.longest = o.t - at; o.where = `seed ${seed}, road ${loc.leg?.id} (${loc.leg?.spec.region}) at ${loc.s | 0} m, ${loc.d.toFixed(0)} m to the side`; }
    if (hooks.step && hooks.step(o) === false) break;
    if (!Number.isFinite(bike.x + bike.y + bike.z)) { o.lost = true; break; }
  }
  return o;
}

// ---- a flat test ground that answers like a Route
export class TestGround {
  constructor(o = {}) {
    Object.assign(this, { surf: 'tarmac', solids: [], width: 6.5, length: 20000, hills: () => 0 }, o); const n = Math.floor(this.length / 2) + 1, L = this.leg = { id: 1, spec: { road: this.surf, weather: o.weather || 'clear' }, step: 2, n, length: this.length, things: [], next: null, stop: null };
    L.k = { length: n }; this.legs = [L]; this.current = L; if (o.sea) this.water = o.sea;
    L.at = (s, d, q = {}) => { q.x = -d; q.z = s; q.y = 0; q.heading = 0; return q; };
  }
  height(x, z) { return this.hills(x, z); }
  locate(x, z, o = {}) { Object.assign(o, { leg: this.leg, s: z, d: -x, dist: Math.abs(x), halfWidth: this.pad ? 1e6 : this.width / 2, heading: 0, k: 0 }); o.onRoad = o.dist < o.halfWidth; o.surface = o.onRoad ? this.surf : 'grass'; return o; }
  surface(x, z) { return this.patch?.(x, z) || this.locate(x, z, {}).surface; }
  solidsNear(x, z, out = []) { out.length = 0; for (const s of this.solids) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (7 + s.r) ** 2) out.push(s); return out; }
}
export function onGround(o = {}, kmh = 0, heading = 0, x = 0) { const g = new TestGround({ pad: true, ...o }), b = new Bike(); b.reset({ x, z: 0, heading, speed: kmh / KMH }, g); return [g, b]; }
