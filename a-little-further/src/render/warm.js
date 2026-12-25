// Warming up while the start picture is still on the screen: everything that would be seen (or built) for the first time during a ride is
// done once here, one small piece per frame, so the first stop, the first lake or the first signpost doesn't make the game stutter.
import * as THREE from 'three';
import { Place } from './places.js';
import { makeForkSign } from './sign.js';

const STOP = kind => ({ kind, name: 'Café Halfway', x: 0, y: -900, z: 0, heading: 0 }), ROAD = { region: 'meadow', road: 'gravel', length: 1500, stop: 'cafe', stopName: 'Café Halfway', weather: 'rain' };
// The relief of all surfaces, a few layers per frame; also after the graphics card lost everything.
export const reliefJobs = view => { const r = view.detail.jobs(), jobs = []; for (let i = 0; i < r.length; i += 4) jobs.push(() => { for (const j of r.slice(i, i + 4)) j(); if (i + 4 >= r.length) view.reliefDone(); }); return jobs; };
// A list of small jobs. `keep` (a group near the camera, drawn once, then hidden) keeps its materials alive so nothing has to be prepared twice.
export function warmJobs(view) {
  const M = view.M, keep = new THREE.Group(), jobs = [], g = new THREE.BufferGeometry(), A = (n, s, f = 0) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * s).fill(f), s)); keep.name = 'warm'; keep.visible = false; view.scene.add(keep);
  A('position', 3); A('normal', 3, 0.5); A('uv', 2); A('color', 4, 1); A('aP', 4, 1); const put = (m, sh) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.receiveShadow = !!sh; keep.add(q); };       // a triangle without size
  jobs.push(...reliefJobs(view));
  jobs.push(() => { put(M.water); put(M.puddle); put(M.patch, true); put(M.glow); put(view.marks.mat, true); put(view.wind.mesh.material); put(view.lh.material); put(M.solid, true); });
  for (const k of ['cafe', 'fuel', 'garage', 'market', 'camp', 'view']) jobs.push(() => { const p = new Place(STOP(k), 'meadow', M); if (k !== 'cafe') { p.dispose(); return; } p.group.traverse(o => { o.frustumCulled = false; }); p.group.scale.setScalar(1e-4); keep.add(p.group); });
  jobs.push(() => { const s = makeForkSign({ x: 0, y: -900, z: 0, heading: 0, left: ROAD, right: ROAD }, M); s.group.traverse(o => { o.frustumCulled = false; }); s.group.scale.setScalar(1e-4); keep.add(s.group); });
  jobs.push(() => { keep.visible = true; view.warmed = view.drawn; });                                   // drawn once, together with the first real picture
  return { jobs, total: jobs.length, done: () => { keep.visible = false; } };
}
