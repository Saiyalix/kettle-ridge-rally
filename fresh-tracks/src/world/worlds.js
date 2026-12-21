// The four settings ("worlds") the player picks before a track is made.
// Shared file, split by kind of change (see src/README.md):
//   name, tagline, accent      -> ui
//   gravity, bikes             -> physics (which bikes fit is a producer/owner call)
//   track, scenery, trackside  -> tracks   (how tracks are made: shape, size, surfaces, jumps, what stands where)
//   look                       -> graphics (sky, light, fog, colours, weather)
//   sound                      -> sound
// Plain data only: this file is imported by the game and by the Node tests (no three.js here).

export const WORLD_ORDER = ['snow', 'neon', 'desert', 'mars'];

export const WORLDS = {
  snow: {
    id: 'snow', letter: 'S', name: 'Winter Peaks', short: 'Snow',
    tagline: 'Packed snow, ice patches and pine forest. Grip is a gift.',
    accent: '#8fd3ff',
    gravity: 14,                                   // m/s². Arcade: a bit more than real so jumps feel snappy
    bikes: ['frost', 'powder'],
    track: {
      kind: 'circuit',                             // straights joined by corners of many sizes
      length: [1150, 1600],                        // metres per lap
      width: 11, runoff: 4.5,                      // road width; drivable shoulder each side before the barrier
      points: [7, 11], wiggle: 0.5, stretch: 0.3,  // corners; chance of a dent (hairpin pair) per edge; how oval
      cornerR: [15, 75], minRadius: 14, smooth: 3, // corner radius range (most are tight), tightest allowed, softening
      hills: 9, maxGrade: 0.11,                    // height swing (m) and steepest slope (11 %)
      jumps: [0, 2], jumpH: [1.4, 2.1], jumpSlope: 0.24,
      main: 'packed',
      patches: [{ surface: 'ice', count: [2, 4], len: [30, 70] }],
      offroad: 'powder',
      // point to point: a mountain pass. chance = how often "Mix" picks it; climb = metres up (+) or down (-)
      p2p: { chance: 0.5, length: [1700, 2400], straight: [25, 120], corner: [0.4, 2.3], switchbacks: 0.14, wander: 1.25, climb: [-60, 90] },
    },
    scenery: [
      { type: 'pine', count: 900, near: 3, far: 330, clump: 0.6 },
      { type: 'rock', count: 110, near: 2, far: 260, clump: 0.2 },
      { type: 'cabin', count: 6, near: 12, far: 140, clump: 0 },
      { type: 'snowman', count: 5, near: 2, far: 22, clump: 0 },
    ],
    trackside: { post: 'pole', spacing: 14 },
    look: {
      sky: { top: 0x5f93d6, horizon: 0xdce8f4, bottom: 0xeef3f8 },
      sun: { color: 0xfff0dc, intensity: 2.3, dir: [-0.55, 0.42, -0.35] },
      hemi: { sky: 0xcfe2ff, ground: 0xe6edf5, intensity: 1.15 },
      fog: { color: 0xd7e3ef, near: 140, far: 950 },
      ground: [0xf5f8fc, 0xe3eaf2, 0xc9d5e2, 0x8e9aa8],   // fresh snow, shade, blue shadow, rock
      road: { base: '#a9b6c6', dark: '#92a0b2', mark: '#f4f8fc', edge: '#ff7a2f' },
      shoulder: 0xeef3f8,
      patch: { ice: 0x9fd2f0 },
      barrier: 'snowbank', exposure: 1.0, weather: 'snow',
    },
    sound: { wind: 0.65, ambience: 'mountain' },
  },

  neon: {
    id: 'neon', letter: 'N', name: 'Neon City', short: 'City',
    tagline: 'Night streets, walls close, lights everywhere. Pure speed.',
    accent: '#ff3fbf',
    gravity: 14,
    bikes: ['blade', 'glitch'],
    track: {
      kind: 'grid',                                // streets on a city grid: long straights, square corners
      cell: 72, cells: [7, 12],                    // block size (m) and how many blocks the loop wraps
      length: [950, 1650],
      width: 13, runoff: 1.5,
      cornerR: [13, 26], minRadius: 12, smooth: 1,
      hills: 0, maxGrade: 0.09,
      overpass: 0.65, overpassH: [5, 7.5],         // chance of a raised section, and its height
      jumps: [0, 1], jumpH: [1.2, 1.7], jumpSlope: 0.22,
      main: 'asphalt',
      patches: [{ surface: 'wet', count: [1, 3], len: [25, 55] }],
      offroad: 'sidewalk',
      p2p: { chance: 0.4, length: [1500, 2300] },   // a sprint along the streets
    },
    scenery: [
      { type: 'billboard', count: 16, near: 9, far: 60, clump: 0 },
    ],
    trackside: { post: 'lamp', spacing: 30 },
    look: {
      night: true,
      sky: { top: 0x05030f, horizon: 0x40124f, bottom: 0x0a0614 },
      sun: { color: 0x9a8cff, intensity: 0.55, dir: [0.3, 0.6, 0.2] },
      hemi: { sky: 0x6a55b8, ground: 0x1c1830, intensity: 1.1 },
      fog: { color: 0x1d0b30, near: 70, far: 700 },
      neon: [0xff2fb3, 0x20e3ff, 0xffd23f, 0x7cff6b, 0xa45cff],
      ground: [0x15131c, 0x1b1824, 0x22202c, 0x2a2734],
      road: { base: '#3a3846', dark: '#2c2a36', mark: '#e9f6ff', edge: '#20e3ff' },
      shoulder: 0x3a3844,
      patch: { wet: 0x101826 },
      barrier: 'neonwall', exposure: 1.05, weather: 'none',
    },
    sound: { wind: 0.35, ambience: 'city' },
  },

  desert: {
    id: 'desert', letter: 'D', name: 'Desert Raid', short: 'Desert',
    tagline: 'Wide sandy pistes, dunes and big jumps. Rally raid country.',
    accent: '#ffa244',
    gravity: 14,
    bikes: ['sahra', 'viper'],
    track: {
      kind: 'circuit',
      length: [1300, 1900],
      width: 14, runoff: 7,
      points: [6, 9], wiggle: 0.3, stretch: 0.4,
      cornerR: [22, 150], minRadius: 18, smooth: 3,
      hills: 7, maxGrade: 0.10, dunes: 0.9,        // dunes: small rolling humps on top of the hills (m)
      jumps: [1, 3], jumpH: [1.6, 2.5], jumpSlope: 0.24,
      main: 'hardpack',
      patches: [{ surface: 'sand', count: [2, 4], len: [40, 100] }, { surface: 'rock', count: [0, 2], len: [30, 60] }],
      offroad: 'dune',
      p2p: { chance: 0.6, length: [2000, 2800], straight: [45, 190], corner: [0.35, 1.9], switchbacks: 0, wander: 1.1, climb: [-25, 25] },
    },
    scenery: [
      { type: 'rock', count: 150, near: 3, far: 300, clump: 0.4 },
      { type: 'bush', count: 220, near: 2, far: 260, clump: 0.5 },
      { type: 'cactus', count: 80, near: 4, far: 240, clump: 0.3 },
      { type: 'mesa', count: 12, near: 260, far: 900, clump: 0 },
      { type: 'palm', count: 9, near: 14, far: 90, clump: 0.9 },
    ],
    trackside: { post: 'stake', spacing: 10 },
    look: {
      sky: { top: 0x3478cc, horizon: 0xf0d2a0, bottom: 0xe4bd86 },
      sun: { color: 0xfff1d6, intensity: 3.0, dir: [0.45, 0.75, 0.3] },
      hemi: { sky: 0xbcd6f6, ground: 0xd6a668, intensity: 1.0 },
      fog: { color: 0xe8cf9f, near: 160, far: 1200 },
      ground: [0xe7c07f, 0xd8a663, 0xbf8a4e, 0x8f5f37],
      road: { base: '#ad8152', dark: '#946a40', mark: '#f2dcb0', edge: '#e04a2a' },
      shoulder: 0xe0b878,
      patch: { sand: 0xedc98b, rock: 0x9c7a5a },
      barrier: 'tape', exposure: 1.0, weather: 'dust',
    },
    sound: { wind: 0.55, ambience: 'desert' },
  },

  mars: {
    id: 'mars', letter: 'M', name: 'Mars Base', short: 'Mars',
    tagline: 'Low gravity, red dust, craters. Hold on for huge air.',
    accent: '#ff6a3d',
    gravity: 6,                                    // less than half of the others: long, floaty jumps
    bikes: ['ares', 'phobos'],
    track: {
      kind: 'circuit',
      length: [1300, 1900],
      width: 14, runoff: 7,
      points: [7, 10], wiggle: 0.35, stretch: 0.3,
      cornerR: [17, 110], minRadius: 16, smooth: 3,
      hills: 10, maxGrade: 0.12,
      jumps: [2, 4], jumpH: [1.1, 1.8], jumpSlope: 0.17,
      main: 'regolith',
      patches: [{ surface: 'basalt', count: [1, 3], len: [40, 90] }, { surface: 'dust', count: [1, 3], len: [30, 70] }],
      offroad: 'loose',
      p2p: { chance: 0.45, length: [1800, 2600], straight: [40, 200], corner: [0.35, 2.0], switchbacks: 0, wander: 1.3, climb: [-50, 50] },
    },
    scenery: [
      { type: 'boulder', count: 230, near: 3, far: 320, clump: 0.4 },
      { type: 'dome', count: 5, near: 25, far: 160, clump: 0 },
      { type: 'antenna', count: 6, near: 15, far: 180, clump: 0 },
      { type: 'panel', count: 14, near: 12, far: 120, clump: 0.7 },
      { type: 'rocket', count: 1, near: 40, far: 90, clump: 0 },
    ],
    trackside: { post: 'beacon', spacing: 16 },
    look: {
      sky: { top: 0x7c4a3a, horizon: 0xe6ab7c, bottom: 0xc27a50 },
      sun: { color: 0xffe6cc, intensity: 2.4, dir: [-0.35, 0.5, 0.45] },
      hemi: { sky: 0xeab693, ground: 0x7a3a22, intensity: 0.95 },
      fog: { color: 0xd89a70, near: 140, far: 1050 },
      ground: [0xc0603a, 0xa44f2e, 0x8a4128, 0x4e3029],
      road: { base: '#86452e', dark: '#6e3624', mark: '#f0c9a8', edge: '#ffb640' },
      shoulder: 0xb4583a,
      patch: { basalt: 0x5a3a33, dust: 0xd28058 },
      barrier: 'rail', exposure: 1.0, weather: 'motes', moons: true,
    },
    sound: { wind: 0.3, ambience: 'mars' },
  },
};
