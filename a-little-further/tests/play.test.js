// The real game in a real browser (software graphics), driven with real keys, mouse and fingers. Parts that can run side by side:
//   trip   title, bike, pack, ride, person, stop, fork, pause, end, saving, no storage, hidden page        phone  touch controls and layout
//   look   picture budgets and a screenshot of every region, all three levels, day and night         long   20 roads in one go: nothing may pile up
//   bike   1: choosing one of the two by keys, gamepad and finger; 2: see the bike, saves; 3: changing often     ford  water, budgets, no late shaders (ford1 = high, 2 = mid, 3 = low)     springs  fork, shock and camera on a bad road   (these three in play-round3.js)
//   level  1: changing the level both ways while riding; 2: losing the graphics card, photos              light  not too dark or white, and bike, signs and trouble stand out (light1 = high, 2 = mid, 3 = low)
import { Checks } from './lib/world.js';
import { startServer, launch, openGame, startTrip, until, screenIs, toucher, audit } from './lib/browser.js';
import { meter } from './lib/meter.js';
import { SCENES, studio, judge } from './lib/scenes.js';
import { played, wait, name, bikeAt, ride } from './lib/hands.js';
import { choose, look3d, swaps, ford, springs } from './play-round3.js';

export default async function ({ expected: E, part, shot }) {
  const c = new Checks(); if (process.env.SAY) { const add = c.add.bind(c); c.add = (...a) => { console.log(...a); return add(...a); }; } const { server, base } = await startServer(); let browser, data;
  try { browser = await launch(); data = await ({ trip, close, phone, look, level, light, long, ford, springs, bike: { bike1: choose, bike2: look3d, bike3: swaps }[part] })[part.replace(/\d/, '')](c, E.play, { browser, base, shot, half: part.endsWith('2'), nr: +part.slice(-1) }); } finally { await browser?.close(); server.close(); }
  return { checks: c.list, data: { [part.replace(/\d/, '')]: data || null } };
}
// Out of any scene with real keys: Esc is the polite way off, else Enter.
async function leaveScene(p) { for (let i = 0; i < 12 && await p.evaluate(() => GAME.screens.name === 'scene'); i++) { await wait(p, 330); await p.keyboard.press('Escape'); await wait(p, 80); if (await p.evaluate(() => GAME.screens.name === 'scene')) { await wait(p, 300); await p.keyboard.press('Enter'); } } return p.evaluate(() => !GAME.screens.name && GAME.mode === 'ride'); }

