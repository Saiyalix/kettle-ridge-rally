// Two ways to play a finished sound: a loop you can turn up and down, and a one-off. Owner: sound.
// Both throw their nodes away as soon as nobody hears them.

// noise-like loop -> filter -> loudness -> (pan) -> out. Starts itself when turned up, stops itself when turned down.
export class Loop {
  constructor(ctx, bank, key, out, { type = 'lowpass', f = 8000, q = 0.5, pan = 0, urgency = 1, rate = 1 } = {}) {
    Object.assign(this, { ctx, bank, key, out, type, f, q, pan, urgency, rate });
    this.n = null; this.want = 0; this.off = 0;
  }
  set(gain, tau = 0.1, f = this.f, rate = this.rate) {
    const t = this.ctx.currentTime;
    if (gain < 0.0004) gain = 0;
    this.f = f; this.rate = rate; this.want = gain;
    if (!this.n) {
      if (!gain) return;
      const b = this.bank.get(this.key, this.urgency);
      if (!b) return;
      const src = this.ctx.createBufferSource(), flt = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      src.buffer = b; src.loop = true; src.playbackRate.value = rate;
      flt.type = this.type; flt.Q.value = this.q; flt.frequency.value = f; g.gain.value = 0;
      src.connect(flt); flt.connect(g);
      let last = g;
      if (this.pan && this.ctx.createStereoPanner) { last = this.ctx.createStereoPanner(); last.pan.value = this.pan; g.connect(last); }
      last.connect(this.out);
      src.start(t, Math.random() * b.duration);
      this.n = { src, flt, g, last };
    }
    const n = this.n;
    n.g.gain.setTargetAtTime(gain, t, tau); n.flt.frequency.setTargetAtTime(f, t, tau); n.src.playbackRate.setTargetAtTime(rate, t, tau);
    if (gain) this.off = 0;
    else if (!this.off) this.off = t + tau * 7 + 0.1;
    else if (t > this.off) this.stop();
  }
  stop() {
    if (!this.n) return;
    try { this.n.src.stop(); } catch {}
    this.n.src.disconnect(); this.n.last.disconnect(); this.n = null; this.off = 0;
  }
}

let shots = 0;
export const shotsPlaying = () => shots;
// Play a finished sound once. Returns false if it isn't made yet.
export function shot(ctx, buffer, out, { gain = 1, rate = 1, pan = 0, muffle = 0, when = 0, echo = null, echoGain = 0, seconds = 0 } = {}) {
  if (!buffer || gain <= 0 || shots > 40) return false;
  const t = Math.max(ctx.currentTime, when || 0), src = ctx.createBufferSource(), g = ctx.createGain(), nodes = [src, g];
  src.buffer = buffer; src.playbackRate.value = rate; g.gain.value = gain;
  let last = src;
  if (muffle) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = muffle; f.Q.value = 0.4; last.connect(f); last = f; nodes.push(f); }
  last.connect(g); last = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; last.connect(p); last = p; nodes.push(p); }
  last.connect(out);
  if (echo && echoGain) { const e = ctx.createGain(); e.gain.value = echoGain; last.connect(e); e.connect(echo); nodes.push(e); }
  if (seconds) { g.gain.setValueAtTime(gain, t + seconds); g.gain.setTargetAtTime(0, t + seconds, 0.05); src.stop(t + seconds + 0.4); }
  shots++;
  src.onended = () => { shots--; for (const n of nodes) n.disconnect(); };
  src.start(t);
  return true;
}
