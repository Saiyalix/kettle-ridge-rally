# How the code fits together (the contract)

Plain ES modules, no build step. `index.html` loads `src/main.js`. three.js 0.186.1 is in `lib/` (import map: `three`).
Only `src/render/` may import three; everything in `core`, `world`, `physics`, `game` is pure logic that Node can run.
**If you need the contract to change, say so in your report; don't quietly change it.** You may add fields and helpers.

## Conventions

- Metres, seconds, radians. `y` is up. Heading `h`: forward = `(sin h, cos h)` in `(x, z)`; right = `(-cos h, sin h)`.
  **Turning right makes the heading smaller.** Everything with a side is **+ = right**: `steer`, `lean`, `d`, curvature `k`.
- Physics at a fixed 120 Hz. Drawing interpolates. No `Math.random()` in `world/` or in anything that decides a trip: use `Rng`.
- No allocation in per-step code where it can be avoided (pass an `out` object).
- Meshes are built in local coordinates near their own origin (the trip can be 50 km long; world-space vertices jitter).

## Files and owners

| Files | Owner | What |
|---|---|---|
| `main.js`, `game/` | gameplay | the loop, trip rules, director, parts, encounters, stops, saving |
| `world/` | tracks | endless road, forks, ground, scenery placement, things on the road |
| `physics/` | physics | the bike's riding, surfaces, the robot rider |
| `render/` | graphics | everything drawn (`bike-model.js`, `decals.js`, `rider-model.js` = the Transalp and its rider) |
| `audio/` | sound | engine, tyres, nature, cues, music |
| `ui/`, `index.html`, `style.css` | ui | screens, HUD, touch, keyboard, gamepad |
| `render/` helpers since the graphics round | graphics | `materials.js` (all surfaces), `simple.js` (the light version for "low"), `surf.js` (what things are made of), `textures.js` (relief made in code), `light.js`, `shadows.js`, `post.js` (last pass on high) |
| | tracks | `models.js plants.js stones.js buildings.js scenery.js` |
| | gameplay | `actors.js actor-models.js craft.js` (shapes, detail levels) `people.js figure.js animals.js vehicles.js props.js furniture.js places.js sign.js` |
| | sound | `effects.js soft.js` (dust), `sky.js clouds.js weather.js life.js water.js` |
| | sound | round 3: `ripples.js` (waves), `mirror.js` + `reflect.js` (reflections), `curtain.js` (splashes), `audio/springs.js` |
| | physics | round 3: `bike-transalp.js bike-crf.js decals-crf.js` (the two bikes; how a kind plugs in: top of `bike-model.js`) |
| `core/math.js` | shared | clamp, lerp, damp, Rng, noise |
| `core/bikes.js` | shared | the two bikes: name, plate, voice and `ride` numbers |
| `world/relief.js dips.js fords.js` | tracks | small bumps (same formula in the shaders), dips and banked bends, stream crossings |
| `tests/` | qa | the test kit |

Each department keeps its own table keyed by region id (`world/regions.js`: name, relief, roads, scenery mix;
`render/palettes.js`: colours; `audio/`: ambience), so nobody edits another's file.

## Ids used everywhere

- Regions: `meadow pines coast autumn canyon snow`
- Road surfaces: `tarmac gravel dirt sand snow`. Patches: `mud puddle ice ford`. Off the road: `grass scree sand snow`.
- Weather: `clear cloudy rain fog snow wind`
- Trouble tags: `rocks branches potholes mud puddles ice sheep cows works ford tractor`
- Thing kinds. trouble: `rock branch log pothole mud puddle ice ford sheep cow cone barrier tractor camper`;
  treats: `coin can tools parcel photo`; people: `meet`; fun: `ramp`
- Stops: `fuel garage cafe market camp view`
- Scatter (scenery) kinds: `oak birch pine pineSnow maple bush hedge fern flower fireweed grass rock boulder mesa cactus deadtree
  pole fence wall hay house barn hut lighthouse` (tracks may add; tell graphics)

