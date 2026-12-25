// What things are made of. Model code says g.surf('bark'); the materials turn the number into bumps, roughness and light.
// layer = layer in the detail texture array (textures.js), m = metres one tile covers, bump = strength of the relief,
// rough / metal = how it reflects, soft = light that shines through (leaves, cloth). Only graphics changes this table; ask for a new kind.
export const SURF = {
  plain:   { m: 1.0, bump: 0.25, rough: 0.85, metal: 0, soft: 0 },
  bark:    { m: 0.9, bump: 1.0,  rough: 0.95, metal: 0, soft: 0 },
  leaf:    { m: 1.4, bump: 1.0,  rough: 0.75, metal: 0, soft: 0.6 },
  needle:  { m: 1.2, bump: 1.0,  rough: 0.85, metal: 0, soft: 0.35 },
  grass:   { m: 1.2, bump: 0.6,  rough: 0.85, metal: 0, soft: 0.5 },
  wood:    { m: 0.8, bump: 0.7,  rough: 0.8,  metal: 0, soft: 0 },       // beams, posts, sawn wood
  planks:  { m: 1.2, bump: 1.0,  rough: 0.8,  metal: 0, soft: 0 },       // boards next to each other
  stone:   { m: 1.4, bump: 1.0,  rough: 0.9,  metal: 0, soft: 0 },       // stacked stones: walls, chimneys
  rock:    { m: 2.6, bump: 1.0,  rough: 0.92, metal: 0, soft: 0 },       // natural rock: boulders, cliffs, mesas
  plaster: { m: 1.6, bump: 0.5,  rough: 0.95, metal: 0, soft: 0 },
  brick:   { m: 1.0, bump: 0.9,  rough: 0.9,  metal: 0, soft: 0 },
  tile:    { m: 1.1, bump: 1.0,  rough: 0.7,  metal: 0, soft: 0 },       // roof tiles, shingles
  paint:   { m: 1.5, bump: 0.2,  rough: 0.38, metal: 0, soft: 0 },       // painted metal: vans, pumps, tractors, signs
  metal:   { m: 0.7, bump: 0.35, rough: 0.35, metal: 1, soft: 0 },
  rust:    { m: 0.8, bump: 0.8,  rough: 0.85, metal: 0.35, soft: 0 },
  cloth:   { m: 0.4, bump: 0.6,  rough: 0.95, metal: 0, soft: 0.25 },
  wool:    { m: 0.35, bump: 1.0, rough: 1.0,  metal: 0, soft: 0.2 },
  skin:    { m: 0.5, bump: 0.15, rough: 0.65, metal: 0, soft: 0.2 },
  leather: { m: 0.3, bump: 0.5,  rough: 0.6,  metal: 0, soft: 0 },
  rubber:  { m: 0.3, bump: 0.5,  rough: 0.85, metal: 0, soft: 0 },
  glass:   { m: 1.0, bump: 0.05, rough: 0.08, metal: 0, soft: 0 },
  straw:   { m: 0.6, bump: 1.0,  rough: 0.95, metal: 0, soft: 0.2 },
  snow:    { m: 2.0, bump: 0.6,  rough: 0.7,  metal: 0, soft: 0.3 },
  sand:    { m: 2.4, bump: 0.7,  rough: 0.95, metal: 0, soft: 0 },
  soil:    { m: 1.8, bump: 0.9,  rough: 0.95, metal: 0, soft: 0 },
  gravel:  { m: 0.9, bump: 1.0,  rough: 0.92, metal: 0, soft: 0 },
  asphalt: { m: 1.2, bump: 0.7,  rough: 0.88, metal: 0, soft: 0 },
};
export const SURF_NAMES = Object.keys(SURF);
SURF_NAMES.forEach((k, i) => { SURF[k].layer = i; });
export const surfId = name => { const s = SURF[name]; if (!s) throw new Error('unknown surface ' + name); return s.layer; };
