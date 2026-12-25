// One trip: what you have, what happens to it, and who you meet. The lead (main.js) calls tick / take / hit / the scenes.
import { Rng, clamp, mixSeed } from '../core/math.js';
import * as B from './balance.js';
import { DAYPART, REGION, forBike } from './words.js';
import { BIKES, bikeOf } from '../core/bikes.js';
import { PACK, PART, gather, pairsOf, rollParts, surpriseParts } from './parts.js';
import { firstRoad, makeForkSpecs } from './director.js';
import { ENCOUNTER, placeMeets } from './encounters.js';
import { answer } from './honks.js';
import { Scene, meetingScene, troubleScene } from './scenes.js';
import { JOB, makeJob, offerJob } from './jobs.js';
import { openStop, plain } from './stops.js';
import { POSTCARD, addCard, addTrip, newMeta, packList } from './scrapbook.js';

export const SAVE_VERSION = 1;
const KM_CARDS = [5, 10, 15, 20, 30, 40, 50, 75, 100];
const KEEP = ['seed', 'pack', 'bike', 'fuel', 'tank', 'health', 'coins', 'friendNames', 'parts', 'jobs', 'doneJobs', 'time', 'day', 'dist', 'legStart', 'weather', 'weatherHeld',
  'stats', 'photos', 'over', 'items', 'parcels', 'boost', 'spec', 'forks', 'later', 'met', 'seenAt', 'stop', 'atStop', 'log', 'moments', 'newCards', 'teddy', 'rainM', 'recorded', 'cards', 'told', 'used', 'behind'];
// Said once ever, at the moment they first matter (meta.tips remembers).
const TIPS = {
  fuel: { icon: 'fuel', text: 'Petrol goes down as you ride. Red cans and petrol stations fill it up again.' },
  wear: { icon: 'health', text: 'Rough roads and knocks wear the bike. Garages, camps and tools mend it.' },
  parcel: { icon: 'parcel', text: 'There is a part for the bike in every parcel. You choose which, at the next stop.' },
};
const WANDER = ['Worth the wander.', 'Nobody finds that by accident. Well.', 'A small way round, a nice thing at the end.', 'The grass knew something.', 'Somebody hoped you would look here.'];
const RUN_UP = 120;                                 // the route starts you this far down its first road
const OOF = ['Oof. Up you get.', 'Down, and up again.', 'Well, that was solid.', 'Dust off, carry on.', 'Nobody saw. Almost nobody.'];

const usedKey = t => (t.data?.detour ? `${t.kind}~` : t.kind);   // things off the road are counted apart

export class Trip {
  // bike: an id from src/core/bikes.js, for the whole trip. Left out = the one you chose last (meta.bike).
  constructor({ seed = 1, pack = 'wallet', bike = null, meta = null } = {}) {
    const P = PACK[pack] || PACK.wallet, g = P.give;
    this.meta = meta || newMeta(); this.bike = this.meta.bike = bikeOf(bike || this.meta.bike).id;
    Object.assign(this, {
      seed: seed >>> 0, pack: P.id, fuel: 200, tank: 100, health: 100, coins: g.coins || 0, friendNames: ['Jo'], parts: [], jobs: [], doneJobs: [],
      time: B.DAY_START, day: 1, dist: 0, legStart: 0, weather: 'clear', weatherHeld: null,
      stats: { knocks: 0, falls: 0, jumps: 0, air: 0, coins: 0, cans: 0, photos: 0, jobs: 0, rescues: 0, stops: 0, rainKm: 0, nightKm: 0, regions: [], helped: 0 },
      photos: [], over: null, items: { can: 0, kit: g.kit || 0 }, parcels: 0, boost: null, forks: {}, later: [], met: [], seenAt: {},
      stop: null, atStop: false, log: [], moments: [], newCards: [], cards: [], told: {}, used: {}, behind: 0, at: null, teddy: true, rainM: 0, recorded: null,
    });
    this.rng = new Rng(mixSeed(this.seed, 11)); this.fun = new Rng(mixSeed(this.seed, 16));   // fun: the horn's answers, never saved
    this._start();
    if (g.friend) this.friendNames.push(g.friend);
    for (const id of [...(g.parts || []), ...(g.surprise ? surpriseParts(mixSeed(this.seed, 12), g.surprise) : [])]) this.addPart(id, true);
    this.spec = firstRoad(this.seed, !this.meta.stats.trips);
    placeMeets(this, [this.spec], new Rng(mixSeed(this.seed, 13)), () => B.DAY_START);
    if (!this.spec.meets.length) this.spec.meets = [new Rng(mixSeed(this.seed, 14)).pick(['granny', 'dog', 'mika', 'lostvan', 'agnes'])];
    this._note(this.spec);
    for (let i = 0; i < (g.jobs || 0); i++) { const id = offerJob(this.rng, this, null); if (id) this.jobs.push(makeJob(id, this)); }
    this.outbox.length = 0;
  }
  _start() {                                        // things that are never saved
    this.outbox = []; this.leg = null; this.s = 0; this.toStop = Infinity; this._base = null; this._pos = 0; this._on = true; this._resume = null; this._free = false; this._loc = {};
    this._still = this._slow = this._dry = 0; this._tips = []; this._tipT = 0; this._honkT = 0; this._honked = {}; this._said = ''; this._told = { low: false, empty: false, worn: false, dead: false }; this._part = B.partOfDay(this.time);
    this._mods = { top: 1, accel: 1, brake: 1, bump: 1, wind: 1, limp: false, noFuel: false, weather: this.weather, grip: {} };
    this._refresh();
  }

