// The real game in a real browser (software graphics), driven with real keys, mouse and fingers. Parts that can run side by side:
//   trip   title, pack, ride, person, stop, fork, pause, end, saving, no storage, hidden page        phone  touch controls and layout
//   look   picture budgets and a screenshot of every region, High and Low, day and night             long   20 roads in one go: nothing may pile up
import { Checks } from './lib/world.js';
import { startServer, launch, openGame, startTrip, until, screenIs, toucher, audit } from './lib/browser.js';

export default async function ({ expected: E, part, shot }) {
  const c = new Checks(), { server, base } = await startServer(); let browser, data;
  try { browser = await launch(); data = await ({ trip, close, phone, look, long })[part.replace(/\d/, '')](c, E.play, { browser, base, shot, half: part.endsWith('2') }); } finally { await browser?.close(); server.close(); }
  return { checks: c.list, data: { [part.replace(/\d/, '')]: data || null } };
}
const wait = (p, ms) => p.waitForTimeout(ms), name = p => p.evaluate(() => GAME.screens.name || GAME.mode);
const bikeAt = p => p.evaluate(() => ({ x: GAME.bike.x, z: GAME.bike.z, v: GAME.bike.speed * 3.6, dist: GAME.trip?.dist, lean: GAME.bike.lean, id: GAME.loc.leg?.id, s: GAME.loc.s }));
// Let the robot ride (fast) until fn is true, then give the handlebars back.
async function ride(p, fn, { speed = 10, timeout = 30000, arg = null, keep = true } = {}) {
  return p.evaluate(([src, s, k, arg, ms]) => new Promise(done => {
    const fn = (0, eval)(`(${src})`), t0 = performance.now(); GAME.autopilot = true; GAME.timeScale = s;
    // looks at every frame, so the bike is handed over on the spot, at an easy pace
    const look = () => { if (k && GAME.trip) { GAME.trip.fuel = GAME.trip.tank; GAME.trip.health = 100; } const ok = !!fn(arg); if (!ok && performance.now() - t0 < ms) return requestAnimationFrame(look); GAME.autopilot = false; GAME.timeScale = 1; const b = GAME.bike; if (ok && GAME.mode === 'ride' && b.speed > 8) b.reset({ x: b.x, z: b.z, heading: b.heading, speed: 8 }, GAME.route); done(ok); }; look();
  }), [fn.toString(), speed, keep, arg, timeout]);
}
// Out of any scene with real keys: Esc is the polite way off, else Enter.
async function leaveScene(p) { for (let i = 0; i < 12 && await p.evaluate(() => GAME.screens.name === 'scene'); i++) { await wait(p, 330); await p.keyboard.press('Escape'); await wait(p, 80); if (await p.evaluate(() => GAME.screens.name === 'scene')) { await wait(p, 300); await p.keyboard.press('Enter'); } } return p.evaluate(() => !GAME.screens.name && GAME.mode === 'ride'); }

