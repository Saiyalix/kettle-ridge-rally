// What you can do at each kind of stop. One scene that comes back after every action until you ride on.
import { petrolPrice, repairPrice, SPARE_CAN, KIT } from './balance.js';
import { Scene, GO, cannot, describe, meetingScene } from './scenes.js';
import { ENCOUNTER, stopEvent } from './encounters.js';
import { JOB, makeJob, offerJob, toKind } from './jobs.js';
import { PART, rollParts } from './parts.js';
import { Rng, mixSeed } from '../core/math.js';
import { REGION, STOP, clock, forBike } from './words.js';

const HELLO = {
  fuel: ['Two pumps, one bell, and a smell you secretly like.', 'The pump hums a tune. It is always the same tune.', 'A dog, a pump and a rack of maps from other places.', 'Someone comes out wiping their hands. "Fill her up?"', 'The bell goes ding. Somebody inside says "Coming!" and is not.'],
  garage: ['A radio, a cat, and a wall with the outline of every tool.', 'The mechanic looks at your bike first and at you second.', 'It smells of oil and toast in here.', '"{Transalp|Honda. One cylinder, three hundred}," says somebody under a car, from the sound alone.', 'Every shelf is full, and she knows where everything is.'],
  cafe: ['Steamed-up windows and one free table.', 'The bell over the door is a bicycle bell.', 'There is pie. There is a sign that says THERE IS PIE.', 'Three people nod at you. That is the whole village.', 'Your gloves go on the radiator, next to four other pairs.'],
  market: ['Everything anyone ever put in a shed is for sale here.', 'Cheese, clocks, chairs, and a man asleep behind the clocks.', 'Somebody is selling a door. Somebody is trying it.', 'You came for nothing in particular, and they have that.', 'Awnings, elbows, and a very good smell from the left.'],
  camp: ['Flat grass, a tap, and someone already humming.', 'Four tents, one kettle, no hurry.', 'You park under a tree. The tree seems fine with it.', 'Someone is losing an argument with a tent.', 'A string of lights, a fire that is nearly a fire.'],
  view: ['The road stops for a moment, and so does everything else.', 'There is a bench, and somebody has worn a dip in it.', 'You can see where you came from. It looks small and friendly.', 'A coin telescope, a railing, and all of that.', 'You take your helmet off. The wind has been saving something for you.'],
};
const STORIES = [
  'Someone tells you about a man who rode round the world and came home because he had left the oven on. He had not.',
  'A story about a ghost on the pass. It asks for directions, takes them, and says thank you.',
  'Two sisters tell the same story at once, with different endings. You prefer the one with the boat.',
  'You hear how this camp got its name. It is not a good story, but it is told very well.',
  'A woman plays a tune on a comb. Then you all try. You are the third worst.',
  'A quiet man says only: "Never race a train to a tunnel." He does not say anything else all evening.',
  'Someone reads out a map like a poem. You did not know there was a place called Little Behind.',
  'The story is about a horse that could count. It turns out that it could not, but it was polite about it.',
];

export function openStop(trip, leg) {
  const spec = trip.spec, kind = spec.stop;
  if (trip.stop?.key !== spec.key) {
    const rng = new Rng(mixSeed(trip.seed, spec.key, 303));
    trip.stop = { key: spec.key, kind, name: spec.stopName, done: {}, bought: 0, hello: rng.pick(HELLO[kind]), roll: rng.int(1, 1e9), event: stopEvent(trip, trip.rng, kind), job: null, shelf: [] };
    const s = trip.stop, wantJob = { cafe: 0.6, market: 0.65, garage: 0.25, camp: 0.3 }[kind] || 0;
    if (rng.chance(wantJob)) s.job = offerJob(rng, trip, kind);
    if (kind === 'garage') s.shelf = rollParts(rng, trip.parts, 3, trip.depth);
    if (kind === 'market') s.shelf = rollParts(rng, trip.parts, 2, trip.depth);
    trip.arrive(kind, spec.stopName);
    const news = deliver(trip, kind);
    if (trip.fx.set.map) news.push(trip.gossip('both'));
    return hub(trip, [s.hello, ...news].filter(Boolean).join(' '));
  }
  return hub(trip, trip.stop.hello);
}

