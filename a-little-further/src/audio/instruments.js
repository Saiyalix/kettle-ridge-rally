// The band: every instrument is worked out from physics-like recipes, one note at a time, and kept. Owner: sound.
//   guitar (nylon, fingerpicked), steel (for the slide), piano (felt on the hammers), rhodes, glass (celesta-like),
//   bass, pad (soft strings), reed (a little harmonium), brush / shaker / tap (hand percussion).
import { SR, TAU, midiHz, prng, noise, pieces, lp, hp, filt, coef, toRms, edges, padLoop, scale } from './dsp.js';

// Notes are made every `step` semitones and shifted a little for the ones between.
export const INSTRUMENTS = {
  guitar: { lo: 38, hi: 80, step: 3 },
  steel: { lo: 45, hi: 78, step: 3 },
  piano: { lo: 40, hi: 88, step: 4 },
  rhodes: { lo: 40, hi: 86, step: 6 },
  glass: { lo: 60, hi: 96, step: 6 },
  bass: { lo: 28, hi: 52, step: 4 },
  pad: { lo: 45, hi: 81, step: 9, loop: true },
  reed: { lo: 52, hi: 82, step: 6, loop: true },
  brush: { lo: 0, hi: 1, step: 1 }, shaker: { lo: 0, hi: 0, step: 1 }, tap: { lo: 0, hi: 0, step: 1 },
};
// Which recorded note serves this one -> { key, rate }.
export function sampleFor(inst, midi) {
  const I = INSTRUMENTS[inst], n = Math.round((I.hi - I.lo) / I.step), i = Math.max(0, Math.min(n, Math.round((midi - I.lo) / I.step))), base = I.lo + i * I.step;
  return { key: inst + ':' + base, rate: I.hi - I.lo < 2 ? 1 : 2 ** ((midi - base) / 12) };
}

// A plucked string: a burst of noise goes round and round a delay line and mellows (Karplus and Strong).
function* pluck(midi, { ring, soft, dull, where, seconds, body }) {
  const f = midiHz(midi), rnd = prng(midi * 97 + 5), L = Math.round(seconds * SR), y = new Float32Array(L);
  const period = SR / f, s = dull, N = Math.floor(period - s - 0.3), frac = period - s - N, ap = (1 - frac) / (1 + frac);
  const line = new Float32Array(N);
  // the pluck: mostly a clean pulled-back string shape, with a little finger noise
  const p = Math.max(1, Math.round(N * where));
  let low = 0; const k = 1 - Math.exp(-TAU * soft / SR);
  for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) {
    const tri = i < p ? i / p : (N - i) / (N - p);
    low += ((tri - 0.5) * 1.5 + (rnd() - 0.5) * 0.65 - low) * k; line[i] = low;
  }
  let mean = 0; for (const v of line) mean += v / N; for (let i = 0; i < N; i++) line[i] -= mean;
  const loss = 10 ** (-3 * period / (SR * ring));
  let j = 0, z1 = 0, apx = 0, apy = 0;
  yield* pieces(L, (from, to) => {
    let jj = j, z = z1, ax = apx, ay = apy;
    for (let i = from; i < to; i++) {
      const v = line[jj], m = (1 - s) * v + s * z, o = ap * m + ax - ap * ay;
      z = v; ax = m; ay = o; line[jj] = o * loss; if (++jj >= N) jj = 0;
      y[i] = v;
    }
    j = jj; z1 = z; apx = ax; apy = ay;
  });
  const out = new Float32Array(L);              // the wooden box answers
  yield* pieces(L, (a, b) => { for (let i = a; i < b; i++) out[i] = y[i] * 0.75; }, 32768);
  for (const [bf, q, g] of body) yield* filt(y, coef('bp', bf, q), false, out, g);
  yield* hp(out, 60);
  toRms(out, 0.12, 0, Math.round(0.45 * SR));
  return edges(out, 0.004, seconds * 0.35);
}
const WOOD = [[104, 5, 0.9], [205, 5, 0.8], [410, 3, 0.45], [1300, 1, 0.25]];

// Decaying sine waves stacked up: [multiple, loudness, seconds to fade by 60 dB]
function* bells(midi, partials, seconds, attack, seed, thump = 0) {
  const f = midiHz(midi), L = Math.round(seconds * SR), y = new Float32Array(L), rnd = prng(seed + midi);
  for (const [m, a, t60] of partials) {
    const fp = f * m; if (fp > SR * 0.42) continue;
    const w = TAU * fp / SR, d = 10 ** (-3 / (t60 * SR)), c = 2 * d * Math.cos(w), d2 = d * d, ph = rnd() * 0.6;
    let s1 = a * Math.sin(ph - w), s2 = a * Math.sin(ph - 2 * w) / d;
    yield* pieces(L, (from, to) => { let p = s1, q = s2; for (let i = from; i < to; i++) { const v = c * p - d2 * q; q = p; p = v; y[i] += v; } s1 = p; s2 = q; }, 8192);
  }
  if (thump) {
    const n = yield* noise(Math.round(0.09 * SR), rnd);
    yield* lp(n, 420, 0.8); yield* hp(n, 90);
    for (let i = 0; i < n.length; i++) y[i] += n[i] * thump * Math.exp(-i / (0.018 * SR));
  }
  toRms(y, 0.12, 0, Math.round(0.45 * SR));
  return edges(y, attack, seconds * 0.35);
}

