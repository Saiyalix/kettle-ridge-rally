# Fresh Tracks source map

Plain JavaScript modules, loaded by the browser as they are (no build). `index.html` loads `src/main.js`, which imports
the rest. Pure logic (no three.js) so the Node tests can run it: everything in `track/`, `physics/`, `game/`,
`world/` and `ui/format.js`. Only `render/` uses three.js.

## Who owns what

| File | What | Owner |
|---|---|---|
| `main.js` | The game loop (120 Hz physics, drawing in between) and the flow between screens; the test hooks `FT`, `FT.autopilot`, `FT.timeScale` | gameplay |
| `game/race.js` | Timing: laps, split times, finish line crossing (interpolated), progress | gameplay |
| `game/ghost.js` | Recording and replaying ghosts; packing them small for kept tracks | gameplay |
| `game/ride.js` | A robot ride at full speed with nobody watching (track check, par time, tests) | gameplay |
| `game/storage.js` | What is saved on the device (riders, settings, kept tracks, ratings) | gameplay |
| `track/generate.js` | The track generator: seed → shape, heights, jumps, surfaces, sectors, corners, scenery spots, city blocks | tracks |
| `track/make.js` | Make a ready-to-race track: generate, robot check with both bikes, retry, par time; tracks from codes | tracks |
| `track/names.js` | Track names and codes (`SC-4K9QZ`), random seeds | tracks |
| `track/query.js` | Where is a point on the track (used by physics, the robot, timing and graphics) | tracks |
| `track/rng.js` | Seeded random numbers and noise, small maths helpers | tracks |
| `physics/bike.js` | How a bike moves: the riding model | physics |
| `physics/bikes.js` | The eight bikes (shared: numbers physics, `look` graphics, `sound` sound, names and texts ui) | shared |
| `physics/surfaces.js` | What each ground surface does to grip, speed and drag | physics |
| `physics/bot.js` | The robot rider: speed plan and steering | physics |
| `world/worlds.js` | The four worlds (shared: `track`/`scenery`/`trackside` tracks, `look` graphics, `sound` sound, `gravity`/`bikes` physics, names and colours ui) | shared |
| `world/ground.js` | The height of the land around the road (looks only) | graphics |
| `render/view.js` | Renderer, scene, lights, fog, bikes in the scene, effects, the route line for overview shots | graphics |
| `render/terrain.js` | The ground mesh and its colours | graphics |
| `render/road.js` | Road surface, shoulders, barriers, gates, warning boards, trackside lights and poles | graphics (placement: tracks) |
| `render/scenery.js` | Trees, rocks, cacti, domes, city towers, neon signs (models and instancing) | graphics (placement: tracks) |
| `render/sky.js` | Sky dome, sun, stars, Mars moons | graphics |
| `render/bikes.js` | Bike and rider models, the ghost look, pose | graphics |
| `render/effects.js` | Particles (spray, roost, sparks, landing puffs), weather, blob shadow | graphics |
| `render/camera.js` | Chase camera (far / close), orbit on the bike pick, flyover behind menus | graphics |
| `render/util.js` | Canvas textures, merged geometry, disposal helpers | graphics |
| `audio/audio.js` | All sound: engines, surfaces, wind, impacts, beeps (Web Audio, no files) | sound |
| `ui/screens.js` | Every menu screen and what its buttons do | ui |
| `ui/hud.js` | The race HUD: time, splits, lap, speed, progress, mini-map, messages | ui |
| `ui/input.js` | Keyboard, touch buttons, tilt, gamepad → steer / throttle / brake | ui |
| `ui/format.js` | Times, gaps and safe text | ui |
| `../index.html`, `../style.css` | The page, HUD and touch-control markup, all CSS | ui |

## Shared files, split by kind of change

- `world/worlds.js`: per world, `track`, `scenery`, `trackside` → tracks; `look` → graphics; `sound` → sound;
  `gravity`, `bikes` → physics (which bikes fit a world is the owner's call, through the producer); `name`, `tagline`,
  `accent` → ui.
- `physics/bikes.js`: riding numbers → physics; `look` → graphics; `sound` → sound; `name`, `type`, `style`, `blurb` → ui.
- `render/road.js`, `render/scenery.js`: *where and how many* → tracks; *what it looks like* → graphics.
- `quality === 'low'` paths anywhere → ui (agree the look with graphics).

A change that needs two kinds is made by both departments, in one change.

## How a frame runs

`main.js` → `frame()`: read input → step the physics in fixed 1/120 s steps (`stepRace`: bike, timing marks, ghost
recording) → `drawFrame()`: place the bikes between the last two physics steps, camera, HUD → `view.render()`.
Behind the menus the robot rides the current track (`app.demo`).

## How a track is made

`makeTrack(world, kind, seed)` (`track/make.js`) → `generateTrack` (`track/generate.js`) → robot rides with both bikes
(`game/ride.js`) → if clean: the track, its par and the robot's ghost → `view.load(track)` builds the 3D world:
`makeGround` → terrain, road, scenery, sky.
