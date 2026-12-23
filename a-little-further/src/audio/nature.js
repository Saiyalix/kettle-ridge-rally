// The world around the road: birds by day, crickets and an owl at night, the sea, rain, wind. Different in every region. Owner: sound.
import { SR, TAU, prng, noise, pieces, lp, hp, filt, coef, grain, toRms, toRmsSlow, toPeak, edges, curve, voice, mixInto } from './dsp.js';
import { Loop, shot } from './loops.js';

// ---- a bird is a list of whistled notes: { t, d, f: [pitch, pitch, ...], a, h (overtone), tr: [per second, depth] } ----
function* sing(notes, { tail = 0.15, breath = 0 } = {}) {
  const end = Math.max(...notes.map(n => n.t + n.d)) + tail, y = new Float32Array(Math.round(end * SR));
  for (const n of notes) {
    const L = Math.round(n.d * SR), o = Math.round(n.t * SR), f = curve(n.f.map((v, i) => [n.d * i / Math.max(1, n.f.length - 1), v])), h = n.h ?? 0.12;
    let ph = 0, fr = 0;
    yield* pieces(L, (from, to) => { for (let i = from; i < to; i++) {
      if (i % 16 === 0) { const t = i / SR; fr = f(t) * (n.tr ? 1 + n.tr[1] * Math.sin(TAU * n.tr[0] * t) : 1); }
      ph += TAU * fr / SR;
      const u = i / L, e = Math.min(1, u * (n.at ?? 6)) * (1 - u) ** 0.8, sn = Math.sin(ph);
      y[o + i] += n.a * e * (sn + h * 2 * sn * Math.cos(ph) + (breath ? breath * (Math.random() - 0.5) : 0));
    } }, 2048);
  }
  return y;
}
const BIRDS = {
  blackbird(r) {                                          // fluting, lazy, never the same twice
    const n = []; let t = 0; const steps = [1700, 1900, 2130, 2270, 2550];
    for (let i = 0, c = 4 + Math.floor(r() * 3); i < c; i++) { const f = steps[Math.floor(r() * 5)], g = steps[Math.floor(r() * 5)], d = 0.13 + r() * 0.2; n.push({ t, d, f: [f, f, g], a: 0.8, h: 0.06, at: 9 }); t += d + 0.03 + r() * 0.09; }
    for (let i = 0; i < 4; i++) { n.push({ t, d: 0.05, f: [3300 + r() * 900, 2900 + r() * 700], a: 0.16 }); t += 0.065; }
    return sing(n);
  },
  finch(r) {                                              // hurries down the stairs, flourish at the bottom
    const n = []; let t = 0, f = 3500 + r() * 200;
    for (let i = 0; i < 11; i++) { const d = 0.085 - i * 0.003; n.push({ t, d, f: [f * 1.12, f * 0.9], a: 0.35 + i * 0.04 }); t += d + 0.045 - i * 0.002; f *= 0.957; }
    n.push({ t: t + 0.02, d: 0.16, f: [2300, 3300, 2100], a: 0.8 });
    return sing(n);
  },
  tit(r) { const n = [], hi = 3900 + r() * 200, lo = hi * 0.78; for (let i = 0, c = 3 + Math.floor(r() * 2); i < c; i++) { n.push({ t: i * 0.33, d: 0.12, f: [hi, hi * 0.98], a: 0.55 }, { t: i * 0.33 + 0.14, d: 0.14, f: [lo, lo * 0.98], a: 0.7 }); } return sing(n); },
  robin(r) { const n = []; let t = 0; for (let i = 0; i < 10; i++) { const f = 2600 + r() * 1700, d = 0.05 + r() * 0.13; n.push({ t, d, f: [f, f * (0.8 + r() * 0.4)], a: 0.25 + r() * 0.4, h: 0.04, tr: r() < 0.3 ? [28, 0.05] : null }); t += d * (0.9 + r() * 0.7); } return sing(n); },
  cuckoo() { const n = []; for (let i = 0; i < 3; i++) n.push({ t: i * 1.25, d: 0.24, f: [676, 659, 655], a: 0.8, h: 0.1, at: 8 }, { t: i * 1.25 + 0.36, d: 0.38, f: [530, 523, 518], a: 0.8, h: 0.1, at: 8 }); return sing(n, { breath: 0.12 }); },
  pigeon() { const n = [], one = (t, d, a, f) => n.push({ t, d, f: [f * 0.94, f, f * 0.95], a, h: 0.16, at: 3 }); for (let i = 0; i < 2; i++) { const b = i * 2.05; one(b, 0.22, 0.55, 430); one(b + 0.3, 0.5, 0.9, 468); one(b + 0.9, 0.34, 0.7, 440); one(b + 1.32, 0.2, 0.45, 425); one(b + 1.58, 0.2, 0.45, 425); } return sing(n, { breath: 0.3 }); },
  owl() { const n = [{ t: 0, d: 0.55, f: [372, 392, 380], a: 0.8, h: 0.1, at: 4 }, { t: 1.75, d: 0.14, f: [380, 388], a: 0.4, h: 0.1 }, { t: 2.0, d: 0.95, f: [384, 398, 392, 360], a: 0.85, h: 0.1, at: 4, tr: [6.5, 0.018] }]; return sing(n, { breath: 0.2 }); },
  chough(r) { const n = []; for (let i = 0; i < 2 + Math.floor(r() * 2); i++) n.push({ t: i * 0.42 + r() * 0.05, d: 0.26, f: [2500, 2350, 1750], a: 0.8 - i * 0.2, h: 0.08, tr: [38, 0.025] }); return sing(n); },
  woodpecker() { return (function* () { const y = new Float32Array(Math.round(1.1 * SR)), r = prng(4); for (let i = 0; i < 17; i++) { const t = i * 0.056 - i * i * 0.0004, a = 0.7 * Math.sin(Math.PI * (i + 2) / 20); grain(y, t, a, 820, 0.010, r, { wrap: false, dirt: 0.1 }); grain(y, t, a * 0.6, 460, 0.014, r, { wrap: false }); } yield; return y; })(); },
  hawk() { return sing([{ t: 0, d: 0.95, f: [1900, 2550, 2350, 1750], a: 0.8, h: 0.2, at: 14, tr: [55, 0.012] }], { breath: 0.7 }); },
  gull(r) {
    return (function* () {
      const y = new Float32Array(Math.round(2.6 * SR)); let t = 0;
      for (let i = 0, c = 3 + Math.floor(r() * 2); i < c; i++) {
        const d = i ? 0.3 : 0.55, k = 1 + (r() - 0.5) * 0.06;
        const v = yield* voice(d, { pitch: curve([[0, 620 * k], [d * 0.3, 980 * k], [d, 700 * k]]), loud: curve([[0, 0], [d * 0.2, 1], [d * 0.6, 0.7], [d, 0]]), throat: [{ t: 0, at: [[1100, 250, 1], [2100, 420, 0.35]] }], breath: 0.12, tilt: 1500, seed: 3 + i });
        mixInto(y, v, t, 1 - i * 0.12); t += d + 0.14 + r() * 0.08;
      }
      return y;
    })();
  },
  crow() {
    return (function* () {
      const y = new Float32Array(Math.round(1.7 * SR));
      for (let i = 0; i < 3; i++) mixInto(y, yield* voice(0.32, { pitch: curve([[0, 330], [0.08, 390], [0.32, 300]]), loud: curve([[0, 0], [0.05, 1], [0.2, 0.7], [0.32, 0]]), throat: [{ t: 0, at: [[820, 260, 1], [1450, 380, 0.5]] }], breath: 0.4, tilt: 1300, rough: 2, seed: i + 1 }), i * 0.5, 1 - i * 0.15);
      return y;
    })();
  },
  frog(r) { return (function* () { const y = new Float32Array(Math.round(1.6 * SR)), q = prng(9); for (let c = 0; c < 2; c++) for (let i = 0; i < 9; i++) grain(y, 0.05 + c * 0.7 + i * 0.026, 0.5 * Math.sin(Math.PI * (i + 1) / 10), 560 + 90 * r(), 0.007, q, { wrap: false, bend: 0.12 }); yield; return y; })(); },
  cowbell(r) { return (function* () { const y = new Float32Array(Math.round(2.4 * SR)), q = prng(12); let t = 0.02; for (let i = 0; i < 5; i++) { const a = 0.35 + r() * 0.5; for (const [f, g, k] of [[523, 1, 0.14], [786, 0.6, 0.11], [1322, 0.25, 0.06], [1890, 0.1, 0.03]]) grain(y, t, a * g, f, k, q, { wrap: false }); t += 0.22 + r() * 0.32; yield; } return y; })(); },
  foghorn() { return voice(3.2, { pitch: curve([[0, 108], [0.3, 110], [2.6, 110], [3.2, 96]]), loud: curve([[0, 0], [0.4, 1], [2.5, 0.9], [3.2, 0]]), throat: [{ t: 0, at: [[220, 90, 1], [440, 160, 0.5], [110, 60, 0.8]] }], breath: 0.04, tilt: 500 }); },
  thunder() { return (function* () { const L = Math.round(5.5 * SR), y = yield* noise(L, prng(21)), r = prng(5); yield* lp(y, 150, 0.7); yield* lp(y, 240, 0.7); yield* hp(y, 38); const bumps = Array.from({ length: 7 }, () => [r() * 2.6, 0.4 + r()]); yield* pieces(L, (from, to) => { for (let i = from; i < to; i++) { const t = i / SR; let e = 0; for (const [b, a] of bumps) if (t > b) e += a * Math.exp(-(t - b) * 1.6) * Math.min(1, (t - b) * 9); y[i] *= e; } }, 2048); return edges(y, 0.05, 1.2); })(); },
};

