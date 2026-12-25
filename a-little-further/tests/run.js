#!/usr/bin/env node
/*
  A Little Further, test kit. Prints PASS / FAIL per check.

    node tests/run.js                   everything, side by side (about 4 minutes; play:long first and alone, it measures time)
    node tests/run.js ride trips        only these: route, ride, roadside, trips, folder (no browser) and play (browser)
    node tests/run.js play:phone1       one part of play: trip, close, phone1, phone2, look1, look2, level1, level2, light1, light2, light3, bike1, bike2, bike3, ford1, ford2, ford3, springs, long
    --jobs 2                            how many run at the same time (normally 4)

  Results: tests/results/report.md, results.json and screenshots.
  FAIL blocks. KNOWN = fails, but listed in expected.json "knownIssues" (name: reason); stays visible, does not block. Exit code 1 if anything is FAIL.
*/
import fs from 'fs';
import path from 'path';
import { fork } from 'child_process';
import { fileURLToPath } from 'url';

const FILE = fileURLToPath(import.meta.url), HERE = path.dirname(FILE), OUT = path.join(HERE, 'results'), expected = JSON.parse(fs.readFileSync(path.join(HERE, 'expected.json'), 'utf8'));
const PIECES = { route: [0, 1], ride: [0], roadside: [0], trips: [0, 1, 2], play: ['trip', 'close', 'phone1', 'phone2', 'look1', 'look2', 'level1', 'level2', 'light1', 'light2', 'light3', 'bike1', 'bike2', 'bike3', 'ford1', 'ford2', 'ford3', 'springs', 'long'], folder: [0] };

if (process.argv[2] === '--piece') {                          // a child: one piece of one test
  const [name, i] = process.argv[3].split(':'), part = name === 'play' ? i : +i, shot = (page, n) => page.screenshot({ path: path.join(OUT, `${n}.png`) }).catch(() => {});
  let res; try { res = await (await import(`./${name}.test.js`)).default({ expected, part, parts: PIECES[name].length, shot }); } catch (e) { res = { checks: [{ name: `${name}${PIECES[name].length > 1 ? ` (${i})` : ''} ran to the end`, pass: false, detail: String(e && e.message || e).split('\n')[0].slice(0, 300) }], data: null }; }
  process.send(res, () => process.exit(0));
} else await main();

