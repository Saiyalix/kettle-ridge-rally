// The 3D view: renderer, scene, light, fog, sky, the track's world and the bikes in it. Owner: graphics.
// main.js tells it which track to show and where the bikes are; it draws a frame when asked.

import * as THREE from 'three';
import { WORLDS } from '../world/worlds.js';
import { BIKES } from '../physics/bikes.js';
import { makeGround } from '../world/ground.js';
import { makeSky } from './sky.js';
import { buildTerrain } from './terrain.js';
import { buildRoad } from './road.js';
import { buildScenery } from './scenery.js';
import { makeBike, setPose } from './bikes.js';
import { Particles, makeWeather, makeShadow } from './effects.js';
import { ChaseCam } from './camera.js';
import { disposeTree } from './util.js';

const SPRAY = {   // what the back wheel throws up, per surface
  packed: [0xf2f6fb, 1.0], ice: [0xe6f4ff, 0.5], powder: [0xffffff, 1.6],
  asphalt: [0x9a98a8, 0.0], wet: [0x9fc4e8, 0.9], sidewalk: [0x8a8894, 0.2],
  hardpack: [0xd9b47a, 0.8], sand: [0xebc98d, 1.4], rock: [0xb49a7a, 0.4], dune: [0xf0cf92, 1.7],
  regolith: [0xc8714a, 1.0], basalt: [0x7a4a3a, 0.4], dust: [0xe09068, 1.5], loose: [0xd07a50, 1.5],
};

