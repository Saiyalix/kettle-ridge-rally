// The endless road, without a browser. Half on the roads players get, half on the wildest the game could make.
import { Checks, newRoute, REGIONS, Rng } from './lib/world.js';
import { RELIEF, RELIEF_GLSL, relief } from '../src/world/relief.js';

const TAG = { rock: 'rocks', branch: 'branches', log: 'branches', pothole: 'potholes', mud: 'mud', puddle: 'puddles', ice: 'ice', ford: 'ford', sheep: 'sheep', cow: 'cows', cone: 'works', barrier: 'works', tractor: 'tractor', camper: 'tractor' };

export default async function ({ expected: E, part, parts }) {
  const c = new Checks(), X = E.route, bad = {}, note = (k, m) => (bad[k] ||= []).push(m), st = { grade: 0, minR: 1e9, onStep: 0, offStep: 0, slow: [], ground: [], bump: 0, quick: 0, dips: 0, push: 0, gap: 99, legs: 0, forkGap: 1e9, sightOk: 0, sightAll: 0 }, made = {};
  const now = () => performance.now();
  for (let q = 0; q < X.seeds; q++) {
    if (parts && q % parts !== part) continue;
    const seed = X.firstSeed + q, real = q % 2 === 0, prints = [];
    for (let rep = 0; rep < (q < 2 * (parts || 1) ? 2 : 1); rep++) {
      const rng = new Rng(seed * 3 + 5), pick = new Rng(seed + 99), r = newRoute(seed, real); let leg = r.current, s = 120, n = 0, print = 0; const solids = [], tag = l => `${real ? 'seed' : 'wild'} ${seed}, road ${l.id} ${l.spec.region}`;
      const seen = l => { if (rep) return; st.legs++; checkLine(l, tag(l), st, note, made); checkThings(l, tag(l), st, note, X); if (l.next) forkOk(l); };
      const forkOk = l => {
        const [L, R] = l.next, at = (g, s) => g.at(s, 0, {}), end = l.at(l.length, 0, {}), side = p => (p.z - end.z) * Math.sin(end.heading) - (p.x - end.x) * Math.cos(end.heading);
        const a = at(L, 90), b = at(R, 90); if (!(side(a) < side(b))) note('sides', `${tag(l)}: left and right swapped`);
        if (Math.hypot(at(L, 0).x - end.x, at(L, 0).z - end.z) > 0.5 || Math.hypot(at(R, 0).x - end.x, at(R, 0).z - end.z) > 0.5) note('joint', `${tag(l)}: gap in the road`);
        for (let s = 110; s < Math.min(L.length, R.length); s += 10) { const p = at(L, s); let d = 1e9; for (let t = Math.max(100, s - 120); t < Math.min(R.length, s + 120); t += 5) { const z = at(R, t); d = Math.min(d, Math.hypot(z.x - p.x, z.z - p.z)); } st.forkGap = Math.min(st.forkGap, d); if (d < X.forkGap) { note('part', `${tag(l)}: ${d.toFixed(0)} m apart, ${s} m in`); break; } }
        if (!l.sign || l.sign.left !== L.spec || l.sign.right !== R.spec) note('sign', `${tag(l)}: signpost does not match`);
      };
      r.legs.forEach(seen);
      while (n < X.roads) {
        const a = leg.at(s, 0, {}); let t = now(); const ev = r.update(a.x, a.z), ms = now() - t; if (q > 1 && !rep) st.slow.push(ms);
        for (const e of ev) { if (e.type === 'legAdded') seen(e.leg); if (e.type === 'legEntered' && e.leg !== leg) note('entered', `${tag(leg)}: thinks we are on another road`); }
        if (!r.legs.includes(leg)) { note('gone', tag(leg)); break; }
        if (leg.next && !leg.__f) { leg.__f = 1; if (!rep) forkOk(leg); }
        if (!leg.next && leg.length - s < X.forkAhead) note('late', `${tag(leg)}: no fork yet ${(leg.length - s) | 0} m before the end`);
        const i = Math.round(s / leg.step);
        if (!rep && i % 6 === 0) {                                                  // walk over the ground and feel for steps
          const sn = Math.sin(a.heading), cs = Math.cos(a.heading), o = {}, walk = (x, z, dx, dz, len) => { let h = r.height(x, z); for (let k = 0.25; k <= len; k += 0.25) { const px = x + dx * k, pz = z + dz * k, y = r.height(px, pz), d = Math.abs(y - h); r.locate(px, pz, o); const on = o.dist < o.halfWidth; if (!Number.isFinite(y)) note('nan', tag(leg)); if (!r.thingsNear(px, pz, 10, solids).some(t => t.kind === 'ramp')) { if (on) st.onStep = Math.max(st.onStep, d); else st.offStep = Math.max(st.offStep, d); if (d > (on ? X.stepOnRoad : X.stepOffRoad)) note(on ? 'stepOn' : 'stepOff', `${tag(leg)}, ${o.s | 0} m, ${o.d.toFixed(0)} m aside: ${d.toFixed(2)} m`); } h = y; } };
          const off = rng.range(15, 80); if (i % 18 === 0) walk(a.x + cs * off, a.z - sn * off, -cs, sn, 2 * off);
          const b = leg.at(s, rng.range(-2.2, 2.2), {}); walk(b.x, b.z, sn, cs, 12);
          bumps(r, leg, s, a, st, X, note, tag);
          sight(r, leg, s, st, X, note, tag);
        }
        const cx = Math.floor(a.x / 64), cz = Math.floor(a.z / 64);
        for (const [u, v] of [[0, 0], [1, 1], [-2, 1], [3, 4]]) if (!r.groundReady(cx + u, cz + v)) {
          t = now(); r.groundChunk(cx + u, cz + v); if (q > 1 && !rep) st.ground.push(now() - t); t = now(); const list = r.scatter(cx + u, cz + v); if (q > 1 && !rep) st.ground.push(now() - t);
          if (!rep) for (const it of list) { const o = r.locate(it.x, it.z, {}); if (it.r > 0 && it.kind !== 'pole' && o.dist - o.halfWidth - it.r < X.sceneryClear) note('onroad', `${it.kind} ${(o.dist - o.halfWidth - it.r).toFixed(1)} m from the edge, ${tag(o.leg)}`); }
        }
        print = (print * 31 + Math.round(r.relief(a.x + 1, a.z + 3) * 1e5) + Math.round(r.height(a.x + 7, a.z + 30) * 1000) + r.scatter(cx, cz).length + leg.things.length * 7) | 0;
        s += leg.step; if (s > leg.length) { s -= leg.length; if (!leg.next) break; leg = leg.next[pick.int(0, 1)]; n++; }
      }
      prints.push(print);
    }
    if (prints.length > 1 && prints[0] !== prints[1]) note('same', `seed ${seed}`); (st.prints ||= []).push(prints[0]);
  }
  const top = (a, p) => { a.sort((x, y) => x - y); return a[Math.floor((a.length - 1) * p)] || 0; }, B = k => bad[k] || [];
  c.add('New road and ground are made without a hitch', top(st.slow, 0.9995) < X.maxMs && top(st.ground, 0.9995) < X.maxMs, `slowest piece of road ${top(st.slow, 1).toFixed(0)} ms, of ground ${top(st.ground, 1).toFixed(0)} ms (limit ${X.maxMs}, 1 in 2000 may be the computer's own fault)`);
  c.none('The road surface has no steps', B('stepOn').concat(B('nan')), `biggest ${(st.onStep * 100).toFixed(0)} cm per 25 cm`);
  c.none('The ground beside the road has no steps', B('stepOff'), `biggest ${(st.offStep * 100).toFixed(0)} cm per 25 cm`);
  c.none('No corner is too tight and no bend starts abruptly', B('radius').concat(B('kjump')), `tightest ${st.minR.toFixed(0)} m`);
  c.none('No slope is too steep and no crest too sharp', B('grade').concat(B('crest')), `steepest ${(st.grade * 100).toFixed(0)}%`);
  c.none('Forks part cleanly: no gap, left is left, never back together', B('sides').concat(B('joint'), B('part')), `closest after the split ${st.forkGap.toFixed(0)} m`);
  c.none('The fork is there well before you reach it', B('late').concat(B('gone'), B('entered')), `at least ${X.forkAhead} m ahead`);
  c.none('The signpost tells the truth: region, surface, length, stop and trouble', B('sign').concat(B('truth')), `${st.legs} roads compared`);
  c.none('Everything the sign or the petrol sum counts on is really there (cans, parcels, tools, photo spots)', B('missing'), 'all placed');
  c.none('Trouble always leaves a way past', B('gap'), `narrowest free way ${st.gap.toFixed(1)} m (at least ${X.freeWay})`);
  c.none('Trouble keeps away from the fork, the start and the stop', B('nearstart').concat(B('nearstop')));
  const late = B('sight').length; c.add('Trouble is seen in time', late <= X.lateShare * st.sightAll, `${st.sightAll - late} of ${st.sightAll} visible from ${X.sight} m${late ? `; late: ${B('sight').slice(0, 3).join('; ')}` : ''}`);
  c.none('No tree, wall or house stands on the road', B('onroad'), `${X.sceneryClear} m clear on both sides`);
  { const [off, high] = twoSides(); c.add('Eye and wheel get the same small shape of the ground', off < 1e-6, `shader and springs differ at most ${(off * 1000).toFixed(4)} mm, for ${high.length} kinds of ground`);
    const odd = high.filter(([k, h]) => h < X.relief.low || h > X.relief.high || (k === 'tarmac' && h > X.relief.tarmac)); c.none('The small bumps have the right size', odd.map(([k, h]) => `${k} ${(h * 1000).toFixed(0)} mm`), high.map(([k, h]) => `${k} ${(h * 1000).toFixed(0)}`).join(', ') + ' mm'); }
  c.none('The small bumps never make a step, also where one ground meets another', B('bump'), `biggest ${(st.bump * 1000).toFixed(1)} mm per 2 cm, on the road ${(st.quick * 1000).toFixed(0)} mm in one step of the springs at 100 km/h`);
  c.none('Dips and rollers are soft, and nothing stands in them', B('dip'), `${st.dips} on ${st.legs} roads, hardest push ${st.push.toFixed(1)} m/s² at the speed of the road (a jump needs 9.8)`);
  { const jumps = strays(X.strays, part || 0, parts || 1); c.none('The land never changes under you, also far from any road', jumps, `${X.strays} rides of a minute straight across country`); }
  c.none('Same seed, same trip', B('same')); c.add('Another seed, another trip', new Set(st.prints).size === st.prints.length, `${st.prints.length} seeds, all different`);
  return { checks: c.list, data: { legs: st.legs, made } };
}

