# Fresh Tracks decisions

Newest first. Every rule, target or expected value that is set or changed gets an entry: date, decision, reason,
numbers. Owner: producer (departments report, the producer writes).

## 2026-12-21 · Targets for the test kit (first values)

Measured from the prototype, then given room so normal tuning doesn't trip them (all in `tests/expected.json`).

- Tracks (30 seeds per world and kind): shape made in 5–26 ms (target under 120 ms); a whole track with the robot check
  17–97 ms (target under 400 ms). No fallbacks. Closest approach between two parts of a road: 7.5 m beyond both barriers
  at worst (target at least 5 m). Ground under the road: 0.32–0.35 m below at worst (target at least 0.15 m below).
  Lengths: circuits 958–1874 m a lap, point to point 1301–2648 m (targets per world in `expected.json`).
- Riding (skid pad): grippy bikes hold 0.4–2.1° of slide at full steering, drifty bikes 30–38° (targets 0–8° and
  22–40°); lifted, drifty bikes hold 15–22° (target: full gas at least 8° wider). Letting go: under 3° within
  0.09–0.47 s (target 0.8 s), no swing past straight. Steering wind-on 150 ms everywhere (target 100–200 ms, same on
  every surface). Top speed 171–252 km/h, 0–100 km/h 2.2–3.0 s, braking from 100 km/h 21–37 m. Turning circle at
  40 km/h 7.9–13.0 m, always tighter than the world's tightest corner. Wall at 100 km/h / 30°: 43–45% of speed kept.
- Robot rides (10 tracks per world and kind, both bikes): 0 not finished, 0 stuck, 0 hard wall hits, 0 light wall
  touches. Average speed: snow 87–92, city 82–98, desert 107–113, Mars 92–107 km/h. Drifty / grippy time:
  snow 1.047, city 1.047, desert 1.027, Mars 1.040 (target 0.97–1.07).
- Browser (software graphics, 1280×720): boots in 1.8 s (target 20 s); a new track ready to look at in 1.2–1.9 s
  (target 15 s); 54–88 draw calls and 58–183k triangles on High (targets 120 and 450k), 45–117k triangles on Low
  (targets 100 calls and 300k, and always lighter than High).
- Phone (800×360 touch): tap targets at least 40 px, riding controls at least 56 px, pause at least 40 px.

## 2026-12-21 · Tracks: at least 5 real corners; gentler city ramps

The first generator now and then made a track with only two to four real corners (6 of 30 desert circuits, 3 of 30
desert stages, 3 of 30 Mars stages): mostly straight and dull. `make.js` now throws those away like a track the robot can't finish (a world can
set its own minimum, `track.minCorners`). The raised section in the city climbed up to 13.5% where the limit is 9%
(the smooth ramp's steepest point is 1.5x its average); its ramps are 1.5x longer now. Both change the track behind
some codes; there were no kept tracks yet.

## 2026-12-21 · Riding rules (first draft)

The owner asked for riding that is "easy to pick up and play", some bikes grippy, some that "drift easily", not realistic.
The studio wrote the nine riding rules in `CLAUDE.md` from that. Main choices:
- The bike can never spin: its nose stays within its slide limit (at most 40°) of where it goes.
- "Tap to steer, hold to drift": a little steering always grips; holding full steering slides a drifty bike wide
  (its angle set by the gas) and a grippy bike barely at all. Same on keyboard, gamepad and touch.
- The two bikes of a world are within a few percent over a lap (drifty may be up to 7% slower): the choice is about feel.
- Walls are soft (slide along, lose about half the speed), never a crash or a fall-off, so a run is never ruined.
The owner can change any of them; after that, only with the owner's yes in the chat.

## 2026-12-21 · Tracks: circuits and point to point, robot-checked, codes

- Owner: "Tracks don't have to be circuits per se. They can also be point to point." Both are in; Mix lets the seed
  pick (each world has its own share of point-to-point tracks, `track.p2p.chance`).
- Every new track is ridden by the robot with both bikes of the world before a player sees it; tracks it can't finish
  cleanly are thrown away and the next seed is tried (up to 6). Reason: a random track must never be broken.
- The code (world letter, C/P, seed in base 36) gives the same track on any device, so friends can share tracks
  without a server.

## 2026-12-21 · Worlds and bikes

From the owner's four settings and "the motorbikes should fit the stages". One grippy and one drifty bike per world:
snow (studded ice racer / ski-and-track snow bike), city (superbike / supermoto), desert (rally raid bike / motocross),
Mars (fat-tyre rover / hoverbike). Mars has lower gravity (6 vs 14 m/s²) for long jumps.

## 2026-12-21 · How it's built

- Plain JavaScript modules, no build step, three.js 0.186.1 from jsdelivr (the same version as Kettle Ridge Rally).
  Reason: the owner can't run tools; a folder of plain files is the simplest thing that can't go wrong.
- Track making, physics, robot and timing are pure JavaScript (no three.js), so the tests can ride thousands of
  metres a second in Node, and the game can check a track before showing it.
- Lives in `fresh-tracks/` inside the Kettle Ridge Rally repository for now, on the session branch, not on `main`.
  Played through a private claude.ai page. A repository of its own is the owner's call.
