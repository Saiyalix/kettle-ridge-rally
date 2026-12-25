// A Little Further: the loop that ties everything together. Owner: gameplay (game flow), see src/README.md for the parts.
// Modes: title (the robot rides behind the menu) | ride | roll (rolling in to park) | scene (a stop or a person) | photo | end
import { clamp, lerp, lerpAngle, smoothstep, wrapAngle } from './core/math.js';
import { Route } from './world/route.js';
import { REGIONS } from './world/regions.js';
import { Bike } from './physics/bike.js';
import { Robot } from './physics/robot.js';
import { Trip, wrapUp } from './game/trip.js';
import { bodyOf } from './game/encounters.js';
import * as store from './game/storage.js';
import * as book from './game/scrapbook.js';
import { PACK, PART } from './game/parts.js';
import { View } from './render/view.js';
import { Sound } from './audio/audio.js';
import { Input } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { Screens } from './ui/screens.js';
import { Picture } from './ui/picture.js';
import { Loading } from './ui/loading.js';
import { Orbit } from './ui/orbit.js';
import { bikeOf } from './core/bikes.js';
import { drawBike } from './ui/art.js';

const STEP = 1 / 120, $ = id => document.getElementById(id);
const POSE = ['x', 'y', 'z', 'heading', 'lean', 'pitch', 'slide', 'steer', 'forkF', 'forkR', 'wheelF', 'wheelR', 'speed', 'course', 'turn', '_shoot', '_over', 'roughF', 'roughR', 'shake', 'stand', 'chatter', 'nod'];
const ANGLES = new Set(['course', 'heading']);

// Where and when the bike rides behind the title. The last one is for people who play in the evening.
const SHOW = [{ region: 'meadow', time: 17.9 }, { region: 'pines', time: 16.6 }, { region: 'coast', time: 18.2 }, { region: 'autumn', time: 17.8 }, { region: 'coast', time: 18.7 }];

