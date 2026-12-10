  /* ---------- Marathon road (tracks): the fork at the end of the run-out, its sign gantry, and the lookups for the Marathon-only road ----------
     Built only for the Marathon version of a stage (ST.marathon, tracks/marathon-route.js), after everything else of the stage, so nothing
     of the stage itself moves. The run-in and the straight after the run-out are drawn with the stage road (buildRoad); this adds the fork:
     a wide junction (one road between the outer edges of the two branches, up to the split), the two branches, and the gantry over it. */
  let maraRoad = null;                         // every Marathon-only road point (run-in, run-out straight, fork, T arms), 1 m apart, in a grid
  function maraRoadBuild() {
    maraRoadIndex();
    world = maraWorld(world);
    buildForkRoad(); buildGantry();
    // anything solid that landed on the Marathon road (and is nearer to it than to the stage road) goes: the stage road keeps all of its own
    const hit = (x, z) => { const r = maraRoadAt(x, z); return !!r && r.d < half + 1.6 && r.d < terrain.distAt(x, z) - 0.5; };
    obstacles = obstacles.filter(o => o.bx === undefined ? !hit(o.x, o.z) : !(hit(o.ax, o.az) || hit(o.bx, o.bz) || hit((o.ax + o.bx) / 2, (o.az + o.bz) / 2)));
  }
  function maraRoadIndex() {
    maraRoad = null;
    if (!ST.marathon) return;
    const MH = 8, grid = new Map();
    const put = q => { const k = Math.floor(q.x / MH) * 92821 + Math.floor(q.z / MH); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(q); };
    const line = arr => {
      for (let i = 0; i + 1 < arr.length; i++) {
        const a = arr[i], b = arr[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
        for (let k = 0; k <= n; k++) { const t = k / n; put({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, surface: a.surface }); }
      }
    };
    if (track.lead.length) line(track.lead.concat([P[0]]));
    if (track.tail.length) line([P[P.length - 1]].concat(track.tail));
    for (const t of track.tees) line(t);
    if (track.fork) for (const b of track.fork.branches) line([track.fork.at].concat(b.pts));
    maraRoad = { grid, MH };
  }
  // the nearest Marathon-only road point within about 8 m: { d (m), y (road height), surface }, or null
  const maraHit = { d: 0, y: 0, surface: 'gravel' };
  function maraRoadAt(x, z) {
    if (!maraRoad) return null;
    const { grid, MH } = maraRoad, cx = Math.floor(x / MH), cz = Math.floor(z / MH);
    let best = 1e18, bq = null;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = grid.get((cx + a) * 92821 + cz + b); if (!l) continue;
      for (const q of l) { const dx = q.x - x, dz = q.z - z, d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bq = q; } }
    }
    if (!bq) return null;
    maraHit.d = Math.sqrt(best); maraHit.y = bq.y; maraHit.surface = bq.surface;
    return maraHit;
  }
  // Scenery keep-out (tracks/scenery.js, ctxBlocked): a spot within 8.6 m of the edge of the road a Marathon car drives on (the run-in
  // from where it arrives, the straight after the run-out, the fork) and nearer to it than to the stage road. A tree or rock there is
  // shrunk to nothing, like one on a run-in road, so nothing solid stands close to the Marathon road. Never true on a normal stage.
  let maraKeep = null;
  function maraKeepOut(x, z) {
    if (!ST.marathon) return false;
    if (!maraKeep || maraKeep.track !== track) {
      const lines = [], segs = [];
      if (stageIdx !== MARATHON.first && track.lead.length) lines.push(track.lead.filter(q => q.s >= MARATHON.arriveS - 12).concat([P[0]]));
      if (track.tail.length) lines.push([P[P.length - 1]].concat(track.tail));
      if (track.fork) for (const b of track.fork.branches) lines.push([track.fork.at].concat(b.pts));
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
        const a = l[i], b = l[i + 1]; segs.push([a.x, a.z, b.x - a.x, b.z - a.z]);
        x0 = Math.min(x0, a.x, b.x); x1 = Math.max(x1, a.x, b.x); z0 = Math.min(z0, a.z, b.z); z1 = Math.max(z1, a.z, b.z);
      }
      const R = half + 8.6 + 1;
      maraKeep = { track, segs, R, box: [x0 - R, x1 + R, z0 - R, z1 + R] };
    }
    const K = maraKeep, B = K.box;
    if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) return false;
    let best = 1e18;
    for (const [ax, az, dx, dz] of K.segs) {
      const L = dx * dx + dz * dz || 1e-9, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), ex = ax + dx * t - x, ez = az + dz * t - z;
      best = Math.min(best, ex * ex + ez * ez);
    }
    const d = Math.sqrt(best);
    return d < K.R && d < terrain.distAt(x, z) - 0.5;
  }
  // the car's world on a Marathon stage: the stage road as ever, and the Marathon-only road drives like road too (not grass)
  function maraWorld(w) {
    const stageSurface = w.surfaceAt;
    return Object.assign({}, w, {
      surfaceAt(x, z) {
        const sf = stageSurface(x, z);
        if (sf !== 'grass') return sf;
        const r = maraRoadAt(x, z);
        return r && r.d <= half ? r.surface : sf;
      },
    });
  }

  // the fork road: the junction (from the end of the run-out to the split: one wide road between the outer edges of both branches,
  // drawn over them), then each branch on its own. Same textures and materials as the stage road (so night lighting treats it the same).
  function buildForkRoad() {
    const F = track.fork; if (!F) return;
    const across = [-ROAD_EXT, -1, -0.7, -0.35, 0.35, 0.7, 1, ROAD_EXT], A = across.length, e = F.at;
    const strips = [];               // { pts: [{ x, z, th, w: half width, s, surface }], off: polygon offset (more negative = drawn over) }
    const own = q => ({ x: q.x, z: q.z, th: q.th, w: half, s: q.s, surface: q.surface });
    if (F.branches.length === 2) {
      const L = F.branches.find(b => b.side > 0), R = F.branches.find(b => b.side < 0), apron = [own(e)];
      for (let k = 0; k < L.pts.length && L.pts[k].u <= F.gore + 1; k++) {
        const a = L.pts[k], b = R.pts[k], [lx, lz] = sideXZ(a, -half), [rx, rz] = sideXZ(b, half);
        apron.push({ x: (lx + rx) / 2, z: (lz + rz) / 2, th: e.th, w: Math.hypot(rx - lx, rz - lz) / 2, s: a.s, surface: a.surface });
      }
      strips.push({ pts: apron, off: -3 });
      strips.push({ pts: L.pts.filter(q => q.u >= F.gore - 3).map(own), off: -2 });
      strips.push({ pts: R.pts.filter(q => q.u >= F.gore - 3).map(own), off: -2.3 });
    } else strips.push({ pts: [e].concat(F.branches[0].pts).map(own), off: -2 });
    for (const st of strips) {
      const n = st.pts.length, pos = new Float32Array(n * A * 3), col = new Float32Array(n * A * 3), uv = new Float32Array(n * A * 2), idx = [];
      st.pts.forEach((p, i) => {
        for (let j = 0; j < A; j++) {
          const k = i * A + j, [x, z] = sideXZ(p, across[j] * p.w), shade = Math.abs(across[j]) > 1 ? 0.92 : 1;
          uv[k * 2] = (across[j] + ROAD_EXT) / (2 * ROAD_EXT); uv[k * 2 + 1] = p.s / ROAD_TILE;
          pos[k * 3] = x; pos[k * 3 + 1] = terrain.heightAt(x, z) + 0.03; pos[k * 3 + 2] = z;
          col[k * 3] = shade; col[k * 3 + 1] = shade; col[k * 3 + 2] = shade;
        }
      });
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < A - 1; j++) { const a = i * A + j, b = a + 1, c = a + A, d = c + 1; idx.push(a, b, c, b, d, c); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, lit({ vertexColors: true, map: roadTex(st.pts[0].surface), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: st.off, polygonOffsetUnits: st.off }));
      m.receiveShadow = true; add(m);
    }
    // dashed centre line on tarmac, as on the stage road
    if (e.surface === 'tarmac') {
      const dashes = [];
      for (const b of F.branches) for (const q of b.pts) if (q.u >= (F.branches.length === 2 ? F.gore + 4 : 4) && Math.round(q.u) % 9 === 0) dashes.push(q);
      const dashGeo = new THREE.PlaneGeometry(0.16, 3); dashGeo.rotateX(-Math.PI / 2);
      instanced(dashGeo, lit({ color: 0xeeeadc, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), dashes,
        (o, p) => { o.position.set(p.x, terrain.heightAt(p.x, p.z) + 0.05, p.z); o.rotation.set(0, p.th, 0); o.scale.setScalar(1); }, { shadow: false });
    }
  }

  // one fork sign (blue direction board, arrow, stage code, stage name, start town) drawn at the canvas origin, 512 x 232
  function drawForkBoard(g, b) {
    const W = 512, H = 232, st = STAGES[b.to], town = (MARATHON.map[st.id] || {}).town || '', ar = b.side > 0 ? 'L' : b.side < 0 ? 'R' : 'S';
    g.fillStyle = '#1456a8'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f5f5f5'; g.lineWidth = 7; g.strokeRect(7, 7, W - 14, H - 14);
    // the arrow: a fat white chevron arrow on the side the branch goes (straight on: pointing up)
    const ax = ar === 'L' ? 70 : ar === 'R' ? W - 70 : W / 2, ay = ar === 'S' ? 62 : H / 2;
    g.save(); g.translate(ax, ay); g.rotate(ar === 'L' ? Math.PI : ar === 'R' ? 0 : -Math.PI / 2);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(44, 0); g.lineTo(2, -40); g.lineTo(2, -16); g.lineTo(-42, -16); g.lineTo(-42, 16); g.lineTo(2, 16); g.lineTo(2, 40); g.closePath(); g.fill();
    g.restore();
    const tx = ar === 'L' ? 300 : ar === 'R' ? 212 : W / 2, top = ar === 'S' ? 116 : 52;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd21f'; g.font = '800 42px "Saira Condensed", "Arial Narrow", sans-serif'; g.fillText(st.code, tx, top);
    g.fillStyle = '#fff'; g.font = '800 50px "Saira Condensed", "Arial Narrow", sans-serif';
    const name = st.name.toUpperCase(), maxW = ar === 'S' ? 460 : 360;
    const sc = Math.min(1, maxW / g.measureText(name).width);
    g.save(); g.translate(tx, top + (ar === 'S' ? 46 : 58)); g.scale(sc, 1); g.fillText(name, 0, 0); g.restore();
    if (ar !== 'S') { g.font = '700 36px "Saira Condensed", "Arial Narrow", sans-serif'; g.fillStyle = '#d8e6ff'; g.fillText(town, tx, top + 112); }
    else { g.font = '700 32px "Saira Condensed", "Arial Narrow", sans-serif'; g.fillStyle = '#d8e6ff'; g.fillText(town, tx, top + 88); }
  }
  // the gantry over the road just past the end of the run-out: two posts, a beam, one board per branch over its half of the road.
  // One unlit mesh (an atlas with a white corner for the plain colours). The posts stand 4.6 m off the road and give like the run-out fences.
  function buildGantry() {
    const F = track.fork; if (!F) return;
    const e = F.at, two = F.branches.length === 2, U = 5, fx = Math.sin(e.th), fz = Math.cos(e.th), rx = -fz, rz = fx;
    const ox = e.x + fx * U, oz = e.z + fz * U, span = half + 4.6, by0 = 4.3, bh = two ? 2.3 : 2.5, bw = two ? bh * 512 / 232 : bh * 512 / 232;
    const gy = terrain.heightAt(ox, oz);                                   // the road under the middle of the gantry: boards 4.3 m over it
    const W = (l, y, f) => [ox + rx * l + fx * f, gy + y, oz + rz * l + fz * f];     // l: m to the right, y: up, f: m along the road
    const gb = geoBuilder(), WH = [0.99, 0.004];
    const box = (l0, l1, y0, y1, f0, f1, c) => {
      const v = (l, y, f) => gb.v(...W(l, y, f), WH[0], WH[1], c);
      const N = (nl, ny, nf) => [rx * nl + fx * nf, ny, rz * nl + fz * nf];
      gb.quad(v(l0, y0, f0), v(l1, y0, f0), v(l1, y1, f0), v(l0, y1, f0), N(0, 0, -1)); gb.quad(v(l0, y0, f1), v(l1, y0, f1), v(l1, y1, f1), v(l0, y1, f1), N(0, 0, 1));
      gb.quad(v(l0, y0, f0), v(l0, y0, f1), v(l0, y1, f1), v(l0, y1, f0), N(-1, 0, 0)); gb.quad(v(l1, y0, f0), v(l1, y0, f1), v(l1, y1, f1), v(l1, y1, f0), N(1, 0, 0));
      gb.quad(v(l0, y1, f0), v(l1, y1, f0), v(l1, y1, f1), v(l0, y1, f1), N(0, 1, 0));
    };
    const grey = [0.55, 0.57, 0.6], dark = [0.2, 0.22, 0.26], top = by0 + bh + 0.25;
    for (const sd of [-1, 1]) {
      const foot = Math.min(0, terrain.heightAt(ox + rx * sd * span, oz + rz * sd * span) - gy) - 0.4;   // down to the ground beside the road (a drop: a long post)
      box(sd * span - 0.16, sd * span + 0.16, foot, top + 0.35, -0.16, 0.16, grey);                  // posts
      obstacles.push({ x: W(sd * span, 0, 0)[0], z: W(sd * span, 0, 0)[2], r: 0.25, mu: 0.2 });      // soft, like the run-out fences
    }
    box(-span - 0.2, span + 0.2, top, top + 0.35, -0.2, 0.2, grey);                                  // beam
    box(-span, span, by0 - 0.12, by0, -0.1, 0.1, dark);                                              // lower rail
    // boards, facing the driver, each with a dark back
    const boards = two ? F.branches.slice().sort((a, b) => b.side - a.side) : F.branches;           // left branch's board on the left
    const centres = two ? [-(bw / 2 + 0.15), bw / 2 + 0.15] : [0];
    const AH = 512;
    boards.forEach((b, k) => {
      const c = centres[k], l0 = c - bw / 2, l1 = c + bw / 2, v0 = 1 - (k * 240 + 232) / AH, v1 = 1 - (k * 240) / AH, f = -0.24;
      const q = (l, y, u, vv) => gb.v(...W(l, y, f), u, vv);
      gb.quad(q(l0, by0, 0, v0), q(l1, by0, 1, v0), q(l1, by0 + bh, 1, v1), q(l0, by0 + bh, 0, v1), [-fx, 0, -fz]);
      box(l0, l1, by0, by0 + bh, f + 0.05, f + 0.14, dark);
      if (ST.look.night) for (const ll of [l0 + 0.6, l1 - 0.6]) { const p = W(ll, by0 + bh + 0.18, f - 0.25); glowSpots.push({ x: p[0], y: p[1], z: p[2], c: 0xfff2d0, size: 1.1 }); }
    });
    const atlas = canvasTex(512, AH, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 512, AH); boards.forEach((b, k) => { g.save(); g.translate(0, k * 240); drawForkBoard(g, b); g.restore(); }); });
    const mesh = new THREE.Mesh(gb.build(), new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, fog: true }));
    add(mesh);
  }
