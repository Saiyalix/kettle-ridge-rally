// What the water mirrors: a second, smaller picture of the world near by, seen from below the water. Simple light, no relief, no grass, no dust: ripples blur
// it anyway. Only made while water is in view and close; mid makes one every second picture and only of what is near. Owner: sound (water).
//   mirror.render(renderer, scene, camera, level, now)      MIRROR: the part for shaders (mirrorAt), U_MIRROR its values
import * as THREE from 'three';
import { S, LIB, SHADE } from './soft.js';

const PLAIN = 8, INST = 9, SKIN = 10, SET = { high: { size: 0.5, far: 210, every: 1 }, mid: { size: 0.3, far: 75, every: 2 } };
const empty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); empty.needsUpdate = true;
// uMirM: from the drawing space to the picture. uMirA: height of the water it was made for, how much it counts, blur, -
export const U_MIRROR = { uMir: { value: empty }, uMirM: { value: new THREE.Matrix4() }, uMirA: { value: new THREE.Vector4(-1e4, 0, 0, 0) } };
export const MIRROR = /* glsl */`
uniform sampler2D uMir; uniform mat4 uMirM; uniform vec4 uMirA;
// w: the place, n: slope of the water (x, z), lod: how blurred. rgb already times a; a = 0 where the sky is mirrored.
vec4 mirrorAt(vec3 w, vec2 n, float lod) {
  float on = uMirA.y * smoothstep(0.32, 0.18, abs(w.y - uMirA.x)); if (on < 0.004) return vec4(0.0);
  vec4 p = uMirM * vec4(w.x + n.x, w.y, w.z + n.y, 1.0); vec2 u = p.xy / p.w, s = vec2(0.0, 0.0035 * (1.0 + lod)); lod += uMirA.z;
  #if LEVEL > 1
    vec4 c = textureLod(uMir, u, lod) * 0.4 + (textureLod(uMir, u + s, lod) + textureLod(uMir, u - s, lod)) * 0.3;      // smeared up and down, as water does
  #else
    vec4 c = textureLod(uMir, u, lod);
  #endif
  return c * on;
}`;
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

export class Mirror {
  constructor() {
    this.q = 'high'; this.k = 1; this.show = 0; this.n = 0; this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = true; this.m = null; this.rt = null; this.ready = false; this.level = -1e4; this.calls = 0;
  }
  setQuality(q) { if (q === this.q) return; this.q = q; this.drop(); }
  drop() { this.rt?.dispose(); this.rt = null; this.show = 0; this.fresh = true; U_MIRROR.uMir.value = empty; U_MIRROR.uMirA.value.y = 0; }
  build(R) {
    const mk = kind => new THREE.ShaderMaterial({ name: 'mirror ' + kind, vertexShader: VS(kind), fragmentShader: FS(kind), toneMapped: false, side: THREE.DoubleSide, uniforms: { ...S, uMirA: U_MIRROR.uMirA, uInk: { value: empty }, uJacket: { value: new THREE.Color(0.2, 0.1, 0.1) }, uLamp: { value: new THREE.Vector4() } }, defines: { LEVEL: 1 } });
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
  // Which things take part. far: metres from the eye.
  sort(scene, eye, far) {
    let n = 0; const seen = { [PLAIN]: 0, [INST]: 0, [SKIN]: 0 };
    scene.traverseVisible(o => {
      if (!o.isMesh) return; const m = o.material, L = o.layers; L.disable(PLAIN); L.disable(INST); L.disable(SKIN); if (!m || Array.isArray(m) || !(L.mask & 1) || m.transparent || m.isShaderMaterial || m.colorWrite === false || m.name === 'grass' || m.name === 'cover' || m.name === 'sign') return;
      const a = o.geometry.attributes; let k; if (!a.normal) return;
      if (o.isSkinnedMesh) { if (!a.aCol || !a.uv) return; k = SKIN; } else if (o.isInstancedMesh) { if (!o.count || !o.instanceColor || !a.color) return; k = INST; }
      else { if (!a.color || a.color.itemSize !== 4) return; k = PLAIN; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere; _b.copy(s.center).applyMatrix4(o.matrixWorld); if (_b.distanceTo(eye) - s.radius * o.matrixWorld.getMaxScaleOnAxis() > far) return; if (_b.y + s.radius < this.level) return; }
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
    A.x = level; scene.updateMatrixWorld(); this.sort(scene, eye, Q.far);
    const sh = R.shadowMap.autoUpdate, auto = R.autoClear, old = scene.overrideMaterial, bg = scene.background, a0 = R.getClearAlpha(), mw = scene.matrixWorldAutoUpdate; R.getClearColor(_c); R.shadowMap.autoUpdate = false; R.autoClear = false; scene.matrixWorldAutoUpdate = false; const c0 = R.info.render.calls;
    U_MIRROR.uMir.value = empty; try { R.setRenderTarget(this.rt); R.setClearColor(0, 0); R.clear(); const ks = [PLAIN, INST, SKIN].filter(k => this.seen[k]); this.rt.texture.generateMipmaps = false; ks.forEach((k, i) => { if (i === ks.length - 1) this.rt.texture.generateMipmaps = true; C.layers.set(k); scene.overrideMaterial = this.m[k]; R.render(scene, C); }); }
    finally { scene.overrideMaterial = old; scene.background = bg; scene.matrixWorldAutoUpdate = mw; R.setClearColor(_c, a0); R.shadowMap.autoUpdate = sh; R.autoClear = auto; R.setRenderTarget(null); }
    this.calls = R.info.render.calls - c0; U_MIRROR.uMir.value = this.rt.texture; this.fresh = false; this.show = Math.min(1, this.show + dt * 3); A.y = this.show;
  }
}
