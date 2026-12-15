'use strict';
/* =====================================================================
   CONFIG: every tunable value lives here. Units are SI (kg, m, s, N, Nm).
   ===================================================================== */
const CONFIG = {
  model: 'arcade',                // 'arcade' (Sega Rally style) or 'sim' (tyre simulation used before)
  physicsHz: 120,                 // fixed physics step rate
  gravity: 9.81,

  car: {
    mass: 1230,                   // kg, R5-class rally car with crew
    inertia: { pitch: 1650, yaw: 2200, roll: 480 }, // kg·m² around local x, y, z. Lower yaw = quicker rotation
    stability: 0.6,               // spin protection (like art of rally's stability slider): past stabilityAngle, resists the slide growing. 0 = off
    stabilityAngle: 38,           // degrees of slide before it starts helping
  },

  wheels: {
    radius: 0.32,                 // m
    inertia: 1.1,                 // kg·m², wheel + brake disc + half shaft
    trackHalf: 0.79,              // m, half the distance between left and right wheels
    frontZ: 1.24,                 // m, front axle ahead of centre of mass
    rearZ: -1.33,                 // m, rear axle behind centre of mass (slightly nose-heavy, like a real R5)
    mountY: 0.04,                 // m, suspension top relative to centre of mass (centre of mass ends up ~0.5 m above the road)
  },

  suspension: {
    restLength: 0.32,             // m, spring length with no load
    travel: 0.24,                 // m, compression before the bump stop
    springFront: 36000,           // N/m
    springRear: 33000,            // N/m
    damperBump: 3400,             // N·s/m while compressing (higher = weight shifts arrive faster)
    damperRebound: 4700,          // N·s/m while extending
    antiRollFront: 5000,          // N/m, resists left/right compression difference
    antiRollRear: 12500,          // stiffer than the front: neutral balance that rotates on lift-off
    bumpStop: 180000,             // N/m past full travel
  },

  tyre: {
    baseGrip: 1.0,                // global grip multiplier on top of each surface's grip
    loadSensitivity: 0.08,        // heavily loaded tyres lose some grip per newton (why weight transfer matters)
    frontFalloff: 0.55,           // × surface falloff for the fronts: they hold on past their limit, so the car doesn't plough
    rearFalloff: 1.2,             // × surface falloff for the rears: they let go progressively, so slides start easily and glide
    minSpeedLong: 3.0,            // m/s, keeps slip maths stable near standstill
    minSpeedLat: 2.5,
    rollingResistance: 0.014,
  },

  engine: {
    idleRpm: 1000,
    redlineRpm: 7400,
    torqueCurve: [[1000, 240], [2500, 385], [4000, 480], [5500, 500], [6500, 465], [7400, 395]], // [rpm, Nm], ~390 hp: enough to break the rear loose
    engineBrakeTorque: 80,        // Nm at the redline with throttle closed
    inertia: 0.09,                // kg·m², flywheel + crank. Felt through the wheels in low gears
    gears: [3.10, 2.20, 1.68, 1.33, 1.08],
    reverseRatio: 4.4,
    finalDrive: 4.9,              // short stage gearing
    efficiency: 0.88,
    shiftUpRpm: 7000,
    shiftDownRpm: 3600,
    shiftTime: 0.09,              // s without drive while changing gear (sequential box)
  },

  // All-wheel drive with three differentials. A diff "lock" moves torque from the faster wheel to the
  // slower one, up to preload + lock × input torque. More lock = more traction and stability, less rotation.
  drivetrain: {
    rearTorqueBias: 0.70,         // centre split, share to the rear axle. Rear-biased so throttle swings the tail out
    centre: { preload: 30,  lock: 0.08 },   // loose, so the rear can spin up while the fronts keep biting
    front:  { preload: 25,  powerLock: 0.12, coastLock: 0.06 },
    rear:   { preload: 60,  powerLock: 0.50, coastLock: 0.30 },   // both rear wheels spin together in a power slide
  },

  brakes: {
    frontTorque: 2000,            // Nm per wheel at full pedal (70% front bias)
    rearTorque: 850,
    handbrakeTorque: 3000,        // Nm per rear wheel; also opens the centre diff like a hydraulic handbrake
    pedalRampTime: 0.10,          // s to reach full pressure with a keyboard key
    lockUpLimit: true,            // keyboard threshold braking: pressure backs off as a wheel starts to lock, so you can
                                  // brake and steer together. false = raw pedal, wheels lock and the car slides straight on
  },

  steering: {
    maxLockDeg: 35,               // most the front wheels can turn (hairpins, catching big slides)
    slipSteer: 1.0,               // at speed, a held key aims the front tyres at this × their peak-grip slip angle,
                                  // measured from where the car is travelling: maximum bite, no scrubbing
    slipSteerFrom: 4,             // m/s: below this speed the key gives plain wheel angle (full lock for hairpins)
    slipSteerFull: 12,            // m/s: above this speed it is fully grip-based
    steerSpeed: 4.0,              // rad/s turning in
    returnSpeed: 5.0,             // rad/s back to centre
    countersteerAim: 0.45,        // when steering against a slide, aim at this fraction of the grip angle (gentler catch)
    selfAlign: 0.85,              // caster effect: with no input the wheels follow the slide this much, so throttle holds the drift angle
  },

  // Arcade driving model (see Car.arcadeForces). Live mode since the Drive Cup (Team Weight): weight.attitude = true, where
  //  - the LINE comes from the steering: a held key asks the whole car's side grip (front + rear) for the corner, like a gripping car;
  //  - the DRIFT ANGLE comes from the weight: the sideways lean (built a moment late on soft springs) plus a share of the held key,
  //    × surface `slide` × car `drift`, wider on the gas, wider for a moment on a lift / brake tap, thrown to hbAngle by the handbrake;
  //  - the nose swings to that angle like a heavy car (weight.settle / yawLag / yawMax), letting go fades it out: the car straightens.
  // The notes below describe the older two-axle hold-angle model, still used when weight.attitude = false:
  // Two axles, each with its own grip:
  //  1. A held key asks the FRONT tyres for grip towards that side, measured from where the front axle is going.
  //     With no key the front wheels follow the slide (automatic countersteer), so letting go straightens the car.
  //  2. The REAR tyres can run out of grip before the fronts: then the tail swings out by itself and the car
  //     rotates into a slide. How easily depends on the surface (rear grip, peak), the car, speed, throttle,
  //     braking and weight transfer. The slide settles where front and rear balance, never in a spin.
  //  3. The handbrake takes most of the rear grip away (tight turns, hairpins).
  //  The tyres decide where the car goes: in a slide the lost rear grip still bends the path towards the nose (slideCarry,
  //  powerCarry), and a slide costs a little speed (slideKeep), so drifting is never faster than gripping.
  //  4. Spin guard: past guard.from degrees the car resists the slide growing, hard.
  // Weight (body roll, dive, squat, bounce) is drawn from the real accelerations: see `body` below.
  arcade: {
    accel: 9.5,                   // m/s² from a standstill
    topSpeed: 54,                 // m/s (≈195 km/h) on tarmac
    reverseTop: 11,
    brakeDecel: 15,               // m/s²
    // Keyboard steering curve: how fast the virtual steering wheel turns (full lock per second).
    // Quick at low speed for hairpins, calmer at high speed so a held key doesn't twitch the car.
    steerAttackSlow: 14,          // turning in, at walking pace
    steerAttackFast: 8.5,         // turning in, at steerFastSpeed and above
    steerFastSpeed: 38,           // m/s
    steerReturn: 16,              // letting go: back to centre
    steerReverse: 22,             // switching from left to right
    minRadius: 5.5,               // m: tightest turn at walking pace (wheel lock). Lower = tighter hairpins
    radiusGrow: 0.06,             // the lock limit eases a little with speed (m of radius per m/s)
    steerFrom: 4,                 // m/s: below this a key is plain wheel angle (full lock for hairpins)...
    steerFull: 12,                // m/s: ...above this a key asks the front tyres for grip (blend in between)
    frontAim: 1.0,                // held key = front tyres at this × their peak slip angle. Higher = sharper turn-in, more rotation
    slideHold: 1.4,               // × the surface's `slide` angle where a held key stops adding rotation (the slide settles there).
                                  // Higher = bigger, longer slides from steering alone
    holdGain: 1.0,                // how firmly a held key keeps the slide near that angle: 1 = it settles at about 0.6× it, 2.5 = about 0.85×.
                                  // Higher = deeper, steadier drifts that need less from the rear; lower = the rear's grip decides more
    partHold: 1.0,                // part steering (phone tilt): a held part key settles the slide at (share ^ partHold) × the full
                                  // key's hold angle. 1 = in proportion; higher = small tilts slide even less. Keys are always full
    // The gas steers a held slide (owner 2026-11-12: "control the drift based on how much gas I give"). It moves the angle where a held
    // key stops adding rotation, × the car's gasDrift (CONFIG.cars), fading in with speed like the rear's looseness; not on grass.
    gasWide: 0.2,                 // full gas: that angle × (1 + gasWide), never past guard.from − 6. Higher = full gas swings the tail out further
    gasTuck: 0.25,                // gas off: that angle × (1 − gasTuck), so the nose tucks in. Higher = lifting tucks in more; 0 = lifting does nothing
    gasLow: 0.3,                  // share of gas below which lifting starts to tuck in (fully at no gas)...
    gasHigh: 0.7,                 // ...and above which the slide starts to widen (fully at full gas). In between the angle stays as it is
    gasLag: 0.25,                 // s: how smoothly a gas change reaches the drift. Higher = calmer but slower to answer the pedal
    gasKick: 0.4,                 // s after a handbrake pull or brake tap before lifting tucks in and overHold works (they would fight the swing)
    overHold: 0.3,                // past the hold angle the front tyres stop pulling the nose further in (fully once the key asks for this much
                                  // countersteer, × the grip angle). Lower = big slides and lifts in a big slide stop growing sooner
    slideCatch: 0.18,             // s: a held key also eases off by how fast the slide is growing (looks this far ahead).
                                  // Higher = the first swing-out is smaller and calmer; 0 = big pendulum swings
    slideFrom: 7,                 // m/s (25 km/h): below this the rear grips like the front (no slides at a crawl)...
    slideFull: 16,                // m/s (68 km/h): ...above this the surface's full rear looseness applies
    slideCarry: 1.0,              // share of the rear grip lost to a loose surface that still bends your path towards the nose (at the
                                  // centre, so the tail still swings out). Higher = slides corner as hard as gripping
    slideKeep: 0.75,              // share of the speed a slide scrubs (tyres and carried grip) that you keep. Higher = a held slide loses
                                  // less speed (1 = none, sliding gets faster than gripping); lower = drifting costs more speed
    powerCarry: 0.9,              // share of the rear side grip that throttle takes (power slide) which still pulls the car round towards
                                  // the nose (fades in with slideFrom/slideFull). Higher = on the gas in a drift the car goes where the
                                  // nose points; 0 = throttle only swings the tail and the car runs wide
    // Weight (Car.arcadeForces, "WEIGHT"): the car's mass leans onto the nose, the tail and the outside tyres, a moment late, and
    // that decides which end grips. Gas = weight on the rear (holds the drift); lift / brake = weight on the nose (tail steps out);
    // hard cornering and a flick (steer one way, then the other) unload the rear on loose ground, so the car pendulums into a drift.
    weight: {
      attitude: true,             // true = the weight sets the drift angle (ATTITUDE in Car.arcadeForces); false = the older hold-angle model
      settle: 0.15,               // s: how quickly the nose swings to the angle the weight asks for. Higher = lazier, heavier drifts
      yawLag: 0.08,               // s: how quickly the turning speed follows. Higher = more swing past the angle (pendulum)
      yawMax: 7,                  // rad/s²: the most the car's mass lets it change its turning speed. Lower = heavier, slower to flick
      build: 0.25,                // s: holding the steering builds the drift's ask up over about this long (quick corrections barely slide)
      carry: 0.3,                 // s: letting go of the steering fades the drift's ask out over this long (momentum through a quick correction)
      liftWide: 1.5,              // a lift or brake (weight on the nose) widens the drift by this × the share of weight thrown forward
      keyLead: 0.4,               // share of the drift's direction and depth that comes straight from the held steering (the rest from the lean).
                                  // Higher = snappier, the key throws the tail at once; lower = the weight has to swing across first (heavier)
      noseDrive: 0.0,             // share of the engine's push along the nose in a drift (the rest along the travel). Higher = the gas
                                  // tightens the line in a drift more (the car goes where it points); 0 = the gas only adds speed
      driftCost: 1.0,             // how much speed a held drift costs (× grip used × sin of the angle × (1 − slideKeep)). 0 = free
      tapExtra: 6,                // ° a brake tap or handbrake pull while steering adds to the drift for that corner (× car drift)
      hbSnap: 1.5,                 // the handbrake swings the tail this many times quicker than the weight does (a deliberate throw)
      hbHold: 1.0,                // s: after the handbrake (still steering that way) the tail eases back from hbAngle over this long
      hbGrip: 0.6,                // share of the rear's grip left for the line while the handbrake is held (lower = it runs wider)
      hbAngle: 55,                // ° the handbrake swings the tail to while it is held (with steering)
      maxAngle: 38,               // ° the weight never asks for more than this (the spin guard is past it)
      height: 0.55,               // m, centre of mass height. Higher = more load moves for the same gas / brake / cornering
      long: 0.7,                  // × the real front/back transfer. Higher = gas holds the rear harder, lifts and brake taps swing the tail more
      lat: 1.0,                   // × the real side-to-side transfer (feeds rearLat and swing)
      freqLong: 2.2,              // Hz: how quickly the weight moves front/back. Lower = heavier, lazier, the tail steps out later
      freqLat: 2.2,               // Hz: same, side to side. Lower = a longer, bigger pendulum on a flick
      damping: 0.7,               // 1 = the weight arrives without swinging past; lower = it overshoots (the car "bounces" into a drift)
      rearLat: 0.3,               // rear grip lost per share of weight leaning sideways (loose surfaces, at speed). Higher = loose corners go sideways sooner
      swing: 0.3,                 // rear grip lost per share of weight still swinging across (a flick). Higher = bigger pendulum
      frontLat: 0.05,             // front grip lost per share of sideways lean (a little: the fronts keep steering)
      rearMin: 0.35,              // the rear never gets lighter than this share of its normal load
      holdMin: 0.35,              // share of the full drift angle a held key gets before any weight leans sideways (a quick press on a straight)...
      leanFull: 0.8,              // ...and the full angle once the sideways lean reaches this × the surface's grip (g). Lower = drifts deepen sooner
      hiFrom: 28, hiTo: 44,       // m/s (86 / 144 km/h): from hiFrom the drift angle shrinks, down to hiKeep × at hiTo. The car is planted at speed
      hiKeep: 0.6,                // lower = fast sweepers are taken nearer straight (steadier at speed); 1 = as deep as slow corners
      fadeFrom: 0.4,              // × the held-key settle angle: from this slide on, an unloaded rear starts getting its grip back...
      fadeTo: 0.9,                // ...and has it all back here, so the weight starts drifts but never swings them into a spin
    },
    powerSlide: 1.0,              // share of the rear drive force that eats rear grip. Higher = throttle pushes the tail out more
    brakeRear: 0.35,              // share of braking done by the rear wheels
    brakeSlide: 0.35,             // share of the rear braking force that eats rear grip. Higher = a brake tap mid-corner rotates more
    rearDrive: 0.6,               // share of the engine force through the rear axle (× car rearDrive)
    liftDecel: 0.7,               // m/s² engine braking off the throttle (also shifts weight forward: lift-off tuck-in)
    handbrakeGrip: 0.28,          // rear grip left while the handbrake is held. Lower = the tail swings round faster
    slideGrip: 0.78,              // share of grip a tyre keeps when sliding well past its peak. Higher = slides keep more bite (calmer)
    falloff: { front: 0.45, rear: 0.9 }, // how fast grip drops past the tyre's peak (higher = snappier). Fronts hold on, rears let go
    selfAlign: 1.0,               // with no key the front wheels point this much along the slide (1 = exactly: no force, the rear straightens the car)
    catchDamp: 12,                // 1/s: as a slide swings back through straight, this brakes the swing. Higher = less swing-back after a catch
    settle: 4,                    // 1/s: with no key, extra help bringing the car back in line (higher = quicker, less swing-back)
    guard: { from: 48, range: 30, push: 9, damp: 7 }, // spin guard: from this angle (°), fully on `range` ° later; push = rad/s² back
                                                       // towards the travel, damp = how hard it brakes the rotation. Higher = harder to spin
    // Phones (src/handling/physics-step.js): tilt steering and auto gas. Keys never use these.
    phone: {
      tiltDead: 3,                // ° of tilt that does nothing (hand shake). Higher = calmer on straights, less fine control
      tiltFull: 28,               // ° of tilt for full lock. Higher = less twitchy, but you turn the phone further for hairpins
      tiltCurve: 0.25,            // 0 = straight line; higher = gentler around the centre, same full lock
      tiltSmooth: 0.05,           // s: smoothing of the tilt sensor. Higher = steadier but laggier
      tapS: 0.35,                 // s: a brake press shorter than this counts as a tap...
      brakeLift: 0.2,             // ...and keeps auto gas off this long after it (s). Higher = a tap rotates the car more
      keepGasSlide: 36,           // ° of slide: past this when the brake goes on, auto gas stays down through the brake (no lift),
                                  // like holding gas on keys. Lower = calmer big slides, less rotation from a tap mid-drift
      handbrakeLift: 0.25,        // s auto gas stays off after the handbrake (it is always off while held). Higher = more rotation
    },
    drift: {
      minSpeed: 9,                // m/s (≈32 km/h): slower than this the car never counts as drifting
      on: 12,                     // ° of slide that counts as a drift (HUD, sound, replays, dust)...
      off: 7,                     // ...and the drift ends below this
      handbrakeDecel: 4,          // m/s² while the handbrake is held
      // drift memory (handbrake pull or brake tap while steering): for that slide the rear is looser and the slide may grow bigger
      looser: 0.3,                // share of rear grip taken away while it lasts. Higher = tarmac drifts hold longer on the throttle
      holdExtra: 14,              // ° added to where a held key settles the slide (× car drift). Higher = bigger deliberate drifts
      release: 0.32,              // s of neutral steering (or countersteer) that ends it
    },
    airFloat: 0.22,               // share of gravity cancelled in the air: floaty jumps
    airLevel: 6,                  // how strongly the car levels itself in the air
    airAlign: 2,                  // in the air the nose eases back towards the direction of travel, for clean landings
    gears: [0, 45, 80, 115, 150, 182], // km/h where each gear starts (6-speed automatic)
    // Visual weight: the body leans on its wheels from the real accelerations (drawn only; physics unaffected).
    body: {
      roll: 0.007,                // rad per m/s² sideways: leaning out in corners and slides. Higher = more lean
      pitch: 0.004,               // rad per m/s² along: nose dips under braking, squats under power
      heave: 0.004,               // m per m/s² up/down: squashes on landings and compressions
      maxRoll: 0.11, maxPitch: 0.08, maxHeave: 0.09,   // rad, rad, m: caps
      freq: 1.4,                  // Hz: how quickly the body follows. Lower = softer, lazier body
      damping: 0.42,              // 1 = no bounce; lower = it settles with a visible bounce or two
    },
    // per surface: maxG = front grip in g (the cornering limit; the test bot and rivals pick speeds from it),
    // top = top speed share, drag = rolling drag,
    // rear = rear grip vs front (lower = the tail lets go more easily; below 1 a held key slides the car),
    // peak = slip angle of most grip (°; higher = softer, more progressive),
    // slide = angle (° × slideHold × car drift) where a held key stops adding rotation; a held slide settles at about 0.6× that
    // bite = share of a car's slideBite that works here (default 1; only the Nightjar has one). 0 on grass: no deep drifts off the road
    surfaces: {
      tarmac: { maxG: 1.6,  top: 1.0,  drag: 0.02, rear: 1.04, peak: 6.5, slide: 5 },
      gravel: { maxG: 1.3,  top: 0.96, drag: 0.04, rear: 0.6,  peak: 9,   slide: 30 },
      dirt:   { maxG: 1.24, top: 0.95, drag: 0.05, rear: 0.58, peak: 10,  slide: 32 },
      snow:   { maxG: 1.08, top: 0.92, drag: 0.05, rear: 0.56, peak: 10,  slide: 33 },
      grass:  { maxG: 0.85, top: 0.55, drag: 0.6,  rear: 0.7,  peak: 11,  slide: 40, bite: 0, gas: 0 },
    },
  },
  // Car colours (art owns paint / stripe / skirt / number and `liveries`): paint/stripe/skirt/number = the default
  // livery (liveries[0]), kept so the menu swatches keep working. Each livery is drawn by art/car-livery.js:
  //   base = body, a / b = accents, c = dark trim, wheel = rim colour, numBg / numFg = number panel, plate = invented plate text,
  //   design = which painter function, pod = rally light bar on the nose, wing = wing / roof spoiler colour.
  cars: [
    // gasDrift (any car, default 1): × gasWide and gasTuck, how much the gas steers this car's drift. The Kestrel's grip already holds it
    // in on the gas (its weight goes to the rear), so at 1 it still reacts the least; Strada 0.6 sits in the middle; Nightjar 1.2 the most
    { id: 'kestrel', name: 'Kestrel GT4', blurb: 'Planted and precise. Grips hard and turns in sharply.', accel: 1.0, top: 1.0, grip: 1.06, drift: 0.82, turn: 1.0, rear: 1.0, rearDrive: 0.85, gasDrift: 0.8,
      paint: 0xf4f6f8, stripe: 0xffc928, skirt: 0x1f4fa3, number: '7',
      liveries: [
        { id: 'ridgeline', name: 'Ridgeline',   design: 'ridgeline', base: 0xf4f6f8, a: 0xffc928, b: 0x1f4fa3, c: 0x14213f, wheel: 0xd9dde2, numBg: 0xffc928, numFg: 0x101820, plate: 'KR 07-GT', wing: 0x14213f, spons: ['ROTOR OIL', 'NORTHGATE', 'BRINDLE'] },
        { id: 'midnight',  name: 'Midnight Blue', design: 'midnight', base: 0x16255a, a: 0xb4f01c, b: 0xf4f6f8, c: 0x0a1230, wheel: 0xc9cfd8, numBg: 0xf4f6f8, numFg: 0x16255a, plate: 'MB 31-NT', pod: true, wing: 0xb4f01c, spons: ['HALCYON', 'ROTOR OIL', 'PIKE RACING'], number: '31' },
        { id: 'magma',     name: 'Magma',       design: 'magma',     base: 0x17181c, a: 0xff4a12, b: 0xffb81c, c: 0x2a1208, wheel: 0xff4a12, numBg: 0xffb81c, numFg: 0x17181c, plate: 'MG 66-HT', pod: true, wing: 0xff4a12, spons: ['TAMARACK', 'NORTHGATE', 'ROTOR OIL'], number: '66' },
        { id: 'mint',      name: 'Alpine Mint', design: 'mint',      base: 0x35d6a4, a: 0x3a1a6b, b: 0xf4f6f8, c: 0x1a0d36, wheel: 0xf4f6f8, numBg: 0xf4f6f8, numFg: 0x3a1a6b, plate: 'AM 12-IN', wing: 0x3a1a6b, spons: ['BRINDLE BANK', 'HALCYON', 'PIKE RACING'], number: '12' },
      ] },
    { id: 'strada', name: 'Strada HF', blurb: 'Light and punchy. Quicker away and loves a long slide.', accel: 1.06, top: 1.02, grip: 0.97, drift: 1.05, turn: 1.12, rear: 0.95, rearDrive: 1.15, gasDrift: 1.0,
      paint: 0xd8342c, stripe: 0xf4f6f8, skirt: 0x1b1d20, number: '4',
      liveries: [
        { id: 'signal',  name: 'Signal Red',   design: 'signal', base: 0xd8342c, a: 0xf4f6f8, b: 0x1b1d20, c: 0x1b1d20, wheel: 0xf4f6f8, numBg: 0xf4f6f8, numFg: 0x1b1d20, plate: 'SR 04-HF', wing: 0x1b1d20, spons: ['ROTOR OIL', 'KETTLE CO-OP', 'BRINDLE'] },
        { id: 'lime',    name: 'Lime Rush',    design: 'lime',   base: 0xb7e81c, a: 0x15161a, b: 0x12b7c4, c: 0x15161a, wheel: 0x24272c, numBg: 0x15161a, numFg: 0xb7e81c, plate: 'LR 88-ZP', wing: 0x15161a, spons: ['TAMARACK', 'HALCYON', 'NORTHGATE'], number: '88' },
        { id: 'violet',  name: 'Violet Storm', design: 'violet', base: 0x6a2bd6, a: 0x19e0e0, b: 0xf4f6f8, c: 0x1b0d3d, wheel: 0x19e0e0, numBg: 0xf4f6f8, numFg: 0x4a1aa8, plate: 'VS 23-ZZ', wing: 0x19e0e0, spons: ['PIKE RACING', 'ROTOR OIL', 'AUROC'], number: '23' },
        { id: 'arctic',  name: 'Silver Shard', design: 'arctic', base: 0xc9ced6, a: 0x0f6b5e, b: 0xff3d8a, c: 0x0f6b5e, wheel: 0xff3d8a, numBg: 0xff3d8a, numFg: 0xf4f6f8, plate: 'SS 19-IC', wing: 0x0f6b5e, spons: ['NORTHGATE', 'KETTLE CO-OP', 'HALCYON'], number: '19' },
      ] },
    // Third car (owner 2026-11-12: "slidey, distinctly different, built for long drifts"). Handling: docs/decisions.md, 2026-11-12.
    // Own body + 4 liveries by art; stats are handling's.
    // Besides the usual stats it sets its own handling fields (a car without them drives exactly as CONFIG.arcade says):
    //   slideBite   once a steering key has been held biteAfter s (fully biteRamp s later) the fronts keep full bite until the slide is
    //               within 1/slideBite of the hold angle, so a held drift settles deeper and steadier. 1 = like the other cars; higher =
    //               deeper. A handbrake pull or brake tap brings it in at once; off on grass (CONFIG.arcade.surfaces.grass.bite).
    //               Quick taps and corrections never get it, so the car stays tidy when you are just placing it.
    //   slideCatch  its own CONFIG.arcade.slideCatch for slides from steering alone (higher = calmer swing-out, steadier drift)
    //   slideKeep   its own CONFIG.arcade.slideKeep (higher = a drift loses less speed; still slower than a clean line, rule 5)
    //   slideFrom / slideFull   its own speeds (m/s) where the rear's looseness fades in (here: fully loose from 54 km/h)
    { id: 'nightjar', name: 'Nightjar KR', blurb: 'Long, loose and happiest sideways. Throws its tail out early and holds a drift all the way round.', accel: 1.0, top: 1.0, grip: 1.0, drift: 1.3, turn: 1.05, rear: 0.85, rearDrive: 1.15, tarmacSlide: 9,
      slideBite: 3, biteAfter: 0.6, biteRamp: 0.6, slideCatch: 0.4, slideKeep: 0.9, slideFrom: 9, slideFull: 18, gasDrift: 1.3, maxAngle: 44,
      paint: 0x14161c, stripe: 0xff8a1e, skirt: 0x14161c, number: '9',
      liveries: [
        { id: 'nj-dusk',  name: 'Dusk',      design: 'dusk',    base: 0x14161c, a: 0xff8a1e, b: 0xf4f6f8, c: 0x14161c, wheel: 0xff8a1e, numBg: 0xff8a1e, numFg: 0x14161c, plate: 'NJ 09-KR', wing: 0xff8a1e, spons: ['ROTOR OIL', 'KETTLE CO-OP', 'HALCYON'], number: '9' },
        { id: 'nj-bone',  name: 'Bone Drift', design: 'bone',   base: 0xe9e6dc, a: 0xd8262e, b: 0x16171a, c: 0x16171a, wheel: 0xd8262e, numBg: 0x16171a, numFg: 0xe9e6dc, plate: 'NJ 13-BN', wing: 0x16171a, spons: ['NORTHGATE', 'TAMARACK', 'BRINDLE'], number: '13' },
        { id: 'nj-deep',  name: 'Deep Sea',  design: 'deepsea', base: 0x0a2e3b, a: 0x1fe0e6, b: 0xff2d78, c: 0x061a22, wheel: 0xff2d78, numBg: 0xff2d78, numFg: 0x0a2e3b, plate: 'NJ 27-DS', wing: 0xff2d78, spons: ['PIKE RACING', 'AUROC', 'HALCYON'], number: '27', pod: true },
        { id: 'nj-sand',  name: 'Sandstorm', design: 'sand',    base: 0xd8a24a, a: 0x4a2a14, b: 0xf4efe0, c: 0x16120e, wheel: 0x16120e, numBg: 0xf4efe0, numFg: 0x4a2a14, plate: 'NJ 05-SD', wing: 0x4a2a14, spons: ['BRINDLE BANK', 'ROTOR OIL', 'KETTLE CO-OP'], number: '5' },
      ] },
  ],
  carIndex: 0,

  aero: {
    airDensity: 1.225,
    dragCdA: 0.78,                // drag coefficient × frontal area
    downforceClA: 0.25,
  },

  body: {                         // chassis contact when it touches the ground (landings, rolls)
    contactStiffness: 70000,
    contactDamping: 4500,
    contactFriction: 0.6,
  },

  // Tyre behaviour per surface. peakSlipAngle: sideways slip with the most grip (lower = sharper, snappier).
  // falloff: how much grip is lost past the peak (higher = more sudden). Loose surfaces peak late and keep grip while sliding.
  surfaces: {
    tarmac: { label: 'Tarmac',   grip: 1.35, peakSlipAngleDeg: 6.5,  peakSlipRatio: 0.09, falloff: 1.45, rolling: 1.0, drag: 0,  dust: null },
    gravel: { label: 'Gravel',   grip: 1.12, peakSlipAngleDeg: 10.5, peakSlipRatio: 0.15, falloff: 1.45, rolling: 1.7, drag: 6,  dust: [0.78, 0.66, 0.5] },
    snow:   { label: 'Snow',     grip: 0.86, peakSlipAngleDeg: 9.0,  peakSlipRatio: 0.13, falloff: 1.38, rolling: 1.5, drag: 5,  dust: [0.97, 0.98, 1.0] },
    dirt:   { label: 'Dirt',     grip: 1.04, peakSlipAngleDeg: 11.5, peakSlipRatio: 0.16, falloff: 1.42, rolling: 2.0, drag: 8,  dust: [0.66, 0.48, 0.33] },
    grass:  { label: 'Off road', grip: 0.70, peakSlipAngleDeg: 12.0, peakSlipRatio: 0.20, falloff: 1.25, rolling: 5.0, drag: 38, dust: [0.45, 0.4, 0.3] },
  },

  camera: { chaseDistance: 6.6, chaseHeight: 2.3, chaseLag: 7.0, rallyDistance: 15, rallyHeight: 10.5, rallyLookAhead: 7,
    // extra camera mode 4 (low far view, shows the sky): same follow as the far rally camera, lower and looking further ahead
    lowDistance: 15, lowHeight: 6.8, lowLookAhead: 15,
    // mode 1: low, close chase. Sits near the road so it rushes past; pulls back, rises a little and widens the view with speed (0 to 45 m/s)
    closeDistance: 5.6, closePull: 1.8, closeHeight: 2.2, closeRise: 0.3, closeLookAhead: 12, closeFov: 66, closeFovGain: 16 },
};

