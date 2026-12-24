// The Transalp's heart: a 647 cc, 52-degree V-twin whose two bangs come unevenly (232 degrees apart, then 488),
// which gives the soft gallop at low revs and the smooth hum higher up. Owner: sound.
// Short loops of real bangs are made at a handful of engine speeds, each with the gas open and shut. All run in step;
// the two nearest are blended and stretched to the exact engine speed.
import { SR, prng, pieces, filt, coef, lp, hp, toRms, toRmsSlow } from './dsp.js';

export const IDLE = 1250, TOP = 7500;                 // rpm 0..1 in the contract
const OPEN = [1250, 1800, 2600, 3600, 4800, 6300], SHUT = [1250, 2300, 3900, 6000];
const GAP = 232 / 720;                                // the second bang, as a part of the two-turn cycle

function* engineLoop(rpm, open) {
  const cycle = 120 / rpm, N = Math.max(14, Math.round(2.1 / cycle)), L = Math.round(N * cycle * SR), rnd = prng(rpm + (open ? 1 : 2));
  const x = new Float32Array(L), hiss = new Float32Array(L), hiSpeed = (rpm - IDLE) / (TOP - IDLE);
  const wide = (open ? 0.72 : 1.0) * (1 - 0.35 * hiSpeed) / 1000;
  const n = Math.round(0.02 * SR), puff = new Float32Array(n); for (let i = 0; i < n; i++) puff[i] = Math.exp(-i / (0.0055 * SR)) * Math.min(1, i / (0.0008 * SR));
  for (let c = 0; c < N; c++) for (let j = 0; j < 2; j++) {
    const uneven = open ? 0.07 : 0.24;
    let amp = (j ? 0.84 : 1) * (1 + (rnd() - 0.5) * 2 * uneven);
    if (!open && rpm > 2000 && rnd() < 0.10) amp *= 1.5;             // a soft burble when you let go of the gas
    const at = (c + (j ? GAP : 0) + (rnd() - 0.5) * (open ? 0.006 : 0.014)) * L / N, a = wide * (j ? 1.12 : 1) * SR;
    const p0 = Math.ceil(at);
    for (let i = 0; i < n; i++) {
      const t = i + p0 - at, u = t / a, v = Math.max(0, (t - a * 2.2) / (a * 2.4)), q = ((p0 + i) % L + L) % L;
      if (u < 14) x[q] += amp * (u * Math.exp(1 - u) - 0.5 * v * Math.exp(1 - v));
      hiss[q] += amp * (rnd() * 2 - 1) * puff[i];
    }
    if (j && (c & 3) === 0) yield;
  }
  // pipe, silencer and airbox: each rings a little at its own note
  const y = new Float32Array(L);
  for (let i = 0; i < L; i++) y[i] = x[i] * 0.10;
  const ring = open ? [[95, 2.2, 0.22], [185, 3, 0.42], [300, 3, 0.8], [445, 2.8, 1.2], [660, 2.6, 1.35], [960, 2.2, 1.0], [1400, 1.8, 0.42]]
                    : [[92, 2.2, 0.24], [175, 3, 0.46], [280, 3.2, 0.8], [410, 3, 1.1], [600, 2.6, 1.05], [880, 2.2, 0.55]];
  for (const [f, q, g] of ring) yield* filt(x, coef('bp', f, q), true, y, g * 1.7);
  yield* filt(hiss, coef('bp', open ? 620 : 460, 0.7), true, y, open ? 0.5 : 0.32);
  yield* hp(y, 92, 0.6, true);
  yield* lp(y, open ? 2100 : 1300, 0.6, true);
  yield* toRmsSlow(y, 0.12);
  yield* pieces(L, (a, b) => { for (let i = a; i < b; i++) y[i] = 0.2 * Math.tanh(y[i] / 0.2); });    // round off the hardest edge of every bang
  return yield* toRmsSlow(y, 0.12);
}
function* starterLoop() {                             // the starter motor turning it over, then it catches
  const L = Math.round(0.62 * SR), y = new Float32Array(L), rnd = prng(8);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < L; i++) {
    const t = i / SR, push = 0.5 + 0.5 * Math.cos(2 * Math.PI * (t * 7.5)), f = 150 + 45 * push;
    ph += f / SR; ph2 += f * 4.98 / SR;
    y[i] = (Math.sin(2 * Math.PI * ph) * 0.7 + Math.sin(2 * Math.PI * ph2) * 0.09 + (rnd() - 0.5) * 0.22) * (0.45 + 0.55 * push) * Math.min(1, t / 0.03) * Math.min(1, (0.62 - t) / 0.12);
  }
  yield; yield* lp(y, 1100, 0.6); yield* hp(y, 90);
  return toRms(y, 0.1);
}