  static offerPacks(seed, meta) {                   // three of the ones you have unlocked
    const open = packList(meta || newMeta()).filter(p => p.unlocked), pick = new Rng(mixSeed(seed >>> 0, 15)).shuffle(open).slice(0, 3);
    return open.filter(p => pick.includes(p));
  }

  // ---- saving
  // Any moment will do. Set trip.at first: metres along the road you are on, or null at a stop.
  save() {
    this._fork(this.spec);                          // so the same two roads wait after loading
    if (this._base !== null) this.behind = this._free ? 0 : Math.max(0, this.dist - this._base - this._pos);   // turned round? Then you are this far short of your furthest point
    const s = this._on ? this.at : this.s;          // back on the road before this one? Then the last place on this one counts
    const o = { v: SAVE_VERSION, rng: this.rng.s, at: this.at == null || this._free ? null : Math.max(0, Math.round((s - (this.leg ? this.leg.runUp || 0 : RUN_UP)) * 10) / 10) }; for (const k of KEEP) o[k] = this[k]; o.photos = o.photos.map((p, i, a) => (p.url && i < a.length - 4 ? { ...p, url: undefined } : p));   // pictures are big: keep the last few
    return JSON.parse(JSON.stringify(o));
  }
  static load(json, meta = null) {                  // throws if the save cannot be read
    const d = typeof json === 'string' ? JSON.parse(json) : json;
    if (!d || !d.v || d.v > SAVE_VERSION || !d.spec) throw new Error('not a saved trip');
    const t = new Trip({ seed: d.seed, pack: d.pack, bike: bikeOf(d.bike).id, meta });          // a save from before there was a choice: the Transalp
    for (const k of KEEP) if (d[k] !== undefined) t[k] = structuredClone(d[k]);
    t.rng.s = d.rng >>> 0;
    t._start(); t._loaded = true; t.at = t._resume = d.at == null ? null : d.at + RUN_UP; t._free = t.atStop && t.at === null;
    return t;
  }

  // ---- roads
  // New trip: the first road. Loaded trip: the road it was on, whole; put the bike at trip.at (null = at its start) and take away what
  // isUsed() says. Saved at a stop: only the last bit of that road. visited: that stop has been opened already.
  firstSpec() {
    if (!this._loaded || !this.atStop) return this.spec;
    if (!this._free) return { ...this.spec, visited: true };
    return { ...this.spec, length: 450, trouble: [], amount: 0, twist: Math.min(this.spec.twist, 0.3), treats: { coin: 0, can: 0, tools: 0, parcel: 0, photo: 0, ramp: 0 }, meets: [], visited: true };
  }
  // Taken or met before the trip was saved? The road is laid out afresh after loading, so it counts: three cans taken = the first three are gone.
  isUsed(thing) {
    if (thing.kind === 'meet') return this.met.includes(thing.data?.id);
    const k = usedKey(thing), n = this.used[k]; if (!n || thing.group !== 'treat') return false;
    return thing.leg.things.filter(t => usedKey(t) === k).sort((a, b) => a.s - b.s).indexOf(thing) < n;
  }
  makeFork(leg) {
    const s = leg.spec;                             // the road had no room for the ramp? Then the next one owes you a jump
    if (leg.things && s.depth < 3 && !this.forks[s.key] && s.treats.ramp && !leg.things.some(t => t.kind === 'ramp' || t.kind === 'ford')) s.owe = [...new Set([...(s.owe || []), 'jump'])];
    return this._fork(s);
  }
  _fork(spec) {
    if (!this.forks[spec.key]) {
      const pair = makeForkSpecs(this.seed, spec), left = Math.max(0, spec === this.spec && this.leg ? this.leg.length - this.s : spec.length);
      placeMeets(this, pair, new Rng(mixSeed(this.seed, spec.key, 404)), s => { let h = this.time; for (let t = (left + s.length / 2) / 20; t > 0; t -= 5) h += B.clockRate(h % 24) * 5; return h % 24; });
      this.forks[spec.key] = pair;
      const keys = Object.keys(this.forks); if (keys.length > 6) delete this.forks[keys.find(k => +k !== spec.key && +k !== this.spec.key)];
    }
    return this.forks[spec.key];
  }
  _note(spec) {
    this.log.push({ region: spec.region, road: spec.road, km: 0, stop: spec.stop, stopName: spec.stopName });
    if (!this.stats.regions.includes(spec.region)) this.stats.regions.push(spec.region);
  }
  _enter(leg, ev) {
    const first = !this.leg; this.leg = leg;
    if (first) {                                    // also after loading
      if (leg.spec.visited && leg.stop) leg.stop.visited = true;
      return;
    }
    const from = this.spec.region;
    this.spec = leg.spec; this.legStart = this.dist; this.atStop = false; this.stop = null; this.weatherHeld = null; this._free = false; this.used = {}; this.at = null; this.behind = 0; this._told.low = this.fuel > B.LOW_FUEL ? false : this._told.low;
    this._note(this.spec); this._refresh();
    ev.push({ type: 'leg', spec: this.spec });
    const d = this.spec.depth || 0; if (d > 0 && (d < 9 || d % 2)) ev.push({ type: 'faster', top: this.topSpeed, toast: { icon: 'engine', text: B.FASTER[d === 1 ? 0 : (d * 5 + this.seed) % B.FASTER.length].replace('{v}', `${this.topSpeed} km/h`), tone: 'good' } });
    if (from !== this.spec.region) { ev.push({ type: 'region', region: this.spec.region, name: REGION[this.spec.region] }); if (this.stats.regions.length === 6) this.card('allregions'); }
  }

