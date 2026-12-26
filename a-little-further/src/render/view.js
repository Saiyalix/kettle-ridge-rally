// Everything you see. Owner: graphics. Contract: src/README.md (View). Notes for whoever plugs it in:
//   view.render(state) once per frame, also when paused (dt 0). It builds ground, road and scenery in small pieces (about 3 ms a frame).
//   After setRoute it goes on showing the last picture until the first 200 m are built (22 ms a frame), then cuts to the new road.
//   Treats sparkle by themselves when thing.gone turns true. effect(name, data) is for: land bump knock crash splash up sparkle dust.
//   effect('brush', { what: 'fence' | 'hedge' | 'wall', x, y, z, v, vx, vz }): splinters, leaves or stone dust. v 0..1; vx, vz (m/s) are optional.
//   Broken fences (route.brokenCount / brokenPieces) tip over and throw planks by themselves; nothing to call.
//   camera.near: true / false or anything from 1 (close) to 0 (far). camera.focus: leg.stop for 'stop', the thing for 'meet' and 'photo'.
//   camera.panel: false = no panel on the right half, so the stop is framed nearer the middle.
//   camera.mode 'look' with camera.orbit { yaw, pitch, dist, y, side }: the player turns round the bike. view.showRider(false): the bike alone.
//   view.ready is true once everything near the rider is there; view.camera is the three camera; view.frame() -> where the bike is on screen.
import * as THREE from 'three';
import { REGIONS, REGION_IDS, WEATHER_IDS, airAt, makeAir } from './palettes.js';
import { U, SOFT, setSrgb, setLevel, deepOf, precompile, makeMaterials } from './materials.js';
import * as Water from './water.js';
import { Shadows } from './shadows.js';
import { Post } from './post.js';
import { makeDetail, sharp } from './textures.js';
import { reliefPictures } from './decals.js';
import { SURF } from './surf.js';
import { make, lin } from './geo.js';
import { sails as sailShape } from './models.js';
import { Ground, TILE } from './ground.js';
import { Road } from './road.js';
import { Scenery } from './scenery.js';
import { Actors } from './actors.js';
import { Place } from './places.js';
import { makeForkSign } from './sign.js';
import { Sky } from './sky.js';
import { Weather } from './weather.js';
import { Effects } from './effects.js';
import { Life } from './life.js';
import { Marks } from './marks.js';
import { Speed } from './speed.js';
import { warmJobs, reliefJobs } from './warm.js';
import { ChaseCam } from './camera.js';
import { makeBike } from './bike-model.js';
import { makeRider } from './rider-model.js';
import { BIKES, bikeOf } from '../core/bikes.js';
import { clamp, lerp, damp, smoothstep, TAU } from '../core/math.js';

const SRGB = THREE.SRGBColorSpace, _v = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _v2 = new THREE.Vector2();
// How sharp the relief stays seen at a flat angle: [land and things, bike]
const SHARP = { high: [8, 4], mid: [3, 2], low: [2, 1] };
const SW = 720, SH = 450, PIXELS = { high: 2.4e6, mid: 2.2e6, low: 1.1e6 }, NEAR = { high: 150, mid: 125, low: 100 }, VIEW = { high: 1, mid: 0.82, low: 0.62 };
const DUST = { gravel: [0.80, 0.74, 0.62], dirt: [0.72, 0.56, 0.40], sand: [0.92, 0.82, 0.62], snow: [0.95, 0.97, 1.0], grass: [0.66, 0.68, 0.42], scree: [0.72, 0.68, 0.62], mud: [0.42, 0.31, 0.22] };

