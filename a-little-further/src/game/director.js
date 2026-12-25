// Which two roads a fork offers. Decided only by the trip's seed and the road you are on (its `key`), never by how you
// ride. The exception is who you meet, which trip.js adds: people remember you.
//
// Extra RoadSpec fields: key (this road's own seed), tone (0 easy .. 1 rough), age (stretches in this region so far),
// dry (stretches since petrol), reserve (% petrol left at the end after a full tank at the last station, ridden normally), clock (rough hour).
import { Rng, clamp, lerp, mixSeed } from '../core/math.js';
import { CAN, DAY_START, FUEL_RATE, FUEL_SURFACE, clockRate } from './balance.js';
import { stopName } from './words.js';

const NEXT = {                                      // regions that lie side by side
  meadow: { pines: 3, coast: 3, autumn: 2 }, pines: { meadow: 2, snow: 3, autumn: 2 }, coast: { meadow: 2, canyon: 2, autumn: 2 },
  autumn: { meadow: 1.5, pines: 2, canyon: 3 }, canyon: { autumn: 2, coast: 3 }, snow: { pines: 3, autumn: 2 },
};
const ROADS = {                                     // by tone: easy, middling, rough
  meadow: [{ tarmac: 1 }, { gravel: 3, tarmac: 1, dirt: 1 }, { dirt: 3, gravel: 1.5 }],
  pines: [{ tarmac: 4, gravel: 1 }, { gravel: 4, dirt: 1 }, { dirt: 2.5, gravel: 2 }],
  coast: [{ tarmac: 1 }, { gravel: 2, sand: 1, tarmac: 1 }, { sand: 3, gravel: 1 }],
  autumn: [{ tarmac: 1 }, { gravel: 2.5, dirt: 1.5, tarmac: 1 }, { dirt: 3, gravel: 1.5 }],
  canyon: [{ tarmac: 1 }, { gravel: 2, dirt: 2, sand: 1 }, { sand: 2.5, dirt: 2, gravel: 1 }],
  snow: [{ tarmac: 3, gravel: 1 }, { gravel: 2, snow: 2 }, { snow: 1 }],
};
const SKY = {
  meadow: { clear: 5, cloudy: 3, rain: 2, fog: 1, wind: 1 }, pines: { clear: 4, cloudy: 3, rain: 2, fog: 2 },
  coast: { clear: 5, cloudy: 2, wind: 3, rain: 1.3, fog: 1 }, autumn: { clear: 4, cloudy: 2.5, rain: 2, fog: 1.6, wind: 1.5 },
  canyon: { clear: 7, cloudy: 1.5, wind: 3 }, snow: { snow: 4, clear: 4, cloudy: 2, wind: 1, fog: 0.8 },
};
const HILLS = { meadow: 0.35, pines: 0.45, coast: 0.25, autumn: 0.4, canyon: 0.5, snow: 0.7 };
const BAD = { rain: 0.7, fog: 0.7, snow: 0.8, wind: 0.5 };
const STOPS = { garage: 1.3, cafe: 1.3, market: 1.1, camp: 0.8, view: 0.9 };

const LEAST = 30;                                   // every road leaves at least this % for the next one (about 1.8 km)
export const hardness = depth => 1 - Math.exp(-depth / 13);   // 0 at the start, 0.32 after 5 forks, 0.54 after 10, 0.79 after 20
export const isBreather = depth => depth > 2 && depth % 5 === 4;
export const petrolFor = (length, road) => length * FUEL_RATE * FUEL_SURFACE[road];

function troubles(region, road, weather, rng) {
  const t = {};
  if (road === 'tarmac') { t.potholes = 3; t.works = 2; } else t.potholes = 1.5;
  if (region === 'canyon' || region === 'snow') t.rocks = 3; else if (road !== 'tarmac') t.rocks = 1.5;
  if (region === 'pines' || region === 'autumn') t.branches = weather === 'wind' ? 6 : 3;
  if (region === 'meadow' || region === 'coast') t.sheep = 3;
  if (region === 'meadow' || region === 'autumn') { t.cows = 2; t.tractor = 2.2; }
  if (region === 'coast' && road !== 'sand') t.tractor = 0.8;
  if (region !== 'canyon' && region !== 'snow' && (road === 'dirt' || road === 'gravel')) t.mud = weather === 'rain' ? 5 : 1.2;
  if (weather === 'rain') t.puddles = 5; else if (region !== 'canyon' && region !== 'snow') t.puddles = 0.6;
  if (region === 'snow') { t.ice = weather === 'snow' ? 5 : 3; delete t.works; }
  if (road !== 'tarmac' && region !== 'snow' && region !== 'coast') t.ford = 1.4;
  return n => { const out = []; while (out.length < n) { const id = rng.weighted(t); if (!id) break; out.push(id); delete t[id]; if (!Object.keys(t).length) break; } return out; };
}

