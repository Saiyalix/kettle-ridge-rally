// What each kind of ground does to the bike. Owner: physics.
//
// lean:  how far the bike can lean on it, in degrees. That is its grip in a bend (sideways pull = g x tan(lean)).
// top:   top speed on it with full gas, km/h. The rolling drag is worked out from this, so soft ground is a gentle
//        "slower and slower", never a wall.
// brake: braking, m/s2 (the rolling drag comes on top).
// loose: 0..1, how far the back steps out under gas (1 = about 18 degrees).
// spin:  0..1, how much the back wheel spins when pulling away hard (looks and engine sound only).
// wet:   true = a splash when you ride in.
export const SURFACES = {
  tarmac: { lean: 38, top: 135, brake: 8.0, loose: 0.00, spin: 0.0, wet: false },
  gravel: { lean: 28, top: 115, brake: 4.7, loose: 0.90, spin: 0.6, wet: false },
  dirt:   { lean: 28, top: 105, brake: 4.4, loose: 1.00, spin: 0.7, wet: false },
  sand:   { lean: 26, top: 95,  brake: 4.1, loose: 1.00, spin: 0.9, wet: false },
  snow:   { lean: 24, top: 95,  brake: 3.6, loose: 1.00, spin: 0.9, wet: false },
  grass:  { lean: 27, top: 70,  brake: 3.4, loose: 0.75, spin: 0.6, wet: false },
  scree:  { lean: 24, top: 55,  brake: 3.2, loose: 0.90, spin: 0.9, wet: false },
  mud:    { lean: 22, top: 55,  brake: 3.2, loose: 0.90, spin: 1.0, wet: true },
  puddle: { lean: 30, top: 95,  brake: 5.8, loose: 0.25, spin: 0.2, wet: true },
  ford:   { lean: 24, top: 45,  brake: 3.4, loose: 0.20, spin: 0.2, wet: true },
  ice:    { lean: 11, top: 120, brake: 2.4, loose: 0.45, spin: 1.0, wet: false },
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
