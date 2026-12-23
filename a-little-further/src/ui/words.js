// Plain names for the ids the UI shows, and number formats. Owner: ui.
export const REGION = { meadow: 'Green Hills', pines: 'Pine Woods', coast: 'The Coast', autumn: 'Amber Valley', canyon: 'Red Canyon', snow: 'High Pass' };
export const ROAD = { tarmac: 'Tarmac', gravel: 'Gravel', dirt: 'Dirt', sand: 'Sand', snow: 'Snow' };
export const WEATHER = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', fog: 'Fog', snow: 'Snowfall', wind: 'Windy' };
export const STOP = { fuel: 'Petrol', garage: 'Garage', cafe: 'Café', market: 'Market', camp: 'Camp', view: 'Viewpoint' };
export const STOP_ICON = { fuel: 'fuel', garage: 'garage', cafe: 'cup', market: 'market', camp: 'tent', view: 'view' };
export const TROUBLE = { rocks: 'Rocks', branches: 'Branches', potholes: 'Potholes', mud: 'Mud', puddles: 'Puddles', ice: 'Ice', sheep: 'Sheep', cows: 'Cows', works: 'Roadworks', ford: 'Ford', tractor: 'Tractor' };
export const TREAT = { coin: 'Coins', can: 'Fuel can', tools: 'Tools', parcel: 'Parcel', photo: 'Photo spot', ramp: 'Ramp' };

export const km = (m, d = 1) => (m / 1000).toFixed(d);
export const near = m => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
