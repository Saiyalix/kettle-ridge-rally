// Cameras: the chase camera behind the bike, a slow orbit for menus, a high fly-over for the track preview.
// Owner: graphics.

import * as THREE from 'three';

const _v = new THREE.Vector3(), _t = new THREE.Vector3();

export class ChaseCam {
  constructor(camera) {
    this.camera = camera; this.yaw = 0; this.ready = false; this.shake = 0; this.mode = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.fov = 64;
  }
  reset() { this.ready = false; }

  // pose: the bike's drawn pose; theta: its travel direction; ground(x, z): height for keeping above the land
  update(dt, pose, speed, theta, ground) {
    const near = this.mode === 1;
    const yawT = theta + (pose.h - theta) * 0.45;
    if (!this.ready) { this.yaw = yawT; }
    let dy = yawT - this.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    this.yaw += dy * Math.min(1, dt * (near ? 7 : 5));
    const dist = (near ? 3.6 : 5.0) + speed * (near ? 0.02 : 0.03);
    const height = (near ? 1.45 : 1.95) + speed * 0.008;
    _v.set(pose.x - Math.cos(this.yaw) * dist, pose.y + height, pose.z - Math.sin(this.yaw) * dist);
    if (ground) _v.y = Math.max(_v.y, ground(_v.x, _v.z) + 0.9);
    if (!this.ready) this.pos.copy(_v);
    else {
      const k = Math.min(1, dt * 12);
      this.pos.x += (_v.x - this.pos.x) * k; this.pos.z += (_v.z - this.pos.z) * k;
      this.pos.y += (_v.y - this.pos.y) * Math.min(1, dt * 6);
    }
    _t.set(pose.x + Math.cos(this.yaw) * 3.2, pose.y + (near ? 1.0 : 1.15), pose.z + Math.sin(this.yaw) * 3.2);
    if (!this.ready) this.look.copy(_t); else this.look.lerp(_t, Math.min(1, dt * 14));
    this.ready = true;
    const fovT = (near ? 68 : 62) + Math.min(18, speed * 0.24);
    this.fov += (fovT - this.fov) * Math.min(1, dt * 3);
    const cam = this.camera;
    cam.position.copy(this.pos);
    if (this.shake > 0) {
      const s = this.shake * 0.12;
      cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s;
      this.shake = Math.max(0, this.shake - dt * 3);
    }
    cam.fov = this.fov; cam.updateProjectionMatrix();
    cam.lookAt(this.look);
  }
}

// Slow circle round a point (menus, the bike choice).
export function orbitCam(camera, t, target, radius, height, speed = 0.12, fov = 50) {
  const a = t * speed;
  camera.position.set(target.x + Math.cos(a) * radius, target.y + height, target.z + Math.sin(a) * radius);
  camera.fov = fov; camera.updateProjectionMatrix();
  camera.lookAt(target.x, target.y + 0.8, target.z);
}

// High, slowly turning view of the whole track (the track preview).
export function flyoverCam(camera, t, track, groundH, shift = 0) {
  const b = track.bounds, size = b.size;
  const city = !!track.blocks;                       // look down between the towers in the city
  const a = t * 0.045 + 0.6, r = city ? size * 0.3 + 70 : size * 0.46 + 110;
  let cy = 0;
  for (let i = 0; i < track.n; i += 25) cy += track.y[i];
  cy /= Math.ceil(track.n / 25);
  const x = b.cx + Math.cos(a) * r, z = b.cz + Math.sin(a) * r;
  let y = cy + size * (city ? 0.5 : 0.34) + 80;
  if (groundH) {
    // stay clear of hills between the camera and the middle of the track
    for (let k = 0; k <= 4; k++) {
      const u = k / 4, gx = x + (b.cx - x) * u * 0.6, gz = z + (b.cz - z) * u * 0.6;
      y = Math.max(y, groundH(gx, gz) + 45 + (1 - u) * 15);
    }
  }
  if (city) {
    // stay above the buildings between the camera and the middle
    const dx = b.cx - x, dz = b.cz - z, L2 = dx * dx + dz * dz || 1;
    for (const k of track.blocks) {
      const u = Math.max(0, Math.min(0.6, ((k.x - x) * dx + (k.z - z) * dz) / L2));
      if (Math.hypot(k.x - x - dx * u, k.z - z - dz * u) < 40 + Math.max(k.w, k.d) / 2) y = Math.max(y, k.h + 30 + (0.6 - u) * 40);
    }
  }
  camera.position.set(x, y, z);
  camera.fov = 50; camera.updateProjectionMatrix();
  camera.lookAt(b.cx, cy, b.cz);
  // shift > 0 puts the track left of centre (the preview panel sits on the right)
  if (shift) camera.rotateY(-Math.atan(shift * Math.tan(camera.fov * Math.PI / 360) * camera.aspect));
}
