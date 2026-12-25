// The two bikes you can ride. One list for everybody: physics reads `ride`, sound `voice`, the models `model`, screens and stories the words.
// Different, not better: the Transalp is calm, planted and goes further on a tank; the CRF is light, quick to lean and floats over rough ground.
// Owners: numbers in `ride` = physics, words = gameplay. Keep ids: they are in people's saves.
export const BIKES = [
  { id: 'transalp', name: 'Transalp', full: 'Honda XL650V Transalp', year: 2006, plate: 'XL 650-V', color: '#d9c39c', accent: '#1c5a40', model: 'transalp', voice: 'vtwin',
    line: 'Calm and planted. Happy all day long.',
    ride: { wheelbase: 1.505, wheelF: 0.335, wheelR: 0.32, travelF: 0.20, travelR: 0.17, mass: 1, flick: 1, top: 1, pull: 1, soak: 1, tank: 1 } },
  { id: 'crf', name: 'CRF', full: 'Honda CRF300L', year: 2024, plate: 'CRF 300L', color: '#8d9192', accent: '#e8641b', model: 'crf', voice: 'single',
    line: 'Light and springy. Loves a bad road.',
    ride: { wheelbase: 1.455, wheelF: 0.347, wheelR: 0.325, travelF: 0.26, travelR: 0.26, mass: 0.7, flick: 1.25, top: 0.93, pull: 0.97, soak: 1.5, tank: 0.92 } },
];
export const BIKE = Object.fromEntries(BIKES.map(b => [b.id, b]));
export const bikeOf = id => BIKE[id] || BIKES[0];