// relief.js: the shader text read as JavaScript must give the same as relief(). -> biggest difference, and per kind of ground the biggest height or depth.
function twoSides() {
  const src = RELIEF_GLSL.replace(/const vec4 (\w+) = vec4\(([^)]*)\);/g, (m, k, v) => { const [x, y, z, w] = v.split(','); return `const ${k} = { x: ${x}, y: ${y}, z: ${z}, w: ${w} };`; })
    .replace(/float (\w+)\(([^)]*)\) \{/g, (m, k, v) => `function ${k}(${v.replace(/\b(vec2|vec4|float) /g, '')}) {`).replace(/\bfloat /g, 'let ').replace(/\b(sin|abs|max|exp)\(/g, 'Math.$1(');
  const G = new Function(`${src}; return { reliefAt, R: { ${Object.keys(RELIEF).map(k => `${k}: RELIEF_${k}`)} } };`)(), rng = new Rng(5), high = []; let off = 0;
  for (const k in RELIEF) { let h = 0; for (let i = 0; i < 1500; i++) { const x = rng.range(0, 1024), z = rng.range(0, 1024), a = rng.range(0, 1024), d = rng.range(-3, 3), y = relief(k, x, z, a, d); h = Math.max(h, Math.abs(y)); off = Math.max(off, Math.abs(y - G.reliefAt(G.R[k], { x, y: z }, { x: a, y: d })), Math.abs(y - relief(k, x - 5120, z + 7168, a + 3072, d))); } high.push([k, h]); }
  return [off, high];
}
// Across the road and along it: no steps in the small bumps, and never more in one step of the springs (1/120 s at 100 km/h = 23 cm) than they can follow.
function bumps(r, leg, s, a, st, X, note, tag) {
  const sn = Math.sin(a.heading), cs = Math.cos(a.heading), run = (d, dx, dz, n) => { let x = a.x - cs * d, z = a.z + sn * d, h = r.relief(x, z); const far = []; for (let i = 0; i < n; i++) { x += dx * 0.02; z += dz * 0.02; const y = r.relief(x, z), q = Math.abs(y - h); far.push(y); if (!(q <= st.bump)) st.bump = q; if (!(q < X.relief.step)) note('bump', `${tag(leg)} at ${s | 0} m: ${(q * 1000).toFixed(1)} mm`); h = y; } return far; };
  run(leg.w[0] + 7, cs, -sn, 700); const y = run((s % 5) - 2.5, sn, cs, 300); for (let i = 12; i < y.length; i++) { const q = Math.abs(y[i] - y[i - 12]); if (q > st.quick) st.quick = q; if (!(q < X.relief.quick)) note('bump', `${tag(leg)} at ${s | 0} m: ${(q * 1000).toFixed(0)} mm in one step of the springs`); }
}

