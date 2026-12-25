// What the bike itself says on bad ground: a soft clunk and a squeak when the springs go deep, the chain that slaps on washboard, stones that ping
// against the belly pan, water that rushes round the wheels and drips off. Owner: sound.
// s: { on 0..1, speed m/s, surface, grounded, shake 0..1, forkF, forkR (0 = normal, 1 = fully in), depth (water, m), light (true: the CRF, higher and thinner) }. Without shake and forks it guesses from the ground.
import { SR, prng, noise, lp, hp, filt, coef, grain, toRmsSlow } from './dsp.js';
import { Loop, shot } from './loops.js';

function* rushing(kind) {
  const len = 2.3, L = Math.round(len * SR), r = prng(kind === 'chain' ? 71 : kind === 'deep' ? 73 : 77), y = new Float32Array(L);
  if (kind === 'chain') {                                                // a loose chain on its rubber slide: short dull slaps with a little jingle behind each
    const n = Math.round(13 * len); for (let i = 0; i < n; i++) { const t = (i + (r() - 0.5) * 0.5) / n * len, a = 0.35 + 0.65 * r() ** 1.5; grain(y, (t + len) % len, a, 240 + 60 * r(), 0.010, r, { dirt: 0.35 }); for (let k = 0; k < 4; k++) grain(y, (t + len + 0.004 + k * 0.011 * (0.7 + r())) % len, a * 0.30 / (k + 1), 1150 + 900 * r(), 0.004, r, { dirt: 0.25 }); if ((i & 3) === 3) yield; }
    yield* lp(y, 2600, 0.6, true); yield* hp(y, 130, 0.7, true); return yield* toRmsSlow(y, 0.09);
  }
  // deep water: a low full rush with glugs in it
  const n = yield* noise(L, r); yield* filt(n, coef('bp', 210, 0.7), true, y, 1); yield* filt(n, coef('bp', 520, 0.6), true, y, 0.6);
  for (let i = 0; i < 60; i++) { grain(y, r() * len, 0.2 + 0.35 * r(), 170 + 300 * r(), 0.014 + 0.02 * r(), r, { bend: 0.8 }); if ((i & 15) === 15) yield; }
  yield* hp(y, 70, 0.7, true); yield* lp(y, 1500, 0.6, true); return yield* toRmsSlow(y, 0.12);
}
export function registerSprings(bank) { bank.recipe('springs', rushing); }

const ROUGH = { gravel: 0.30, scree: 0.7, dirt: 0.25, grass: 0.35, mud: 0.2, ford: 0.4, sand: 0.12, snow: 0.1 }, STONES = { gravel: 1, scree: 1.6, ford: 0.35, dirt: 0.22 };
const step = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
export class Springs {
  constructor(ctx, bank, out) {
    Object.assign(this, { ctx, bank, out }); this.chain = new Loop(ctx, bank, 'springs:chain', out, { f: 1800, urgency: 3 }); this.deep = new Loop(ctx, bank, 'springs:deep', out, { f: 900, urgency: 3 });
    this.was = [0, 0]; this.quiet = 0; this.squeak = 0; this.stone = 0.3; this.wet = 0; this.drip = 0.1; this.air = true;
  }
  one(k, gain, rate, pan = 0, muffle = 0) { const b = this.bank.get('cue:' + k, 2.4); if (b) shot(this.ctx, b, this.out, { gain, rate, pan, muffle }); }
  update(s, dt) {
    const v = Math.abs(s.speed), up = !s.grounded, k = s.light ? 1.16 : 1, on = s.on > 0.3 ? s.on : 0, shake = Number.isFinite(s.shake) ? s.shake : (ROUGH[s.surface] || 0) * step(3, 16, v);
    for (const n of ['clunk', 'squeak', 'ping', 'drop']) this.bank.get('cue:' + n, 1.6);
    // the springs: how fast each goes in, and how deep it gets
    this.quiet -= dt; this.squeak -= dt; [s.forkF, s.forkR].forEach((f, i) => {
      if (!Number.isFinite(f)) return; const rate = (f - this.was[i]) / dt, deep = f > 0.62 && this.was[i] <= 0.62; this.was[i] = f; if (!on) return;
      if (deep && rate > 2.5 && this.quiet <= 0) { const h = Math.min(1, 0.25 + rate / 22 + step(0.8, 1, f) * 0.3); this.quiet = 0.22; this.one('clunk', on * 0.40 * h, k * (i ? 0.92 : 1.04) * (0.97 + Math.random() * 0.06)); if (h > 0.45 && this.squeak <= 0) { this.squeak = 1.1; this.late = { at: this.ctx.currentTime + 0.11, g: on * 0.085 * h, r: k * (0.94 + Math.random() * 0.12) }; } }
    });
    if (this.late && this.ctx.currentTime >= this.late.at) { this.one('squeak', this.late.g, this.late.r); this.late = null; }
    // the chain: only when it really rattles, and quicker with speed
    const slap = up ? 0 : step(0.28, 0.85, shake) * step(3, 9, v); this.chain.set(on * 0.21 * slap, up ? 0.05 : 0.1, 1300 + 900 * slap, k * (0.8 + 0.035 * Math.min(14, v)));
    // stones against the belly pan
    const few = (STONES[s.surface] || 0) * step(5, 20, v) * (0.5 + shake); this.stone -= up ? 0 : dt * few * 3.4; if (this.stone < 0) { this.stone = 0.3 + 1.4 * Math.random(); if (on) this.one('ping', on * (0.05 + 0.13 * Math.random() ** 2), (s.light ? 1.12 : 0.92) * (0.8 + 0.45 * Math.random()), (Math.random() - 0.5) * 0.5); }
    // water: the deeper the lower and fuller
    const d = Number.isFinite(s.depth) && s.depth > 0 ? s.depth : s.surface === 'ford' ? 0.16 : 0, f = up ? 0 : step(0.03, 0.30, d); this.deep.set(on * 0.42 * f * (0.12 + 0.88 * step(0.3, 9, v)), 0.09, 420 + 60 * v + 300 * (1 - f), 0.86 + 0.014 * Math.min(16, v));
    if (d > 0.04) this.wet = 1; else if (this.wet > 0) { this.wet -= dt * (0.16 + 0.02 * v); this.drip -= dt; if (this.drip < 0) { this.drip = 0.05 + (0.05 + 0.4 * (1 - this.wet)) * Math.random() * 2; if (on) this.one('drop', on * 0.07 * (0.3 + this.wet) * (0.4 + Math.random()), 0.8 + 0.6 * Math.random(), (Math.random() - 0.5) * 0.6); } }
  }
  stop() { this.chain.stop(); this.deep.stop(); this.late = null; this.wet = 0; }
}
