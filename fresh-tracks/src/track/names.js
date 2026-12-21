// Track names and track codes. Owner: tracks.
// A code is the world's letter, the kind's letter (C = circuit, P = point to point) and the seed in base 36,
// e.g. "SC-4K9QZ". Typing it in on any device rebuilds exactly the same track, so friends can race the
// same track on their own phones.

import { Rng } from './rng.js';
import { WORLDS } from '../world/worlds.js';

const WORDS = {
  snow: ['Frostbite', 'Glacier', 'Pine', 'Avalanche', 'Icefall', 'Blizzard', 'Wolf', 'Aurora', 'Snowcap', 'Hoarfrost', 'Summit', 'Coldwater'],
  neon: ['Neon', 'Chrome', 'Pulse', 'Synth', 'Laser', 'Midnight', 'Arcade', 'Voltage', 'Hologram', 'Static', 'Afterglow', 'Pixel'],
  desert: ['Dune', 'Mirage', 'Sirocco', 'Scorpion', 'Oasis', 'Sandstorm', 'Mesa', 'Dust', 'Sunscorch', 'Camel', 'Dry Wadi', 'Saltpan'],
  mars: ['Olympus', 'Tharsis', 'Valles', 'Phobos', 'Deimos', 'Rust', 'Crater', 'Red Dust', 'Hellas', 'Ares', 'Elysium', 'Gale'],
};
const ENDINGS = {
  circuit: { snow: ['Loop', 'Ring', 'Circuit', 'Bends', 'Hollow'], neon: ['Loop', 'Grid', 'Circuit', 'Block', 'District'],
             desert: ['Loop', 'Ring', 'Circuit', 'Oval', 'Sweep'], mars: ['Ring', 'Basin', 'Loop', 'Circuit', 'Orbit'] },
  sprint:  { snow: ['Pass', 'Descent', 'Switchbacks', 'Ridge Run', 'Traverse'], neon: ['Sprint', 'Avenue', 'Boulevard', 'Run', 'Express'],
             desert: ['Stage', 'Crossing', 'Piste', 'Raid', 'Trail'], mars: ['Traverse', 'Run', 'Rim Road', 'Outpost Run', 'Canyon'] },
};

export function trackName(worldId, kind, seed) {
  const r = new Rng(seed * 7919 + 13);
  return `${r.pick(WORDS[worldId])} ${r.pick(ENDINGS[kind][worldId])}`;
}

export function trackCode(worldId, kind, seed) {
  return `${WORLDS[worldId].letter}${kind === 'sprint' ? 'P' : 'C'}-${(seed >>> 0).toString(36).toUpperCase().padStart(5, '0')}`;
}

// "sc-4k9qz", "SC4K9QZ", " s c - 4k9qz " -> { world: 'snow', kind: 'circuit', seed }   or null if it is not a code
export function parseCode(text) {
  const m = /^\s*([SNDM])\s*([CP])\s*-?\s*([0-9A-Z]{1,7})\s*$/i.exec(text || '');
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const world = Object.keys(WORLDS).find(k => WORLDS[k].letter === letter);
  const seed = parseInt(m[3], 36);
  if (!world || !Number.isFinite(seed)) return null;
  return { world, kind: m[2].toUpperCase() === 'P' ? 'sprint' : 'circuit', seed: seed >>> 0 };
}

export function randomSeed() {
  return Math.floor(Math.random() * 36 ** 5) >>> 0;    // the only Math.random in track code: picking a new seed
}
