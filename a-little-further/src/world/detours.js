// Little detours: on about every other leg a flat trail leaves the road for something you can see from there. Owner: tracks.
// A line of coins, a prize at the end, and behind it a landmark built from ordinary scenery. Always extra to what the road's spec promises.
//
// leg.detour = { s, side, x, z, prize, look, pts:[{x, y, z}] }

import { clamp, lerp, smoothstep, Rng, mixSeed } from '../core/math.js';
import { makeThing } from './things.js';

const CHANCE = 0.62;                        // tries; about one in two finds a good place
const PRIZES = { parcel: 2.5, can: 3, tools: 2, photo: 2.5 };
// What stands behind the prize: [kind, metres to the right, metres further on, scale, turn] seen from the end of the trail. Kinds from regions.js SIZES.
const LOOKS = {
  windmill: [['windmill', 0, 13, 1, 0], ['hay', -6, 6, 1, 1], ['bush', 6, 9, 1.1, 0]],
  oldtree: [['oak', 0, 9, 1.75, 0], ['hay', 5.5, 3, 1, 0.5], ['hay', -5, 4, 1, 2]],
  bigmaple: [['maple', 0, 9, 1.8, 0], ['hay', 5.5, 3, 1, 0.5], ['rock', -4, 5, 1.6, 1]],
  farm: [['barn', 0, 15, 1, 0], ['hay', 7, 6, 1, 0], ['hay', 8.5, 7.5, 0.95, 1], ['hay', -7, 5, 1, 2]],
  haystacks: [['hay', 0, 5, 1.15, 0], ['hay', 1.9, 5.4, 1.1, 1], ['hay', -1.9, 5.3, 1.1, 2], ['hay', 6, 2, 1, 1], ['hay', -6, 1.5, 1, 0.4]],
  ruin: [['wall', -2, 8, 1, 1.571], ['wall', 2, 8, 1, 1.571], ['wall', -4, 6, 1, 0], ['wall', -4, 2.4, 1, 0], ['wall', 4, 6, 1, 0], ['boulder', 5, 1.2, 0.55, 1], ['rock', -5.6, 0, 1.7, 0], ['deadtree', 0.5, 12, 1.1, 0]],
  chapel: [['church', 0, 14, 1, 0], ['bush', 6, 8, 1, 0], ['bush', -6, 8, 1, 1]],
  tallpines: [['scots', 0, 8, 1.45, 0], ['scots', 5.5, 5.5, 1.25, 1], ['scots', -5.5, 6, 1.3, 2], ['stump', 3, 1.2, 1, 0]],
  cabin: [['hut', 0, 10, 1.15, 0], ['stump', 4, 5, 1, 0], ['stump', 5.4, 6.4, 0.8, 1]],
  beach: [['boat', 0, 6, 1.2, 0.5], ['hut', 6, 8, 1, 0], ['hut', -6, 8, 1, 0]],
  stones: [['boulder', 0, 9, 1.35, 0], ['boulder', 5.2, 6.5, 1.1, 1], ['boulder', -5.2, 6.5, 1.15, 2], ['boulder', 7, 0, 0.7, 3], ['boulder', -7, 0, 0.75, 4]],
  lonetree: [['deadtree', 0, 7, 1.5, 0], ['boulder', 4.5, 7, 0.9, 1], ['boulder', -4, 8.5, 0.7, 2]],
};
const BY_REGION = {
  meadow: { windmill: 3, oldtree: 3, farm: 1.5, haystacks: 2 }, pines: { tallpines: 3, cabin: 3, ruin: 2 }, coast: { beach: 3, windmill: 1.5, ruin: 1.5, chapel: 1 },
  autumn: { bigmaple: 3, ruin: 3, chapel: 2, haystacks: 1.5 }, canyon: { stones: 4, lonetree: 3 }, snow: { cabin: 3, stones: 2, chapel: 1.5 },
};

