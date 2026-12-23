// The six kinds of stop. Every stop is built in its own space: origin = middle of the building, +z = towards the road (its edge is
// at z = 13), x along the road. The bike parks near z = 9. One merged mesh, a name board, and a few moving bits (fire, smoke).
import * as THREE from 'three';
import { Geo, lin, make } from './geo.js';
import { cottage, windowAt } from './models.js';
import { camper, person, van, smallBike } from './actor-models.js';
import { nameBoard } from './sign.js';
import { Rng, hashString, TAU } from '../core/math.js';

const STYLE = {                                                     // walls, roof, woodwork, cloth
  meadow: { wall: '#f6ead2', roof: '#c4604a', wood: '#a57d55', cloth: '#d9583f', cloth2: '#fbf4e2', door: '#4d7a78' }, pines: { wall: '#a87a50', roof: '#4f6b58', wood: '#8a6240', cloth: '#d9559e', cloth2: '#fbf4e2', door: '#c9483f' },
  coast: { wall: '#fbf6ea', roof: '#4f8fae', wood: '#c3a47c', cloth: '#2f8fae', cloth2: '#fbf4e2', door: '#e2604c' }, autumn: { wall: '#ead7b4', roof: '#7d4336', wood: '#8a6040', cloth: '#d98a2c', cloth2: '#fbf0d8', door: '#6f7a4a' },
  canyon: { wall: '#eac49a', roof: '#a85a3e', wood: '#96694c', cloth: '#3f8f96', cloth2: '#fbe9c8', door: '#3f8f96' }, snow: { wall: '#9a6b4a', roof: '#f1f6fa', wood: '#7a5640', cloth: '#c9483f', cloth2: '#fbf4e6', door: '#2f5f8a' },
};
const GROUND = { fuel: '#8b8a8e', garage: '#95918e', cafe: null, market: null, camp: null, view: null };

function yard(g, col, hw = 12.4, z0 = -4, z1 = 13.2) {               // the forecourt, corners cut
  g.col(col); const y = 0.015, c = 2.2, P = [[-hw + c, z0], [hw - c, z0], [hw, z0 + c], [hw, z1], [-hw, z1], [-hw, z0 + c]]; for (let i = 1; i < P.length - 1; i++) g.tri(P[0][0], y, P[0][1], P[i + 1][0], y, P[i + 1][1], P[i][0], y, P[i][1]);
}
function awning(g, x, y, z, w, d, a, b, n = 6, drop = 0.5) { for (let i = 0; i < n; i++) { g.col(i % 2 ? b : a); const x0 = x - w / 2 + i * w / n, x1 = x0 + w / n, h = 0.05; g.quad([x0, y - drop, z + d], [x1, y - drop, z + d], [x1, y, z], [x0, y, z]); g.quad([x0, y - drop - h, z + d], [x0, y - h, z], [x1, y - h, z], [x1, y - drop - h, z + d]); g.quad([x0, y - drop - 0.22, z + d + 0.02], [x1, y - drop - 0.22, z + d + 0.02], [x1, y - drop, z + d], [x0, y - drop, z + d]); g.tri(x0, y - drop - 0.22, z + d, x0, y - drop, z + d, x1, y - drop, z + d); } }
const bench = (g, x, z, ry, c = '#a57d55') => g.in(x, 0, z, ry, () => { g.col(c).box(0, 0.42, 0, 1.6, 0.07, 0.42); g.box(0, 0.62, -0.22, 1.6, 0.34, 0.06); g.col('#5a5148'); for (const s of [-0.65, 0.65]) g.box(s, 0, 0, 0.08, 0.45, 0.36); });
const pot = (g, x, z, c) => { g.col('#b5673f').cyl(x, 0, z, 0.2, 0.28, 0.4, 8); g.col('#5f9145').blob(x, 0.55, z, 0.32, 0.24, 0.32, 1, 0.12, 3); g.col(c); for (let i = 0; i < 6; i++) g.blob(x + Math.cos(i * 1.05) * 0.24, 0.66 + 0.06 * (i % 2), z + Math.sin(i * 1.05) * 0.24, 0.075, 0.07, 0.075, 0, 0, i); };
const tyre = (g, x, y, z) => { g.col('#2e2f34').cyl(x, y, z, 0.36, 0.36, 0.22, 11); g.col('#45474d').cyl(x, y + 0.215, z, 0.2, 0.2, 0.01, 9); };
const drum = (g, x, z, c) => { g.col(c).cyl(x, 0, z, 0.29, 0.29, 0.86, 10); g.col('#fbf4e2').cyl(x, 0.36, z, 0.296, 0.296, 0.14, 10, false); };
const crate = (g, x, y, z, w, fruit) => { g.col('#b98a58').box(x, y, z, w, 0.24, 0.5); g.col(fruit); for (let i = 0; i < 6; i++) g.blob(x - w * 0.34 + (i % 3) * w * 0.34, y + 0.26, z - 0.11 + ((i / 3) | 0) * 0.22, w * 0.17, 0.11, 0.12, 0, 0, i); };
const parasol = (g, x, z, a, b, open = 1.45) => { g.col('#fbf4e2').cyl(x, 0, z, 0.035, 0.035, 2.45, 5); for (let i = 0; i < 8; i++) { const u = i / 8 * TAU, v = (i + 1) / 8 * TAU; g.col(i % 2 ? b : a); const A = [x + Math.cos(u) * open, 2.05, z + Math.sin(u) * open], B = [x + Math.cos(v) * open, 2.05, z + Math.sin(v) * open]; g.tri(...A, x, 2.6, z, ...B); g.tri(...A, ...B, x, 2.5, z); } };
const table = (g, x, z, c = '#fbf4e2') => { g.col(c).cyl(x, 0.70, z, 0.46, 0.46, 0.05, 10); g.col('#5a5f66').cyl(x, 0, z, 0.04, 0.04, 0.7, 5); g.cyl(x, 0, z, 0.24, 0.22, 0.04, 7); };
const chair = (g, x, z, ry, c) => g.in(x, 0, z, ry, () => { g.col(c).box(0, 0.42, 0, 0.42, 0.05, 0.42); g.box(0, 0.47, -0.2, 0.42, 0.42, 0.04); g.col('#5a5f66'); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) g.box(a, 0, b, 0.035, 0.42, 0.035); });
// Rope with lamps or little flags between two points; it sags.
function garland(g, a, b, n, sag, kind, cols) {
  const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
  g.col('#5a4a40'); for (let i = 0; i < n; i++) { const p = P(i / n), q = P((i + 1) / n); g.bar(...p, ...q, 0.012, 3); }
  for (let i = 0; i < n; i++) { const p = P((i + 0.5) / n); if (kind === 'lamps') { g.col(cols ? cols[i % cols.length] : '#ffdc8a', -2).blob(p[0], p[1] - 0.09, p[2], 0.075, 0.09, 0.075, 0, 0, 1); } else { const w = l / n * 0.36, ux = dx / l * w, uz = dz / l * w; g.col(cols[i % cols.length]); g.tri(p[0] - ux, p[1], p[2] - uz, p[0], p[1] - 0.42, p[2], p[0] + ux, p[1], p[2] + uz); g.tri(p[0] - ux, p[1], p[2] - uz, p[0] + ux, p[1], p[2] + uz, p[0], p[1] - 0.42, p[2]); } }
}
const FLAGS = ['#e2583e', '#f0c544', '#4f9db5', '#fbf4e2', '#7fb06a'];

