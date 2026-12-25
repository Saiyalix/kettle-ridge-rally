// What stays after a trip: postcards, kilometres, packs and jackets. Unlocks are for variety, not power.
import { PACKS } from './parts.js';
import { BIKE, BIKES, bikeOf } from '../core/bikes.js';

const C = (id, title, line, group) => ({ id, title, line, group });
export const POSTCARDS = [
  C('meadow_day', 'Green Hills', 'Hedges, clover, and one cow that would not move.', 'places'),
  C('meadow_golden', 'Green Hills, late light', 'Every blade of grass had its own shadow.', 'places'),
  C('meadow_night', 'Green Hills at night', 'Crickets, and somewhere a gate.', 'places'),
  C('pines_day', 'Pine Woods', 'It smells like this picture, but better.', 'places'),
  C('pines_golden', 'Pine Woods, late light', 'The sun came through in stripes. We rode over all of them.', 'places'),
  C('pines_night', 'Pine Woods at night', 'Very dark. Very quiet. Very many trees, we think.', 'places'),
  C('coast_day', 'The Coast', 'Salt on the visor, sand in the sandwich.', 'places'),
  C('coast_golden', 'The Coast, late light', 'The sea did the whole sky again, upside down.', 'places'),
  C('coast_night', 'The Coast at night', 'The lighthouse looked at us every nine seconds.', 'places'),
  C('autumn_day', 'Amber Valley', 'Leaves came down like they had all heard the same joke.', 'places'),
  C('autumn_golden', 'Amber Valley, late light', 'Gold on gold. The camera thought it was broken.', 'places'),
  C('autumn_night', 'Amber Valley at night', 'Woodsmoke, and an apple somebody left on a wall.', 'places'),
  C('canyon_day', 'Red Canyon', 'We said "hello". It said "hello" for quite some time.', 'places'),
  C('canyon_golden', 'Red Canyon, late light', 'The rocks kept the sun a bit longer than they were meant to.', 'places'),
  C('canyon_night', 'Red Canyon at night', 'The road was still warm. We sat on it.', 'places'),
  C('snow_day', 'High Pass', 'Two gloves on each hand and worth it.', 'places'),
  C('snow_golden', 'High Pass, late light', 'Pink snow. Nobody at home will believe the pink.', 'places'),
  C('snow_night', 'High Pass at night', 'So quiet you could hear the snow decide.', 'places'),
  C('stop_fuel', 'Two pumps and a bench', 'Best view of any petrol station with no view.', 'stops'),
  C('stop_garage', 'A good garage', 'They hummed while they worked. That is how you know.', 'stops'),
  C('stop_cafe', 'A window seat', 'The bike outside, the pie inside, me in between.', 'stops'),
  C('stop_market', 'Market day', 'Went for a bolt. Came back with a lamp.', 'stops'),
  C('stop_camp', 'Camp', 'Slept like a stone, on several stones.', 'stops'),
  C('stop_view', 'The view', 'You had to be there. We were.', 'stops'),
  C('km5', '5 kilometres', 'Far enough that going back would also be a trip.', 'distance'),
  C('km10', '10 kilometres', 'The bike has found its rhythm. So has the rattle.', 'distance'),
  C('km15', '15 kilometres', 'Nobody here knows our street.', 'distance'),
  C('km20', '20 kilometres', 'The bread is called something else now.', 'distance'),
  C('km30', '30 kilometres', 'We have stopped saying "nearly there". We do not know where there is.', 'distance'),
  C('km40', '40 kilometres', 'Someone asked where we are from. We had to think.', 'distance'),
  C('km50', '50 kilometres', 'Half a hundred. The bike got a wash and a kind word.', 'distance'),
  C('km75', '75 kilometres', 'We are the people that other people meet on the road.', 'distance'),
  C('km100', '100 kilometres', 'A little further. And then a little further.', 'distance'),
  C('mika', 'The blue helmet', 'It says half full. It has said half full since March.', 'people'),
  C('doris', 'Doris', 'Not lost. Early.', 'people'),
  C('walter', 'Forty pieces', 'Thirty-eight, when we left.', 'people'),
  C('transalps', 'Two Transalps', 'Parked side by side, like horses.', 'people'),
  C('bigsmall', 'A big one and a small one', 'His has more of everything. Mine was first up the hill.', 'people'),
  C('dog', 'Not lost. Travelling.', 'Eleven throws. The dog was counting too.', 'people'),
  C('lotte', 'Lotte, 81', 'Pistachio.', 'people'),
  C('painter', 'In oils', 'I am the one with the helmet.', 'people'),
  C('kofi', 'Eleven minutes', 'We rode past as if we did not know.', 'people'),
  C('letter', 'Forty years', 'She still thinks it was the other one who sank the boat.', 'people'),
  C('wedding', 'A moving wedding', 'The cake came first. Nobody minded.', 'people'),
  C('gig', 'Six listeners', 'Seven, with us.', 'people'),
  C('bear', 'Customer of the month', 'The bear is in charge of safety.', 'people'),
  C('lighthouse', '194 steps', 'Maren says 195. She counts the door.', 'people'),
  C('goat', 'The toll', 'It took the sandwich and the paper.', 'odd'),
  C('boots', 'A pair of boots', 'Caught on two different days.', 'odd'),
  C('sign', 'SIGN', 'They will tell him in spring.', 'odd'),
  C('owl', 'Hoo', 'Or a very calm pigeon.', 'odd'),
  C('saturn', 'A dot with ears', 'It was wobbling. No, that was us.', 'odd'),
  C('stars', '214 stars', 'And then we lost count.', 'odd'),
  C('snowman', 'He knows about engines', 'It was a spare spark plug anyway.', 'odd'),
  C('leaves', 'The big pile', 'Still finding them.', 'odd'),
  C('stones', 'Eleven stones', 'For four seconds, or for ever.', 'odd'),
  C('hat', 'Hat, on cow', 'It suited her.', 'odd'),
  C('cat', 'Seat taken', 'We were in no hurry. We checked with the cat.', 'odd'),
  C('glove', 'High five', 'Left hand, size nine, very friendly.', 'odd'),
  C('guestbook', 'Signed', 'Bike fine.', 'odd'),
  C('paidfor', 'The next motorbike', 'The coffee was already paid for.', 'odd'),
  C('umbrella', 'Number twenty', 'Nineteen people were dry before us.', 'odd'),
  C('passport', 'A fish', 'Reason for travel: a little further.', 'odd'),
  C('bothbikes', 'Two keys on the hook', 'A trip with each. We are not saying which one we like better.', 'odd'),
  C('allregions', 'All six', 'Hills, woods, sea, leaves, rock and snow. One set of tyres.', 'odd'),
  C('rain5', 'Wet through', 'Five kilometres of rain. The bike is clean, at least.', 'odd'),
  C('falls5', 'Oof', 'Five falls, five times up. The gloves have seen things.', 'odd'),
  C('sideways', 'Off the road', 'We followed a trail of coins into the grass. It was right.', 'odd'),
  C('air', 'Both wheels', 'For a second there was no road at all. It was very quiet.', 'odd'),
  C('rescue', 'A good friend', 'Drove all that way, and brought a cheese roll.', 'odd'),
  C('home', 'Home again', 'Turned round because we wanted to. The best reason.', 'odd'),
];
export const POSTCARD = Object.fromEntries(POSTCARDS.map(c => [c.id, c]));