// The first road. gentle: the very first trip ever starts in Green Hills on tarmac.
// owe: what the first three stretches still have to show you (parcel, photo, jump = a ramp or a ford). There is always somebody by the first road.
export function firstRoad(seed, gentle = false) {
  const key = mixSeed(seed, 101), rng = new Rng(key), region = gentle ? 'meadow' : rng.weighted({ meadow: 3, pines: 3, coast: 2.5, autumn: 2.5 });
  const road = !gentle && rng.chance(0.35) ? 'gravel' : 'tarmac', owe = gentle ? ['jump'] : [rng.weighted({ parcel: 1, photo: 1.4, jump: 1 })], has = k => (owe.includes(k) ? 0 : 1);
  const stop = rng.weighted({ cafe: 3, garage: 1, market: 1.5, view: 1 }), length = gentle ? 1200 : rng.int(115, 140) * 10;
  return {
    region, road, length, twist: gentle ? 0.25 : rng.range(0.25, 0.45), hills: gentle ? 0.25 : rng.range(0.2, 0.5), weather: gentle || rng.chance(0.75) ? 'clear' : 'cloudy', trouble: [], amount: 0,
    treats: { coin: 10, can: 0, tools: 0, parcel: has('parcel'), photo: has('photo'), ramp: has('jump') }, meets: [],
    stop, stopName: stopName(stop, region, rng), depth: 0, owe,
    key, tone: road === 'gravel' ? 0.3 : 0.1, age: 1, dry: 1, reserve: 100 - petrolFor(length, road), clock: later(DAY_START, length),
  };
}

const later = (h, metres) => { for (let t = metres / 20; t > 0; t -= 5) h += clockRate(h) * Math.min(t, 5); return h % 24; };

export function makeForkSpecs(seed, from) {
  const depth = from.depth + 1, rng = new Rng(mixSeed(seed, from.key, 202));
  const D = hardness(depth), rest = isBreather(depth);
  // How rough each road is: usually one easy and one rough.
  let tones = rng.pick([[0.15, 0.8], [0.15, 0.8], [0.2, 0.6], [0.45, 0.95], [0.3, 0.75]]);
  const mild = depth < 4 ? 0.75 + depth * 0.06 : 1;
  tones = tones.map(t => clamp((t + rng.range(-0.08, 0.08)) * mild * (rest ? 0.6 : 1), 0.05, 1));
  const regions = pickRegions(from, rng);
  const fuelAt = from.stop === 'fuel' ? -1 : from.reserve <= lerp(62, 52, D) || from.dry >= 3 ? (rng.chance(0.55) ? 0 : 1) : rng.chance(from.reserve < 76 ? 0.4 : 0.08) ? 0 : -1;
  const pair = [];
  for (let i = 0; i < 2; i++) pair.push(makeRoad(from, { depth, D, rest, tone: tones[i], region: regions[i], petrol: fuelAt === i, other: pair[0] }, rng));
  if (rng.chance(0.5)) pair.reverse();
  pair.forEach((s, i) => { s.key = mixSeed(from.key, depth, i + 1); });
  // More fords where there are streams: about one road in four, and most trips meet one within the first three forks. An rng of its own, so nothing else about a road changes.
  for (const s of pair) {
    const own = new Rng(mixSeed(seed, s.key, 606)); if (s.region === 'snow' || s.region === 'coast' || s.trouble.includes('ford') || !own.chance(depth <= 3 ? 0.26 : 0.11)) continue;
    if (s.trouble.length > 2) s.trouble.pop(); s.trouble.push('ford');
  }
  return pair;
}

function pickRegions(from, rng) {
  const here = from.region, go = () => rng.weighted(NEXT[here]);
  if (!from.depth) { const a = go(); return rng.chance(0.5) ? [here, a] : [a, here]; }   // the first fork: stay, or see something else
  if (from.age < 2) return rng.chance(0.2) ? [here, go()] : [here, here];
  const a = go();
  if (from.age === 2 && rng.chance(0.6)) return rng.chance(0.5) ? [here, a] : [a, here];
  const rest = { ...NEXT[here] }; delete rest[a];
  return [a, rng.weighted(rest)];
}

