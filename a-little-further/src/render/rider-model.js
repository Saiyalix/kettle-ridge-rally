// The rider: plain jacket, adventure helmet with a peak, boots. Sits on the Transalp (same origin as bike-model.js).
import * as THREE from 'three';
import { Parts, v3, at, rod, box, ball, rbox } from './bike-parts.js';
import { RIDER } from './bike-model.js';
import { hondaTexture, HONDA_ASPECT } from './decals.js';

const HELMET = '#ece6d8', TRIM = '#1c5a40', DARK = '#26282c', PANTS = '#4b4a45', BOOT = '#2a2623', GLOVE = '#33353a';
const UP = v3(0, 1, 0), d = v3(0, 0, 0);
// Point a bone from a to b (its parts are built along +y, at their true length)
function aim(bone, a, b) { d.copy(b).sub(a); bone.position.copy(a); bone.quaternion.setFromUnitVectors(UP, d.normalize()); }
// Where the elbow or knee goes, bending towards `pole`
const t1 = v3(0, 0, 0), t2 = v3(0, 0, 0);
function joint(out, a, b, la, lb, pole) {
  t1.copy(b).sub(a); const D = Math.min(t1.length(), la + lb - 0.001); t1.normalize();
  const x = (la * la - lb * lb + D * D) / (2 * D), h = Math.sqrt(Math.max(0, la * la - x * x));
  t2.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize(); return out.copy(a).addScaledVector(t1, x).addScaledVector(t2, h);
}

