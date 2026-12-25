// The fixed set of pictures for tests/look.js (and the light and contrast checks in play.test.js). Same seed, place, hour, weather and pose every time.
//   ride: metres ridden by the robot before the picture    at: where (see place() below)    cam: own camera, [right, up, forward] of the subject in metres,
//   aim: where it looks, same way, lens: field of view      see: things whose contrast with the background is measured
const TROUBLE = { trouble: ['rocks', 'works'], amount: 0.8 };
export const SCENES = [
  // the six regions, as you see them while riding
  { id: 'meadow', region: 'meadow', road: 'tarmac', hour: 10, at: { s: 330 }, ride: 45 },
  { id: 'pines', region: 'pines', road: 'gravel', hour: 9, at: { s: 420 }, ride: 45 },
  { id: 'coast', region: 'coast', road: 'tarmac', hour: 14, at: { s: 480 }, ride: 45 },
  { id: 'autumn', region: 'autumn', road: 'tarmac', hour: 16.5, at: { s: 360 }, ride: 45 },
  { id: 'canyon', region: 'canyon', road: 'dirt', hour: 15, at: { s: 500 }, ride: 45 },
  { id: 'snow', region: 'snow', road: 'snow', hour: 11, at: { s: 400 }, ride: 45 },
  // light
  { id: 'golden-hour', region: 'meadow', road: 'gravel', hour: 19.1, at: { sun: 1 }, ride: 30 },
  { id: 'golden-side', region: 'autumn', road: 'dirt', hour: 18.6, at: { sun: 0 }, ride: 30 },
  { id: 'noon', region: 'pines', road: 'dirt', hour: 12.7, at: { s: 700 }, ride: 30 },
  { id: 'night', region: 'pines', road: 'tarmac', hour: 23, at: { s: 560 }, ride: 30 },
  // weather
  { id: 'rain', region: 'meadow', road: 'tarmac', hour: 15, weather: 'rain', at: { s: 620 }, ride: 45 },
  { id: 'rain-gravel', region: 'pines', road: 'gravel', hour: 11, weather: 'rain', at: { s: 520 }, ride: 45 },
  { id: 'rain-night', region: 'autumn', road: 'tarmac', hour: 22.5, weather: 'rain', at: { s: 560 }, ride: 45 },
  { id: 'fog', region: 'pines', road: 'gravel', hour: 8, weather: 'fog', at: { s: 300 }, ride: 45 },
  { id: 'snowfall', region: 'snow', road: 'tarmac', hour: 15.5, weather: 'snow', at: { s: 640 }, ride: 45 },
  // sliding on dirt, from the saddle and from beside the road
  { id: 'slide', region: 'canyon', road: 'dirt', hour: 17, at: { straight: 90 }, slide: 0.95, see: ['bike'] },
  { id: 'slide-dust', region: 'canyon', road: 'dirt', hour: 17.8, at: { straight: 90 }, slide: 0.95, cam: { on: 'bike', from: [3.6, 1.0, 4.6], aim: [0, 0.75, -2.2], lens: 50 } },
  // the bike close up, standing still
  { id: 'bike-side', region: 'meadow', road: 'tarmac', hour: 16, at: { straight: 60 }, cam: { on: 'bike', from: [2.7, 0.95, 0.1], aim: [0, 0.78, 0.05], lens: 44 }, see: ['honda'] },
  { id: 'bike-front', region: 'meadow', road: 'tarmac', hour: 16, at: { straight: 60 }, cam: { on: 'bike', from: [1.9, 1.25, 2.4], aim: [0, 0.8, 0.1], lens: 40 }, see: ['bike'] },
  { id: 'bike-behind', region: 'meadow', road: 'tarmac', hour: 16, at: { straight: 60 }, cam: { on: 'bike', from: [-0.9, 1.5, -2.4], aim: [0, 0.95, 0.3], lens: 42 }, see: ['bike'] },
  { id: 'crf-side', bike: 'crf', region: 'meadow', road: 'tarmac', hour: 16, at: { straight: 60 }, cam: { on: 'bike', from: [2.7, 0.95, 0.1], aim: [0, 0.82, 0.05], lens: 44 }, see: ['bike'] },
  { id: 'crf-front', bike: 'crf', region: 'meadow', road: 'tarmac', hour: 16, at: { straight: 60 }, cam: { on: 'bike', from: [1.9, 1.25, 2.4], aim: [0, 0.8, 0.1], lens: 40 }, see: ['bike'] },
  { id: 'crf-behind', bike: 'crf', region: 'canyon', road: 'dirt', hour: 16, at: { straight: 60 }, cam: { on: 'bike', from: [-0.9, 1.5, -2.4], aim: [0, 0.95, 0.3], lens: 42 }, see: ['bike'] },
  // water across the road: before it, and in the middle
  { id: 'ford', region: 'meadow', road: 'gravel', hour: 15, trouble: ['ford'], amount: 0.8, at: { thing: 'ford', back: 22 }, see: ['bike'] },
  { id: 'ford-in', bike: 'crf', region: 'pines', road: 'dirt', hour: 10, trouble: ['ford'], amount: 0.8, at: { thing: 'ford', back: 3 }, ride: 38, see: ['bike'] },
  // who and what you meet
  { id: 'person', region: 'autumn', road: 'gravel', hour: 15, meets: ['granny'], at: { thing: 'meet', back: 14 }, cam: { on: 'thing', from: [1.3, 1.45, 3.3], aim: [0, 0.95, 0], lens: 38 }, see: ['thing'] },
  { id: 'sheep', region: 'meadow', road: 'tarmac', hour: 17.5, trouble: ['sheep'], amount: 0.7, at: { thing: 'sheep', back: 60 }, cam: { on: 'thing', from: [1.7, 0.95, 2.1], aim: [0, 0.45, 0], lens: 40 }, see: ['thing'] },
  { id: 'tractor', region: 'canyon', road: 'dirt', hour: 10, trouble: ['tractor'], amount: 0.7, at: { thing: 'tractor', back: 90 }, cam: { on: 'thing', from: [-4.6, 1.9, -4.2], aim: [0, 1.1, 0], lens: 42 }, see: ['thing'] },
  // the six stops, with the camera of the game
  { id: 'stop-cafe', region: 'coast', road: 'tarmac', hour: 10, stop: 'cafe', at: { stop: 1 } },
  { id: 'stop-fuel', region: 'canyon', road: 'tarmac', hour: 15, stop: 'fuel', at: { stop: 1 } },
  { id: 'stop-garage', region: 'meadow', road: 'gravel', hour: 16, stop: 'garage', at: { stop: 1 } },
  { id: 'stop-market', region: 'autumn', road: 'tarmac', hour: 17.2, stop: 'market', at: { stop: 1 } },
  { id: 'stop-camp', region: 'pines', road: 'dirt', hour: 21.6, stop: 'camp', at: { stop: 1 } },
  { id: 'stop-view', region: 'snow', road: 'tarmac', hour: 18.4, stop: 'view', at: { stop: 1 } },
  // reading the road
  { id: 'fork', region: 'meadow', road: 'gravel', hour: 17, at: { fork: 24 }, see: ['sign'] },
  { id: 'bend-signs', region: 'autumn', road: 'tarmac', hour: 14, depth: 8, twist: 0.9, at: { bend: 40 }, see: ['arrows'] },
  { id: 'bend-signs-night', region: 'autumn', road: 'tarmac', hour: 23, depth: 8, twist: 0.9, at: { bend: 40 }, see: ['arrows'] },
  { id: 'trouble', region: 'canyon', road: 'dirt', hour: 13, ...TROUBLE, at: { thing: 'rock', back: 13 }, cam: { on: 'bike', from: [0, 1.5, 1.2], aim: [0, 0.4, 12], lens: 56 }, see: ['thing'] },
  { id: 'trouble-snow', region: 'snow', road: 'snow', hour: 16.5, ...TROUBLE, at: { thing: 'rock', back: 13 }, cam: { on: 'bike', from: [0, 1.5, 1.2], aim: [0, 0.4, 12], lens: 56 }, see: ['thing'] },
  { id: 'water', region: 'meadow', road: 'tarmac', hour: 18, at: { lake: 1 }, cam: { on: 'thing', from: [-4, 4.2, -26], aim: [0, 0, 8], lens: 58 } },
  { id: 'sea', region: 'coast', road: 'sand', hour: 11, at: { sea: 1 } },
];