## RoadSpec: what a stretch of road will be (made by `game/director.js`)

```js
{ region:'pines', road:'gravel', length:1800, twist:0..1, hills:0..1, weather:'clear',
  trouble:['rocks','sheep'], amount:0..1,            // which trouble, how much
  treats:{ coin:12, can:1, tools:0, parcel:0, photo:0, ramp:1 },
  meets:['dog'],                                     // encounter ids, 0..2
  stop:'cafe', stopName:'Café Halfway', depth:3 }    // depth = number of forks taken
```

## Route (`world/route.js`)

```js
const route = new Route({ seed, firstSpec, makeFork: leg => [specLeft, specRight] })
route.start                          // {x, z, heading}
route.legs / route.current           // live legs / the one the bike is on
route.update(x, z) -> events         // {type:'legAdded'|'legRemoved', leg} and {type:'legEntered', leg, side:'left'|'right'|null}
route.locate(x, z, out) -> { leg, s, d, dist, halfWidth, onRoad, heading, k, surface }   // nearest live road
route.height(x, z)                   // ride height, road or ground. Continuous. Same as what is drawn.
route.normal(x, z, out)
route.surface(x, z)                  // surface id under this point, patches included
route.regionMix(x, z, out) -> { a:'meadow', b:'pines', t:0..1 }       // for colours; smooth across borders and forks
route.water(x, z) -> height|null     // sea or lake level here, if any
route.scatter(cx, cz) -> [{ kind, x, y, z, rot, scale, r, tint }]     // scenery of the 64 m chunk (cx, cz); r > 0 = solid
route.solidsNear(x, z, out[]) -> out // solid circles near a point: { x, z, r, kind, ref }  scenery and solid things
route.groundReady(cx, cz)            // chunk helpers graphics needs are listed in terrain.js
route.updateThings(dt, bike) -> events  // moves sheep, tractors; { type:'take', thing } when the bike collects a treat
Leg: { id, spec, depth, startDist, length, n, step, x[], y[], z[], h[], w[], k[], things[], stop, sign, next:[L,R]|null, prev,
       at(s, d, out) -> {x, y, z, heading} }
leg.stop: { s, x, y, z, heading, side:-1|1, kind, name, park:{x, z, heading}, visited }
leg.sign: { x, y, z, heading, left:spec, right:spec }     // set when next exists; the fork itself is at s = length
Thing: { id, kind, group:'trouble'|'treat'|'meet'|'mover'|'fun', leg, s, d, x, y, z, heading, r, scale, solid, gone, v, data }
```
Both roads of a fork exist and can be seen before the choice; the one not taken disappears once it is out of sight.
A `meet` thing has `data.id` (encounter id) and stands on a small lay-by.

## Bike (`physics/bike.js`)

```js
const bike = new Bike({ kind:'transalp'|'crf' }); bike.setKind(id); bike.reset({x, z, heading}, route)
bike.step(dt, input, route, mods)    // input {steer -1..1, gas 0..1, brake 0..1, jump?}
fields: x y z heading speed vx vy vz slide steer lean pitch grounded airTime wheelF wheelR forkF forkR surface rpm gear gas brake
        roughF roughR (m, small bump under each wheel) shake stand (0..1) chatter nod (m, rad: the quick part of y and pitch; camera and lamp leave it out)
        down (0 = riding, else seconds until back up) events[]
events: {type:'land', v} {type:'bump', v} {type:'knock', v, solid} {type:'crash', v, solid} {type:'splash', v} {type:'up'}
mods: { top, accel, brake, grip:{tarmac:1.1,...}, bump, limp, noFuel, wind }     // 1 = normal; missing = 1
new Robot().read(bike, route, dt) -> input   // rides sensibly; tests and the title screen use it
```

## Trip (`game/trip.js`)

