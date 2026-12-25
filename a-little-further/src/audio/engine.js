// The hearts of the two bikes. The Transalp's: a 647 cc, 52-degree V-twin whose two bangs come unevenly (232 degrees apart, then 488),
// which gives the soft gallop at low revs and the smooth hum higher up. The CRF's: 286 cc, one cylinder, one bang every two turns: a dry quick thump
// at rest, lively and raspy higher up, kept polite by its silencer. Owner: sound.
// Short loops of real bangs are made at a handful of engine speeds, each with the gas open and shut. All run in step;
// the two nearest are blended and stretched to the exact engine speed.
import { SR, prng, pieces, filt, coef, lp, hp, toRms, toRmsSlow } from './dsp.js';

// idle, top: rpm 0..1 in the contract. open, shut: the speeds that loops are made at. bangs: [when in the two-turn cycle, how hard]. wide: length of a bang (ms, gas open / shut).
// ring: notes of pipe, silencer and airbox [Hz, sharpness, loudness]. tick: valves and chain. rasp: extra edge at high revs. lid: how much of the top gets out.
export const VOICES = {
  vtwin: { idle: 1250, top: 7500, open: [1250, 1800, 2600, 3600, 4800, 6300], shut: [1250, 2300, 3900, 6000], bangs: [[0, 1], [232 / 720, 0.84]], wide: [0.72, 1.0], low: 92, lp: [2100, 1300], hiss: [620, 460], air: [0.5, 0.32], tick: 0, rasp: 0,
    ring: [[[95, 2.2, 0.22], [185, 3, 0.42], [300, 3, 0.8], [445, 2.8, 1.2], [660, 2.6, 1.35], [960, 2.2, 1.0], [1400, 1.8, 0.42]], [[92, 2.2, 0.24], [175, 3, 0.46], [280, 3.2, 0.8], [410, 3, 1.1], [600, 2.6, 1.05], [880, 2.2, 0.55]]], throat: 520, lid: 1, loud: 1 },
  single: { idle: 1400, top: 8500, open: [1400, 2100, 3100, 4400, 6000, 7700], shut: [1400, 2700, 4600, 7200], bangs: [[0, 1]], wide: [0.52, 0.74], low: 105, lp: [2900, 1650], hiss: [980, 640], air: [0.62, 0.34], tick: 0.16, rasp: 0.55,
    ring: [[[128, 2.4, 0.42], [232, 2.8, 0.62], [385, 2.6, 0.9], [560, 2.4, 1.15], [830, 2.2, 1.3], [1210, 2.0, 1.05], [1780, 1.7, 0.6]], [[124, 2.4, 0.46], [220, 2.8, 0.66], [360, 2.8, 0.95], [520, 2.6, 1.05], [760, 2.2, 0.85], [1100, 2.0, 0.4]]], throat: 690, lid: 1.22, loud: 0.93 },
};
export const IDLE = VOICES.vtwin.idle, TOP = VOICES.vtwin.top;

