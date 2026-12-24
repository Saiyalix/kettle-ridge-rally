// Controls: keyboard, touch, phone tilt and gamepads, all turned into the same few numbers. Owner: ui.
//   Keyboard  arrows or WASD ride, Space brakes, E or Enter = stop / talk, H horn, C camera, F photo, R back on the road, Esc or P pause.
//   Touch     left thumb steers: the middle is calm, 48 px to the side is full lock. Right thumb gas and brake; it may slide from one to the other.
//   Tilt      hold the phone like handlebars (Settings), where the browser allows it; otherwise the steering pad stays.
//   Gamepad   left stick or d-pad steers, RT or A gas, LT or B brake, X stop / talk, Y back on the road, LB horn, RB photo, Back camera, Start pause.
// read() once per frame. steer, gas, brake are amounts; use, horn, photo, camera, rescue, pause are true for one read per press.
import { icon } from './icons.js';

const KEY = { KeyE: 'use', Enter: 'use', NumpadEnter: 'use', KeyH: 'horn', KeyC: 'camera', KeyF: 'photo', KeyR: 'rescue', Escape: 'pause', KeyP: 'pause' };
const PAD = { 2: 'use', 3: 'rescue', 4: 'horn', 5: 'photo', 8: 'camera', 9: 'pause' };
const ACTS = ['use', 'horn', 'photo', 'camera', 'rescue', 'pause'];
const clamp1 = v => Math.max(-1, Math.min(1, v));
const root = typeof document !== 'undefined' ? document.documentElement : null;

// What the player last used: keys | touch | pad. The hints on screen follow it.
export function usedInput(kind) {
  if (!root || root.dataset.input === kind) return;
  root.dataset.input = kind;
  if (kind === 'touch') root.classList.add('has-touch');
}
export const pads = () => { try { return navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : []; } catch { return []; } };