// ---- things that go on and on ----
const BED = 5.4;
function* bed(kind) {
  const L = Math.round(BED * SR), rnd = prng(500 + kind.charCodeAt(0) * 3 + kind.length), y = new Float32Array(L);
  const soft = function* (f, q, g) { const n = yield* noise(L, rnd); yield* filt(n, coef('bp', f, q), true, y, g); };
  if (kind === 'leaves') { yield* soft(700, 0.4, 0.7); yield* soft(1900, 0.6, 0.3); yield* soft(260, 0.6, 0.5); }
  if (kind === 'wind') { yield* soft(230, 0.7, 1); yield* soft(420, 3, 0.8); yield* soft(610, 5, 0.35); }
  if (kind === 'surf') { yield* soft(420, 0.4, 0.9); yield* soft(1300, 0.45, 0.6); }
  if (kind === 'rain') {
    yield* soft(1500, 0.4, 0.45); yield* soft(380, 0.5, 0.22);
    for (let i = 0, n = Math.round(320 * BED); i < n; i++) { grain(y, rnd() * BED, 0.24 * Math.min(4, 0.4 * rnd() ** -0.55), 700 + 2300 * rnd() ** 1.5, 0.0012 + 0.003 * rnd(), rnd, { bend: 0.3, dirt: 0.2 }); if ((i & 31) === 31) yield; }
  }
  if (kind === 'crickets') {
    for (const [f, per, off, a] of [[3350, 9, 0, 1], [3620, 7, 0.31, 0.6], [3080, 6, 0.55, 0.45]]) for (let c = 0; c < per; c++) for (let p = 0; p < 3; p++) {
      const o = Math.round((c * BED / per + off + p * 0.042 + (c % 2) * 0.03) * SR), n = Math.round(0.026 * SR), g = a * (0.8 + 0.2 * rnd());
      for (let i = 0; i < n; i++) y[(o + i) % L] += g * Math.sin(Math.PI * i / n) ** 2 * Math.sin(TAU * f * i / SR);
      if (p === 2 && c % 3 === 2) yield;
    }
    return toRms(y, 0.05);
  }
  if (kind === 'cicada') { yield* soft(2900, 12, 1); yield* pieces(L, (from, to) => { for (let i = from; i < to; i++) { const t = i / L; y[i] *= (0.55 + 0.45 * Math.sin(TAU * 130 * t)) * (0.6 + 0.4 * Math.sin(TAU * t - 1)); } }); }
  yield* hp(y, 80, 0.7, true); yield* lp(y, 4200, 0.6, true);
  return yield* toRmsSlow(y, 0.12);
}
export function registerNature(bank) {
  bank.recipe('bed', bed);
  bank.recipe('bird', a => (function* () { const [k, n] = a.split('/'), y = yield* BIRDS[k](prng(1000 + (+n || 0) * 77 + k.charCodeAt(0))); yield; return edges(toPeak(y, 0.6), 0.004, 0.06); })());
}

