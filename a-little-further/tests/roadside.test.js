// What lies beside the road, without a browser: detours, fences, hedges, stone walls, and the barriers where a road has been closed.
import { Checks, Bike, newRoute, Rng, wrapAngle, DT } from './lib/world.js';

const steerTo = (b, x, z) => Math.max(-1, Math.min(1, wrapAngle(b.course - Math.atan2(x - b.x, z - b.z)) * 2.2));
export default async function ({ expected: E, part = 0, parts = 1 }) {
  const c = new Checks(), X = E.roadside, data = {};
  if (part === 0) detours(c, X, data); if (part === parts - 1) lines(c, X, data);
  return { checks: c.list, data };
}

// Every road of some trips: is there a detour, can you ride it at an easy pace, is the prize really there, and do you get back?
function detours(c, X, data) {
  let roads = 0, found = 0, ridden = 0, slow = 0; const bad = [], looks = {}, regions = {};
  for (let seed = 1; seed <= 8; seed++) {
    const route = newRoute(seed); const b = new Bike(); let leg = route.legs[0];
    for (let k = 0; k < 9; k++) {
      // walk the road so that the next ones are made; ride the detour when there is one
      roads++; for (let s = leg.prev ? 5 : 130; s < leg.length - 5; s += 12) { const a = leg.at(s, 0, {}); route.update(a.x, a.z); if (leg.detour && Math.abs(s - leg.detour.s) < 6) { found++; regions[leg.spec.region] = (regions[leg.spec.region] || 0) + 1; looks[leg.detour.look] = (looks[leg.detour.look] || 0) + 1; ride(route, leg, b, seed); } }
      for (let i = 0; i < 400 && !(leg.next && route.legs.includes(leg.next[0])); i++) { const a = leg.at(leg.length - 20, 0, {}); route.update(a.x, a.z); } leg = leg.next[(seed + k) % 2]; for (let i = 0; i < 40; i++) { const a = leg.at(90, 0, {}); route.update(a.x, a.z); }
    }
   
  }
  function ride(route, leg, b, seed) {
    const D = leg.detour, w = `seed ${seed}, ${leg.spec.region}, ${D.look}`, a = leg.at(D.s - 25, 0, {}), got = [], o = {}; b.reset({ x: a.x, z: a.z, heading: a.heading, speed: 8 }, route);
    let i = 0, t = 0, back = false, stop = 0, seen = 0, rev = 0, lx = 0, lz = 0; const path = D.pts.slice(); const knocks = [];
    while (t < X.detourSeconds * 2) {
      const q = path[i], d = Math.hypot(q.x - b.x, q.z - b.z); if (d < (back ? 6 : 4)) { if (!back && i === path.length - 1) { back = true; stop = t; } else if (back && i === 0) break; i += back ? -1 : 1; i = Math.max(0, i); }
      const st = steerTo(b, q.x, q.z), v = Math.abs(st) > 0.7 ? 4 : 9; if (t - seen > 1.5) { if (Math.hypot(b.x - lx, b.z - lz) < 1) rev = t + 1.5; seen = t; lx = b.x; lz = b.z; }
      b.step(DT, rev > t ? { steer: -st, gas: 0, brake: 1, assist: 0 } : { steer: st, gas: b.speed < v ? 0.7 : 0, brake: b.speed > v + 2 ? 0.5 : 0, assist: 0 }, route, {}); t += DT; for (const e of route.updateThings(DT, b)) if (e.type === 'take' && e.thing.data?.detour) got.push(e.thing.kind);
      for (const e of b.events) if (!back && (e.type === 'crash' || e.type === 'knock' && e.solid)) knocks.push((e.solid || {}).kind || e.type); b.events.length = 0;
    }
    if (!back || t >= X.detourSeconds * 2) return bad.push(`${w}: ${back ? 'no way back' : 'prize not reached'}`);
    ridden++; slow = Math.max(slow, stop); if (!got.includes(D.prize)) bad.push(`${w}: rode there but no ${D.prize}`); if (got.filter(k => k === 'coin').length < 3) bad.push(`${w}: only ${got.filter(k => k === 'coin').length} coins`); if (knocks.length) bad.push(`${w}: something solid on the trail (${knocks[0]})`);
    route.locate(b.x, b.z, o); if (o.dist > o.halfWidth + 6) bad.push(`${w}: ended ${o.dist.toFixed(0)} m from the road`);
  }
  data.detours = { roads, found, looks, regions };
  c.add('About every other road has a detour', found / roads >= X.detourShare[0] && found / roads <= X.detourShare[1], `${found} of ${roads} roads: ${Object.entries(looks).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  c.none('Every detour can be ridden to its prize and back at an easy pace', bad, `${ridden} ridden, prize reached in at most ${slow.toFixed(0)} s`);
}

// Fences, hedges, walls: real ones from real roads. First a stubborn rider: gas and one direction, never letting go. Then one who thinks: backs off and turns.
function lines(c, X, data) {
  const stub = [], esc = [], walled = [], kinds = {}; let worst = 0, slowest = 0, n = 0; const rng = new Rng(5);
  const spot = (route, b, input, seconds, done) => { let ax = b.x, az = b.z, at = 0, most = 0, t = 0; while (t < seconds) { b.step(DT, input(t, b), route, {}); t += DT; b.events.length = 0; if (Math.hypot(b.x - ax, b.z - az) > 5) { ax = b.x; az = b.z; at = t; } most = Math.max(most, t - at); if (done?.(b, t)) return { t, most }; } return { t, most }; };
  for (let seed = 1; seed <= 9; seed++) {
    const route = newRoute(seed, seed % 3 !== 0), all = []; for (const leg of route.legs) for (let s = 20; s < leg.length; s += 30) { const a = leg.at(s, 0, {}); route.linesNear(a.x, a.z, []); for (const [dx, dz] of [[0, 0], [30, 0], [0, 30], [-30, 0], [0, -30]]) for (const p of route.linesNear(a.x + dx, a.z + dz, [])) if (!all.includes(p)) all.push(p); }
    for (const kind of ['wall', 'fence', 'hedge']) {
      const mine = all.filter(p => p.kind === kind), corner = mine.filter(p => mine.some(q => q !== p && Math.hypot(p.x - q.x, p.z - q.z) < 4.4 && Math.abs(Math.sin(p.rot - q.rot)) > 0.35)), pick = [...rng.shuffle(corner.slice()).slice(0, 5), ...rng.shuffle(mine.slice()).slice(0, 6)];
      for (const p of pick) for (let k = 0; k < 2; k++) {
        if (p.broken) continue; const side = k ? 1 : -1, h = p.rot + side * (Math.PI / 2 + rng.range(-0.9, 0.9)), b = new Bike(), x = p.x - Math.sin(p.rot + side * Math.PI / 2) * 3.2, z = p.z - Math.cos(p.rot + side * Math.PI / 2) * 3.2, w = `${kind}, seed ${seed}, ${x.toFixed(0)}/${z.toFixed(0)}`;
        const st = rng.pick([-1, -0.5, 0, 0, 0.5, 1]); n++; kinds[kind] = (kinds[kind] || 0) + 1; b.reset({ x, z, heading: h, speed: rng.pick([0, 3, 8]) }, route);
        const r = spot(route, b, () => ({ steer: st, gas: 1, brake: 0, assist: 0 }), 40, null); worst = Math.max(worst, r.most); if (Math.abs(st) < 1 && r.most > X.stubborn) stub.push(`${w}: ${r.most.toFixed(0)} s`);
        // thinking rider: from the same place, wants to go back to the road by hand
        const o = route.locate(x, z, {}); b.reset({ x, z, heading: h, speed: 0 }, route); let rev = 0, last = 0, lx = x, lz = z;
        const e = spot(route, b, (t, q) => { if (t - last > 1.6) { if (Math.hypot(q.x - lx, q.z - lz) < 1 && rev <= t) rev = t + 1.6; last = t; lx = q.x; lz = q.z; } const a = o.leg.at(o.s, 0, {}), s = steerTo(q, a.x, a.z); return rev > t ? { steer: -s, gas: 0, brake: 1, assist: 0 } : { steer: s, gas: 0.7, brake: 0, assist: 0 }; }, X.escape * 3, q => route.locate(q.x, q.z, {}).dist < 4 || route.locate(q.x, q.z, {}).dist > o.dist + 60);
        slowest = Math.max(slowest, e.t); if (e.most > X.escape) esc.push(`${w}: ${e.most.toFixed(0)} s in one spot`);
      }
    }
    // a wall holds: hard into it, at an angle
    for (const p of all.filter(q => q.kind === 'wall').slice(0, 12)) { const b = new Bike(), s = rng.sign(), a = p.rot + s * 0.5; b.reset({ x: p.x - Math.sin(a) * 6, z: p.z - Math.cos(a) * 6, heading: a, speed: 12 }, route); const side = q => Math.sign((q.z - p.z) * Math.sin(p.rot) - (q.x - p.x) * Math.cos(p.rot)), was = side(b); let through = false; for (let t = 0; t < 1.2; t += DT) { b.step(DT, { steer: 0, gas: 1, brake: 0, assist: 0 }, route, {}); const al = (b.x - p.x) * Math.sin(p.rot) + (b.z - p.z) * Math.cos(p.rot); if (side(b) !== was && Math.abs(al) < 1.8) through = true; } if (through) walled.push(`seed ${seed}, ${p.x.toFixed(0)}/${p.z.toFixed(0)}`); }
  }
  // the barriers where the road behind you has been taken away: round them, both sides, and back
  const closed = []; let done = 0; for (let seed = 1; seed <= 6; seed++) {
    const route = newRoute(seed), b = new Bike(); let leg = route.legs[0]; const to = (L, s) => { const a = L.at(s, 0, {}); for (let i = 0; i < 6; i++) route.update(a.x, a.z); };
    for (let k = 0; k < 2; k++) { for (let s = 20; s < leg.length; s += 10) to(leg, s); for (let i = 0; i < 300 && !leg.next; i++) to(leg, leg.length - 20); leg = leg.next[seed % 2]; } for (let s = 10; s < Math.min(1200, leg.length - 30); s += 10) to(leg, s);
    const L = route.legs.find(l => l.closed); if (!L) { closed.push(`seed ${seed}: no closed road found`); continue; } const T = L.things.filter(t => t.group === 'closed'); if (!T.length) { closed.push(`seed ${seed}: nothing stands there`); continue; }
    for (const side of [-1, 1]) for (const gas of [0.6, 1]) { const m = T[0], a = L.at(m.s + 40, 0, {}); b.reset({ x: a.x, z: a.z, heading: a.heading + Math.PI, speed: 0 }, route); let phase = 0, t = 0; const pts = [[m.s + 12, side * 9], [m.s - 2, side * 9], [m.s + 12, -side * 9], [m.s + 40, 0]].map(([s, d]) => L.at(Math.max(0, s), d, {})); const behind = { x: L.at(0, 0, {}).x - Math.sin(L.at(0, 0, {}).heading) * 25, z: L.at(0, 0, {}).z - Math.cos(L.at(0, 0, {}).heading) * 25 }; pts.splice(2, 0, behind);
      const r = spot(route, b, () => { const q = pts[phase], d = Math.hypot(q.x - b.x, q.z - b.z); if (d < 5 && phase < pts.length - 1) phase++; const s = steerTo(b, q.x, q.z), v = Math.abs(s) > 0.7 ? 4 : gas * 11; return { steer: s, gas: b.speed < v ? gas : 0, brake: b.speed > v + 3 ? 0.6 : 0, assist: 0 }; }, 90, q => phase === pts.length - 1 && Math.hypot(q.x - pts.at(-1).x, q.z - pts.at(-1).z) < 6); t = r.t; done++; if (t >= 90) closed.push(`seed ${seed}, side ${side}: not back after 90 s`); if (r.most > X.stubborn) closed.push(`seed ${seed}, side ${side}: ${r.most.toFixed(0)} s in one spot`); }
  }
  data.lines = kinds;
  c.none('Fences, hedges and walls never trap you, even when you keep pushing into them', stub, `${n} times (${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(', ')}), corners included`);
  c.none('Backing off and turning always gets you away from a fence, hedge or wall', esc, `longest in one spot under ${X.escape} s`);
  c.none('A stone wall holds at 43 km/h', walled);
  c.none('You can ride round the barriers of a closed road and back', closed, `${done} times`);
}
