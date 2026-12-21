// Ghosts: a recording of a run that can be ridden against later. Owner: gameplay.
// Recorded 30 times a second while riding; saved tracks keep a smaller copy (10 a second, packed as text).

export const GHOST_HZ = 30;
const F = 7;       // numbers per frame: x, y, z, heading, lean, pitch, steer

export class GhostRecorder {
  constructor() { this.buf = new Float32Array(F * GHOST_HZ * 120); this.count = 0; this.next = 0; }
  // call every physics step with the race time; keeps a frame every 1/30 s
  push(t, pose) {
    if (t + 1e-9 < this.next) return;
    this.next += 1 / GHOST_HZ;
    if ((this.count + 1) * F > this.buf.length) { const b = new Float32Array(this.buf.length * 2); b.set(this.buf); this.buf = b; }
    const o = this.count * F, b = this.buf;
    b[o] = pose.x; b[o + 1] = pose.y; b[o + 2] = pose.z; b[o + 3] = pose.h; b[o + 4] = pose.lean; b[o + 5] = pose.pitch; b[o + 6] = pose.steer;
    this.count++;
  }
  finish() { return { hz: GHOST_HZ, frames: this.buf.slice(0, this.count * F) }; }
}

// Where a ghost is at race time t (smoothly between frames). Returns null before it starts or after it ends.
export function ghostPose(g, t, out = {}) {
  if (!g || !g.frames.length) return null;
  const count = g.frames.length / F, f = t * g.hz;
  if (f < 0) return null;
  const a = Math.floor(f), u = f - a;
  if (a >= count - 1) return null;
  const A = a * F, B = A + F, fr = g.frames;
  const mix = k => fr[A + k] + (fr[B + k] - fr[A + k]) * u;
  let dh = fr[B + 3] - fr[A + 3];
  if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
  out.x = mix(0); out.y = mix(1); out.z = mix(2); out.h = fr[A + 3] + dh * u;
  out.lean = mix(4); out.pitch = mix(5); out.steer = mix(6);
  return out;
}

export function ghostDuration(g) { return g ? g.frames.length / F / g.hz : 0; }

// Pack a ghost into text for saving: 10 frames a second, positions to 2 cm, angles to 0.002 rad.
export function packGhost(g) {
  if (!g) return null;
  const step = Math.max(1, Math.round(g.hz / 10)), count = Math.floor(g.frames.length / F);
  const out = [];
  for (let i = 0; i < count; i += step) out.push(i);
  const q = new Int32Array(out.length * 6);
  out.forEach((fi, j) => {
    const o = fi * F;
    q[j * 6] = Math.round(g.frames[o] * 50); q[j * 6 + 1] = Math.round(g.frames[o + 1] * 50); q[j * 6 + 2] = Math.round(g.frames[o + 2] * 50);
    q[j * 6 + 3] = Math.round(g.frames[o + 3] * 500); q[j * 6 + 4] = Math.round(g.frames[o + 4] * 500); q[j * 6 + 5] = Math.round(g.frames[o + 5] * 500);
  });
  // deltas keep the numbers small
  const d = new Int32Array(q.length);
  for (let i = 0; i < q.length; i++) d[i] = i < 6 ? q[i] : q[i] - q[i - 6];
  return { hz: g.hz / step, n: out.length, d: Array.from(d).join(',') };
}

export function unpackGhost(p) {
  if (!p || !p.d) return null;
  const d = p.d.split(',').map(Number), q = new Float64Array(d.length);
  for (let i = 0; i < d.length; i++) q[i] = i < 6 ? d[i] : d[i] + q[i - 6];
  const n = p.n, frames = new Float32Array(n * F);
  for (let j = 0; j < n; j++) {
    frames[j * F] = q[j * 6] / 50; frames[j * F + 1] = q[j * 6 + 1] / 50; frames[j * F + 2] = q[j * 6 + 2] / 50;
    frames[j * F + 3] = q[j * 6 + 3] / 500; frames[j * F + 4] = q[j * 6 + 4] / 500; frames[j * F + 5] = q[j * 6 + 5] / 500;
  }
  return { hz: p.hz, frames };
}