  // ---- every frame while riding (not in scenes, not while paused)
  tick(dt, bike, route, loc = null) {
    const ev = [];
    const flush = () => { for (const t of this.outbox.splice(0)) ev.push({ type: 'toast', toast: t, cue: t.cue }); return ev; };
    if (this.over || !(dt > 0)) return flush();
    if (route.current && route.current !== this.leg) this._enter(route.current, ev);
    loc = loc || route.locate(bike.x, bike.z, this._loc) || this._loc;
    const kmh = bike.speed * 3.6; if (kmh > (this.stats.fastest || 0) && kmh < 400) this.stats.fastest = kmh;
    const leg = this.leg, on = this._on = loc.leg === leg, v = bike.down > 0 ? 0 : Math.abs(bike.speed || 0), dx = v * dt;
    if (on) { this.s = loc.s; this.toStop = leg.stop ? leg.stop.s - loc.s : leg.length - loc.s; }

    // how far: progress along the road, however you get there
    const pos = loc.leg ? loc.leg.startDist + loc.s : 0;
    if (this._base === null) {
      this._base = this._free ? this.dist - leg.length : this._resume !== null ? this.dist - this.behind - pos : this.legStart - pos;
    }
    this._pos = pos;
    if (loc.leg && this._base + pos > this.dist) this._further(this._base + pos - this.dist, ev);

    // petrol, wear, clock
    const f = this.fx, surf = bike.surface || loc.surface || 'tarmac', wet = this.weather === 'rain', snowy = this.weather === 'snow' || surf === 'snow';
    if (!this._free && this.fuel > 0 && this.health > 0) {
      let use = dx * B.FUEL_RATE * (B.FUEL_SURFACE[surf] || 1) * B.fuelByGas(clamp(bike.gas || 0, 0, 1)) * (f.mul.fuel || 1) * B.thirst(bikeOf(this.bike).ride.tank);
      if (snowy) use *= f.mul.fuelSnow || 1;
      if (surf === 'sand') use *= f.mul.fuelSand || 1;
      if (this.boosted) use *= 0.9 - (f.add.boostFuel || 0);
      this.fuel = Math.max(0, this.fuel - use);
      this.health = Math.max(0, this.health - dx / 1000 * (B.WEAR_KM[surf] || 1) * B.wearAt(this.depth) * (f.mul.wear || 1));
    }
    this.passTime(B.clockRate(this.time) * dt, ev);
    const part = B.partOfDay(this.time);
    if (part !== this._part) { this._part = part; ev.push({ type: 'daypart', part }); }

    // weather moves in shortly after the fork, and sometimes clears up near the end
    if (on && this.weatherHeld !== this.spec.key) {
      if (this.s > 120 && this.weather !== this.spec.weather) this._sky(this.spec.weather, ev);
      if (this.s > 120 && this.spec.weather !== 'clear' && this.spec.weather !== 'cloudy' && this.s > leg.length * 0.84) { this.weatherHeld = this.spec.key; if (this.spec.key % 5 < 2) this._sky('cloudy', ev); }
    }

    // warnings and trouble
    const T = this._told, say = (key, when, icon, text, tone, type) => { if (!when) { T[key] = false; return; } if (!T[key]) { T[key] = true; ev.push({ type, toast: { icon, text, tone }, cue: type === 'lowfuel' ? 'lowfuel' : undefined }); } };
    say('low', this.fuel < B.LOW_FUEL && this.fuel > 0, 'fuel', 'Getting low on petrol', 'info', 'lowfuel');
    say('empty', this.fuel <= 0, 'fuel', 'The tank is dry. Roll to a stop.', 'bad', 'empty');
    say('worn', this.health < B.LIMP && this.health > 0, 'health', 'The bike is limping. Take it easy.', 'info', 'limp');
    say('dead', this.health <= 0, 'health', 'The bike needs a rest. Roll to a stop.', 'bad', 'broken');
    this._trouble(dt, v, bike, leg, ev);
    this._clock = (this._clock || 0) + dt;
    if (!this._free && this.fuel < 74) this._tip('fuel');
    if (this.health < 93) this._tip('wear');
    if ((this._tipT -= dt) <= 0 && this._tips.length) { this._tipT = 7; const id = this._tips.shift(); ev.push({ type: 'tip', id, toast: { ...TIPS[id], tone: 'info' } }); }
    return flush();
  }
  _further(m, ev) {
    const a = this.dist, b = (this.dist += m), k = b / 1000, f = this.fx, crossed = n => a < n * 1000 && b >= n * 1000;
    const row = this.log[this.log.length - 1]; row.km += m / 1000;
    if (this.weather === 'rain') { this.stats.rainKm += m / 1000; if (this.stats.rainKm >= 5) this.card('rain5'); this.rainM += m; if (this.rainM >= 1000) { this.rainM -= 1000; if (f.add.rainKm) { this._coins(f.add.rainKm); this.say('rain', `+${f.add.rainKm} coins for riding in the rain`, 'good', 'coin'); } } }
    if (this.dark) this.stats.nightKm += m / 1000;
    if (Math.floor(b / 1000) > Math.floor(a / 1000)) {
      if (f.add.coinKm) { const n = f.add.coinKm * (this.dark && f.set.nightDog ? 2 : 1); this._coins(n); this.say('dog', `The dog found ${n} coins`, 'good', 'dog'); }
      if (f.add.coinCoastKm && this.spec.region === 'coast') { this._coins(f.add.coinCoastKm); this.say('wave', `+${f.add.coinCoastKm} coins from a fellow surfer`, 'good', 'coin'); }
      if (Math.floor(k) % 5 === 0) ev.push({ type: 'distance', km: Math.floor(k), toast: { icon: 'distance', text: `${Math.floor(k)} km from home`, tone: 'good' } });
    }
    for (const n of KM_CARDS) if (crossed(n)) this.card(`km${n}`);
    const best = this.meta.stats.longestKm;
    if (this.meta.stats.trips && best > 1 && a / 1000 <= best && k > best) ev.push({ type: 'best', toast: { icon: 'star', text: 'Further than ever before', tone: 'good' } });
  }
  _sky(w, ev) { if (this.weather === w) return; const was = this.weather; this.weather = w; this._refresh(); ev.push({ type: 'weather', weather: w, was }); }
  passTime(h, ev = null) {                          // a new day starts at five in the morning
    const from = this.time < 5 ? this.time + 24 : this.time, to = from + h;
    const days = Math.floor((to - 5) / 24) - Math.floor((from - 5) / 24);
    this.time = to % 24; this.day += days;
    if (days && ev) ev.push({ type: 'newday', day: this.day, toast: { icon: 'clear', text: `Day ${this.day}`, tone: 'info' } });
  }
  sleep(until) {
    this.passTime(((until - this.time) % 24 + 24) % 24);
    if (!['clear', 'cloudy'].includes(this.weather)) this.weather = 'cloudy';
    this.weatherHeld = this.spec.key; this._refresh();
  }

