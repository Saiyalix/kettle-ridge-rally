// Whole trips without a browser: the robot rides real roads with real petrol, stops at the stops and talks to people. Also: riders who do
// silly things, every choice of every scene, saving, and the petrol rule over thousands of forks. All of it on both bikes: they must get equally far.
import { Checks, rideTrip, Trip, newMeta, makeForkSpecs, firstRoad, Route, Bike, Robot, Rng, mixSeed, wrapAngle, DT, KMH } from './lib/world.js';
import { ENCOUNTERS } from '../src/game/encounters.js';
import { PACKS, PARTS } from '../src/game/parts.js';
import { wrapUp } from '../src/game/trip.js';
import { petrolFor } from '../src/game/director.js';
import { thirst } from '../src/game/balance.js';
import { BIKES } from '../src/core/bikes.js';
import { hasIcon } from '../src/ui/icons.js';
import { hasArt } from '../src/ui/art.js';

const med = (a, q = 0.5) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
const words = (s, read) => [s.title, s.sub, s.text, ...s.options.flatMap(o => [o.label, o.note])].filter(t => t && !read.has(t) && read.add(t)).join(' ').split(/\s+/).length;       // only what you have not read before on this trip
// Words about the bike you are on must fit it. Walter's own bike is a Transalp, whatever you ride.
const OTHER = { transalp: /\bCRF|grey and orange|Barkbuster|Renthal|Acerbis/, crf: /Transalp|sand-colou?red|sand colour|V-twin|green stripes|two cylinders|carburettor/i };
const look = (s, bad, bike = null) => {
  for (const t of [s.title, s.sub, s.text, ...s.options.flatMap(o => [o.label, o.note]), ...s.toasts.map(t => t.text)]) if (/[{}|]/.test(t) || (bike && !/^walter/.test(s.id) && !/Walter/.test(t) && OTHER[bike].test(t))) bad.push(`${s.id} on the ${bike}: ${t}`); else if (typeof t !== 'string' || /undefined|NaN|null|\[object|Infinity/.test(t)) bad.push(`odd text in ${s.id}: ${t}`);
  if (!s.text || !s.title) bad.push(`empty ${s.id}`); for (const o of [...s.options, ...s.toasts]) if (o.icon && !hasIcon(o.icon)) bad.push(`no picture for ${o.icon}`);
  if (s.kind === 'meet' && !hasArt(s.art)) bad.push(`no portrait for ${s.id}`); if (!s.options.some(o => !o.disabled && !o.cost)) bad.push(`no free way out of ${s.id}`);
};

// Last words (scene.last) are shown on a card while you already ride (hud.say), so they count as riding, not as reading; the game never presses their button.
// How an ordinary player chooses. Returns the number of choices made; adds seconds of reading to o.talk.
function talk(o, scene, rng, bad) {
  const { trip } = o, read = (o.read ||= new Set()); let n = 0, shopped = false; o.scenes = (o.scenes || 0) + 1;
  while (scene) {
    if (scene.last && !trip.over) { look(scene, bad, trip.bike); break; }
    if (++n > 40) { bad.push(`${scene.id} never ends`); break; } look(scene, bad, trip.bike); o.talk += 1 + words(scene, read) / 4.5;
    const os = scene.options.filter(q => !q.disabled), by = id => os.find(q => q.id === id), fuel = trip.fuel / trip.tank * 100; let p = null;
    if (scene.kind === 'trouble') p = by('can') || by('kit') || by('push') || by('wait') || by('call') || by('go') || by('home');
    else if (scene.kind === 'stop') { p = by('parcel') || (fuel < 85 && (by('fill') || by('some'))) || (trip.health < 60 && (by('fix') || by('part') || by('self'))) || by('sell') || (rng.chance(0.6) && by('event')) || (rng.chance(0.3) && by('job')) || (!shopped && trip.coins > 60 && by('shelf')); if (p?.id === 'shelf') shopped = true; p ||= by('go'); }
    else if (scene.kind === 'shop') { const b = os.filter(q => q.cost && q.cost < trip.coins - 25); p = b.length ? rng.pick(b) : by('back'); } else p = rng.pick(os);
    p ||= os[os.length - 1]; if (!p) { bad.push(`stuck in ${scene.id}`); break; } scene = scene.choose(p.id);
  }
}
function player(rng, bad, careful) {
  return {
    trouble(o) { o.dry = (o.dry || 0) + (o.trip.fuel <= 0 ? 1 : 0); talk(o, o.trip.troubleScene(), rng, bad); },
    leg(o) { o.robot.reset(); },
    step(o) {
      o.talk ||= 0; const { trip, route, loc } = o, leg = loc.leg; if (!leg || o.t - (o.looked || 0) < 0.1) return; o.looked = o.t;
      if (leg.next && !leg.__picked) { leg.__picked = true; const f = trip.fuel / trip.tank * 100, score = s => (s.stop === 'fuel' ? (f < 75 ? 9 : f < 88 ? 1 : 0) : 0) + (s.stop === 'garage' && trip.health < 55 ? 4 : 0) + s.treats.can * (f < 60 ? 2 : 0) + rng.next(); if (careful) o.robot.side = score(leg.next[0].spec) > score(leg.next[1].spec) ? 'left' : 'right'; }
      for (const t of leg.things) if (t.kind === 'meet' && !t.gone && !t.data.asked && Math.abs(t.s - loc.s) < 8) { t.data.asked = true; if (rng.chance(careful ? 0.8 : 0.5)) talk(o, trip.meetScene(t), rng, bad); }
      if (!leg.stop.visited && loc.s > leg.stop.s && leg.spec.key === trip.spec.key) { leg.stop.visited = true; if (rng.chance(careful ? 1 : 0.6) || trip.fuel < 50) talk(o, trip.stopScene(leg), rng, bad); }
    },
  };
}

export default async function ({ expected: E, part = 0, parts = 1 }) {
  const c = new Checks(), X = E.trips, data = { trips: [] };
  // 1. whole trips
  const bad = []; let stuck = [];
  for (let i = part; i < X.trips; i += parts) for (const { id: kind } of BIKES) {        // the same roads and the same rider, once on each bike
    const seed = 100 + i, careful = i % 4 !== 3, rng = new Rng(seed), t0 = Date.now(), o = rideTrip(seed, { kind, seconds: X.longestTrip, hooks: player(rng, bad, careful) });
    if (o.lost) bad.push(`seed ${seed}: bike lost`); if (o.longest > X.stuck) stuck.push(`${o.longest.toFixed(0)} s at ${o.where}`); const s = o.trip.over ? o.trip.summary() : (o.trip.goHome(), o.trip.summary()); if (/undefined|NaN/.test(JSON.stringify(s))) bad.push(`seed ${seed}: odd postcard`);
    data.trips.push({ seed, bike: kind, careful, km: o.trip.km, minutes: (o.t + o.talk) / 60, share: o.t / (o.t + o.talk), over: s.over, falls: o.trip.stats.falls, dry: o.dry || 0, scenes: o.scenes || 0, kmh: o.metres / o.t * KMH, odd: Math.abs(o.trip.dist - o.metres) / o.metres, parts: o.trip.parts.length, days: o.trip.day, ms: Date.now() - t0 });
  }
  c.none('Whole trips from start to postcard, nothing odd in any scene', bad, `${data.trips.length} trips`); c.none('Never stuck on the way', stuck, `never more than ${X.stuck} s in one spot`);
  // the numbers over all trips are judged in finish(), when the parts are together
  if (part === 0) { silly(c, X); everyScene(c); wayOut(c); petrol(c, X); saving(c, X); tips(c); }
  return { checks: c.list, data };
}

export function finish(list, E) {
  const c = new Checks(), X = E.trips, T = list.flatMap(d => d.trips), good = T.filter(t => t.careful), km = good.map(t => t.km), all = T.map(t => t.km);
  c.add('How far an ordinary rider gets', med(km) >= X.medianKm[0] && med(km) <= X.medianKm[1], `middle ${med(km).toFixed(1)} km, from ${Math.min(...all).toFixed(1)} to ${Math.max(...all).toFixed(1)} km`);
  c.add('How long a trip is', med(good.map(t => t.minutes)) >= X.minutes[0] && med(good.map(t => t.minutes)) <= X.minutes[1], `middle ${med(good.map(t => t.minutes)).toFixed(0)} minutes`);
  const mean = b => { const a = good.filter(t => t.bike === b).map(t => t.km); return a.reduce((s, k) => s + k, 0) / a.length; }, by = BIKES.map(b => mean(b.id)); c.add('Both bikes get equally far', Math.max(...by) / Math.min(...by) - 1 <= X.bikesApart, `${BIKES.map((b, i) => `${b.name} ${by[i].toFixed(1)} km (middle ${med(good.filter(t => t.bike === b.id).map(t => t.km)).toFixed(1)})`).join(', ')} on average, the same roads and riders`);
  const share = T.reduce((s, t) => s + t.share, 0) / T.length; c.add('At least four fifths of the time is riding', share >= X.riding, `${(share * 100).toFixed(0)}% riding (every new word read at a normal pace), ${med(good.map(t => t.scenes)) } stops and meetings in a middle trip`);
  c.add('Different trips end differently, and none in the first kilometres', Math.min(...all) > X.shortest, `shortest ${Math.min(...all).toFixed(1)} km; ends: ${['fuel', 'bike', 'home'].map(w => `${w} ${T.filter(t => t.over === w).length}`).join(', ')}`);
  c.add('The kilometres on the postcard are the kilometres ridden', T.every(t => t.odd < 0.08), `at most ${(Math.max(...T.map(t => t.odd)) * 100).toFixed(1)}% apart`);
  return { checks: c.list, data: { trips: T } };
}

// 2. riders who do silly things, never using the rescue button
function silly(c, X) {
  const to = (b, h, gas = 0.8) => ({ steer: Math.max(-1, Math.min(1, wrapAngle(b.course - h) * 2.5)), gas, brake: 0, assist: 0 }), stuck = [], lost = [], seen = {};
  const run = (name, make, seconds = 150) => { for (const seed of [3, 4, 5]) { const o = rideTrip(seed, { seconds, keepGoing: true, rider: make(seed) }); if (o.longest > X.stuck) stuck.push(`${name}: ${o.longest.toFixed(0)} s, ${o.where}`); const cur = o.route.current; if (o.lost || !o.route.legs.includes(cur) || !Number.isFinite(o.trip.dist)) lost.push(`${name}, seed ${seed}`); (seen[name] ||= []).push(o); } };
  run('straight between the two roads of a fork', () => { let h = null; return o => { const l = o.route.locate(o.bike.x, o.bike.z, {}); if (h === null) { if (!(l.leg.id === 1 && l.leg.next && l.leg.length - l.s < 12)) return o.robot.read(o.bike, o.route, DT); const [a, b] = l.leg.next.map(q => q.at(120, 0, {})); h = Math.atan2((a.x + b.x) / 2 - o.bike.x, (a.z + b.z) / 2 - o.bike.z); } return to(o.bike, h); }; });
  run('back past the start', () => { let h = null; return o => { h ??= o.route.start.heading + Math.PI; return to(o.bike, h); }; });
  run('across country', seed => { let h = null; return o => { if (o.t < 8) return o.robot.read(o.bike, o.route, DT); h ??= o.bike.heading + (seed % 2 ? 1.4 : -1.4); return to(o.bike, h, 1); }; }, 200);
  run('back through a fork', seed => { let back = false; return o => { const l = o.route.locate(o.bike.x, o.bike.z, {}), L = l.leg; if (!back) { if (L.id !== 1 && l.s > (seed % 2 ? 200 : 600)) back = true; return o.robot.read(o.bike, o.route, DT); } const p = l.s > 12 ? L.at(l.s - 12, 0, {}) : L.prev ? L.prev.at(L.prev.length - 14 + l.s, 0, {}) : L.at(0, 0, {}); return to(o.bike, !L.prev && l.s < 14 ? L.at(0, 0, {}).heading + Math.PI : Math.atan2(p.x - o.bike.x, p.z - o.bike.z), 0.6); }; }, 200);
  run('flat out with random steering', seed => { const r = new Rng(seed * 77); let st = 0, brake = 0; return () => { if (r.chance(DT * 1.5)) st = r.chance(0.4) ? 0 : r.range(-1, 1); if (r.chance(DT * 0.15)) brake = r.range(0.3, 2.5); brake -= DT; return { steer: st, gas: brake > 0 ? 0 : 1, brake: brake > 0 ? 1 : 0 }; }; }, 240);
  c.none('Never stuck when riding between two roads, back past the start, back through a fork, across country or blindly, without the rescue button', stuck, `longest in one spot ${Math.max(...Object.values(seen).flat().map(o => o.longest)).toFixed(0)} s`);
  c.none('The road never loses you on such rides', lost); const cheat = Object.entries(seen).filter(([k]) => k === 'back past the start').flatMap(([, a]) => a); c.add('Riding backwards does not count as getting further', cheat.every(o => o.trip.dist < 60), `${Math.max(...cheat.map(o => o.trip.dist)).toFixed(0)} m counted`);
}

// 3. every person, every choice, rich and poor
function everyScene(c) {
  const bad = []; let n = 0;
  for (const { id: bike } of BIKES) for (const e of ENCOUNTERS) for (let k = 0; k < 4; k++) {
    if (e.when.if && [k + 1, 9].every(depth => !e.when.if({ bike, depth, has: () => false }))) continue;       // only met on the other bike
    const mk = () => { const t = new Trip({ bike, seed: k + 9, pack: PACKS[k % PACKS.length].id, meta: newMeta() }); if (k % 2) { t.coins = 0; t.fuel = 6; t.health = 5; } else { t.coins = 90; t.addPhoto(); } if (k === 2) for (const p of PARTS) t.addPart(p.id, true); t.outbox.length = 0; return t; };
    const open = t => { if (e.where !== 'stop') return t.meetScene({ data: { id: e.id } }); t.spec = { ...t.spec, stop: e.when.stops[k % e.when.stops.length] }; t.stopScene({ spec: t.spec, stop: {} }); t.stop.event = e.id; return t.stopScene({ spec: t.spec, stop: {} }).choose('event'); };
    const first = open(mk()); if (!first) { bad.push(`${e.id} does not open`); continue; }
    for (const o of first.options) { if (o.disabled) continue; const t = mk(); let s = open(t).choose(o.id), g = 0; n++; while (s && g++ < 20) { look(s, bad, bike); s = s.choose((s.options.find(q => /^part_/.test(q.id)) || s.options.find(q => q.id === 'go') || s.options[0]).id); } if (s) bad.push(`${e.id}/${o.id} never ends`); if ([t.coins, t.fuel, t.health, t.time].some(v => !(v >= 0))) bad.push(`${e.id}/${o.id}: a number below zero`); }
  }
  c.none('Every choice of every person works, rich or poor', bad, `${ENCOUNTERS.length} people and events, ${n} choices, words that fit the bike`);
  const b2 = []; for (const kind of ['fuel', 'garage', 'cafe', 'market', 'camp', 'view']) for (let k = 0; k < 24; k++) { const bike = BIKES[k % 2].id, t = new Trip({ seed: k + 50, bike, meta: newMeta() }), r = new Rng(k); if (k % 3 === 0) { t.coins = 0; } if (k % 3 === 1) { t.coins = 500; t.fuel = 20; t.health = 30; t.parcels = 2; } t.spec = { ...t.spec, stop: kind }; let s = t.stopScene({ spec: t.spec, stop: {} }), g = 0; while (s && g++ < 90) { look(s, b2, bike); const os = s.options.filter(o => !o.disabled); s = s.choose((g > 60 ? s.options.find(o => ['go', 'back'].includes(o.id)) || os[0] : r.pick(os)).id); } if (s) b2.push(`${kind} never ends`); }
  c.none('Everything you can do at every kind of stop works', b2);
}

// 3b. Esc (or B) leaves every person at once: a free choice marked leave: true, then at most last words on the card while you ride. For everybody,
// rich or poor, first trip or tenth, and also in the middle of a talk.
function wayOut(c) {
  const bad = []; let n = 0; const free = s => s.options.filter(o => o.leave && !o.disabled && !o.cost);
  const check = (s, who) => { n++; const f = free(s); if (f.length !== 1) return bad.push(`${who}: ${f.length} ways out (${s.options.map(o => o.id)})`); };
  for (const e of ENCOUNTERS) for (let k = 0; k < 4; k++) {
    const mk = () => { const m = newMeta(); m.stats.trips = k > 1 ? 9 : 0; const t = new Trip({ seed: k + 3, meta: m }); t.coins = k % 2 ? 0 : 90; if (k === 3) { t.fuel = 6; t.health = 5; } return t; };
    const open = t => { if (e.where !== 'stop') return t.meetScene({ data: { id: e.id } }); t.spec = { ...t.spec, stop: e.when.stops[k % e.when.stops.length] }; t.stopScene({ spec: t.spec, stop: {} }); t.stop.event = e.id; return t.stopScene({ spec: t.spec, stop: {} }).choose('event'); };
    const s0 = open(mk()); if (!s0) continue; check(s0, e.id);
    const out = free(s0)[0]; if (out) { const t = mk(), s = open(t), coins = t.coins, q = s.choose(out.id); if (q && !q.last && e.where !== 'stop') bad.push(`${e.id}: leaving opens another screen`); if (t.coins < coins) bad.push(`${e.id}: leaving costs money`); }
    for (const o of s0.options) if (!o.disabled) { const q = open(mk()).choose(o.id); if (q && !q.last) check(q, `${e.id}/${o.id}`); if (q && q.last && q.text.length > 180) bad.push(`${e.id}/${o.id}: last words too long to read while riding (${q.text.length} letters)`); }
  }
  c.none('Everybody can be left with one press of Esc, for free', bad, `${n} screens`);
}

// 4. rule 6: petrol is honest
function petrol(c, X) {
  let forks = 0; const bad = []; for (const b of BIKES) for (let seed = 1; seed <= X.petrolSeeds; seed++) { const rng = new Rng(seed), T = new Trip({ seed, bike: b.id, meta: newMeta() }).tank, use = q => petrolFor(q.length, q.road) * thirst(b.ride.tank); let s = firstRoad(seed), left = T - use(s);
    for (let d = 1; d <= 40; d++) { const pair = makeForkSpecs(seed, s); forks++; const ok = q => { const n = left - use(q); return q.stop === 'fuel' ? n >= 0 : n + q.treats.can * 9 >= 0 && n + q.treats.can * 18 >= 24; }; if (!pair.some(ok)) bad.push(`${b.name}, seed ${seed}, fork ${d}`); const q = rng.pick(pair); left = q.stop === 'fuel' ? T : Math.min(T, left - use(q) + q.treats.can * 18); s = q; } }
  c.none('Petrol is honest: a station or enough cans in reach on at least one road of every fork', bad, `${forks} forks, both bikes`);
}

// 5. saving and loading
function saving(c, X) {
  const bad = []; let n = 0; for (let i = 0; i < X.saves; i++) { const kind = BIKES[i % BIKES.length].id, o = rideTrip(500 + i, { kind, seconds: 60 + i * 35, keepGoing: true }), t = o.trip; if (i % 2) t.stopScene(o.route.current); const j = JSON.stringify(t.save()), u = Trip.load(j, newMeta()); n++; if (u.bike !== kind || u.tank !== t.tank) bad.push(`trip ${i}: another bike after loading`); { const d = JSON.parse(j); delete d.bike; const m = newMeta(); m.bike = 'crf'; if (Trip.load(d, m).bike !== 'transalp') bad.push('a save from before the choice is not the Transalp'); } if (JSON.stringify(u.save()) !== j) bad.push(`trip ${i}: something is lost`); if (JSON.stringify(u.makeFork({ spec: u.spec })) !== JSON.stringify(t.makeFork({ spec: t.spec }))) bad.push(`trip ${i}: other roads after loading`); }
  for (const x of [null, '', '{', '{}', { v: 9 }, { v: 1, spec: null }, '[]']) { let threw = false; try { Trip.load(x); } catch { threw = true; } if (!threw || wrapUp(x, newMeta()) !== null) bad.push(`a broken save ${JSON.stringify(x)} is not refused`); }
  c.none('Save and load give back the same trip and the same two roads', bad, `${n} trips and 7 broken saves`); void mixSeed;
  anywhere(c, X);
}
// Close the page anywhere, continue later: a fresh Trip and Route each time, the way main.js does it (begin, save).
function anywhere(c, X) {
  const bad = []; let n = 0, far = 0;
  for (let seed = 1; seed <= X.reloads; seed++) {
    const rng = new Rng(seed * 97), meta = newMeta(); let trip = new Trip({ seed: 900 + seed, meta }), route, bike, robot; const loc = {}, got = new Map();
    const boot = () => { route = new Route({ seed: trip.seed, firstSpec: trip.firstSpec(), makeFork: l => trip.makeFork(l) }); bike = new Bike(); robot = new Robot({ seed }); bike.reset(route.start, route); const leg = route.legs[0]; for (const t of leg.things) if (trip.isUsed(t)) { if (t.kind === 'meet') t.data.met = true; else t.gone = true; } if (trip.at > 0) { const q = leg.at(Math.max(6, Math.min(trip.at, leg.length - 60)), 0, {}); bike.reset({ x: q.x, z: q.z, heading: q.heading }, route); route.update(q.x, q.z); } route.locate(bike.x, bike.z, loc); };
    boot(); let t = 0, next = rng.range(4, 30), back = 0;
    while (t < 330) {
      const inp = back > 0 ? { steer: 0, gas: 0, brake: 1 } : robot.read(bike, route, DT); back -= DT; bike.step(DT, inp, route, trip.mods); t += DT; route.locate(bike.x, bike.z, loc); route.update(bike.x, bike.z); trip.fuel = Math.max(trip.fuel, 40); trip.health = Math.max(trip.health, 40);
      for (const e of route.updateThings(DT, bike)) if (e.type === 'take') { const k = `${e.thing.leg.spec.key} ${e.thing.kind}${e.thing.data?.detour ? ' on the detour' : ''}`, all = e.thing.leg.things.filter(q => q.kind === e.thing.kind && q.group === 'treat' && !!q.data?.detour === !!e.thing.data?.detour).length, g = (got.get(k) || 0) + 1; got.set(k, g); if (g > all) bad.push(`seed ${seed}: ${g} of ${all} ${k}, taken twice`); trip.take(e.thing); }
      for (const e of bike.events) trip.hit(e); bike.events.length = 0; trip.tick(DT, bike, route);
      if (t < next) continue; next = t + rng.range(4, 30); if (rng.chance(0.3)) back = 5;
      trip.at = loc.s; const was = { dist: trip.dist, coins: trip.coins, fuel: trip.fuel, health: trip.health, key: trip.spec.key, toGo: route.current.length - (loc.leg === route.current ? loc.s : trip.s) }, j = JSON.stringify(trip.save()); trip = Trip.load(j, meta); boot(); trip.tick(DT, bike, route); n++;
      for (const k of ['coins', 'fuel', 'health']) if (Math.abs(trip[k] - was[k]) > 0.05) bad.push(`seed ${seed} at ${t.toFixed(0)} s: ${k} ${was[k].toFixed(1)} became ${trip[k].toFixed(1)}`);
      if (Math.abs(trip.dist - was.dist) > 1) bad.push(`seed ${seed} at ${t.toFixed(0)} s: ${was.dist.toFixed(0)} m became ${trip.dist.toFixed(0)}`); if (trip.spec.key !== was.key) bad.push(`seed ${seed}: another road`);
      route.locate(bike.x, bike.z, loc); const off = Math.abs(loc.leg.length - loc.s - Math.max(was.toGo, 60));          // the road you continue on starts 120 m earlier, so count from its end far = Math.max(far, off); if (off > 3) bad.push(`seed ${seed} at ${t.toFixed(0)} s: ${off.toFixed(0)} m from where you were`);
    }
  }
  c.none('Close the page anywhere on the road and nothing is lost or given twice: kilometres, coins, petrol, bike, place', bad, `${n} times closed and continued, back within ${far.toFixed(1)} m of where you were`);
}
// 6. the tips of a first trip: once each, ever, also after closing the page or on the next trip
function tips(c) {
  const bad = [], seen = {}, meta = newMeta(); let first = 0;
  for (let k = 0; k < 4; k++) {
    let trip = new Trip({ seed: 40 + k, meta }), t = 0; const route = new Route({ seed: trip.seed, firstSpec: trip.firstSpec(), makeFork: l => trip.makeFork(l) }), bike = new Bike(), robot = new Robot({ seed: k }); bike.reset(route.start, route);
    while (t < 200) { bike.step(DT, robot.read(bike, route, DT), route, trip.mods); t += DT; route.update(bike.x, bike.z); for (const e of route.updateThings(DT, bike)) if (e.type === 'take') trip.take(e.thing); if (t > 100 && t < 100 + DT) { trip.take({ kind: "parcel", leg: route.current, group: "treat", data: {} }); trip.apply({ health: -20, fuel: -40 }); } bike.events.length = 0;
      for (const e of trip.tick(DT, bike, route)) if (e.type === 'tip') { seen[e.id] = (seen[e.id] || 0) + 1; if (!k) first++; if (!e.toast?.tip && !e.toast?.text) bad.push(`${e.id}: nothing to read`); } if (Math.abs(t - 150) < DT / 2) { const m = JSON.parse(JSON.stringify(meta)); trip = Trip.load(JSON.stringify(trip.save()), meta); if (JSON.stringify(m.tips) !== JSON.stringify(meta.tips)) bad.push('the tips are forgotten'); trip.at = null; } }
  }
  for (const [id, n] of Object.entries(seen)) if (n !== 1) bad.push(`${id} said ${n} times`); if (first < 3) bad.push(`only ${first} tips on the first trip`);
  c.none('The tips of a first trip come once and never again', bad, `${Object.keys(seen).join(', ')}: once each in 4 trips`);
}
