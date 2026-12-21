// Saving on this device: riders, settings, kept tracks with their best times and ghosts, and the
// keep / bin log. Owner: gameplay. Storage may be missing or full (private windows, the claude.ai viewer):
// every call is wrapped so the game still runs, it just forgets.

const KEY = 'freshtracks.v1.';

function read(name, fallback) {
  try { const v = localStorage.getItem(KEY + name); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function write(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch { return false; }
}

export const DEFAULT_SETTINGS = { volume: 0.8, quality: null, steering: 'buttons', autoGas: false, camera: 0, ghost: true };

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read('settings', {}) });
export const saveSettings = s => write('settings', s);

export const COLORS = [0xff3b5c, 0x2ec4ff, 0xffc82e, 0x6bff7a, 0xb57bff, 0xff8a2e];
export const loadPlayers = () => {
  const p = read('players', null);
  return Array.isArray(p) && p.length ? p.slice(0, 6) : [{ name: 'Rider 1', color: COLORS[0] }];
};
export const savePlayers = p => write('players', p);

// Kept tracks: [{ code, name, world, kind, laps, stats, par, savedAt, best: { name, time, bike, color, ghost }, times: { name: { time, bike } } }]
export const loadSaved = () => read('saved', []);
export const saveSaved = list => write('saved', list.slice(0, 60));

// The keep / bin log, so the studio can learn what makes a track fun (Settings > Share ratings).
export const loadRatings = () => read('ratings', []);
export function addRating(entry) {
  const list = loadRatings();
  list.push(entry);
  write('ratings', list.slice(-300));
}

export const loadLast = () => read('last', { world: 'snow', kind: 'mix', laps: 2 });
export const saveLast = v => write('last', v);
