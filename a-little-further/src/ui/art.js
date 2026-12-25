// Pictures: people and things you meet (portrait), and little landscapes for postcards (scene). Flat shapes, no outlines.
// Owner: ui.
//   portrait(art, region, who)   -> svg string, 120 x 120. who = encounter id: most people have a face of their own
//   scene({ region, stop, art }) -> svg string, 180 x 120, a small landscape with something standing in it
//   routeMap(legs, opts)         -> svg string: the trip as a hand-drawn line

import { icon } from './icons.js';

const INK = '#24302a', PAPER = '#fbf5e6', SAND = '#d9c39c', GREEN = '#1f5a40', RED = '#c8402f', AMBER = '#e3a03a', GREY = '#8b938e', DARK = '#3d4743';
const NAVY = '#33536a', MUSTARD = '#d99a35', BRICK = '#b5533b', MOSS = '#6d8f4e', PLUM = '#7c5068', SKY = '#a9cbd2', CREAM = '#f0e2c4', TEAL = '#3f7f7d';

const p = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
const c = (x, y, r, f, q = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${q}/>`;
const e = (x, y, a, b, f, q = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${q}/>`;
const r = (x, y, w, h, k, f, q = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${k}" fill="${f}" ${q}/>`;
const l = (d, col = INK, w = 2.5) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const g = (s, t) => `<g transform="${t}">${s}</g>`;

const SKIN = { pale: ['#f0c8a4', '#dc9f7d'], warm: ['#dda274', '#c17e55'], brown: ['#a86d47', '#8a5233'], dark: ['#74482f', '#583321'], rosy: ['#f2c0a2', '#df8f78'] };

// ---------- people: one face, a few parts ----------
const HAIR_BACK = {
  long: h => p('M33 52C31 24 89 24 87 52L90 88H30Z', h),
  bob: h => p('M32 54C30 24 90 24 88 54L88 74C80 80 40 80 32 74Z', h),
  pigtails: h => e(27, 66, 9, 14, h) + e(93, 66, 9, 14, h) + c(33, 54, 3.5, RED) + c(87, 54, 3.5, RED),
  curly: h => [[36, 36], [48, 27], [62, 25], [76, 29], [86, 40], [90, 54], [31, 50], [32, 64], [89, 67]].map(q => c(q[0], q[1], 11, h)).join(''),
  bun: h => c(60, 19, 11, h) + p('M34 56C32 26 88 26 86 56Z', h),
};
const HAIR_FRONT = {
  short: h => p('M36 52C34 28 86 24 84 52C80 44 74 41 66 41C56 41 42 42 36 52Z', h),
  side: h => p('M36 54C32 28 86 22 84 54C82 46 78 42 73 38C64 46 46 48 36 54Z', h),
  messy: h => p('M35 54C31 40 34 32 42 30L41 24L50 27L56 20L62 26L71 21L73 28L82 28L81 35C86 40 86 48 85 54C82 46 77 43 72 42L66 46L62 41L54 46L50 42C44 44 38 48 35 54Z', h),
  bald: h => p('M35 60C32 50 34 42 38 38C38 48 38 54 38 62ZM85 60C88 50 86 42 82 38C82 48 82 54 82 62Z', h),
  bun: h => p('M36 54C36 32 52 32 60 33C68 32 84 32 84 54C80 44 70 40 60 36C50 40 40 44 36 54Z', h),
  bob: h => p('M36 54C36 30 84 30 84 54C76 50 72 44 70 40C62 48 46 48 36 54Z', h),
  long: h => p('M36 56C36 30 52 34 60 34C68 34 84 30 84 56C78 50 66 46 60 36C54 46 42 50 36 56Z', h),
  pigtails: h => p('M36 54C34 26 86 26 84 54C80 44 74 42 60 42C46 42 40 44 36 54Z', h),
  curly: h => [[42, 40], [52, 35], [63, 34], [74, 38], [80, 45]].map(q => c(q[0], q[1], 7.5, h)).join(''),
};
const HATS = {
  cap: a => p('M34 44C34 22 86 22 86 44Z', a) + p('M58 40H94C99 40 99 47 92 47H58Z', a) + p('M34 44H86V40H34Z', INK, 'opacity=".22"') + r(54, 29, 12, 8, 2, PAPER),
  straw: a => e(60, 42, 42, 9, a) + p('M40 41C40 20 80 20 80 41C74 45 46 45 40 41Z', a) + p('M40 41C46 45 74 45 80 41L79.500 35C72 39 48 39 40.500 35Z', RED),
  beanie: a => p('M35 44C33 18 87 18 85 44Z', a) + r(32, 38, 56, 10, 5, PAPER) + c(60, 19, 7, PAPER),
  beret: a => p('M30 42C26 24 60 18 78 24C94 30 92 42 84 43C70 38 46 38 30 42Z', a) + l('M62 22L65 15', a, 4),
  ranger: a => p('M22 43C34 37 86 37 98 43C92 49 28 49 22 43Z', a) + p('M40 41C40 26 46 20 53 22C58 25 62 25 67 22C74 20 80 26 80 41C70 44 50 44 40 41Z', a) + p('M40 41C50 44 70 44 80 41L79.500 36C70 39 50 39 40.500 36Z', INK),
  bucket: a => p('M42 24H78L84 42H36Z', a) + p('M36 40H84L92 50H28Z', a) + p('M36 40H84L85 43H35Z', INK, 'opacity=".25"'),
  toque: a => c(44, 24, 12, a) + c(60, 19, 14, a) + c(77, 24, 12, a) + r(38, 26, 44, 18, 2, a) + p('M38 40H82V44H38Z', INK, 'opacity=".15"'),
  cycle: a => p('M32 44C30 18 88 16 90 42C90 45 86 45 84 44Z', a) + l('M46 28L42 42M60 24V42M74 27L78 42', PAPER, 4) + l('M37 46L48 78L60 82M84 46L74 78L60 82', INK, 2),
  helmet: a => p('M28 56C24 14 96 14 92 56L90 72C88 78 84 78 82 74V50C82 46 78 44 74 44H46C42 44 38 46 38 50V74C36 78 32 78 30 72Z', a) + p('M57 19H63V38H57Z', PAPER) + p('M34 42H86V37C70 30 50 30 34 37Z', INK) + r(39, 35, 42, 9, 4.500, SKY),
  band: a => p('M35.500 46C38 38 82 38 84.500 46L84.500 40C80 33 40 33 35.500 40Z', a),
};
const BEARDS = {
  full: h => p('M36 60C38 64 44 64 48 66C54 62 66 62 72 66C76 64 82 64 84 60C85 78 76 92 60 92C44 92 35 78 36 60Z', h),
  tache: h => p('M60 68C54 64 46 66 43 73C50 76 57 74 60 71C63 74 70 76 77 73C74 66 66 64 60 68Z', h),
  stubble: h => p('M37 64C40 68 48 68 60 67C72 68 80 68 83 64C82 80 74 88 60 88C46 88 38 80 37 64Z', h, 'opacity=".28"'),
  goat: h => p('M52 80C54 77 66 77 68 80C68 88 64 93 60 93C56 93 52 88 52 80Z', h),
};
const TOPS = {
  plain: a => '',
  dungarees: a => p('M42 98L46 120H74L78 98L73 97L71 108H49L47 97Z', NAVY) + c(48, 109, 2.200, AMBER) + c(72, 109, 2.200, AMBER),
  jacket: a => p('M52 94L60 104L68 94L74 97L62 120H58L46 97Z', PAPER) + l('M60 104V120', INK, 2),
  apron: a => p('M44 102H76V120H44Z', PAPER) + l('M46 102L50 93M74 102L70 93', PAPER, 4),
  scarf: a => p('M44 88C50 96 70 96 76 88L79 97C70 105 50 105 41 97Z', a) + p('M66 99L78 97L80 118L69 119Z', a),
  straps: a => l('M41 97L45 120M79 97L75 120', INK, 6),
  stripes: a => l('M30 108Q60 116 90 108M29 117Q60 125 91 117', PAPER, 4),
  collar: a => p('M50 91L60 101L70 91L77 96L68 107L60 101L52 107L43 96Z', PAPER),
};
const PROPS = {
  camera: () => r(64, 94, 34, 22, 4, INK) + r(72, 90, 12, 6, 2, INK) + c(81, 105, 8, GREY) + c(81, 105, 5, SKY),
  guitar: () => g(p('M58 0C70 0 74 8 71 17C69 23 73 26 74 34C75 46 41 46 42 34C43 26 47 23 45 17C42 8 46 0 58 0Z', '#c98444') + c(58, 22, 6, INK) + r(55, -44, 6, 50, 2, '#6b452c') + r(52, -54, 12, 13, 2, INK), 'translate(66 92) rotate(38) scale(.72) translate(-48 -4)'),
  brush: () => l('M96 118L88 78', SAND, 5) + p('M84 78C80 68 88 64 87 56C95 62 97 72 92 78Z', RED),
  bread: () => g(p('M0 6C0 -4 44 -4 44 6V14C44 22 0 22 0 14Z', '#cf8f4c') + l('M10 2L13 12M21 1L24 12M32 2L35 12', CREAM, 3), 'translate(70 98) rotate(-24)'),
  spanner: () => g(p('M0 0C-6 -6 -4 -16 4 -19V-10L9 -8L14 -10V-19C22 -16 24 -6 18 0L14 3V40H5V3Z', '#c3c9c6'), 'translate(84 86) rotate(14)'),
  rod: () => l('M88 120L104 26', '#6b452c', 3.500) + l('M104 26C112 44 110 66 112 78', PAPER, 1.500) + c(112, 80, 3, RED),
  map: () => g(p('M0 0L14 -4L28 0L42 -4V22L28 26L14 22L0 26Z', PAPER) + l('M14 -4V22M28 0V26', SAND, 2) + l('M5 16C12 6 20 16 36 6', RED, 2.500), 'translate(66 94) rotate(-6)'),
  mug: () => p('M78 98H98V112C98 118 78 118 78 112Z', RED) + l('M98 102C106 101 106 111 98 111', RED, 3.500) + l('M85 92C82 88 88 86 85 82M92 92C89 88 95 86 92 82', PAPER, 2.500),
};

function person(o) {
  const [sk, sh] = SKIN[o.skin || 'pale'], hair = o.hair || '#5b3c28', w = o.w || 24, top = o.top || GREEN, big = o.young ? 1.08 : 1;
  const eye = o.eyes === 'shut' ? l('M46 60Q50 56 54 60M66 60Q70 56 74 60', INK, 2.800) : c(50, 59, 2.900 * big, INK) + c(70, 59, 2.900 * big, INK);
  const nose = { small: l('M58.500 66Q60 68.500 62 66', sh, 2.800), long: l('M60 60C58 66 56 69 60 70', sh, 3), big: e(60, 67, 6, 5, sh), button: c(60, 66.500, 3, sh) }[o.nose || 'small'];
  const mouth = { smile: l('M52 75Q60 82 68 75'), grin: p('M50 74H70C69 84 51 84 50 74Z', PAPER) + l('M50 74H70', INK, 2), soft: l('M54 77Q60 80 66 77'), o: e(60, 78, 3.500, 4.500, INK), side: l('M54 78Q62 80 67 74') }[o.mouth || 'smile'];
  const brow = o.brow === false ? '' : l(o.brow === 'up' ? 'M45 51Q50 47 55 50M65 50Q70 47 75 51' : 'M45 52Q50 50 55 52M65 52Q70 50 75 52', o.browCol || (o.beard || !o.hat ? hair : INK), o.age ? 4 : 2.800);
  const face = p(`M${60 - w} 52C${60 - w} 28 ${60 + w} 28 ${60 + w} 52V64C${60 + w} 78 71 88 60 88C49 88 ${60 - w} 78 ${60 - w} 64Z`, sk);
  return (HAIR_BACK[o.style] ? HAIR_BACK[o.style](hair) : '') +
    p('M20 124C20 102 36 96 48 93H72C84 96 100 102 100 124Z', top) + p('M50 80H70V93C70 101 50 101 50 93Z', sh) + (TOPS[o.wear || 'plain'])(o.wear2 || RED) +
    e(60 - w, 62, 5, 7, sk) + e(60 + w, 62, 5, 7, sk) + face +
    e(45, 69, 5, 3.500, '#d9694f', 'opacity=".28"') + e(75, 69, 5, 3.500, '#d9694f', 'opacity=".28"') +
    (o.age ? l('M43 64Q45 66 48 65M77 64Q75 66 72 65', sh, 1.800) : '') + (o.freckles ? [[46, 67], [50, 69], [70, 69], [74, 67]].map(q => c(q[0], q[1], 1.100, sh)).join('') : '') +
    (o.beard ? BEARDS[o.beard](o.beardCol || hair) : '') + eye + nose + mouth +
    (o.style && HAIR_FRONT[o.style] ? HAIR_FRONT[o.style](hair) : '') + brow +
    (o.glasses ? `<g fill="${PAPER}" fill-opacity=".35" stroke="${INK}" stroke-width="2.4"><circle cx="50" cy="59" r="8"/><circle cx="70" cy="59" r="8"/><path d="M58 58Q60 56 62 58M42 57L36 55M78 57L84 55" fill="none"/></g>` : '') +
    (o.hat ? HATS[o.hat](o.hatCol || GREEN) : '') + (o.prop ? PROPS[o.prop]() : '');
}

// ---------- backdrops ----------
const back = (sky, hill, extra = '') => r(0, 0, 120, 120, 0, sky) + extra + p('M0 82C24 66 46 72 66 80S104 74 120 66V120H0Z', hill);
const sun = (x = 92, y = 26, q = 12, f = '#f6e3b0') => c(x, y, q, f);

// ---------- the bike, right side, as in the owner's photo ----------
const BIKE = (() => {
  const wheel = (x, y, q) => c(x, y, q, '#262b29') + c(x, y, q - 4, '#c9ccc6') + c(x, y, q - 5.500, '#454d49') + l([0, 36, 72, 108, 144].map(a => { const t = a * Math.PI / 180, u = Math.cos(t) * (q - 6), v = Math.sin(t) * (q - 6); return `M${(x - u).toFixed(1)} ${(y - v).toFixed(1)}L${(x + u).toFixed(1)} ${(y + v).toFixed(1)}`; }).join(''), '#aab0aa', 1) + c(x, y, 3, '#c9ccc6');
  return wheel(37, 88, 19) + wheel(143, 87, 21) +
    l('M37 88L78 78', '#b9beb9', 6) + l('M143 87L122 38', '#c3c8c3', 6) + l('M126 47L131 60', '#23282a', 7) +
    p('M70 60H108L112 86C104 94 84 94 76 88Z', '#454d49') + c(88, 80, 9, '#737b76') + c(88, 80, 5, '#9aa19b') + p('M94 58L108 54L112 66L99 71Z', '#8d958f') + p('M76 58L89 58L88 70L76 70Z', '#8d958f') +
    p('M34 57L62 49L66 56L38 66Z', '#c3c8c3') + p('M58 52L78 62L96 86L90 88L70 68Z', '#23282a') +
    p('M80 92H112L118 76L124 78L118 96H84Z', '#2a2f2d') + l('M124 56C128 72 122 86 108 90', '#23282a', 3.500) +
    p('M18 46L32 44L46 60L30 62Z', '#23282a') + r(16, 43, 8, 5, 2, RED) +
    p('M26 40C40 40 52 44 66 43L86 38L88 47L62 54L34 50C28 48 25 44 26 40Z', '#767d7a') + p('M26 40C36 40 42 42 48 42.500L46 51.500L34 50C28 48 25 44 26 40Z', '#4d5552') +
    p('M44 53L76 49L70 66L54 64Z', SAND) + p('M64 50.500L70 49.800L64 65.300L59.500 64.700Z', GREEN) +
    p('M76 46C78 34 92 27 108 28L104 56L78 54Z', SAND) + p('M84 34L91 30.500L86 55L79.500 54.500Z', GREEN) +
    p('M100 30L122 26C132 28 137 34 138 42L128 46C124 56 118 70 110 78L98 66Z', SAND) +
    `<text x="0" y="0" transform="translate(98.500 45.500) rotate(7) scale(1.050 1)" font-family="'Hepta Slab',Rockwell,'Roboto Slab',Georgia,serif" font-weight="900" font-size="7.400" fill="${GREEN}">HONDA</text>` +
    p('M132 34C138 34 141 38 140 44L133 45Z', '#eef1ec') + p('M118 27C116 16 119 10 124 6C132 12 135 22 135 32Z', '#cfe0e0', 'opacity=".9"') + l('M124 6C132 12 135 22 135 32', INK, 1.800) +
    l('M106 28L112 17L104 15', '#23282a', 3) + e(103, 13, 4, 3.200, '#23282a') + p('M110 21L119 22L116 30L109 28Z', '#23282a') +
    p('M121 66C130 58 148 58 160 68L156 71C146 64 134 65 126 71Z', SAND) + l('M147 63.500L144.500 67M152 65.500L149.500 69', PAPER, 2);
})();
// The other bike: a CRF300L with its high front mudguard, gold fork, orange flank, tall rally screen and white tail. Same size as the drawing above.
const CRF = (() => {
  const G1 = '#8d9192', G2 = '#a4a8a8', K = '#23282a', OR = '#e8641b', W = '#f1f0ea';
  const wheel = (x, y, q) => c(x, y, q, '#23282a') + `<circle cx="${x}" cy="${y}" r="${q}" fill="none" stroke="#23282a" stroke-width="3" stroke-dasharray="3.400 2.200"/>` + c(x, y, q - 4.500, '#3a4043') + c(x, y, q - 6, '#59625d') + l([0, 36, 72, 108, 144].map(a => { const t = a * Math.PI / 180, u = Math.cos(t) * (q - 6), v = Math.sin(t) * (q - 6); return `M${(x - u).toFixed(1)} ${(y - v).toFixed(1)}L${(x + u).toFixed(1)} ${(y + v).toFixed(1)}`; }).join(''), '#c3c8c3', 1) + c(x, y, 3.200, '#c9ccc6');
  return wheel(37, 87.500, 20) + wheel(145, 87, 21.500) +
    l('M37 88L75 77', '#3a4043', 6.500) + l('M145 87L139 68', K, 6.500) + l('M139 69L122 31', '#b98d3f', 5) +                                                          // swingarm, fork: gold above, black below
    p('M84 58L108 52L116 60L113 82L100 90L82 88L76 76Z', '#4a5150') + p('M99 54L111 50L117 63L104 68Z', '#6d7472') + c(95, 77, 8.500, K) + c(95, 77, 5, '#59625d') +
    p('M78 86L112 84L118 76L121 79L113 93L84 95Z', K) + l('M88 65L104 69L112 73', '#c3c8c3', 5) + l('M112 73L115 80L108 88', '#b99a76', 3.500) +                        // belly pan, silencer pipe with its shield
    l('M93 52L83 64L79 80', K, 6) +
    p('M22 36L44 37L82 49L79 69L66 58L46 44Z', W) + p('M66 58L79 69L80 60L70 55Z', '#59625d') +
    l('M24 46L48 58', '#3a4043', 11) + l('M21 44.500L24 46', '#a4a8a8', 9) + p('M36 53L46 46L75 67L68 71L46 63Z', K) + l('M43 53L41 58M50 56L47 62M57 61L54 66M64 65L61 69', '#737b76', 1.800) +
    l('M16 31L44 34', K, 2) + r(14, 34, 9, 5.500, 2, RED) +
    p('M36 33C50 33 62 38 72 38C82 38 89 33 95 30L97 38C92 46 88 50 83 51C70 47 54 40 36 38Z', K) +
    p('M94 32L101 25L112 27L118 36L98 37Z', K) +
    p('M82 51C90 46 92 38 97 34L117 34L135 45L119 67L113 66L116 54L100 50L88 53Z', G1) + p('M97 34L117 34L124 38L100 39Z', G2) +
    p('M84 50C91 46 94 40 98 39L131 43L112 46C102 45 95 49 90 52Z', OR) + l('M101 42.500H107M110 43H115M118 43.500L122 43.800', K, 2) +
    p('M101 50L124 46L117 64L112 60Z', K) +
    p('M124 41C136 37 150 42 162 57L157 56C149 50 140 48 130 50Z', G1) + p('M124 41C136 37 148 41 157 50C147 44 136 43 126 45Z', G2) +
    p('M126 24L135 21L140 42L129 40Z', K) + c(135, 30, 2.600, '#eef1ec') + c(136, 37, 2.600, '#eef1ec') + p('M128 20L141 12L146 41L139 43L133 26Z', '#b9c6c6', 'opacity=".75"') + l('M141 12L146 41', '#59625d', 1.200) +
    l('M124 28L117 19L107 20', K, 3) + p('M106 15L120 13L122 20L108 22Z', K) + l('M112 15L107 8', K, 2) + p('M99 5L108 4L109 9L101 11Z', K) + c(131, 47, 2, '#e3a03a');
})();
const BIKE_ART = { transalp: BIKE, crf: CRF };
let mine = 'transalp';                              // pictures of "the bike" show the one you ride
export const drawBike = id => { mine = BIKE_ART[id] ? id : 'transalp'; };

// Everybody you meet has their own face. Key: encounter id (or the start of it: walter covers walter_engine). [backdrop, hill, person]
const FACES = {
  walter: ['#c6d7da', '#8fa27a', { skin: 'pale', hair: '#eceae2', style: 'bald', beard: 'tache', glasses: 1, top: NAVY, wear: 'dungarees', age: 1, nose: 'long', mouth: 'soft', prop: 'spanner' }],
  agnes: ['#ecd9c0', '#c18f64', { skin: 'pale', hair: '#dcdad4', style: 'bun', glasses: 1, top: PLUM, wear: 'scarf', wear2: MUSTARD, age: 1, nose: 'button', mouth: 'side' }],
  rings: ['#d5e0cb', MOSS, { skin: 'brown', hair: '#2b2320', style: 'side', top: INK, wear: 'collar', mouth: 'o', brow: 'up' }],
  baker: ['#eed7b2', '#cf9f66', { skin: 'rosy', w: 25, hair: '#a34a2c', style: 'bob', hat: 'toque', hatCol: PAPER, top: '#dfe5e0', wear: 'apron', prop: 'bread', nose: 'button', freckles: 1 }],
  courier: ['#cfe0d0', TEAL, { skin: 'brown', hair: '#241a17', style: 'long', hat: 'cap', hatCol: RED, top: RED, wear: 'collar', mouth: 'grin' }],
  granny: ['#c3d6d4', MOSS, { skin: 'rosy', hair: '#eceae2', style: 'curly', hat: 'helmet', hatCol: RED, top: PLUM, wear: 'scarf', wear2: PAPER, age: 1, nose: 'button', mouth: 'grin' }],
  hiker: ['#bcd3da', '#5f8568', { skin: 'brown', hair: '#241a17', style: 'long', hat: 'beanie', hatCol: RED, top: MOSS, wear: 'straps', prop: 'map', brow: 'up', mouth: 'side' }],
  painter: ['#d8d3e0', '#9c86a0', { skin: 'warm', hair: '#6b452c', style: 'bob', hat: 'beret', hatCol: NAVY, top: PAPER, wear: 'scarf', wear2: RED, prop: 'brush', mouth: 'soft' }],
  photographer: ['#e9cdb0', BRICK, { skin: 'dark', hair: '#1f1a18', style: 'short', glasses: 1, top: MUSTARD, prop: 'camera', mouth: 'smile' }],
  musician: ['#e6b06a', '#a9562f', { skin: 'dark', hair: '#1f1a18', style: 'curly', top: TEAL, prop: 'guitar', eyes: 'shut' }], gig: 'musician',
  bea_bear: ['#d3dcc4', MOSS, { skin: 'pale', hair: '#8c5a33', style: 'messy', beard: 'stubble', top: TEAL, wear: 'collar', eyes: 'shut', mouth: 'soft', w: 25 }],
  lostvan: ['#cfdfe0', MOSS, { skin: 'rosy', hair: '#b5602c', style: 'side', beard: 'full', top: MUSTARD, wear: 'collar', prop: 'map', brow: 'up', mouth: 'side' }],
  mechanic: ['#b9c2bd', '#6f7a75', { skin: 'warm', hair: '#2b2320', style: 'curly', hat: 'band', hatCol: RED, top: NAVY, wear: 'collar', prop: 'spanner', mouth: 'side' }],
  sign: ['#d8e0d2', '#8f938b', { skin: 'warm', w: 25, hair: '#3a2a22', hat: 'cap', hatCol: AMBER, beard: 'tache', top: '#e2702c', wear: 'stripes', nose: 'big', mouth: 'soft' }],
  juggler: ['#b9c2bd', '#6f7a75', { skin: 'dark', hair: '#1f1a18', style: 'short', beard: 'goat', top: BRICK, wear: 'dungarees', prop: 'spanner', mouth: 'o', brow: 'up' }],
  surfer: ['#cfe6e6', '#efdfb4', { skin: 'warm', hair: '#e0bd72', style: 'messy', beard: 'stubble', top: TEAL, wear: 'stripes', eyes: 'shut' }],
  lighthouse: ['#cfe6e6', '#5796a8', { skin: 'pale', hair: '#e0bd72', style: 'bun', top: NAVY, wear: 'stripes', prop: 'brush', nose: 'long', mouth: 'smile' }],
  mushrooms: ['#c6d3b8', '#2b5a43', { skin: 'rosy', hair: '#bdb8ab', style: 'pigtails', hat: 'band', hatCol: RED, top: MOSS, wear: 'scarf', wear2: BRICK, age: 1, nose: 'big', mouth: 'grin' }],
  owls: ['#33525c', '#1f3a34', { skin: 'pale', hair: '#8c5a33', style: 'long', hat: 'ranger', hatCol: '#a37b4e', top: '#8a7a4c', wear: 'collar', brow: 'up', mouth: 'o' }],
  ranger: ['#b9d0c4', '#3f6f55', { skin: 'brown', hair: '#2b2320', style: 'short', hat: 'ranger', hatCol: '#a37b4e', beard: 'full', top: '#8a7a4c', wear: 'collar', mouth: 'soft' }],
  snowvan: ['#bfd6e2', '#eef4f6', { skin: 'rosy', hair: '#c98444', style: 'long', hat: 'beanie', hatCol: NAVY, top: RED, wear: 'scarf', wear2: PAPER, mouth: 'side' }],
  snowman: ['#bfd6e2', '#eef4f6', { skin: 'rosy', hair: '#e0bd72', style: 'messy', hat: 'beanie', hatCol: MOSS, top: NAVY, wear: 'scarf', wear2: MUSTARD, young: 1, nose: 'button', freckles: 1, brow: 'up', mouth: 'side' }],
  leaves: ['#f1e1bb', '#cc7a35', { skin: 'pale', hair: '#a34a2c', style: 'pigtails', top: MOSS, wear: 'scarf', wear2: RED, young: 1, nose: 'button', freckles: 1, mouth: 'grin' }],
  lemonade: ['#f3dfae', MOSS, { skin: 'brown', hair: '#33211a', style: 'pigtails', top: MUSTARD, wear: 'collar', young: 1, nose: 'button', mouth: 'side' }],
  twins: ['#cfdfc0', MOSS, { skin: 'warm', hair: '#2b2320', style: 'bob', top: TEAL, wear: 'stripes', young: 1, nose: 'button', mouth: 'soft' }],
  stamp: ['#ead7b0', '#c69a63', { skin: 'warm', hair: '#2b2320', style: 'bun', glasses: 1, top: NAVY, wear: 'collar', young: 1, nose: 'button', mouth: 'soft' }],
  apple_note: ['#f1e0b4', '#a9592c', { skin: 'rosy', hair: '#a8a49c', style: 'bob', glasses: 1, top: MOSS, wear: 'collar', age: 1, nose: 'long' }],
  stones: ['#cfe6e6', '#c9cf9a', { skin: 'brown', hair: '#2b2320', style: 'short', beard: 'full', top: MUSTARD, eyes: 'shut', mouth: 'soft' }],
  geologist: ['#f4dcae', '#c0563a', { skin: 'dark', hair: '#1f1a18', style: 'bun', glasses: 1, hat: 'band', hatCol: MUSTARD, top: '#c9b285', wear: 'straps', mouth: 'grin' }],
  water: ['#f4dcae', '#d98a5f', { skin: 'brown', hair: '#241a17', style: 'long', hat: 'straw', hatCol: '#e4c069', top: PAPER, wear: 'scarf', wear2: TEAL, eyes: 'shut' }],
  fogwalker: ['#c3cbca', '#8d9a96', { skin: 'pale', hair: '#e0bd72', style: 'long', hat: 'beanie', hatCol: MUSTARD, top: NAVY, wear: 'straps', brow: 'up', mouth: 'o' }],
  rainhut: ['#8fa5a8', '#58775b', { skin: 'rosy', w: 25, hair: '#5b3c28', style: 'side', beard: 'tache', top: MUSTARD, wear: 'jacket', prop: 'mug' }],
  windhat: ['#f1e1bb', '#cc7a35', { skin: 'dark', hair: '#eceae2', style: 'bald', beard: 'goat', glasses: 1, top: BRICK, wear: 'collar', age: 1, nose: 'big', brow: 'up', mouth: 'side' }],
  dawn: ['#f0c9a8', '#5f8568', { skin: 'warm', hair: '#3a2a22', style: 'messy', top: RED, wear: 'plain', prop: 'mug', eyes: 'shut', mouth: 'soft' }],
  bees: ['#f0dda6', MOSS, { skin: 'pale', hair: '#e4d9b8', style: 'side', hat: 'bucket', hatCol: PAPER, beard: 'full', beardCol: '#c98444', top: PAPER, wear: 'jacket', mouth: 'soft' }],
  stargazer: ['#26404f', '#1c332e', { skin: 'warm', hair: '#a8a49c', style: 'short', glasses: 1, top: NAVY, wear: 'scarf', wear2: MUSTARD, brow: 'up', mouth: 'o' }],
  chess: ['#d9cbb0', '#8a7a5c', { skin: 'warm', hair: '#d8d4c8', style: 'side', beard: 'tache', top: PLUM, wear: 'collar', age: 1, nose: 'long', mouth: 'soft' }],
  paidfor: ['#e4d6b4', TEAL, { skin: 'brown', hair: '#2b2320', style: 'bun', top: GREEN, wear: 'apron' }],
  nextbike: ['#cfdcc6', MOSS, { skin: 'pale', hair: '#a34a2c', style: 'long', hat: 'helmet', hatCol: '#e2a233', top: INK, wear: 'jacket', mouth: 'grin', freckles: 1 }],
  radio: ['#b9c2bd', '#6f7a75', { skin: 'rosy', w: 26, hair: '#b06a35', style: 'bald', beard: 'full', top: NAVY, wear: 'dungarees', eyes: 'shut', mouth: 'soft' }],
  crf_path: ['#b9d0c4', '#3f6f55', { skin: 'rosy', hair: '#c9723c', style: 'pigtails', top: '#4f6f5a', wear: 'straps', prop: 'map', mouth: 'grin', freckles: 1 }],
  crf_school: ['#cfe0d0', MOSS, { skin: 'brown', hair: '#1f1a1a', style: 'bob', hat: 'cap', hatCol: '#33425c', top: '#d9483b', wear: 'collar', mouth: 'smile' }],
  ta_two: ['#ecd9c0', '#c18f64', { skin: 'pale', hair: '#efeae2', style: 'curly', top: '#7f9fae', wear: 'scarf', wear2: '#c9862f', age: 1, nose: 'button', mouth: 'grin' }],
  ta_clock: ['#d8e3c3', TEAL, { skin: 'dark', hair: '#8a8078', style: 'short', top: '#3f6f5f', wear: 'scarf', wear2: '#e2733f', prop: 'mug', mouth: 'side' }],
  seller: ['#c9c2ae', '#7a6a52', { skin: 'pale', hair: '#2b2320', style: 'side', beard: 'tache', top: '#6a5a44', wear: 'jacket', brow: 'up', mouth: 'side' }],
};
const faceOf = id => { if (!id) return null; let f = FACES[id] || FACES[id.split('_')[0]]; if (typeof f === 'string') f = FACES[f]; return f ? back(f[0], f[1]) + person(f[2]) : null; };

const animal = {
  dog: () => back('#c9dbc0', MOSS) + e(60, 116, 34, 26, '#c79661') + p('M46 96H74V120H46Z', CREAM) +
    p('M34 38C20 34 14 48 18 66C20 78 30 80 36 70ZM86 38C100 34 106 48 102 66C100 78 90 80 84 70Z', '#6d4630') +
    p('M34 50C34 28 86 28 86 50V64C86 84 74 94 60 94S34 84 34 64Z', '#c79661') + p('M53 32H67C66 46 70 56 76 66C78 84 70 94 60 94S42 84 44 66C50 56 54 46 53 32Z', CREAM) +
    c(47, 56, 4.200, INK) + c(73, 56, 4.200, INK) + c(48.500, 54.500, 1.300, PAPER) + c(74.500, 54.500, 1.300, PAPER) + p('M52 66H68C68 73 63 76 60 76S52 73 52 66Z', INK) + l('M60 76V81M60 81Q54 86 50 81M60 81Q66 86 70 81') + p('M56 84H64V90C64 96 56 96 56 90Z', '#d9706a') + r(40, 95, 40, 7, 3, RED) + c(60, 104, 5, AMBER),
  sheep: () => back(SKY, MOSS, sun()) + [[34, 60], [30, 76], [38, 92], [86, 60], [90, 76], [82, 92], [60, 100], [48, 104], [72, 104]].map(q => c(q[0], q[1], 17, '#f4ecd9')).join('') +
    e(27, 58, 13, 6, DARK, 'transform="rotate(18 27 58)"') + e(93, 58, 13, 6, DARK, 'transform="rotate(-18 93 58)"') + p('M40 50C40 34 80 34 80 50L75 82C73 94 47 94 45 82Z', DARK) + [[44, 38], [54, 32], [66, 32], [76, 38], [60, 40]].map(q => c(q[0], q[1], 11, '#f4ecd9')).join('') +
    c(49, 58, 4.500, PAPER) + c(71, 58, 4.500, PAPER) + c(50, 58.500, 2.400, INK) + c(70, 58.500, 2.400, INK) + l('M55 78Q60 82 65 78M56 72L60 75L64 72', '#c9b9a0', 2.500),
  goat: () => back('#ead7a6', '#b8874a', sun(24, 26)) + p('M40 40C26 30 24 14 32 4C34 18 42 26 50 34ZM80 40C94 30 96 14 88 4C86 18 78 26 70 34Z', '#9b8468') + p('M24 124C26 100 40 92 60 92S94 100 96 124Z', '#efe6d3') +
    e(28, 54, 14, 6, '#d8c7ab', 'transform="rotate(16 28 54)"') + e(92, 54, 14, 6, '#d8c7ab', 'transform="rotate(-16 92 54)"') + p('M40 46C40 30 80 30 80 46L74 82C72 94 48 94 46 82Z', '#efe6d3') + p('M52 33H68L64 58H56Z', '#8a5a3a') + c(48, 56, 4, AMBER) + c(72, 56, 4, AMBER) + r(45, 55, 6, 2.400, 1, INK) + r(69, 55, 6, 2.400, 1, INK) + p('M53 74H67L60 80Z', '#c98d7e') + l('M60 80V84Q55 88 51 84M60 84Q65 88 69 84') + p('M54 92H66L60 112Z', '#cdbb9e'),
  cat: () => back('#e8cfae', BRICK) + p('M28 124C26 98 40 88 60 88S94 98 92 124Z', '#d98f45') + p('M34 52L30 22L50 34H70L90 22L86 52C90 78 78 92 60 92S30 78 34 52Z', '#d98f45') + p('M36 32L46 37L38 44ZM84 32L74 37L82 44Z', '#f0c3a8') + l('M54 38V46M60 36V47M66 38V46M35 62L42 63M85 62L78 63', '#a9612a', 3.500) + e(60, 77, 15, 11, CREAM) + e(47, 60, 5.500, 6, '#cbd58a') + e(73, 60, 5.500, 6, '#cbd58a') + e(47, 60, 2, 5, INK) + e(73, 60, 2, 5, INK) + p('M56 70H64L60 74.500Z', '#c9685c') + l('M60 74V77Q55 82 51 78M60 77Q65 82 69 78') + l('M40 74L24 71M40 78L25 81M80 74L96 71M80 78L95 81', PAPER, 1.800),
  cow: () => back(SKY, MOSS) + p('M36 34C24 30 24 18 30 14C32 22 38 26 46 28ZM84 34C96 30 96 18 90 14C88 22 82 26 74 28Z', CREAM) + p('M20 124C22 98 40 92 60 92S98 98 100 124Z', PAPER) + e(27, 44, 13, 7, INK) + e(93, 44, 13, 7, INK) + p('M38 38C40 26 80 26 82 38L80 66L74 90H46L40 66Z', PAPER) + p('M38 38C40 28 54 28 58 30C58 44 52 58 40 62Z', INK) + e(60, 82, 22, 13, '#e2a596') + e(52, 80, 3, 4, '#9b5a50') + e(68, 80, 3, 4, '#9b5a50') + c(49, 52, 4, PAPER) + c(50, 52.500, 2.500, INK) + c(71, 52.500, 3.500, INK) + l('M54 89Q60 92 66 89', '#9b5a50'),
};

const PEOPLE = {
  rider: () => back('#cfdcc6', MOSS) + person({ skin: 'warm', hair: '#4a3324', hat: 'helmet', hatCol: '#3f78a0', top: MUSTARD, wear: 'jacket', mouth: 'grin' }),
  farmer: () => back('#f0dda6', MOSS, sun()) + person({ skin: 'rosy', w: 25, hair: '#b06a35', style: 'short', hat: 'straw', hatCol: '#e4c069', beard: 'full', top: BRICK, wear: 'dungarees', nose: 'big' }),
  oldman: () => back('#c6d7da', '#8fa27a') + person({ skin: 'pale', hair: '#eceae2', style: 'bald', beard: 'tache', glasses: 1, top: '#7a6a52', wear: 'collar', age: 1, nose: 'long', mouth: 'soft' }),
  oldwoman: () => back('#ecd9c0', '#c18f64') + person({ skin: 'pale', hair: '#dcdad4', style: 'bun', glasses: 1, top: PLUM, wear: 'scarf', wear2: MUSTARD, age: 1, nose: 'button', eyes: 'shut', prop: 'mug' }),
  girl: () => back('#f3dfae', MOSS, sun(26, 24)) + person({ skin: 'brown', hair: '#33211a', style: 'pigtails', top: MUSTARD, wear: 'stripes', young: 1, nose: 'button', mouth: 'grin', brow: 'up' }),
  boy: () => back(SKY, MOSS) + person({ skin: 'rosy', hair: '#b5602c', style: 'messy', top: TEAL, wear: 'stripes', young: 1, nose: 'button', freckles: 1, brow: 'up', mouth: 'side' }),
  mechanic: () => back('#b9c2bd', '#6f7a75') + person({ skin: 'brown', hair: '#2b2320', style: 'curly', hat: 'band', hatCol: RED, top: NAVY, wear: 'collar', prop: 'spanner', mouth: 'side' }),
  photographer: () => back('#e9cdb0', BRICK, sun(28, 28)) + person({ skin: 'warm', hair: '#2b2624', style: 'bob', glasses: 1, top: INK, prop: 'camera', nose: 'button' }),
  hiker: () => back('#bcd3da', '#5f8568', p('M10 78L34 30L56 74Z', '#dfe9ea')) + person({ skin: 'pale', hair: '#8c5a33', hat: 'beanie', hatCol: RED, beard: 'full', top: MOSS, wear: 'straps', prop: 'map' }),
  cyclist: () => back('#d8e3c3', MOSS) + person({ skin: 'dark', hair: '#1f1a18', hat: 'cycle', hatCol: RED, top: MUSTARD, mouth: 'grin', w: 23 }),
  camper: () => back('#4a6b6d', '#2f4d45', c(94, 24, 10, '#f3dfa6')) + person({ skin: 'pale', hair: '#e0bd72', style: 'long', hat: 'band', hatCol: TEAL, top: BRICK, wear: 'scarf', wear2: SAND, prop: 'mug', mouth: 'smile' }),
  baker: () => back('#eed7b2', '#cf9f66') + person({ skin: 'rosy', w: 26, hair: '#5b3c28', hat: 'toque', hatCol: PAPER, beard: 'tache', top: '#dfe5e0', wear: 'apron', prop: 'bread', nose: 'big' }),
  painter: () => back('#d8d3e0', '#9c86a0') + person({ skin: 'warm', hair: '#a8a49c', style: 'long', hat: 'beret', hatCol: NAVY, top: PAPER, wear: 'scarf', wear2: RED, prop: 'brush', mouth: 'soft' }),
  musician: () => back('#e6b06a', '#a9562f', sun(24, 30, 14, '#f6d590')) + person({ skin: 'dark', hair: '#1f1a18', style: 'curly', top: TEAL, prop: 'guitar', eyes: 'shut', mouth: 'smile', beard: 'goat' }),
  ranger: () => back('#b9d0c4', '#3f6f55') + person({ skin: 'brown', hair: '#2b2320', style: 'bob', hat: 'ranger', hatCol: '#a37b4e', top: '#8a7a4c', wear: 'collar', nose: 'small' }),
  fisherman: () => back('#b7d2d8', '#4f8598') + person({ skin: 'pale', hair: '#8f8f88', hat: 'bucket', hatCol: MOSS, beard: 'full', beardCol: '#b9b6ab', top: MUSTARD, wear: 'jacket', prop: 'rod', age: 1, nose: 'big' }),
  friend: () => back('#d5e0cb', MOSS) + person({ skin: 'warm', hair: '#3a2a22', style: 'side', beard: 'stubble', top: BRICK, wear: 'collar', mouth: 'grin' }),
  shopkeeper: () => back('#e4d6b4', TEAL) + person({ skin: 'pale', hair: '#a34a2c', style: 'bun', top: GREEN, wear: 'apron', mouth: 'smile', nose: 'small' }),
};

const THINGS = {
  letter: () => back('#ead7b0', '#c69a63') + g(r(20, 34, 80, 54, 3, PAPER) + l('M22 38L60 66L98 38M22 86L48 62M98 86L72 62', '#cdbf9f', 3) + c(60, 65, 9, RED) + p('M60 70L55 65C52 61 58 59 60 63C62 59 68 61 65 65Z', PAPER), 'rotate(-5 60 60)'),
  van: () => back(SKY, MOSS, sun(100, 24)) + p('M12 44C12 38 16 36 20 36H74V92H12ZM74 48H92C98 50 106 64 108 70V92H74Z', TEAL) + p('M12 64H108V72H12Z', PAPER) + p('M80 54H91L99 68H80Z', '#dbe9e6') + r(20, 44, 18, 14, 2, '#dbe9e6') + r(44, 44, 22, 14, 2, '#dbe9e6') + r(8, 88, 102, 6, 3, INK) + [32, 88].map(x => c(x, 93, 12, INK) + c(x, 93, 5, '#c9ccc6')).join('') + c(105, 78, 3, '#f6e3b0'),
  parcel: () => back('#d3dcc4', '#8ba36a') + p('M24 50L60 62V106L24 92Z', '#b98a55') + p('M96 50L60 62V106L96 92Z', '#cfa26a') + p('M24 50L60 38L96 50L60 62Z', '#e0bb84') + p('M42 44L78 56V72L70 75V58.500L34 46.700Z', RED) + r(78, 74, 12, 9, 1, PAPER, 'transform="skewY(-18) translate(0 26)"') + l('M60 38C50 24 38 28 44 36C50 40 58 38 60 38C62 38 70 40 76 36C82 28 70 24 60 38', GREEN, 3.500),
  bike: () => back('#c3d6d4', MOSS, sun(98, 22)) + e(60, 104, 52, 5, INK, 'opacity=".25"') + g(BIKE_ART[mine], 'translate(1 34) scale(.655)'),
  campfire: () => back('#2f4a55', '#233a35', [[18, 20], [40, 12], [66, 22], [98, 14], [104, 40], [22, 46]].map(q => c(q[0], q[1], 1.700, PAPER)).join('')) + c(60, 74, 36, '#e2762f', 'opacity=".25"') + p('M60 24C64 46 86 52 86 76C86 92 74 100 60 100S34 92 34 76C34 62 44 58 46 44C54 50 60 40 60 24Z', '#e2762f') + p('M60 58C62 70 74 74 74 86C74 94 68 99 60 99S46 94 46 86C46 76 58 72 60 58Z', '#f3c04f') + l('M34 104L86 92M34 92L86 104', '#6b452c', 9),
  cup: () => back('#ecd9c0', '#c18f64') + e(58, 99, 40, 7, PAPER) + p('M32 54H82V78C82 102 32 102 32 78Z', RED) + e(57, 54, 25, 6, '#6b452c') + l('M82 62C100 58 100 86 80 84', RED, 7) + l('M48 40C42 32 54 28 48 18M64 40C58 32 70 28 64 18', PAPER, 4),
  rain: () => back('#8fa5a8', '#58775b') + g(p('M18 58A16 16 0 0 1 24 28A23 23 0 0 1 68 24A19 19 0 0 1 78 60Z', '#e6ebe6'), 'translate(14 -4)') + l('M36 66L30 82M54 66L48 82M72 66L66 82M90 64L84 80M44 88L39 101M62 88L57 101M80 86L75 99', '#d2e6ee', 4),
  transalps: () => back('#c3d6d4', MOSS, sun(98, 22)) + e(60, 100, 56, 5, INK, 'opacity=".25"') + g(BIKE, 'translate(24 33) scale(.480)') + g(BIKE, 'translate(-4 42) scale(.560)'),
  bigsmall: () => back('#c3d6d4', MOSS, sun(98, 22)) + e(60, 100, 56, 5, INK, 'opacity=".25"') + g(BIKE, 'translate(24 30) scale(.520)') + g(CRF, 'translate(-4 44) scale(.500)'),
  bothbikes: () => back('#f1dcae', '#a9925a', sun(60, 30, 14, '#f8ecc4')) + e(60, 100, 56, 5, INK, 'opacity=".25"') + g(CRF, 'translate(28 31) scale(.480)') + g(BIKE, 'translate(-4 42) scale(.560)'),
  hatcow: () => animal.cow() + g(HATS.straw('#e4c069'), 'translate(0 -4)'),
  sign: () => back(SKY, MOSS) + r(56, 18, 8, 104, 2, '#7a573a') + p('M22 28H86L98 39L86 50H22Z', GREEN) + p('M98 58H36L24 69L36 80H98Z', PAPER) + l('M32 39H74', PAPER, 4) + l('M46 69H88', INK, 4),
  stars: () => back('#26404f', '#1c332e') + c(90, 28, 12, '#f3dfa6') + c(85, 24, 11, '#26404f') + [[16, 18, 2.500], [34, 40, 1.800], [48, 14, 2], [62, 34, 3], [26, 62, 2], [74, 56, 1.800], [104, 58, 2.500], [54, 60, 1.600], [12, 44, 1.500]].map(q => c(q[0], q[1], q[2], PAPER)).join('') + l('M16 18L48 14L62 34L34 40Z', PAPER, 1),
  photo: () => back('#e6d7b6', '#b98f60') + g(r(26, 26, 68, 72, 2, PAPER) + g(back(SKY, MOSS, sun()), 'translate(32 32) scale(.467)') + '', 'rotate(6 60 60)'),
};
const ART_ALIAS = { hand: 'friend', woman: 'shopkeeper', man: 'friend', mate: 'friend', kid: 'boy', child: 'girl', puppy: 'dog', cows: 'cow', van_friend: 'van', box: 'parcel', gift: 'parcel', fire: 'campfire', camp: 'campfire', night: 'stars', star: 'stars', mail: 'letter', postcard: 'letter', signpost: 'sign', polaroid: 'photo', camera: 'photo', transalp: 'bike', motorbike: 'bike' };

// stop kinds and regions also work as portraits: a small view of the place
const STOPS = ['fuel', 'garage', 'cafe', 'market', 'camp', 'view'], REGIONS = ['meadow', 'pines', 'coast', 'autumn', 'canyon', 'snow'];

const wrap = (body, w, h, cls) => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

export const hasArt = id => !!(PEOPLE[id] || animal[id] || THINGS[id] || PEOPLE[ART_ALIAS[id]] || animal[ART_ALIAS[id]] || THINGS[ART_ALIAS[id]] || STOPS.includes(id) || REGIONS.includes(id));

export function portrait(id, region, who) {
  const f = faceOf(who); if (f) return wrap(f, 120, 120, 'art');
  const k = PEOPLE[id] || animal[id] || THINGS[id];
  if (k) return wrap(k(), 120, 120, 'art');
  if (STOPS.includes(id)) return wrap(g(landscape(region || 'meadow') + building(id), 'translate(-30 0)'), 120, 120, 'art');
  if (REGIONS.includes(id)) return wrap(g(landscape(id), 'translate(-20 0)'), 120, 120, 'art');
  if (ART_ALIAS[id]) return portrait(ART_ALIAS[id]);
  return wrap(THINGS.sign(), 120, 120, 'art');
}

// ---------- postcards ----------
const LAND = {
  meadow: { sky: '#bfdde0', far: '#9dbf86', mid: '#7ba05b', near: '#5f8a49', road: '#e7dcbd' },
  pines: { sky: '#cfdfdc', far: '#86a7a5', mid: '#3f7358', near: '#2b5a43', road: '#cbb48c' },
  coast: { sky: '#d6e8e6', far: '#6fa9b8', mid: '#5796a8', near: '#c9cf9a', road: '#efe3c0' },
  autumn: { sky: '#f1e1bb', far: '#e0a95a', mid: '#cc7a35', near: '#a9592c', road: '#ecd6a8' },
  canyon: { sky: '#f4dcae', far: '#d98a5f', mid: '#c0563a', near: '#d9a066', road: '#f0d3a0' },
  snow: { sky: '#bfd6e2', far: '#e6eff2', mid: '#d3e1e8', near: '#f6f9f9', road: '#b8c6cc' },
};
const tree = (x, y, k, f) => g(r(-1.500, -4, 3, 8, 0, '#6b452c') + e(0, -13, 9, 11, f), `translate(${x} ${y}) scale(${k})`);
const fir = (x, y, k, f) => g(p('M0 -30L7 -16H4L10 -5H-10L-4 -16H-7Z', f) + r(-1.500, -5, 3, 6, 0, '#5b3c28'), `translate(${x} ${y}) scale(${k})`);
function landscape(id) {
  const L = LAND[id] || LAND.meadow;
  let s = r(0, 0, 180, 120, 0, L.sky) + c(138, 26, 12, id === 'snow' ? PAPER : '#f8e6b4');
  if (id === 'coast') s += r(0, 52, 180, 68, 0, L.mid) + l('M14 64H34M60 60H76M110 68H132M30 76H44M148 60H164', L.sky, 2) + p('M150 52L162 34H168L180 52Z', '#8fae8a') + p('M52 58L60 40V58ZM62 58V44L69 58Z', PAPER) + l('M50 60H71', INK, 2.500) + p('M0 84C40 70 80 82 110 88S160 82 180 76V120H0Z', L.near);
  else if (id === 'canyon') s += p('M0 60V36H26V28H52V42H66V60H92V46H116V38H146V50H164V60H180V90H0Z', L.far) + p('M0 78V60H20V54H44V70H120V58H150V52H172V66H180V100H0Z', L.mid) + p('M0 86C40 76 90 88 180 78V120H0Z', L.near) + l('M28 104V88M28 97H22V91M28 95H34V89', '#5d7a4a', 4);
  else {
    s += id === 'snow' || id === 'pines' ? p('M0 70L30 30L48 52L76 20L108 60L132 38L180 72V90H0Z', L.far) + (id === 'pines' ? p('M76 20L88 35L80 38L74 33L67 37L65 32ZM30 30L38 40L32 43L24 38Z', PAPER) : p('M76 20L94 42L84 48L78 40L108 60L70 70L48 52Z', '#bcd0da')) : p('M0 62C30 44 60 50 90 58S150 44 180 54V90H0Z', L.far);
    s += p('M0 78C30 62 70 66 100 76S160 70 180 66V120H0Z', L.mid) + p('M0 96C40 84 90 88 120 94S170 90 180 86V120H0Z', L.near);
  }
  s += p('M96 120C92 106 70 102 78 92C84 85 104 86 100 79L103 79C110 87 92 88 90 94C88 101 118 104 126 120Z', L.road);
  if (id === 'meadow') s += tree(26, 84, 1.200, '#4f7c41') + tree(44, 80, .8, '#5f8a49') + tree(160, 84, 1, '#4f7c41') + [[16, 108], [36, 112], [60, 110], [150, 108], [166, 114]].map((q, i) => c(q[0], q[1], 2, i % 2 ? PAPER : '#e58b7f')).join('');
  if (id === 'pines') s += [[12, 94, 1.300], [30, 88, 1], [48, 92, 1.100], [142, 90, 1.100], [160, 96, 1.400], [174, 88, 1]].map((q, i) => fir(q[0], q[1], q[2], i % 2 ? '#2b5a43' : '#1f4a37')).join('');
  if (id === 'autumn') s += [[14, 90, 1.300, '#d2712c'], [34, 86, 1, '#e3a03a'], [52, 90, .9, '#b5472c'], [146, 88, 1, '#e3a03a'], [166, 92, 1.300, '#c65a2a']].map(q => tree(...q)).join('');
  if (id === 'snow') s += [[14, 96, 1.200], [32, 90, .9], [150, 92, 1], [168, 98, 1.300]].map(q => fir(q[0], q[1], q[2], '#4d6f76')).join('') + l('M62 104V90M136 108V94', RED, 2.500);
  if (id === 'coast') s += g(p('M-6 0L-4 -30H4L6 0Z', PAPER) + p('M-5.300 -10L-4.700 -20H4.700L5.300 -10Z', RED) + r(-4, -37, 8, 7, 1, '#f3dfa6') + p('M-6 -37H6L0 -43Z', RED), 'translate(158 82)');
  return s;
}
function building(kind) {
  const b = {
    fuel: r(48, 42, 84, 9, 2, RED) + r(48, 48, 84, 3, 0, PAPER) + r(56, 51, 5, 46, 0, '#c9ccc6') + r(119, 51, 5, 46, 0, '#c9ccc6') + r(80, 66, 20, 31, 3, RED) + r(84, 71, 12, 9, 1, PAPER) + l('M100 78C108 78 104 92 110 90', INK, 2.500),
    garage: p('M50 60L90 40L130 60V98H50Z', SAND) + p('M46 60L90 37L134 60L131 65L90 44L49 65Z', GREEN) + r(66, 68, 48, 30, 1, '#6f7a75') + l('M66 76H114M66 84H114M66 91H114', '#8d958f', 2) + r(80, 50, 20, 9, 2, PAPER),
    cafe: r(52, 52, 76, 46, 1, CREAM) + p('M46 54L56 38H124L134 54Z', BRICK) + r(60, 66, 22, 18, 1, '#8fb9c0') + r(104, 64, 15, 34, 1, GREEN) + p('M56 60H86V66C82 71 78 71 76 66C74 71 68 71 66 66C64 71 58 71 56 66Z', RED) + r(112, 28, 7, 14, 0, '#8a5a3a'),
    market: [0, 1, 2].map(i => g(r(0, 14, 34, 28, 0, CREAM) + p('M-3 14L3 0H31L37 14Z', [RED, GREEN, MUSTARD][i]) + p('M8 0H14L13 14H5ZM20 0H26L29 14H21Z', PAPER) + r(2, 28, 30, 14, 1, '#b98a55') + [6, 13, 20, 27].map(x => c(x, 27, 3.500, [RED, AMBER, MOSS][(i + x) % 3])).join(''), `translate(${34 + i * 39} ${54 + (i % 2) * 3})`)).join(''),
    camp: p('M88 48L124 98H52Z', MUSTARD) + p('M88 48L104 98H72Z', INK) + p('M88 48L80 98H72Z', '#f0c26a') + g(p('M0 -14C2 -7 8 -5 8 2A8 8 0 0 1 -8 2C-8 -3 -3 -5 0 -14Z', '#e2762f') + l('M-9 11L9 7M-9 7L9 11', '#6b452c', 3.500), 'translate(136 92)'),
    view: r(62, 84, 56, 5, 1, '#8a5a3a') + r(66, 88, 4, 11, 0, '#6b452c') + r(110, 88, 4, 11, 0, '#6b452c') + r(62, 74, 56, 5, 1, '#8a5a3a') + l('M132 100V80', INK, 4) + g(r(-13, -5, 24, 10, 4, '#59635e') + r(9, -6, 5, 12, 1, INK), 'translate(133 76) rotate(-12)'),
  }[kind];
  return b || '';
}
// light: day | golden | night. post: a number on a milestone.
export function scene({ region = 'meadow', stop = null, art = null, face = '', light = 'day', post = '', extra = '' } = {}) {
  const who = art && (PEOPLE[art] || animal[art] || THINGS[art]);
  if (who || faceOf(face)) return wrap(g(faceOf(face) || who(), 'translate(0 -34) scale(1.500)'), 180, 120, 'scene');
  let s = landscape(region) + (stop ? building(stop) : '');
  if (extra === 'snowman') s += c(92, 88, 15, '#fff') + c(92, 66, 10.500, '#fff') + c(89, 64, 1.600, INK) + c(95, 64, 1.600, INK) + p('M92 67L102 69L92 70Z', AMBER) + r(84, 50, 16, 8, 1, INK) + r(80, 56, 24, 3, 1, INK) + p('M82 74C88 78 96 78 102 74L103 79C96 83 88 83 81 79Z', RED);
  if (extra === 'stones') s += [[92, 100, 20, 7], [90, 89, 15, 6], [93, 79, 12, 5], [91, 70, 9, 4.500], [92, 62, 6, 3.500], [91, 56, 4, 2.500]].map((q, i) => e(...q, i % 2 ? '#8d958f' : '#6d7772')).join('');
  if (extra === 'leaves') s += p('M52 104C62 72 118 70 130 104Z', '#d2712c') + [[70, 92], [84, 82], [98, 90], [110, 96], [92, 100], [62, 100], [118, 102], [90, 72]].map((q, i) => e(q[0], q[1], 6, 3.500, [AMBER, '#b5472c', '#e8b44f'][i % 3], `transform="rotate(${i * 47} ${q[0]} ${q[1]})"`)).join('');
  if (light === 'golden') s += r(0, 0, 180, 120, 0, '#ef8f3a', 'opacity=".26"') + c(138, 38, 19, '#ffe2a0');
  if (light === 'night') s += r(0, 0, 180, 120, 0, '#122536', 'opacity=".68"') + c(138, 26, 11, '#f3dfa6') + [[20, 16], [44, 28], [70, 10], [96, 24], [116, 9], [160, 14], [166, 36], [30, 40]].map((q, i) => c(q[0], q[1], i % 3 ? 1.200 : 1.900, PAPER)).join('') + (stop ? r(82, 70, 16, 12, 1, '#f6dc8c', 'opacity=".9"') : '');
  if (light === 'night' && stop === 'camp') s = s.replace(/<rect x="82"[^>]*>/, '') + c(136, 90, 26, '#f0a050', 'opacity=".28"') + g(p('M0 -14C2 -7 8 -5 8 2A8 8 0 0 1 -8 2C-8 -3 -3 -5 0 -14Z', '#f3a03f'), 'translate(136 92)');
  if (post) s += p('M66 108V72C66 56 114 56 114 72V108Z', PAPER) + p('M66 74C66 56 114 56 114 74Z', RED) + `<text x="90" y="97" text-anchor="middle" font-family="'Hepta Slab',Rockwell,Georgia,serif" font-weight="800" font-size="${post.length > 2 ? 19 : 23}" fill="${INK}">${post}</text>`;
  return wrap(s, 180, 120, 'scene');
}
export const REGION_COLOUR = { meadow: '#5f8a49', pines: '#1f5a40', coast: '#3f86a0', autumn: '#d2712c', canyon: '#b8452f', snow: '#86aec4' };
export const bikeArt = (id = mine) => `<svg class="bikeart" viewBox="${id === 'crf' ? '14 0 156 112' : '8 0 158 112'}" aria-hidden="true">${BIKE_ART[id] || BIKE}</svg>`;

// ---------- the route, drawn by hand ----------
// legs: [{ region, km, stop, name, visited }], oldest first. The line wanders like a real road; its length per leg follows the distance.
export function routeMap(legs, { w = 560, h = 300, seed = 1, max = 7, foot = 26, fs = 14.5 } = {}) {
  const total = legs.reduce((a, q) => a + Math.max(0.05, q.km || 0), 0) || 1;
  let sd = (seed >>> 0) || 1; const rnd = () => ((sd = Math.imul(sd ^ (sd >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  // rows of a loose zigzag from bottom left to top right
  const rows = Math.max(1, Math.min(h > w * 0.8 ? 5 : 4, Math.round(Math.sqrt(legs.length * h / w * 1.1)))), padX = 46, top = Math.min(74, h * 0.2), bot = h - 32 - foot;
  const N = 260; let pts = [], a1 = rnd() * 6.283, a2 = rnd() * 6.283;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = t * rows, row = Math.min(rows - 1, Math.floor(u)), f = u - row, s = f * f * (3 - 2 * f) * 0.35 + f * 0.65;
    const x = padX + (w - padX * 2) * (row % 2 ? 1 - s : s);
    const gap = rows > 1 ? (bot - top) / (rows - 0.15) : 0, base = rows > 1 ? bot - gap * row : h / 2 + 20 - 50 * (t - .5);
    const turn = f > 0.86 && row < rows - 1 ? (f - 0.86) / 0.14 : 0, back = f < 0.14 && row > 0 ? 1 - f / 0.14 : 0;
    const wob = (Math.sin(t * rows * 7.5 + a1) * 0.6 + Math.sin(t * rows * 15 + a2) * 0.3) * Math.min(24, rows > 1 ? gap * 0.3 : 30);
    const sm = q => q * q * (3 - 2 * q);
    pts.push([x, base - sm(turn) * gap * 0.5 + sm(back) * gap * 0.5 + wob * (1 - Math.max(turn, back))]);
  }
  for (let k = 0; k < 5; k++) pts = pts.map((q, i) => i && i < N ? [(pts[i - 1][0] + q[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + q[1] * 2 + pts[i + 1][1]) / 4] : q);
  const path = (i0, i1) => pts.slice(i0, i1 + 1).map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');
  let s = '', dots = '', at = 0, i0 = 0;
  const marks = [];
  s += `<path d="${path(0, N)}" fill="none" stroke="${INK}" stroke-width="10.500" stroke-linejoin="round" stroke-linecap="round"/>`;
  legs.forEach((q, n) => {
    at += Math.max(0.05, q.km || 0);
    const i1 = n === legs.length - 1 ? N : Math.max(i0 + 1, Math.min(N, Math.round(at / total * N)));
    s += `<path d="${path(i0, i1)}" fill="none" stroke="${REGION_COLOUR[q.region] || MOSS}" stroke-width="6" stroke-linejoin="round" stroke-linecap="${n && n < legs.length - 1 ? 'butt' : 'round'}"/>`;
    marks.push({ i: i1, q, last: n === legs.length - 1 }); i0 = i1;
  });
  // label as many stops as fit, never two on top of each other
  const placed = []; const hits = b => placed.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const start = pts[0], end = pts[N];
  placed.push([end[0] - 6, end[1] - 26, end[0] + 20, end[1] + 6]);
  const label = (x, y, text, bold) => {
    const size = bold ? fs * 1.15 : fs, wd = text.length * size * 0.5 + 6;
    for (const [ax, ay] of [[0, -13], [0, 10 + size], [0, -24], [0, 21 + size], [wd / 2 + 8, 22], [-wd / 2 - 8, 22]]) {
      const cx = Math.max(wd / 2 + 6, Math.min(w - wd / 2 - 6, x + ax)), cy = y + ay, b = [cx - wd / 2, cy - size * 0.85, cx + wd / 2, cy + size * 0.3];
      if (cy < 16 || cy > h - Math.max(8, foot) || hits(b)) continue;
      const over = pts.some(t => t[0] > b[0] && t[0] < b[2] && t[1] > b[1] - 5 && t[1] < b[3] + 5);
      if (over && !bold) continue;
      placed.push(b);
      return `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" class="maptext" font-size="${size.toFixed(1)}">${esc(text)}</text>`;
    }
    return '';
  };
  let txt = label(start[0], start[1], 'Home', true);
  const lastName = legs.length ? legs[legs.length - 1] : null;
  txt += label(end[0], end[1], lastName && lastName.end || 'Here', true);
  const named = marks.filter(m => m.q.name && !m.last), step = Math.max(1, Math.ceil(named.length / max));
  named.forEach((m, n) => { const [x, y] = pts[m.i]; dots += c(x.toFixed(1), y.toFixed(1), 5, PAPER, `stroke="${INK}" stroke-width="2.500"`); if (n % step === 0) txt += label(x, y, m.q.name, false); });
  // little drawings beside the road
  const DOODLE = { meadow: q => p('M0 0V-5', 'none', `stroke="${q}" stroke-width="2.500"`) + c(0, -10, 6, q), pines: q => p('M0-18L6-7H3L8 0H-8L-3-7H-6Z', q), coast: q => l('M-10-6q3.300-4 6.700 0t6.700 0 6.600 0M-7 0q3.300-4 6.700 0t6.700 0', q, 2.500),
    autumn: q => p('M0 0V-5', 'none', `stroke="${q}" stroke-width="2.500"`) + p('M0-19C7-13 7-5 0-5S-7-13 0-19Z', q), canyon: q => p('M-10 0V-9H-6V-14H4V-9H10V0Z', q), snow: q => p('M-12 0L-3-15L2-8L5-12L12 0Z', q) };
  let doodles = ''; const near2 = (x, y, d) => pts.some(t => Math.hypot(t[0] - x, t[1] - y) < d);
  marks.forEach((m, n) => { const a = n ? marks[n - 1].i : 0, col = REGION_COLOUR[m.q.region] || MOSS;
    for (let k = 0; k < 9; k++) { const t = pts[Math.round(a + (m.i - a) * rnd())], x = t[0] + (rnd() - 0.5) * 60, y = t[1] + (rnd() < 0.5 ? -1 : 1) * (22 + rnd() * 34), b = [x - 13, y - 21, x + 13, y + 5];
      if (x < 18 || x > w - 18 || y < top + 6 || y > h - foot - 8 || near2(x, y - 8, 19) || hits(b)) continue; placed.push(b); doodles += g(DOODLE[m.q.region] ? DOODLE[m.q.region](col) : '', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.8 + rnd() * 0.35).toFixed(2)})`); } });
  const flag = g(l('M0 0V-22', INK, 3) + p('M0 -22L17 -17L0 -11Z', RED, `stroke="${INK}" stroke-width="2" stroke-linejoin="round"`), `translate(${end[0].toFixed(1)} ${end[1].toFixed(1)})`);
  return `<svg class="route" viewBox="0 0 ${w} ${h}" aria-hidden="true"><g opacity=".8">${doodles}</g>${s}${dots}${c(start[0].toFixed(1), start[1].toFixed(1), 6.500, AMBER, `stroke="${INK}" stroke-width="2.500"`)}${flag}${txt}</svg>`;
}
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, q => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[q]));
export { icon };
