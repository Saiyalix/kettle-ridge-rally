// Icons: small hand-made drawings, all in one style. Flat colours, a thick ink line, round corners, 32 x 32.
// Owner: ui.
//   icon(id)            -> svg string. Unknown ids get a plain question mark, never nothing.
//   icon('region:snow'), icon('surface:snow') when an id means two things; plain 'snow' is the weather.
//   hasIcon(id)         -> is there a real drawing for it?

const INK = '#24302a', PAPER = '#fbf5e6', SAND = '#d9c39c', GREEN = '#1f5a40', LEAF = '#7ba05b', RED = '#c8402f',
  AMBER = '#e3a03a', BLUE = '#7fb0c4', DEEP = '#4a7f97', GREY = '#9aa09a', DARK = '#59605c', BROWN = '#94633f', PINK = '#d98a86';

const p = (d, f = 'none', extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
const c = (x, y, r, f = 'none', extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
const r = (x, y, w, h, q, f = 'none', extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}" ${extra}/>`;
const e = (x, y, a, b, f = 'none', extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${extra}/>`;
const NO = 'stroke="none"';
const thin = 'stroke-width="1.8"';
const line = (col, w = 2.4) => `stroke="${col}" stroke-width="${w}"`;
const at = (s, x, y, k = 1, rot = 0) => `<g transform="translate(${x} ${y}) scale(${k}) rotate(${rot})">${s}</g>`;

const cloud = (f = PAPER, dy = 0) => p(`M9 ${23 + dy}a5.5 5.5 0 0 1 .6-11 7.5 7.5 0 0 1 14-.6A5.8 5.8 0 0 1 23.500 ${23 + dy}Z`, f);
const drop = (x, y, f = BLUE) => p(`M${x} ${y}c2.600 3.400 3.600 4.800 3.600 6.600a3.600 3.600 0 0 1-7.200 0c0-1.800 1-3.200 3.600-6.600Z`, f, thin);
const flake = (x, y, s, col = INK, w = 2.4) => p([0, 60, 120].map(a => { const t = a * Math.PI / 180, u = Math.cos(t) * s, v = Math.sin(t) * s;
  return `M${(x - u).toFixed(1)} ${(y - v).toFixed(1)}L${(x + u).toFixed(1)} ${(y + v).toFixed(1)}`; }).join(''), 'none', line(col, w));
const road = (f, inner = '') => p('M11.500 4h9L29 28H3Z', f) + inner;
const wrenchShape = f => p('M20.500 3.800a7 7 0 0 0-7 9.200L4 22.500a3.700 3.700 0 0 0 5.300 5.300l9.500-9.500a7 7 0 0 0 9-8.500l-4 4-4.300-1.200-1.200-4.300 4-4a7 7 0 0 0-1.800-.5Z', f);
const pawn = (hx, f, g) => c(hx, 10.500, 5, f) + p(`M${hx - 9} 27.500c0-6.500 3.500-10 9-10s9 3.500 9 10Z`, g);
const spruce = (x, y, s, f = GREEN) => at(p('M0 0 6 8H3.500L8 15.500H-8L-3.500 8H-6Z', f), x, y, s);
const box = (f = SAND) => p('M5 11h22v16H5Z', f) + p('M5 11l3-6h16l3 6', f) + p('M13.500 5.500v9h5v-9', RED, thin);
const tyre = extra => c(16, 16, 12, DARK) + c(16, 16, 6, SAND) + extra;
const bikeSide = () => c(7.500, 22, 5, DARK) + c(24.500, 22, 5, DARK) + p('M7.500 22l6-6h7l4 6M20 9.500l4.500 12.500', 'none') +
  p('M4 12.500 12.500 13l4-3h6.500l2.500 4-6 5.500h-7L9.500 16Z', SAND) + p('M15.500 11l2 8h2.400l-2-8Z', GREEN, NO) + p('M19.500 10l1.500-4.500h3', 'none');

const I = {
  // ---------- what you look after ----------
  fuel: r(5, 4, 14, 24, 2.5, RED) + r(8.5, 7.5, 7, 6, 1, PAPER, thin) + p('M3.500 28h17M19 12h2.500a2 2 0 0 1 2 2v7.500a2.200 2.200 0 0 0 4.400 0V11.500L23.500 7'),
  can: p('M8 9h10l7 6v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2Z', RED) + p('M9 9V5h7v4M20 10.500l3.500-3.500 3 3-2.500 4') + p('M11 15l8 8M19 15l-8 8', 'none', line(PAPER, 2.4)),
  wrench: wrenchShape(GREY),
  tools: r(3.5, 13, 25, 14, 2, RED) + p('M11 13V9a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4M3.500 19h25') + r(13, 16.500, 6, 5, 1, SAND, thin),
  coin: c(16, 16, 11.500, AMBER) + c(16, 16, 7, '#f0bd5e', thin) + p('M16 12.500v7', 'none'),
  coins: e(20, 24, 8, 4, AMBER) + e(20, 19.500, 8, 4, AMBER) + e(11, 14, 8, 4, AMBER) + e(11, 9.500, 8, 4, '#f0bd5e'),
  friend: pawn(16, SAND, GREEN) + p('M11 10.500a5 5 0 0 1 10 0Z', BROWN, thin),
  phone: r(8.500, 3.500, 15, 25, 3, DARK) + r(11, 7.500, 10, 14, 1, PAPER, thin) + p('M14.500 25h3', 'none', line(PAPER, 2)),
  van: p('M2.500 9a2 2 0 0 1 2-2H18v17H2.500ZM18 11h5.500l6 6.500V24H18Z', LEAF) + p('M21 13.500h2.300l3 4H21Z', PAPER, thin) + c(9, 24.500, 3.200, DARK) + c(23.500, 24.500, 3.200, DARK),
  bike: bikeSide(),
  // ---------- on the road ----------
  parcel: box(),
  gift: p('M5 13h22v14H5ZM3.500 8.500h25V13h-25Z', LEAF) + p('M13.500 8.500h5V27h-5Z', RED, thin) + p('M16 8.500C10 8 9 3.500 12 3.500s4 5 4 5 1-5 4-5 2 4.500-4 5Z', RED, thin),
  photo: p('M3.500 10h6l2.500-4h8l2.500 4h6v17h-25Z', DARK) + c(16, 18, 5.800, BLUE) + c(14.500, 16.500, 1.500, PAPER, NO) + p('M6.500 13.500h2', 'none', line(PAPER, 2)),
  ramp: p('M3.500 26.500h25V11C20 12.500 13 22 3.500 26.500Z', SAND) + p('M20 26.500V16M26 26v-10', 'none', thin) + p('M7 13c2.500-1.500 5-4 6.500-7M13.500 6l-4 .5M13.500 6l.8 4', 'none'),
  mail: r(3.500, 7, 25, 18, 2, PAPER) + p('M4.500 8.500 16 17.500 27.500 8.500'),
  // ---------- stops ----------
  garage: p('M3.500 13.500 16 4.500l12.500 9V28h-25Z', SAND) + r(8.500, 16, 15, 12, 0.5, GREY) + p('M8.500 20h15M8.500 24h15', 'none', thin),
  cup: p('M5 12h18v8a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7Z', PAPER) + p('M23 14h2a3.500 3.500 0 0 1 0 7h-2M10.500 8.500c-1.500-2 1.500-3 0-5M17 8.500c-1.500-2 1.500-3 0-5') + p('M8 15.500h12', 'none', line(BROWN, 3)),
  market: p('M6 14h20v13.500H6Z', PAPER) + p('M4.500 5h23l2 8a3.700 3.700 0 0 1-6.700 1.500 4.500 4.500 0 0 1-6.800 0 4.500 4.500 0 0 1-6.800 0A3.700 3.700 0 0 1 2.500 13Z', PAPER) +
    p('M4.500 5h4.600L9 14.500A3.700 3.700 0 0 1 2.500 13ZM13.700 5h4.600l1 9.500c-2 2-4.600 2-6.600 0Z', RED, thin) + p('M10 21h12v6.500H10Z', SAND, thin),
  tent: p('M16 5.500 29 27H3Z', LEAF) + p('M16 12l6.500 15h-13Z', DARK) + p('M16 5.500l1.500-2.500', 'none'),
  view: p('M2.500 27 12 9l5.500 9.500L21 13l8.500 14Z', LEAF) + p('M12 9l3.500 6-2.500 2-2-1.500-2.300 1Z', PAPER, thin) + c(25, 7, 3, AMBER, thin),
  // ---------- weather ----------
  clear: c(16, 16, 6.500, AMBER) + p('M16 3v3M16 26v3M3 16h3M26 16h3M6.800 6.800l2.100 2.100M23.100 23.100l2.100 2.100M25.200 6.800l-2.100 2.100M8.900 23.100l-2.100 2.100'),
  cloudy: c(20.500, 10.500, 5.500, AMBER) + cloud(PAPER, 3),
  rain: cloud(GREY, -3.500) + p('M10 24.500l-1.500 4M16 24.500l-1.500 4M22 24.500l-1.500 4', 'none', line(DEEP, 2.800)),
  fog: cloud(PAPER, -5) + p('M5 22.500h17M10 27.500h17M26 22.500h1M5 27.500h.5', 'none', line(DARK)),
  snow: cloud(PAPER, -4) + [[9, 25], [16, 27.500], [23, 25]].map(q => c(q[0], q[1], 1.900, PAPER, thin)).join(''),
  wind: p('M3.500 12h14.500a4 4 0 1 0-3.600-5.700M3.500 17.500h21a3.700 3.700 0 1 1-3.400 5.200M3.500 23h9.500a3 3 0 1 1-2.600 4.300'),
  moon: p('M20.500 4.500A12 12 0 1 0 28 20 10 10 0 0 1 20.500 4.500Z', '#f3dfa6'),
  bulb: p('M11.500 21.500c0-3-3.500-5-3.500-9.500a8 8 0 0 1 16 0c0 4.500-3.500 6.500-3.500 9.500Z', AMBER) + p('M12.500 25.500h7M14 29h4', 'none') + p('M13 13l3 2.500 3-2.500', 'none', thin),
  star: p('M16 3.500l3.800 8 8.700 1.100-6.400 6 1.700 8.700L16 23l-7.800 4.300 1.700-8.700-6.400-6 8.700-1.100Z', AMBER),
  // ---------- road surfaces ----------
  'surface:tarmac': road(DARK, p('M16 7v3.500M16 14.500v4.500M16 23.500V28', 'none', line(PAPER, 2.400))),
  'surface:gravel': road(SAND, [[14, 9], [19, 12.500], [12, 15], [17.500, 18.500], [9.500, 22], [23, 22.500], [15, 24.500]].map((q, i) => c(q[0], q[1], 1.700, i % 2 ? GREY : DARK, NO)).join('')),
  'surface:dirt': road(BROWN, p('M13 5c-1 8-4 15-6 23M19 5c1 8 4 15 6 23', 'none', line('#6d4529', 2.800))),
  'surface:sand': road('#edd193', p('M10.500 11q2.700-2 5.500 0t5.500 0M7.500 18q4-2.500 8.500 0t8.500 0M6 24.500q5-2.500 10 0t10 0', 'none', line('#b98d45', 2))),
  'surface:snow': road(PAPER, flake(16, 17.500, 5, DEEP, 2.200)),
  // ---------- regions ----------
  'region:meadow': c(16, 16, 13, '#cfe3e6') + p('M3 17.500C8 12 13 13 17 16.500S26 15 29 16.500A13 13 0 0 1 3 17.500Z', LEAF) + p('M12 29C13 24 17 21 27.500 21.500 25 27 19 30 12 29Z', GREEN, thin) + c(21, 9, 2.600, AMBER, thin),
  'region:pines': c(16, 16, 13, '#bcd2cf') + spruce(11, 7, 1.150, GREEN) + spruce(21, 10.500, 0.950, '#2f7050') + p('M5 24.500h22'),
  'region:coast': c(16, 16, 13, '#e9e2c4') + p('M3 17q3.300-3 6.500 0t6.500 0 6.500 0 6.500 0A13 13 0 0 1 3 17Z', DEEP) + p('M15 13V5.500l6 7.500Z', PAPER, thin) + p('M9 23q3.500-2.500 7 0t7 0', 'none', line(PAPER, 2)),
  'region:autumn': c(16, 16, 13, '#f1e0b4') + p('M16 5c5 4 8 7 8 12a8 8 0 0 1-16 0c0-5 3-8 8-12Z', '#d2712c') + p('M16 12v15.500M16 18l4-3M16 21.500l-4-3', 'none', thin),
  'region:canyon': c(16, 16, 13, '#f3d9a8') + p('M4 22V14h4V9.500h8V14h3v3h5v-4h4.500A13 13 0 0 1 4 22Z', '#c0563a') + p('M4.500 22h23', 'none'),
  'region:snow': c(16, 16, 13, '#a9c6d6') + p('M4.500 23 13 8.500l5 8 2.500-3.500 7 10A13 13 0 0 1 4.500 23Z', PAPER) + p('M10 14l3 2 3-2', 'none', thin),
  // ---------- trouble ----------
  rocks: p('M3.500 26 6 17l6-4 6 4.500L20 26Z', GREY) + p('M15 26l2-8 5-4 5 4 2 8Z', DARK) + p('M12 13l-1 6', 'none', thin),
  branches: p('M3.500 22.500 28 12.500l1 3.500L5 26Z', BROWN) + p('M12 19 9 10M19 16l2 8M20 15.500 19 8', 'none', line(INK, 2.800)) + e(8.500, 8, 3, 4, LEAF, thin) + e(19, 6, 3, 3.500, LEAF, thin),
  potholes: p('M3 9h26l0 16H3Z', GREY) + p('M7 17c0-3 4-4 9-4s9 2 8.500 5-5 4-9.500 3.500S7 20 7 17Z', INK) + p('M23 14l3-2.500M8 20.500 5.500 23', 'none', thin),
  mud: p('M4 21c0-3 3-3 4-6s4-4 7-2 4-3 7-1 1 5 4 6 3 7-2 8-17 1.500-18 0-2-3-2-5Z', '#7a5031') + c(9, 8, 2, '#7a5031', thin) + c(17, 5.500, 1.500, '#7a5031', thin) + p('M12 20h7', 'none', line('#b98a62', 2.400)),
  puddles: e(16, 23, 12.500, 5, BLUE) + p('M10 22.500q3-1.800 6 0', 'none', line(PAPER, 2)) + drop(16, 4),
  ice: p('M16 3l10 7v12l-10 7-10-7V10Z', '#cfe8ef') + p('M10 13l5-4M10 19l9-8M14 23l6-5', 'none', line(DEEP, 2.200)),
  sheep: p('M8 14a4 4 0 0 1 5-4.500 4.500 4.500 0 0 1 8 0 4 4 0 0 1 5 5 4 4 0 0 1-2 7H9a4 4 0 0 1-1-7.500Z', PAPER) + p('M11 21.500V27M21 21.500V27', 'none', line(INK, 2.800)) + p('M3 13.500 9.500 12c1.500 3 .5 7.500-2 8S3 17 3 13.500Z', DARK),
  cows: p('M9 11h16l2.500 3v8H9Z', PAPER) + p('M14 11h7c0 4-7 5-7 0ZM22 22c0-4 5-4 5.500-3v3Z', INK, NO) + p('M12 22v5M24.500 22v5', 'none', line(INK, 2.800)) + p('M3 9l3.500 1.500h4L13 9v5.500l-2 5H6L4 15Z', SAND) + p('M6 19.500h5', 'none', line(PINK, 3)),
  works: p('M12.500 5h7L25 25H7Z', '#e07a2c') + p('M11 11h10l1.500 5.500h-13Z', PAPER, thin) + p('M3.500 26h25', 'none', line(INK, 3.400)),
  ford: p('M4 6l4.500 6M28 6l-4.500 6', 'none', line(BROWN, 3)) + p('M3 15q3.300-3 6.500 0t6.500 0 6.500 0 6.500 0V27H3Z', DEEP) + p('M5 20.500q2.700-2 5.500 0t5.500 0 5.500 0 5.500 0', 'none', line(PAPER, 2)),
  tractor: p('M12 6h9v9h7v6H12Z', RED) + p('M14.500 8.500h4V14h-4Z', PAPER, thin) + p('M25 15V9.500', 'none') + c(10, 21, 7, DARK) + c(10, 21, 2.500, SAND, thin) + c(25, 24, 4, DARK),
  camper: r(3, 8, 23, 16, 4, PAPER) + p('M3 16h23v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', BLUE, thin) + r(7, 11, 6, 5, 1, DARK, thin) + p('M17 24V12h5v12M26 22h3.500', 'none') + c(10, 25, 3, DARK),
  // ---------- companions and people ----------
  dog: p('M7 9c0-3 3-4.500 5-4.500h8c2 0 5 1.500 5 4.500v9c0 5-4 9.500-9 9.500S7 23 7 18Z', SAND) + p('M8 5C4 5 3 9 3.500 13.500S7 17 8 14ZM24 5c4 0 5 4 4.500 8.500S25 17 24 14Z', BROWN) + c(12, 14, 1.300, INK) + c(20, 14, 1.300, INK) + p('M13.500 18h5L16 21ZM16 21v2.500', INK),
  cat: p('M6 5l5 4h10l5-4v13c0 5.500-4.500 9-10 9S6 23.500 6 18Z', '#d98f45') + c(12, 15.500, 1.300, INK) + c(20, 15.500, 1.300, INK) + p('M14.500 19h3L16 21ZM3 18l5 1M29 18l-5 1', INK, thin),
  heart: p('M16 27C6 20 3.500 15.500 3.500 11.500a6.500 6.500 0 0 1 12.500-2 6.500 6.500 0 0 1 12.500 2C28.500 15.500 26 20 16 27Z', RED),
  chat: p('M4 6h24v16H15l-6 5.500V22H4Z', PAPER) + p('M9.500 12h13M9.500 16.500h8'),
  // ---------- getting about ----------
  ride: road(LEAF, '') + p('M16 24V9.500M11 14l5-5 5 5', 'none', line(PAPER, 3.200)),
  home: p('M4 15 16 4.500 28 15', 'none') + p('M7 13v14.500h18V13L16 5Z', SAND) + p('M13 27.500V19h6v8.500', BROWN),
  sign: p('M16 4v25', 'none', line(INK, 3)) + p('M6 6.500h16l5 4-5 4H6Z', LEAF) + p('M26 16.500H11L6.500 20l4.500 3.500h15Z', SAND),
  map: p('M3.500 8 11.500 5l9 3 8-3v19l-8 3-9-3-8 3Z', SAND) + p('M11.500 5v19M20.500 8v19', 'none', thin) + p('M6.500 20c4-6 7 0 10-5s5 0 9-4', 'none', line(RED, 2.400)),
  book: p('M5 6a3 3 0 0 1 3-3h18v22H8a3 3 0 0 0-3 3Z', GREEN) + p('M5 28a3 3 0 0 0 3 1.500h18V25', PAPER) + r(11, 8, 10, 7, 0.500, SAND, thin),
  settings: p('M5 8.500h22M5 16h22M5 23.500h22') + c(11, 8.500, 3.200, SAND) + c(21, 16, 3.200, SAND) + c(13, 23.500, 3.200, SAND),
  postcard: r(3, 7, 26, 18, 1.500, PAPER) + p('M16 10.500v11', 'none', thin) + r(21, 10, 5, 5.500, 0.500, RED, thin) + p('M6 13h7M6 17h7M19.500 19h6.500', 'none', thin),
  pack: p('M7 14a9 9 0 0 1 18 0v13H7Z', LEAF) + p('M12 6.500V5a4 4 0 0 1 8 0v1.500') + r(10.500, 18, 11, 9, 1.500, SAND) + p('M10.500 21.500h11', 'none', thin),
  jacket: p('M11 5h10l7 5-2.500 8.500-3-1V28h-13V17.500l-3 1L4 10Z', LEAF) + p('M16 8v20M11 5l5 5 5-5', 'none', thin),
  photos: p('M8 8 27 5l2.500 17L10 25Z', PAPER) + r(3, 9, 20, 17, 1, PAPER) + r(6, 12, 14, 9, 0.500, BLUE, thin) + p('M6 21l4-5 3 3 3-2 4 4Z', LEAF, thin),
  horn: p('M4 12h5L22 5v22L9 20H4Z', AMBER) + p('M26 12a6 6 0 0 1 0 8M9 12v8', 'none'),
  camera: p('M4 8h15v16H4ZM19 13.500l8.500-4.500v14L19 18.500Z', DARK) + c(11.500, 16, 3.500, BLUE, thin),
  rescue: p('M26.500 16a10.500 10.500 0 1 1-3.500-7.800') + p('M24.500 3.500v6h-6', 'none') + c(16, 16, 3, RED, thin),
  bag: p('M6 12h20l2 16H4Z', SAND) + p('M11 15v-5a5 5 0 0 1 10 0v5'),
  shop: p('M6 12h20l2 16H4Z', SAND) + p('M11 15v-5a5 5 0 0 1 10 0v5'),
  check: p('M5 17l7.500 7.500L27 8', 'none', line(GREEN, 4.500)),
  cross: p('M7.500 7.500l17 17M24.500 7.500l-17 17', 'none', line(RED, 4.500)),
  lock: r(6, 14, 20, 14, 2.500, SAND) + p('M10 14v-4a6 6 0 0 1 12 0v4M16 20v3'),
  play: p('M9 5l18 11L9 27Z', PAPER),
  pause: r(7, 5, 6.500, 22, 1.500, PAPER) + r(18.500, 5, 6.500, 22, 1.500, PAPER),
  back: p('M18 7l-9 9 9 9', 'none', line(INK, 4)),
  question: c(16, 16, 12.500, SAND) + p('M12 12.500c0-5 8.500-5 8.500-.5 0 3-4.500 3-4.500 6.500M16 23v.3', 'none', line(INK, 3)),
  sleep: p('M6 8h10L6 20h10M20 16h7l-7 9h7', 'none', line(INK, 3.200)),
  music: p('M12 24V7l14-3v17', 'none', line(INK, 2.800)) + e(8.500, 24, 3.800, 3, AMBER) + e(22.500, 21, 3.800, 3, AMBER),
  sound: p('M4 12h5l7-6v20l-7-6H4Z', SAND) + p('M20.500 11.500a6 6 0 0 1 0 9M24 7.500a11.500 11.500 0 0 1 0 17'),
  // ---------- food and small things people give you ----------
  bread: p('M4 15c0-5 5-8 12-8s12 3 12 8c0 2-1.500 3-2.500 3v8h-19v-8C5.500 18 4 17 4 15Z', '#d59a55') + p('M11 12l2 4M16 11l2 4M21 11.500l2 4', 'none', thin),
  cake: p('M4 15 22 7a7 7 0 0 1 6 8Z', '#e9c3a0') + p('M4 15h24v11H4Z', PAPER) + p('M4 20.500h24', 'none', line(RED, 3)) + c(20, 6.500, 2.500, RED, thin),
  apple: p('M16 10c3-3 10-2 10 5s-5 13-7.500 13-1.500-1-2.500-1-1 1-2.500 1S6 22 6 15s7-8 10-5Z', RED) + p('M16 10c0-3 1-5 3-6'),
  soup: p('M3.500 15h25c0 7-5 12-12.500 12S3.500 22 3.500 15Z', RED) + p('M11 11c-1.500-2 1.500-3 0-6M17 11c-1.500-2 1.500-3 0-6'),
  flower: p('M16 17v12M16 25c-3 0-5-1-6-4', 'none', line(GREEN, 2.800)) + [0, 72, 144, 216, 288].map(a => c((16 + Math.sin(a * Math.PI / 180) * 5.500).toFixed(1), (11 - Math.cos(a * Math.PI / 180) * 5.500).toFixed(1), 3.700, PINK, thin)).join('') + c(16, 11, 3, AMBER, thin),
  fish: p('M3.500 16C8 9 16 8.500 21.500 14l6.500-5v14l-6.500-5C16 23.500 8 23 3.500 16Z', BLUE) + c(9.500, 14.500, 1.200, INK),
  key: c(10, 11, 6.500, AMBER) + c(9, 10, 1.700, PAPER, thin) + p('M15 15.500 27 27M23 23l3-3', 'none', line(INK, 3)),
  fire: p('M16 3c1 6 8 8 8 15.500a8 8 0 0 1-16 0C8 14 11 13 11.500 9 14 10 16 7 16 3Z', '#e2762f') + p('M16 16c.5 3 3.500 3.500 3.500 6.500a3.500 3.500 0 0 1-7 0c0-2.500 2.500-3 3.500-6.500Z', AMBER, thin),
  guitar: p('M20 12 27 5', 'none', line(INK, 4)) + p('M17 11c4 0 5 2 4 5s-2 2-2 5-4 7-9 6.500S3.500 21 6 18s4-1 6-3 2-4 5-4Z', '#c98444') + c(13.500, 19, 2.300, INK),
  brush: p('M27 4 14 18l-2-2L25 3Z', SAND) + p('M12 16c-5 0-4 6-9 8 4 4 12 3 11-6Z', RED),
  // ---------- parts for the bike ----------
  flag: p('M8 3.500V29', 'none', line(INK, 3)) + p('M8 5c6-3 10 3 19 0-1.500 4-1.500 6 0 11-9 3-13-3-19 0Z', RED),
  biscuit: c(16, 16, 12, '#d8a05c') + [[11, 12], [18, 10], [22, 16], [13, 19], [19, 22]].map(q => c(q[0], q[1], 1.800, BROWN, NO)).join('') + p('M27.500 11a3.500 3.500 0 0 1-5-4.500', 'none', thin),
  sea: p('M3 27V20C6 9 17 3 25 9c4 3.500 3 9-1 9-3 0-3.500-3.500-1-4.500C17 12 15 21 29 24v3Z', BLUE) + p('M8 21c2-4 5-6 8-7', 'none', line(PAPER, 2.200)),
  surfboard: at(e(0, 0, 5.500, 14, PAPER) + p('M0-14V14', 'none', line(RED, 3)), 16, 16, 1, 32) + p('M3 28q3.300-3 6.500 0M20 28q3.300-3 6.500 0', 'none', line(DEEP, 2.400)),
  wave: p('M10 18 6.500 12a2 2 0 0 1 3.400-2l3 4.500L10.500 7a2 2 0 0 1 3.700-1.300l2.500 6.500-.3-7a2 2 0 0 1 4-.2l.8 8 1.700-4.500a2 2 0 0 1 3.800 1.200C25.500 14 26 28 18 28c-4 0-6-4-8-10Z', '#e2b48a') + p('M3.500 9c0-2 .8-3.500 2-5M28.500 20c0 2-.6 4-2 6', 'none', thin),
  icecream: p('M10 15l6 14 6-14Z', '#d8a05c') + p('M7.500 15a8.500 8.500 0 0 1 17 0c0 2.500-3 2.500-4.200.8-1.200 2-3.400 2-4.300 0-1 2-3 2-4.300 0-1.200 1.700-4.200 1.700-4.200-.8Z', PINK) + c(16, 5, 2.300, RED, thin),
  goat: p('M11 9C7 8 6 5 7 2.500c1 2.500 3 4 6 5M21 9c4-1 5-4 4-6.500-1 2.500-3 4-6 5', BROWN, thin) + p('M10 9h12l-2.500 13c-.5 3-6.500 3-7 0Z', PAPER) + p('M10 11.500 3.500 13l5.500 3M22 11.500l6.500 1.500-5.500 3', PAPER, thin) + c(13.500, 14, 1.200, INK) + c(18.500, 14, 1.200, INK) + p('M16 24.500V29', 'none', line(INK, 3)),
  hat: e(16, 21, 13.500, 4.500, '#e4c069') + p('M8.500 20.500c0-14 15-14 15 0-4 2.500-11 2.500-15 0Z', '#e4c069') + p('M8.700 18c4 2.500 10.500 2.500 14.600 0', 'none', line(RED, 3)),
  chess: p('M10 24c0-5 6-6 5.500-10.500l-5 2.500-3-3L13 5l2-2.500 1.500 2.800C23 7 24 14 22.500 24Z', PAPER) + p('M7 24h18v4.500H7Z', SAND) + c(14.500, 9, 1.200, INK),
  lantern: p('M11 9.500a5 5 0 0 1 10 0', 'none') + r(9, 9.500, 14, 4, 1, DARK) + p('M10.500 13.500h11L23 24H9Z', '#f6dc8c') + r(8, 24, 16, 4, 1, DARK) + p('M16 16c2 2.500 2 5 0 5.500-2-.5-2-3 0-5.500Z', '#e2762f', NO),
  teddy: c(8.500, 8.500, 4, BROWN) + c(23.500, 8.500, 4, BROWN) + c(16, 16, 11, '#b98255') + e(16, 20, 5, 4, SAND, thin) + c(11.500, 14, 1.300, INK) + c(20.500, 14, 1.300, INK) + p('M14.500 18.500h3L16 20Z', INK, thin),
  stamp: p('M5 5h3a2 2 0 0 0 4 0h2a2 2 0 0 0 4 0h2a2 2 0 0 0 4 0h3v22h-3a2 2 0 0 0-4 0h-2a2 2 0 0 0-4 0h-2a2 2 0 0 0-4 0H5Z', PAPER) + r(9, 10.500, 14, 11, 0.500, BLUE, thin) + p('M9 21.500l5-6 3.500 3.500 2-2 3.500 4.500Z', GREEN, thin),
  leaf: p('M27 5C13 4 5 11 7 25 21 26 28 18 27 5Z', LEAF) + p('M4 28 19 13M12 20v-6M12 20h6', 'none', thin),
  cards: at(r(-7, -10, 14, 20, 2, PAPER), 11.500, 16, 1, -14) + at(r(-7, -10, 14, 20, 2, PAPER) + p('M0 5C-5 1-4-4 0-1.500 4-4 5 1 0 5Z', RED, NO), 20, 16.500, 1, 10),
  ring: c(16, 19.500, 8.500, 'none', line(INK, 6.500)) + c(16, 19.500, 8.500, 'none', line(AMBER, 2.600)) + p('M12 4h8l3 3.500-7 6-7-6Z', '#cfe8ef', thin),
  walk: c(17, 5.500, 3, SAND) + p('M16 11.500l-2 8 5 3.500 1.500 6M14 19.500 11.500 24 7 28M16 11.500l-5.500 2-1.500 5M16 11.500l4 4.500 4 .5', 'none', line(INK, 3.200)),
  clock: c(16, 16, 12.500, PAPER) + p('M16 9v7l5 3', 'none', line(INK, 2.800)),
  jam: r(8, 4, 16, 5.500, 1.500, SAND) + p('M9 9.500h14c2 1.500 3 3 3 5V25a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V14.500c0-2 1-3.500 3-5Z', '#8f3a55') + r(9.500, 15, 13, 8, 1, PAPER, thin),
  gear: [0, 45, 90, 135].map(a => at(p('M-3-13h6v26h-6Z', GREY), 16, 16, 1, a)).join('') + c(16, 16, 9, GREY) + c(16, 16, 3.800, PAPER),
  tank: p('M4 20c0-8 5-12 13-12h5c4 0 6 3 6 7v5c0 3-2 4-5 4H8c-3 0-4-1-4-4Z', SAND) + p('M18 8l-3 16h4l3-16Z', GREEN, NO) + r(10, 5, 5, 4, 1, GREY),
  tyre: tyre([0, 45, 90, 135, 180, 225, 270, 315].map(a => at(p('M-1.500 -12.500h3v3.500h-3Z', INK, NO), 16, 16, 1, a)).join('')),
  crashbars: p('M7 5v11c0 7 4 11 11 11h7M7 12h12v15M19 12V5', 'none', line(INK, 6)) + p('M7 5v11c0 7 4 11 11 11h7M7 12h12v15M19 12V5', 'none', line(GREY, 2.200)),
  grips: p('M3.500 20h16', 'none', line(INK, 4)) + r(11, 15.500, 18, 9, 3, DARK) + p('M16 15.500v9M20.500 15.500v9M25 15.500v9', 'none', thin) + p('M15 11.500c-1.500-2.500 1.500-3.500 0-7M22 11.500c-1.500-2.500 1.500-3.500 0-7', 'none', line(RED, 2.600)),
  lamp: p('M4 9c7-2 11 1 11 7s-4 9-11 7Z', DARK) + p('M15 16', 'none') + p('M19 16h9M18.500 10.500l8-4M18.500 21.500l8 4', 'none', line(AMBER, 3.200)) + p('M6 23v5', 'none'),
  basket: p('M4 13h24l-3 14H7Z', '#c98f52') + p('M4 13h24M6 18h20M7 22.500h18M12 13l1 14M20 13l-1 14', 'none', thin) + p('M8 13a8 8 0 0 1 16 0'),
  windscreen: p('M9 27C7 17 10 6 18 4c5 6 7 14 7 23Z', '#cfe3e6') + p('M14 21c0-6 1-10 4-12', 'none', line(PAPER, 2.400)) + p('M7 27h20'),
  spring: p('M7 4.500h18M7 27.500h18', 'none', line(INK, 3.400)) + [9, 14, 19, 24].map(y => p(`M9 ${y + 1.200}L23 ${y - 2.400}`, 'none', line(INK, 5.400)) + p(`M9 ${y + 1.200}L23 ${y - 2.400}`, 'none', line(RED, 2))).join(''),
  engine: p('M8 11h13v4h4l3-2v12l-3-2h-4v4H11l-3-3H4V13h4Z', GREY) + p('M11 11V6.500h7V11M11.500 15.500h6M11.500 19.500h6', 'none'),
  exhaust: p('M3.500 23h7l5-6', 'none', line(INK, 5)) + r(13, 9, 16, 9, 4, GREY, 'transform="rotate(-14 21 13)"') + p('M25.500 9.500l2 6', 'none', thin),
  chain: r(3, 12, 14, 8, 4, GREY) + r(15, 12, 14, 8, 4, GREY) + c(7.500, 16, 1.400, INK, NO) + c(24.500, 16, 1.400, INK, NO) + c(16, 16, 1.400, INK, NO),
  brakes: c(16, 16, 12.500, GREY) + c(16, 16, 4.500, PAPER) + [30, 90, 150, 210, 270, 330].map(a => c((16 + Math.cos(a * Math.PI / 180) * 8.500).toFixed(1), (16 + Math.sin(a * Math.PI / 180) * 8.500).toFixed(1), 1.300, INK, NO)).join('') + p('M22 4.500 29 9l-3 7-5-3Z', RED),
  shield: p('M16 3.500 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z', GREEN) + p('M16 9v13M10.500 14.500h11', 'none', line(PAPER, 3)),
  sidebags: r(3, 11, 10, 14, 2, DARK) + r(19, 11, 10, 14, 2, DARK) + p('M3 16h10M19 16h10M13 13h6M8 11V8h16v3', 'none') + r(6.500, 14.500, 3, 3.500, 0.500, SAND, thin) + r(22.500, 14.500, 3, 3.500, 0.500, SAND, thin),
  topbox: p('M5 15c0-5 2-7 5-7h12c3 0 5 2 5 7v8H5Z', DARK) + p('M5 15.500h22M3 27h26M9 23v4M23 23v4', 'none') + r(14, 13.500, 4, 4.500, 1, RED, thin),
  compass: c(16, 16, 12.500, PAPER) + p('M21.500 10.500 18 18l-7.500 3.500L14 14Z', RED) + c(16, 16, 1.300, INK, NO),
  radio: r(3.500, 11, 25, 16, 2.500, '#c98f52') + c(11, 19, 4.500, PAPER) + p('M19 16h6M19 22h6M20 11l6-7', 'none'),
  magnet: p('M5 6h7v10a4 4 0 0 0 8 0V6h7v10a11 11 0 0 1-22 0Z', RED) + p('M5 6h7v5H5ZM20 6h7v5h-7Z', PAPER),
  socks: p('M9 4h9v12l8 6a4 4 0 0 1-3 6h-4L9 20Z', RED) + p('M9 8.500h9M21 27l4-5', 'none', line(PAPER, 2.600)),
  umbrella: p('M3.500 16a12.500 12.500 0 0 1 25 0c-2.500-2-5.500-2-8 0-2.500-2-6.500-2-9 0-2.500-2-5.500-2-8 0Z', RED) + p('M16 15v10a3 3 0 0 1-6 0M16 3.500V2'),
  mirror: e(20, 11, 8.500, 6.500, '#cfe3e6') + p('M13.500 15.500 7 28M17 11l5-3', 'none'),
  mudguard: p('M4 20C6 9 22 5 28.500 15l-4 2C20 10 10 13 8 21Z', SAND) + p('M20 9l-1 4M24 11l-2 3', 'none', line(PAPER, 2.400)) + p('M12 26a6 6 0 0 1 11-5', 'none', line(DARK, 4)),
  drop: p('M16 4c6 7.500 8.500 11 8.500 15.500a8.500 8.500 0 0 1-17 0C7.500 15 10 11.500 16 4Z', BLUE) + p('M12 20a4 4 0 0 0 3 3.500', 'none', line(PAPER, 2.200)),
  oil: p('M4 13h6l5-4h5l8-3-6 9v11H8a3 3 0 0 1-3-3Z', DARK) + p('M28 12c1.500 2 2 3 2 4a2 2 0 0 1-4 0c0-1 .5-2 2-4Z', AMBER, thin),
  feather: p('M27 4C15 4 8 11 8 21l-4 7M8 21c10 2 19-5 19-17M8 21 20 11', PAPER) + p('M8 21 20 11M12 13l1 4M17 9l0 5', 'none', thin),
  seat: p('M3 17c5-3 9 0 13-1s7-7 13-7v7c-4 5-9 7-13 7H6c-2 0-3-3-3-6Z', GREY) + p('M5 19h12', 'none', thin),
  gloves: p('M9 28V18l-3-6a2 2 0 0 1 3.500-1.500L12 14V6a2 2 0 0 1 4 0 2 2 0 0 1 4 0v1a2 2 0 0 1 4 1v12l-3 8Z', BROWN) + p('M9 23.500h13M16 7v6M20 8v5', 'none', thin),
  blanket: r(4, 8, 24, 17, 3, RED) + p('M10 8v17M4 14h24M22 8v17M4 20h24', 'none', line(SAND, 2)) + r(4, 8, 24, 17, 3),
};

// Other names for the same drawing.
const ALIAS = {
  health: 'wrench', repair: 'wrench', garage_: 'garage', spanner: 'wrench', bikehealth: 'wrench', petrol: 'fuel', pump: 'fuel', jerrycan: 'can',
  cafe: 'cup', coffee: 'cup', tea: 'cup', thermos: 'cup', camp: 'tent', viewpoint: 'view', friends: 'friend', person: 'friend', people: 'friend', call: 'phone', sos: 'phone',
  tarmac: 'surface:tarmac', gravel: 'surface:gravel', dirt: 'surface:dirt', sand: 'surface:sand', snowroad: 'surface:snow',
  meadow: 'region:meadow', pines: 'region:pines', coast: 'region:coast', autumn: 'region:autumn', canyon: 'region:canyon', highpass: 'region:snow',
  rock: 'rocks', branch: 'branches', log: 'branches', pothole: 'potholes', puddle: 'puddles', cow: 'cows', cone: 'works', barrier: 'works',
  job: 'parcel', box: 'parcel', letter: 'mail', envelope: 'mail', scrapbook: 'book', sun: 'clear', day: 'clear', night: 'moon', stars: 'star',
  go: 'ride', leave: 'ride', road: 'ride', next: 'ride', x: 'cross', no: 'cross', yes: 'check', ok: 'check', done: 'check', close: 'cross', unlock: 'key',
  distance: 'map', route: 'map', trip: 'map', rest: 'sleep', bed: 'sleep', song: 'music', tyres: 'tyre', tire: 'tyre', tires: 'tyre', knobbly: 'tyre', wheel: 'tyre',
  bars: 'crashbars', heated: 'grips', fog_lights: 'lamp', foglights: 'lamp', lights: 'lamp', light: 'lamp', headlight: 'lamp', screen: 'windscreen',
  suspension: 'spring', shock: 'spring', forks: 'spring', bags: 'sidebags', panniers: 'sidebags', luggage: 'sidebags', saddlebags: 'sidebags', bigtank: 'tank',
  brake: 'brakes', guard: 'shield', armour: 'shield', skidplate: 'shield', plate: 'shield', mapcase: 'map', camera_: 'photo', talk: 'chat', bun: 'bread', buns: 'bread', pie: 'cake',
  hand: 'gloves', time: 'clock', wait: 'clock', repairkit: 'tools', kit: 'tools', push: 'walk', cog: 'gear', cookie: 'biscuit', 'part:surfboard': 'surfboard', jar: 'jam', wedding: 'ring', plant: 'leaf', bear: 'teddy',
  campfire: 'fire', hug: 'heart', ice_cream: 'icecream', tag: 'sign', wellies: 'socks',
  food: 'bread', meal: 'soup', rain_: 'rain', weather: 'cloudy', luck: 'star', charm: 'star', love: 'heart', kind: 'heart', bell: 'horn', help: 'question',
};

const resolve = id => I[id] ? id : ALIAS[id] && I[ALIAS[id]] ? ALIAS[id] : null;
export const hasIcon = id => !!resolve(id);
export const ICON_IDS = Object.keys(I);

export function icon(id, cls = '') {
  const k = resolve(id) || 'question';
  return `<svg class="ic ${cls}" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`;
}
