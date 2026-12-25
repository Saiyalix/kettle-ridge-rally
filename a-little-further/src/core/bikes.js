// The two bikes you can ride. One list for everybody: physics reads `ride`, sound `voice`, the models `model`, screens and stories the words.
// Different, not better: the Transalp is calm, planted and goes further on a tank; the CRF is light, quick to lean and floats over rough ground.
// ride: travel = how far a spring goes in all, m; stroke = the part below normal height (forkF * strokeF = metres the fork is in); damp = in and out;
//   dive, hug (holds on over crests), flick (how quickly it leans), top, pull, rough (speed lost on rough ground), dance (tail) = times the common value;
//   gripHard, gripSoft; sink = how much of the pace soft ground takes. mass, soak, tank: for sound, models and stories.
// Owners: numbers in `ride` = physics, words = gameplay. Keep ids: they are in people's saves.
export const BIKES = [
  { id: 'transalp', name: 'Transalp', full: 'Honda XL650V Transalp', year: 2006, plate: 'XL 650-V', color: '#d9c39c', accent: '#1c5a40', model: 'transalp', voice: 'vtwin',
    line: 'Calm and planted. Happy all day long.',
    ride: { wheelbase: 1.505, wheelF: 0.335, wheelR: 0.32, travelF: 0.20, travelR: 0.17, strokeF: 0.115, strokeR: 0.095, dampIn: 0.38, dampOut: 0.72, dive: 1, hug: 1,
      flick: 1, top: 1, pull: 1, gripHard: 1, gripSoft: 1, sink: 1, rough: 1, dance: 1, mass: 1, soak: 1, tank: 1 } },
  { id: 'crf', name: 'CRF', full: 'Honda CRF300L', year: 2024, plate: 'CRF 300L', color: '#8d9192', accent: '#e8641b', model: 'crf', voice: 'single',
    line: 'Light and springy. Loves a bad road.',
    ride: { wheelbase: 1.455, wheelF: 0.347, wheelR: 0.325, travelF: 0.26, travelR: 0.26, strokeF: 0.155, strokeR: 0.155, dampIn: 0.30, dampOut: 0.62, dive: 0.75, hug: 0.55,
      flick: 1.25, top: 0.95, pull: 0.98, gripHard: 0.98, gripSoft: 1.05, sink: 0.5, rough: 0.4, dance: 1.25, mass: 0.7, soak: 1.5, tank: 0.92 } },
];
export const BIKE = Object.fromEntries(BIKES.map(b => [b.id, b]));
export const bikeOf = id => BIKE[id] || BIKES[0];