const BUILD = {
  fuel(g, S, o, r) {
    yard(g, GROUND.fuel); g.col('#c9c3b8').box(0, 0, 6.4, 6.2, 0.16, 1.1, 0.98, 0.94);
    g.shade(0, 3.4, 0.9, 1.04).col(S.wall).box(0, 0, 0, 8.6, 3.0, 5.2); g.shade(); g.col(S.cloth).box(0, 2.62, 0.02, 8.66, 0.3, 5.26); g.col('#fbf6ea').box(0, 3.0, 0.1, 9.1, 0.24, 5.8);
    g.in(0, 0, 2.6, 0, () => { g.col('#fbf5e6').box(-2.6, 0.72, 0, 2.7, 1.62, 0.06); g.col('#8fb4c4', -1).box(-2.6, 0.8, 0.04, 2.5, 1.46, 0.05); g.col('#fbf5e6').box(-2.6, 0.8, 0.08, 0.06, 1.46, 0.03); g.box(0, 0, 0, 1.3, 2.3, 0.06); g.col(S.door).box(0, 0, 0.03, 1.08, 2.15, 0.06); g.col('#8fb4c4', -1).box(0, 1.05, 0.06, 0.8, 0.9, 0.04); windowAt(g, 2.5, 0.95, 0, 1.6, 1.2); });
    g.in(-4.3, 0, 0, -Math.PI / 2, () => windowAt(g, 0, 1, 0, 1.4, 1.1)); g.in(4.3, 0, 0, Math.PI / 2, () => windowAt(g, 0, 1, 0, 1.4, 1.1));
    // canopy on two round legs
    g.col('#fbf6ea'); for (const x of [-2.55, 2.55]) g.cyl(x, 0.1, 6.4, 0.13, 0.13, 3.6, 8, false); g.box(0, 3.65, 6.4, 8.2, 0.42, 4.0, 1.0); g.col(S.cloth).box(0, 3.76, 6.4, 8.26, 0.18, 4.06); g.col('#fff0c0', -2); for (const x of [-2.4, 0, 2.4]) g.box(x, 3.60, 6.4, 1.1, 0.06, 0.4);
    for (const x of [-1.25, 1.25]) { g.col(S.cloth).box(x, 0.16, 6.4, 0.72, 1.35, 0.5, 0.96); g.col('#fbf6ea').box(x, 0.95, 6.4, 0.6, 0.42, 0.54); g.col('#33343c').box(x, 1.02, 6.4, 0.44, 0.26, 0.56); g.col('#fbf6ea').cyl(x, 1.5, 6.4, 0.06, 0.06, 0.2, 6); g.in(x, 1.92, 6.4, 0, () => g.col('#ffefc0', -2).cyl(0, -0.08, 0, 0.27, 0.27, 0.16, 12), 1, Math.PI / 2); g.col('#33343c').bar(x + 0.4, 1.2, 6.4, x + 0.5, 0.6, 6.5, 0.03, 4).bar(x + 0.5, 0.6, 6.5, x + 0.38, 0.9, 6.55, 0.03, 4); }
    // tall price sign by the road
    const sx = 9.6; g.col('#fbf6ea').box(sx, 0, 11.4, 0.2, 6.0, 0.2); g.col(S.cloth).box(sx, 4.2, 11.4, 0.34, 1.9, 1.9); g.col('#fbf6ea').box(sx, 3.2, 11.4, 0.3, 0.85, 1.7); g.col('#33343c').box(sx, 3.36, 11.4, 0.32, 0.5, 1.4);
    for (const s of [1, -1]) g.in(sx + s * 0.18, 4.42, 11.4, s * Math.PI / 2, () => { g.col('#fff2d0', -2).box(-0.1, 0.1, 0, 0.72, 1.25, 0.03); g.col(S.cloth).box(-0.1, 0.72, 0.02, 0.44, 0.4, 0.03); g.col('#fff2d0', -2).bar(0.3, 0.9, 0.01, 0.52, 0.75, 0.01, 0.05, 4).bar(0.52, 0.75, 0.01, 0.52, 0.2, 0.01, 0.05, 4); });
    for (let i = 0; i < 3; i++) tyre(g, 5.3, i * 0.22, 2.6); tyre(g, 6.0, 0, 2.9); drum(g, 5.4, 0.6, '#3f7fae'); bench(g, 2.4, 3.2, 0); pot(g, -0.95, 3.0, '#f0c544'); g.col('#5f9fc0').box(3.9, 0, 3.0, 0.9, 1.3, 0.7); g.col('#fbf6ea').box(3.9, 0.9, 3.36, 0.7, 0.22, 0.02);
    o.board = [0, 3.12, 3.05, 4.6]; o.lights.push([0, 3.2, 6.4]); o.people.push([-3.2, 5.2, 0.3, { coat: S.cloth, trousers: '#4b5668', hat: 'cap', hatCol: S.cloth, beard: '#8a7a6a' }]);
  },
  garage(g, S, o, r) {
    yard(g, GROUND.garage); const wall = '#b5694f';
    g.shade(0, 5, 0.86, 1.05).col(wall).box(0, 0, 0, 11.4, 3.5, 6.6); g.gable(0, 3.5, 0, 11.4, 1.7, 6.6); g.shade(); g.col('#d8ccb8').box(0, 0, 0, 11.5, 0.3, 6.7); g.col('#6d727a').roof(0, 3.5, 0, 11.4, 1.7, 6.6, 0.4, 0.2);
    g.in(0, 0, 3.3, 0, () => { for (const x of [-3.3, 0.5]) { g.col('#fbf4e2').box(x, 0, 0, 3.3, 2.95, 0.08); } g.col('#3b302c').box(-3.3, 0, 0.03, 2.95, 2.75, 0.08); g.col('#ffce7a', -1).box(-3.3, 0.1, 0.05, 2.7, 2.5, 0.075); g.col('#e08a3c').box(-3.3, 2.35, 0.1, 2.95, 0.42, 0.07); g.col(S.door); for (let i = 0; i < 6; i++) g.box(0.5, i * 0.455, 0.03, 2.95, 0.43, 0.08); g.col('#8fb4c4', -1).box(0.5, 1.9, 0.09, 2.3, 0.36, 0.05); windowAt(g, 4.0, 1.0, 0, 1.4, 1.3); });
    // inside the open door: a motorbike on a stand and a red tool chest (seen as shapes)
    g.col('#d9432f').box(-4.2, 0, 3.6, 0.8, 1.0, 0.45); g.col('#c9ccd1'); for (let i = 0; i < 3; i++) g.box(-4.2, 0.2 + i * 0.28, 3.84, 0.6, 0.04, 0.03); g.in(-2.7, 0.12, 4.1, 1.1, () => smallBike(g, '#e9a23c')); g.col('#5a5f66').box(-2.7, 0, 4.1, 0.9, 0.12, 1.3);
    for (let i = 0; i < 4; i++) tyre(g, 2.5, i * 0.22, 4.0); for (let i = 0; i < 2; i++) tyre(g, 3.2, i * 0.22, 4.3); drum(g, 6.3, 2.4, '#3f7fae'); drum(g, 6.9, 1.8, '#d9583f'); g.in(8.6, 0, 1.4, -0.5, () => van(g, '#e0b45a', '#fbf4e2'));
    g.col('#a57d55'); for (const x of [4.6, 5.8]) g.box(x, 0, 4.4, 0.1, 0.9, 0.5); g.box(5.2, 0.9, 4.4, 1.8, 0.08, 0.7); g.col('#c9ccd1').bar(4.8, 1.0, 4.4, 5.3, 1.0, 4.6, 0.03, 4); g.col('#3f7fc0').box(5.7, 0.98, 4.4, 0.4, 0.22, 0.25);
    // big spanner sign on a pole
    g.col('#6d727a').box(-9.4, 0, 11.2, 0.18, 4.6, 0.18); g.in(-9.4, 4.7, 11.2, Math.PI / 2, () => { g.col('#f0c544').cyl(0, 0, 0, 0.001, 0.001, 0.001, 3); g.in(0, 0.4, 0, 0, () => { g.col('#f0c544'); g.in(0, 0, 0, 0, () => g.cyl(0, -0.09, 0, 0.95, 0.95, 0.18, 16), 1, Math.PI / 2); g.col('#33343c'); for (const s of [0.1, -0.1]) { g.bar(-0.4, -0.4, s, 0.3, 0.3, s, 0.09, 4); g.blob(0.36, 0.36, s, 0.24, 0.24, 0.04, 0, 0, 1); } }); });
    o.board = [-1.4, 3.62, 3.42, 4.4]; o.boardTilt = 0; o.lights.push([-3.3, 2.6, 4.6]); o.people.push([-0.9, 5.0, 0.2, { coat: '#3f6fa8', trousers: '#3f6fa8', hair: '#c9723c', bun: true, skin: 1, prop: 'spanner' }]); o.smoke.push([4.2, 5.6, -1.5, 0.5]); g.col('#6d727a').cyl(4.2, 4.2, -1.5, 0.14, 0.14, 1.2, 7);
  },
  cafe(g, S, o, r) {
    yard(g, '#cdb98e', 12, -3, 13.2); g.in(0, 0, 0, 0, () => cottage(g, { w: 9.4, d: 6, h: 2.9, rh: 2.5, wall: S.wall, roof: S.roof, roofTag: 0, door: S.door, beams: r.chance(0.4) }));
    awning(g, -2.85, 2.55, 3.02, 2.6, 1.2, S.cloth, S.cloth2, 6, 0.42); awning(g, 2.85, 2.55, 3.02, 2.6, 1.2, S.cloth, S.cloth2, 6, 0.42);
    g.col('#c39a6c').box(0, 0, 5.6, 9.6, 0.1, 5.0); g.col('#b58c60'); for (let i = 0; i < 6; i++) g.box(0, 0.095, 3.4 + i * 0.84, 9.6, 0.012, 0.05);
    for (const [x, z, a, b] of [[-3.1, 6.2, S.cloth, S.cloth2], [3.1, 6.2, S.cloth2, S.cloth]]) { g.in(0, 0.1, 0, 0, () => { table(g, x, z); parasol(g, x, z, a, b); chair(g, x - 0.8, z, Math.PI / 2, S.door); chair(g, x + 0.8, z, -Math.PI / 2, S.door); g.col('#fff6e0').cyl(x + 0.12, 0.75, z + 0.1, 0.05, 0.06, 0.1, 7); g.col('#c9723c').cyl(x - 0.14, 0.75, z, 0.13, 0.13, 0.06, 8); }); }
    for (const [x, z] of [[-4.7, 8.0], [4.7, 8.0], [-4.7, 3.3], [4.7, 3.3]]) g.col(S.wood).box(x, 0, z, 0.12, 3.0, 0.12);
    for (const [a, b] of [[[-4.7, 2.95, 3.3], [-4.7, 2.95, 8]], [[4.7, 2.95, 3.3], [4.7, 2.95, 8]], [[-4.7, 2.95, 8], [4.7, 2.95, 8]]]) garland(g, a, b, a[0] === b[0] ? 6 : 14, 0.35, 'lamps');
    pot(g, -1.05, 3.5, '#f0c544'); pot(g, 1.05, 3.5, S.cloth); pot(g, 4.5, 8.6, '#f49bb0'); pot(g, -4.5, 8.6, '#fff3d6'); for (const x of [-2.82, 2.82]) { g.col(S.wood).box(x, 0.68, 3.12, 1.4, 0.2, 0.24); g.col('#5f9145').blob(x, 0.92, 3.14, 0.7, 0.12, 0.14, 1, 0.1, 3); g.col('#e8705f'); for (let i = 0; i < 5; i++) g.blob(x - 0.5 + i * 0.25, 1.0, 3.18, 0.07, 0.06, 0.07, 0, 0, i); }
    g.in(1.9, 0.1, 8.3, 0.25, () => { g.col(S.wood).box(0, 0, 0, 0.75, 1.1, 0.06); g.col('#33413c').box(0, 0.12, 0.035, 0.62, 0.86, 0.02); g.col('#fbf4e2').box(0, 0.78, 0.05, 0.4, 0.05, 0.01).box(-0.06, 0.62, 0.05, 0.34, 0.035, 0.01).box(0.02, 0.5, 0.05, 0.42, 0.035, 0.01).box(-0.04, 0.38, 0.05, 0.36, 0.035, 0.01); });
    // washing on the line, round the side
    g.col(S.wood).box(7.0, 0, -1.6, 0.1, 2.1, 0.1).box(10.4, 0, -1.2, 0.1, 2.1, 0.1); g.col('#fbf4e2').bar(7, 2.0, -1.6, 10.4, 2.0, -1.2, 0.012, 3); ['#fbf4e2', S.cloth, '#8fc0dc', '#f0c96a'].forEach((c, i) => { const x = 7.5 + i * 0.75, z = -1.54 + i * 0.09; g.col(c).box(x, 1.05 + 0.2 * (i % 2), z, 0.55, 0.94 - 0.2 * (i % 2), 0.03, 1.05); });
    o.board = [0, 3.42, 2.74, 3.6]; o.lights.push([0, 2.7, 6.2]); o.smoke.push([9.4 * 0.28, 2.9 + 2.5 * 1.45, -0.72, 0.8]); o.people.push([0.5, 5.0, 0.1, { coat: '#fbf4e6', trousers: '#4b4f5c', apron: S.cloth, hair: '#5a3e2e', bun: true, prop: 'cup' }], [-3.95, 6.2, Math.PI / 2, { coat: '#7fa06a', trousers: '#5a5148', hair: '#e6e2da', h: 0.94 }]);
  },
  market(g, S, o, r) {
    yard(g, '#cdb98e', 12.2, -3, 13.2);
    const goods = [['#d9483b', '#f0a03c', '#8fbf4a'], ['#f7dc4a', '#e9853a', '#c9483f'], ['#fbe9c8', '#e0b060', '#c9905a'], ['#7a5fa0', '#d987a8', '#f7cf4d']], cloths = [[S.cloth, S.cloth2], ['#4f9db5', '#fbf4e2'], ['#e0a93c', '#fbf4e2'], ['#7fa05a', '#fbf4e2']];
    [-4.9, -1.6, 1.7, 5.0].forEach((x, i) => g.in(x, 0, i % 2 ? 0.2 : -0.1, 0, () => {
      g.col(S.wood); for (const a of [-1.35, 1.35]) g.box(a, 0, -1.1, 0.1, 2.75, 0.1).box(a, 0, 1.1, 0.1, 2.3, 0.1); awning(g, 0, 2.8, -1.25, 3.1, 2.75, cloths[i][0], cloths[i][1], 8, 0.48);
      g.col('#b98a58').box(0, 0, 0.85, 2.7, 0.78, 0.9); g.col(cloths[i][0]).box(0, 0.3, 1.31, 2.74, 0.5, 0.03); g.col(cloths[i][1]).box(0, 0.78, 0.85, 2.8, 0.05, 1.0); for (let q = 0; q < 3; q++) g.in(-0.88 + q * 0.88, 0.82, 0.88, 0, () => crate(g, 0, 0, 0, 0.78, goods[i][q]), 1, -0.0);
      g.col('#8a6646').box(0, 0, -0.9, 2.4, 1.5, 0.35); g.col('#ffdc8a', -2).blob(0, 2.3, 0.4, 0.12, 0.15, 0.12, 0, 0, 1); }));
    for (const x of [-8.4, 8.4]) g.col(S.wood).box(x, 0, 6.4, 0.14, 4.0, 0.14); g.col(S.wood).box(0, 0, -2.2, 0.14, 4.6, 0.14);
    garland(g, [-8.4, 3.95, 6.4], [0, 4.55, -2.2], 14, 0.5, 'flags', FLAGS); garland(g, [8.4, 3.95, 6.4], [0, 4.55, -2.2], 14, 0.5, 'flags', FLAGS); garland(g, [-8.4, 3.95, 6.4], [8.4, 3.95, 6.4], 20, 0.55, 'flags', FLAGS);
    drum(g, -7.6, 0.4, '#8a6646'); crate(g, -7.4, 0, 1.4, 0.9, '#e9853a'); crate(g, 7.4, 0, 1.6, 0.9, '#8fbf4a'); g.col('#e9853a').blob(7.5, 0.28, 0.5, 0.42, 0.32, 0.42, 1, 0.05, 2); g.blob(8.1, 0.2, 1.0, 0.3, 0.24, 0.3, 1, 0.05, 3); pot(g, 8.0, 3.0, '#e8705f'); pot(g, -8.0, 3.0, '#f7cf4d'); g.in(-9.6, 0, 0.6, 0.6, () => van(g, '#7fa88f', '#fbf4e2'));
    o.board = [0, 3.02, 1.62, 4.2]; o.lights.push([0, 2.4, 3.2]); o.people.push([-1.6, -0.3, 0.05, { coat: '#c9603f', trousers: '#4b4f5c', apron: '#fbf4e2', hair: '#33261f', skin: 1 }], [1.7, -0.5, -0.1, { coat: '#5f8f6a', trousers: '#5a5148', hair: '#efeae2', bun: true, apron: '#f0c96a' }], [3.4, 3.2, 2.6, { coat: '#7a6fa8', trousers: '#4b5668', skirt: true, hair: '#c9723c', long: true, prop: 'basket' }], [-4.6, 3.0, 3.3, { coat: '#e0a93c', trousers: '#5a6a4a', hat: 'cap', hatCol: '#5a6a4a', skin: 4 }]);
  },
  camp(g, S, o, r) {
    const tent = (x, z, ry, c, c2, s = 1) => g.in(x, 0, z, ry, () => { const w = 1.25, h = 1.65, l = 1.55; g.shade(0, h, 0.84, 1.08).col(c); g.quad([w, 0, l], [w, 0, -l], [0, h, -l * 0.85], [0, h, l * 0.85]); g.quad([-w, 0, -l], [-w, 0, l], [0, h, l * 0.85], [0, h, -l * 0.85]); g.tri(w, 0, -l, -w, 0, -l, 0, h, -l * 0.85); g.col(c2); g.tri(-w, 0, l, -0.28, 0, l * 0.97, 0, h, l * 0.85); g.tri(0.28, 0, l * 0.97, w, 0, l, 0, h, l * 0.85); g.shade(); g.col('#ffcf80', -1).tri(-0.28, 0, l * 0.96, 0.28, 0, l * 0.96, 0, h * 0.95, l * 0.83); g.col('#fbf4e2').bar(0, h, l * 0.85, 0, 0, l + 1.0, 0.012, 3).bar(0, h, -l * 0.85, 0, 0, -l - 1.0, 0.012, 3); }, s);
    tent(-5.2, -0.6, 0.55, '#e2733f', '#f7b06a', 1.15); tent(5.4, -1.4, -0.5, '#4f9db5', '#9fd0dc', 1.1); tent(-1.2, -3.0, 0.1, '#e0b045', '#f7dc8a', 0.95); g.in(9.0, 0, 3.4, -1.9, () => camper(g, '#fbf4e2', S.cloth));
    // fire ring with log seats
    g.col('#8f8a84'); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.blob(Math.cos(a) * 0.62, 0.08, 3.4 + Math.sin(a) * 0.62, 0.19, 0.16, 0.17, 0, 0.1, i); } g.col('#4a3a34').bar(-0.4, 0.1, 3.2, 0.4, 0.22, 3.6, 0.075, 5).bar(0.4, 0.1, 3.15, -0.35, 0.24, 3.6, 0.075, 5).bar(0, 0.1, 3.85, 0.05, 0.3, 3.15, 0.07, 5); g.col('#c9b9a0').cyl(0, 0.01, 3.4, 0.95, 0.95, 0.02, 12);
    for (const [x, z, a] of [[-2.0, 3.2, 0.1], [1.9, 3.8, -0.2], [0.1, 1.5, Math.PI / 2]]) g.in(x, 0.24, z, a, () => { g.in(0, 0, 0, 0, () => { g.col('#7d5a40').cyl(0, -0.85, 0, 0.24, 0.24, 1.7, 8, false); g.col('#dcb27c').cyl(0, 0.84, 0, 0.24, 0.22, 0.015, 8).cyl(0, -0.86, 0, 0.22, 0.24, 0.015, 8); }, 1, Math.PI / 2); });
    for (const [x, z] of [[-6.6, 5.4], [6.2, 5.4], [0, -5]]) g.col(S.wood).box(x, 0, z, 0.12, 3.1, 0.12); garland(g, [-6.6, 3.0, 5.4], [0, 3.0, -5], 12, 0.6, 'lamps', ['#ffdc8a', '#ffb06a', '#ffe9b0']); garland(g, [6.2, 3.0, 5.4], [0, 3.0, -5], 12, 0.6, 'lamps', ['#ffdc8a', '#ffb06a', '#ffe9b0']);
    table(g, 3.6, 1.0, '#c39a6c'); g.col('#3f7fae').cyl(3.6, 0.75, 1.0, 0.1, 0.09, 0.2, 7); chair(g, 4.4, 1.0, -Math.PI / 2, S.cloth); chair(g, 2.9, 0.5, 1.0, '#4f9db5'); g.col('#7d5a40'); for (let i = 0; i < 6; i++) g.in(-7.6 + (i % 3) * 0.32 + (i > 2 ? 0.16 : 0), 0.16 + (i > 2 ? 0.27 : 0), 2.6, 0, () => { g.col('#7d5a40').cyl(0, -0.5, 0, 0.16, 0.16, 1, 7, false); g.col('#dcb27c').cyl(0, 0.495, 0, 0.16, 0.15, 0.01, 7); }, 1, Math.PI / 2);
    g.col(S.wood).box(-8.8, 0, 11, 0.16, 2.6, 0.16).box(-5.6, 0, 11, 0.16, 2.6, 0.16); o.board = [-7.2, 2.1, 11.1, 3.2]; o.boardBack = true;
    o.fire = [0, 0.15, 3.4]; o.lights.push([0, 1.3, 3.4]); o.smoke.push([0, 1.5, 3.4, 0.7]); o.people.push([-2.05, 2.6, 1.4, { coat: '#c9603f', trousers: '#4a4f5c', hat: 'beanie', hatCol: '#3f7f96', skin: 1, prop: 'cup', sit: 0.42 }], [2.2, 5.0, 3.6, { coat: '#6f8f5a', trousers: '#5a5148', hair: '#c9723c', long: true, scarf: '#f0c544', prop: 'pan' }]);
  },
  view(g, S, o, r) {
    yard(g, '#cdb98e', 11.6, 1.5, 13.2);
    g.col('#c39a6c').box(0, 0, -0.4, 9.5, 0.34, 5.0); g.col('#ad8558'); for (let i = 0; i < 11; i++) g.box(-4.3 + i * 0.86, 0.335, -0.4, 0.05, 0.012, 5.0); g.col('#b08a5e').box(0, 0, 2.4, 3, 0.17, 0.7);
    g.col(S.wood); for (let i = 0; i < 6; i++) g.box(-4.6 + i * 1.84, 0.3, -2.8, 0.14, 1.2, 0.14); g.box(0, 1.42, -2.8, 9.5, 0.1, 0.2).box(0, 0.86, -2.8, 9.4, 0.08, 0.06); for (const s of [1, -1]) { for (const z of [-1.2, 0.4, 1.9]) g.box(s * 4.6, 0.3, z, 0.14, 1.2, 0.14); g.box(s * 4.6, 1.42, -0.45, 0.2, 0.1, 4.8).box(s * 4.6, 0.86, -0.45, 0.06, 0.08, 4.7); }
    g.in(0, 0.34, 0, 0, () => { bench(g, -1.6, -0.6, Math.PI, '#b5673f'); g.col('#5f8fa0').cyl(2.4, 0, -1.9, 0.16, 0.10, 1.15, 8); g.in(2.4, 1.3, -1.95, 0, () => { g.col('#4f7f96').box(0, -0.12, 0, 0.34, 0.27, 0.62); g.col('#33343c'); for (const x of [-0.085, 0.085]) g.in(x, 0.02, -0.34, 0, () => g.cyl(0, 0, 0, 0.07, 0.07, 0.1, 8), 1, Math.PI / 2); }); g.in(0.6, 0, -2.3, Math.PI, () => { g.col(S.wood).box(-0.6, 0, 0, 0.09, 0.9, 0.09).box(0.6, 0, 0, 0.09, 0.9, 0.09); g.in(0, 0.95, 0.05, 0, () => { g.col('#fbf4e2').box(0, 0, 0, 1.6, 0.75, 0.05); g.col('#8fc0dc').box(0, 0.34, 0.02, 1.45, 0.34, 0.05); g.col('#7fae5a').box(0, 0.06, 0.02, 1.45, 0.28, 0.05); }, 1, -0.7); }); });
    g.col('#fbf4e2').cyl(6.2, 0, 0.6, 0.07, 0.05, 6.4, 6); for (let i = 0; i < 3; i++) { g.col([S.cloth, '#fbf4e2', S.cloth][i]); const y0 = 5.2 + i * 0.36, a = [6.25, y0, 0.6], b = [6.95, y0 - 0.05, 0.75], c = [7.7, y0 + 0.03, 0.6]; for (const [p, q] of [[a, b], [b, c]]) { g.quad(p, q, [q[0], q[1] + 0.36, q[2]], [p[0], p[1] + 0.36, p[2]]); g.quad(q, p, [p[0], p[1] + 0.36, p[2]], [q[0], q[1] + 0.36, q[2]]); } }
    let y = 0; [0.62, 0.52, 0.44, 0.34, 0.25, 0.16].forEach((R, i) => { g.col(['#b3aca0', '#a09a90', '#c0b9ac'][i % 3]).blob(-6.6 + (i % 2) * 0.06, y + R * 0.4, 1.2, R, R * 0.48, R * 0.85, 1, 0.08, i); y += R * 0.8; }); g.col(S.wood).box(-3, 0, 5.4, 1.9, 0.06, 0.8).box(-3, 0.68, 5.4, 1.9, 0.07, 0.8); for (const s of [-0.7, 0.7]) g.bar(-3 + s, 0, 4.9, -3 + s, 0.7, 5.8, 0.05, 4).bar(-3 + s, 0, 5.9, -3 + s, 0.7, 5.0, 0.05, 4); for (const z of [4.75, 6.05]) g.box(-3, 0.4, z, 1.9, 0.06, 0.28);
    g.col(S.wood).box(6.2, 0, 11, 0.16, 2.6, 0.16).box(9.4, 0, 11, 0.16, 2.6, 0.16); o.board = [7.8, 2.1, 11.1, 3.2]; o.boardBack = true; o.lights.push([-1.6, 2.6, 0]); g.col('#4a4f55').cyl(-3.9, 0.3, 1.7, 0.05, 0.04, 2.3, 6); g.col('#ffe0a0', -2).blob(-3.9, 2.72, 1.7, 0.15, 0.18, 0.15, 1, 0, 1); o.people.push([-1.2, -1.3, Math.PI, { coat: '#4f8fae', trousers: '#5a5148', hair: '#8a5a3c', long: true, y: 0.34 }]);
  },
};

