// What the water mirrors: a second, smaller picture of the world near by, seen from below the water. Simple light, no relief, no grass, no dust: ripples blur
// it anyway. Only made while water is in view and close; mid makes one every second picture and only of what is near. Owner: sound (water).
//   mirror.render(renderer, scene, camera, level, now)      MIRROR: the part for shaders (mirrorAt), U_MIRROR its values
import * as THREE from 'three';
import { S, LIB, SHADE } from './soft.js';
import { empty, U_MIRROR, MIRROR } from './reflect.js';
export { U_MIRROR, MIRROR };

const PLAIN = 8, INST = 9, SKIN = 10, SET = { high: { size: 0.5, far: 210, every: 1, small: 0 }, mid: { size: 0.3, far: 75, every: 2, small: 0.036 } };
const VS = kind => /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vW; varying vec3 vRay; varying vec4 vC;
${kind === 'skin' ? 'attribute vec4 aCol; attribute vec4 aMat; varying vec2 vU; varying float vTag;' : 'attribute vec4 color;'}
void main() {
  vec3 transformed = position, objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  ${kind === 'skin' ? 'vC = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vU = uv; vTag = floor(aMat.w * 255.0 + 0.5);' : 'vC = color;'}
  #ifdef USE_INSTANCING_COLOR
    if ((vC.a > 0.5 && vC.a < 1.5) || vC.a > 4.5) vC.rgb *= instanceColor.rgb;
  #endif
  p = modelMatrix * p; vW = p.xyz; vRay = p.xyz - cameraPosition; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * p;
}`;
const FS = kind => /* glsl */`
varying vec3 vN; varying vec3 vW; varying vec3 vRay; varying vec4 vC; uniform float uNight; uniform vec4 uMirA;
${kind === 'skin' ? 'varying vec2 vU; varying float vTag; uniform sampler2D uInk; uniform vec3 uJacket; uniform vec4 uLamp;' : ''}
${LIB}${SHADE}
void main() {
  if (vW.y < uMirA.x - 0.03) discard; vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), c = vC.rgb, glow = vec3(0.0); float ao = 1.0;
  ${kind === 'skin' ? `ao = vC.a; if (vTag == 6.0) c = uJacket; else if (vTag == 7.0) c = uJacket * 0.7; vec3 k = texture2D(uInk, vU).rgb; c = mix(c, vec3(0.001, 0.088, 0.041), k.r * (1.0 - k.g)); c = mix(c, c * 0.2, k.g); c = mix(c, vec3(0.86, 0.83, 0.74), k.b * 0.8);
  if (vTag == 2.0) glow = vec3(1.0, 0.035, 0.02) * uLamp.y; else if (vTag == 3.0) glow = vec3(1.0, 0.86, 0.6) * uLamp.x; else if (vTag == 4.0) glow = vec3(1.0, 0.78, 0.4) * uLamp.z;` : `if (vC.a < -0.5) glow = vC.a < -1.5 ? c * mix(0.7, 2.6, uNight) : vec3(1.0, 0.52, 0.16) * uNight * 1.9;`}
  float d = length(vRay); c = c * (mix(uGndL, uSkyL, N.y * 0.5 + 0.5) * ao + uSunL * max(dot(N, uSunDir), 0.0) * sunShadow(vW)) + glow; c = mix(c, hazeAt(vRay), hazeAmount(d)); gl_FragColor = vec4(min(c, vec3(8.0)), 1.0);
}`;
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Color(), _pl = new THREE.Plane(), _k = new THREE.Vector4(), _q = new THREE.Vector4(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

// The same thing with far fewer triangles, for a picture this small: corners that lie within a few centimetres and hang on the same bone become one. Shares every buffer but the index.
const COARSE = new WeakMap();
function coarse(g) {
  let c = COARSE.get(g); if (c) return c; const P = g.attributes.position, J = g.attributes.skinIndex, M = g.attributes.aMat, I = g.index, to = new Map(), rep = new Uint32Array(P.count), CELL = 0.04;
  for (let i = 0; i < P.count; i++) { const k = ((Math.round(P.getX(i) / CELL) + 128) * 65536 + (Math.round(P.getY(i) / CELL) + 128) * 256 + Math.round(P.getZ(i) / CELL) + 128) * 4096 + (J ? J.getX(i) : 0) * 16 + (M ? Math.round(M.getW(i) * 15) & 15 : 0), r = to.get(k); if (r === undefined) { to.set(k, i); rep[i] = i; } else rep[i] = r; }
  const ix = [], n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const a = rep[I ? I.getX(i) : i], b = rep[I ? I.getX(i + 1) : i + 1], d = rep[I ? I.getX(i + 2) : i + 2]; if (a !== b && b !== d && a !== d) ix.push(a, b, d); }
  c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(ix); c.boundingSphere = g.boundingSphere; COARSE.set(g, c); return c;
}
export class Mirror {
  constructor() {
    this.q = 'high'; this.k = 1; this.show = 0; this.n = 0; this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = true; this.m = null; this.rt = null; this.ready = false; this.level = -1e4; this.calls = 0;
  }
  setQuality(q) { if (q === this.q) return; this.q = q; this.drop(); }
  drop() { this.rt?.dispose(); this.rt = null; this.show = 0; this.fresh = true; U_MIRROR.uMir.value = empty; U_MIRROR.uMirA.value.y = 0; }
  build(R) {      // (plain = road and ground: only from above. Where the road climbs behind a puddle you would look at it from below, a dark hole)
    const mk = kind => new THREE.ShaderMaterial({ name: 'mirror ' + kind, vertexShader: VS(kind), fragmentShader: FS(kind), toneMapped: false, side: kind === 'plain' ? THREE.FrontSide : THREE.DoubleSide, uniforms: { ...S, uMirA: U_MIRROR.uMirA, uInk: { value: empty }, uJacket: { value: new THREE.Color(0.2, 0.1, 0.1) }, uLamp: { value: new THREE.Vector4() } }, defines: { LEVEL: 1 } });
    this.m = { [PLAIN]: mk('plain'), [INST]: mk('many'), [SKIN]: mk('skin') }; const sk = this.m[SKIN];
    sk.onBeforeRender = (r, s, c, g, o) => { const u = o.material.userData?.u, w = sk.uniforms; w.uInk.value = u?.uInk?.value || empty; if (u?.uJacket) w.uJacket.value.copy(u.uJacket.value); if (u?.uLamp) w.uLamp.value.copy(u.uLamp.value); sk.uniformsNeedUpdate = true; };
    this.type = R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  }
  // Compile the three programs, each with one tiny thing of its kind, for the real scene (whose lights our camera does not see: they are on another layer).
  warm(R, scene) {
    this.build(R); const g = new THREE.BufferGeometry(), F = (n, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k)); F('position', 3); F('normal', 3); F('uv', 2); F('color', 4); F('aCol', 4); F('aMat', 4); F('skinWeight', 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(12), 4));
    const G = new THREE.Group(), many = new THREE.InstancedMesh(g, this.m[INST], 1), bone = new THREE.Bone(), skin = new THREE.SkinnedMesh(g, this.m[SKIN]); many.setColorAt(0, _c.set(1, 1, 1)); skin.add(bone); skin.bind(new THREE.Skeleton([bone])); G.add(new THREE.Mesh(g, this.m[PLAIN]), many, skin); G.updateMatrixWorld(true);
    const t = new THREE.WebGLRenderTarget(4, 4, { type: this.type, depthBuffer: true }), done = () => { this.ready = true; t.dispose(); g.dispose(); many.dispose(); skin.skeleton.dispose(); }; R.setRenderTarget(t); this.cam.layers.set(PLAIN); try { R.compileAsync(G, this.cam, scene).then(done, done); } finally { R.setRenderTarget(null); }
  }
  // Bikes and riders get their simple version as soon as they are there, long before the first water. One per picture.
  ready_(scene) { if (this.q !== 'mid') return; scene.traverse(o => { if (o.isSkinnedMesh && o.geometry.attributes.aCol && !COARSE.has(o.geometry)) coarse(o.geometry); }); }
  // How big the nearest of a group looks: its size over its distance.
  looks(o, eye) {
    const A = o.instanceMatrix.array, M = o.matrixWorld.elements, x = eye.x - M[12], z = eye.z - M[14]; let b = 1e12, j = 0; for (let i = 0, n = o.count * 16; i < n; i += 16) { const dx = A[i + 12] - x, dz = A[i + 14] - z, d = dx * dx + dz * dz; if (d < b) { b = d; j = i; } }
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere.radius * Math.hypot(A[j + 4], A[j + 5], A[j + 6]); return r < 0.7 || o.count > 900 ? 0 : r > 6 && o.count > 100 ? 1 : r / Math.sqrt(b + 1);      // a whole wood far away is one dark line in the water: it stays, unless it is thousands of trees
  }
  // Which things take part. far: metres from the eye. small: what looks smaller than this is left out: nobody knows a pebble, a flower or a far bush again in moving water.
  sort(scene, eye, far, small = 0) {
    let n = 0; const seen = { [PLAIN]: 0, [INST]: 0, [SKIN]: 0 }; this.skins = [];
    scene.traverseVisible(o => {
      if (!o.isMesh) return; const m = o.material, L = o.layers; L.disable(PLAIN); L.disable(INST); L.disable(SKIN); if (!m || Array.isArray(m) || !(L.mask & 1) || m.transparent || m.isShaderMaterial || m.colorWrite === false || m.name === 'grass' || m.name === 'cover' || m.name === 'sign') return;
      const a = o.geometry.attributes; let k; if (!a.normal) return;
      if (o.isSkinnedMesh) { if (!a.aCol || !a.uv) return; k = SKIN; this.skins.push(o); } else if (o.isInstancedMesh) { if (!o.count || !o.instanceColor || !a.color || small && this.looks(o, eye) < small) return; k = INST; }
      else { if (!a.color || a.color.itemSize !== 4) return; k = PLAIN; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere; _b.copy(s.center).applyMatrix4(o.matrixWorld); const R = s.radius * o.matrixWorld.getMaxScaleOnAxis(), D = _b.distanceTo(eye); if (D - R > far || R < small * 0.6 * D) return; if (_b.y + s.radius < this.level) return; }
      L.enable(k); seen[k]++; n++;
    }); this.seen = seen; return n;
  }
  // level: height of the water, or null when there is none to see.
  render(R, scene, camera, level, dt) {
    const Q = SET[this.q], A = U_MIRROR.uMirA.value; if (!Q || !this.ready || this.k < 0.4 || level === null) { this.show = Math.max(0, this.show - dt * 4); A.y = this.show; if (!this.show && this.rt) this.drop(); return; }
    const eye = camera.position; if (eye.y < level + 0.05) { A.y = 0; return; }
    const W = R.domElement.width, H = R.domElement.height, w = Math.max(32, Math.round(W * Q.size / 8) * 8), h = Math.max(32, Math.round(H * Q.size / 8) * 8);
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: this.type, depthBuffer: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); this.fresh = true; }
    if (Math.abs(level - this.level) > 0.02) { if (Math.abs(level - this.level) > 0.3) this.show = 0; this.level = level; this.fresh = true; } this.n++; const every = Q.every * (this.k < 0.75 ? 2 : 1), jump = this.root !== scene || Math.abs(this.ex - eye.x) + Math.abs(this.ez - eye.z) > 20; this.ex = eye.x; this.ez = eye.z; this.root = scene;
    if (!this.fresh && !jump && this.n % every) { this.show = Math.min(1, this.show + dt * 3); A.y = this.show; return; }
    // the eye, mirrored in the water; everything below the water is cut off
    const C = this.cam; _t.set(0, 0, -1).transformDirection(camera.matrixWorld).add(eye); _p.copy(eye); _p.y = 2 * level - _p.y; _t.y = 2 * level - _t.y; _u.set(0, 1, 0).transformDirection(camera.matrixWorld); _u.y = -_u.y; C.position.copy(_p); C.up.copy(_u); C.lookAt(_t); C.near = camera.near; C.far = camera.far; C.updateMatrixWorld(true); C.projectionMatrix.copy(camera.projectionMatrix);
    U_MIRROR.uMirM.value.multiplyMatrices(BIAS, C.projectionMatrix).multiply(C.matrixWorldInverse); _pl.setFromNormalAndCoplanarPoint(UP, _t.set(0, level - 0.02, 0)).applyMatrix4(C.matrixWorldInverse); _k.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    const E = C.projectionMatrix.elements; _q.set((Math.sign(_k.x) + E[8]) / E[0], (Math.sign(_k.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); _k.multiplyScalar(2 / _k.dot(_q)); E[2] = _k.x; E[6] = _k.y; E[10] = _k.z + 1; E[14] = _k.w; C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
    A.x = level; scene.updateMatrixWorld(); this.sort(scene, eye, Q.far, Q.small);
    const sh = R.shadowMap.autoUpdate, auto = R.autoClear, old = scene.overrideMaterial, bg = scene.background, a0 = R.getClearAlpha(), mw = scene.matrixWorldAutoUpdate; R.getClearColor(_c); R.shadowMap.autoUpdate = false; R.autoClear = false; scene.matrixWorldAutoUpdate = false; const c0 = R.info.render.calls;
    U_MIRROR.uMir.value = empty; try { R.setRenderTarget(this.rt); R.setClearColor(0, 0); R.clear(); const ks = [PLAIN, INST, SKIN].filter(k => this.seen[k]); this.rt.texture.generateMipmaps = false; if (Q.small) for (const o of this.skins) { o.fine = o.geometry; o.geometry = coarse(o.geometry); } ks.forEach((k, i) => { if (i === ks.length - 1) this.rt.texture.generateMipmaps = true; C.layers.set(k); scene.overrideMaterial = this.m[k]; R.render(scene, C); }); }
    finally { if (Q.small) for (const o of this.skins) { o.geometry = o.fine; o.fine = null; } scene.overrideMaterial = old; scene.background = bg; scene.matrixWorldAutoUpdate = mw; R.setClearColor(_c, a0); R.shadowMap.autoUpdate = sh; R.autoClear = auto; R.setRenderTarget(null); }
    this.calls = R.info.render.calls - c0; U_MIRROR.uMir.value = this.rt.texture; this.fresh = false; this.show = Math.min(1, this.show + dt * 3); A.y = this.show;
  }
}
