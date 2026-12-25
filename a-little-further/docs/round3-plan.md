# Round 3: deep surfaces, living springs, a second bike, real water (started 2026-12-25)

The owner, after riding the graphics round: "It stays smooth. Improve the graphics and physics even more. Add parallax occlusion mapping to none of the
surfaces are smooth. The bike and suspension should be responding to the terrain, keep the driving arcade of course. Also, add a second bike. The one from the
uploaded images. It's a 2024 Honda crf300L but with some aftermarket parts. Scan these photos in and recreate them as assets, do the same for the Transalp
that's already in the game using the image you already have. If there's water crossings in the game add good ripple simulations and reflections."

It stays smooth on their phone. **It must stay that way**: every new effect has a cheaper form on mid, is off on low, and may be turned down by itself.

## What, and who

| What the player sees | Who | High | Mid | Low |
|---|---|---|---|---|
| **Parallax occlusion mapping** on ground, road, rock, walls, bark, roofs, planks: stones and cracks have real depth, hide each other and shade each other. No surface is smooth | graphics | 16-24 steps near, own shadows, fades out by 30 m | 6-10 steps, fades out by 14 m, first thing to be turned down | normal relief as now |
| **Real stones and clods** at the road's edge and in the ruts, so the outline is rough too | tracks | dense near the bike | fewer | few |
| The small shape of the ground (ruts, washboard), the same for eye and wheel: `src/world/relief.js` | tracks | | | |
| **Springs that live**: each wheel follows the ground, fork and swingarm move, the body floats, dives, squats and settles; landings compress; the rider soaks it up and stands on rough ground | physics (springs) | all levels the same | | |
| **CRF300L**, new, recreated from three photos; **Transalp** recreated again from its photo | physics (models) | full | full, fewer corners | light |
| Choosing the bike when you pack; a bike you can turn round and look at; saves remember it; stories say the right name | ui + gameplay | | | |
| The CRF's own single-cylinder sound | sound | | | |
| **Water that answers**: ripples that spread from wheels, feet, drops and stones, meet and bounce off the banks; reflections of bike, trees, banks and sky; a wake, wet marks when you come out | sound (water) | simulation 256, real mirror picture | simulation 128, mirror small and only for what is near | rings without simulation, sky mirror |
| More and better fords: shallows, deeper middle, stones, wet banks | tracks | | | |

## Shared contract

- **Bikes:** `src/core/bikes.js` (`BIKES`, `bikeOf(id)`). `trip.bike` and `meta.bike` hold the id; a save without one is `transalp`. The choice is made when packing and
  holds for the whole trip. Both are there from the first start: nothing to unlock.
  `new Bike({ kind })` and `bike.setKind(id)` (physics); `makeBike({ quality, kind })` and `view.setBike(id)` (models, graphics); `sound.setBike(id)` (sound).
  Every model gives its own rider places: `bike.places = { seat, grip, peg, ... }` for `makeRider`. Every find (`GEAR`) fits on both bikes.
- **Ground:** `route.height()` stays smooth. `route.relief(x, z)` (tracks) = `relief()` at that point. Physics puts each wheel on `height + relief`. Shaders use
  `RELIEF_GLSL` for the same shape. Never change one side alone.
- **Bike fields for eye, ear and camera** (physics writes): `forkF`, `forkR` as now (0 = normal height, 1 = squashed, below 0 = hanging), new `roughF`, `roughR` (m, relief under each wheel now),
  `shake` 0..1 (how rough it feels), `stand` 0..1 (how far the rider wants to stand).
  The **camera stays calm**: it follows the smooth land, never the relief. Comfy, no motion sickness.
- **Arcade stays:** springs may change grip a little and looks a lot; they never throw you off, never turn the bars, never make it bounce about. The riding rules in `CLAUDE.md` hold.
- **Water** (sound) in `water.js`, new `ripples.js`, `mirror.js`: `water.before(renderer, scene, camera, bike, dt)` is called by `view.js` once per picture before the world is drawn.
  Mirror only when water is in view and within about 60 m. It never draws ground cover, particles or itself.
- **Photos are not in this repository** (it is public): no photo, no part of a photo, no number plate from it, in code, tests, docs or commits. Plates in the game say `XL 650-V` and `CRF 300L`. The paint is
  traced and drawn in code. The photos are only in the session's upload folder.

## Budgets (all passes together)

high 320 calls / 1.5 million triangles; mid 190 / 560k; low 110 / 220k as before. The mirror picture counts. Start-up at most 12 s in the test. No shader made while riding, no hitch over 30 ms.
Drawing time on mid may grow by at most a quarter against commit a636680 (measure with `tests/cost.js --part=draw --against=<copy of that commit>`), low not at all.

## Files

| Files | Who |
|---|---|
| `materials.js textures.js simple.js light.js shadows.js post.js view.js camera.js ground.js road.js marks.js geo.js surf.js warm.js palettes.js` | graphics |
| `src/world/`, `models.js scenery.js plants.js stones.js buildings.js` | tracks |
| `src/physics/`, `ride` in `src/core/bikes.js` | physics, springs |
| `bike-model.js bike-parts.js decals.js rider-model.js`, new `bike-crf.js`, `decals-crf.js` | physics, models |
| `water.js ripples.js mirror.js effects.js sky.js weather.js`, `src/audio/` | sound |
| `src/game/`, words in `src/core/bikes.js`, `people.js places.js` and the rest of the people and stops | gameplay |
| `src/ui/ src/main.js index.html style.css` | ui |
| `tests/` | qa |
