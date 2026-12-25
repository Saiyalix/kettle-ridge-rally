// The list of all scenery: which shapes each kind has. The shapes themselves: plants.js, stones.js, buildings.js. Owner: tracks.
// 1 unit = 1 metre, standing on y = 0, front = +z. Leaves and rock use tag 1 so each region (and each tree) can have its own colour.
import { Geo, bakeShade, make } from './geo.js';
import * as P from './plants.js';
import * as S from './stones.js';
import * as B from './buildings.js';

export const geometryOf = (fn, shade = true) => make(fn, shade);
// The same in two pieces of work, so a big shape never holds up a frame: raw = rawOf(fn); later finish(raw)
export const rawOf = fn => { const g = new Geo(); fn(g); return g; }, finish = (g, shade = true) => { if (shade) bakeShade(g.p, g.n, g.s); return g.build(); };
export { cottage, windowAt, sails, doorAt, tiledRoof } from './buildings.js';

// kind: { near(g), mid(g), far(g), mat, + options }. mid or far may be null (the step before it is used, or nothing).
//   dot = the simplest shape, for hundreds of trees in the distance
//   dark = simple shape for the shadow (default: the far one, a little smaller; buildings: the middle one)
//   small: a patch on the ground: only near the camera, no shadow.   big: a landmark: stays detailed further away.   cast: false = no shadow
//   along: drawn along x here, but it lies along its own forward direction in the world
const four = (f, ...a) => ({ ...three(f, ...a), dark: g => f(g, 3, ...a) });     // dark = the simple shape that throws the shadow
const three = (f, ...a) => ({ near: g => f(g, 0, ...a), mid: g => f(g, 1, ...a), far: g => f(g, 2, ...a) });
const two = (f, ...a) => ({ near: g => f(g, 0, ...a), mid: g => f(g, 1, ...a), far: null });
const plant = (k, o) => ({ ...k, mat: 'plant', ...o }), solid = (k, o) => ({ ...k, mat: 'solid', ...o }), patch = (k, o) => ({ ...k, mat: 'grass', small: true, cast: false, ...o });
const turned = k => { for (const l of ['near', 'mid', 'far']) if (k[l]) { const f = k[l]; k[l] = g => g.in(0, 0, 0, Math.PI / 2, () => f(g)); } return k; };

