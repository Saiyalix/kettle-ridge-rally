// Every sound in the game, made live with Web Audio (no sound files). Owner: sound.
//   Engines per bike type: 'single' thumper, 'twostroke' buzz, 'four' screaming four-cylinder, 'electric'
//   whine, 'hover' jet hum. Plus wind, the crunch of the ground, sliding, knocks, landings, and the beeps
//   of the countdown, splits, laps and the finish.
// The browser only allows sound after a tap or key press: call unlock() from a click handler.

export class Sound {
  constructor() { this.ctx = null; this.volume = 0.8; this.voice = null; this.muted = false; this.rpm = 0; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp); comp.connect(ctx.destination);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.wind = this.noiseChain('lowpass', 400, 0.7);
      this.ground = this.noiseChain('bandpass', 900, 1.2);
      this.scrub = this.noiseChain('bandpass', 2400, 1.4);
      this.squeal = ctx.createOscillator(); this.squeal.type = 'triangle'; this.squeal.frequency.value = 1150;
      this.squealGain = ctx.createGain(); this.squealGain.gain.value = 0;
      this.squeal.connect(this.squealGain); this.squealGain.connect(this.master); this.squeal.start();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { this.ctx = null; }
  }

  noiseChain(type, freq, q) {
    const ctx = this.ctx, src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    return { f, g };
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.05); }
  mute(on) { this.muted = on; this.setVolume(this.volume); }

  // Engine for one bike (the rider's). Replaces the one before.
  setEngine(spec) {
    if (!this.ctx) return;
    this.stopEngine();
    const ctx = this.ctx, S = spec.sound, out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.value = 1200;
    out.gain.value = 0;
    lp.connect(out); out.connect(this.master);
    const oscs = [], gains = [];
    const add = (type, mult, gain, detune = 0, wave = null) => {
      const o = ctx.createOscillator();
      if (wave) o.setPeriodicWave(wave); else o.type = type;
      o.detune.value = detune;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(g); g.connect(lp); o.start();
      oscs.push({ o, mult }); gains.push(g);
    };
    const harmonics = (amps) => {
      const re = new Float32Array(amps.length + 1), im = new Float32Array(amps.length + 1);
      amps.forEach((a, i) => { im[i + 1] = a; });
      return ctx.createPeriodicWave(re, im);
    };
    let hiss = null;
    if (S.kind === 'single') {
      add(null, 1, 0.55, 0, harmonics([1, 0.85, 0.7, 0.55, 0.5, 0.35, 0.3, 0.22, 0.18, 0.12, 0.1, 0.08]));
      add('square', 2, 0.12, 6);
    } else if (S.kind === 'twostroke') {
      add('sawtooth', 1, 0.45); add('sawtooth', 1, 0.3, 12); add('square', 3, 0.08);
    } else if (S.kind === 'four') {
      add('sawtooth', 1, 0.35); add('sawtooth', 1, 0.3, 9); add('square', 0.5, 0.18); add(null, 2, 0.1, 0, harmonics([1, 0.5, 0.3]));
    } else if (S.kind === 'electric') {
      add('sine', 1, 0.5); add('triangle', 3.01, 0.12); add('sine', 7.9, 0.05);
    } else {
      add('sine', 1, 0.35); add('triangle', 2.02, 0.1);
      hiss = this.noiseChain('bandpass', 500, 2.5);
    }
    this.voice = { spec, out, lp, oscs, gains, hiss };
  }

  stopEngine() {
    const v = this.voice;
    if (!v) return;
    const t = this.ctx.currentTime;
    v.out.gain.setTargetAtTime(0, t, 0.05);
    setTimeout(() => { for (const { o } of v.oscs) { try { o.stop(); } catch {} } v.out.disconnect(); if (v.hiss) v.hiss.g.disconnect(); }, 300);
    this.voice = null;
  }

  // Once a frame while riding. s: { v, throttle, slide (0..1), surface, loose, air, wind (world), on }
  update(s, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = 0.05;
    const v = this.voice;
    const speed = Math.abs(s.v);
    if (v) {
      const spec = v.spec, S = spec.sound;
      const target = rpmOf(spec, speed, s.throttle, s.air);
      this.rpm += (target - this.rpm) * Math.min(1, dt * (target > this.rpm ? 9 : 5));
      let f;
      if (S.kind === 'electric') f = 140 + speed * 13 + s.throttle * 20;
      else if (S.kind === 'hover') f = 70 + speed * 2.6 + s.throttle * 25;
      else if (S.kind === 'four') f = this.rpm / 30;
      else if (S.kind === 'twostroke') f = this.rpm / 60;
      else f = this.rpm / 60;                   // single: one bang every two turns, but its harmonics carry it
      for (const { o, mult } of v.oscs) o.frequency.setTargetAtTime(f * mult, t, 0.02);
      const load = s.on ? 0.35 + 0.65 * s.throttle : 0.2;
      v.lp.frequency.setTargetAtTime(500 + load * (S.kind === 'four' ? 5200 : 2800) + this.rpm * 0.05, t, k);
      const g = s.on ? (0.16 + 0.12 * s.throttle) * (S.tone ?? 0.5) * 1.6 : 0;
      v.out.gain.setTargetAtTime(g, t, 0.06);
      if (v.hiss) { v.hiss.f.frequency.setTargetAtTime(300 + speed * 18, t, k); v.hiss.g.gain.setTargetAtTime(s.on ? 0.05 + speed * 0.0025 : 0, t, k); }
    }
    const on = s.on ? 1 : 0;
    this.wind.f.frequency.setTargetAtTime(250 + speed * 22, t, k);
    this.wind.g.gain.setTargetAtTime(on * (s.wind ?? 0.5) * Math.min(0.35, (speed / 55) ** 2 * 0.3), t, k);
    const crunch = { packed: 1300, powder: 1500, ice: 2600, sand: 600, dune: 500, hardpack: 800, rock: 1100, regolith: 900, dust: 700, loose: 750, basalt: 1100, wet: 3000 }[s.surface];
    const loud = s.air ? 0 : (s.loose ? 0.16 : s.surface === 'wet' ? 0.08 : 0.03) * Math.min(1, speed / 30);
    if (crunch) this.ground.f.frequency.setTargetAtTime(crunch, t, k);
    this.ground.g.gain.setTargetAtTime(on * loud, t, k);
    const sl = s.air ? 0 : Math.min(1, s.slide * 2.5) * Math.min(1, speed / 15);
    const hard = !s.loose && s.surface !== 'wet' && s.surface !== 'ice';
    this.scrub.g.gain.setTargetAtTime(on * sl * (hard ? 0.03 : 0.2), t, k);
    this.squealGain.gain.setTargetAtTime(on * sl * (hard ? 0.05 : 0), t, k);
    this.squeal.frequency.setTargetAtTime(1050 + Math.sin(t * 30) * 40 + sl * 200, t, 0.02);
  }

  quiet() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const c of [this.wind, this.ground, this.scrub]) c.g.gain.setTargetAtTime(0, t, 0.05);
    this.squealGain.gain.setTargetAtTime(0, t, 0.05);
    if (this.voice) this.voice.out.gain.setTargetAtTime(0, t, 0.05);
  }

  tone(freq, dur, type = 'square', gain = 0.18, when = 0, slide = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }

  beep(kind) {
    switch (kind) {
      case 'count': this.tone(520, 0.18, 'square', 0.14); break;
      case 'go': this.tone(1040, 0.5, 'square', 0.16); break;
      case 'up': this.tone(880, 0.09, 'sine', 0.2); this.tone(1320, 0.14, 'sine', 0.2, 0.08); break;
      case 'down': this.tone(440, 0.12, 'sine', 0.18); this.tone(330, 0.16, 'sine', 0.18, 0.1); break;
      case 'lap': this.tone(660, 0.12, 'triangle', 0.22); this.tone(990, 0.2, 'triangle', 0.22, 0.12); break;
      case 'finish': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.22, i * 0.1)); break;
      case 'best': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.22, 'square', 0.12, i * 0.08)); break;
      case 'click': this.tone(1400, 0.04, 'square', 0.05); break;
      case 'wrong': this.tone(220, 0.25, 'sawtooth', 0.1); break;
    }
  }

  knock(strength, soft = false) {
    if (!this.ctx || strength <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = soft ? 350 : 900;
    const g = ctx.createGain(), a = Math.min(0.6, strength * (soft ? 0.03 : 0.05));
    g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.001, t + (soft ? 0.25 : 0.18));
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + 0.3);
    this.tone(soft ? 60 : 90, soft ? 0.25 : 0.15, 'sine', Math.min(0.5, strength * 0.04));
  }
}

function rpmOf(spec, v, thr, air) {
  const S = spec.sound, f = Math.max(0, Math.min(1.05, v / spec.top));
  if (S.gears <= 1) return S.idle + (S.redline - S.idle) * Math.min(1, Math.pow(f, 0.8) * 0.85 + thr * 0.12 + (air ? thr * 0.1 : 0));
  const g = Math.min(S.gears - 1, Math.floor(f * S.gears * 0.98));
  const u = Math.min(1, f * S.gears - g), lo = g === 0 ? 0.05 : 0.5;
  return S.idle + (S.redline - S.idle) * Math.min(1, lo + (1 - lo) * u + (air ? thr * 0.15 : 0) + (v < 3 ? thr * 0.25 : 0));
}
