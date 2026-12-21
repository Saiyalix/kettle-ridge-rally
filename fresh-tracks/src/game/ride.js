// A ride with nobody watching: the robot rider on a track, as fast as the computer can go. Owner: gameplay.
// Used to check every new track before a player sees it (and for its par time), and by the tests.

import { Bike, PHYSICS_HZ } from '../physics/bike.js';
import { Bot } from '../physics/bot.js';
import { BIKES } from '../physics/bikes.js';
import { WORLDS } from '../world/worlds.js';
import { Progress, gridS } from './race.js';
import { GhostRecorder } from './ghost.js';

export function rideBot(track, bikeId, opts = {}) {
  const laps = opts.laps || 1;
  const spec = BIKES[bikeId], world = WORLDS[track.world];
  const bike = new Bike(spec, track, world);
  bike.placeAt(gridS(track), 0);
  const bot = new Bot(track, spec, { margin: opts.margin });
  const prog = new Progress(track, laps);
  const rec = opts.ghost ? new GhostRecorder() : null;
  const dt = 1 / PHYSICS_HZ, maxT = opts.maxTime || (60 + prog.total / 8);
  const input = { steer: 0, throttle: 0, brake: 0 };
  let t = 0, slow = 0, stuck = false, walls = 0, hardWalls = 0, air = 0, maxBeta = 0, wasAir = false, topSpeed = 0;
  prog.update(bike.hit.s, 0, dt);
  while (!prog.done && t < maxT) {
    bot.drive(bike, input);
    bike.step(dt, input);
    t += dt;
    prog.update(bike.hit.s, t, dt);
    if (rec) rec.push(t, bike.pose());
    if (bike.fx.wall > 0) { if (bike.fx.wall > 1.5) walls++; if (bike.fx.wall > 6) hardWalls++; bike.fx.wall = 0; }
    bike.fx.land = 0; bike.fx.takeoff = 0;
    if (bike.air && !wasAir) air++;
    wasAir = bike.air;
    maxBeta = Math.max(maxBeta, Math.abs(bike.beta));
    topSpeed = Math.max(topSpeed, bike.v);
    slow = bike.speed < 2 ? slow + dt : 0;
    if (slow > 4) { stuck = true; break; }
  }
  return {
    bike: bikeId, finished: prog.done, time: prog.finishTime, lapTimes: prog.lapTimes, splits: prog.splits,
    stuck, walls, hardWalls, jumps: air, maxSlideDeg: maxBeta * 180 / Math.PI, topSpeed,
    ghost: rec ? rec.finish() : null, reached: prog.dist,
  };
}
