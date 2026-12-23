// Small mesh-building kit for the bike and rider: many simple shapes, each with one flat colour, merged into one mesh.
import * as THREE from 'three';

const _c = new THREE.Color();
export class Parts {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.bone = []; }
  // Add a geometry in one colour. opts: { m: Matrix4, flat: bool, shade: 0..1 darker towards the bottom }
  add(geo, color, opts = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (opts.m) g.applyMatrix4(opts.m);
    if (opts.flat || !g.attributes.normal) { g.deleteAttribute('normal'); g.computeVertexNormals(); }
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    _c.set(color);                                        // three converts the hex to linear
    for (let i = 0; i < p.length; i++) { this.pos.push(p[i]); this.nor.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) { this.col.push(_c.r, _c.g, _c.b); this.bone.push(opts.bone || 0); }
    return this;
  }
  // One mesh whose parts each follow their own bone (stiffly). bones: THREE.Bone[]
  skinned(material, bones) {
    const m0 = this.build(material), g = m0.geometry, n = this.bone.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = this.bone[i]; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, material); m.castShadow = true; m.frustumCulled = false; for (const b of bones) m.add(b);
    m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); return m;
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, material); m.castShadow = true; return m;
  }
}
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
// Matrix that puts something at a point, optionally turned (Euler) and scaled.
export function at(p, rx = 0, ry = 0, rz = 0, s = 1) {
  const sc = typeof s === 'number' ? v3(s, s, s) : v3(...s);
  return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), sc);
}
// A rod from a to b (radius r at a, r2 at b).
export function rod(a, b, r, r2 = r, seg = 8) {
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CylinderGeometry(r2, r, L, seg);
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), v3(1, 1, 1)));
  return g;
}
// A bent tube through points, with rounded corners.
export function tube(points, r, { closed = false, seg = 0, sides = 6, tension = 0.25 } = {}) {
  const c = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', tension);
  return new THREE.TubeGeometry(c, seg || points.length * 5, r, sides, closed);
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
export const cyl = (r, h, seg = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
// A flat outline in the side view (points [z, y]) given thickness across x, centred on x.
export function plate(pts, x, thick, bevel = 0) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 4 });
  // shape x -> world z, shape y -> world y, extrude -> world x  (a rotation that keeps faces outward)
  const m = new THREE.Matrix4().set(0, 0, -1, x + thick / 2 - bevel, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  g.applyMatrix4(m); return g;
}
// Rounded box
export function rbox(w, h, d, r) {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r * 0.6, bevelEnabled: true, bevelThickness: r * 0.6, bevelSize: r * 0.6, bevelOffset: -r * 0.6, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * r * 0.6) / 2); return g;
}

// Join geometries that share a picture (position, normal, uv) into one.
export function joinUv(list) {
  const pos = [], nor = [], uv = [], idx = []; let o = 0;
  for (const g of list) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + o); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