export class Input {
  static current = null;                    // the last one made; screens use it for tilt and flush
  constructor(settings = {}) {
    this.settings = settings;
    this.keys = new Set(); this.edges = new Set();
    this.touch = { steer: 0, gas: false, brake: false, on: false };
    this.tilt = { ok: false, steer: 0, last: 0 };
    this.padPrev = {}; this.flushPad = false; this.smooth = 0; this.t = 0; this.el = null; this.shown = '';
    this.out = { steer: 0, gas: 0, brake: 0, use: false, horn: false, photo: false, camera: false, rescue: false, pause: false };
    Input.current = this;
    const phone = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
    usedInput(phone ? 'touch' : 'keys');

    addEventListener('keydown', e => {
      if (e.target && /^(input|textarea|select)$/i.test(e.target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!this.keys.has(e.code) && KEY[e.code]) this.edges.add(KEY[e.code]);
      this.keys.add(e.code); usedInput('keys');
      if (/^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') usedInput('touch'); }, true);
    // Buttons on the HUD: <button data-act="use">. Pointer down, so a thumb gets an answer at once.
    addEventListener('pointerdown', e => {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (b && ACTS.includes(b.dataset.act)) { this.edges.add(b.dataset.act); e.preventDefault(); }
    });
  }
  release() { this.keys.clear(); this.lift?.(); this.touch.steer = 0; this.smooth = 0; }
  // After a screen closes: forget presses that were meant for it.
  static flush() { const i = Input.current; if (i) { i.edges.clear(); i.flushPad = true; i.touch.steer = 0; i.lift?.(); } }

  bindTouch(host = document.body) {
    if (this.el) return this.el;
    const el = this.el = document.createElement('div');
    el.id = 'touch';
    el.innerHTML = `<div class="steer" aria-label="Steer"><div class="bar"><i class="al"></i><i class="ar"></i><b class="knob"></b></div></div>
      <div class="pedals"><button class="brake" aria-label="Brake">Brake</button><button class="gas" aria-label="Gas">Gas</button></div>
      <div class="extras"><button data-act="rescue" aria-label="Back on the road">${icon('rescue')}</button><button data-act="photo" aria-label="Photo">${icon('photo')}</button><button data-act="horn" aria-label="Horn">${icon('horn')}</button></div>`;
    host.appendChild(el);
    el.addEventListener('contextmenu', e => e.preventDefault());

    const zone = el.querySelector('.steer'), bar = el.querySelector('.bar'), knob = el.querySelector('.knob');
    let id = null, origin = 0, mid = 0; const reach = 48;
    const set = x => {
      let v = (x - origin) / reach;
      // The middle follows a wide swipe a little, so turning back answers at once, but never far: the drawn middle stays roughly straight on.
      if (v > 1) { origin = Math.min(mid + reach * 0.5, Math.max(origin, x - reach)); v = 1; } else if (v < -1) { origin = Math.max(mid - reach * 0.5, Math.min(origin, x + reach)); v = -1; }
      this.touch.steer = Math.sign(v) * Math.abs(v) ** 1.35;
      knob.style.transform = `translateX(${(v * reach).toFixed(1)}px)`;
    };
    const end = e => { if (e && e.pointerId !== id) return; id = null; this.touch.steer = 0; this.touch.on = false; knob.style.transform = ''; bar.classList.remove('on'); };
    zone.addEventListener('pointerdown', e => {
      if (id !== null) return;
      id = e.pointerId; try { zone.setPointerCapture(id); } catch { /* fine */ }
      const b = bar.getBoundingClientRect(); mid = b.left + b.width / 2;
      origin = mid + Math.max(-reach * 0.35, Math.min(reach * 0.35, e.clientX - mid));
      this.touch.on = true; bar.classList.add('on'); set(e.clientX); e.preventDefault();
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, end);

    // Gas and brake are one field: whichever is nearest to the thumb counts, so a dab on the brake is a slide, not a jump. Two fingers work too.
    const field = el.querySelector('.pedals'), gas = el.querySelector('.gas'), brake = el.querySelector('.brake'), on = new Map();
    const press = () => { const v = [...on.values()]; for (const [k, b] of [['gas', gas], ['brake', brake]]) { const now = v.includes(k); if (this.touch[k] !== now) { this.touch[k] = now; b.classList.toggle('on', now); } } };
    const which = x => { const g = gas.offsetWidth ? gas.getBoundingClientRect() : null, b = brake.getBoundingClientRect(); return g && x > (g.left + b.right) / 2 ? 'gas' : 'brake'; };
    field.addEventListener('pointerdown', e => { try { field.setPointerCapture(e.pointerId); } catch { /* fine */ } on.set(e.pointerId, which(e.clientX)); press(); e.preventDefault(); });
    field.addEventListener('pointermove', e => { if (on.has(e.pointerId)) { on.set(e.pointerId, which(e.clientX)); press(); } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) field.addEventListener(ev, e => { on.delete(e.pointerId); press(); });
    this.lift = () => { on.clear(); press(); };
    return el;
  }

  // Phone tilt. Call it from a tap (some phones ask for permission). Resolves true if it works here.
  async enableTilt() {
    try {
      const D = window.DeviceOrientationEvent;
      if (!D) return false;
      if (typeof D.requestPermission === 'function' && await D.requestPermission() !== 'granted') return false;
    } catch { return false; }
    if (!this.tiltBound) {
      this.tiltBound = true;
      addEventListener('deviceorientation', e => {
        if (e.beta == null) return;
        const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
        const raw = ang === 90 ? e.beta : (ang === -90 || ang === 270) ? -e.beta : e.gamma, a = Math.abs(raw);
        this.tilt.steer = a < 1.5 ? 0 : clamp1(Math.sign(raw) * Math.min(1, (a - 1.5) / 17) ** 1.2);      // full lock at about 18 degrees
        this.tilt.ok = true; this.tilt.last = performance.now();
      });
    }
    await new Promise(r => setTimeout(r, 800));
    return this.tilt.ok;
  }

  read() {
    const k = this.keys, o = this.out, S = this.settings || {}, now = performance.now(), dt = Math.min(0.1, (now - this.t) / 1000); this.t = now;
    let steer = 0, gas = 0, brake = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) steer -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) steer += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) gas = 1;
    if (k.has('ArrowDown') || k.has('KeyS') || k.has('Space')) brake = 1;

    const tilting = S.steering === 'tilt' && this.tilt.ok && now - this.tilt.last < 1000;
    const soft = this.touch.on ? this.touch.steer : tilting ? this.tilt.steer : 0;
    // The bike has its own soft handlebars, so a thumb goes through as it is. Tilt shakes: small changes are smoothed, big ones pass.
    this.smooth = tilting && !this.touch.on ? this.smooth + (soft - this.smooth) * (1 - Math.exp(-dt / (Math.abs(soft - this.smooth) > 0.12 ? 0.015 : 0.05))) : soft;
    if (Math.abs(this.smooth) < 0.004) this.smooth = 0;
    if (!steer) steer = this.smooth;
    if (this.touch.gas) gas = 1;
    if (this.touch.brake) brake = 1;

    for (const p of pads()) {
      const b = i => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0), ax = p.axes[0] || 0, dead = 0.14;
      const was = this.flushPad ? null : this.padPrev[p.index] || {}, is = {};
      for (const i in PAD) { is[i] = b(i) > 0.5; if (is[i]) { usedInput('pad'); if (was && !was[i]) this.edges.add(PAD[i]); } }
      this.padPrev[p.index] = is;
      let s = Math.abs(ax) > dead ? Math.sign(ax) * (Math.abs(ax) - dead) / (1 - dead) : 0;
      if (b(14) > 0.5) s = -1; if (b(15) > 0.5) s = 1;
      const pg = Math.max(b(7), b(0)), pb = Math.max(b(6), b(1));
      if (s || pg > 0.1 || pb > 0.1) usedInput('pad');
      if (s) steer = s;
      gas = Math.max(gas, pg > 0.05 ? pg : 0); brake = Math.max(brake, pb > 0.05 ? pb : 0);
    }
    this.flushPad = false;
    if (brake > 0.05) { if (S.autoGas) gas = 0; } else if (S.autoGas) gas = 1;

    o.steer = clamp1(steer); o.gas = gas; o.brake = brake;
    for (const a of ACTS) o[a] = this.edges.has(a);
    this.edges.clear();
    const look = (S.autoGas ? 'auto ' : '') + (tilting ? 'tilt' : '');
    if (this.el && look !== this.shown) { this.shown = look; this.el.className = look; }
    return o;
  }
}
