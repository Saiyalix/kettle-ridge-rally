// All the sound of the game, made live (no sound files): engine, tyres, wind, the world around, cues and music. Owner: sound.
//   const sound = new Sound(); sound.unlock() from a tap; sound.setVolumes({ sound, music }); sound.update(state, dt) every frame;
//   sound.cue('coin').   Nothing makes a noise, and nothing is worked out, before unlock().
// Works (silently) where there is no audio at all, such as in Node.
import { Bank, room } from './dsp.js';
import { registerInstruments, sampleFor } from './instruments.js';
import { registerEngine, Engine } from './engine.js';
import { registerGround, Ground } from './ground.js';
import { registerSprings, Springs } from './springs.js';
import { registerNature, Nature } from './nature.js';
import { registerCues, CUES } from './cues.js';
import { friendlyNote } from './composer.js';
import { Music } from './music.js';
import { shot } from './loops.js';
import { bikeOf } from '../core/bikes.js';

// How loud everything is in each part of the game: engine (0 = switched off), road, nature, all of the world together
const MODES = {
  ride: [1, 1, 1, 1], roll: [0.9, 1, 1, 1], title: [0.34, 0.35, 0.9, 1], pack: [0, 0, 0.9, 1], stop: [0, 0, 1.5, 1], meet: [0.42, 0.5, 1.4, 1], photo: [0.42, 0.4, 1.4, 1], crash: [0.8, 1, 1, 1],
  pause: [1, 1, 1, 0], settings: [1, 1, 1, 0], end: [0, 0, 1.2, 1], scrapbook: [0, 0, 0.6, 1],
};
const loudness = v => Math.min(1, Math.max(0, v)) ** 1.5;          // so the slider feels even
const num = (v, d) => (Number.isFinite(v) ? v : d);

export class Sound {
  constructor({ context = null } = {}) {                            // context: for tests (an OfflineAudioContext)
    this.ctx = null; this.given = context; this.vol = { sound: 0.8, music: 0.7 }; this.late = []; this.streak = 0; this.lastCoin = -9; this.lastCue = {}; this.failed = false; this.world = 1;
    this.state = { mode: 'ride', speed: 0, rpm: 0, gas: 0, surface: 'tarmac', slide: 0, grounded: true, region: 'meadow', weather: 'clear', time: 9, down: 0 };
  }
  get ready() { return !!this.ctx; }

  // Call from a tap or key press; calling it again is harmless and wakes the sound up if the phone put it to sleep.
  unlock() {
    if (this.failed) return;
    if (!this.ctx) {
      try { this.build(); } catch (e) { this.failed = true; this.ctx = null; return; }
      if (!this.ctx) return;
    }
    this.wake();
  }
  wake() {
    const c = this.ctx;
    if (!c || this.given || this.hidden || (!this.vol.sound && !this.vol.music)) return;
    if (c.state !== 'running') { try { c.resume()?.catch?.(() => {}); } catch {} }
  }
  sleep() { const c = this.ctx; if (c && !this.given && c.state === 'running') { try { c.suspend()?.catch?.(() => {}); } catch {} } }

