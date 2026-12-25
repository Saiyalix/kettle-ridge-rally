// Shared noise for everything that is soft (clouds, dust, smoke, water, mist), and the shadows of the clouds on the land. Owner: sky.
// Imports only three, so any material may use it:
// (graphics has them in U and SUNLIGHT already: sunShadow() includes the clouds)
import * as THREE from 'three';
import { Rng } from '../core/math.js';

const N = 32, ORDER = [0, -1, 1];
// 32 x 32 x 32, repeats without a seam. r = billows (cauliflower), g = smooth, b = small billows, a = fine smooth.
function noise3() {
  const r = new Rng(9182), out = new Uint8Array(N * N * N * 4), ch = new Float32Array(N * N * N);
  const worley = (q, k) => {
    const P = new Float32Array(q ** 3 * 3); for (let i = 0; i < P.length; i++) P[i] = r.next(); const S = N / q;
    const I = new Int32Array(N * 3), F = new Float64Array(N); for (let i = 0; i < N; i++) { F[i] = (i + 0.5) / S; const c = Math.floor(F[i]); for (let a = 0; a < 3; a++) I[i * 3 + a] = c + ORDER[a]; }
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const fx = F[x], fy = F[y], fz = F[z]; let m = 1;                    // own cell first; a cell that can't be nearer is skipped: a few hundredths of a second instead of a tenth
      for (let c = 0; c < 3; c++) { const Z = I[z * 3 + c], gz = Z > fz ? Z - fz : Z + 1 < fz ? fz - Z - 1 : 0; if (gz * gz >= m) continue;
        for (let b = 0; b < 3; b++) { const Y = I[y * 3 + b], gy = Y > fy ? Y - fy : Y + 1 < fy ? fy - Y - 1 : 0, gg = gz * gz + gy * gy; if (gg >= m) continue;
          for (let a = 0; a < 3; a++) { const X = I[x * 3 + a], gx = X > fx ? X - fx : X + 1 < fx ? fx - X - 1 : 0; if (gg + gx * gx >= m) continue; const j = (((Z + q) % q) * q * q + ((Y + q) % q) * q + (X + q) % q) * 3, dx = X + P[j] - fx, dy = Y + P[j + 1] - fy, dz = Z + P[j + 2] - fz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } } }
      ch[o] += k * (1 - Math.sqrt(m));
    }
  };
  const value = (q, k) => {
    const P = new Float32Array(q ** 3); for (let i = 0; i < P.length; i++) P[i] = r.next(); const S = N / q, e = t => t * t * (3 - 2 * t);
    const A = new Int32Array(N), B = new Int32Array(N), W = new Float64Array(N); for (let i = 0; i < N; i++) { const f = i / S; A[i] = f | 0; B[i] = (A[i] + 1) % q; W[i] = e(f - A[i]); }
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) {
      const w = W[z], v = W[y], a0 = (A[z] * q + A[y]) * q, a1 = (A[z] * q + B[y]) * q, b0 = (B[z] * q + A[y]) * q, b1 = (B[z] * q + B[y]) * q, k0 = k * (1 - v) * (1 - w), k1 = k * v * (1 - w), k2 = k * (1 - v) * w, k3 = k * v * w;
      for (let x = 0; x < N; x++, o++) { const i = A[x], j = B[x], u = W[x], n = 1 - u; ch[o] += (P[a0 + i] * n + P[a0 + j] * u) * k0 + (P[a1 + i] * n + P[a1 + j] * u) * k1 + (P[b0 + i] * n + P[b0 + j] * u) * k2 + (P[b1 + i] * n + P[b1 + j] * u) * k3; }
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
// How much of the sun gets through the clouds at a point of the world: 1 = all. Patches of 60-150 m; about a sixth of the land when it is clear. The pattern repeats every 512 m, like the drawing space jumps.
float cloudShade(vec3 w) {
  if (uCloudK.y < 0.01) return 1.0;
  float n = texture(uNoise3, vec3((w.xz / 1024.0 + uCloudAt.xy) * 2.0, uCloudAt.z).xzy).r;
  return 1.0 - uCloudK.y * smoothstep(uCloudK.x, uCloudK.x + 0.10, n);
}
#endif`;