```js
const trip = new Trip({ seed, pack, meta, bike })   // bike = id from core/bikes.js; missing = the one you rode last
// texts may use {bike} or {words for the Transalp|words for the CRF}
Trip.load(json) ; trip.save() -> json
trip.fuel trip.tank trip.health trip.coins trip.friends trip.parts[] trip.jobs[] trip.time (hour 0..24) trip.day trip.dist
trip.weather trip.stats trip.photos[] trip.over (null | 'fuel' | 'bike' | 'home')
trip.firstSpec() ; trip.makeFork(leg) -> [spec, spec] ; trip.mods -> for the bike ; trip.gear -> ids of parts seen on the bike
trip.tick(dt, bike, route) -> events ; trip.take(thing) -> toast ; trip.hit(bikeEvent) -> toast|null
trip.stopScene(leg) -> Scene ; trip.meetScene(thing) -> Scene ; trip.troubleScene() -> Scene|null   // out of fuel / worn out
trip.summary() -> for the end screen
Scene: { kind:'stop'|'meet'|'parts'|'shop'|'trouble', id, title, sub, art, text, speaker,
         options:[{ id, label, note, icon, cost, disabled, part }], choose(id) -> Scene | null /* ride on */, toasts:[] }
toast: { icon, text, tone:'good'|'bad'|'info' }
```

## View (`render/view.js`)

```js
const view = new View(canvas, { quality:'high'|'mid'|'low' }) ; view.resize() ; view.setQuality(q) ; view.setScale(k)   // k = resolution, 1 = full
view.setBike(id) ; view.setDepth(k) ; view.setWater(k)   // 0..1: how deep surfaces are worked out (first thing turned down); mirror and waves
// while starting: view.loading, view.info().progress (0..1). camera 'pack' = the standing bike on the packing screen. Graphics contract: docs/graphics-plan.md
view.setRoute(route) ; view.addLeg(leg) ; view.removeLeg(leg)       // from route events
view.setGear(ids) ; view.setRider({ jacket })
view.render({ bike:pose, route, time, weather, camera:{ mode:'ride'|'title'|'stop'|'meet'|'photo'|'crash', focus, near }, dt })
view.snapshot(w, h) -> dataURL (jpeg)   view.info() -> { calls, triangles }   view.effect(name, data)
```
`bike-model.js`: `makeBike() -> { group, update(pose, dt), setGear(ids), setLights({head, brake}) }`. Origin on the ground midway
between the wheels, +z forward. `rider-model.js`: `makeRider({jacket}) -> { group, update(pose, dt), setLook }`, sits on that bike.

## Sound (`audio/audio.js`)

```js
const sound = new Sound() ; sound.unlock()  /* from a tap */ ; sound.setVolumes({ sound:0..1, music:0..1 })
sound.update({ mode, speed, rpm, gas, surface, slide, grounded, region, weather, time, down }, dt) ; sound.cue(name, data)
cues: coin can tools parcel photo land bump knock crash splash horn stop choose back buy part postcard lowfuel dog sheep cow van go
```

## UI (`ui/`)

```js
const input = new Input(settings) ; input.bindTouch(root) ; input.read() -> { steer, gas, brake, use, horn, photo, camera, rescue, pause }
const hud = new Hud(root) ; hud.show(on) ; hud.update({ fuel, tank, health, coins, dist, best, speed, time, day, friends, jobs, weather, toStop, stopKind, limp })
hud.toast(toast) ; hud.prompt(label|null) ; hud.banner(title, sub) ; hud.fork({left:spec, right:spec, dist}|null)
const screens = new Screens(root, app) ; screens.show(name, data) ; screens.hide() ; screens.name
names: title, pack, scene (a Scene), pause, settings, scrapbook, end
app calls the screens make: app.newTrip() app.startTrip(packId) app.continueTrip() app.choose(optionId) app.pause() app.resume()
  app.goHome() app.setSetting(k, v) app.toTitle() ; app.meta, app.settings, app.trip, app.canContinue are readable
```