  // Stopped with an empty tank or a tired bike? One 'trouble' event, and again every few seconds until something is done about it.
  // Beside a stop or a person you get a moment to press the button; rolling up to one, you may roll. But never longer than 8 s at a crawl.
  _trouble(dt, v, bike, leg, ev) {
    if (this.fuel > 0 && this.health > 0) { this._still = this._slow = this._dry = 0; return; }
    if (bike.down > 0) return;
    const reach = (leg.stop && !leg.stop.visited && this.toStop > -32 && this.toStop < 60) || (leg.things || []).some(t => t.kind === 'meet' && !t.data.done && !t.data.met && !this.met.includes(t.data.id) && Math.abs(t.x - bike.x) < 38 && Math.abs(t.z - bike.z) < 38);
    this._still = v < 1 ? this._still + dt : Math.min(this._still, 0); this._slow = v < 1.5 ? this._slow + dt : 0; this._dry = v < 5 ? this._dry + dt : 0;
    if (this._still < (reach ? 4 : 0.7) && this._slow < 8 && this._dry < 25) return;
    this._still = -3; this._slow = 3; this._dry = 20; ev.push({ type: 'trouble', kind: this.health <= 0 ? 'bike' : 'fuel' });
  }
  _tip(id) { const seen = (this.meta.tips ||= {}); if (!seen[id]) { seen[id] = 1; this._tips.push(id); } }

  // ---- the horn, at somebody or something near. A toast, or null. Only words
  honk(thing) {
    const who = thing?.kind === 'meet' ? ENCOUNTER[thing.data?.id] : null, now = this._clock || 0, h = thing && (this._honked[thing.id] ||= { n: 0 });
    if (!thing || (thing.kind === 'meet' && !who) || now < this._honkT || h.n >= 2) return null;
    this._honkT = now + 2.5; if (h.n && this.fun.chance(0.5)) return null;
    const a = answer(this.fun, thing, who, this._said); if (!a) return null;
    h.n++; this._said = a.text; return { icon: a.icon, text: this.words(a.text), tone: 'info' };
  }

