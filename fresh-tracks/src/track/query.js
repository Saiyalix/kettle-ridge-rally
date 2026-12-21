// Where is a point on the track? Owner: tracks (used by physics, the bot, race timing and graphics).
// locate() looks near the last known sample first, so it costs a few dozen distance checks per call.
// Works on circuits (indices wrap round) and point-to-point tracks (indices stop at the two ends).

export function makeHit() {
  return { i: 0, t: 0, s: 0, d: 0, y: 0, slope: 0, tx: 1, tz: 0, nx: 0, nz: 1, cx: 0, cz: 0, over: 0, onRoad: true, surface: '' };
}

const WINDOW = 14;

// out.s     distance along the road (point to point: below 0 before the first sample, above length past the last)
// out.d     sideways distance from the centre line, + = right
// out.over  point to point: metres beyond either end of the road (0 on the road)
export function locate(T, px, pz, hint, out = makeHit()) {
  const n = T.n, X = T.x, Z = T.z, closed = T.closed;
  if (!(hint >= 0 && hint < n)) hint = nearestGlobal(T, px, pz);
  let best = -1, bd = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    let i = hint + k;
    if (closed) i = (i + n) % n; else if (i < 0 || i >= n) continue;
    const dx = px - X[i], dz = pz - Z[i], d2 = dx * dx + dz * dz;
    if (d2 < bd) { bd = d2; best = i; }
  }
  const off = closed ? (best - hint + n) % n : best - hint;
  const atEdge = closed ? (off === WINDOW || off === n - WINDOW) : (Math.abs(off) === WINDOW && best > 0 && best < n - 1);
  if (atEdge) best = nearestGlobal(T, px, pz);              // moved further than expected
  // refine on the segment before or after the nearest sample
  let ia, ib;
  if (closed) { ia = (best - 1 + n) % n; ib = (best + 1) % n; } else { ia = Math.max(0, best - 1); ib = Math.min(n - 1, best + 1); }
  const t1 = segT(X, Z, best, ib, px, pz), t0 = segT(X, Z, ia, best, px, pz);
  const d1 = segD2(X, Z, best, ib, t1, px, pz), d0 = segD2(X, Z, ia, best, t0, px, pz);
  let a, b, t;
  if (ib !== best && (d1 <= d0 || ia === best)) { a = best; b = ib; t = t1; } else { a = ia; b = best; t = t0; }
  const cx = X[a] + (X[b] - X[a]) * t, cz = Z[a] + (Z[b] - Z[a]) * t;
  let tx = T.tx[a] + (T.tx[b] - T.tx[a]) * t, tz = T.tz[a] + (T.tz[b] - T.tz[a]) * t;
  const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const nx = -tz, nz = tx;
  const d = (px - cx) * nx + (pz - cz) * nz;
  let s = (a + t) * T.ds, over = 0;
  if (!closed) {
    if (a === 0 && t === 0) { const along = (px - X[0]) * T.tx[0] + (pz - Z[0]) * T.tz[0]; if (along < 0) { over = -along; s = along; } }
    if (b === n - 1 && t === 1) { const along = (px - X[n - 1]) * T.tx[n - 1] + (pz - Z[n - 1]) * T.tz[n - 1]; if (along > 0) { over = along; s = T.length + along; } }
  }
  out.i = a; out.t = t; out.s = s; out.over = over;
  out.cx = cx; out.cz = cz; out.tx = tx; out.tz = tz; out.nx = nx; out.nz = nz; out.d = d;
  out.y = T.y[a] + (T.y[b] - T.y[a]) * t;
  out.slope = (T.y[b] - T.y[a]) / T.ds;
  out.onRoad = Math.abs(d) <= T.halfWidth;
  out.surface = out.onRoad ? T.surfList[T.surf[t < 0.5 ? a : b]] : T.offroad;
  return out;
}

export function nearestGlobal(T, px, pz) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < T.n; i++) {
    const dx = px - T.x[i], dz = pz - T.z[i], d2 = dx * dx + dz * dz;
    if (d2 < bd) { bd = d2; best = i; }
  }
  return best;
}

function segT(X, Z, a, b, px, pz) {
  const ex = X[b] - X[a], ez = Z[b] - Z[a], l2 = ex * ex + ez * ez;
  if (l2 < 1e-9) return 0;
  const t = ((px - X[a]) * ex + (pz - Z[a]) * ez) / l2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function segD2(X, Z, a, b, t, px, pz) {
  const cx = X[a] + (X[b] - X[a]) * t, cz = Z[a] + (Z[b] - Z[a]) * t;
  return (px - cx) ** 2 + (pz - cz) ** 2;
}

// Track point at distance s along the road: { x, z, y, tx, tz, i, k }.
// Circuits wrap round; point to point carries on straight past either end.
export function pointAt(T, s, out = {}) {
  const n = T.n, ds = T.ds;
  let a, b, t, extra = 0;
  if (T.closed) {
    const L = n * ds;
    s = ((s % L) + L) % L;
    const f = s / ds; a = Math.floor(f) % n; b = (a + 1) % n; t = f - Math.floor(f);
  } else if (s <= 0) { a = 0; b = 1; t = 0; extra = s; }
  else if (s >= T.length) { a = n - 2; b = n - 1; t = 1; extra = s - T.length; }
  else { const f = s / ds; a = Math.min(n - 2, Math.floor(f)); b = a + 1; t = f - a; }
  const q = t < 0.5 ? a : b;
  const tx = T.tx[q], tz = T.tz[q];
  out.x = T.x[a] + (T.x[b] - T.x[a]) * t + tx * extra;
  out.z = T.z[a] + (T.z[b] - T.z[a]) * t + tz * extra;
  out.y = T.y[a] + (T.y[b] - T.y[a]) * t;
  out.tx = tx; out.tz = tz; out.i = q; out.k = T.k[q];
  return out;
}

// Signed distance from a to b along the road, the short way round on a circuit.
export function alongDelta(T, a, b) {
  let d = b - a;
  if (T.closed) { const L = T.length; d = ((d % L) + L * 1.5) % L - L / 2; }
  return d;
}
