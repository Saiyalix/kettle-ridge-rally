// The workshop where sounds are made: small signal-processing helpers that fill plain arrays of numbers. Owner: sound.
// Everything slow is a generator (function*) that stops for breath often, so the game never stutters while sounds are made.
// Pure maths: no Web Audio here, so Node can run and test it.

export const SR = 24000;                       // sample rate of everything made here (all of it is soft and mellow)
export const TAU = Math.PI * 2;
const STEP = 4096;                             // samples between two breaths
// Do fn(from, to) over 0..L in small helpings. (The loops live in plain functions: browsers run those much faster.)
export function* pieces(L, fn, size = STEP) { for (let i = 0; i < L; i += size) { fn(i, Math.min(L, i + size)); yield; } }

export function prng(seed) {                   // 0 <= x < 1, always the same for the same seed
  let s = (seed >>> 0) || 1;
  return () => {
    let t = (s = (s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const midiHz = m => 440 * 2 ** ((m - 69) / 12);

// ---- filters ----
export function coef(type, f, q = 0.707, sr = SR) {
  const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else { b0 = al; b1 = 0; b2 = -al; }  // bp: peak 1
  return [b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - al) / a0];
}
// Filter x into y (y === null: in place; otherwise added to y times gain). loop: x is a seamless loop and stays one.
function filtRun(x, c, st, from, to, y, gain, write) {
  const b0 = c[0], b1 = c[1], b2 = c[2], a1 = c[3], a2 = c[4];
  let s1 = st[0], s2 = st[1];
  for (let i = from; i < to; i++) {
    const v = x[i], o = b0 * v + s1;
    s1 = b1 * v - a1 * o + s2; s2 = b2 * v - a2 * o;
    if (write) { if (y) y[i] += o * gain; else x[i] = o; }
  }
  st[0] = s1; st[1] = s2;
}
export function* filt(x, c, loop = false, y = null, gain = 1) {
  const st = [0, 0], L = x.length;
  if (loop) { const from = Math.max(0, L - 9600); filtRun(x, c, st, from, L, null, 1, false); yield; }      // warm up on the loop's own end
  for (let i = 0; i < L; i += STEP) { filtRun(x, c, st, i, Math.min(L, i + STEP), y, gain, true); yield; }
}
export function* lp(x, f, q, loop) { yield* filt(x, coef('lp', f, q), loop); }
export function* hp(x, f, q, loop) { yield* filt(x, coef('hp', f, q), loop); }

// ---- building blocks ----
export function* noise(L, rnd) {
  const x = new Float32Array(L);
  let s = Math.floor(rnd() * 4294967295) | 1;          // a quick random generator of its own
  yield* pieces(L, (a, b) => { let q = s; for (let i = a; i < b; i++) { q ^= q << 13; q ^= q >>> 17; q ^= q << 5; x[i] = q / 2147483648; } s = q; });
  return x;
}
export function rms(x, a = 0, b = x.length) { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); }
export function scale(x, k) { for (let i = 0; i < x.length; i++) x[i] *= k; return x; }
export function toRms(x, target, a, b) { return scale(x, target / (rms(x, a, b) || 1)); }
export function* toRmsSlow(x, target) {
  let s = 0; yield* pieces(x.length, (a, b) => { let q = 0; for (let i = a; i < b; i++) q += x[i] * x[i]; s += q; }, 32768);
  const k = target / (Math.sqrt(s / x.length) || 1); yield* pieces(x.length, (a, b) => { for (let i = a; i < b; i++) x[i] *= k; }, 32768);
  return x;
}
export function toPeak(x, target) { let p = 1e-9; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; } return scale(x, target / p); }
// Short fades so nothing ever starts or ends with a click.
export function edges(x, fadeIn = 0.002, fadeOut = 0.02) {
  const a = Math.min(x.length, Math.round(fadeIn * SR)), b = Math.min(x.length, Math.round(fadeOut * SR)), L = x.length;
  for (let i = 0; i < a; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / a);
  for (let i = 0; i < b; i++) x[L - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / b);
  return x;
}
export function mixInto(y, x, at = 0, gain = 1) {
  const o = Math.round(at * SR);
  for (let i = Math.max(0, -o); i < x.length && i + o < y.length; i++) y[i + o] += x[i] * gain;
  return y;
}
// One tiny ringing grain (a pebble, a drop, a crunch) added to x, wrapping round the end if x is a loop.
export function grain(x, at, amp, f, tau, rnd, { bend = 0, dirt = 0, wrap = true } = {}) {
  const L = x.length, n = Math.min(L, Math.round(tau * 6 * SR)), k = Math.exp(-1 / (tau * SR)), att = Math.max(3, Math.round(tau * 0.15 * SR));
  let e = amp, ph = rnd() * TAU, p = Math.floor(at * SR);
  const w = TAU * f / SR;
  for (let i = 0; i < n; i++, p++) {
    if (p >= L) { if (!wrap) return; p -= L; }
    ph += w * (1 + bend * i / n);
    x[p] += e * (i < att ? i / att : 1) * ((1 - dirt) * Math.sin(ph) + dirt * (rnd() * 2 - 1));
    e *= k;
  }
}
// Points [[t, v], ...] -> a function of t, smooth between them.
export function curve(pts) {
  return t => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) {
      const [t0, a] = pts[i - 1], [t1, b] = pts[i], u = (t - t0) / (t1 - t0);
      return a + (b - a) * u * u * (3 - 2 * u);
    }
    return pts[pts.length - 1][1];
  };
}

