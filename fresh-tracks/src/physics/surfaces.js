// What each ground surface does to a bike. Owner: physics.
// grip:  multiplies the bike's grip (1 = best asphalt).        higher = corners harder, slides less
// top:   multiplies the bike's top speed (and pull) on it.     lower  = slower ground (deep snow, deep sand)
// drag:  extra slowing, per second, as a share of speed.        higher = bogs the bike down
// loose: the rear steps out more easily (drift bikes love it).
// spray: which particles fly up (graphics) and which tyre sound plays (sound).
// Colours of surfaces are graphics' business: see each world's look.patch in src/world/worlds.js.

export const SURFACES = {
  // Winter Peaks
  packed:   { name: 'Packed snow', grip: 0.82, top: 0.98, drag: 0.00, loose: true,  spray: 'snow' },
  ice:      { name: 'Ice',         grip: 0.56, top: 1.00, drag: 0.00, loose: true,  spray: 'ice' },
  powder:   { name: 'Deep snow',   grip: 0.64, top: 0.56, drag: 0.45, loose: true,  spray: 'snow' },
  // Neon City
  asphalt:  { name: 'Asphalt',     grip: 1.00, top: 1.00, drag: 0.00, loose: false, spray: 'none' },
  wet:      { name: 'Wet asphalt', grip: 0.78, top: 1.00, drag: 0.00, loose: false, spray: 'water' },
  sidewalk: { name: 'Pavement',    grip: 0.90, top: 0.78, drag: 0.10, loose: false, spray: 'none' },
  // Desert Raid
  hardpack: { name: 'Hardpack',    grip: 0.86, top: 1.00, drag: 0.00, loose: true,  spray: 'sand' },
  sand:     { name: 'Soft sand',   grip: 0.72, top: 0.84, drag: 0.12, loose: true,  spray: 'sand' },
  rock:     { name: 'Rock slab',   grip: 0.95, top: 1.00, drag: 0.00, loose: false, spray: 'dust' },
  dune:     { name: 'Deep sand',   grip: 0.62, top: 0.56, drag: 0.40, loose: true,  spray: 'sand' },
  // Mars Base
  regolith: { name: 'Regolith',    grip: 0.80, top: 1.00, drag: 0.00, loose: true,  spray: 'mars' },
  basalt:   { name: 'Basalt',      grip: 0.94, top: 1.00, drag: 0.00, loose: false, spray: 'dust' },
  dust:     { name: 'Fine dust',   grip: 0.64, top: 0.93, drag: 0.04, loose: true,  spray: 'mars' },
  loose:    { name: 'Loose rock',  grip: 0.60, top: 0.56, drag: 0.40, loose: true,  spray: 'mars' },
};
