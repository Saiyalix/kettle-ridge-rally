// Walking round the bike: drag to turn it, pinch or wheel to come closer. Used when choosing a bike and by "See the bike" in the pause.
// It only makes the numbers for the camera ('look' in render/camera.js); it never touches the bike. Owner: ui.
//   const o = new Orbit({ yaw, side, y, dist }); o.bind(element); each picture: o.tick(dt) -> { yaw, pitch, dist, y, side }
// yaw: 0 is from behind, a quarter turn is the bike's right side. side: how far right of the middle the bike stands (-0.4), 0 = middle.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), LOW = 0.02, HIGH = 1.15;

export class Orbit {
  constructor({ yaw = 1.9, pitch = 0.16, dist = 3.8, y = 0.72, side = 0, near = 1.7, far = 5.6, idle = true } = {}) {
    this.want = { yaw, pitch, dist }; this.now = { yaw, pitch, dist, y, side }; this.near = near; this.far = far; this.y = y; this.side = side;
    this.spin = 0; this.held = new Map(); this.idle = idle && !matchMedia('(prefers-reduced-motion: reduce)').matches; this.t = 0; this.base = yaw; this.turn = { x: 0, y: 0, z: 0 };
  }
  // el: the free part of the screen. Called again for every new drawing of a screen; the old element is gone by then.
  bind(el) {
    if (!el) return;
    const P = this.held; P.clear();
    el.addEventListener('pointerdown', e => { if (e.button > 0) return; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.touched(); this.spin = 0; this.gap = this.span(); e.preventDefault(); });
    el.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (P.size === 1) { const k = 4.4 / Math.max(480, Math.min(innerWidth, 1100)); this.go(-dx * k, dy * k * 0.75); this.fling = -dx * k; this.flungAt = performance.now(); }
      else { const g = this.span(); if (this.gap > 10 && g > 10) this.zoom(this.gap / g); this.gap = g; }
    });
    const up = e => { if (!P.delete(e.pointerId)) return; if (!P.size && this.fling && performance.now() - this.flungAt < 60) this.spin = clamp(this.fling * 60, -5, 5) * 0.5; this.fling = 0; this.gap = this.span(); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.touched(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false });
  }
  span() { const [a, b] = [...this.held.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
  touched() { this.idle = false; }
  go(yaw, pitch = 0) { this.touched(); this.want.yaw += yaw; this.want.pitch = clamp(this.want.pitch + pitch, LOW, HIGH); }
  zoom(k) { this.want.dist = clamp(this.want.dist * k, this.near, this.far); }
  tick(dt) {
    const w = this.want, n = this.now, f = 1 - Math.exp(-dt * 14), T = this.turn; this.t += dt;
    if (T.x || T.y || T.z) { this.go(T.x * dt * 2.2, T.y * dt * 1.2); this.zoom(Math.exp(T.z * dt * 1.2)); }                    // keys and stick
    if (this.idle) w.yaw = this.base + 0.5 * Math.sin(this.t * 0.32);                                                          // nobody touched it yet: it shows itself, slowly
    else if (this.spin) { w.yaw += this.spin * dt; this.spin *= Math.exp(-dt * 3.2); if (Math.abs(this.spin) < 0.02) this.spin = 0; }
    for (const k of ['yaw', 'pitch', 'dist']) n[k] += (w[k] - n[k]) * f;
    n.side = this.side; n.y = this.y; return n;
  }
}