  // ---- the bike picked something up. quiet: a coin; count it, don't make a fuss
  take(thing) {
    const f = this.fx, k = usedKey(thing); if (!thing.leg || thing.leg.spec.key === this.spec.key) this.used[k] = (this.used[k] || 0) + 1;
    if (thing.data?.detour && thing.kind !== 'coin') return this._found(thing);
    if (thing.kind === 'coin') {
      const n = B.COIN + (this.dark || this.weather === 'fog' ? f.add.coinDark || 0 : 0); this._coins(n);
      return { icon: 'coin', text: `+${n}`, tone: 'good', quiet: true, cue: 'coin' };
    }
    if (thing.kind === 'can') {
      const n = Math.round(this.rng.range(...B.CAN) * this.canMul), had = this.fuel; this.fuel = Math.min(this.tank, had + n); this.stats.cans++;
      const got = Math.round(this.fuel - had); return { icon: 'can', text: got ? `+${got}% petrol` : 'A can of petrol, and the tank is full already', tone: 'good', cue: 'can' };
    }
    if (thing.kind === 'tools') {
      const n = Math.round(this.rng.range(...B.TOOLS) * (f.mul.tools || 1)), had = this.health;
      if (had > 96 && this.items.kit < 3) { this.items.kit++; return { icon: 'tools', text: 'A repair kit, kept for later', tone: 'good', cue: 'tools' }; }
      this.health = Math.min(100, had + n);
      return { icon: 'tools', text: `Bike mended ${Math.round(this.health - had)}%`, tone: 'good', cue: 'tools' };
    }
    if (thing.kind === 'parcel') { this._parcel(); this.outbox.pop(); this._tip('parcel'); return { icon: 'parcel', text: 'A parcel! Open it at the next stop', tone: 'good', cue: 'parcel' }; }
    if (thing.kind === 'photo') { const p = this.addPhoto(); this.outbox = this.outbox.filter(t => t.icon !== 'photo'); return { icon: 'photo', text: p.title, tone: 'good', cue: 'photo', photo: p }; }
    return { icon: 'gift', text: 'Something nice', tone: 'good' };
  }

  // Something at the end of a small way round, off the road: the same thing, warmer words and a little extra.
  _found(thing) {
    const t = this.take({ kind: thing.kind }), n = 8; this.used[thing.kind]--;
    this._coins(n); this.card('sideways'); this.moment(3, 'You followed a trail of coins into the grass, and it was right.');
    const text = `${this.fun.pick(WANDER)} ${{ parcel: 'A parcel', can: t.text, tools: t.text, photo: t.text }[thing.kind] || 'Something nice'}, and ${n} coins`;
    if (thing.kind === 'photo') this.say('photo', text, 'good');     // the lead shows photos its own way, so this one is said separately
    return { ...t, text, detour: true };
  }

  // ---- something from bike.events. Returns a toast, or null if it was nothing
  hit(e) {
    const f = this.fx, soft = this.boosted ? 0.8 : 1, kind = (e.solid || e.thing || {}).kind;
    const hurt = n => { const had = this.health; if (!this._free) this.health = Math.max(0, had - n); if (had > this.health) this._tip('wear'); return had - this.health; };
    if (e.type === 'crash') {
      this.stats.falls++; if (this.stats.falls === 5) this.card('falls5');
      for (const j of this.jobs) if (j.fragile) j.lost += 8;
      if (f.set.teddy && this.teddy) { this.teddy = false; return { icon: 'teddy', text: 'Oof. The teddy took that one.', tone: 'info' }; }
      const n = hurt(clamp(12 + (e.v - 12) * 0.45, 12, 18) * (f.mul.crash || 1));
      return { icon: 'health', text: `${this.rng.pick(OOF)} −${Math.round(n)}%`, tone: 'bad' };
    }
    if (e.type === 'knock') {
      if (kind === 'cone' || kind === 'bush' || e.v < 2) return null;
      const n = hurt(clamp(2 + (e.v - 3) * 0.33, 1, 5) * (f.mul.knock || 1) * soft); this.stats.knocks++;
      for (const j of this.jobs) if (j.fragile) j.lost += 2;
      return { icon: 'health', text: kind === 'sheep' ? 'The sheep is fine. The sheep is offended.' : `Knock. −${Math.max(1, Math.round(n))}%`, tone: 'bad' };
    }
    if (e.type === 'land') {
      if (e.air > 0.55) this.stats.jumps++;
      this.stats.air = Math.max(this.stats.air, e.air || 0);
      if (e.air > 0.8) { this.card('air'); this.moment(4, `Both wheels off the ground for ${e.air.toFixed(1)} seconds.`); }
      const n = e.v > 6.5 && f.mul.bumpHurt !== 0 ? hurt(clamp(1 + (e.v - 6.5) * 0.5, 1, 3) * soft) : 0;
      if (n) return { icon: 'spring', text: `Hard landing. −${Math.max(1, Math.round(n))}%`, tone: 'bad' };
      return e.air > 0.8 ? { icon: 'ramp', text: this.rng.pick(['Wheee.', 'Hello, birds.', 'Lovely.']), tone: 'good' } : null;
    }
    if (e.type === 'bump' && f.mul.bumpHurt !== 0 && (kind === 'pothole' || kind === 'branch') && e.v > 8) {
      const n = hurt((kind === 'pothole' ? clamp(1 + (e.v - 8) / 14, 1, 2) : 0.7) * soft);
      return kind === 'pothole' && n ? { icon: 'potholes', text: `Pothole. −${Math.max(1, Math.round(n))}%`, tone: 'bad' } : null;
    }
    return null;
  }

  // ---- scenes
  stopScene(leg) {
    if (leg?.spec && leg.spec.key !== this.spec.key) return null;
    if (leg?.stop) leg.stop.visited = true;
    this.atStop = true;
    return openStop(this, leg);
  }
  meetLabel(thing) { const e = ENCOUNTER[thing?.data?.id]; return e && !thing.data.done && !this.met.includes(e.id) ? `Stop for ${(/^(An?|The|Two|Your|Somebody's) /.test(e.who) ? e.who[0].toLowerCase() + e.who.slice(1) : e.who).split(',')[0]}` : null; }
  meetScene(thing) {
    const e = ENCOUNTER[thing?.data?.id];
    if (!e || thing.data.done || this.met.includes(e.id)) return null;
    thing.data.done = true; this.meeting(e.id);
    return meetingScene(this, e);
  }
  meeting(id) {
    this.met.push(id); this.later = this.later.filter(l => l.id !== id);
    const n = this.fx.add.meetCoins; if (n) { this._coins(n); this.say('flag', `+${n} coins, for the flag`, 'good', 'coin'); }
  }
  troubleScene() { return troubleScene(this); }
  goHome() { this.over ||= 'home'; }

