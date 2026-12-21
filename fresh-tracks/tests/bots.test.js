// The robot rider on many fresh tracks, with both bikes of each world: every track can be finished cleanly,
// the two bikes of a world are about as fast, and the tracks are quick enough to be fun.
// Pure Node. Owner of the targets: tracks and physics (with qa).

import { makeTrack } from '../src/track/make.js';
import { rideBot } from '../src/game/ride.js';
import { WORLDS, WORLD_ORDER } from '../src/world/worlds.js';
import { BIKES, KMH } from '../src/physics/bikes.js';

export default async function ({ expected }) {
  const E = expected.bots, checks = [], rows = [];
  const add = (name, pass, detail) => checks.push({ name, pass, detail });
  for (const w of WORLD_ORDER) {
    const [gripId, driftId] = ['grip', 'drift'].map(st => WORLDS[w].bikes.find(b => BIKES[b].style === st));
    const sum = { [gripId]: 0, [driftId]: 0 };
    for (const kind of ['circuit', 'sprint']) {
      let bad = [], walls = 0, rides = 0, dist = 0, time = 0, ms = 0;
      for (let k = 1; k <= E.seeds; k++) {
        const made = makeTrack(w, kind, k * 15485863 % 60000000);
        const T = made.track, laps = T.closed ? 2 : 1;
        for (const b of [gripId, driftId]) {
          const t0 = performance.now();
          const r = rideBot(T, b, { laps });
          ms += performance.now() - t0; rides++;
          if (!r.finished || r.stuck || r.hardWalls > 0) bad.push(`${T.code} ${BIKES[b].name}: ${!r.finished ? 'did not finish' : r.stuck ? 'stuck' : r.hardWalls + ' hard wall hits'}`);
          walls = Math.max(walls, r.walls);
          if (r.finished) { sum[b] += r.time; dist += T.timed * laps; time += r.time; }
          rows.push({ world: w, kind, code: T.code, bike: b, finished: r.finished, time: r.time, walls: r.walls, hardWalls: r.hardWalls, jumps: r.jumps, kmh: r.finished ? T.timed * laps / r.time * KMH : 0, top: r.topSpeed * KMH });
        }
      }
      const key = `${w} ${kind}`;
      add(`${key}: the robot finishes every track cleanly with both bikes`, bad.length === 0, bad.length ? bad.slice(0, 3).join('; ') : `${rides} rides, 0 stuck, 0 hard wall hits`);
      add(`${key}: at most ${E.maxWallTouches} light wall touches in a ride`, walls <= E.maxWallTouches, `most in one ride: ${walls}`);
      const kmh = dist / time * KMH;
      add(`${key}: average speed at least ${E.minAvgKmh[w]} km/h`, kmh >= E.minAvgKmh[w], `${kmh.toFixed(0)} km/h (robot, ${rides} rides)`);
      add(`${key}: the robot rides fast enough for the game to check a track (under ${E.maxRideMs} ms a ride)`, ms / rides <= E.maxRideMs, `${(ms / rides).toFixed(0)} ms a ride on average`);
    }
    const ratio = sum[driftId] / sum[gripId];
    add(`${w}: both bikes about as fast (drifty / grippy time ${E.driftOverGrip[0]}–${E.driftOverGrip[1]})`, ratio >= E.driftOverGrip[0] && ratio <= E.driftOverGrip[1], `${BIKES[driftId].name} / ${BIKES[gripId].name} = ${ratio.toFixed(3)} over ${E.seeds * 2} tracks`);
  }
  return { checks, data: rows };
}
