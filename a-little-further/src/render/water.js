// Water: lakes, streams, the sea, and puddles and ice on the road. Owner: sky and water.
// You see the bottom where it is shallow, colour deepens with depth. It keeps its own blue-green at every hour: the mirrored sky is capped, darker and
// bluer than the sky, clouds faint in it. Long flat ripples, a dark shore with the trees behind it, a road of glitter to the sun, foam creeps up the beach, rain draws rings, a puddle is a mirror.
// Mesh colour: water: r = how shallow (1 = shore). puddle: rgb = what it is (screen colour), a = how much of it, 0 at the rim.
import * as THREE from 'three';
import { S, LIB, SKY, SHADE, level } from './soft.js';

let mats = null;
export function makeWater() { return (mats = { water: water(false), puddle: water(true) }); }
export function setWaterQuality(q) { if (mats) for (const m of [mats.water, mats.puddle]) level(m, q); }

function water(patch) {
  return new THREE.ShaderMaterial({
    name: patch ? 'puddle' : 'water', transparent: true, depthWrite: !patch, side: patch ? THREE.FrontSide : THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: patch, polygonOffsetFactor: -5, polygonOffsetUnits: -10, defines: { LEVEL: 2 },
    uniforms: { ...S, uDeep: { value: new THREE.Vector3(0.15, 0.55, 0.65) }, uShallow: { value: new THREE.Vector3(0.5, 0.85, 0.8) } },
    vertexShader: /* glsl */`
      varying vec3 vRay; varying vec3 vW; varying vec4 vC; attribute vec4 color; ${patch ? '' : 'varying vec3 vIn;'}
      void main() {
        #ifdef USE_INSTANCING
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec4 w = modelMatrix * vec4(position, 1.0);
        #endif
        vRay = w.xyz - cameraPosition; vW = w.xyz; vC = color; ${patch ? '' : 'vIn = vec3(position.xz, abs(modelMatrix[3].y) < 0.001 ? 0.0 : 1.0);'} gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vRay; varying vec3 vW; varying vec4 vC; ${patch ? '' : 'varying vec3 vIn;   // place in the lake from its middle; z: 1 = lake or stream, 0 = sea'}
      uniform float uTime; uniform float uWind; uniform float uRain; uniform vec3 uDeep; uniform vec3 uShallow;
      ${LIB}${SKY}${SHADE}
      // Rings where drops fall: one drop per square of the grid, each at its own moment.
      vec2 drops(vec2 p) {
        vec2 c = floor(p), f = fract(p) - 0.5; vec4 h = fract(sin(vec4(dot(c, vec2(12.99, 78.23)), dot(c, vec2(39.35, 11.13)), dot(c, vec2(73.16, 52.24)), dot(c, vec2(27.17, 61.7)))) * 43758.5453);
        float t = fract(uTime * (0.7 + 0.5 * h.x) + h.y); vec2 q = f - (h.zw - 0.5) * 0.5; float r = length(q), w = r - t * 0.45; return q / max(r, 0.02) * sin(w * 46.0) * exp(-w * w * 260.0) * (1.0 - t) * step(h.x, uRain);
      }
      void main() {
        float d = length(vRay); vec3 v = vRay / d; float t = uTime, near = 1.0 - smoothstep(20.0, 160.0, d);
        ${patch ? `
          float n0 = texture(uNoise3, vec3(vW.xz * 0.21, 0.3)).g, m = vC.a + (n0 - 0.5) * 0.30, a = smoothstep(0.36, 0.46, m); if (a < 0.01) discard; float ice = smoothstep(0.86, 0.92, vC.b), rim = 1.0 - smoothstep(0.42, 0.66, m);
          vec4 w1 = texture(uNoise3, vec3(vW.xz * 0.55 + t * 0.012, t * 0.05)); vec2 n = (w1.ga - 0.5) * mix(0.030 + 0.05 * min(uWind, 1.2), 0.012, ice);
        ` : `
          vec2 q = vW.xz; vec4 w1 = texture(uNoise3, vec3(q * vec2(0.10, 0.15) + t * vec2(0.010, 0.017), t * 0.030)); vec2 n = (w1.ga - 0.5) * (0.10 + 0.12 * uWind);
          #if LEVEL > 0
            vec4 w2 = texture(uNoise3, vec3(q.yx * vec2(0.27, 0.36) - t * vec2(0.035, 0.022), t * 0.06 + 0.4)); n += (w2.ag - 0.5) * (0.12 + 0.16 * uWind);
          #else
            vec4 w2 = w1;
          #endif
          #if LEVEL > 1
            n += (texture(uNoise3, vec3(q * 1.15 + t * 0.10, t * 0.13)).ga - 0.5) * 0.16 * near;
          #endif
        `}
        ${patch ? '' : 'vec2 n0 = n;'}
        #if LEVEL > 0
          if (uRain > 0.05 && d < 30.0) n += (drops(vW.xz * 2.3) + drops(vW.xz * 3.7 + 7.7)) * 0.55 * (1.0 - smoothstep(${patch ? '14.0, 30.0' : '7.0, 20.0'}, d))${patch ? ' * (1.0 - ice)' : ''};
          float sh = sunShadow(vW);
        #else
          float sh = cloudShade(vW);
        #endif
        vec3 N = normalize(vec3(n.x, v.y > 0.0 ? -1.0 : 1.0, n.y)); float nv = max(-dot(v, N), 0.0), fr = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
        vec3 r = reflect(v, N); r.y = abs(r.y) + 0.012; r = normalize(r);
        ${patch ? `
        #if LEVEL > 0
          vec3 mirror = skyAt(r);
          #if LEVEL == 1
            { vec3 r2 = reflect(v, normalize(vec3(n.x * 0.3, N.y, n.y * 0.3 + 0.02))); r2.y = abs(r2.y) + 0.012; mirror = mix(mirror, skyAt(normalize(r2)), 0.5); }
          #elif LEVEL > 1
            { vec3 r2 = reflect(v, normalize(vec3(n.x * 0.35, N.y, n.y * 0.35 + 0.02))), r3 = reflect(v, normalize(vec3(n.x * 1.7, N.y, n.y * 1.7))); r2.y = abs(r2.y) + 0.012; r3.y = abs(r3.y) + 0.012; mirror = mirror * 0.4 + skyAt(normalize(r2)) * 0.3 + skyAt(normalize(r3)) * 0.3; }       // rough water smears what it mirrors
          #endif
        #else
          vec3 mirror = clearSky(r);
        #endif
        ` : `
          // waves lean towards you, so far water mirrors the sky higher up, not the bright rim; the backs of the ripples show the water itself
          r = normalize(vec3(r.x, r.y + 0.20, r.z)); vec3 mirror = clearSky(r);
          #if LEVEL > 0
            { vec4 c = cloudLight(cloudRaw(r), r) * 0.30; mirror = mirror * (1.0 - c.a) + c.rgb; }
          #endif
          mirror = mix(mirror, dot(mirror, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.52, 1.08, 1.36), 0.60) * 0.78;
          fr = clamp(min(fr, 0.46) * (1.0 + dot(mix(n0, n, 0.2), normalize(vRay.xz)) * 7.0), 0.02, 0.62);
        `}
        vec3 H = normalize(uSunDir - v), lit = uSkyL * 0.8 + uSunL * sh * 0.55; float nh = max(dot(N, H), 0.0);
        vec3 spec = uSunL * sh * (pow(nh, 260.0) * 9.0 + pow(nh, 40.0) * 0.25);
        ${patch ? `
          vec3 base = toLin(vC.rgb); float crack = smoothstep(0.035, 0.0, abs(texture(uNoise3, vec3(vW.xz * 0.16, 0.7)).r - 0.5)) + 0.5 * smoothstep(0.03, 0.0, abs(texture(uNoise3, vec3(vW.zx * 0.4, 0.2)).g - 0.5));
          float f2 = mix(0.10 + 0.90 * fr, 0.06 + 0.60 * fr, ice); vec3 body = mix(base * lit * 0.20, base * lit * (0.85 + 0.25 * crack), ice);
          vec3 col = body * (1.0 - f2) + mirror * f2 + spec * mix(1.0, 0.35, ice); float al = a * mix(0.55 + 0.45 * f2, 0.90, ice); col = mix(col, body, rim * 0.55) * al;
        ` : `
          float s = clamp(vC.r, 0.0, 1.0), dep = (1.0 - s) * 4.2 * (0.9 + 0.35 * w1.r); // metres of water
          float path = dep / max(-v.y, 0.22), murk = 1.0 - exp(-path * 0.55);
          lit = mix(lit, dot(lit, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.86, 1.04, 1.12), 0.70);             // a low yellow sun must not turn it to sand
          vec3 body = mix(toLin(uShallow), toLin(uDeep), smoothstep(0.10, 1.5, dep)) * lit;
          // a lake: dark wet rim all round, and the trees behind the far shore as a soft dark band
          float inland = vIn.z, rim = smoothstep(0.66, 0.86, s) * inland, far = smoothstep(0.0, 0.7, dot(vIn.xy, normalize(vRay.xz)) / (length(vIn.xy) + 4.0)) * smoothstep(0.02, 0.62, s + (w1.r - 0.5) * 0.5) * inland;
          vec3 trees = toLin(vec3(0.19, 0.30, 0.27)) * lit; mirror = mix(mirror, trees, far * 0.85); body = mix(body, trees, max(rim * 0.75, far * 0.70)); murk = max(murk, rim * 0.8);
          body += toLin(uShallow) * uSunL * sh * pow(max(dot(vec3(v.x, 0.0, v.z), vec3(uSunDir.x, 0.0, uSunDir.z)), 0.0), 3.0) * max(n.x + n.y + 0.05, 0.0) * 0.5;       // light through the backs of the waves
          // glitter: tiny facets that catch the sun for a moment, a road of light towards it
          float road = pow(max(normalize(vec3(H.x, H.y * 2.6, H.z)).y, 0.0), 40.0);
          #if LEVEL > 0
            float gl = texture(uNoise3, vec3(mat2(0.87, 0.43, -0.52, 0.77) * q + t * vec2(0.05, 0.08), t * 0.55)).a * texture(uNoise3, vec3(mat2(0.57, -1.16, 1.29, 0.50) * q - t * 0.06, t * 0.4)).b + (w2.b - 0.5) * 0.30 + (w1.b - 0.5) * 0.15;   // turned differently, so no pattern repeats
            gl = mix(gl, 0.31, smoothstep(50.0, 160.0, d) * 0.7); spec *= 0.12 + 0.88 * smoothstep(0.24, 0.40, gl); spec += uSunL * sh * road * smoothstep(0.24, 0.38, gl) * 7.0;
          #else
            spec *= 0.2 + 0.8 * smoothstep(0.42, 0.62, w1.a); spec += uSunL * sh * road * smoothstep(0.56, 0.72, w1.a) * 1.6;
          #endif
          // foam: a line that breathes up and down the shore, and torn patches behind it
          float wave = 0.5 + 0.5 * sin(t * 0.7 + w1.g * 9.0), torn = w1.b * 0.55 + w2.r * 0.55, line = smoothstep(0.82 + 0.05 * wave, 0.88 + 0.05 * wave, s + (torn - 0.5) * 0.12), lace = smoothstep(0.70, 0.84, s) * smoothstep(0.58, 0.66, torn + 0.06 * wave), foam = clamp(line * (0.50 + 0.50 * smoothstep(0.38, 0.55, torn)) + lace * 0.45, 0.0, 1.0) * (1.0 - 0.96 * inland);
          foam += (1.0 - s) * smoothstep(0.86, 0.95, w2.b * 0.6 + w1.b * 0.55) * smoothstep(0.5, 1.4, uWind) * 0.7;      // white caps in the wind
          float al = max(mix(1.0 - (1.0 - murk) * (1.0 - fr), 1.0, foam), smoothstep(90.0, 260.0, d)); vec3 col = mix(body * murk * (1.0 - fr) + mirror * fr + spec, vec3(0.90, 0.93, 0.93) * (uSkyL * 0.9 + uSunL * sh * 0.8), foam);
        `}
        float hz = hazeAmount(d);${patch ? '' : ' hz *= 0.80 + 0.20 * hz;'} col = mix(col, hazeAt(vRay) * al, hz); gl_FragColor = vec4(finish(col / max(al, 1e-3)) * al, al);
      }`,
  });
}