// ---- an animal's voice: a buzz (and breath) through a throat that changes shape ----
export function* voice(dur, { pitch, loud, throat, breath = 0.1, tilt = 900, wobble = 0, wobbleHz = 7, rough = 0, seed = 1 }) {
  const L = Math.round(dur * SR), y = new Float32Array(L), rnd = prng(seed), hiss = yield* noise(L, rnd);
  const n = throat[0].at.length, st = new Float64Array(n * 2), cs = new Float64Array(n * 6), k = 1 - Math.exp(-TAU * tilt / SR);
  let ph = 0, low = 0, low2 = 0, jit = 0;
  const run = (from, to) => {                    // 48 samples: the shape of the throat stands still this long
    const t = from / SR;
    let j = 0; while (j < throat.length - 2 && t > throat[j + 1].t) j++;
    const A = throat[j], B = throat[Math.min(j + 1, throat.length - 1)], u = B === A ? 0 : Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t)));
    for (let m = 0; m < n; m++) {
      const [fa, ba, ga] = A.at[m], [fb, bb, gb] = B.at[m], f = fa + (fb - fa) * u, c = coef('bp', f, f / (ba + (bb - ba) * u));
      for (let q = 0; q < 5; q++) cs[m * 6 + q] = c[q];
      cs[m * 6 + 5] = ga + (gb - ga) * u;
    }
    jit = jit * 0.8 + (rnd() - 0.5) * 0.02;
    const wob = Math.sin(TAU * wobbleHz * t), dp = pitch(t) * (1 + wobble * wob + jit * (1 + rough * 4)) / SR;
    const g0 = loud(t) * (1 + wobble * 6 * wob), t1 = to / SR, g1 = loud(t1) * (1 + wobble * 6 * Math.sin(TAU * wobbleHz * t1)), gs = (g1 - g0) / (to - from);
    for (let i = from; i < to; i++) {
      ph += dp; if (ph >= 1) ph -= 1;
      let saw = 2 * ph - 1;                      // smoothed at the jump, so it does not fizz
      if (ph < dp) { const q = ph / dp; saw -= 2 * q - q * q - 1; } else if (ph > 1 - dp) { const q = (ph - 1) / dp; saw -= q * q + 2 * q + 1; }
      low += (saw * (1 - breath) + hiss[i] * breath * 1.6 * (0.4 + 0.6 * ph) - low) * k; low2 += (low - low2) * k;
      const x = low * 0.6 + low2 * 0.4;
      let o = 0;
      for (let m = 0, c = 0; m < n * 2; m += 2, c += 6) { const v = cs[c] * x + st[m]; st[m] = cs[c + 1] * x - cs[c + 3] * v + st[m + 1]; st[m + 1] = cs[c + 2] * x - cs[c + 4] * v; o += v * cs[c + 5]; }
      y[i] = o * (g0 + gs * (i - from));
    }
  };
  for (let i = 0; i < L; i += 48) { run(i, Math.min(L, i + 48)); if (i % 1920 === 0) yield; }
  return edges(y, 0.004, 0.02);
}

// ---- lush loops: any spectrum with random phases becomes a seamless loop ----
function butterflies(re, im, i, half, k0, k1, ang) {
  let cr = Math.cos(ang * k0), ci = Math.sin(ang * k0);
  const wr = Math.cos(ang), wi = Math.sin(ang);
  for (let k = k0; k < k1; k++) {
    const a = i + k, b = a + half, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
    re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
  }
}
function* ifft(re, im) {                       // in place, length a power of two
  const n = re.length;
  let j = 0, work = 0;
  yield* pieces(n, (from, to) => {
    for (let i = from; i < to; i++) {
      if (i) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; }
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
  }, 8192);
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, ang = TAU / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k += 4096) { const e = Math.min(half, k + 4096); butterflies(re, im, i, half, k, e, ang); work += e - k + 4; if (work > 8192) { work = 0; yield; } }
  }
}
// harmonics: [[multiple of f0, amplitude], ...]; width in cents: how many players drift around the note.
export function* padLoop(f0, harmonics, width, rnd, bits = 16) {
  const n = 1 << bits, re = new Float64Array(n), im = new Float64Array(n), df = SR / n;
  for (const [m, a] of harmonics) {
    const f = f0 * m;
    if (f > SR * 0.42) continue;
    const bw = Math.max(df * 0.8, f * (2 ** (width / 1200) - 1)), lo = Math.max(1, Math.floor((f - bw * 3) / df)), hi = Math.min(n / 2 - 1, Math.ceil((f + bw * 3) / df));
    let sum = 0;
    for (let i = lo; i <= hi; i++) { const d = (i * df - f) / bw; sum += Math.exp(-2 * d * d); }
    const g = a / Math.sqrt(sum);
    yield* pieces(hi - lo + 1, (p, q) => { for (let i = lo + p; i < lo + q; i++) { const d = (i * df - f) / bw, v = g * Math.exp(-d * d), w = rnd() * TAU; re[i] += v * Math.cos(w); im[i] += v * Math.sin(w); } }, 1024);
  }
  yield* ifft(re, im);
  const y = new Float32Array(n);
  yield* pieces(n, (a, b) => { for (let i = a; i < b; i++) y[i] = re[i]; }, 32768);
  return yield* toRmsSlow(y, 0.12);
}

