// The ground around the road: its height anywhere on the map. Owner: graphics (the shape of the land is
// looks only: the bike always rides on the road's own height inside the barriers).
// Plain maths, no three.js, so the tests can check that the ground never pokes through the road.
//
//   near the road:  just under the road's height (the road sits on a low bank)
//   further out:    the world's own land, blended in over ~45 m: snowy mountains, sand dunes, Mars craters,
//                   flat city streets.
// "base" is the road's general height level (an average of nearby road heights), so a mountain pass that
// climbs 80 m has land that climbs with it.

import { fieldAt } from '../track/generate.js';
import { fbm2, smoothstep, Rng } from '../track/rng.js';
import { locate, makeHit } from '../track/query.js';

export function makeGround(track) {
  const world = track.world, wall = track.wall;
  const seed = (track.seed ^ 0x5bd1e995) >>> 0;
  const base = baseGrid(track);
  const craters = world === 'mars' ? makeCraters(track, seed) : [];
  const flat = world === 'neon';

  function natural(x, z, dd) {
    if (world === 'snow') {
      const A = 6 + 95 * smoothstep(40, 520, dd);
      const big = fbm2(x / 430, z / 430, seed, 4);
      const ridge = 1 - Math.abs(2 * fbm2(x / 170, z / 170, seed + 9, 3) - 1);
      return (big - 0.42) * 2 * A + ridge * A * 0.4;
    }
    if (world === 'desert') {
      const D = 3 + 13 * smoothstep(20, 260, dd);
      const w = fbm2(x / 320, z / 320, seed, 3);
      const r = 0.5 + 0.5 * Math.sin(x * 0.012 + z * 0.0065 + w * 9);
      return r * r * D + (w - 0.5) * 22 * smoothstep(20, 300, dd);
    }
    if (world === 'mars') {
      const A = 5 + 45 * smoothstep(40, 560, dd);
      let h = (fbm2(x / 390, z / 390, seed, 4) - 0.45) * 2 * A;
      for (const c of craters) {
        const dx = x - c.x, dz = z - c.z, r2 = dx * dx + dz * dz;
        if (r2 > c.r * c.r * 4) continue;
        const r = Math.sqrt(r2) / c.r;
        h += r < 1 ? -c.depth * (1 - r * r) + c.depth * 0.35 : c.depth * 0.35 * Math.exp(-(((r - 1) / 0.28) ** 2));
      }
      return h;
    }
    return 0;
  }

  // The lowest road height within ~8 m along the road from the nearest sample (keeps the ground under
  // jump ramps and their landings, where the road bends up and down quickly).
  const F = track.field, Y = track.y, n = track.n, hit = makeHit();
  function roadLow(x, z, fallback) {
    const i = Math.round((x - F.x0) / F.cell), j = Math.round((z - F.z0) / F.cell);
    if (i < 0 || j < 0 || i >= F.cols || j >= F.rows) return fallback;
    const s0 = F.near[j * F.cols + i];
    if (s0 < 0) return fallback;
    locate(track, x, z, s0, hit);
    const s = hit.i;
    let lo = hit.y;
    for (let k = -4; k <= 5; k++) {
      let q = s + k;
      if (track.closed) q = (q + n) % n; else if (q < 0 || q >= n) continue;
      if (Y[q] < lo) lo = Y[q];
    }
    return lo;
  }

  // dd = distance to the road centre (or a guess far away)
  function height(x, z) {
    if (flat) return -0.32;
    const f = fieldAt(track.field, x, z);
    const b = baseAt(base, x, z);
    const d = f.d === Infinity ? 1e9 : f.d;
    const dd = f.d === Infinity ? base.farDist(x, z) : (d >= track.field.R - 0.5 ? Math.max(d, base.farDist(x, z)) : d);
    const t = smoothstep(wall + 2.5, wall + 45, d);
    const nearH = (f.d === Infinity ? b : roadLow(x, z, f.h)) - 0.35;
    if (t <= 0) return nearH;
    const farH = b + natural(x, z, dd);
    return nearH + (farH - nearH) * t;
  }

  return { height, flat };
}

// Coarse map of the road's general height: inverse-distance blend of every 10th road sample.
function baseGrid(track) {
  const cell = 48, b = track.bounds, M = 2600;
  const x0 = b.x0 - M, z0 = b.z0 - M;
  const cols = Math.ceil((b.x1 - b.x0 + 2 * M) / cell) + 1, rows = Math.ceil((b.z1 - b.z0 + 2 * M) / cell) + 1;
  const pts = [];
  for (let i = 0; i < track.n; i += 10) pts.push(track.x[i], track.z[i], track.y[i]);
  const h = new Float32Array(cols * rows), far = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const px = x0 + i * cell, pz = z0 + j * cell;
    let sw = 0, sh = 0, md = Infinity;
    for (let k = 0; k < pts.length; k += 3) {
      const dx = px - pts[k], dz = pz - pts[k + 1], d2 = dx * dx + dz * dz;
      const w = 1 / (d2 + 3600);
      sw += w; sh += w * pts[k + 2];
      if (d2 < md) md = d2;
    }
    h[j * cols + i] = sh / sw;
    far[j * cols + i] = Math.sqrt(md);
  }
  const at = (arr, px, pz) => {
    const fx = Math.min(cols - 1.001, Math.max(0, (px - x0) / cell)), fz = Math.min(rows - 1.001, Math.max(0, (pz - z0) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = j * cols + i;
    return (arr[a] * (1 - u) + arr[a + 1] * u) * (1 - v) + (arr[a + cols] * (1 - u) + arr[a + cols + 1] * u) * v;
  };
  return { h, cols, rows, x0, z0, cell, at, farDist: (px, pz) => at(far, px, pz) };
}

function baseAt(base, x, z) { return base.at(base.h, x, z); }

// Mars: a few craters, never on the road.
function makeCraters(track, seed) {
  const rng = new Rng(seed ^ 0x9e37), b = track.bounds, out = [];
  for (let k = 0; k < 40 && out.length < 16; k++) {
    const r = rng.range(18, 75), x = rng.range(b.x0 - 300, b.x1 + 300), z = rng.range(b.z0 - 300, b.z1 + 300);
    let md = Infinity;
    for (let i = 0; i < track.n; i += 3) md = Math.min(md, Math.hypot(x - track.x[i], z - track.z[i]));
    if (md < r * 1.6 + track.wall + 30) continue;
    out.push({ x, z, r, depth: r * rng.range(0.12, 0.22) });
  }
  return out;
}