  arrive(kind, name) {                              // called once per stop
    this.stats.stops++; this.teddy = true; this.card(`stop_${kind}`);
    const f = this.fx;
    if (f.add.stopFix && this.health < 100) this.apply({ health: f.add.stopFix });
    if (f.set.thermos && kind !== 'cafe') this.apply({ boost: 'Tea from the thermos' });
    if (this.stats.stops === 1) this.moment(1, `The first stop was ${name}.`);
  }
  partScene({ title, text, back, ids = null }) {
    ids = ids || rollParts(this.rng, this.parts, 3, this.depth);
    if (!ids.length) { this.apply({ coins: 30 }); return back(); }
    return new Scene(this, { kind: 'parts', id: 'parts', title, sub: 'Choose one', art: 'parcel', text, options: [
      ...ids.map(id => ({ id: `part_${id}`, label: PART[id].name, note: PART[id].text, icon: PART[id].icon, part: plain(PART[id], this.bike), act: () => { this.addPart(id); return back(); } })),
      { id: 'coins', label: 'Rather have coins', icon: 'coin', leave: true, note: '+15 coins', act: () => { this.apply({ coins: 15 }); return back(); } }] });
  }
  openParcel(back) {
    // counted as opened once you have chosen, so closing the page in between loses nothing
    const next = back; back = () => { this.parcels = Math.max(0, this.parcels - 1); if (this.fx.add.parcelCoins) this.apply({ coins: this.fx.add.parcelCoins }); return next(); };
    const ids = rollParts(this.rng, this.parts, 3 + (this.fx.add.parcelPick || 0), this.depth);
    return this.partScene({ title: 'The parcel', text: this.rng.pick(['Brown paper, a lot of string, and a smell of garage.', 'It rattles. That could be anything, and it is.', 'No name on it. Just "fragile", crossed out.', 'Somebody packed this with love and far too much tape.']), back, ids });
  }

