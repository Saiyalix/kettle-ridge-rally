// Remembers things between visits. The browser may not allow it: then it only remembers until the page closes.
import { cleanMeta } from './scrapbook.js';

const KEY = 'a-little-further.', memory = {};
let works = null;
function store() {
  if (works !== null) return works;
  try { const s = globalThis.localStorage, k = KEY + 'test'; s.setItem(k, '1'); s.removeItem(k); works = s; } catch { works = false; }
  return works;
}
function read(name) {
  try { const s = store(); if (s) { const t = s.getItem(KEY + name); return t ? JSON.parse(t) : null; } } catch { /* unreadable: start fresh */ }
  try { return memory[name] ? JSON.parse(memory[name]) : null; } catch { return null; }
}
function write(name, data) {
  try {
    const t = JSON.stringify(data); memory[name] = t;
    const s = store(); if (s) s.setItem(KEY + name, t);
    return !!s;
  } catch { return false; }
}
function drop(name) { delete memory[name]; try { const s = store(); if (s) s.removeItem(KEY + name); } catch { /* nothing to drop */ } }

export const lasting = () => !!store();              // false: nothing is kept after the page closes
export const loadMeta = () => cleanMeta(read('meta')), saveMeta = m => write('meta', m);
export const loadTrip = () => { const t = read('trip'); return t && t.v && t.spec && t.over == null ? t : null; };
export const saveTrip = json => write('trip', json), clearTrip = () => drop('trip');
export const loadSettings = (defaults = {}) => { const s = read('settings'); return { ...defaults, ...(s && typeof s === 'object' ? s : {}) }; };
export const saveSettings = s => write('settings', s);
