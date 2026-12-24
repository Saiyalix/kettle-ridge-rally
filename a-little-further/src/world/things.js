// What is on and beside the road: trouble, treats, people, ramps, animals and slow traffic. Owner: tracks.
//
// Placing rules: nothing in the 80 m around the start, a fork or a stop; trouble is seen in time (not just behind a crest or in a
// blind bend) and always leaves 2 m or more of road free (mud, puddles and ice too; only a ford goes right across, and that you ride through).
//
// Thing fields beyond the contract:
//   lift     metres the thing floats above y (coins over a ramp), else 0
//   solids   for solid things: the circles you can hit
//   data     pothole, mud, puddle, ice, sand : { len, wide }  half length along and half width across the road (an oval)
//            ford    : { len, level, stream }  half length along the road; goes right across; level = the water
//            branch  : { len }  metres, lies across; ridden over as a 7 cm hump      log : { len }  solid
//            ramp    : { up, top, down, wide, high }  see rampHeight        photo : { side }
//            sheep, cow : { state: 'graze' | 'walk' | 'flee' }       tractor, camper : { len }
//            meet    : { id, side, park:{ x, z, heading } }
//   extra kind 'sand' = a drift of sand on the road (Coast, Red Canyon).

import { clamp, lerp, smoothstep, Rng, mixSeed, approach, wrapAngle } from '../core/math.js';

const TREATS = ['can', 'tools', 'parcel'];

// ---------------------------------------------------------------- shapes that change the height

// A ramp of packed earth. along: metres from its middle (+ = further down the road), across: metres right of its middle.
export function rampHeight(t, along, across) {
  const D = t.data, a = along + (D.up + D.top + D.down) / 2, c = Math.abs(across);
  if (a <= 0 || a >= D.up + D.top + D.down || c >= D.wide / 2 + 1.1) return 0;
  const side = c < D.wide / 2 ? 1 : 1 - smoothstep(0, 1.1, c - D.wide / 2);
  const u = a / D.up;
  const h = a < D.up ? u * u * (1.35 - 0.35 * u) : a < D.up + D.top ? 1 : 1 - smoothstep(0, 1, (a - D.up - D.top) / D.down);
  return D.high * h * side;
}
export function bumpHeight(t, x, z) {
  const dx = x - t.x, dz = z - t.z, reach = t.data.reach;
  if (dx > reach || dx < -reach || dz > reach || dz < -reach) return 0;
  const sn = t.data.sin, cs = t.data.cos, al = dx * sn + dz * cs, ac = dz * sn - dx * cs;
  if (t.kind === 'ramp') return rampHeight(t, al, ac);
  if (t.kind === 'pothole') { const q = (al * al) / (t.data.len * t.data.len) + (ac * ac) / (t.data.wide * t.data.wide); return q >= 1 ? 0 : -0.09 * (1 - q) * (1 - q); }
  const q = al * al / 0.12, e = Math.abs(ac) - t.data.len / 2;       // branch
  return q >= 1 || e >= 0 || t.gone ? 0 : 0.07 * (1 - q) * (1 - q) * Math.min(1, -e * 3);
}
export function inPatch(t, x, z) {
  const dx = x - t.x, dz = z - t.z, sn = t.data.sin, cs = t.data.cos, al = (dx * sn + dz * cs) / t.data.len;
  if (t.kind === 'ford') return al > -1 && al < 1;
  const ac = (dz * sn - dx * cs) / t.data.wide; return al * al + ac * ac < 1;
}

// ---------------------------------------------------------------- placing

const RADIUS = { rock: 0.42, branch: 0.6, log: 0.32, pothole: 0.5, mud: 2, puddle: 1.5, ice: 2, sand: 2, ford: 5, sheep: 0.45, cow: 0.75, cone: 0.2, barrier: 0.9, tractor: 1.1,
  camper: 1.1, coin: 1.5, can: 1.6, tools: 1.6, parcel: 1.6, photo: 4.5, meet: 0.4, ramp: 3 };

