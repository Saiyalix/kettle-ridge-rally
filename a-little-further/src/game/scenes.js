// A Scene is one small dialog. Effects of a choice are written as data, so the note under a button is always true.
import { FRIEND_FILL } from './balance.js';
import { hours } from './words.js';

// last: true = nothing left to decide, and short enough to read while riding. leave: true on an option = the free way out.
export const LAST_WORDS = 160;
export class Scene {
  #acts; #trip; #next; #done = false;
  // options: [{ id, label, note, icon, cost, disabled, why, part, act: () => Scene | null }]
  constructor(trip, { kind, id, title, sub = '', art = '', text = '', speaker = '', options, last = false }) {
    const w = t => trip.words(t); this.#trip = trip; text = w(text);
    this.#acts = new Map(options.map(o => [o.id, o.act]));
    Object.assign(this, { kind, id, title: w(title), sub: w(sub), art, text, speaker: w(speaker), toasts: trip.outbox.splice(0), last: last && text.length <= LAST_WORDS });
    this.options = options.map(({ act, ...o }) => ({ icon: '', cost: 0, disabled: false, why: '', part: null, leave: false, ...o, label: w(o.label), note: w(o.note || '') }));
  }
  choose(id) {                                      // a double tap gives the same answer, not a second helping
    if (this.#done) return this.#next;
    const o = this.options.find(x => x.id === id);
    if (!o || o.disabled) return this;
    this.#done = true;
    const act = this.#acts.get(id);
    return (this.#next = act ? act() : null);       // toasts of a last choice wait in trip.outbox; tick() brings them
  }
}

export const GO = (label = 'Ride on') => ({ id: 'go', label, icon: 'go', leave: true, act: () => null });

// Effect keys: coins fuel health time friend part parcel can kit boost photo card later job tip flag weather moment
export function describe(trip, fx = {}) {
  const n = [];
  if (fx.fuel < 0) n.push(`costs ${-fx.fuel}% petrol`);
  if (fx.health < 0) n.push(`${-fx.health}% wear on the bike`);
  if (fx.time) n.push(`takes ${hours(fx.time)}`);
  if (fx.coins > 0) n.push(`+${fx.coins} coins`);
  if (fx.fuel > 0) n.push(`+${fx.fuel}% petrol`);
  if (fx.health > 0) n.push(`mends ${fx.health}%`);
  if (fx.friend) n.push('a friend to call');
  if (fx.part) n.push(fx.part === 'pick' ? 'choose a part' : 'a gift');
  if (fx.parcel) n.push('a parcel');
  if (fx.can) n.push('a spare can');
  if (fx.kit) n.push('a repair kit');
  if (fx.boost) n.push('warms you up');
  if (fx.photo) n.push('a photo');
  if (fx.tip) n.push('news of the road ahead');
  if (fx.job) n.push(trip.jobPay(fx.job));
  const s = n.join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
export function cannot(trip, fx = {}) {             // why this choice is not possible now, or ''
  if (fx.coins < 0 && trip.coins < -fx.coins) return 'Not enough coins';
  if (fx.fuel < 0 && trip.fuel < -fx.fuel + 4) return 'Not enough petrol to share';
  if (fx.health < 0 && trip.health < -fx.health + 3) return 'The bike is too tired for that';
  if (fx.job && trip.jobs.length >= trip.jobRoom) return 'No room for another job';
  return '';
}

// A person or small event. e: an entry from encounters.js. back(said): at a stop, the stop's own scene with that text on top.
export function meetingScene(trip, e, back = null) {
  const say = v => (typeof v === 'function' ? v(trip) : v);
  const base = { kind: 'meet', id: e.id, title: e.title, art: e.art, speaker: e.who };
  // How it ends: back at the stop, or a last few words on the way out.
  const close = text => (back ? back(text) : text ? new Scene(trip, { ...base, text, last: true, options: [GO()] }) : null);
  const options = say(e.options).filter(o => !o.if || o.if(trip)).map(o => {
    const fx = say(o.fx) || {}, why = cannot(trip, fx);
    return {
      id: o.id, label: say(o.label), icon: o.icon || 'talk', cost: fx.coins < 0 ? -fx.coins : 0, note: why || say(o.note) || describe(trip, fx), disabled: !!why, why, leave: o.id === 'bye',
      act: () => {
        const more = o.roll ? trip.rng.pick(o.roll) : null; trip.apply(fx);
        if (more?.fx) trip.apply(more.fx);
        const text = say(more ? more.after : o.after) + (fx.tip ? ` ${trip.gossip()}` : '');
        return fx.part === 'pick' ? trip.partScene({ title: e.title, text, back: () => back?.() ?? null }) : close(text);
      },
    };
  });
  // There is always a way to say no that costs nothing.
  if (!options.some(o => o.leave)) options.push({ id: 'bye', label: back ? 'Leave it for now' : 'Wave and ride on', icon: 'wave', note: 'Costs nothing', leave: true, act: () => close(back ? '' : e.bye || '') });
  return new Scene(trip, { ...base, sub: e.sub || '', text: say(e.text), options });
}

// Out of petrol, or the bike has had enough. Always has a way out: someone helps, or the trip ends kindly.
export function troubleScene(trip) {
  const dry = trip.fuel <= 0, broke = trip.health <= 0;
  if (trip.over || (!dry && !broke)) return null;
  const kind = broke ? 'bike' : 'fuel', options = [], next = text => {
    const more = trip.fuel <= 0 || trip.health <= 0;
    return new Scene(trip, { kind: 'trouble', id: 'fixed', title: more ? 'One thing at a time' : 'Off we go', art: 'van', text, last: !more,
      options: [{ ...GO(more ? 'Next' : 'Ride on'), act: () => troubleScene(trip) }] });
  };
  if (kind === 'fuel' && trip.items.can) options.push({ id: 'can', label: 'Pour in the spare can', icon: 'can', note: `+${trip.canSize}% petrol. You carry ${trip.items.can}.`,
    act: () => { trip.useItem('can'); return next('Glug, glug, glug. The {bike} {clears its throat|shakes itself like a dog} and starts.'); } });
  if (kind === 'bike' && trip.items.kit) options.push({ id: 'kit', label: 'Get the repair kit out', icon: 'tools', note: `Mends ${trip.kitSize}%. You carry ${trip.items.kit}.`,
    act: () => { trip.useItem('kit'); return next('Two cable ties, some tape and a word with the bike. It will do.'); } });
  if (kind === 'fuel' && trip.toStop > -45 && trip.toStop < 400 && !trip.atStop) options.push({ id: 'push', label: `Push it to ${trip.spec.stopName}`, icon: 'walk', note: 'It is close. Takes an hour, and a bit of puff.',
    act: () => { trip.apply({ time: 1 }); trip.fuel = 100 * 1.5 * (Math.max(trip.toStop, 0) + 60) / 6000; trip.moment(5, `You pushed the bike the last bit to ${trip.spec.stopName}.`); return next('You push. A cow watches. Near the top the engine finds one last mouthful of petrol for the rest.'); } });
  const mika = trip.later.findIndex(l => l.id === 'mika_back');
  if (mika >= 0 && kind === 'fuel') options.push({ id: 'wait', label: 'Sit down and wait a while', icon: 'clock', note: 'Someone might come by',
    act: () => { trip.later.splice(mika, 1); trip.fuel = 40; trip.stats.rescues++; trip.moment(8, 'Mika came by with a can, just when you needed it.');
      return next('A blue helmet comes over the hill. It is Mika, with a full can and a very big grin. "I hoped it would be you."'); } });
  if (trip.friends) options.push({ id: 'call', label: `Call ${trip.friendNames[0]}`, icon: 'friend', note: broke ? `Fixes the bike to ${FRIEND_FILL}%` : 'Brings half a tank',
    act: () => {
      const who = trip.friendNames.shift(); trip.stats.rescues++; trip.apply({ time: 1 });
      if (broke) trip.health = Math.max(trip.health, FRIEND_FILL); else trip.fuel = trip.tank * FRIEND_FILL / 100;
      trip.moment(4, `${who} drove all the way out to help.`);
      if (!trip.met.includes('friend_glove')) trip.later.push({ id: 'friend_glove', depth: trip.depth + 3 });
      return next(broke ? `${who} arrives with a van, a toolbox and opinions. An hour later the bike sounds like a bike again.` : `${who} turns up with a full can and a cheese roll. "You could have just said you missed me."`);
    } });
  options.push({ id: 'home', label: 'This is far enough', icon: 'home', note: 'Ends the trip. The postcard is a good one.', act: () => { trip.over = kind; return null; } });
  return new Scene(trip, { kind: 'trouble', id: kind, title: kind === 'fuel' ? 'The tank is dry' : 'The bike needs a rest', art: 'bike', sub: `${trip.km.toFixed(1)} km from home`,
    text: kind === 'fuel' ? 'The engine coughs twice and goes quiet. You can hear birds. It is rather nice here, for a place with no petrol.' : 'Something rattled, then something else stopped rattling. The bike rolls out and stands there, ticking.',
    options });
}