async function trip(c, X, { browser, base, shot }) {
  const g = await openGame(browser, base, { width: 480, height: 270 }), p = g.page, steps = []; const step = (n, ok) => { if (!ok) steps.push(n); return ok; };
  c.add('Starts quickly', g.bootMs < X.bootMs, `${(g.bootMs / 1000).toFixed(1)} s to the title here`); await shot(p, 'title');
  await wait(p, 400); step('title is shown', await name(p) === 'title'); await p.evaluate(() => { GAME.nextSeed = 7; }); await p.keyboard.press('Enter'); step('Enter on New trip: which bike?', await screenIs(p, 'bike', 5000)); await wait(p, 500); await shot(p, 'bike'); await p.keyboard.press('Enter'); step('Enter takes this one and opens packing', await screenIs(p, 'pack', 5000)); await wait(p, 500); await shot(p, 'pack');
  await p.keyboard.press('Enter'); step('Enter starts the trip', await until(p, () => GAME.mode === 'ride', null, 8000)); await wait(p, 300);
  await p.keyboard.down('KeyW'); await played(p, 3.5); const b = await bikeAt(p); await p.keyboard.down('KeyD'); await played(p, 0.6); const r = await bikeAt(p); await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW'); await p.keyboard.down('Space'); await until(p, v => GAME.bike.speed * 3.6 < v, b.v - 25.5, 6000); await p.keyboard.up('Space')      /* a busy computer plays in slow motion, so no fixed seconds */; const s = await bikeAt(p);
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
  c.none('A whole trip by keyboard: title, bike, pack, ride, person, stop, fork, pause', steps, 'every step works');

  // close the page in the middle and come back
  const before = await p.evaluate(() => ({ coins: GAME.trip.coins, day: GAME.trip.day, spec: GAME.trip.spec.stopName, start: GAME.trip.legStart, parts: GAME.trip.parts.join() })); await p.close();
  const g2 = await openGame(browser, base, { ctx: g.ctx }), p2 = g2.page; const can = await p2.evaluate(() => GAME.canContinue); await wait(p2, 400); await p2.keyboard.press('Enter'); await until(p2, () => GAME.mode === 'ride', null, 8000); const after = await p2.evaluate(() => ({ coins: GAME.trip.coins, day: GAME.trip.day, spec: GAME.trip.spec.stopName, start: GAME.trip.legStart, parts: GAME.trip.parts.join() }));
  c.add('Close the page and continue the same trip later', can && after.spec === before.spec && after.day === before.day && Math.abs(after.start - before.start) < 5 && after.parts === before.parts, `on the way to ${after.spec}, ${(after.start / 1000).toFixed(1)} km, ${after.coins} coins (${before.coins} when it was closed)`);
  // the rest of a trip: hidden page, quality while riding, end, another trip without reloading
  const more = []; const st2 = (n, ok) => { if (!ok) more.push(n); };
  await p2.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => window.__hid || false, configurable: true }); window.__hid = true; document.dispatchEvent(new Event('visibilitychange')); }); st2('a hidden page pauses the ride', await until(p2, () => GAME.paused, null, 3000)); await p2.evaluate(() => { window.__hid = false; GAME.resume(); });
  for (const q of ['high', 'mid', 'low']) { await p2.evaluate(q => GAME.setSetting('quality', q), q); await wait(p2, 450); } st2('graphics can be changed while riding', await p2.evaluate(() => GAME.mode === 'ride' && GAME.view.info().triangles > 5000));
  await p2.setViewportSize({ width: 700, height: 500 }); await wait(p2, 400); st2('the picture follows the window', await p2.evaluate(() => { const v = document.getElementById('view'); return Math.abs(v.width / v.height - innerWidth / innerHeight) < 0.02; }));
  await p2.evaluate(() => { GAME.trip.fuel = 0; GAME.trip.health = 60; }); st2('a dry tank brings help, not a wall', await screenIs(p2, 'scene', 15000)); await wait(p2, 500); await p2.keyboard.press('Digit1'); await wait(p2, 500); st2('and off you go again', await leaveScene(p2) && await p2.evaluate(() => GAME.trip.fuel > 5 || GAME.trip.over));
  await wait(p2, 300); await p2.keyboard.press('Escape'); await screenIs(p2, 'pause', 4000); await p2.click('[data-do=home]'); await p2.click('[data-do=home]'); st2('call it a day gives the postcard', await screenIs(p2, 'end', 8000)); await wait(p2, 900); await shot(p2, 'postcard'); st2('the postcard has a photo and a distance', await p2.evaluate(() => !!document.querySelector('.shot img') && /\d/.test(document.querySelector('.big').textContent)));
  await p2.click('.endbtns [data-do=new]'); await screenIs(p2, 'bike', 5000); await wait(p2, 500); await p2.click('[data-do=topack]'); await screenIs(p2, 'pack', 5000); await wait(p2, 500); await p2.click('[data-do=start]'); st2('one more trip without reloading', await until(p2, () => GAME.mode === 'ride' && GAME.trip.dist < 30 && GAME.trip.fuel > 95, null, 8000)); st2('the kilometres are in the scrapbook', await p2.evaluate(() => GAME.meta.stats.trips === 1 && GAME.meta.stats.km > 1));
  c.none('Pause when hidden, switch graphics, resize, run dry, end, start again', more, 'every step works');

  // no storage at all, like some private windows and embedded pages
  const g3 = await openGame(browser, base, { storage: 'none', settings: null }), p3 = g3.page; await wait(p3, 400); await p3.keyboard.press('Enter'); await screenIs(p3, 'bike', 5000); await wait(p3, 500); await p3.keyboard.press('Enter'); await screenIs(p3, 'pack', 5000); await wait(p3, 500); await p3.keyboard.press('Enter'); const ok3 = await until(p3, () => GAME.mode === 'ride', null, 8000); await ride(p3, () => !!GAME.saved, { speed: 12 }); await wait(p3, 200); await p3.evaluate(() => { GAME.pause(); GAME.toTitle(); }); await wait(p3, 300);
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
    if (w === 800) c.add('A phone starts on Balanced, the middle level', await p.evaluate(() => GAME.view.quality === 'mid'), await p.evaluate(() => GAME.view.quality)); await p.evaluate(() => GAME.setSetting('quality', 'low'));      // the rest is about thumbs and layout: without a graphics chip the middle level would play in slow motion
    await check('title'); await p.evaluate(() => { GAME.nextSeed = 7; }); await p.tap('[data-do=new]'); await screenIs(p, 'bike'); await check('bike'); await p.tap(`.pick[data-v=${half ? 'transalp' : 'crf'}]`); await wait(p, 300); await p.tap('[data-do=topack]'); await screenIs(p, 'pack'); await check('pack'); await p.tap('[data-do=start]'); await until(p, () => GAME.mode === 'ride'); await wait(p, 400); await check('ride');
    // two thumbs
    const bar = await p.locator('#touch .bar').boundingBox(), gas = await p.locator('#touch .gas').boundingBox(), brk = await p.locator('#touch .brake').boundingBox(), mx = bar.x + bar.width / 2, my = bar.y + bar.height / 2, G = [gas.x + gas.width / 2, gas.y + gas.height / 2, 2];
    await T('touchStart', [G]); await played(p, 3); const a = await bikeAt(p); await T('touchStart', [G, [mx, my, 1]]); await T('touchMove', [G, [mx + 60, my, 1]]); await played(p, 0.7); const b = await bikeAt(p); await T('touchEnd', []); await played(p, 0.7); const d = await bikeAt(p); await T('touchStart', [[brk.x + brk.width / 2, brk.y + brk.height / 2, 3]]); await until(p, v => GAME.bike.speed * 3.6 < v, a.v - 25.5, 6000); const e = await bikeAt(p); await T('touchEnd', []);
    if (!(a.v > 20 && b.lean > 0.08 && Math.abs(d.lean) < Math.abs(b.lean) && e.v < a.v - 25)) ctl.push(`${id}: ${a.v.toFixed(0)} km/h, lean ${(b.lean * 57).toFixed(0)}°, then ${(d.lean * 57).toFixed(0)}°, ${e.v.toFixed(0)} km/h after braking`);
    await p.tap('#touch [data-act=rescue]'); await wait(p, 200); if (!await p.evaluate(() => Math.abs(GAME.loc.d) < 1.5)) ctl.push(`${id}: the back-on-the-road button`);
    await p.tap('.hud [data-act=pause]'); if (!await screenIs(p, 'pause', 4000)) ctl.push(`${id}: the pause button`); await check('pause'); await p.tap('[data-do=settings]'); await check('settings'); await p.tap('[data-do=back]'); await wait(p, 400); await p.tap('[data-do=look]'); await screenIs(p, 'look', 4000); await check('look'); await p.tap('[data-do=back]'); await wait(p, 400); await p.tap('[data-do=resume]'); await wait(p, 300);
    await ride(p, () => GAME.nearby()?.type === 'meet'); await check('prompt'); await p.evaluate(() => { GAME.timeScale = 0; }); await p.tap('.prompt.on', { timeout: 15000 }).catch(() => ctl.push(`${id}: the stop button`)); await p.evaluate(() => { GAME.timeScale = 1; });      /* the world waits while the finger is on its way: at 2 pictures a second the bike was past before the tap was handled */ await screenIs(p, 'scene', 9000); await wait(p, 500); await check('person'); await p.evaluate(() => { let n = 0; while (GAME.scene && n++ < 8) GAME.choose((GAME.scene.options.find(o => !o.disabled && /go|no|back/.test(o.id)) || GAME.scene.options.at(-1)).id); });
    await ride(p, () => GAME.nearby()?.type === 'stop'); await p.evaluate(() => { GAME.trip.coins = 60; GAME.trip.fuel = 40; GAME.trip.health = 50; const n = GAME.nearby(); if (n) GAME.rollTo(n); }); await screenIs(p, 'scene', 9000); await wait(p, 600); await check('stop'); await p.evaluate(() => { let n = 0; while (GAME.scene && n++ < 8) GAME.choose((GAME.scene.options.find(o => o.id === 'go') || GAME.scene.options.at(-1)).id); });
    await until(p, () => document.querySelector('.fork.on'), null, 9000); await check('fork'); await p.evaluate(() => GAME.goHome()); await screenIs(p, 'end'); await wait(p, 400); await check('postcard'); await p.tap('[data-do=scrapbook]'); await check('scrapbook'); errs.push(...g.errors); await g.ctx.close();
  }
  c.none('Everything fits on a phone and every button is big enough for a thumb', bad, `${sizes.map(s => s.join('x')).join(' and ')}, 13 screens each`); c.none('Thumbs: gas, steering, brake, back on the road, pause, stop', ctl, 'all work'); c.none('No errors in the console on a phone', errs);
}