// One thing at p { s, d, x, y, z, heading }, added to its leg.
export function makeThing(leg, kind, group, p, o = {}) {
  const t = {
    id: `${leg.id}:${leg.things.length}`, kind, group, leg, s: p.s, d: p.d, x: p.x, y: p.y, z: p.z, heading: p.heading, r: o.r ?? RADIUS[kind] ?? 1, scale: o.scale ?? 1,
    solid: !!o.solid, gone: false, v: 0, lift: o.lift || 0, solids: null, data: o.data || {},
  };
  const sn = t.data.sin = Math.sin(t.heading), cs = t.data.cos = Math.cos(t.heading);
  if (t.solid) t.solids = o.circles ? o.circles.map(([al, ac, r]) => ({ x: t.x + sn * al - cs * ac, z: t.z + cs * al + sn * ac, r, kind, ref: t, al, ac })) : [{ x: t.x, z: t.z, r: t.r, kind, ref: t, al: 0, ac: 0 }];
  leg.things.push(t); return t;
}
// In order along the road, and the short lists everyone uses.
export function sortThings(leg) {
  leg.things.sort((a, b) => a.s - b.s);
  leg.solidThings = leg.things.filter(t => t.solid); leg.movers = leg.things.filter(t => t.group === 'mover'); leg.treats = leg.things.filter(t => t.group === 'treat');
}
// The road behind has been taken away: barriers and cones across it, a few metres before it ends. You can always go round over the grass.
export function closeRoad(leg, height) {
  leg.closed = true; const w = leg.w[3], len = w - 0.25, circles = []; for (let q = -len / 2 + 0.35; q <= len / 2 - 0.34; q += 0.6) circles.push([0, q, 0.36]);
  const put = (kind, s, d, o) => { const p = leg.at(s, d); p.s = s; p.d = d; const t = makeThing(leg, kind, 'closed', p, o); t.y = height(t.x, t.z); };
  for (const side of [-1, 1]) put('barrier', 15, side * w / 2, { solid: true, circles: circles.map(c => c.slice()), data: { len, closed: true } });
  for (let i = -2; i <= 2; i++) put('cone', 24 - Math.abs(i) * 1.6, i * w * 0.42, { r: 0.2, data: { closed: true } });
  sortThings(leg);
}

