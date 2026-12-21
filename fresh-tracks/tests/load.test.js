// The game loads in a browser, shows the menu, makes a track in every world and rides it, with no errors.
// Also checks how heavy each world is to draw (High and Low graphics). Screenshots: tests/results/world-*.png.

import { openGame, mode, until } from './lib/browser.js';

export default async function ({ browser, base, expected, shot }) {
  const E = expected.load, checks = [], data = {};
  const add = (name, pass, detail) => checks.push({ name, pass, detail });
  const { page, ctx, errors, bootMs } = await openGame(browser, base, { width: 1280, height: 720, quality: 'high' });
  try {
    add(`Boots in under ${E.maxBootMs / 1000} s`, bootMs <= E.maxBootMs, `${(bootMs / 1000).toFixed(1)} s`);
    const title = await page.evaluate(() => ({ screen: FT.screens.name, calls: FT.view.renderer.info.render.calls, canvas: [FT.view.canvas.width, FT.view.canvas.height] }));
    add('The menu shows over a 3D scene', title.screen === 'title' && title.calls > 0, `screen "${title.screen}", ${title.calls} draw calls`);
    await shot(page, 'menu.png');
    for (const w of ['snow', 'neon', 'desert', 'mars']) {
      const t0 = Date.now();
      await page.evaluate(w => { FT.last.world = w; FT.last.kind = 'mix'; FT.makeNew(); }, w);
      await mode(page, 'preview', 60000);
      const makeMs = Date.now() - t0;
      const code = await page.evaluate(() => FT.made.track.code);
      await page.evaluate(() => { FT.startSession(); });
      await until(page, () => FT.mode === 'turn');
      await page.evaluate(() => FT.startRun());
      await mode(page, 'race', 30000);
      await page.evaluate(() => { FT.autopilot = true; });
      await page.waitForTimeout(3500);
      const r = await page.evaluate(() => ({ calls: FT.view.renderer.info.render.calls, tris: FT.view.renderer.info.render.triangles, mode: FT.mode, v: FT.bike && FT.bike.speed, t: FT.raceTime }));
      await shot(page, `world-${w}.png`);
      await page.evaluate(() => { FT.autopilot = false; FT.toMenu(); });
      data[w] = { code, makeMs, ...r };
      add(`${w}: a new track is ready to look at in under ${E.maxMakeMs / 1000} s`, makeMs <= E.maxMakeMs, `${(makeMs / 1000).toFixed(1)} s (${code}, shape + robot check + 3D world, software graphics)`);
      add(`${w}: the race starts and the bike moves`, r.mode === 'race' && r.v > 5 && r.t > 0.3, `${(r.v * 3.6).toFixed(0)} km/h after ${r.t.toFixed(1)} s of race time`);
      add(`${w}: High graphics within budget (${E.high.maxCalls} draw calls, ${E.high.maxTris / 1000}k triangles)`, r.calls <= E.high.maxCalls && r.tris <= E.high.maxTris, `${r.calls} calls, ${(r.tris / 1000).toFixed(0)}k triangles`);
    }
    add('No errors in the browser console', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
  } finally { await ctx.close(); }
  // Low graphics: the same tracks, lighter
  const low = await openGame(browser, base, { width: 1280, height: 720, quality: 'low' });
  try {
    for (const w of ['snow', 'neon', 'desert', 'mars']) {
      const code = data[w] && data[w].code;
      if (!code) continue;
      await low.page.evaluate(c => FT.loadCode(c), code);
      await mode(low.page, 'preview', 60000);
      await low.page.evaluate(() => { FT.startSession(); FT.startRun(); });
      await mode(low.page, 'race', 30000);
      await low.page.evaluate(() => { FT.autopilot = true; });
      await low.page.waitForTimeout(2500);
      const r = await low.page.evaluate(() => ({ calls: FT.view.renderer.info.render.calls, tris: FT.view.renderer.info.render.triangles, pr: FT.view.renderer.getPixelRatio() }));
      await low.page.evaluate(() => { FT.autopilot = false; FT.toMenu(); });
      const hi = data[w];
      add(`${w}: Low graphics within budget (${E.low.maxCalls} calls, ${E.low.maxTris / 1000}k triangles) and lighter than High`, r.calls <= E.low.maxCalls && r.tris <= E.low.maxTris && r.tris < hi.tris, `${r.calls} calls, ${(r.tris / 1000).toFixed(0)}k triangles (High: ${(hi.tris / 1000).toFixed(0)}k)`);
      data[w].low = r;
    }
    add('No errors with Low graphics', low.errors.length === 0, low.errors.length ? low.errors.slice(0, 3).join(' | ') : 'none');
  } finally { await low.ctx.close(); }
  // No connection to the 3D engine: the page says so instead of loading forever
  const ctx3 = await browser.newContext({ viewport: { width: 800, height: 360 } });
  try {
    const page = await ctx3.newPage();
    await page.route(/cdn\.jsdelivr\.net/, r => r.abort());
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto(base);
    const said = await page.waitForFunction(() => /could not load/i.test(document.getElementById('boot-msg').textContent), null, { timeout: 15000 }).then(() => true, () => false);
    const text = await page.$eval('#boot-msg', e => e.textContent);
    add('Without a connection to the 3D engine the page says so (no endless loading)', said, text);
  } finally { await ctx3.close(); }
  return { checks, data };
}