async function trip(c, X, { browser, base, shot }) {
  const g = await openGame(browser, base, { width: 960, height: 540 }), p = g.page, steps = []; const step = (n, ok) => { if (!ok) steps.push(n); return ok; };
  c.add('Starts quickly', g.bootMs < X.bootMs, `${(g.bootMs / 1000).toFixed(1)} s to the title here`); await shot(p, 'title');
  await wait(p, 400); step('title is shown', await name(p) === 'title'); await p.evaluate(() => { GAME.nextSeed = 7; }); await p.keyboard.press('Enter'); step('Enter opens packing', await screenIs(p, 'pack', 5000)); await wait(p, 500); await shot(p, 'pack');
  await p.keyboard.press('Enter'); step('Enter starts the trip', await until(p, () => GAME.mode === 'ride', null, 8000)); await wait(p, 300);
  await p.keyboard.down('KeyW'); await wait(p, 3500); const b = await bikeAt(p); await p.keyboard.down('KeyD'); await wait(p, 600); const r = await bikeAt(p); await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW'); await p.keyboard.down('Space'); await until(p, v => GAME.bike.speed * 3.6 < v, b.v - 25.5, 6000); await p.keyboard.up('Space')      /* a busy computer plays in slow motion, so no fixed seconds */; const s = await bikeAt(p);
  c.add('W rides, D leans right, Space stops', b.v > 25 && r.lean > 0.1 && s.v < b.v - 25, `${b.v.toFixed(0)} km/h after 3.5 s, lean ${(r.lean * 57.3).toFixed(0)}°, ${s.v.toFixed(0)} km/h after braking`); 
  await p.keyboard.press('KeyR'); await wait(p, 150); step('R puts you back on the road', await p.evaluate(() => Math.abs(GAME.loc.d) < 1 && GAME.mode === 'ride')); await p.evaluate(() => { const b = GAME.bike; b.reset({ x: b.x, z: b.z, heading: b.heading + 3 }, GAME.route); }); await until(p, () => Math.cos(GAME.view.chase.yaw - GAME.bike.heading) > 0.999, null, 9000); await wait(p, 1300); await p.keyboard.press('KeyR');
  step('R facing backwards: the camera is behind you at once, no whirl', await p.evaluate(() => new Promise(done => { const c = GAME.view.chase; let was = c.yaw, slow = 0, n = 0; const look = () => { const d = Math.abs(Math.atan2(Math.sin(c.yaw - was), Math.cos(c.yaw - was))); if (d > 0.05 && d < 1.2) slow++; was = c.yaw; if (++n < 25) requestAnimationFrame(look); else done(slow === 0 && Math.cos(c.yaw - GAME.loc.heading) > 0.98); }; look(); })));
  await p.keyboard.press('KeyC'); await wait(p, 200); step('C changes the camera', await p.evaluate(() => GAME.settings.camera === 'far')); await p.keyboard.press('KeyC');
  await p.keyboard.press('Escape'); step('Esc pauses', await screenIs(p, 'pause', 4000)); const q1 = await bikeAt(p); await wait(p, 600); const q2 = await bikeAt(p); step('the world stands still in the pause', q1.x === q2.x && q1.z === q2.z); await shot(p, 'pause'); await wait(p, 300); await p.keyboard.press('Escape'); step('Esc rides on', await until(p, () => !GAME.paused && !GAME.screens.name, null, 4000));
  // a person, a stop, a fork: found by the robot, answered with real keys
  step('meets somebody by the road', await ride(p, () => GAME.nearby()?.type === 'meet')); await wait(p, 200); await p.keyboard.press('KeyE'); step('E stops for them', await screenIs(p, 'scene', 9000)); await wait(p, 900); await shot(p, 'person'); step('answers and rides on', await leaveScene(p));
  step('reaches the stop', await ride(p, () => GAME.nearby()?.type === 'stop')); const card = await p.evaluate(() => GAME.nearby()?.leg.stop.name); await wait(p, 150); await p.keyboard.press('KeyE'); step('E rolls in', await screenIs(p, 'scene', 9000)); await wait(p, 1400); await shot(p, 'stop'); step(`the stop is the one on the sign (${card})`, await p.evaluate(n => GAME.scene.title.includes(n) || GAME.scene.sub.includes(n), card)); step('rides on from the stop', await leaveScene(p));
  step('the signpost shows two roads', await until(p, () => document.querySelectorAll('.fork.on .signarm').length === 2, null, 9000)); await wait(p, 700); await shot(p, 'fork');
  step('takes a road', await ride(p, () => GAME.trip.spec.depth === 1 && GAME.loc.s > 100)); await wait(p, 300);
  c.none('A whole trip by keyboard: title, pack, ride, person, stop, fork, pause', steps, 'every step works');

  // close the page in the middle and come back
  const before = await p.evaluate(() => ({ coins: GAME.trip.coins, day: GAME.trip.day, spec: GAME.trip.spec.stopName, start: GAME.trip.legStart, parts: GAME.trip.parts.join() })); await p.close();
  const g2 = await openGame(browser, base, { ctx: g.ctx }), p2 = g2.page; const can = await p2.evaluate(() => GAME.canContinue); await wait(p2, 400); await p2.keyboard.press('Enter'); await until(p2, () => GAME.mode === 'ride', null, 8000); const after = await p2.evaluate(() => ({ coins: GAME.trip.coins, day: GAME.trip.day, spec: GAME.trip.spec.stopName, start: GAME.trip.legStart, parts: GAME.trip.parts.join() }));
  c.add('Close the page and continue the same trip later', can && after.spec === before.spec && after.day === before.day && Math.abs(after.start - before.start) < 5 && after.parts === before.parts, `on the way to ${after.spec}, ${(after.start / 1000).toFixed(1)} km, ${after.coins} coins (${before.coins} when it was closed)`);
  // the rest of a trip: hidden page, quality while riding, end, another trip without reloading
  const more = []; const st2 = (n, ok) => { if (!ok) more.push(n); };
  await p2.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => window.__hid || false, configurable: true }); window.__hid = true; document.dispatchEvent(new Event('visibilitychange')); }); st2('a hidden page pauses the ride', await until(p2, () => GAME.paused, null, 3000)); await p2.evaluate(() => { window.__hid = false; GAME.resume(); });
  await p2.evaluate(() => GAME.setSetting('quality', 'high')); await wait(p2, 500); await p2.evaluate(() => GAME.setSetting('quality', 'low')); await wait(p2, 400); st2('graphics can be changed while riding', await p2.evaluate(() => GAME.mode === 'ride' && GAME.view.info().triangles > 5000));
  await p2.setViewportSize({ width: 700, height: 500 }); await wait(p2, 400); st2('the picture follows the window', await p2.evaluate(() => { const v = document.getElementById('view'); return Math.abs(v.width / v.height - innerWidth / innerHeight) < 0.02; }));
  await p2.evaluate(() => { GAME.trip.fuel = 0; GAME.trip.health = 60; }); st2('a dry tank brings help, not a wall', await screenIs(p2, 'scene', 15000)); await wait(p2, 500); await p2.keyboard.press('Digit1'); await wait(p2, 500); st2('and off you go again', await leaveScene(p2) && await p2.evaluate(() => GAME.trip.fuel > 5 || GAME.trip.over));
  await wait(p2, 300); await p2.keyboard.press('Escape'); await screenIs(p2, 'pause', 4000); await p2.click('[data-do=home]'); await p2.click('[data-do=home]'); st2('call it a day gives the postcard', await screenIs(p2, 'end', 8000)); await wait(p2, 900); await shot(p2, 'postcard'); st2('the postcard has a photo and a distance', await p2.evaluate(() => !!document.querySelector('.shot img') && /\d/.test(document.querySelector('.big').textContent)));
  await p2.click('.endbtns [data-do=new]'); await screenIs(p2, 'pack', 5000); await wait(p2, 500); await p2.click('[data-do=start]'); st2('one more trip without reloading', await until(p2, () => GAME.mode === 'ride' && GAME.trip.dist < 30 && GAME.trip.fuel > 95, null, 8000)); st2('the kilometres are in the scrapbook', await p2.evaluate(() => GAME.meta.stats.trips === 1 && GAME.meta.stats.km > 1));
  c.none('Pause when hidden, switch graphics, resize, run dry, end, start again', more, 'every step works');

  // no storage at all, like some private windows and embedded pages
  const g3 = await openGame(browser, base, { storage: 'none', settings: null }), p3 = g3.page; await wait(p3, 400); await p3.keyboard.press('Enter'); await screenIs(p3, 'pack', 5000); await wait(p3, 500); await p3.keyboard.press('Enter'); const ok3 = await until(p3, () => GAME.mode === 'ride', null, 8000); await ride(p3, () => !!GAME.saved, { speed: 12 }); await wait(p3, 200); await p3.evaluate(() => { GAME.pause(); GAME.toTitle(); }); await wait(p3, 300);
  c.add('Works where the browser may not keep anything', ok3 && await p3.evaluate(() => GAME.canContinue && document.querySelector('[data-do=continue]') !== null), 'rides, and continue works until the page closes');
  const errs = [...g.errors, ...g2.errors, ...g3.errors]; c.none('No errors in the console', errs, 'three pages, none'); const out = [...g.outside, ...g2.outside, ...g3.outside]; c.none('Asks nothing of any other website, except Google for its lettering', out, 'and all of this ran without that lettering');
}