// Everything of one leg. Called before the ground is shaped: a ford lowers the road a little.
export function placeThings(leg, seed) {
  const spec = leg.spec, rng = new Rng(mixSeed(seed, 404)), out = leg.things;
  const S0 = (leg.runUp || 0) + (leg.prev ? 150 : 95), S1 = leg.stop.s - 92, span = S1 - S0;
  const amount = clamp(spec.amount ?? 0.4, 0, 1), used = leg.used, gaps = [];
  const hw = s => leg.w[clamp(Math.round(s / leg.step), 0, leg.n - 1)];
  const k = s => leg.k[clamp(Math.round(s / leg.step), 0, leg.n - 1)];
  const y = s => { const f = clamp(s / leg.step, 0, leg.n - 1.001), i = f | 0; return lerp(leg.y[i], leg.y[i + 1], f - i); };
  const bend = (a, b) => { let m = 0; for (let s = a; s <= b; s += leg.step) m = Math.max(m, Math.abs(k(s))); return m; };
  const free = (a, b, pad = 0) => a >= S0 && b <= S1 && !used.some(u => a - pad < u[1] && b + pad > u[0]);
  const bendAt = s => k(s), head = s => leg.h[clamp(Math.round(s / leg.step), 0, leg.n - 1)];
  // Can a rider see something 25 cm high at s in time to stop, at the top speed of this road? Not behind a crest, not round a corner.
  let far = clamp(leg.pace.sight, 70, 125);
  const seen = s => {
    if (Math.abs(head(s) - head(s - far)) * far > 84) return false;     // the straight line to it stays within about 10 m of the road
    for (const back of [far, Math.max(75, far * 0.75), 65, 45]) {
      const e = y(s - back) + 1.5, t = y(s) + 0.25;
      for (let q = back - 4; q > 3; q -= 4) if (y(s - q) + 0.02 > lerp(t, e, q / back)) return false;
    }
    return bend(s - 55, s + 4) < 1 / 36;
  };
  const add = (kind, group, s, d, o = {}) => {
    const p = leg.at(s, d); p.s = s; p.d = d; p.heading += o.turn || 0; return makeThing(leg, kind, group, p, o);
  };
  const patch = (kind, s, d, len, wide) => { const t = add(kind, 'trouble', s, d, { r: Math.max(len, wide), data: { len, wide, reach: Math.hypot(len, wide) + 0.1 } }); leg.patches.push(t); return t; };
  const bump = (kind, group, s, d, o) => { const t = add(kind, group, s, d, o); leg.bumps.push(t); return t; };
  // a spot for something `len` long; tries hard, may give up
  const spot = (len, pad, test = seen, from = S0, to = S1) => {
    const want = far; let got = null;
    for (let t = 0; t < 44 && got === null; t++) { if (t === 28) far = Math.max(70, want * 0.8); const s = rng.range(from + len / 2, to - len / 2); if (free(s - len / 2, s + len / 2, pad) && test(s - len / 2) && (test !== seen || len < 6 || (seen(s) && seen(s + len / 2)))) got = s; }
    far = want; return got;
  };
  const take = (s, len) => used.push([s - len / 2, s + len / 2]);

  for (const b of leg.bends) used.push([b.s0 - (b.brake ? 24 : 6), b.s1 + 6]);     // a bend that asks something is enough by itself
  for (const f of leg.features) {                                    // nothing to look away for on a causeway; room to see from a view
    if (f.type === 'causeway') used.push([f.s0 - 12, f.s1 + 12]);
    if (f.type === 'view') { const m = (f.s0 + f.s1) / 2, d = 60; leg.clear.push({ s0: m - 45, s1: m + 85, side: leg.sea || (bendAt(m) > 0 ? -1 : 1), d }); }
  }

  // 1. ford: at the bottom of a dip, on a straight bit
  const tags = (spec.trouble || []).slice();
  if (tags.includes('ford') && amount > 0) {
    let best = null, bv = -1e9;
    for (let s = S0 + 60; s < S1 - 60; s += 8) {
      if (bend(s - 45, s + 30) > 1 / 90) continue;
      if (Math.max(Math.abs(y(s) - y(s - 20)), Math.abs(y(s) - y(s + 20))) > 20 * 0.055) continue;
      const v = (y(s - 40) + y(s + 40)) / 2 - y(s) + rng.next() * 0.4 - Math.abs(y(s + 10) - y(s - 10)) * 1.5; if (v > bv) { bv = v; best = s; }
    }
    if (best !== null) makeFord(leg, best, rng, add, used);
  }

  // 2. people by the road: a small flat lay-by
  for (const id of spec.meets || []) {
    let s = null;
    for (let t = 0; t < 40 && s === null; t++) { const c = rng.range(S0 + 40, S1 - 40); if (free(c - 16, c + 16, 40) && bend(c - 70, c + 14) < 1 / 90 && Math.abs(y(c + 8) - y(c - 8)) < 16 * 0.05) s = c; }
    if (s === null) s = spot(32, 12, () => true); if (s === null) continue;
    take(s, 32);
    const side = leg.sea && rng.chance(0.6) ? leg.sea : rng.sign(), w = hw(s), a = leg.at(s, 0), g = (y(s + 6) - y(s - 6)) / 12;
    const c = leg.at(s, side * (w + 3.2)), park = leg.at(s - 4, side * (w + 1.6));
    leg.pads.push({ s, x: c.x, z: c.z, y: a.y - 0.05, g, sin: Math.sin(a.heading), cos: Math.cos(a.heading), hl: 7, hw: 3.4, side, ground: 'gravel', kind: 'meet' });
    const t = add('meet', 'meet', s, side * (w + 4), { data: { id, side, park: { x: park.x, z: park.z, heading: a.heading } } });
    t.heading = a.heading + side * Math.PI / 2;                      // looks at the road
    leg.clear.push({ s0: s - 30, s1: s + 16, side, d: w + 11 });
  }

  // 3. fun: ramps, half on the road or on the grass beside it, with a straight run
  const ramps = [];
  for (let q = 0; q < (spec.treats?.ramp || 0); q++) {
    let s = null;
    for (let t = 0; t < 50 && s === null; t++) { const c = rng.range(S0 + 30, S1 - 80); if (free(c - 14, c + 60, 25) && bend(c - 50, c + 60) < 1 / 170 && seen(c)) s = c; }
    if (s === null) continue;
    used.push([s - 14, s + 60]);
    const w = hw(s), side = rng.sign(), on = w > 2.9 && rng.chance(0.55), d = side * (on ? w - 1.05 : w + 2.6);
    const high = rng.range(0.75, 1.05), D = { up: 8.5, top: 0.8, down: 6, wide: on ? 2.1 : 2.8, high };
    D.reach = Math.hypot(8, 3) + 0.5;
    const t = bump('ramp', 'fun', s, d, { data: D }); ramps.push(t); t.onRoad = on;
    leg.clear.push({ s0: s - 35, s1: s + 70, side, d: w + 9 });
  }

  // 4. trouble, at an easy rhythm
  const kinds = tags.filter(t => t !== 'ford');
  const count = kinds.length ? Math.round(span / 1000 * lerp(2.2, 8, amount) * (amount > 0 ? 1 : 0)) : 0;
  const bag = []; const seenTag = {}, most = { tractor: 1 + (span > 2200 ? 1 : 0), works: 2, sheep: 3, cows: 2 };
  // the slow ones first: they need the most room
  const order = []; for (let i = 0; i < count; i++) { if (!bag.length) bag.push(...rng.shuffle(kinds)); let t = bag.pop(); if ((seenTag[t] || 0) >= (most[t] ?? 99)) t = rng.pick(kinds); if ((seenTag[t] || 0) >= (most[t] ?? 99)) continue; seenTag[t] = (seenTag[t] || 0) + 1; order.push(t); }
  const big = t => (t === 'tractor' ? 3 : t === 'works' ? 2 : t === 'sheep' || t === 'cows' ? 1 : 0);
  order.sort((a, b) => big(b) - big(a));
  for (const tag of order) placeTrouble(tag);

  function placeTrouble(tag) {
    if (tag === 'tractor') {
      const len = Math.min(240, span * 0.22), clearRun = s => seen(s) && bend(s - 60, s + 10) < 1 / 50, s = spot(len, 6, clearRun) ?? spot(len * 0.7, 6, clearRun) ?? spot(len * 0.7, 6, clearRun); if (s === null) return;
      take(s, len); const s0 = s - len / 2 * 0.7, camper = rng.chance(0.35), w = hw(s0), dr = Math.min(w * 0.5, w - 1.25);
      const t = add(camper ? 'camper' : 'tractor', 'mover', s0, dr, { solid: true, circles: camper ? [[-2, 0, 1.05], [0, 0, 1.05], [2, 0, 1.05]] : [[-1, 0, 1], [0.8, 0, 0.9]],
        data: { len: camper ? 6 : 3.8, speed: camper ? rng.range(9.5, 11.5) : rng.range(6.2, 7.8), lane: dr, end: s + len / 2 * 0.7, going: false } });
      leg.clear.push({ s0: s + len / 2 * 0.7 - 10, s1: s + len / 2 * 0.7 + 34, side: 1, d: w + 8 }); t.data.wide = 1.1; return;
    }
    if (tag === 'sheep' || tag === 'cows') {
      const s = spot(26, 45, s => seen(s) && bend(s - 60, s + 26) < 1 / 55); if (s === null) return; take(s, 26);
      const kind = tag === 'cows' ? 'cow' : 'sheep', m = kind === 'cow' ? rng.int(1, 3) : rng.int(3, 6), w = hw(s), home = rng.sign();
      for (let i = 0; i < m; i++) {
        const on = i < (kind === 'cow' ? 1 : 2), d = on ? home * rng.range(0, w * 0.8) : home * (w + rng.range(1.5, 6));
        const t = add(kind, 'mover', s + (i - (m - 1) / 2) * rng.range(3, 4.6), d, { solid: true, turn: rng.range(-2, 2), data: { state: on ? 'walk' : 'graze', to: -home * (w + rng.range(2, 5)), wait: rng.range(1, 8), rng: new Rng(mixSeed(seed, 77, out.length)), pace: kind === 'cow' ? 0.8 : 1 } });
        t.scale = rng.range(0.9, 1.12);
      }
      leg.clear.push({ s0: s - 34, s1: s + 22, side: 1, d: w + 9 }, { s0: s - 34, s1: s + 22, side: -1, d: w + 9 }); return;
    }
    if (tag === 'works') {
      const s = spot(34, 40, s => seen(s) && bend(s - 60, s + 34) < 1 / 70); if (s === null) return; take(s, 34);
      const w = hw(s), side = rng.sign(), inner = 2.7 - w;            // closed: from here to the road's edge on that side
      for (let i = 0; i <= 3; i++) add('cone', 'trouble', s - 17 + i * 3.4, side * lerp(w - 0.2, inner + 0.15, i / 3), { r: 0.2 });
      add('barrier', 'trouble', s - 4, side * (inner + w) / 2, { solid: true, circles: w - inner > 1.7 ? [[0, -0.5, 0.42], [0, 0.5, 0.42]] : [[0, 0, 0.5]], data: { len: Math.max(1.2, w - inner - 0.3) } });
      for (let i = 1; i <= 5; i++) add('cone', 'trouble', s - 4 + i * 3.8, side * (inner + 0.15), { r: 0.2 });
      patch('sand', s + 6, side * (inner + w) / 2 + side * 0.2, 7, Math.max(0.6, (w - inner) / 2 - 0.3));
      gaps.push({ s0: s - 20, s1: s + 18, d: -side * (w - 1.35) }); return;
    }
    if (tag === 'potholes') {
      const len = rng.range(14, 30), s = spot(len, 32); if (s === null) return; take(s, len);
      const w = hw(s), m = rng.int(3, 6), lane = rng.sign();          // one side of the road is clean
      for (let i = 0; i < m; i++) {
        const wide = rng.range(0.3, 0.6), L = wide * rng.range(0.9, 1.4);
        bump('pothole', 'trouble', s + ((i + rng.range(0.2, 0.8)) / m - 0.5) * len, lane * rng.range(-w + 2.3 + wide, w - 0.4), { r: wide, turn: rng.range(-0.4, 0.4), data: { len: L, wide, reach: L + 0.1 } });
      }
      gaps.push({ s0: s - len / 2, s1: s + len / 2, d: -lane * (w - 1.1) }); return;
    }
    if (tag === 'rocks') {
      const len = rng.range(4, 14), s = spot(len, 38); if (s === null) return; take(s, len);
      const w = hw(s), side = rng.sign(), m = rng.int(1, 3);
      for (let i = 0; i < m; i++) { const r = rng.range(0.28, 0.5); add('rock', 'trouble', s + (m > 1 ? (i / (m - 1) - 0.5) : 0) * len, side * rng.range(-w + 2.4 + r, w - 0.2), { r, solid: true, scale: r / 0.42, turn: rng.range(0, 6) }); }
      gaps.push({ s0: s - len / 2, s1: s + len / 2, d: -side * (w - 1.15) }); return;
    }
    if (tag === 'branches') {
      const s = spot(8, 38); if (s === null) return; take(s, 8);
      const w = hw(s), side = rng.sign();
      if (rng.chance(0.5)) {                                          // a log over part of the road
        const L = Math.min(2 * w - 2.5, rng.range(2.2, 3.8)), d = side * (w - L / 2 + 0.3), c = []; for (let q = -L / 2 + 0.3; q <= L / 2 - 0.29; q += 0.5) c.push([0, q, 0.3]);
        add('log', 'trouble', s, d, { solid: true, circles: c, data: { len: L } });
        gaps.push({ s0: s - 4, s1: s + 4, d: -side * (w - 1.1) });
      } else for (let i = 0, m = rng.int(1, 3); i < m; i++) {
        const L = rng.range(1.6, Math.min(3, 2 * w - 2.2)); bump('branch', 'trouble', s + (i - (m - 1) / 2) * 5, side * (i % 2 ? -1 : 1) * (w - L / 2 - 0.1), { turn: rng.range(-0.35, 0.35), data: { len: L, reach: L / 2 + 0.6 } });
      }
      return;
    }
    // mud, puddles, ice, sand: ovals on the road, 2 m or more left free on one side
    const kind = tag === 'puddles' ? 'puddle' : tag, m = kind === 'puddle' ? rng.int(2, 4) : rng.int(1, 2), each = kind === 'puddle' ? 7 : 15, len = m * each;
    if (!RADIUS[kind]) return;
    const s = spot(len, 30); if (s === null) return; take(s, len);
    const w = hw(s); let side = rng.sign();
    for (let i = 0; i < m; i++) {
      const L = kind === 'puddle' ? rng.range(1.2, 2.8) : rng.range(4, 7), max = w - 1.05, wide = kind === 'puddle' ? rng.range(0.7, 1.4) : rng.range(max * 0.7, max);
      patch(kind, s + (i - (m - 1) / 2) * each, side * (w - wide + 0.05), L, wide); if (kind === 'puddle') side = -side;
    }
    if (kind !== 'puddle') gaps.push({ s0: s - len / 2, s1: s + len / 2, d: -side * (w - 1.05) });
  }

  // a little drift of sand now and then where there is sand about
  if ((spec.region === 'canyon' || spec.region === 'coast') && spec.road !== 'sand' && !tags.includes('sand')) for (let q = 0; q < Math.round(span / 900); q++) if (rng.chance(0.6)) placeTrouble('sand');

  // 5. treats
  const coin = (s, d, lift = 0) => { const t = add('coin', 'treat', s, d, { lift }); if (Math.abs(d) > hw(s)) t.offRoad = true; return t; };
  let coins = spec.treats?.coin || 0;
  for (const t of ramps) {                                           // over the ramp: up, through the air, down
    if (coins < 5) break; coins -= 5;
    for (const [ds, lift] of [[-7, 0], [6.5, 1.0], [11.5, 1.45], [16.5, 1.1], [22, 0.2]]) coin(t.s + ds, t.d * (ds > 12 && !t.onRoad ? 0.9 : 1), lift);
  }
  for (const g of rng.shuffle(gaps)) {                               // the safe way round trouble
    if (coins < 4 || !rng.chance(0.55)) continue;
    const m = Math.min(coins, rng.int(4, 6)), mid = (g.s0 + g.s1) / 2, st = Math.max(5, (g.s1 - g.s0 + 10) / (m - 1)); coins -= m;
    for (let i = 0; i < m; i++) { const q = i / (m - 1) * 2 - 1, s = mid + (i - (m - 1) / 2) * st; coin(s, g.d * lerp(1, 0.35, smoothstep(0.55, 1.05, Math.abs(q)))); }
  }
  for (let guard = 0; coins > 0 && guard < 60; guard++) {            // lines along a nice line through the bends
    const m = coins < 4 ? coins : Math.min(coins, rng.int(4, 8)), len = m * 6;
    const s = spot(len, guard > 30 ? 4 : 18, () => true); if (s === null) continue;
    take(s, len); coins -= m;
    const w = hw(s), weave = rng.chance(0.5) ? rng.range(0.4, 0.7) * w * rng.sign() : 0, ph = rng.range(0, 3);
    for (let i = 0; i < m; i++) {
      const q = s + (i - (m - 1) / 2) * 6, kk = k(q), turn = clamp(kk * 45, -0.72, 0.72) * w;   // inside of the bend
      coin(q, Math.abs(kk) > 1 / 260 ? turn : lerp(turn, weave * Math.sin(ph + i * 0.75), 1 - Math.abs(kk) * 260));
    }
  }
  for (const kind of TREATS) for (let q = 0; q < (spec.treats?.[kind] || 0); q++) {
    const s = spot(8, 22, () => true) ?? spot(4, 3, () => true); if (s === null) continue; take(s, 8);
    const w = hw(s), off = rng.chance(kind === 'parcel' ? 0.5 : 0.25), side = rng.sign();
    add(kind, 'treat', s, off ? side * (w + rng.range(1.5, 3.5)) : rng.range(-0.6, 0.6) * w);
    if (off) leg.clear.push({ s0: s - 30, s1: s + 8, side, d: w + 8 });
  }
  for (let q = 0; q < (spec.treats?.photo || 0); q++) {
    const v = leg.features.find(f => f.type === 'view'), vs = v ? (v.s0 + v.s1) / 2 + 6 : 0;
    const s = q === 0 && v && free(vs - 8, vs + 8, 6) ? vs : spot(16, 20, c => bend(c, c + 16) < 1 / 90) ?? spot(8, 3, () => true); if (s === null) continue; take(s, 16);
    const side = leg.sea || (s === vs ? (bendAt(s) > 0 ? -1 : 1) : leg.tilt ? -Math.sign(leg.tilt) : rng.sign()), w = hw(s);      // on the side with the view
    add('photo', 'treat', s, side * (w + 2), { data: { side } });
    leg.clear.push({ s0: s - 25, s1: s + 45, side, d: 70 });
  }
  leg.pads.forEach(p => { if (p.s === undefined) p.s = leg.stop.s; });
  sortThings(leg);
}

