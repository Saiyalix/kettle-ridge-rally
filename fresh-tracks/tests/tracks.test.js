// Track generator: every world and kind, many seeds. Fast, always the same for a seed, never broken.
// Pure Node. Owner of the targets: tracks (with qa).

import { generateTrack, RUN_UP, RUN_OUT } from '../src/track/generate.js';
import { makeTrack } from '../src/track/make.js';
import { parseCode } from '../src/track/names.js';
import { makeGround } from '../src/world/ground.js';
import { locate, makeHit } from '../src/track/query.js';
import { WORLDS, WORLD_ORDER } from '../src/world/worlds.js';

const KINDS = ['circuit', 'sprint'];

export default async function ({ expected }) {
  const E = expected.tracks, checks = [], rows = [];
  const add = (name, pass, detail) => checks.push({ name, pass, detail });
  for (const w of WORLD_ORDER) for (const kind of KINDS) {
    const W = WORLDS[w].track, key = `${w} ${kind}`;
    const r = { key, ms: [], fallbacks: 0, lens: [], corners: [], hairpins: [], jumps: [], close: Infinity, sharp: 0, steep: 0, ground: -Infinity, codes: new Set(), ends: Infinity, surfBad: 0 };
    for (let k = 1; k <= E.seeds; k++) {
      const seed = k * 7919 + 13;
      const t0 = performance.now();
      const T = generateTrack(w, kind, seed);
      r.ms.push(performance.now() - t0);
      if (T.fallback) r.fallbacks++;
      r.lens.push(T.stats.length); r.corners.push(T.stats.corners); r.hairpins.push(T.stats.hairpins); r.jumps.push(T.stats.jumps);
      r.codes.add(T.code);
      // same seed, same track
      if (k <= 3) {
        const U = generateTrack(w, kind, seed);
        if (hash(U) !== hash(T)) r.notSame = (r.notSame || 0) + 1;
        const p = parseCode(T.code);
        if (!p || p.world !== w || p.kind !== kind || p.seed !== (seed >>> 0)) r.badCode = (r.badCode || 0) + 1;
      }
      r.close = Math.min(r.close, closestApproach(T) - 2 * T.wall);
      r.sharp = Math.max(r.sharp, maxCurv(T) * W.minRadius);
      r.steep = Math.max(r.steep, steepest(T) - W.maxGrade);
      if (!T.closed) r.ends = Math.min(r.ends, T.startS - RUN_UP * 0.95, T.length - T.finishS - RUN_OUT * 0.95);
      for (const s of T.surfList) if (s !== W.main && s !== W.offroad && !W.patches.some(p => p.surface === s)) r.surfBad++;
      if (k <= E.groundSeeds) r.ground = Math.max(r.ground, groundAboveRoad(T));
    }
    rows.push(r);
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const L = E.length[key];
    add(`${key}: made in under ${E.maxGenMs} ms`, Math.max(...r.ms) <= E.maxGenMs, `slowest ${Math.max(...r.ms).toFixed(0)} ms, average ${avg(r.ms).toFixed(0)} ms (${E.seeds} seeds)`);
    add(`${key}: no fallback tracks`, r.fallbacks <= E.maxFallbacks, `${r.fallbacks} of ${E.seeds}`);
    add(`${key}: length ${L[0]}–${L[1]} m`, Math.min(...r.lens) >= L[0] && Math.max(...r.lens) <= L[1], `${Math.min(...r.lens)}–${Math.max(...r.lens)} m`);
    add(`${key}: never touches itself`, r.close >= E.minGapM, `closest other part of the road: ${r.close.toFixed(1)} m beyond both barriers`);
    add(`${key}: no corner tighter than the world allows`, r.sharp <= 1.02, `tightest = ${(r.sharp * 100).toFixed(0)}% of the limit`);
    add(`${key}: no slope steeper than the world allows`, r.steep <= 0.005, `worst ${(r.steep * 100).toFixed(1)} percentage points over (jumps excluded)`);
    add(`${key}: same seed gives the same track, the code finds it`, !r.notSame && !r.badCode, r.notSame || r.badCode ? `${r.notSame || 0} differ, ${r.badCode || 0} bad codes` : 'ok');
    add(`${key}: every seed is a different track`, r.codes.size === E.seeds, `${r.codes.size} different of ${E.seeds}`);
    add(`${key}: only this world's surfaces`, r.surfBad === 0, r.surfBad ? `${r.surfBad} foreign surfaces` : 'ok');
    add(`${key}: ground stays under the road`, r.ground <= E.groundBelowRoadM, `highest ground in the road corridor: ${r.ground.toFixed(2)} m from the road (${E.groundSeeds} seeds)`);
    if (kind === 'sprint') add(`${key}: room before the start and after the finish`, r.ends >= 0, r.ends >= 0 ? 'ok' : `short by ${(-r.ends).toFixed(1)} m`);
  }
  // the whole "make a track" step (shape + the robot's two test rides), as the game does it
  for (const w of WORLD_ORDER) for (const kind of KINDS) {
    let worst = 0, ok = true, failed = 0;
    const corners = [];
    for (let k = 1; k <= E.makeSeeds; k++) {
      const t0 = performance.now();
      const m = makeTrack(w, kind, k * 104729 + 7);
      worst = Math.max(worst, performance.now() - t0);
      if (!m.track || !m.par || !(m.par.first > 0)) ok = false;
      if (!m.ok) failed++;
      corners.push(m.track.stats.corners);
    }
    const key = `${w} ${kind}`;
    add(`${key}: a whole new track (shape + robot check) in under ${E.maxMakeMs} ms`, worst <= E.maxMakeMs && ok, `slowest ${worst.toFixed(0)} ms${ok ? '' : ', a track came back without a robot time'}`);
    add(`${key}: every track players get passed the robot check`, failed === 0, `${failed} of ${E.makeSeeds} handed out without passing`);
    add(`${key}: at least ${E.minCorners} real corners`, Math.min(...corners) >= E.minCorners, `${Math.min(...corners)}–${Math.max(...corners)}, average ${avg(corners).toFixed(1)} (${E.makeSeeds} tracks)`);
  }
  return { checks, data: rows.map(r => ({ key: r.key, avgMs: avg(r.ms), maxMs: Math.max(...r.ms), len: [Math.min(...r.lens), Math.max(...r.lens)], corners: avg(r.corners), hairpins: avg(r.hairpins), jumps: avg(r.jumps), gap: r.close, ground: r.ground })) };
}

