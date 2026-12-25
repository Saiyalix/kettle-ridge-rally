// Browser helpers for the test kit: a tiny web server for the game folder, Chromium with software graphics, and a page with the game booted.
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

export function startServer(root = ROOT) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let u = decodeURIComponent(req.url.split('?')[0]); if (u === '/') u = '/index.html';
      const p = path.join(root, u); if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(d); });
    }).listen(0, () => resolve({ server, base: `http://localhost:${server.address().port}/index.html` }));
  });
}

function playwright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { /* maybe installed globally */ }
  try { return createRequire(path.join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright'); } catch { throw new Error('Playwright is not installed in this session'); }
}
// At most 3 test browsers at a time on this machine, whoever starts them: every pixel is drawn by the processor, so more of them only make each other time out.
// A slot is a small file with the number of the process that holds it. It comes free when the browser closes or that process is gone, however it ended.
// Nobody waits longer than 3 minutes: after that we go ahead without a slot, so this can slow a test down but never stop it. BROWSER_SLOTS=0 switches it off.
const SLOTS = +(process.env.BROWSER_SLOTS ?? 3), SLOT_DIR = path.join(os.tmpdir(), 'a-little-further-browsers'), WAIT = 180000, held = new Set();
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const inUse = f => { try { const age = Date.now() - fs.statSync(f).mtimeMs, pid = parseInt(fs.readFileSync(f, 'utf8'), 10); return pid ? alive(pid) && age < 45 * 60000 : age < 5000; } catch { return false; } };      // no number yet = being written right now
function takeSlot() {
  for (let i = 0; i < SLOTS; i++) {
    const f = path.join(SLOT_DIR, `slot-${i}`);
    if (fs.existsSync(f) && !inUse(f)) { const t = `${f}.${process.pid}.old`; try { fs.renameSync(f, t); if (inUse(t)) fs.linkSync(t, f); } catch { /* somebody else was first */ } fs.rmSync(t, { force: true }); }      // moved away, looked at again, and put back if it was somebody's after all
    try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); held.add(f); return f; } catch { /* taken */ }
  }
  return null;
}
const giveBack = f => { if (held.delete(f)) fs.rmSync(f, { force: true }); };
process.on('exit', () => { for (const f of [...held]) giveBack(f); });
async function slot() {
  if (!(SLOTS > 0)) return null; try { fs.mkdirSync(SLOT_DIR, { recursive: true }); } catch { return null; }
  let f = takeSlot(); if (f) return f; const t0 = Date.now(); process.send?.({ slot: 'wait' }); if (!process.send) console.error('waiting for a free browser (3 at a time on this machine)...');      // run.js stops its clock while we wait
  while (!f && Date.now() - t0 < WAIT) { await new Promise(r => setTimeout(r, 400 + Math.random() * 500)); f = takeSlot(); }
  process.send?.({ slot: 'go' }); return f;
}
export async function launch() {
  const f = await slot(); try { const b = await playwright().chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] }); b.on('disconnected', () => giveBack(f)); return b; } catch (e) { giveBack(f); throw e; }
}