async function close(c, X, { browser, base }) {
  // the page closes while a screen is up: at a stop the stop is still open, with a person they still wait by the road
  const lost = [], h = await openGame(browser, base, { width: 640, height: 360 }), q = h.page; await startTrip(q, { seed: 7 }); const again = async () => { await q.reload(); await q.waitForFunction(() => window.GAME && document.body.classList.contains('ready'), null, { timeout: 45000 }); await q.evaluate(() => GAME.continueTrip()); await wait(q, 300); };
  await ride(q, () => GAME.nearby()?.type === 'meet'); await q.evaluate(() => { const n = GAME.nearby(); if (n) GAME.rollTo(n); }); await until(q, () => GAME.screens.name === 'scene' && GAME.scene, null, 25000); await again(); if (!await ride(q, () => GAME.nearby()?.type === 'meet')) lost.push('the person is gone');
  await ride(q, () => GAME.nearby()?.type === 'stop'); await q.evaluate(() => { const n = GAME.nearby(); if (n) GAME.rollTo(n); }); await until(q, () => GAME.screens.name === 'scene' && GAME.scene, null, 25000); const was = await q.evaluate(() => [GAME.scene?.title, GAME.trip.coins]); await again(); const now = await q.evaluate(() => [GAME.scene?.title, GAME.trip.coins]); if (String(was) !== String(now)) lost.push(`at the stop: ${was} became ${now}`);
  lost.push(...h.errors); await h.ctx.close();
  c.none('Close the page while somebody is talking or a stop is open: nothing is missed', lost, 'the person still waits, the stop is still open');
}