async function main() {
  const args = process.argv.slice(2), at = args.indexOf('--jobs'), jobs = at >= 0 ? +args.splice(at, 2)[1] || 4 : 4; const bad = args.filter(a => !PIECES[a.split(':')[0]] || a.includes(':') && !PIECES[a.split(':')[0]].map(String).includes(a.split(':')[1]));
  if (bad.length) { console.error(`Unknown: ${bad.join(', ')}. Pick from ${Object.keys(PIECES).join(', ')}, or play:${PIECES.play.join(', play:')}`); process.exit(2); }
  const want = (args.length ? args : Object.keys(PIECES)).flatMap(a => (a.includes(':') ? [a] : PIECES[a].map(i => `${a}:${i}`))), play = q => q.startsWith('play');
  const queue = [...new Set(want)].sort((a, b) => play(b) - play(a)), t0 = Date.now(), got = {}; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); console.log(`${queue.length} pieces, ${jobs} at a time`);
  const one = piece => new Promise(done => { const t = Date.now(), k = fork(FILE, ['--piece', piece]); let r = null, stop; const clock = () => { clearTimeout(stop); stop = setTimeout(() => { r = { checks: [{ name: `${piece} finished in time`, pass: false, detail: 'stopped after 6 minutes' }] }; k.kill('SIGKILL'); }, 360000); }; clock(); k.on('message', m => { if (m.slot) clock(); else r = m; });      /* the clock starts again when we begin to wait for a free browser (3 minutes at most) and when we get it */ k.on('exit', () => { clearTimeout(stop); got[piece] = { ...(r || { checks: [{ name: `${piece} ran to the end`, pass: false, detail: 'it crashed' }] }), seconds: (Date.now() - t) / 1000 }; console.log(`  ${piece} done in ${got[piece].seconds.toFixed(0)} s`); done(); }); });
  // play:long measures milliseconds, so it gets the computer to itself. With others beside it it measured them, not the game (23 ms alone, 47 ms in a crowd).
  if (queue.includes('play:long')) await one(queue.splice(queue.indexOf('play:long'), 1)[0]);
  await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => { while (queue.length) await one(queue.shift()); }));

  // pieces of one test together again: a check that ran in several pieces passes only if it passed in all
  const tests = {}, data = {}; for (const name of Object.keys(PIECES)) { const parts = PIECES[name].map(i => got[`${name}:${i}`]).filter(Boolean); if (!parts.length) continue; const m = new Map(); for (const p of parts) for (const c of p.checks) { const h = m.get(c.name); if (!h) m.set(c.name, { ...c }); else { if (!c.pass || c.detail !== h.detail) h.detail = !c.pass && h.pass ? c.detail : c.pass && !h.pass ? h.detail : [h.detail, c.detail].filter(Boolean).join(' / '); h.pass &&= c.pass; } } data[name] = parts.map(p => p.data).filter(Boolean); if (name === 'trips' && data.trips.length) { const f = (await import('./trips.test.js')).finish(data.trips, expected); for (const c of f.checks) m.set(c.name, c); } tests[name] = { checks: [...m.values()], seconds: Math.max(...parts.map(p => p.seconds)) }; }
  const all = Object.values(tests).flatMap(t => t.checks); for (const c of all) { const k = expected.knownIssues[c.name]; c.status = c.pass ? 'PASS' : k ? 'KNOWN' : 'FAIL'; if (k) c.detail += c.pass ? ' (listed as known but passes now: take it out of expected.json)' : ` (known: ${k})`; }
  const n = s => all.filter(c => c.status === s).length, verdict = n('FAIL') ? 'FAIL' : 'PASS', secs = ((Date.now() - t0) / 1000).toFixed(0), L = [`# A Little Further, test report: ${verdict}`, '', `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC, ${n('PASS')} pass, ${n('FAIL')} fail, ${n('KNOWN')} known, ${secs} s`, ''];
  for (const [name, t] of Object.entries(tests)) { console.log(`\n${name}`); L.push(`## ${name} (${t.seconds.toFixed(0)} s)`, '', '| | Check | Measured |', '|---|---|---|'); for (const c of t.checks) { console.log(`  ${c.status.padEnd(5)} ${c.name}${c.detail ? `: ${c.detail}` : ''}`); L.push(`| ${c.status} | ${c.name} | ${c.detail.replace(/\|/g, '/')} |`); } L.push(''); }
  const f = (v, d = 1) => (v == null ? '-' : v.toFixed(d)); if (data.ride?.[0]) { L.push('## How it rides', '', '| Ground | Top km/h | 0-80 s | Brake 80-0 m | Lean ° | Full lean after s | Slide ° | Straight again after s |', '|---|---|---|---|---|---|---|---|'); for (const r of data.ride[0]) L.push(`| ${r.surface} | ${f(r.top, 0)} | ${f(r.to80)} | ${f(r.brake80, 0)} | ${f(r.lean, 0)} | ${f(r.answer, 2)} | ${f(r.slide, 0)} | ${f(r.straight, 2)} |`); L.push(''); }
  if (data.trips?.length) { L.push('## Robot trips', '', '| Seed | Rider | km | Minutes | Riding | Ended by | Falls | Ran dry | Stops and people | Parts | Days |', '|---|---|---|---|---|---|---|---|---|---|---|'); for (const t of data.trips.flatMap(d => d.trips).sort((a, b) => a.seed - b.seed)) L.push(`| ${t.seed} | ${t.careful ? 'ordinary' : 'careless'} | ${f(t.km)} | ${f(t.minutes, 0)} | ${f(t.share * 100, 0)}% | ${t.over} | ${t.falls} | ${t.dry} | ${t.scenes} | ${t.parts} | ${t.days} |`); L.push(''); }
  const look = (data.play || []).flatMap(d => d.look || []); if (look.length) { L.push('## Drawing', '', '| Region | Graphics | Draw calls | Triangles |', '|---|---|---|---|'); for (const r of look) L.push(`| ${r.region} | ${r.q} | ${r.calls} | ${(r.triangles / 1000).toFixed(0)}k |`); L.push(''); }
  fs.writeFileSync(path.join(OUT, 'report.md'), L.join('\n') + '\n'); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ verdict, tests, data }, null, 1)); console.log(`\n${verdict}: ${n('PASS')} pass, ${n('FAIL')} fail, ${n('KNOWN')} known, ${secs} s. Report: tests/results/report.md`); process.exit(n('FAIL') ? 1 : 0);
}
