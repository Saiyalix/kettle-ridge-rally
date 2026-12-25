// Things you can add to the bike or carry. Effects are data; trip.js reads them.
// Names and texts fit both bikes; {this|that} = the Transalp's words, the CRF's words (words.js, forBike). The effect is the same.
// mul: multiplied together, add: added up, set: switched on. gear: what is seen on the bike.
import { Rng } from '../core/math.js';

const P = (id, name, text, rarity, price, icon, fx, gear = null) => ({ id, name, text, rarity, price, icon, fx, gear });

export const PARTS = [
  // seen on the bike
  P('topbox', 'Top box', 'Room to carry two more jobs. Also a backrest for nobody.', 1, 30, 'topbox', { add: { jobRoom: 2 }, mul: { jobPay: 1.15 } }, 'topbox'),
  P('panniers', 'Panniers', 'Jobs pay half as much again.', 2, 42, 'sidebags', { mul: { jobPay: 1.5 }, add: { jobRoom: 1 } }, 'panniers'),
  P('tankbag', 'Tank bag', 'Full of biscuits. A warm drink lasts one stretch longer.', 1, 26, 'biscuit', { add: { boostLegs: 1 } }, 'tankbag'),
  P('sidebag', 'Side bag', 'Every parcel holds one more thing to choose from, and a few coins.', 1, 26, 'bag', { add: { parcelPick: 1, parcelCoins: 8 } }, 'sidebag'),
  P('crashbars', '{Big crash bars|Crash bars}', 'Knocks and falls hurt the bike a third less.', 2, 46, 'crashbars', { mul: { knock: 0.67, crash: 0.67 } }, 'crashbars_plus'),
  P('handguards', '{Big hand guards|Wide wind shields}', '{Knocks|They click on to the Barkbusters. Knocks} hurt the bike a third less. Branches tickle.', 1, 28, 'shield', { mul: { knock: 0.67 } }, 'handguards'),
  P('foglights', 'Fog lights', 'You spot more: coins are worth 2 extra at night and in fog.', 1, 28, 'lamp', { add: { coinDark: 2 } }, 'foglights'),
  P('knobblies', '{Knobbly tyres|Fresh knobblies}', '{Much|Sharper blocks than the ones you wore down: much} better hold on gravel, dirt, sand and mud. A hum on tarmac.', 2, 44, 'tyre',
    { mul: { gripGravel: 1.15, gripDirt: 1.18, gripSand: 1.18, gripMud: 1.3, gripGrass: 1.15, gripTarmac: 0.97 } }, 'knobblies'),
  P('windscreen', '{Touring screen|Little rally screen}', 'Petrol lasts a little longer, and side wind matters half as much.', 2, 42, 'windscreen', { mul: { fuel: 0.93, wind: 0.5 } }, 'windscreen'),
  P('jerrycan', 'Jerrycan', 'One spare can now, and it is topped up free whenever you buy petrol.', 2, 48, 'can', { set: { jerrycan: 1 }, now: { can: 1 } }, 'jerrycan'),
  P('basketdog', 'Dog in a basket', 'Sniffs out 5 coins every kilometre. Expects no salary.', 3, 58, 'basket', { add: { coinKm: 5 } }, 'basketdog'),
  P('flag', 'Little flag', 'People are pleased to see you: 6 coins from everyone you stop for.', 1, 24, 'flag', { add: { meetCoins: 6 } }, 'flag'),
  P('surfboard', 'Surfboard', 'Sand rides nearly like gravel. Catches the wind a bit.', 2, 36, 'wave', { mul: { gripSand: 1.25, wind: 1.15, fuelSand: 0.85 }, add: { coinCoastKm: 6 } }, 'surfboard'),
  P('lantern', 'Camp lantern', 'Camps mend the bike twice as much. Coins are worth 1 extra at night.', 1, 26, 'lantern', { mul: { camp: 2 }, add: { coinDark: 1 } }, 'lantern'),
  P('teddy', 'Lucky teddy', 'The first fall after every stop costs nothing. Nobody knows how.', 2, 44, 'teddy', { set: { teddy: 1 } }, 'teddy'),
  // not seen
  P('bigtank', '{Long-range tank|The biggest Acerbis}', '{A|They make one size up from yours. A} quarter more petrol fits in.', 3, 60, 'tank', { add: { tank: 25 }, now: { fuel: 25 } }),
  P('carb', 'Clean {carburettors|injector}', 'The bike uses an eighth less petrol.', 2, 46, 'engine', { mul: { fuel: 0.875 } }),
  P('oiler', 'Chain oiler', 'The bike wears half as fast.', 1, 30, 'oil', { mul: { wear: 0.5 } }),
  P('springs', 'Soft springs', 'Potholes and hard landings do no harm.', 2, 38, 'spring', { mul: { bump: 0.7, bumpHurt: 0 } }),
  P('pads', 'Fresh brake pads', 'Stops a good bit sooner.', 1, 24, 'brakes', { mul: { brake: 1.22, knock: 0.9 } }),
  P('sprocket', 'Lively sprocket', 'Pulls away quicker. Uses no more petrol, oddly.', 1, 26, 'gear', { mul: { accel: 1.16 } }),
  P('airfilter', 'New air filter', 'A little faster on the straights, and uses a touch less petrol.', 1, 28, 'gear', { mul: { top: 1.07, fuel: 0.97 } }),
  P('warmgrips', 'Warm grips', 'Better hold in rain, on snow and on ice. Warm hands are calm hands.', 1, 30, 'grips', { mul: { gripWet: 1.08, gripSnow: 1.15, gripIce: 1.25, fuelSnow: 0.88 } }),
  P('raincoat', 'Yellow raincoat', 'Rain pays: 9 coins for every kilometre ridden in it.', 1, 26, 'rain', { add: { rainKm: 9 } }),
  P('camera', 'Old camera', 'Every photo becomes two photos.', 1, 28, 'camera', { add: { photoExtra: 1 } }),
  P('stamps', 'Book of stamps', 'Post your photos from any stop. Folks back home send 8 coins for each.', 2, 36, 'stamp', { add: { sendPay: 8 } }),
  P('toolroll', "Grandad's tool roll", 'Mends the bike 4% at every stop, and found tools fix half as much again.', 2, 44, 'tools', { add: { stopFix: 4 }, mul: { tools: 1.5 } }),
  P('thermos', 'Thermos', 'A free warm drink at every stop.', 1, 30, 'cup', { set: { thermos: 1 } }),
  P('map', 'Paper map', 'At every stop you learn what is hidden on both roads ahead.', 1, 26, 'map', { set: { map: 1 } }),
  P('funnel', 'Proper funnel', 'Cans hold a third more, now that none of it lands on your boots.', 1, 24, 'can', { mul: { can: 1.34 } }),
];
export const PART = Object.fromEntries(PARTS.map(p => [p.id, p]));

