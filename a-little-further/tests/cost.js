// What the picture costs, next to the version from before.
//
//   node tests/cost.js                                       this game against the one from before round 3 (commit a636680), every level (about 25 minutes)
//   node tests/cost.js --level=mid                           one level       --part=draw,start,ride   one part
//   --game=folder  --against=folder (none = no comparing)    --size=640x360  --secs=45 (length of the ride)
// Let nothing else run beside it: times go wrong in a crowd. Exit code 1 = over a limit: calls and triangles (play.budget), or drawing time against the other game
//   (play.time in expected.json: all roads together, and all fords together, no more than so many times as long; the same roads, hour, weather and size for both, drawn in turns).
//
// What it can tell, exactly the same on every machine: draw calls, triangles and passes over ALL passes together (counted at the door of WebGL), memory
//   for textures, models and picture buffers, how many shaders are made, and whether any is made while riding.
// What it can tell roughly: start-up time, split up (also with the processor slowed 4 times, about a cheap phone), and stutters in the game's own work.
// What it can NOT tell: frames per second on a real device. There is no graphics chip here; the processor draws every pixel. "Drawing time against before" says how
//   much more there is to work out per picture, and leans hard on pixels (shadows, ambient occlusion, bloom), which a real chip does many at once. A real
//   chip can also have limits of its own (memory speed, heat) that nothing here shows. Only a ride on a real phone answers that.
import fs from 'fs';
import path from 'path';
import { startServer, launch, openGame, startTrip, ROOT } from './lib/browser.js';
import { meter } from './lib/meter.js';
import { SCENES, studio } from './lib/scenes.js';

const args = process.argv.slice(2), opt = (n, d) => { const a = args.find(a => a.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const [W, H] = opt('size', '640x360').split('x').map(Number), secs = +opt('secs', 45), parts = opt('part', 'draw,start,ride').split(','), against = opt('against', '/tmp/claude-0/s/589699362169/scratchpad/before3/game'), { budget, time: TIME } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/expected.json'))).play;
const games = [['now', path.resolve(opt('game', ROOT))]]; if (against !== 'none' && fs.existsSync(against)) games.push(['before', path.resolve(against)]);
const has = g => (/'mid'/.test(fs.readFileSync(path.join(g, 'src/render/view.js'), 'utf8')) ? ['high', 'mid', 'low'] : ['high', 'low']), want = opt('level', 'high,mid,low').split(','), res = {};
const PICK = ['meadow', 'pines', 'autumn', 'canyon', 'night', 'rain', 'slide', 'stop-market', 'bend-signs', 'rain-gravel', 'rain-night', 'ford', 'ford-in'].map(id => SCENES.find(s => s.id === id)), q = (a, f) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * f)] ?? 0;