function makeFord(leg, s, rng, add, used) {
  used.push([s - 34, s + 34]);
  for (let i = 1; i < leg.n - 1; i++) { const q = Math.abs(i * leg.step - s); if (q < 20) { const c = Math.cos(q / 20 * Math.PI / 2); leg.y[i] -= 0.55 * c * c; } }
  const a = leg.at(s, 0), level = a.y + 0.17, len = 6.2;
  const t = add('ford', 'trouble', s, 0, { r: len, data: { len, wide: leg.at(s, 0).w + 3, level, reach: Math.hypot(len, 9) } });
  leg.patches.push(t);
  // the stream: from the left to the right or the other way, winding, 90 m or so on both sides. Water levels are set when the land is known.
  const flow = rng.sign(), pts = []; let bend = rng.range(-0.3, 0.3);
  const left = [], right = [];
  for (const side of [-1, 1]) {
    let p = leg.at(s, side * 0), h = a.heading - side * Math.PI / 2 + bend * side, x = p.x, z = p.z, turn = 0;
    for (let i = 0; i < 9; i++) { (side < 0 ? left : right).push({ x, z, y: level, w: i < 2 ? 3.4 : lerp(3.2, 1.6, (i - 1) / 8), far: i * 11 }); if (i > 0) { turn = clamp(turn + rng.range(-0.25, 0.25), -0.35, 0.35); h += turn; } x += Math.sin(h) * 11; z += Math.cos(h) * 11; }
  }
  for (let i = left.length - 1; i > 0; i--) pts.push(left[i]);
  pts.push(...right);
  const w = { type: 'stream', leg, s, pts, ford: t, flow, level };
  t.data.stream = w; leg.waters.push(w);
}