export function registerEngine(bank) {
  bank.recipe('engine', a => { const [rpm, open] = a.split('/'); return engineLoop(+rpm, open === '1'); });
  bank.recipe('starter', starterLoop);
}
const KEYS = [...OPEN.map(r => ({ rpm: r, open: 1 })), ...SHUT.map(r => ({ rpm: r, open: 0 }))].map(k => ({ ...k, key: `engine:${k.rpm}/${k.open}` }));
// Weights of the loops around this engine speed.
function blend(list, rpm, i) {
  const x = Math.log(rpm), at = Math.log(list[i]);
  if (i > 0 && x < at) return Math.max(0, 1 - (at - x) / (at - Math.log(list[i - 1])));
  if (i < list.length - 1 && x > at) return Math.max(0, 1 - (x - at) / (Math.log(list[i + 1]) - at));
  return 1;
}

export class Engine {
  constructor(ctx, bank, out) {
    Object.assign(this, { ctx, bank, out });
    this.on = false; this.voices = null; this.rpm = 0; this.gas = 0; this.lastRpm = 0; this.cut = 0; this.tired = 0; this.offAt = -9; this.flare = 0;
    this.cough = 0; this.nextCough = 0; this.gear = null; this.dead = 0; this.ran = false; this.level = 0; this.born = 0; this.wake = null; this.shoot = 0;
  }
  prepare() { let all = true; for (const k of KEYS) if (!this.bank.get(k.key, 9)) all = false; this.bank.get('starter', 8); return all; }

  // s: { run, rpm 0..1, gas 0..1, gear?, limp?, noFuel?, far 0..1, wake 0..1 (how far the trip has woken the bike up), shoot 0..1 (the push after a slide) }
  update(s, dt) {
    const t = this.ctx.currentTime;
    this.dead = s.noFuel ? this.dead + dt : 0;
    const run = s.run && this.dead < 2.6;             // out of fuel: it coughs a few times and gives up
    if (run && !this.voices) {
      if (!this.prepare()) return;
      this.start(t);
    }
    if (!this.voices) { this.rpm = 0; return; }
    if (!run) {
      if (this.on) { this.on = false; this.offAt = t; this.amp.gain.setTargetAtTime(0, t, s.noFuel ? 0.12 : 0.22); }
      else if (t - this.offAt > 1.8) this.stop();
      return;
    }
    if (!this.on) { this.on = true; this.starts(t); }

    // a gear change: the revs drop while the gas is on. Breathe out for a moment, so it slides instead of jumping
    const drop = (this.lastRpm - s.rpm) / Math.max(dt, 0.004), shifted = s.gear != null ? this.gear != null && s.gear > this.gear : drop > 2.2 && s.gas > 0.15;
    this.lastRpm = s.rpm; this.gear = s.gear;
    if (shifted && this.cut <= 0) this.cut = 0.16;
    this.cut -= dt;
    this.flare = Math.max(0, this.flare - dt * 0.55);
    // woken: 0 = a gentle putt-putt (it hardly revs), 1 = full and throaty. The boost after a slide: a short happy swell.
    const woken = 1 - (1 - Math.min(1, Math.max(0, s.wake ?? 0.4))) ** 1.6, push = Math.min(1, Math.max(0, s.shoot ?? 0));
    this.wake = this.wake == null ? woken : this.wake + (woken - this.wake) * (1 - Math.exp(-dt / 2));
    this.shoot += ((this.cut > 0 ? 0.4 : 1) * push - this.shoot) * (1 - Math.exp(-dt / (push > this.shoot ? 0.09 : 0.25)));
    let want = Math.min(1.03, Math.max(0, s.rpm) * (0.8 + 0.2 * this.wake) + this.flare * 0.32 + this.shoot * 0.07), gas = this.cut > 0 ? 0 : s.gas;
    // limping, or the last drops of petrol: now and then a bang goes missing and the revs sag
    const ill = s.noFuel ? 1 : s.limp ? 0.45 : 0;
    if (ill && t > this.nextCough) { this.cough = 0.07 + Math.random() * 0.12 * (1 + ill); this.nextCough = t + this.cough + 0.12 + Math.random() * (ill > 0.9 ? 0.35 : 1.7); }
    this.cough -= dt;
    const coughing = ill && this.cough > 0;
    if (coughing) { want *= 0.8; gas = 0; }
    this.rpm += (want - this.rpm) * (1 - Math.exp(-dt / (this.cut > 0 ? 0.075 : 0.05)));
    this.gas += (gas - this.gas) * (1 - Math.exp(-dt / (gas > this.gas ? 0.07 : 0.11)));

    // on a long steady ride the engine steps back a little, the way your ears do it
    const steady = Math.abs(drop) < 0.25 && !ill && s.rpm > 0.12;
    this.tired += ((steady ? 1 : 0) - this.tired) * (1 - Math.exp(-dt / (steady ? 9 : 1.6)));

    const sway = 1 + 0.004 * Math.sin(t * 0.9) + 0.003 * Math.sin(t * 2.3 + 1), rpm = (IDLE + (TOP - IDLE) * this.rpm) * sway, u = this.rpm, g = this.gas;
    if (t - this.turned > (shifted ? 40 : 90)) this.turn(t, rpm);
    for (const v of this.voices) {
      const list = v.open ? OPEN : SHUT, w = blend(list, rpm, list.indexOf(v.rpm)) ** 0.7 * (v.open ? g ** 0.7 : (1 - g) ** 0.7);
      v.g.gain.setTargetAtTime(w < 0.002 ? 0 : w, t, 0.025);
      v.src.playbackRate.setTargetAtTime(rpm / v.rpm, t, 0.03);          // the same for all, so they stay in step
    }
    const far = s.far ?? 1, k = this.wake, z = this.shoot * g, loud = (0.23 + 0.20 * g + 0.06 * u) * (0.84 + 0.2 * k + 0.2 * z) * (1 - 0.28 * this.tired) * (this.cut > 0 ? 0.78 : 1) * (coughing ? 0.3 : 1);
    this.level = loud * far * Math.min(1, Math.max(0, (t - this.born) / 0.25));
    this.throat.gain.setTargetAtTime(-3 + 6 * k + 3 * z + 1.5 * g * k, t, 0.12);
    this.amp.gain.setTargetAtTime(this.level, t, coughing ? 0.012 : 0.05);
    this.lid.frequency.setTargetAtTime((850 + 550 * u + 1500 * g * (0.5 + 0.5 * u) + 350 * g) * (0.66 + 0.5 * k + 0.25 * z) * (0.45 + 0.55 * far), t, 0.06);
  }