// Two parts that like each other: a small extra on top.
export const PAIRS = [
  { parts: ['basketdog', 'foglights'], name: 'Night shift', text: 'The dog finds twice as much after dark.', fx: { set: { nightDog: 1 } } },
  { parts: ['basketdog', 'teddy'], name: 'Good company', text: 'Falls hurt a fifth less.', fx: { mul: { crash: 0.8 } } },
  { parts: ['raincoat', 'warmgrips'], name: 'Dry and warm', text: 'Rain pays 5 more a kilometre.', fx: { add: { rainKm: 5 } } },
  { parts: ['camera', 'stamps'], name: 'Proper postcards', text: 'Each photo earns 3 more.', fx: { add: { sendPay: 3 } } },
  { parts: ['thermos', 'tankbag'], name: 'Elevenses', text: 'Warm drinks save even more petrol.', fx: { add: { boostFuel: 0.06 } } },
  { parts: ['jerrycan', 'funnel'], name: 'Not a drop spilled', text: 'Room for one more spare can.', fx: { add: { canRoom: 1 } } },
  { parts: ['topbox', 'panniers'], name: 'Fully loaded', text: 'Jobs pay a fifth more.', fx: { mul: { jobPay: 1.2 } } },
  { parts: ['surfboard', 'flag'], name: 'Beach day', text: 'Everyone you stop for adds 4 coins.', fx: { add: { meetCoins: 4 } } },
  { parts: ['knobblies', 'springs'], name: 'Goes anywhere', text: 'The bike wears a third less.', fx: { mul: { wear: 0.67 } } },
  { parts: ['lantern', 'stamps'], name: 'Letters by lamplight', text: 'Each photo earns 2 more.', fx: { add: { sendPay: 2 } } },
];

