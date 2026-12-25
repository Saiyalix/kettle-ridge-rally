// Every number that decides how far a trip goes. Change one, then run a few hundred simulated trips.

export const DAY_START = 8.5;                      // the trip starts at half past eight
export const FULL_TANK_M = 7800;                   // a full tank, ridden normally
export const FUEL_RATE = 100 / FULL_TANK_M;        // % per metre on tarmac
// A bike with a smaller tank also drinks less, though not quite as much less: it gets a little less far on a tank, and a little further on a can.
// Together that comes out the same (tests/trips.test.js rides both). tank: size, 1 = the Transalp's (ride.tank in src/core/bikes.js).
export const thirst = tank => 0.5 + 0.5 * tank;
export const FUEL_SURFACE = { tarmac: 1, gravel: 1.06, dirt: 1.1, sand: 1.2, snow: 1.14, grass: 1.2, scree: 1.25, mud: 1.35, puddle: 1.05, ice: 1, ford: 1.3 };
export const fuelByGas = gas => 0.78 + 0.34 * gas; // about 1 at a normal two-thirds gas
export const CAN = [18, 25];                       // % from a can on the road
export const SPARE_CAN = 28;                       // % from a can you carry
export const KIT = 25;                             // % bike from a repair kit you carry
export const TOOLS = [14, 20];                     // % bike from tools on the road
export const COIN = 3;                             // a coin on the road
export const WEAR_KM = { tarmac: 1.2, gravel: 1.8, dirt: 2.1, sand: 2, snow: 1.7, grass: 2, scree: 3, mud: 2.6, puddle: 1.2, ice: 1, ford: 2 }; // % bike per km
export const priceAt = depth => 1 + 0.03 * Math.min(depth, 40);   // things cost a little more far from home
const far = depth => 0.55 + 0.65 * (1 - Math.exp(-depth / 4)) + 0.055 * depth;   // 0.55 at home, 1.4 after 6 forks, 2 after 15
export const petrolPrice = d => far(d) * 1.15, repairPrice = d => far(d) * 0.8;   // coins per %
export const wearAt = depth => 1 + 0.22 * depth + 0.019 * depth * depth;                 // and an old bike feels the kilometres
export const FRIEND_FILL = 50;                     // a friend brings half a tank, or fixes the bike to half
export const LOW_FUEL = 20;
export const LIMP = 18;                            // below this the bike is slower

// How dark or light it is decides how fast the clock runs: 15 light hours in 400 s, 9 dark ones in 140 s.
export const clockRate = h => (h >= 6 && h < 21 ? 15 / 400 : 9 / 140);
export function partOfDay(h) {
  return h < 5 || h >= 21 ? 'night' : h < 7.5 ? 'dawn' : h < 11 ? 'morning' : h < 16.5 ? 'day' : h < 19.5 ? 'golden' : 'dusk';
}

// The bike wakes up during a trip: tame on the first road, quick later on. depth = how many forks you have passed.
// Top speed on tarmac in km/h: 75 at the start, 84, 92, 99 ... 111 after 5 forks, 127 after 8, 147 after 14, never quite 175. Parts come on top.
const awake = depth => 1 - Math.exp(-depth / 11);
export const TOP_AT_ONE = 135;                     // what mods.top = 1 means in src/physics/bike.js
export const paceAt = depth => 75 + 100 * awake(depth);
export const pullAt = depth => 0.8 + 0.55 * awake(depth);
export const FASTER = ['The engine likes this. Up to {v} now.', 'Running sweeter by the mile: {v}.', 'She is waking up. Top speed {v}.', 'A bit more go in her: {v}.', 'Everything has loosened up nicely: {v}.',
  'Hold on to your sandwiches: {v}.', 'Brake a little earlier from here on: {v}.', 'That is a proper hum. {v}.', 'The corners come sooner now: {v}.'];