// ---- the room: a small, warm, wooden echo. Returns [left, right] at the player's own sample rate ----
export function* room(sr, seconds = 1.45) {
  const L = Math.round(sr * seconds), out = [];
  for (let ch = 0; ch < 2; ch++) {
    const rnd = prng(77 + ch), y = new Float32Array(L);
    let a = 0, b = 0, slow = 0;
    const n = yield* noise(L, rnd), hiCut = TAU * 170 / sr;
    yield* pieces(L, (from, to) => {
      const t0 = from / sr, k = 1 - Math.exp(-TAU * (900 + 3600 * Math.exp(-t0 * 3.2)) / sr), fall = Math.exp(-6.9 / seconds / sr);   // the highs die first
      let e = Math.exp(-t0 * 6.9 / seconds);
      for (let i = from; i < to; i++) {
        e *= fall; a += (n[i] * e * Math.min(1, i / (sr * 0.018)) - a) * k; b += (a - b) * k;
        slow += (b - slow) * hiCut; y[i] = b - slow;
      }
    }, 2048);
    for (const [ms, g] of ch ? [[13, 0.5], [29, 0.32], [47, 0.22]] : [[11, 0.5], [23, 0.36], [41, 0.24]]) {
      const p = Math.round(ms * sr / 1000), w = Math.round(sr / 2500);
      for (let i = -w; i <= w; i++) y[p + i] += g * 0.12 * (0.5 + 0.5 * Math.cos(Math.PI * i / w));
    }
    const fade = Math.round(sr * 0.2); for (let i = 0; i < fade; i++) y[L - 1 - i] *= i / fade;
    out.push(yield* toRmsSlow(y, 1 / Math.sqrt(L)));
  }
  return out;
}

// ---- where finished sounds live. get() returns the sound, or null and starts making it ----
export class Bank {
  constructor(ctx) { this.ctx = ctx; this.recipes = new Map(); this.done = new Map(); this.jobs = new Map(); this.now = null; this.made = 0; this.slowest = 0; }
  recipe(name, make) { this.recipes.set(name, make); }        // make(arg) -> generator that returns an array or [left, right]
  ready(key) { return this.done.has(key); }
  get(key, urgency = 1) {
    const b = this.done.get(key);
    if (b) return b;
    const j = this.jobs.get(key);
    if (j) { if (urgency > j.urgency) j.urgency = urgency; return null; }
    const [name, arg] = key.split(':'), make = this.recipes.get(name);
    if (make) this.jobs.set(key, { key, urgency, gen: make(arg) });
    return null;
  }
  get busy() { return this.jobs.size > 0; }
  run(ms) {                                    // work for about this long
    if (!this.jobs.size) return;
    const t0 = performance.now(), end = t0 + ms;
    let last = t0;
    while (this.jobs.size) {
      let j = null;
      for (const q of this.jobs.values()) if (!j || q.urgency > j.urgency) j = q;
      let done = false;
      while (!done && last < end) {
        const r = j.gen.next();
        if (r.done) { this.finish(j, r.value); done = true; }
        const n = performance.now(); if (n - last > this.slowest) { this.slowest = n - last; this.slowestKey = j.key; } last = n;
      }
      if (!done) return;
    }
  }
  take(key, urgency) {                         // like get, for things that are not sounds and are used once
    const v = this.done.get(key);
    if (v) this.done.delete(key); else this.get(key, urgency);
    return v ?? null;
  }
  forget(key) { this.done.delete(key); this.jobs.delete(key); }
  finish(j, v) {
    this.jobs.delete(j.key);
    if (v.events) { this.done.set(j.key, v); return; }
    const chs = Array.isArray(v) ? v : [v], sr = chs.sr || SR, b = this.ctx.createBuffer(chs.length, chs[0].length, sr);
    chs.forEach((c, i) => b.copyToChannel(c, i));
    this.done.set(j.key, b); this.made++;
  }
}
