// Playing the game from a test: waiting in game time, asking where the bike is, letting the robot ride.
import { until } from './browser.js';

// played() waits for time in the game: a busy computer plays in slow motion, so seconds on the wall say little.
export const played = async (p, secs, most = 40000) => { const t = await p.evaluate(() => GAME.t); await until(p, t => GAME.t >= t, t + secs, most); };
export const wait = (p, ms) => p.waitForTimeout(ms);
export const name = p => p.evaluate(() => GAME.screens.name || GAME.mode);
export const bikeAt = p => p.evaluate(() => ({ x: GAME.bike.x, z: GAME.bike.z, v: GAME.bike.speed * 3.6, dist: GAME.trip?.dist, lean: GAME.bike.lean, id: GAME.loc.leg?.id, s: GAME.loc.s }));
// Let the robot ride (fast) until fn is true, then give the handlebars back.
export async function ride(p, fn, { speed = 10, timeout = 30000, arg = null, keep = true } = {}) {
  return p.evaluate(([src, s, k, arg, ms]) => new Promise(done => {
    const fn = (0, eval)(`(${src})`), t0 = performance.now(); GAME.autopilot = true; GAME.timeScale = s;
    // looks at every frame, so the bike is handed over on the spot, at an easy pace
    const look = () => { if (k && GAME.trip) { GAME.trip.fuel = GAME.trip.tank; GAME.trip.health = 100; } const ok = !!fn(arg); if (!ok && performance.now() - t0 < ms) return requestAnimationFrame(look); GAME.autopilot = false; GAME.timeScale = 1; const b = GAME.bike; if (ok && GAME.mode === 'ride' && b.speed > 8) b.reset({ x: b.x, z: b.z, heading: b.heading, speed: 8 }, GAME.route); done(ok); }; look();
  }), [fn.toString(), speed, keep, arg, timeout]);
}
