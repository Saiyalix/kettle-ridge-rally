// Make a track that is ready to race. Owner: tracks.
// generateTrack() draws it; here the robot rider rides it with both bikes of the world. A track the robot
// cannot finish cleanly is thrown away and the next seed is tried, so players only ever see rideable tracks.
// The robot's best time becomes the track's par.

import { generateTrack } from './generate.js';
import { WORLDS } from '../world/worlds.js';
import { rideBot } from '../game/ride.js';
import { randomSeed, parseCode } from './names.js';

const TRIES = 6;
const MIN_CORNERS = 5;     // a world can set its own: track.minCorners

// world: 'snow' | 'neon' | 'desert' | 'mars'; kind: 'circuit' | 'sprint' | 'mix'; seed: optional (random if left out)
export function makeTrack(world, kind = 'mix', seed = randomSeed()) {
  const W = WORLDS[world];
  if (kind === 'mix') kind = mixKind(W, seed);
  let best = null;
  for (let k = 0; k < TRIES; k++) {
    const r = checkTrack(world, kind, (seed + k * 7919) >>> 0);
    if (r.ok) return r;
    if (!best || r.score > best.score) best = r;
  }
  return best;                                   // nothing passed: the least bad one (has not happened in testing)
}

// A track from a code someone typed or shared. Always the same track; checked, but kept even if the check fails.
export function trackFromCode(text) {
  const c = parseCode(text);
  if (!c) return null;
  return checkTrack(c.world, c.kind, c.seed);
}

// Point to point or circuit, decided by the seed (so a "mix" seed always picks the same).
function mixKind(W, seed) {
  const u = ((seed * 2654435761) >>> 0) / 4294967296;
  return u < W.track.p2p.chance ? 'sprint' : 'circuit';
}

export function checkTrack(world, kind, seed) {
  const t0 = now();
  const track = generateTrack(world, kind, seed);
  const W = WORLDS[world];
  const runs = W.bikes.map(b => rideBot(track, b, { laps: track.closed ? 2 : 1, ghost: true }));
  const enough = track.stats.corners >= (W.track.minCorners ?? MIN_CORNERS);   // two corners and a lot of straight is dull
  const ok = !track.fallback && enough && runs.every(r => r.finished && !r.stuck && r.hardWalls === 0);
  // par: the robot's best. Circuits: first lap from a standing start, then flying laps.
  let par = null, robot = null;
  for (const r of runs) {
    if (!r.finished) continue;
    const p = track.closed ? { first: r.lapTimes[0], lap: r.lapTimes[1] } : { first: r.time, lap: 0 };
    if (!par || p.first + p.lap < par.first + par.lap) { par = p; robot = r; }
  }
  const score = runs.filter(r => r.finished).length * 10 - runs.reduce((t, r) => t + r.hardWalls, 0) + (enough ? 5 : 0);
  return {
    ok, score, track, par, robot: robot && { bike: robot.bike, ghost: robot.ghost, splits: robot.splits, time: robot.time },
    bots: runs.map(r => ({ bike: r.bike, finished: r.finished, time: r.time, lapTimes: r.lapTimes, walls: r.walls })),
    ms: Math.round(now() - t0),
  };
}

// Par time for a race of `laps` laps (point to point: the one run).
export function parTime(made, laps) {
  if (!made.par) return null;
  return made.track.closed ? made.par.first + (laps - 1) * made.par.lap : made.par.first;
}

function now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
