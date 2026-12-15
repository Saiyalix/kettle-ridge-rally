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
    inertia: { pitch: 1650, yaw: 1550, roll: 480 }, // kg·m² around local x, y, z. Lower yaw = quicker rotation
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

  // Arcade driving model: "Sideways", the classic 90s arcade-rally drift (see Car.arcadeForces). Not a tyre simulation, two simple
  // controllers the player drives through the keys:
  //  1. THE LINE. A held key bends the car's path at the surface's grip (maxG × car grip × turnGrip): the car is pulled round the corner
  //     as if on rails, whatever the nose is doing. Half tilt on a phone = half the turn.
  //  2. THE ANGLE. On loose surfaces at speed the same key also asks for a drift angle (surface `drift` × car drift). The body swings
  //     to it with a short delay (driftIn) and settles there, angled into the corner, steady. Full gas holds it, lifting tucks it in
  //     (and tightens the line a little), a brake tap kicks it out a bit more, the handbrake throws it out for hairpins.
  //  3. Letting go: the angle target is 0 and the body swings back in line in driftOut s, smoothly, no swing past straight
  //     (automatic countersteer: the front wheels are drawn pointing where the car is going).
  //  4. The car never spins: no target is ever past maxSlide °, and past guard.from ° a hard push brings it back.
  //  A drift costs very little speed (driftScrub), so sliding round a loose corner is about as quick as gripping.
  // Weight: a short lag as the line builds (turnLag) and as the drift builds and unwinds, plus the body lean below (drawn only).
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
    // --- the line
    turnGrip: 1.0,                // × surface maxG × car grip: how hard a full key turns the car (in g). Higher = tighter line at speed
    turnLag: 0.12,                // s: how long the line takes to build or let go. Higher = heavier, lazier car; 0 = instant go-kart
    driftCorner: 0.05,            // while fully drifting the line may bend this much harder (share). Higher = drifting corners better
    liftTurn: 0.08,               // gas off in a drift: the line bends this much tighter (share). "Lifting tightens it"
    // --- the angle (degrees: surface `drift` × car drift, see surfaces and cars)
    driftIn: 0.13,                // s: how quickly the tail swings out to the drift angle. Lower = snappier flick, higher = lazier
    driftOut: 0.2,                // s: how quickly it comes back in line when the key is let go or the angle shrinks
    yawGain: 18,                  // 1/s: how firmly the body follows (higher = tighter, less float; ~4 / driftIn for no overswing)
    yawAccMax: 8,                 // rad/s²: most rotation the drift may ask for. Lower = more weight when swinging in and out
    driftHold: 0.3,               // s: after letting go of the key the drift angle eases off over this (quick taps keep one drift).
                                  // Higher = steadier drifts through taps, slower to straighten; 0 = the angle follows the key exactly
    shareLag: 0.1,                // s: smoothing of how far the key is turned, for the drift angle only (steadier phone tilt drifts)
    partCurve: 1.3,               // phone part tilt: drift angle × (share ^ partCurve). Higher = small tilts slide even less
    liftTuck: 0.32,               // gas off: drift angle × (1 − liftTuck × car gasDrift). Higher = lifting tucks the nose in more
    liftDelay: 0.08,              // s the gas must be off before lifting counts (feathering the gas never tucks the drift in)...
    liftIn: 0.2,                  // ...and then s until the tuck is complete. Higher = lifting tucks in more gently
    gripSlip: 3,                  // ° of slide any surface shows at full turn (tyres working). Higher = more alive on tarmac
    brakeKick: 8,                 // ° added to the drift angle while braking with a key held (weight forward). Higher = a tap rotates more
    brakeTurn: 0.15,              // a brake tap or handbrake pull with the key held: the line bends this much tighter for a moment
    kickFade: 0.5,                // s: after a brake tap or handbrake pull the extra angle fades over this
    maxSlide: 46,                 // ° the drift angle target never goes past (without handbrake)
    driftScrub: 0.13,             // × g × sin(slide): speed a drift costs (× car scrub). Higher = drifting costs more speed
    liftDecel: 0.7,               // m/s² engine braking off the throttle
    handbrake: { angle: 58, turn: 1.25, decel: 4 }, // handbrake held: drift angle target (°), line × turn (tighter), m/s² slowing
    guard: { from: 52, push: 12 },  // spin guard: past this slide (°) a push (rad/s² per rad over) brings the nose back. Higher = harder to spin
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
    },
    airFloat: 0.22,               // share of gravity cancelled in the air: floaty jumps
    airLevel: 6,                  // how strongly the car levels itself in the air
    airAlign: 2,                  // in the air the nose eases back towards the direction of travel, for clean landings
    gears: [0, 45, 80, 115, 150, 182], // km/h where each gear starts (6-speed automatic)
    // Visual weight: the body leans on its wheels from the real accelerations (drawn only; physics unaffected).
    body: {
      roll: 0.006,                // rad per m/s² sideways: leaning out in corners and drifts. Higher = more lean
      pitch: 0.004,               // rad per m/s² along: nose dips under braking, squats under power
      heave: 0.004,               // m per m/s² up/down: squashes on landings and compressions
      maxRoll: 0.11, maxPitch: 0.08, maxHeave: 0.09,   // rad, rad, m: caps
      freq: 1.8,                  // Hz: how quickly the body follows. Lower = softer, lazier body
      damping: 0.5,               // 1 = no bounce; lower = it settles with a visible bounce or two
    },
    // per surface: maxG = grip in g (the cornering limit; the test bot and rivals pick speeds from it), top = top speed share,
    // drag = rolling drag, drift = drift angle (°) a held key asks for at speed (× car drift; 0 = grips),
    // driftFrom / driftFull = speeds (m/s) between which that angle fades in (no drifts at a crawl; tarmac only slides when fast)
    surfaces: {
      tarmac: { maxG: 1.6,  top: 1.0,  drag: 0.02, drift: 5,  driftFrom: 20, driftFull: 36 },
      gravel: { maxG: 1.3,  top: 0.96, drag: 0.04, drift: 30, driftFrom: 8,  driftFull: 16 },
      dirt:   { maxG: 1.24, top: 0.95, drag: 0.05, drift: 31, driftFrom: 8,  driftFull: 16 },
      snow:   { maxG: 1.08, top: 0.92, drag: 0.05, drift: 32, driftFrom: 7,  driftFull: 14 },
      grass:  { maxG: 0.85, top: 0.55, drag: 0.6,  drift: 32, driftFrom: 7,  driftFull: 14 },
    },
  },
  // Car colours (art owns paint / stripe / skirt / number and `liveries`): paint/stripe/skirt/number = the default
  // livery (liveries[0]), kept so the menu swatches keep working. Each livery is drawn by art/car-livery.js:
  //   base = body, a / b = accents, c = dark trim, wheel = rim colour, numBg / numFg = number panel, plate = invented plate text,
  //   design = which painter function, pod = rally light bar on the nose, wing = wing / roof spoiler colour.
  cars: [
    // Driving stats (handling): accel, top = × CONFIG.arcade accel / topSpeed; grip = × surface maxG (how hard it corners);
    // drift = × surface drift angle (how far sideways a held key puts it); turn = how quickly it rotates (lower yaw inertia);
    // gasDrift = × liftTuck (how much lifting tucks this car's drift in); scrub = × driftScrub (how much speed a drift costs).
    // Optional: driftIn / driftOut = its own CONFIG.arcade values (s), tarmacDrift = its own tarmac drift angle (°), fading in from tarmacFrom to tarmacFull m/s.
    { id: 'kestrel', name: 'Kestrel GT4', blurb: 'Planted and precise. Grips hard and turns in sharply.', accel: 1.0, top: 1.0, grip: 1.06, drift: 0.72, turn: 1.0, gasDrift: 1.0, scrub: 1.0,
      paint: 0xf4f6f8, stripe: 0xffc928, skirt: 0x1f4fa3, number: '7',
      liveries: [
        { id: 'ridgeline', name: 'Ridgeline',   design: 'ridgeline', base: 0xf4f6f8, a: 0xffc928, b: 0x1f4fa3, c: 0x14213f, wheel: 0xd9dde2, numBg: 0xffc928, numFg: 0x101820, plate: 'KR 07-GT', wing: 0x14213f, spons: ['ROTOR OIL', 'NORTHGATE', 'BRINDLE'] },
        { id: 'midnight',  name: 'Midnight Blue', design: 'midnight', base: 0x16255a, a: 0xb4f01c, b: 0xf4f6f8, c: 0x0a1230, wheel: 0xc9cfd8, numBg: 0xf4f6f8, numFg: 0x16255a, plate: 'MB 31-NT', pod: true, wing: 0xb4f01c, spons: ['HALCYON', 'ROTOR OIL', 'PIKE RACING'], number: '31' },
        { id: 'magma',     name: 'Magma',       design: 'magma',     base: 0x17181c, a: 0xff4a12, b: 0xffb81c, c: 0x2a1208, wheel: 0xff4a12, numBg: 0xffb81c, numFg: 0x17181c, plate: 'MG 66-HT', pod: true, wing: 0xff4a12, spons: ['TAMARACK', 'NORTHGATE', 'ROTOR OIL'], number: '66' },
        { id: 'mint',      name: 'Alpine Mint', design: 'mint',      base: 0x35d6a4, a: 0x3a1a6b, b: 0xf4f6f8, c: 0x1a0d36, wheel: 0xf4f6f8, numBg: 0xf4f6f8, numFg: 0x3a1a6b, plate: 'AM 12-IN', wing: 0x3a1a6b, spons: ['BRINDLE BANK', 'HALCYON', 'PIKE RACING'], number: '12' },
      ] },
    { id: 'strada', name: 'Strada HF', blurb: 'Light and punchy. Quicker away and loves a long slide.', accel: 1.06, top: 1.02, grip: 0.97, drift: 0.9, turn: 1.12, gasDrift: 1.0, scrub: 1.0,
      paint: 0xd8342c, stripe: 0xf4f6f8, skirt: 0x1b1d20, number: '4',
      liveries: [
        { id: 'signal',  name: 'Signal Red',   design: 'signal', base: 0xd8342c, a: 0xf4f6f8, b: 0x1b1d20, c: 0x1b1d20, wheel: 0xf4f6f8, numBg: 0xf4f6f8, numFg: 0x1b1d20, plate: 'SR 04-HF', wing: 0x1b1d20, spons: ['ROTOR OIL', 'KETTLE CO-OP', 'BRINDLE'] },
        { id: 'lime',    name: 'Lime Rush',    design: 'lime',   base: 0xb7e81c, a: 0x15161a, b: 0x12b7c4, c: 0x15161a, wheel: 0x24272c, numBg: 0x15161a, numFg: 0xb7e81c, plate: 'LR 88-ZP', wing: 0x15161a, spons: ['TAMARACK', 'HALCYON', 'NORTHGATE'], number: '88' },
        { id: 'violet',  name: 'Violet Storm', design: 'violet', base: 0x6a2bd6, a: 0x19e0e0, b: 0xf4f6f8, c: 0x1b0d3d, wheel: 0x19e0e0, numBg: 0xf4f6f8, numFg: 0x4a1aa8, plate: 'VS 23-ZZ', wing: 0x19e0e0, spons: ['PIKE RACING', 'ROTOR OIL', 'AUROC'], number: '23' },
        { id: 'arctic',  name: 'Silver Shard', design: 'arctic', base: 0xc9ced6, a: 0x0f6b5e, b: 0xff3d8a, c: 0x0f6b5e, wheel: 0xff3d8a, numBg: 0xff3d8a, numFg: 0xf4f6f8, plate: 'SS 19-IC', wing: 0x0f6b5e, spons: ['NORTHGATE', 'KETTLE CO-OP', 'HALCYON'], number: '19' },
      ] },
    // Third car, the drift car (owner 2026-11-12: "slidey, distinctly different, built for long drifts"). Own body + liveries by art.
    // Biggest angles, slides on fast tarmac too, swings a little lazier, and a drift costs it half the speed it costs the others.
    { id: 'nightjar', name: 'Nightjar KR', blurb: 'Long, loose and happiest sideways. Throws its tail out early and holds a drift all the way round.', accel: 1.0, top: 1.0, grip: 1.0, drift: 1.15, turn: 1.05, gasDrift: 1.0, scrub: 0.2, 
      driftIn: 0.17, driftOut: 0.24, tarmacDrift: 15, tarmacFrom: 8, tarmacFull: 20,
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

