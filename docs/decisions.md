# Decisions log

Every rule, target or expected value gets an entry: date, decision, reason. Newest first.
Values measured from the game on 2026-11-04 (`main` at commit 26e2180, three.js r128).

---

### 2026-12-10 · Game mode: Marathon (the five race stages back to back, the next one picked at a fork while driving)
**Request (owner):** "I also want to add an extra mode to the game called 'Marathon'. In the Marathon game mode the stages are played back to back,
there is no seperate loading screen. Make a smooth transition into the next stage. Players should be able to choose what the next stage is
while driving, make that happen while racing so no seperate menu. Take the Outrun games as an inspiration for this."
OutRun gave the mechanic only (a fork at the end of each leg, one running arcade clock); no names, art, music or layout were copied.

**Decisions:**
- **Menu:** a Marathon button next to Championship; the car is picked as usual. Always starts on SS1 Kettle Ridge at Birkwen with SS1's own
  start clock (28 s). 5 legs, each race stage once, in the order the player picks; the Test Track is not part of it. No rival crews (the
  position box shows LEG n/5, the time box TOTAL), no ghost. Pace notes and co-driver as on the normal stages.
- **Clock:** one countdown for the whole Marathon. Checkpoints add their `timeExt` as on the normal stage; the finish line of legs 1–4 adds
  `MARATHON.legBonus` = 40 s ("EXTENDED TIME +40"). Out of time = game over with the leg and how far into it. Finishing leg 5 = results
  (total time, route, leg times); the best Marathon per car is kept on the device (`rallyMarathon_<car id>`).
  **Why 40 s:** the bot's checkpoint splits on all five stages (Kestrel), a driver at a fixed multiple of the bot's times, and about 11 s
  from a finish line to the next start line (150 m run-out, 30 m straight, ~46 m of branch, 62 m run-in, up to 0.8 s under the cover).
  With 40 s every one of the 8 routes is finished at up to 1.30× the bot's times (about 10% slower than the rivals' reference time
  `refTime`); a run at reference pace ends with about 50 s left. 35 s would allow 1.26×, 45 s 1.35×. A single normal stage allows 1.29×
  (SS3) to 1.44× (SS1). The tightest moment is checkpoint 1 of SS1, as on the normal stage.
- **The fork:** after the finish of legs 1–4 the run-out goes on 30 m straight and splits in a Y, each branch turning 24° away over 40 m
  (16° on SS5, whose run-out ends in a canyon). A sign gantry 5 m past the straight shows each road over its half of the road: arrow, stage
  code and name, start town (`docs/region.md`). The two roads lead to the two stages not driven yet that start nearest to this finish on the
  island map (`MARATHON.map`, from `docs/region.md`); the lower stage number goes left; within 0.35 m of the middle the nearer one is taken.
  One stage left: no fork, the road goes straight on under a single sign. After SS1 it is SS2 (left) or SS4 (right).
- **Picking:** the road locks where the branches part (their centres one road width apart: 28–36 m past the straight), on whichever side of
  the centre line the car is, so keys, tilt and touch all work. The co-driver says "Fork ahead. Left for …, right for …" at the finish line;
  the HUD shows a card for each road on its own side of the screen, with the metres to the split (the middle stays clear: the gantry is
  there). After the split only the chosen card stays ("NEXT").
- **Transition:** 16 m after the split, dust in the colour of the road being left covers the screen (0.3 s), with a card naming the next
  leg, stage, town and length. Under it the next stage is built a few pieces per frame (about 24 ms of work per frame), the car is put on its
  run-in 62 m before the start line at the speed it went in (kept within 60–125 km/h), the shaders, the sky reflection and the visible
  ground and scenery are sent to the graphics card a third per frame, and the dust lifts: a flying start through the START arch, no
  countdown, the engine sound keeps going. The clock runs under the cover for at most 0.8 s, so a slow phone loses no more time than a fast
  PC. While a leg is driven, the road and ground of both possible next stages are made ahead a little per frame (1.5 ms on Low, 2.5 ms on
  High; ready 15–25 s into the leg on the test machine).
- **Measured** (test machine, software GPU, 800×360, SS1 → SS2 with the next stage made ahead, 5 runs): the longest frame of the transition
  is 200–300 ms on High and 167–283 ms on Low. It is the first full picture of the new stage, drawn while the dust still covers the screen;
  the build frames before it take 17–120 ms (the longest single step is 71 ms, the SS2 ground's normals). The screen is covered for about
  1.2 s (0.3 s of dust coming in while you still drive, then the build), the dust then fades out over 0.5 s with the car already driving;
  the clock counts at most 0.8 s of it. Once the dust is gone, frames run at the new stage's own pace (SS2's start: median 67 ms on High
  here, SS1's run-out before the swap 33–50 ms). The work made ahead while driving a leg is at most 6 ms per step. A phone has a real GPU
  and usually a slower CPU, so its split will differ.
- **Pause menu** in a Marathon: Restart Marathon and Quit to menu. Backspace and the finish screen's button restart the Marathon.
- **Marathon road, built only in Marathon mode** (`marathonStage` in `src/tracks/marathon-route.js`, fork road and gantry in
  `src/tracks/marathon-road.js`): a 130 m straight run-in where a stage has none (SS1 and SS5 keep their own), and the straight and fork in
  place of the run-out (run-out walls, houses and signs past the fork are left out). Scattered trees and rocks within 8.6 m of the edge of
  the road a Marathon car drives on (the run-in from the arrival point, the straight, the fork) are shrunk to nothing as on run-in roads
  (`maraKeepOut` in `ctxBlocked`); anything solid on the Marathon road goes; the gantry posts are soft like the run-out fences. Pace notes,
  checkpoints and the stages themselves are unchanged.
- **Normal and championship stages build exactly as before:** `loadStage(i)` is unchanged for the menu and the championship; the ground and
  the terrain are now made in steps (generators) that a normal load runs all at once. Checked per stage against `main` c8d2139: road
  samples, pace notes, terrain heights and distances, obstacles and their hash, mesh and vertex counts are identical on all six stages; the
  bot times are unchanged (`bot` test).
- **Tests:** `flow` has a Marathon section (start, finish of leg 1 through a test shortcut, the fork with real key presses, leg 2 with the
  clock running, pause menu, quit); `mobile` checks the Marathon button in the menu and the fork cards on a phone: on screen, clear of the
  touch controls and the HUD, at most `maxCentreCoveragePct.fork` = 3% of the middle of the screen (new expected value).

### 2026-12-09 · Handling: revs, gears and wheelspin drive the drift (PROPOSAL, owner to try the test page)
**Request (owner, 2026-12-09):** "At this point I dont like how the drifting goes. I want drifting to be controlled with the amount
of gas the car has. Take into account how much RPM the car has and the amount of wheelspin it gets from those higher RPM's, more RPM
is more powerful. Depending on the gear ofcourse. Analyse thoroughly how that works. I want the game to feel like a proper arcade
rally style racer." This changes handling rules 2 and 4 and the measured targets, so it goes live only after the owner has tried
it on a test page and said yes in chat (`CLAUDE.md`, pull request rules 5 and 7).

**Analysis:** `docs/handling-revs.md`, in plain words: push at the wheels = torque at these revs × gear × final drive; a low gear
and high revs spin the wheels; spinning tyres lose side grip, so the tail steps out; a high gear only spins on loose ground at
full gas; the limiter cuts the power and the tyres bite; lifting stops the spin and the nose tucks in; four-wheel drive vs
rear-biased; how the game turns all this into arcade driving.

**Cause (before):** the gas only nudged the angle a held key settled at (×0.7 lifted to ×1.3 full, entry 2026-11-12). The gear and
the revs were for the dashboard only (a fixed arcade push, gears picked by speed), so they changed nothing, and on loose surfaces
the tail let go by itself (`surfaces.rear` 0.56–0.6), gas or not.

**Change:**
- `src/handling/car.js`, new `Car.drivetrain`: revs from the driven wheels, wheelspin included, capped at the 7400 rpm limiter.
  Push = torque at those revs × gear × final drive × gas × `CONFIG.arcade.power` 0.85 (× car accel), split per car (Kestrel 51% to
  the rear, Strada and Nightjar 69%). What each driven axle's tyres can't hold (surface `trac` × car grip × load) spins its wheels;
  85% of it still pushes the car (`wheelspin.push`). At the gear's top speed the power cuts for 0.05 s (the limiter bounce).
- `Car.arcadeForces`: wheelspin, not a fixed loose-surface rule, lets the tail out. A spinning rear tyre loses up to 85% of its side grip
  (`wheelspin.side`), only while the key turns the car into the slide (`gateDeg` 4°): countersteer or no key and it keeps its
  side grip (rule 1). A held slide settles between half its full angle (wheels gripping; Nightjar 65%) and the full angle (full
  wheelspin). Drift memory (handbrake pull, brake tap) also halves the rear's drive grip (`drift.spinLoose` 0.5), so the gas keeps
  a deliberate drift going. The old gas nudge (`gasWide`, `gasTuck`, `gasLow`, `gasHigh`, per car `gasDrift`) is gone.
- `CONFIG.engine`: torque curve that rises to the top (180 Nm at 1000 rpm … 470 at 6500, 462 at 7400; was 500 at 5500 falling to
  395); six gears 2.94 / 2.07 / 1.58 / 1.26 / 1.04 / 0.89 × final drive 4.9 (62 / 88 / 115 / 145 / 175 / 205 km/h at the limiter).
  Surfaces: new `trac` (tarmac 0.65, gravel 0.35, dirt 0.33, snow 0.25, grass 0.35), `rear` 1.0 on gravel, dirt and snow (was
  0.56–0.6), grass 0.85 (was 0.7) with half the wheelspin effect (`spin` 0.5).
- Automatic gearbox (`CONFIG.arcade.gearbox`): holds its gear in a slide; kicks down one gear when floored after a real lift (gas
  off ≥ 0.3 s) with the revs under 4300; changes up at 6900 rpm on full gas, 5600 on light gas; down below 3700 (2800 in a slide).
- Manual gears (`src/ui/input.js`, `src/page/`): pause menu "Gears: Automatic / Manual", saved on the device (`rallyGears`);
  keys E up, Q down (shown in the controls help and the pause tip); on the phone two 44 px + / − buttons above HB (beside BRAKE / HB
  with auto gas), only with manual gears on; an M by the gear readout. A change down that would over-rev is refused.
- Per car: Strada `drift` 1.05 → 0.88 (its rear wheelspin already widens its drifts; keeps the Nightjar the widest), Nightjar
  `slideKeep` 0.9 → 1.0 (its long drift keeps its speed), own `holdBase` 0.65 and `spinFull` 0.12. Phone `handbrakeLift`
  0.25 → 0.4 s (the auto gas handbrake turn stays inside 1.2 s).
- Show and hear: the rev counter and gear readout use the real revs and gear (red zone from the 7400 limiter); wheels turn at road
  speed plus their wheelspin, and wheelspin adds to the dust, stones and tyre sound; the engine sound follows `car.rpm` (flare and
  limiter bounce included; sixth-gear whine added in `src/audio/audio.js`, limiter sound unchanged).
- Tests: `tests/lib/skidpad.js` (new "power" mode: a held key at a fixed gas; any mode can run in a fixed manual gear),
  `tests/handling.test.js` (the new checks below), `tests/mobile.test.js` (gear buttons hidden by default; with manual gears on:
  shown, ≥ 40 px, on screen, no overlaps, both with the GAS button and with auto gas).

**Targets changed (`CLAUDE.md`, `tests/expected.json`, `tests/handling.test.js`):**
- Held-key slide with the gas just holding the speed: gravel, dirt and snow 12–32° → 5–34° (how wide now depends on the wheelspin).
- New "gas and wheelspin" (key held 2.5 s at a fixed gas, 50–140 km/h): gas off ≤ 10° on loose surfaces, ≤ 6° on tarmac; full gas
  12–34° on loose surfaces (at least 12° from 50 and 80 km/h), ≤ 15° on tarmac; letting go straightens the car on either.
- New "gears": at 60 km/h on gravel and dirt, 3rd spins the wheels ≥ 2.5× as hard as 5th and slides ≥ 8° (Kestrel), 4° (Strada),
  2° (Nightjar) more. New "tarmac in a high gear": 5th at 120 km/h, full gas, 0–6°.
- Spin test also in 2nd from 60, 3rd from 90 and 4th from 120 km/h.
- Gas control: full gas vs lifted ≥ Kestrel 4° → 8°, Strada 6° → 12°, Nightjar 9° (same); new: half gas sits between them (±1°);
  the order Kestrel < Strada < Nightjar → Kestrel < Strada. With real wheelspin the rear-biased Strada reacts most to the gas;
  the Nightjar stays sideways even off the gas (its long-drift character), so its gas-on minus gas-off gap is smaller than the
  Strada's. **Owner to confirm**: making the Nightjar react most would cost its gas-off long drift.
- Nightjar block: own gas-and-wheelspin ranges (gas off ≤ 24°, full gas 26–38° on loose surfaces, tarmac 8–24°).

**Measured (flat skid pad, before → after):**

| | Kestrel GT4 | Strada HF | Nightjar KR |
|---|---|---|---|
| Gravel 80 km/h, key held 2.5 s: gas off / half / full | 13.0 / 14.6 / 17.1 → 4.7 / 5.3 / 17.3 | 18.8 / 20.7 / 27.5 → 5.4 / 22.2 / 24.2 | 20.5 / 31.2 / 32.1 → 18.5 / 29.9 / 32.4 |
| Dirt, same | 14.1 / 16.3 / 18.5 → 5.4 / 6.5 / 21.9 | 19.1 / 22.2 / 28.0 → 6.1 / 25.8 / 25.3 | 20.7 / 31.8 / 32.7 → 18.6 / 32.3 / 32.5 |
| Snow, same | 15.5 / 19.2 / 21.1 → 5.8 / 18.3 / 24.4 | 19.6 / 23.8 / 28.6 → 6.5 / 27.3 / 25.8 | 20.8 / 32.5 / 33.7 → 18.9 / 33.0 / 32.7 |
| Tarmac, same | 2.5 / 2.1 / 2.0 → 2.2 / 2.2 / 2.2 | 3.5 / 2.6 / 2.5 → 2.7 / 2.8 / 4.7 | 9.7 / 3.5 / 3.1 → 9.8 / 12.0 / 13.9 |
| Gravel 60 km/h full gas, 3rd vs 5th (before: same in any gear) | 20.8 → 22.3 vs 4.7 | 28.7 → 23.4 vs 17.3 | 31.8 → 31.4 vs 27.2 |
| Wheelspin 3rd vs 5th (gravel, m/s) | – → 8.1 vs 1.3 | – → 10.0 vs 2.0 | – → 9.5 vs 1.2 |
| Gas control gravel / dirt: full gas minus lifted | +5.0 / +6.2 → +12.0 / +17.1 | +7.3 / +10.0 → +19.2 / +20.4 | +10.6 / +11.1 → +13.7 / +13.7 |
| Lifting tucks in, gravel (0.5 s after lifting) | −7.6° → −11.2° | −6.2° → −11.8° | −5.6° → −8.9° |
| Held-key slide, gas holding the speed, gravel / dirt average | 16.5 / 18.1 → 9.1 / 14.5 | 22.6 / 23.7 → 20.7 / 25.5 | 31.4 / 32.1 → 31.2 / 33.5 |
| Spin test (auto box), worst on any surface | 35° → 35° | 40° → 36° | 36° → 36° |
| Spin test in 2nd / 3rd / 4th gear, worst | – → 34° | – → 36° | – → 36° |
| Letting go, slowest back under 5° (not grass / grass) | 0.63 / 0.91 s → 0.47 / 0.57 s | 0.67 / 1.03 s → 0.48 / 0.57 s | 0.65 / 1.05 s → 0.57 / 0.65 s |
| Handbrake 55 km/h gravel, 90° at (keys / phone auto gas) | 1.10 / 1.09 s → 1.03 / 1.18 s | 1.03 / 1.13 s → 1.05 / 1.16 s | 0.91 / 0.97 s → 0.99 / 1.08 s |
| Long drift (gravel 80, gas off): angle, speed kept | – | – | 20.8° ±1.4, 69.2% → 18.9° ±2.0, 75.7% (better of the others 71.0%) |

(The "key held 2.5 s at a steady gas" rows use the new test kit's skid pad on the old code too, so both sides are measured the
same way.) No spin test goes past 45°, automatic or low gears, full gas or not.

**Bot times (s), before → after (`node tests/run.js bot --record`):**

| Stage | Kestrel GT4 | Strada HF | Nightjar KR |
|---|---|---|---|
| SS1 Kettle Ridge | 90.53 → 91.91 (+1.5%) | 89.94 → 91.57 (+1.8%) | 91.38 → 92.24 (+0.9%) |
| SS2 Vulture Ledge | 87.37 → 88.58 (+1.4%) | 86.93 → 88.23 (+1.5%) | 89.38 → 88.81 (−0.6%) |
| SS3 Sakura Touge | 88.22 → 89.51 (+1.5%) | 87.87 → 90.14 (+2.6%) | 88.43 → 90.55 (+2.4%) |
| SS4 Thornwick Keep | 94.05 → 95.00 (+1.0%) | 93.74 → 96.49 (+2.9%) | 93.95 → 98.21 (+4.5%) |
| SS5 Red Mesa Run | 88.37 → 90.14 (+2.0%) | 87.54 → 89.58 (+2.3%) | 93.64 → 90.21 (−3.7%) |

Every stage and car: finishes, 0 spins, 0 rescues, the clock holds (tightest margin 8.3 s, SS3 Strada). Off road: Nightjar SS4
3.3 s, Strada SS4 1.6 s, everything else 0.0 s (before: Nightjar SS5 3.7 s). Rule 5 holds: the Nightjar is slower than the faster
of the other two on every stage, by +0.58 s (SS2) to +3.21 s (SS4). The bot is 1–3% slower almost everywhere: it drives with on/off
gas, and wheelspin costs some push (straight line, Kestrel: 0–60 km/h 1.92 → 1.84 s, 0–100 tarmac 3.52 → 3.56 s, gravel
3.72 → 4.02 s, 0–140 gravel 6.84 → 7.79 s; top speed 182 → 186 km/h). Two moves are over 3%, so they are difficulty changes for
the Nightjar: SS4 +4.5% (on one fast gravel S-bend 1.4 km in, at 115 km/h in 4th on full gas, the bot's drift swings from one side to
the other and runs 1 m wide for 3.3 s) and SS5 −3.7% (it no longer leaves the road there).

**Risks and open points:**
- The owner has not driven it yet. The numbers say the gas now makes the drift; whether it *feels* right is the owner's call on
  the test page.
- On keys and the phone's GAS button the gas is on or off: "half gas" only comes from feathering (short lifts). The wheelspin
  builds and dies in about a tenth of a second, so feathering works, but there is no gas pedal travel to hold a half drift.
- The Kestrel only drifts wide with full gas in a low gear (its four-wheel drive spreads the push); at 110–140 km/h its full-gas
  slide on gravel is 11–17°. It feels planted, which matches "grips hard", but some players may find it reluctant.
- The gas-control order changes from Kestrel < Strada < Nightjar to Kestrel < Strada (see above): owner to confirm.
- With the gas just holding the speed, a held key slides much less than before (Kestrel gravel 16.5° → 9.1°), so a player who
  never touches the gas gets tidier, less sideways driving than today.
- Auto gas on the phone is full gas all the time, so on loose surfaces a held tilt or button goes straight to the full drift
  (as before); lifting is by the brake tap or the handbrake as before.
- On grass at full gas the Kestrel wiggles up to 4.3° past straight when letting go (limit there 6°; 3° with the gas holding
  the speed, as before).

### 2026-11-26 · Handling: the gas-steered drift goes live (owner approved)
**Decision:** the owner tried the gas-steered drift on the test page and approved it in chat on 2026-11-26: "Go on. Make all your changes live"
(passed on by the main session). That approves the rule 2 and rule 4 wording and the gas-control targets already in `CLAUDE.md`
(entry 2026-11-12, "the gas steers the drift" below), and the GAS button as the phone default. PR #46.
**Bot times:** branch brought up to date with `main` (SS5 Red Mesa Run, region, dust and sound fixes), then `node tests/run.js bot --record`.
SS1 to SS4 unchanged for all three cars. SS5 Red Mesa Run (the old SS5 times were measured before the gas drift):
Kestrel 88.33 → 88.37 s, Strada 87.56 → 87.54 s, Nightjar 88.31 → 93.64 s (+6.0%, 3.7 s off road, 0 spins, 0 rescues).
The Nightjar's move is over 3%, so it is a difficulty change for that car on SS5 (where on the stage it loses the time and leaves
the road was not measured; the bot test only reports totals). The clock still holds
(tightest margin 11.6 s at checkpoint 1, 23 s left at the finish of 117 s). Rule 5 holds: the Nightjar is 6.10 s slower than the Strada.
Kestrel and Strada stay within 0.05%.