export function makeRider({ jacket = '#8a3b2e' } = {}) {
  const group = new THREE.Group(), B = Array.from({ length: 15 }, () => new THREE.Bone()), [root, torso, head] = B, p = new Parts();
  const JACKET = '#ff00ff', SHADE = '#ff00fe';                                        // stand-ins: painted over with the jacket colour in setLook
  const add = (bone, geo, col, m) => p.add(geo, col, { bone, m });
  // torso: origin at the hips
  add(1, rbox(0.32, 0.17, 0.25, 0.07), PANTS, at(v3(0, -0.035, -0.01))); add(1, rbox(0.33, 0.2, 0.23, 0.07), SHADE, at(v3(0, 0.08, 0))); add(1, rbox(0.37, 0.3, 0.25, 0.085), JACKET, at(v3(0, 0.27, 0.005))); add(1, rbox(0.43, 0.15, 0.22, 0.07), JACKET, at(v3(0, 0.415, 0.005))); add(1, rbox(0.17, 0.07, 0.17, 0.03), SHADE, at(v3(0, 0.505, 0.015)));
  add(1, rbox(0.35, 0.035, 0.245, 0.015), DARK, at(v3(0, 0.01, 0))); add(1, box(0.012, 0.36, 0.01), DARK, at(v3(0, 0.27, 0.133))); add(1, box(0.36, 0.022, 0.012), '#e8e6dc', at(v3(0, 0.3, -0.122))); for (const s of [-1, 1]) add(1, box(0.1, 0.06, 0.012), DARK, at(v3(s * 0.09, 0.13, 0.12)));
  // helmet
  const shell = ball(0.142, 20, 16), sq = shell.attributes.position;                 // the lower front of the shell reaches forward: chin bar
  for (let i = 0; i < sq.count; i++) { const y = sq.getY(i) / 0.142, z = sq.getZ(i) / 0.142, f = Math.max(0, z) * Math.max(0, Math.min(1, -0.12 - y * 1.7)); sq.setXYZ(i, sq.getX(i) * (0.93 - 0.05 * f), sq.getY(i) * 1.04, sq.getZ(i) * (1.08 + 0.26 * f)); }
  add(2, shell, HELMET, at(v3(0, 0.13, 0))); add(2, rbox(0.07, 0.018, 0.02, 0.007), DARK, at(v3(0, 0.07, 0.163), 0.35));
  const visor = new THREE.SphereGeometry(0.147, 18, 6, Math.PI / 2 - 1.15, 2.3, 1.12, 0.62); visor.scale(0.935, 1.02, 1.13); add(2, visor, '#232b33', at(v3(0, 0.13, 0.002)));
  const peak = new THREE.SphereGeometry(0.15, 12, 5, Math.PI / 2 - 0.95, 1.9, 0.5, 0.6), q = peak.attributes.position;          // peak: hugs the forehead, then reaches forward
  for (let i = 0; i < q.count; i++) { const k = Math.min(1, Math.max(0, (0.1316 - q.getY(i)) / 0.063)); q.setXYZ(i, q.getX(i) * (0.95 + 0.14 * k), q.getY(i) * 1.03 + 0.03 * k, q.getZ(i) * 1.08 + 0.12 * k); } add(2, peak, TRIM, at(v3(0, 0.132, 0)));
add(2, rbox(0.012, 0.012, 0.16, 0.004), TRIM, at(v3(0, 0.276, -0.02)));
  // limbs: 3 upper arm, 4 forearm, 5 thigh, 6 shin, 7 hand, 8 boot ; the other side +6
  const limb = (bone, L, r0, r1, c) => { add(bone, rod(v3(0, 0, 0), v3(0, L, 0), r0, r1, 9), c); add(bone, ball(r0, 9, 6), c); add(bone, ball(r1, 9, 6), c, at(v3(0, L, 0))); };
  const S = { '-1': 3, 1: 9 };
  for (const s of [-1, 1]) {
    const b = S[s]; limb(b, 0.3, 0.064, 0.053, JACKET); limb(b + 1, 0.29, 0.053, 0.041, JACKET); limb(b + 2, 0.42, 0.09, 0.066, PANTS); limb(b + 3, 0.33, 0.065, 0.052, PANTS);
    add(b + 4, rbox(0.09, 0.055, 0.085, 0.022), GLOVE); add(b + 5, rbox(0.1, 0.09, 0.28, 0.03), BOOT, at(v3(0, 0.03, 0.045))); add(b + 5, rod(v3(0, 0.05, -0.04), v3(0, 0.26, -0.03), 0.06, 0.068, 10), BOOT); add(b + 5, box(0.105, 0.018, 0.27), '#151412', at(v3(0, -0.018, 0.045)));
  }
  const mesh = p.skinned(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), B); group.add(mesh);
  // HONDA across the shoulders: what you look at for most of the trip
  const word = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.27 / HONDA_ASPECT * 1.08), new THREE.MeshLambertMaterial({ map: hondaTexture('#f0ecdf', 96), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  word.position.set(0, 0.415, -0.1085); word.rotation.y = Math.PI; torso.add(word);
  const col = mesh.geometry.attributes.color, jc = []; for (let i = 0; i < col.count; i++) if (col.getX(i) === 1 && col.getY(i) === 0) jc.push(i, col.getZ(i) === 1 ? 1 : 0.82);
  const hip = v3(0, 0, 0), A = v3(0, 0, 0), E = v3(0, 0, 0), M = v3(0, 0, 0), pole = v3(0, 0, 0), grip = v3(0, 0, 0), foot = v3(0, 0, 0), up2 = v3(0, 0, 0); let look = 0, lean = 0, stand = 0, down = 0;
  const R = {
    group,
    // pose: { steer, lean, speed, grounded, rough }
    update(pose, dt = 0) {
      const ease = r => (dt > 0 ? 1 - Math.exp(-r * dt) : 1), sp = Math.abs(pose.speed || 0);
      look += ((pose.steer || 0) - look) * ease(6); lean += ((pose.lean || 0) - lean) * ease(6);
      stand += ((pose.grounded === false ? 1 : pose.rough || 0) - stand) * ease(6); down += ((sp < 0.6 ? 1 : 0) - down) * ease(9);
      hip.copy(RIDER.seat); hip.y += 0.105 + stand * 0.12; hip.z += stand * 0.06; hip.x = -lean * 0.05;
      torso.position.copy(hip); torso.rotation.set(0.2 + stand * 0.16 + Math.min(0.1, sp * 0.003), -look * 0.1, -lean * 0.2); torso.updateMatrix();
      up2.set(0, 0.52, 0.03).applyMatrix4(torso.matrix); head.position.copy(up2); head.rotation.set(0.05 + stand * 0.05, -look * 0.55, -lean * 0.65);   // the head stays nearly level and looks into the bend
      const bar = -(pose.steer || 0) * (0.42 + (0.05 - 0.42) * Math.min(1, Math.max(0, (sp - 1) / 17)));
      for (const s of [-1, 1]) {
        const b = S[s]; A.set(s * 0.2, 0.42, 0.01).applyMatrix4(torso.matrix);
        grip.set(s * 0.385, RIDER.grip.y + 0.012, RIDER.grip.z - 0.005); const dx = grip.x, dz = grip.z - 0.45; grip.x = dx * Math.cos(bar) + dz * Math.sin(bar); grip.z = 0.45 - dx * Math.sin(bar) + dz * Math.cos(bar);
        pole.set(s * 0.9, -0.55, -0.35); joint(M, A, grip, 0.3, 0.29, pole); aim(B[b], A, M); aim(B[b + 1], M, grip); B[b + 4].position.copy(grip); B[b + 4].rotation.set(0.25, 0, 0);
        A.set(s * 0.09, hip.y - 0.02, hip.z + 0.02); foot.set(s * (RIDER.peg.x + 0.05), RIDER.peg.y + 0.035, RIDER.peg.z - 0.03);
        if (s === 1 && down > 0.01) { foot.x += down * 0.17; foot.y += (0.03 - foot.y) * down; foot.z += down * 0.12; }                             // left foot down when standing still
        E.copy(foot); E.y += 0.22; E.z -= 0.03; pole.set(s * 0.35, 0.1, 1); joint(M, A, E, 0.42, 0.33, pole); aim(B[b + 2], A, M); aim(B[b + 3], M, E); B[b + 5].position.copy(foot);
      }
    },
    setLook({ jacket: c } = {}) { if (!c) return; const k = new THREE.Color(c); for (let i = 0; i < jc.length; i += 2) col.setXYZ(jc[i], k.r * jc[i + 1], k.g * jc[i + 1], k.b * jc[i + 1]); col.needsUpdate = true; },
  };
  R.setLook({ jacket }); R.update({}, 0); return R;
}
