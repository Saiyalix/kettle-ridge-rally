// The camera. Riding: straight behind, looking over the rider. Before a bend it swings to the outside, looks to where the road goes and
// leans in with the bike, the same to both sides. Every mode gives a wanted view; changes between modes are blended, nothing ever jumps.
import * as THREE from 'three';
import { clamp, lerp, damp, smoothstep, wrapAngle, TAU } from '../core/math.js';

const _a = new THREE.Vector3(), _solids = [], _loc = {}, _p = {};
const pose = () => ({ p: new THREE.Vector3(), l: new THREE.Vector3(), fov: 58, roll: 0, shift: 0, sy: 0 });

export class ChaseCam {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(58, 1.6, 0.12, 1600); this.want = pose(); this.from = pose(); this.out = pose(); this.mode = null; this.k = 1; this.t = 0; this.first = true;
    this.yaw = 0; this.psi = 0.2; this.side = 1; this.bend = 0; this.dist = 5; this.h = 1.6; this.y = 0; this.ly = 0; this.roll = 0; this.speed = 0; this.free = 1; this.lift = 0; this.near = 1; this.px = 0; this.pz = 0; this.shake = 0; this.world = new THREE.Vector3(); this.stopA = 0;
  }
  calm = {};
  reset() { this.first = true; }
  // How high the camera must be here.
  floor(route, x, z) { const g = route.height(x, z), w = route.water ? route.water(x, z) : null; return Math.max(g, w === null || w === undefined ? -1e9 : w); }
  update(dt, bike, route, o, aspect) {
    const b = Object.assign(this.calm, bike); b.y -= bike.chatter || 0; b.pitch = (bike.pitch || 0) - (bike.nod || 0);      // the smooth land under the bike: what the wheels feel never shakes the picture
    const mode = o.mode || 'ride', W = this.want, focus = o.focus || null; this.t += dt; this.dtl = Math.max(dt, 1e-4);
    const jumped = !this.first && (Math.hypot(b.x - this.px, b.z - this.pz) > 25 || Math.abs(wrapAngle(b.heading - this.ph)) > 1.2);      // set down somewhere else, or the other way round (R): a clean cut, no whirl
    if (this.first || jumped) { this.yaw = b.heading; this.y = b.y; this.ly = 0; this.first = false; this.mode = mode; this.focus = focus; this.k = 1; this.enter = true; this.speed = b.speed || 0; this.lift = 0; this.free = 1; this.snap = true; this.t0 = this.t; }
    this.px = b.x; this.pz = b.z; this.ph = b.heading;
    if (mode !== this.mode || focus !== this.focus && mode !== 'ride') { this.from.p.copy(this.out.p).sub(_a.set(b.x, b.y, b.z)); this.from.l.copy(this.out.l).sub(_a); this.from.fov = this.out.fov; this.from.roll = this.out.roll; this.from.shift = this.out.shift; this.from.sy = this.out.sy; this.k = 0; this.k0 = true; this.slow = this.mode === 'stop' || this.mode === 'meet'; this.mode = mode; this.t0 = this.t; this.enter = true; } this.focus = focus;
    this.track(dt, b, route, o, aspect);
    W.roll = 0; W.shift = 0; W.sy = 0; const hw = o.panel !== false && aspect > 1.2 ? 1 : 0; this.half = this.snap ? hw : damp(this.half ?? hw, hw, 2.6, dt);
    // Phones: held sideways the story lies on a note over the bottom of the left half, upright the panel fills the bottom. Lift the picture above it.
    const up = o.panel === false ? 0 : hw ? (o.low ? 1 : 0) : 1.15; this.up = this.snap ? up : damp(this.up ?? up, up, 2.6, dt);
    if (mode === 'title') this.title(b, route, aspect); else if (mode === 'pack') this.pack(b, route, o, aspect); else if (mode === 'look') this.look(b, route, o); else if (mode === 'stop' && o.focus) this.stop(b, route, o, aspect); else if (mode === 'meet' && o.focus) this.meet(b, route, o, aspect); else if (mode === 'photo') this.photo(b, route, o); else if (mode === 'crash') this.crash(dt, b, route); else this.ride(b, route, aspect);
    const park = this.k < 1 || this.roll0 > 0 ? (mode === 'meet' && focus ? focus.data && focus.data.park : mode === 'stop' && focus ? focus.park : null) : null; if (this.enter) this.roll0 = park ? Math.max(4, Math.hypot(b.x - park.x, b.z - park.z)) : 0;
    this.enter = false;
    this.k = Math.min(1, this.k + dt / (mode === 'ride' ? (this.slow ? 2.4 : 1.6) : mode === 'look' ? 0.6 : mode === 'crash' || mode === 'photo' ? 0.8 : 2.3)); let e = this.k < 1 ? this.k * this.k * this.k * (this.k * (this.k * 6 - 15) + 10) : 1; const O = this.out;
    if (park) e *= 1 - smoothstep(1, this.roll0, Math.hypot(b.x - park.x, b.z - park.z));               // still rolling in: stay with the bike, arrive when it does
    if (e < 1) {
      // Swing round the bike, never through it. When it is a long way round, go by the side of the road: that is where the open space is.
      const F = this.from, f0 = Math.atan2(F.p.x, F.p.z), wx = W.p.x - b.x, wz = W.p.z - b.z, da = wrapAngle(Math.atan2(wx, wz) - f0);
      if (this.k0) { this.k0 = false; this.da = da; if (Math.abs(da) > 1.2) { route.locate(b.x, b.z, _loc); if (_loc.leg && _loc.dist > 2.5) { const c = _loc.leg.at(_loc.s, 0, {}), r = wrapAngle(Math.atan2(c.x - b.x, c.z - b.z) - f0), other = da - Math.sign(da) * TAU; if (r * da < 0 && Math.abs(r) < Math.abs(other) && Math.abs(other) < 4.4) this.da = other; } } } else this.da += wrapAngle(da - this.da);
      const an = f0 + this.da * e, rd = lerp(Math.hypot(F.p.x, F.p.z), Math.hypot(wx, wz), e) + Math.sin(e * Math.PI) * 0.35 * Math.min(1, Math.abs(this.da)); O.p.set(b.x + Math.sin(an) * rd, lerp(F.p.y + b.y, W.p.y, e), b.z + Math.cos(an) * rd);
      _a.set(b.x, b.y, b.z); O.l.copy(F.l).add(_a).lerp(W.l, e); O.fov = lerp(F.fov, W.fov, e); O.roll = lerp(F.roll, W.roll, e); O.shift = lerp(F.shift, W.shift, e); O.sy = lerp(F.sy, W.sy, e); const f = this.floor(route, O.p.x, O.p.z) + 0.55; if (O.p.y < f) O.p.y = f; }
    else { O.p.copy(W.p); O.l.copy(W.l); O.fov = W.fov; O.roll = W.roll; O.shift = W.shift; O.sy = W.sy; }
    this.snap = false; this.aspect = aspect; return O;
  }
  // Puts the result into the real camera. ox/oz: origin of the drawing space.
  apply(ox, oz) {
    const O = this.out, c = this.cam; this.world.copy(O.p); c.position.set(O.p.x - ox, O.p.y, O.p.z - oz); _a.set(O.l.x - ox, O.l.y, O.l.z - oz); c.up.set(0, 1, 0); c.lookAt(_a); if (O.roll) c.rotateZ(O.roll);
    c.aspect = this.aspect; c.fov = O.fov; c.updateProjectionMatrix(); if (O.shift || O.sy) { c.projectionMatrix.elements[8] += O.shift; c.projectionMatrix.elements[9] += O.sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); } c.updateMatrixWorld(true);
  }
  // Keeps following the bike even while another mode is on, so going back is smooth.
  track(dt, b, route, o) {
    const S = this.snap ? 1e3 : 1, sp = Math.max(0, b.speed || 0); this.speed = damp(this.speed, sp, 2.2 * S, dt);
    route.locate(b.x, b.z, _loc); let k = 0; const on = _loc.leg && _loc.dist < 14 && Math.abs(wrapAngle(_loc.heading - b.heading)) < 1.2;
    if (on) { const L = _loc.leg, i = _loc.s / L.step; for (const m of [6, 18, 32, 46]) k += L.k[clamp(Math.round(i + m / L.step), 0, L.n - 1)] / 4; } else k = clamp((b.steer || 0) * 0.02, -0.02, 0.02);
    const turn = clamp((k * 0.6 + (sp > 3 ? Math.tan(clamp(b.lean || 0, -0.7, 0.7)) * 9.8 / Math.max(sp * sp, 60) : 0) * 0.4) * 26, -1, 1); this.bend = damp(this.bend, turn, 1.5 * S, dt);
    // Where the road is a good second from now, seen from the bike: that is where we look. + = to the right.
    let into = clamp((b.turn || 0) * 0.45, -0.6, 0.6);
    if (on) {
      const L = _loc.leg, far = _loc.s + clamp(sp * 1.15, 13, 42), more = Math.max(0, far - L.length), p = L.at(Math.min(far, L.length), clamp(_loc.d || 0, -3, 3) * 0.6, _p), px = p.x + Math.sin(p.heading) * more, pz = p.z + Math.cos(p.heading) * more;
      into = lerp(into, clamp(-wrapAngle(Math.atan2(px - b.x, pz - b.z) - this.yaw), -0.9, 0.9), smoothstep(14, 7, _loc.dist));
    }
    if (Math.abs(into) > 0.12) this.side = Math.sign(into);
    const psi = clamp(into * 0.8, -0.46, 0.46) * smoothstep(1, 7, sp); if (this.snap) { this.psi = psi; this.psiV = 0; } else { const w = 3.4; this.psiV = (this.psiV || 0) + (w * w * (psi - this.psi) - 2 * w * this.psiV) * dt; this.psi += this.psiV * dt; }
    // Follow the way we go, not the way the nose points: in a slide you see the bike turn sideways under you.
    const crs = b.course === undefined ? b.heading : b.course; { const q = wrapAngle(crs + clamp((b.slide || 0) * 0.3, -0.16, 0.16) - (b.turn || 0) * 0.1 - this.yaw) * (1 - Math.exp(-(6.5 * S) * dt)), m = this.snap ? 9 : 2.5 * dt; this.yaw += clamp(q, -m, m); }      // never faster than 140 degrees a second: bouncing off a tree doesn't throw the picture round
    const near = o.near === undefined ? 1 : +o.near; this.near = damp(this.near, near, 3 * S, dt); const v = clamp(this.speed / 38, 0, 1), dn = lerp(3.5, 4.5, Math.sqrt(v)), df = lerp(5.4, 7.0, Math.sqrt(v)); this.dist = lerp(df, dn, this.near); this.h = lerp(lerp(2.55, 2.9, v), lerp(2.0, 2.2, v), this.near);
    this.y = damp(this.y, b.y, (b.grounded === false ? 4 : 11) * S, dt); if (Math.abs(this.y - b.y) > 1.6) this.y = b.y + Math.sign(this.y - b.y) * 1.6;
    const ah = lerp(9, 24, v), fx = b.x + Math.sin(this.yaw) * ah, fz = b.z + Math.cos(this.yaw) * ah, g = route.height(fx, fz); this.ly = damp(this.ly, clamp(g - b.y, -ah * 0.22, ah * 0.22), 1.8 * S, dt); this.roll = damp(this.roll, -clamp(b.lean || 0, -1, 1) * 0.2, 3.6 * S, dt); this.kick = damp(this.kick || 0, b._shoot || 0, 4 * S, dt);
  }
  ride(b, route) {
    const W = this.want, a = this.yaw - this.psi, s = Math.sin(a), c = Math.cos(a), v = clamp(this.speed / 38, 0, 1);
    // a tree between us and the bike: come closer, quickly; go back slowly
    let free = 1; if (route.solidsNear) { _solids.length = 0; const m = this.dist * 0.6; route.solidsNear(b.x - s * m, b.z - c * m, _solids); for (const o of _solids) { const dx = o.x - b.x, dz = o.z - b.z, al = -(dx * s + dz * c), ac = Math.abs(dx * c - dz * s); if (al > 1.3 && al < this.dist + 0.9 && ac < o.r + 0.42 && (o.r > 0.2)) free = Math.min(free, Math.max(0.42, (al - o.r - 0.7) / this.dist)); } }
    this.free = damp(this.free, free, this.snap ? 1e3 : free < this.free ? 9 : 1.1, this.dtl);
    const D = this.dist * this.free; W.p.set(b.x - s * D, this.y + this.h, b.z - c * D);
    let up = 0; for (const q of [0, 0.35, 0.7]) { const x = lerp(W.p.x, b.x, q), z = lerp(W.p.z, b.z, q), need = this.floor(route, x, z) + 0.75 - lerp(W.p.y, this.y + 1.1, q); if (need > up) up = need; } this.lift = damp(this.lift, up, this.snap ? 1e3 : up > this.lift ? 12 : 1.6, this.dtl); W.p.y += Math.max(this.lift, up > this.lift + 0.45 ? up - 0.45 : 0);
    const A = lerp(4.2, 9.5, v), h = this.yaw - this.psi * 1.25; W.l.set(b.x + Math.sin(h) * A, this.y + lerp(1.2, 1.3, this.near) + this.ly * A / lerp(9, 24, v) * 0.7, b.z + Math.cos(h) * A);
    W.fov = lerp(56, 70, v) + 5 * (this.kick || 0); W.roll = this.roll; W.shift = this.psi * 0.3; W.sy = 0.0;
  }
  title(b, route, aspect) {
    if (this.sunSide === undefined || this.t0 === this.t) { const L = this.light; this.sunSide = L && L.x * -Math.cos(b.heading) + L.z * Math.sin(b.heading) > 0 ? 1 : -1; }      // on the side the sun shines on
    const W = this.want, a = b.heading + this.sunSide * 1.45 + Math.sin((this.t - (this.t0 || 0)) * 0.11) * 0.75, D = 4.6; W.p.set(b.x - Math.sin(a) * D, this.y + 1.25 + 0.25 * Math.sin(this.t * 0.17), b.z - Math.cos(a) * D); const f = this.floor(route, W.p.x, W.p.z) + 0.6; if (W.p.y < f) W.p.y = f;
    W.l.set(b.x, this.y + 0.92, b.z); W.fov = 46; W.shift = aspect > 1.2 ? -0.34 : 0; W.sy = 0.02;
  }
  // Choosing the luggage: closer than the title, a slow quarter turn round the tank and the lettering. The bike stands in the free right half, above the strip of the menu.
  pack(b, route, o, aspect) {
    if (this.sunSide === undefined || this.t0 === this.t) { const L = this.light; this.sunSide = L && L.x * -Math.cos(b.heading) + L.z * Math.sin(b.heading) > 0 ? 1 : -1; }
    const W = this.want, wide = aspect > 1.2, a = b.heading + this.sunSide * (1.42 + 0.62 * Math.sin((this.t - (this.t0 || 0)) * 0.13 - 0.4)), D = wide ? 4.5 : 5.6; W.p.set(b.x - Math.sin(a) * D, this.y + 1.18, b.z - Math.cos(a) * D); const f = this.floor(route, W.p.x, W.p.z) + 0.6; if (W.p.y < f) W.p.y = f;
    W.l.set(b.x, this.y + 0.82, b.z); W.fov = 42; W.shift = wide ? -0.40 : 0; W.sy = wide ? (o.low ? -0.20 : -0.12) : -0.35;
  }
  // Turning round the bike by hand: every number comes from the player (ui smooths them), only the ground is in the way.
  look(b, route, o) {
    const q = o.orbit || {}, W = this.want, a = b.heading + (q.yaw || 0), p = q.pitch ?? 0.2, D = q.dist ?? 3.6, y = b.y + (q.y ?? 0.75), c = Math.cos(p) * D; W.p.set(b.x - Math.sin(a) * c, y + Math.sin(p) * D, b.z - Math.cos(a) * c); const f = this.floor(route, W.p.x, W.p.z) + 0.25; if (W.p.y < f) W.p.y = f;
    W.l.set(b.x, y, b.z); W.fov = 40; W.shift = q.side || 0;
  }
  stop(b, route, o, aspect) {
    const f = o.focus, W = this.want, s = Math.sin(f.heading), c = Math.cos(f.heading), at = (x, y, z, out) => out.set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
    // bike in the space of the stop
    const k = f.park || b, dx = k.x - f.x, dz = k.z - f.z, bx = clamp(dx * c - dz * s, -7, 7), bz = clamp(dx * s + dz * c, 7, 15); if (this.enter) this.stopA = bx > 0 ? -1 : 1;
    // The bike big in front, the building behind it; both inside the left half when a panel covers the right half.
    const q = this.stopA, tall = aspect < 1 ? 1 : 0, H = this.half, P = Math.max(H, tall), sway = Math.sin(this.t * 0.16) * 0.4, D = lerp(6.0, 6.2 + Math.abs(bx) * 0.5, P) + tall * 3; at(bx + q * lerp(4.4, 3.0, H) + sway, 2.15, bz + D, W.p); const g = this.floor(route, W.p.x, W.p.z) + 0.9; if (W.p.y < g) W.p.y = g;
    at(bx * lerp(0.5, 0.84, P) - q * lerp(0.4, 0.1, P), 1.75, 2.8, W.l); W.fov = lerp(52, 56, H); W.shift = 0.5 * H; W.sy = 0.06 * H - 0.46 * this.up;
  }
  meet(b, route, o, aspect) {
    // Person and bike (where it will stand) side by side, seen from the road, calm and with air around them. A panel covers the right side: both stay in the left half.
    const f = o.focus, W = this.want, H = this.half; if (this.enter) { route.locate(f.x, f.z, _loc); const c = _loc.leg ? _loc.leg.at(_loc.s, 0, {}) : { x: b.x, z: b.z }, l = Math.hypot(c.x - f.x, c.z - f.z) || 1; this.rdx = (c.x - f.x) / l; this.rdz = (c.z - f.z) / l; }
    const k = (f.data && f.data.park) || b, mx = f.x * 0.44 + k.x * 0.56, mz = f.z * 0.44 + k.z * 0.56, gap = Math.hypot(f.x - k.x, f.z - k.z), rx = this.rdx, rz = this.rdz, D = 6.0 + gap * 0.52 + H * clamp(2.15 - aspect, 0, 0.8) * 2.3 + (aspect < 1 ? 3.4 : 0), sw = -1.9 + Math.sin(this.t * 0.18) * 0.25, y = f.y ?? b.y;
    // a step to the side the bike is on, so the person looks our way
    const px = -rz, pz = rx, q = (f.x - k.x) * px + (f.z - k.z) * pz >= 0 ? 1 : -1; W.p.set(mx + rx * D + px * q * sw, y + 1.5, mz + rz * D + pz * q * sw); const g = this.floor(route, W.p.x, W.p.z) + 0.9; if (W.p.y < g) W.p.y = g;
    W.l.set(mx, y + 1.72, mz); W.fov = 44; W.shift = 0.46 * H; W.sy = -0.49 * this.up;
  }
  photo(b, route, o) {
    const W = this.want; if (this.enter || this.snap) { const s = o.focus && o.focus.data && o.focus.data.side; const L = this.light; this.stopA = s ? -s : L ? (L.x * -Math.cos(b.heading) + L.z * Math.sin(b.heading) > 0 ? 1 : -1) : (this.side || 1); }
    const q = this.stopA, a = b.heading + q * 1.32, D = 6.6 - Math.min(1.2, (this.t - (this.t0 || 0)) * 0.12); W.p.set(b.x - Math.sin(a) * D, b.y + 1.02, b.z - Math.cos(a) * D); const f = this.floor(route, W.p.x, W.p.z) + 0.7; if (W.p.y < f) W.p.y = f; W.l.set(b.x + Math.sin(a) * 2, b.y + 1.35, b.z + Math.cos(a) * 2); W.fov = 42; W.sy = -0.10;
  }
  crash(dt, b, route) {
    const W = this.want, a = this.yaw - this.psi * 1.8 + (this.t - (this.t0 || 0)) * 0.10, D = 5.6; W.p.set(b.x - Math.sin(a) * D, this.y + 2.3, b.z - Math.cos(a) * D); const f = this.floor(route, W.p.x, W.p.z) + 0.8; if (W.p.y < f) W.p.y = f; W.l.set(b.x, this.y + 0.6, b.z); W.fov = 54;
  }
}