// Who lives where. Birds: [kind, how often, loudness, how muffled by distance (Hz), versions, echo]
const D = { blackbird: [0.16, 5200, 3, 0.35], finch: [0.09, 5200, 2, 0.35], tit: [0.075, 5200, 2, 0.3], robin: [0.09, 5200, 3, 0.35], cuckoo: [0.095, 1800, 1, 0.8], pigeon: [0.17, 1700, 1, 0.45], owl: [0.15, 1500, 1, 0.9], chough: [0.11, 3600, 2, 0.8],
  woodpecker: [0.17, 2200, 1, 0.9], hawk: [0.09, 3000, 1, 1], gull: [0.13, 2600, 3, 0.5], crow: [0.14, 1500, 1, 0.7], frog: [0.13, 1800, 2, 0.4], cowbell: [0.075, 2200, 3, 0.7], foghorn: [0.18, 600, 1, 0.9], thunder: [0.42, 400, 1, 0.4] };
const PLACES = {
  meadow: { day: { blackbird: 4, finch: 3, tit: 2, cuckoo: 1.2, pigeon: 1.5, cowbell: 1.6 }, night: { owl: 1.2, frog: 2 }, every: 5, leaves: 0.035, wind: 0.02, crickets: 0.035 },
  pines: { day: { woodpecker: 1.3, finch: 2, tit: 2, blackbird: 2, cuckoo: 1.4, crow: 0.7 }, night: { owl: 3 }, every: 7.5, leaves: 0.06, wind: 0.045, crickets: 0.016 },
  coast: { day: { gull: 5, tit: 0.7 }, night: { gull: 0.3 }, every: 8, leaves: 0.012, wind: 0.04, surf: 0.15, crickets: 0.014 },
  autumn: { day: { robin: 4, pigeon: 2, crow: 1.6, tit: 1, woodpecker: 0.6 }, night: { owl: 2.5 }, every: 7, leaves: 0.06, wind: 0.025, crickets: 0.02 },
  canyon: { day: { hawk: 1.6, crow: 0.5, finch: 0.5 }, night: { owl: 1 }, every: 15, wind: 0.065, cicada: 0.007, crickets: 0.035 },
  snow: { day: { chough: 2, crow: 0.6, tit: 0.8 }, night: { owl: 0.8 }, every: 14, wind: 0.085 },
};
const step = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
export const nightness = h => 1 - step(4.8, 6.5, h) * (1 - step(19.6, 21.6, h));       // 0 = day, 1 = night

