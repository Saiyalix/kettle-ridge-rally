// Fresh Tracks: the game loop and the game flow. Owner: gameplay.
//
//   menu ──> riders ──> setting + track type ──> (make a track) ──> preview ──> for each rider: bike choice,
//   countdown, race, finish ──> standings ──> another round / keep or bin the track / new track
//
// Physics runs at a fixed 120 steps a second; the picture is drawn every frame, smoothly between steps.
// Other files: render/ (graphics), physics/ (bikes and the robot rider), track/ (making tracks),
// ui/ (menus, HUD, controls), audio/ (sound), game/ (race timing, ghosts, saving).

import { View } from './render/view.js';
import { orbitCam, flyoverCam } from './render/camera.js';
import { makeTrack, trackFromCode, parTime } from './track/make.js';
import { randomSeed, parseCode } from './track/names.js';
import { Bike, PHYSICS_HZ } from './physics/bike.js';
import { Bot } from './physics/bot.js';
import { BIKES, KMH } from './physics/bikes.js';
import { WORLDS } from './world/worlds.js';
import { Progress, gridS } from './game/race.js';
import { GhostRecorder, ghostPose, ghostDuration, packGhost, unpackGhost } from './game/ghost.js';
import * as store from './game/storage.js';
import { Input } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { Screens } from './ui/screens.js';
import { Sound } from './audio/audio.js';
import { fmtTime } from './ui/format.js';

const DT = 1 / PHYSICS_HZ;
const ROBOT_COLOR = 0xe8ecf2;

