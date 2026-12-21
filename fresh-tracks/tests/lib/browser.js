// Browser helpers for the test kit: a tiny web server for the game folder, Chromium (software graphics),
// and a page that loads three.js from node_modules instead of the CDN and skips the web fonts.

import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

export function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      fs.readFile(p, (e, d) => {
        if (e) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
        res.end(d);
      });
    }).listen(0, () => resolve({ server, base: `http://localhost:${server.address().port}/index.html` }));
  });
}

export async function launch() {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch { throw new Error('Playwright is not installed in this session'); }
  return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
}

// A page with the game loaded and booted. opts: { width, height, touch, quality }.
// Returns { page, ctx, errors, bootMs }. errors collects console errors and page errors.
export async function openGame(browser, base, opts = {}) {
  const { width = 1280, height = 720, touch = false, quality = null, storage = null } = opts;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('page error: ' + e.message));
  const three = path.join(ROOT, 'node_modules/three/build');
  if (!fs.existsSync(three)) throw new Error('three is not installed: run npm install in fresh-tracks/');
  await page.route(/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/build\/(.*)$/, r => r.fulfill({ path: path.join(three, r.request().url().replace(/.*\/build\//, '')), contentType: 'text/javascript' }));
  await page.route(/fonts\.googleapis\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/fonts\.gstatic\.com/, r => r.fulfill({ status: 200, body: '' }));
  const settings = quality ? { quality } : null;
  await page.addInitScript(([settings, storage]) => {
    try {
      if (!sessionStorage.getItem('ft-test-init')) {
        sessionStorage.setItem('ft-test-init', '1');
        localStorage.clear();
        if (settings) localStorage.setItem('freshtracks.v1.settings', JSON.stringify(settings));
        if (storage) for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      }
    } catch {}
  }, [settings, storage]);
  const t0 = Date.now();
  await page.goto(base);
  await page.waitForFunction(() => window.FT && FT.made && document.getElementById('boot').hidden, null, { timeout: 90000 });
  return { page, ctx, errors, bootMs: Date.now() - t0 };
}

// Small helpers used by the browser tests
export const until = (page, fn, arg, timeout = 60000) => page.waitForFunction(fn, arg, { timeout });
export const mode = (page, m, timeout = 120000) => page.waitForFunction(m => FT.mode === m, m, { timeout });
export const screenIs = (page, name, timeout = 30000) => page.waitForFunction(n => FT.screens.name === n, name, { timeout });
export async function tap(page, sel, wait = 200) { await page.click(sel); await page.waitForTimeout(wait); }

// Ride the current run to the finish with the robot at speed x (test only: FT.autopilot / FT.timeScale).
export async function autoFinish(page, speed = 8, timeout = 240000) {
  await page.evaluate(s => { FT.autopilot = true; FT.timeScale = s; }, speed);
  await page.waitForFunction(() => FT.mode === 'finish', null, { timeout });
  await page.evaluate(() => { FT.autopilot = false; FT.timeScale = 1; });
}
