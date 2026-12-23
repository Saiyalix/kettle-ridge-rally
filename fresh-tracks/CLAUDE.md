# Fresh Tracks: studio rulebook

> **Status, 2026-12-23: the Fresh Tracks game was cancelled by the owner and its files were deleted.** Only the studio
> setup is kept (this rulebook, `.claude/agents/`, `.claude/skills/`) for the owner's next idea. Everything below still
> describes the cancelled game: rewrite the game parts, riding and track rules, file layout and tests for the new one
> before using the departments. The old game is in the git history, commit `8cdbdb6`.

Every department (subagent) follows this file. If a department file and this file disagree, this file wins.
Fresh Tracks is a different game from Kettle Ridge Rally. It lives in the folder `fresh-tracks/` of the
Kettle Ridge Rally repository until it gets a repository of its own. Never change anything outside `fresh-tracks/`
for Fresh Tracks work, and never let Fresh Tracks work touch Kettle Ridge Rally.

## The game

- An arcade motorbike racing game in the browser. Every track is new: the game makes it in a moment from a seed.
  Players set the best time on it and take turns on one device (hotseat), then say whether the track was fun
  (**Keep it** / **Bin it**). Kept tracks stay on the device with their record and ghost.
- Before a track is made the player picks a setting ("world") and a kind of track:
  | World | Feel | Bikes (grippy / drifty) |
  |---|---|---|
  | Winter Peaks (`snow`) | packed snow, ice patches, pine forest, mountain passes | Frostbite 450 studded ice racer / Powder Hound snow bike |
  | Neon City (`neon`) | night city grid, wet patches, neon walls, a raised section | Neon Blade R superbike / Glitch SM supermoto |
  | Desert Raid (`desert`) | hardpack and soft sand, mesas, dunes, long fast stages | Sahra 450 Rally raid bike / Dune Viper 250 motocross |
  | Mars Base (`mars`) | red dust, basalt, craters, domes, low gravity (big air) | Ares Rover fat-tyre bike / Phobos Hover hoverbike |
- Track kinds: **Circuit** (laps: 1, 2, 3 or 5) or **Point to point** (start line to finish line). **Mix** lets the seed pick.
- Every track has a code (`SC-4K9QZ`: world letter, C or P, the seed). The same code always gives the same track,
  so friends can ride the same track on their own devices.
- The robot rider rides every new track with both bikes before a player sees it. A track it can't finish cleanly is
  thrown away. Its time is the track's "robot's time" (par) and its ghost rides along on the first run.
- Controls: keyboard (arrows or WASD, Space brake, R back on the road, C camera, Esc pause), gamepad, phone touch
  (steer pad bottom left, GAS and BRAKE bottom right, optional automatic gas; tilt where the browser allows it).
- Tech: plain JavaScript modules, no build step. The browser loads `index.html`, `style.css` and `src/**` as they are.
  three.js 0.186.1 comes from jsdelivr through the import map in `index.html`. Physics at a fixed 120 Hz.
- Design notes: `docs/design.md`. What's done and what's next: `docs/roadmap.md`. Why things are as they are: `docs/decisions.md`.

## The owner

- Not a developer. Uses only the browser: GitHub web, claude.ai/code, the play page. **Cannot install or run anything
  locally.** Everything, tests included, runs inside the Claude Code cloud session.
- Wants plain language, small steps, practical output. No corporate language, no filler.
- Plays the game on the play page (a private claude.ai page that the main session republishes after each change) and on
  a phone. Tells the studio what feels wrong in their own words; the studio turns that into tasks.
- Track ratings: the owner can copy them in Settings → Track ratings and paste them in the chat. The tracks department
  uses them to learn what makes a track fun.

## Riding rules (first draft, 2026-12-21; the owner can change any of them)

The owner asked for "easy to pick up and play; some bikes grippy, others drift easily; don't opt for realism".

1. Easy to pick up: full gas and full steering never throw you off and never spin the bike round. The nose never points
   more than the bike's slide limit (at most 40°) away from where the bike is going.
2. Let go of the steering and the bike straightens up by itself.
3. Tap to steer, hold to drift: a little steering never slides; holding full steering slides a drifty bike wide and a
   grippy bike hardly at all.
4. On a drifty bike the gas sets the angle: more gas holds the slide wider, lifting tucks it in.
5. Every world has one grippy and one drifty bike, and both are about as fast. The drifty one may be a touch slower;
   it is the fun one.