  // ---- what happens to you
  say(icon, text, tone = 'info', cue) { this.outbox.push({ icon, text: this.words(text), tone, ...(cue ? { cue } : {}) }); }
  _coins(n) { this.coins = Math.max(0, this.coins + n); if (n > 0) this.stats.coins += n; }
  _parcel() { this.parcels++; this.say('parcel', 'A parcel to open at the next stop', 'good', 'parcel'); }
  apply(fx) {
    if (fx.coins) { this._coins(fx.coins); if (fx.coins > 0) this.say('coin', `+${fx.coins} coins`, 'good', 'coin'); }
    if (fx.fuel) { const had = this.fuel; this.fuel = clamp(had + fx.fuel, 0, this.tank); this.say('fuel', `${fx.fuel > 0 ? '+' : '−'}${Math.round(Math.abs(this.fuel - had))}% petrol`, fx.fuel > 0 ? 'good' : 'info', fx.fuel > 0 ? 'can' : undefined); }
    if (fx.health) { const had = this.health; this.health = clamp(had + fx.health, 0, 100); const n = Math.round(Math.abs(this.health - had)); if (n) this.say('health', fx.health > 0 ? `Bike mended ${n}%` : `−${n}% bike`, fx.health > 0 ? 'good' : 'info', fx.health > 0 ? 'tools' : undefined); }
    if (fx.time) this.passTime(fx.time);
    if (fx.friend) { this.friendNames.push(fx.friend); this.say('friend', 'One more friend to call', 'good'); }
    if (fx.part && fx.part !== 'pick') this.addPart(fx.part);
    if (fx.parcel) this._parcel();
    if (fx.can) { if (this.items.can < this.canRoom) { this.items.can++; this.say('can', 'A spare can, for later', 'good', 'can'); } else this.apply({ fuel: B.SPARE_CAN }); }
    if (fx.kit) { this.items.kit++; this.say('tools', 'A repair kit, for later', 'good', 'tools'); }
    if (fx.boost) { this.boost = { name: fx.boost, until: this.depth + 1 + (this.fx.add.boostLegs || 0) }; this.say('cup', `${fx.boost}: petrol lasts longer and knocks hurt less on the next road`, 'good'); }
    if (fx.photo) this.addPhoto(fx.photo);
    if (fx.card) this.card(this.words(fx.card));
    if (fx.later && !this.met.includes(fx.later.id) && !this.later.some(l => l.id === fx.later.id)) { this.later.push({ id: fx.later.id, depth: this.depth + fx.later.in, stop: !!fx.later.stop }); this.stats.helped++; }
    if (fx.job) { this.jobs.push(makeJob(fx.job, this)); this.say('parcel', `Job: ${makeJob(fx.job, this).text}`, 'info'); }
    if (fx.weather && this.weather !== fx.weather) { this.weather = fx.weather; this._refresh(); }
    if (fx.weather) this.weatherHeld = this.spec.key;
    if (fx.moment) this.moment(...fx.moment);
    if (fx.kit || fx.can || fx.fuel || fx.health) this._refresh();
  }
  addPart(id, silent = false) {
    if (!PART[id] || this.has(id)) { if (PART[id]) this._coins(20); return; }
    const pairs = pairsOf(this.parts).length, now = PART[id].fx.now || {};
    this.parts.push(id); this._refresh();
    if (silent) { if (now.can) this.items.can++; if (now.fuel) this.fuel += now.fuel; return; }
    this.say(PART[id].icon, PART[id].name, 'good', 'part'); this.apply(now);
    const got = pairsOf(this.parts); if (got.length > pairs) this.say('star', `${got[got.length - 1].name}: ${got[got.length - 1].text}`, 'good');
    if (this.parts.length === 5) this.moment(3, 'By then the bike was more parts than bike.');
  }
  useItem(what) {                                   // also from the pause menu: 'can' or 'kit'
    if (what === 'can' && this.items.can && this.fuel < this.tank - 5) { this.items.can--; this.apply({ fuel: this.canSize }); return true; }
    if (what === 'kit' && this.items.kit && this.health < 95) { this.items.kit--; this.apply({ health: this.kitSize }); return true; }
    return false;
  }
  // addPhoto('title') or addPhoto() = a photo you can sell or post. addPhoto({ url }) = the picture itself: goes with the
  // photo just taken, or, when the player pressed the camera button, becomes a keepsake of its own (not for sale).
  addPhoto(title = null) {
    if (title && typeof title === 'object') {
      const url = title.url, last = this.photos.findLast(p => !p.again);
      if (last && !last.url && Math.abs(last.km - this.km) < 0.25) { last.url = url; return last; }
      const n = this.photos.length, p = this.addPhoto(); this.photos.length = n + 1; p.url = url; p.sent = true; return p;
    }
    const part = B.partOfDay(this.time), light = part === 'night' ? 'night' : part === 'golden' || part === 'dusk' || part === 'dawn' ? 'golden' : 'day';
    const p = { region: this.spec.region, light, part, weather: this.weather, km: Math.round(this.dist / 100) / 10, day: this.day, title: this.words(title) || `${REGION[this.spec.region]}, ${DAYPART[part]}`, sent: false };
    this.photos.push(p); this.stats.photos++;
    for (let i = 0; i < (this.fx.add.photoExtra || 0); i++) this.photos.push({ ...p, title: `${p.title}, again`, again: true });
    this.say('photo', p.title, 'good', 'photo');
    this.card(`${this.spec.region}_${light}`);
    return p;
  }
  card(id) {                                        // a postcard for the scrapbook, once per trip
    if (!POSTCARD[id] || this.cards.includes(id)) return;
    this.cards.push(id);
    if (addCard(this.meta, id)) { this.newCards.push(id); this.say('postcard', `New postcard: ${POSTCARD[id].title}`, 'good', 'postcard'); }
  }
  words(text) { return forBike(text, this.bike); }   // {bike} and {this|that}: see words.js
  moment(w, text) { text = this.words(text); if (!this.moments.some(m => m.text === text)) this.moments.push({ w, text, km: Math.round(this.dist / 100) / 10 }); }

  // ---- hearsay about the fork ahead. Always true
  gossip(which) {
    const pair = this._fork(this.spec), side = i => (i ? 'the right-hand road' : 'the left-hand road');
    const facts = pair.flatMap((s, i) => {
      const out = [], t = s.treats, add = (w, tip, text) => out.push({ w, i, tip, text: `On ${side(i)}, to ${s.stopName}, ${text}` });
      if (t.parcel) add(9, 'parcel', 'there is a parcel lying by the road.');
      if (t.can) add(7, 'can', t.can > 1 ? `there are ${t.can} cans of petrol to be found.` : 'somebody lost a can of petrol.');
      if (t.tools) add(6, 'tools', 'somebody dropped their tools.');
      if (s.meets.length) { const w = ENCOUNTER[s.meets[0]].who; add(5, 'meet', /^(A|An|Your|Two|The|Somebody) ?/.test(w) ? 'there is somebody by the road.' : `someone has seen ${w.split(',')[0]}.`); }
      if (t.photo) add(4, 'photo', 'there is a spot everybody takes a picture of.');
      if (t.ramp) add(3, 'ramp', 'there is a bump that makes you fly a little.');
      add(1, 'coins', `there are about ${Math.max(5, Math.round(t.coin / 5) * 5)} coins waiting.`);
      return out;
    }).sort((a, b) => b.w - a.w);
    const pick = f => { if (!f) return ''; pair[f.i].tip = f.tip; this.told[pair[f.i].key + f.tip] = 1; return f.text; };
    const fresh = facts.filter(f => !this.told[pair[f.i].key + f.tip]);
    if (which === 'both') return [pick(facts.find(f => f.i === 0)), pick(facts.find(f => f.i === 1))].join(' ');
    return pick(fresh[0] || facts[0]);
  }

