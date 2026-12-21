// How the bikes ride, measured on a flat skid pad (tests/lib/pad.js). Checks the handling rules in CLAUDE.md.
// Pure Node. Owner of the targets: physics (with qa). Every number here is in tests/expected.json.

import * as P from './lib/pad.js';

export default async function ({ expected }) {
  const E = expected.ride, checks = [], rows = [];
  const add = (name, pass, detail) => checks.push({ name, pass, detail });
  const f = (v, d = 1) => v == null ? '–' : v.toFixed(d);
  const ids = Object.keys(P.BIKES);
  const held = {};
  for (const id of ids) {
    const B = P.BIKES[id], S = P.surfacesOf(id), all = [S.main, ...S.patches, S.offroad];
    const name = `${B.name} (${B.style === 'grip' ? 'grippy' : 'drifty'})`;
    const run = P.speedRun(id, S.main);
    const brake = P.brakeRun(id, S.main, 100);
    add(`${name}: top speed ${E.topKmh[0]}–${E.topKmh[1]} km/h`, run.top >= E.topKmh[0] && run.top <= E.topKmh[1], `${f(run.top, 0)} km/h on ${S.main}`);
    add(`${name}: 0–100 km/h in ${E.to100S[0]}–${E.to100S[1]} s`, run.to100 != null && run.to100 >= E.to100S[0] && run.to100 <= E.to100S[1], `${f(run.to100, 2)} s`);
    add(`${name}: stops from 100 km/h within ${E.brake100M} m`, brake <= E.brake100M, `${f(brake, 0)} m`);
    // spin test and held slide, every surface of its world, every speed
    let worstSpin = 0, heldMain = [], liftMain = [], heldRange = [Infinity, -Infinity], firstPeak = 0, back = 0, over = 0, small = 0;
    const winds = [];
    for (const s of all) for (const k of E.speedsKmh) {
      const h = P.heldSlide(id, s, k), lift = P.heldSlide(id, s, k, { throttle: 0 }), g = P.letGo(id, s, k);
      worstSpin = Math.max(worstSpin, h.max, lift.max);
      if (s === S.main) { heldMain.push(h.held); liftMain.push(lift.held); }
      if (s !== S.offroad) { heldRange[0] = Math.min(heldRange[0], h.held); heldRange[1] = Math.max(heldRange[1], h.held); }
      firstPeak = Math.max(firstPeak, h.firstPeak - h.held);
      back = Math.max(back, g.back ?? 9); over = Math.max(over, g.over);
      small = Math.max(small, P.heldSlide(id, s, k, { steer: E.smallSteer, secs: 2 }).max);
      winds.push(P.windOn(id, s, k));
    }
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    held[id] = { held: avg(heldMain), lift: avg(liftMain), world: B.world, style: B.style };
    add(`${name}: never spins (slide never past ${E.maxSlideDeg}°, never past its own limit)`, worstSpin <= Math.min(E.maxSlideDeg, B.slideMax + 0.5), `worst ${f(worstSpin)}° (limit ${B.slideMax}°), full lock with full gas and with no gas, ${E.speedsKmh.join('/')} km/h, ${all.join(', ')}`);
    const band = E.heldSlideDeg[B.style];
    add(`${name}: held full lock slides ${band[0]}–${band[1]}° on the road`, heldRange[0] >= band[0] && heldRange[1] <= band[1], `${f(heldRange[0])}–${f(heldRange[1])}° (${[S.main, ...S.patches].join(', ')})`);
    add(`${name}: a slide settles, it doesn't swing past where it ends up`, firstPeak <= E.swingPastDeg, `first swing at most ${f(firstPeak)}° past the held angle`);
    add(`${name}: letting go straightens up within ${E.letGoS} s`, back <= E.letGoS && over <= E.letGoOverDeg, `slowest ${f(back, 2)} s to under 3°, ${f(over)}° past straight`);
    add(`${name}: a little steering never slides (${Math.round(E.smallSteer * 100)}% steer: under ${E.smallSteerMaxDeg}°)`, small <= E.smallSteerMaxDeg, `worst ${f(small)}°`);
    const wMin = Math.min(...winds), wMax = Math.max(...winds);
    add(`${name}: steering winds on in ${E.windOnMs[0]}–${E.windOnMs[1]} ms, the same on every surface`, wMin >= E.windOnMs[0] && wMax <= E.windOnMs[1] && wMax - wMin <= 1, `${f(wMin, 0)}–${f(wMax, 0)} ms`);
    const R = P.turnCircle(id, S.main, E.turnKmh), Rmax = P.WORLDS[B.world].track.minRadius * E.turnRadiusOfMin;
    add(`${name}: turns tighter than the tightest corner at ${E.turnKmh} km/h`, R <= Rmax, `radius ${f(R)} m (tightest corner in ${B.world}: ${P.WORLDS[B.world].track.minRadius} m)`);
    const w = P.wallHit(id, 100, 30);
    add(`${name}: walls are soft (100 km/h at 30°: keeps ≥ ${Math.round(E.wallKeep * 100)}% of its speed, never goes through)`, w.hit && w.kept >= E.wallKeep && w.through <= 0.05, `keeps ${f(w.kept * 100, 0)}%, ${f(Math.max(0, w.through), 2)} m into the barrier`);
    rows.push({ id, name: B.name, style: B.style, top: run.top, to100: run.to100, brake, held: avg(heldMain), lift: avg(liftMain), spin: worstSpin, back, R, wall: w.kept });
  }
  // the two bikes of a world feel different; the gas sets a drift
  for (const w of Object.keys(P.WORLDS)) {
    const g = ids.find(i => held[i].world === w && held[i].style === 'grip'), d = ids.find(i => held[i].world === w && held[i].style === 'drift');
    if (!g || !d) { add(`${w}: one grippy and one drifty bike`, false, 'missing'); continue; }
    const gap = held[d].held - held[g].held;
    add(`${w}: the drifty bike slides at least ${E.driftVsGripDeg}° more than the grippy one`, gap >= E.driftVsGripDeg, `${P.BIKES[d].name} ${f(held[d].held)}° vs ${P.BIKES[g].name} ${f(held[g].held)}° (+${f(gap)}°)`);
    const gas = held[d].held - held[d].lift;
    add(`${w}: on the drifty bike the gas sets the angle (full gas at least ${E.gasWiderDeg}° wider than lifted)`, gas >= E.gasWiderDeg, `${f(held[d].held)}° full gas vs ${f(held[d].lift)}° lifted`);
  }
  return { checks, data: rows };
}