class App {
  constructor() {
    this.settings = store.loadSettings({ sound: 0.8, music: 0.6, quality: null, steering: 'buttons', autoGas: false, camera: 'near', assist: true }); this.meta = store.loadMeta();
    this.touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 1200;
    this.mode = 'title'; this.paused = false; this.t = 0; this.acc = 0; this.timeScale = 1; this.autopilot = false;
    this.picture = new Picture({ touch: this.touch, chosen: this.settings.quality, memo: this.settings.picture, scales: typeof View.prototype.setScale === 'function' });
    this.view = new View($('view'), { quality: this.quality() }); this.view.setScale?.(this.picture.scale); this.view.loading = true;
    this.sound = new Sound(); this.applyVolumes();
    this.input = new Input(this.settings); this.input.bindTouch(document.body);
    this.hud = new Hud(document.body); this.screens = new Screens(document.body, this);
    this.bike = new Bike(); this.robot = new Robot(); this.now = {}; this.was = {}; this.pose = {}; this.loc = {}; this.mix = {}; this.ears = {};
    this.trip = null; this.saved = store.loadTrip();
    const unlock = () => this.sound.unlock(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock);
    addEventListener('resize', () => this.view.resize());
    const away = () => { if (!this.trip || this.mode === 'end') return; if (this.mode === 'photo') this.photoDone(); if (this.mode === 'ride') { this.pause(); this.save(); } this.keepPicture(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); }); addEventListener('pagehide', away);
    addEventListener('storage', e => { if (e.key?.endsWith('.meta') && e.newValue) Object.assign(this.meta, store.loadMeta()); });      // the game is open twice: keep what the other one added to the scrapbook
    this.titleWorld(); this.repaint(); this.screens.show('title');
  }
  get canContinue() { return !!this.saved; }
  quality() { return this.picture.level; }
  applyVolumes() { this.sound.setVolumes({ sound: this.settings.sound, music: this.settings.music }); }

  // ---- worlds -----------------------------------------------------------------------------------------------------
  world(route, start = route.start) {
    this.route = route; this.view.setRoute(route); for (const leg of route.legs) this.view.addLeg(leg);
    this.bike.reset(start, route); route.update(this.bike.x, this.bike.z); this.copyPose(this.now); this.copyPose(this.was); this.region = null; this.forkShown = null;
  }
  titleWorld(at = null) {
    this.packing = false; this.lookAt(null); this.ride(this.meta.bike);
    // a demo trip that is never saved: the robot potters along behind the menu
    const hour = new Date().getHours(), demo = this.demo = new Trip({ seed: (Date.now() / 60000) | 0, pack: null, meta: this.meta });
    const v = at || SHOW[hour >= 6 && hour < 20 ? demo.seed % (SHOW.length - 1) : SHOW.length - 1]; demo.time = v.time; this.showEnd = v.time + 0.7;      // the light stays: nobody's title screen turns into the middle of the night
    const first = { ...demo.firstSpec(), region: v.region, road: 'tarmac', weather: 'clear', trouble: [], meets: [], amount: 0 };
    this.world(new Route({ seed: demo.seed, firstSpec: first, makeFork: leg => demo.makeFork(leg).map(s => ({ ...s, trouble: [], meets: [], amount: 0, weather: 'clear' })) }));
    this.robot = new Robot({ seed: demo.seed, side: 'random' }); this.robot.pace = 0.6; this.view.setGear([]); this.view.setRider({ jacket: book.jacketHex(this.meta) });
  }
  toTitle() { this.save(); this.mode = 'title'; this.paused = false; this.trip = null; this.saved = store.loadTrip(); this.hud.show(false); this.hud.prompt(null); this.hud.fork(null); this.titleWorld(); this.screens.show('title'); }

  // ---- trips ------------------------------------------------------------------------------------------------------
  // New trip: which bike, what goes along, off. The pack screen comes with its own packs for this seed; going back keeps them.
  newTrip() {
    this.sound.cue('choose'); if (this.mode !== 'title') { this.mode = 'title'; this.paused = false; this.trip = null; this.titleWorld(); }
    this.seed = this.nextSeed ?? (Math.random() * 0xffffffff) >>> 0; this.chooseBike();
  }
  chooseBike() { this.packing = true; this.view.setGear([]); this.screens.show('bike', { id: this.bikeId }); }
  toPack() { this.sound.cue('choose'); this.lookAt(null); this.screens.show('pack', { packs: Trip.offerPacks(this.seed, this.meta) }); }
  // The other bike, for the riding, the picture, the sound and the little drawings.
  ride(id) { id = this.bikeId = bikeOf(id).id; this.bike.setKind?.(id); this.view.setBike?.(id); this.sound.setBike?.(id); drawBike(id); }
  // Walk round the bike: 'choose' (the panel is on the left), 'look' (it has the screen to itself) or null: back to normal.
  lookAt(how) {
    if (!how) { if (this.orbit) { this.view.showRider?.(true); if (this.paused) this.settle = 1.8; } this.orbit = null; return null; } if (this.orbit?.how === how) { this.frameBike(); return this.orbit; }
    this.orbit = new Orbit({ yaw: (this.view.chase?.sunSide || 1) * 1.95, dist: 4 }); this.orbit.how = how; this.alone = how === 'choose'; this.frameBike(); const o = this.orbit; o.want.dist = o.now.dist = this.far0; return o;
  }
  // Where the bike stands in the picture: in the part no panel covers.
  frameBike() {
    const o = this.orbit, a = innerWidth / innerHeight, wide = a > 1.2, c = o.how === 'choose', was = this.far0; o.side = c && wide ? -0.42 : 0; this.far0 = Math.max(c && wide ? 4.5 : 3.7, 3.4 / (a * (c && wide ? 0.5 : 0.95)));
    o.y = wide || !c ? 0.66 : 0.62 - this.far0 * 0.15; o.near = this.far0 * (c ? 0.6 : 0.42); o.far = this.far0 * 1.35; if (was && was !== this.far0) o.want.dist *= this.far0 / was;
  }
  startTrip(pack) {
    if (this.saved) { wrapUp(this.saved, this.meta); store.saveMeta(this.meta); }                   // the kilometres of a trip you left behind still count
    store.clearTrip(); this.saved = null; this.meta.bike = this.bikeId; store.saveMeta(this.meta); this.trip = new Trip({ seed: this.seed >>> 0, pack, meta: this.meta, bike: this.bikeId }); this.trip.bike ??= this.bikeId; this.begin();
    this.hud.banner(this.touch ? 'Off you go' : 'Off you go', 'No hurry. See how far you get.');
  }
  continueTrip() {
    const t = this.saved; if (!t) return this.newTrip();
    try { this.trip = Trip.load(t, this.meta); } catch (e) { console.warn('saved trip could not be read', e); store.clearTrip(); this.saved = null; return this.newTrip(); }
    const inside = this.trip.atStop && this.trip.at === null; this.begin(); this.hud.banner('Back on the road', `Day ${this.trip.day}, ${(this.trip.dist / 1000).toFixed(1)} km so far`);
    if (inside) {                                                       // the page closed while you were at a stop: the stop is still open
      const leg = this.route.legs[0], q = leg.stop.park; this.bike.reset({ x: q.x, z: q.z, heading: q.heading }, this.route); this.route.update(q.x, q.z).forEach(e => this.routeEvent(e)); this.route.locate(q.x, q.z, this.loc); this.copyPose(this.now); this.copyPose(this.was); this.arrive({ type: 'stop', leg });
    }
  }
  begin() {
    const trip = this.trip; this.packing = false; this.lookAt(null); this.ride(trip.bike); this.hud.fork(null); this.hud.prompt(null);
    this.world(new Route({ seed: trip.seed, firstSpec: trip.firstSpec(), makeFork: leg => trip.makeFork(leg) }));
    const leg = this.route.legs[0]; if (trip.isUsed) for (const t of leg.things) if (trip.isUsed(t)) { if (t.kind === 'meet') { if (t.data) t.data.met = true; } else t.gone = true; }
    if (trip.at > 0) { const q = leg.at(clamp(trip.at, 6, leg.length - 60), 0, {}); this.bike.reset({ x: q.x, z: q.z, heading: q.heading }, this.route); for (const e of this.route.update(q.x, q.z)) this.routeEvent(e); this.route.locate(q.x, q.z, this.loc); this.copyPose(this.now); this.copyPose(this.was); }
    this.view.setGear(trip.gear); this.view.setRider({ jacket: book.jacketHex(this.meta) }); this.robot = new Robot({ seed: trip.seed, side: 'random' });
    this.mode = 'ride'; this.place = null; this.entered = true; this.far = 0; this.hud.wayBack?.(null); this.paused = false; this.scene = null; this.ending = 0; this.troubleNow = false; this.screens.hide(); this.hud.show(true); this.sound.cue('go');
  }
  finish() { this.endTrip(); }
  endTrip() {
    const trip = this.trip; if (!trip || this.mode === 'end') return; if (!trip.over) trip.over = 'home';
    this.mode = 'end'; this.paused = false; this.hud.show(false); this.hud.prompt(null); this.hud.fork(null); store.clearTrip(); this.saved = null;
    if (!trip.photos.length) this.keepPhoto();
    const sum = trip.summary(); store.saveMeta(this.meta); this.sound.cue('postcard'); this.screens.show('end', sum);
  }
  goHome() { this.sound.cue('back'); this.endTrip(); }
  // Saving is possible at any moment on the road; in the middle of a talk the last save stays (choices are saved as they are made).
  save() { const t = this.trip; if (t && !t.over && this.mode !== 'end') { t.at = this.mode === 'ride' || this.mode === 'photo' ? this.loc?.s ?? null : this.place?.type === 'stop' ? null : t.at ?? null; this.saved = this.trip.save(); store.saveTrip(this.saved); store.saveMeta(this.meta); } }

  // ---- pausing and settings -----------------------------------------------------------------------------------------
  pause() { if (this.mode !== 'ride' || this.paused) return; this.paused = true; this.save(); this.sound.cue('back'); this.screens.show('pause'); }
  resume() { this.lookAt(null); this.paused = false; this.sound.cue('choose'); this.screens.hide(); }
  setSetting(k, v) {
    this.settings[k] = v; store.saveSettings(this.settings); this.applyVolumes();
    if (k === 'quality') { this.picture.choose(v); this.repaint(); }
    if (k === 'steering' && v === 'tilt') this.input.enableTilt?.().then(ok => { if (!ok) { this.settings.steering = 'buttons'; store.saveSettings(this.settings); } });
  }
  // Another graphics level or resolution, also in the middle of a ride: only the picture changes, never the trip.
  repaint() {
    const v = this.view, q = this.quality(); if (v.quality !== q) { v.setQuality(q); for (const leg of this.route.legs) v.addLeg(leg); this.picture.clear(2500); }
    v.setScale?.(this.picture.scale); v.setDepth?.(this.picture.depth); v.setWater?.(this.picture.water); document.documentElement.dataset.picture = q;
  }
  // No choice made in the settings? Then the real time per picture decides, see ui/picture.js.
  watchSpeed(gap) {
    const p = this.picture, riding = this.mode === 'ride' && !this.paused, calm = this.mode === 'scene' || this.mode === 'title' || this.paused;
    if (this.view.lv && this.view.lv !== this.view.quality) p.clear();                       // the new level is still being prepared
    if (!p.tick(gap, this.shown && !document.hidden && (riding || this.mode === 'title'), calm)) return;
    if (p.dropped && !p.told && this.trip) { p.told = true; this.toast({ icon: 'camera', text: 'Made the picture a little simpler, so it runs smoothly.', tone: 'info' }); }
    this.repaint(); this.keepPicture();
  }
  keepPicture() { if (!this.settings.quality) { this.settings.picture = this.picture.memo(); store.saveSettings(this.settings); } }
  // Packing: the bike stands still and shows what goes along.
  showPack(id) { this.packing = true; this.lookAt(null); const g = PACK[id]?.give || {}; this.view.setGear((g.parts || []).map(p => PART[p]?.gear).filter(Boolean)); }
  setJacket(id) { book.setJacket(this.meta, id); store.saveMeta(this.meta); this.view.setRider({ jacket: book.jacketHex(this.meta) }); }

  // ---- stops and people ----------------------------------------------------------------------------------------------
  // What could you stop for right here?
  nearby() {
    const { leg, s, d } = this.loc; if (!leg) return null; const st = leg.stop, b = this.bike;
    let best = null, bd = 38;
    for (const L of [leg, leg.prev]) if (L) for (const t of L.things) if (t.kind === 'meet' && !t.gone && !t.data?.met) { const q = Math.hypot(t.x - b.x, t.z - b.z); if (q < bd) { bd = q; best = { type: 'meet', thing: t, label: this.trip.meetLabel?.(t) || 'Stop and say hello' }; } }
    if (best) return best;
    if (st && !st.visited && s > st.s - 60 && s < st.s + 32 && Math.abs(d) < 30) return { type: 'stop', leg, label: `Stop at ${st.name}` };
    return null;
  }
  rollTo(place) {
    this.save();                                                        // the page may close while you talk
    const b = this.bike, o = this.route; let x, z, h;
    if (place.type === 'stop') ({ x, z, heading: h } = place.leg.stop.park);
    else {                                                              // pull up on the road side, just short of them
      const t = place.thing, L = t.leg, a = L.at(Math.max(4, t.s - 2.5), Math.sign(t.d) * Math.max(0, Math.abs(t.d) - 2.6), {}); x = a.x; z = a.z; h = a.heading;
    }
    const D = Math.hypot(x - b.x, z - b.z), v = Math.max(4, Math.abs(b.speed));
    this.roll = { place, t: 0, T: clamp(2 * D / v, 0.9, 4.2), v0: Math.abs(b.speed), p0: [b.x, b.z, b.heading], p1: [x, z, h], y: o };
    this.mode = 'roll'; this.hud.prompt(null); this.hud.fork(null); this.sound.cue('stop');
  }
  stepRoll(dt) {
    const r = this.roll, b = this.bike; r.t += dt; const u = Math.min(1, r.t / r.T), u2 = u * u, u3 = u2 * u, [x0, z0, h0] = r.p0, [x1, z1, h1] = r.p1, m0 = r.v0 * r.T, m1 = 2.2;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const x = h00 * x0 + h10 * m0 * Math.sin(h0) + h01 * x1 + h11 * m1 * Math.sin(h1), z = h00 * z0 + h10 * m0 * Math.cos(h0) + h01 * z1 + h11 * m1 * Math.cos(h1);
    const dx = x - b.x, dz = z - b.z, v = Math.hypot(dx, dz) / dt; if (v > 0.6) { const turn = wrapAngle(Math.atan2(dx, dz) - b.heading) * Math.min(1, dt * 9); b.heading += turn; b.lean += (clamp(-turn / dt * v / 9.8, -0.4, 0.4) - b.lean) * Math.min(1, dt * 6); }
    if (u > 0.8) { b.heading = lerpAngle(b.heading, h1, (u - 0.8) * 5 * Math.min(1, dt * 10)); b.lean *= 1 - Math.min(1, dt * 8); }
    b.x = x; b.z = z; b.y += (this.route.height(x, z) - b.y) * Math.min(1, dt * 30); b.speed = v; b.vx = v * Math.sin(b.heading); b.vz = v * Math.cos(b.heading); b.vy = 0; b.steer *= 0.95; b.slide *= 0.9; b.pitch += (this.slope(b) - b.pitch) * Math.min(1, dt * 10); b.wheelF += v * dt / 0.33; b.wheelR += v * dt / 0.33; b.rpm = 0.08 + v * 0.012; b.gas = 0; b.brake = u < 1 ? 0.6 : 0; b.grounded = true; b.forkF = 0.3 + 0.25 * (1 - u); b.forkR = 0.3;
    if (u >= 1) { b.speed = 0; b.vx = b.vz = 0; b.lean = 0; this.arrive(r.place); }
  }
  slope(b) { const f = Math.sin(b.heading) * 0.75, g = Math.cos(b.heading) * 0.75; return Math.atan2(this.route.height(b.x + f, b.z + g) - this.route.height(b.x - f, b.z - g), 1.5); }
  arrive(place) {
    this.mode = 'scene'; this.place = place; let scene;
    if (place.type === 'stop') { place.leg.stop.visited = true; scene = this.trip.stopScene(place.leg); this.save(); } else { if (place.thing.data) place.thing.data.met = true; scene = this.trip.meetScene(place.thing); this.sound.cue({ dog: 'dog', sheep: 'sheep' }[bodyOf(place.thing.data?.id)] || 'choose'); }
    this.showScene(scene);
  }
  showScene(scene) {
    this.scene = scene; for (const t of scene?.toasts || []) this.toast(t); this.view.setGear(this.trip.gear);
    const last = scene?.last && this.hud.say && !this.trip.over ? scene : null;
    if (scene && !last) { this.hud.show(false); this.screens.show('scene', scene); return; }
    // ride on
    const p = this.place; this.place = null; this.screens.hide(); if (this.trip.over) return this.endTrip();
    this.hud.show(true); this.mode = 'ride'; this.troubleNow = false; this.sound.cue('go'); this.save(); if (last) this.hud.say(last);
  }
  choose(id) {
    if (!this.scene) return; const s = this.scene, before = this.trip.coins, parts = this.trip.parts.length, next = s.choose(id);
    if (next?.photo || s.photo === id) this.wantPhoto = 0.4;
    this.sound.cue(this.trip.parts.length > parts ? 'part' : this.trip.coins < before ? 'buy' : next ? 'choose' : 'go'); if (next?.cue) this.sound.cue(next.cue); if (this.place?.type === 'stop' && next) this.save(); this.showScene(next);
  }
  toast(t) { if (t) this.hud.toast(t); }

  // ---- photos ---------------------------------------------------------------------------------------------------------
  keepPhoto() { try { const url = this.view.snapshot(); if (url && this.trip) { const r = this.route.regionMix(this.bike.x, this.bike.z, {}); this.trip.addPhoto?.({ url, region: r.t > 0.5 ? r.b : r.a, km: this.trip.dist / 1000, day: this.trip.day }); } return url; } catch { return null; } }
  takePhoto() { if (this.mode !== 'ride' || this.bike.down > 0) return; this.mode = 'photo'; this.photoT = 0; this.hud.show(false); this.hud.prompt(null); }

  honk() {
    this.sound.cue('horn'); if (!this.trip?.honk) return; const b = this.bike; let best = null, bd = 45;
    for (const t of this.route.thingsNear(b.x, b.z, 45, [])) if (!t.gone && ['meet', 'sheep', 'cow', 'tractor', 'camper'].includes(t.kind)) { const d = Math.hypot(t.x - b.x, t.z - b.z); if (d < bd) { bd = d; best = t; } }
    if (best) this.toast(this.trip.honk(best));
  }
  photoDone() { this.snapped = false; this.mode = 'ride'; this.hud.show(true); }

  rescue(text = 'Back on the road.') {
    const { leg, s } = this.loc, p = leg.at(clamp(s, 6, leg.length - 4), 0, {}); this.bike.reset({ x: p.x, z: p.z, heading: p.heading }, this.route); this.copyPose(this.now); this.copyPose(this.was); this.far = 0; this.toast({ icon: 'sign', text, tone: 'info' });
  }

  // ---- the loop -----------------------------------------------------------------------------------------------------------
  copyPose(o) { for (const k of POSE) o[k] = this.bike[k] ?? 0; }
  step(dt, inp) {
    const b = this.bike, route = this.route, trip = this.trip; this.copyPose(this.was);
    if (this.mode === 'roll') this.stepRoll(dt);
    else if (this.mode === 'ride' || this.mode === 'photo' || this.mode === 'title') {
      const auto = this.mode === 'title' || this.autopilot, u = auto ? this.robot.read(b, route, dt) : inp; if (this.packing) { u.gas = 0; u.brake = Math.abs(b.speed) > 0.4 ? this.orbit ? 1 : 0.55 : 0.1; if (Math.abs(b.speed) < 2) u.steer = 0; } u.assist = this.settings.assist === false ? 0 : 0.5;
      b.horn = !!inp?.horn; b.step(dt, u, route, trip ? trip.mods : {});
      const p = route.locate(b.x, b.z, this.loc);
      for (const e of route.update(b.x, b.z)) this.routeEvent(e);
      for (const e of route.updateThings(dt, b)) if (e.type === 'scare') { if (trip && !(this.bleat > 0)) { this.bleat = 1.5; this.sound.cue(e.thing.kind); } } else if (e.type === 'take' && trip) { this.sound.cue(e.thing.kind, e.thing); this.view.effect(e.thing.kind, e.thing); if (e.thing.kind === 'photo') { trip.take(e.thing); this.takePhoto(); } else this.toast(trip.take(e.thing)); }
      if (this.bleat > 0) this.bleat -= dt;
      for (const e of b.events) this.bikeEvent(e); b.events.length = 0;
      if (trip) { for (const e of trip.tick(dt, b, route) || []) this.tripEvent(e); }
    }
    this.copyPose(this.now);
  }
  routeEvent(e) {
    if (e.type === 'legAdded') this.view.addLeg(e.leg); else if (e.type === 'legRemoved') this.view.removeLeg(e.leg);
    else if (e.type === 'legEntered' && this.trip) { this.hud.fork(null); this.forkShown = null; this.entered = true; }
  }
  bikeEvent(e) {
    const v = clamp((e.v || 0) / 12, 0.15, 1); if (e.type !== 'up') this.sound.cue(e.type === 'brush' ? e.what : e.type, { v }); this.view.effect(e.type, { x: this.bike.x, y: this.bike.y, z: this.bike.z, v, surface: this.bike.surface, what: e.what, vx: this.bike.vx, vz: this.bike.vz });
    if (this.trip) this.toast(this.trip.hit(e)); if ((e.type === 'crash' || e.type === 'knock') && navigator.vibrate && this.touch) try { navigator.vibrate(e.type === 'crash' ? 120 : 30); } catch { /* not allowed here */ }
  }
  tripEvent(e) { if (e.type === 'trouble') this.troubleNow = true; if (e.toast) this.toast(e.toast); if (e.type === 'lowFuel') this.sound.cue('lowfuel'); if (e.cue) this.sound.cue(e.cue); if (e.type === 'faster') this.sound.cue('faster'); if (e.type === 'gear') this.view.setGear(this.trip.gear); }

  frame(ms) {
    requestAnimationFrame(m => this.frame(m)); const gap = ms - (this.last ?? ms), real = Math.min(0.1, gap / 1000); this.last = ms; this.watchSpeed(gap);
    const inp = this.input.read(), menu = this.screens.name; this.t += real;
    if (menu) this.screens.input?.(inp);
    if (this.mode === 'ride') {
      if (inp.pause) this.paused ? this.resume() : this.pause();
      if (!this.paused) {
        if (inp.rescue && this.loc.leg && !(this.rescued > 0)) { this.rescued = 1; this.rescue(); } if (this.rescued > 0) this.rescued -= real; if (inp.camera) this.setSetting('camera', this.settings.camera === 'near' ? 'far' : 'near'); if (inp.horn && !this.honked) this.honk(); this.honked = inp.horn; if (inp.photo) this.takePhoto();
      }
    }
    if (!this.paused && this.mode !== 'end') {
      this.acc += real * this.timeScale; let n = 0; const cap = 14 * Math.max(1, this.timeScale);
      while (this.acc >= STEP && n++ < cap) { this.step(STEP, inp); this.acc -= STEP; } if (n >= cap) this.acc = 0;
    }
    if (this.mode === 'ride' && !this.paused) this.rideLogic(real, inp);
    if (this.mode === 'photo') { if (inp.use) this.useNext = true; this.photoT += real; if (this.photoT > 0.9 && !this.snapped) { this.snapped = true; this.keepPhoto(); this.sound.cue('photo'); this.hud.flash?.(); } if (this.photoT > 2.1 || this.snapped && this.photoT > 1.1 && (inp.gas > 0 || inp.brake > 0 || inp.pause || inp.use)) this.photoDone(); }
    if (this.wantPhoto > 0 && (this.wantPhoto -= real) <= 0) { this.keepPhoto(); this.sound.cue('photo'); this.hud.flash?.(); }
    this.draw(real);
  }
  rideLogic(dt, inp) {
    const b = this.bike, trip = this.trip, { leg, s } = this.loc; if (!leg) return;
    if (trip.over) { this.ending += dt; if (this.ending > 1.2) this.endTrip(); return; }
    const near = b.down > 0 ? null : this.nearby(); this.hud.prompt(near ? near.label : null, near?.type); const use = inp.use || this.useNext; this.useNext = false; if (near && (use || this.autoStop)) return this.rollTo(near);
    if (this.entered) { this.entered = false; this.save(); }
    // out of petrol, or the bike has had enough: the trip says when it is time for the choice
    if (this.troubleNow && b.down <= 0) { this.troubleNow = false; this.save(); const sc = trip.troubleScene(); if (sc) { this.mode = 'scene'; this.place = { type: 'trouble' }; return this.showScene(sc); } }
    // new region: show its name once
    const m = this.route.regionMix(b.x, b.z, this.mix), r = m.t > 0.6 ? m.b : m.t < 0.4 ? m.a : this.region; if (r && r !== this.region) { if (this.region || trip.dist < 50) { const R = REGIONS[r]; if (this.region) this.hud.banner(R.name, R.tagline); } this.region = r; }
    const left = leg.length - s, show = leg.next && left < 300 && left > -5; if (show) { this.hud.fork({ left: leg.next[0].spec, right: leg.next[1].spec, dist: left }); this.forkShown = leg; } else if (this.forkShown) { this.hud.fork(null); this.forkShown = null; }
    // Off exploring? An arrow points home. Only at the very edge of the known world do we bring you back ourselves.
    const off = this.loc.dist ?? 0, w = off > 70 && this.route.wayBack ? this.route.wayBack(b.x, b.z) : null; if (w) { const c = this.view.camera, h = c ? Math.atan2(-c.matrixWorld.elements[8], -c.matrixWorld.elements[10]) : b.heading; this.hud.wayBack?.({ angle: -wrapAngle(Math.atan2(w.x - b.x, w.z - b.z) - h), dist: w.dist }); this.arrow = true; } else if (this.arrow) { this.arrow = false; this.hud.wayBack?.(null); }
    if (off > 600) this.rescue('That was the edge of the map. Back on the road.');
    this.hud.update(trip.hud(Math.abs(b.speed) * 3.6));
  }
  draw(dt) {
    const a = this.mode === 'end' || this.paused ? 1 : clamp(this.acc / STEP, 0, 1), p = this.pose, b = this.bike; for (const k of POSE) p[k] = ANGLES.has(k) ? lerpAngle(this.was[k], this.now[k], a) : lerp(this.was[k], this.now[k], a);
    p.grounded = b.grounded; p.down = b.down; p.gas = b.gas; p.brake = b.brake; p.surface = b.surface; p.rpm = b.rpm; p.engine = !this.trip || this.trip.fuel > 0;
    const trip = this.trip || this.demo, frozen = this.paused || this.mode === 'end'; if (this.mode === 'title' && !this.trip) trip.time = Math.min(this.showEnd, trip.time + dt * 0.006);
    let mode = 'ride', focus = null, orbit = null; const still = this.orbit && (this.paused || Math.abs(p.speed) < 0.5);
    const u = this.upright = (this.upright || 0) + ((still ? 1 : 0) - (this.upright || 0)) * (1 - Math.exp(-dt * 7));      // to look at, it stands straight, also when the break began in a corner or in the air
    if (u > 0.002) { p.speed = 0; for (const k of ['lean', 'steer', 'slide', 'turn', 'shake', 'stand', 'chatter', 'nod', '_shoot', '_over']) p[k] *= 1 - u; p.gas = 0; if (still) { p.down = 0; p.grounded = true; } if (this.paused) { p.y = lerp(p.y, this.route.height(p.x, p.z), u); p.pitch = lerp(p.pitch, this.slope(p), u); } }
    if (this.settle > 0) this.settle -= dt;
    if (this.orbit) { this.view.showRider?.(!(still && this.alone)); mode = 'look'; orbit = this.orbit.tick(dt); } else if (this.mode === 'title') mode = this.packing && this.view.chase?.pack ? 'pack' : 'title'; else if (this.mode === 'photo') mode = 'photo'; else if (b.down > 0) mode = 'crash'; else if (this.mode === 'end') mode = 'photo';
    else if (this.place?.type === 'stop' || this.mode === 'roll' && this.roll.place.type === 'stop') { mode = 'stop'; focus = (this.place || this.roll.place).leg.stop; } else if (this.place?.type === 'meet' || this.mode === 'roll') { mode = 'meet'; focus = (this.place?.thing || this.roll?.place.thing); }
    this.view.render({ bike: p, route: this.route, time: trip.time, weather: trip.weather || 'clear', camera: { mode, focus, beauty: this.mode === 'title' || !!orbit, orbit, near: this.settings.camera !== 'far', panel: this.mode === 'scene' }, dt: frozen && !orbit && !(this.settle > 0) ? 0 : dt, t: this.t });
    const e = this.ears; e.bike = b; const m = this.route.regionMix(b.x, b.z, this.mix); e.mode = this.mode; e.paused = this.paused; e.speed = Math.abs(b.speed); e.rpm = b.rpm; e.gear = b.gear; e.gas = b.gas; e.surface = b.surface; e.slide = Math.min(1, Math.abs(b.slide) * 2); e.over = b._over; e.shoot = b._shoot; e.wake = clamp((trip.spec?.depth || 0) / 14, 0, 1); e.grounded = b.grounded; e.region = m.t > 0.5 ? m.b : m.a; e.weather = trip.weather || 'clear'; e.time = trip.time; e.down = b.down; e.noFuel = !p.engine; e.limp = !!trip.mods?.limp; e.stop = this.place?.leg?.stop?.kind || null; this.sound.update(e, dt);
  }
}

// First the picture in index.html gets a chance to appear, then the game is built behind it, a piece per frame.
const loading = new Loading();
requestAnimationFrame(() => setTimeout(() => {
  const app = window.GAME = new App();
  const wait = () => { if (loading.tick(app.view.info())) { app.shown = true; app.view.loading = false; loading.done(); } else requestAnimationFrame(wait); };
  requestAnimationFrame(ms => { app.frame(ms); wait(); });
}));