function boot(hot = {}) {
  const bootMsg = document.getElementById('boot-msg');
  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  const settings = { ...store.loadSettings(), ...(hot.settings || {}) };
  if (!settings.quality) settings.quality = touch ? 'low' : 'high';

  let view;
  try { view = new View(document.getElementById('view'), settings.quality); }
  catch (e) { bootMsg.textContent = 'This browser cannot show 3D graphics (WebGL is off or missing).'; throw e; }

  const app = {
    settings, view,
    players: hot.players || store.loadPlayers(),
    last: { ...store.loadLast(), ...(hot.last || {}) },
    sound: new Sound(), input: new Input(settings), hud: new Hud(),
    made: null, session: null, fromCode: false,
    mode: 'menu', paused: false, touchSeen: touch,
    bike: null, prog: null, rec: null, raceTime: 0, countdown: 0, acc: 0, ref: null,
    demo: null, t: 0,
  };
  app.screens = new Screens(app);
  app.input.bindTouch(document.getElementById('touch'));
  addEventListener('touchstart', () => { if (!app.touchSeen) { app.touchSeen = true; document.body.classList.add('touch'); } }, { passive: true });
  if (touch) document.body.classList.add('touch');
  document.body.classList.toggle('tilt', settings.steering === 'tilt');
  document.getElementById('h-pause').addEventListener('click', () => { app.unlockAudio(); app.pause(); });
  addEventListener('resize', () => view.resize());
  addEventListener('blur', () => { if (app.mode === 'race' || app.mode === 'countdown') app.pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (app.mode === 'race' || app.mode === 'countdown')) app.pause(); });

  // ---------- helpers the screens use ----------
  Object.assign(app, {
    isTouch: () => app.touchSeen,
    unlockAudio() { app.sound.unlock(); app.sound.setVolume(app.settings.volume); },
    savePlayers() { store.savePlayers(app.players); },
    saveLast() { store.saveLast(app.last); },
    saved: () => store.loadSaved(),
    savedEntry: code => store.loadSaved().find(s => s.code === code),
    parFor: (made, laps) => parTime(made, laps),
    worldForColour: () => (app.session ? app.session.world : app.made && app.mode !== 'menu' ? app.made.track.world : app.last.world),
    bikeFor(i) {
      const p = app.players[i], w = app.session.world;
      const b = p.bikes && p.bikes[w];
      return b && WORLDS[w].bikes.includes(b) ? b : WORLDS[w].bikes[0];
    },
    setBike(i, id) {
      const p = app.players[i];
      p.bikes = { ...(p.bikes || {}), [app.session.world]: id };
      app.savePlayers();
      app.placeRider();
    },
    toast(text, ms = 2200) {
      const t = document.getElementById('toast');
      t.textContent = text; t.classList.add('show');
      clearTimeout(app._toast); app._toast = setTimeout(() => t.classList.remove('show'), ms);
    },
    copy(text, msg) {
      try {
        navigator.clipboard.writeText(text).then(() => app.toast(msg), () => app.toast(text, 5000));
      } catch { app.toast(text, 5000); }
    },
    ratingSummary() {
      const r = store.loadRatings();
      return { keep: r.filter(x => x.verdict === 'keep').length, bin: r.filter(x => x.verdict === 'bin').length };
    },
    ratingsText() {
      const r = store.loadRatings();
      return 'Fresh Tracks ratings\n' + r.map(x => `${x.verdict} ${x.code} ${x.world} ${x.kind} ${x.stats.length}m corners ${x.stats.corners} hairpins ${x.stats.hairpins} jumps ${x.stats.jumps} climb ${x.stats.climb}m`).join('\n');
    },
    setSetting(k, v) {
      app.settings[k] = v;
      store.saveSettings(app.settings);
      if (k === 'volume') app.sound.setVolume(v);
      if (k === 'camera') view.chase.mode = v;
      if (k === 'quality') {
        view.quality = v;
        view.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, v === 'high' ? 2 : 1));
        view.resize();
        if (app.made) app.loadWorld(app.made.track);
      }
      if (k === 'steering') {
        document.body.classList.toggle('tilt', v === 'tilt');
        if (v === 'tilt') app.input.enableTilt().then(ok => {
          if (!ok) { app.settings.steering = 'buttons'; store.saveSettings(app.settings); document.body.classList.remove('tilt'); app.toast('Tilt is not available here. Open the game as its own page on your phone.', 4000); app.screens.refresh(); }
        });
      }
      if (k === 'ghost' && app.mode === 'race') app.setupGhost();
    },
  });

  // ---------- worlds and the robot rider behind the menus ----------
  app.loadWorld = track => {
    view.load(track);
    app.hud.mapTrack(track, WORLDS[track.world].look);
    app.demo = null;
    app.startDemo();
    if (app.bike && app.session && !app.session.preview) {          // rebuilt mid-session (graphics setting)
      view.addBike('player', app.bike.spec.id, app.players[app.session.turn].color);
      view.showBike('demo', false);
      if (app.mode === 'race' || app.mode === 'countdown' || app.mode === 'finish') app.setupGhost();
    }
  };

  app.startDemo = () => {
    const T = app.made.track, W = WORLDS[T.world];
    const id = app.made.robot ? app.made.robot.bike : W.bikes[0];
    const bike = new Bike(BIKES[id], T, W);
    bike.placeAt(gridS(T), 0);
    const prog = new Progress(T, 99);
    prog.update(bike.hit.s, 0, DT);
    app.demo = { bike, bot: new Bot(T, BIKES[id]), prog, t: 0, input: {}, idle: 0, id };
    view.addBike('demo', id, ROBOT_COLOR);
  };

  app.demoWorld = w => {
    if (app.made && app.made.track.world === w) return;
    clearTimeout(app._demoT);
    app._demoT = setTimeout(() => { app.made = makeTrack(w, 'mix'); app.loadWorld(app.made.track); }, 30);
  };

  // ---------- making and choosing tracks ----------
  app.makeNew = () => {
    const L = app.last;
    app.fromCode = false;
    app.screens.show('building', {});
    setTimeout(() => {
      const made = makeTrack(L.world, L.kind, randomSeed());
      app.useTrack(made, L.laps);
    }, 40);
  };

  app.useTrack = (made, laps) => {
    app.made = made;
    app.session = null; app.bike = null;
    app.loadWorld(made.track);
    app.pendingLaps = made.track.closed ? laps : 1;
    app.mode = 'preview';
    app.session = { world: made.track.world, laps: app.pendingLaps, preview: true };
    app.screens.show('preview');
  };

  app.loadCode = text => {
    const c = parseCode(text);
    if (!c) return 'That is not a track code. Codes look like SC-4K9QZ: two letters, a dash, then letters and numbers.';
    app.screens.show('building', { text: 'Building that track' });
    setTimeout(() => { app.fromCode = true; app.useTrack(trackFromCode(text), app.last.laps || 2); }, 40);
    return null;
  };

  app.openSaved = i => {
    const e = store.loadSaved()[i];
    if (!e) return;
    app.screens.show('building', { text: 'Loading ' + e.name });
    setTimeout(() => { app.fromCode = true; app.useTrack(trackFromCode(e.code), e.laps || 2); }, 40);
  };

  app.dropSaved = i => { const list = store.loadSaved(); list.splice(i, 1); store.saveSaved(list); };

  // ---------- a session: everyone rides the same track, round after round ----------
  app.startSession = () => {
    const T = app.made.track;
    app.session = {
      world: T.world, laps: app.pendingLaps, round: 1, turn: 0,
      best: app.players.map(() => null), runs: [], rated: null,
    };
    app.toTurn();
  };

  app.toTurn = () => {
    app.mode = 'turn';
    app.hud.show(false); app.showTouch(false);
    app.sound.quiet();
    app.placeRider();
    app.screens.show('turn');
  };

  // the current rider's bike, waiting on the start line
  app.placeRider = () => {
    if (!app.session || app.session.preview) return;
    const s = app.session, T = app.made.track, W = WORLDS[T.world];
    const id = app.bikeFor(s.turn);
    app.bike = new Bike(BIKES[id], T, W);
    app.bike.placeAt(gridS(T), 0);
    app.prevPose = app.bike.pose(); app.curPose = app.bike.pose();
    view.addBike('player', id, app.players[s.turn].color);
    view.showBike('demo', false);
  };

  app.startRun = () => {
    const s = app.session, T = app.made.track;
    app.placeRider();
    app.prog = new Progress(T, s.laps);
    app.prog.update(app.bike.hit.s, 0, DT);
    app.rec = new GhostRecorder();
    app.raceTime = 0; app.acc = 0; app.wrong = 0; app.stuck = 0; app.lastWrongMsg = -10;
    app.countdown = 3.0; app.lastCount = 4;
    app.mode = 'countdown'; app.paused = false;
    app.setupGhost();
    const p = app.players[s.turn];
    app.hud.clear(); app.hud.show(true); app.hud.rider(p.name, p.color);
    app.hud.lap(T.closed ? `Lap 1/${s.laps}` : 'Point to point');
    const lead = app.leader();
    app.hud.best(lead ? `Fastest: ${fmtTime(lead.time, 2)} ${app.players[lead.player].name}` : app.ref && app.ref.kind === 'robot' ? `Robot: ${fmtTime(app.parFor(app.made, s.laps), 1)}` : '');
    app.hud.time(0); app.hud.speed(0); app.hud.progress(0, null);
    app.showTouch(app.touchSeen);
    view.chase.mode = app.settings.camera; view.chase.reset();
    app.sound.setEngine(BIKES[app.bike.spec.id]);
    app.screens.show('race');
  };

  // Which ghost rides along: the fastest run of this session, else the kept track's record, else the robot.
  app.setupGhost = () => {
    view.removeBike('ghost');
    app.ref = null;
    const s = app.session, T = app.made.track;
    const lead = app.leader();
    if (lead) app.ref = { kind: 'run', ghost: lead.ghost, splits: lead.splits, color: app.players[lead.player].color, bike: lead.bike, time: lead.time };
    else {
      const kept = app.savedEntry(T.code);
      if (kept && kept.best && kept.best.ghost && kept.laps === s.laps) {
        app.ref = { kind: 'record', ghost: unpackGhost(kept.best.ghost), splits: kept.best.splits || [], color: kept.best.color ?? ROBOT_COLOR, bike: kept.best.bike, time: kept.best.time };
      } else if (app.made.robot) {
        app.ref = { kind: 'robot', ghost: app.made.robot.ghost, splits: app.made.robot.splits || [], color: ROBOT_COLOR, bike: app.made.robot.bike, time: app.parFor(app.made, s.laps) };
      }
    }
    if (app.ref && app.settings.ghost && WORLDS[T.world].bikes.includes(app.ref.bike)) {
      view.addBike('ghost', app.ref.bike, app.ref.color, { ghost: true, ghostColor: app.ref.color });
    }
  };

  app.leader = () => {
    const s = app.session;
    if (!s || !s.best) return null;
    let best = null;
    for (const r of s.best) if (r && (!best || r.time < best.time)) best = r;
    return best;
  };

  app.standings = () => {
    const s = app.session;
    return app.players.map((p, i) => ({ name: p.name, color: p.color, best: s.best[i] ? s.best[i].time : null, bike: s.best[i] ? s.best[i].bike : null }))
      .sort((a, b) => (a.best ?? 1e9) - (b.best ?? 1e9));
  };

  app.finishRun = time => {
    const s = app.session, i = s.turn, T = app.made.track;
    const run = { player: i, time, bike: app.bike.spec.id, lapTimes: app.prog.lapTimes.slice(), splits: app.prog.splits.slice(), ghost: app.rec.finish() };
    s.runs.push(run);
    const ownBest = !s.best[i] || time < s.best[i].time;
    if (ownBest) s.best[i] = run;
    const leader = app.leader();
    const isLeader = leader === run;
    // a kept track keeps its record
    const list = store.loadSaved(), e = list.find(x => x.code === T.code && x.laps === s.laps);
    let record = false;
    if (e && (!e.best || time < e.best.time)) {
      e.best = { name: app.players[i].name, time, bike: run.bike, color: app.players[i].color, ghost: packGhost(run.ghost), splits: run.splits };
      store.saveSaved(list); record = true;
    }
    app.mode = 'finish';
    app.finishBot = new Bot(T, app.bike.spec);
    app.sound.beep(isLeader || record ? 'best' : 'finish');
    app.hud.big('FINISH', 1400, true);
    const next = s.turn < app.players.length - 1 ? s.turn + 1 : null;
    const data = {
      player: i, time, lapTimes: run.lapTimes, ownBest, leader: isLeader, solo: app.players.length === 1,
      first: s.runs.filter(r => r.player === i).length === 1,
      gap: leader ? time - leader.time : 0, leaderName: leader ? app.players[leader.player].name : '',
      par: app.parFor(app.made, s.laps), nextPlayer: next, record,
    };
    clearTimeout(app._finT);
    app._finT = setTimeout(() => { if (app.mode === 'finish') { app.showTouch(false); app.hud.show(false); app.screens.show('finish', data); } }, 1300);
  };

  app.afterFinish = () => {
    const s = app.session;
    app.hud.show(false);
    app.sound.quiet(); app.sound.stopEngine();
    if (s.turn < app.players.length - 1) { s.turn++; app.toTurn(); return; }
    app.toResults();
  };

  app.toResults = () => {
    app.mode = 'results';
    view.removeBike('player'); view.removeBike('ghost'); app.bike = null;
    view.showBike('demo', true);
    app.screens.show('results');
  };

  app.again = () => {
    const s = app.session;
    app.sound.stopEngine();
    if (app.mode === 'finish' && app.players.length === 1) { s.round++; app.toTurn(); return; }
    s.round++; s.turn = 0; app.toTurn();
  };

  app.rate = verdict => {
    const s = app.session, T = app.made.track;
    s.rated = verdict;
    const lead = app.leader();
    store.addRating({ verdict, code: T.code, world: T.world, kind: T.kind, laps: s.laps, stats: T.stats, at: Date.now(), best: lead ? lead.time : null, riders: app.players.length });
    let list = store.loadSaved();
    if (verdict === 'keep') {
      if (!list.find(x => x.code === T.code && x.laps === s.laps)) {
        list.unshift({ code: T.code, name: T.name, world: T.world, kind: T.kind, laps: s.laps, stats: T.stats, par: app.parFor(app.made, s.laps), savedAt: Date.now(),
          best: lead ? { name: app.players[lead.player].name, time: lead.time, bike: lead.bike, color: app.players[lead.player].color, ghost: packGhost(lead.ghost), splits: lead.splits } : null });
        if (!store.saveSaved(list)) app.toast('This browser could not save it (storage is off).', 3500);
      }
    } else {
      list = list.filter(x => x.code !== T.code); store.saveSaved(list);
    }
    app.screens.refresh();
  };

  app.toMenu = () => {
    clearTimeout(app._finT);
    app.mode = 'menu'; app.paused = false; app.session = null; app.fromCode = false;
    app.hud.show(false); app.showTouch(false); app.hud.clear();
    app.sound.quiet(); app.sound.stopEngine();
    view.removeBike('player'); view.removeBike('ghost'); app.bike = null;
    view.showBike('demo', true);
    app.screens.show('title');
  };

  app.pause = () => {
    if (app.paused || !(app.mode === 'race' || app.mode === 'countdown')) return;
    app.paused = true; app.sound.quiet();
    app.showTouch(false);
    app.screens.show('pause');
  };
  app.resume = () => { if (!app.paused) return; app.paused = false; app.showTouch(app.touchSeen); app.screens.show('race'); };
  app.restartRun = () => { app.paused = false; app.startRun(); };
  app.backOnRoad = () => { if (app.bike) { app.bike.rescue(); app.prevPose = app.bike.pose(); app.hud.msg('Back on the road', 1200); } };
  app.showTouch = on => { document.getElementById('touch').hidden = !on; };

  // ---------- the loop ----------
  let last = performance.now();
  const poseLerp = (a, b, u, out) => {
    out.x = a.x + (b.x - a.x) * u; out.y = a.y + (b.y - a.y) * u; out.z = a.z + (b.z - a.z) * u;
    let dh = b.h - a.h; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
    out.h = a.h + dh * u; out.lean = a.lean + (b.lean - a.lean) * u; out.pitch = a.pitch + (b.pitch - a.pitch) * u; out.steer = b.steer;
    return out;
  };
  const drawPose = {}, ghostP = {};

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    app.t += dt;
    const inp = app.input.read();
    if (inp.pause) { if (app.paused) app.resume(); else app.pause(); }
    if (inp.camera && (app.mode === 'race' || app.mode === 'countdown')) app.setSetting('camera', app.settings.camera ? 0 : 1);
    if (inp.rescue && app.mode === 'race' && !app.paused) app.backOnRoad();
    if (inp.any && app.mode !== 'race') app.unlockAudio();

    const T = app.made && app.made.track;
    if (T && !app.paused) {
      // the robot rides behind the menus
      if (app.demo && (app.mode === 'menu' || app.mode === 'preview' || app.mode === 'results')) {
        const d = app.demo;
        let n = Math.min(12, Math.round(dt / DT));
        while (n-- > 0) {
          d.bot.drive(d.bike, d.input); d.bike.step(DT, d.input); d.t += DT;
          d.prog.update(d.bike.hit.s, d.t, DT);
          if (!T.closed && d.bike.hit.s > T.finishS + 60) d.idle += DT;
          if (d.idle > 1.5 || d.bike.speed < 0.5 && d.t > 8) { d.bike.placeAt(gridS(T), 0); d.prog.reset(); d.prog.update(d.bike.hit.s, 0, DT); d.t = 0; d.idle = 0; }
        }
        d.bike.fx.wall = d.bike.fx.land = 0;
        view.placeBike('demo', d.bike.pose(), d.bike.spin, d.bike.hit.y);
      }
      if (app.mode === 'countdown') stepCountdown(dt, inp);
      else if (app.mode === 'race') stepRace(dt, inp);
      else if (app.mode === 'finish') stepFinish(dt);
    }
    drawFrame(dt);
  }

  function stepCountdown(dt, inp) {
    app.countdown -= dt;
    const c = Math.ceil(app.countdown);
    if (c < app.lastCount && c > 0) { app.lastCount = c; app.hud.big(String(c), 800); app.sound.beep('count'); }
    if (app.countdown <= 0) {
      app.mode = 'race'; app.hud.big('GO', 700); app.sound.beep('go');
    }
    app.sound.update({ v: 0, throttle: inp.throttle, slide: 0, surface: app.bike.surface, loose: false, air: false, wind: 0, on: true }, dt);
    app.curPose = app.bike.pose(); app.prevPose = app.curPose;
  }

  function stepRace(dt, inp) {
    const b = app.bike, T = app.made.track;
    const scale = app.timeScale || 1, cap = 12 * scale;   // timeScale and autopilot: for the test kit only
    app.acc += dt * scale;
    let steps = 0;
    if (app.autopilot) { app._ap = app._ap && app._ap.track === T && app._ap.spec === b.spec ? app._ap : new Bot(T, b.spec); }
    while (app.acc >= DT && steps < cap) {
      app.acc -= DT; steps++;
      app.prevPose = app.curPose || b.pose();
      if (app.autopilot) app._ap.drive(b, inp);
      b.step(DT, inp);
      app.raceTime += DT;
      const ev = app.prog.update(b.hit.s, app.raceTime, DT);
      app.rec.push(app.raceTime, b.pose());
      app.curPose = b.pose();
      if (ev) onMark(ev);
      if (app.prog.done) { app.finishRun(app.prog.finishTime); return; }
    }
    if (steps >= cap) app.acc = 0;
    // wrong way and stuck hints
    const along = Math.cos(b.theta) * b.hit.tx + Math.sin(b.theta) * b.hit.tz;
    app.wrong = b.v > 4 && along < -0.3 ? app.wrong + dt : 0;
    if (app.wrong > 1 && app.t - app.lastWrongMsg > 3) { app.lastWrongMsg = app.t; app.hud.big('Wrong way', 1400, true); app.sound.beep('wrong'); }
    app.stuck = b.speed < 1 && inp.throttle > 0 ? app.stuck + dt : 0;
    if (app.stuck > 4) { app.stuck = 0; app.hud.msg(app.touchSeen ? 'Stuck? Pause, then "Back on the road"' : 'Stuck? Press R', 2600); }
    // sounds
    if (b.fx.wall > 2) app.sound.knock(b.fx.wall);
    if (b.fx.land > 3) app.sound.knock(b.fx.land, true);
    const surf = b.surfaceFor(b.surface);
    app.sound.update({ v: b.v, throttle: b.throttle, slide: Math.abs(Math.sin(b.beta)), surface: b.surface, loose: surf.loose, air: b.air, wind: WORLDS[T.world].sound.wind, on: true }, dt);
  }

  function onMark(ev) {
    const s = app.session, T = app.made.track;
    if (app.ref && app.ref.splits && app.ref.splits[app.prog.next - 1] != null) {
      const d = ev.time - app.ref.splits[app.prog.next - 1];
      app.hud.delta(d);
      if (ev.type === 'split') app.sound.beep(d <= 0 ? 'up' : 'down');
    }
    if (ev.type === 'lap') {
      const lt = app.prog.lapTimes[app.prog.lapTimes.length - 1];
      app.hud.msg(`Lap ${app.prog.lap}: ${fmtTime(lt)}`, 2200);
      app.hud.lap(app.prog.lap + 1 === s.laps ? 'Last lap' : `Lap ${app.prog.lap + 1}/${s.laps}`);
      app.sound.beep('lap');
    }
  }

  function stepFinish(dt) {
    const b = app.bike;
    app.acc += dt;
    let steps = 0;
    const inp = app._finIn || (app._finIn = {});
    while (app.acc >= DT && steps < 12) {
      app.acc -= DT; steps++;
      app.prevPose = app.curPose || b.pose();
      app.finishBot.drive(b, inp);
      inp.throttle = 0; inp.brake = b.v > 8 ? 0.35 : 0;
      b.step(DT, inp);
      app.curPose = b.pose();
    }
    if (steps === 12) app.acc = 0;
    app.sound.update({ v: b.v, throttle: 0, slide: Math.abs(Math.sin(b.beta)), surface: b.surface, loose: false, air: b.air, wind: 0.3, on: true }, dt);
  }

  function drawFrame(dt) {
    const T = app.made && app.made.track;
    const cam = view.camera;
    const m = app.mode;
    if (T && app.bike && (m === 'countdown' || m === 'race' || m === 'finish' || m === 'turn')) {
      const b = app.bike;
      const u = m === 'race' || m === 'finish' ? Math.min(1, app.acc / DT) : 1;
      poseLerp(app.prevPose || b.pose(), app.curPose || b.pose(), u, drawPose);
      view.placeBike('player', drawPose, b.spin, b.hit.y);
      if (!app.paused && (m === 'race' || m === 'finish')) view.effects(b, dt);
      b.fx.wall = b.fx.land = 0; b.fx.takeoff = 0;
      if (m === 'turn') orbitCam(cam, app.t, drawPose, 6.5, 2.2, 0.25, 46);
      else view.chase.update(dt, drawPose, b.speed, b.theta, view.ground.height);
      // ghost
      if (app.ref && view.bikes.has('ghost') && (m === 'race' || m === 'countdown' || m === 'finish')) {
        const g = ghostPose(app.ref.ghost, m === 'countdown' ? 0 : app.raceTime + (m === 'race' ? app.acc : 0), ghostP);
        view.showBike('ghost', !!g);
        if (g) view.placeBike('ghost', g, app.raceTime * 9, g.y);
      }
      if (m === 'race') {
        app.hud.time(app.raceTime);
        app.hud.speed(b.speed * KMH);
        const gd = app.ref ? ghostDuration(app.ref.ghost) : 0;
        app.hud.progress(app.prog.fraction, app.ref && app.ref.time ? Math.min(1, app.raceTime / app.ref.time) : null);
        if ((app._mapT = (app._mapT || 0) + dt) > 0.066) {
          app._mapT = 0;
          const dots = [];
          if (app.ref && view.bikes.has('ghost') && ghostP.x != null && gd > app.raceTime) dots.push({ x: ghostP.x, z: ghostP.z, color: app.ref.color, r: 4 });
          dots.push({ x: b.x, z: b.z, color: app.players[app.session.turn].color, r: 5.5 });
          app.hud.mapDots(dots);
        }
      }
    } else if (T && app.demo) {
      const d = app.demo.bike;
      if (m === 'preview' || m === 'results') { view.setFog(3.2); flyoverCam(cam, app.t, T, view.ground && view.ground.height, m === 'preview' && innerWidth > innerHeight * 1.2 ? 0.32 : 0); }
      else { view.setFog(1); view.chase.mode = 0; view.chase.update(dt, d.pose(), d.speed, d.theta, view.ground.height); }
    }
    if (m !== 'preview' && m !== 'results') view.setFog(1);
    view.showRoute(m === 'preview' || m === 'results');
    view.render(dt);
  }

  // ---------- start ----------
  bootMsg.textContent = 'Making a fresh track…';
  setTimeout(() => {
    app.made = makeTrack(app.last.world || 'snow', 'mix');
    app.loadWorld(app.made.track);
    app.screens.show('title');
    document.getElementById('boot').hidden = true;
    requestAnimationFrame(t => { last = t; frame(t); });
  }, 30);

  window.claude?.hot?.snapshot?.(() => ({ players: app.players, settings: app.settings, last: app.last }));
  window.FT = app;           // for the test kit (tests/), and handy in the browser console
}

const hot = window.claude?.hot;
if (hot && hot.ready) hot.ready(d => boot(d || {})); else boot(hot?.data ?? {});
