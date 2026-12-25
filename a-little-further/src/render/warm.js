// Warming up while the start picture is still on the screen: everything that would be seen (or built) for the first time during a ride is
// done once here, one small piece per frame, so the first stop, the first lake or the first signpost doesn't make the game stutter.
import * as THREE from 'three';
import { SOFT } from './light.js';
import { Place } from './places.js';
import { makeForkSign } from './sign.js';
import { BIKES } from '../core/bikes.js';

const STOP = kind => ({ kind, name: 'Café Halfway', x: 0, y: -900, z: 0, heading: 0 }), ROAD = { region: 'meadow', road: 'gravel', length: 1500, stop: 'cafe', stopName: 'Café Halfway', weather: 'rain' };
// The relief of all surfaces, a few layers per frame; also after the graphics card lost everything.
export const reliefJobs = view => { const r = view.detail.jobs(), jobs = []; for (let i = 0; i < r.length; i += 4) jobs.push(() => { for (const j of r.slice(i, i + 4)) j(); if (i + 4 >= r.length) view.reliefDone(); }); return jobs; };
// A list of small jobs. `keep` (a group near the camera, drawn once, then hidden) keeps its materials alive so nothing has to be prepared twice.
export function warmJobs(view) {
  const M = view.M, keep = new THREE.Group(), jobs = [], g = new THREE.BufferGeometry(), A = (n, s, f = 0) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * s).fill(f), s)); keep.name = 'warm'; keep.visible = false; view.scene.add(keep);
  A('position', 3); A('normal', 3, 0.5); A('uv', 2); A('color', 4, 1); A('aP', 4, 1); const bare = g.clone(); bare.deleteAttribute('normal');      // with or without normals counts as another shader, so a stand-in copies that from the real thing (particles and water mostly have none)
  const plain = m => { let k = null; view.scene.traverse(o => { if (k === null && o.material === m && o.geometry) k = !o.geometry.attributes.normal; }); return k ?? !!m.isShaderMaterial; };
  const put = (m, sh, soft) => { if (!m) return; const q = new THREE.Mesh(plain(m) ? bare : g, m); q.frustumCulled = false; q.receiveShadow = !!sh; if (soft) q.layers.set(SOFT); keep.add(q); };       // a triangle without size
  jobs.push(...reliefJobs(view));
  jobs.push(() => { put(M.water, false, true); put(M.puddle, false, true); put(view.fx.mat, false, true); for (const k in view.weather.items) { const w = view.weather.items[k]; put(w.material, false, w.layers.mask !== 1); } for (const k of ['flock', 'flies', 'plane']) { const w = view.life[k]; if (w) put(w.material, false, w.layers.mask !== 1); } put(M.patch, true); put(M.glow); put(view.marks.mat, true); put(view.wind.mesh.material, false, view.wind.mesh.layers.mask !== 1); put(view.lh.material); put(M.solid, true); keep.children[keep.children.length - 1].castShadow = true; });
  for (const k of ['cafe', 'fuel', 'garage', 'market', 'camp', 'view']) jobs.push(() => { const p = new Place(STOP(k), 'meadow', M); if (k !== 'cafe') { p.dispose(); return; } p.group.traverse(o => { o.frustumCulled = false; }); p.group.scale.setScalar(1e-4); keep.add(p.group); });
  jobs.push(() => { const s = makeForkSign({ x: 0, y: -900, z: 0, heading: 0, left: ROAD, right: ROAD }, M); s.group.traverse(o => { o.frustumCulled = false; }); s.group.scale.setScalar(1e-4); keep.add(s.group); });
  const W = { jobs, total: 0, step: 0, ok: false, rest: [] };
  jobs.push(() => { for (const k of ['ground', 'road', 'plant', 'grass', 'cover']) { if (!M[k]) continue; put(M[k], true); if (k === 'ground' || k === 'road') continue; const q = keep.children.pop(), i = new THREE.InstancedMesh(g, M[k], 1); i.setColorAt(0, new THREE.Color(1, 1, 1)); i.frustumCulled = false; i.receiveShadow = true; i.castShadow = k === 'plant'; q.parent = null; keep.add(i); } });
  jobs.push(() => { const A = view.actors; if (!A.walk || !A.walkShade) return; const i = new THREE.InstancedMesh(g, A.walk, 1); i.setColorAt(0, new THREE.Color(1, 1, 1)); i.customDepthMaterial = A.walkShade; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; keep.add(i); });      // people and animals that walk, and their shadow
  for (const b of BIKES) for (let i = 0; i < 4; i++) jobs.push(() => { if (b.id !== view.bikeId && !view.bikeReady(b.id)) view.build_(b.id, view.lv); });      // the other bike, so choosing never waits
  W.total = jobs.length;
  // When the small jobs are done: the graphics card gets all shaders in one go and makes them side by side, while the road is being built. step 0 jobs, 1 shaders, 3 the title can be shown.
  W.compile = () => { W.step = 1; const go = () => { W.ok = true; }; view.precompile_().then(go, go); };
  // (three makes the shadow shaders for the lights of the picture before. The first picture has none before it, so it hears about the lights here, or they are all made twice.
  // Not on high: there the picture before is the soft layer, without lights, just like now.)
  W.open = () => { W.step = 3; if (view.lv !== 'high') view.renderer.compile(new THREE.Object3D(), view.camera, view.scene);
    // What the title doesn't show is drawn once behind it, one thing per picture and without size, so no picture takes long and nothing is new later on.
    // Whatever is still hidden (halos, beams, birds) gets a stand-in here too, unless its material has one.
    { const has = new Set(), key = o => o.material.uuid + !!o.isInstancedMesh + !!o.instanceColor + !!o.receiveShadow; keep.traverse(o => { if (o.material) has.add(key(o)); });
      const look = (o, on) => { if (o === keep) return; on = on && o.visible; if ((o.isMesh || o.isPoints) && !o.isSkinnedMesh && !Array.isArray(o.material) && (!on || o.count === 0) && !has.has(key(o))) { has.add(key(o)); const q = o.geometry.attributes.normal ? g : bare, i = o.isInstancedMesh ? new THREE.InstancedMesh(q, o.material, 1) : o.isPoints ? new THREE.Points(q, o.material) : new THREE.Mesh(q, o.material); if (o.instanceColor) i.setColorAt(0, new THREE.Color(1, 1, 1)); i.receiveShadow = o.receiveShadow; i.frustumCulled = false; i.layers.mask = o.layers.mask; keep.add(i); } for (const c of o.children) look(c, on); }; look(view.scene, true); }
    const all = [...keep.children]; for (const o of all) { o.visible = !!o.castShadow; W.rest.push(() => { keep.visible = o.visible = true; }); } keep.visible = W.first = true;      // the first picture takes the shadow shaders along: there are only a few, and they can't be prepared any other way
    // The picture in the water (mirror.js) sees no lights, and the shadows drawn right after it are other shaders again: make those here too.
    if (view.lv !== 'low') W.rest.push(() => { const R = view.renderer, t = new THREE.WebGLRenderTarget(4, 4), c = new THREE.PerspectiveCamera(), sh = R.shadowMap.autoUpdate; c.layers.set(31); keep.visible = true; for (const o of all) o.visible = !!o.castShadow; R.shadowMap.autoUpdate = false; R.setRenderTarget(t); R.render(view.scene, c); R.setRenderTarget(null); R.shadowMap.autoUpdate = sh; t.dispose(); });
    if (view.lv === 'high') W.rest.push(() => { keep.visible = true; for (const o of all) o.visible = !!o.castShadow; view.renderer.compile(new THREE.Object3D(), view.camera, view.scene); });      // and there now and then the picture before did see the lights
    W.rest.push(() => { view.post.all = true; }); W.hide = () => { W.first = false; for (const o of all) o.visible = false; keep.visible = view.post.all = false; }; };
  return W;
}
