// The small shape of the ground: ruts, washboard, stones, frozen tracks. route.height() stays the smooth land (camera, robot, placing things);
// the wheels add this on top, and the ground's shaders draw the same shape. So what you see is what the springs feel. Pure numbers, no three.
// Owner: tracks (shape and sizes), together with physics (how it feels) and graphics (RELIEF_GLSL in the shaders). Keep both versions equal.
//
// relief(surface, x, z, along, across): metres, about -amp..amp. along = metres along the road, across = metres from its middle (off the road: x and z).
export const RELIEF = {            // amp: height (m) of the rolling bumps, len: their length (m); wash: washboard across the road; rut: depth of the wheel tracks
  tarmac: { amp: 0.004, len: 2.6, wash: 0, rut: 0.004 },
  gravel: { amp: 0.014, len: 1.5, wash: 0.012, rut: 0.020 },
  dirt:   { amp: 0.022, len: 1.8, wash: 0.010, rut: 0.035 },
  sand:   { amp: 0.030, len: 2.4, wash: 0.008, rut: 0.045 },
  snow:   { amp: 0.018, len: 2.2, wash: 0, rut: 0.035 },
  grass:  { amp: 0.040, len: 2.0, wash: 0, rut: 0 },
  scree:  { amp: 0.055, len: 1.1, wash: 0, rut: 0 },
  mud:    { amp: 0.035, len: 1.4, wash: 0, rut: 0.060 },
  puddle: { amp: 0.010, len: 1.6, wash: 0, rut: 0 },
  ford:   { amp: 0.045, len: 0.9, wash: 0, rut: 0 },
  ice:    { amp: 0.004, len: 3.0, wash: 0, rut: 0 },
};
const S = Math.sin;
const roll = (x, z, L) => { const k = 6.2832 / L; return 0.40 * S(x * k + 1.7 * S(z * k * 0.43)) + 0.34 * S(z * k * 1.13 + 1.3 * S(x * k * 0.37) + 2.1) + 0.26 * S((x + z) * k * 1.71 + S((x - z) * k * 0.61)); };
export function relief(surface, x, z, along = x, across = 99) {
  const r = RELIEF[surface] || RELIEF.grass, a = Math.abs(across); let h = r.amp * roll(x, z, r.len);
  if (a < 8) {
    if (r.wash) h += r.wash * S(along * 9.0 + 0.6 * S(across * 2.1)) * Math.max(0, S(along * 0.071 + 0.8));      // comes and goes, about 0.7 m from top to top
    if (r.rut) { const q = (a - 0.95) / 0.42; h -= r.rut * Math.exp(-q * q); }
  }
  return h;
}
export const RELIEF_GLSL = /* glsl */`
float reliefRoll(vec2 p, float L) { float k = 6.2832 / L; return 0.40 * sin(p.x * k + 1.7 * sin(p.y * k * 0.43)) + 0.34 * sin(p.y * k * 1.13 + 1.3 * sin(p.x * k * 0.37) + 2.1) + 0.26 * sin((p.x + p.y) * k * 1.71 + sin((p.x - p.y) * k * 0.61)); }
// r = (amp, len, wash, rut), p = world x and z, road = (along, across)
float reliefAt(vec4 r, vec2 p, vec2 road) {
  float a = abs(road.y), h = r.x * reliefRoll(p, r.y); if (a < 8.0) { h += r.z * sin(road.x * 9.0 + 0.6 * sin(road.y * 2.1)) * max(0.0, sin(road.x * 0.071 + 0.8)); float q = (a - 0.95) / 0.42; h -= r.w * exp(-q * q); }
  return h;
}`;