const OAK = { h: 8.6, r: 3.4, trunk: 0.37 }, MAPLE = { h: 7.8, r: 3.05, trunk: 0.32, bark: '#5f4838', flat: 0.94 }, ARM = [[0.3, 1.35, 1.35, 0.95], [3.3, 1.85, 0.95, 0.9]], ARM2 = [[1.2, 1.7, 0.8, 0.85], [2.9, 1.1, 1.7, 1.0], [5.1, 2.1, 0.7, 0.8]];
const firDot = g => P.firDot(g, { h: 13, r: 2.65 }), firSnowDot = g => P.firDot(g, { h: 12.5, r: 2.75, snow: true });
const oakDot = g => P.dot(g, { ...OAK, seed: 3 }), mapleDot = g => P.dot(g, { ...MAPLE, seed: 21 });
export const KINDS = {
  oak: plant(four(P.broad, { ...OAK, seed: 3 }), { dot: oakDot }), oak2: plant(four(P.broad, { ...OAK, h: 8.2, r: 3.6, seed: 16, ring: 6 }), { dot: oakDot }),
  birch: plant(three(P.birch, 9), { dot: P.birchDot }), birch2: plant(three(P.birch, 4), { dot: P.birchDot }),
  maple: plant(four(P.broad, { ...MAPLE, seed: 21, ring: 4 }), { dot: mapleDot }), maple2: plant(four(P.broad, { ...MAPLE, h: 8.1, r: 2.9, seed: 33, ring: 5, low: 2 }), { dot: mapleDot }),
  pine: plant(three(P.fir, { h: 13, r: 2.75, seed: 1 }), { dot: firDot }), pine2: plant(three(P.fir, { h: 13, r: 2.5, seed: 7, tiers: 8 }), { dot: firDot }),
  pineSnow: plant(three(P.fir, { h: 12.5, r: 2.85, seed: 1, snow: true, tiers: 8 }), { dot: firSnowDot }), pineSnow2: plant(three(P.fir, { h: 12.5, r: 2.6, seed: 7, snow: true, tiers: 7 }), { dot: firSnowDot }),
  scots: plant(three(P.scots, 2)), scots2: plant(three(P.scots, 6)),
  bush: plant(three(P.bush, 4)), bush2: plant(three(P.bush, 11)), hedge: turned(plant(two(P.hedge))),
  deadtree: solid(three(P.deadtree, 1)), cactus: solid(three(P.cactus, ARM)), cactus2: solid(three(P.cactus, ARM2)), stump: solid(two(P.stump), { small: true }),
  grass: patch(two(P.grass)), flower: patch(two(P.flower, 0)), flower2: patch(two(P.flower, 1)), fireweed: patch(two(P.fireweed)), fern: patch(two(P.fern)), reed: patch(two(P.reed)),
  rock: solid(three(S.stone, null)), rockMoss: solid(three(S.stone, 'moss')), rockSnow: solid(three(S.stone, 'snow')),
  boulder: solid(three(S.boulder, null)), boulderMoss: solid(three(S.boulder, 'moss')), boulderSnow: solid(three(S.boulder, 'snow')),
  wetstone: solid(two(S.wetstone, 4), { small: true }), wetboulder: solid(two(S.wetstone, 12)), stepstone: solid(two(S.stepstone), { small: true }), shingle: solid(two(S.shingle), { small: true }),
  mesa: solid({ near: g => S.mesa(g, 0), mid: null, far: g => S.mesa(g, 1) }, { big: true }), arch: solid({ near: g => S.arch(g, 0), mid: null, far: g => S.arch(g, 1) }, { big: true }),
  wall: turned(solid(two(S.wall))), fence: turned(solid(three(B.fence))),
  pole: solid(three(B.pole)), wires: solid({ near: B.wires, mid: null, far: null }, { cast: false, big: true }), snowpole: { ...two(B.snowpole), mat: 'sign' }, post: { ...two(B.post), mat: 'sign', small: true },
  hay: solid(three(B.hay)), hut: solid(two(B.hut, false)), hutSnow: solid(two(B.hut, true)), boat: solid(two(B.boat)),
  house: solid(three(B.house, 'plain'), { big: true }), houseTimber: solid(three(B.house, 'timber'), { big: true }), houseLog: solid(three(B.house, 'log'), { big: true }), houseSnow: solid(three(B.house, 'snow'), { big: true }),
  barn: solid(two(B.barn, false), { big: true }), barnSnow: solid(two(B.barn, true), { big: true }), church: solid(three(B.church, false), { big: true }), churchSnow: solid(three(B.church, true), { big: true }),
  lighthouse: solid(three(B.lighthouse), { big: true }), windmill: solid(three(B.windmill), { big: true }),
  arrow: { near: B.bendSign, mid: null, far: null, mat: 'sign', sign: true },
};
// The cover of the ground: many small patches beside the road (scenery.js places them, world/cover.js says where).
const edge = i => Object.fromEntries(Object.entries(S.EDGE).map(([k, f]) => [k, f[i]]));
export const COVER = { ...P.cover, pebbles: S.pebbles, ...edge(0) };
// The same from about 15 metres on.
export const COVER2 = { ...COVER, turf: P.sparse(P.cover.turf, 3), lush: P.sparse(P.cover.lush, 3), tall: P.sparse(P.cover.tall, 3), dry: P.sparse(P.cover.dry, 2), ...edge(1) };

// Which version of a kind stands here: h = a number 0..1 that belongs to this spot.
const TOPS = { meadow: 'Moss', pines: 'Moss', autumn: 'Moss', snow: 'Snow' };
export function versionOf(kind, region, h) {
  switch (kind) {
    case 'oak': case 'birch': case 'maple': case 'pine': case 'pineSnow': case 'scots': case 'bush': case 'cactus': case 'flower': return h < 0.5 ? kind : kind + '2';
    case 'rock': case 'boulder': return kind + (TOPS[region] || '');
    case 'barn': case 'hut': case 'church': return region === 'snow' ? kind + 'Snow' : kind;
    case 'house': return region === 'snow' ? 'houseSnow' : region === 'pines' ? 'houseLog' : region === 'autumn' || (region === 'meadow' && h < 0.4) ? 'houseTimber' : 'house';
    default: return kind;
  }
}