async function phone(c, X, { browser, base, shot, half }) {
  const bad = [], errs = [], ctl = [], sizes = half ? [[667, 375]] : [[800, 360]];
  for (const [w, h] of sizes) {
    const g = await openGame(browser, base, { width: w, height: h, touch: true, settings: null }), p = g.page, id = `${w}x${h}`, T = await toucher(g.ctx, p); const check = async n => { await p.evaluate(() => { GAME.timeScale = 0; }); await wait(p, 420); for (const m of await p.evaluate(audit)) bad.push(`${id} ${n}: ${m}`); await shot(p, `phone-${w}-${n}`); await p.evaluate(() => { GAME.timeScale = 1; }); };
    if (w === 800) c.add('A phone starts in the lighter graphics', await p.evaluate(() => GAME.view.quality === 'low'));
    await check('title'); await p.evaluate(() => { GAME.nextSeed = 7; }); await p.tap('[data-do=new]'); await screenIs(p, 'pack'); await check('pack'); await p.tap('[data-do=start]'); await until(p, () => GAME.mode === 'ride'); await wait(p, 400); await check('ride');
    // two thumbs
    const bar = await p.locator('#touch .bar').boundingBox(), gas = await p.locator('#touch .gas').boundingBox(), brk = await p.locator('#touch .brake').boundingBox(), mx = bar.x + bar.width / 2, my = bar.y + bar.height / 2, G = [gas.x + gas.width / 2, gas.y + gas.height / 2, 2];
    await T('touchStart', [G]); await wait(p, 3000); const a = await bikeAt(p); await T('touchStart', [G, [mx, my, 1]]); await T('touchMove', [G, [mx + 60, my, 1]]); await wait(p, 700); const b = await bikeAt(p); await T('touchEnd', []); await wait(p, 700); const d = await bikeAt(p); await T('touchStart', [[brk.x + brk.width / 2, brk.y + brk.height / 2, 3]]); await until(p, v => GAME.bike.speed * 3.6 < v, a.v - 25.5, 6000); const e = await bikeAt(p); await T('touchEnd', []);
    if (!(a.v > 20 && b.lean > 0.08 && Math.abs(d.lean) < Math.abs(b.lean) && e.v < a.v - 25)) ctl.push(`${id}: ${a.v.toFixed(0)} km/h, lean ${(b.lean * 57).toFixed(0)}°, then ${(d.lean * 57).toFixed(0)}°, ${e.v.toFixed(0)} km/h after braking`);
    await p.tap('#touch [data-act=rescue]'); await wait(p, 200); if (!await p.evaluate(() => Math.abs(GAME.loc.d) < 1.5)) ctl.push(`${id}: the back-on-the-road button`);
    await p.tap('.hud [data-act=pause]'); if (!await screenIs(p, 'pause', 4000)) ctl.push(`${id}: the pause button`); await check('pause'); await p.tap('[data-do=settings]'); await check('settings'); await p.tap('[data-do=back]'); await wait(p, 400); await p.tap('[data-do=resume]'); await wait(p, 300);
    await ride(p, () => GAME.nearby()?.type === 'meet'); await check('prompt'); await p.tap('.prompt.on', { timeout: 4000 }).catch(() => ctl.push(`${id}: the stop button`)); await screenIs(p, 'scene', 9000); await wait(p, 500); await check('person'); await p.evaluate(() => { let n = 0; while (GAME.scene && n++ < 8) GAME.choose((GAME.scene.options.find(o => !o.disabled && /go|no|back/.test(o.id)) || GAME.scene.options.at(-1)).id); });
    await ride(p, () => GAME.nearby()?.type === 'stop'); await p.evaluate(() => { GAME.trip.coins = 60; GAME.trip.fuel = 40; GAME.trip.health = 50; const n = GAME.nearby(); if (n) GAME.rollTo(n); }); await screenIs(p, 'scene', 9000); await wait(p, 600); await check('stop'); await p.evaluate(() => { let n = 0; while (GAME.scene && n++ < 8) GAME.choose((GAME.scene.options.find(o => o.id === 'go') || GAME.scene.options.at(-1)).id); });
    await until(p, () => document.querySelector('.fork.on'), null, 9000); await check('fork'); await p.evaluate(() => GAME.goHome()); await screenIs(p, 'end'); await wait(p, 400); await check('postcard'); await p.tap('[data-do=scrapbook]'); await check('scrapbook'); errs.push(...g.errors); await g.ctx.close();
  }
  c.none('Everything fits on a phone and every button is big enough for a thumb', bad, `${sizes.map(s => s.join('x')).join(' and ')}, 11 screens each`); c.none('Thumbs: gas, steering, brake, back on the road, pause, stop', ctl, 'all work'); c.none('No errors in the console on a phone', errs);
}

