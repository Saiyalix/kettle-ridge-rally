// The eight bikes: two per world, one grippy and one drifty. Shared file, split by kind:
//   name, type, style, blurb          -> ui (texts on the bike cards)
//   driving numbers (top ... terrain) -> physics
//   look                              -> graphics (model and colours; the player's colour paints the main panels)
//   sound                             -> sound (engine character)
//
// Driving numbers (all bikes use the same model in src/physics/bike.js):
//   top      top speed on the best surface, m/s (x3.6 = km/h)
//   accel    pull from a standstill, m/s²
//   brake    braking, m/s²
//   grip     sideways grip in g on a grip-1.0 surface             higher = corners faster
//   demand   how hard full steering asks the bike to turn, m/s²  above grip x 9.81 = the bike slides when you steer hard
//   rMin     tightest turn at walking pace, m
//   slideMax biggest slide angle, degrees (the bike can never spin past this)
//   ease     how quickly the tail comes out once you ask for more than the grip   higher = drifts sooner
//   gasSlide 0..0.5: in a slide, full gas holds it wider and lifting tucks it in
//   slipDrag speed cost of sliding (share of speed per second at a 90° slide)
//   pull     how much the engine pulls the bike round in a slide (drift bikes)
//   airYaw   turning in the air, rad/s
//   terrain  per-surface overrides of the surface table, e.g. studded tyres on ice
//   hover    true = floats: ignores the surface table, uses terrain.all everywhere

export const BIKES = {
  frost: {
    id: 'frost', world: 'snow', name: 'Frostbite 450', type: 'Studded ice racer', style: 'grip',
    blurb: 'Steel studs bite through ice. Points where you aim.',
    top: 50, accel: 10.5, brake: 15, grip: 1.42, demand: 14.6, rMin: 4.0,
    slideMax: 11, ease: 0.7, gasSlide: 0.1, slipDrag: 0.10, pull: 0.3, airYaw: 1.6,
    terrain: { ice: { grip: 0.95 }, packed: { grip: 0.98 } },
    look: { model: 'icer', trim: 0x1d2430, accent: 0xff7a2f },
    sound: { kind: 'single', idle: 1500, redline: 10500, gears: 5, tone: 0.55 },
  },
  powder: {
    id: 'powder', world: 'snow', name: 'Powder Hound', type: 'Snow bike: ski and track', style: 'drift',
    blurb: 'A ski up front, a track at the back. Swings wide and floats on deep snow.',
    top: 48.5, accel: 11.5, brake: 13, grip: 1.36, demand: 17.5, rMin: 4.4,
    slideMax: 34, ease: 2.6, gasSlide: 0.35, slipDrag: 0.15, pull: 1.0, airYaw: 2.0,
    terrain: { packed: { grip: 0.93 }, ice: { grip: 0.62 }, powder: { grip: 0.86, top: 0.86, drag: 0.08 } },
    look: { model: 'snowbike', trim: 0x20262e, accent: 0x7be0ff },
    sound: { kind: 'twostroke', idle: 2200, redline: 9000, gears: 1, tone: 0.75 },
  },
  blade: {
    id: 'blade', world: 'neon', name: 'Neon Blade R', type: 'Superbike', style: 'grip',
    blurb: 'Fastest thing on two wheels. Brake early, carve clean lines.',
    top: 70, accel: 12.5, brake: 18, grip: 1.80, demand: 18.8, rMin: 4.6,
    slideMax: 9, ease: 0.6, gasSlide: 0.1, slipDrag: 0.10, pull: 0.3, airYaw: 1.4,
    terrain: {},
    look: { model: 'superbike', trim: 0x12121a, accent: 0x20e3ff },
    sound: { kind: 'four', idle: 1800, redline: 15000, gears: 6, tone: 0.35 },
  },
  glitch: {
    id: 'glitch', world: 'neon', name: 'Glitch SM', type: 'Supermoto', style: 'drift',
    blurb: 'Light and twitchy. Back it into every corner.',
    top: 61, accel: 13.5, brake: 18, grip: 1.55, demand: 24, rMin: 3.8,
    slideMax: 30, ease: 2.8, gasSlide: 0.35, slipDrag: 0.15, pull: 1.0, airYaw: 2.2,
    terrain: {},
    look: { model: 'supermoto', trim: 0x16161e, accent: 0xff2fb3 },
    sound: { kind: 'single', idle: 1700, redline: 11500, gears: 6, tone: 0.5 },
  },
  sahra: {
    id: 'sahra', world: 'desert', name: 'Sahra 450 Rally', type: 'Rally raid bike', style: 'grip',
    blurb: 'Built for the marathon stages: steady, planted, happy in soft sand.',
    top: 58, accel: 11, brake: 14, grip: 1.45, demand: 13.4, rMin: 4.6,
    slideMax: 14, ease: 0.9, gasSlide: 0.15, slipDrag: 0.10, pull: 0.4, airYaw: 1.4,
    terrain: { sand: { grip: 0.84, top: 0.97, drag: 0.02 }, dune: { grip: 0.72, top: 0.74, drag: 0.18 } },
    look: { model: 'rally', trim: 0x1b2230, accent: 0xffd23f },
    sound: { kind: 'single', idle: 1400, redline: 10000, gears: 6, tone: 0.65 },
  },
  viper: {
    id: 'viper', world: 'desert', name: 'Dune Viper 250', type: 'Motocross bike', style: 'drift',
    blurb: 'Light, loud and loose. Roosts sand in every turn and flies far.',
    top: 53, accel: 13, brake: 15, grip: 1.35, demand: 18.5, rMin: 3.8,
    slideMax: 32, ease: 2.6, gasSlide: 0.35, slipDrag: 0.15, pull: 1.0, airYaw: 2.6,
    terrain: {},
    look: { model: 'mx', trim: 0x1a1a1a, accent: 0x7cff6b },
    sound: { kind: 'twostroke', idle: 2000, redline: 12500, gears: 5, tone: 0.8 },
  },
  ares: {
    id: 'ares', world: 'mars', name: 'Ares Rover', type: 'Fat-tyre rover bike', style: 'grip',
    blurb: 'Balloon tyres and a heavy battery. Sticks to the dust.',
    top: 54, accel: 10.5, brake: 14, grip: 1.45, demand: 12.6, rMin: 4.8,
    slideMax: 11, ease: 0.7, gasSlide: 0.1, slipDrag: 0.10, pull: 0.3, airYaw: 1.3,
    terrain: { loose: { grip: 0.74, top: 0.72, drag: 0.16 }, dust: { grip: 0.76 } },
    look: { model: 'rover', trim: 0xd9dde3, accent: 0xff8a3d },
    sound: { kind: 'electric', idle: 0, redline: 16000, gears: 1, tone: 0.4 },
  },
  phobos: {
    id: 'phobos', world: 'mars', name: 'Phobos Hover', type: 'Hoverbike', style: 'drift',
    blurb: 'No wheels at all. Glides over every surface, slides like a puck.',
    top: 58, accel: 12, brake: 10, grip: 1.30, demand: 17.5, rMin: 4.2,
    slideMax: 38, ease: 2.4, gasSlide: 0.3, slipDrag: 0.12, pull: 1.0, airYaw: 2.4,
    hover: true, terrain: { all: { grip: 0.80, top: 1.0, drag: 0.02 } },
    look: { model: 'hover', trim: 0x22262e, accent: 0x5cf2ff },
    sound: { kind: 'hover', idle: 0, redline: 12000, gears: 1, tone: 0.5 },
  },
};

export const KMH = 3.6;
