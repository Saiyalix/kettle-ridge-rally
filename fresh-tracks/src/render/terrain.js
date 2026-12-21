// The ground mesh: a detailed patch around the track and a coarse skirt out to the horizon. Owner: graphics.
// Heights come from src/world/ground.js; colours from the world's look (snow, sand, red dust, city tarmac).

import * as THREE from 'three';
import { fbm2, smoothstep } from '../track/rng.js';
import { fieldAt } from '../track/generate.js';
import { canvasTexture, prng } from './util.js';

export function buildTerrain(track, ground, look, quality) {
  const group = new THREE.Group();
  const b = track.bounds;
  const cell = quality === 'low' ? 12 : 8, M = 300;
  const x0 = Math.floor((b.x0 - M) / cell) * cell, z0 = Math.floor((b.z0 - M) / cell) * cell;
  const x1 = Math.ceil((b.x1 + M) / cell) * cell, z1 = Math.ceil((b.z1 + M) / cell) * cell;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTexture(look) });
  group.add(gridMesh(track, ground, look, x0, z0, x1, z1, cell, null, mat));
  // horizon skirt, sunk under the detailed patch
  const big = Math.max(x1 - x0, z1 - z0) / 2 + 2400, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const step = 96;
  const ox0 = Math.floor((cx - big) / step) * step, oz0 = Math.floor((cz - big) / step) * step;
  const ox1 = ox0 + Math.ceil(2 * big / step) * step, oz1 = oz0 + Math.ceil(2 * big / step) * step;
  group.add(gridMesh(track, ground, look, ox0, oz0, ox1, oz1, step, { x0: x0 + cell, z0: z0 + cell, x1: x1 - cell, z1: z1 - cell }, mat));
  return group;
}

function gridMesh(track, ground, look, x0, z0, x1, z1, cell, hole, mat) {
  const cols = Math.round((x1 - x0) / cell) + 1, rows = Math.round((z1 - z0) / cell) + 1;
  const pos = new Float32Array(cols * rows * 3), col = new Float32Array(cols * rows * 3), uv = new Float32Array(cols * rows * 2);
  const H = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i * cell, z = z0 + j * cell;
    let h = ground.height(x, z);
    if (hole && x > hole.x0 && x < hole.x1 && z > hole.z0 && z < hole.z1) h -= 8;
    H[j * cols + i] = h;
  }
  const c = new THREE.Color(), pal = look.ground.map(v => new THREE.Color(v)), sh = new THREE.Color(look.shoulder);
  const seed = track.seed & 0xffff;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, x = x0 + i * cell, z = z0 + j * cell, h = H[k];
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    uv[k * 2] = x / 14; uv[k * 2 + 1] = z / 14;
    const hx = H[j * cols + Math.min(cols - 1, i + 1)] - H[j * cols + Math.max(0, i - 1)];
    const hz = H[Math.min(rows - 1, j + 1) * cols + i] - H[Math.max(0, j - 1) * cols + i];
    const slope = Math.hypot(hx, hz) / (2 * cell);
    const nz = fbm2(x / 60, z / 60, seed, 3);
    paint(c, look, pal, slope, nz, h);
    const f = fieldAt(track.field, x, z);
    if (f.d < track.wall + 8) c.lerp(sh, 1 - smoothstep(track.wall + 1, track.wall + 8, f.d));
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const idx = new Uint32Array((cols - 1) * (rows - 1) * 6);
  let o = 0;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b2 = a + 1, c2 = a + cols, d = c2 + 1;
    idx[o++] = a; idx[o++] = c2; idx[o++] = b2;
    idx[o++] = b2; idx[o++] = c2; idx[o++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.matrixAutoUpdate = false;
  return m;
}

// Ground colour from slope, noise and height, per world.
function paint(c, look, pal, slope, nz, h) {
  const w = look.ground;
  if (look.night) {                         // city: dark tarmac and pavement
    c.copy(pal[0]).lerp(pal[1 + Math.floor(nz * 2.99)], 0.6);
    return;
  }
  c.copy(pal[0]).lerp(pal[1], smoothstep(0.42, 0.66, nz));
  c.lerp(pal[2], smoothstep(0.18, 0.42, slope) * 0.8);
  c.lerp(pal[3], smoothstep(0.45, 0.8, slope));
  if (w === look.ground && look.weather === 'snow' && h > 60) c.lerp(pal[0], smoothstep(60, 110, h) * 0.6);   // snowy peaks
}

// A grey detail texture that breaks up the flat ground colour (multiplied with it).
function detailTexture(look) {
  const r = prng(look.night ? 5 : 9);
  const t = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    const strength = look.weather === 'snow' ? 0.06 : 0.13;
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(255 * (1 - r() * strength * 2));
      g.fillStyle = `rgb(${v},${v},${v})`;
      const s = 1 + r() * 3;
      g.fillRect(r() * w, r() * h, s, s);
    }
    if (look.weather === 'snow') {         // a little sparkle
      for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(r() * w, r() * h, 1, 1); }
    }
  }, { srgb: true });
  return t;
}
