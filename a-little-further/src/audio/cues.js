// Little sounds for little moments: finds, knocks, animals, the horn. All soft; the musical ones are played by the band,
// in the key of whatever music is on. Owner: sound.
import { SR, TAU, prng, noise, lp, hp, filt, coef, grain, toPeak, edges, curve, voice, mixInto } from './dsp.js';

const arr = s => new Float32Array(Math.round(s * SR));
function* puff(dur, f, q, decay, seed, y = arr(dur), at = 0, g = 1) {        // a short soft gust of filtered noise
  const n = yield* noise(Math.round(dur * SR), prng(seed)); yield* filt(n, coef('bp', f, q));
  for (let i = 0; i < n.length; i++) n[i] *= Math.exp(-i / (decay * SR)) * Math.min(1, i / (0.002 * SR)); 
  let p = 1e-9; for (const v of n) p = Math.max(p, Math.abs(v));
  return mixInto(y, n, at, g / p);
}
function thud(y, at, f, amp, decay, drop = 0.6) {
  const o = Math.round(at * SR); let ph = 0;
  for (let i = 0; i + o < y.length && i < decay * 7 * SR; i++) { const t = i / SR; ph += TAU * f * (1 + drop * Math.exp(-t * 45)) / SR; y[o + i] += amp * Math.sin(ph) * Math.exp(-t / decay) * Math.min(1, t / 0.002); }
}
const RECIPES = {
  *land() { const y = arr(0.6); thud(y, 0, 74, 1, 0.07); thud(y, 0.012, 150, 0.45, 0.035); yield* puff(0.4, 420, 0.6, 0.05, 1, y, 0.004, 0.7); yield* puff(0.3, 900, 0.8, 0.06, 2, y, 0.07, 0.16); thud(y, 0.15, 95, 0.22, 0.05, 0.2); return y; },
  *bump() { const y = arr(0.3); thud(y, 0, 88, 1, 0.045); thud(y, 0.004, 210, 0.3, 0.02); yield* puff(0.2, 520, 0.7, 0.022, 3, y, 0, 0.45); return y; },
  *knock() { const y = arr(0.45), r = prng(4); thud(y, 0, 130, 1, 0.045, 0.4); grain(y, 0.001, 0.7, 330, 0.028, r, { wrap: false }); grain(y, 0.002, 0.35, 590, 0.018, r, { wrap: false }); yield* puff(0.2, 800, 0.7, 0.018, 5, y, 0, 0.55); grain(y, 0.13, 0.12, 440, 0.02, r, { wrap: false }); return y; },
  *crash() {
    const y = arr(1.9), r = prng(6);
    thud(y, 0, 82, 1, 0.09); yield* puff(0.4, 520, 0.6, 0.06, 7, y, 0, 0.8); thud(y, 0.24, 105, 0.6, 0.06); yield* puff(0.3, 640, 0.6, 0.05, 8, y, 0.24, 0.45); thud(y, 0.52, 92, 0.32, 0.05);
    const n = yield* noise(Math.round(1.2 * SR), r); yield* filt(n, coef('bp', 620, 0.6)); for (let i = 0; i < n.length; i++) { const t = i / SR; n[i] *= Math.min(1, t * 6) * Math.exp(-t * 3.2); } mixInto(y, n, 0.18, 0.55); yield;
    for (let i = 0; i < 34; i++) { const t = 0.25 + r() * 1.1; grain(y, t, 0.22 * (1.45 - t), 380 + 900 * r(), 0.004 + 0.005 * r(), r, { wrap: false, dirt: 0.35 }); }
    for (const [t, f] of [[0.33, 660], [0.61, 740], [0.98, 660]]) grain(y, t, 0.10, f, 0.05, r, { wrap: false });         // something small rolls away
    return y;
  },
  // the bike's own noises on bad ground (springs.js): a spring that goes deep, its squeak on the way out, a stone on the belly pan, a drop on the hot pipe
  *clunk() { const y = arr(0.32), r = prng(61); thud(y, 0, 112, 1, 0.03, 0.4); thud(y, 0.016, 178, 0.45, 0.022, 0.3); grain(y, 0.002, 0.30, 410, 0.012, r, { wrap: false, dirt: 0.3 }); yield* puff(0.2, 360, 0.7, 0.02, 62, y, 0.002, 0.35); yield* lp(y, 1500); return y; },
  *squeak() { const d = 0.24, y = arr(d); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / SR, u = t / d; p += (760 + 330 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 12 * Math.sin(TAU * 31 * t)) / SR; y[i] = Math.sin(Math.PI * u) ** 1.6 * (Math.sin(TAU * p) + 0.32 * Math.sin(2 * TAU * p + 0.6) + 0.1 * Math.sin(3 * TAU * p)); } yield; yield* lp(y, 2100); return y; },
  *ping() { const y = arr(0.2), r = prng(63); for (const [f, g, k] of [[610, 0.7, 0.016], [1370, 1, 0.022], [2240, 0.42, 0.012]]) grain(y, 0, g, f, k, r, { wrap: false, dirt: 0.12 }); yield; yield* lp(y, 3000); return y; },
  *drop() { const y = arr(0.14), r = prng(64); grain(y, 0, 1, 820, 0.014, r, { wrap: false, bend: 0.6 }); grain(y, 0.006, 0.3, 1500, 0.006, r, { wrap: false, dirt: 0.5 }); yield; return y; },
  // brushing past things: planks clattering, leaves rustling, a boot along stone
  *fence() { const y = arr(0.95), r = prng(31); thud(y, 0, 120, 0.7, 0.04, 0.4); for (const [t, f, g] of [[0.001, 310, 0.9], [0.01, 520, 0.45], [0.13, 390, 0.5], [0.21, 270, 0.42], [0.34, 440, 0.26], [0.47, 330, 0.18], [0.56, 360, 0.1]]) { grain(y, t, g, f, 0.03, r, { wrap: false, dirt: 0.15 }); grain(y, t + 0.002, g * 0.4, f * 2.3, 0.012, r, { wrap: false }); } yield* puff(0.2, 700, 0.7, 0.025, 32, y, 0, 0.4); return y; },
  *hedge() { const y = arr(0.75), r = prng(33); for (let i = 0; i < 120; i++) { const t = r() * 0.62; grain(y, t, 0.45 * r() * Math.sin(Math.PI * (t + 0.03) / 0.7), 900 + 1900 * r(), 0.003 + 0.005 * r(), r, { wrap: false, dirt: 0.85 }); } yield; yield* puff(0.7, 1300, 0.5, 0.2, 34, y, 0, 0.25); yield* lp(y, 3200); return y; },
  *wall() { const y = arr(0.6), r = prng(35), n = yield* noise(y.length, r); yield* filt(n, coef('bp', 780, 0.7)); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = n[i] * Math.min(1, t / 0.02) * Math.exp(-t * 7) * (0.75 + 0.25 * Math.sin(TAU * 27 * t)); } thud(y, 0, 140, 0.35, 0.03); return y; },
  *splash() {
    const L = 1.15, y = arr(L), r = prng(9), n = yield* noise(y.length, r), m = yield* noise(y.length, r);
    yield* filt(n, coef('bp', 900, 0.5)); yield* filt(m, coef('bp', 2100, 0.7));
    for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = n[i] * Math.min(1, t / 0.03) * Math.exp(-t * 5.5) * 1.3 + m[i] * Math.min(1, t / 0.07) * Math.exp(-t * 7) * 0.6; }
    yield; for (let i = 0; i < 46; i++) { const t = 0.08 + r() ** 1.4 * 0.9; grain(y, t, 0.17 * (1.2 - t), 420 + 900 * r(), 0.008 + 0.012 * r(), r, { wrap: false, bend: 0.5 }); }
    thud(y, 0, 95, 0.4, 0.06); return y;
  },
  *horn() {                                               // one honest little disc horn: meep
    const d = 0.34, y = arr(d + 0.05); let a = 0, b = 0;
    for (let i = 0; i < d * SR; i++) {
      const t = i / SR, f = 415 * (1 - 0.05 * Math.exp(-t * 60)), e = Math.min(1, t / 0.012) * Math.min(1, (d - t) / 0.05);
      a += f / SR; b += f * 1.2585 / SR;
      const s = p => Math.sin(TAU * p) + 0.62 * Math.sin(2 * TAU * p + 0.4) + 0.42 * Math.sin(3 * TAU * p + 1) + 0.2 * Math.sin(4 * TAU * p) + 0.1 * Math.sin(5 * TAU * p);
      y[i] = e * (s(a) + 0.7 * s(b));
    }
    yield; yield* lp(y, 1900, 0.8); yield* hp(y, 220); return y;
  },
  *click() { const y = arr(0.14), r = prng(14); for (const [t, f, a] of [[0, 1050, 0.6], [0.002, 420, 0.7], [0.062, 760, 0.8], [0.064, 330, 0.7]]) grain(y, t, a, f, 0.0045, r, { wrap: false, dirt: 0.3 }); yield; yield* lp(y, 2600); return y; },
  *paper() { const y = arr(0.55), r = prng(15); for (let i = 0; i < 70; i++) { const t = r() * 0.42; grain(y, t, 0.5 * r() * Math.sin(Math.PI * (t + 0.03) / 0.48), 700 + 1600 * r(), 0.002 + 0.003 * r(), r, { wrap: false, dirt: 0.75 }); } yield; yield* lp(y, 2800); return y; },
  *glug() { const y = arr(0.95), r = prng(16); for (let i = 0; i < 4; i++) { grain(y, 0.02 + i * 0.19, 0.8 - i * 0.1, 210 + i * 34, 0.038, r, { wrap: false, bend: 0.8 }); grain(y, 0.05 + i * 0.19, 0.3, 420 + i * 60, 0.02, r, { wrap: false, bend: 0.5 }); } yield; yield* puff(0.7, 500, 0.6, 0.2, 17, y, 0, 0.12); return y; },
  *ratchet() { const y = arr(0.55), r = prng(18); for (let i = 0; i < 6; i++) { const t = 0.02 + i * 0.062 + (i > 2 ? 0.08 : 0); grain(y, t, 0.55, 900 + 60 * i, 0.005, r, { wrap: false, dirt: 0.2 }); grain(y, t, 0.35, 1700, 0.004, r, { wrap: false }); grain(y, t, 0.4, 360, 0.006, r, { wrap: false }); } yield; yield* lp(y, 2600); return y; },
  *clink() { const y = arr(0.7), r = prng(19); for (const [t, a] of [[0, 0.7], [0.085, 0.5]]) for (const [f, g, k] of [[1180, 1, 0.09], [1770, 0.5, 0.06], [2660, 0.16, 0.03]]) grain(y, t, a * g, f * (t ? 1.06 : 1), k, r, { wrap: false }); yield; return y; },
  *stand() { const y = arr(0.4), r = prng(20); grain(y, 0, 0.4, 520, 0.012, r, { wrap: false }); thud(y, 0.09, 110, 0.8, 0.04); grain(y, 0.09, 0.4, 350, 0.02, r, { wrap: false }); yield* puff(0.25, 600, 0.6, 0.03, 21, y, 0.09, 0.3); return y; },   // side stand down
  *dog() {                                                // two friendly woofs
    const y = arr(0.85);
    for (const [t, k, s, g] of [[0, 1, 1, 1], [0.34, 1.07, 2, 0.85]]) {
      const d = 0.19, v = yield* voice(d, { pitch: curve([[0, 250 * k], [0.045, 400 * k], [d, 190 * k]]), loud: curve([[0, 0], [0.025, 1], [0.08, 0.7], [d, 0]]),
        throat: [{ t: 0, at: [[420, 130, 1], [900, 200, 0.4], [2200, 400, 0.10]] }, { t: 0.05, at: [[760, 170, 1], [1250, 220, 0.7], [2400, 420, 0.14]] }, { t: d, at: [[430, 140, 0.9], [820, 200, 0.3], [2200, 400, 0.05]] }], breath: 0.24, tilt: 1300, rough: 0.8, seed: s });
      mixInto(y, v, t, g); thud(y, t, 150, 0.04, 0.03);
    }
    return y;
  },
  *sheep(n = 0) {
    const d = n ? 0.72 : 0.95, k = n ? 1.16 : 1, open = [[690 * k, 120, 1], [1480 * k, 200, 0.6], [2350, 320, 0.2]];
    return yield* voice(d, { pitch: curve([[0, 218 * k], [0.12, 262 * k], [d * 0.7, 246 * k], [d, 206 * k]]), loud: curve([[0, 0], [0.07, 0.5], [0.16, 1], [d * 0.7, 0.8], [d, 0]]),
      throat: [{ t: 0, at: [[280, 70, 1], [900, 200, 0.1], [2200, 300, 0.02]] }, { t: 0.13, at: open }, { t: d * 0.8, at: open }, { t: d, at: [[520, 130, 0.8], [1350, 230, 0.35], [2300, 320, 0.1]] }], breath: 0.12, tilt: 1200, wobble: 0.028, wobbleHz: 8.5, seed: 5 + n });
  },
  *cow() {
    const d = 1.75;
    return yield* voice(d, { pitch: curve([[0, 98], [0.35, 118], [0.95, 156], [1.35, 140], [d, 104]]), loud: curve([[0, 0], [0.18, 0.55], [0.7, 0.9], [1.1, 1], [d, 0]]),
      throat: [{ t: 0, at: [[230, 60, 1.1], [700, 160, 0.06], [1900, 300, 0.01]] }, { t: 0.42, at: [[270, 70, 1], [720, 160, 0.14], [1900, 300, 0.02]] }, { t: 0.95, at: [[480, 110, 1], [880, 170, 0.6], [2100, 300, 0.07]] }, { t: d, at: [[330, 100, 0.8], [780, 180, 0.2], [2000, 300, 0.02]] }], breath: 0.07, tilt: 900, seed: 8 });
  },
  *van() {                                                // an old van putters up and says hello
    const d = 2.7, y = arr(d), r = prng(30);
    let ph = 0, next = 0;
    for (let i = 0; i < 2.2 * SR; i++) {
      const t = i / SR; ph += (31 - 13 * Math.min(1, t / 1.5)) / SR;
      if (ph >= next) { next += 1; const e = Math.min(1, t / 0.9) * Math.min(1, (2.2 - t) / 0.25), o = (0.85 + 0.3 * r()) * e; grain(y, t, 0.6 * o, 118, 0.02, r, { wrap: false }); grain(y, t, 0.34 * o, 260, 0.011, r, { wrap: false, dirt: 0.2 }); grain(y, t, 0.12 * o, 560, 0.007, r, { wrap: false, dirt: 0.3 }); }
      if (i % 4096 === 0) yield;
    }
    for (const [t0, len] of [[1.45, 0.11], [1.68, 0.26]]) { const h = arr(len); let p = 0; for (let i = 0; i < h.length; i++) { const t = i / SR; p += 330 / SR; h[i] = Math.min(1, t / 0.012) * Math.min(1, (len - t) / 0.04) * (Math.sin(TAU * p) + 0.5 * Math.sin(2 * TAU * p) + 0.35 * Math.sin(3 * TAU * p) + 0.6 * Math.sin(TAU * p * 1.26) + 0.2 * Math.sin(2 * TAU * p * 1.26)); } mixInto(y, h, t0, 0.42); }
    yield* lp(y, 1700, 0.6); return y;
  },
};
export function registerCues(bank) { bank.recipe('cue', a => (function* () { const [k, n] = a.split('/'), y = yield* RECIPES[k](+n || 0); yield; return edges(toPeak(y, 0.7), 0.001, 0.03); })()); }

