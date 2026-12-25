// Before / after sheets, put together by the browser itself (nothing to install): before on top, now below, one column per level.
import fs from 'fs';
import path from 'path';
import { launch } from './browser.js';

export async function sheets({ now, before, ids, levels, file, wide = 960 }) {
  fs.mkdirSync(file, { recursive: true }); const browser = await launch(), page = await browser.newPage(), read = f => (fs.existsSync(f) ? 'data:image/png;base64,' + fs.readFileSync(f).toString('base64') : null);
  try {
    for (const id of ids) {
      const get = (dir, l) => read(path.join(dir, `${id}-${l}.png`)), rows = [['before', levels.map(l => get(before, l) || (l === 'mid' ? get(before, 'high') : null))], ['now', levels.map(l => get(now, l))]]; if (!rows[1][1].some(Boolean)) continue;
      const url = await page.evaluate(async ([rows, levels, id, W]) => {
        const load = u => u && new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; }), R = await Promise.all(rows.map(async ([n, us]) => [n, await Promise.all(us.map(load))])), a = R.flatMap(r => r[1]).find(Boolean), H = Math.round(W * a.height / a.width), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * levels.length; c.height = H * 2 + 4; x.fillStyle = '#222'; x.fillRect(0, 0, c.width, c.height);
        R.forEach(([n, is], j) => is.forEach((im, i) => { if (im) x.drawImage(im, i * W, j * (H + 4), W, H); const t = `${id}  ${n}  ${levels[i]}`; x.font = '600 18px sans-serif'; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * W, j * (H + 4), x.measureText(t).width + 20, 28); x.fillStyle = '#fff'; x.fillText(t, i * W + 10, j * (H + 4) + 20); })); return c.toDataURL('image/jpeg', 0.9);
      }, [rows, levels, id, wide]); fs.writeFileSync(path.join(file, `${id}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
  } finally { await browser.close(); }
}