// A page with the game booted. opts: { width, height, touch, settings, storage: 'none' | {key: value}, ctx (reuse one), init (a function that runs in the page before the game), prepare (page, ctx) just before loading }.
// errors = console errors and page errors; outside = requests to any host that is not this server or Google Fonts.
export async function openGame(browser, base, opts = {}) {
  const { width = 640, height = 360, touch = false, settings = { quality: 'low' }, storage = null } = opts;
  const ctx = opts.ctx || await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errors = [], outside = [], fonts = [];
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/ERR_FAILED|favicon/.test(t)) errors.push(t.slice(0, 300)); if (m.type() === 'warning' && !/GL Driver|GPU stall|WebGL|swiftshader|AudioContext/i.test(t)) errors.push('warning: ' + t.slice(0, 300)); });
  page.on('pageerror', e => errors.push('page error: ' + (e.stack || e.message).slice(0, 400)));
  page.on('request', r => { const u = r.url(); if (FONTS.test(u)) fonts.push(u); else if (/^https?:|^wss?:/.test(u) && !u.startsWith(new URL(base).origin)) outside.push(u); });
  await page.route(u => FONTS.test(u.href), r => r.abort());        // the tests never need the internet; this also proves the game works without its fonts
  await page.addInitScript(([settings, storage]) => {
    if (storage === 'none') { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); return; }
    try {
      if (settings && !localStorage.getItem('a-little-further.settings')) localStorage.setItem('a-little-further.settings', JSON.stringify(settings));
      if (storage) for (const [k, v] of Object.entries(storage)) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    } catch { /* fine */ }
  }, [settings, storage]);
  if (opts.init) await page.addInitScript(opts.init);
  if (opts.prepare) await opts.prepare(page, ctx);
  const t0 = Date.now();
  await page.goto(base);
  await page.waitForFunction(() => window.GAME && document.body.classList.contains('ready'), null, { timeout: 90000 });
  return { page, ctx, errors, outside, fonts, bootMs: Date.now() - t0 };
}

export const until = (page, fn, arg = null, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 60 }).then(() => true, () => false);
export const screenIs = (page, name, timeout = 20000) => until(page, n => GAME.screens.name === n, name, timeout);
// Straight into a trip. extra runs in the page right after (a function).
export async function startTrip(page, { seed = 7, pack = 'wallet' } = {}) {
  await page.evaluate(([s, p]) => { GAME.nextSeed = s; GAME.newTrip(); GAME.startTrip(p); }, [seed, pack]);
}
// Real touches, any number of fingers: points = [[x, y, id], ...]
export async function toucher(ctx, page) {
  const c = await ctx.newCDPSession(page);
  return (type, points = []) => c.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
}
// Runs in the page: buttons too small, off the screen or on top of each other, HUD parts on top of each other, text cut off.
export function audit() {
  const out = [], vis = n => { const s = getComputedStyle(n), r = n.getBoundingClientRect(); if (!r.width || s.visibility === 'hidden') return false; for (let p = n; p; p = p.parentElement) if (+getComputedStyle(p).opacity < 0.05) return false; return true; };
  const nm = n => `"${(n.getAttribute('aria-label') || n.textContent || n.className || n.tagName).trim().slice(0, 22)}"`;
  const cut = (n, r) => { let { left, top, right, bottom } = r; for (let p = n.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden/.test(s.overflowY + s.overflowX)) { const q = p.getBoundingClientRect(); left = Math.max(left, q.left); top = Math.max(top, q.top); right = Math.min(right, q.right); bottom = Math.min(bottom, q.bottom); } } return { left, top, right, bottom }; };
  const btns = [...document.querySelectorAll('button,input')].filter(vis);
  for (const n of btns) { const r = n.getBoundingClientRect(), sc = n.closest('.page,.body,.story,.bagged,.sets'); if (r.width < 40 || r.height < 40) out.push(`too small ${nm(n)} ${r.width | 0}x${r.height | 0}`); if (!sc && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push(`off the screen ${nm(n)}`); }
  for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) { const a = cut(btns[i], btns[i].getBoundingClientRect()), c = cut(btns[j], btns[j].getBoundingClientRect()); if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push(`overlap ${nm(btns[i])} and ${nm(btns[j])}`); }
  const boxes = ['.hud .tl', '.hud .tr', '.signarm.left', '.signarm.right', '.prompt.on', '.banner.on div', '.toasts .toast', '#touch .bar', '#touch .pedals', '#touch .extras'].map(s => [s, document.querySelector(s)]).filter(q => q[1] && vis(q[1])).map(q => [q[0], q[1].getBoundingClientRect()]);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i][1], c = boxes[j][1]; if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push(`overlap ${boxes[i][0]} and ${boxes[j][0]}`); }
  for (const n of document.querySelectorAll('#screens b,#screens h2,#screens p,#screens .arm,.hud b,.hud span')) if (vis(n) && n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).display !== 'inline') out.push(`text cut off ${nm(n)}`);
  return [...new Set(out)];
}