6. Surfaces change grip and speed, never how fast the steering reacts.
7. Walls are soft: you slide along them and lose some speed. You never go through one.
8. Every corner can be ridden: at low speed every bike turns tighter than the tightest corner of its world.
9. Lean, pitch and wheel spin are drawn only; they never change the riding.

Measured targets (flat skid pad and robot rides; checked by `tests/ride.test.js` and `tests/bots.test.js`; values in
`tests/expected.json`):
- Slide never past 40° or past the bike's own limit, at 60 / 90 / 120 km/h, full gas or lifted, on every surface of its world.
- Held full steering on the road: grippy 0–8°, drifty 22–40°. The drifty bike slides at least 15° more than the grippy one.
- 40% steering: never more than 5° of slide.
- Drifty bike, full gas vs lifted: at least 8° wider.
- Letting go: under 3° within 0.8 s, at most 2° past straight.
- Steering winds on in 100–200 ms, the same on every surface.
- Turning circle at 40 km/h: tighter than the world's tightest corner (`minRadius` in `src/world/worlds.js`).
- Wall hit at 100 km/h, 30°: keeps at least 35% of its speed, never goes through.
- Top speed 150–260 km/h, 0–100 km/h in 1.8–4.0 s, stops from 100 km/h within 40 m.
- Robot rides: drifty / grippy time 0.97–1.07 per world; every track finished cleanly with both bikes.

## Track rules

1. Fast: a track's shape is made in under 120 ms; a whole new track (shape, robot check) in under 400 ms (Node).
   In the test browser (software graphics) the track is ready to look at in under 15 s.
2. A player only ever gets a track the robot finished cleanly with both bikes (no stuck, no hard wall hits).
3. The road never comes close to itself (at least 5 m between the barriers of different parts) and never crosses itself.
4. No corner tighter and no slope steeper than its world allows (`minRadius`, `maxGrade`; jumps aside).
5. At least 5 real corners on every track (a corner turns at least about 30°).
6. The ground never pokes through the road or its shoulders.
7. Same code, same track. Any change to `src/track/generate.js` (or the world `track` settings) changes the track behind
   old codes, kept tracks included. Do it on purpose and write it in `docs/decisions.md`.

## File layout

| Path | What |
|---|---|
| `index.html`, `style.css` | The page and all CSS. Hand-written (there is no build step). |
| `src/` | The game, in small modules. Map and owners: `src/README.md`. Start reading at `src/main.js`. |
| `CLAUDE.md` | This rulebook. |
| `.claude/agents/` | Departments: `producer`, `tracks`, `physics`, `graphics`, `sound`, `ui`, `gameplay`, `qa`. |
| `.claude/skills/` | `ship-a-build` (test, verdict, commit, republish), `ride-check` (riding numbers before/after). |
| `docs/design.md` | What the game is and how it plays. |
| `docs/roadmap.md` | Done / Next / Ideas. |
| `docs/decisions.md` | Decisions with date and reason. Add an entry for every rule, target or expected value you set or change. |
| `tests/` | QA test kit (owned by qa). `tests/expected.json` holds every target. |
| `package.json` | Test-only: three 0.186.1, so the browser tests work when the CDN is blocked. The game never uses `node_modules`. |

## Working on the game

1. Read `src/README.md` to find the file that owns the thing you change. Stay in your department's files.
2. Pure logic (track generator, physics, robot, race timing, ghosts) never imports three.js, so the Node tests can run it.
   Drawing (`src/render/`) never changes the riding.
3. Run the tests (below). Look at the screenshots in `tests/results/` after any visual change.
4. Commit on the session's branch. Never push to `main` of the Kettle Ridge Rally repository.

Test-only hooks in the game: `window.FT` is the app (the tests read it); `FT.autopilot = true` lets the robot ride the
player's bike and `FT.timeScale = 8` runs the race 8x faster. Keep them; the flow and phone tests need them.

## How to test

Run in the cloud session (never ask the owner to run anything):

```bash
cd fresh-tracks
npm install          # once per session
node tests/run.js    # everything, about 4 minutes. Or pick: node tests/run.js tracks ride bots
```

Prints PASS / FAIL per check and writes `tests/results/report.md` plus screenshots. Exit code 1 = something failed.
`KNOWN` = a failure listed in `tests/expected.json` → `knownIssues`: it does not block, and stays visible until fixed.

