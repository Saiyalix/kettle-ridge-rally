// How the bike rides on a flat test ground, against the riding rules in CLAUDE.md. No browser.
import { Checks, onGround, DT, DEG, KMH, Rng, Bike, newRoute } from './lib/world.js';
import * as B from '../src/game/balance.js';
import { wrapAngle } from '../src/core/math.js';
import { SURFACES } from '../src/physics/surfaces.js';

const run = (g, b, sec, inp, each) => { for (let t = 0; t < sec; t += DT) { b.step(DT, typeof inp === 'function' ? inp(b, t) : inp, g, {}); if (each && each(b, t) === false) return t; } return sec; };
const falls = b => b.events.filter(e => e.type === 'crash').length;

// Steers with left / right / nothing towards a point on the road ahead; careful = shuts the gas and brakes for bends.
function keyRider(top, careful, accel) {
  let t = 0, off = 0; const mods = { top: top / B.TOP_AT_ONE, accel };
  for (let q = 1; q <= 5; q++) {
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
  const c = new Checks(), X = E.ride, within = (v, [a, b]) => v >= a && v <= b, rows = [];
  for (const s of Object.keys(SURFACES)) {
    const row = { surface: s }; let [g, b] = onGround({ surf: s }); row.to80 = run(g, b, 60, { gas: 1 }, q => q.speed * KMH < 80 || (row.reached = true, false)); if (!row.reached) row.to80 = null; run(g, b, 45, { gas: 1 }); row.top = b.speed * KMH;
    const v = Math.min(80, row.top * 0.85);
    [g, b] = onGround({ surf: s }, v); run(g, b, 20, { brake: 1 }, q => q.speed > 0.05); row.brake80 = b.z * (80 / v) ** 2;
    [g, b] = onGround({ surf: s }, v); const lean = []; run(g, b, 2.5, q => ({ steer: 1, gas: q.speed * KMH < v ? 1 : 0.3 }), q => { lean.push(q.lean); }); const L = lean[lean.length - 1]; row.lean = L * DEG; row.answer = lean.findIndex(q => q > 0.9 * L) * DT;
    [g, b] = onGround({ surf: s }, v); let most = 0, last = 0, lastSlide = 0, other = 0; run(g, b, 3, { steer: 1, gas: 1 }, q => { most = Math.max(most, Math.abs(q.slide)); }); run(g, b, 2.5, { gas: 1, assist: 0 }, (q, t) => { if (Math.abs(q.lean) * DEG > 2) last = t; if (Math.abs(q.slide) * DEG > 2) lastSlide = t; other = Math.min(other, q.lean); });
    Object.assign(row, { slide: most * DEG, straight: Math.max(last, lastSlide), past: -other * DEG, fell: falls(b) }); rows.push(row);
  }
  const R = Object.fromEntries(rows.map(r => [r.surface, r])), T = R.tarmac;
  c.add('Goes like a big easy bike on tarmac', within(T.top, X.top) && within(T.to80, X.to80) && within(T.brake80, X.brake80), `top ${T.top.toFixed(0)} km/h, 0-80 in ${T.to80.toFixed(1)} s, stops from 80 in ${T.brake80.toFixed(0)} m`);
  c.add('Happy on gravel and dirt', R.gravel.top >= X.gravelTop && R.dirt.top >= X.dirtTop, `top ${R.gravel.top.toFixed(0)} and ${R.dirt.top.toFixed(0)} km/h`);
  c.none('Full gas and full steering never throw you off, on any ground', rows.filter(r => r.fell).map(r => r.surface));
  c.none('Let go of the steering and it straightens up', rows.filter(r => r.straight > X.straight || r.past > X.past).map(r => `${r.surface} ${r.straight.toFixed(2)} s, ${r.past.toFixed(1)}° past`), `at most ${Math.max(...rows.map(r => r.straight)).toFixed(2)} s`);
  const an = rows.map(r => r.answer); c.add('Steering answers equally quickly on every ground', Math.max(...an) - Math.min(...an) <= X.answerSpread && Math.max(...an) < X.answer, `full lean after ${Math.min(...an).toFixed(2)} to ${Math.max(...an).toFixed(2)} s`);
  c.add('Ask too much and it slides: a lot on loose ground, a little on tarmac', T.slide < X.tarmacSlide && ['gravel', 'dirt', 'sand', 'snow'].every(s => within(R[s].slide, X.slide)), ['tarmac', 'gravel', 'dirt', 'sand', 'snow'].map(s => `${s} ${R[s].slide.toFixed(0)}°`).join(', '));

  // solid things
  const into = (kmh, off = 0, kind = 'oak') => { const [g, b] = onGround({ pad: false, solids: [{ x: off, z: 20, r: 0.3, kind }] }, kmh); const ev = []; let down = 0, back = null; run(g, b, 6, q => ({ gas: q.speed * KMH < kmh ? 1 : 0.4 }), q => { if (q.down > 0) down += DT; ev.push(...q.events.map(e => e.type)); if (q.events.some(e => e.type === 'up')) back = q.heading; q.events.length = 0; }); return { fell: ev.includes('crash'), knock: ev.includes('knock'), down, back }; };
  const slow = into(X.noFallBelow), hard = into(70), graze = into(70, 0.62);
  c.add('A slow bump never knocks you off, a hard one does', !slow.fell && slow.knock && hard.fell, `${X.noFallBelow} km/h into a tree: ${slow.fell ? 'fall' : 'knock'}, 70 km/h: ${hard.fell ? 'fall' : 'no fall'}, scraping past at 70: ${graze.fell ? 'fall' : 'no fall'}`);
  c.add('Down for about 2 s, then up and facing the road', within(hard.down, X.down) && Math.abs(hard.back) * DEG < 35, `${hard.down.toFixed(1)} s, ${(Math.abs(hard.back) * DEG).toFixed(0)}° off the road's direction`);
  { let through = 0; for (let q = 0; q < 80; q++) { const [g, b] = onGround({ solids: [{ x: 0, z: 40, r: 0.12, kind: 'pine' }] }, 170, 0, (q / 80 - 0.5) * 0.6); b.z = q * 0.017; let hit = false; run(g, b, 1.5, {}, q => { hit ||= q.events.length > 0; }); if (!hit) through++; } c.add('Never rides through a thin tree at any speed', !through, `${through} of 80`); }
  { let worst = 0; for (let q = 0; q < 30; q++) { const r = new Rng(q + 1), sol = []; for (let i = 0; i < 60 * 60 * [0.03, 0.08, 0.15][q % 3]; i++) sol.push({ x: r.range(-30, 30), z: r.range(-30, 30), r: r.range(0.15, 0.5), kind: 'pine' }); const [g, b] = onGround({ solids: sol, surf: 'grass' }, 0, r.range(-3, 3)); let st = 0; worst = Math.max(worst, run(g, b, 200, (_, t) => { if ((t * 2) % 1 < DT * 2) st = r.range(-1, 1); return { gas: 1, steer: st }; }, q => { q.events.length = 0; return Math.hypot(q.x, q.z) < 34; })); } c.add('Always gets out of a thick wood, even steering blindly', worst < X.outOfWood, `slowest ${worst.toFixed(0)} s`); }
  { const [g, b] = onGround({ surf: 'sand', hills: (x, z) => -z * 0.05, sea: (x, z) => (z > 40 ? -2.2 : null) }, 60); let deep = 0; run(g, b, 40, { gas: 1 }, q => { deep = Math.max(deep, q.depth); }); c.add('Riding into the sea is only wet', deep < 1.6 && Math.abs(b.speed) > 1 && !falls(b), `deepest ${deep.toFixed(1)} m, still riding at ${(b.speed * KMH).toFixed(0)} km/h`); }
  { const [g, b] = onGround({}, 90); run(g, b, 2, { gas: NaN, steer: undefined, brake: Infinity }); b.speed = NaN; run(g, b, 2, { gas: 1 }); c.add('Strange numbers never lose the bike', Number.isFinite(b.x + b.z + b.y + b.speed + b.heading)); }
  // real ground, no trees in the way of the check: flat out across country
  { let fell = 0, land = 0, low = 0, n = 0; for (let q = 1; q <= 8; q++) { const r = newRoute(q, false), b = new Bike(), k = new Rng(q); r.solidsNear = (x, z, out = []) => { out.length = 0; return out; }; b.reset(r.start, r); let st = 0; run(r, b, 60, (_, t) => { if (t % 1.2 < DT) st = k.chance(0.5) ? 0 : k.range(-1, 1); return { gas: 1, steer: st }; }, q => { r.update(q.x, q.z); for (const e of q.events) { if (e.type === 'crash') fell++; if (e.type === 'land') land = Math.max(land, e.v); } q.events.length = 0; low = Math.min(low, q.y - r.height(q.x, q.z)); n++; }); } c.add('Never falls by itself: 8 minutes flat out over hills, ditches and ramps', !fell && low > -0.5, `${fell} falls, hardest landing ${land.toFixed(1)} m/s, never deeper than ${(-low * 100).toFixed(0)} cm in the ground`); }
  // a player with only keys and slow thumbs (reacts after 0.18 s) on real roads: how much of the time is he off the road?
  { const [start, late, careful] = [keyRider(B.paceAt(0), 0, B.pullAt(0)), keyRider(X.lateKmh, 0, 1.2), keyRider(X.lateKmh, 1, 1.2)], pc = v => `${(v * 100).toFixed(1)}%`;
    c.add('The trip starts tame: flat out with keys you stay on the road', start < X.startOff, `off the road ${pc(start)} of the time at ${B.paceAt(0)} km/h`);
    c.add('Later on speed asks for care, and braking pays', within(late, X.lateOff) && careful < X.lateBrakeOff && careful < late * 0.6, `at ${X.lateKmh} km/h: ${pc(late)} never braking, ${pc(careful)} when braking for bends`); }
  return { checks: c.list, data: rows };
}