export class Place {
  // leg.stop, region id, materials
  constructor(stop, region, M) {
    const S = STYLE[region] || STYLE.meadow, g = new Geo(), r = new Rng(hashString((stop.name || '') + stop.kind) + 7), o = { lights: [], smoke: [], people: [], board: null, fire: null };
    (BUILD[stop.kind] || BUILD.view)(g, S, o, r);
    for (const [x, z, ry, look] of o.people) g.in(x, (look.y || 0) + (stop.kind === 'cafe' ? 0.1 : 0) - (look.sit || 0), z, ry, () => person(g, look));
    if (region === 'snow') { g.col('#f8fbfe'); for (const [x, z, s] of [[-6.8, -2.4, 1.2], [7.4, -3, 1], [-9, 3, 0.8]]) g.blob(x, 0, z, 1.3 * s, 0.45 * s, 0.9 * s, 1, 0.1, 4); }
    this.group = new THREE.Group(); this.group.position.set(stop.x, stop.y, stop.z); this.group.rotation.y = stop.heading; this.o = o; this.stop = stop;
    this.mesh = new THREE.Mesh(g.build(), M.solid); this.mesh.castShadow = this.mesh.receiveShadow = true; this.group.add(this.mesh);
    if (o.board) { this.board = nameBoard(stop.name || stop.kind, stop.kind, o.board[3], stop.kind === 'camp' || stop.kind === 'view' ? '#6a4a36' : region === 'coast' ? '#23647c' : '#2f5f52'); this.board.mesh.position.set(o.board[0], o.board[1] + o.board[3] / 12, o.board[2]); this.group.add(this.board.mesh); }
    if (o.fire) { this.fire = new THREE.Mesh(make(f => { f.col('#ff7a2c', -2).cyl(0, 0, 0, 0.34, 0.02, 0.95, 6); f.col('#ffb63c', -2).cyl(0.1, 0, 0.08, 0.24, 0.02, 0.72, 5); f.cyl(-0.12, 0, -0.06, 0.2, 0.02, 0.6, 5); f.col('#fff0a8', -2).cyl(0, 0, 0.12, 0.16, 0.02, 0.45, 5); }), M.solid); this.fire.position.set(...o.fire); this.group.add(this.fire); }
    this.group.updateMatrixWorld(true); this.t = 0; this.acc = 0; this._v = new THREE.Vector3();
  }
  world(p, out) { const s = this.stop, c = Math.cos(s.heading), q = Math.sin(s.heading); return out.set(s.x + p[0] * c + p[2] * q, s.y + p[1], s.z - p[0] * q + p[2] * c); }
  update(dt, fx, night, near) {
    this.t += dt; if (this.fire) { const f = 1 + 0.13 * Math.sin(this.t * 11) + 0.09 * Math.sin(this.t * 17.3); this.fire.scale.set(1 + 0.07 * Math.sin(this.t * 9), f, 1 + 0.07 * Math.cos(this.t * 8)); this.fire.rotation.y = this.t * 1.7; }
    if (this.board) this.board.setNight(night); if (!near) return; this.acc += dt; if (this.acc > 0.34) { this.acc = 0; for (const s of this.o.smoke) { this.world(s, this._v); fx.smoke(this._v.x, this._v.y, this._v.z, night > 0.5 ? [0.95, 1.05, 1.3] : [0.95, 0.94, 0.92], s[3]); } if (this.fire) { this.world(this.o.fire, this._v); fx.ember(this._v.x, this._v.y + 0.6, this._v.z); } }
  }
  dispose() { this.mesh.geometry.dispose(); if (this.board) this.board.dispose(); if (this.fire) this.fire.geometry.dispose(); }
}
