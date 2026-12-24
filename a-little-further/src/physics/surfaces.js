// What each kind of ground does to the bike. Owner: physics.
//
// grip:  sideways pull the tyres hold in a bend, m/s2 (arcade: about twice a real bike). Asking for more is allowed: the back slides,
//        the bike still turns tighter, and it costs speed.
// pace:  top speed on it, as a share of what the bike does on tarmac. A slow, tame bike notices soft ground less.
// brake: braking, m/s2.
// loose: 0..1, how far the back steps out under gas (1 = about 24 degrees).
// spin:  0..1, how much the back wheel spins when pulling away hard (looks and engine sound only).
// wet:   true = a splash when you ride in.
export const SURFACES = {
  tarmac: { grip: 15.0, pace: 1.00, brake: 11.0, loose: 0.06, spin: 0.0, wet: false },
  gravel: { grip: 12.0, pace: 0.92, brake: 7.5, loose: 0.85, spin: 0.6, wet: false },
  dirt:   { grip: 12.0, pace: 0.88, brake: 7.2, loose: 0.95, spin: 0.7, wet: false },
  sand:   { grip: 10.5, pace: 0.80, brake: 6.6, loose: 1.00, spin: 0.9, wet: false },
  snow:   { grip: 10.0, pace: 0.84, brake: 5.8, loose: 1.00, spin: 0.9, wet: false },
  grass:  { grip: 11.0, pace: 0.58, brake: 6.0, loose: 0.75, spin: 0.6, wet: false },
  scree:  { grip: 9.0, pace: 0.55, brake: 5.0, loose: 0.90, spin: 0.9, wet: false },
  mud:    { grip: 9.0, pace: 0.50, brake: 5.0, loose: 0.90, spin: 1.0, wet: true },
  puddle: { grip: 11.5, pace: 0.80, brake: 8.0, loose: 0.35, spin: 0.2, wet: true },
  ford:   { grip: 9.5, pace: 0.42, brake: 5.0, loose: 0.20, spin: 0.2, wet: true },
  ice:    { grip: 5.0, pace: 0.95, brake: 3.0, loose: 0.55, spin: 1.0, wet: false },
};
export const surfaceOf = id => SURFACES[id] || SURFACES.grass;

// A wet or snowy day takes a little grip off a hard road. Loose ground doesn't care.
export const WEATHER_GRIP = { rain: 0.9, snow: 0.88 };

// Things on the road and how they behave when the bike meets them.
// soft:   how much of the hit you feel (1 = solid as a tree). Soft things never throw you off.
// height: you fly over it if you are this far off the ground, metres. Missing = too tall.
export const SOLID_KINDS = {
  cone:  { soft: 0.15, height: 0.6 },
  sheep: { soft: 0.4, height: 0.9 },
  bush:  { soft: 0.35, height: 1.0 }, hedge: { soft: 0.5, height: 1.3 }, hay: { soft: 0.5, height: 1.3 },
  pole:  { soft: 0.6 }, cactus: { soft: 0.7 }, barrier: { soft: 0.8, height: 1.0 }, fence: { soft: 0.8, height: 1.1 },
  log:   { soft: 1, height: 0.6 }, rock: { soft: 1, height: 0.8 }, wall: { soft: 1, height: 1.1 },
  cow:   { soft: 0.6 },
};
export const HARD = { soft: 1 };