// ---------------------------------------------------------------- every step: collecting, animals, slow traffic

export function updateThings(route, dt, bike, events) {
  const cur = route.current, near = route.near;
  for (const leg of route.legs) {
    if (leg !== cur && leg !== cur.prev && leg.prev !== cur) continue;
    for (const t of leg.treats) {
      if (t.gone) continue;
      const dx = t.x - bike.x, dz = t.z - bike.z;
      if (dx * dx + dz * dz < t.r * t.r && Math.abs(bike.y + 0.7 - (t.y + t.lift + 0.5)) < 1.7) { t.gone = true; events.push({ type: 'take', thing: t }); }
    }
    for (const t of leg.movers) {
      const dx = t.x - bike.x, dz = t.z - bike.z, dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 260) continue;
      if (t.data.lane !== undefined) drive(route, leg, t, dt, dist); else graze(route, leg, t, dt, bike, dist, near, events);
    }
  }
}

function place(route, leg, t) {
  const p = leg.at(t.s, t.d, P); t.x = p.x; t.z = p.z; t.y = route.height(p.x, p.z);
  const sn = Math.sin(t.heading), cs = Math.cos(t.heading);
  for (const c of t.solids) { c.x = t.x + sn * c.al - cs * c.ac; c.z = t.z + cs * c.al + sn * c.ac; }
}
const P = {};