// Straight across country at 30 m/s: does making or forgetting a road move the ground here?
function strays(n, part, parts) {
  const out = []; for (let q = part; q < n; q += parts) {
    const r = newRoute(1 + q % 8, false), a = q * 1.05 + 0.2; let x = r.start.x, z = r.start.z;
    for (let i = 0; i < 7200; i++) { const h = r.height(x, z); r.update(x, z); const d = r.height(x, z) - h; if (Math.abs(d) > 0.05) { out.push(`wild ${1 + q % 8}: ${d.toFixed(1)} m after ${(i / 120).toFixed(0)} s, ${r.near.dist | 0} m from the road`); break; } x += Math.sin(a) * 0.25; z += Math.cos(a) * 0.25; }
  }
  return out;
}

function checkLine(l, tag, st, note, made) {
  const lim = REGIONS[l.spec.region].grade;
  for (let i = 1; i < l.n; i++) {
    const k = Math.abs(l.k[i]), g = Math.abs(l.y[i] - l.y[i - 1]) / l.step; st.minR = Math.min(st.minR, 1 / Math.max(k, 1e-6)); st.grade = Math.max(st.grade, g);
    if (k > 1 / 12.5) note('radius', `${tag}: ${(1 / k).toFixed(0)} m`); if (Math.abs(l.k[i] - l.k[i - 1]) > 0.03) note('kjump', `${tag}: sudden bend at ${(i * l.step) | 0} m`); if (g > lim + 0.012) note('grade', `${tag}: ${(g * 100).toFixed(0)}%`);
    if (i > 1 && Math.abs(l.y[i] - 2 * l.y[i - 1] + l.y[i - 2]) / l.step ** 2 > 0.022) note('crest', `${tag} at ${(i * l.step) | 0} m`);
  }
  for (const d of l.dips) {
    const push = 2 * Math.PI ** 2 * d.deep / d.len ** 2 * l.pace.v ** 2, a = d.s - d.len / 2, b = a + d.len * d.n; st.dips++; st.push = Math.max(st.push, push); if (push > 7) note('dip', `${tag} at ${d.s | 0} m: ${push.toFixed(1)} m/s²`);
    for (const t of l.things) if (t.group !== 'mover' && !t.data.detour && t.s > a && t.s < b) note('dip', `${tag}: ${t.kind} in the dip at ${d.s | 0} m`);
  }
  const m = made[l.spec.region] ||= { n: 0, len: 0, things: 0 }; m.n++; m.len += l.length; m.things += l.things.length;
}