async function look(c, X, { browser, base, shot, half }) {
  const over = [], rows = [], errs = [], g = await openGame(browser, base, { width: 960, height: 540, settings: { quality: 'high' } }), p = g.page; await startTrip(p, { seed: 7 });
  for (const region of half ? ['autumn', 'canyon', 'snow'] : ['meadow', 'pines', 'coast']) {
    await p.evaluate(async region => {
      const { Route } = await import('/src/world/route.js'), { REGIONS } = await import('/src/world/regions.js'); const road = { snow: 'snow', coast: 'sand', canyon: 'dirt', pines: 'gravel' }[region] || 'tarmac', T = GAME.trip, spec = { ...T.spec, region, road, length: 1500, twist: 0.5, hills: 0.6, trouble: ['rocks', 'sheep', 'works'], amount: 0.8, treats: { coin: 14, can: 1, tools: 1, parcel: 1, photo: 1, ramp: 1 }, stop: 'market' }; void REGIONS;
      GAME.world(new Route({ seed: 11, firstSpec: spec, makeFork: l => [{ ...spec, key: l.id * 2 + 5, stop: 'fuel' }, { ...spec, key: l.id * 2 + 6, stop: 'camp' }] })); T.leg = null; T._base = null; GAME.mode = 'ride'; GAME.screens.hide(); GAME.hud.show(false); T.weather = 'clear'; T.weatherHeld = T.spec.key; T.tick = () => []; GAME.robot.reset(); GAME.autopilot = true;
    }, region);
    for (const q of ['high', 'low']) {
      await p.evaluate(q => { GAME.setSetting('quality', q); GAME.trip.time = q === 'high' ? 17.5 : 11; }, q); const m = { calls: 0, triangles: 0 };
      const pts = q === 'high' ? [300, 1290] : [500, 1360]; for (const s of pts) { await p.evaluate(s => { const L = GAME.route.legs[0].prev || GAME.route.legs.find(l => l.id === 1) || GAME.route.legs[0], a = L.at(Math.min(s, L.length - 5), 0, {}); GAME.timeScale = 1; GAME.bike.reset({ x: a.x, z: a.z, heading: a.heading, speed: 15 }, GAME.route); GAME.robot.reset(); }, s); await until(p, () => GAME.view.ready && !GAME.view.busy, null, 6000); for (let i = 0; i < 4; i++) { await wait(p, 160); const v = await p.evaluate(() => GAME.view.info()); m.calls = Math.max(m.calls, v.calls); m.triangles = Math.max(m.triangles, v.triangles); } if (s === pts[0]) await shot(p, `${region}-${q}`); }
      if (q === 'low') { await p.evaluate(() => { GAME.trip.time = 23; }); await wait(p, 300); await shot(p, `${region}-night`); } rows.push({ region, q, ...m }); const B = X.budget[q]; if (m.calls > B[0] || m.triangles > B[1]) over.push(`${region} ${q}: ${m.calls} calls, ${(m.triangles / 1000).toFixed(0)}k triangles`);
    }
  }
  errs.push(...g.errors); const w = (q, k) => rows.filter(r => r.q === q).reduce((a, r) => (r[k] > a[k] ? r : a)); for (const q of ['high', 'low']) c.none(`Light enough to draw on ${q === 'high' ? 'High' : 'Low'} in every region`, over.filter(o => o.includes(` ${q}:`)), `most ${w(q, 'calls').calls} draw calls (${w(q, 'calls').region}), ${(w(q, 'triangles').triangles / 1000).toFixed(0)}k triangles (${w(q, 'triangles').region}); limits ${X.budget[q][0]} and ${X.budget[q][1] / 1000}k`);
  c.none('No errors in the console in any region', errs); return rows;
}