// ---- every pass of a set of pictures, and the time of drawing one picture over and over, waiting until it is really there. All games open beside each other and
//      taking turns, three pictures at a time, so a slow moment of the computer hits them alike. ms = the middle of all of them.
async function draw(browser, bases, level) {
  const G = []; for (const [name, base] of bases) { const g = await openGame(browser, base, { width: W, height: H, settings: { quality: level }, init: meter }); await startTrip(g.page, { seed: 7 }); await g.page.evaluate(studio); G.push({ name, g, rows: [] }); }
  for (const s of PICK) {
    for (const o of G) { await o.g.page.evaluate(s => __studio.make(s), s); o.cost = await o.g.page.evaluate(() => { const a = []; for (let i = 0; i < 4; i++) { __meter.zero(); __studio.draw(1 / 60); a.push(__meter.read()); } return a.sort((x, y) => y.calls - x.calls)[0]; }); o.t = [];      // the busiest of four: mid draws the mirror in the water every second picture
      }
    for (let r = 0; r < 6; r++) for (const o of G) o.t.push(...await o.g.page.evaluate(() => { const G = GAME.view.renderer.getContext(), one = new Uint8Array(4), t = []; for (let i = 0; i < 4; i++) { const a = performance.now(); __studio.draw(1 / 60); G.readPixels(0, 0, 1, 1, G.RGBA, G.UNSIGNED_BYTE, one); if (i) t.push(performance.now() - a); } return t; }));
    for (const o of G) o.rows.push({ id: s.id, ...o.cost, ms: q(o.t, 0.5) });
  }
  // and in front of a ford: what the picture helper wins by turning down depth and water
  const me = G.find(o => o.name === 'now'), saves = {}; if (level !== 'low') { const p = me.g.page; await p.evaluate(s => __studio.make(s), PICK.find(s => s.id === 'ford')); const kinds = { everything: [1, 1], 'half the depth': [0.4, 1], 'no depth': [0, 1], 'half the water': [1, 0.5], 'no water': [1, 0], neither: [0, 0] }, T = {}; for (let r = 0; r < 5; r++) for (const k in kinds) (T[k] ||= []).push(...await p.evaluate(([d, w]) => { const V = GAME.view, G = V.renderer.getContext(), one = new Uint8Array(4), t = []; V.setDepth(d); V.setWater(w); for (let i = 0; i < 6; i++) { const a = performance.now(); __studio.draw(1 / 60); G.readPixels(0, 0, 1, 1, G.RGBA, G.UNSIGNED_BYTE, one); if (i > 1) t.push(performance.now() - a); } return t; }, kinds[k])); const mean = a => a.reduce((x, y) => x + y, 0) / a.length; for (const k in kinds) if (k !== 'everything') saves[k] = mean(T[k]) / mean(T.everything); }
  const out = {}; for (const o of G) { if (o === me) o.saves = saves; out[o.name] = { rows: o.rows, saves: o.saves, memory: await o.g.page.evaluate(() => __meter.memory()), errors: o.g.errors }; await o.g.ctx.close(); } return out;
}
// ---- starting up: the processor's time, given to the file of the game that asked for it
async function start(browser, base, level, rate) {
  let cdp; const g = await openGame(browser, base, { width: W, height: H, settings: { quality: level }, init: meter, prepare: async (page, ctx) => { cdp = await ctx.newCDPSession(page); if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); } }), p = g.page;
  await p.waitForFunction(() => !GAME.view.warm?.jobs?.length && GAME.view.ready, null, { timeout: 60000 }).catch(() => {}); const warmMs = await p.evaluate(() => performance.now()), { profile } = await cdp.send('Profiler.stop'), N = new Map(profile.nodes.map(n => [n.id, n])), by = {};
  for (const n of profile.nodes) for (const c of n.children || []) N.get(c).up = n; const src = n => { for (let x = n; x; x = x.up) { const m = /\/src\/(.+\.js)/.exec(x.callFrame.url); if (m) return m[1]; } return /\(program\)|\(idle\)|\(garbage/.test(n.callFrame.functionName) ? n.callFrame.functionName : 'browser and three.js'; };
  profile.samples.forEach((id, i) => { const k = src(N.get(id)); by[k] = (by[k] || 0) + profile.timeDeltas[i] / 1000; }); delete by['(idle)'];
  const m = await p.evaluate(() => ({ programs: __meter.programs, programMs: __meter.programMs, uploadMs: __meter.uploadMs, longest: 0 })); await g.ctx.close(); return { bootMs: g.bootMs, warmMs, ...m, by: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => [k, Math.round(v)]) };
}
// ---- riding with the clock running: stutters in the game's own work, shaders and memory that arrive late
async function ride(browser, base, level) {
  const g = await openGame(browser, base, { width: 320, height: 180, settings: { quality: level }, init: meter }), p = g.page; await p.waitForFunction(() => !GAME.view.warm?.jobs?.length, null, { timeout: 60000 }).catch(() => {}); await startTrip(p, { seed: 21 });
  await p.evaluate(() => { const F = window.__f = []; let gl = 0; const R = GAME.view.renderer, r = R.render; R.render = function (...a) { const t = performance.now(); r.apply(this, a); gl += performance.now() - t; }; const f = GAME.frame; GAME.frame = function (ms) { const t = performance.now(); gl = 0; f.call(this, ms); F.push([performance.now() - t - gl, gl, t]); }; GAME.autopilot = true; });
  await p.waitForTimeout(3000); const a = await p.evaluate(() => { __f.length = 0; return { programs: __meter.programs, ...__meter.memory() }; }); await p.waitForTimeout(secs * 1000);
  const b = await p.evaluate(() => ({ programs: __meter.programs, ...__meter.memory(), f: __f, level: GAME.view.quality, dist: GAME.trip.dist, errors: 0 })); await g.ctx.close(); const w = b.f.map(x => x[0]);
  return { level: b.level, frames: w.length, km: b.dist / 1000, own50: q(w, 0.5), own99: q(w, 0.99), ownMax: Math.max(...w), over30: w.filter(x => x > 30).length, late: b.programs - a.programs, texturesFrom: a.textures, texturesTo: b.textures, MB: b.textureMB + b.bufferMB + b.targetMB, errors: g.errors };
}
const open = []; for (const [name, dir] of games) { open.push([name, await startServer(dir), has(dir)]); res[name] = {}; }
for (const level of want) {
  const browser = await launch(), here = open.filter(o => o[2].includes(level)); for (const o of here) res[o[0]][level] = {};
  if (parts.includes('draw')) { const d = await draw(browser, here.map(o => [o[0], o[1].base]), level); for (const n in d) res[n][level].draw = d[n]; }
  for (const [name, { base }] of here) { const r = res[name][level]; if (parts.includes('start')) { r.start = await start(browser, base, level, 1); r.slow = await start(browser, base, level, 4); } if (parts.includes('ride')) r.ride = await ride(browser, base, level); } console.error(`${level} measured`); await browser.close();
}
for (const o of open) o[1].server.close(); let over = 0;
const k = n => (n / 1000).toFixed(0) + 'k', f = (n, d = 0) => n.toFixed(d);
for (const [name, L] of Object.entries(res)) for (const [level, r] of Object.entries(L)) {
  const was = res.before?.[level]; console.log(`\n== ${name}, ${level}`);
  if (r.draw) { for (const v of r.draw.rows) { const o = was?.draw?.rows.find(x => x.id === v.id); console.log(`  ${v.id.padEnd(13)} ${String(v.calls).padStart(4)} calls  ${k(v.triangles).padStart(6)} triangles  ${String(v.passes).padStart(3)} passes  ${f(v.pixels / W / H, 1).padStart(5)} screens of pixels${name === 'now' && o ? `   drawing time ${f(v.ms / o.ms, 2)} x before (${f(v.ms)} ms)` : `   ${f(v.ms)} ms in software`}`); }
    const mc = Math.max(...r.draw.rows.map(v => v.calls)), mt = Math.max(...r.draw.rows.map(v => v.triangles)), B = budget[level], m = r.draw.memory; console.log(`  most ${mc} calls, ${k(mt)} triangles; limits ${B[0]}, ${k(B[1])}${mc > B[0] || mt > B[1] ? (name === 'now' && (over = 1), '   OVER') : ''}\n  memory: ${m.textures} textures ${f(m.textureMB)} MB, models ${f(m.bufferMB)} MB, picture buffers ${f(m.targetMB)} MB (at ${W}x${H})\n  biggest: ${m.biggest.slice(0, 6).join(', ')}`); if (name === 'now' && was?.draw) for (const [where, some] of [['roads', v => !/^ford/.test(v.id)], ['fords', v => /^ford/.test(v.id)]]) { const sum = a => a.filter(some).reduce((n, v) => n + v.ms, 0), x = sum(r.draw.rows) / sum(was.draw.rows), lim = TIME[level]; if (x) console.log(`  drawing time, all ${where} together: ${f(x, 2)} x before${lim ? `, limit ${lim}${x > lim ? (over = 1, '   OVER') : ''}` : ''}`); } if (r.draw.saves && r.draw.saves.neither) console.log(`  turned down at a ford: ${Object.entries(r.draw.saves).map(([n, v]) => `${n} ${f(v * 100)}%`).join(', ')} of the time${r.draw.saves['no depth'] > 0.99 || r.draw.saves.neither > 0.97 ? (over = 1, '   SAVES NOTHING') : ''}`); for (const e of r.draw.errors) console.log(`  console: ${e}`); }
  for (const [t, s] of [['start', r.start], ['start, 4x slower', r.slow]]) if (s) console.log(`  ${t}: title after ${f(s.bootMs)} ms, all prepared after ${f(s.warmMs)} ms, ${s.programs} shaders (${f(s.programMs)} ms), handing over textures ${f(s.uploadMs)} ms\n    ${s.by.map(b => b.join(' ')).join(', ')} ms`);
  if (r.ride) { const v = r.ride; console.log(`  ride of ${f(v.km, 1)} km, ${v.frames} pictures: own work ${f(v.own50, 1)} ms, 99% under ${f(v.own99)}, longest ${f(v.ownMax)}, over 30 ms: ${v.over30}; shaders made while riding: ${v.late}; textures ${v.texturesFrom} to ${v.texturesTo}; ${f(v.MB)} MB in all${v.level !== level ? `   (went down to ${v.level} by itself)` : ''}`); for (const e of v.errors) console.log(`  console: ${e}`); }
}
process.exit(over);
