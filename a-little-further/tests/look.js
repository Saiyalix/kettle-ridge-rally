// The graphics pictures: always the same places, hours, weather and poses, so two versions of the game can be laid side by side.
//
//   node tests/look.js                                 every picture on every level (10 to 15 minutes: one high picture is 5 to 10 s of drawing without a graphics chip)
//   node tests/look.js meadow slide bike-side          only these (or a piece of a name: `node tests/look.js bike stop`)
//   node tests/look.js --level=high                    one level, or --level=high,low
//   node tests/look.js --list                          the names
// Options:
//   --size=1280x720      picture size (phones: 844x390, 390x844)
//   --out=folder         where the pictures go (default: <scratchpad>/look/now); the game folder itself is refused
//   --game=folder        another copy of the game, for instance the one from before the graphics round
//   --before=folder      the pictures to lay beside them (default: <scratchpad>/before/pictures, when it is there); --before=none: no sheets
//   --jobs=1             how many browsers side by side (keep it at 1 or 2 while others are working)
// It writes <picture>-<level>.png, numbers.json (cost, light, contrast) and in <out>/sheets one sheet per picture: before on top, now below, a column per level.
// A game without "mid" shows its high picture in that place. Software graphics here: the pictures are right, their speed says nothing (see tests/cost.js).
import fs from 'fs';
import path from 'path';
import os from 'os';
import { startServer, launch, openGame, startTrip, ROOT } from './lib/browser.js';
import { meter } from './lib/meter.js';
import { SCENES, studio, judge } from './lib/scenes.js';
import { sheets } from './lib/sheet.js';

const args = process.argv.slice(2), opt = (n, d) => { const a = args.find(a => a.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; }, only = args.filter(a => !a.startsWith('--'));
const SCRATCH = process.env.LOOK_DIR || '/tmp/claude-0/s/589699362169/scratchpad', base0 = fs.existsSync(SCRATCH) ? SCRATCH : path.join(os.tmpdir(), 'a-little-further');
const pick = SCENES.filter(s => !only.length || only.some(o => s.id === o) || only.some(o => !SCENES.some(q => q.id === o) && s.id.includes(o)));
if (args.includes('--list') || !pick.length) { console.log(SCENES.map(s => s.id).join('\n')); process.exit(pick.length ? 0 : 1); }
const game = path.resolve(opt('game', ROOT)), out = path.resolve(opt('out', path.join(base0, 'look', 'now'))), before = opt('before', path.join(base0, 'before', 'pictures')), [W, H] = opt('size', '1280x720').split('x').map(Number), jobs = +opt('jobs', 1);
if (out.startsWith(ROOT)) { console.error('Pictures do not belong in the game folder: choose another --out'); process.exit(1); }
const old = !/'mid'/.test(fs.readFileSync(path.join(game, 'src/render/view.js'), 'utf8')), levels = opt('level', 'high,mid,low').split(',').filter(l => !(old && l === 'mid'));
fs.mkdirSync(out, { recursive: true }); const t0 = Date.now(), { server, base } = await startServer(game), todo = levels.flatMap(level => pick.map(scene => ({ level, scene }))), numbers = {}, bad = [], problems = new Set();
const file = path.join(out, 'numbers.json'); if (fs.existsSync(file)) Object.assign(numbers, JSON.parse(fs.readFileSync(file)));

async function worker(level) {
  const browser = await launch(); let g = null;
  try {
    for (let q; (q = todo.findIndex(t => t.level === level)) >= 0 || (q = 0, todo.length);) {
      const [t] = todo.splice(q, 1); if (!t) break;
      for (let go = 0; go < 2; go++) try {
        if (!g || g.level !== t.level) { await g?.ctx.close(); g = await openGame(browser, base, { width: W, height: H, settings: { quality: t.level }, init: meter }); g.level = level = t.level; await startTrip(g.page, { seed: 7 }); await g.page.evaluate(studio); }
        const info = await g.page.evaluate(s => __studio.make(s), t.scene), pic = await g.page.evaluate(() => __studio.grab()), num = await g.page.evaluate(judge, t.scene.see || null), id = `${t.scene.id}-${t.level}`;
        fs.writeFileSync(path.join(out, `${id}.png`), Buffer.from(pic.url.split(',')[1], 'base64')); numbers[id] = { ...num, ...pic.cost, pixels: [pic.w, pic.h], seed: info.seed, s: info.s }; if (!info.settled) bad.push(`${id}: the world was not finished in 40 s`); for (const e of g.errors.splice(0)) problems.add(e); break;
      } catch (e) { for (const q of g?.errors.splice(0) || []) problems.add(q); await g?.ctx.close().catch(() => {}); g = null; if (go) bad.push(`${t.scene.id}-${t.level}: ${e.message.split('\n')[0]}`); }
    }
  } finally { await browser.close(); }
}
await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, (_, i) => worker(levels[i % levels.length]))); server.close();
fs.writeFileSync(file, JSON.stringify(numbers, null, 1));
if (before !== 'none' && path.resolve(before) !== out && fs.existsSync(before)) await sheets({ now: out, before, ids: pick.map(s => s.id), levels: ['high', 'mid', 'low'].filter(l => levels.includes(l)), file: path.join(out, 'sheets') });
for (const e of problems) console.log(`console: ${e}`); for (const b of bad) console.log(`FAILED  ${b}`);
console.log(`${pick.length} pictures x ${levels.join(', ')} in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${out}${old ? ' (this game has no mid level)' : ''}`); process.exit(bad.length ? 1 : 0);