// Runs in the page once: takes the game out of its own clock and puts it in ours. window.__studio then makes any scene.
export function studio() {
  const G = GAME, V = G.view, cv = V.canvas, nap = () => new Promise(r => setTimeout(r, 0)); G.frame = () => {}; document.body.style.background = '#000';
  for (const q of ['#ui', '#hud', '#screens', '#touch', '#boot', '.hud']) for (const n of document.querySelectorAll(q)) n.style.display = 'none';
  let rnd = 1; Math.random = () => { rnd = (rnd + 0x6D2B79F5) | 0; let t = Math.imul(rnd ^ (rnd >>> 15), 1 | rnd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const S = window.__studio = { scene: null, state: null, cam: null, thing: null };
  // While we get everything in place nothing is drawn: the world itself is left out, small preparations (clouds, textures) go on as usual. Ten times faster, same picture.
  let quick = false; const R0 = V.renderer.render; V.renderer.render = function (sc, cam) { if (!quick || sc !== V.scene) R0.call(this, sc, cam); }; if (V.draw_) { const d = V.draw_; V.draw_ = function (...a) { if (!quick) d.apply(this, a); }; }
  // our own camera: put in place of the game's just before it draws
  const own = V.chase.apply.bind(V.chase); V.chase.apply = (ox, oz) => {
    if (S.cam) { const O = V.chase.out, c = S.cam; O.p.set(...c.p); O.l.set(...c.l); O.fov = c.fov; O.roll = O.shift = O.sy = 0; } own(ox, oz);
  };
  const draw = dt => { S.state.dt = dt; S.state.t = (S.state.t || 0) + dt; S.state.time = G.trip.time; Object.assign(S.state.bike, G.bike, { engine: true }); V.render(S.state); };
  const run = async (secs, inp, each) => { for (let i = 0, n = Math.round(secs * 30); i < n; i++) { for (let k = 0; k < 4; k++) G.step(1 / 120, inp || { steer: 0, gas: 0, brake: 0 }); each?.(i / 30); follow(); draw(1 / 30); if (i % 4 === 3) await nap(); } };
  const settle = async () => { let calm = 0; const t = performance.now(); while (calm < 6 && performance.now() - t < 40000) { draw(0); calm = V.ready && !V.busy && !V.hold && !(V.warm?.jobs?.length) ? calm + 1 : 0; if (V.hold) await new Promise(r => setTimeout(r, 20)); else await nap(); } return calm >= 6; };
  const follow = () => {
    const c = S.scene.cam; if (!c) { S.cam = null; return; } const o = c.on === 'bike' ? G.bike : S.thing, h = o.heading, s = Math.sin(h), k = Math.cos(h), y = c.on === 'bike' || o.fixed ? o.y : G.route.height(o.x, o.z), at = q => [o.x + s * q[2] - k * q[0], y + q[1], o.z + k * q[2] + s * q[0]];
    S.cam = { p: at(c.from), l: at(c.aim), fov: c.lens }; const f = G.route.height(S.cam.p[0], S.cam.p[2]) + 0.35; if (S.cam.p[1] < f) S.cam.p[1] = f;
  };
  const sunAz = () => { const d = V.air.sunDir; return Math.atan2(d.x, d.z); }, turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const curve = (L, a, b) => { let m = 0; for (let s = Math.max(0, a); s <= Math.min(b, L.length - 1); s += L.step) m = Math.max(m, Math.abs(L.k[Math.min(L.n - 1, Math.round(s / L.step))])); return m; };
  // Where on the first road; null = this road has no such place, try the next seed.
  function place(R, at) {
    const L = R.legs.find(l => !l.prev) || R.legs[0], end = L.stop.s - 60; S.thing = null;
    if (at.s) return [L, at.s]; if (at.fork) { if (!L.sign) { R.fork(L); while (R.pending) R.work(); R.queue.length = 0; } return [L, L.sign.s - at.fork]; } if (at.stop) return [L, L.stop.s];
    if (at.thing) { const t = L.things.find(t => t.kind === at.thing && !t.gone && t.s - at.back > 40 && Math.abs(t.d) < 9 && curve(L, t.s - at.back, t.s) < 1 / 90); if (!t) return null; S.thing = t; return [L, t.s - at.back]; }
    if (at.bend) { const b = L.bends.find(b => b.brake && b.sign && b.s0 > 260 && b.s1 - b.s0 > 25 && b.s1 < end); return b ? [L, b.s0 - at.bend] : null; }
    if (at.straight) { for (let s = 300; s < end - 80; s += 10) if (curve(L, s - 20, s + at.straight) < 1 / 220 && Math.abs(L.y[Math.round((s + 30) / L.step)] - L.y[Math.round(s / L.step)]) < 1.2) return [L, s]; return null; }
    if (at.lake) { const w = L.waters.find(w => w.type === 'lake' && w.r > 24 && w.s > 200 && w.s < end); if (!w) return null; const p = L.at(w.s, 0, {}), h = Math.atan2(w.x - p.x, w.z - p.z); S.thing = { x: w.x - Math.sin(h) * w.r, z: w.z - Math.cos(h) * w.r, y: w.level, fixed: true, heading: h }; return [L, w.s]; }
    if (at.sea) return L.sea ? [L, 520] : null;
    if (at.sun !== undefined) { const az = sunAz() + (at.sun ? 0 : Math.PI / 2); let best = null, bd = 0.4; for (let s = 260; s < end - 60; s += 12) { const d = turn(L.h[Math.round((s + 30) / L.step)], az); if (d < bd && curve(L, s, s + 60) < 1 / 90) { bd = d; best = s; } } return best && [L, best]; }
    return null;
  }
  S.make = async (sc, first) => {
    S.scene = sc; S.cam = null; S.copy = null; if (G.ride) { G.ride(sc.bike || 'transalp'); while (V.bikeReady && !V.bikeReady(G.bikeId)) V.build_(G.bikeId, V.lv); V.setBike(G.bikeId); } rnd = 12345; const T = G.trip, { Route } = await import('/src/world/route.js'); quick = true;
    const spec = { ...T.spec, region: sc.region, road: sc.road, weather: sc.weather || 'clear', length: 1500, twist: sc.twist ?? 0.5, hills: 0.6, trouble: sc.trouble || [], amount: sc.amount ?? 0, meets: sc.meets || [], treats: { coin: 0, can: 0, tools: 0, parcel: 0, photo: 0, ramp: 0 }, stop: sc.stop || 'cafe', stopName: 'Halfway', depth: sc.depth || 0 };
    Object.assign(T.spec, spec); T.weather = spec.weather; T.weatherHeld = spec.weather; T.time = sc.hour; T.tick = () => []; T.leg = null; T._base = null; G.scene = null; G.mode = 'ride'; G.paused = false; G.autopilot = false; G.save = () => {};
    // the sun of this hour, before we look for a place that faces it
    if (!S.state) S.state = { bike: {}, camera: { mode: 'title', panel: false, near: true }, t: 0 }; Object.assign(S.state, { route: G.route, weather: spec.weather }); draw(0);
    let R, spot, seed = first || 11; for (let i = 0; i < 60; i++, seed++) { R = new Route({ seed, firstSpec: { ...spec }, makeFork: l => [{ ...spec, key: l.id * 2 + 5, region: 'coast', road: 'tarmac', stop: 'fuel', stopName: 'Halfway' }, { ...spec, key: l.id * 2 + 6, region: 'pines', road: 'gravel', stop: 'camp', stopName: 'Halfway' }] }); spot = place(R, sc.at); if (spot) break; } if (!spot) throw new Error(`no place for ${sc.id}`);
    V.fx.clear?.(); G.world(R); for (const o of [V, ...Object.values(V)]) if (o && typeof o === 'object' && typeof o.t === 'number') o.t = 40; S.state.t = 40; S.state.route = R;
    const [L, s] = spot, back = sc.ride || 0, moving = back || sc.slide, a = L.at(Math.max(5, s - back), sc.at.stop ? 0 : sc.slide ? -1.9 : moving ? 0 : sc.cam?.on === 'bike' ? 0 : 0.6, {}), b = G.bike, sp = sc.slide ? 21 : moving ? 17 : 0;
    if (sc.at.stop) { const p = L.stop.park; b.reset({ x: p.x, z: p.z, heading: p.heading, speed: 0 }, R); } else b.reset({ x: a.x, z: a.z, heading: a.heading, speed: sp }, R);
    G.robot.reset(); G.copyPose(G.now); G.copyPose(G.was); R.update(b.x, b.z); S.state.camera = { mode: sc.at.stop ? 'stop' : 'ride', focus: sc.at.stop ? L.stop : null, near: true, panel: false };
    follow(); const settled = await settle();
    if (back) { G.autopilot = true; await run(back / 17); } else if (sc.slide) { for (const [t, u] of [[0.25, 0], [sc.slide, 1]]) await run(t, { steer: u, gas: 1, brake: 0 }); } else { const keep = S.thing && { ...S.thing }; await run(1.2, null, () => { if (keep && S.thing.group === 'mover') { Object.assign(S.thing, { x: keep.x, z: keep.z, y: keep.y, heading: keep.heading }); } }); }
    if (S.thing?.kind === 'sheep' || S.thing?.kind === 'tractor') follow(); const again = await settle(); for (let i = 0; i < 4; i++) draw(1 / 60); quick = false;
    return { seed: R.seed, s: Math.round(s), settled: settled && again, time: G.trip.time };
  };
  S.grab = (type = 'image/png') => { V.renderer.info.reset(); __meter.zero(); draw(0); const url = cv.toDataURL(type); createCopy(); return { url, cost: __meter.read(), w: cv.width, h: cv.height }; };
  const createCopy = () => { const c = S.copy = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); };
  S.draw = draw;
  // Ride on from here, n pictures of 1/60 s. inp: null = the robot, else { steer, gas, brake }. real(i): draw this one for real? each(i, state): after every picture.
  S.go = async (n, inp, each, real) => { G.autopilot = !inp; for (let i = 0; i < n; i++) { for (let k = 0; k < 2; k++) G.step(1 / 120, inp || { steer: 0, gas: 0, brake: 0 }); follow(); quick = !(real && real(i)); draw(1 / 60); if (each && each(i, S.state) === false) break; if (i % 8 === 7) await nap(); } quick = false; };
}

// Runs in the page after make(): numbers about the light in the picture, and how well things stand out.
//   light = average brightness 0..1, dark / white = share of the picture that is pure black / pure white, spread = brightness between the darkest and lightest tenth
export function judge(sees) {
  const V = GAME.view, cv = V.canvas, W = 480, H = Math.round(W * cv.height / cv.width), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H;
  const shot = () => { const c = __studio.copy; __studio.copy = null; if (!c) __studio.draw(0); x.drawImage(c || cv, 0, 0, W, H);      /* right after grab() the picture is still there */ return x.getImageData(0, 0, W, H).data; }, lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const lab = (d, i) => { const r = lin(d[i]), g = lin(d[i + 1]), b = lin(d[i + 2]), f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
  const dE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), A = shot(), n = W * H, L = new Float32Array(n); let dark = 0, white = 0, sum = 0, chroma = 0;
  for (let i = 0; i < n; i++) { const o = i * 4, q = lab(A, o); L[i] = q[0]; sum += q[0]; chroma += Math.hypot(q[1], q[2]); if (A[o] < 4 && A[o + 1] < 4 && A[o + 2] < 4) dark++; if (A[o] > 251 && A[o + 1] > 251 && A[o + 2] > 251) white++; }
  const s = L.slice().sort(), out = { light: sum / n / 100, dark: dark / n, white: white / n, spread: (s[Math.floor(n * 0.9)] - s[Math.floor(n * 0.1)]) / 100, colour: chroma / n, see: {} };
  // Something with and without: the pixels that change clearly are the thing itself (its soft shade on the ground around it changes less). How far apart are the two, on average (CIE Lab: 2 = just visible, 20 = clear)?
  const against = hide => { const back = hide(), B = shot(); back(); let e = 0, m = 0, edge = 0, en = 0; const M = new Uint8Array(n), a = i => lab(A, i * 4); for (let i = 0; i < n; i++) { const q = dE(a(i), lab(B, i * 4)); if (q > 12) { M[i] = 1; e += q; m++; } }
    // and along its outline: a pixel just inside against one just outside
    for (let y = 3; y < H - 3; y++) for (let k = 3; k < W - 3; k++) { const i = y * W + k; if (!M[i]) continue; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!M[i + u + v * W]) { edge += dE(a(i - u - v * W), a(i + (u + v * W) * 2)); en++; } } return { apart: m ? e / m : 0, edge: en ? edge / en : 0, share: m / n }; };
  const box = pts => { const v = V.camera.position.clone(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { v.set(p[0] - V.ox, p[1], p[2] - V.oz).project(V.camera); if (v.z > 1) return null; const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } return [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)]; };
  const inside = b => { const q = []; for (let y = Math.max(0, b[1]); y < Math.min(H, b[3]); y++) for (let k = Math.max(0, b[0]); k < Math.min(W, b[2]); k++) q.push(lab(A, (y * W + k) * 4)); return q; }, avg = q => [0, 1, 2].map(j => q.reduce((a, p) => a + p[j], 0) / q.length);
  for (const what of sees || []) {
    if (what === 'bike') out.see.bike = against(() => { const g = V.bikeGroup; g.visible = false; return () => { g.visible = true; }; });
    if (what === 'thing') { const t = __studio.thing; out.see.thing = against(() => { const m = V.actors.meets?.get?.(t); t._seen = false; t.gone = true; if (m) m.group.visible = false; const f = V.actors.moveMeet; if (m) V.actors.moveMeet = () => {}; return () => { t.gone = false; if (m) m.group.visible = true; if (m) V.actors.moveMeet = f; }; }); }
    if (what === 'sign') { const p = [...V.signs.values()][0]; if (p) out.see.sign = against(() => { p.group.visible = false; return () => { p.group.visible = true; }; }); }
    if (what === 'arrows') {                                                    // the boards in the picture: yellow against black on the board, board against what is around it
      const R = GAME.route, c = V.camera.position, r = []; for (const l of R.legs) for (const f of l.furniture) if (f.kind === 'arrow' && !f.pitch) { const d = Math.hypot(f.x - V.ox - c.x, f.z - V.oz - c.z); if (d > 75 || d < 8) continue; const y = R.height(f.x, f.z), k = f.scale, u = Math.cos(f.rot) * 0.5 * k, w = -Math.sin(f.rot) * 0.5 * k, b = box([[f.x - u, y + 0.55 * k, f.z - w], [f.x + u, y + 1.25 * k, f.z + w]]); if (!b || b[2] - b[0] < 4 || b[0] < 0 || b[2] > W) continue; const q = inside(b).map(p => p[0]).sort((m, n) => m - n), o = Math.round((b[2] - b[0]) * 0.7), ring = inside([b[0] - o, b[1] - o, b[0], b[3]]).concat(inside([b[2], b[1] - o, b[2] + o, b[3]])); if (!q.length || !ring.length) continue; const top = inside(b).filter(p => p[0] >= q[Math.floor(q.length * 0.6)]); r.push({ on: q[Math.floor(q.length * 0.9)] - q[Math.floor(q.length * 0.1)], around: dE(avg(top), avg(ring)) }); }
      out.see.arrows = { n: r.length, on: r.length ? r.reduce((a, q) => a + q.on, 0) / r.length : 0, around: r.length ? r.reduce((a, q) => a + q.around, 0) / r.length : 0 };
    }
    if (what === 'honda') {                                                     // green on sand: the letters and stripes on the tank and side panels
      const b = GAME.bike, s = Math.sin(b.heading), k = Math.cos(b.heading), at = (r, y, f) => [b.x + s * f - k * r, b.y + y, b.z + k * f + s * r], q = inside(box([at(0.25, 0.72, -0.15), at(0.25, 1.12, 0.75)])), hue = p => (Math.atan2(p[2], p[1]) * 180 / Math.PI + 360) % 360;
      const green = q.filter(p => hue(p) > 115 && hue(p) < 200 && Math.hypot(p[1], p[2]) > 9), sand = q.filter(p => p[0] > 45 && hue(p) > 40 && hue(p) < 105); out.see.honda = { share: green.length / Math.max(1, q.length), apart: green.length && sand.length ? dE(avg(green), avg(sand)) : 0 };
    }
  }
  return out;
}
