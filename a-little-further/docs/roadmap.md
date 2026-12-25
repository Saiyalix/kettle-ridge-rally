# Roadmap

## Done
- First playable version: endless forking road, six regions, day and night, weather, six kinds of stop, about 60 people and events, 30 parts,
  16 delivery jobs, 69 postcards, jackets, detours off the road, save and continue, phone and computer controls, engine, nature and music.

- Second version (2026-12-24, qa: READY), after the owner's first ride: camera behind the rider that leans into bends, arcade riding with slides,
  a trip that starts slow and gets faster, bends and warning signs made for the speed of the road, speed dial, livelier rider, dust and tyre
  marks, slide sounds, quicker thumb steering, no more stutter at stops and lakes, parcels no longer lost when the page closes.

- Graphics round (2026-12-25, qa: READY): surfaces with relief, soft shadows, shade in corners, light through leaves, grass and snow, real clouds,
  water, dust that hangs behind the bike, far more detailed bike, rider, people, animals, trees, buildings and stops, signs that shine back at
  night. Three levels (Best looking, Balanced, Smoothest); the game steps down by itself on a slow device.

## Next
- **The owner's phone:** does "Balanced" run smoothly, or step down in time? Nothing here has a graphics chip, so only that ride can tell.
- Start-up is slower than before the graphics round, most on a slow processor (about 8 to 13 s with the processor slowed 4 times).
- The stop button test holds the world still during the tap: check on a real phone that it is easy to hit while riding past.
- Low: the lettering of the bike could be half the size (28 MB); parked bikes have a blue shine on their dark metal.
- Hear from the owner: does the camera feel calm, are slides fun, is 75 km/h at the start right, how does their phone do, how does it sound.
- Slow phones: short stutters in the first second and when a new road is made (`moreLeg`, `placeDetour`, `landUnder` in the same frame).
- Mid is closest to its limits (152 of 170 calls, 463k of 500k triangles), low as well (198k of 220k): take something out before adding anything.

## Ideas
- A second first-hour surprise per region. More people who come back later. Seasons. Photo mode with a free camera.
