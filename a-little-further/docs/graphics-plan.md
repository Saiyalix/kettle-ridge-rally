# Graphics round (started 2026-12-24)

The owner: "I want all your departments to fully focus on graphics. Think about ambient occlusion, normal mapping ... detailed shadows,
think lighting, think higher detailed models, everything of that." And: "Apply subsurface scattering, soft directional shadows.
Add volumetric particle effects like dust from behind the motorbike."
They liked how the game looked. So: **the same clear shapes and colours, now made of real material in real light.** Think of a lovingly
hand-built model landscape photographed on a sunny evening, not a photo of the real world. The bike and the road stay the easiest things to read.

## The techniques, and who makes them

| Technique | What the player sees | Who | Best | Balanced | Smoothest |
|---|---|---|---|---|---|
| Physically based materials (roughness, metal, sky reflections) | metal shines, wood does not, wet road mirrors | graphics | yes | yes | simple light |
| Normal mapping, procedural detail textures (triplanar, array) | bark, stone, gravel, planks have relief | graphics | yes | yes | colour variation only |
| Baked ambient occlusion per vertex (automatic in `make()`) | soft dark under eaves, in tree crowns, between stones | graphics | yes | yes | yes |
| Screen-space ambient occlusion (GTAO, half size, blurred) | things sit on the ground, corners get depth | graphics | yes | no | no |
| Soft directional shadows: 2-3 cascades, soft by distance (PCSS) | crisp by the wheel, soft from a tree top, shadows far away too | graphics | 2-3 | 1, soft | blob + bike only if affordable |
| Subsurface scattering | leaves, grass, snow, wool and ears glow with the sun behind them | graphics (shader), all (`soft` surfaces) | yes | yes | cheap version |
| HDR, filmic tone mapping, colour grading per region and hour, bloom | sun and lamps glow, richer evenings, no washed-out white | graphics | yes | no bloom, graded in the material | graded in the material |
| Sun shafts, height fog | light through trees, mist in valleys | graphics + sky (sound) | yes | height fog | height fog |
| Volumetric dust, spray, snow: lit, shadowed, soft where it meets the ground, drifts with the wind | a real cloud behind the bike | effects (sound) | yes | fewer, still lit | few, lit per particle |
| Clouds, water with depth, foam and reflections, rain on the ground | | sky/water (sound) | yes | lighter | simple |
| Higher detailed bike and rider | spokes, brake discs, chain, cables, fork boots, tyre blocks, seams, folds, a visor that reflects | bike (physics) | full | full | lighter version |
| Higher detailed trees, rocks, plants, houses; more ground cover | | scenery (tracks) | full | middle | far models sooner |
| Higher detailed people, animals, stops, vehicles, signs | | people/places (gameplay) | full | middle | lighter |
| Graphics menu with three steps, automatic step-down, resolution that adapts, screens that fit the new look | | ui | | | |
| Before/after pictures, frame time, budgets | | qa | | | |

## Shared contract (don't change quietly)

- **Three levels:** `view.quality` = `'high' | 'mid' | 'low'` ("Best looking", "Balanced", "Smoothest"). Computers start on high, phones on mid; both step
  down by themselves when it stutters. Everybody makes their part work on all three. `low` must also look clearly better than before this round.
- **Surfaces:** `src/render/surf.js` lists what things are made of. In model code: `g.surf('bark').col('#6b4b34')...`. It writes the vertex attribute
  `aSurf` = (layer, baked shade). Anything drawn with a `lit()` material that lacks `aSurf` counts as `plain`. Need another kind? Ask graphics.
- **Shapes** (`geo.js`): new `rbox` (bevelled box, 44 tris), `lathe` (turned shape), `tube` (hose), `triN` (own normal per corner), next to
  `box cyl bar blob roof gable`. Bevels matter: an edge that catches light says "made of something". Use `box` for what is small or far.
- **Baked shade** is computed by `make()` for every model; model makers do nothing for it except build with real gaps and overhangs, and remove
  old `shade()` calls that now double it.
- **Light data for shaders** in `U` (`materials.js`): what exists, plus `uSunCol` (sun or moon, linear), `uSkyCol`, `uGroundCol` (sky light from above
  and bounce from below), `uDepth` (depth of the solid world, only on high), `uRes` (pixels), `uNearFar`. GLSL chunk `SUNLIGHT` exports
  `float sunShadow(vec3 world)` for anyone's own shader (particles, water, birds).
- **Soft things** (dust, smoke, spray, sun shafts, water) go on layer `SOFT` (= 1, exported by `materials.js`): drawn after the solid world and after
  ambient occlusion, into the HDR picture, before bloom. There they may read `uDepth`. On mid and low they are drawn in the normal picture.
- **All colours in shaders are linear and before tone mapping.** Only the last step (high: the final pass, mid/low: the end of each material) turns them into screen colours.
- **Everything is made in code.** No image or model files from the internet, no new libraries (small shader ideas written by ourselves are fine). three.js examples are not in `lib/`.
- Textures are made at start: at most 0.6 s on a computer and 1.5 s on a phone-like machine, spread out so the title screen shows first.

## Budgets for this round (`tests/expected.json` → `play.budget`)

| | draw calls | triangles (all passes together) | frame on a mid-range device |
|---|---|---|---|
| high | 260 | 1.2 million | 60 per second on a normal laptop |
| mid | 170 | 500 thousand | 60 per second on a recent phone, resolution may drop to 75% |
| low | 110 | 220 thousand | as before |

Triangles per model (near / far), about: tree 900 / 90, bush 250 / 40, rock 200 / 30, boulder 500 / 60, house 2500 / 200, person 1800, animal 1000, tractor or van 2500,
stop (whole place) 14 thousand, rider 7 thousand, bike 45 thousand (low: 12 thousand). No hitch over 30 ms while riding, as before.

## Files in this round

| Files | Who |
|---|---|
| `materials.js textures.js(new) post.js(new) shadows.js(new) view.js camera.js palettes.js ground.js road.js marks.js geo.js surf.js` | graphics |
| `models.js scenery.js`, `src/world/` | tracks |
| `bike-model.js bike-parts.js rider-model.js decals.js` | physics |
| `actors.js actor-models.js places.js sign.js` | gameplay |
| `effects.js sky.js weather.js life.js speed.js water.js(new, the two water materials move here)` | sound |
| `src/ui/ src/main.js style.css index.html` | ui |
| `tests/` | qa |
| `warm.js` | graphics |

Need something in another department's file? Ask that department (or the main session), don't edit it.
