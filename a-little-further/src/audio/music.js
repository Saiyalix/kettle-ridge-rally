// Plays what the composer writes: one piece at a time, with long quiet stretches in between where only the world is heard.
// A new region, a stop or the title screen gets its own piece; the old one leaves at the end of a phrase. Owner: sound.
import { composing, homeKey } from './composer.js';
import { INSTRUMENTS, sampleFor } from './instruments.js';
import { nightness } from './nature.js';

const AHEAD = 0.5;                                     // notes are handed over this many seconds early
//            loudness, place left-right, echo, how a note begins and ends (s)
const MIX = {
  guitar: [0.47, -0.18, 0.22, 0, 0.09], steel: [0.58, 0.16, 0.5, 0, 0.16], piano: [0.60, 0.2, 0.32, 0, 0.14], rhodes: [0.56, 0.12, 0.34, 0, 0.14], glass: [0.36, 0.22, 0.6, 0, 0.3],
  bass: [0.46, 0, 0.04, 0, 0.1], pad: [0.185, 0, 0.35, 1.0, 0.7], reed: [0.44, 0.14, 0.4, 0.07, 0.09], brush: [0.42, 0.25, 0.1, 0, 0.05], shaker: [0.42, -0.32, 0.12, 0, 0.05], tap: [0.42, 0, 0.12, 0, 0.05],
};

export class Music {
  constructor(ctx, bank, out, echo) {
    Object.assign(this, { ctx, bank, out, echo });
    this.piece = null; this.next = null; this.at = 0; this.i = 0; this.cut = null; this.rest = 0; this.want = null; this.settle = 0; this.voices = new Set(); this.busses = {}; this.seed = (Math.random() * 1e9) | 0;
    this.home = homeKey('meadow'); this.calm = 1; this.trem = null; this.kept = null;
    this.lid = ctx.createBiquadFilter(); this.lid.type = 'lowpass'; this.lid.Q.value = 0.4; this.lid.frequency.value = 6500; this.lid.connect(out);
    bank.recipe('piece', a => { const [kind, region, night, seed, wet] = a.split('/'); return composing({ kind, region, night: +night, seed: +seed, wet: wet === '1' }); });
  }
  // the key the cues should play in
  get key() { return this.piece && this.i > 0 ? this.piece : this.home; }

  bus(inst) {
    if (this.busses[inst]) return this.busses[inst];
    const c = this.ctx, [g, pan, wet] = MIX[inst], b = { in: c.createGain(), thin: c.createGain(), send: c.createGain() };
    b.in.gain.value = g; b.send.gain.value = wet; b.in.connect(b.thin);
    let last = b.thin; if (pan && c.createStereoPanner) { last = b.pan = c.createStereoPanner(); last.pan.value = pan; b.thin.connect(last); }
    last.connect(this.lid); last.connect(b.send); b.send.connect(this.echo);
    return (this.busses[inst] = b);
  }

  // s: { mode, region, time, weather }
  update(s, dt) {
    const now = this.ctx.currentTime, night = nightness(s.time), stopping = s.mode === 'stop', title = s.mode === 'title' || s.mode === 'pack' || s.mode === 'end' || s.mode === 'scrapbook';
    const kind = title ? 'title' : stopping ? 'stop' : s.mode === 'ride' || !this.want ? s.region : this.want.kind, want = { kind, region: s.region };
    if (!this.piece) this.home = homeKey(s.region);
    if (!this.want) this.want = want;
    if (want.kind !== this.want.kind || (want.kind !== 'title' && want.region !== this.want.region)) {
      this.settle += dt;                               // only if it lasts: a short stop only thins the band out
      if (this.settle > (stopping ? 9 : 2.5)) { this.want = want; this.settle = 0; this.drop(); if (!this.piece) this.rest = Math.min(this.rest, now + 5); }
    } else this.settle = 0;

    // at stops and meetings the brushes and the bass hold their breath
    const calm = s.mode === 'ride' || title ? 1 : 0;
    if (calm !== this.calm) { this.calm = calm; for (const k of ['brush', 'shaker', 'tap', 'bass']) if (this.busses[k] && !(this.piece?.kind === 'stop')) this.busses[k].thin.gain.setTargetAtTime(calm ? 1 : 0, now, 0.6); }
    this.lid.frequency.setTargetAtTime(6500 - 2900 * night, now, 1);

    if (this.piece) this.play(now, dt); else this.prepare(now, night, s);
    for (const v of this.voices) if (v.end < now) this.voices.delete(v);
  }

  prepare(now, night, s) {
    if (this.rest === 0) this.rest = now + 1.2;
    if (this.rest - now > 12) return;
    const old = this.kept;
    if (old && (old.region !== s.region || now > old.until)) this.kept = null;
    else if (old && this.want.kind === old.region) {       // back on the road: pick the old tune up where it was left
      if (now < this.rest) return;
      this.kept = null; this.begin(old.piece, now + 0.25 - old.from);
      while (this.i < old.piece.events.length && old.piece.events[this.i].t < old.from - 0.03) this.i++;
      return;
    }
    if (!this.next) this.next = { ask: `piece:${this.want.kind}/${this.want.region}/${night > 0.5 ? 1 : 0}/${++this.seed}/${s.weather === 'rain' ? 1 : 0}`, piece: null };
    const n = this.next;
    if (!n.piece) { n.piece = this.bank.take(n.ask, 4); if (!n.piece) return; }
    let ready = true, k = 0;                           // the notes for the first quarter of a minute are made before it starts, the rest meanwhile
    for (const [q, t] of n.piece.samples) { const ok = this.bank.get(q, 3 - k * 0.01); if (!ok && t < 15) ready = false; k++; }
    if (!ready || now < this.rest) return;
    this.next = null; this.begin(n.piece, now + 0.25);
  }
  drop() { if (this.next) this.bank.forget(this.next.ask); this.next = null; }
  begin(piece, at) { this.piece = piece; this.at = at; this.i = 0; this.cut = null; piece.for = this.want; if (piece.tremolo) this.tremolo(true); }