function checkThings(l, tag, st, note, X) {
  const s0 = l.spec, count = {}; for (const t of l.things) { count[t.kind] = (count[t.kind] || 0) + 1; const g = TAG[t.kind]; if (g && !s0.trouble.includes(g)) note('truth', `${tag}: ${t.kind} is not on the sign`); }
  if (Math.abs(l.length - s0.length) > 0.06 * s0.length + 20 && l.prev) note('truth', `${tag}: ${l.length | 0} m, the sign says ${s0.length}`); if (l.stop.kind !== s0.stop || l.stop.name !== s0.stopName) note('truth', `${tag}: another stop`);
  for (const k of ['can', 'parcel', 'tools', 'photo']) if ((count[k] || 0) < (s0.treats[k] || 0)) note('missing', `${tag}: ${count[k] || 0} of ${s0.treats[k]} ${k}`);
  const still = l.things.filter(t => t.solid && t.group !== 'mover');
  for (let s = 0; s < l.length; s += 0.5) {
    const a = l.at(s, 0, {}), sn = Math.sin(a.heading), cs = Math.cos(a.heading), iv = [];
    for (const t of still) if (Math.abs(t.s - s) < 12) for (const q of t.solids) { const dx = q.x - a.x, dz = q.z - a.z, al = dx * sn + dz * cs, d = dz * sn - dx * cs, h = q.r * q.r - al * al; if (h > 0 && Math.abs(d) < 8) iv.push([d - Math.sqrt(h), d + Math.sqrt(h)]); }
    if (!iv.length) continue; iv.sort((p, q) => p[0] - q[0]); const w = l.w[Math.min(l.n - 1, Math.round(s / l.step))]; let e = -w, best = 0; for (const [p, q] of iv) { best = Math.max(best, p - e); e = Math.max(e, q); } best = Math.max(best, w - e);
    st.gap = Math.min(st.gap, best); if (best < X.freeWay) note('gap', `${tag} at ${s | 0} m: ${best.toFixed(1)} m`);
  }
  for (const t of l.patches) if (t.kind !== 'ford') { const w = l.at(t.s, 0, {}).w ?? l.w[0], free = Math.max(w + t.d - t.data.wide, w - t.d - t.data.wide); st.gap = Math.min(st.gap, free); if (free < X.freeWay - 0.02) note('gap', `${tag}: ${t.kind} leaves ${free.toFixed(1)} m`); }
  for (const t of l.things) if (t.group === 'trouble' || t.group === 'mover') { if (t.s < (l.prev ? 145 : 200)) note('nearstart', `${tag}: ${t.kind} at ${t.s | 0} m`); if (t.s > l.stop.s - 78) note('nearstop', `${tag}: ${t.kind} ${(l.stop.s - t.s) | 0} m before the stop`); }
}