### 2026-11-12 · Handling: the gas steers the drift (more gas = wider, lifting tucks the nose in)
**Request (owner):** "I want to control the drift based on how much gas I give, right now I have to use the brakes mid turn."
Answers to the follow-up questions: more gas = wider, easing off tucks the nose in and tightens the line; on the phone a GAS
button (ui-mobile, other branch) so on/off must work; all three cars, Kestrel least, Strada more, Nightjar most, Nightjar's feel
otherwise unchanged; "clear but forgiving", rule 4, the 42° guard, the spin test and letting go stay.

**Cause (measured, flat skid pad, key held, full gas 1.5 s to set up the drift, then 2 s full gas or gas off):** the gas did not
steer the angle, and often worked backwards. On the gas the weight goes to the rear (more rear grip, less front grip), so the
Kestrel slid *less* on full gas than lifted (gravel 80 km/h: 14.8° vs 18.3°); the Nightjar held 32–33° either way; only the Strada
went 4–6° wider on the gas. Lifting threw weight forward and on snow at speed swung the Strada to 48° (a lift after a handbrake pull
on gravel: Strada 54°, Nightjar 56°). The only reliable way to change the angle mid-corner was the brake.

**Change (`src/handling/`):**
- The gas moves the angle where a held key stops adding rotation (`CONFIG.arcade.gasWide` 0.3, `gasTuck` 0.3): full gas ×1.3
  (never past the existing cap, guard.from − 6 = 36°), gas off ×0.7, between `gasLow` 0.3 and `gasHigh` 0.7 unchanged, smooth in
  between. The gas reaches the drift through a 0.1 s smoothing (`gasLag`), so on/off keys, a GAS button and part throttle all work.
  It fades in with speed like the rear's looseness and is off on grass (`surfaces.grass.gas: 0`). No key = no change (letting go
  and countersteer are untouched).
- Per car `gasDrift` (× both): Kestrel 1.0, Strada 0.6, Nightjar 1.2. The Kestrel's own grip already holds it in on the gas, so
  at 1.0 it still reacts the least.
- `overHold` 0.3: past the hold angle the front tyres stop pulling the nose further in when the wheel lock can't countersteer
  enough. This is what makes a lift in a big slide safe.
- For 0.4 s after a handbrake pull or brake tap (`gasKick`), lifting and `overHold` don't fight the swing (the handbrake turn stays
  as fast as before).

**Measured (key held, 80 km/h; full gas / gas off, angle in the last 0.5 s of 2 s; before → after):**

| | Kestrel GT4 | Strada HF | Nightjar KR |
|---|---|---|---|
| Gravel: full / lifted (difference) | 14.8 / 18.3 (−3.6) → 18.1 / 13.2 (+4.9) | 27.4 / 23.4 (+3.9) → 27.4 / 19.7 (+7.7) | 32.0 / 32.7 (−0.7) → 32.0 / 21.4 (+10.6) |
| Dirt | 17.7 / 20.1 (−2.4) → 20.6 / 14.4 (+6.2) | 30.2 / 24.3 (+5.9) → 30.2 / 20.2 (+10.0) | 32.6 / 33.0 (−0.4) → 32.6 / 21.6 (+11.0) |
| Snow | 22.4 / 22.7 (−0.3) → 24.6 / 16.0 (+8.6) | 30.9 / 26.7 (+4.2) → 30.8 / 21.4 (+9.4) | 33.5 / 33.3 (+0.2) → 33.5 / 21.8 (+11.7) |
| Tarmac | 2.5 / 3.8 → 2.5 / 3.4 | 2.9 / 4.7 → 2.9 / 4.4 | 3.8 / 15.5 → 3.8 / 10.1 |
| Lift on gravel: slide smaller after 0.5 s (half the change done in) | −0.3° → 6.9° (0.33 s) | 3.2° → 4.7° (0.16 s) | −0.6° → 5.2° (0.52 s) |
| Speed after 2 s, full / lifted (gravel, km/h) | 129 / 88 → 128 / 89 | 129 / 87 → 129 / 88 | 132 / 91 → 131 / 92 |
| Path radius full / lifted (gravel, m) | 76 / 57 → 74 / 56 | 76 / 62 → 76 / 62 | 75 / 66 → 75 / 67 |
| Biggest slide after a lift, 60–120 km/h, gravel/dirt/snow | 25° → 27° | 54° (snow, 100–120 km/h) → 34° | 34° → 34° |
| Full gas 4 s from a held drift, 60/90/120 km/h, max | 25° → 27° | 44° → 34° | 34° → 34° |
| Lift right after a 0.3 s handbrake pull, gravel 80, max | 39° → 39° | 54° → 40° | 56° → 54° (in the pull itself) |

The line: lifting tightens it about as much as before (it is mostly the speed you lose), but now the nose comes in with it instead
of the car staying (or getting more) sideways. At 120 km/h on gravel the Strada's difference drops to 4.2° (Kestrel 5.8°).
On tarmac Kestrel and Strada barely slide (by design); the Nightjar on tarmac still grips on full gas unless a handbrake pull or
brake tap starts the drift, after which the gas steers it as on gravel.

**Existing targets (`node tests/run.js`: 362 pass, 0 fail):** all hold. The skid pad's held-key test uses "cruise" (gas on below the
target speed, off above), which in a slide means long full-gas and no-gas stretches, so some held-key numbers moved:
Kestrel gravel 14.3–18.0 → 13.5–18.0°, snow 17.9–24.0 → 15.7–21.2°; Strada gravel 18.3–27.9 → 16.7–26.9°, snow 19.2–26.3 →
16.8–29.1°; Nightjar gravel 31.9–32.7 → 28.5–32.7°; tarmac Nightjar 12.3–15.1 → 11.6–14.1°. Pairs: Strada over Kestrel +6.1 / +5.6°
(gravel/dirt, need 4), Nightjar over Strada +8.8 / +8.4° (need 7). Spin test improved (Strada grass 46° / 0.24 s → 38° / 0 s,
Nightjar grass 46° / 0.27 s → 36° / 0 s). Letting go ≤ 0.67 s (grass 1.05 s), no overshoot. Wind-on unchanged. Handbrake turns
unchanged (1.10 / 1.03 / 0.91 s; auto gas 1.09 / 1.13 / 0.97 s). Long drift with the gas off: the Nightjar now settles at 20.8° ±1.4
(was 32.3° ±1.9, gas off now tucks it in) and keeps 69.2% of its speed (+5.3 points over the Strada's 60.6%, need 4).
Phone (auto gas + brake tap): within 1° of before except Strada snow (turns 29.4° → 36.4° with the tap, peak 39.5° → 34.9°).

**Bot** (`node tests/run.js bot --record`): 0 spins, 0 rescues, 0.0 s off road on every run (the Nightjar had 1.5 s on Kettle Ridge).
Kestrel and Strada within 0.4%. Nightjar: Kettle Ridge 95.00 → 91.38 s (−3.8%: the old run had a 1.5 s trip off the road, now
clean; still 1.44 s slower than the Strada), Vulture Ledge 87.76 → 89.38 (+1.8%), Sakura 88.48 → 88.43, Thornwick 93.94 → 93.95.
Clock margins unchanged (tightest 8.9 s). The Nightjar is never faster than the faster of Kestrel and Strada (smallest gap
Thornwick, +0.21 s). Robustness: the Nightjar's bot run on Kettle Ridge is seed-sensitive (91–102 s for small value changes, as
before this change); with its stats under the Kestrel's and Strada's seeds, 8 runs stay ≤ 6.7 s off road with no rescue (the old
behaviour under the same seeds: one Thornwick run 28 s off road with a rescue).

