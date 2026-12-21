// Effects: sprays of snow, sand and dust from the back wheel, sparks off barriers, landing puffs, falling snow
// and drifting dust, and the bike's soft shadow. Owner: graphics.

import * as THREE from 'three';
import { softDot } from './util.js';

const VERT = `
  attribute float size; attribute float alpha; attribute vec3 tint;
  varying float vA; varying vec3 vC;
  uniform float scale;
  void main() {
    vA = alpha; vC = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(0.5, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  uniform sampler2D map; varying float vA; varying vec3 vC;
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(vC, t.a * vA);
    if (gl_FragColor.a < 0.01) discard;
    #include <colorspace_fragment>
  }`;

export class Particles {
  constructor(max = 700, additive = false) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.age = new Float32Array(max);
    this.size0 = new Float32Array(max); this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.a0 = new Float32Array(max);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.tint = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softDot() }, scale: { value: 400 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.geo = g;
  }

  emit(x, y, z, vx, vy, vz, life, size, color, { grow = 1.5, gravity = 1, alpha = 0.8 } = {}) {
    const k = this.next; this.next = (this.next + 1) % this.max;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.vel[k * 3] = vx; this.vel[k * 3 + 1] = vy; this.vel[k * 3 + 2] = vz;
    this.life[k] = life; this.age[k] = 0; this.size0[k] = size; this.grow[k] = grow; this.grav[k] = gravity; this.a0[k] = alpha;
    this.tint[k * 3] = color.r; this.tint[k * 3 + 1] = color.g; this.tint[k * 3 + 2] = color.b;
  }

  update(dt, g = 9.8) {
    for (let k = 0; k < this.max; k++) {
      if (this.age[k] >= this.life[k]) { this.alpha[k] = 0; continue; }
      this.age[k] += dt;
      const u = Math.min(1, this.age[k] / this.life[k]);
      const drag = 1 - 1.6 * dt;
      this.vel[k * 3] *= drag; this.vel[k * 3 + 2] *= drag;
      this.vel[k * 3 + 1] = this.vel[k * 3 + 1] * drag - g * this.grav[k] * dt;
      this.pos[k * 3] += this.vel[k * 3] * dt; this.pos[k * 3 + 1] += this.vel[k * 3 + 1] * dt; this.pos[k * 3 + 2] += this.vel[k * 3 + 2] * dt;
      this.size[k] = this.size0[k] * (1 + this.grow[k] * u);
      this.alpha[k] = this.a0[k] * (1 - u) * Math.min(1, this.age[k] * 12);
    }
    for (const n of ['position', 'size', 'alpha', 'tint']) this.geo.attributes[n].needsUpdate = true;
  }

  setScale(pixelHeight, fovDeg) { this.mat.uniforms.scale.value = pixelHeight / (2 * Math.tan(fovDeg * Math.PI / 360)); }

  clear() { this.age.fill(1e9); this.alpha.fill(0); }
}

// Weather that follows the camera: falling snow, drifting dust or Mars motes.
export function makeWeather(kind) {
  if (!kind || kind === 'none') return null;
  const cfg = {
    snow: { count: 1400, size: 0.16, color: 0xffffff, fall: 2.2, drift: 1.2, box: [70, 34, 70], alpha: 0.9 },
    dust: { count: 260, size: 0.22, color: 0xf0d4a0, fall: -0.15, drift: 3.0, box: [80, 14, 80], alpha: 0.3 },
    motes: { count: 320, size: 0.18, color: 0xffb08a, fall: 0.25, drift: 2.0, box: [80, 18, 80], alpha: 0.35 },
  }[kind];
  if (!cfg) return null;
  const pos = new Float32Array(cfg.count * 3), seed = new Float32Array(cfg.count);
  for (let i = 0; i < cfg.count; i++) {
    pos[i * 3] = Math.random() * cfg.box[0]; pos[i * 3 + 1] = Math.random() * cfg.box[1]; pos[i * 3 + 2] = Math.random() * cfg.box[2];
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: softDot() }, time: { value: 0 }, cam: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...cfg.box) },
                color: { value: new THREE.Color(cfg.color) }, size: { value: cfg.size }, scale: { value: 400 }, fall: { value: cfg.fall }, drift: { value: cfg.drift }, alpha: { value: cfg.alpha } },
    vertexShader: `
      attribute float seed; uniform float time; uniform vec3 cam; uniform vec3 box; uniform float size; uniform float scale; uniform float fall; uniform float drift;
      varying float vA;
      void main() {
        vec3 p = position + vec3(sin(time * 0.6 + seed * 31.0) * drift + time * drift * 0.5, -time * fall * (0.6 + seed), cos(time * 0.5 + seed * 17.0) * drift);
        p = mod(p - cam + box * 0.5, box) + cam - box * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = smoothstep(2.0, 6.0, d) * (1.0 - smoothstep(box.x * 0.3, box.x * 0.5, d));
        gl_PointSize = size * scale / max(0.5, d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 color; uniform float alpha; varying float vA;
      void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color, t.a * vA * alpha); if (gl_FragColor.a < 0.01) discard;
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return {
    points,
    update(t, camera, pixelHeight) {
      mat.uniforms.time.value = t;
      mat.uniforms.cam.value.copy(camera.position);
      mat.uniforms.scale.value = pixelHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
    },
  };
}

// A soft dark patch under a bike.
export function makeShadow() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.3), new THREE.MeshBasicMaterial({ map: softDot(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
  m.geometry.rotateX(-Math.PI / 2);
  m.geometry.rotateY(Math.PI / 2);
  m.renderOrder = 2;
  return m;
}