  starts(t) {                                          // turning the key: only after it has been quiet for a while
    if (this.ran && t - this.offAt > 1.2) {
      const b = this.bank.get('starter');
      if (b) {
        const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
        src.buffer = b; g.gain.value = 0.42; src.connect(g); g.connect(this.out); src.onended = () => { src.disconnect(); g.disconnect(); }; src.start(t);
        this.born = t + 0.5;
      }
      this.flare = 1; this.rpm = 0.02;
    } else this.born = t;
    this.ran = true; this.lastRpm = 1e-3; this.tired = 0;
  }
  start(t) {
    const c = this.ctx;
    this.amp = c.createGain(); this.amp.gain.value = 0;
    this.lid = c.createBiquadFilter(); this.lid.type = 'lowpass'; this.lid.Q.value = 0.5; this.lid.frequency.value = 700;
    this.throat = c.createBiquadFilter(); this.throat.type = 'peaking'; this.throat.frequency.value = 520; this.throat.Q.value = 0.5; this.throat.gain.value = 0;
    this.lid.connect(this.throat); this.throat.connect(this.amp); this.amp.connect(this.out);
    this.turn(t, IDLE);
  }
  // A fresh set of loops, all begun at once and all on the first bang. Over many minutes they creep out of step by a
  // hair, so now and then (in a gear change if there is one) a new set takes over.
  turn(t, rpm) {
    const c = this.ctx, old = this.voices;
    if (old) for (const v of old) { v.g.gain.setTargetAtTime(0, t, 0.02); v.src.onended = () => { v.src.disconnect(); v.g.disconnect(); }; v.src.stop(t + 0.2); }
    this.voices = KEYS.map(k => {
      const src = c.createBufferSource(), g = c.createGain();
      src.buffer = this.bank.get(k.key); src.loop = true; src.playbackRate.value = rpm / k.rpm; g.gain.value = 0;
      src.connect(g); g.connect(this.lid); src.start(t + 0.02);
      return { ...k, src, g };
    });
    this.turned = t;
  }
  stop() {
    if (!this.voices) return;
    for (const v of this.voices) { try { v.src.stop(); } catch {} v.src.disconnect(); v.g.disconnect(); }
    this.lid.disconnect(); this.throat.disconnect(); this.amp.disconnect(); this.voices = null;
    if (this.on) { this.on = false; this.offAt = this.ctx.currentTime; }
  }
}
