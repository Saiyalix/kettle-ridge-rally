  /* ---------- Marathon (game mode): the five race stages back to back on one clock ----------
     Leg 1 is SS1 with SS1's own start clock. The finish line of legs 1-4 adds time and the run-out goes on to a fork
     (tracks/marathon-route.js, tracks/marathon-road.js): the side you are on when you pass the split is your next stage.
     A few metres on, dust covers the screen (ui/marathon-hud.js), the next stage is built under it a few pieces per frame, and
     you come out on its run-in at the speed you went in, with the clock still running. While you drive a leg, the road and ground
     of both possible next stages are made ahead a little per frame, so the swap itself is short. Finishing leg 5 ends the Marathon. */
  let mara = null;
  // { leg (1-5), route: [stage index per leg], legTimes: [s], legT0: raceTime when this leg began (at the previous finish line), fork: marathonFork of this stage,
  //   phase: 'stage' (on the stage) | 'runout' (past the finish, before the split) | 'locked' (choice made) | 'swap' (screen covered) | 'done',
  //   choice: branch index, next: stage index, pre: { [stage index]: { st, key, gen, data } } next stages made ahead, u / lat: car vs the split (m), carry: m/s into the swap }
  let maraFontOk = false; fontReady.then(() => { maraFontOk = true; });
  let maraSwapIt = null, maraSwapLong = 0;        // the swap in progress (build steps), its longest frame (ms, for the debug overlay and the tests)
  const maraKey = (i, fork) => 'm' + i + (fork ? ':' + fork.branches.map(b => b.to).join(',') : '');
  // the Marathon build of stage i on leg `leg` after the stages in `done`: { st, key }
  function maraSpec(i, done, leg) {
    const fork = leg < MARATHON.legs ? marathonFork(i, done.concat(i)) : null;
    return { st: marathonStage(i, fork), key: maraKey(i, fork), fork };
  }
  // leave the Marathon (core/game-flow.js, goMenu): a swap cut short (it never is from the game itself: no pause while it runs) gives the stage back to the menu
  function maraStop() {
    if (maraSwapIt) { maraSwapIt.return(); maraSwapIt = null; loading = false; }
    mara = null;
  }
  function maraNew() {
    return { leg: 1, route: [MARATHON.first], legTimes: [], legT0: 0, fork: null, phase: 'stage', choice: -1, next: -1, pre: {}, u: -1e9, lat: 0, carry: 0, coverT: 0, veilT: 0, veilHold: 0 };
  }
  function startMarathon() {
    if (loading) return;
    champ = null; mara = maraNew();
    const spec = maraSpec(MARATHON.first, [], 1);
    mara.fork = spec.fork;
    maraHud(true);
    if (stageIdx === MARATHON.first && stageMara && stageMara.key === spec.key) { startStage(null); return; }
    fadeEl.classList.add('on');
    loadStage(MARATHON.first, spec).then(() => { fadeEl.classList.remove('on'); if (mara) startStage(null); });
  }
  // Restart (pause menu, Backspace, the finish screen): back to SS1 with a fresh clock; SS1 is rebuilt only if another stage is loaded
  function restartMarathon() {
    if (loading) return;
    $('pauseMenu').hidden = true; pausedFrom = null; $('finishScreen').hidden = true;
    maraVeil(false, true);
    const keep = mara; mara = maraNew();
    const spec = maraSpec(MARATHON.first, [], 1);
    mara.fork = spec.fork;
    maraHud(true);
    if (stageIdx === MARATHON.first && stageMara && stageMara.key === spec.key) { startStage(null); countdown = 2.6; return; }
    state = 'finished'; void keep;            // still while SS1 is rebuilt (nothing drives, nothing counts)
    fadeEl.classList.add('on');
    loadStage(MARATHON.first, spec).then(() => { fadeEl.classList.remove('on'); if (mara) { startStage(null); countdown = 2.6; } });
  }
  // the finish line of the current leg (tracks/checkpoints.js)
  function maraFinishLine() {
    if (mara.phase !== 'stage') return;
    const t = raceTime - mara.legT0;
    mara.legTimes.push(t);
    if (!track.fork) { finishMarathon(); return; }
    mara.phase = 'runout'; mara.legT0 = raceTime;
    timeLeft += MARATHON.legBonus;
    cue.checkpoint();
    banner('EXTENDED TIME  +' + MARATHON.legBonus, 'ext', 2.8); elBannerSub(`Leg ${mara.leg} done in ${fmtTime(t)}  ·  pick your road`);
    say('Extended time. ' + maraForkWords(), true);
  }
  // after every physics step (handling/physics-step.js): past the finish, find the split and the side the car is on; then start the swap
  function maraStep() {
    if (state !== 'running' || (mara.phase !== 'runout' && mara.phase !== 'locked') || !track.fork) return;
    const F = track.fork, e = F.at, fx = Math.sin(e.th), fz = Math.cos(e.th), dx = car.pos.x - e.x, dz = car.pos.z - e.z;
    mara.u = dx * fx + dz * fz; mara.lat = -dx * fz + dz * fx;            // u: m past the end of the run-out straight; lat: m right of its centre line
    if (mara.phase === 'runout' && mara.u >= F.lockU) {
      const B = F.branches;
      let k = 0;
      if (B.length === 2) k = Math.abs(mara.lat) < MARATHON.deadBand ? B.findIndex(b => b.to === mara.fork.def) : B.findIndex(b => (mara.lat < 0) === (b.side > 0));
      mara.choice = k; mara.next = B[k].to; mara.phase = 'locked';
      maraLocked();
    }
    if (mara.phase === 'locked' && mara.u >= F.lockU + MARATHON.fadeAfter) {
      mara.phase = 'swap'; mara.carry = Math.max(0, car.vForward); mara.coverT = 0; mara.veilT = 0.3;
      maraVeil(true);
    }
  }
  // the road and ground of the next stages, made ahead a little per frame while you drive (both fork choices; after the split only yours)
  function* stageDataSteps(st) {
    const tr = buildTrack(st); yield;
    const te = yield* terrainSteps(tr, st);
    return { track: tr, terrain: te, world: makeWorld(tr, te, st) };
  }
  function maraPrepJob(i) {
    let job = mara.pre[i];
    if (!job) { const sp = maraSpec(i, mara.route, mara.leg + 1); job = mara.pre[i] = { st: sp.st, key: sp.key, fork: sp.fork, gen: stageDataSteps(sp.st), data: null }; }
    return job;
  }
  function maraPrep(budgetMs) {
    if (!mara.fork || mara.phase === 'swap' || mara.phase === 'done') return;
    const list = mara.phase === 'locked' ? [mara.next] : [mara.fork.def].concat(mara.fork.branches.map(b => b.to).filter(i => i !== mara.fork.def));
    const t0 = performance.now();
    for (const i of list) {
      const job = maraPrepJob(i);
      while (!job.data) {
        if (performance.now() - t0 >= budgetMs) return;
        const r = job.gen.next(); if (r.done) { job.data = r.value; job.gen = null; }
      }
    }
  }
  // once per frame (core/main-loop.js), before the physics: true while the stage swap holds the game (nothing else runs that frame)
  function maraFrame(dt) {
    if (!mara) return false;
    if (mara.phase === 'swap') {
      if (mara.veilT > 0) { mara.veilT -= dt; return false; }          // the dust is still coming in: keep driving
      const a = Math.min(dt, MARATHON.coverMax - mara.coverT);          // the clock runs on under the cover, at most coverMax s in all
      if (a > 0) { mara.coverT += a; raceTime += a; timeLeft = Math.max(0.05, timeLeft - a); }
      maraSwapFrame();
      maraHudFrame(dt);
      return true;
    }
    if (mara.veilHold > 0 && --mara.veilHold === 0) maraArrived();
    if (state === 'running' && mara.fork) maraPrep(quality === 'low' ? 1.5 : 2.5);
    return false;
  }
  // a few build steps per frame under the cover (about 24 ms of work, then the frame ends; a step that sends work to the graphics card ends it too)
  function maraSwapFrame() {
    const t0 = performance.now();
    if (!maraSwapIt) {
      if (STAGES[mara.next].theme === 'japan' && !maraFontOk) return;
      const job = maraPrepJob(mara.next), spec = { st: job.st, key: job.key };
      maraSwapLong = 0; loading = true;
      maraSwapIt = (function* () {
        if (!job.data) { while (job.gen) { const r = job.gen.next(); if (r.done) { job.data = r.value; job.gen = null; } else yield; } }
        spec.data = job.data;
        yield* stageSteps(mara.next, spec);
        mara.forkNext = job.fork; maraPlace(); yield;
        yield* maraWarm();
      })();
    }
    let r;
    do r = maraSwapIt.next(); while (!r.done && r.value !== 'frame' && performance.now() - t0 < 24);
    maraSwapLong = Math.max(maraSwapLong, performance.now() - t0);
    if (r.done) { maraSwapIt = null; loading = false; mara.phase = 'stage'; mara.veilHold = 2; }      // the dust lifts two frames later
  }
  // the new stage's shaders and its geometry go to the graphics card while the dust still covers the screen: the shaders first (in the
  // background where the browser can), then the stage is drawn into a small hidden picture, a third of it per frame. The first frame drawn
  // after the swap then has little new to send (otherwise it would all land in that one frame: art/post-process.js, prewarm).
  let maraWarmRT = null;
  function* maraWarm() {
    let ready = false;
    renderer.setRenderTarget(rtColor); renderer.compileAsync(scene, camera).then(() => { ready = true; }, () => { ready = true; }); renderer.setRenderTarget(null);
    prewarmFor = stageGroup; prewarmQ = quality;                         // done here (no rival is shown in a Marathon, so none is dressed)
    const t0 = performance.now(); while (!ready && performance.now() - t0 < 1500) yield 'frame';
    if (!maraWarmRT || maraWarmRT.samples !== rtColor.samples) { if (maraWarmRT) maraWarmRT.dispose(); maraWarmRT = new THREE.WebGLRenderTarget(64, 32, { type: rtColor.texture.type, samples: rtColor.samples }); }   // same kind of picture as the real one (the graphics card prepares its programs for that)
    if (envDirty && envPM && quality === 'high') { envPMREM(); yield 'frame'; }    // the car paint's reflection of the new sky (art/post-process.js does it in the first frame otherwise)
    updateViewPose(1); updateCamera(1 / 60);                               // the camera where the first frame will see from
    const kids = stageGroup.children.slice(), vis = kids.map(o => o.visible), B = Math.ceil(kids.length / 3);
    try {
      for (let k = 0; k < kids.length; k += B) {
        kids.forEach((o, j) => { o.visible = vis[j] && j >= k && j < k + B; });
        renderer.setRenderTarget(maraWarmRT); renderer.render(scene, camera); renderer.setRenderTarget(null);
        yield 'frame';
      }
    } finally { kids.forEach((o, j) => { o.visible = vis[j]; }); }
  }
  // the new stage is built: the car comes out on its run-in at speed, the clock still running (still under the cover: maraSwapFrame ends the swap)
  function maraPlace() {
    mara.leg++; mara.route.push(stageIdx); mara.fork = mara.forkNext; mara.choice = -1; mara.next = -1; mara.pre = {}; mara.u = -1e9;
    const p = sampleV(MARATHON.arriveS), v = clamp(mara.carry, MARATHON.arriveKmh[0] / 3.6, MARATHON.arriveKmh[1] / 3.6);
    car.reset(p.x, terrain.heightAt(p.x, p.z) + 0.75, p.z, p.th);
    car.vel.set(Math.sin(p.th) * v, 0, Math.cos(p.th) * v); for (const w of car.wheels) w.omega = v / CONFIG.wheels.radius;
    progIdx = 0; fallTimer = 0; stuckTimer = 0; lastGoodS = startS; rescueAt = null;
    camInit = false; rallyDir.set(Math.sin(p.th), 0, Math.cos(p.th));
    nextCp = 0; splits = []; lastCpS = 0; lastNote = null; lastWarn = 99; renderSplits();
    rec = []; recTick = 0;                                                // the replay keeps the latest leg
    $('stageLbl').textContent = ST.code + ' · ' + ST.name;
    computeCurvature(); setupRivals(null);
    for (let k = 0; k < 24; k++) physicsStep();                           // settle the suspension at speed, still under the cover
    acc = 0;
  }
  function maraArrived() {
    maraVeil(false);
    banner(`LEG ${mara.leg} / ${MARATHON.legs}`, 'ext', 2.8); elBannerSub(`${ST.code} ${ST.name}  ·  ${(MARATHON.map[ST.id] || {}).town || ''}`);
    say(ST.name + '.', true);
  }
  function finishMarathon() {
    state = 'finished'; mara.phase = 'done';
    const total = raceTime, key = 'rallyMarathon_' + CONFIG.cars[CONFIG.carIndex].id;
    let prev = null; try { prev = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { /* storage unavailable */ }
    if (prev && typeof prev.time !== 'number') prev = null;
    const isBest = !prev || total < prev.time;
    if (isBest) try { localStorage.setItem(key, JSON.stringify({ time: total, route: mara.route.map(i => STAGES[i].id), legs: mara.legTimes })); } catch (e) { /* storage unavailable */ }
    mara.result = { total, prev, isBest };
    banner('GOAL!', 'goal', 2.6); elBannerSub(`Marathon complete  ·  ${fmtTime(total)}`);
    cue.goal(); say('Goal! Marathon complete!', true);
    setTimeout(() => { if (state === 'finished' && mara && mara.phase === 'done') maraShowResults(); }, 2400);
  }