  play(now) {
    const p = this.piece, ev = p.events, here = now - this.at;
    // somebody stalled the page: wait for them instead of rushing through the missed notes
    if (this.i < ev.length && here - ev[this.i].t > 0.35) this.at += here - ev[this.i].t;
    const t = now - this.at;
    const same = p.for.kind === this.want.kind && (p.kind === 'title' || p.for.region === this.want.region);
    if (!same && this.cut == null) { const ph = p.phrases.find(x => x.t > t + 0.8); this.cut = ph ? ph.t : p.duration; }
    else if (same && this.cut != null && this.cut > t + AHEAD) this.cut = null;   // turned back before the phrase was over
    const stopAt = this.cut ?? Infinity;
    while (this.i < ev.length && ev[this.i].t < t + AHEAD && ev[this.i].t < stopAt - 0.03) this.note(ev[this.i++], this.at, stopAt);
    if (t > Math.min(stopAt, p.duration)) {
      this.release(now, this.cut != null ? 1.1 : 2);
      const quick = this.cut != null;
      if (quick && this.want.kind === 'stop' && p.kind === this.want.region && p.duration - stopAt > 25) this.kept = { piece: p, from: stopAt, region: p.kind, until: now + 240 };
      this.piece = null; this.tremolo(false);
      this.rest = now + (quick ? 1.5 + Math.random() * 2 : p.kind === 'title' ? 7 + Math.random() * 6 : 20 + Math.random() * 40);
      this.home = { key: p.key, mode: p.mode };
    }
  }

  note(e, at, stopAt) {
    const c = this.ctx, { key, rate } = sampleFor(e.inst, e.midi);
    let b = this.bank.get(key, 7);
    if (!b) return;
    const [, , , attack, release] = MIX[e.inst], t = Math.max(c.currentTime, at + e.t), loop = !!INSTRUMENTS[e.inst].loop, dur = Math.min(e.dur, Math.max(0.3, stopAt - e.t + 0.6));
    const src = c.createBufferSource(), g = c.createGain(), r = rate * (1 + (Math.random() - 0.5) * 0.0035);
    src.buffer = b; src.loop = loop; src.connect(g); g.connect(this.bus(e.inst).in);
    if (e.slide || e.vib) {                            // a glass finger on the string: glide in, then a slow shiver
      const from = r * 2 ** ((e.slide || 0) / 12); src.playbackRate.setValueAtTime(from, t);
      if (e.slide) src.playbackRate.setTargetAtTime(r, t + 0.03, 0.055);
      if (e.vib) for (let i = 0, n = Math.min(26, Math.floor((dur - 0.5) / 0.09)); i < n; i++) src.playbackRate.linearRampToValueAtTime(r * (1 + 0.0055 * Math.min(1, i / 7) * Math.sin(i * 1.45)), t + 0.5 + i * 0.09);
    } else src.playbackRate.value = r;
    if (attack) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(e.vel, t + Math.min(attack, dur * 0.5)); } else g.gain.setValueAtTime(e.vel, t);
    const end = t + dur, natural = loop ? 1e9 : b.duration / r;
    let gone = t + natural;
    if (dur < natural) { g.gain.setTargetAtTime(0, end, release); gone = end + release * 7; }
    if (loop) src.start(t, Math.random() * b.duration); else src.start(t);
    if (gone < 1e8) src.stop(gone);
    const v = { src, g, end: gone + 0.2 };
    this.voices.add(v);
    src.onended = () => { src.disconnect(); g.disconnect(); this.voices.delete(v); };
  }
  release(now, tau) { for (const v of this.voices) { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, tau); try { v.src.stop(now + tau * 6); } catch {} } }

  tremolo(on) {                                        // the desert guitar's shaking amplifier
    if (on && !this.trem) {
      const b = this.bus('guitar'), c = this.ctx, o = c.createOscillator(), d = c.createGain();
      o.frequency.value = 4.6; d.gain.value = MIX.guitar[0] * 0.34; o.connect(d); d.connect(b.in.gain); o.start(); this.trem = { o, d };
    } else if (!on && this.trem) {
      const { o, d } = this.trem, t = this.ctx.currentTime; this.trem = null; d.gain.setTargetAtTime(0, t, 0.5);
      try { o.stop(t + 4); } catch {} o.onended = () => { o.disconnect(); d.disconnect(); };
    }
  }
  stop() {                                             // music turned off
    if (!this.piece && !this.voices.size && !this.next) return;
    this.release(this.ctx.currentTime, 0.12); this.tremolo(false); this.piece = null; this.drop(); this.kept = null; this.rest = 0; this.want = null; this.cut = null;
  }
}
