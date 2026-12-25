// How both bikes ride on a flat test ground and on real roads, and what their springs do, against the riding rules in CLAUDE.md. No browser.
import { Checks, onGround, Robot, DT, DEG, KMH, Rng, Bike, newRoute } from './lib/world.js';
import * as B from '../src/game/balance.js';
import { wrapAngle } from '../src/core/math.js';
import { SURFACES } from '../src/physics/surfaces.js';
import { BIKES } from '../src/core/bikes.js';
import { relief } from '../src/world/relief.js';

const run = (g, b, sec, inp, each) => { for (let t = 0; t < sec; t += DT) { b.step(DT, typeof inp === 'function' ? inp(b, t) : inp, g, {}); if (each && each(b, t) === false) return t; } return sec; };
const KINDS = BIKES.map(q => q.id), ground = (kind, o, ...a) => { const [g, b] = onGround(o, ...a); b.setKind(kind); return [g, b]; };
const falls = b => b.events.filter(e => e.type === 'crash').length;

// Steers with left / right / nothing towards a point on the road ahead; careful = shuts the gas and brakes for bends.
// roads: 5 were too few at speed, one second beside the road at a fork moved the result by 0.2 points.
function keyRider(top, careful, accel, roads = 5) {
  let t = 0, off = 0; const mods = { top: top / B.TOP_AT_ONE, accel };
  for (let q = 1; q <= roads; q++) {
    const r = newRoute(q, false), b = new Bike(), late = new Array(22).fill(0); r.solidsNear = r.linesNear = (x, z, out = []) => { out.length = 0; return out; }; b.reset(r.start, r); let key = 0, slow = 0;
    for (let i = 0; i < 150 / DT; i++) {
      const at = b.at, L = at.leg;
      if (i % 6 === 0 && L) {
        let s = at.s + 5 + b.speed * 0.55, Q = L; if (s > L.length && L.next) { Q = L.next[0]; s -= L.length; }
        const p = Q.at(Math.min(Math.max(0, s), Q.length), 0, {}), dx = p.x - b.x, dz = p.z - b.z, o = -wrapAngle(Math.atan2(dx, dz) - b.course), need = 2 * Math.sin(o) / Math.max(4, Math.hypot(dx, dz)) * b.speed, sg = Math.sign(o);
        key = Math.abs(o) < 0.03 ? 0 : need * sg > sg * b.turn + 0.02 || Math.abs(o) > 0.35 ? sg : 0; slow = 0;
        if (careful) for (let u = 0; u < b.speed * 1.6; u += 4) if (at.s + u < L.length && b.speed ** 2 * Math.abs(L.k[Math.min(L.n - 1, Math.round((at.s + u) / L.step))]) > b._lat * 1.05) slow = 1;
      }
      late.push(key); b.step(DT, { steer: late.shift(), gas: slow ? 0 : 1, brake: slow, assist: 0.5 }, r, mods); r.update(b.x, b.z); b.events.length = 0; t += DT; if (Math.abs(at.d) - at.halfWidth > 0.3) off += DT;
    }
  }
  return off / t;
}

