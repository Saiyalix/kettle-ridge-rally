// Plain names for ids, and the names of places. No rules here.
import { BIKES, bikeOf } from '../core/bikes.js';

// Words about the bike you ride. {bike} is its name; {a sand-coloured one|a grey one} has a version for each bike, in the order of BIKES.
// Every text a trip shows goes through this (Scene, toasts, moments, photos, parts), so a story only has to write the braces.
export const forBike = (text, id) => (typeof text !== 'string' || !text.includes('{') ? text : text.replace(/\{([^{}]*)\}/g, (all, t) => (t === 'bike' ? bikeOf(id).name : t.includes('|') ? t.split('|')[Math.max(0, BIKES.findIndex(b => b.id === id))] : all)));

export const REGION = { meadow: 'Green Hills', pines: 'Pine Woods', coast: 'The Coast', autumn: 'Amber Valley', canyon: 'Red Canyon', snow: 'High Pass' };
export const ROAD = { tarmac: 'Tarmac', gravel: 'Gravel', dirt: 'Dirt track', sand: 'Sand', snow: 'Snow' };
export const WEATHER = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', fog: 'Fog', snow: 'Snowfall', wind: 'Windy' };
export const STOP = { fuel: 'Petrol', garage: 'Garage', cafe: 'Café', market: 'Market', camp: 'Camp', view: 'Viewpoint' };
export const TROUBLE = { rocks: 'Rocks', branches: 'Branches', potholes: 'Potholes', mud: 'Mud', puddles: 'Puddles', ice: 'Ice',
  sheep: 'Sheep', cows: 'Cows', works: 'Roadworks', ford: 'Ford', tractor: 'Tractor' };
export const DAYPART = { night: 'at night', dawn: 'at dawn', morning: 'in the morning', day: 'by day', golden: 'in golden light', dusk: 'at dusk' };

const PEOPLE = ['Benny', 'Ines', 'Rosa', 'Olaf', 'Marta', 'Henk', 'Lou', 'Pilar', 'Tobias', 'Greta', 'Sam', 'Vera', 'Anton', 'Maude', 'Yusuf', 'Dot', 'Emil', 'Nora'];
const PLACE = {
  meadow: [['Clover', 'Barley', 'Long', 'Butter', 'Lark', 'Thistle', 'Under', 'Nether'], ['field', 'combe', 'ford', 'wick', 'down', 'bury']],
  pines: [['Fern', 'Moss', 'Raven', 'Needle', 'Deep', 'Birch', 'Owl', 'Resin'], ['holt', 'hollow', 'wood', 'beck', 'ridge', 'gate']],
  coast: [['Gull', 'Salt', 'Pebble', 'Kelp', 'Lantern', 'Tern', 'Drift', 'Herring'], ['haven', 'mouth', 'bay', 'sands', 'ness', 'quay']],
  autumn: [['Amber', 'Russet', 'Chestnut', 'Cider', 'Acorn', 'Copper', 'Bramble', 'Rook'], ['dale', 'ley', 'brook', 'mill', 'stead', 'grove']],
  canyon: [['Dusty', 'Lizard', 'Copper', 'Echo', 'Tall', 'Ember', 'Rattle', 'Red'], [' Gulch', ' Mesa', ' Wells', ' Bend', ' Flats', ' Rock']],
  snow: [['Frost', 'White', 'Cold', 'Icicle', 'Upper', 'Marmot', 'Bell', 'Winter'], ['horn', 'fell', 'pass', 'crag', 'saddle', 'notch']],
};
export const placeName = (region, rng) => { const [a, b] = PLACE[region]; return rng.pick(a) + rng.pick(b); };

const CAMP_THING = {
  meadow: ['Oaks', 'Hedgehogs', 'Haystacks', 'Gates'], pines: ['Pines', 'Owls', 'Stumps', 'Ferns'], coast: ['Dunes', 'Gulls', 'Shells', 'Buoys'],
  autumn: ['Chestnuts', 'Barrels', 'Walls', 'Squirrels'], canyon: ['Boulders', 'Lizards', 'Cactuses', 'Echoes'], snow: ['Mittens', 'Snowmen', 'Peaks', 'Blankets'],
};
const MADE = {
  cafe: (r, p, n) => ['Café Halfway', `Café ${n}`, `${n}'s Kitchen`, 'The Second Cup', 'The Slow Spoon', 'Café Almost There', `The ${p} Tea Room`, 'Pie First', 'The Steamy Window', 'Café No Hurry',
    { meadow: 'The Muddy Boot', pines: 'The Wooden Spoon', coast: 'Café Low Tide', autumn: 'The Warm Corner', canyon: 'The Only Shade', snow: 'The Thaw' }[r]],
  garage: (r, p, n) => [`${n}'s Garage`, `${n} & Daughters`, 'The Loose Bolt', 'Good Enough Motors', `${p} Motors`, 'The Tenth Spanner', `${n} Fixes Things`, 'It Only Rattles',
    { meadow: 'The Tractor Doctor', pines: 'Sawdust Motors', coast: 'Rust & Sons', autumn: 'The Old Forge', canyon: 'Red Dust Repairs', snow: 'Warm Engine Garage' }[r]],
  fuel: (r, p, n) => ['Two Pumps', `${n}'s Pumps`, `${p} Petrol`, `${p} Services`, 'The Last Drop', 'Fill & Chat', 'Pump Number One', `${n}'s Petrol & Eggs`,
    { meadow: 'Farmgate Fuel', pines: 'Timber Road Petrol', coast: 'Harbour Petrol', autumn: 'Cider Mill Petrol', canyon: 'Next Petrol: Far', snow: 'Top of the Pass Petrol' }[r]],
  market: (r, p, n) => [`${p} Market`, `${p} Saturday Market`, 'Market on the Green', `${n}'s Table Sale`, 'The Everything Market', `${p} Swap Meet`, 'The Tuesday Market (Daily)',
    { meadow: 'Barn Door Market', pines: 'Market in the Clearing', coast: 'Fish & Lampshades', autumn: 'Apple Market', canyon: 'The Shade Market', snow: 'Woolly Market' }[r]],
  camp: (r, p, n, rng) => [`Camp ${rng.pick(['Two', 'Three', 'Seven', 'Old', 'Quiet', 'Lost'])} ${rng.pick(CAMP_THING[r])}`, `Camp ${rng.pick(['Two', 'Four', 'Little', 'Leaning', 'Sleepy'])} ${rng.pick(CAMP_THING[r])}`,
    `Camp ${p}`, `${n}'s Back Field`, 'Camp Flat Enough', 'Camp Slight Slope'],
  view: (r, p, n) => [`${p} Lookout`, `${n}'s Bench`, 'The Long Look', `${p} View`, 'Sandwich Point', 'Worth the Climb', 'Oh, Look',
    { meadow: 'Five Valleys View', pines: 'Above the Trees', coast: 'The End of the Land', autumn: 'Gold Leaf Lookout', canyon: 'The Big Edge', snow: 'Top of Everything' }[r]],
};
export const stopName = (kind, region, rng) => rng.pick(MADE[kind](region, placeName(region, rng), rng.pick(PEOPLE), rng));

export function hours(h) {
  const m = Math.round(h * 60);
  return m <= 0 ? '' : m < 25 ? `${m} minutes` : m < 40 ? 'half an hour' : m < 55 ? `${m} minutes` : m < 75 ? 'an hour' : m < 100 ? 'an hour and a half' : `${Math.round(h)} hours`;
}
export const clock = h => `${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
