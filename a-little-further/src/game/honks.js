// What answers when you use the horn. Only words: nothing is won or lost. Never the same thing twice in a row.
const PEOPLE = ['jumps, laughs, and waves.', 'honks back, without a horn.', 'salutes.', 'takes a small bow.', 'looks behind to see who you mean.', 'waves with whatever was in that hand.', 'pretends not to have jumped.',
  'gives you eight out of ten.', 'gives it a thumbs up.', 'does the horn arm back at you.', 'drops something, picks it up, waves.', 'beeps. Quite a good beep.'];
const DOG = ['Woof.', 'Woof, and then a second, better woof.', 'The dog looks at you. "Mine is louder," says the look.', 'One ear up. One ear busy.', 'The dog answers at some length.', 'A tail goes twice. That is a yes.'];
const SHEEP = ['Baa.', 'Baa? Baa.', 'One sheep looks up. It tells the others it was nothing.', 'The sheep discuss it.', 'A long, disappointed baa.', 'They are moving. They were going to anyway.', 'Meh, says one. It means it.', 'The sheep move over like a queue at a bank.'];
const COW = ['Moo.', 'A slow look. A slower moo.', 'The cow takes that as a compliment.', 'The cow goes on chewing, but faster.', 'The cow has heard better horns. The cow has better horns.'];
const TRACTOR = ['The tractor toots back. It takes a while.', 'A hand comes up out of the cab.', 'The farmer points at the road: plenty of it.', 'Toot, says the tractor. It means good morning.'];
const CAMPER = ['Two hands wave from the camper. Nobody seems to be steering.', 'The camper plays the first bit of a song on its horn.', 'Something falls over inside the camper. They wave anyway.'];
const OWN = {
  lostvan: ['Gus honks back. Mo tells him that was the wipers.'],
  boy: ['Milo falls off his wall with joy. It is a low wall.', 'Milo tells a cow about it.'], doris: ['Doris closes her eyes until you are finished.'], goat: ['The goat adds a sandwich to the toll.', 'The goat does not do noise. The goat waits.'],
  bees: ['Ansel puts one finger to his lips. So, somehow, do the bees.'], owls: ['Shh, says Sanne. Hoo, says the tree.'], twins: ['"There," says one. "He agrees with me."'], granny: ['Lotte answers. Her horn is much bigger than yours.'],
  walter: ['Walter tilts his head. "{B flat," he says. "They all are.|A flat," he says. "Mine is a B. They will get on.}"'], walter_ride: ['{Two Transalps, one note.|One cylinder calls, two answer.} Walter wipes his glasses.'], fisherman: ['Every fish in the water has now left. Piet waves anyway.'], stones: ['Ten stones wobble. Ravi does not breathe. Ten stones stay.'],
  musician: ['Juno plays it back an octave lower.'], sign: ['He turns the sign round for you. It still says SIGN.'], stargazer: ['"Sound is fine," calls Professor Lim. "It is only light I mind."'], lemonade: ['Bea notes the noise on a form.'], apples: ['The hedge jumps.'], painter: ['Odile adds a small bird, leaving.'],
};
export function answer(rng, thing, who, last) {
  const id = thing.data?.id, body = thing.kind === 'meet' ? (who.body === 'dog' ? 'dog' : who.id === 'doris' || who.id === 'goat' ? 'own' : 'people') : thing.kind;
  const name = who?.who.split(',')[0], own = OWN[id] || [];
  const list = body === 'dog' ? DOG : body === 'sheep' ? SHEEP : body === 'cow' ? COW : body === 'tractor' ? TRACTOR : body === 'camper' ? CAMPER : body === 'own' ? SHEEP.slice(0, 1) : PEOPLE.map(p => `${name} ${p}`);
  const only = body === 'own' || id === 'apples' || / and /.test(name || '');   // boxes, goats and pairs only say their own line
  const from = (own.length && (only || rng.chance(0.6)) ? own : list).filter(t => t !== last);
  return from.length && !(only && !own.length) ? { text: rng.pick(from), icon: { dog: 'dog', sheep: 'sheep', cow: 'cows', tractor: 'tractor', camper: 'camper', own: 'sheep' }[body] || 'horn' } : null;
}
