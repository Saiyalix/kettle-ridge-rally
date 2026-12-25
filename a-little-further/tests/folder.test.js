// What may not be in this folder, because it is public: the owner's photos, any part of them, and their number plates. Looks at every file that git has or
// would take along, except three.js itself. It never says what it found, only where: a plate in a test report would be public too.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { Checks } from './lib/world.js';
import { BIKES } from '../src/core/bikes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = () => { try { return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean); } catch { const out = [], walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (!/^(node_modules|\.git|results)$/.test(e.name)) walk(f); } else out.push(f); } }; walk(''); return out; } };
// how pictures, films and archives begin, whatever they are called
const HEAD = [['ffd8ff', 'jpg'], ['89504e47', 'png'], ['47494638', 'gif'], ['52494646', 'webp'], ['424d', 'bmp'], ['49492a00', 'tiff'], ['4d4d002a', 'tiff'], ['25504446', 'pdf'], ['504b0304', 'zip'], ['1f8b', 'gz']];
// letters and digits in groups, the way number plates are written in most of Europe
const PLATE = /(?<![\w#./-])(?:[A-Z]{1,3}[- ]\d{1,4}[- ]?[A-Z]{1,3}|\d{1,3}[- ][A-Z]{2,3}[- ]\d{1,3}|[A-Z]{2}[- ]\d{2}[- ]\d{2}|\d{2}[- ]\d{2}[- ][A-Z]{2}|\d{2}[- ][A-Z]{2}[- ][A-Z]{2}|[A-Z]{2}[- ][A-Z]{2}[- ]\d{2}|[A-Z]{2}[- ]\d{3}[- ][A-Z]{1,2}|\d[- ][A-Z]{3}[- ]\d{2,3})(?![\w-])/g;

export default async function () {
  const c = new Checks(), all = files().filter(f => !f.startsWith('lib/') && fs.existsSync(path.join(ROOT, f))), pics = [], plates = [], ok = new Set(['XL 650V', 'XL 650-V', 'CRF 300L', 'XL 650']);
  for (const f of all) {
    const b = fs.readFileSync(path.join(ROOT, f)), hex = b.subarray(0, 8).toString('hex'), h = HEAD.find(q => hex.startsWith(q[0])); if (/\.(jpe?g|png|gif|webp|avif|heic|heif|bmp|tiff?|psd|raw|dng|mp4|mov|webm)$/i.test(f) || h && b.length > 64) { pics.push(`${f} is a picture`); continue; }
    if (f === 'package-lock.json') continue; const t = b.toString('utf8'); if (/data:image\/(jpe?g|png|webp|gif|avif)[^'"`\s]{40}/i.test(t)) pics.push(`${f} has a picture written into it`); if (/[A-Za-z0-9+/]{1200}/.test(t)) pics.push(`${f} has a long piece of coded data in it`);
    t.split('\n').forEach((line, i) => { for (const m of line.matchAll(PLATE)) if (!ok.has(m[0])) plates.push(`${f}:${i + 1}`); });
  }
  c.none('No photo or other picture file is in the folder', pics, `${all.length} files looked at, inside too`);
  c.none('Nothing that looks like a real number plate', [...new Set(plates)], 'code, tests and documents'); c.none('The bikes have the plates we made up', BIKES.filter(b => !['XL 650-V', 'CRF 300L'].includes(b.plate)).map(b => b.id), BIKES.map(b => b.plate).join(' and ')); return { checks: c.list };
}