// From X.sight metres back, on the road, eyes 1.5 m up: is there a straight line to the thing (30 cm high), over the ground and past the scenery?
const eye = [];
function sight(r, leg, s, st, X, note, tag) {
  for (const t of leg.things) {
    if (t.__seen || !['trouble'].includes(t.group) || t.kind === 'cone' || t.s < s + X.sight - 7 || t.s > s + X.sight + 7) continue; t.__seen = true; st.sightAll++;
    const a = leg.at(t.s - X.sight, 0, {}), D = Math.hypot(t.x - a.x, t.z - a.z), y0 = r.height(a.x, a.z) + 1.5, y1 = t.y + 0.3; let hid = '';
    for (let q = 3; q < D - 2 && !hid; q += 2) { const u = q / D, x = a.x + (t.x - a.x) * u, z = a.z + (t.z - a.z) * u, y = y0 + (y1 - y0) * u; if (r.height(x, z) > y + 0.02) hid = 'the ground'; else if (q % 4 === 3) for (const o of r.solidsNear(x, z, eye)) if (!o.ref?.group && o.r > 0.6 && !['fence', 'cactus', 'pole', 'rock'].includes(o.kind) && Math.hypot(o.x - x, o.z - z) < o.r) hid = o.kind; }
    if (hid) note('sight', `${t.kind} hidden by ${hid}, ${tag(leg)} at ${t.s | 0} m`);
  }
}