export function placeDetour(leg, ground, seed, legs) {
  const rng = new Rng(mixSeed(seed, 808)); if (!rng.chance(CHANCE)) return;
  const from = Math.max((leg.runUp || 0) + 110, leg.prev ? 230 : 0), to = leg.stop.s - 190; if (to - from < 60) return;
  const P = {}, Q = {}, end = leg.at(leg.length, 0, {}), start = leg.at(0, 0, {});
  const cut = (x, z, L) => { let b = 1e9; for (let i = 0; i < L.n; i += 2) { const dx = L.x[i] - x, dz = L.z[i] - z, d = dx * dx + dz * dz; if (d < b) b = d; } return Math.sqrt(b); };
  // the ground as it will be, roughly: level with the road beside it, the land's own further out
  const guess = (x, z) => { const e = cut(x, z, leg) - 3, t = smoothstep(6, 40, e); if (t <= 0) return near(x, z); const h = ground.landAt(x, z); return t >= 1 ? h : lerp(near(x, z), h, t); };
  const near = (x, z) => { let b = 1e9, y = 0; for (let i = 0; i < leg.n; i += 2) { const dx = leg.x[i] - x, dz = leg.z[i] - z, d = dx * dx + dz * dz; if (d < b) { b = d; y = leg.y[i]; } } return y - 0.2; };
  for (let t = 0; t < 26; t++) {
    const s = rng.range(from, to), side = leg.sea ? -leg.sea : leg.side && s < 640 ? (leg.side === 'left' ? -1 : 1) : rng.sign();
    const ahead = rng.range(30, 70), aside = rng.range(38, 100);
    if (leg.used.some(u => s + 14 > u[0] && s - 14 < u[1]) || leg.features.some(f => (f.type === 'causeway' || f.type === 'avenue' || f.type === 'hairpins') && s > f.s0 - 40 && s < f.s1 + 25)) continue;
    if (leg.pads.some(p => p.side === side && Math.abs(p.s - s) < 45) || leg.waters.some(w => w.type === 'stream' && Math.abs(w.s - s) < 130)) continue;
    leg.at(s, 0, P); const w = P.w, sn = Math.sin(P.heading), cs = Math.cos(P.heading), rx = -cs * side, rz = sn * side, x0 = P.x + rx * (w + 0.4), z0 = P.z + rz * (w + 0.4), y0 = leg.at(s, side * w, Q).y - 0.2; leg.at(s, 0, P);
    const x1 = x0 + sn * ahead + rx * aside, z1 = z0 + cs * ahead + rz * aside, away = cut(x1, z1, leg);
    if (away < 42 || away > 136) continue;
    if (Math.hypot(x1 - end.x, z1 - end.z) < 110 || (leg.prev && Math.hypot(x1 - start.x, z1 - start.z) < 110) || Math.hypot(x1 - leg.stop.x, z1 - leg.stop.z) < 95) continue;
    if (legs.some(L => L !== leg && cut(x1, z1, L) < 85)) continue;
    const mx = x0 + sn * ahead * 0.62 + rx * aside * 0.22, mz = z0 + cs * ahead * 0.62 + rz * aside * 0.22, at = (u, o) => { const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; o.x = a * x0 + b * mx + c * x1; o.z = a * z0 + b * mz + c * z1; return o; };
    if (cut(at(0.6, Q).x, Q.z, leg) < 12) continue;                  // the road bends back over it
    if (legs.concat(leg).some(L => L.waters.some(l => l.type === 'lake' && (Math.hypot(x1 - l.x, z1 - l.z) < l.r * 1.6 + 24 || Math.hypot(mx - l.x, mz - l.z) < l.r * 1.6 + 12)))) continue;
    const land = guess(x1, z1), long = Math.hypot(mx - x0, mz - z0) + Math.hypot(x1 - mx, z1 - mz);
    if (land < 3.2 || Math.abs(land - y0) > long * 0.1) continue;
    // Can you see it while riding up to it? Eyes 1.6 m up, looking at a landmark 3 m high.
    let view = false;
    for (const back of [60, 30]) {
      const e = leg.at(s - back, 0, Q), ey = e.y + 1.6; let ok = true;
      for (let q = 1; q < 7 && ok; q++) { const u = q / 7; if (guess(e.x + (x1 - e.x) * u, e.z + (z1 - e.z) * u) > ey + (land + 3 - ey) * u) ok = false; }
      if (ok) { view = true; break; }
    }
    if (!view) continue;

    // the trail: from the road's edge to the prize, an even slope, level at the end
    const m = Math.max(5, Math.ceil(long / 6)), pts = [];
    for (let i = 0; i <= m; i++) { const u = i / m, p = at(u, {}); p.y = lerp(y0, land, smoothstep(0.05, 0.9, u)); p.w = i === m ? 9 : i === m - 1 ? 5 : 1.6; pts.push(p); }
    const eye = leg.at(s - 55, 0, {}), look = rng.weighted(BY_REGION[leg.spec.region]), prize = rng.weighted(PRIZES);
    const dir = Math.atan2(x1 - pts[m - 2].x, z1 - pts[m - 2].z), dx = Math.sin(dir), dz = Math.cos(dir);
    leg.trails.push({ s, pts, eye: { x: eye.x, z: eye.z }, x: x1 + dx * 7, z: z1 + dz * 7 });
    leg.detour = { s, side, x: x1, z: z1, prize, look, pts };
    // coins, the first one right beside the road
    const count = clamp(Math.round(long / 10), 5, 9), put = (kind, u, o) => {
      at(u, Q); const f = u * m, i = Math.min(m - 1, f | 0), y = lerp(pts[i].y, pts[i + 1].y, f - i);
      let b = 1e9, j = 0; for (let q = 0; q < leg.n; q++) { const ax = leg.x[q] - Q.x, az = leg.z[q] - Q.z, d = ax * ax + az * az; if (d < b) { b = d; j = q; } }
      const hx = Math.sin(leg.h[j]), hz = Math.cos(leg.h[j]), ex = Q.x - leg.x[j], ez = Q.z - leg.z[j];
      return makeThing(leg, kind, 'treat', { s: j * leg.step + ex * hx + ez * hz, d: ez * hx - ex * hz, x: Q.x, y, z: Q.z, heading: dir }, o);
    };
    for (let i = 0; i < count; i++) put('coin', lerp(3.2 / long, 0.86, i / (count - 1)), { data: i ? { detour: true } : { detour: true, first: true } });
    put(prize, 1, { data: { detour: true, side } });
    for (const [kind, right, on, scale, turn] of LOOKS[look]) leg.furniture.push({
      kind, x: x1 + dx * on - dz * right, z: z1 + dz * on + dx * right, rot: dir + Math.PI + turn, scale, tint: rng.next(), e: 12, long: kind === 'wall', big: true, keep: true,
    });
    return;
  }
}