function* engineLoop(V, rpm, open) {
  const o = open ? 0 : 1, two = V.bangs.length, cycle = 120 / rpm, N = Math.max(14, Math.round(2.1 / cycle)), L = Math.round(N * cycle * SR), rnd = prng(rpm + (open ? 1 : 2));
  const x = new Float32Array(L), hiss = new Float32Array(L), hiSpeed = (rpm - V.idle) / (V.top - V.idle);
  const wide = V.wide[o] * (1 - 0.35 * hiSpeed) / 1000;
  const n = Math.round(0.02 * SR), puff = new Float32Array(n); for (let i = 0; i < n; i++) puff[i] = Math.exp(-i / (0.0055 * SR)) * Math.min(1, i / (0.0008 * SR));
  for (let c = 0; c < N; c++) for (let j = 0; j < two; j++) {
    const uneven = open ? 0.07 : 0.24;
    let amp = V.bangs[j][1] * (1 + (rnd() - 0.5) * 2 * uneven);
    if (!open && rpm > 2000 && rnd() < 0.10) amp *= 1.5;             // a soft burble when you let go of the gas
    const at = (c + V.bangs[j][0] + (rnd() - 0.5) * (open ? 0.006 : 0.014)) * L / N, a = wide * (j ? 1.12 : 1) * SR;
    const p0 = Math.ceil(at);
    for (let i = 0; i < n; i++) {
      const t = i + p0 - at, u = t / a, v = Math.max(0, (t - a * 2.2) / (a * 2.4)), q = ((p0 + i) % L + L) % L;
      if (u < 14) x[q] += amp * (u * Math.exp(1 - u) - 0.5 * v * Math.exp(1 - v));
      hiss[q] += amp * (rnd() * 2 - 1) * puff[i];
    }
    if (V.tick) for (let k = 0; k < 2; k++) {                          // valves: a small dry tick, twice a cycle
      const p = Math.round((c + 0.31 + 0.5 * k) * L / N), g = V.tick * (0.6 + 0.8 * rnd()) * (1 - 0.6 * hiSpeed); for (let i = 0; i < 90; i++) hiss[(p + i) % L] += g * (rnd() * 2 - 1) * Math.exp(-i / 16) * 2.2;
    }
    if (j === two - 1 && (c & 3) === 0) yield;
  }
  // pipe, silencer and airbox: each rings a little at its own note
  const y = new Float32Array(L);
  for (let i = 0; i < L; i++) y[i] = x[i] * 0.10;
  for (const [f, q, g] of V.ring[o]) yield* filt(x, coef('bp', f, q), true, y, g * 1.7);
  yield* filt(hiss, coef('bp', V.hiss[o], 0.7), true, y, V.air[o] * (1 + V.rasp * hiSpeed));
  yield* hp(y, V.low, 0.6, true);
  yield* lp(y, V.lp[o], 0.6, true);
  yield* toRmsSlow(y, 0.12);
  yield* pieces(L, (a, b) => { for (let i = a; i < b; i++) y[i] = 0.2 * Math.tanh(y[i] / 0.2); });    // round off the hardest edge of every bang
  if (V.rasp && open) {                                 // the rasp: the pipe folds the hardest edges over, more and more towards the top
    const k = V.rasp * hiSpeed; yield* pieces(L, (a, b) => { for (let i = a; i < b; i++) { const v = y[i] / 0.12; y[i] += 0.12 * k * 0.5 * (v * Math.abs(v) - v * 0.7) / (1 + 0.6 * v * v); } }); yield* hp(y, V.low, 0.6, true); yield* lp(y, 3400, 0.6, true);
  }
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
  bank.recipe('engine', a => { const [v, rpm, open] = a.split('/'); return engineLoop(VOICES[v], +rpm, open === '1'); });
  bank.recipe('starter', starterLoop);
}
for (const v in VOICES) VOICES[v].keys = [...VOICES[v].open.map(r => ({ rpm: r, open: 1 })), ...VOICES[v].shut.map(r => ({ rpm: r, open: 0 }))].map(k => ({ ...k, key: `engine:${v}/${k.rpm}/${k.open}` }));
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
    this.cough = 0; this.nextCough = 0; this.gear = null; this.dead = 0; this.ran = false; this.level = 0; this.born = 0; this.wake = null; this.shoot = 0; this.V = this.next = VOICES.vtwin;
  }
  setVoice(v) { this.next = VOICES[v] || VOICES.vtwin; if (!this.voices) this.V = this.next; }        // while it runs, the new one takes over as soon as its loops are made
  prepare(V = this.V) { let all = true; for (const k of V.keys) if (!this.bank.get(k.key, 9)) all = false; this.bank.get('starter', 8); return all; }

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
    if (this.next !== this.V && this.prepare(this.next)) { this.V = this.next; this.throat.frequency.value = this.V.throat; this.turn(t, this.V.idle + (this.V.top - this.V.idle) * this.rpm); }
    const V = this.V;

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

    const sway = 1 + 0.004 * Math.sin(t * 0.9) + 0.003 * Math.sin(t * 2.3 + 1), rpm = (V.idle + (V.top - V.idle) * this.rpm) * sway, u = this.rpm, g = this.gas;
    if (t - this.turned > (shifted ? 40 : 90)) this.turn(t, rpm);
    for (const v of this.voices) {
      const list = v.open ? V.open : V.shut, w = blend(list, rpm, list.indexOf(v.rpm)) ** 0.7 * (v.open ? g ** 0.7 : (1 - g) ** 0.7);
      v.g.gain.setTargetAtTime(w < 0.002 ? 0 : w, t, 0.025);
      v.src.playbackRate.setTargetAtTime(rpm / v.rpm, t, 0.03);          // the same for all, so they stay in step
    }
    const far = s.far ?? 1, k = this.wake, z = this.shoot * g, loud = V.loud * (0.23 + 0.20 * g + 0.06 * u) * (0.84 + 0.2 * k + 0.2 * z) * (1 - 0.28 * this.tired) * (this.cut > 0 ? 0.78 : 1) * (coughing ? 0.3 : 1);
    this.level = loud * far * Math.min(1, Math.max(0, (t - this.born) / 0.25));
    this.throat.gain.setTargetAtTime(-3 + 6 * k + 3 * z + 1.5 * g * k, t, 0.12);
    this.amp.gain.setTargetAtTime(this.level, t, coughing ? 0.012 : 0.05);
    this.lid.frequency.setTargetAtTime(V.lid * (850 + 550 * u + 1500 * g * (0.5 + 0.5 * u) + 350 * g) * (0.66 + 0.5 * k + 0.25 * z) * (0.45 + 0.55 * far), t, 0.06);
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
    this.throat = c.createBiquadFilter(); this.throat.type = 'peaking'; this.throat.frequency.value = this.V.throat; this.throat.Q.value = 0.5; this.throat.gain.value = 0;
    this.lid.connect(this.throat); this.throat.connect(this.amp); this.amp.connect(this.out);
    this.turn(t, this.V.idle);
  }
  // A fresh set of loops, all begun at once and all on the first bang. Over many minutes they creep out of step by a
  // hair, so now and then (in a gear change if there is one) a new set takes over.
  turn(t, rpm) {
    const c = this.ctx, old = this.voices;
    if (old) for (const v of old) { v.g.gain.setTargetAtTime(0, t, 0.02); v.src.onended = () => { v.src.disconnect(); v.g.disconnect(); }; v.src.stop(t + 0.2); }
    this.voices = this.V.keys.map(k => {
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
