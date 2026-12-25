// Every colour of the world. Six regions, one clear colour idea each; one table for the hours of the day; one for the weather.
// Hex colours are what you see at noon in neutral light.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math.js';

export const REGIONS = {
  meadow: {
    ground: ['#8bb04e', '#a6c05c', '#68994a'], high: '#c3cc7c', slope: '#a89a64', verge: '#b9bc72', bed: '#9a9a72', shoreline: '#d9cf9a',
    leaf: { oak: '#5d9140', birch: '#9cbd4c', maple: '#7fa845', pine: '#3f7350', bush: '#679a45', hedge: '#4c8040', fern: '#6fa34a', grass: '#a3c458', deadtree: '#8a7458', cactus: '#5f8a52' },
    flowers: ['#fff6dc', '#f7cf4d', '#ee7f63', '#b790e2'], rock: '#a9a898', cliff: '#a39878',
    road: { tarmac: '#82818a', gravel: '#c3b48f', dirt: '#ad8659', sand: '#dcc48d', snow: '#dfe8ee' },
    hills: { near: '#7fa77f', far: '#8fb2bd', cap: null, shape: 'roll', height: 0.62 }, tint: '#ffffff', water: '#4d9fb0', shallow: '#93d1c0',
    sign: '#2f6b4a', accent: '#e2733f', clouds: 1,
  },
  pines: {
    ground: ['#7da352', '#98b75c', '#578a4b'], high: '#a3ad6c', slope: '#8b8a70', verge: '#a4a86c', bed: '#8d8c6d', shoreline: '#b9b48a',
    leaf: { oak: '#4f8443', birch: '#8fb351', maple: '#6f9b45', pine: '#2e6350', bush: '#4d8248', hedge: '#40733f', fern: '#5f9a4c', grass: '#8bb155', deadtree: '#83786a', cactus: '#5f8a52' },
    flowers: ['#e667a8', '#d9559e', '#f09ac4', '#fff0f2'], rock: '#94989a', cliff: '#85898c',
    road: { tarmac: '#7b7d86', gravel: '#b3a68c', dirt: '#97754f', sand: '#cdb686', snow: '#dfe8ee' },
    hills: { near: '#4f7f86', far: '#6f97ba', cap: '#eef4fa', shape: 'peak', height: 1.0 }, tint: '#f4faff', water: '#3f8ba0', shallow: '#86c4bd',
    sign: '#274f45', accent: '#d9559e', clouds: 1.25,
  },
  coast: {
    ground: ['#b5c476', '#d6cf8b', '#8eb26c'], high: '#c8cb85', slope: '#e3cf9c', verge: '#dccf98', bed: '#cdbd8c', shoreline: '#f0dfb2',
    leaf: { oak: '#76a05a', birch: '#a7c065', maple: '#98b058', pine: '#4d856a', bush: '#7fa562', hedge: '#6c9a5a', fern: '#86ab61', grass: '#c9cd80', deadtree: '#b3a284', cactus: '#5f8a52' },
    flowers: ['#fff8ea', '#f49bb0', '#f7cf62', '#a9b8ee'], rock: '#c3b9a4', cliff: '#dccba6',
    road: { tarmac: '#8b898e', gravel: '#d2c29b', dirt: '#c2a070', sand: '#ead5a3', snow: '#dfe8ee' },
    hills: { near: '#8fb3a6', far: '#a5c6cf', cap: null, shape: 'roll', height: 0.38 }, tint: '#f6feff', water: '#2794ab', shallow: '#7fd8cc',
    sign: '#1f6f8f', accent: '#e8604c', clouds: 0.9,
  },
  autumn: {
    ground: ['#bfa64e', '#d8b75a', '#98944a'], high: '#c9a765', slope: '#a8845a', verge: '#cfac66', bed: '#a18a5c', shoreline: '#d3bc85',
    leaf: { oak: '#e08a30', birch: '#f2bf45', maple: '#cf4d30', pine: '#54744a', bush: '#c06a30', hedge: '#a5803a', fern: '#c98b3a', grass: '#d9b95c', deadtree: '#83664a', cactus: '#5f8a52' },
    flowers: ['#f2bf45', '#e9853a', '#fff0d0', '#c9628c'], rock: '#a59c90', cliff: '#9a8468',
    road: { tarmac: '#837c81', gravel: '#cdbda0', dirt: '#a3754a', sand: '#dcc08a', snow: '#dfe8ee' },
    hills: { near: '#b78a5e', far: '#a99aa8', cap: null, shape: 'roll', height: 0.8 }, tint: '#fff6e6', water: '#57919a', shallow: '#a3c4ae',
    sign: '#7a3b2a', accent: '#f2bf45', clouds: 0.9,
  },
  canyon: {
    ground: ['#dd9a62', '#eab678', '#c67850'], high: '#e6a771', slope: '#c4623f', verge: '#e8b980', bed: '#c98a5c', shoreline: '#e9c48f',
    leaf: { oak: '#8f9d57', birch: '#b0ad60', maple: '#c98a4c', pine: '#5f8058', bush: '#a3a35d', hedge: '#86935a', fern: '#a8a860', grass: '#d8bd72', deadtree: '#96694c', cactus: '#5d9160' },
    flowers: ['#f7d060', '#ec6f58', '#fff0d8', '#e987a6'], rock: '#c26b47', cliff: '#bc5a39',
    road: { tarmac: '#87757a', gravel: '#d3a57a', dirt: '#c17d4e', sand: '#ecc48e', snow: '#dfe8ee' },
    hills: { near: '#c97e5e', far: '#c69a96', cap: null, shape: 'mesa', height: 0.75 }, tint: '#fff4e8', water: '#4a9a9c', shallow: '#a5cfb3',
    sign: '#8c3a24', accent: '#3f8f96', clouds: 0.6,
  },
  snow: {
    ground: ['#eef4f8', '#fbfcfb', '#cfe0ef'], high: '#ffffff', slope: '#93a5ba', verge: '#dbe7f1', bed: '#b9cadb', shoreline: '#c9d9e6',
    leaf: { oak: '#8aa0a4', birch: '#c9d2d0', maple: '#a89a90', pine: '#2f6166', bush: '#6f9190', hedge: '#5d8480', fern: '#86a29c', grass: '#c8c9ac', deadtree: '#7d7a80', cactus: '#5f8a72' },
    flowers: ['#cfe0f4', '#b9c9ee', '#ffffff', '#e7c6dc'], rock: '#8f9db0', cliff: '#7f90a6',
    road: { tarmac: '#7f8896', gravel: '#b9b8b4', dirt: '#a79886', sand: '#cfc6b0', snow: '#d3e0ec' },
    hills: { near: '#89a9c9', far: '#a3bddb', cap: '#ffffff', shape: 'peak', height: 1.15 }, tint: '#f0f7ff', water: '#5a95b8', shallow: '#a9d4e4',
    sign: '#2b4a78', accent: '#e2583e', clouds: 1.1,
  },
};
export const REGION_IDS = Object.keys(REGIONS);

