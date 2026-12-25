// The six regions as the road and ground makers see them. Owner: tracks. (Colours are in render/palettes.js.)

export const REGION_IDS = ['meadow', 'pines', 'coast', 'autumn', 'canyon', 'snow'];
export const REGION_INDEX = Object.fromEntries(REGION_IDS.map((id, i) => [id, i]));

// Half the road's width by surface, metres.
export const HALF_WIDTH = { tarmac: 3.4, gravel: 3.0, dirt: 2.6, sand: 2.6, snow: 3.2 };

// alt:   how high the road likes to be here (sea = 0)      climb: steepest long climb     grade: steepest bit anywhere
// waves: size of the rolling hills in the road, metres      roads: which surfaces suit the region (weights; the director may use it)
// off:   what you ride on beside the road                   troubles: what suits the region (ideas for the director)
// trees: { kind: weight }  density 0..1 = how full the woods are, open = how much of the land is clearing
// low:   small stuff on the ground { kind: weight }, lowDensity 0..1
// side:  what lines the road in stretches { kind: weight }
// big:   landmarks { kind: chance per 64 m chunk }
export const REGIONS = {
  meadow: {
    name: 'Green Hills', alt: 30, climb: 0.04, grade: 0.09, waves: 5.5,
    roads: { tarmac: 5, gravel: 3, dirt: 2 }, off: 'grass',
    troubles: ['potholes', 'puddles', 'sheep', 'cows', 'tractor', 'mud', 'works', 'branches', 'ford'],
    trees: { oak: 6, birch: 3, bush: 4 }, density: 0.3, open: 0.62,
    low: { flower: 5, grass: 6, bush: 0.6, rock: 0.3 }, lowDensity: 0.55,
    side: { hedge: 4, fence: 5, wall: 1.5, pole: 2 },
    big: { hay: 0.16, barn: 0.013, house: 0.012 },
  },
  pines: {
    name: 'Pine Woods', alt: 55, climb: 0.045, grade: 0.09, waves: 6,
    roads: { gravel: 5, tarmac: 3, dirt: 3 }, off: 'grass',
    troubles: ['rocks', 'branches', 'mud', 'puddles', 'potholes', 'ford'],
    trees: { pine: 12, birch: 1, deadtree: 0.4 }, density: 0.85, open: 0.36,
    low: { fern: 6, fireweed: 5, grass: 3, rock: 0.8 }, lowDensity: 0.6,
    side: { fence: 1, pole: 1.5 },
    big: { boulder: 0.12, hut: 0.012 },
  },
  coast: {
    name: 'The Coast', alt: 10, climb: 0.045, grade: 0.08, waves: 2.6,
    roads: { tarmac: 6, sand: 2, gravel: 2 }, off: 'grass',
    troubles: ['potholes', 'puddles', 'sheep', 'works', 'rocks'],
    trees: { bush: 4, pine: 1 }, density: 0.16, open: 0.7,
    low: { grass: 9, flower: 2, rock: 0.7 }, lowDensity: 0.6,
    side: { fence: 5, wall: 2, pole: 2 },
    big: { hut: 0.03, house: 0.012 },
  },
  autumn: {
    name: 'Amber Valley', alt: 38, climb: 0.045, grade: 0.09, waves: 5.5,
    roads: { tarmac: 4, gravel: 4, dirt: 3 }, off: 'grass',
    troubles: ['branches', 'puddles', 'mud', 'cows', 'tractor', 'potholes', 'ford'],
    trees: { maple: 9, birch: 4, oak: 2, bush: 1.5 }, density: 0.75, open: 0.32,
    low: { grass: 4, fern: 3, bush: 1, rock: 0.5 }, lowDensity: 0.45,
    side: { wall: 6, fence: 2, hedge: 1 },
    big: { hay: 0.05, house: 0.018, barn: 0.014, boulder: 0.04 },
  },
  canyon: {
    name: 'Red Canyon', alt: 46, climb: 0.055, grade: 0.12, waves: 5,
    roads: { dirt: 4, tarmac: 3, sand: 3, gravel: 2 }, off: 'sand',
    troubles: ['rocks', 'potholes', 'works', 'cows', 'ford'],
    trees: { bush: 5, cactus: 4, deadtree: 1 }, density: 0.2, open: 0.45,
    low: { bush: 2, grass: 3, rock: 4 }, lowDensity: 0.3,
    side: { fence: 1.5, pole: 4 },
    big: { boulder: 0.35, mesa: 0.05 },
  },
  snow: {
    name: 'High Pass', alt: 96, climb: 0.06, grade: 0.12, waves: 6,
    roads: { snow: 6, tarmac: 2, gravel: 2 }, off: 'snow',
    troubles: ['ice', 'rocks', 'branches', 'potholes'],
    trees: { pineSnow: 12, deadtree: 0.6 }, density: 0.6, open: 0.45,
    low: { rock: 2, bush: 0.4 }, lowDensity: 0.16,
    side: { snowpole: 8, fence: 1 },
    big: { boulder: 0.22, hut: 0.014 },
  },
};

