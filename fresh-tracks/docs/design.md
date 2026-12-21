# Fresh Tracks: design

## The idea (owner, 2026-12-21)

A racing game with procedurally generated tracks. The goal is to set the best time per track and compete against
friends hotseat style. Every track is made new, and made quickly; the player decides whether it was fun to ride.
Before a track is made, the player picks a setting: winter/snow, a futuristic neon city, desert, Mars. The vehicles
are motorbikes that fit the setting (sport bikes in the city, a Dakar-style rally raid bike in the desert). Riding is
easy to pick up and play: some bikes grippy, others drift easily; not realistic. Tracks don't have to be circuits:
point to point is fine too.

## How a session goes

1. **Title** → **Who's riding?** Add up to six riders, each with a name and a colour (the colour paints their bike and
   rider suit, so everyone recognises their own ghost).
2. **Pick a setting**: Winter Peaks, Neon City, Desert Raid, Mars Base. Track: Mix (the seed picks), Circuit, or Point to
   point. Laps on a circuit: 1, 2, 3 or 5.
3. **Make my track**: a new track in under a second on a phone (the robot rider checks it with both bikes first).
4. **Preview**: a slow flyover with the route lit up; its name, code, length, corners, hairpins, jumps, height
   difference, the robot's time and the surface mix. Ride it, or New track if it doesn't look like fun.
5. **Each rider in turn**: pass the device, pick one of the two bikes of the world, countdown, ride. A ghost rides along:
   the fastest run so far this session (or the kept track's record, or the robot). Split times against it.
6. **Finish**: your time, laps, "fastest so far" / gap to the leader, the robot's time.
7. **Standings** after everyone has ridden: best time per rider. **Keep it / Bin it**, then Another round (everyone
   tries to beat their best), New track, or Menu.
8. **Kept tracks**: every kept track with its record holder, time and ghost. Ride it again any time. Codes can be shared:
   a friend types the code on their own device and gets the exact same track.

## The worlds

| World | Ground | Track character | Look | Gravity |
|---|---|---|---|---|
| Winter Peaks | packed snow, ice patches; deep snow off the road | twisty circuits, mountain passes with switchbacks and climbs | white-blue, pine forest, cabins, snowfall | 14 |
| Neon City | asphalt, wet patches; pavement off the road | city grid: long straights, square corners, a raised section | night, neon walls, towers with lit windows, billboards | 14 |
| Desert Raid | hardpack, soft sand, rock slabs; deep sand off the road | long fast stages and big flowing circuits, jumps | warm, mesas, dunes, cacti, palms, dust | 14 |
| Mars Base | regolith, basalt, fine dust; loose rock off the road | craters and rolling hills, lots of big jumps | red, domes, antennas, rockets, two moons | 6 (long floaty jumps) |

Gravity 14 m/s² (not 9.81) makes jumps snappy on Earth; Mars at 6 floats.

## The bikes

| World | Grippy | Drifty |
|---|---|---|
| Winter Peaks | **Frostbite 450**, studded ice racer: points where you aim | **Powder Hound**, ski and track snow bike: swings wide, floats on deep snow |
| Neon City | **Neon Blade R**, superbike: fastest thing in the game | **Glitch SM**, supermoto: light, twitchy, back it in |
| Desert Raid | **Sahra 450 Rally**, raid bike: planted, happy in soft sand | **Dune Viper 250**, motocross: loose, flies far |
| Mars Base | **Ares Rover**, fat-tyre rover: sticks to the dust | **Phobos Hover**, hoverbike: no wheels, slides like a puck |

All eight use one riding model (`src/physics/bike.js`) with their own numbers (`src/physics/bikes.js`). Holding the
steering on a drifty bike puts it into a long slide whose angle the gas controls; a grippy bike just turns. Both bikes
of a world are within a few percent of each other over a lap, so the choice is about feel.

## The tracks

- Made from a seed in milliseconds (`src/track/generate.js`). The same seed always gives the same track; the code
  (`SC-4K9QZ`) holds the world, the kind and the seed.
- Circuits: 0.9–1.9 km a lap. Point to point: 1.3–2.8 km. At least 5 real corners. Hairpins mostly in the snow.
- The robot rider rides every new track with both bikes before anyone sees it; tracks it can't finish cleanly are
  thrown away. Its best time is the par.
- Ratings: every Keep it / Bin it is stored with the track's numbers. The owner can copy them (Settings → Track ratings)
  and paste them in the chat; the studio uses them to tune the generator towards fun.

## Phones

Landscape. Steer pad bottom left (left half / right half), GAS and BRAKE bottom right, pause top right. Automatic gas
and tilt steering in Settings. Low graphics for older phones. The play page is a claude.ai page; tilt works only when
the game is opened as its own page.

## Not in the prototype (yet)

See `docs/roadmap.md`: online leaderboards, more bikes, track editor, music, championship mode, replays.