// Jacket colours, by total kilometres.
export const JACKETS = [
  { id: 'charcoal', name: 'Charcoal', hex: '#3b4146', needKm: 0 },
  { id: 'moss', name: 'Moss', hex: '#5f7a4c', needKm: 0 },
  { id: 'sand', name: 'Sand', hex: '#c9b285', needKm: 10 },
  { id: 'brick', name: 'Brick', hex: '#a9503a', needKm: 25 },
  { id: 'mustard', name: 'Mustard', hex: '#d29a34', needKm: 50 },
  { id: 'sea', name: 'Sea', hex: '#3f7f94', needKm: 90 },
  { id: 'plum', name: 'Plum', hex: '#74506b', needKm: 140 },
  { id: 'sky', name: 'Early sky', hex: '#9fc1cc', needKm: 200 },
  { id: 'marshal', name: 'Orange you can see', hex: '#e2702c', needKm: 280 },
  { id: 'snow', name: 'Snow, briefly clean', hex: '#eceae2', needKm: 400 },
];

export const newMeta = () => ({ v: 1, cards: {}, jacket: 'charcoal', pack: 'wallet', bike: BIKES[0].id, rode: {}, best: 0, tips: {},       // bike: chosen last. rode: finished trips per bike. best: longest trip in metres. tips: small explanations already given
  stats: { trips: 0, km: 0, longestKm: 0, longestDays: 0, people: 0, photos: 0, jobs: 0, parts: 0, rescues: 0 } });