export default async function ({ expected: E }) {
  const c = new Checks(), X = E.ride, within = (v, [a, b]) => v >= a && v <= b, both = [];
  for (const kind of KINDS) { const rows = [], onGround = (...a) => ground(kind, ...a); for (const s of Object.keys(SURFACES)) {
    const row = { surface: s, bike: kind }; let [g, b] = onGround({ surf: s }); row.to80 = run(g, b, 60, { gas: 1 }, q => q.speed * KMH < 80 || (row.reached = true, false)); if (!row.reached) row.to80 = null; run(g, b, 45, { gas: 1 }); row.top = b.speed * KMH;
    const v = Math.min(80, row.top * 0.85);
    [g, b] = onGround({ surf: s }, v); run(g, b, 20, { brake: 1 }, q => q.speed > 0.05); row.brake80 = b.z * (80 / v) ** 2;
    [g, b] = onGround({ surf: s }, v); const lean = []; run(g, b, 2.5, q => ({ steer: 1, gas: q.speed * KMH < v ? 1 : 0.3 }), q => { lean.push(q.lean); }); const L = lean[lean.length - 1]; row.lean = L * DEG; row.answer = lean.findIndex(q => q > 0.9 * L) * DT;
    [g, b] = onGround({ surf: s }, v); let most = 0, last = 0, lastSlide = 0, other = 0; run(g, b, 3, { steer: 1, gas: 1 }, q => { most = Math.max(most, Math.abs(q.slide)); }); run(g, b, 2.5, { gas: 1, assist: 0 }, (q, t) => { if (Math.abs(q.lean) * DEG > 2) last = t; if (Math.abs(q.slide) * DEG > 2) lastSlide = t; other = Math.min(other, q.lean); });
    Object.assign(row, { slide: most * DEG, straight: Math.max(last, lastSlide), past: -other * DEG, fell: falls(b) }); rows.push(row);
  }
  const on = kind === KINDS[0] ? '' : ` (${kind})`, R = Object.fromEntries(rows.map(r => [r.surface, r])), T = R.tarmac;
  c.add(`Goes like a big easy bike on tarmac${on}`, within(T.top, X.top) && within(T.to80, X.to80) && within(T.brake80, X.brake80), `top ${T.top.toFixed(0)} km/h, 0-80 in ${T.to80.toFixed(1)} s, stops from 80 in ${T.brake80.toFixed(0)} m`);
  c.add(`Happy on gravel and dirt${on}`, R.gravel.top >= X.gravelTop && R.dirt.top >= X.dirtTop, `top ${R.gravel.top.toFixed(0)} and ${R.dirt.top.toFixed(0)} km/h`);
  c.none(`Full gas and full steering never throw you off, on any ground${on}`, rows.filter(r => r.fell).map(r => r.surface));
  c.none(`Let go of the steering and it straightens up${on}`, rows.filter(r => r.straight > X.straight || r.past > X.past).map(r => `${r.surface} ${r.straight.toFixed(2)} s, ${r.past.toFixed(1)}° past`), `at most ${Math.max(...rows.map(r => r.straight)).toFixed(2)} s`);
  const an = rows.map(r => r.answer); c.add(`Steering answers equally quickly on every ground${on}`, Math.max(...an) - Math.min(...an) <= X.answerSpread && Math.max(...an) < X.answer, `full lean after ${Math.min(...an).toFixed(2)} to ${Math.max(...an).toFixed(2)} s`);
  c.add(`Ask too much and it slides: a lot on loose ground, a little on tarmac${on}`, T.slide < X.tarmacSlide && ['gravel', 'dirt', 'sand', 'snow'].every(s => within(R[s].slide, X.slide)), ['tarmac', 'gravel', 'dirt', 'sand', 'snow'].map(s => `${s} ${R[s].slide.toFixed(0)}°`).join(', ')); both.push(...rows); }

  // solid things
  const into = (kmh, off = 0, kind = 'oak') => { const [g, b] = onGround({ pad: false, solids: [{ x: off, z: 20, r: 0.3, kind }] }, kmh); const ev = []; let down = 0, back = null; run(g, b, 6, q => ({ gas: q.speed * KMH < kmh ? 1 : 0.4 }), q => { if (q.down > 0) down += DT; ev.push(...q.events.map(e => e.type)); if (q.events.some(e => e.type === 'up')) back = q.heading; q.events.length = 0; }); return { fell: ev.includes('crash'), knock: ev.includes('knock'), down, back }; };
  const slow = into(X.noFallBelow), hard = into(70), graze = into(70, 0.62);
  c.add('A slow bump never knocks you off, a hard one does', !slow.fell && slow.knock && hard.fell, `${X.noFallBelow} km/h into a tree: ${slow.fell ? 'fall' : 'knock'}, 70 km/h: ${hard.fell ? 'fall' : 'no fall'}, scraping past at 70: ${graze.fell ? 'fall' : 'no fall'}`);
  c.add('Down for about 2 s, then up and facing the road', within(hard.down, X.down) && Math.abs(hard.back) * DEG < 35, `${hard.down.toFixed(1)} s, ${(Math.abs(hard.back) * DEG).toFixed(0)}° off the road's direction`);
  { let through = 0; for (let q = 0; q < 80; q++) { const [g, b] = onGround({ solids: [{ x: 0, z: 40, r: 0.12, kind: 'pine' }] }, 170, 0, (q / 80 - 0.5) * 0.6); b.z = q * 0.017; let hit = false; run(g, b, 1.5, {}, q => { hit ||= q.events.length > 0; }); if (!hit) through++; } c.add('Never rides through a thin tree at any speed', !through, `${through} of 80`); }
  { let worst = 0; for (let q = 0; q < 30; q++) { const r = new Rng(q + 1), sol = []; for (let i = 0; i < 60 * 60 * [0.03, 0.08, 0.15][q % 3]; i++) sol.push({ x: r.range(-30, 30), z: r.range(-30, 30), r: r.range(0.15, 0.5), kind: 'pine' }); const [g, b] = onGround({ solids: sol, surf: 'grass' }, 0, r.range(-3, 3)); let st = 0; worst = Math.max(worst, run(g, b, 200, (_, t) => { if ((t * 2) % 1 < DT * 2) st = r.range(-1, 1); return { gas: 1, steer: st }; }, q => { q.events.length = 0; return Math.hypot(q.x, q.z) < 34; })); } c.add('Always gets out of a thick wood, even steering blindly', worst < X.outOfWood, `slowest ${worst.toFixed(0)} s`); }
  { const [g, b] = onGround({ surf: 'sand', hills: (x, z) => -z * 0.05, sea: (x, z) => (z > 40 ? -2.2 : null) }, 60); let deep = 0; run(g, b, 40, { gas: 1 }, q => { deep = Math.max(deep, q.depth); }); c.add('Riding into the sea is only wet', deep < 1.6 && Math.abs(b.speed) > 1 && !falls(b), `deepest ${deep.toFixed(1)} m, still riding at ${(b.speed * KMH).toFixed(0)} km/h`); }
  { const [g, b] = onGround({}, 90); run(g, b, 2, { gas: NaN, steer: undefined, brake: Infinity }); b.speed = NaN; run(g, b, 2, { gas: 1 }); c.add('Strange numbers never lose the bike', Number.isFinite(b.x + b.z + b.y + b.speed + b.heading)); }
  // real ground, no trees in the way of the check: flat out across country (more than 600 m from any road the game brings you back, and the land may be made anew there)
  for (const kind of KINDS) { let fell = 0, land = 0, low = 0, n = 0; for (let q = 1; q <= 8; q++) { const r = newRoute(q, false), b = new Bike({ kind }), k = new Rng(q); r.solidsNear = (x, z, out = []) => { out.length = 0; return out; }; b.reset(r.start, r); let st = 0; run(r, b, 60, (_, t) => { if (t % 1.2 < DT) st = k.chance(0.5) ? 0 : k.range(-1, 1); return { gas: 1, steer: st }; }, q => { r.update(q.x, q.z); for (const e of q.events) { if (e.type === 'crash') fell++; if (e.type === 'land') land = Math.max(land, e.v); } q.events.length = 0; if (q.at.dist < 600) low = Math.min(low, q.y - r.height(q.x, q.z)); n++; }); } c.add(`Never falls by itself: 8 minutes flat out over hills, ditches and ramps${kind === KINDS[0] ? '' : ` (${kind})`}`, !fell && low > -0.5, `${fell} falls, hardest landing ${land.toFixed(1)} m/s, never deeper than ${(-low * 100).toFixed(0)} cm in the ground`); }
  // a player with only keys and slow thumbs (reacts after 0.18 s) on real roads: how much of the time is he off the road?
  { const [start, late, careful] = [keyRider(B.paceAt(0), 0, B.pullAt(0)), keyRider(X.lateKmh, 0, 1.2, 30), keyRider(X.lateKmh, 1, 1.2, 30)], pc = v => `${(v * 100).toFixed(1)}%`;
    c.add('The trip starts tame: flat out with keys you stay on the road', start < X.startOff, `off the road ${pc(start)} of the time at ${B.paceAt(0)} km/h`);
    c.add('Later on speed asks for care, and braking pays', within(late, X.lateOff) && careful < X.lateBrakeOff && careful < late * 0.6, `at ${X.lateKmh} km/h: ${pc(late)} never braking, ${pc(careful)} when braking for bends`); }
  springs(c, X);
  return { checks: c.list, data: both.map(r => (r.bike === KINDS[0] ? r : { ...r, surface: `${r.surface} (${r.bike})` })) };
}

