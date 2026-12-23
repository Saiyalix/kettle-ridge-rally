// Small deliveries: carry something to the next stop of a kind. No deadlines.
import { STOP } from './words.js';

// to: stop kind. fragile: a knock costs 2 coins of the pay, a fall 8 (never below half).
export const JOBS = [
  { id: 'cake', what: 'a birthday cake', to: 'camp', pay: 34, fragile: true, icon: 'cake', ask: 'It is for my brother. He is camping, and forty.', done: 'The cake is a little to the left of where it started. The brother says that is how he likes it.' },
  { id: 'coil', what: 'an ignition coil', to: 'garage', pay: 26, icon: 'tools', ask: 'Any garage. They are all waiting for one of these.', done: 'The mechanic holds the coil up to the light like a jewel.' },
  { id: 'jam', what: 'twelve jars of jam', to: 'market', pay: 34, fragile: true, icon: 'jam', ask: 'Plum. Mostly. The labels are a guess.', done: 'The jam goes on a table and four jars are sold before you have your gloves off.' },
  { id: 'beans', what: 'a sack of coffee', to: 'cafe', pay: 26, icon: 'cup', ask: 'Any café. If they are out, they will hug you. Be ready for that.', done: 'They were out. They hug you.' },
  { id: 'glasses', what: 'a pair of binoculars', to: 'view', pay: 28, icon: 'view', ask: 'My sister counts birds at the viewpoints. She has been guessing.', done: 'The sister looks through them for a long time. "Eleven," she says. "Not four."' },
  { id: 'radio', what: 'a mended radio', to: 'camp', pay: 28, fragile: true, icon: 'radio', ask: 'Only gets one station. Luckily it is a good one.', done: 'Someone turns it on. The one station is playing accordion. The whole camp taps along.' },
  { id: 'lamp', what: 'a hideous lamp', to: 'market', pay: 30, icon: 'light', ask: 'My aunt gave it to me. Please make it go away.', done: 'It sells at once. The buyer has an aunt too, and a plan.' },
  { id: 'soup', what: 'a pan of soup', to: 'garage', pay: 30, fragile: true, icon: 'soup', ask: 'My husband is under a truck somewhere up the road. He forgets lunch.', done: 'A hand comes out from under a truck. You put a spoon in it.' },
  { id: 'signs', what: 'a new price board', to: 'fuel', pay: 24, icon: 'sign', ask: 'The old one fell on a goose. The goose is fine.', done: 'They hang it up straight away. The nine is upside down, so now it is a six. Good day for petrol.' },
  { id: 'scarf', what: 'a very long scarf', to: 'view', pay: 26, icon: 'gift', ask: 'There is a woman who sells tickets up there. It is windy. I knit when I worry.', done: 'She winds it round four times and there is still enough for you to sit on.' },
  { id: 'cards', what: 'a pack of cards', to: 'cafe', pay: 24, icon: 'cards', ask: 'They have been playing with 51 for years. I found the seven.', done: 'The seven of clubs is welcomed home. Somebody has to be told they never won in 2009.' },
  { id: 'seeds', what: 'a tray of seedlings', to: 'camp', pay: 30, fragile: true, icon: 'leaf', ask: 'Tomatoes, for the camp garden. Do not lean too far. They get ideas.', done: 'All the seedlings now lean slightly right, like you do. They are planted anyway.' },
  // only through people you meet
  { id: 'letter', special: true, what: "Agnes's letter", to: 'cafe', pay: 22, icon: 'letter', done: 'The woman at the corner table reads it twice, laughs once, and asks for paper. "Forty years," she says. "And she still thinks it was me who sank the boat."', card: 'letter', moment: 'You carried a letter that had waited forty years.' },
  { id: 'rings', special: true, what: 'two wedding rings', to: 'camp', pay: 45, icon: 'ring', done: 'Everybody at the camp is in good shoes and looking at the road. A cheer goes up. You are given cake before anyone is married.', card: 'wedding', moment: 'You brought the rings, and stayed for the cake.' },
  { id: 'buns', special: true, what: 'forty warm buns', to: 'market', pay: 32, fragile: true, icon: 'bun', done: 'You are followed the last hundred metres by people who smelled the buns. The baker\'s cousin counts thirty-nine and says nothing.' },
  { id: 'stones', special: true, what: 'a bag of labelled rocks', to: 'view', pay: 34, icon: 'rock', done: 'A second geologist opens the bag and gasps at one. It looks like the others. You nod.' },
];
export const JOB = Object.fromEntries(JOBS.map(j => [j.id, j]));

export function makeJob(id, trip) {
  const j = JOB[id];
  return { id, what: j.what, to: j.to, icon: j.icon, pay: Math.round(j.pay * (1 + Math.min(trip.depth, 25) * 0.02)), fragile: !!j.fragile, lost: 0, text: `Bring ${j.what} to ${toKind(j.to)}` };
}
export const toKind = k => ({ fuel: 'a petrol station', garage: 'a garage', cafe: 'a café', market: 'a market', camp: 'a camp', view: 'a viewpoint' })[k] || STOP[k];
export function offerJob(rng, trip, stopKind) {    // one you do not already carry, not for the kind of stop you are at
  const list = JOBS.filter(j => !j.special && j.to !== stopKind && !trip.jobs.some(x => x.id === j.id) && !trip.doneJobs.includes(j.id));
  return list.length ? rng.pick(list).id : null;
}