// Everything the owned parts do together.
export function gather(ids) {
  const out = { mul: {}, add: {}, set: {} };
  const put = fx => {
    for (const k in fx.mul || {}) out.mul[k] = (out.mul[k] ?? 1) * fx.mul[k];
    for (const k in fx.add || {}) out.add[k] = (out.add[k] ?? 0) + fx.add[k];
    for (const k in fx.set || {}) out.set[k] = fx.set[k];
  };
  for (const id of ids) if (PART[id]) put(PART[id].fx);
  for (const pr of pairsOf(ids)) put(pr.fx);
  return out;
}
export const pairsOf = ids => PAIRS.filter(p => p.parts.every(id => ids.includes(id)));

const WEIGHT = { 1: 6, 2: 3.6, 3: 1.3 };
export function rollParts(rng, owned, n, depth = 0) {
  const left = PARTS.filter(p => !owned.includes(p.id));
  const out = [];
  while (out.length < n && left.length) {
    const table = {};
    left.forEach((p, i) => { table[i] = WEIGHT[p.rarity] * (p.rarity === 3 ? 1 + depth * 0.06 : 1); });
    out.push(left.splice(+rng.weighted(table), 1)[0].id);
  }
  return out;
}

// What you take along. needKm: total kilometres over all trips.
export const PACKS = [
  { id: 'wallet', name: 'A full wallet', icon: 'coin', needKm: 0, text: 'Money for petrol, repairs and pie.', items: ['105 coins'], give: { coins: 105 } },
  { id: 'kits', name: 'The tool roll', icon: 'tools', needKm: 0, text: 'For whatever comes loose.', items: ['45 coins', '2 repair kits (25% each)'], give: { coins: 45, kit: 2 } },
  { id: 'phonebook', name: 'The address book', icon: 'friend', needKm: 0, text: 'You know people. People have vans.', items: ['35 coins', 'Two friends to call instead of one'], give: { coins: 35, friend: 'Cousin Ada' } },
  { id: 'camera', name: 'Camera and stamps', icon: 'photo', needKm: 15, text: 'Photos pay for the trip, if you stop for them.', items: ['40 coins', 'Old camera', 'Book of stamps'], give: { coins: 40, parts: ['camera', 'stamps'] } },
  { id: 'rainy', name: 'Bad weather plan', icon: 'rain', needKm: 40, text: 'Suddenly you hope for rain.', items: ['40 coins', 'Yellow raincoat', 'Warm grips'], give: { coins: 40, parts: ['raincoat', 'warmgrips'] } },
  { id: 'elevenses', name: 'Thermos and map', icon: 'cup', needKm: 80, text: 'Know where you are going, and be warm when you get there.', items: ['45 coins', 'Thermos', 'Paper map'], give: { coins: 45, parts: ['thermos', 'map'] } },
  { id: 'postbag', name: 'The post round', icon: 'letter', needKm: 140, text: 'Two deliveries are already waiting.', items: ['35 coins', 'Two jobs', 'Chain oiler'], give: { coins: 35, jobs: 2, parts: ['oiler'] } },
  { id: 'shed', name: 'Whatever was in the shed', icon: 'gift', needKm: 220, text: 'You grabbed a box in the dark.', items: ['30 coins', 'Two surprise parts'], give: { coins: 30, surprise: 2 } },
];
export const PACK = Object.fromEntries(PACKS.map(p => [p.id, p]));
export const surpriseParts = (seed, n) => {        // never luggage: the bike leaves home as it is
  const rng = new Rng(seed), list = PARTS.filter(p => !p.gear && p.rarity < 3);
  return rng.shuffle(list).slice(0, n).map(p => p.id);
};