// What each cue plays. sample: [recipe, loudness, options]. notes: [seconds, step of the scale, instrument, loudness].
// Steps count along the five friendly notes of the key (0 = home note, 5 = home one octave up).
export const CUES = {
  tools: { sample: ['ratchet', 0.30], notes: [[0.34, 5, 'guitar', 0.3], [0.43, 7, 'guitar', 0.3]] },
  can: { sample: ['glug', 0.3], notes: [[0.10, 3, 'glass', 0.2], [0.26, 5, 'glass', 0.24]] },
  parcel: { sample: ['paper', 0.34], notes: [[0.16, 4, 'glass', 0.18], [0.28, 5, 'glass', 0.2], [0.42, 7, 'glass', 0.24]] },
  photo: { sample: ['click', 0.34], notes: [[0.22, 7, 'glass', 0.13], [0.30, 9, 'glass', 0.12]] },
  land: { sample: ['land', 0.62], hard: true }, bump: { sample: ['bump', 0.42], hard: true }, knock: { sample: ['knock', 0.52], hard: true },
  crash: { sample: ['crash', 0.62], hard: true }, splash: { sample: ['splash', 0.5], hard: true },
  fence: { sample: ['fence', 0.46], hard: true }, hedge: { sample: ['hedge', 0.3], pitch: 0.08 }, wall: { sample: ['wall', 0.32], hard: true, pitch: 0.06 },
  horn: { sample: ['horn', 0.36] },
  stop: { notes: [[0.18, 0, 'guitar', 0.32], [0.24, 3, 'guitar', 0.26], [0.30, 5, 'guitar', 0.28], [0.37, 7, 'guitar', 0.28]] },
  go: { notes: [[0, 0, 'guitar', 0.28], [0.045, 3, 'guitar', 0.25], [0.09, 5, 'guitar', 0.27], [0.135, 8, 'guitar', 0.28], [0.18, 10, 'guitar', 0.26]] },
  choose: { notes: [[0, 5, 'guitar', 0.32], [0.075, 7, 'guitar', 0.28]] },
  back: { notes: [[0, 5, 'guitar', 0.26], [0.08, 3, 'guitar', 0.26]] },
  faster: { notes: [[0, 0, 'rhodes', 0.3], [0, 3, 'guitar', 0.28], [0.13, 5, 'guitar', 0.28], [0.26, 7, 'guitar', 0.3], [0.30, 3, 'rhodes', 0.26], [0.40, 10, 'glass', 0.13]] },      // a contented little "off we go, then"
  buy: { sample: ['clink', 0.13], notes: [[0.12, 5, 'guitar', 0.26], [0.20, 8, 'guitar', 0.26]] },
  part: { notes: [[0, 0, 'guitar', 0.3], [0.11, 2, 'guitar', 0.28], [0.22, 3, 'guitar', 0.28], [0.34, 5, 'glass', 0.24], [0.48, 7, 'glass', 0.24], [0.66, 10, 'glass', 0.26]] },
  // "a lit-tle fur-ther": the trip's own tune, once more
  postcard: { notes: [[0, -2, 'piano', 0.32], [0.3, 0, 'piano', 0.32], [0.6, 1, 'piano', 0.34], [0.9, 2, 'piano', 0.42], [0.9, 0, 'guitar', 0.26], [1.8, 3, 'piano', 0.40], [1.8, 5, 'glass', 0.12], [2.7, 5, 'piano', 0.40], [2.74, 0, 'guitar', 0.28], [2.8, 3, 'guitar', 0.22], [2.86, 7, 'glass', 0.12]] },
  lowfuel: { notes: [[0, 3, 'rhodes', 0.42], [0.34, 1, 'rhodes', 0.40]] },
  dog: { sample: ['dog', 0.4], pitch: 0.06 }, sheep: { sample: ['sheep', 0.26], versions: 2, pitch: 0.05 }, cow: { sample: ['cow', 0.28], pitch: 0.05 }, van: { sample: ['van', 0.36] },
  coin: { notes: [] },
};
