// Controls: keyboard, touch buttons, phone tilt and gamepads, all turned into the same few numbers.
// Owner: ui.
//   Keyboard:  arrows or WASD to steer and ride, Space brakes too, R = back on track, C = camera, Esc/P = pause.
//   Touch:     steer pad bottom left (slide your thumb across), GAS and BRAKE bottom right.
//   Tilt:      tilt the phone like a steering wheel (Settings > Steering), where the browser allows it.
//   Gamepad:   left stick steers, right trigger / A = gas, left trigger / B = brake, Start = pause, Y = back on track.

export class Input {
  constructor(settings) {
    this.settings = settings;
    this.keys = new Set();
    this.edges = new Set();                 // one-shot presses since the last read
    this.touch = { steer: 0, gas: false, brake: false };
    this.tilt = { ok: false, steer: 0, zero: null, last: 0 };
    this.padPrev = {};
    this.out = { steer: 0, throttle: 0, brake: 0, rescue: false, pause: false, camera: false, any: false };
    addEventListener('keydown', e => {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (!this.keys.has(e.code)) this.edges.add(e.code);
      this.keys.add(e.code);
      if (/Arrow|Space/.test(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.touch.gas = this.touch.brake = false; this.touch.steer = 0; });
  }

  // Hook up the on-screen buttons (ids from index.html).
  bindTouch(root) {
    const pad = root.querySelector('#steerpad'), gas = root.querySelector('#gas'), brake = root.querySelector('#brake');
    const pads = new Map();
    const steerFrom = e => {
      const r = pad.getBoundingClientRect();
      const u = (e.clientX - r.left) / r.width;           // 0 = far left, 1 = far right
      return u < 0.5 ? -1 : 1;
    };
    const upd = () => {
      let s = 0;
      for (const v of pads.values()) s += v;
      this.touch.steer = Math.max(-1, Math.min(1, s));
      pad.classList.toggle('left', this.touch.steer < 0);
      pad.classList.toggle('right', this.touch.steer > 0);
    };
    pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); pads.set(e.pointerId, steerFrom(e)); upd(); e.preventDefault(); });
    pad.addEventListener('pointermove', e => { if (pads.has(e.pointerId)) { pads.set(e.pointerId, steerFrom(e)); upd(); } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, e => { pads.delete(e.pointerId); upd(); });
    const hold = (el, key) => {
      const on = new Set();
      el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); on.add(e.pointerId); this.touch[key] = true; el.classList.add('on'); e.preventDefault(); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, e => { on.delete(e.pointerId); if (!on.size) { this.touch[key] = false; el.classList.remove('on'); } });
    };
    hold(gas, 'gas'); hold(brake, 'brake');
    root.addEventListener('contextmenu', e => e.preventDefault());
  }

  // Phone tilt. Must be called from a tap (some phones ask for permission). Resolves true if it works here.
  async enableTilt() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') return false;
      }
    } catch { return false; }
    if (!this._tiltBound) {
      this._tiltBound = true;
      addEventListener('deviceorientation', e => {
        if (e.beta == null) return;
        const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
        let raw = ang === 90 ? e.beta : (ang === -90 || ang === 270) ? -e.beta : e.gamma;
        if (this.tilt.zero == null) this.tilt.zero = 0;
        this.tilt.steer = Math.max(-1, Math.min(1, (raw - this.tilt.zero) / 22));
        this.tilt.ok = true; this.tilt.last = performance.now();
      });
    }
    await new Promise(r => setTimeout(r, 700));
    return this.tilt.ok;
  }

  pressed(code) { return this.edges.has(code); }

  read() {
    const k = this.keys, o = this.out, S = this.settings;
    let steer = 0, gas = 0, brake = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) steer -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) steer += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) gas = 1;
    if (k.has('ArrowDown') || k.has('KeyS') || k.has('Space')) brake = 1;
    const e = this.edges;
    let rescue = e.has('KeyR'), pause = e.has('Escape') || e.has('KeyP'), camera = e.has('KeyC');
    // touch
    if (this.touch.steer) steer = this.touch.steer;
    if (this.touch.gas) gas = 1;
    if (this.touch.brake) brake = 1;
    if (S.steering === 'tilt' && this.tilt.ok && performance.now() - this.tilt.last < 1000) steer = steer || this.tilt.steer;
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.15) steer = Math.sign(ax) * (Math.abs(ax) - 0.15) / 0.85;
      const b = i => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
      gas = Math.max(gas, b(7), b(0));
      brake = Math.max(brake, b(6), b(1));
      const was = this.padPrev[p.index] || {};
      const now = { start: b(9) > 0.5, y: b(3) > 0.5, sel: b(8) > 0.5 };
      if (now.start && !was.start) pause = true;
      if (now.y && !was.y) rescue = true;
      if (now.sel && !was.sel) camera = true;
      this.padPrev[p.index] = now;
      break;
    }
    if (S.autoGas && !brake) gas = Math.max(gas, 1);
    o.steer = Math.max(-1, Math.min(1, steer)); o.throttle = gas; o.brake = brake;
    o.rescue = rescue; o.pause = pause; o.camera = camera;
    o.any = e.size > 0 || gas > 0;
    this.edges.clear();
    return o;
  }
}