| Test | Checks |
|---|---|
| `tracks` | 30 seeds per world and kind: made fast, no fallbacks, length, never touches itself, corner and slope limits, same seed = same track, codes work, ground under the road; whole new tracks fast, robot-checked, at least 5 corners |
| `ride` | Skid pad per bike and surface: the riding rules and targets above |
| `bots` | The robot on 10 new tracks per world and kind, both bikes: finishes cleanly, average speed, the two bikes as fast |
| `load` | Boots, menu over the 3D scene, a track in every world is made and ridden, draw-call and triangle budgets (High and Low), no console errors |
| `flow` | Clicks through like players: two riders, bike pick, countdown, pause / resume / restart, back on the road, finish, results, Keep it, Kept tracks, codes, settings, a one-lap circuit |
| `mobile` | 800×360 touch: every screen's buttons reachable, ≥ 40 px, not overlapping; touch controls ≥ 56 px, not covering the HUD, and they ride the bike |

Changing an expected value: only in a change whose purpose is that change, with a `docs/decisions.md` entry.

## Shipping a change

1. The department finishes the change and runs `node tests/run.js`.
2. `qa` reviews it and writes the verdict: `READY` or `NOT READY` with reasons. Only qa may write `READY`.
3. On `READY` the main session commits and pushes the branch, republishes the play page (claude.ai artifact) and tells
   the owner in plain words what changed and what to try on the phone.
4. Riding rules and targets change only after the owner said yes in the chat.
5. If the owner says something broke, put the previous version back first (git revert on the branch, republish), then
   find the cause.
6. While Fresh Tracks lives inside the Kettle Ridge Rally repository: no pull requests to its `main`, nothing on its
   GitHub Pages. Once it has its own repository, the owner decides how it goes live.

## Definition of done

- [ ] The change is in the files of the department that owns it (`src/README.md`).
- [ ] `node tests/run.js` shows no FAIL (or the owner approved the change and `docs/decisions.md` says so).
- [ ] It plays on a phone-sized screen: touch controls work and nothing new overlaps (`mobile` test).
- [ ] No console errors (`load`, `flow`, `mobile`).
- [ ] `docs/roadmap.md` updated if a roadmap item moved; `docs/decisions.md` if a rule, target or expected value changed.
- [ ] qa wrote `READY`; the play page is republished.

## Routing owner requests

| The request is about… | Department |
|---|---|
| How tracks are made: shapes, length, corners, hairpins, jumps, surfaces along the road, hills, what stands where, track names, codes, the robot check | `tracks` |
| How the bikes ride: grip, drift, steering, speed, braking, jumps and landings, walls, bike stats, the robot rider's skill | `physics` |
| How it looks: worlds' sky, light, fog, colours, road and ground textures, scenery models, bike and rider models, effects, cameras | `graphics` |
| What you hear: engines, tyres and surfaces, wind, impacts, beeps, music | `sound` |
| Menus, HUD, touch controls, tilt, keyboard and gamepad, phone layout, graphics quality, frame rate on phones | `ui` |
| The rules of play: hotseat turns, timing and splits, laps, ghosts, records, kept tracks, ratings, saving, game modes | `gameplay` |
| A bug report or "is this working?" | `qa` reproduces it first, then the owning department fixes it |
| Vague, big, or more than one of the above; "what's next?" | `producer` breaks it into tasks first |

1. Small and clearly one department: send it there. Otherwise ask `producer` for a task plan first.
2. Departments work on the branch in the producer's order, each in its own files, and run the tests.
3. `qa` reviews and gives the verdict. Then the main session ships it (see Shipping a change).
4. `producer` updates `docs/roadmap.md` and `docs/decisions.md` in the same change.

Shared files are split by *kind* of change (details in `src/README.md`): in `src/world/worlds.js` each world's `track`,
`scenery` and `trackside` are tracks, `look` is graphics, `sound` is sound, `gravity` and `bikes` are physics, names and
colours are ui. In `src/physics/bikes.js` the numbers are physics, `look` is graphics, `sound` is sound. In
`src/render/road.js` and `scenery.js`, *where and how many* is tracks and *what it looks like* is graphics.
A change that needs two kinds: both departments, in one change.

## Departments in this folder

Claude Code loads departments from the `.claude/` folder where the session starts. While Fresh Tracks sits inside the
Kettle Ridge Rally repository, a session starts at that repository's root and loads the *rally* departments, not these.
Then the main session runs a general-purpose agent and gives it the department's file
(`fresh-tracks/.claude/agents/<name>.md`) as its brief, plus this rulebook. Never use the Kettle Ridge Rally departments
(`art`, `audio`, `handling`, `ui-mobile`, …) for Fresh Tracks work.
