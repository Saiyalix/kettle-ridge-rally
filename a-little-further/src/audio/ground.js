// What the tyres and the air do: every surface has its own texture, louder and quicker with speed and when sliding. Owner: sound.
import { SR, prng, noise, pieces, lp, hp, filt, coef, grain, toRmsSlow } from './dsp.js';
import { Loop } from './loops.js';

const LEN = 2.7;
function* texture(kind) {
  const L = Math.round(LEN * SR), rnd = prng(300 + kind.length * 7 + kind.charCodeAt(0)), y = new Float32Array(L);
  const soft = function* (f, q, g, type = 'bp') { const n = yield* noise(L, rnd); yield* filt(n, coef(type, f, q), true, y, g); };
  const many = function* (perSecond, make) { const n = Math.round(perSecond * LEN); for (let i = 0; i < n; i++) { make(rnd() * LEN, Math.min(5, 0.35 * rnd() ** -0.6)); if ((i & 15) === 15) yield; } };
  if (kind === 'tarmac') { yield* soft(620, 0.5, 1); yield* soft(170, 0.8, 0.9); }
  if (kind === 'gravel') {
    yield* soft(260, 0.7, 0.5); yield* soft(1100, 0.6, 0.16);
    yield* many(430, (t, a) => grain(y, t, a * 0.5, 420 + 1500 * rnd() ** 1.6, 0.0016 + 0.003 * rnd(), rnd, { dirt: 0.35 }));
    yield* many(26, (t, a) => grain(y, t, a * 0.75, 220 + 260 * rnd(), 0.007, rnd, { dirt: 0.2 }));
  }
  if (kind === 'dirt') {
    yield* soft(240, 0.6, 0.8); yield* soft(600, 0.5, 0.3);
    yield* many(150, (t, a) => grain(y, t, a * 0.34, 230 + 700 * rnd() ** 1.5, 0.003 + 0.005 * rnd(), rnd, { dirt: 0.4 }));
  }
  if (kind === 'sand') {
    yield* soft(900, 0.45, 0.8); yield* soft(300, 0.7, 0.5);
    yield* pieces(L, (a, b) => { for (let i = a; i < b; i++) y[i] *= 1 + 0.22 * Math.sin(2 * Math.PI * 5 * i / L) + 0.14 * Math.sin(2 * Math.PI * 13 * i / L); });
  }
  if (kind === 'snow') {
    yield* soft(380, 0.6, 0.5);
    for (let c = 0; c < 26 * LEN; c++) {                                 // little crunches, each a handful of grains
      const t = c / 26 + rnd() * 0.02, a = 0.4 + rnd() * 0.8;
      for (let i = 0; i < 12; i++) grain(y, (t + rnd() * 0.03) % LEN, a * 0.42, 320 + 900 * rnd() ** 1.4, 0.002 + 0.004 * rnd(), rnd, { dirt: 0.5 });
      if (rnd() < 0.3) grain(y, t % LEN, 0.10, 620 + 200 * rnd(), 0.012, rnd, { bend: -0.25 });
      yield;
    }
  }
  if (kind === 'grass') {
    yield* soft(1500, 0.55, 0.75); yield* soft(320, 0.7, 0.35);
    const beats = Math.round(9 * LEN), s = Array.from({ length: beats }, () => 0.35 + 0.65 * rnd());
    yield* pieces(L, (from, to) => { for (let i = from; i < to; i++) { const u = i / L * beats, k = Math.floor(u), f = u - k, a = s[k % beats], b = s[(k + 1) % beats]; y[i] *= a + (b - a) * f * f * (3 - 2 * f); } });
  }
  if (kind === 'mud') {
    yield* soft(280, 0.8, 0.9);
    yield* many(38, (t, a) => grain(y, t, a * 0.4, 150 + 200 * rnd(), 0.016, rnd, { bend: 0.9, dirt: 0.15 }));
  }
  if (kind === 'water') {
    yield* soft(800, 0.4, 0.55); yield* soft(1900, 0.6, 0.18); yield* soft(260, 0.8, 0.5);
    yield* many(95, (t, a) => grain(y, t, a * 0.24, 380 + 800 * rnd(), 0.006 + 0.012 * rnd(), rnd, { bend: 0.5 }));
  }
  if (kind === 'ice') { yield* soft(1500, 0.9, 0.4); yield* soft(420, 0.8, 0.5); }
  if (kind === 'air') { yield* soft(420, 0.35, 1); yield* soft(150, 0.7, 0.7); }
  yield* hp(y, 70, 0.7, true); yield* lp(y, 3800, 0.6, true);
  return yield* toRmsSlow(y, 0.12);
}
export function registerGround(bank) { bank.recipe('ground', texture); }

// surface id -> texture, loudness, pitch, brightness at speed
const SURFACE = {
  tarmac: ['tarmac', 0.13, 1, 1000], gravel: ['gravel', 0.34, 1, 2500], dirt: ['dirt', 0.29, 1, 1700], sand: ['sand', 0.25, 1, 1500], snow: ['snow', 0.32, 1, 2000],
  mud: ['mud', 0.36, 1, 1400], puddle: ['water', 0.42, 1, 2600], ice: ['ice', 0.13, 1, 1900], ford: ['water', 0.5, 0.85, 2200], grass: ['grass', 0.23, 1, 2400], scree: ['gravel', 0.42, 0.8, 2100],
};
export const surfaces = Object.keys(SURFACE);

export class Ground {
  constructor(ctx, bank, out) {
    this.ctx = ctx; this.loops = {}; this.now = 'tarmac'; this.wet = 0;
    for (const k of ['tarmac', 'gravel', 'dirt', 'sand', 'snow', 'grass', 'mud', 'water', 'ice']) this.loops[k] = new Loop(ctx, bank, 'ground:' + k, out, { f: 1200, urgency: 6 });
    this.air = new Loop(ctx, bank, 'ground:air', out, { f: 400, urgency: 5 });
    this.rain = new Loop(ctx, bank, 'ground:water', out, { f: 1800, urgency: 3 });   // wet road under the tyres
  }
  // s: { on 0..1, speed m/s, surface, slide 0..1, grounded, weather }
  update(s, dt) {
    const v = Math.abs(s.speed), S = SURFACE[s.surface] ?? SURFACE.tarmac, up = !s.grounded, sl = Math.min(1, Math.abs(s.slide));
    const roll = Math.min(1, v / 26), move = Math.min(1, v / 2.5), g = up ? 0 : s.on * 0.74 * S[1] * move * (0.22 + 0.78 * roll ** 1.1) * (1 + 0.75 * sl * move);
    const bright = S[3] * (0.45 + 0.55 * roll) * (1 + 0.45 * sl);
    for (const k in this.loops) this.loops[k].set(k === S[0] ? g : 0, up ? 0.03 : 0.07, k === S[0] ? bright : undefined, k === S[0] ? S[2] * (0.72 + 0.42 * roll) : undefined);
    const wet = s.weather === 'rain' && S[0] !== 'water' && !up ? s.on * 0.16 * move * roll : 0;
    this.rain.set(wet, 0.15, 1500 + 900 * roll);
    const gust = 1 + 0.16 * Math.sin(this.ctx.currentTime * 0.7) + 0.1 * Math.sin(this.ctx.currentTime * 1.9 + 2);
    this.air.set(s.on * 0.27 * Math.min(1.2, v / 30) ** 1.8 * gust * (s.weather === 'wind' ? 1.25 : 1), 0.2, 260 + 620 * Math.min(1.2, v / 30));
  }
  stop() { for (const k in this.loops) this.loops[k].stop(); this.air.stop(); this.rain.stop(); }
}
