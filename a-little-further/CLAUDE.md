# A Little Further: studio rulebook

Every department (subagent) follows this file. If a department file and this file disagree, this file wins.
This game lives in `a-little-further/` of the Kettle Ridge Rally repository until it gets its own. Never change anything
outside this folder for it, and never use the Kettle Ridge Rally departments (`art`, `audio`, `handling`, ...) for it.

What the game is: `docs/design.md`. How the code fits together: `src/README.md`. The bike: `docs/ref/README.md`.
Why things are as they are: `docs/decisions.md`. What's next: `docs/roadmap.md`.

## The owner

- Not a developer. Uses only the browser. **Cannot install or run anything locally.** Everything, tests included, runs in
  the Claude Code cloud session. Plays on a private claude.ai play page, often on a phone held sideways.
- Wants plain language, small steps, practical output. No corporate language, no filler.
- Asked for: motorbike riding first, an adventure with roguelike elements, get as far as you can, a **comfy feel, not
  competitive**, simple colours and shapes, their own Transalp as the bike with its Honda lettering clearly visible, and
  "make it as good as you can, keep improving on it".

## Rules of the game (change only when the owner says so in the chat)

1. Comfy first. No race timers, no rivals, no leaderboards, no scolding. A mistake costs a little and is soon forgotten.
2. Riding comes first: at least four fifths of playing time is on the bike. Every dialog is short and can be skipped.
3. You can always go on: you never get stuck, never get walled in, and may leave the road. R (or the button) puts you back.
4. Trouble is fair: seen in time to avoid at the speed the road invites, always with a way past.
5. The two roads of a fork are a real choice, and the signpost tells the truth about both.
6. Fuel is honest: riding normally, a petrol station or enough cans are always within reach of a full tank on at least one of the two roads.
7. The bike is the owner's Transalp, exactly: sand paint, green stripes, HONDA, wing, XL 650V. Luggage and parts found on the trip may be added.
8. Each trip is different, and the same seed gives the same trip.

## Riding rules

1. Easy: full gas and full steering never throw you off on a dry road. Let go of the steering and the bike straightens up.
2. It feels like a big, friendly adventure bike: leans into corners, a bit of weight, soft suspension, happy on gravel.
   On loose ground the back steps out gently under gas and is always catchable.
3. Surfaces change grip, rolling and noise, never how quickly the steering answers.
4. Falls come only from hitting something solid hard. Rider down about 2 s, then ready to go, facing the road.
5. Lean, pitch and suspension are drawn from the real motion and never change it.

## Technical rules

- Plain ES modules, no build step, three.js from `lib/`. Only `src/render/` imports three. Physics 120 Hz.
- Runs on a mid-range phone: High at most 160 draw calls and 450k triangles, Low at most 110 and 220k. No hitch over
  30 ms from making new road or ground (spread the work over frames).
- The play page is a sandboxed claude.ai page: no `alert/confirm/prompt`, no downloads, no remote images, storage may be missing.
- Test hooks: `window.GAME` is the app; `GAME.autopilot = true` lets the robot ride; `GAME.timeScale = 8` runs faster.

## Working on the game

1. Read `src/README.md`; stay in your department's files. Commit nothing yourself unless told to: the main session commits.
2. Run your department's checks and `node tests/run.js` (needs `npm install` once per session). Look at screenshots after any visual change.
3. An expected value in `tests/expected.json` changes only on purpose, with a `docs/decisions.md` entry.

| Test | Checks |
|---|---|
| `route` | endless roads: made fast, continuous height, limits on corners and slopes, forks part cleanly, trouble passable, same seed = same trip |
| `ride` | bike on test ground: speed, braking, straightens up, never falls by itself, surfaces |
| `trips` | the robot plays many whole trips: never stuck, how far, how long, fuel rule, every scene choice works |
| `play` | browser: boots, title, pack, ride, stop, fork, end, continue, no console errors, draw budgets, phone screen |

## Shipping

1. Department finishes and tests. 2. `qa` reviews and writes `READY` or `NOT READY` with reasons; only qa may write `READY`.
3. The main session commits, pushes the session's branch (never `main`), republishes the play page and tells the owner in plain
words what changed and what to try. No pull request to the rally game's `main`, nothing on its GitHub Pages.

## Which department

| About | Department |
|---|---|
| The road, forks, ground, what stands where, trouble and treats on the road | `tracks` |
| How the bike rides, surfaces, the robot rider | `physics` |
| How it looks: the bike, regions, sky, weather, effects, cameras | `graphics` |
| What you hear, music | `sound` |
| Screens, HUD, touch and other controls, phone layout | `ui` |
| Trip rules, fuel, parts, people, stops, jobs, choices, saving, unlocks | `gameplay` |
| Testing, bug reports, verdict | `qa` |
| Vague, big, or "what's next?"; roadmap and decisions | `producer` |

Claude Code loads departments from the `.claude/` folder where a session starts, which is the rally game's. So the main
session runs a general-purpose agent with `a-little-further/.claude/agents/<name>.md` as its brief.
