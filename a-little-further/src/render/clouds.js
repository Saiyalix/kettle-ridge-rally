// Shared noise for everything that is soft (clouds, dust, smoke, water, mist), and the shadows of the clouds on the land. Owner: sky.
// Imports only three, so any material may use it:
// (graphics has them in U and SUNLIGHT already: sunShadow() includes the clouds)
import * as THREE from 'three';
import { Rng } from '../core/math.js';

const N = 32;
// 32 x 32 x 32, repeats without a seam. r = billows (cauliflower), g = smooth, b = small billows, a = fine smooth.
function noise3() {
  const r = new Rng(9182), out = new Uint8Array(N * N * N * 4), ch = new Float32Array(N * N * N);
  const worley = (q, k) => {
    const P = new Float32Array(q ** 3 * 3); for (let i = 0; i < P.length; i++) P[i] = r.next(); const S = N / q;
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const fx = (x + 0.5) / S, fy = (y + 0.5) / S, fz = (z + 0.5) / S, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz); let m = 9;
      for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = ix + a, Y = iy + b, Z = iz + c, j = (((Z + q) % q) * q * q + ((Y + q) % q) * q + (X + q) % q) * 3, dx = X + P[j] - fx, dy = Y + P[j + 1] - fy, dz = Z + P[j + 2] - fz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
      ch[o] += k * (1 - Math.min(1, Math.sqrt(m)));
    }
  };
  const value = (q, k) => {
    const P = new Float32Array(q ** 3); for (let i = 0; i < P.length; i++) P[i] = r.next(); const S = N / q, e = t => t * t * (3 - 2 * t);
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const fx = x / S, fy = y / S, fz = z / S, a = fx | 0, b = fy | 0, c = fz | 0, u = e(fx - a), v = e(fy - b), w = e(fz - c), g = (i, j, l) => P[((c + l) % q) * q * q + ((b + j) % q) * q + (a + i) % q];
      const h = (j, l) => g(0, j, l) * (1 - u) + g(1, j, l) * u, s = l => h(0, l) * (1 - v) + h(1, l) * v; ch[o] += k * (s(0) * (1 - w) + s(1) * w);
    }
  };
  const put = c => { let lo = 9, hi = -9; for (const v of ch) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < ch.length; i++) out[i * 4 + c] = (ch[i] - lo) / (hi - lo) * 255; ch.fill(0); };
  worley(3, 0.6); worley(6, 0.28); worley(12, 0.14); put(0); value(4, 0.62); value(8, 0.38); put(1); worley(5, 0.6); worley(10, 0.4); put(2); value(8, 0.5); value(16, 0.5); put(3);
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export const CU = {
  uNoise3: { value: noise3() },
  uCloudAt: { value: new THREE.Vector4(0, 0, 0, 0) },       // x, z = how far the shadows have drifted (parts of 1024 m), z = slow change of shape
  uCloudK: { value: new THREE.Vector2(0.6, 0) },            // from which thickness there is shadow, how dark it is
};
export const NOISE3 = /* glsl */`
#ifndef NOISE3_ON
#define NOISE3_ON
uniform highp sampler3D uNoise3;
#endif`;
export const CLOUDS = NOISE3 + /* glsl */`
#ifndef CLOUDS_ON
#define CLOUDS_ON
uniform vec4 uCloudAt; uniform vec2 uCloudK;
// How much of the sun gets through the clouds at a point of the world: 1 = all. The pattern repeats every 1024 m, like the drawing space jumps.
float cloudShade(vec3 w) {
  if (uCloudK.y < 0.01) return 1.0;
  float n = texture(uNoise3, vec3(w.xz / 1024.0 + uCloudAt.xy, uCloudAt.z).xzy).r;
  return 1.0 - uCloudK.y * smoothstep(uCloudK.x, uCloudK.x + 0.16, n);
}
#endif`;