function deliver(trip, kind) {
  const news = [];
  for (const j of trip.jobs.filter(j => j.to === kind)) {
    const pay = trip.payFor(j), J = JOB[j.id];
    trip.jobs.splice(trip.jobs.indexOf(j), 1); trip.doneJobs.push(j.id); trip.stats.jobs++;
    trip.apply({ coins: pay, card: J.card, moment: J.moment ? [8, J.moment] : [3, `You delivered ${j.what}.`] });
    news.push(J.done);
  }
  return news;
}

function hub(trip, text) {
  const s = trip.stop, o = [], did = s.done, price = v => trip.price(v);
  const once = (id, label, icon, fx, after, more = {}) => {
    if (did[id]) return;
    const why = cannot(trip, fx);
    o.push({ id, label, icon, cost: fx.coins < 0 ? -fx.coins : 0, note: why || more.note || describe(trip, fx), disabled: !!why, why, act: () => {
      did[id] = true; trip.apply(fx);
      const said = more.act?.();
      return hub(trip, said || after);
    } });
  };
  const jump = (id, label, icon, note, act) => o.push({ id, label, icon, note, act });
  const back = said => () => hub(trip, said || s.hello);

  if (trip.parcels) jump('parcel', trip.parcels > 1 ? `Open a parcel (${trip.parcels})` : 'Open your parcel', 'parcel', 'Choose a part, free', () => trip.openParcel(back()));
  if (s.event && !trip.met.includes(s.event)) {
    const e = ENCOUNTER[s.event];
    jump('event', e.door, 'talk', 'Have a look', () => { const id = s.event; s.event = null; trip.meeting(id); return meetingScene(trip, e, said => hub(trip, said || s.hello)); });
  }
  ({ fuel, garage, cafe, market, camp, view })[s.kind]();
  if (s.job && !did.job) {
    const j = JOB[s.job], why = cannot(trip, { job: s.job });
    o.push({ id: 'job', label: `Take ${j.what} along`, icon: j.icon, disabled: !!why, why, note: why || `To ${toKind(j.to)}. ${trip.jobPay(s.job)}`, act: () => {
      did.job = true; trip.jobs.push(makeJob(s.job, trip)); trip.say('parcel', `Job: ${makeJob(s.job, trip).text}`, 'info');
      return hub(trip, `"${j.ask}"`);
    } });
  }
  const unsent = trip.photos.filter(p => !p.sent).length;
  if (trip.fx.add.sendPay && unsent) jump('post', unsent > 1 ? `Post ${unsent} photos` : 'Post your photo', 'stamp', `+${unsent * trip.fx.add.sendPay} coins`, () => {
    trip.photos.forEach(p => { p.sent = true; }); trip.apply({ coins: unsent * trip.fx.add.sendPay });
    return hub(trip, 'Into the box they go. Someone back home will put them on the fridge.');
  });
  o.push(GO());
  const what = STOP[s.kind] === s.name ? '' : `${STOP[s.kind]}, `;
  return new Scene(trip, { kind: 'stop', id: s.kind, title: s.name, sub: `${what}${REGION[trip.spec.region]}. ${clock(trip.time)}, day ${trip.day}`, art: s.kind, text, options: o });

  function fuel() {
    const room = trip.tank - trip.fuel, per = petrolPrice(trip.depth), full = Math.max(1, Math.round(room * per)), pc = v => Math.round(v / trip.tank * 100);
    const fill = (id, label, amount, cost, note) => o.push({ id, label, icon: 'fuel', cost, note, disabled: trip.coins < cost, why: trip.coins < cost ? 'Not enough coins' : '', act: () => {
      trip.apply({ coins: -cost, fuel: amount }); if (trip.fx.set.jerrycan && !trip.items.can) trip.apply({ can: 1 });
      return hub(trip, trip.fuel >= trip.tank - 1 ? 'Full to the brim. The bike feels heavier and happier.' : 'Not full, but further than before.');
    } });
    if (room > 3) {
      fill('fill', 'Fill it up', room, full, trip.coins < full ? 'Not enough coins' : `Tank to 100%`);
      if (trip.coins < full && trip.coins >= 2) { const a = trip.coins / per; fill('some', `Petrol for ${trip.coins} coins`, a, trip.coins, `Tank to ${pc(trip.fuel + a)}%`); }
      else if (room > 34) fill('half', 'Put in half of that', room / 2, Math.max(1, Math.round(full / 2)), `Tank to ${pc(trip.fuel + room / 2)}%`);
      once('wash', 'Wash the windows', 'drop', { time: 0.7, fuel: 12 }, 'Nine windows and one very old van. You are paid in petrol and a squeaky-clean feeling.');
    } else if (!did.wash) jump('air', 'Check the tyres', 'tyre', 'The tank is full already', () => { did.wash = true; trip.apply({ health: 2 }); return hub(trip, 'Two point one, two point three. Somebody gives the chain a wipe while you are kneeling there anyway.'); });
    if (trip.items.can < trip.canRoom) once('can', 'Buy a spare can', 'can', { coins: -canPrice(trip), can: 1 }, 'You strap it down twice. It sloshes in a comforting way.', { note: `+${Math.round(SPARE_CAN * trip.canMul)}% when you need it` });
  }
  function garage() {
    const room = 100 - trip.health, per = repairPrice(trip.depth), full = Math.max(1, Math.round(room * per));
    if (room > 4) {
      once('fix', 'Fix everything', 'wrench', { coins: -full, health: Math.ceil(room) }, 'Tightened, straightened, greased and patted. It sounds five years younger.', { note: trip.coins < full ? 'Not enough coins' : 'Bike to 100%' });
      if (room > 24 && !did.fix) once('part', 'Fix the worst of it', 'wrench', { coins: -Math.round(20 * per), health: 22 }, 'The worst of it is fixed. The rest has character.');
      once('self', 'Borrow the tools', 'tools', { time: 1, health: 12 }, 'You do it yourself, slowly, with somebody else\'s good spanners. They pretend not to watch.');
    }
    if (s.shelf.length) jump('shelf', 'See what is on the shelf', 'gear', `${s.shelf.length} part${s.shelf.length > 1 ? 's' : ''} for sale`, () => shop(trip, 'On the shelf', 'Second-hand, mostly. "It all came off something that was still going," says the mechanic.', 1));
  }
  function cafe() {
    const news = () => { const g = trip.gossip(); return g ? `A cup in both hands. At the next table: ${g}` : 'A cup in both hands. Nobody says anything, very pleasantly.'; };
    once('drink', 'A warm drink', 'cup', { coins: trip.fx.set.thermos ? 0 : -price(5), boost: 'A warm drink' }, '', { note: 'Warms you up, and you hear about the road ahead', act: news });
    once('dishes', 'Help with the dishes', 'clock', { time: 1, coins: 12 }, 'You wash, someone dries, someone sings. There is an envelope under your helmet afterwards.');
  }
  function market() {
    jump('shelf', 'Look at the stalls', 'market', 'Parts and useful things', () => shop(trip, 'The stalls', 'Every price is written down, crossed out, and written down again a bit lower.', 0.85));
    const n = trip.photos.filter(p => !p.sent).length;
    if (n && !trip.fx.add.sendPay) jump('sell', n > 1 ? `Sell ${n} photos` : 'Sell your photo', 'photos', `+${n * 5} coins`, () => { trip.photos.forEach(p => { p.sent = true; }); trip.apply({ coins: n * 5 }); return hub(trip, 'A woman who sells frames buys them. "People like a road," she says.'); });
    once('carry', 'Help pack up a stall', 'clock', { time: 0.8, coins: 11 }, 'Eleven boxes of cups. You break none, and are told this is a record.');
  }
  function camp() {
    const mul = trip.fx.mul.camp || 1, late = trip.time >= 15.5 || trip.time < 5.5;
    if (late) once('sleep', 'Sleep until morning', 'sleep', {}, '', { note: `Mends ${12 * mul}%. Ride on at seven.`, act: () => {
      trip.sleep(7); trip.apply({ health: 12 * mul });
      return trip.rng.pick(['You wake up to birds and somebody else\'s coffee. The bike has been looked after by moonlight.', 'You slept well. The person in the next tent snores in three-four time.', 'Morning. The tent is wet, the tea is hot, the chain is oiled. You must have done that half asleep.', 'You dreamed about a road. Then you wake up, and there it is.']);
    } }); else once('rest', 'Put your feet up', 'sleep', { time: 1, health: 6 * mul }, 'An hour in the grass with a spanner and no plan. You tighten the odd thing.');
    once('story', 'Listen to a story', 'fire', { time: 0.4, boost: 'A good story' }, STORIES[s.roll % STORIES.length]);
    once('cook', 'Cook something for everyone', 'soup', { coins: -price(5), time: 0.5 }, '', { note: 'People tend to give something back', act: () => {
      const g = trip.rng.weighted({ can: 3, kit: 2, coins: 3 }); trip.apply(g === 'coins' ? { coins: 18 } : { [g]: 1 });
      return { can: 'Beans, mostly. Someone thanks you with a spare can of petrol. "Not for the beans," she adds.', kit: 'Pancakes. Somebody gives you a repair kit for the last one.', coins: 'Soup for nine. The hat goes round without you asking, and comes back heavier than the soup.' }[g];
    } });
  }
  function view() {
    once('photo', 'Take a picture', 'photo', { photo: `From ${s.name}` }, 'You take one, then a better one, then you put it away and just look.');
    once('sit', 'Sit on the bench for a while', 'view', { time: 0.4 }, '', { note: 'Takes 25 minutes. Nice things happen on benches.', act: () => {
      const g = new Rng(s.roll).weighted({ coins: 4, tip: 3, parcel: 1.2, health: 2 });
      if (g === 'tip') { const t = trip.gossip(); if (t) return `Someone sits down next to you and looks at the same thing. ${t}`; }
      if (g === 'parcel') { trip.apply({ parcel: 1 }); return 'Under the bench is a parcel with a note: "I waited, but I had to go. Whoever sits here next may have it."'; }
      if (g === 'health') { trip.apply({ health: 9 }); return 'With the bike standing still in front of you, you see it: one loose bolt. Then three more. It feels good to find them.'; }
      trip.apply({ coins: 13 }); return 'Down the back of the bench: thirteen coins, a pencil, and a very old mint. You leave the mint.';
    } });
    if (trip.time > 7.5 && trip.time < 16.5) once('light', 'Wait for the evening light', 'clear', {}, 'You read, you doze, you eat something. Then the whole valley turns gold, all at once, as promised.', { note: 'Rests until six in the evening. Mends 5%.', act: () => { trip.sleep(18); trip.apply({ health: 5 }); return ''; } });
  }
}

