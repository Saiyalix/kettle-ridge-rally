// A phone held sideways (800x360, touch): every screen fits, every button can be reached, is big enough to hit
// with a thumb and doesn't overlap another; in a race the touch controls are there, don't cover the HUD,
// and actually ride the bike. Screenshots: tests/results/phone-*.png.

import { openGame, mode, screenIs, tap, autoFinish } from './lib/browser.js';

export default async function ({ browser, base, expected, shot }) {
  const E = expected.mobile, checks = [];
  const add = (name, pass, detail = pass ? 'ok' : 'no') => checks.push({ name, pass, detail });
  const { page, ctx, errors } = await openGame(browser, base, { width: E.width, height: E.height, touch: true, quality: 'low' });
  const look = async name => {
    const r = await page.evaluate(([minPx]) => {
      const W = innerWidth, H = innerHeight;
      const shown = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden'; };
      const els = [...document.querySelectorAll('#screen button, #screen input, #screen [data-act]')].filter(shown);
      const uniq = [...new Set(els)].filter(e => !els.some(o => o !== e && o.contains(e)));     // the outermost tappable thing
      const out = { n: uniq.length, small: [], off: [], overlap: [], clipped: [] };
      const boxes = [];
      for (const el of uniq) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const b = el.getBoundingClientRect();
        const label = (el.textContent || el.getAttribute('aria-label') || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 24);
        if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1) out.off.push(label);
        if (el.type !== 'range' && (b.height < minPx || b.width < minPx)) out.small.push(`${label} ${b.width.toFixed(0)}x${b.height.toFixed(0)}`);
        if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 2) out.clipped.push(label);
      }
      const top = document.querySelector('#screen');
      top.querySelectorAll('*').forEach(e => { if (e.scrollTop) e.scrollTop = 0; });
      for (const el of uniq) boxes.push([el, el.getBoundingClientRect()]);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const [, a] = boxes[i], [, b] = boxes[j];
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) out.overlap.push(`${(boxes[i][0].textContent || boxes[i][0].id).trim().slice(0, 14)} / ${(boxes[j][0].textContent || boxes[j][0].id).trim().slice(0, 14)}`);
      }
      return out;
    }, [E.minTargetPx]);
    await shot(page, `phone-${name}.png`);
    const bad = [...r.off.map(x => `off screen: ${x}`), ...r.small.map(x => `small: ${x}`), ...r.overlap.map(x => `overlap: ${x}`), ...r.clipped.map(x => `label cut off: ${x}`)];
    add(`${name}: all ${r.n} buttons reachable, at least ${E.minTargetPx} px, none overlapping`, bad.length === 0 && r.n > 0, bad.length ? bad.slice(0, 4).join('; ') : `${r.n} checked`);
  };
  let step = 'start';
  try {
    step = 'title'; await look('title');
    step = 'riders'; await tap(page, '[data-act=play]'); await tap(page, '[data-act=addRider]'); await tap(page, '[data-act=addRider]'); await look('riders');
    step = 'world'; await tap(page, '[data-act=toWorld]'); await tap(page, '[data-act=pickWorld][data-w=neon]'); await tap(page, '[data-act=pickKind][data-k=circuit]'); await look('world');
    step = 'preview'; await tap(page, '[data-act=make]', 50); await mode(page, 'preview', 60000); await page.waitForTimeout(300); await look('preview');
    step = 'turn'; await tap(page, '[data-act=ride]'); await screenIs(page, 'turn'); await look('turn');
    step = 'race';
    await tap(page, '[data-act=go]');
    await mode(page, 'race', 8000);
    await page.waitForTimeout(400);
    const hud = await page.evaluate(([minPx, minTap]) => {
      const box = id => { const e = document.querySelector(id); if (!e || e.closest('[hidden]')) return null; const b = e.getBoundingClientRect(); return b.width > 0 ? b : null; };
      const controls = { 'steer left': box('#steerpad .l'), 'steer right': box('#steerpad .r'), brake: box('#brake'), gas: box('#gas'), pause: box('#h-pause') };
      const hudEls = { time: box('#h-time'), speed: box('#h-speed'), map: box('#h-map'), rider: box('#h-name'), lap: box('#h-lap'), best: box('#h-best'), bar: box('#h-bar') };
      const out = { missing: [], small: [], overlap: [], off: [] };
      const W = innerWidth, H = innerHeight;
      for (const [k, b] of Object.entries(controls)) {
        if (!b) { out.missing.push(k); continue; }
        const need = k === 'pause' ? minTap : minPx;
        if (b.width < need || b.height < need) out.small.push(`${k} ${b.width.toFixed(0)}x${b.height.toFixed(0)}`);
        if (b.left < 0 || b.top < 0 || b.right > W || b.bottom > H) out.off.push(k);
      }
      const all = [...Object.entries(controls), ...Object.entries(hudEls)].filter(([, b]) => b);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        if (i >= Object.keys(controls).length && j >= Object.keys(controls).length) continue;   // HUD against HUD is ui's call
        const a = all[i][1], b = all[j][1];
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) out.overlap.push(`${all[i][0]} / ${all[j][0]}`);
      }
      return out;
    }, [E.minControlPx, E.minTargetPx]);
    await shot(page, 'phone-race.png');
    const bad = [...hud.missing.map(x => `missing: ${x}`), ...hud.small.map(x => `small: ${x}`), ...hud.off.map(x => `off screen: ${x}`), ...hud.overlap.map(x => `overlap: ${x}`)];
    add(`race: touch controls on screen (steer, gas, brake at least ${E.minControlPx} px, pause ${E.minTargetPx} px), not covering each other or the HUD`, bad.length === 0, bad.length ? bad.join('; ') : 'steer left/right, brake, gas, pause');

    step = 'touch riding';
    const cdp = await ctx.newCDPSession(page);
    const centre = async sel => page.$eval(sel, e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const gas = await centre('#gas'), right = await centre('#steerpad .r');
    const v0 = await page.evaluate(() => FT.bike.v);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gas.x, y: gas.y, id: 1 }] });
    await page.waitForTimeout(1500);
    const v1 = await page.evaluate(() => FT.bike.v);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gas.x, y: gas.y, id: 1 }, { x: right.x, y: right.y, id: 2 }] });
    await page.waitForTimeout(400);
    const s1 = await page.evaluate(() => FT.bike.steer);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });     // both thumbs off
    await page.waitForTimeout(400);
    const s2 = await page.evaluate(() => FT.bike.steer);
    add('Holding GAS rides, the right half of the steer pad steers right, letting go centres', v1 > v0 + 5 && s1 > 0.6 && Math.abs(s2) < 0.1, `speed ${(v0 * 3.6).toFixed(0)} → ${(v1 * 3.6).toFixed(0)} km/h, steer ${s1.toFixed(2)} then ${s2.toFixed(2)}`);

    step = 'pause';
    await page.tap('#h-pause');
    await screenIs(page, 'pause', 5000);
    add('The pause button pauses', await page.evaluate(() => FT.paused));
    await look('pause');
    await tap(page, '[data-act=resume]');
    step = 'finish';
    await autoFinish(page);
    await screenIs(page, 'finish', 10000);
    await look('finish');
    add('No touch controls over the finish screen', await page.evaluate(() => document.getElementById('touch').hidden));
    step = 'results';
    await page.evaluate(() => { FT.session.turn = FT.players.length - 1; });
    await tap(page, '[data-act=next]');
    await screenIs(page, 'results');
    await look('results');
    await tap(page, '[data-act=keep]');
    step = 'saved'; await tap(page, '[data-act=menu]'); await tap(page, '[data-act=saved]'); await look('saved');
    step = 'code'; await tap(page, '[data-act=menu]'); await tap(page, '[data-act=code]'); await look('code');
    step = 'settings'; await tap(page, '[data-act=menu]'); await tap(page, '[data-act=settings]'); await look('settings');
  } catch (e) {
    add(`The phone run got through "${step}"`, false, String(e.message || e).split('\n')[0]);
  } finally {
    add('No errors in the browser console', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
    await ctx.close();
  }
  return { checks };
}