export function registerInstruments(bank) {
  bank.recipe('guitar', a => { const m = +a, h = (m - 38) / 42; return pluck(m, { ring: 5.2 - 2.6 * h, soft: 1500 + 1500 * h, dull: 0.42 - 0.2 * h, where: 0.22, seconds: 3.6 - 1.2 * h, body: WOOD }); });
  bank.recipe('steel', a => { const m = +a, h = (m - 45) / 33; return pluck(m, { ring: 9 - 3 * h, soft: 1900, dull: 0.2 - 0.08 * h, where: 0.3, seconds: 4.2, body: WOOD }); });
  bank.recipe('piano', a => {
    const m = +a, h = (m - 40) / 48, ps = [], T = 7.5 - 4.5 * h;
    for (let k = 1; k <= 9; k++) {
      const st = k * Math.sqrt(1 + 0.00035 * k * k), amp = k ** -1.1 * Math.exp(-(k - 1) * (0.3 + 0.5 * h)), t = T / (1 + 0.45 * (k - 1));
      ps.push([st, amp * 0.6, t]);
      if (k < 4) ps.push([st * 1.0007, amp * 0.4, t * 1.5]);
    }
    return bells(m, ps, 3.8 - 1.2 * h, 0.009, 11, 0.35 - 0.15 * h);
  });
  bank.recipe('rhodes', a => { const m = +a, h = (m - 40) / 46; return bells(m, [[1, 1, 5 - 2 * h], [1.0012, 0.35, 6 - 2 * h], [2, 0.26 - 0.12 * h, 2.2], [3, 0.1 - 0.05 * h, 1.2], [4, 0.04, 0.8], [7.03, 0.05 * (1 - h), 0.35]], 3.6 - h, 0.006, 21, 0.06); });
  bank.recipe('glass', a => bells(+a, [[1, 1, 3.2], [1.0015, 0.3, 3.8], [2, 0.16, 2], [3.01, 0.09, 1.1], [5.4, 0.035, 0.35]], 2.6, 0.004, 31));
  bank.recipe('bass', a => bells(+a, [[1, 1, 3.2], [2, 0.55, 2], [3, 0.28, 1.2], [4, 0.13, 0.8], [5, 0.06, 0.5]], 2.2, 0.008, 41, 0.3));
  const harm = f => Array.from({ length: 14 }, (_, i) => [i + 1, f(i + 1)]);
  bank.recipe('pad', a => padLoop(midiHz(+a), harm(k => k ** -1.7 * (k % 2 ? 1 : 0.75)), 22, prng(+a), 17));
  bank.recipe('reed', a => padLoop(midiHz(+a), harm(k => k ** -1.15 * (k === 2 ? 0.6 : 1) * Math.exp(-(((k * midiHz(+a)) / 2600) ** 2))), 6, prng(+a + 7), 16));
  bank.recipe('brush', a => (function* () {     // 0 = a sweep, 1 = a soft tap with the brush
    const n = yield* noise(Math.round((+a ? 0.16 : 0.34) * SR), prng(50 + +a));
    yield* lp(n, +a ? 2600 : 2100, 0.6); yield* hp(n, +a ? 260 : 500);
    const L = n.length;
    for (let i = 0; i < L; i++) { const t = i / L; n[i] *= +a ? Math.exp(-t * 6) : Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.6) ** 2; }
    return edges(toRms(n, 0.08), 0.003, 0.03);
  })());
  bank.recipe('shaker', () => (function* () {
    const n = yield* noise(Math.round(0.11 * SR), prng(60));
    yield* lp(n, 5200, 0.6); yield* hp(n, 1900);
    for (let i = 0; i < n.length; i++) { const t = i / n.length; n[i] *= Math.min(1, t * 5) * Math.exp(-t * 5); }
    return edges(toRms(n, 0.06), 0.004, 0.03);
  })());
  bank.recipe('tap', () => (function* () {      // a palm on the guitar's belly
    const y = new Float32Array(Math.round(0.3 * SR));
    for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = Math.sin(TAU * (88 * t - 0.5 * Math.exp(-t * 40))) * Math.exp(-t * 17) + 0.4 * Math.sin(TAU * 190 * t) * Math.exp(-t * 30); }
    yield; return edges(scale(y, 0.3), 0.003, 0.05);
  })());
}
