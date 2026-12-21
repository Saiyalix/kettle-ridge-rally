// Clicks through the game like players would: two riders take turns on a new track, the results, keeping the
// track, opening it again, a track code, pause / restart / back on the road, settings, a one-lap circuit.
// The robot rides each run at 8x speed (test only: FT.autopilot / FT.timeScale). Runs at 960x540, Low graphics.

import { openGame, mode, screenIs, tap, autoFinish, until } from './lib/browser.js';

export default async function ({ browser, base, shot }) {
  const checks = [];
  const add = (name, pass, detail = pass ? 'ok' : 'no') => checks.push({ name, pass, detail });
  const { page, ctx, errors } = await openGame(browser, base, { width: 960, height: 540, quality: 'low' });
  const ev = fn => page.evaluate(fn);
  const text = sel => page.$eval(sel, e => e.textContent).catch(() => '');
  let step = 'start';
  try {
    step = 'riders';
    await tap(page, '[data-act=play]');
    await screenIs(page, 'riders');
    await tap(page, '[data-act=addRider]');
    await page.fill('#rider-1', 'Sam');
    await page.waitForTimeout(100);
    const riders = await ev(() => ({ n: FT.players.length, name: FT.players[1].name, saved: localStorage.getItem('freshtracks.v1.players') || '' }));
    add('Two riders, the second one renamed and remembered', riders.n === 2 && riders.name === 'Sam' && riders.saved.includes('Sam'), `${riders.n} riders, second "${riders.name}"`);

    step = 'new track';
    await tap(page, '[data-act=toWorld]');
    await screenIs(page, 'world');
    await tap(page, '[data-act=pickWorld][data-w=desert]');
    await tap(page, '[data-act=pickKind][data-k=sprint]');
    await tap(page, '[data-act=make]', 50);
    await mode(page, 'preview', 60000);
    const pv = await ev(() => ({ code: FT.made.track.code, world: FT.made.track.world, kind: FT.made.track.kind, shown: document.querySelector('#screen .code')?.textContent || '' }));
    add('A new point-to-point desert track, its code on the preview', pv.world === 'desert' && pv.kind === 'sprint' && pv.shown.includes(pv.code), `${pv.code}`);
    await shot(page, 'flow-preview.png');

    step = 'bike pick';
    await tap(page, '[data-act=ride]');
    await screenIs(page, 'turn');
    const cards = await page.$$eval('[data-act=pickBike]', els => els.map(e => ({ id: e.dataset.b, t: e.textContent })));
    add('Rider 1 picks from the two desert bikes, one grippy and one drifty', cards.length === 2 && cards.some(c => /Grippy/.test(c.t)) && cards.some(c => /Drifty/.test(c.t)), cards.map(c => c.id).join(', '));
    const drifty = cards.find(c => /Drifty/.test(c.t))?.id;
    await tap(page, `[data-act=pickBike][data-b=${drifty}]`);
    add('The picked bike is used', await ev(() => FT.bikeFor(0)) === drifty, drifty);

    step = 'countdown';
    await tap(page, '[data-act=go]');
    await mode(page, 'countdown', 5000);
    const x0 = await ev(() => FT.bike.x);
    await mode(page, 'race', 8000);
    add('Countdown, then the race starts; the bike waits during the countdown', Math.abs(await ev(() => FT.bike.x) - x0) < 0.5);

    step = 'pause';
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowUp');
    await page.keyboard.press('Escape');
    await screenIs(page, 'pause');
    const tp = await ev(() => FT.raceTime);
    await page.waitForTimeout(800);
    add('Esc pauses and the clock stops', await ev(() => FT.paused && FT.raceTime) === tp, `clock at ${tp.toFixed(2)} s`);
    await tap(page, '[data-act=resume]');
    await page.waitForTimeout(500);
    add('Carry on: the clock runs again', await ev(() => !FT.paused && FT.raceTime) > tp);
    await shot(page, 'flow-race.png');

    step = 'restart';
    await page.keyboard.press('Escape');
    await screenIs(page, 'pause');
    await tap(page, '[data-act=restart]');
    await mode(page, 'countdown', 5000);
    add('Restart this run: back to the countdown, clock at zero', await ev(() => FT.raceTime) === 0);
    await mode(page, 'race', 8000);

    step = 'rescue';
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
    await ev(() => { const b = FT.bike, T = FT.made.track, i = b.hit.i; const d = (T.halfWidth + T.wall) / 2; b.x += T.nx[i] * d; b.z += T.nz[i] * d; b.v = 0; });
    await page.waitForTimeout(300);
    const before = await ev(() => ({ on: FT.bike.hit.onRoad, t: FT.raceTime }));
    await page.keyboard.press('r');
    await page.waitForTimeout(600);
    const after = await ev(() => ({ on: Math.abs(FT.bike.hit.d) < 1, t: FT.raceTime }));
    add('Off the road, R puts the bike back on the road; the clock keeps running', !before.on && after.on && after.t > before.t, `off road: ${!before.on}, back: ${after.on}`);

    step = 'rider 1 finish';
    await autoFinish(page);
    await screenIs(page, 'finish', 10000);
    const fin1 = await text('#screen');
    add('Rider 1 finishes: time and "Next: Sam" on the finish screen', /\d:\d\d\.\d{3}/.test(fin1) && /Next: Sam/.test(fin1), fin1.replace(/\s+/g, ' ').slice(0, 80));
    await shot(page, 'flow-finish.png');

    step = 'rider 2';
    await tap(page, '[data-act=next]');
    await screenIs(page, 'turn');
    add('Then it is Sam\'s turn', /Sam, your turn/.test(await text('#screen')));
    await tap(page, '[data-act=go]');
    await mode(page, 'race', 8000);
    add('A ghost of the fastest run so far rides along', await ev(() => FT.view.bikes.has('ghost') && FT.ref && FT.ref.kind === 'run'));
    await autoFinish(page);
    await screenIs(page, 'finish', 10000);
    await tap(page, '[data-act=next]');
    await screenIs(page, 'results');
    const res = await page.$$eval('#screen tbody tr', rs => rs.map(r => r.textContent));
    const st = await ev(() => FT.standings().map(s => s.best));
    add('Results: both riders, fastest first', res.length === 2 && st[0] <= st[1], res.map(r => r.replace(/\s+/g, ' ').trim()).join(' / '));
    await shot(page, 'flow-results.png');

    step = 'keep';
    await tap(page, '[data-act=keep]');
    const kept = await ev(() => FT.saved());
    add('Keep it: the track is saved with its best time', kept.length === 1 && kept[0].code === FT_code(pv) && kept[0].best && kept[0].best.time > 0, kept[0] ? `${kept[0].name}, best ${kept[0].best?.time?.toFixed(2)} s by ${kept[0].best?.name}` : 'not saved');
    await tap(page, '[data-act=again]');
    await screenIs(page, 'turn');
    add('Another round starts with rider 1 again', await ev(() => FT.session.turn === 0 && FT.session.round === 2));

    step = 'kept list';
    await tap(page, '[data-act=leaveSession]');
    await screenIs(page, 'title');
    await tap(page, '[data-act=saved]');
    await screenIs(page, 'saved');
    add('Kept tracks lists it', (await page.$$('#screen .saved .item')).length === 1);
    await tap(page, '[data-act=openSaved][data-i="0"]', 50);
    await mode(page, 'preview', 60000);
    add('Opening a kept track shows its record', await ev(() => FT.made.track.code) === pv.code && /Kept track\. Best/.test(await text('#screen')));
    await tap(page, '[data-act=reroll]');
    await screenIs(page, 'title');

    step = 'code';
    await tap(page, '[data-act=code]');
    await page.fill('#codein', 'hello');
    await tap(page, '[data-act=loadCode]');
    add('A wrong code gets a plain message', /not a track code/i.test(await text('#screen')));
    await page.fill('#codein', pv.code.toLowerCase());
    await tap(page, '[data-act=loadCode]', 50);
    await mode(page, 'preview', 60000);
    add('Typing the code brings back the same track', await ev(() => FT.made.track.code) === pv.code);
    await tap(page, '[data-act=reroll]');

    step = 'settings';
    await tap(page, '[data-act=settings]');
    await screenIs(page, 'settings');
    await tap(page, '[data-act=set][data-k=ghost][data-v=false]');
    await tap(page, '[data-act=set][data-k=camera][data-v="1"]');
    const set = await ev(() => ({ ghost: FT.settings.ghost, cam: FT.settings.camera, saved: JSON.parse(localStorage.getItem('freshtracks.v1.settings') || '{}') }));
    add('Settings change and are remembered (ghost off, close camera)', set.ghost === false && set.cam === 1 && set.saved.ghost === false && set.saved.camera === 1);
    await tap(page, '[data-act=menu]');

    step = 'one-lap circuit';
    await tap(page, '[data-act=play]');
    await tap(page, '[data-act=dropRider][data-i="1"]');
    await tap(page, '[data-act=toWorld]');
    await tap(page, '[data-act=pickWorld][data-w=mars]');
    await tap(page, '[data-act=pickKind][data-k=circuit]');
    await tap(page, '[data-act=pickLaps][data-n="1"]');
    await tap(page, '[data-act=make]', 50);
    await mode(page, 'preview', 60000);
    await tap(page, '[data-act=ride]');
    await tap(page, '[data-act=go]');
    await mode(page, 'race', 8000);
    add('With the ghost off, no ghost rides along; the close camera is used', await ev(() => !FT.view.bikes.has('ghost') && FT.view.chase.mode === 1));
    await autoFinish(page);
    const lap = await ev(() => ({ laps: FT.session.laps, done: FT.prog.lapTimes.length, solo: FT.players.length }));
    add('A one-lap circuit ends after one lap', lap.laps === 1 && lap.done === 1, `${lap.done} lap(s) done`);
    await screenIs(page, 'finish', 10000);
    add('Riding alone: "Ride again" on the finish screen', /Ride again/.test(await text('#screen')));
    await tap(page, '[data-act=again]');
    await screenIs(page, 'turn');
    await tap(page, '[data-act=leaveSession]');
  } catch (e) {
    add(`The flow got through "${step}"`, false, String(e.message || e).split('\n')[0]);
  } finally {
    add('No errors in the browser console', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
    await ctx.close();
  }
  return { checks };
}

const FT_code = pv => pv.code;