function drive(route, leg, t, dt, dist) {
  const D = t.data;
  if (!D.going) { if (dist < 170) D.going = true; else return; }
  if (D.parked) return;
  const over = t.s - D.end;                                          // past its turn: pull off onto the grass and stop
  const want = over < 0 ? D.speed : Math.max(0, D.speed * (1 - over / 24));
  t.v = approach(t.v, want, 2.2 * dt); if (over > 4 && t.v < 0.4) { t.v = 0; D.parked = true; }
  t.s += t.v * dt;
  const lane = over < 0 ? D.lane : leg.w[Math.min(leg.n - 1, Math.round(t.s / leg.step))] + 2.4, old = t.d;
  t.d = approach(t.d, lane, Math.min(1.6, t.v * 0.3) * dt);
  t.heading = leg.at(t.s, 0, P).heading - (t.v > 0.3 ? Math.atan2((t.d - old) / Math.max(dt, 1e-6), t.v) : 0);
  place(route, leg, t);
}

function graze(route, leg, t, dt, bike, dist, near, events) {
  const D = t.data, w = leg.w[clamp(Math.round(t.s / leg.step), 0, leg.n - 1)], cow = t.kind === 'cow';
  const closing = dist < 260 ? ((t.x - bike.x) * Math.sin(bike.heading) + (t.z - bike.z) * Math.cos(bike.heading)) > -2 : false;
  const scare = Math.max(cow ? 30 : 24, (bike.speed || 0) * (cow ? 2.7 : 1.9));
  const inWay = Math.abs(t.d) < w + 1.6;
  if (inWay && D.state !== 'flee' && ((closing && dist < scare && bike.speed > 1) || (bike.horn && dist < 75))) {
    const bd = near.leg === leg ? near.d : 0;                        // away from the bike's line, else the short way off
    let to = Math.abs(t.d - bd) > 0.7 ? Math.sign(t.d - bd) : Math.sign(t.d || 1);
    if (Math.abs(to * (w + 2) - t.d) > w + 3.2) to = -to;            // too far to run: the near side it is
    D.state = 'flee'; D.to = to * (w + 2.2 + D.rng.next() * 2); events.push({ type: 'scare', thing: t });
  }
  let v = 0;
  if (D.state === 'flee') { v = cow ? 2.9 : 4.4; if (Math.abs(t.d - D.to) < 0.2) { D.state = 'graze'; D.wait = 6 + D.rng.next() * 10; v = 0; } }
  else if (D.state === 'walk') { v = 0.75 * D.pace; if (Math.abs(t.d - D.to) < 0.2) { D.state = 'graze'; D.wait = 5 + D.rng.next() * 14; v = 0; } }
  else {
    D.wait -= dt;
    if (D.wait <= 0) { if (dist > 65 && dist < 240) { D.state = 'walk'; D.to = -Math.sign(t.d || 1) * (w + 1.8 + D.rng.next() * 4); } else D.wait = 3; }
  }
  t.v = approach(t.v, v, (v > t.v ? 14 : 5) * dt);
  if (t.v > 0.02) {
    t.d = approach(t.d, D.to, t.v * dt);
    const want = leg.at(t.s, 0, P).heading - Math.sign(D.to - t.d || 1) * Math.PI / 2;
    t.heading += clamp(wrapAngle(want - t.heading), -5 * dt, 5 * dt);
    place(route, leg, t);
  }
}