// A bright strip a little above the timed part of the road, drawn over everything (seen from far above).
function routeLine(track, color) {
  const { n, x, z, y, nx, nz, closed } = track;
  const i0 = closed ? 0 : track.startI, i1 = closed ? n : track.finishI;
  const hw = Math.min(10, Math.max(5, track.bounds.size / 140)) / 2;
  const pos = [], idx = [];
  for (let j = i0; ; j = Math.min(i1, j + 2)) {
    const i = j % n, a = pos.length / 3;
    pos.push(x[i] - nx[i] * hw, y[i] + 3, z[i] - nz[i] * hw, x[i] + nx[i] * hw, y[i] + 3, z[i] + nz[i] * hw);
    if (j > i0) idx.push(a - 2, a - 1, a, a - 1, a + 1, a);
    if (j >= i1) break;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 5; mesh.visible = false; mesh.frustumCulled = false;
  return mesh;
}

export class View {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 6000);
    this.chase = new ChaseCam(this.camera);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog(0xffffff, 100, 1000);
    this.particles = new Particles(quality === 'high' ? 900 : 450);
    this.sparks = new Particles(160, true);
    this.scene.add(this.particles.points, this.sparks.points);
    this.world = null; this.sky = null; this.weather = null; this.track = null; this.ground = null;
    this.bikes = new Map();          // id -> { model, shadow }
    this.models = new Map();         // cache of built bike models: key -> model
    this.time = 0;
    this._c = new THREE.Color();
    this.resize();
  }

  // Build the world for a track (takes a moment: call it while a "building" message shows).
  load(track) {
    this.unload();
    const W = WORLDS[track.world], look = W.look;
    this.track = track; this.look = look;
    this.ground = makeGround(track);
    const g = new THREE.Group();
    g.add(buildTerrain(track, this.ground, look, this.quality));
    g.add(buildRoad(track, this.ground, look, this.quality));
    g.add(buildScenery(track, this.ground, look, this.quality));
    this.route = routeLine(track, W.accent);
    g.add(this.route);
    this.world = g;
    this.scene.add(g);
    this.sky = makeSky(look);
    this.scene.add(this.sky.group);
    this.hemi.color.set(look.hemi.sky); this.hemi.groundColor.set(look.hemi.ground); this.hemi.intensity = look.hemi.intensity;
    this.sun.color.set(look.sun.color); this.sun.intensity = look.sun.intensity;
    this.sunDir = new THREE.Vector3(...look.sun.dir).normalize();
    this.scene.fog.color.set(look.fog.color);
    this.fogNear = look.fog.near; this.fogFar = look.fog.far;
    this.setFog(1);
    this.renderer.toneMappingExposure = look.exposure || 1;
    this.scene.background = new THREE.Color(look.fog.color);
    this.weather = makeWeather(look.weather);
    if (this.weather) this.scene.add(this.weather.points);
    this.particles.clear(); this.sparks.clear();
    this.chase.reset();
  }

  unload() {
    for (const id of [...this.bikes.keys()]) this.removeBike(id);
    if (this.world) { this.scene.remove(this.world); disposeTree(this.world); this.world = null; }
    if (this.sky) { this.scene.remove(this.sky.group); disposeTree(this.sky.group); this.sky = null; }
    if (this.weather) { this.scene.remove(this.weather.points); this.weather.points.geometry.dispose(); this.weather = null; }
  }

  // the glowing route line over the road, for the overview shots behind the menus
  showRoute(on) { if (this.route) this.route.visible = on; }

  setFog(scale) { this.scene.fog.near = this.fogNear * scale; this.scene.fog.far = this.fogFar * scale; }

  // A bike in the scene: id is any name ('player', 'ghost', 'demo'); color is the paint (hex)
  addBike(id, bikeId, color, opts = {}) {
    this.removeBike(id);
    const look = BIKES[bikeId].look;
    const model = makeBike(look, color, { ghost: opts.ghost, ghostColor: opts.ghostColor ?? color });
    const shadow = opts.ghost ? null : makeShadow();
    this.scene.add(model.root);
    if (shadow) this.scene.add(shadow);
    this.bikes.set(id, { model, shadow, bikeId, ghost: !!opts.ghost });
    return model;
  }

  removeBike(id) {
    const b = this.bikes.get(id);
    if (!b) return;
    this.scene.remove(b.model.root); disposeTree(b.model.root);
    if (b.shadow) { this.scene.remove(b.shadow); b.shadow.geometry.dispose(); b.shadow.material.dispose(); }
    this.bikes.delete(id);
  }

  showBike(id, on) { const b = this.bikes.get(id); if (b) { b.model.root.visible = on; if (b.shadow) b.shadow.visible = on; } }

  // pose: { x, y, z, h, lean, pitch, steer }; groundY: road height under the bike (for the shadow)
  placeBike(id, pose, spin, groundY) {
    const b = this.bikes.get(id);
    if (!b) return;
    setPose(b.model, pose, spin, this.time);
    if (b.shadow) {
      const air = Math.max(0, pose.y - groundY);
      b.shadow.position.set(pose.x, groundY + 0.04, pose.z);
      b.shadow.rotation.y = -pose.h;
      b.shadow.material.opacity = 0.5 * Math.max(0, 1 - air / 6);
      const s = 1 + air * 0.08; b.shadow.scale.set(s, 1, s);
    }
  }

  // Effects from the physics this frame: spray from the rear wheel, sparks off walls, puffs on landing.
  effects(bike, dt) {
    if (!bike || !this.track) return;
    const sp = SPRAY[bike.surface] || [0xffffff, 0];
    const c = this._c.set(sp[0]);
    const v = Math.abs(bike.v), slide = Math.abs(Math.sin(bike.beta));
    const amount = bike.air ? 0 : sp[1] * (Math.min(1, v / 25) * 0.6 + slide * 2.2 + (bike.throttle > 0.5 && v < 12 ? 0.8 : 0));
    const hx = Math.cos(bike.heading), hz = Math.sin(bike.heading);
    const rx = bike.x - hx * 0.75, rz = bike.z - hz * 0.75, ry = bike.y + 0.12;
    let count = amount * dt * (this.quality === 'high' ? 70 : 35);
    while (count > 0) {
      if (count < 1 && Math.random() > count) break;
      count -= 1;
      const back = 2 + v * 0.18, side = (Math.random() - 0.5) * 3 + Math.sin(bike.beta) * v * 0.25;
      this.particles.emit(rx + (Math.random() - 0.5) * 0.4, ry, rz + (Math.random() - 0.5) * 0.4,
        Math.cos(bike.theta) * v * 0.55 - hx * back - hz * side, 1.2 + Math.random() * 2.8, Math.sin(bike.theta) * v * 0.55 - hz * back + hx * side,
        0.5 + Math.random() * 0.7, 0.35 + Math.random() * 0.35, c, { grow: 2.5, gravity: 0.6, alpha: 0.75 });
    }
    if (bike.fx.wall > 1.5) {
      this.chase.shake = Math.min(1, this.chase.shake + bike.fx.wall * 0.08);
      const sc = this._c.set(0xffc36a);
      for (let k = 0; k < Math.min(30, bike.fx.wall * 3); k++) {
        this.sparks.emit(bike.x, bike.y + 0.5, bike.z, (Math.random() - 0.5) * 9, Math.random() * 5, (Math.random() - 0.5) * 9, 0.3 + Math.random() * 0.4, 0.12, sc, { grow: 0, gravity: 1.5, alpha: 1 });
      }
    }
    if (bike.fx.land > 4) {
      this.chase.shake = Math.min(1, this.chase.shake + bike.fx.land * 0.05);
      for (let k = 0; k < Math.min(40, bike.fx.land * 3); k++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4;
        this.particles.emit(bike.x, bike.y + 0.1, bike.z, Math.cos(a) * s, 0.6 + Math.random(), Math.sin(a) * s, 0.7 + Math.random() * 0.5, 0.6, c, { grow: 3, gravity: 0.2, alpha: 0.6 });
      }
    }
  }

  render(dt) {
    this.time += dt;
    const g = this.track ? (WORLDS[this.track.world].gravity) : 9.8;
    this.particles.update(dt, g * 0.7);
    this.sparks.update(dt, g);
    const h = this.renderer.domElement.height;
    this.particles.setScale(h, this.camera.fov); this.sparks.setScale(h, this.camera.fov);
    if (this.sky) this.sky.update(this.camera);
    if (this.weather) this.weather.update(this.time, this.camera, h);
    if (this.sunDir) {           // keep the sun's light coming from the same direction round the camera
      this.sun.position.copy(this.camera.position).addScaledVector(this.sunDir, 200);
      this.sun.target.position.copy(this.camera.position);
    }
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
