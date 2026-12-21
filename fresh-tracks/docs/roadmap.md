# Fresh Tracks roadmap

Owner: producer. "Next" is in order; the owner can reorder it any time.

## Done

- **2026-12-21 · First prototype.** Four worlds (Winter Peaks, Neon City, Desert Raid, Mars Base), eight bikes (one
  grippy, one drifty per world), circuits and point-to-point tracks made from a seed in milliseconds and checked by a
  robot rider, track codes, hotseat for up to six riders, ghosts, split times, standings, Keep it / Bin it, kept tracks
  with records, settings, keyboard / gamepad / touch controls, phone layout, synthesized sound. Studio set up: eight
  departments, rulebook, test kit (tracks, ride, bots, load, flow, mobile).

## Next

1. **Owner plays the prototype** and says what feels off (riding, tracks, looks, sound, phone). Everything below may
   move after that.
2. **Own repository** for Fresh Tracks (if the owner wants it): its own live link, its departments load by themselves.
3. **Track code version** (tracks + gameplay): put a generator version in the code, so a change to the generator never
   silently changes a kept track; old codes keep working or say plainly that the track changed.
4. **Tune tracks from ratings** (tracks): once the owner has kept and binned 20 or so tracks, look at what the kept ones
   share and steer the generator towards it.
5. **Phone check on a real device** (ui): frame rate on a mid-range Android phone, Low graphics by default if it's slow.
6. **Sound pass** (sound): listen on a phone; engines per bike, surfaces, landings.

## Ideas

- Championship: three or five fresh tracks in a row, points per finish, one winner.
- Daily track: one code per day, the same for everyone.
- Share a result: a short text with the code and your time, to paste in a chat.
- Replay of the winning run from the standings (the ghost is already recorded).
- Online leaderboards per code (needs a server; not in the browser-only setup).
- More bikes per world, unlocked by beating the robot.
- Weather and time of day per track (sunset desert, blizzard snow, rain in the city).
- Track editor: nudge corners, then save the code.
- Music per world.
