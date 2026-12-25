// What the tyres leave behind: two ribbons (front, back) in one ring of short pieces, one draw call. The oldest pieces fade first.
import * as THREE from 'three';
import { lit } from './materials.js';

const N = 260, STEP = 0.42, LIFE = 13;
export class Marks {
  constructor(root) {
    const g = this.g = new THREE.BufferGeometry(), A = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(N * 4 * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.pos = A('position', 3); this.nor = A('normal', 3); this.col = A('color', 4); this.ap = A('aP', 4); for (let i = 0; i < N * 4; i++) this.nor.array[i * 3 + 1] = 1;
    const idx = new Uint16Array(N * 6); for (let i = 0; i < N; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); g.setIndex(new THREE.BufferAttribute(idx, 1));
    // aP: across -1..1, along (m), when it was made, loose ground 0..1. The colour's 4th value = how strong.
    this.mat = lit('marks', { own: true, params: { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 },
      vPars: 'attribute vec4 aP; varying vec4 vP; varying float vPA;', vColor: 'vTag = 0.0; vPA = color.a;', vEnd: 'vP = aP;', fPars: 'varying vec4 vP; varying float vPA;',
      fColor: `{ float n = vnoise(vec2(vP.x * 3.0, vP.y * 2.2), 512.0), near = 1.0 - smoothstep(5.0, 18.0, length(vRay)), knob = step(0.42, fract(vP.y * 7.0 + (vP.x < 0.0 ? 0.0 : 0.5)));
        float a = vPA * smoothstep(1.0, 0.62, abs(vP.x)) * (1.0 - smoothstep(${(LIFE * 0.45).toFixed(1)}, ${LIFE.toFixed(1)}, uTime - vP.z));
        diffuseColor.a = a * mix(0.82 + 0.3 * n, mix(0.8, 0.45 + 0.55 * knob, near) * (0.75 + 0.45 * n), vP.w); }` });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 4; m.receiveShadow = true; m.visible = false; root.add(m); m.onAfterRender = () => { this.whole = false; };
    this.w = [{}, {}]; this.clear();
  }
  clear() { this.i = 0; this.used = 0; this.last = -99; this.col.array.fill(0); this.all(); for (const w of this.w) { w.on = false; w.s = 0; } this.ax = this.az = 0; this.mesh.visible = false; }
  // Send the whole ring to the graphics card next time (normally only the piece that changed goes).
  all() { this.whole = true; for (const a of [this.pos, this.col, this.ap]) { a.clearUpdateRanges(); a.needsUpdate = true; } }
  // Everything is stored near an anchor, so numbers stay small far from the start.
  anchor(x, z) {
    if (Math.abs(x - this.ax) < 400 && Math.abs(z - this.az) < 400) return; const dx = Math.round(x) - this.ax, dz = Math.round(z) - this.az, P = this.pos.array; this.ax += dx; this.az += dz;
    for (let i = 0; i < P.length; i += 3) { P[i] -= dx; P[i + 2] -= dz; } this.all(); this.mesh.position.set(this.ax, 0, this.az); this.mesh.updateMatrixWorld(true);
  }
  // One wheel is here now. dx, dz = which way it moves (length 1); half = half the width; a = 0..1 how strong (0 = no mark); c = linear colour.
  put(k, x, y, z, dx, dz, half, a, c, loose, t) {
    const w = this.w[k]; if (a < 0.03) { w.on = false; return; } this.anchor(x, z); x -= this.ax; z -= this.az;
    if (w.on && Math.hypot(x - w.x, z - w.z) > 6) w.on = false;
    const lx = x + dz * half, lz = z - dx * half, rx = x - dz * half, rz = z + dx * half;
    if (!w.on) { w.on = true; w.q = -1; w.lx = lx; w.lz = lz; w.rx = rx; w.rz = rz; w.x = x; w.y = y; w.z = z; w.a = 0; w.t = t; return; }
    const d = Math.hypot(x - w.x, z - w.z); if (d < 0.02) return; if (w.q < 0) { w.q = this.i; this.i = (this.i + 1) % N; this.used++; }
    const o = w.q, P = this.pos.array, C = this.col.array, Q = this.ap.array, V = (j, vx, vy, vz, al, u, s, tt) => { const p = (o * 4 + j) * 3, q = (o * 4 + j) * 4; P[p] = vx; P[p + 1] = vy; P[p + 2] = vz; C[q] = c[0]; C[q + 1] = c[1]; C[q + 2] = c[2]; C[q + 3] = al; Q[q] = u; Q[q + 1] = s; Q[q + 2] = tt; Q[q + 3] = loose; };
    V(0, w.lx, w.y, w.lz, w.a, -1, w.s, w.t); V(1, w.rx, w.y, w.rz, w.a, 1, w.s, w.t); V(2, lx, y, lz, a, -1, w.s + d, t); V(3, rx, y, rz, a, 1, w.s + d, t);
    if (!this.whole && this.pos.updateRanges.length > 7) this.all(); if (!this.whole) for (const [at, n] of [[this.pos, 3], [this.col, 4], [this.ap, 4]]) { at.addUpdateRange(o * 4 * n, 4 * n); at.needsUpdate = true; } this.last = t;
    if (d > STEP) { w.q = -1; w.s = (w.s + d) % 512; w.lx = lx; w.lz = lz; w.rx = rx; w.rz = rz; w.x = x; w.y = y; w.z = z; w.a = a; w.t = t; }
  }
  update(t) { this.mesh.visible = this.used > 0 && t - this.last < LIFE; }
}
