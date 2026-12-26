# Decisions

## 2026-12-23: a new game
- The bike-racing prototype "Fresh Tracks" was cancelled by the owner; its departments were kept and re-briefed for this game.
  The old game is in git history at `8cdbdb6`.
- Owner's idea: cosy motorbike adventure with roguelike elements; get as far as possible. See `docs/design.md`.
- The bike is the owner's own 2006 Transalp in its sand and green paint, luggage off. The game is not for sale.
- three.js is shipped in `lib/` instead of loaded from a CDN, so the game starts even where the CDN is blocked.
- Forks are real forks in the road, not a menu: you choose by riding. It keeps the player on the bike.

## 2026-12-23: first playable version
- **Trips:** a newcomer gets about 16 km in 20 minutes, a normal rider about 21 km in 25, a careful one about 33 km in 43 (simulated riders).
  Petrol and repairs get dearer further from home; that is what ends long trips, not a hidden rule. The test robot rides about 31 km in 34 minutes;
  `medianKm` 18-45 and `minutes` 20-50 in `tests/expected.json` are set around that and catch accidental changes.
- **Last words count as riding.** The goodbye card appears while you already ride, so the "four fifths riding" test counts it as riding (80% measured).
- **You may ride anywhere.** No teleport near the road any more: an arrow points home, and only beyond 600 m you are brought back.
- **A trip is saved all the time** (pause, title, page closed, every road, every choice) and continues on the same spot.
- **Fences break, hedges slow you, walls scrape.** There are gaps every 30-50 m so exploring stays easy.
- **HONDA on the jacket** was added by us, not asked for by the owner. Easy to take off.

## 2026-12-24: the owner's first ride: camera, arcade riding, a trip that starts slow
- Owner: liked the look; "the camera angle behind the driver is weird", "it drives very stiff ... you just slip out of it", "make driving super
  arcadey", "start off slow ... as the run progresses, the bike gets faster". Riding rules in `CLAUDE.md` rewritten to match.
- **Why it ran wide:** past the grip limit the old bike simply turned less. A rider holding the gas was off the road 47% of the time at 135 km/h.
  Now the tyres hold about twice as much, and past that the bike slides, turns up to 40% tighter still and loses speed.
- **Speed grows with forks:** 75 km/h at the start, 111 after 5, 127 after 8, 147 after 14 (`paceAt`). Parts come on top. Later roads are up to
  1 km longer and a tank lasts 7.8 km instead of 6, so stops do not take over (81% riding).
- **Bends are made for the speed of their road** (`src/world/bends.js`): none need care on the first two roads, a few ask you to shut the gas from fork 3,
  some need brakes from fork 5-6. Every bend you can't take flat out has yellow arrow boards and a warning sign before it.
- **Camera:** it used to stand beside the bike to show the fairing. Now it is straight behind and swings to the outside of a bend. The lettering
  shows on the jacket, the number plate, in bends, at stops and in photos.
- **Expected values changed** in `tests/expected.json`: 0-80, braking, loose-ground speed and slides fit the new riding; new checks play a slow-thumbed
  key rider at the first road's speed (must stay on) and at 150 km/h (must get into trouble without braking, and be fine with it).

## 2026-12-24: graphics round
- Owner: "I want all your departments to fully focus on graphics ... ambient occlusion, normal mapping ... detailed shadows, lighting, higher detailed
  models", then "apply subsurface scattering, soft directional shadows ... volumetric particle effects like dust from behind the motorbike".
  This replaces "keep it like not overly detailed" from 2026-12-23, but not "simple colors": shapes and colours stay clear, material and light get rich.
- **Three graphics levels instead of two** (high, mid, low), because rich light costs too much for a phone. Phones start on mid.
- **Budgets raised:** high from 160 calls / 450k triangles to 260 / 1.2 million; mid is new at 170 / 500k; low stays 110 / 220k.
- **Everything made in code**, no downloaded textures or models: the play page may not load files from elsewhere, and it keeps one style.
- **2026-12-25, light and contrast are tested** (`play.light` in `tests/expected.json`, set by qa): 13 places per level are compared with the pictures
  of the old game, so bike, signs and trouble stay readable in the richer look. Contrast may drop to 85% of the old game, or lower if it is still above 35.
- **2026-12-25, low is a safety net and must stay light:** its own simple shaders (`simple.js`), about 1.6 times the old game's drawing time here. It was
  4 times before, and a phone that can't keep up would have had nowhere to go.
- **2026-12-25, rides in the tests are timed in game seconds**, not on the clock, because this machine draws without a graphics chip. The speeds and
  distances asked for are the same. The stop button is tapped with the world standing still, so that test no longer proves it is easy to hit at speed.
- The green of HONDA is a little deeper than the paint in the owner's photo, with a thin light edge, so it stays "really clearly visible".

## 2026-12-25: round 3: deep surfaces, living springs, a second bike, real water
- Owner, after riding: "It stays smooth. Improve the graphics and physics even more", with parallax occlusion mapping, bike and suspension answering the terrain
  (driving stays arcade), a second bike (their 2024 Honda CRF300L, three photos), the Transalp recreated again from its photo, ripples and reflections in fords.
- **Two bikes, chosen when packing, both free from the start**, because the owner asked for the bike, not for something to earn. Different, not better.
- **No photo or number plate in the repository**, because it is public. The game's plates say XL 650-V and CRF 300L.
- **What you see is what the wheels feel:** ruts and washboard are one function (`src/world/relief.js`) used by springs and shaders. The camera ignores it, for comfort.
- **Budgets raised** (high 320 / 1.5 million, mid 190 / 560k; low unchanged) for real depth, a second look at the world in the water, and stones; mid may take at most a
  quarter more drawing time, because the owner's phone runs smoothly now and must keep doing so.
- **The CRF's tank is 92% of the Transalp's and it uses 4% less petrol**, so both reach every petrol station and end up equally far (robot, same 16 roads: 35.0 and 35.6 km).
  Tested: `trips.bikesApart` 0.2, the two may differ by at most a fifth.
- **Fords on about a quarter of the roads** in the four regions with streams (was 1 in 8), so most trips ride one early. They have their own random numbers: old saves keep their roads.
- **Springs:** wheels follow the small shape of the ground; the camera follows the land without it (`chatter`, `nod`). A physics step costs about 2.8 microseconds instead of 1.5: nothing
  next to drawing a picture.
- **Dips, rollers and banked bends in the road itself** (`src/world/dips.js`): 2 to 3 per km, soft, never a take-off at the road's own speed, clear of trouble, ramps, fords and coins, so the
  springs have something to do. Bends lean in up to 4.5% on tarmac and 3.5% on gravel and dirt. New expected values: `route.relief`, `route.strays`.
- **Limits for speed against the version before round 3** (`play.time`, measured by `tests/cost.js`): Balanced at most 1.25 times as long per picture, Smoothest 1.03 (that is: not slower; 3% is
  how much two measurements differ). Fords count separately. Also new: `play.water` (what the mirror and waves may cost) and `play.springs` (fork and shock visibly move, the camera hardly does).
