// The small shape of the ground: ruts, washboard, stones, frozen tracks. route.height() stays the smooth land (camera, robot, placing things);
// the wheels add this on top, and the ground's shaders draw the same shape. So what you see is what the springs feel. Pure numbers, no three.
// Owner: tracks (shape and sizes), together with physics (how it feels) and graphics (RELIEF_GLSL in the shaders). Keep both versions equal.
//
// Every kind of ground is four numbers, in metres: [long, short, wash, rut]
//   long   how high the slow rolling bumps are (about 2.6 m from top to top)      short  the quick ones (about 0.9 m)
//   wash   washboard across the road (0.7 m from top to top), comes and goes      rut    how deep the two wheel tracks are, 0.95 m left and right of the middle
// Between two kinds of ground the four numbers blend, never the shapes. So a soft edge costs nothing: mix the numbers, then work the shape out once.
//
// The pattern comes back after 1024 m, exactly, along x, along z and along the road. So a shader may count from 0 to 1024 and stays precise far from the start.
//   along  = leg.startDist + s   (runs on over the joints between roads), across = metres right of the middle of the road.
export const RELIEF = {
  tarmac: [0.0030, 0.0010, 0,     0.004],
  gravel: [0.0100, 0.0050, 0.009, 0.020],
  dirt:   [0.0180, 0.0055, 0.008, 0.035],
  sand:   [0.0260, 0.0035, 0.006, 0.045],
  snow:   [0.0150, 0.0035, 0,     0.035],
  grass:  [0.0320, 0.0080, 0,     0],
  scree:  [0.0300, 0.0200, 0,     0],
  mud:    [0.0240, 0.0080, 0,     0.060],
  puddle: [0.0080, 0.0030, 0,     0],
  ford:   [0.0200, 0.0180, 0,     0],
  ice:    [0.0030, 0.0010, 0,     0],
};
export const RELIEF_PERIOD = 1024;
const K = 2 * Math.PI / RELIEF_PERIOD;                                       // whole waves per 1024 m from here on
const waves = L => { const n = Math.round(RELIEF_PERIOD / L); return [1, 0.43, 1.13, 0.37, 0.77, 0.45].map(f => Math.round(n * f) * K); };
const A = waves(2.6), B = waves(0.92), WASH = Math.round(RELIEF_PERIOD / 0.7) * K, COME = 12 * K, WORN = 31 * K, RUT = 0.95, RUT_W = 0.42;
const S = Math.sin;
const [a0, a1, a2, a3, a4, a5] = A, [b0, b1, b2, b3, b4, b5] = B;
// The shape for four numbers. No allocation: this runs for two wheels, 120 times a second.
export function reliefOf(long, short, wash, rut, x, z, along, across) {
  let h = long * (0.40 * S(x * a0 + 1.7 * S(z * a1)) + 0.34 * S(z * a2 + 1.3 * S(x * a3) + 2.1) + 0.26 * S((x + z) * a4 + S((x - z) * a5)))
    + short * (0.40 * S(x * b0 + 1.7 * S(z * b1)) + 0.34 * S(z * b2 + 1.3 * S(x * b3) + 2.1) + 0.26 * S((x + z) * b4 + S((x - z) * b5)));
  if (wash > 0) { const c = Math.max(0, S(along * COME + 0.8)); h += wash * c * c * S(along * WASH + 0.6 * S(across * 2.1)); }
  if (rut > 0) { const q = (Math.abs(across) - RUT) / RUT_W; h -= rut * (0.8 + 0.2 * S(along * WORN)) * Math.exp(-q * q); }
  return h;
}
// The shape of one kind of ground. Leave out along and across beside the road: no tracks and no washboard there.
export function relief(surface, x, z, along, across) {
  const r = RELIEF[surface] || RELIEF.grass, on = across !== undefined;
  return reliefOf(r[0], r[1], on ? r[2] : 0, on ? r[3] : 0, x, z, on ? along : 0, on ? across : 99);
}

// The same for the shaders. r = the four numbers, p = world x and z, road = (along, across); all may be counted modulo 1024 (not across).
// RELIEF_tarmac, RELIEF_gravel ... are the numbers of each kind; beside the road take vec4(RELIEF_grass.xy, 0.0, 0.0).
const f = v => { const t = v.toPrecision(9); return /[.e]/.test(t) ? t : t + '.0'; };
const rollG = (n, W) => `float ${n}(vec2 p) { return 0.40 * sin(p.x * ${f(W[0])} + 1.7 * sin(p.y * ${f(W[1])})) + 0.34 * sin(p.y * ${f(W[2])} + 1.3 * sin(p.x * ${f(W[3])}) + 2.1) + 0.26 * sin((p.x + p.y) * ${f(W[4])} + sin((p.x - p.y) * ${f(W[5])})); }`;
export const RELIEF_GLSL = /* glsl */`
${Object.entries(RELIEF).map(([k, v]) => `const vec4 RELIEF_${k} = vec4(${v.map(q => q.toFixed(4)).join(', ')});`).join('\n')}
${rollG('reliefLong', A)}
${rollG('reliefShort', B)}
float reliefAt(vec4 r, vec2 p, vec2 road) {
  float h = r.x * reliefLong(p) + r.y * reliefShort(p);
  if (r.z > 0.0) { float c = max(0.0, sin(road.x * ${f(COME)} + 0.8)); h += r.z * c * c * sin(road.x * ${f(WASH)} + 0.6 * sin(road.y * 2.1)); }
  if (r.w > 0.0) { float q = (abs(road.y) - ${f(RUT)}) / ${f(RUT_W)}; h -= r.w * (0.8 + 0.2 * sin(road.x * ${f(WORN)})) * exp(-q * q); }
  return h;
}`;