const NAME = { high: 'Best looking', mid: 'Balanced', low: 'Smoothest' }, LEVELS = ['high', 'mid', 'low'];
// Brightness of the picture as it is now, 0..1, and a small copy to compare. Frozen: nothing moves between two of these.
const glance = p => p.evaluate(() => { GAME.draw(0); const v = GAME.view.canvas, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 64; c.height = 36; x.drawImage(v, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data, q = []; for (let i = 0; i < d.length; i += 4) q.push((d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255); return q; });
const mean = q => q.reduce((a, b) => a + b, 0) / q.length, apart = (a, b) => mean(a.map((v, i) => Math.abs(v - b[i])));
async function level(c, X, { browser, base, shot, half }) {
  const g = await openGame(browser, base, { width: 320, height: 180, settings: { quality: 'high' }, init: meter }), p = g.page, bad = [], lost = [], photos = []; await startTrip(p, { seed: 7 }); await p.evaluate(() => { GAME.trip.time = 11; GAME.trip.tick = () => []; GAME.autopilot = true; });
  // while we hold the world still, the clouds stand still too: their shade came past in the middle of a comparison (0.61 became 0.58 and back, also in older versions)
  await p.evaluate(() => { const S = GAME.view.sky, u = S.update; S.update = function (air, hills, dt, ...r) { return u.call(this, air, hills, GAME.timeScale > 0 ? dt : 0, ...r); }; });
  const still = on => p.evaluate(on => { GAME.timeScale = on ? 0 : 1; }, on), ready = () => until(p, () => GAME.view.ready && !GAME.view.hold && (GAME.timeScale > 0 || !GAME.view.busy), null, 20000), go = async q => { await p.evaluate(q => GAME.setSetting('quality', q), q); await wait(p, 200); await ready(); };       // while riding there is always something being built
  const drawn = async n => { const a = await p.evaluate(() => GAME.view.frameNo); await until(p, v => GAME.view.frameNo >= v, a + n, 25000); };                       // clouds and the like are made in slices, one per picture
  await wait(p, 2500);
  if (!half) {
  // every step up and down, on the move: the trip goes on, and a level looks the same whichever way you came
  const seen = {}; for (const q of ['high', 'mid', 'low', 'high', 'low', 'mid', 'high']) {
    const a = await bikeAt(p); await go(q); await played(p, 0.7); const b = await bikeAt(p); if (await p.evaluate(() => GAME.view.quality) !== q) bad.push(`did not become ${q}`); if (Math.hypot(b.x - a.x, b.z - a.z) < 2) bad.push(`the ride stopped when changing to ${q}`);
    const m = mean(await glance(p)); if (m < X.light.all[0] || m > X.light.all[1]) bad.push(`${q} is ${m < 0.3 ? 'dark' : 'washed out'} (${m.toFixed(2)})`);
  }
  await still(true); for (const q of ['high', 'mid', 'low', 'mid', 'high', 'low']) { await go(q); await drawn(45); const s = await glance(p); if (seen[q]) { const d = apart(seen[q], s); if (d > 0.02) bad.push(`${q} looks different the second time (${d.toFixed(3)})`); } else seen[q] = s; }
  c.none('The level can change both ways while riding, and looks the same every time', bad, 'high, mid, low and back, seven changes on the move and six standing still'); c.none('No errors in the console while changing level', g.errors); return;
  }
  // the phone takes the graphics card away (another app, a call) and gives it back; the world stands still, so before and after show the same place
  await still(true); for (const q of LEVELS) {
    await go(q); await drawn(45); const a = await glance(p), back = await p.evaluate(async () => { const e = GAME.view.renderer.getContext().getExtension('WEBGL_lose_context'); e.loseContext(); await new Promise(r => setTimeout(r, 700)); const gone = GAME.view.lost; e.restoreContext(); await new Promise(r => setTimeout(r, 1500)); return { gone, lost: GAME.view.lost }; });
    if (!back.gone || back.lost) lost.push(`${q}: ${back.gone ? 'it does not come back' : 'it does not notice'}`); await ready(); await drawn(45); const b = await glance(p), d = apart(a, b); await shot(p, `level-${q}-after-loss`); if (d > 0.03) lost.push(`${q}: the picture is not the same afterwards (${d.toFixed(3)}, brightness ${mean(a).toFixed(2)} then ${mean(b).toFixed(2)})`);
    await still(false); const m = await bikeAt(p); await played(p, 0.9); const n = await bikeAt(p); if (Math.hypot(n.x - m.x, n.z - m.z) < 2) lost.push(`${q}: the ride does not go on`); await still(true); await wait(p, 200);
  }
  c.none('Losing the graphics card for a moment does no harm on any level', lost, 'picture back within seconds, the ride goes on');
  for (const q of LEVELS) {
    // (the robot stays on: with nobody at the bars the bike rolled into a tree after the last photo, and lying down you take no pictures)
    await still(false); await go(q); await wait(p, 500); const n = await p.evaluate(() => { const T = GAME.trip, was = `${GAME.mode}${GAME.screens.name ? ', screen ' + GAME.screens.name : ''}${GAME.bike.down > 0 ? ', bike down' : ''}, ${(GAME.bike.speed * 3.6).toFixed(0)} km/h`; window.__url = null; const f = T.addPhoto; T.addPhoto = function (o) { if (o?.url) window.__url = o.url; return f.call(this, o); }; GAME.autopilot = true; GAME.takePhoto(); return was; }); await until(p, () => window.__url, null, 15000);
    const r = await p.evaluate(async () => { if (!window.__url) return null; const i = new Image(); i.src = window.__url; await i.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 48; c.height = 30; x.drawImage(i, 0, 0, 48, 30); const d = x.getImageData(0, 0, 48, 30).data; let s = 0, lo = 1, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = (d[k] * 0.2126 + d[k + 1] * 0.7152 + d[k + 2] * 0.0722) / 255; s += v; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { w: i.width, h: i.height, m: s / 1440, range: hi - lo }; });
    if (!r) photos.push(`${q}: no photo (asked while: ${n}; now ${await p.evaluate(() => `${GAME.mode}, photo clock ${(GAME.photoT || 0).toFixed(1)}`)})`); else if (r.m < X.light.all[0] || r.m > X.light.all[1] || r.range < 0.25) photos.push(`${q}: the photo is ${r.range < 0.25 ? 'one flat colour' : r.m < 0.3 ? 'dark' : 'washed out'} (${r.m.toFixed(2)})`); await until(p, () => GAME.mode === 'ride', null, 9000); await p.evaluate(() => { GAME.autopilot = true; });
  }
  c.none('Photos come out on every level', photos, 'three photos, each with a picture on it'); c.none('No errors in the console while losing the card and photographing', g.errors);
}
// A fixed set of places and hours. The numbers of the game from before the graphics round are in expected.json: things may not stand out clearly less than they did then.
async function light(c, X, { browser, base, nr }) {
  const q = LEVELS[nr - 1], g = await openGame(browser, base, { width: 480, height: 270, settings: { quality: q }, init: meter }), p = g.page, L = X.light, bad = [], dim = [], rows = []; await startTrip(p, { seed: 7 }); await p.evaluate(studio); let worst = [9, ''];
  for (const id of Object.keys(L.scenes)) {
    const s = SCENES.find(s => s.id === id), info = await p.evaluate(s => __studio.make(s), { ...s, ride: Math.min(s.ride || 0, 15) }), r = await p.evaluate(judge, s.see || null), [lo, hi] = L[L.scenes[id]]; rows.push({ id, q, ...r }); if (!info.settled) bad.push(`${id}: the world was not finished in time`);
    if (r.light < lo || r.light > hi) bad.push(`${id}: brightness ${r.light.toFixed(2)}, wanted ${lo} to ${hi}`); if (r.dark > L.dark) bad.push(`${id}: ${(r.dark * 100).toFixed(0)}% pure black`); if (r.white > L.white) bad.push(`${id}: ${(r.white * 100).toFixed(0)}% pure white`); if (r.spread < L.spread * (L.scenes[id] === 'veil' ? 0.5 : 1)) bad.push(`${id}: flat, everything about as bright (${r.spread.toFixed(2)})`);
    for (const [k, was] of Object.entries(L.before[id] || {})) { const [what, how] = k.split('.'), now = r.see[what]?.[how] || 0, f = now / was; if (f < worst[0]) worst = [f, `${id} ${k}: ${now.toFixed(0)}, was ${was}`]; if (f < L.keep && now < L.plenty) dim.push(`${id} ${k}: ${now.toFixed(0)}, was ${was}`); }
  }
  c.none(`No black, white or flat pictures on ${NAME[q]}`, bad, `${rows.length} places, brightness ${Math.min(...rows.map(r => r.light)).toFixed(2)} to ${Math.max(...rows.map(r => r.light)).toFixed(2)}`); c.none(`Bike, HONDA, signs and trouble stand out as before on ${NAME[q]}`, dim, `weakest against before: ${worst[1]}`); c.none(`No errors in the console on ${NAME[q]}`, g.errors); return null;
}
async function look(c, X, { browser, base, shot, half }) {
  const over = [], rows = [], errs = [], g = await openGame(browser, base, { width: 480, height: 270, settings: { quality: 'high' }, init: meter }), p = g.page; await startTrip(p, { seed: 7 });
  await p.evaluate(() => { const f = GAME.frame; window.__most = {}; GAME.frame = function (ms) { __meter.zero(); f.call(this, ms); const r = __meter.read(); for (const k in r) __most[k] = Math.max(__most[k] || 0, r[k]); }; });      // every pass of a picture together, counted at the door of WebGL
  for (const region of half ? ['autumn', 'canyon', 'snow'] : ['meadow', 'pines', 'coast']) {
    await p.evaluate(async region => {
      const { Route } = await import('/src/world/route.js'), { REGIONS } = await import('/src/world/regions.js'); const road = { snow: 'snow', coast: 'sand', canyon: 'dirt', pines: 'gravel' }[region] || 'tarmac', T = GAME.trip, spec = { ...T.spec, region, road, length: 1500, twist: 0.5, hills: 0.6, trouble: ['rocks', 'sheep', 'works'], amount: 0.8, treats: { coin: 14, can: 1, tools: 1, parcel: 1, photo: 1, ramp: 1 }, stop: 'market' }; void REGIONS;
      GAME.world(new Route({ seed: 11, firstSpec: spec, makeFork: l => [{ ...spec, key: l.id * 2 + 5, stop: 'fuel' }, { ...spec, key: l.id * 2 + 6, stop: 'camp' }] })); T.leg = null; T._base = null; GAME.mode = 'ride'; GAME.screens.hide(); GAME.hud.show(false); T.weather = 'clear'; T.weatherHeld = T.spec.key; T.tick = () => []; GAME.robot.reset(); GAME.autopilot = true;
    }, region);
    for (const q of ['high', 'mid', 'low']) {
      await p.evaluate(q => { GAME.setSetting('quality', q); GAME.trip.time = { high: 17.5, mid: 9, low: 11 }[q]; }, q); const m = { calls: 0, triangles: 0 };
      const pts = { high: [300, 1290], mid: [380, 1330], low: [500, 1360] }[q]; for (const s of pts) { await p.evaluate(s => { const L = GAME.route.legs[0].prev || GAME.route.legs.find(l => l.id === 1) || GAME.route.legs[0], a = L.at(Math.min(s, L.length - 5), 0, {}); GAME.timeScale = 1; GAME.bike.reset({ x: a.x, z: a.z, heading: a.heading, speed: 15 }, GAME.route); GAME.robot.reset(); }, s); await until(p, () => GAME.view.ready && !GAME.view.busy, null, 9000); await p.evaluate(() => { __most = {}; }); for (let i = 0; i < 3; i++) { await wait(p, 160); await until(p, () => __most.calls > 0, null, 8000); const v = await p.evaluate(() => __most); m.calls = Math.max(m.calls, v.calls); m.triangles = Math.max(m.triangles, v.triangles); } if (s === pts[0]) await shot(p, `${region}-${q}`); }
      if (q === 'low') { await p.evaluate(() => { GAME.trip.time = 23; }); await wait(p, 300); await shot(p, `${region}-night`); } rows.push({ region, q, ...m }); const B = X.budget[q]; if (m.calls > B[0] || m.triangles > B[1]) over.push(`${region} ${q}: ${m.calls} calls, ${(m.triangles / 1000).toFixed(0)}k triangles`);
    }
  }
  errs.push(...g.errors); const w = (q, k) => rows.filter(r => r.q === q).reduce((a, r) => (r[k] > a[k] ? r : a)); for (const q of ['high', 'mid', 'low']) c.none(`Light enough to draw on ${NAME[q]} in every region, all passes together`, over.filter(o => o.includes(` ${q}:`)), `most ${w(q, 'calls').calls} draw calls (${w(q, 'calls').region}), ${(w(q, 'triangles').triangles / 1000).toFixed(0)}k triangles (${w(q, 'triangles').region}); limits ${X.budget[q][0]} and ${X.budget[q][1] / 1000}k`);
  c.none('No errors in the console in any region', errs); return rows;
}

async function long(c, X, { browser, base }) {
  const g = await openGame(browser, base, { width: 240, height: 135 }), p = g.page; await startTrip(p, { seed: 21 });
  await p.evaluate(() => {                                                     // time every piece of road and ground building
    window.__slow = []; window.__legs = 0; const v = GAME.view, w = v.work.bind(v); v.work = (b, budget) => { const t = performance.now(); w(b, budget); if (budget < 100) __slow.push(performance.now() - t); }; const r = GAME.route, u = r.update.bind(r); r.update = (x, z) => { const t = performance.now(), ev = u(x, z), d = performance.now() - t; if (d > 1) __slow.push(d); for (const e of ev) if (e.type === 'legEntered') __legs++; return ev; };
  });
  const count = () => p.evaluate(async () => { GAME.timeScale = 1; await new Promise(r => setTimeout(r, 1200)); if (window.gc) { gc(); gc(); } const i = GAME.view.renderer.info; return { legs: __legs, geometries: i.memory.geometries, textures: i.memory.textures, nodes: document.querySelectorAll('*').length, heap: performance.memory.usedJSHeapSize / 1e6, live: GAME.route.legs.length, km: GAME.trip.dist / 1000 }; });
  const go = n => ride(p, n => __legs >= n, { speed: X.longSpeed, timeout: 140000, arg: n }); const t0 = Date.now(), a5 = await go(5), a = await count(), a20 = await go(20), b = await count(), grow = [];
  for (const k of ['geometries', 'textures', 'nodes', 'heap']) if (b[k] > a[k] * X.grow[k][0] + X.grow[k][1]) grow.push(`${k} ${a[k].toFixed(0)} to ${b[k].toFixed(0)}`);
  c.add('Rides 20 roads in one go', a5 && a20, `${b.km.toFixed(1)} km in ${((Date.now() - t0) / 1000).toFixed(0)} s`); c.none('Nothing piles up on a long ride', grow, `after 5 roads and after 20: ${['geometries', 'textures', 'nodes', 'heap'].map(k => `${k} ${a[k].toFixed(0)} / ${b[k].toFixed(0)}`).join(', ')} (heap in MB)`);
  const s = (await p.evaluate(() => __slow)).sort((x, y) => x - y), q = f => s[Math.floor((s.length - 1) * f)]; c.add('Building new road and ground never makes the game hang', q(0.998) < X.hitchMs, `99.8% of ${s.length} pieces under ${q(0.998).toFixed(0)} ms, slowest ${q(1).toFixed(0)} ms at ${X.longSpeed} times the speed`); c.none('No errors in the console on a long ride', g.errors); return { a, b };
}