function avg(a) { return a.reduce((x, y) => x + y, 0) / a.length; }

function hash(T) {
  let h = 2166136261;
  for (const arr of [T.x, T.z, T.y]) for (let i = 0; i < arr.length; i += 3) { h ^= Math.round(arr[i] * 100); h = Math.imul(h, 16777619); }
  return (h >>> 0) + ':' + T.n + ':' + T.surf.join('').length;
}

// The closest two parts of the road come, centre to centre, ignoring neighbours along the road.
function closestApproach(T) {
  const { n, x, z, ds, closed } = T;
  const skip = Math.ceil((Math.PI * (WORLDS[T.world].track.minRadius + T.wall) + 12) / ds);
  const cell = 40, grid = new Map();
  for (let i = 0; i < n; i++) { const k = Math.floor(x[i] / cell) + ',' + Math.floor(z[i] / cell); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(x[i] / cell), cz = Math.floor(z[i] / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const j of grid.get((cx + a) + ',' + (cz + b)) || []) {
        if (j <= i) continue;
        let sep = j - i; if (closed) sep = Math.min(sep, n - sep);
        if (sep <= skip) continue;
        best = Math.min(best, Math.hypot(x[i] - x[j], z[i] - z[j]));
      }
    }
  }
  return best;
}

function maxCurv(T) { let m = 0; for (let i = 0; i < T.n; i++) m = Math.max(m, Math.abs(T.k[i])); return m; }

function steepest(T) {
  const inJump = new Uint8Array(T.n);
  for (const j of T.jumps) for (let i = j.i0 - 3; i <= j.i1 + 3; i++) inJump[(i + T.n) % T.n] = 1;
  let m = 0;
  const last = T.closed ? T.n : T.n - 1;
  for (let i = 0; i < last; i++) {
    const b = (i + 1) % T.n;
    if (inJump[i] || inJump[b]) continue;
    m = Math.max(m, Math.abs(T.y[b] - T.y[i]) / T.ds);
  }
  return m;
}

// Highest the ground comes up through the road corridor (road, shoulders, barrier line), in metres above the road.
function groundAboveRoad(T) {
  const g = makeGround(T), hit = makeHit();
  let worst = -Infinity;
  for (let i = 0; i < T.n; i += 2) for (const d of [-T.wall, -T.halfWidth, 0, T.halfWidth, T.wall]) {
    const px = T.x[i] + T.nx[i] * d, pz = T.z[i] + T.nz[i] * d;
    locate(T, px, pz, i, hit);
    if (hit.over > 0) continue;
    worst = Math.max(worst, g.height(px, pz) - hit.y);
  }
  return worst;
}