export class Nature {
  constructor(ctx, bank, out, echo) {
    Object.assign(this, { ctx, bank, out, echo });
    const L = (k, f, pan = 0, rate = 1) => new Loop(ctx, bank, 'bed:' + k, out, { f, pan, rate, urgency: 3 });
    this.beds = { leaves: L('leaves', 2400), wind: L('wind', 900), surf: L('surf', 900, -0.25), surf2: L('surf', 900, 0.4, 0.86), rain: L('rain', 3600), crickets: L('crickets', 5000, 0.35), cicada: L('cicada', 3400, -0.4) };
    this.next = 2; this.t = 0; this.waves = [{ at: 0, len: 9 }, { at: 4, len: 11 }]; this.region = null; this.rng = Math.random; this.sung = 0; this.last = '';
  }
  // s: { on 0..1, region, time, weather, speed }
  update(s, dt) {
    const P = PLACES[s.region] ?? PLACES.meadow, night = nightness(s.time), v = Math.min(1, Math.abs(s.speed) / 24), near = s.on * (1 - 0.62 * v), w = s.weather;
    this.t += dt;
    const t = this.t, gust = 0.62 + 0.3 * Math.sin(t * 0.31) + 0.2 * Math.sin(t * 0.83 + 1) + 0.1 * Math.sin(t * 1.7), windy = w === 'wind' ? 3 : w === 'snow' ? 1.7 : w === 'fog' ? 0.5 : 1, B = this.beds;
    B.leaves.set(near * (P.leaves ?? 0) * gust * Math.min(2.2, windy), 0.5, 1500 + 900 * gust);
    B.wind.set(near * Math.min(0.17, (P.wind ?? 0) * gust * windy), 0.5, 420 + 520 * gust, 0.9 + 0.16 * gust);
    // two swells that never quite agree: a slow gathering, a break, a long hiss back down the beach
    const sea = s.region === 'coast' ? (P.surf ?? 0) * near * (w === 'wind' ? 1.4 : w === 'fog' ? 0.75 : 1) : 0;
    this.waves.forEach((q, i) => {
      let u = (t - q.at) / q.len;
      if (u >= 1) { q.at = t; q.len = 7.5 + this.rng() * 5; u = 0; }
      const e = u < 0.3 ? step(0, 0.3, u) ** 2 : (1 - (u - 0.3) / 0.7) ** 1.7;
      B[i ? 'surf2' : 'surf'].set(sea * (0.16 + 0.84 * e) * (i ? 0.75 : 1), 0.25, 380 + 1500 * e, i ? 0.86 : 1);
    });
    B.rain.set(w === 'rain' ? s.on * 0.12 * (1 - 0.25 * v) : 0, 0.8, 3000);
    const warm = w === 'rain' || w === 'snow' ? 0.15 : 1;
    B.crickets.set(near * (P.crickets ?? 0) * night * warm, 1, undefined, s.region === 'canyon' ? 0.9 : 1);
    B.cicada.set(near * (P.cicada ?? 0) * (1 - night) * step(9, 12, s.time) * (1 - step(17, 19, s.time)) * warm, 1);

    this.next -= dt * (0.45 + 0.55 * (1 - v)) * (s.on > 0.05 ? 1 : 0);
    if (this.next > 0) return;
    const r = this.rng, dawn = s.time > 4.6 && s.time < 8.5 ? 1.7 : s.time > 17.5 && s.time < 20.5 ? 1.25 : 1, shy = w === 'rain' || w === 'snow' ? 3 : w === 'wind' ? 1.8 : 1;
    this.next = P.every * (0.35 + 1.3 * r()) * (night > 0.5 ? 2.2 : 1 / dawn) * shy;
    let who = null;
    if (w === 'rain' && r() < 0.22) who = 'thunder';
    else if (s.region === 'coast' && w === 'fog' && r() < 0.4) who = 'foghorn';
    else { const list = night > 0.5 ? P.night : P.day; let sum = 0; for (const k in list) sum += list[k]; let q = r() * sum; for (const k in list) { who = k; q -= list[k]; if (q < 0) break; } if (who === this.last && r() < 0.6) { this.next *= 0.5; return; } }
    if (who) this.call(who, near);
  }
  call(who, near = 1) {
    const [g, far, versions, echo] = D[who], r = this.rng, key = `bird:${who}/${Math.floor(r() * versions)}`, b = this.bank.get(key, 2);
    if (!b) { this.next = Math.min(this.next, 0.6); return; }       // being made: back in a moment
    this.last = who; this.sung++;
    const d = 0.45 + 0.55 * r();                                    // how near
    shot(this.ctx, b, this.out, { gain: g * near * d, rate: 0.96 + 0.08 * r(), pan: (r() * 2 - 1) * 0.75, muffle: far * (0.6 + 0.4 * d), echo: this.echo, echoGain: echo });
  }
  stop() { for (const k in this.beds) this.beds[k].stop(); }
}