// What the springs do: on the small shape of the ground (route.relief), after a jump, and on real roads. Lengths in cm.
function springs(c, X) {
  const spread = a => { a.sort((x, y) => x - y); return a[Math.floor(a.length * 0.95)] - a[Math.floor(a.length * 0.05)]; }, f1 = v => v.toFixed(1), all = {}, odd = [], late = [];
  const rough = (kind, s, on = true) => { const [g, b] = ground(kind, { surf: s }, X.springKmh, 0, -0.2); if (on) g.relief = (x, z) => relief(s, x, z, z, -x); return [g, b]; };
  for (const kind of KINDS) for (const s of Object.keys(SURFACES)) {
    const [g, b] = rough(kind, s), S = b.ride, F = [], R = [], body = []; let high = 0;
    run(g, b, 20, q => ({ gas: q.speed * KMH < X.springKmh ? 0.7 : 0.3, assist: 0 }), (q, t) => { if (t < 3) return; F.push(q.forkF * S.strokeF * 100); R.push(q.forkR * S.strokeR * 100); body.push((q.y - (q.forkF * S.strokeF + q.forkR * S.strokeR) / 2) * 100); high = Math.max(high, q.airTime);
      for (const k of ['y', 'pitch', 'forkF', 'forkR', 'roughF', 'roughR', 'chatter', 'nod']) if (!Number.isFinite(q[k])) odd.push(`${kind} on ${s}: ${k}`); for (const k of ['shake', 'stand']) if (!(q[k] >= 0 && q[k] <= 1)) odd.push(`${kind} on ${s}: ${k}`); });
    all[`${kind} ${s}`] = { F: spread(F), R: spread(R), body: spread(body) }; if (falls(b)) odd.push(`${kind} falls on ${s}`); if (high > 0.1) odd.push(`${kind} flies ${high.toFixed(2)} s on ${s}`);
    const answer = on => { const [g, b] = rough(kind, s, on), l = []; run(g, b, 2.5, q => ({ steer: 1, gas: q.speed * KMH < X.springKmh ? 1 : 0.3 }), q => { l.push(q.lean); }); return l.findIndex(q => q > 0.9 * l[l.length - 1]) * DT; }, d = Math.abs(answer(true) - answer(false)); if (d > X.answerRough) late.push(`${kind} on ${s}: ${d.toFixed(3)} s`);
  }
  const loose = ['gravel', 'dirt', 'sand', 'snow', 'grass', 'scree', 'mud'], say = (s, k) => KINDS.map(q => f1(all[`${q} ${s}`][k])).join(' and ');
  c.none('On loose ground the wheels work all the time', KINDS.flatMap(q => loose.filter(s => !inside(all[`${q} ${s}`].F, X.springLoose) || !inside(all[`${q} ${s}`].R, X.springLoose)).map(s => `${q} on ${s} ${f1(all[`${q} ${s}`].F)} cm`)), `at ${X.springKmh} km/h: gravel ${say('gravel', 'F')}, dirt ${say('dirt', 'F')}, sand ${say('sand', 'F')} cm (${KINDS.join(' and ')})`);
  c.none('On tarmac they are calm', KINDS.filter(q => all[`${q} tarmac`].F > X.springTarmac).map(q => `${q} ${f1(all[`${q} tarmac`].F)} cm`), `${say('tarmac', 'F')} cm`);
  c.none('The body floats: it moves less than the wheels, on every ground', Object.entries(all).filter(([k, o]) => o.F > 1 && o.body > X.bodyShare * o.F).map(([k, o]) => `${k} ${f1(o.body)} of ${f1(o.F)} cm`), `dirt ${say('dirt', 'body')} cm`);
  c.none('Bumps never throw you off, lift you off the road or give strange numbers', odd); c.none('Bumps never make the steering answer later', late, `at most ${X.answerRough} s apart from flat ground`);
  // a drop of 0.8 m at 60 km/h: deep, up once, still
  { const bad = [], d = []; for (const kind of KINDS) for (const drop of [0.4, 0.8, 1.5]) { const [g, b] = ground(kind, { surf: 'dirt', hills: (x, z) => (z < 20 ? drop : 0) }, 60); let t0 = null, deep = 0, still = 0, again = 0, up = false; run(g, b, 4, { gas: 0.4, assist: 0 }, (q, t) => { if (q.events.some(e => e.type === 'land')) t0 = t; q.events.length = 0; if (t0 === null) return; deep = Math.max(deep, q.forkF); if (q.forkF < -0.02 && t > t0 + 0.1) up = true; if (up) again = Math.max(again, q.forkF); if (Math.max(Math.abs(q.forkF), Math.abs(q.forkR)) > 0.12) still = t - t0; });
      d.push(`${kind} ${drop} m: ${(deep * 100).toFixed(0)}% in, still after ${still.toFixed(2)} s`); if (t0 === null || deep < X.landDeep || still > X.landStill || again > X.landAgain) bad.push(d[d.length - 1] + `, bounces to ${(again * 100).toFixed(0)}%`); } c.none('A landing goes deep, comes up once and is still again', bad, d.filter(q => q.includes('0.8 m')).join('; ')); }
  // real roads with the robot: the same time on both bikes, the camera's height without the bumps, wheels on the ground
  { const time = [], S = []; let cam = 0, deep = 0, fell = 0, away = 0, t = 0; for (const kind of KINDS) { let sum = 0; for (let q = 1; q <= X.pairRoads; q++) { const r = newRoute(q + 20), b = new Bike({ kind }), k = new Robot({ seed: q, side: q % 2 ? 'left' : 'right' }), m = { top: B.paceAt(2) / B.TOP_AT_ONE, accel: B.pullAt(2) }; b.reset(r.start, r); let way = 0, i = 0;
        for (; way < 4000 && i < 600 / DT; i++) { b.step(DT, k.read(b, r, DT), r, m); r.update(b.x, b.z); r.updateThings(DT, b); way += Math.abs(b.speed) * DT; fell += falls(b); b.events.length = 0; if (Math.abs(b.at.d) > b.at.halfWidth + 0.5) away += DT; if (b.grounded && b.airTime === 0 && b._firm === 1) { const w = b.ride.wheelbase / 2, sx = Math.sin(b.heading) * w, cz = Math.cos(b.heading) * w, h = (r.height(b.x + sx, b.z + cz) + r.height(b.x - sx, b.z - cz)) / 2; S.push(Math.abs(b.y - b.chatter - h)); deep = Math.min(deep, b.y - h - (b.roughF + b.roughR) / 2); } } sum += i * DT; } time.push(sum); t += sum; }
    S.sort((a, b) => a - b); cam = S[Math.floor(S.length * 0.999)]; const apart = Math.abs(time[1] / time[0] - 1);
    c.add('Both bikes get equally far on the average road', apart < X.pair, `${time.map((q, i) => `${KINDS[i]} ${q.toFixed(0)} s`).join(', ')}: ${(apart * 100).toFixed(1)}% apart over ${X.pairRoads * 4} km each`);
    c.add('The robot rides both without a fall and stays on the road', !fell && away / t < 0.01, `${fell} falls, ${(away / t * 100).toFixed(1)}% beside the road`);
    c.add("The camera's height knows nothing of the small bumps", cam < 0.005, `${(cam * 1000).toFixed(1)} mm off the smooth land`); c.add('Wheels never sink into the ground', deep > -0.02, `at most ${(-deep * 100).toFixed(1)} cm, a soft tyre`); }
  { const v = KINDS.map(kind => { const o = {}; for (const s of ['tarmac', 'grass']) { const [g, b] = ground(kind, { surf: s }); run(g, b, 40, { gas: 1 }); o[s] = b.speed * KMH; } const [g, b] = ground(kind, {}, 60), l = []; run(g, b, 2, { steer: 1, gas: 0.6 }, q => { l.push(q.lean); }); o.lean = l.findIndex(q => q > 0.5) * DT; return o; }), [T, C] = v;
    c.add('The bikes differ: the Transalp faster on the road, the CRF quicker into a bend and off the road', T.tarmac > C.tarmac + 2 && C.grass > T.grass + 5 && C.lean < T.lean * 0.93, v.map((o, i) => `${KINDS[i]} ${o.tarmac.toFixed(0)} km/h on tarmac, ${o.grass.toFixed(0)} on grass, leans in ${o.lean.toFixed(2)} s`).join('; ')); }
}
const inside = (v, [a, b]) => v >= a && v <= b;