async function long(c, X, { browser, base }) {
  const g = await openGame(browser, base, { width: 480, height: 270 }), p = g.page; await startTrip(p, { seed: 21 });
  await p.evaluate(() => {                                                     // time every piece of road and ground building
    window.__slow = []; window.__legs = 0; const v = GAME.view, w = v.work.bind(v); v.work = (b, budget) => { const t = performance.now(); w(b, budget); if (budget < 100) __slow.push(performance.now() - t); }; const r = GAME.route, u = r.update.bind(r); r.update = (x, z) => { const t = performance.now(), ev = u(x, z), d = performance.now() - t; if (d > 1) __slow.push(d); for (const e of ev) if (e.type === 'legEntered') __legs++; return ev; };
  });
  const count = () => p.evaluate(async () => { GAME.timeScale = 1; await new Promise(r => setTimeout(r, 1200)); if (window.gc) { gc(); gc(); } const i = GAME.view.renderer.info; return { legs: __legs, geometries: i.memory.geometries, textures: i.memory.textures, nodes: document.querySelectorAll('*').length, heap: performance.memory.usedJSHeapSize / 1e6, live: GAME.route.legs.length, km: GAME.trip.dist / 1000 }; });
  const go = n => ride(p, n => __legs >= n, { speed: X.longSpeed, timeout: 70000, arg: n }); const t0 = Date.now(), a5 = await go(5), a = await count(), a20 = await go(20), b = await count(), grow = [];
  for (const k of ['geometries', 'textures', 'nodes', 'heap']) if (b[k] > a[k] * X.grow[k][0] + X.grow[k][1]) grow.push(`${k} ${a[k].toFixed(0)} to ${b[k].toFixed(0)}`);
  c.add('Rides 20 roads in one go', a5 && a20, `${b.km.toFixed(1)} km in ${((Date.now() - t0) / 1000).toFixed(0)} s`); c.none('Nothing piles up on a long ride', grow, `after 5 roads and after 20: ${['geometries', 'textures', 'nodes', 'heap'].map(k => `${k} ${a[k].toFixed(0)} / ${b[k].toFixed(0)}`).join(', ')} (heap in MB)`);
  const s = (await p.evaluate(() => __slow)).sort((x, y) => x - y), q = f => s[Math.floor((s.length - 1) * f)]; c.add('Building new road and ground never makes the game hang', q(0.998) < X.hitchMs, `99.8% of ${s.length} pieces under ${q(0.998).toFixed(0)} ms, slowest ${q(1).toFixed(0)} ms at ${X.longSpeed} times the speed`); c.none('No errors in the console on a long ride', g.errors); return { a, b };
}