  // ---- numbers others read
  get friends() { return this.friendNames.length; }
  get km() { return this.dist / 1000; }
  get depth() { return this.spec.depth; }
  get dark() { return this.time >= 20.5 || this.time < 5.5; }
  get boosted() { return !!this.boost && this.depth <= this.boost.until; }
  get jobRoom() { return 2 + (this.fx.add.jobRoom || 0); }
  get canRoom() { return 1 + (this.fx.add.canRoom || 0); }
  get canMul() { return this.fx.mul.can || 1; }
  get canSize() { return Math.round(B.SPARE_CAN * this.canMul); }
  get kitSize() { return Math.round(B.KIT * (this.fx.mul.tools || 1)); }
  get topSpeed() { return Math.round(bikeOf(this.bike).ride.top * (this.fx.mul.top || 1) * B.paceAt(this.spec.depth || 0)); }
  get limping() { return this.health < B.LIMP; }
  get gear() { return this.parts.map(id => PART[id].gear).filter(Boolean); }
  get partList() { return this.parts.map(id => plain(PART[id], this.bike)); }
  get pairList() { return pairsOf(this.parts).map(p => ({ name: p.name, text: p.text })); }
  has(id) { return this.parts.includes(id); }
  price(v) { return Math.max(1, Math.round(v * B.priceAt(this.depth))); }
  payFor(job) { return Math.round(Math.max(job.pay / 2, job.pay - job.lost) * (this.fx.mul.jobPay || 1)); }
  jobPay(id) { const j = makeJob(id, this); return `Pays ${this.payFor(j)} coins${JOB[id].fragile ? ', less if it gets shaken' : ''}`; }
  lastRegionName() { const l = this.log.map(r => r.region).filter(r => r !== this.spec.region); return l.length ? REGION[l[l.length - 1]] : 'the first bend'; }
  hud(speed = 0) {
    return { fuel: this.fuel, tank: this.tank, health: this.health, coins: this.coins, dist: this.dist, best: this.meta.stats.longestKm * 1000, speed, time: this.time, day: this.day, friends: this.friends, jobs: this.jobs,
      weather: this.weather, toStop: this.toStop, stopKind: this.spec.stop, stopName: this.spec.stopName, limp: this.limping, parcels: this.parcels, items: this.items, boost: this.boosted ? this.boost.name : null };
  }

  // ---- for the bike. The same object every time, so it can be read 120 times a second
  get mods() { const m = this._mods; m.limp = this.health < B.LIMP && this.health > 0; m.noFuel = this.fuel <= 0 || this.health <= 0; return m; }
  _refresh() {
    const f = (this.fx = gather(this.parts)), g = f.mul, m = this._mods, wet = this.weather === 'rain' ? g.gripWet || 1 : 1;
    this.tank = Math.round(100 * bikeOf(this.bike).ride.tank) + (f.add.tank || 0); this.fuel = Math.min(this.fuel, this.tank);
    const d = this.spec?.depth || 0; m.top = (g.top || 1) * B.paceAt(d) / B.TOP_AT_ONE; m.accel = (g.accel || 1) * B.pullAt(d); m.brake = g.brake || 1; m.bump = g.bump || 1; m.wind = g.wind || 1; m.weather = this.weather;
    m.grip = { tarmac: (g.gripTarmac || 1) * wet, gravel: (g.gripGravel || 1) * wet, dirt: (g.gripDirt || 1) * wet, sand: g.gripSand || 1, mud: (g.gripMud || 1) * wet, grass: (g.gripGrass || 1) * wet, puddle: g.gripWet || 1, ford: g.gripWet || 1, snow: g.gripSnow || 1, ice: g.gripIce || 1 };
  }

  // ---- the end. Safe to call twice; the kilometres are only added to the scrapbook once
  summary() {
    if (this.over === 'home') this.card('home');
    if (this.over) { addTrip(this.meta, this); if (!this.meta.cards.bothbikes && BIKES.every(b => this.meta.rode[b.id])) this.card('bothbikes'); }
    const r = this.recorded || { longest: false, unlocks: [] }, best = this.moments.slice().sort((a, b) => b.w - a.w)[0];
    const people = this.met.map(id => ENCOUNTER[id]).filter(e => e.where === 'road' || e.chain).map(e => ({ id: e.id, name: e.who, art: e.art })), names = new Set(people.map(p => p.name));
    const n = this.log.length, here = this.log[n - 1];
    return {
      over: this.over, bike: this.bike, km: Math.round(this.km * 10) / 10, dist: this.dist, days: this.day, time: this.time, stops: this.stats.stops, photos: this.photos, people: people.filter(p => names.delete(p.name)),
      parts: this.partList, pairs: this.pairList, stats: this.stats, longest: r.longest, best: this.meta.stats.longestKm,
      title: this.atStop ? `As far as ${here.stopName}` : n > 1 && here.km < 0.5 ? `A little past ${this.log[n - 2].stopName}` : `On the way to ${here.stopName}`,
      why: { fuel: 'The tank ran dry, and it was a nice place to stop.', bike: 'The bike had done enough, and so had you.', home: 'You turned round, because you wanted to.' }[this.over] || '',
      line: best ? best.text : 'A road, a bike, and some weather.', lines: this.moments.slice().sort((a, b) => b.w - a.w).slice(0, 4).map(m => m.text),
      log: this.log.map(l => ({ ...l, km: Math.round(l.km * 100) / 100 })), cards: this.newCards.map(id => POSTCARD[id]), unlocks: r.unlocks,
    };
  }
}

// Starting a new trip while an old one is still saved: finish the old one kindly, so its kilometres count.
export function wrapUp(json, meta) { try { const t = Trip.load(json, meta); t.goHome(); return t.summary(); } catch { return null; } }