const canPrice = trip => Math.round(SPARE_CAN * petrolPrice(trip.depth) * 1.1);
function shop(trip, title, text, factor) {
  const s = trip.stop, options = s.shelf.filter(id => !trip.has(id)).map(id => {
    const p = PART[id], cost = trip.price(p.price * factor), poor = trip.coins < cost;
    return { id: `buy_${id}`, label: p.name, note: p.text, icon: p.icon, cost, disabled: poor, why: poor ? 'Not enough coins' : '', part: plain(p, trip.bike), act: () => {
      trip.apply({ coins: -cost }); trip.addPart(id); s.shelf = s.shelf.filter(x => x !== id); s.bought++;
      return hub(trip, `${p.name}: fitted, tested, admired from both sides.`);
    } };
  });
  const thing = (id, label, icon, note, cost, fx) => options.push({ id, label, icon, note, cost, disabled: trip.coins < cost, why: trip.coins < cost ? 'Not enough coins' : '', act: () => { trip.apply({ coins: -cost, ...fx }); return shop(trip, title, 'Wrapped in newspaper from a town you have never heard of.', factor); } });
  if (s.kind === 'market') {
    if (trip.items.can < trip.canRoom) thing('buy_can', 'A spare can of petrol', 'can', `+${Math.round(SPARE_CAN * trip.canMul)}% when you need it`, canPrice(trip), { can: 1 });
    if (trip.items.kit < 3) thing('buy_kit', 'A repair kit', 'tools', `Mends ${KIT}% anywhere, even here`, Math.round(KIT * repairPrice(trip.depth) * 1.1), { kit: 1 });
  }
  options.push({ id: 'back', label: 'Back', icon: 'back', leave: true, act: () => hub(trip, s.hello) });
  return new Scene(trip, { kind: 'shop', id: 'shop', title, sub: `You have ${trip.coins} coins`, art: s.kind, text, options });
}
export const plain = (p, bike) => ({ id: p.id, name: forBike(p.name, bike), text: forBike(p.text, bike), icon: p.icon, rarity: p.rarity, seen: !!p.gear });
