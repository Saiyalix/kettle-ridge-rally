// A living person: body, head and one arm as separate pieces, so they can breathe, shift their weight, look at you and wave.
import * as THREE from 'three';
import { make } from './geo.js';
import { body, head, armUp, armFore, NECK, SHOULDER, ELBOW } from './people.js';

const rest = (g, o) => { body(g, o); g.in(...SHOULDER, 0, () => { armUp(g, o); g.in(0, ELBOW, 0, 0, () => armFore(g, o, 'rest', 1), 1, -0.22, 0); }, 1, 0, -0.16); };
export class Figure {
  // steps: the pieces still to be made. Run one per frame, so nothing stutters. simple: the arm stays down (two pieces instead of four).
  constructor(look, mat, { simple = false, h = 0 } = {}) {
    const w = this.group = new THREE.Group(), c = this.chest = new THREE.Group(); w.add(c); w.scale.setScalar(look.h || 1); w.visible = false; this.x = this.y = 0; this.h = h; this.look = 0; this.wave = 0; this.sit = !!look.sit;
    const part = (fn, to) => { const q = new THREE.Mesh(make(fn), mat); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
    this.steps = [() => { this.body = part(g => (simple ? rest(g, look) : body(g, look)), c); }, () => { this.head = part(g => head(g, look), c); this.head.position.y = NECK; if (simple) w.visible = true; }];
    if (!simple) this.steps.push(() => { this.arm = part(g => armUp(g, look), c); this.arm.position.set(...SHOULDER); this.fore = part(g => armFore(g, look), this.arm); this.fore.position.y = ELBOW; w.visible = true; });
  }
  place(x, y, z, ry = 0) { this.x = x; this.y = y; this.group.position.set(x, y, z); this.ry = ry; this.group.rotation.y = ry; return this; }
  // t: clock. turn: how far the whole body turns, look: how far the head turns on top of that, wave 0..1, near: somebody is there to look at
  pose(t, { turn = 0, look = 0, wave = 0, near = false, talk = false, jump = 1 } = {}) {
    if (!this.group.visible) return; const q = t + this.h * 3, w = this.group, W = wave, calm = 1 - W, breath = Math.sin(q * 1.7), shift = this.sit ? 0 : Math.sin(q * 0.31) + 0.4 * Math.sin(q * 0.83);
    const glance = calm * (near ? 0.12 : 0.55) * Math.sin(q * 0.43) * Math.max(0, Math.sin(q * 0.19 + 1));
    w.rotation.y = this.ry + turn; w.position.set(this.x, this.y + Math.abs(Math.sin(q * 4.5)) * 0.045 * W * jump, w.position.z); w.rotation.z = 0.012 * shift; this.chest.position.x = 0.010 * shift;
    this.body.scale.set(1 + 0.004 * breath, 1, 1 + 0.012 * breath); this.head.position.y = NECK + 0.0035 * breath;
    this.head.rotation.set(0.05 * Math.sin(q * 0.7) + (talk ? 0.05 * Math.max(0, Math.sin(q * 1.1)) ** 6 : 0) - 0.05 * W, look + glance, -0.012 * shift + 0.07 * Math.sin(q * 0.6) * (near ? 1 : 0.4));
    if (this.arm) { this.arm.rotation.set(-0.35 * W + 0.05 * Math.sin(q * 0.9) * calm, 0, -(0.10 + 2.0 * W + 0.10 * W * Math.sin(q * 9))); this.fore.rotation.set(-0.16 * calm - 0.2 * W, 0, -W * (0.42 + 0.42 * Math.sin(q * 9))); }
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