function makeRoad(from, o, rng) {
  const { depth, D, rest, tone, region, other } = o;
  const same = other && other.region === region;
  const roads = { ...ROADS[region][tone < 0.38 ? 0 : tone < 0.68 ? 1 : 2] };
  if (same) delete roads[other.road];               // two roads through the same country never have the same surface
  const road = rng.weighted(roads) || (other.road === 'tarmac' ? 'gravel' : 'tarmac');

  // Weather: likes to stay as it is. Never two foul roads early on.
  const sky = { ...SKY[region] };
  if (from.weather in sky && depth > 1) sky[from.weather] *= 1.8;
  if (same) sky[other.weather] *= 0.35;
  for (const w in BAD) if (w in sky) sky[w] *= depth < 2 ? 0 : (depth < 4 ? 0.6 : 1) * (rest ? 0.4 : 1) * (other && BAD[other.weather] ? (depth < 5 ? 0 : 0.5) : 1);
  const weather = rng.weighted(sky);

  // Length, petrol and cans: riding normally there is always enough left for the next station (rule 6).
  let length = lerp(1650, 3800, clamp(depth / 13, 0, 1) ** 0.8) * rng.range(0.86, 1.16) * (rest ? 0.85 : 1);
  if (other && Math.abs(length / other.length - 1) < 0.12) length *= length > other.length ? 1.14 : 0.86;
  length = clamp(length, 1350, 3850);
  const have = from.stop === 'fuel' ? 100 : from.reserve;
  let cans = rng.chance((0.18 + 0.16 * tone) * (1 - 0.6 * D)) ? 1 : 0, reserve;
  if (o.petrol) { length = Math.min(length, (have - 6) / (FUEL_RATE * FUEL_SURFACE[road])); reserve = 100; } else {
    const most = (have + 14) / (FUEL_RATE * FUEL_SURFACE[road]);
    length = Math.min(length, most);
    while (have - petrolFor(length, road) + cans * CAN[0] < LEAST && cans < 3) cans++;
    length = Math.min(length, (have + cans * CAN[0] - LEAST) / (FUEL_RATE * FUEL_SURFACE[road]));
    reserve = Math.min(100, have - petrolFor(length, road) + cans * CAN[0]);
  }
  length = Math.floor(length / 10) * 10;

  const amount = clamp((0.14 + 0.72 * D) * lerp(0.6, 1.15, tone) * (rest ? 0.5 : 1), 0, 1);
  const nTrouble = Math.min(rest ? 1 : 3, 1 + (rng.chance(D * 1.1) ? 1 : 0) + (rng.chance(D * tone) ? 1 : 0));
  const trouble = troubles(region, road, weather, rng)(nTrouble);
  let twist = clamp(0.22 + 0.45 * tone + 0.2 * D + rng.range(-0.12, 0.12), 0.1, 1);
  const hills = clamp(HILLS[region] + 0.25 * tone + rng.range(-0.2, 0.2), 0, 1);

  // What the trouble pays.
  const risk = clamp(0.5 * tone + 0.3 * amount + 0.3 * (BAD[weather] || 0), 0, 1), long = length / 1800;
  const treats = {
    coin: Math.round(clamp((5 + 6.5 * risk + rng.range(-1, 1)) * (0.6 + 0.4 * long), 5, 15)),
    can: cans,
    tools: rng.chance(0.12 + 0.25 * risk) ? 1 : 0,
    parcel: rng.chance(0.1 + 0.62 * risk) ? 1 : 0,
    photo: rng.chance(0.25 + 0.4 * risk) ? 1 : 0,
    ramp: rng.chance(0.12 + 0.25 * tone) ? 1 : 0,
  };
  // In the first three stretches you meet a bit of everything, whichever roads you pick.
  const due = (from.owe || []).filter(k => k === 'jump' ? !treats.ramp && !trouble.includes('ford') : !treats[k]);
  for (const k of due) if (k === 'jump') { treats.ramp = 1; twist = Math.min(twist, depth < 2 ? 0.3 : 0.1); if (depth === 2 && road !== 'tarmac' && region !== 'snow' && region !== 'coast') trouble.push('ford'); } else treats[k] = 1;
  let stop = 'fuel';
  if (!o.petrol) {
    const clock = later(from.clock, length), table = { ...STOPS };
    if (clock > 18 || clock < 4) table.camp *= 3.5;
    if (table[from.stop]) table[from.stop] *= 0.12;
    if (other) delete table[other.stop];
    stop = rng.weighted(table);
  }
  return {
    region, road, length, twist, hills, weather, trouble, amount, treats, meets: [], stop, stopName: stopName(stop, region, rng), depth,
    key: 0, tone, dry: stop === 'fuel' ? 0 : from.dry + 1, age: region === from.region ? from.age + 1 : 1, reserve, clock: stop === 'camp' ? 7 : later(from.clock, length),
  };
}
