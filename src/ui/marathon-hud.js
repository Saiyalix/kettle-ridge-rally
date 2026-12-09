  /* ---------- Marathon HUD (ui): leg counter, total time, the fork call, the dust transition, the end screens ----------
     The game flow is core/marathon.js. In a Marathon the position box shows the leg ("LEG 2/5") and the race time box the total time;
     the countdown clock is the same one, carried from stage to stage. */
  const elFork = $('forkCall'), elFkTitle = $('fkTitle'), elFkDist = $('fkDist'), elFkL = $('fkL'), elFkR = $('fkR');
  const elVeil = $('maraVeil'), elPosLbl = document.querySelector('.poslbl'), elPosOf = document.querySelector('.posof'), elTimeLbl = document.querySelector('.stime .lbl');
  const hudDefaults = { pos: elPosLbl.textContent, of: elPosOf.textContent, time: elTimeLbl.textContent, restart: $('restartBtn').innerHTML, quit: $('quitBtn').textContent };
  let forkKey = '';
  // the dust colour of the transition: the road you are leaving
  const VEIL_TINT = { gravel: ['#efdcb8', '#bf9a66', '#6b4c2c'], dirt: ['#f0c79c', '#bb7a4c', '#5e3420'], snow: ['#f7fbff', '#cfdced', '#8394ad'], tarmac: ['#8d95b8', '#3f4668', '#141829'] };
  function maraHud(on) {
    document.body.classList.toggle('marathon', on);
    elPosLbl.textContent = on ? 'LEG' : hudDefaults.pos;
    elPosOf.textContent = on ? '/' + MARATHON.legs : hudDefaults.of;
    elTimeLbl.textContent = on ? 'TOTAL' : hudDefaults.time;
    $('restartBtn').innerHTML = on ? 'Restart Marathon <kbd class="key-only">⌫</kbd>' : hudDefaults.restart;
    $('quitBtn').textContent = on ? 'Quit to menu' : hudDefaults.quit;
    lastHud.pos = null; forkKey = ''; elFork.hidden = true;
  }
  const stageWords = i => STAGES[i].name;
  const forkLabel = (i) => `<b>${STAGES[i].code}</b> ${STAGES[i].name}<i> · ${(MARATHON.map[STAGES[i].id] || {}).town || ''}</i>`;
  // what the co-driver says at the finish line of legs 1-4
  function maraForkWords() {
    const F = track.fork; if (!F) return '';
    if (F.branches.length === 1) return `One stage to go. Straight on for ${stageWords(F.branches[0].to)}.`;
    const L = F.branches.find(b => b.side > 0), R = F.branches.find(b => b.side < 0);
    return `Fork ahead. Left for ${stageWords(L.to)}, right for ${stageWords(R.to)}.`;
  }
  function maraLocked() { forkKey = ''; cue.beep(); }
  // the fork call (under the clock, where the pace notes go): from the finish line to the split it shows both roads, then the one you took
  function maraHudFrame(dt) {
    if (mara.phase === 'swap' && mara.veilT <= 0) {                          // under the cover only the clocks move
      setText(elTime, 't', fmtTime(raceTime)); setText(elClock, 'clk', String(Math.ceil(Math.max(0, timeLeft) - 1e-6)));
    }
    const F = track.fork, show = !!F && (mara.phase === 'runout' || mara.phase === 'locked' || (mara.phase === 'swap' && mara.veilT > 0));
    if (!show) { if (!elFork.hidden) elFork.hidden = true; return; }
    const key = mara.phase === 'runout' ? 'r' : 'k' + mara.next;
    if (key !== forkKey) {
      forkKey = key;
      if (mara.phase === 'runout') {
        elFkTitle.textContent = F.branches.length === 2 ? 'FORK AHEAD' : 'LAST STAGE';
        if (F.branches.length === 2) {
          const L = F.branches.find(b => b.side > 0), R = F.branches.find(b => b.side < 0);
          elFkL.innerHTML = '◀ ' + forkLabel(L.to); elFkR.innerHTML = forkLabel(R.to) + ' ▶'; elFkR.hidden = false;
        } else { elFkL.innerHTML = '▲ ' + forkLabel(F.branches[0].to); elFkR.hidden = true; }
      } else {
        const b = F.branches[mara.choice] || F.branches[0];
        elFkTitle.textContent = 'NEXT';
        elFkL.innerHTML = (b.side > 0 ? '◀ ' : b.side < 0 ? '' : '▲ ') + forkLabel(b.to) + (b.side < 0 ? ' ▶' : ''); elFkR.hidden = true;
      }
      elFork.classList.toggle('locked', mara.phase !== 'runout');
    }
    const toSplit = mara.u > -1e8 ? F.lockU - mara.u : (track.length - P[progIdx].s) + MARATHON.trunk + F.lockU;
    setText(elFkDist, 'fkd', mara.phase === 'runout' && toSplit > 0 ? Math.max(10, Math.round(toSplit / 10) * 10) + ' m' : '');
    if (elFork.hidden) elFork.hidden = false;
  }
  // the dust: on = cover the screen (the card names the stage you are going to), off = lift it (instant: no fade)
  function maraVeil(on, instant) {
    if (on) {
      const i = mara.next, tint = VEIL_TINT[(P[P.length - 1] || {}).surface] || VEIL_TINT.gravel;
      elVeil.style.setProperty('--va', tint[0]); elVeil.style.setProperty('--vb', tint[1]); elVeil.style.setProperty('--vc', tint[2]);
      $('mvLeg').textContent = `LEG ${mara.leg + 1} / ${MARATHON.legs}`; $('mvCode').textContent = STAGES[i].code; $('mvName').textContent = STAGES[i].name;
      $('mvTown').textContent = ((MARATHON.map[STAGES[i].id] || {}).town || '') + '  ·  ' + (stageLen(STAGES[i]) / 1000).toFixed(2) + ' km';
      elVeil.classList.remove('out'); elVeil.classList.add('on');
    } else {
      elVeil.classList.toggle('out', !instant); elVeil.classList.remove('on');
    }
  }
  // the end screens (the finish screen, Marathon version)
  function maraRouteHtml(upTo) {
    let html = '<div class="tbl-title">Your route</div><div class="classif mara-route"><span class="h">Leg</span><span class="h">Stage</span><span class="h">Time</span><span class="h"></span>';
    mara.route.slice(0, upTo).forEach((i, k) => {
      const t = mara.legTimes[k];
      html += `<span>${k + 1}</span><span>${STAGES[i].code} ${STAGES[i].name}</span><span>${t != null ? fmtTime(t) : '–'}</span><span></span>`;
    });
    return html + '</div>';
  }
  function maraButtons() {
    $('nextBtn').hidden = true; $('replayBtn').hidden = true; $('againBtn').hidden = false;
  }
  function maraShowResults() {
    const R = mara.result;
    $('resEyebrow').textContent = `Marathon · ${CONFIG.cars[CONFIG.carIndex].name}`;
    $('resPos').textContent = 'Complete'; $('resPos').className = 'big pos p1';
    $('finalTime').innerHTML = fmtTime(R.total) + (R.isBest ? '<span class="pb">NEW BEST' + (R.prev ? ' −' + (R.prev.time - R.total).toFixed(2) + ' s' : '') + '</span>' : '') +
      `<span class="left">all ${MARATHON.legs} stages · ${Math.max(0, timeLeft).toFixed(1)} s left on the clock</span>`;
    $('bestLine').textContent = R.prev ? (R.isBest ? `Your best Marathon with this car, ${(R.prev.time - R.total).toFixed(2)} s quicker.` : `Your best Marathon with this car is ${fmtTime(R.prev.time)}.`) : 'First Marathon recorded with this car.';
    $('resultTable').innerHTML = maraRouteHtml(MARATHON.legs);
    maraButtons(); $('againBtn').textContent = 'Run it again';
    $('finishScreen').hidden = false; $('againBtn').focus();
  }
  function maraShowOver() {
    $('resEyebrow').textContent = `Marathon · leg ${mara.leg} of ${MARATHON.legs} · ${ST.name} · out of time`;
    $('resPos').textContent = 'Game over'; $('resPos').className = 'big pos over';
    const onStage = Math.min(Math.max(0, P[progIdx].s), track.finishS);
    $('finalTime').innerHTML = `Leg ${mara.leg} / ${MARATHON.legs}<span class="left">${(onStage / 1000).toFixed(2)} km into ${ST.code} ${ST.name} · total ${fmtTime(raceTime)}</span>`;
    $('bestLine').textContent = 'The clock ran out. Every checkpoint and every finish line adds time, so carry speed and keep it on the road.';
    $('resultTable').innerHTML = maraRouteHtml(mara.leg);
    maraButtons(); $('againBtn').textContent = 'Try again';
    $('finishScreen').hidden = false; $('againBtn').focus();
  }