// The day, hour by hour. sun = strength of the light, amb = strength of the light from the sky.
const DAY = [
  { h: 0, top: '#0c1a40', mid: '#1d3468', hor: '#39598f', glow: '#46689c', sun: '#a9c4ff', si: 1.0, amb: '#4a6db4', gnd: '#2c3a60', ai: 1.2, cl: '#5674ab', cs: '#2a4278', star: 1, night: 1 },
  { h: 4.6, top: '#152553', mid: '#33487f', hor: '#6d7dab', glow: '#8d86b0', sun: '#a9c4ff', si: 0.7, amb: '#5673b4', gnd: '#3a4468', ai: 1.2, cl: '#7687b4', cs: '#3d5085', star: 0.8, night: 1 },
  { h: 5.6, top: '#3c5b98', mid: '#8b93bd', hor: '#f0bfae', glow: '#ffb489', sun: '#ffab7e', si: 0.9, amb: '#93a3cf', gnd: '#7a6a72', ai: 1.6, cl: '#ffc9b0', cs: '#8286b4', star: 0.05, night: 0.55 },
  { h: 6.8, top: '#5c97cf', mid: '#a9cbe0', hor: '#f8dfc4', glow: '#ffd39a', sun: '#ffd09a', si: 2.6, amb: '#b4cbe6', gnd: '#9a8a72', ai: 1.3, cl: '#fff0df', cs: '#b4bdd6', star: 0, night: 0.05 },
  { h: 9, top: '#3f93d6', mid: '#8cc4e6', hor: '#cbe5f0', glow: '#fdf2d4', sun: '#ffebc6', si: 3.5, amb: '#bcd9f2', gnd: '#a59d80', ai: 1.18, cl: '#ffffff', cs: '#b9cfe2', star: 0, night: 0 },
  { h: 13, top: '#2f88d2', mid: '#7fbde6', hor: '#c4e2f1', glow: '#eef4e6', sun: '#fff2d6', si: 3.7, amb: '#bcdcf5', gnd: '#a59d80', ai: 1.14, cl: '#ffffff', cs: '#b4cde2', star: 0, night: 0 },
  { h: 16.4, top: '#3c8bcd', mid: '#93c2dc', hor: '#dce7e2', glow: '#ffe9b8', sun: '#ffe4ae', si: 3.6, amb: '#bcd4ea', gnd: '#ab9a78', ai: 1.14, cl: '#fffaf0', cs: '#b6c6da', star: 0, night: 0 },
  { h: 18.5, top: '#4a7fb8', mid: '#a5b9c4', hor: '#fbd6a0', glow: '#ffc06a', sun: '#ffbe73', si: 3.5, amb: '#bfc3dc', gnd: '#b8906a', ai: 1.18, cl: '#ffe3b8', cs: '#a8a5c4', star: 0, night: 0.12 },
  { h: 19.7, top: '#3b4f8f', mid: '#a4839f', hor: '#f7a883', glow: '#ff9a58', sun: '#ff9460', si: 2.2, amb: '#a3a6d4', gnd: '#92707a', ai: 1.35, cl: '#ffb390', cs: '#7a6d9e', star: 0.02, night: 0.55 },
  { h: 20.8, top: '#1b2c61', mid: '#434d88', hor: '#93789f', glow: '#c4808c', sun: '#a9b4ee', si: 0.6, amb: '#6276b8', gnd: '#404468', ai: 1.2, cl: '#8a78a4', cs: '#424c86', star: 0.6, night: 0.95 },
  { h: 22, top: '#0c1a40', mid: '#1d3468', hor: '#39598f', glow: '#46689c', sun: '#a9c4ff', si: 1.0, amb: '#4a6db4', gnd: '#2c3a60', ai: 1.2, cl: '#5674ab', cs: '#2a4278', star: 1, night: 1 },
];
// far = how far you can see (metres), dens = how thick the air is on the way there, grey = pull towards a soft grey.
export const WEATHER = {
  clear: { far: 720, dens: 0.00135, grey: 0, sun: 1, amb: 1, cloud: 0.55, dark: 0, wind: 0.35, veil: 0 },
  wind: { far: 720, dens: 0.00135, grey: 0.08, sun: 0.95, amb: 1, cloud: 0.8, dark: 0, wind: 1.35, veil: 0 },
  cloudy: { far: 660, dens: 0.0019, grey: 0.5, sun: 0.40, amb: 1.52, cloud: 1, dark: 0.05, wind: 0.5, veil: 0.35 },
  rain: { far: 430, dens: 0.0048, grey: 0.8, sun: 0.18, amb: 1.52, cloud: 1, dark: 0.2, wind: 0.8, veil: 0.8 },
  fog: { far: 215, dens: 0.0118, grey: 0.72, sun: 0.32, amb: 1.62, cloud: 0.3, dark: 0, wind: 0.12, veil: 1 },
  snow: { far: 330, dens: 0.0068, grey: 0.75, sun: 0.32, amb: 1.6, cloud: 0.7, dark: 0, wind: 0.4, veil: 0.9 },
};
export const WEATHER_IDS = Object.keys(WEATHER);

const srgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const COLS = ['top', 'mid', 'hor', 'glow', 'sun', 'amb', 'gnd', 'cl', 'cs'], NUMS = ['si', 'ai', 'star', 'night'];
for (const k of DAY) for (const c of COLS) k[c] = srgb(k[c]);
const TINT = {}; for (const id of REGION_IDS) TINT[id] = srgb(REGIONS[id].tint);

export function makeAir() {
  const o = { far: 720, dens: 0, cloud: 0, wind: 0, veil: 0, grey: 0, sunDir: new THREE.Vector3(0, 1, 0), lightDir: new THREE.Vector3(0, 1, 0), moonDir: new THREE.Vector3(), isMoon: false };
  for (const c of COLS) o[c] = [0, 0, 0]; for (const n of NUMS) o[n] = 0; return o;
}
const RAD = Math.PI / 180;
// The air at one moment: hour (0..24), weather weights { clear: 1, rain: 0, ... } adding up to 1, regions a/b/t.
export function airAt(hour, w, mix, out) {
  hour = ((hour % 24) + 24) % 24;
  let i = 0; while (i < DAY.length - 1 && DAY[i + 1].h <= hour) i++;
  const A = DAY[i], B = DAY[(i + 1) % DAY.length], span = (B.h > A.h ? B.h : B.h + 24) - A.h, t = smoothstep(0, 1, (hour - A.h) / span);
  for (const c of COLS) for (let j = 0; j < 3; j++) out[c][j] = lerp(A[c][j], B[c][j], t);
  for (const n of NUMS) out[n] = lerp(A[n], B[n], t);
  let far = 0, dens = 0, grey = 0, sun = 0, amb = 0, cloud = 0, dark = 0, wind = 0, veil = 0;
  for (const id in w) { const W = WEATHER[id], k = w[id]; if (!W || !k) continue;
    far += W.far * k; dens += W.dens * k; grey += W.grey * k; sun += W.sun * k; amb += W.amb * k; cloud += W.cloud * k; dark += W.dark * k; wind += W.wind * k; veil += W.veil * k; }
  dark *= 1 - 0.75 * out.night; const soft = 1 - 0.42 * out.night; amb = lerp(amb, 1 + (amb - 1) * 0.42, out.night) * (1 + 0.30 * out.night * grey);              // a wet night stays blue and readable, not grey and black
  const ta = TINT[mix.a] || TINT.meadow, tb = TINT[mix.b] || ta;
  for (const c of COLS) {
    const v = out[c], g = v[0] * 0.3 + v[1] * 0.5 + v[2] * 0.2, day = 1 - out.night;
    const gr = [g * 0.97, g * 1.0, g * lerp(1.12, 1.045, day)], amt = grey * soft * (c === 'sun' || c === 'gnd' ? 0.6 : c === 'top' ? 0.92 : 0.86);
    for (let j = 0; j < 3; j++) v[j] = lerp(v[j], gr[j], amt) * (1 - dark) * lerp(ta[j], tb[j], mix.t);
  }
  // In thick weather the whole sky becomes the colour of the haze.
  for (const c of ['top', 'mid', 'glow']) for (let j = 0; j < 3; j++) out[c][j] = lerp(out[c][j], out.hor[j] * (c === 'top' ? 0.9 : 1), veil * (c === 'top' ? 0.75 : 0.9));
  out.si *= sun; out.ai *= amb; out.star *= 1 - Math.max(veil, grey * 0.9);
  out.far = far; out.dens = dens; out.cloud = cloud; out.wind = wind; out.veil = veil; out.grey = grey;
  // Sun: rises in the east, never climbs high, so the light stays long and warm.
  const d = (hour - 5.2) / (20.2 - 5.2), up = Math.sin(clamp(d, -0.1, 1.1) * Math.PI) * 47 * RAD, az = lerp(75, 285, d) * RAD;
  out.sunDir.set(Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up));
  const n = ((hour + 24 - 19.2) % 24) / 11.5, mu = Math.sin(clamp(n, -0.1, 1.1) * Math.PI) * 38 * RAD + 0.04, ma = lerp(100, 250, n) * RAD;
  out.moonDir.set(Math.sin(ma) * Math.cos(mu), Math.sin(mu), Math.cos(ma) * Math.cos(mu));
  out.isMoon = hour < 5.05 || hour > 20.45;
  const L = out.isMoon ? out.moonDir : out.sunDir; out.lightDir.copy(L); out.lightDir.y = Math.max(L.y, 0.40); out.lightDir.normalize();
  // The light swaps from sun to moon while it is almost off.
  const gap = Math.min(Math.abs(hour - 5.05), Math.abs(hour - 20.45)); out.si *= smoothstep(0, 0.4, gap) * 0.85 + 0.15;
  return out;
}
