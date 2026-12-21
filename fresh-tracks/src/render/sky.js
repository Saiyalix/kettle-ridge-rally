// Sky dome, sun, stars and (on Mars) two small moons. Owner: graphics.

import * as THREE from 'three';
import { prng } from './util.js';

export function makeSky(look) {
  const group = new THREE.Group();
  const sunDir = new THREE.Vector3(...look.sun.dir).normalize();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(look.sky.top) },
      horizon: { value: new THREE.Color(look.sky.horizon) },
      bottom: { value: new THREE.Color(look.sky.bottom) },
      sunDir: { value: sunDir },
      sunColor: { value: new THREE.Color(look.sun.color) },
      sunSize: { value: look.night ? 0.0 : 1.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunSize;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(min(1.0, h * 1.6), 0.7)) : mix(horizon, bottom, min(1.0, -h * 5.0));
        float s = max(dot(d, sunDir), 0.0);
        c += sunColor * (pow(s, 900.0) * 6.0 * sunSize + pow(s, 12.0) * 0.22 * sunSize + pow(s, 3.0) * 0.06);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), mat);
  dome.renderOrder = -10; dome.frustumCulled = false;
  group.add(dome);

  if (look.night || look.moons) {                 // stars
    const r = prng(77), n = look.night ? 900 : 250, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, y = Math.abs(u) * 0.95 + 0.05;
      const k = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * k * 2800; pos[i * 3 + 1] = y * 2800; pos[i * 3 + 2] = Math.sin(a) * k * 2800;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: look.night ? 2.2 : 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: look.night ? 0.9 : 0.35, depthWrite: false }));
    stars.renderOrder = -9; stars.frustumCulled = false;
    group.add(stars);
  }
  if (look.moons) {
    for (const [dx, dy, dz, size, col] of [[0.5, 0.42, -0.75, 70, 0xd8c8b8], [-0.7, 0.3, -0.6, 38, 0xbfb0a2]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color: col, fog: false }));
      m.position.set(dx, dy, dz).normalize().multiplyScalar(2600);
      m.renderOrder = -8;
      group.add(m);
    }
  }
  return { group, update(camera) { group.position.copy(camera.position); } };
}