  build() {
    const G = globalThis, AC = G.AudioContext || G.webkitAudioContext;
    if (!this.given && !AC) return;
    const c = this.given ?? new AC({ latencyHint: 'interactive' }), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // everything -> gentle compressor (holds back only the loudest moments) -> a soft ceiling -> out
    const ceiling = c.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i <= 1024; i++) { const x = i / 512 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); }
    ceiling.curve = curve; ceiling.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.24;
    this.sum = gain(1, comp); comp.connect(gain(0.8, ceiling));      // 0.8 takes back what the compressor adds by itself
    this.soundOut = gain(0, this.sum); this.musicOut = gain(0, this.sum);
    this.worldOut = gain(1, this.soundOut);
    this.wet = gain(0.6, this.sum); this.echoSound = gain(0); this.echoMusic = gain(0); this.echoWorld = gain(1, this.echoSound);
    this.bank = new Bank(c); const b = this.bank;
    for (const f of [registerInstruments, registerEngine, registerGround, registerSprings, registerNature, registerCues]) f(b);
    b.recipe('room', () => (function* () { const r = yield* room(c.sampleRate); r.sr = c.sampleRate; return r; })());
    this.engine = new Engine(c, b, this.worldOut); this.ground = new Ground(c, b, this.worldOut); this.springs = new Springs(c, b, this.worldOut); this.setBike(this.bikeId); this.nature = new Nature(c, b, this.worldOut, this.echoWorld); this.music = new Music(c, b, this.musicOut, this.echoMusic);
    this.ctx = c;
    this.applyVolumes(0.01);
    const d = G.document;
    if (d?.addEventListener && !this.given) {
      this.hidden = !!d.hidden;
      d.addEventListener('visibilitychange', this.onHide = () => { this.hidden = d.hidden; if (d.hidden) this.sleep(); else this.wake(); });
      this.onTap = () => { if (this.ctx?.state !== 'running') this.wake(); };       // phones sometimes want another tap after a call
      d.addEventListener('pointerdown', this.onTap, { passive: true });
    }
  }

  setVolumes({ sound, music } = {}) {
    if (Number.isFinite(sound)) this.vol.sound = Math.min(1, Math.max(0, sound));
    if (Number.isFinite(music)) this.vol.music = Math.min(1, Math.max(0, music));
    if (this.ctx) this.applyVolumes(0.06);
  }
  applyVolumes(tau) {
    const t = this.ctx.currentTime, s = loudness(this.vol.sound), m = 2 * loudness(this.vol.music);
    this.soundOut.gain.setTargetAtTime(s, t, tau); this.echoSound.gain.setTargetAtTime(s, t, tau); this.musicOut.gain.setTargetAtTime(m, t, tau); this.echoMusic.gain.setTargetAtTime(m, t, tau);
    if (!s) this.stopWorld();
    if (!m) this.music.stop();
    if (!s && !m) { this.offAt = t + 0.6; } else { this.offAt = 0; this.wake(); }
  }
  // Which bike you ride: its id in core/bikes.js. Any time, also before unlock().
  setBike(id) { this.bikeId = id; this.rides = bikeOf(id); this.engine?.setVoice(this.rides.voice); }
  stopWorld() { this.engine.stop(); this.ground.stop(); this.springs.stop(); this.nature.stop(); this.late.length = 0; }

  // Once a frame, whatever is on screen. state: { mode, speed (m/s), rpm 0..1, gas 0..1, surface, slide 0..1, grounded, region, weather, time 0..24, down }
  // and, if you have them: wake 0..1 (how far the trip has woken the engine), shoot 0..1 (the push after a slide), angle (tail out, in radians;
  // without it slide / 2 is used, as main.js sends twice the angle), over (more asked than the tyres hold, 0..0.4), gear, limp, noFuel, paused, and stop (the kind of stop we stand at: tells mode 'scene' to sound like a stop
  // instead of a chat by the road), and bike: the bike itself (its shake, forkF, forkR and depth: springs, chain, stones, water). Modes: the keys of MODES above. Anything missing keeps its last value.
  update(state, dt = 1 / 60) {
    const c = this.ctx;
    if (!c) return;
    const s = Object.assign(this.state, state);
    if (!this.vol.sound && !this.vol.music) { if (this.offAt && c.currentTime > this.offAt) { this.offAt = 0; this.sleep(); } return; }
    if (this.hidden) return;
    const mode = s.paused ? 'pause' : s.mode === 'scene' ? (s.stop ? 'stop' : 'meet') : MODES[s.mode] ? s.mode : 'ride', M = MODES[mode], riding = mode === 'ride' || mode === 'roll';
    if (!this.roomy) { const r = this.bank.get('room', 5.5); if (r) { this.roomy = c.createConvolver(); this.roomy.normalize = false; this.roomy.buffer = r; this.echoSound.connect(this.roomy); this.echoMusic.connect(this.roomy); this.roomy.connect(this.wet); } }
    if (this.vol.sound) { this.engine.prepare(); if (!this.early) { this.early = true; for (const k of ['land', 'bump', 'knock', 'crash', 'splash', 'horn', 'stand', 'glug', 'click', 'ratchet', 'paper', 'clink']) this.bank.get('cue:' + k, 2.5); for (const m of [66, 72, 78, 84]) this.bank.get('glass:' + m, 2.6); } }
    if (!this.given) this.bank.run((riding ? (this.engine.voices ? 2.5 : 5) : 7) * Math.min(2, Math.max(1, num(dt, 0) * 60)));          // a few thousandths of a second of sound-making a frame
    if (c.state !== 'running' && !this.given) return;
    dt = Math.min(0.25, Math.max(0.001, num(dt, 1 / 60)));
    const t = c.currentTime;
    if (mode !== this.mode) { if (mode === 'stop' && this.mode !== 'pause' && this.mode && this.vol.sound) this.sample('cue:stand', { gain: 0.24, echo: this.echoSound, echoGain: 0.15 }); this.mode = mode; }   // side stand down
    if (this.vol.sound) {
      if (this.world !== M[3]) { this.world = M[3]; this.worldOut.gain.setTargetAtTime(M[3], t, 0.12); this.echoWorld.gain.setTargetAtTime(M[3], t, 0.12); }
      const down = num(s.down, 0) > 0, speed = Math.abs(num(s.speed, 0)), still = !M[3];
      this.engine.update({ run: M[0] > 0, far: M[0], rpm: down ? 0 : num(s.rpm, 0), gas: down || still ? 0 : Math.min(1, Math.max(0, num(s.gas, 0))), gear: s.gear, limp: s.limp, noFuel: s.noFuel, wake: num(s.wake, 0.4), shoot: down || still ? 0 : num(s.shoot, 0) }, dt);
      this.ground.update({ on: M[1], speed, surface: s.surface, angle: down ? 0 : Math.abs(num(s.angle, num(s.slide, 0) / 2)), over: down ? 0 : Math.max(0, num(s.over, 0)), grounded: s.grounded !== false, weather: s.weather }, dt);
      const b = s.bike || s; this.springs.update({ on: down || still ? 0 : M[1], speed, surface: s.surface, grounded: s.grounded !== false, shake: b.shake, forkF: b.forkF, forkR: b.forkR, depth: b.depth, light: this.rides?.voice === 'single' }, dt);
      this.nature.update({ on: M[2], region: s.region, time: num(s.time, 12), weather: s.weather, speed: M[1] ? speed : 0 }, dt);
      if (this.late.length) this.late = this.late.filter(q => { if (t > q.until) return false; if (t < q.at || !this.bank.ready(q.key)) return true; this.hit(q); return false; });
    }
    if (this.vol.music) this.music.update({ mode, region: s.region, time: num(s.time, 12), weather: s.weather }, dt);
  }

  hit(q) { shot(this.ctx, this.bank.get(q.key), this.soundOut, q.opt); }
  // Play now, or in a moment if it is still being made (then only if that is soon enough to make sense).
  sample(key, opt, patience = 0.25) {
    const t = this.ctx.currentTime;
    if (this.bank.get(key, 10)) this.hit({ key, opt }); else this.late.push({ key, opt, at: t, until: t + patience });
  }
  chime(inst, midi, gain, delay = 0, echo = 0.35) {
    const { key, rate } = sampleFor(inst, midi);
    this.sample(key, { gain, rate, when: this.ctx.currentTime + delay, echo: this.echoSound, echoGain: echo, pan: 0 }, 0.6 + delay);
  }

  // data (optional): how hard, for land, bump, knock, crash, splash: a number or { v }. Up to 1 it is a strength (1 = very hard),
  // above 1 it is a speed in m/s (12 = very hard).
  cue(name, data) {
    if (!this.ctx || !this.vol.sound || this.hidden || (!this.given && this.ctx.state !== 'running')) return;
    const C = CUES[name], t = this.ctx.currentTime;
    if (!C || t - (this.lastCue[name] ?? -9) < 0.07) return;
    this.lastCue[name] = t;
    const key = this.music.key;
    if (name === 'coin') {                                          // one coin after another climbs the scale
      this.streak = t - this.lastCoin < 2.6 ? this.streak + 1 : 0; this.lastCoin = t;
      const n = this.streak < 9 ? 5 + this.streak : [13, 12, 14, 11][(this.streak - 9) % 4];
      this.chime('glass', friendlyNote(key, n), 0.36); this.chime('glass', friendlyNote(key, n + 2), 0.17, 0.075);
      return;
    }
    let force = 1;
    if (C.hard) { const v = Math.abs(num(typeof data === 'number' ? data : data?.v, 0.4)); force = 0.22 + 0.95 * Math.min(1, v <= 1 ? v : v / 12) ** 0.75; }
    if (C.sample) {
      const [k, g] = C.sample, wob = C.pitch ?? 0.05, i = C.versions ? Math.floor(Math.random() * C.versions) : 0;
      this.sample('cue:' + k + (i ? '/' + i : ''), { gain: g * force, rate: name === 'horn' ? 1 : (1 + (Math.random() - 0.5) * 2 * wob) * (C.hard ? 1.1 - 0.13 * force : 1), echo: this.echoSound, echoGain: 0.18 }, 0.4);
    }
    if (C.notes) for (const [at, n, inst, g] of C.notes) this.chime(inst, friendlyNote(key, n), g, at, 0.3);
  }

  // For tests and the curious.
  info() {
    const b = this.bank, m = this.music;
    return !this.ctx ? { on: false } : { on: true, state: this.ctx.state, made: b.made, waiting: b.jobs.size, slowestStep: +b.slowest.toFixed(1), engine: !!this.engine.voices, piece: m.piece ? { kind: m.piece.kind, key: m.piece.key, mode: m.piece.mode, at: +(this.ctx.currentTime - m.at).toFixed(1), length: +m.piece.duration.toFixed(0) } : null, voices: m.voices.size };
  }
  close() {
    const d = globalThis.document;
    if (this.onHide) { d.removeEventListener('visibilitychange', this.onHide); d.removeEventListener('pointerdown', this.onTap); }
    if (this.ctx) { this.stopWorld(); this.music.stop(); if (!this.given) { try { this.ctx.close(); } catch {} } this.ctx = null; }
  }
}
