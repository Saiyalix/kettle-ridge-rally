---
name: ride-check
description: Measure how the Fresh Tracks bikes ride against the riding rules and targets (slides, letting go, steering wind-on, top speed, braking, walls, turning circle, robot times and balance between the two bikes of each world), and show before/after numbers for a change. Use before and after any physics or track change, or when the owner asks how a bike rides now.
---

# Ride check

1. `cd fresh-tracks`. On the commit **before** the change (`git stash` or `git checkout <commit> -- src`), run
   `node tests/run.js ride bots` and keep `tests/results/report.md` (copy it to the scratchpad as `before.md`).
2. Back on the change, run `node tests/run.js ride bots` again (`after.md`).
3. Compare the two "Bikes on the skid pad" and "Robot rides" tables. Report one small table per bike that moved:

   | Bike | Number | Before | After | Target |
   |---|---|---|---|---|
   | Glitch SM | held slide, full gas ° | 30.0 | 26.5 | 22–40 |

   Include: held slide (full gas / lifted), letting go s, top speed, 0–100 s, braking m, turn radius m, wall speed kept,
   the robot's average speed per world and kind, and the drifty / grippy time ratio per world (target 0.97–1.07).
4. Say in plain words what a player will feel ("the Glitch slides a bit less in long corners, same speed").
5. Any FAIL, or a target that would need to move: stop. Riding rules and targets change only after the owner says yes.
   Write the proposal in plain words with the numbers, and let the main session ask the owner.
6. For questions about a single bike, `tests/lib/pad.js` has the skid-pad measurements (speedRun, brakeRun, heldSlide,
   letGo, windOn, wallHit, turnCircle) for quick one-off numbers in Node.