// Scenery at scale 1: h = height, r = solid radius (0 = you ride through or past it), w = width or length, metres.
export const SIZES = {
  oak: { h: 8.5, r: 0.45, w: 7.5 }, birch: { h: 9, r: 0.22, w: 3.6 }, pine: { h: 13, r: 0.32, w: 4.6 },
  pineSnow: { h: 11, r: 0.32, w: 4.6 }, maple: { h: 8, r: 0.35, w: 6 }, bush: { h: 1.4, r: 0, w: 2 },
  deadtree: { h: 5.5, r: 0.25, w: 2.5 }, cactus: { h: 3, r: 0.28, w: 1.4 },
  fern: { h: 0.6, r: 0, w: 1 }, flower: { h: 0.45, r: 0, w: 1.4 }, fireweed: { h: 1.2, r: 0, w: 1.2 }, grass: { h: 0.5, r: 0, w: 1 },
  reed: { h: 1.5, r: 0, w: 1.2 },
  rock: { h: 0.5, r: 0, w: 0.9 }, stepstone: { h: 0.1, r: 0, w: 2 }, wetstone: { h: 0.55, r: 0, w: 2 }, wetboulder: { h: 0.55, r: 0.95, w: 2 }, shingle: { h: 0.1, r: 0, w: 3 },     // by a ford: 1 = the radius at the water line
  boulder: { h: 2.2, r: 1.4, w: 3 }, mesa: { h: 48, r: 27, w: 54 },
  // roadside pieces are 4 m long along their own forward direction (rot), centred; `pitch` follows the slope
  hedge: { h: 1.3, r: 0, w: 4 }, fence: { h: 1.1, r: 0, w: 4 }, wall: { h: 0.8, r: 0, w: 4 },
  pole: { h: 7, r: 0.16, w: 0.3 }, snowpole: { h: 2, r: 0, w: 0.1 }, post: { h: 0.9, r: 0, w: 0.12 },
  hay: { h: 1.3, r: 0.8, w: 1.5 }, house: { h: 6.5, r: 4.6, w: 9 }, barn: { h: 7.5, r: 6, w: 13 },
  hut: { h: 3, r: 1.9, w: 3.2 }, windmill: { h: 9, r: 2.6, w: 9 }, arrow: { h: 2, r: 0, w: 1.4 }, church: { h: 11, r: 4.4, w: 8 }, boat: { h: 1.1, r: 1.1, w: 2 }, scots: { h: 10, r: 0.35, w: 5 }, stump: { h: 0.5, r: 0, w: 0.8 },
  lighthouse: { h: 19, r: 2.6, w: 5 },
};

// Trees of an avenue, by region.
export const AVENUE = { meadow: 'birch', pines: 'pine', coast: 'birch', autumn: 'maple', canyon: 'cactus', snow: 'pineSnow' };

// Stops: size of the building (w along the road, d deep) for solids and drawing. No size = nothing solid.
export const STOPS = {
  fuel: { w: 9, d: 6, ground: 'tarmac' }, garage: { w: 12, d: 7, ground: 'tarmac' }, cafe: { w: 10, d: 6.5, ground: 'gravel' },
  market: { w: 13, d: 4, ground: 'gravel' }, camp: { w: 0, d: 0, ground: 'grass' }, view: { w: 0, d: 0, ground: 'gravel' },
};