export class View {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas; const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = SRGB; r.toneMapping = THREE.CustomToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.autoClear = true; r.info.autoReset = false; this.scale = 1; r.setClearColor(0xbfdce8, 1);
    this.lost = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.scenery.version++; U.uDetOn.value = 0; this.shadows.fresh = true; this.sky.made = this.sky.slice = this.sky.show = 0; this.warm.jobs.unshift(...reliefJobs(this)); this.resize(); });
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0xffffff, 60, 700); this.root = new THREE.Group(); this.scene.add(this.root); this.ox = 0; this.oz = 0;
    const M = this.M = Object.assign(makeMaterials(), Water.makeWater());
    this.ground = new Ground(this.root, M); this.road = new Road(this.root, M); this.scenery = new Scenery(this.root, M); this.fx = new Effects(this.root, M); this.actors = new Actors(this.root, M, this.fx);
    this.sky = new Sky(this.scene); this.weather = new Weather(this.scene); this.life = new Life(this.root, this.scene); this.marks = new Marks(this.root); this.wind = new Speed(this.scene); this.chase = new ChaseCam(); this.camera = this.chase.cam; this.camera.layers.enable(SOFT); this.scene.add(this.camera);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.shadows = new Shadows(this.scene, this.sun, r); this.post = new Post(r); this.detail = makeDetail(r, SURF); U.uDet.value = this.detail.texture;
    this.air = makeAir(); this.w = {}; for (const id of WEATHER_IDS) this.w[id] = 0; this.hillsW = {}; for (const id of REGION_IDS) this.hillsW[id] = 0; this.mix = { a: 'meadow', b: 'meadow', t: 0 }; this.weights = new Float32Array(REGION_IDS.length); this.firstAir = true;
    this.bikeGroup = new THREE.Group(); this.root.add(this.bikeGroup); this.garage = new Map(); this.gear = []; this.riderLook = null; this.depth = 1; this.setBike('transalp'); this.beam = this.makeBeam(); this.bikeGroup.add(this.beam);
    this.places = new Map(); this.signs = new Map(); this.sails = new THREE.InstancedMesh(make(sailShape), M.sails, 8); this.sails.frustumCulled = false; this.sails.count = 0; this.sails.visible = false; this.root.add(this.sails); this.makeLightBeam(); this.makeBalloon();
    this.t = 0; this.plan = { x: 1e9, z: 1e9 }; this.legsDirty = true; this.ready = false; this.route = null; this.wetness = 0; this.stat = { calls: 0, triangles: 0 }; this.emit = { dust: 0, clod: 0, smoke: 0, splash: 0 }; this.wasInWater = false; this.look = [1, 1, 1];
    this.quality = null; this.setQuality(quality); this.drawn = 0; this.warm = warmJobs(this);
  }
  reliefDone() { U.uDetOn.value = 1; }
  // ---- the bikes. Each one is built once and stays, with its own rider on it (the bars, seat and pegs are in other places).
  // setBike(id): change bikes, always at once: a bike that isn't ready yet is finished on the spot. While the game loads only the bike you ride is built, the other one follows behind the title,
  // a few milliseconds per picture, and also after a change of level (garage_).
  // bikeReady(id): would setBike(id) cost nothing?
  setBike(id) {
    id = bikeOf(id).id; const k = this.model_(id), now = !this.bike || !this.drawn && this.warm?.jobs.length; this.wantBike = id;
    if (!now) while (!this.bikeReady(id) && !this.build_(id, this.lv, Infinity)); this.mount_(k.id);
  }
  bikeReady(id) { const k = this.garage.get(bikeOf(id).id); return !!k && k.ok === this.lv && !!this.lv; }
  model_(id) {
    let k = this.garage.get(id); if (k) return k; this.garage.set(id, k = { id, ok: null, step: 0 });
    try { k.bike = makeBike({ kind: id }); } catch (e) { console.warn('bike model missing', e); const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 2.1), new THREE.MeshLambertMaterial({ color: '#d9c39c' })); m.position.y = 0.6; const group = new THREE.Group(); group.add(m); k.bike = { group, update() {}, setGear() {}, setLights() {} }; }
    this.riderOf_(k); return k;
  }
  // One piece of building, about ms long (Infinity: somebody is waiting for it). True when the bike is all there for level q.
  build_(id, q, ms = Infinity) {
    const k = this.model_(id), R = this.renderer, other = k.bike !== this.bike; if (k.ok === q) return true; if (k.now !== q) { k.now = q; k.step = 0; }
    if (k.step === 0) { if (k.bike.prepare && !k.bike.prepare(q, ms)) return false; k.step = 1; return false; }
    const S = k.step++; if (S === 1) k.bike.setQuality?.(q); else if (S === 2) this.riderOf_(k).setQuality?.(q); else if (S === 3) { if (other) { k.bike.group.visible = k.rider.group.visible = false; this.bikeGroup.add(k.bike.group, k.rider.group); } if (k.gear !== this.gear) k.bike.setGear(k.gear = this.gear); }
    else if (S === 4) k.bike.group.traverse(o => { const t = o.material?.userData?.u?.uInk?.value; if (t) R.initTexture(t); });      // the paint goes to the graphics card
    else if (S === 5 && this.drawn && other && ms < 1000) {              // its shaders, in the background
      const was = R.getRenderTarget(), go = () => { k.done = true; }; k.done = false; k.since = performance.now(); if (q === 'high') R.setRenderTarget(this.warmTarget || (this.warmTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })));
      try { Promise.all([R.compileAsync(k.bike.group, this.camera, this.scene), R.compileAsync(k.rider.group, this.camera, this.scene)]).then(go, go); } catch (e) { go(); } finally { R.setRenderTarget(was); }
    } else if (S >= 6 && ms < 1000 && k.done === false && performance.now() - k.since < 4000) k.step = 6; else if (S >= 5) { k.ok = q; return true; } return false;
  }
  riderOf_(k) { if (!k.rider) try { k.rider = makeRider({ jacket: '#8a3b2e', kind: k.id, places: k.bike.places }); if (this.riderLook) k.rider.setLook?.(this.riderLook); } catch (e) { console.warn('rider model missing', e); k.rider = { group: new THREE.Group(), update() {}, setLook() {} }; } return k.rider; }
  mount_(id) {
    const k = this.garage.get(id), G = this.bikeGroup; if (this.bike === k.bike) return; if (this.bike) this.bike.group.visible = this.rider.group.visible = false; this.bike = k.bike; this.rider = this.riderOf_(k); this.bike.group.visible = true; this.rider.group.visible = this.riderOn !== false; if (this.bike.group.parent !== G) G.add(this.bike.group, this.rider.group); this.bikeId = id;
    if (k.gear !== this.gear) this.bike.setGear(k.gear = this.gear); if (k.look !== this.riderLook) this.rider.setLook?.(k.look = this.riderLook || {}); this.shot = null; this.shotMode = null;
  }
  // The next piece of the bike that isn't ready, when the player stands still anyway.
  garage_(calm) {
    if (!this.lv || this.lost) return;
    if (calm && this.warm.step === 3 && !this.warm.rest.length && !this.loading) for (const b of BIKES) if (!this.bikeReady(b.id)) { this.build_(b.id, this.lv, 4); return; }
  }
  showRider(on) { this.riderOn = on !== false; this.rider.group.visible = this.riderOn; }
  setGear(ids) { this.gear = [...(ids || [])]; this.garage.get(this.bikeId).gear = this.gear; this.bike.setGear(this.gear); }
  setRider(look) { this.riderLook = look || {}; this.garage.get(this.bikeId).look = this.riderLook; this.rider.setLook?.(this.riderLook); }
  makeBeam() {                                                            // the headlight in the night air
    const g = make(g => { const n = 12; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, P = (u, z, r) => [Math.cos(u) * r, 0.98 + Math.sin(u) * r * 0.62 - z * 0.045, 0.75 + z]; g.col([1, 0.86, 0.58]); g.quad(P(a, 0, 0.08), P(b, 0, 0.08), P(b, 11, 2.7), P(a, 11, 2.7)); } }), c = g.attributes.color, p = g.attributes.position; for (let i = 0; i < c.count; i++) c.setW(i, p.getZ(i) > 3 ? 0 : 1);
    const m = new THREE.Mesh(g, beamMat(0.1)); m.renderOrder = 11; m.visible = false; return m;
  }
  makeLightBeam() {                                                       // the lighthouse
    const g = make(g => { for (const s of [1, -1]) { const n = 8; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, P = (u, z, r) => [Math.cos(u) * r, Math.sin(u) * r, z * s]; g.col([1, 0.9, 0.62]); g.quad(P(a, 0.6, 0.6), P(b, 0.6, 0.6), P(b, 95, 7), P(a, 95, 7)); } } }), c = g.attributes.color, p = g.attributes.position; for (let i = 0; i < c.count; i++) c.setW(i, Math.abs(p.getZ(i)) > 3 ? 0 : 1);
    this.lh = new THREE.Mesh(g, beamMat(0.3)); this.lh.renderOrder = 10; this.lh.visible = false; this.root.add(this.lh);
  }
  makeBalloon() {
    const cols = ['#e2583e', '#fbf0d2', '#f0c544', '#fbf0d2', '#4f9db5', '#fbf0d2'], g = make(g => { const n = 12, R = 7, prof = [[0.12, -1.15], [0.42, -0.85], [0.8, -0.35], [1, 0.12], [0.9, 0.55], [0.55, 0.87], [0, 1]]; g.shade(-8, 7, 0.78, 1.1); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; g.col(cols[i % 6]); for (let k = 0; k < prof.length - 1; k++) { const P = (u, q) => [Math.cos(u) * q[0] * R, q[1] * R, Math.sin(u) * q[0] * R]; const A = P(a, prof[k]), B = P(b, prof[k]), C = P(b, prof[k + 1]), D = P(a, prof[k + 1]); g.tri(...A, ...D, ...C); g.tri(...A, ...C, ...B); } } g.shade(); g.col('#8a6646').box(0, -11.6, 0, 1.8, 1.3, 1.8, 1.1); g.col('#5a4a40'); for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) g.bar(x, -10.4, z, x * 0.9, -8, z * 0.9, 0.05, 3); });
    this.balloon = new THREE.Mesh(g, this.M.solid); this.balloon.visible = false; this.balloon.frustumCulled = true; this.root.add(this.balloon);
  }
  // ---- settings ------------------------------------------------------------------------------------
  // Asking is quick; while riding the new shaders are prepared in the background first and the picture changes when they are there.
  setQuality(q) {
    if (q !== 'low' && q !== 'mid') q = 'high'; if (q === this.quality) return; this.quality = q; if (!this.lv || !this.drawn || this.hold || this.lost) { this.setLevel_(q); return; }
    const n = this.asked = (this.asked || 0) + 1, go = () => { if (n === this.asked && this.lv !== this.quality) this.setLevel_(this.quality); }; precompile(this, q).then(go, go);
  }
  setLevel_(q) {
    this.lv = q; this.setDepth(this.depth); this.shot = null; this.shotMode = null; const low = q === 'low'; setLevel(q); this.shadows.setQuality(q); this.scene.traverse(o => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; });
    if (this.scenery.setQuality) this.scenery.setQuality(q); else this.scenery.setLow(low); this.actors.low = low; this.actors.setQuality?.(q); this.fx.low = low; this.fx.setQuality?.(q); this.sky.setQuality?.(q); if (this.weather.setQuality) this.weather.setQuality(q); else this.weather.setLow(low); if (this.drawn || !this.warm?.jobs.length && this.warm) while (!this.build_(this.bikeId, q));
    if (q !== 'high') this.post.drop('main'); this.plan.x = 1e9; this.resize();
  }
  // Fewer pixels, same picture on the page: 0.6 .. 1. Cheap, also while riding.
  setScale(k) { k = clamp(k || 1, 0.5, 1); if (Math.abs(k - this.scale) < 0.01) return; this.scale = k; this.resize(); }
  // How deep stones, cracks and grooves are worked out (high and mid): 1 all, 0.5 half as far away and fewer steps, 0 only relief in the light. Free to change at any moment: no new shaders, nothing is built.
  setDepth(k) { this.depth = clamp(+k || 0, 0, 1); U.uPom.value.copy(deepOf(this.lv, this.depth)); }
  setWater(k) { Water.setWater?.(clamp(+k || 0, 0, 1)); }
  resize(w, h) {
    const c = this.canvas; w = w || c.clientWidth || innerWidth; h = h || c.clientHeight || innerHeight; if (!w || !h) return; const d = devicePixelRatio || 1, pr = Math.min(this.lv === 'low' ? Math.min(d, 1) : Math.min(d, 2), Math.sqrt(PIXELS[this.lv] / (w * h))) * this.scale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.aspect = w / h; this.w0 = w; this.h0 = h; this.pr = pr; U.uRes.value.set(this.canvas.width, this.canvas.height);
  }
  precompile_() { return precompile(this, this.lv); }
  // The world onto the screen, or into the corner that the viewport of the renderer shows (name 'small').
  draw_(w = this.canvas.width, h = this.canvas.height, name = 'main') { if (this.lv === 'high') this.post.render(this.scene, this.camera, w, h, name); else { U.uDepth.value = null; this.renderer.render(this.scene, this.camera); } }
  // ---- the world -----------------------------------------------------------------------------------
  setRoute(route) {
    this.route = route; this.ground.setRoute(route); this.road.setRoute(route); this.scenery.setRoute(route); this.actors.setRoute(route); for (const l of [...this.places.keys()]) this.dropPlace(l); for (const l of [...this.signs.keys()]) this.dropSign(l);
    this.chase.reset(); this.life.reset(); this.marks.clear(); this.firstAir = true; this.plan.x = 1e9; this.ready = false; this.hold = performance.now(); this.brokenSeen = route.brokenCount || 0; for (const id of REGION_IDS) this.hillsW[id] = 0;
  }
  addLeg(leg) { this.road.add(leg); this.legsDirty = true; }
  removeLeg(leg) { this.road.remove(leg); this.actors.removeLeg(leg); this.dropPlace(leg); this.dropSign(leg); if (leg.prev) this.dropSign(leg.prev); this.legsDirty = true; }
  dropPlace(leg) { const p = this.places.get(leg); if (p) { this.root.remove(p.group); p.dispose(); this.places.delete(leg); } }
  dropSign(leg) { const s = this.signs.get(leg); if (s) { this.root.remove(s.group); s.dispose(); this.signs.delete(leg); } }
  // Stops and signposts come and go with distance.
  places_(b) {
    for (const leg of this.route.legs) {
      const s = leg.stop, near = s && Math.hypot(s.x - b.x, s.z - b.z);
      if (s && !this.places.has(leg) && near < 420) { const p = new Place(s, leg.spec.region, this.M); this.places.set(leg, p); this.root.add(p.group); return true; }
      if (s && this.places.has(leg) && near > 560) this.dropPlace(leg);
      const g = leg.sign; if (g && !this.signs.has(leg) && Math.hypot(g.x - b.x, g.z - b.z) < 330) { const q = makeForkSign(g, this.M); q.group.scale.multiplyScalar(1.3); this.signs.set(leg, q); this.root.add(q.group); return true; }
      if (g && this.signs.has(leg) && Math.hypot(g.x - b.x, g.z - b.z) > 480) this.dropSign(leg);
    }
  }
  broken_(b, dt) {
    const R = this.route, n = R.brokenCount || 0; if (n !== this.brokenSeen) { const L = R.brokenPieces || [], k = Math.min(n - (this.brokenSeen || 0), L.length, 6), v = clamp(Math.abs(b.speed || 0) / 14, 0.2, 1); this.brokenSeen = n; for (let i = Math.max(0, L.length - k); i < L.length; i++) { const p = L[i]; this.scenery.knock(p); if (Math.hypot(p.x - b.x, p.z - b.z) < 60) this.fx.brush('planks', p.x, p.y, p.z, Math.sin(b.heading) * (b.speed || 0), Math.cos(b.heading) * (b.speed || 0), v, p.y); } }
    this.scenery.fall_(dt);
  }
  // Building work, cut in pieces. budget in milliseconds.
  work(b, budget) {
    const far = this.air.far * VIEW[this.lv] + 20, near = NEAR[this.lv], G = this.ground, S = this.scenery, t0 = performance.now(), vx = b.x + Math.sin(b.heading) * 30, vz = b.z + Math.cos(b.heading) * 30;
    if (this.route.changedChunks) for (const c of this.route.changedChunks()) { G.dirty(c.cx, c.cz); S.dirty(c.cx, c.cz); this.legsDirty = true; }
    if (this.legsDirty || Math.hypot(vx - this.plan.x, vz - this.plan.z) > 18 || Math.abs(far - (this.planFar || 0)) > 40) { this.plan.x = vx; this.plan.z = vz; this.planFar = far; this.legsDirty = false; G.plan(vx, vz, far, near); S.plan(vx, vz, Math.min(far, 620)); G.updateWaters(); } else if (G.moreWater) G.updateWaters();
    let idle = 0, turn = 0; while (performance.now() - t0 < budget && idle < 3) {
      const gNear = G.missingNear(260), k = gNear ? 0 : turn++ % 3; let did = false;
      if (k === 0) did = G.step(); if (!did && (k <= 1)) did = this.road.step(b.x, b.z, far); if (!did) did = S.step(); if (!did && k === 2) did = G.step() || this.road.step(b.x, b.z, far);
      if (did) idle = 0; else idle++;
    }
    this.ready = !G.missingNear(200) && (!S.queue.length || S.queue[S.queue.length - 1].d > 160); this.busy = idle < 3;
  }
  // ---- one frame -----------------------------------------------------------------------------------
  render(o) {
    if (this.lost || !o || !o.bike) return; const dt = clamp(o.dt || 0, 0, 0.1), b = o.bike, route = o.route || this.route; if (route !== this.route) { this.setRoute(route); for (const l of route.legs) this.addLeg(l); }
    this.t += dt; U.uTime.value = this.t % 4096; const now = performance.now();
    if (Math.abs(b.x - this.ox) > 900 || Math.abs(b.z - this.oz) > 900) { this.ox = Math.round(b.x / 1024) * 1024; this.oz = Math.round(b.z / 1024) * 1024; this.root.position.set(-this.ox, 0, -this.oz); this.root.updateMatrixWorld(true); }
    if (this.w0 && this.canvas.clientWidth && (this.canvas.clientWidth !== this.w0 || this.canvas.clientHeight !== this.h0)) this.resize();
    // A new route: keep the last picture on the screen for a moment (a third of a second here, 1.2 s at most) and build in slices, so nothing freezes.
    { const W = this.warm; if (!W.step && !W.jobs.length) W.compile(); if (W.step === 1 && W.ok && this.ready) W.open(); } const behind = this.loading && this.warm.step < 3; if (behind && !this.hold) this.hold = now; if (this.hold && !behind && (this.ready || now - this.hold > 1200)) this.hold = 0; this.sky_(o, b, route, dt); { const t0 = performance.now(), W = this.warm.jobs; do { if (W.length) W.shift()(); else if (!this.places_(b)) { this.work(b, behind ? Math.max(8, 40 - (performance.now() - t0)) : this.hold ? 22 : this.ready ? 3 : 9); break; } } while (behind && performance.now() - t0 < 30); } if (this.hold && this.ready && !behind) this.hold = 0; this.broken_(b, dt);
    const cam = this.chase; cam.light = this.air.lightDir; const oc = o.camera || {}; this.calm = oc.beauty || oc.mode === 'photo'; oc.low = this.h0 <= 480; cam.update(dt, b, route, oc, this.aspect); this.checkCam(route); cam.apply(this.ox, this.oz); U.uEye.value.copy(this.camera.position); U.uBike.value.set(b.x - this.ox, b.y + 0.85, b.z - this.oz).sub(this.camera.position);
    this.garage_(dt === 0 || oc.mode === 'title' || oc.mode === 'pack' || oc.mode === 'look'); if (this.bikeReady(this.bikeId)) this.bike_(b, dt, o); this.light(b, o); this.sky.update(this.air, this.hillsW, dt, this.camera.position, this.pr);
    _m.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); _f.setFromProjectionMatrix(_m); const P = cam.world, yaw = Math.atan2(cam.out.l.x - P.x, cam.out.l.z - P.z);
    this.scenery.gather(this.camera, P.x, P.z, yaw, _f, this.ox, this.oz, Math.min(this.air.far * VIEW[this.lv], 640), !!o.force);
    this.dust(b, dt, o); this.speed_(b, dt, o); this.actors.update(dt, { bike: b, camX: P.x, camZ: P.z, frustum: _f, originX: this.ox, originZ: this.oz, night: this.air.night, blob: this.lv === 'low' && !(b.down > 0) });
    this.extras(b, dt, P); this.life.update(dt, b, route, this.air, this.look, this.mix.t > 0.5 ? this.mix.b : this.mix.a, this.w); this.fx.light = this.look; this.fx.update(dt, this.ox, this.oz);
    const wt = this.weathers; this.weather.update(dt, this.camera, P.x, P.y, P.z, { rain: this.w.rain, snow: this.w.snow, leaf: clamp((this.hillsW.autumn || 0) * (0.35 + this.w.wind) + this.w.wind * 0.3 * (1 - (this.hillsW.canyon || 0) - (this.hillsW.snow || 0)), 0, 1), ground: b.y, fly: smoothstep(0.6, 1, this.air.night) * (1 - this.w.rain) * (1 - this.w.snow) * clamp((this.hillsW.meadow || 0) + (this.hillsW.pines || 0) * 0.8 + (this.hillsW.autumn || 0) * 0.6 + (this.hillsW.coast || 0) * 0.45 + (this.hillsW.canyon || 0) * 0.2, 0, 1) }, this.look); void wt;
    this.frameNo = (this.frameNo || 0) + 1; if (!this.hold) { this.renderer.info.reset(); { const A = SHARP[this.lv], T = WebGL2RenderingContext.TEXTURE_2D_ARRAY; sharp(this.renderer, this.detail.texture, T, A[0]); sharp(this.renderer, reliefPictures(), T, A[1]); } this.sky.prepare?.(this.renderer); if (this.warm.step === 3 || !this.loading) Water.before?.(this.renderer, this.scene, this.camera, b, dt); const W = this.warm, bit = !this.loading && W.rest.length ? W.rest.shift() : null; bit?.(); this.draw_(); this.drawn++; if (bit || W.first) W.hide(); } const i = this.renderer.info.render; if (!this.hold) { this.stat.calls = i.calls; this.stat.triangles = i.triangles; } if (!this.hold) this.grab_(o, now); this.cpu = performance.now() - now;
  }
  checkCam(route) { const O = this.chase.out, f = this.chase.floor(route, O.p.x, O.p.z) + 0.45; if (O.p.y < f) O.p.y = f; }
  sky_(o, b, route, dt) {
    // weather and region ease in, except on the first frame of a trip
    const k = this.firstAir ? 1 : 1 - Math.exp(-dt / 2.6), want = WEATHER_IDS.includes(o.weather) ? o.weather : 'clear'; for (const id of WEATHER_IDS) this.w[id] += ((id === want ? 1 : 0) - this.w[id]) * k;
    route.regionMix(b.x, b.z, this.mix); if (route.regionWeights) route.regionWeights(b.x, b.z, this.weights); REGION_IDS.forEach((id, i) => { const w = this.weights[i]; this.hillsW[id] += (w - this.hillsW[id]) * (this.firstAir ? 1 : 1 - Math.exp(-dt / 1.8)); }); this.firstAir = false;
    this.hour = (((o.time ?? 12) % 24) + 24) % 24; const A = airAt(this.hour, this.w, this.mix, this.air); this.wetness = damp(this.wetness, this.w.rain > 0.4 ? 1 : 0, 0.25, dt); if (dt === 0 || k === 1) this.wetness = this.w.rain;
    const far = A.far * VIEW[this.lv]; setSrgb(U.uHazeA, A.hor); setSrgb(U.uHazeB, A.glow); setSrgb(U.uSkyMid, A.mid); setSrgb(U.uSkyTop, A.top); const L = A.isMoon ? A.moonDir : A.sunDir; U.uGlow.value.set(L.x, L.z).normalize(); U.uFar.value = far; U.uDens.value = Math.max(A.dens, 0.95 / far); U.uNight.value = smoothstep(0.35, 0.95, Math.max(A.night, A.veil * 0.0)); U.uWind.value = 0.35 + A.wind; U.uWet.value = this.wetness; U.uSunDir.value.copy(A.lightDir);
    setSrgb(U.uSunCol, A.sun, A.si / Math.PI); setSrgb(U.uSkyCol, A.amb, A.ai / Math.PI); setSrgb(U.uGroundCol, A.gnd, A.ai / Math.PI); U.uNearFar.value.set(this.camera.near, this.camera.far);
    this.scene.fog.color.setRGB(A.hor[0], A.hor[1], A.hor[2], SRGB); this.scene.fog.far = far; this.scene.fog.near = far * 0.1; this.renderer.setClearColor(this.scene.fog.color);
    // brightness of unlit things (water, puffs, rain)
    const n = 1 - A.night * 0.62; for (let j = 0; j < 3; j++) this.look[j] = clamp((A.sun[j] * 0.45 + A.amb[j] * 0.35 + 0.28) * n * (1 - A.grey * 0.12), 0, 1);
    for (const m of [this.M.water, this.M.puddle]) { const u = m.uniforms; let r = 0, g = 0, bl = 0, r2 = 0, g2 = 0, b2 = 0; for (const id of REGION_IDS) { const w = this.hillsW[id]; if (w < 0.01) continue; const c = hex(REGIONS[id].water), s = hex(REGIONS[id].shallow); r += c[0] * w; g += c[1] * w; bl += c[2] * w; r2 += s[0] * w; g2 += s[1] * w; b2 += s[2] * w; } u.uDeep.value.set(r, g, bl); u.uShallow.value.set(r2, g2, b2); }
  }
  light(b, o) {
    const A = this.air, S = this.sun; S.color.setRGB(A.sun[0], A.sun[1], A.sun[2], SRGB); S.intensity = A.si; this.hemi.color.setRGB(A.amb[0], A.amb[1], A.amb[2], SRGB); this.hemi.groundColor.setRGB(A.gnd[0], A.gnd[1], A.gnd[2], SRGB); this.hemi.intensity = A.ai * (1 + 0.5 * A.night * Math.max(this.w.rain, this.w.fog, this.w.snow * 0.4));
    this.shadows.update(this.camera, A.lightDir, b.y, lerp(1, 0.8, A.night) * (1 - A.veil * 0.6));
    // headlight
    const n = Math.max(U.uNight.value, this.w.fog * 0.45, this.w.rain * 0.35, this.w.snow * 0.35), on = b.engine === false ? 0 : n, s = Math.sin(b.heading), k = Math.cos(b.heading), up = Math.sin(((b.pitch || 0) - (b.nod || 0)) * 0.8) - 0.045;
    U.uHeadP.value.set(b.x - this.ox + s * 0.95, b.y - (b.chatter || 0) + 1.0, b.z - this.oz + k * 0.95, 4.2 * (1 - 0.5 * (this.hillsW.snow || 0)) * U.uNight.value * (b.engine === false ? 0 : 1)); U.uHeadD.value.set(s, up, k).normalize();
    this.beam.visible = on > 0.05; this.beam.material.uniforms.uO.value = U.uNight.value * (0.10 + 0.22 * Math.max(this.w.fog, this.w.rain * 0.6, this.w.snow * 0.6)) + 0.10 * this.w.fog; this.bike.setLights({ head: 0.25 + 0.75 * on, brake: b.brake || 0 });
    this.lamps_(b); this.grade_(b);
    U.uFoot.value.set(b.x - this.ox, b.z - this.oz, s, k); const gy = this.route.height(b.x, b.z); U.uFootY.value.set(gy, b.down > 0 ? 0.4 : Math.exp(-Math.max(0, b.y - gy) * 2.2));
    void o;
  }
  // The mood of the hour and the region: contrast, richness, cool shadows and warm lights. Small steps, so the paint of the bike stays itself. And the low mist.
  grade_(b) {
    const A = this.air, G = U.uGrade.value, w = this.hillsW, gold = smoothstep(1.0, 0.45, A.lightDir.y / 0.75) * (1 - A.night) * (1 - A.grey), dull = A.grey * (1 - A.night), hot = w.canyon || 0, cold = w.snow || 0, aut = w.autumn || 0, pine = w.pines || 0;
    G[0] = 1 + 0.03 * dull; G[1] = 1.07 - 0.03 * dull - 0.03 * A.night + 0.02 * hot; G[2] = 1.06 + 0.04 * aut - 0.04 * cold - 0.05 * dull + 0.04 * A.night;
    G[4] = 0.97 - 0.05 * gold - 0.03 * cold + 0.03 * hot; G[5] = 0.99 - 0.01 * gold + 0.01 * pine; G[6] = 1.04 + 0.05 * gold + 0.03 * cold - 0.03 * hot - 0.02 * aut;
    G[8] = 1.01 + 0.03 * gold + 0.01 * hot; G[9] = 1 - 0.004 * gold; G[10] = 0.985 - 0.05 * gold + 0.015 * cold;
    const h = this.hour, dawn = smoothstep(4.6, 6.2, h) * smoothstep(9.6, 7.2, h), eve = smoothstep(18.8, 20.2, h), night = A.night, wet = this.wetness * 0.5, damp_ = Math.max(dawn, eve * 0.55, night * 0.45, wet, this.w.fog) * (1 - hot * 0.8), gy = b.y; this.mistY = this.mistY === undefined ? gy : damp(this.mistY, gy, 0.15, 1 / 60);
    U.uMist.value.set(this.mistY - 5, 5 + 5 * this.w.fog, 0.0022 * damp_, 0);
    { const D = this.post.dof.value, m = this.calm; D.x = this.firstAir ? 0 : damp(D.x, m ? 1 : 0, 2.5, 1 / 60); }
    this.post.glow = 0.05 + 0.03 * gold + 0.05 * night + 0.03 * this.w.fog; this.post.rayK = (0.16 + 0.55 * gold + 0.2 * dawn) * (1 - night) * (1 - A.veil); setSrgb(this.rayC_ || (this.rayC_ = { value: this.post.rayC }), A.sun);
  }
  // Up to four pools of light: lamps of the nearest stop, lit windows of houses.
  lamps_(b) {
    const N = U.uNight.value, L = this.lampList = this.lampList || []; L.length = 0;
    if (N > 0.02) {
      for (const p of this.places.values()) if (Math.hypot(p.stop.x - b.x, p.stop.z - b.z) < 150) p.o.lights.slice(0, 3).forEach((l, i) => { p.world(l, _v); const fire = p.o.fire && !i; L.push({ x: _v.x, y: _v.y, z: _v.z, r: 17, k: 1.7 * (fire ? 0.88 + 0.12 * Math.sin(this.t * 13) * Math.sin(this.t * 7.7) : 1), c: fire ? FIRE : WARM, d: Math.hypot(_v.x - b.x, _v.z - b.z) * 0.6 }); });
      for (const c of this.scenery.chunks.values()) for (const x of c.extras || []) if (x.kind === 'house') { const d = Math.hypot(x.x - b.x, x.z - b.z); if (d < 130) L.push({ x: x.x + Math.sin(x.rot) * 3.4 * x.scale, y: x.y + 1.5, z: x.z + Math.cos(x.rot) * 3.4 * x.scale, r: 11, k: 0.8, c: WARM, d }); }
      L.sort((p, q) => p.d - q.d);
    }
    for (let i = 0; i < 4; i++) { const l = L[i], P = U.uLampP.value[i], C = U.uLampC.value[i]; if (!l) { P.set(0, 0, 0, 0); continue; } P.set(l.x - this.ox, l.y, l.z - this.oz, l.r); C.set(l.c[0], l.c[1], l.c[2]).multiplyScalar(l.k * N * smoothstep(130, 90, l.d)); }
  }
  bike_(b, dt, o) {
    const G = this.bikeGroup; G.position.set(b.x, b.y, b.z); G.rotation.set(-(b.pitch || 0), b.heading, (b.lean || 0), 'YXZ'); this.bike.update(b, dt); const rough = (b.surface && b.surface !== 'tarmac' && (b.speed || 0) > 9 ? 0.35 : 0); this.poseR = this.poseR || {}; Object.assign(this.poseR, b); this.poseR.rough = b.rough ?? rough; const body = this.bike.body, q = this.rider.group; if (body) { q.position.y = body.position.y; q.rotation.x = body.rotation.x; this.poseR.sink = -body.position.y; }
    { const X = b.x + Math.cos(b.heading) * 0.35, Z = b.z - Math.sin(b.heading) * 0.35, R = this.route; this.poseR.side = Math.abs(b.speed || 0) < 2 && R ? clamp((R.height(X, Z) + (R.relief?.(X, Z) || 0) - b.y) / 0.35, -0.6, 0.6) : 0; }      // how much higher the ground is on the left, where the foot goes down
    this.rider.update(this.poseR, dt); void o;   // the rider moves with the springs
  }
  dust(b, dt, o) {
    this.lastHead = b.heading;
    const sp = Math.abs(b.speed || 0), s = Math.sin(b.heading), c = Math.cos(b.heading), e = this.emit, surf = b.surface, L = this.fx, low = this.lv === 'low'; if (dt <= 0) return; const rx = b.x - s * 0.8, rz = b.z - c * 0.8, crs = b.course ?? b.heading, bx = Math.sin(crs) * (b.speed || 0), bz = Math.cos(crs) * (b.speed || 0);
    const slide = b.slide || 0, turn = Math.abs(b.turn || 0), over = b._over ?? clamp(sp * turn / 15 - 1, 0, 0.4), tar = !DUST[surf] && surf !== 'puddle' && surf !== 'ford', wet = this.wetness > 0.5, gas = b.gas || 0, brk = b.brake || 0;
    // how hard the back wheel digs or slips, 0..1
    const slip = clamp(Math.max(over * 2.6, (Math.abs(slide) - 0.05) * 2.3), 0, 1) * smoothstep(2, 7, sp), pull = gas * (1 - smoothstep(8, 26, sp)) * smoothstep(0.5, 3, sp), go = clamp(slip * (0.55 + 0.45 * gas) + (tar ? 0 : pull * 0.45 + gas * 0.13) + (b._shoot || 0) * 0.35 * gas, 0, 1);
    if (b.grounded !== false && !(b.down > 0)) {
      const D = DUST[surf]; if (this.fx.ride) this.fx.ride(b, dt, this); else if (D && sp > 1) {
        const M = this.mix, R = REGIONS[M.t > 0.5 ? M.b : M.a].road[surf], h = R ? hex(R) : D, f = R && surf !== 'snow' ? 0.55 : 0, C = [lerp(D[0], h[0], f), lerp(D[1], h[1], f), lerp(D[2], h[2], f)], soft = wet && surf !== 'snow' ? 0.35 : surf === 'grass' ? 0.55 : 1, side = clamp(slide * 3, -1, 1), nn = U.uNight.value * 0.6, turf = hex(REGIONS[M.t > 0.5 ? M.b : M.a].ground[2]); C[0] = lerp(C[0], 0.78, nn); C[1] = lerp(C[1], 0.92, nn); C[2] = lerp(C[2], 1.3, nn);      // moonlit
        e.dust += dt * soft * (low ? 0.5 : 1) * (Math.min(1, sp / 24) * 14 + go * 62); while (e.dust > 1) { e.dust -= 1; L.roost(rx, b.y, rz, s, c, bx, bz, C, Math.max(go, 0.12), side, true); }
        e.clod += dt * (low ? 0.5 : 1) * (go * 105 + pull * 25); while (e.clod > 1) { e.clod -= 1; L.roost(rx, b.y, rz, s, c, bx, bz, surf === 'grass' && Math.random() < 0.6 ? turf : C, go, side, false); }
      } else if (wet && tar && sp > 6) { e.dust += dt * (sp * 0.9 + slip * 40); while (e.dust > 1) { e.dust -= 1; L.puff(rx, b.y, rz, bx * 0.4, bz * 0.4, [0.90, 0.94, 0.97], 0.8 + slip * 1.1, 0.9 + slip, 0.3 + slip * 0.25); } }
      else if (tar && (slip > 0.12 || brk > 0.6 && sp > 9)) { const k = Math.max(slip, brk > 0.6 ? 0.18 : 0); e.dust += dt * (low ? 0.5 : 1) * (8 + 34 * k); while (e.dust > 1) { e.dust -= 1; L.puff(rx, b.y, rz, bx * 0.55, bz * 0.55, [0.94, 0.94, 0.95], 0.8 + k * 1.5, 0.6, 0.18 + k * 0.32); } }
      if ((surf === 'puddle' || surf === 'ford') && sp > 2) { e.splash += dt * (6 + sp); while (e.splash > 1) { e.splash -= 1; L.drops(b.x + s * 0.7, b.y, b.z + c * 0.7, s * sp * 0.5, c * sp * 0.5, 2); } }
    }
    this.tyres(b, s, c, sp, bx, bz, slide, slip, tar, wet, brk, pull);
    void o;
  }
  // Marks on the ground: rubber on tarmac only when a tyre slips; on loose ground always a track, a deep one when it digs.
  tyres(b, s, c, sp, bx, bz, slide, slip, tar, wet, brk, pull) {
    const T = this.marks, t = U.uTime.value, surf = b.surface, on = b.grounded !== false && !(b.down > 0) && sp > 0.4 && surf !== 'puddle' && surf !== 'ford' && surf !== 'ice', v = Math.hypot(bx, bz) || 1, dx = bx / v, dz = bz / v, M = this.mix, id = M.t > 0.5 ? M.b : M.a;
    const key = id + surf; if (this.markKey !== key) { this.markKey = key; const R = REGIONS[id].road[surf], k = MARK[surf] || [0.6, 0.6, 0.6], col = R ? lin(R) : surf === 'grass' ? lin(REGIONS[id].road.dirt) : lin('#6b5a48'); this.markC = tar ? [0.022, 0.022, 0.026] : [col[0] * k[0], col[1] * k[1], col[2] * k[2]]; }
    const wide = 0.065 + Math.min(0.16, Math.abs(Math.sin(slide)) * 0.34), hard = brk > 0.6 && sp > 5 ? 0.5 * brk : 0, bk = tar ? (wet ? 0.35 : 1) * Math.max(smoothstep(0.08, 0.55, slip) * 0.8, hard) : clamp(0.34 + slip * 0.6 + pull * 0.3 + hard, 0, 1), fr = tar ? (wet ? 0.35 : 1) * Math.max(smoothstep(0.35, 0.95, slip) * 0.45, hard * 0.8) : clamp(0.26 + slip * 0.25 + hard, 0, 0.8);
    for (const [k, z, a, w] of [[0, 0.75, fr, 0.055], [1, -0.75, bk, wide]]) { const x = b.x + s * z, q = b.z + c * z; T.put(k, x, on ? this.route.height(x, q) + 0.022 : 0, q, dx, dz, w, on ? a : 0, this.markC, tar ? 0 : 1, t); } T.update(t);
  }
  // Fast riding: wind streaks, ground that runs into strokes, grass that whips. All of it off at easy speeds.
  speed_(b, dt, o) {
    const v = Math.max(0, b.speed || 0), ride = !(b.down > 0) && (o.camera?.mode || 'ride') === 'ride', crs = b.course ?? b.heading; this.fast = damp(this.fast || 0, ride ? smoothstep(23, 43, v) : 0, 3, dt); U.uFast.value = this.fast;
    this.gone = ((this.gone || 0) + v * dt) % 4000; U.uGo.value.set(b.x - this.ox, b.z - this.oz, this.gone, ride && b.grounded !== false ? smoothstep(9, 32, v) : 0); U.uDir.value.set(Math.sin(crs), Math.cos(crs));
    this.wind.g.instanceCount = this.lv === 'low' ? 30 : this.wind.n; this.wind.update(dt, v, crs, b.grounded === false ? 0 : b.pitch || 0, ride, this.look);
  }
  extras(b, dt, P) {
    // windmill sails, chimney smoke, lighthouse beam, balloon
    let n = 0, lh = null, ld = 620; this.emit.smoke += dt; const puff = this.emit.smoke > 0.5; if (puff) this.emit.smoke = 0;
    for (const c of this.scenery.chunks.values()) { if (!c.extras || !c.extras.length) continue; for (const x of c.extras) { const d = Math.hypot(x.x - P.x, x.z - P.z);
      if (x.kind === 'windmill' && n < 8 && d < 640) { const s = Math.sin(x.rot), k = Math.cos(x.rot), r = 3.15 * x.scale; _m.makeRotationY(x.rot).multiply(_r.makeRotationZ(this.t * (0.35 + this.air.wind * 0.5) + x.x)).scale(_v.setScalar(x.scale * 0.92)); _m.setPosition(x.x + s * r - this.ox, x.y + 9.5 * x.scale, x.z + k * r - this.oz); this.sails.setMatrixAt(n++, _m); }
      else if (x.kind === 'lighthouse' && d < ld) { ld = d; lh = x; } else if (x.kind === 'house' && puff && d < 190) { const s = Math.sin(x.rot), k = Math.cos(x.rot), q = x.scale; this.fx.smoke(x.x + (2.24 * k - 0.72 * s) * q, x.y + 5.95 * q, x.z + (-2.24 * s - 0.72 * k) * q, this.air.night > 0.5 ? [0.95, 1.05, 1.3] : [0.96, 0.95, 0.93], 0.8); } } }
    this.sails.count = n; this.sails.visible = n > 0; if (n) { this.sails.instanceMatrix.needsUpdate = true; this.sails.position.set(this.ox, 0, this.oz); }
    this.lh.visible = !!lh && this.air.night > 0.25; if (this.lh.visible) { this.lh.position.set(lh.x, lh.y + 20 * lh.scale - 1.1, lh.z); this.lh.rotation.y = this.t * 0.55; this.lh.material.uniforms.uO.value = 0.34 * smoothstep(0.25, 0.8, this.air.night); }
    const B = this.balloon; B.visible = this.air.night < 0.5 && this.air.far > 600 && this.air.grey < 0.4 && this.lv !== 'low'; if (B.visible) { const a = this.t * 0.006 + 0.9; B.position.set(P.x + Math.sin(a) * 330, b.y + 88 + Math.sin(this.t * 0.2) * 3, P.z + Math.cos(a) * 330); B.rotation.y = this.t * 0.05; }
    for (const [leg, p] of this.places) { const d = Math.hypot(p.stop.x - P.x, p.stop.z - P.z); p.update(dt, this.fx, U.uNight.value, d < 170); void leg; } for (const s of this.signs.values()) s.setNight(U.uNight.value);
  }
  effect(name, d = {}) {
    const b = d, v = d.v ?? 0.5, L = this.fx, c = DUST[d.surface] || (d.surface === 'puddle' || d.surface === 'ford' ? [0.8, 0.9, 0.95] : [0.80, 0.77, 0.70]); if (d.x === undefined && name !== 'sparkle') return;
    const lite = [lerp(c[0], 1, 0.42), lerp(c[1], 0.98, 0.42), lerp(c[2], 0.95, 0.42)];       // paler than the road, so you see it against the road
    if (name === 'land') { const n = Math.round(8 + v * 16); for (let i = 0; i < n; i++) { const a = i / n * TAU, q = 2.2 + v * 1.6; L.puff(b.x + Math.sin(a) * 0.5, b.y, b.z + Math.cos(a) * 0.5, Math.sin(a) * q, Math.cos(a) * q, lite, 0.7 + v * 0.8, 0.4, 0.34 + v * 0.16); } }
    else if (name === 'bump') for (let i = 0; i < 5; i++) L.puff(b.x, b.y, b.z, 0, 0, lite, 0.65, 0.4, 0.4); else if (name === 'knock') { for (let i = 0; i < 8; i++) L.puff(b.x, b.y + 0.3, b.z, 0, 0, lite, 0.7, 0.8, 0.42); L.sparkle(b.x, b.y + 1, b.z, [1, 0.95, 0.8], 7); }
    else if (name === 'crash') for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, q = 1 + Math.random() * 3; L.puff(b.x, b.y, b.z, Math.sin(a) * q, Math.cos(a) * q, i % 3 ? lite : c, 1.1 + v * 0.8, 1.1, 0.42); } else if (name === 'splash') L.splash(b.x, b.y, b.z, this.lastHead || 0, v, Math.round((14 + 26 * v) * (this.lv === 'low' ? 0.6 : 1))); else if (name === 'up') for (let i = 0; i < 6; i++) L.puff(b.x, b.y + 0.5, b.z, 0, 0, lite, 0.6, 0.6, 0.4); else if (name === 'dust') L.puff(b.x, b.y, b.z, 0, 0, lite, 1, 0.6); else if (name === 'brush') { const id = this.mix.t > 0.5 ? this.mix.b : this.mix.a, y = this.route.height(b.x, b.z); L.brush(b.what || 'hedge', b.x, b.y ?? y, b.z, b.vx || 0, b.vz || 0, v, Math.min(y, b.y ?? y), lin(REGIONS[id].leaf.bush)); }
    else if (name === 'sparkle') L.sparkle(b.x || 0, (b.y || 0) + 0.8, b.z || 0);
  }
  // Standing still for a photo or at a stop: keep a copy of the picture that was just drawn, so snapshot() has it ready and nothing has to be drawn twice.
  grab_(o, now) {
    const m = o.camera?.mode; if (m !== 'photo' && m !== 'stop' && m !== 'meet') { this.shot = null; this.shotMode = null; return; } if (m !== this.shotMode) { this.shotMode = m; this.shot = null; this.shotT = 0; }
    this.shotT += o.dt || 0; if (this.shotT < (m === 'photo' ? 0.72 : 2.4) || this.shot && (m === 'photo' || now - this.shot.at < 3000)) return;
    const cv = this.canvas, W = SW, H = SH, w = Math.floor(Math.min(cv.width, cv.height * W / H)), h = Math.floor(w * H / W), f = this.frame(), R = this.renderer, x = Math.round(clamp(f.x * cv.width - w / 2, 0, cv.width - w)), y = Math.round(clamp((1 - f.y) * cv.height - h * 0.42, 0, cv.height - h));
    // The card copies it, shrinks it and hands it over when it has time: the game never waits for it.
    let G = this.grabber; if (!G) { const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { vec2 e = vec2(0.25 / 720.0, 0.25 / 450.0); gl_FragColor = vec4((texture2D(t, u + e).rgb + texture2D(t, u - e).rgb + texture2D(t, u + vec2(e.x, -e.y)).rgb + texture2D(t, u + vec2(-e.x, e.y)).rgb) * 0.25, 1.0); }' }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q); G = this.grabber = { sc, m, cam: new THREE.Camera(), rt: new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), px: new Uint8Array(W * H * 4), busy: false }; }
    if (G.busy) return; if (!G.tex || G.tex.image.width !== w || G.tex.image.height !== h) { G.tex?.dispose(); G.tex = new THREE.FramebufferTexture(w, h); G.tex.minFilter = G.tex.magFilter = THREE.LinearFilter; }
    const S = this.shot = { at: now, url: '' }; G.busy = true;
    try { R.copyFramebufferToTexture(G.tex, _v2.set(x, y)); G.m.uniforms.t.value = G.tex; const sh = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setRenderTarget(G.rt); R.render(G.sc, G.cam); R.setRenderTarget(null); R.shadowMap.autoUpdate = sh; } catch (e) { G.busy = false; this.shot = null; return; }
    R.readRenderTargetPixelsAsync(G.rt, 0, 0, W, H, G.px).then(() => {
      G.busy = false; const q = document.createElement('canvas'), c = q.getContext('2d'), I = c ? new ImageData(W, H) : null; q.width = W; q.height = H; for (let k = 0; k < H; k++) I.data.set(G.px.subarray((H - 1 - k) * W * 4, (H - k) * W * 4), k * W * 4); c.putImageData(I, 0, 0); S.q = q;
      q.toBlob?.(b => { if (!b) return; const F = new FileReader(); F.onload = () => { S.url = String(F.result); }; F.readAsDataURL(b); }, 'image/jpeg', 0.82);
    }).catch(() => { G.busy = false; });
  }
  // A picture of what is on screen now, w x h, as a jpeg data url.
  snapshot(w = SW, h = SH, quality = 0.82) {
    if (this.shot && this.shot.q && w === SW && h === SH) return this.shot.url || this.shot.q.toDataURL('image/jpeg', quality);
    if (this.lost) return ''; const c = this.chase, was = c.aspect, R = this.renderer, cv = this.canvas, pr = R.getPixelRatio(), S = R.shadowMap, k = Math.min(1, cv.width / w, cv.height / h), pw = Math.round(w * k), ph = Math.round(h * k), n = this.frameNo;
    // Drawn small in a corner of the same canvas, with the shadows of the last frame: no resizing, a fraction of a normal frame. The next frame covers it.
    try {
      c.aspect = w / h; c.apply(this.ox, this.oz); S.autoUpdate = false; R.setViewport(0, 0, pw / pr, ph / pr); R.setScissor(0, 0, pw / pr, ph / pr); R.setScissorTest(true); this.draw_(pw, ph, 'small');
      const q = this.snapCanvas || (this.snapCanvas = document.createElement('canvas')); q.width = w; q.height = h; q.getContext('2d').drawImage(cv, 0, cv.height - ph, pw, ph, 0, 0, w, h); return q.toDataURL('image/jpeg', quality);
    } catch (e) { console.warn('no snapshot', e); return ''; } finally {
      S.autoUpdate = true; R.setScissorTest(false); R.setViewport(0, 0, cv.width / pr, cv.height / pr); c.aspect = was; c.apply(this.ox, this.oz); queueMicrotask(() => { if (this.frameNo === n && !this.lost) this.draw_(); this.post.drop('small'); });   // nobody draws after us in this frame: put the big picture back
    }
  }
  // progress: 0..1 of everything that has to be there before the first good picture. calls and triangles: all passes of a frame together.
  info() {
    const W = this.warm, a = 1 - W.jobs.length / W.total, p = Math.max(this.progress || 0, !this.route ? 0 : a < 1 ? 0.5 * a : !this.ready ? 0.6 : W.step < 3 ? 0.85 : 1); this.progress = p;
    return { calls: this.stat.calls, triangles: this.stat.triangles, cpu: this.cpu, busy: this.busy || p < 1, tiles: this.ground.tiles.size, progress: p, level: this.lv, pixels: this.canvas.width * this.canvas.height };
  }
  get modes() { return MODES; }
  // Where the bike is on the screen, 0..1 from top left.
  frame() { const G = this.bikeGroup.position; _v.set(G.x - this.ox, G.y + 0.8, G.z - this.oz).project(this.camera); return { x: _v.x * 0.5 + 0.5, y: 0.5 - _v.y * 0.5 }; }
  dispose() { this.ground.clear(); this.road.clear(); this.scenery.clear(); this.actors.clear(); this.renderer.dispose(); }
}
// Light hanging in the air: strongest where you look through the middle of the cone, nothing at its rim, so it has no edge.
const beamMat = o => new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { uO: { value: o } },
  vertexShader: `attribute vec4 color; varying vec4 vC; varying vec3 vN; varying vec3 vP; void main() { vC = color; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; vN = normalMatrix * vec3(normal); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec4 vC; varying vec3 vN; varying vec3 vP; uniform float uO; void main() { float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vC.rgb, uO * vC.a * vC.a * smoothstep(0.05, 0.75, f)); }` });
const WARM = [1, 0.56, 0.22], FIRE = [1, 0.42, 0.12];
const MARK = { gravel: [0.60, 0.58, 0.56], dirt: [0.52, 0.50, 0.48], sand: [0.70, 0.67, 0.62], snow: [0.62, 0.72, 0.84], grass: [0.62, 0.62, 0.50], mud: [0.4, 0.38, 0.36] };
const MODES = ['ride', 'title', 'fork', 'stop', 'photo', 'meet', 'crash', 'pack', 'look'];
const _r = new THREE.Matrix4(), HEX = {};
const hex = h => HEX[h] || (HEX[h] = [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]);
void lin; void TILE;
