#!/usr/bin/env node
/*
  Fresh Tracks QA test kit. Prints PASS / FAIL per check.

    node tests/run.js                 everything (about 3 minutes)
    node tests/run.js tracks ride     only these: tracks, ride, bots (Node only, seconds) and load, flow, mobile (browser)

  Results: tests/results/report.md (also printed), results.json and screenshots.
  Status: PASS, FAIL, or KNOWN (fails, but listed in expected.json "knownIssues": does not block, stays visible).
  Exit code 1 if anything is FAIL.
*/
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ALL = ['tracks', 'ride', 'bots', 'load', 'flow', 'mobile'];
const BROWSER = new Set(['load', 'flow', 'mobile']);
const args = process.argv.slice(2);
const picked = args.filter(a => ALL.includes(a));
const unknown = args.filter(a => !ALL.includes(a) && !a.startsWith('--'));
if (unknown.length) { console.error(`Unknown test(s): ${unknown.join(', ')}. Pick from: ${ALL.join(', ')}`); process.exit(2); }
const which = picked.length ? picked : ALL;
const expected = JSON.parse(fs.readFileSync(path.join(HERE, 'expected.json'), 'utf8'));
const OUT = path.join(HERE, 'results');

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, f), { force: true, recursive: true });
let browser = null, server = null, base = null;
if (which.some(n => BROWSER.has(n))) {
  const lib = await import('./lib/browser.js');
  ({ server, base } = await lib.startServer());
  try { browser = await lib.launch(); } catch (e) { console.error(String(e.message || e)); }
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });
const sections = [], data = {};
const t0 = Date.now();
for (const name of which) {
  const t = Date.now();
  process.stdout.write(`running ${name}…\n`);
  let checks;
  try {
    if (BROWSER.has(name) && !browser) throw new Error('no browser in this session (Playwright + Chromium needed)');
    const mod = await import(`./${name}.test.js`);
    const res = await mod.default({ browser, base, expected, shot });
    checks = res.checks; data[name] = res.data;
  } catch (e) {
    checks = [{ name: `${name} test ran`, pass: false, detail: String(e && e.message || e).split('\n')[0] }];
  }
  for (const c of checks) {
    const known = expected.knownIssues && expected.knownIssues[c.name];
    c.status = c.pass ? 'PASS' : known ? 'KNOWN' : 'FAIL';
    if (c.pass && known) c.detail += ' (listed as a known issue but passes now: take it out of expected.json)';
    if (known && !c.pass) c.detail += ` (known issue: ${known})`;
    if (c.status !== 'PASS') process.stdout.write(`  ${c.status} ${c.name}: ${c.detail}\n`);
  }
  sections.push({ name, checks, seconds: (Date.now() - t) / 1000 });
}
if (browser) await browser.close();
if (server) server.close();

const all = sections.flatMap(s => s.checks);
const n = st => all.filter(c => c.status === st).length;
const verdict = n('FAIL') ? 'FAIL' : 'PASS';
const L = [`# Fresh Tracks QA report: ${verdict}`, '',
  `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${n('PASS')} pass · ${n('FAIL')} fail · ${n('KNOWN')} known · ${((Date.now() - t0) / 1000).toFixed(0)} s`, ''];
for (const s of sections) {
  L.push(`## ${s.name} (${s.seconds.toFixed(0)} s)`, '', '| | Check | Result |', '|---|---|---|');
  for (const c of s.checks) L.push(`| ${c.status} | ${c.name} | ${String(c.detail).replace(/\|/g, '/')} |`);
  L.push('');
}
if (data.ride) {
  L.push('## Bikes on the skid pad', '', '| Bike | Style | Top km/h | 0–100 s | Brake 100–0 m | Held slide ° (full gas / lifted) | Letting go s | Turn radius m | Wall: speed kept |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of data.ride) L.push(`| ${r.name} | ${r.style} | ${r.top.toFixed(0)} | ${r.to100.toFixed(2)} | ${r.brake.toFixed(0)} | ${r.held.toFixed(1)} / ${r.lift.toFixed(1)} | ${r.back.toFixed(2)} | ${r.R.toFixed(1)} | ${(r.wall * 100).toFixed(0)}% |`);
  L.push('');
}
if (data.bots) {
  const g = {};
  for (const r of data.bots) { const k = `${r.world} ${r.kind} / ${r.bike}`; (g[k] = g[k] || []).push(r); }
  L.push('## Robot rides', '', '| World / bike | Rides | Finished | Avg time s | Avg km/h | Top km/h | Jumps | Wall touches (max) |', '|---|---|---|---|---|---|---|---|');
  for (const [k, a] of Object.entries(g)) {
    const fin = a.filter(r => r.finished), avg = f => fin.reduce((s, r) => s + f(r), 0) / Math.max(1, fin.length);
    L.push(`| ${k} | ${a.length} | ${fin.length} | ${avg(r => r.time).toFixed(1)} | ${avg(r => r.kmh).toFixed(0)} | ${Math.max(...a.map(r => r.top)).toFixed(0)} | ${avg(r => r.jumps).toFixed(1)} | ${Math.max(...a.map(r => r.walls))} |`);
  }
  L.push('');
}
if (data.tracks) {
  L.push('## Generated tracks', '', '| World / kind | Make ms (avg / max) | Length m | Corners | Hairpins | Jumps | Closest gap m | Ground under road m |', '|---|---|---|---|---|---|---|---|');
  for (const r of data.tracks) L.push(`| ${r.key} | ${r.avgMs.toFixed(0)} / ${r.maxMs.toFixed(0)} | ${r.len[0]}–${r.len[1]} | ${r.corners.toFixed(1)} | ${r.hairpins.toFixed(1)} | ${r.jumps.toFixed(1)} | ${r.gap.toFixed(1)} | ${r.ground.toFixed(2)} |`);
  L.push('');
}
fs.writeFileSync(path.join(OUT, 'report.md'), L.join('\n') + '\n');
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ verdict, sections, data: { ...data, bots: undefined } }, null, 1));
process.stdout.write(`\n${verdict}: ${n('PASS')} pass, ${n('FAIL')} fail, ${n('KNOWN')} known (${((Date.now() - t0) / 1000).toFixed(0)} s). Report: tests/results/report.md\n`);
process.exit(n('FAIL') ? 1 : 0);