**Proposed new measured targets** (main session writes `CLAUDE.md` after the owner's yes; QA to add the checks):
- Gas control (gravel and dirt, 80 km/h, key held, full gas 1.5 s, then 2 s full gas vs gas off, angle over the last 0.5 s):
  full gas slides at least Kestrel 4°, Strada 6°, Nightjar 9° more than lifted, and Kestrel < Strada < Nightjar.
- Lifting tucks in: 0.5 s after lifting the slide is at least 4° smaller.
- Lifting in a held drift (gravel, dirt, snow, 60–120 km/h) never swings it past 45°; full gas for 4 s in a held drift: never past 90°, at most 0.5 s past 45°.
- The Nightjar's long drift (gas off) only keeps its ±4° and speed-kept lines; its angle is now set by the gas.

**Proposed rule wording:**
> 2. The rear can let go before the front. On loose surfaces at speed the tail swings out by itself; throttle, a brake tap,
>    lifting off on the way into a corner and the handbrake swing it out more. Holding a key settles the slide at an angle set by
>    surface, car and gas: more gas holds it wider, lifting tucks the nose in.
> 4. The car never spins by itself: past 42° of slide it resists the slide growing, a caught or released slide does not swing
>    back the other way, and neither full gas nor lifting in a held slide swings it past 45°.

### 2026-11-12 · UI: GAS button is the phone default, auto gas becomes an option
**Decision:** on touch, auto gas is off by default. The GAS button (right thumb, tall, next to BRAKE and HB) is full throttle while held and lift when let go.
Auto gas stays as "Auto gas: On/Off" in the pause menu and the menu help, saved as `rallyAutoGas`; when on, the GAS button is hidden and everything works as before
(`keepGasSlide`, brake tap, handbrake lift). Keyboard unchanged. Works with button steering and tilt (gas is a key, steering is separate); thumbs can slide GAS to BRAKE.
**Why:** owner, 2026-11-12: with auto gas they cannot choose how much gas to give, so they brake mid-turn. Choice offered: "Gas button on screen".
**Saved settings:** the old code only wrote `rallyAutoGas` when the player pressed the toggle (`'on'` or `'off'`); the default was never saved. So no saved value means
"never touched it" and now gives the new default (button). A saved `'on'` or `'off'` is a real choice and is kept. Nobody is moved by force, and nobody who chose is overridden.
**Tests:** `mobile` (GAS present, ≥ 40 px, right of BRAKE, no overlaps, also with tilt, and hidden with auto gas on), `phone` (GAS is the default path: steer + gas + handbrake,
throttle 1 held / 0 lifted, light, thumb slide to BRAKE; auto gas checks now switch the option on first and check the saved value). `handling.test.js` skid pad auto gas checks unchanged.

---

### 2026-11-24 · Region: stages get a shared real-world setting (Brindmark)
**Decision:** the owner asked "Make the tracks more in tune with the area around ... fit into a context, like it's in a real world." Answers: (1) how lively: **Rich** (towns, farms, power lines, trains, chimney smoke, cattle, many buildings, far landmarks); (2) region: **full region map**, the same invented place names on signposts across stages, plus a map in the menu showing where each stage is; (3) run-in and run-out roads: **scenery only, not drivable**. The setting is an invented island, Brindmark, with five districts (one per stage); names, distances, map grid and sign style are in `docs/region.md`.
**Why:** each stage started "in the middle of nowhere". Shared names and a map make five different looks (forest, alpine, Japan, castle, desert) feel like one place. Scenery only means no change to handling, stage roads, clocks or bot times.
**Numbers:** none measured yet. Bot times must stay unchanged in every stage PR.
**Names:** QA flagged names that match real places, so they were changed before any stage uses them (checked from memory, no web search): Varnholm to Brindmark, Port Varn to Port Sallow, Highgate to Skarnfell (Alps, Lodge, town), Minato to Hamaro, Kazemi to Kazeura, Fenmouth to Saltreach, Alderby to Birkwen, Coldwater Dam to Greywater Dam, Dry Fork to Ember Fork, River Wend to River Teal, River Aldwater to River Birkwater. Distances unchanged except Ember Fork on SS4 (112 became 114 = Thornwick 44 + Port Sallow 70). Thornwick, Kettle Ridge, Vulture Ledge, Sakura Touge are existing stage names and stay.

### 2026-11-12 · Tracks: SS5 Red Mesa Run (desert canyon at sunset), drivable stage
**Decision:**
- New stage `redmesa` (theme `desert`, seed 59), between SS4 and the Test Track, so the championship is now 5 stages. About 2870 m with the run-out (finish at 2723 m).
- Route: dirt opener with two fast sweepers (R35/260, L60/150, L40/220) and a 90 right (R60); tarmac mining road from 920 m (L25/300, R90/30, L50/70 + R50/70 chicane, L120/28); gravel canyon from 1465 m (R150/20 hairpin, L45/180, R70/90, a 150 m straight with the crest jump at 2000 m, L60/100); dirt finish from 2175 m (R40/240, L100/45, R45/160). No loose corner tighter than radius 20. No snow, no water.
- Surfaces `[0 dirt, 920 tarmac, 1465 gravel, 2175 dirt]`. Checkpoints 640 / 1180 / 1730 / 2380. Crest jump 1.9 m at 2000 m. Bridge hump: a 0.6 m `bump` at 884 m where the dry wash crosses the road.
- Ground: `terrain: 'blend'` with `mesaHeight` (rolling hardpan + terraced red mesas + a wide dry wash 4.6 m deep). The road follows `mesaBase` (no mesas, no wash), so the wash and the mesas are only beside the road, like the SS4 moat. Mesas are part of the ground: no extra meshes. The producer's idea of `terrain: 'cliff'` was not used: it puts a wall on one side and a drop on the other, which is the SS2 look, and this stage is meant to be open.
- Scenery (`sceneryDesert`, themes.js): cacti and dead trees (two merged, instanced meshes of 6-sided prisms), red boulders, red rock-bank faces 9 m out (`rockFace`, tint) on 75% of stretches. Nothing solid within 8.6 m of the road edge. Distant ridges are painted by the sky as on SS2. Rock caps are `none` on this theme (no moss). Ground colour: red rock banded in layers where it is steep or high, sand elsewhere (stage-build.js `desert` branch).
- Producer's route numbers were about 3370 m long (the opener alone was 1014 m): the plan said about 2300 m, so the straights were cut and the sections moved (see the list above) until the bot ran about 88 s, like SS1 to SS4.
- Clock: `timeStart` 33, `timeExt` [24, 24, 22, 14] (total 117 s). `refTime` 104 (Kestrel bot 88.3 s, +17.7%).
**Bot (Kestrel / Strada):** 88.33 s / 87.56 s, off road 0.0 s, 0 spins, 0 rescues. Clock margin at the checkpoints (before each bonus): 11.7 / 20.4 / 23.1 / 26.3 s, finish 28.7 s (tightest 11.7 s at checkpoint 1; Strada 11.9 s). Nightjar KR (cars/nightjar 07c00f1 with this stage patched in): 88.31 s, off road 0.0 s, 0 spins, 0 rescues, tightest margin 11.7 s, finish 28.7 s. The Nightjar row goes into `expected.json` after its PR is merged (only the Kestrel and Strada rows are recorded here).
**Jump:** crest at 2000 m, bot at about 130 km/h, peak 1.9 m, airborne about 24 m, lands flat (up vector 0.99 on touchdown, no slide).
**Not done:** the pace notes use the normal wording (no special note for the bridge hump); art redoes the `look` block (a first warm sunset copy of SS2); green bushes and tufts from `buildNature` (art/trees.js) still show on this stage and should be sand/scrub colours.

### 2026-11-12 · Audio: a bad number can no longer throw inside the sound code
**Decision:** every value written to an AudioParam now goes through `audFin(x, fallback)` (non-finite becomes the fallback), and `updateAudio` clamps `dt` to 0..0.25 s and resets `boost` / surface weights if they ever turn non-finite.
**Why:** QA's flow test once logged "Failed to set the 'value' property on 'AudioParam': The provided float value is non-finite" during pause and rescue. It did not repeat, so the exact source was not caught. Suspects: a NaN rpm/speed on the frame after a rescue teleport, or a bad dt after resume. No sound design or volume changed.

### 2026-11-12 · QA: the test kit checks the Nightjar KR against its own targets
**Decision:** the Nightjar's targets are in `CLAUDE.md` (owner approved a slidey third car); the tests now check them. No target value was
invented here: every number below is the one in `CLAUDE.md`, and Kestrel and Strada keep exactly their old values.
- `expected.json` → `handling.perCar["Nightjar KR"]`: its own held-key slide ranges (keys and full phone tilt use the same ones: tarmac 8–24°
  and at least 10° from 80 km/h up, gravel/dirt/snow 26–38°), grass at most 42°, letting go 1.0 s (grass 1.8 s). Cars not listed there use the shared values.
- `handling.slideMorePairs` replaces `stradaExtraDeg` and the hard-coded car order: Strada over Kestrel by 4°, Nightjar over Strada by 7° (gravel, dirt, average over the speeds).
- New skid pad mode `long` and check "long drift": gravel, 80 km/h, key held 4 s, gas off; angle within ±4° of its average from 1.5 s, and the Nightjar keeps
  at least 4 points more speed than the better of Kestrel and Strada. The spread is the biggest distance from the average (as in handling's own measurement).
  Measured on this branch: Nightjar 32.3° ±1.9, 66.5% kept; Kestrel 60.4%; Strada 58.5% (+6.0 points).
- `bot.neverFasterThan`: on every stage the Nightjar's bot time must not beat the faster of Kestrel and Strada (smallest gap Thornwick, +0.19 s).
- `mobile.carCount` (3): the menu must show one chip per car, all on screen and at least 30 px high/wide; the best-times check only touches cars 1 and 2, so it holds for any car count.
- Bot times for the Nightjar were recorded by handling in the entry below; Kestrel and Strada times are unchanged.

### 2026-11-12 · Handling: third car, Nightjar KR, tuned for long drifts
**Request (owner):** "Yes make a third car. Make it slidey, distinctly different handling than the other two. The car should
be really built to handle long drifts. Keep damage for looks only." The owner's yes covers this car having its own slide
targets; rules 1–6 hold for it unchanged (spin guard stays at 42°, letting go straightens it, surfaces never change the wind-on).

**Stats** (`CONFIG.cars[2]`): accel 1.0, top 1.0, grip 1.0, drift 1.04, turn 1.05, rear 0.85, rearDrive 1.15, plus its own
handling fields: `slideBite` 4 (`biteAfter` 0.6 s, `biteRamp` 0.6 s), `slideCatch` 0.4, `slideKeep` 0.9, `slideFrom` 8, `slideFull` 15.
Damage stays drawn only (art's scuffs; no physics).

**How it works (`handling/car.js`):** a car may now override `slideCatch`, `slideKeep`, `slideFrom`, `slideFull`, and set
`slideBite`. Kestrel and Strada set none of them and drive exactly as before (all 124 skid-pad rows and 8 bot runs identical).
- `slideBite`: once a key has been held 0.6 s (fully 0.6 s later), the fronts keep full bite until the slide is within a
  quarter of the hold angle, so a held drift settles near the hold angle (about 32–34° on loose surfaces, under the 36° cap,
  guard.from − 6) instead of at about 0.7× it. Quick taps and corrections never get it: an earlier version without the
  0.6 s delay made the bot leave the road on Kettle Ridge and Thornwick Keep. A handbrake pull or brake tap brings it in at once.
  Phone tilt gets a share from half to full lock. Off on grass (new `CONFIG.arcade.surfaces.grass.bite: 0`): with it, the bot
  swung to 61° on grass while recovering.
- Its own `slideCatch` 0.4 calms slides from steering alone; during a handbrake pull or brake tap it falls back to the global
  0.18, otherwise the handbrake turn took 1.5 s.
- `slideKeep` 0.9: a drift loses less speed than on the other cars; the bot still is never faster than the faster of the other two.

**Measured** (flat skid pad, `node tests/run.js handling` plus a 4 s long-drift run; Kestrel / Strada / Nightjar):

| | Kestrel | Strada | Nightjar |
|---|---|---|---|
| Held slide tarmac 50/80/110/140 km/h | 0.1/2.5/3.3/3.6 | 2.6/3.6/4.1/4.3 | 15.1/14.9/14.5/12.3 |
| Gravel | 14.3/18.0/17.3/16.6 (avg 16.6) | 18.3/27.1/27.9/23.6 (avg 24.2) | 32.6/32.7/32.3/31.9 (avg 32.4, +8.2) |
| Dirt | 15.8/20.2/19.3/17.8 (avg 18.3) | 18.7/27.2/28.9/26.4 (avg 25.3) | 32.9/33.2/32.8/32.4 (avg 32.8, +7.5) |
| Snow | 17.9/24.0/22.3/20.1 | 19.2/23.5/24.3/26.3 | 33.2/33.7/33.4/33.1 |
| Grass (50) | 26.1 | 36.1 | 34.2 |
| First swing-out, worst surface | 32.8 snow, 31.7 grass | 43.3 snow, 47.8 grass | 33.8 snow, 47.1 grass |
| Spin test max / s past 45° | 34° / 0 | 46° / 0.24 s | 46° / 0.27 s (grass); loose roads ≤ 34° |
| Letting go: back under 5° (worst), overshoot | 0.58 s (grass 0.92), 0° | 0.68 s (grass 1.00), 0° | 0.65 s (grass 1.04), 0° |
| Wind-on 50/80/110/140 km/h | 92/100/108/125 ms | same | same, equal on every surface |
| Handbrake 55 km/h gravel, keys / auto gas | 1.10 / 1.09 s | 1.03 / 1.12 s | 0.91 / 0.97 s, peak 54° |
| Long drift, gravel 80 km/h, gas off 4 s: angle 1.5–4 s | 16.9° ±2.2 | 20.8° ±3.3 | 32.3° ±1.9 |
| Long drift, speed kept after 4 s, gas off | 60.4% | 58.5% | 66.5% |
| Long drift, same with the gas held (cruise) | 17.9° ±0.5 | 24.0° ±8.2 | 32.7° ±0.5 |
| Phone full tilt (90 km/h) tarmac / gravel / dirt / snow | inside shared ranges | inside | 14.6 / 32.3 / 32.7 / 33.4° (70% tilt: 3.6 / 15.3 / 15.8 / 16.3°) |

**Bot** (recorded with `node tests/run.js bot --record`; Kestrel and Strada times unchanged): Kettle Ridge 95.00 s (best of
the others 90.04), Vulture Ledge 87.76 (86.94), Sakura Touge 88.48 (87.93), Thornwick Keep 93.94 (93.75). 0 spins, 0 rescues,
off road at most 1.5 s, tightest clock margin 8.9 s. Never faster than the faster of Kestrel and Strada; the smallest gap is
Thornwick, +0.19 s. Robustness: with the Nightjar's stats under the other two cars' rival seeds, 1 of 8 runs went 9.8 s off
road (Thornwick); the Strada's own stats under the three seeds also fail 1 of 12 (Thornwick, 14.2 s). The bot is seed-sensitive
on Thornwick for loose cars; the recorded runs are clean.

**Proposed per-car targets (Nightjar)**, replacing the producer's first draft where measuring showed a limit:
- Held-key slide: tarmac 8–24° and at least 10° at 80 km/h and above (draft: 12°; the 140 km/h slide is still building at the
  2–3 s window, 12.3°, and settles at 14°); gravel, dirt and snow 26–38°; grass at most 42°.
- On gravel and dirt, at least 7° bigger on average than the Strada (draft: 8°; measured +8.2 / +7.5. The 36° hold cap,
  guard.from − 6, is the ceiling: dirt would need 33.3° on average at every speed).
- Long drift (gravel, 80 km/h, key held 4 s, gas off): angle within ±4° of its average from 1.5 s to 4 s (the first 1.5 s is
  the swing-out), and at least 4 points more of its speed kept than the better of Kestrel and Strada (measured +6.1).
- Letting go: back under 5° within 1.0 s (grass 1.8 s), at most 3° past straight.
- Bot: never faster on any stage than the faster of Kestrel and Strada.
- Everything else as the other cars (swing-out ≤ 50°, spin test, wind-on, handbrake, bot clean).
- Phone tilt: the shared full-tilt slide range would need the same per-car ranges as the keys.

### 2026-11-12 · Art: Nightjar KR gets its own body and four liveries
**Decision:** the third car (owner: "slidey, distinctly different, built for long drifts") has an original body, not a recolour of the Strada.
- Shape: long nose (2.2 m ahead of the centre, vs 2.12 / 1.88), low roof set far back, ducktail lip, fat rear haunches with bolt-on flares (about 2.0 m wide over the flares), side-exit pipes, round fender lamps, a big swan-neck rear wing with an accent-colour gurney flap and an accent splitter lip. Eight thin wheel spokes. Wheel centres, radius and centre of mass are untouched (drawn only).
- Cost (High): about 10 000 triangles and 13 draw calls, in line with Kestrel (9 500 / 13) and Strada (9 700 / 13). The Low path uses the same smaller wheel / flare segment counts as the other cars.
- Liveries (plate prefix NJ): Dusk (black, orange; the default so it is not mistaken for the other two), Bone Drift (white, black skid arcs, red sun), Deep Sea (teal, pink and cyan waves), Sandstorm (tan, brown chevrons). Only existing sponsor names are used.
- Code: `BODIES[ci]` replaces the `ci === 0 ? KESTREL : STRADA` picks; Nightjar details in `buildNightjarDetails`. Rivals stay on the two existing bodies. Stats (accel / top / grip / drift / turn / rear / rearDrive) are handling's and untouched here.

### 2026-11-12 · Tracks: earlier, louder warnings for tight corners
**Decision:**
- Hairpin, Square and Full circle calls now end ", brake!" (not where the call already says careful or the well). Sharp corners keep "don't cut".
- Every tight corner (hairpin, square, full circle, sharp) is tagged `tight` and gets `lead` extra metres of warning: +60 m for hairpin/square, +30 m for sharp. The HUD shows (and the co-driver speaks) the call that much earlier, and the "into ..." line reaches 70 m + lead ahead, so a tight corner right behind another is announced while you drive the first. Warning colour (orange) on the pace box for tight corners.
- Why: since the drift fix the car follows its nose on the gas, so full gas into a tight corner runs wide; the player needs the information in time. Measured with the bot (3.4 s call, 60-175 m): tight corners were shown 3.8-5.1 s ahead at bot speed, but a call is hidden behind the previous one until its turn-in, so a hairpin 90-115 m behind another corner was only ~2.2-2.6 s at full gas.
- No layouts, clocks, refTimes or driving changed; bot times unchanged. "Tightens" notes: no stage has a same-direction corner that follows another and gets tighter, so there is nothing to call; not added.
- Touched outside tracks (minimal): `src/ui/visuals-hud.js` (lead in the pace-note pick, `tight` class toggle), `src/page/style.css` (2 lines, warning colour). ui-mobile to confirm.

### 2026-11-12 · UI/mobile: phone performance pass (High costs more since #34/#36)
**Decision:**
- Low particle numbers from #34 confirmed: cap **360**, emission **half**, hit sparks **6**. Reason: a full trail on High makes about 360 dust particles a second (4 wheels x 90) living 1 to 2 s, so High needs the 1000 cap; on Low half the rate gives about 180 a second, which is 250 to 300 alive, inside 360, so the ring buffer never overwrites a live puff in normal driving. Low draws the same trail, thinner. Not changed.
- Auto-drop to Low: threshold **40 ms -> 36 ms** smoothed frame time (under 25 fps -> under about 28 fps), still 3 s in a row after 4 s of driving. The aim is 30 fps; a phone locked at 30 shows 33 ms and is safe, one stuck at 25 to 28 fps now drops instead of staying on High. One frame counts as at most 100 ms in the average, so a single hitch (shader build, tab switch) cannot trigger it. Still one-way (never goes back up by itself), saved, so it cannot flip back and forth. Dropping to Low calls `resize()`, which sets MSAA to 0 and `sharp`/`bloom2` are 0 on Low, so the drop also removes them.
- Ground is now square tiles of 64 x 64 cells (was one mesh of up to 750 000 triangles that was drawn whole every frame). Same vertices, same normals, same look; three.js skips tiles outside the view and `cullFar` skips tiles beyond the fog. In the test browser at 800x360: triangles drawn per frame SS1 730 000 -> 380 000 (High) and 645 000 -> 300 000 (Low); SS3 465 000 -> 215 000 (High). Draw calls +9.
- Particles: when none are alive (most of a tarmac stage) the update loop, the 32 KB buffer upload and the draw call are skipped.
**Touched outside ui-mobile:** `src/tracks/stage-build.js` `buildGround` (how the ground is cut up, not where or what it looks like) and `src/art/effects.js` `updateParticles`/`emit` (skip when idle); both keep the High look pixel-for-pixel.

### 2026-11-12 · Art: sharper modern-retro look (High quality only)
**Decision:**
- Sharper: on High the scene is drawn into a 4x multisampled target (smooth road edges, car, fences) and the post pass adds a limited 4-tap sharpen. Render scale stays 0.72 x dpr (a 1.0 scale with MSAA made the software test browser time out). Low is untouched.
- Punchier stage looks (stages.js `look`): stronger saturation (SS1 1.2 -> 1.32, SS2 1.0 -> 1.14, SS3 1.12 -> 1.26, SS4 1.1 -> 1.24), a little more contrast, warmer and stronger sun, cooler shadow lift. Each stage keeps its time of day.
- Cost on High: no extra scene passes or draw calls; +4 texture taps in the post pass, 4x MSAA on the scene target, no change in pixel count.

### 2026-11-12 · Art: surface trails, sparks, damage looks (package 4)
**Decision:** each surface has its own trail (tan dust gravel/dirt, white spray and flakes on snow, grey tyre haze on tarmac only in a hard slide or wheelspin, brown dust plus green/brown clods on grass), scaling with speed and slide.
Sparks on scrapes are brighter and shorter. After hits the car shows dark scuffs and bare-metal streaks (one pooled mesh, 14 marks, one draw call) and dirt builds up as a tint on the paint (no draw call); both reset when a stage starts.
Particle cap: 1000 on High, 360 on Low (Low emits about half as much; ui-mobile owns the Low path and should confirm). Drawn only: no physics change, handling rules and targets untouched.
**Touched outside art:** `src/ui/visuals-hud.js` per-wheel dust block replaced by one call, `wheelFx(dt, i, w)` in `src/art/effects.js` (no behaviour change for the HUD).

### 2026-11-11 · Handling: in a drift the tyres decide where the car goes, and drifting is never the faster way
**Request (owner):** "as soon as you drift the car goes alot quicker ... its like the wheels on the ground dont dictate
where the car goes ... in a drift the car will keep going in a straight line when accelerating, instead of going where
the nose of the car points. Adjust that."

**Causes found (`handling/car.js` `arcadeForces`, measured on the flat skid pad, from `main` 3eb5336):**
- Cornering, and above all sliding, cost no speed. The grip the loose rear loses was handed back as a side force pushing
  exactly square to the travel (`slideCarry`: bends the path, never scrubs), and 60% of what the real tyres scrub was
  handed back (`slideKeep`). Full throttle, 3 s from 80 km/h: a held drift ended 3–4 km/h short of driving dead straight;
  a 90° drift on snow (Strada) ended 1.4 km/h *faster* than driving straight for the same time.
- Throttle took the carried grip away too: the power slide shrank the rear's side grip *and* the carried grip by the same
  friction circle (down to 20%). So on the gas the tail swung but nothing bent the path: the nose pointed in, the car went on
  straight. Held key + full gas for 3 s on gravel: the nose turned 83°, the travel only 53° (Strada).
- Letting go in a drift on the gas: the nose swung back to the old line instead of the car following the nose (path did
  only 19–45% of the straightening).
- Top speed was checked against the speed along the nose, so a slide at high speed could pass the car's top speed.

**Changes (all `src/handling/`):**
- The carried grip still pushes square to the travel (bends the path toward the nose) but now scrubs speed like a tyre
  leaning across the car would; `slideKeep` 0.6 → 0.75 is now the share of *all* slide scrub kept (tyres and carried grip).
- New `powerCarry` 0.9: the share of the rear side grip that throttle takes which still pulls the car round toward the nose
  (fades in with speed like the rear's looseness, `slideFrom`/`slideFull`). Throttle still swings the tail (rule 2).
- Over-speed drag uses the real speed: no slide past top speed.
- `slideCatch` 0.15 → 0.18 (s): keeps the Strada's first swing-out and spin-test margins where they were on snow.
- Tried and dropped: a whole-car traction circle (drive limited by cornering grip) and an engine-push taper by real speed.
  Both made drifts bog down (Strada to 55–57° slide, 80 → 50 km/h) or pushed the held slide past 32° at 140 km/h.

**Measured (skid pad; full throttle; before → after):**
| What | Kestrel GT4 | Strada HF |
|---|---|---|
| 90° turn of the travel from 80 km/h, gravel, steady 60% part steer (phone tilt, small slide): time, km/h lost vs driving straight as long | 4.88 s, 2.3 km/h → 4.35 s, 2.1 | 6.40 s, 2.5 → 4.36 s, 4.5 |
| Same, held-key drift | 3.93 s, 5.2 → 3.48 s, 5.3 | 5.33 s, 2.9 → 3.57 s, 9.1 |
| Same on snow, drift | 4.97 s, 3.8 → 3.91 s, 6.4 | 6.04 s, −1.4 (faster than straight) → 4.05 s, 8.0 |
| Held key + full gas 3 s, gravel: travel / nose turned | 70° / 86° → 79° / 93° | 53° / 83° → 77° / 103° |
| Same, dirt / snow | 67/86 → 78/96; 56/80 → 71/94 | 53/84 → 76/105; 52/83 → 69/101 |
| Let go after 1.5 s of drift on full gas: share of the slide closed by the path (rest by the nose swinging back) | gravel 45 → 57%, dirt 38 → 51%, snow 31 → 43% | gravel 23 → 60%, dirt 19 → 54%, snow 18 → 37% |
| Full gas through a 40 m gravel corner (bot-style aim): runs wide by | 28 m → 23 m | 47 m → 28 m |
| Full gas held drift 3 s from 160 km/h vs straight (snow) | 0.3 → 1.7 km/h slower | 3.2 faster → 0.2 slower |
- A drift now costs about 2× the speed of a gripping corner of the same turn (gravel/dirt/snow), and turns the corner sooner.
- At 160 km/h a full-gas drift still gains about as much as driving straight (it can't pass top speed any more).

**Targets (all still hold, `node tests/run.js`: 227 pass, 0 fail):** held-key slide tarmac 0.1–4.3°, gravel 14.3–27.9°,
dirt 15.8–28.9°, snow 17.9–26.3°, grass 26–36°; first swing-out ≤ 47.8° (was 47.7); spin test max 46°, Strada snow
0.35 → 0.00 s past 45°, grass 0.25 → 0.24 s; letting go ≤ 0.68 s (grass 1.00 s), no overshoot; wind-on unchanged
92/100/108/125 ms on every surface; Strada slides +8°/+8° more than Kestrel on gravel/dirt; handbrake turn 1.02/1.00 →
1.10/1.03 s (auto gas 1.03/1.06 → 1.09/1.12 s, limit 1.2); phone tilt unchanged within 0.5°, part-tilt wobble ≤ 2.7°;
auto gas + brake tap never past 45° (Strada snow 0.49 → 0.00 s), turns 3–14° more than before.

**Bot (unchanged autopilot), old → new s:** Kettle Ridge 90.58 → 90.46 / 90.10 → 90.04; Vulture Ledge 87.47 → 87.39 /
87.37 → 86.94; Sakura Touge 88.21 → 88.51 / 87.93 → 87.93; Thornwick Keep 94.26 → 94.08 / 97.29 → 93.75 (Strada's 3.7 s
off-road gone). 0 spins, 0 rescues, clock margins unchanged (tightest 8.9 s, Vulture Ledge). Times recorded in
`tests/expected.json` → `bot.times` (all within 3% of the old expected times; the Strada at Thornwick moved −2.4%).
No other expected value changed.

**Proposed wording for rule 5 in `CLAUDE.md`** (the main session edits it after the owner says yes; no measured target changes):
> 5. A held slide corners almost as hard as gripping and is the stylish way round a loose corner, but it costs a little
>    speed: it is never faster than a clean line. On the throttle the tyres pull the car where the nose points.

---

### 2026-11-11 · Studio: dashboard updated at every step
**Request (owner):** "Make the dashboard live at all times."
**Decision:** the main session updates the studio dashboard whenever a department starts, finishes or gets stuck, when an
owner question comes up or is answered, when a roadmap item moves, and after every merge (rule in `CLAUDE.md`, "The owner").
Each data file now says how it stays current and shows as stale after 24 h (departments, waiting) or 48 h (roadmap, shipped).
**Why not fully automatic:** the dashboard can only read live data through a claude.ai connector, and no GitHub connector
is available to it. Department status and owner questions live only in the working session, so they can't be read live anyway.
If a GitHub connector becomes available, "Shipped" and "Roadmap" could read straight from GitHub.

---

### 2026-11-10 · Tracks: stages checked and adjusted for the new driving
**Request (owner):** "Make that live, make sure the stages are tested and adjusted for the driving if need be."
**How checked:** the bot plus scripted drivers on all 4 stages, both cars: pushing 17% / 35% over the bot's corner speed, late braking,
handbrake into every hairpin, lifting mid-corner, full-speed jumps. Logged every wall hit, off-road spot, drop and landing.
**Found and fixed:**
- Vulture Ledge hairpin (s 1075-1122): the rock wall on the inside turned into a drop wall half-way round, so a car cutting the inside hit a
  wall and stopped (2 km/h). This was the whole Kestrel-is-6-s-slower problem (Kestrel 93.2 s, Strada 87.0 s). The change from wall to
  drop now happens on the straight after the hairpin (`cliffSides` keys 1080/1125 -> 1122/1175). Kestrel now 87.5 s, 0 hits.
- Pace notes: on tarmac "Easy" needs a 150 m radius (110 m elsewhere). A 110 m tarmac corner is only about 147 km/h in the new driving, so
  Sakura's first sweeper (s 405) now reads "Medium right, downhill" and the r140 corner in town "Medium right".
- Sakura Touge: tree trunks closer than 7 m to the road edge are looks only (a car sliding wide at 150 km/h runs onto open ground).
**Checked and fine:** jumps at full speed on every stage (Kettle 54 m / 3.3 m high, Vulture 0.8 s, Thornwick 0.9 s) land flat, no slide,
no spin. Handbrake into hairpins and lifting mid-corner: no wall hits except scrapes along the outside wall of Vulture's hairpin.
Overspeed (+35%) runs off the road at the outside of corners with open ground, and are slowed by grass, as intended.
**Clocks:** first-checkpoint margin of the bot now >= 8.9 s everywhere (Vulture timeStart 29 -> 30, Sakura 24 -> 26); finish margin >= 25 s.
**refTime** (rivals about 15-20% slower than the bot): Vulture 107 -> 104 (was 22%); Kettle 109 (20%), Sakura 102 (15%), Thornwick 111 (17%) unchanged.
**Bot times old -> new (recorded):** Kettle 91.51 -> 90.85 / 92.55 -> 90.77; Vulture 88.81 -> 87.46 / 88.34 -> 87.52;
Sakura 87.95 -> 88.53 / 88.13 -> 88.63; Thornwick 94.73 -> 94.22 / 95.53 -> 95.13 (Kestrel / Strada).

---

### 2026-11-10 · QA: tests rewritten for the new driving (owner approved the driving and its targets)
**Request (owner):** "Driving is fine for now. Make that live, make sure the stages are tested and adjusted for the driving."
**Handling test** (`tests/handling.test.js`, `tests/lib/skidpad.js`, `expected.json` "handling") now checks the targets of the
2026-11-07 entry, both cars. Worst measured value vs the limit:
- Held-key slide: tarmac 0.1-4.3 deg (0-6); gravel 14.6-28.1, dirt 16.2-28.3, snow 18.8-26.9 (12-32); grass 26.2 / 35.8 (max 40).
- First swing-out: worst Strada grass 47.7 deg, snow 46.9 (max 50).
- Spin test 60/90/120 km/h, every surface: worst max 47 deg (Strada grass), never past 90; worst time past 45 deg 0.35 s (Strada snow 120), limit 0.5.
- Letting go: back under 5 deg in 0.44-0.69 s on gravel/dirt/snow (limit 0.8), overshoot 0 deg (limit 3).
- Steering wound on: 92 / 100 / 108 / 125 ms at 50 / 80 / 110 / 140 km/h, identical on every surface (67-100 up to 80 km/h).
- Strada vs Kestrel average slide: gravel +8.7 deg, dirt +7.2 (needs 4).
- Handbrake 55 km/h gravel: 90 deg turned at 1.02 s (Kestrel), 1.00 s (Strada); peaks 46 / 50 deg, no spin (limit 1.2 s).
- Dropped: "slide 2-10 deg", "no drift from steering" (drifts start naturally now), "car response same on all surfaces" (differs on purpose).
**Value I had to set myself (not in the proposal):** letting go on grass is slower: Kestrel 0.98 s, Strada 1.08 s to get under 5 deg,
so grass gets its own limit of 1.5 s (`recoverS.grass`). Measured, not designed. Handling may tighten it if wanted.
**Bot:** aims by the direction of travel (not the nose), the one-line change from the 2026-11-07 experiment. "Unrequested drifts"
is gone; the clean-run check is now "no spins (past 90 deg), no rescues", plus a new check "clock holds at every checkpoint"
(seconds left on arrival at each checkpoint and the finish must be > 0). Finish, clock and off-road <= 8 s checks unchanged.
**Bot results (times not re-recorded yet; tracks may still change stages):** time s / off-road s / tightest clock margin s:
Kettle Ridge 90.85 / 0.0 / 10.5 (Kestrel), 90.77 / 0.0 / 10.7 (Strada); Vulture Ledge 93.23 / 0.8 / 7.9, 87.03 / 0.0 / 8.2;
Sakura Touge 88.53 / 0.0 / 7.0, 88.63 / 0.0 / 7.3; Thornwick Keep 94.22 / 0.0 / 12.2, 95.13 / 1.2 / 12.4. 0 spins, 0 rescues.
Old time windows: only Vulture Ledge / Kestrel (93.23 vs 86.1-91.5) fails until times are re-recorded.

---

### 2026-11-07 · New driving model: 90s arcade rally slides, weight you can see (PROPOSAL, owner to try the preview)
**Request (owner):** "The game feels static ... take the way the driving is in that video [a 1990s arcade rally game] as
inspiration." What bothered them: (1) on rails, the car never slides or rotates by itself; (2) drifts feel fake (only from
handbrake / brake tap, canned angle); (3) no weight (no lean, dive, squat, bounce). Drifts should start naturally from
steering hard at speed, held by throttle and steering; handbrake for tight turns. Owner approved rewriting the four
handling rules; they try a preview before it goes live. Owner, 2026-11-07: "First focus on the driving ... only after that
worry about the current stages, timings etc." So bot times and stage clocks are reported here, not re-recorded.

**The model (handling/car.js `arcadeForces`, all values in `CONFIG.arcade`):** a two-axle car with simple, forgiving tyres.
- A held key asks the *front* tyres for grip towards that side, measured from where the front axle is going. No key = the
  front wheels follow the slide (automatic countersteer), so letting go straightens the car.
- Each axle has its own grip limit (surface × car × load from the suspension). On loose surfaces the *rear* has less grip
  than the front (`surfaces.*.rear`), so at speed the tail swings out by itself. Throttle (`powerSlide`), a brake tap
  (`brakeSlide`), lifting off (weight forward, `weightShift`) and the handbrake (`handbrakeGrip`) loosen it more.
- As the slide grows, a held key asks for less front grip (`slideHold`, `slideCatch`), so the slide settles at an angle set
  by the surface and the car. The spin guard (`guard`, from 42°) stops the rest; `catchDamp` / `settle` stop swing-back.
- Sliding is the fast way round: the grip lost to the loose rear is handed back as a side force at the centre of mass
  (`slideCarry`), and most of the speed a slide scrubs is kept (`slideKeep`). The engine pushes along the nose.
- Handbrake pull or brake tap while steering = "drift memory" for that corner (`drift.looser`, `drift.holdExtra`): looser
  rear, bigger angle, also on tarmac. Ends after `drift.release` (0.32 s) of neutral steering, on countersteer, or when the slide ends.
- `car.drift` now means "sliding more than 12° at speed" (off below 7°), however it started. HUD / sound / dust / replays use it as before.
- Weight: `car.vis` (roll, pitch, heave) is a spring-damper driven by the car's real accelerations (`arcade.body`), drawn on
  the body mesh only (wheels stay on the road). One 3-line edit in `ui/visuals-hud.js` (ui-mobile's file) applies it to
  `bodyRoot`; level in replays. Physics is unaffected.
- Cars: Kestrel GT4 grip 1.06, rear 1.0, drift 0.85, rearDrive 0.85 (planted 4WD); Strada HF grip 0.97, rear 0.95, drift 1.05,
  turn 1.12 (rotates quicker), rearDrive 1.15 (more power slide). New car stats `rear`, `rearDrive`.
- Unchanged: steering wind-on rates (keys and tilt), top speed, acceleration, braking, jumps (`airFloat`), `maxG` / `top`
  per surface (the bot and rivals read them), suspension, 120 Hz fixed step, determinism.

**Measured (flat skid pad, the `tests/lib/skidpad.js` method plus scratch experiments; both cars):**
| What | Kestrel GT4 | Strada HF |
|---|---|---|
| Held-key slide, tarmac 50–140 km/h | 0.1–3.6° | 2.8–4.3° |
| Held-key slide, gravel / dirt / snow 50–140 km/h | 14.6–18.4 / 16.2–21.0 / 18.8–25.1° | 20.4–28.1 / 20.7–28.3 / 19.1–26.9° |
| Held-key slide, grass 50 km/h | 26° | 36° |
| First swing-out peak while holding a key (60–120 km/h, loose) | 21–35° | 38–47° |
| Time to pass 10° (held key, loose, 60–120 km/h) | 0.47–0.60 s | 0.40–0.57 s |
| Release the key from a held slide: back under 5° | 0.47–0.56 s, overshoot 0° | 0.45–0.68 s, overshoot 0° |
| Catch: 0.2 / 0.35 s opposite key from a gravel slide at 90 | swings past straight 0 / 1° | 0 / 3° |
| Spin test: full lock + full throttle 4 s, 60/90/120, every surface | max 34°, never past 45° | max 46°, 0.35 s past 45° (snow 120), never past 90° |
| Cornering in a held slide (lat g, loose) / limit maxG × grip | 1.03–1.33 g (0.89–0.97 of the limit) | 0.88–1.14 g (0.84–0.92 of the limit) |
| Speed kept: 2 s coasting from 90, held key vs straight | −5 km/h (gravel, 24° slide) | −5 km/h (gravel, 31° slide) |
| Throttle in a gravel slide (half → full) / lift-off | 14 → 15°; lifting tucks the nose in (rotation +7% gravel, +25% tarmac) | 19 → 30°; lift: rotation +12% gravel, +24% tarmac |
| Handbrake hairpin, gravel 55 km/h, HB 0.4 s: 90° turned in | 1.03 s (no HB: 1.99 s), peak 46°, no spin | 0.99 s (no HB: 2.18 s), peak 51° |
| Brake tap mid-corner, tarmac 90 km/h: peak slide | 22° | 33° |
| Steering wound on (key press → full) | 92 / 100 / 108 / 125 ms at 50 / 80 / 110 / 140 km/h, same on every surface (unchanged) | same |
| Tilt steering, gravel 90: 20 / 40 / 70 / 100% tilt | 3 / 6 / 15 / 19° slide | 3 / 7 / 23 / 28° |
| Body (drawn): full braking / full power / cornering on tarmac | nose dips 3.5–4.5°, squats ~2°, leans ~4° (on top of the springs' own movement); landings compress ~0.2 m and bounce once | same |

**Bot (unchanged autopilot; never uses the handbrake), old → new time s / off-road s:**
Kettle Ridge Kestrel 91.51 → 93.33 / 1.7, Strada 92.55 → 98.86 / 8.0; Vulture Ledge Kestrel 88.81 → 89.55 / 0.0, Strada
88.34 → 95.12 / 3.7; Sakura Touge Kestrel 87.95 → 88.68 / 0.0, Strada 88.13 → 89.97 / 0.6; Thornwick Keep Kestrel 94.73 →
96.73 / 0.1, Strada 95.53 → 121.52 / 35.3 (1 rescue). 0 spins everywhere. All beat their stage clock.
The bot aims with the car's *nose*; in a 20–30° slide the nose points inside the corner, so it lets go of the key too early
and runs wide (worst with the slidier Strada). The same bot aiming with the *direction of travel* (scratch experiment, one
line changed) drives every stage clean: 90.76 / 90.77, 90.43 / 87.03, 88.50 / 88.63, 94.13 / 95.13 s, off-road ≤ 1.8 s,
0 spins, 0 rescues. So the car can be driven clean and as fast as before; sliding is not slower. Suggestion for qa (their call):
aim the bot with the direction of travel, then re-record times after the owner approves the feel.

**Proposed replacement for CLAUDE.md "Handling rules" and "Measured targets"** (the main session edits CLAUDE.md after the owner says yes):

> ## Handling rules (do not break without the owner's approval)
>
> 1. Steering asks the front tyres for grip towards the key, measured from where the car is going. With no key the front
>    wheels follow the slide (automatic countersteer), so letting go always straightens the car.
> 2. The rear can let go before the front. On loose surfaces at speed the tail swings out by itself; throttle, a brake tap,
>    lifting off and the handbrake swing it out more. Holding a key settles the slide at an angle set by surface and car.
> 3. Surfaces change grip and how easily the rear lets go, never how fast the steering winds on.
> 4. The car never spins by itself: past 42° of slide it resists the slide growing, and a caught or released slide does
>    not swing back the other way.
> 5. A held slide is the fast way round a loose corner: it corners almost as hard as gripping and keeps its speed.
> 6. The body shows weight (lean, dive, squat, bounce) from the car's real accelerations; it is drawn only and never changes the physics.
>
> Measured targets (flat skid pad per surface, both cars, 50–140 km/h; checked by `tests/handling.test.js` and `tests/bot.test.js`):
> - Held-key slide: tarmac 0–6°; gravel, dirt and snow 12–32°; grass at most 40°.
> - First swing-out while holding a key: at most 50°.
> - Spin test (full lock + full throttle for 4 s from 60 / 90 / 120 km/h, every surface): never past 90°, at most 0.5 s past 45°.
> - Letting go of the key from a held slide: back under 5° within 0.8 s, at most 3° past straight.
> - Steering wound on (key press → full): 67–100 ms up to 80 km/h, the same on every surface at every speed.
> - Strada vs Kestrel: the Strada's held-key slide on gravel and dirt is at least 4° bigger on average.
> - Handbrake: at 55 km/h on gravel, 0.4 s of handbrake with full lock turns the car 90° within 1.2 s, without spinning.
> - Bot: finishes every stage with both cars, 0 spins, 0 rescues, off-road at most 8 s per stage.

**Test results on this branch (`node tests/run.js`, 52 pass / 35 fail):** build, load, mobile pass. Failing, all expected
under the old rules: handling "held-key slide 2–10°" (all surfaces but Strada tarmac; Kestrel tarmac 50 km/h is 0.1°, under the
old 2°), "no drift from steering alone" (loose surfaces and grass), "turn-in same on all surfaces" (the steering part is
identical; the "car response" part now differs by surface on purpose, 117–333 ms). Bot: "unrequested drifts" (1–28 per run:
drifts now start naturally), "time in window" for 3 Strada runs, and Thornwick Keep / Strada off-road 35.3 s and 1 rescue (see bot note above).
**Next:** owner tries the preview (best on the new test stage that tracks is building). If yes: main session puts the rules
above into CLAUDE.md, qa rewrites `tests/handling.test.js` to the new targets (spin test, recovery, car difference), retires
"unrequested drifts", decides on the bot's aim, then re-records times and checks the stage clocks with tracks.

### 2026-11-05 · three.js upgrade: r128 -> 0.186.1, same look on purpose
**Request (owner):** "Upgrade three.js to the newest version."
**Decision:** 0.186.1, not 0.187.0 (released 6 days earlier; we picked the one that has had a little time to settle). Loaded as an ES module through an inline import map from cdn.jsdelivr.net with the exact version; the main script is `<script type="module">`. `tools/build.js` now validates module scripts. The test kit serves r128 and 0.186.1 from `node_modules` (`package.json`: three 0.186.1 + `three-r128` alias) and fails if the game asks for any other version.
**Same look on purpose:** colour management off (`ColorManagement.enabled = false`, LinearSRGB output) and light intensities x pi, which reproduces r128's look; `PCFSoftShadowMap` -> `PCFShadowMap` (soft type removed in r186); one shader fix. Bot and handling results identical (no handling rule or target changed).
**Reason:** the upgrade should change nothing the owner sees, so any difference is a bug and easy to spot; mixing a look change into it would hide problems.
**Follow-up:** a proper colour-managed (sRGB) pipeline, best done in the car-models step when the materials are redone anyway.

### 2026-11-05 · Real 3D models and liveries: owner's choices
**Request (owner):** "make real 3D models for everything ... a modern rendition of [a 1990s arcade rally game]: the retro styling but with higher resolution", and "add different liveries for the player car".
**Owner's choices:** models are built in code (no model files); Kestrel = 1990s Japanese 4WD rally coupe, Strada = boxy hot hatch, handling characters unchanged; 4 original liveries per car, picked in the menu and remembered on the device; rivals get their own liveries.
**Constraint:** original designs only: no real brands, and no copies of that game's cars, liveries or tracks.
**Reason:** code-built models keep the page one self-contained file; unchanged handling means no rule or target is touched.

### 2026-11-05 · HUD redesign: small, phone-first, centre of the screen clear
**Request (owner, after phone testing; game ran fine, no issues):** the HUD clogs the screen and corner calls block the view; make them a lot smaller, redesign the HUD smaller and less cluttered.
**Decision:** design for the phone (800x360) first; the centre of the screen stays clear. Done by ui-mobile together with graphics step 6 "Retro HUD" (so step 6 was done out of order on purpose). Pace note is a one-line chip under the countdown; banners are small and in the upper area; moderate yellow countdown; small italic stage time + position top-left (phone) / position top-right (desktop); only the latest split, fading; thin START-GOAL progress bar replaces "km to go"; smaller minimap; small rev dial + gear + speed bottom-left; keyboard help only for the first 8 s and in the pause menu. Also fixes the known issue "map label overlaps the HB button".
**Measured (HUD share of screen):** 800x360 phone: plain driving 15.5% -> 7.0%, with corner call 19.4% -> 8.4%, with banner 21.6% -> 8.6%; 1280x720 desktop 15.1% -> 5.1%; centre covered by a corner call 33% -> ~4%; pace-note box 299x88 -> 292x24 px.
**Reason:** the HUD hid the road on small screens; readability while driving matters more than a big retro look. No handling rule or target changes.

### 2026-11-04 · Graphics overhaul: plan, style and limits
**Request (owner):** "I want the graphics to be a lot better. Right now they're very basic and not interesting to look at."
The owner shared three screenshots of a 1990s arcade rally game as style inspiration: textured world (stone walls, plaster buildings,
gravel), streaky glossy road with tyre marks, walls / fences / rock faces close to the road, painted skies (clouds, sunset, starry night
with a lit city), dense colourful autumn trees, bold white livery with colour swooshes and sponsor decals, low close chase camera,
chunky retro HUD (big yellow countdown, italic numbers, rev dial, progress bar).
**Owner's answers:**
- Priorities: all four: road and roadside, skies and lighting, trees and nature, car look.
- Texture style: smooth and modern (rich detail, smooth and sharp, not pixelated).
- Phone speed: keep 30 fps on mid-range phones; phones may get a lighter version of the heaviest parts.
- Camera: ADD lower / closer options, keep the current ones (cockpit, far-away, etc.).
- HUD: change to a more retro look, comparable to the reference images.
**Constraint (set by us):** the screenshots are style inspiration only. No real brands (no oil company, tyre or car-maker logos), not the
reference game's livery or track layouts; every design is original. Textures are generated in code (no image files) so the page stays small.
**Reason:** copying another game's look or brands is not ours to do and could cause trouble for the live page; a similar mood
with our own designs gives the owner what they want. Code-made textures keep `index.html` small and the build unchanged.
**Plan (one PR each, in order, qa checks each):** 1 road and roadside (art, tracks); 2 skies and lighting (art); 3 trees and nature
(art, tracks); 4 car look (art); 5 new cameras (art); 6 retro HUD (ui-mobile). Handling tests must pass at every step (graphics do not
change driving); ui-mobile checks phone cost each time. No handling rule or target changes.

### 2026-11-04 · Round 3: PRs are merged as soon as qa says READY TO MERGE
**Decision:** the owner asked: "Merge when QA says it's ready." The main session merges right after qa's `READY TO MERGE`
(merge commit, not squash), checks `main` still builds, and tells the owner. The owner can say "hold" at any time.
Changes to the handling rules or targets still need the owner's yes in chat before merging. If something breaks: revert PR first, fix after.
**Reason:** the owner tests on the live game on the phone anyway; waiting for a manual merge added a step without adding a check.
Because qa's verdict is now final, qa is told to be strict about phones and the live page.

### 2026-11-04 · Round 3: seven departments, shared files split by kind of change
**Decision:** departments producer, handling, tracks, art, audio, ui-mobile, qa. Most files have one owner. Shared files are split by the
*kind* of change: scenery files (placement → tracks, look → art), each stage's `look` block (art), `CONFIG.camera` and car colours (art),
co-driver voice in `core/game-flow.js` (audio), `quality === 'low'` paths (ui-mobile). Table: `src/README.md`.
**Reason:** the code mixes placement and look in the same functions, and splitting those files would change `index.html` and
risk changing how the game behaves, for no gain. Ownership by kind of change keeps every edit with one clear owner.
`CONFIG.camera` stays inside `handling/config.js` for the same reason: moving it would change the built file.
**Models:** art, audio, ui-mobile, producer run on Sonnet (look, sound and layout work is iterative and checked by screenshots
and tests; planning is light). handling stays on Opus.

### 2026-11-04 · Round 2: split by gluing parts, not by rewriting into JavaScript modules
**Decision:** `index.html` is cut into 33 consecutive parts in `src/` (grouped in folders per department). `tools/build.js`
glues them back together in the order of `src/parts.txt`, adding nothing. Real ES modules (`import`/`export`) were not used.
**Reason:** your rule for Round 2 was "the rebuilt game must behave exactly like today's". Gluing is the only way to
*prove* that: the rebuilt `index.html` is byte-for-byte identical to the old one (same SHA-256,
`d558749f…e423a86`), so nothing can behave differently. A real module rewrite would touch hundreds of shared
variables inside `boot()` and could only be shown "probably the same" by tests. The cost: files from `core/boot.js` to
`core/main-loop.js` share `boot()`'s variables, so they are not independent; `CLAUDE.md` warns about this.
Nothing to install: the build uses only Node, which the cloud session has. GitHub Pages still serves the one built file.

### 2026-11-04 · index.html must always match src/
**Decision:** new QA test `build` fails if `index.html` is not exactly what `src/` builds. Edits go in `src/`, never in `index.html`.
**Reason:** two copies of the game (parts and built file) can drift apart. The test makes that impossible to merge by accident.
The build also refuses to produce a page whose script isn't valid JavaScript, and names the file and line of the error.

### 2026-11-04 · Department models
**Decision:** `handling` runs on Opus, `tracks` and `qa` on Sonnet.
**Reason:** handling changes are subtle (one value affects several rules at once) and worth the stronger model;
tracks and QA work is more mechanical (data edits, running checks, reading reports) and cheaper on Sonnet.
Change the `model:` line in the agent file to switch.

### 2026-11-04 · Only qa says "READY TO MERGE"
**Decision:** other departments can open PRs, but only the qa department writes the verdict.
**Reason:** the owner can't read code; the verdict is their signal that the checks were run by someone other than the author.

### 2026-11-04 · Tests never change index.html
**Decision:** the tests add a small probe (`tests/lib/probe.js`) to a *temporary copy* of `index.html`, just before
`loadStage(0).then(() => requestAnimationFrame(frame));` inside `boot()`, so the bot can read the game's internals.
**Reason:** Round 1 must not touch the game, and players should never get test code. Cost: if that line changes, the
`load` test fails with a clear message and `PROBE_ANCHOR` in `tests/lib/game.js` needs updating.

### 2026-11-04 · three.js for tests from npm
**Decision:** `package.json` pins `three@0.128.0` (= r128, same release as the cdnjs file). Tests serve that file in place of cdnjs.
**Reason:** cdnjs is blocked in the Claude Code cloud session. The game itself still loads three.js from cdnjs.

### 2026-11-04 · Bot design and expected finish times
**Decision:** a fixed autopilot (aims ahead on the road, picks speed from the curvature ahead, uses gas/brake/steer only,
never the handbrake) drives each stage with each car. Expected time = time measured today, window ±3%.
**Measured:** Kettle Ridge 91.51 s (Kestrel) / 92.55 s (Strada), Vulture Ledge 88.81 / 88.34 s, Sakura Touge 87.95 / 88.13 s.
**Reason:** ±3% catches a real change in speed or grip (a 10% grip change moves times by more), while ignoring tiny
side effects. Never tune the bot to make numbers look better; changing it means re-recording all times in its own PR.

### 2026-11-04 · Bot runs one fresh page per stage + car
**Decision:** each bot run opens a fresh page, resets rival dust counters, and uses seeded random numbers.
**Reason:** measured: the same stage driven twice in one page differed by up to 0.6 s, because the game keeps some
state between runs (a rival's dust counter shifts the random numbers used for contact kicks, and more). Fresh pages
gave identical results to the hundredth, run after run, regardless of timing.

### 2026-11-04 · Off-road limit: 8 s per stage (brief said "about 5 s")
**Decision:** FAIL if the bot spends more than 8 s off the road on a stage.
**Measured:** this bot spends 0.0 s everywhere except Kettle Ridge with the Strada (1.6 s). The "about 5 s" came from
an earlier bot that drove differently. 8 s leaves room for normal variation while still catching a car that won't stay on the road.

### 2026-11-04 · Turn-in definition and speed range
**Decision:** turn-in = time from pressing a steering key until the steering is fully wound on (`car.steerIn` reaches 1).
Target 67–100 ms is checked at 50 and 80 km/h. At 110 and 140 km/h only "same on every surface" is checked.
**Measured:** 92 ms at 50 km/h, 100 ms at 80, 108 at 110, 125 at 140, identical on tarmac/gravel/dirt/snow for both cars.
The game deliberately steers calmer at high speed (`steerAttackFast`), so the 67–100 ms target only holds up to ~80 km/h.
Also reported: "car response" (time until the direction of travel turns at 90% of its steady rate): 75–117 ms,
within 25 ms across surfaces. **Owner: confirm this matches what you meant, or tell qa which speed range the target is for.**

### 2026-11-04 · Held-key slide measured on a flat skid pad
**Decision:** steady slide angle while holding one steering key on a flat pad of each surface, 50/80/110/140 km/h.
Grass only at 50 km/h. Must be 2–10°.
**Measured:** tarmac 2.4°, gravel 7.7°, dirt 8.7°, snow 9.7°, grass 5.6–5.7°, same at every speed, both cars.
**Reason:** a flat pad isolates the car from bumps and corners. Grass is off-road: the car can't hold speed there (drops to ~26 km/h).
On real stages bumps and landings briefly push the slide higher (up to ~50° in the bot runs); that is not a held-key slide.

### 2026-11-04 · Phone layout check at 800×360
**Decision:** menu items must not overlap and Start must be reachable (scrolling the menu is allowed); in a race the
touch controls must exist, be on screen, be at least 40 px, and not overlap each other or the HUD.
**Measured:** on 800×360 the menu is 747 px tall, so Start is below the fold (the menu scrolls, by design). The minimap
distance label overlaps the top of the HB button by ~14 px: logged as a known issue in `tests/expected.json` and on the roadmap.
**Reason:** 40 px is a comfortable thumb target on a phone; the game's smallest buttons (camera/pause/reset) are 46×40.

## 2026-11-05 · QA: centre-screen clearance check (mobile test)
Owner complained the co-driver note and banners block the view. New `mobile` check: on 800x360 the note, the (goal-size) banner and the big countdown digit are forced on screen and the middle band (40% wide x 40% high) must stay mostly clear. Thresholds measured on branch `ui/compact-hud` (note 0%, banner 36.2%, countdown 1.3%) and set with headroom: note ≤ 5%, banner ≤ 45%, countdown ≤ 10%. Also removed the knownIssues entry "touch controls do not overlap the HUD" (fixed by the compact HUD).

## 2026-11-05 · Art: graphics step 2, skies and lighting
Stage moods (owner can change them later): SS1 Kettle Ridge = bright day with painted cumulus, SS2 Vulture Ledge = late-afternoon sunset (sun 17 degrees up, long shadows, purple haze), SS3 Sakura Touge = night (stars, moon, lit city on the horizon). SS3 `place` is now "Japan by night" and its blurb says moon / lantern-lit / glowing town; nothing else in the stage data changed.
- Sky is one dome shader plus one wide canvas texture (clouds only, 4096x512; 2048x256 on low) and a far ring with the ridge / skyline picture (4096x256; half on low). Stars, sun and moon discs are drawn by the shader, so they stay sharp. All generated in code, repainted when a stage loads.
- Night uses no extra real-time lights: the road is slightly self-lit, a headlight pool (one additive mesh draped on the ground) follows the car, reflector posts line both road edges (look only, no collision), lamps / lanterns / signs are glow dots (one Points draw call). `scene.fog.color` now follows the stage's horizon colour (before, fog stayed pale cyan on every stage because three.js keeps its own copy of the colour).
- `look` blocks have new keys: `sunEl`/`sunAz` (replace `sunDir`), `sky`, `ridge`, `grade`, `env`, `night`, `nightGlow`, `noPeaks`, `lightEl`/`lightAz`, `dust`, `flare`, `shadowBias`.
- The random cone mountains of SS2 and SS3 are hidden (`noPeaks`; the random numbers are still drawn, so no scenery moved); the volcano at the SS3 finish stays.
- Cameras: the old far rally camera is kept as the default (10.5 high, look-ahead 7). At the owner's request the lower far view (6.8 high, look-ahead 15, shows the sky) is an extra camera, mode 4, last on the C key / CAM button. The cycle length is one constant, `CAM_MODES` in `art/camera.js` (used by `ui/input.js` and `core/debug-replay.js`).
- Meshes beyond the fog distance are not drawn (`cullFar`): they were fog colour anyway; this keeps SS3's draw calls down.
- No expected values changed (handling and bot results identical).

## 2026-11-05 · Art: graphics step 2b, player cars as 3D models with 4 liveries each
Kestrel GT4 (wide low 4WD coupe, big rear wing) and Strada HF (short boxy hatch, roof spoiler) are built in code: lofted body shells, arch tunnels, glass, wheels with spokes. Wheel positions, radius and centre of mass are unchanged (driving identical: handling and bot tests unchanged). Liveries are data in `CONFIG.cars[i].liveries` (4 per car), painted onto one atlas texture (1024x1152 high, 512x576 low). Choice is remembered in localStorage `rallyLivery:<carId>`. `CONFIG.cars[i].paint/stripe/skirt/number` stay = default livery for the menu swatches. Low quality: Lambert materials, no env reflection, coarser mesh, half-size texture. No expected test values changed.

## 2026-11-05 · Art: graphics step 5, colour-managed (sRGB) lighting
Colour management is ON (`ColorManagement.enabled`, output sRGB). Hex colours and every colour canvas texture (road, ground, scenery, signs, livery, plates, dial, env map, backdrop ring) are sRGB and converted to linear for lighting and fog. Vertex and instance colours (authored as display numbers) are decoded by a one-line patch of three's `color_vertex` chunk. The sky dome keeps painting in display colours and converts once at the end of its shader, so its gradients look as before; dust particles decode in their shader.
- The scene is drawn into a linear half-float target (8-bit fallback if the device cannot); the existing post pass does bloom (linear), then tone mapping (Khronos Neutral, chosen because it keeps painted hex colours and only squeezes highlights), then the sRGB conversion once, then the grade (tint, saturation, contrast, vignette) in display space as before. No new pass, also on low.
- Lights are no longer multiplied by pi; `look.sunI` and `look.hemi` are now physical values (about pi times the old ones). New optional `look.exposure`: SS1 1.1, SS2 1.0, SS3 0.85.
- Retuned looks: SS1 greener ground bounce, SS2 stronger low sun and less saturation, SS3 darker moon and sky light; night windows and glow textures adjusted because additive light is now added in linear.
- Car paint env reflection 0.5 to 0.3 (the linear pipeline made the paint pale; **superseded** by the clear-coat paint in the entry below, which has its own env strength). No handling, bot or expected values changed.

## 2026-11-05 · Art: sRGB step follow-up (night pool, car gloss)
- The night headlight pool was never drawn (its triangles faced down and were culled); it is now double-sided, warm-white, narrower, strength 0.35. Street-lamp pools are less orange (they tinted the road pink). Night road self-light 0.36 to 0.8; the moon light on SS3 2.4 to 2.0 (darker blue car).
- High quality car paint is now MeshPhysicalMaterial with clearcoat (roughness 0.4, clearcoat 1) lit by a blurred copy of the stage's sky (PMREM, rebuilt once per stage on high only). Low keeps Lambert. Rival cars unchanged.

## 2026-11-05 · Art: graphics step 6, rival cars as 3D models with their own liveries
The 14 rival crews use the player's two bodies (Kestrel, Strada), each with or without the nose light bar, so four shapes in all, and 14 original liveries (8 designs x palettes, files `art/rival-liveries.js`, `art/rival-model.js`). A design is used by two crews at most, always with another palette and the other body. No real brands or famous liveries (no white with red/green, powder blue with orange, black and gold, stripes in Martini style). Rival behaviour, pace, collision circles and start gaps are untouched (`handling` and `bot` results identical).
- Cost control: geometry is shared by all rivals (built once per shape); only the livery texture (512x576 high, 256x288 low) and the wheel colours differ. Three levels of detail picked per frame: full model (nearest 3 rivals within 42 m, high quality only: clear-coat paint, spinning wheels, plates), coarse model to 80 m (48 m on low), bare shell beyond (about 700 triangles, 3 draw calls); nothing is drawn beyond the fog. Models are painted one rival per rendered frame, never during the physics loop.
- The old rivals were 11 unmerged boxes per car (22 draw calls each); the new ones use 3 to 13 draw calls each, but more triangles.
- `renderer.js`: if a future three.js changes the `color_vertex` chunk, a clear `console.error` is logged (the load test then fails, on purpose). The blurred sky reflection for clear-coat paint is only made when float render targets exist (`hdrOk`, now defined in `renderer.js`); otherwise the paint is plain glossy Phong.
- Superseded: the first sRGB entry's "car paint env reflection 0.5 to 0.3" (replaced by the clear-coat paint).

## 2026-11-05 · Art: graphics step 7, buildings as 3D models (plus shader pre-warm and the texture leak)
- **Houses** (`art/buildings.js`, replaces the old flat-box builder; same list API, new `style: 'japanese'`): windows and doors are real recesses (reveals, frames, sills, lintels, shutters, door step, canopy), balconies, plinth, gutter and downpipe, chimneys, roofs with eaves (hip, gable either way, shed, flat parapet), and three house forms (plain box, front-gable bay with a porch or garage beside it, lean-to). The house stays inside the footprint tracks planned (eaves reach 0.5 to 0.9 m beyond it); nothing about collisions or positions changed. The form, roof and colours come from the house position, not from the stage's random numbers, so every stage looks the same each time and no other scenery moved.
- **Japanese style** (SS3 outskirts): dark timber frame, plaster with a charred-board foot, curved-eave dark tile roof (hip or gable), engawa veranda with sliding paper doors (one storey) or a two-storey house with a lower pent roof, lattice windows, a paper lantern and a stone lantern. `planHouses` in `tracks/scenery.js` now gives every SS3 house `style: 'japanese'` (the style roll is still drawn, so no number after it changed; this is the only placement-data change, and it is `style` only).
- **Night**: window glass and paper screens are an unlit vertex-coloured mesh (some dark, some warm and bright; the bloom does the glow), lanterns and door lamps add glow dots (the existing Points mesh). No extra lights, no emissive textures. The four old facade textures (painted windows and their glow maps) are gone.
- **Draw calls**: one call makes 1 wall mesh and 1 roof mesh per style plus 1 trim mesh and 1 glass mesh for all styles (4 draw calls for a one-style village, 6 for two). Before: 2 per style.
- **SS3 neon town** (`townDetail`, called from `sceneryJapan`): real window frames and sills aligned with the painted windows, floor ledges, corner pilasters, parapets, shop awnings, balconies, air-conditioner boxes, roof clutter (stair hut, water tank, antenna with a red light, an occasional lit sign board). One extra trim mesh and one glass mesh. Look only: same positions and sizes, no random numbers drawn from the stage generator.
- **Low quality**: no mullions, shutter rails, balusters, quoins, gutters, canopies or ledges; half-size textures (the texture cache already did that). Triangles in the stage (static, all of it): SS1 high 495,842 -> 561,446 and low 495,842 -> 511,892; SS3 high 375,374 -> 436,456 and low 375,374 -> 400,316; SS2 unchanged. Texture cache (house textures included): SS1 high 16.6 -> 15.4 MB, SS3 high 23.3 -> 20.7 MB, low 5.5 -> 4.8 MB.
- **Shader pre-warm** (`prewarm()` in `art/post-process.js`): the first rendered frame after a stage loads or the quality changes dresses all 14 rivals at once, uploads their pictures and calls `renderer.compile` against the render target the scene is really drawn into (compiling against the screen would build a second, never-used set of programs: 18 extra). three 0.186 compiles invisible objects too, so rival shapes that are not on screen yet are included. Measured: the first frame in which rivals appear went from 13 to 39 ms down to 1 to 3 ms; programs did not grow when rivals appeared (also not before: the rival materials share programs with the car). The 14 liveries (about 20 MB on high) are now uploaded at stage load instead of one at a time during the race.
- **Texture leak fixed**: `art/car-model.js` declared a second `function disposeTree` in the same scope, which silently replaced the stage's own `disposeTree` (`tracks/stage-build.js`), so no stage texture or material was ever freed. The car one is now `disposeCarTree`; the stage one skips textures flagged `userData.keep` (art texture cache, tree and crowd pictures, sponsor boards) and also frees instanced meshes and custom depth materials. Measured over three rounds of loading all stages: textures in `renderer.info.memory` stay flat from the second round (high 79 / 77 / 80, low 41 / 39 / 42) instead of climbing every round.
- No handling, bot or expected values changed (`tests/run.js` identical to main: 77 pass).


## 2026-11-05 · Art: graphics step 8, trees and nature as 3D models
- **Trees** (`art/trees.js`, new): every tree is a real model made in code with vertex-colour shading (dark under each branch tier or blossom clump, light on top). Species: spruce, fir, snow spruce, snow fir (SS1), tall pine and fir (SS2), two cedars (SS3 pass), autumn broadleaf (SS1 lower forest), cherry with blossom clumps and crooked limbs (SS3). Broadleaf leaf colours are green / yellow-green / gold / orange / red-orange by the tree's position; per-tree tint, stretch and sway come from the position too. Wind is a sin in the vertex shader (one shared time uniform); none on low.
- **Nothing tracks owns moved.** Every tree and rock keeps the same position, scale, turn, collision circle and random draws (the old billboards used `Math.random` for tint and never called `colorFn`, so no stage draw was ever made there). Checked by hash against main, all 3 stages: obstacle lists, all 2600 / 610 / 1142 tree matrices, all rock matrices and rock instance colours are identical. Which species stands on a tree's spot is decided from its position only (`hash2`), so SS1 shows broadleaf trees on 0 to 55 % of the lower forest spots (fading out by s = 1600) instead of conifers there; trunk collision stays the old 0.3 m x scale.
- **Rocks**: faceted (flat-shaded, jittered icosphere, two shapes), a moss cap (SS1, SS3) or snow cap (SS1 snow zone, SS2 above the snow line) on the faces that point up, done in the vertex shader from the world normal, so the cap stays on top whatever the random turn.
- **Ground decoration** (`buildNature`, own generator `ST.seed * 131 + 7`, never collidable, never on the road: exact distance to the road samples at least 1.14 x half width + 0.9 m, off houses and steep ground, none in the town): grass tufts (straw-coloured on SS2), bushes (autumn tones SS1, olive SS2, azalea pink on SS3), flowers in the SS1 meadows (high only), reeds on the SS3 paddy dikes.
- **Level of detail** (decided so trees stay cheap): per species three meshes (near 0 to 46 m with 150 to 300 triangles, middle to 130 m about 30 to 100, far about 10 to 20 triangles, drawn to 93 % of the fog distance). Low: near to 26 m (about 70 to 120 triangles), middle to 80 m, far to 82 % of the fog distance, no shadows, no sway, no flowers, no tall tufts, tufts and bushes only up to 26 / 36 m. Trees are sorted into 40 m squares at stage load; `updateTrees` (called first in `renderFrame`) refills the meshes only when the camera moved 8 m or turned about 11 degrees, copies whole squares, drops squares behind the camera or past the fog, and uploads only the used part. Cost measured in headless Chrome: 0.02 to 0.2 ms per refill (a few per second at most), 0.0003 ms on frames without a refill. The old trees were never culled, so every frame drew all 2600 trees.
- **Numbers** (art commits only, before the denser woods; whole-branch numbers against main are in the 2026-11-06 tracks entry) (renderer.info, whole frame, camera 0): triangles within +/- 8 % of before on all stages, high SS1 541k to 529k / 536k, SS2 848k to 811k, SS3 400k to 405k / 423k / 433k; low SS1 502k to 493k, SS2 812k to 792k, SS3 380k to 380k / 370k / 372k. Draw calls go up: high SS1 72 to 92 (+ shadow passes of 8 tree meshes), low SS1 50 to 59, SS2 low 44 to 53, SS3 low 53 to 62. If a phone shows draw calls matter, the first cut is to drop the middle detail level on low (about 5 calls less).
- **Night (SS3)**: `look.foliageTint` [0.86, 0.6, 0.58] multiplies every plant colour (the blue moon light made the pink blossoms lilac); paddy water [0.27, 0.37, 0.5] and fields x 0.7 at night instead of [0.5, 0.74, 0.92] (stage-build.js, colours only, no random draw). New optional look keys: `foliageTint`, `rockCaps`.
- Removed: `drawPine`, `drawSakura`, `getTreeTex`, `crossedQuads`, `billboards` (the tree pictures); `treeStand` and `rockStand` replace them. The per-stage material for rocks is freed with the stage; the shared plant materials and cached geometries carry `userData.keep`.
- No handling, bot or expected values changed (`tests/run.js`: 77 pass, bot times identical).
- **Follow-up (same day, review fixes):** snow spruce / snow fir are green with white caps on the upper part of each tier only (rims and undersides stay green); conifers 15 % wider with more segments near, broadleaf and cherry canopies fuller (bigger, more detailed clumps), shading floors lifted; cherry foliage tint now [1.0, 0.82, 0.86] plus a faint pink glow (emissive) at night, tint no longer applied to conifers; tufts smaller and closer to the ground colour. Hashes of obstacles and instance matrices against main still identical; 77 pass.

## 2026-11-06 · Tracks: denser woods beside the road (trees step 8 follow-up)
- **What**: `woodExtras` (tracks/scenery.js) plans extra trees with its own generator (`ST.seed * 7919 + salt`), so every older tree, rock, board and wall stays where it was. Rows: near row 5.6 to 8 m beyond the road edge, then rows to 14, 24 and 40 m, bigger trees further back.
- **Forgiveness rule (qa review)**: no NEW collidable trunk closer than 8 m to the road edge (offset 8 m or more and measured distance to the road 8.2 m or more; trunk 0.3 x scale, same on both qualities, up to 14 m, cherries 12 m). The 5.6 to 8 m near row is visual only, only on straights: it is left out from 20 m before each corner to 60 m after it. Main's trees are untouched. Checked in the browser by diffing the obstacle lists against the branch before: new collidable trunks SS1 199, SS2 20, SS3 102, closest 8.25 m, 0 inside 8 m.
- **SS1**: mixed forest bands s 480 to 1750 (village unchanged), snowy spruce groups of 25 to 55 m on the crest. **SS2**: pines on the slope side (11 m or more out on the rock side) and on the valley slope below the road (16 m or more on the drop side), never on the wall. **SS3**: cedar groves on the pass (30 m clear of the torii tunnel), cherries in one or two rows along the country road, paddies open.
- **Kept clear**: gates (24 m), start/finish/village and tight-corner outsides (`frameKeepOut`), houses, existing trees (spacing), the inside of every corner with radius up to 120 m (20 m deep from 30 m before it).
- **Cost, whole branch against main** (qa, headless Chromium, same positions, renderer.info): draw calls low SS1 +11 to +14, SS2 -2 to +9, SS3 +11 to +12; high +10 to +19. They come from the art commits' per-species and detail-level meshes, not from the tracks rows (extra trees share the existing species groups). Triangles high SS1 -3.5 % to +22.8 %, SS2 -4 %, SS3 +34 % to +49.7 % (dense pass, shadows from the near trees); low SS1 -2.9 % to +1.9 %, SS2 -2.6 % to -2.1 %, SS3 -1.2 % to +5.8 %. Refill (`updateTrees`): 0.02 to 0.39 ms (qa's earlier one-off 2.4 ms on high SS1 was not reproduced). Bot times identical, no expected values changed.

## 2026-11-06 · Art: graphics step 9, spectators, gates, boards and trackside detail as 3D
- **Spectators** (`art/people.js`): the flat crowd cut-outs are gone; each crowd spot (same positions, same tape lines) now holds about 15 to 20 low-poly people in three rows behind the tape. Six poses (stand, cheer, point, sit, flag, camera), kids, 16 shirts / 8 trousers / 8 skins / 8 hair colours chosen per person from the position (own generator, none drawn from the stage's), caps and beanies, long hair. Animation is in the vertex shader only; people near the car cheer harder. Level of detail: full model (311 triangles high, 222 low) within 38 m (16 m low), a 56 / 40 triangle figure beyond, nothing past the fog (70 % on low, every second one past 40 m). Near people cast shadows on high only. Updated only when the camera moved 4 m or turned about 10 degrees. `trackside()` only got a `tag` on each spot ('start', 'finish', 'corner', 'jump') to pick the mix; no random draw or obstacle changed.
- **Gates** (`gateModel`): start and finish are inflatable arches (chambered legs, sandbags, blower, guy ropes, pennants; start has countdown lights, finish a chequered banner, flags and beacons), checkpoints are aluminium truss gantries with foam pads, ballast and spot lamps. Same position, width and banner text; the blower and generator stand outside the road. Night: lamps add glow dots.
- **Boards and barriers**: chevron and distance boards have a rim, back plate, bolts, clamps, a steel post and a foot (board moved 12 cm forward so the post is behind it); sponsor boards are framed with A-frame legs and a correctly readable back; tape lines have three stakes and a sagging red / white tape; corner rails have bolted posts and either a corrugated beam (SS3, `style: 'guard'`) or two timber boards. Positions and collision unchanged (the separate sponsor post and tape pole instance lists are folded into the new geometry).
- **Builders for tracks** (`art/details.js`): hay bales, flag poles, marshal post, photographers, service tent, TV tower, portable toilets, parked cars (3 kinds), signposts; arguments documented in the file header.
- **Cost** (renderer.info, whole frame, headless Chromium, before to after, start / near finish): high SS1 619,800 to 727,950 / 515,508 to 554,588, SS2 811,576 to 828,364 / 822,450 to 835,158, SS3 401,316 to 494,332 / 431,770 to 458,278; low SS1 519,074 to 562,326 / 477,596 to 491,740, SS2 794,498 to 804,630, SS3 377,600 to 415,822 / 378,904 to 392,888. Draw calls +1 to +13. Biggest cost is near people at the start crowds. Low was trimmed after these numbers (near 22 to 16 m); ui-mobile should re-check phone frame time. The mid-stage SS3 numbers are not comparable (tree level of detail was refilled differently in the two runs).
- No handling, bot or expected values changed.

## 2026-11-06: event detail placed on SS1-SS3 (tracks, `src/tracks/event-detail.js`)
- Start and finish areas (tents, flags, TV tower, loos, parked cars, signposts, marshals), marshal posts about every 500 m, photographers at hairpins and jumps, hay rows (visual only, 3.2 m from the edge) outside 2 fast corners, extra small spectator groups.
- Own seeded generator (`ST.seed * 131 + 7`); adds no obstacles; nothing placed on a drop side, inside a corner, in a gate zone or behind a wall. SS2 (cliff road) gets almost nothing by design: no flat ground beside the road.
- Low-quality cost: about +2 to 4% triangles, +8 to 13 draw calls on SS1 and SS3, none on SS2. Bot times unchanged (identical).
## 2026-11-06 · Tracks: new stage SS4 Thornwick Keep (gravel only, through a castle)
**Request (owner):** "make one new stage. It should be gravel only, set in a medieval fantasy environment. The track should go through a medieval castle." Name, place text ("Castle hills at dawn"), about 2.4 km and "joins the championship as stage 4" were decided by the main session; the owner may change them.
- **Route** (`STAGES[3]`, `id: 'thornwick'`, `theme: 'castle'`): 2.45 km (finish at s 2451, runoff 150), 20 corners, all gravel, `roadHalfWidth` 4.0 (SS2's narrowest is 3.7). Start below a village street (houses and low stone walls s 140 to 470, like SS1) -> forest with a bridge hump (jump 1.9 m at s 850) -> a climb with one hairpin -> straight approach -> gate 1 (s 1493) -> 40 m straight -> one tight right (Square right, r 18, around the well) -> gate 2 (s 1623) -> winding descent beside the wall and moat -> meadow finish. The pace notes say "..., then gate" on the corner before gate 1 and "Square right, around the well" in the courtyard.
- **Clock and rivals**: `timeStart` 31, `timeExt` [26, 31, 22, 16], checkpoints 560 / 1100 / 1700 / 2120. Bot times 94.73 s (Kestrel) and 95.53 s (Strada), clock 126 s, so 31 s over a clean run (SS1 is 38 s). The bot reaches the checkpoints with 12 / 17 / 22 / 26 s left. `refTime` 111 = 17 % slower than the bot (SS1 19 %, SS2 20 %, SS3 16 %). Bot: 0 spins, 0 rescues, 0 unrequested drifts, 0 collisions, off road 0.0 s and 0.6 s.
- **Expected values**: two new keys in `tests/expected.json` (`Thornwick Keep / ...`), recorded with `node tests/run.js bot --record`. The six old values are identical to before (checked in the record run output).
- **Ground**: new `castleBase` / `castleHeight` in `stages.js`. Gentle rolling country (about +-7 m) with a flat plateau (level 14 m) under the castle that eases down over 300 m; the road follows it, so the biggest climb is 10 % (s 1280, 20 m window) and the steepest drop 7.6 % (the bridge hump's back side 14 %, like the other crests). A ditch (moat) 5 to 17 m outside the walls, 3.4 m deep, crossed by causeways at the two gates because the road's own blend into the ground wins near the road. `track.js` got two optional stage keys, `roadHeight` (ground function for the road without the moat) and `roadSmooth` `{ W, passes }`; without them nothing changes (the other stages' times are identical).
- **Castle data for art** (`src/tracks/castle.js`, pure data, header describes it): `castleLayout(track, ST)` returns the castle frame (origin = middle of gate 1, u straight on, v right), wall rectangle, `walls` (curtain pieces, 3 m thick, 9 m high), `towers` (corner r 5.6, gate r 4.8, mid r 4.1), `gatehouses` (passage clear half width 4.4, clear height 7.0, blocks 7.6 m wide, depth 12 m, height 12.5 m), `buildings` (keep, hall, stable, chapel, barracks as `builder: 'block'`; smithy and gatekeeper as `builder: 'house'` which use `buildings()`), `well`, `moat` (water level, distances). `castleObstacles(layout)` is the collision list, `castleKeepOut` keeps trees, rocks and ground decoration out of the castle (`nearHouse` also checks it). The blockout meshes are in `src/tracks/castle-build.js` (`buildCastle`: stone, roof and moat water, three meshes plus the houses): art can replace them, the data stays. The courtyard ground tint (`castleCourt`) is in `stage-build.js`, and the `look` block in `stages.js` is a placeholder (misty morning) for art.
- **Collision**: walls, gatehouse blocks and buildings are segment obstacles (`h: 99`), towers and the well are circles, all tagged `castle` in the list. The gate passage is 8.8 m clear for an 8 m road, so there is a 0.4 m gap each side between road edge and wall; arch ceiling at 7 m. No hidden snags: apart from the gate walls, towers beside the gate and the wall that frames them, the nearest castle object to the road edge is the well (11.9 m), then the buildings (15.5 m). Camera modes 0 and 4 look through the arch from outside (checked in screenshots, no clipping); mode 1 stays inside the 7 m passage.
- **Forgiveness**: every tree and boulder you can hit is 8.6 m or more from the road edge, measured exactly (`gapOf`, not the terrain grid, which is only good to a few metres; the first version had trunks at 6.8 to 7.8 m). Nearer trees are for looks only. Solid walls in the village are SS1-style low walls. Field walls and fences stand 8.8 m away. Only the usual trackside furniture (boards, tape posts, chevron posts) is closer.
- **Files**: new `src/tracks/castle.js` (before `stages.js` in `parts.txt`) and `castle-build.js` (after `themes.js`); changed `stages.js`, `track.js`, `scenery.js` (houses, walls, keep-out for SS4), `themes.js` (`sceneryCastle`, crowds at the gates), `stage-build.js` (courtyard tint), `stage-load.js` (`castleL`, theme dispatch). No `ui/` or `page/` file was touched: the menu, the championship and the results screens already follow `STAGES.length`.
- **For ui-mobile**: on the 800x360 phone menu the fourth stage card is below the fold (the mobile test still passes: Start is reachable by scrolling, the same as before). Not changed here.
- **For art**: the stone looks very dark in the shade (blockout), the lintel over each arch is a flat box (an arch shape is yours), nothing is on the wall tops but merlons, no flags, no portcullis, no water shader.

## 2026-11-06 · Art: SS4 Thornwick Keep gets its real look (castle, village, dawn)
- **What**: the blockout in `tracks/castle-build.js` is replaced by the real castle, built from the same `castleLayout()` data (no position, size, collision or random draw moved). Obstacles are identical to the blockout commit 032665a (1190 entries, compared one by one; only the internal `_q` query stamp differs). Bot times are untouched (94.73 / 95.53).
- **Castle**: ashlar stone texture (courses, rain streaks, lichen) with moss at the foot (vertex colour ramp), batter plinths, corbels and string courses, crenellated wall walks (merlons + embrasures), arrow slits, 20 round towers (corner and gate towers have conical roofs: slate-blue, crimson tile, verdigris; mid towers are crenellated), pennants on every tower top. Gatehouses: a real pointed arch with a voussoir ring, tunnel vault, a raised portcullis (iron teeth hang below the arch, 3.1 m or more above the road at the edge, 5.5 m in the middle), oak gate leaves swung open flat against the gate blocks with iron straps and studs, torches, heraldic banners (waving) and a crest, banners on the gate towers, timber bridge posts and rails on the causeways. Courtyard: cobbles, keep (square, buttresses, four turrets with verdigris cones, pointed slate roof, banner), hall (steep slate roof, buttresses, lancets, rose windows, louvre), stable (stone foot, plank walls, hay-loft hatch, big doors, hay bales, thatch), chapel (belfry, rose window, buttresses), barracks (shuttered windows, chimneys, clay tiles), well with roof, crank, bucket and torches, market stalls, carts, barrels, crates and hay along the courtyard edge.
- **Heraldry (invented)**: house Thornwick = a golden thorn-ring on crimson (A), a crimson thorn-branch on teal and cream (B), crimson to gold pennant stripes (C). One 256 px picture.
- **Props are look only**: 18 pieces 8 m or more from the road edge (measured with `world.nearest`), outside buildings, towers, gates and the well. Nothing collidable was added.
- **Village and countryside**: new house style `timber` in `art/buildings.js` (half-timber walls from a generated texture, thatched roof); on SS4 only, `planHouses` switches the style value (`timber` instead of `plaster`; the random roll is still drawn, so positions and obstacles do not change). Stone houses on SS4 get a slate roof. Haystacks (22), a windmill (4 slow sails on high) and a watchtower (pennant) far from the road (60 m or more, not collidable, no obstacles).
- **Look block** (`look` in `stages.js`): dawn. Sun el 12, az 232 (behind the player on the approach, so the castle front glows and shadows run long ahead), warm sun 0xffc486, cool blue ambient with a warm ground bounce, peach mist (fog 38 to 330), golden cloud sky, pale ridges, dew-bright meadows. Conifer colours in `sceneryCastle` are a little warmer (same three random draws).
- **Moving parts (high only)**: banners and pennants wave in the vertex shader (one shared time uniform, `castleFx.ct`), moat water has a slow drifting ripple texture and a sun glint (Phong), forge and chimney smoke are 40 soft points moved on the CPU, windmill sails turn. Low: all still, plain Lambert water, no props, no studs and corbels, 12-sided towers, half-size textures. `updateCastleFx(dt)` is called from `renderFrame`; it returns at once on low and on other stages.
- **Cost** (renderer.info, one frame incl. shadow pass, headless Chromium, same places as the blockout): triangles high at the gatehouse 352k -> 401k (+14 %), courtyard 316k -> 358k (+13 %), village 431k -> 428k, descent 373k -> 394k (+5 %); low gatehouse 299k -> 313k (+4 %), courtyard 290k -> 304k (+5 %), village 324k -> 321k, descent 295k -> 297k. Draw calls high +10 to +18 (gatehouse 82 -> 100, courtyard 64 -> 74), low +6 to +9 (gatehouse 51 -> 57, courtyard 37 -> 46). Static castle meshes: stone 17k triangles, trim 9k (no shadow), slate 1.4k, clay 0.8k, wood 0.4k, glass 0.8k, flags 1k; far set 1.6k. Textures on SS4: 92 high / 55 low in `renderer.info.memory` (blockout 84 / 49). The castle houses (smithy, gatekeeper) are their own `buildings()` call: merged into the village list they made one mesh that spans 1 km and is drawn everywhere (+83k triangles, found and fixed). Other stages are unchanged. ui-mobile: please look at the extra calls on low (castle meshes are culled when you are not near the castle).

## 2026-11-07 · Tracks: practice stage "Test Track" (TEST) for judging the driving
**Request (owner):** "When rebuilding the driving model, make a 'test' stage with all surfaces where you can more easily test the driving mechanics."
- **Route** (`STAGES[4]`, `id: 'test'`, `practice: true`): 3.62 km, one open route (no crossings, nearest legs 48 m apart, which is the hairpin itself), 13 labelled sections written as `TEST_SECTIONS` in `stages.js` (surface changes, banners, bumps and the flat area follow the sections). Tarmac: sweeper (S-bend), 90 degree corner, hairpin, chicane. Gravel: two long sweepers, hairpin, slalom, 5 whoops (0.5 m, short) in a 280 m straight. Dirt: three medium corners, a crest jump (1.8 m) with 100 m flat landing. Drift area (gravel, flat, 14 m wide ring of radius 32 m, 188 m round, the grass island and the flat country around it are open, nothing solid). Snow: S-bend, hairpin. `roadHalfWidth` 7.0. Banner over the road at the start of each section (the SS1 gate arch, texts like "GRAVEL - SLALOM").
- **Nothing solid**: no trees, rocks, walls, houses, crowds, tape or sponsor boards; the corner and chevron boards are there for the pace notes but are not solid on this stage. A few non-solid trees 70 m or more back. Obstacle list of the stage: 0 entries. Terrain gentle (+-2 m), flat around the drift area (`flatRoad`).
- **Practice rules** (`practice: true`): no rivals (`setupRivals` clears them, `classify` returns only you), clock `timeStart` 99999 and the HUD shows `--` for clock and position, no checkpoints, start banner says "Test track: no clock, no rivals", results show the time and "Done" (no points table), best time saved under its own key `rallyBest_test`. Championship: `CHAMP_STAGES` (stages that are not practice) replaces `STAGES.length` in `ui/results.js`, so the championship ends at SS4; the TEST card is only reachable from the menu.
- **Tests**: the bot skips practice stages (`stageCount` in `tests/lib/probe.js` counts stages that are not practice), so SS1 to SS4 expected times are untouched and no value is recorded for TEST. The bot drove the Test Track once by hand with the old driving model: finishes with both cars, 0 rescues, 0 off-road, 0 unrequested drifts (about 128 s).
- **Other files touched** (small, for ui-mobile / core to review): `core/game-flow.js` (`startStage`: order and banner), `ui/results.js` (four `STAGES.length` -> `CHAMP_STAGES`, practice finish screen), `ui/visuals-hud.js` (`--` for clock and position), `tracks/track.js` (jump entries can be `[s, h, 'bump']`, "Full circle" pace note), `tracks/stage-load.js`, `themes.js`, `scenery.js`, `rivals.js`.

## 2026-11-11 · Tracks: rough spots (SS4 courtyard, SS2 wall clearance, wider gates, solid hay)
Owner approved the round ("go on with the steps as you described them"). All in `src/tracks/`; no handling change, one new per-obstacle option nobody else uses.
- **SS4 courtyard (late brake before the well)**: the well corner is now `['R', 90, 22]` (was 18) and the well is at `[40, 22]`; the co-driver note before gate 1 now says "..., then gate, brake for the well". The castle is placed from the route, so gate 2, the north wall and the rest of the course moved by a few metres with it (checked by eye at the gates and the courtyard). Late-braking test (both cars, 90/105/120 km/h, brake 0 to 45 m later than a 7 m/s2 stop, with and without handbrake): runs with a hit on something solid after the corner: 4 of 72 before (all at the gate 2 blocks, 44 to 71 km/h), 1 of 72 after (45 m late with the handbrake, 84 km/h at gate 2). The exact "wall near s 1511" slide could not be reproduced with the new driving; what the test did find were hits on the gate 2 blocks and the exit buildings from a wide exit.
- **SS4 gates wider**: `GATE.half` 4.4 to 5.6 (passage 11.2 m for an 8 m road; the blocks still end 12 m from the centre, so `blockW` 7.6 to 6.4 and the towers did not move). Gate test (both cars, both gates, start 3.6 / 2.5 / 0 / -2.5 / -3.6 m off centre at 18 and 30 m/s, 40 runs): runs with a hit 16 before, 2 after (both start at the road edge at 108 km/h and swing 5 m out before the gate).
- **SS2 drop-side walls**: they stood 0.8 m from the road edge (centre line 1.3 m, 0.5 m thick), so a car right on the edge (body radius 0.95) touched them. Now centre line 1.8 m, face 1.3 m (`buildRoadside` and `cliffBarriers`). Two small gaps in the drop wall at the start gate (s 13 to 18) and checkpoint 4 (s 1699 to 1702, the gate frames interrupt the drawn wall) are closed with the invisible wall (`cliffBarriers` now also covers 8 m either side of every gate on a drop side). Scan along the stage: unprotected drop runs 2 before, 0 after. Bot times unchanged.
- **Hay is solid** (`event-detail.js`): every hay row gets a wall of short segments, 1.2 m high (a jump clears it), bounce `e` 0.45 (default 0.18), scraping `mu` 0.12. Test: a car flung at a row at 60/100/130 km/h at 60 degrees keeps 30 to 47 km/h through the contact and is turned along the row, never past 80 degrees of slide; straight on at 90 degrees it bounces back (a car pinned by full throttle at 60 km/h is held for about 3 s, the same as any wall). `collideCar` itself is unchanged: hay uses the existing per-obstacle `e` and `mu`.
- **Bot times** (`--record`): SS1 and SS3 and SS2 unchanged, SS4 Kestrel 94.22 to 94.15 s, Strada 95.13 to 96.09 s (+1.0 %, off-road 1.6 s on the Strada, was under the limit before too). Tightest clock margin SS4 12.2 / 12.5 s, `refTime` 111 is 17.8 % above the Kestrel run, nothing else changed.

## 2026-11-11 · Audio: the retuned sound goes live, Modelled engine is the default
**Owner:** retuned sound is "okay for now"; "Do the default engine for now" (my suggestion: Modelled).
- Sound files copied from `audio/rally-sound` (not merged, it forked before the new driving): `src/audio/*` (engine-dsp.js, engine-samples.js, audio.js), co-driver voice in `core/game-flow.js`, pause-menu engine button and volume sliders, `docs/credits.md`. No physics, track or test file touched.
- Default engine is **Modelled** (no download, no embedded recording, lightest on phones). The player's choice (Modelled/Recorded) and the volume sliders are still saved on the device (`rallyAudio` in localStorage).
- Phone safety: sound starts on the first tap/key, now also wakes again when the tab comes back (`visibilitychange`) and every frame retries if the context is suspended; compressor plus a soft clipper (0.95) at the end of the chain; every path returns if audio is missing. Node count unchanged from the retune.
- Tyre and slide sound read wheel slip, grip use and body angle, which the new driving still provides; levels left as tuned.

## 2026-11-11 · Art: low, close chase camera with speed feel
**Request (owner):** the low, close chase camera ("go on with the steps as you described them").
- **What**: a new view, camera mode 1 in `art/camera.js`, the first one you get when you press C (or the touch camera button) from the default. It sits 4.6 m behind and 1.25 m above the car (old chase: 6.6 / 2.3), pulls back 1.8 m and rises 0.25 m with speed, and widens the field of view from 66 to 82 degrees (0 to 45 m/s, smoothed). It follows 65 % the direction of travel (35 % the nose), so in a slide it looks along the road, and it looks further into the corner you are turning through. Numbers live in `CONFIG.camera` (`close*`). Pure camera: no physics change.
- **Shake**: none on tarmac, 70 % of the usual surface rumble on loose ground, none in replays; none at all if the phone or browser asks for reduced motion (`prefers-reduced-motion`). Landing and hit shake still work (short, small).
- **Numbering**: the old chase view moved from mode 1 to mode 5 so the new one is next after the default; the other modes keep their numbers (cockpit 3 is used by sound, HUD and the blur).
- **Default stays the far rally camera (mode 0).** The new view makes speed read much better and the road edge stays clear, but being low it shows less of the road beyond a hairpin than the far rally view, so it is offered first, not forced. Change the default only after the owner has tried it.

## 2026-11-11 · Handling: phone driving pass (tilt steering and auto gas)
Package 2 "Phone first" (owner: "go on with package 2"). Keyboard driving is unchanged: every keyboard skid-pad number is identical to `main` and the handling rules and targets are untouched.
- **Why**: part tilt was close to all-or-nothing. A small tilt already gave a big slide (Kestrel on grass: 40 % tilt 25°, the same as full tilt; Strada on gravel: 40 % tilt swung out to 33° and wobbled 11°), and on auto gas the handbrake turn on gravel took 2.0 s instead of the 1.2 s target because the gas stayed on.
- **Part steering in the car** (`car.js`, `CONFIG.arcade.partHold` 1.0): a held part key (only tilt can give one) settles the slide at that share of the full key's hold angle. Keys are always 0 or full, so this never runs for them.
- **Tilt reading** (`ui/input.js`, ui-mobile's file, small change): the angle is now measured against the screen's up-down axis too (`atan2`), so it reads the same whether the phone is held upright or leaned back (until it is nearly flat). Re-centre: during the countdown the centre follows how the phone is held (up to 12°), then it stays put. No new button. The mapping moved to `handling/physics-step.js` (`tiltToSteer`).
- **Tilt mapping** (`CONFIG.arcade.phone`): dead zone 2.5° -> 3°, full lock at 22.5° -> 28° of tilt, gentle centre (`tiltCurve` 0.25), 0.05 s smoothing of the sensor (it was raw).
- **Auto gas** (`autoGasOn`): the gas is off while the handbrake is held and for 0.25 s after; after a brake tap (shorter than 0.35 s) it stays off 0.2 s more. Exception: if the car is already sliding more than 36° (`keepGasSlide`) when the brake goes on, the gas stays down through the brake and there is no lift, like holding gas on keys (a lift there pushed a big slide past the spin limit). Holding the gas button overrides all of it.
- **Numbers** (skid pad, 90 km/h, grass 50 km/h, with a ±1.4° hand shake; slide at 20 / 40 / 70 / 100 % of 28° tilt; before = `main` with its old tilt mapping):
  - Kestrel gravel 1.9 / 7.3 / 16.3 / 18.1° -> 0.8 / 2.7 / 7.7 / 17.8°; tarmac 0.5 / 1.4 / 2.5 / 2.9° -> 0.2 / 0.7 / 1.7 / 2.8°; grass 4.1 / 25.1 / 26.8 / 26.2° -> 1.1 / 5.0 / 13.1 / 26.2°.
  - Strada gravel 2.2 / 9.8 / 26.6 / 28.1° -> 0.9 / 3.6 / 11.7 / 28.0°; snow 2.7 / 12.5 / 19.4 / 21.7° -> 1.0 / 4.2 / 12.8 / 21.4°; grass 4.7 / 35.2 / 35.5 / 35.7° -> 1.1 / 6.0 / 17.7 / 35.5°.
  - Wobble at part tilt (20–70 %): up to 19° before (Strada dirt 70 %) -> at most 2.4° (Strada grass 70 %), 1.1° on the road surfaces. Full tilt is a held key, so its wobble is the keyboard one (Strada up to 17°).
  - Phone back to centre: under 5° within 0.63 s (grass 1.08 s), no overshoot.
  - Handbrake turn on auto gas (55 km/h gravel): 2.00 / 1.97 s -> 1.03 / 1.06 s (keys: 1.02 / 1.00 s).
  - Brake tap on auto gas, right button held: Kestrel gravel turns 37.9° -> 39.8° in 1.5 s, dirt 37.0° -> 39.4°; the tap itself already rotated the car (no tap: 31.3° / 30.0°).
- **New checks and expected values** (`tests/expected.json` -> `handling.phone`; cases in `tests/lib/skidpad.js` modes `tilt` and `autogas`, handbrake with `autoGas`): slide grows with tilt (≥ 0.3° a step), part tilt wobble ≤ 3°, 40 % tilt slides at most half as much as full tilt, full tilt inside the held-key range with the usual swing-out and letting-go limits, brake tap on auto gas turns ≥ 3° more on gravel and dirt and never breaks the spin limits, handbrake turn on auto gas meets the keyboard target. `tests/lib/probe.js` hands the skid pad the game's own `tiltToSteer`, `autoGasOn` and `gasStep`; `tests/run.js` prints two phone tables.
- **Big slide + brake tap on auto gas**: Strada on snow, full gas + full lock (about 125 km/h by then, sliding 42°), then a brake tap: main's auto gas (gas off while braking) gave 0.53 s past 45°, a 0.2 s lift on top 0.58 s, both over the 0.5 s limit. With `keepGasSlide` the gas stays down through that tap: 0.49 s, peak 47°, the same as keys holding gas, and it turns 32° in 1.5 s instead of 15–22°. The margin is small (0.01 s) and it is the keyboard's own number; widening it needs a car.js change, a separate handling task. No `knownIssues` entry.

## 2026-11-11 · QA: new `phone` test (real page on an emulated Android phone)
Package 2 "Phone first" (owner: "go on with package 2"). New `tests/phone.test.js` (`node tests/run.js phone`, about 55 s), expected values in `tests/expected.json` → `phone`. Test kit only; no game code touched. The test probe got a small `phone` block (read the controls' state, step the real `physicsStep`).
- **How**: one emulated phone (800x360, touch). Sensor events are sent as `devicemotion` (what the game listens to) with the screen angle faked (90, 270, 0), and the real physics step runs synchronously, so results repeat exactly. Touches are real multi-touch events through Chrome's DevTools protocol, so the game's own pointer code runs.
- **Tilt checks**: countdown re-centre of a phone held 8° off level, upright and leaned back 30° (tilt at GO within 1.5°, steering 0); 10° tilt gives steering 0.05–0.4 the right way, 40° gives ≥ 0.98, for both landscape angles and portrait, upright and leaned back 35°, tilting each way, and the car's heading turns the right way; 2.5° does nothing (dead zone); "Tilt (reversed)" (pressed through the real button) flips it; ±1.5° hand shake on a straight: steering ≤ 0.02 and heading drift ≤ 1°; with an 8° part tilt the steering varies by ≤ 0.12 and the slide wobbles at most 5° more than the same run without shake (measured: steering 0.05, +3.7°); no sensor events at all: steering stays centred, no errors, going back to Buttons brings the steer buttons back; no `DeviceMotionEvent` at all: pressing the Steering button raises no error.
- **Touch checks**: steer + handbrake + brake with three fingers register together; lifting one finger releases only its button; rolling a thumb from right to left switches steering; all fingers up and a cancelled touch leave nothing pressed; pressed buttons light up and go dark; the car really steers from a touch in the live loop; turning to portrait mid-race (finger down) shows the "turn your phone sideways" cover and pauses (the game's own rule); back in landscape the Resume button is on screen (≥ 40 px), tapping it resumes, all controls are on screen and big enough and respond. Auto gas off: GAS + steer + handbrake at once.
- **Auto gas** (80 km/h, right held, tarmac start): untouched gas stays ≥ 0.95; a 0.15 s brake tap and a 0.3 s handbrake press drop the gas to ≤ 0.3 and the car turns ≥ 3° more than without (measured: +15° and +32°); the gas is back ≥ 0.9 after 1.5 s; peak slide ≤ 90°.
- **Not tested on purpose**: frame time at quality Low. Headless Chrome has no GPU, so milliseconds per frame would say nothing about a phone (`gfx.test.js` already covers the auto-drop logic with fake frame times). Also cannot be tested here: the real sensor's noise and the iOS permission prompt.

## 2026-11-11 · UI: PC graphics by default on phones, with an automatic fallback
**Request (owner):** phone speed with PC graphics (`?gfx=pc` on the preview) was "perfect"; Package 2, "Phone first".
- **Default**: graphics quality is **High** on every device, phones included. Before, touch devices defaulted to Low.
- **Saved choice wins**: the Pause button and the auto-drop save to `rallyQualityV2`. The old key `rallyQuality` is read only on non-touch devices, because the old code saved "low" on every phone by itself at start (so it is not a player choice); phones that had it start on High once and can pick Low in Pause.
- **Auto-drop** (`autoQualityTick` in `ui/pause.js`): while driving (not in menu, loading, countdown, pause, replay), after 4 s of driving, if the smoothed frame time stays over **40 ms (under 25 fps) for 3 s in a row**, it switches to Low once, saves it, and shows a 4.5 s message ("Graphics set to Low / for smoother play. Change it in Pause"). It never switches back up by itself. Timers use wall-clock time (the game's own frame step is capped at 0.1 s). This replaces the old "LOW FRAME RATE" nudge (below 40 fps for 5 s) in `core/debug-replay.js`.
- **Switches kept**: `?gfx=pc` / `?gfx=high` = High for this visit only (not saved, no auto-drop) with the FPS counter; `?fps=1` = FPS counter only; new `?autogfx=0` = no auto-drop. These switches existed only on the preview page; they are now in the real game.
- **Test**: `tests/gfx.test.js` fakes slow frames with `window.__fakeFrameMs` (the container has no GPU).

## 2026-11-11 · Art: close chase camera raised a little
**Request (owner):** "place it a tad bit higher so the car blocks less of the screen and the road ahead is better visible."
- `CONFIG.camera` (a first try at 1.85 m alone made the car look bigger; measured and redone; a 6.8 m / 2.5 m version was dropped because it sat further back than the old chase view and stopped being close): `closeDistance` 4.6 to 5.6 m, `closeHeight` 1.25 to 2.2 m, `closeRise` 0.25 to 0.3 m, `closeLookAhead` 7 to 12 m (lower pitch, more road ahead). Pull-back rate, field of view and shake unchanged. Car's on-screen box at 130 km/h, 800x360, settled: Kettle Ridge 9149 to 8425 px (-8 %), Vulture Ledge 9035 to 8068 (-11 %), Sakura 3848 to 3390 (-12 %); the car also sits lower in the frame, so more road and horizon show above it. Default camera unchanged (mode 0). Also fixed the config comment (close cam is mode 1, not 5). Camera only, no physics.

## 2026-11-11 · UI: tilt falls back to buttons; best times per stage and per car
**Request (owner):** approved packages 2 and 3.
- **Tilt fallback** (`ui/input.js`): in tilt mode, if no usable sensor reading arrives within 2 s of the countdown/race (or iOS permission is refused), body gets `tilt-off`: the steer buttons come back and the banner says "Tilt not available / using buttons". The saved `rallyTilt` setting is not changed; switching steering mode retries.
- **Best times** (`core/game-flow.js` `loadBest`/`saveBest`): key `<stage bestKey>_<car id>` = `{ time, splits, v }`. The old per-stage value counts as the best for any car until a car beats it (then that car gets its own record). `v` = stage times version: `st.timesVer` (default 1); tracks bumps it when a stage is re-timed and older times (no `v` counts as 1) are then ignored.
- Menu card shows the selected car's best; finish screen shows "NEW BEST -x.xx s" (first time: "NEW BEST").
- Checks added to `tests/mobile.test.js` (tilt fallback, per-car save, card, NEW BEST). The first context is now closed before the next ones open, because three software-rendered pages at once caused `page.goto` timeouts.

## 2026-11-11 · Tracks: ghost of your best run, and a gap line (Package 3, "Reasons to replay")
**Request (owner):** "go on" on the producer's Package 3 plan.
- **Ghost** (`tracks/ghost.js`): every run is recorded at 10 samples/s (x, y, z, yaw, pitch, roll; 6 int16 per sample, deltas, base64). When a finished run is faster than the saved ghost for that **stage + car**, it is saved in `localStorage` (`rallyGhost1:<stage key>:<car id>`, versioned, try/catch, refused above 90 000 characters; a 91 s stage is about 14 KB). The next run of that stage + car shows it as a translucent blue car (the player car's triangles merged once into one mesh: one extra draw, no shadow, no collision, no per-frame allocation). Pause menu: "Ghost: On/Off" (default On, saved in `rallyGhost`). Hidden in the menu, in replays and after the finish. It touches no physics, no random numbers, no rivals, so bot times are unchanged (new test checks run 1 -> run 2 is identical).
- **Gap line** under the clock: "GHOST -0.1" (green = ahead of your best, red = behind) and the rival closest to you in time at this spot ("TANAKA +0.8"). Live, updated four times a second, only once past 20 m of the stage. Same time basis as the split gaps.
- Hooks outside tracks files, one line each: `ghostFrame();` in `ui/visuals-hud.js` `updateVisuals`; the line is the only change there. The Pause button and gap line are created from `ghost.js`, so page files are untouched. Looks (colour, opacity) are placeholders for art.
- New test `tests/ghost.test.js` (and `ghostInfo` in `tests/lib/probe.js`); `expected.json` unchanged.

## 2026-11-12 · QA: new test group `flow` (full game flow)
**Request (main session):** a test that clicks through the game like a player and catches broken flow.
- `tests/flow.test.js` (+ `flow` helpers in `tests/lib/probe.js`: `info`, `botUntil`, `wreck`, `replayToEnd`; `lastGoodS` is read-only). Four fresh pages: (1) menu, pick SS2 + Strada, Race, countdown, drive, autopilot to the finish, finish screen, Watch replay, back, Race again, finish, Stage select, new race; (2) Championship: stage 1 to the finish, standings + Next stage, stage 2 starts with a fresh clock, quit; (3) pause (Esc, Resume, Esc again, Restart, Stage select) and rescue: off the road (R), upside down (R and by waiting), fell off the edge; each must end on the road near where it left and the clock must keep running; (4) the Test Track.
- Real clicks and key presses for everything a player does; the probe only reads state and drives the long stretch with the same autopilot as the bot test.
- **No expected values in `expected.json`**: the checks are yes/no (state reached, screen shown, car on the road within half a road width, upright, race time and time left moving). The only numbers are loose: "moving" is > 15 km/h, rescue lands within 30 m of where the car was.
- Runs at 640x360 with Low graphics so the real-time countdown still finishes on a slow test machine. The game clock only moves when frames are drawn, so the test waits for game time, not wall time (timeouts up to 60-90 s per step; a normal run is a few minutes on a busy machine, shorter on a quiet one).
- The replay bar's Back / Play buttons exist only for touch screens (`body.touch .rp-btns`); the desktop test leaves the replay with Esc.

## 2026-11-12 · QA: the test kit waits longer on a busy machine (no check loosened)
**Why:** the cloud box has 4 cores and several agents run software-GL (swiftshader) browsers at once, load average 12-20. `load`, `mobile` and the full run failed with `page.goto: Timeout 30000ms` / `page.screenshot: Timeout 30000ms`, even on plain main, and one dead browser failed every later group.
- `tests/lib/game.js`: every page gets 120 s default timeout (goto, screenshot, click, waits; Playwright's default is 30 s). Startup wait is 180 s. All of these are multiplied by `SLOW` = the 1-minute load average divided by cores, between 1 and 4 (idle box: x1; override with env `SLOW=2`). `patience(ms)` scales a hand-written wait (used in `flow` and `gfx`).
- `tests/run.js`: the browser is now `resilientBrowser()`: if Chromium died, the next page launches a fresh one; after a group that threw, the browser is killed and restarted so the next group starts clean. The run prints `busy machine: waiting Nx longer` when SLOW > 1.
- Only waiting changed. No expected value, threshold or pass condition was touched; a real failure still fails (it just takes longer to give up).

## 2026-11-12 · Art: SS5 Red Mesa Run gets its real look (display only)
**Why:** the first SS5 look was a warmed copy of SS2: orange sky, ground, road and rock all blended, the rock banks were over-saturated, and the roadside tufts and bushes were green.
- `look` block (`src/tracks/stages.js`): pale-gold low sun (not orange) with cool blue sky fill, so shadows are blue-grey and long (sun 13 degrees up); sky pale blue at the top to amber to pale cream at the horizon; far mesa layers in dusty rose-tan with more mist; grade saturation 1.02 (was 1.18, plus a warm tint). Pale sand and ochre ground colours, dirt road and shoulder dark red-brown, rock red-brown.
- Ground texture on the desert theme is now sand and pebbles (`sandTex` in `src/art/textures.js`); the grass texture had green blots that tinted the sand olive. Same size and cost as the grass texture; the other stages are untouched.
- Rock banks (`tint` in `src/tracks/scenery.js`) and boulders / far mesas (`themes.js`) are browner and less saturated so the layered strata read; this was the red streak at the left edge of the first screenshot: a rock bank face, lit side-on by the low sun at full saturation, not a sprite.
- `buildNature` (`src/art/trees.js`): on the desert theme tufts and bushes are straw, khaki-sage or rust-brown, never green. Cacti are a duller sage. Same count and places.
- No geometry, placement, collision or clock changed: bot times do not move. No new draw calls.

## 2026-11-12 · Art: surface trails made stronger (display only)
**Why:** the dust from #34 was modest: tan gravel dust was the same colour as the gravel road, snow spray vanished on snow, grass clods were tiny and the green ones hid on green grass. Particles were also sliced flat by the ground when the chase camera looked down at them.
- `src/art/effects.js` only. Dust puffs: about 1.7x bigger at birth (1.0 + intensity + slide), live 1.4-2.4 s plus slide (was 0.9-1.8), peak opacity 0.55 -> 0.8 and they hold it longer before thinning, they start higher and rise as they swell, and they stay nearer the car (0.3 of its speed instead of 0.15).
- Gravel, dirt and grass dust are drawn a lighter shade of the same colour (x1.12-1.27) so it shows against a road of that colour. Snow spray is a cool shaded white-blue (0.70, 0.79, 0.93), flakes stay white. Clods: 0.7 size (was 0.22), green 0.10/0.26/0.07, brown 0.19/0.11/0.05.
- Emission 90/s -> 65/s per wheel at full intensity (fewer, bigger puffs). **Caps unchanged** (1000 High, 360 Low). Live particles in a long gravel drift (7 s, 22 m/s, test track Drift Area, 800x360), max / average: High 594 / 459 -> 590 / 443; Low 298 / 229 -> 292 / 223. Snow High 642 -> 641, grass High 724 -> 739. No new per-frame allocation, same loops.
- Not touched: physics, the bot (effects are display only), the Low path or its emission rate (still half).

## 2026-11-24 · Tracks: the world around a stage, foundations (run-in and run-out are visual only)
**Why:** the owner asked for tracks that "fit into a context, like it's in a real world". Every stage started on a cut road edge in a bare clearing and the run-out stopped in nothing. Place names come from `docs/region.md`.
- **Run-in and run-out are scenery, not road you can drive.** `track.lead` (before s = 0) and `track.tail` (after the runoff) are extra visual samples. They are NOT in `track.samples` (`P`): s values, gates, checkpoints, pace notes, minimap, rivals, physics surface and the bot never see them. Bot times are unchanged on every stage and car (SS1 checked sample by sample: heights on the road, every older tree, rock and obstacle are identical).
- **`ST.context` (optional per stage)**, all keys optional:
  - `lead` / `tail`: `{ len m, curve deg (+ = left, over the whole length), end: 'tee' | 'gate' | 'none', surface (default: the stage's first / last), arm: tee arm length m (default 36) }`. `tee` = the road ends against a cross road; `gate` = a striped barrier with a ROAD CLOSED board.
  - `houses`: `[{ from, to, gap: [min, max], skip, stone, flat }]` rows of houses on both sides (s may be < 0 or > length). `walls`: `[{ from, to, kind: 'stone' | 'fence', off, any }]`.
  - `signs`: `[{ s, side, kind: 'entry' | 'direction', lines: [..], off }]` placeholder signboards (text from region.md only).
  - `benches`: `[{ s, side, off, w, d, ramp }]` level pads eased into the natural ground (service park, car park, farm yard). The inner edge is forced at least 20 m from the road edge and a bench never changes road height.
  - `keep`: `{ start, finishBefore, finishAfter }` metres kept clear of trees, walls and fences after the start line (default 135), before the finish (78) and after it (to the end of the runoff). 0 = no clearing.
  - `margin`: terrain margin in m (default 200, 260 on cliff stages).
- Terrain and the road mesh include the run-in / run-out (road = one mesh, +1.7k triangles for SS1's 420 m plus a T). The grid grows on the same grid lines, and the ground colour noise, the coarse far grid and the tree / rock scatter keep using the old box, so no older scenery moves. Trees and rocks that fall on a run-in road or house are scaled to nothing (they still use their random numbers).
- New props use their own generator (`ST.seed * 131 + 11`); new obstacles are added last. SS1 got a 200 m run-in (village street back to a T) and a 220 m run-out (fenced track to a closed gate) with signs from the region file.
- Phone cost on SS1 at the start camera: High 369k to 429k triangles (houses about 50k of it, same houses as the village ahead), Low 197k to 219k; draw calls +5. Ground grid +30% vertices.

## 2026-11-24 · Art: world kit (ground skirt, settlement kit, far landmarks); nothing placed in a stage yet
**Why:** owner: "Make the tracks more in tune with the area around ... fit into a context, like it's in a real world" (Rich world: farms, lodges, power lines, trains, smoke, cattle, many buildings, far landmarks). Art builds the things; tracks (branch world/foundations) decides where. Names on boards follow the region bible (Brindmark; Port Sallow, Skarnfell, Birkwen ...), invented only.
- **Outer ground skirt** (`buildSkirt` in `src/tracks/stage-build.js`, one call in `stage-load.js`): the terrain stops 200 m (260 m on SS2) from the road; one coarse mesh carries the ground on to 1000 m from the road. Grid lines 26 m apart at the seam, spreading outwards (x1.27 per step); heights `ST.height` shifted to meet the terrain edge exactly (shift fades over 450 m); ground colours as `buildGround` (grass, alpine rock and snow, desert rock), fading to the haze colour past 250 m so the end melts into the fog and the ridge. A 40 m curtain under the seam hides cracks between fine terrain and coarse ring. 1 draw call, no shadows. Low: 48 m grid, x1.5 spread.
- **Settlement kit** (`src/art/settlement.js`, API in its header): about 35 models from merged boxes, tubes and swept shapes, each with a Low variant; clusters merge into one mesh (cullFar can hide it); posts, poles, cattle are instanced; one shared material and one 1024 px atlas (printed place-name boards in three shapes: direction, entry, route; km digits chosen per instance). Glow (lit windows, signs) is a vertex flag, so no extra draw call; at night clusters push `glowSpots`. Chimney smoke is a few billboards in one instanced mesh (High only by default), a moving train is one mesh moved by `settle.update(dt)` (called from `renderFrame`; no allocation per frame).
- `modeller.js`: `tri()` is now a real triangle (was a quad with a degenerate half) and primitives can carry uv (`o.uv`, `m.uv0`); without either nothing changes for the old users.
- `themes.js`: the Japan pole wires use the shared `sagPoints` helper (same numbers, same picture).
- **Far landmarks** (`src/art/sky.js`): a stage `look` may list `landmarks: [{ kind, az, dist, ... }]` (mast, dam, town, spire, bridge, tower, mesa, windfarm). No stage uses them yet.
- A showcase of every model stands beside the Test Track start (`settleDemo`, called from `stage-load.js` for the Test Track only). Keep it as a showcase or delete that line.
- No stage geometry, placement, collision, clock or physics changed: bot times do not move.

## 2026-11-24 · Tracks: SS1 Kettle Ridge dressed as a real place (Birkwen to Sawmill Gap)
**Why:** first stage of the owner's "Rich" world request ("make the tracks more in tune with the area around ... like it's in a real world"). Names and distances come only from `docs/region.md` (SS1, Kettle Wold). Route, checkpoints, clock, pace notes and collision on the road are untouched: bot times must not move.
- **Birkwen village green at the start** (`worldPlan` / `worldBuild` in `src/tracks/themes.js`, called from `stage-load.js`): church with tower (right, 44 m out, on a bench so it stands level, seen from the start gate), inn, shop, market cross, bus shelter, letter boxes, and a **service park** on a bench on the left (4 team vans, 4 trailers, 2 more vans, timing hut), 28 m or more from the road edge. The first street's houses and walls now stop at s = -72 (were -18), so the green is open.
- **Farmland, s 140 to 470**: from s 262 four houses in five are not built (they stay in `frameHouses`, so every tree and rock stays where it was) and the street walls end at 262. A farm 25 to 50 m back on the left (farmhouse, barn, twin silo, hay rolls, a lane with a gate, 4 field fences), 10 cows, a power line 66 m out on the right, and ground-painted hay / plough / meadow patches (`buildGround`, by cell, no random numbers).
- **Sawmill Gap**: a timber yard on a bench right of the finish: sawmill shed (barn model), office (farmhouse), drying shed, 9 log stacks, forestry truck and trailer (van models), hay, and a 28 m brick chimney with smoke. Run-out unchanged.
- **Along the way**: km posts every 100 m (instanced, number = hundreds of metres), a signpost at the T (Skarnfell, Port Sallow, Saltreach), two closed side roads (s 850 right, s 1765 left; both on straights at least 45 m from any corner, with a striped barrier, ROAD CLOSED board and a direction signpost with Greywater Dam 47 / Harl Mill 96, Skarnfell 38 / Port Sallow 71). Chevrons and corner boards are untouched.
- **Far landmarks** in SS1's `look` (art's block, by tracks): Kettle Tower mast (az 62, left-front, north-west of the road on the map), a far town (az 236, behind-right = Port Sallow to the south), a village spire (az 18). Bearings: the stage runs east-north-east on the region map, so az = 56 - map bearing; + is left. They are small and misty: art may want to size them up.
- **Rules held:** nothing solid within 8.6 m of the road edge (letter boxes, signposts, km posts, tape and the barrier are visual only); new solids (buildings, silo, vans, log stacks, chimney) are added after the event props so those keep their places; trees near the new places are shrunk (same trick as the run-in), not removed, so no other tree moves. Own generator `ST.seed * 211 + 5`.
- **How it is built:** one merged settlement-kit mesh per place (Birkwen + service park, farm with cattle / fences / power line, timber yard, each side road, the T sign), so `cullFar` hides far places; km posts are one instanced mesh; smoke is one billboard mesh per place and frustum-culled. Extra kit models are registered from `themes.js` (`laneStrip`, `fenceRun`, `poleRun`, `closedBarrier`, `logStack`, `sawChimney`). Only the Birkwen cluster casts shadows (the shadow map covers 45 m round the car).
- **Phone cost** (renderer.info, game camera, 800x360, shadow pass included), before to after: High start +17.0k triangles / +5 calls (433.5k to 450.4k, 161 to 166), High finish +6.5k / +3, High mid-farm +9.0k / +6; Low start -2.6k / +2, Low finish +4.9k / +2. Budget was High +30k / +8, Low +12k / +5.
- **Benches fade in 12 to 20 m from the road edge** (`buildTerrain`): the ground within 12 m of the road edge is exactly what it was without benches. Without this the Nightjar bot on SS1 finished 8 ms (one physics step) faster, because its off-road moments felt a few cm of the pad's ramp. With it, bot times are identical on every stage and car.

## 2026-11-24: SS1 art polish, far landmarks and service-park vans (art)

- **Far landmarks read as silhouettes** (`paintLandmark` in `src/art/sky.js`): drawn darker (colour mixed 0.8 towards near-black instead of 0.45) and less misted (0.12 instead of 0.35 towards the haze), and bigger by kind: mast x3 high / x2 wide, spire x3 / x2.2, town x2.5 high / x1.3 wide, other kinds x1.5. A look can set `scale` to override. Mast lines are thicker. Positions and distances are unchanged (tracks').
- **`teamVan` has a `body: true` option**: body in the team colour with a white stripe and white roof (the old look, white body with a colour stripe, is still the default). SS1's service-park vans pass it in `worldBuild` (`themes.js`); nothing moved.
- **Cost:** one extra paint on the existing sky ring texture and a few more boxes colour-wise: no new draw calls, no new triangles. Visual only, no solids, no random draws: bot times unchanged.

## 2026-11-26 · Tracks: SS5 Red Mesa Run dressed as a real place (Cinder Wells to the Red Mesa mine)
**Why:** the owner: "Make all your changes live, including the next stage. Red Mesa" (the Rich world request, second stage after SS1). Names and distances only from `docs/region.md` (SS5, Cinder Reach). Route, checkpoints, clock, pace notes and collision on the road are untouched: bot times must not move.
- **Same machinery as SS1** (`worldPlan` / `worldBuild` in `src/tracks/themes.js`, own generator `ST.seed * 211 + 5`): `worldPlan` now runs for SS1 and SS5; SS1's content is untouched (wrapped in `if (K)`). Small shared additions: `put()` takes an optional `foot` (footprint of a model the table does not know), the desert kit models get footprints, the boxcars may stand on a rail spur (`c.rail`), and the Cinder Wells cluster casts shadows like Birkwen.
- **Run-in and run-out** (`context` in `stages.js`): a 150 m run-in back to a T (a signpost with Ember Fork 15 / Port Sallow 82 / Saltreach 120) through Cinder Wells' flat-roofed houses and low stone walls (`flat` may now be a chance: 0.85 here, `true` still means 0.4), a 130 m run-out to a closed gate with a fence. Entry boards `CINDER WELLS` and `RED MESA`, `CINDER WELLS 1` on the run-in, `RED MESA 8 > / EMBER FORK 15 / PORT SALLOW 82` at s 84.
- **Cinder Wells**: store (trading post model, board WELLS STORE), gas station, water tower, two windmill pumps, bus shelter, letter boxes; the **service park** on a bench to the right of the run-in (s -66 to -24: 4 team vans with `body: true` and trailers, 2 more vans, timing hut). The canyon walls stand 25 m out from s -60 on the left and s 0 on the right, so the town and the park are in the open ground behind the start gate, not beside the gate.
- **Along the way**: cattle ranch on the first sweeper (s 300 to 450, right: farmhouse, barn, twin silo, windmill pump, hay, a lane with a gate, fences, 13 cows, a power line); old workings by the tarmac mining road (rusting conveyor, two abandoned vans and a trailer in rust colours, two boxcars, pumps); the **dry river bed** at the wash (884 m) is painted on the ground (pale pebbly gravel with darker streaks, colour only: `buildGround`); open range after the crest (pumps, a fenced paddock with 5 cows); three closed side roads on straights (s 1095 right, 1761 left, 1930 right, each at least 22 m from any corner and 30 m from a gate or jump, with a barrier, ROAD CLOSED board and a direction signpost); km posts every 100 m.
- **Red Mesa mine head** beside the finish (right): head frame, mine office, two sheds, a conveyor into the ore piles, a second water tower on the left, a **rail spur** with three boxcars (settle.railway, sand-coloured embankment), a power line; the run-out fence. The big flat-topped rock is in the ground (the mesas) and in the sky ring: far landmarks `mesa` (az -72, ahead of the finish) and `windfarm` (az 38) in SS5's `look` (art's block, by tracks).
- **Not in:** the freight train on the plateau (the kit's train is a blue and cream passenger train; a freight look is art's), palm trees for the oasis (the kit has none), a bridge over the wash.
- **Rules held:** nothing solid within 8.6 m of the road edge (the nearest world-piece solid is 23 m from the edge; the run-out fence and wall posts past the finish are about 2.5 m from the edge, like SS1's, and are not drivable; signposts, letter boxes, barriers, km posts are visual only); new solids are added after the event props; trees, cacti and rocks near new places are shrunk (`ctxBlocked`, now also applied to the desert's rocks), not removed, and the rock banks beside the ranch (right, s 296 to 460) are drawn from the generator as ever but not placed, so no random number moves. Benches only change ground 12 m or more from the road edge (existing rule). Bot times: identical to the recorded ones on every stage and car (SS5: 88.37 / 87.54 / 93.64 s, 11.6 s tightest clock margin, 0 off-road, no spins or rescues).
- **Phone cost** (renderer.info, 800x360, static cameras, SS5 before = world/foundations): the world pieces alone add at most High +17k triangles / +6 calls (ranch view; start +14k / +4, finish +4.5k / +2) and Low +10k (ranch) / +2.3k (finish); but the new run-in and run-out themselves (road, ground grid +28% cells, signs, the closed-gate barrier) add High +21k / +10 and Low +21k / +10 at the finish view, which SS1 already carried in its baseline. Whole stage, High finish +25k / +12, start +10k / +6. Over the call budget on purpose: the run-out is the cost. Shorter lead and tail (100 and 80 m) cut roughly 10k triangles at the finish.

## 2026-11-26 · Art: SS5 polish (adobe houses, bigger mine head, fewer draw calls for signs and barriers)
**Why:** three notes on the SS5 dressing: Cinder Wells houses looked European, the mine head was small from the road, and the run-in / run-out cost 12 draw calls.
- **Adobe house style** (`adobeHouse` in `src/art/buildings.js`, style `'adobe'`): one or two storeys (the upper one set back, like a pueblo), earth-rendered walls in six warm colours, flat roofs with parapets, round roof beams sticking out, small deep windows (some with turquoise or blue frames), plank door under a beam, chilli strings, sometimes a shade porch of posts and slats, roof box and chimney. No shutters, no brick. A stage turns it on with `style: 'adobe'` in a `context.houses` row; only SS5's two rows do. No random numbers change (the style is applied after the same draws), so SS1 and every other stage are unchanged. Footprints and obstacles of the houses are exactly as before.
- **Mine head:** the head frame takes `k` (height scale; SS5 uses 1.6: wheel at 25.6 m, darker timber, light wheel, braces, a red flag). New kit models `oreHopper` and `minePlant` (rusty boiler with stack, flywheel, compressor tank, ore cart on a rail) placed 30 to 31 m from the road centre with footprints, next to the other mine solids (nothing within 8.6 m of the road edge). No random numbers.
- **Draw calls:** `contextProps` in `src/tracks/stage-load.js` now builds ONE mesh for all signboards, ROAD CLOSED labels, sign posts and barrier bars and posts (one atlas texture with a white corner, vertex colours). Posts and bars are unlit now (they were lit); stripes are 8 boxes per bar instead of a texture. The rail spur's embankment is merged into the mine cluster mesh (`worldBuild`). `labelTexture` and the board drawing are shared functions (`drawLabel`, `drawBoard`).
- **Cost** (renderer.info, 800x360, game camera, median of 6 frames), calls before this change / now / pre-world main fdcfb30: High SS5 finish 53 / 48 / 42, Low SS5 finish 26 / 21 / 15, High SS1 start 189 / 179 (168 pre-world), Low SS1 start 134 / 124. Triangles: SS5 High finish 101.2k to 102.4k (new houses and mine models), SS1 +0.2k.
- Bot times unchanged: nothing here touches the road, obstacles or physics.

## 2026-12-10 · Art: retro look, late-90s arcade rally (display only)
**Request (owner):** "As for the graphics department, overhaul the graphics, feel and theme of the game to be in line with the images I uploaded" (six pictures: pixel-art rally at sunset, late-90s arcade rally screens, a poster of a boxy rally car on a flat colour with diagonal slashes, a start line with light gantries and sponsor banners, two modern renders in the retro style with bold liveries and big door numbers).
**Replaces** the 2026-11-04 answer "Texture style: smooth and modern (rich detail, smooth and sharp, not pixelated)": the new request asks for the low-res, chunky-pixel look of that era.
**Rules kept:** original only (invented sponsors and colour schemes, no real makers or sponsors, no famous liveries, no copy of one game's look or HUD layout); visual only (no change to physics, collisions, obstacles, pace notes, stage layouts or region names; no new solids; no random numbers taken from the stage generators); phones first. Branch `art/retro-look`, one commit per step.
- **(a) Picture** (`src/art/post-process.js`): the scene is drawn small, about 400 lines on monitors and 320 on phones (Low: 320 / 256), and the canvas is that small picture: CSS `image-rendering: pixelated` blows it up with hard square pixels. On monitors every picture pixel covers a whole number of screen pixels. The post pass runs at the small size too (it ran at full window size), the sharpen filter is gone, and the last step snaps colours to 16-bit (32 / 64 / 32 levels) with a 4x4 ordered dither; a stage look can change that (`grade.bits`). Motion blur at speed is lighter (it smeared the pixels). High keeps 4x multisampling.
- **(b) Textures** (`src/art/renderer.js` `shrinkCanvas` / `pixelTex`, `textures.js`, `castle-build.js`, `stage-build.js`): every painted texture is still drawn in detail, then shrunk to chunky texels and shown as hard squares up close (mipmapped far away): road and ground 8x (64 texels across the road), walls, roofs and wood 4x, boards and signs 2x, car skins 4x, rival skins 4x. Low paints at half size and shrinks half as much, so both qualities show the same texels. Shadows are hard and stepped (`BasicShadowMap` at 1024, was filtered at 2048; High only as before). Dust is lumpy sprite clouds lit in three bands with a dithered edge.
- **(c) Skies** (art's `look` blocks in `stages.js`, `sky.js`): SS1 is a hazy sunny morning (deep blue, warm cream haze on the horizon, lower warmer sun, longer shadows); SS2's sunset and SS5's golden hour are warmer and glow more; the Test Track gets a flat grey overcast sky (new cloud style `overcast`). SS3 night and SS4 dawn keep their looks.
- **(d) Cars** (`car-livery.js`, `car-model.js`, `car-geo.js`, `effects.js`, `rival-model.js`): big heavy italic door numbers, a bigger bonnet number and a roof number plate that reads from the chase camera; sun-strip banners across the windscreen and rear window with the livery's sponsors; mud flaps in the livery colour behind the rear wheels; mud drawn in chunky blocks by the paint shader: it starts at the sills and behind the wheels and creeps up as the run gets dirtier (roof, belt line and most of the door number stay clean). Rivals arrive as dirty as the stage is loose. Replaces the old paint tint. One rival sponsor word that is a real brand (ZENIT) is now CSIKOS.
- **(e) Trackside** (`structures.js`, `stage-load.js`, `themes.js`, `details.js`, `event-detail.js`; commit c1c2974, saved by the main session during the usage-limit pause): start, finish and checkpoint arches are steel lattice gantries (sponsor wraps on the towers, a truss beam, banner, pennants, amber flashers; chequered flags at the finish); the start gantry has a start-light box whose red lamps come on one by one (left to right) with the countdown and all go green at GO; checkpoint labels in italic condensed type on flat colour (long names are squeezed to fit the banner); closed side roads get a striped boom barrier with a ROAD CLOSED plate; the TV towers are a timing hut (scaffold, stairs, cabin with a big window to the road, timer board, flag). Sponsor boards use invented sponsors with simple badges: ROTOR OIL, TAMARACK TYRES, HALCYON FILM, AUROC PLUGS, KETTLE CO-OP, RIDGE COLA, NORTHGATE RADIO, BRINDLE BANK (the same names as on the cars). Positions, footprints and obstacles are unchanged.
- **(f) Menus and HUD** (`page/style.css`, appended at the end; `camera.js`): the menu is a flat blue field with a diagonal cut and white and yellow slashes, flat stage cards and skewed car chips (the picked one solid yellow), flat buttons with hard shadows; the menu camera swings round the front three-quarter of the car and frames it in the free space beside the panel. On phones the panel is 600 px wide so a third button fits in the row (the Marathon button on `feature/marathon`; a scratch merge of both branches passes `build load mobile flow`); screens up to 640 px wide keep the plain full-width panel. HUD: stage time and position on small skewed dark plates, labels as tabs, a yellow tab over the time left, a segmented progress bar, skewed pace-note box and banners with a bold edge. Same element IDs and the same HUD footprint (2026-11-05: small, phone-first, centre clear); the gear and rev display and the dash are untouched (other branches are changing them).
- **Cost** (game camera standing still, median of 2 x 60 frames; phone = 800x360 at 2x touch with the CPU slowed 4x, desktop = 1280x720; before = `main` c8d2139). The test browser draws in software, so the "drawn" times (script plus finishing the picture) are only good for comparing; they track how many pixels are drawn.
  - Picture size: phone High 864x388 (and an 800x360 post pass) → 711x320, phone Low 660x297 → 569x256, desktop High 921x518 (post pass 1280x720) → 640x360, desktop Low 704x396 → 640x360.
  - Draw calls and triangles: the same within 2 calls on every spot (the start lights add 1 call at a start), triangles the same or fewer (SS1 s1300: 4 % fewer on High, 8 % on Low). Phone High SS1 start 165 → 166 calls, 452k → 447k triangles; SS3 town 170 → 170, 205k → 203k. Phone Low SS1 start 112 → 113, 218k → 214k; SS3 town 115 → 115, 123k → 123k.
  - Drawn time per frame, before → after: phone High SS1 start 193 → 98 ms, SS1 s1300 164 → 87, SS3 start 169 → 84, SS3 town 206 → 89 (about half); phone Low 50 → 38, 43 → 40, 48 → 38, 50 → 33; desktop High 252 → 91, 207 → 81, 231 → 76, 270 → 78; desktop Low 71 → 41, 65 → 34, 68 → 39, 74 → 39.
  - Script time per frame: about the same. Phone 1.2 to 2.1 ms before, 1.2 to 2.9 ms after (SS3 High +0.8 ms with the CPU slowed 4x); desktop +0.1 to +0.4 ms. Other test runs shared the machine, so this is close to the noise.
  - Stage load (SS3, SS1, SS3 again): the same or a little quicker (phone High 4.0 / 4.1 / 3.4 s → 3.7 / 3.9 / 3.1 s, phone Low 2.7 / 3.1 / 2.2 s → 2.9 / 3.0 / 2.4 s, desktop High 1.9 / 1.9 / 2.0 s → 1.5 / 1.5 / 1.3 s); shrinking the textures costs about what the smaller uploads save.
  - The `quality === 'low'` path and the auto-drop to Low are unchanged.
- **Not in:** the cars keep their models (no new boxy 80s bodies); no new scenery placed (no lake, stone walls or vans from the pictures); spectators, rivals' shapes and the speedo dial are unchanged; fonts are the same web fonts.