export function cleanMeta(m) {                      // old or broken saves become a good one
  const out = newMeta();
  if (!m || typeof m !== 'object') return out;
  for (const id in m.cards || {}) if (POSTCARD[id]) out.cards[id] = Math.max(1, +m.cards[id] || 1);
  for (const id in m.tips || {}) if (m.tips[id]) out.tips[id] = 1;
  for (const k in out.stats) if (Number.isFinite(+m.stats?.[k])) out.stats[k] = Math.max(0, +m.stats[k]);
  out.bike = bikeOf(m.bike).id; for (const id in m.rode || {}) if (BIKE[id] && +m.rode[id] > 0) out.rode[id] = +m.rode[id];
  if (!m.rode && out.stats.trips) out.rode[BIKES[0].id] = out.stats.trips;        // from before there was a choice
  out.best = out.stats.longestKm * 1000;
  if (PACKS.some(p => p.id === m.pack)) out.pack = m.pack;
  if (JACKETS.some(j => j.id === m.jacket && j.needKm <= out.stats.km)) out.jacket = m.jacket;
  return out;
}
export const jacketHex = meta => (JACKETS.find(j => j.id === meta.jacket) || JACKETS[0]).hex;
export function setJacket(meta, id) { const j = JACKETS.find(x => x.id === id); if (j && j.needKm <= meta.stats.km) meta.jacket = id; return meta.jacket; }

// For the pack and scrapbook screens: everything, with what is still to come.
export const packList = meta => PACKS.map(p => ({ id: p.id, name: p.name, icon: p.icon, text: p.text, items: p.items, needKm: p.needKm, unlocked: p.needKm <= meta.stats.km }));
export const jacketList = meta => JACKETS.map(j => ({ ...j, unlocked: j.needKm <= meta.stats.km, chosen: j.id === meta.jacket }));
export const cardList = meta => POSTCARDS.map(c => ({ ...c, count: meta.cards[c.id] || 0, have: !!meta.cards[c.id] }));
export function nextUnlock(meta) {                  // { name, kind, inKm } or null
  const all = [...PACKS.map(p => ({ ...p, kind: 'pack' })), ...JACKETS.map(j => ({ ...j, kind: 'jacket' }))].filter(x => x.needKm > meta.stats.km).sort((a, b) => a.needKm - b.needKm);
  return all.length ? { name: all[0].name, kind: all[0].kind, inKm: all[0].needKm - meta.stats.km } : null;
}

export function addCard(meta, id) { const isNew = !meta.cards[id]; meta.cards[id] = (meta.cards[id] || 0) + 1; return isNew; }
// Adds a finished trip to the totals, once (trip.summary() does it). Returns what it unlocked.
export function addTrip(meta, trip) {
  if (trip.recorded) return trip.recorded;
  const before = meta.stats.km, s = meta.stats, longest = trip.km > s.longestKm && s.trips > 0;
  s.trips++; s.km = Math.round((s.km + trip.km) * 100) / 100;
  s.longestKm = Math.max(s.longestKm, Math.round(trip.km * 100) / 100); meta.best = s.longestKm * 1000; meta.pack = trip.pack; meta.bike = trip.bike; (meta.rode ||= {})[trip.bike] = (meta.rode[trip.bike] || 0) + 1; s.longestDays = Math.max(s.longestDays, trip.day);
  s.people += trip.met.length; s.photos += trip.photos.length; s.jobs += trip.stats.jobs; s.parts += trip.parts.length; s.rescues += trip.stats.rescues;
  const got = (list, kind) => list.filter(x => x.needKm > before && x.needKm <= s.km).map(x => ({ kind, id: x.id, name: x.name, icon: x.icon || 'jacket', hex: x.hex }));
  return (trip.recorded = { longest, unlocks: [...got(PACKS, 'pack'), ...got(JACKETS, 'jacket')] });
}
