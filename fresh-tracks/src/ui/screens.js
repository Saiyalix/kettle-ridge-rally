// The menus, drawn as HTML over the 3D view. Owner: ui.
// Each screen is a function that returns HTML; buttons carry data-act="..." and the app's matching action
// runs when they are pressed (see Screens.bind). The app object comes from src/main.js.

import { WORLDS, WORLD_ORDER } from '../world/worlds.js';
import { BIKES, KMH } from '../physics/bikes.js';
import { SURFACES } from '../physics/surfaces.js';
import { COLORS } from '../game/storage.js';
import { fmtTime, fmtDelta, fmtKm, hexCss, esc } from './format.js';

const KIND_NAME = { mix: 'Mix', circuit: 'Circuit', sprint: 'Point to point' };

const ART = {
  snow: `<svg viewBox="0 0 200 74" preserveAspectRatio="xMidYMid slice"><rect width="200" height="74" fill="#7fb2e6"/><path d="M0 60 40 22 62 40 92 10 130 48 156 28 200 58V74H0Z" fill="#f4f8fc"/><path d="M92 10 84 30 92 26 100 32Z" fill="#c9d8e8"/><path d="M0 74V62l18-4 20 6 30-3 40 5 34-4 58 4v8Z" fill="#e6eef6"/><g fill="#2f5a3f"><path d="m20 70 8-20 8 20Z"/><path d="m150 70 7-18 7 18Z"/><path d="m166 72 6-15 6 15Z"/></g></svg>`,
  neon: `<svg viewBox="0 0 200 74" preserveAspectRatio="xMidYMid slice"><rect width="200" height="74" fill="#140a26"/><g fill="#22183c"><rect x="6" y="20" width="26" height="54"/><rect x="40" y="8" width="22" height="66"/><rect x="70" y="28" width="30" height="46"/><rect x="108" y="4" width="20" height="70"/><rect x="136" y="24" width="28" height="50"/><rect x="170" y="14" width="24" height="60"/></g><g fill="#ff2fb3"><rect x="12" y="28" width="5" height="3"/><rect x="46" y="16" width="5" height="3"/><rect x="114" y="14" width="5" height="3"/><rect x="176" y="26" width="5" height="3"/></g><g fill="#20e3ff"><rect x="22" y="40" width="5" height="3"/><rect x="78" y="36" width="5" height="3"/><rect x="142" y="34" width="5" height="3"/><rect x="118" y="30" width="5" height="3"/></g><rect y="66" width="200" height="3" fill="#20e3ff"/><rect y="70" width="200" height="4" fill="#ff2fb3"/></svg>`,
  desert: `<svg viewBox="0 0 200 74" preserveAspectRatio="xMidYMid slice"><rect width="200" height="74" fill="#f0c27a"/><circle cx="150" cy="22" r="13" fill="#fff3d6"/><path d="M118 74V40h10l4-8h22l4 8h10v34Z" fill="#b5683f"/><path d="M0 52C30 40 60 44 90 54s70 6 110-6v26H0Z" fill="#e2a95e"/><path d="M0 64c40-10 80-6 120 4s60 0 80-6v12H0Z" fill="#d18f4a"/><path d="M34 60v-14m0 6h-5v-5m5 9h5v-7" stroke="#4c7a3c" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  mars: `<svg viewBox="0 0 200 74" preserveAspectRatio="xMidYMid slice"><rect width="200" height="74" fill="#d99a6c"/><circle cx="160" cy="18" r="6" fill="#e9dccd"/><circle cx="182" cy="30" r="3" fill="#e9dccd"/><path d="M0 50c30-8 50-6 80 0s60 4 120-6v30H0Z" fill="#b4583a"/><ellipse cx="60" cy="62" rx="28" ry="6" fill="#8a4128"/><ellipse cx="60" cy="60" rx="22" ry="4" fill="#a44f2e"/><path d="M140 58a14 14 0 0 1 28 0Z" fill="#eef0f3"/><rect x="176" y="34" width="3" height="24" fill="#f1f2f4"/><path d="m174 36 3.5-8 3.5 8Z" fill="#f1f2f4"/></svg>`,
};

const ICON = {
  up: '<svg viewBox="0 0 24 24"><path d="M7 11v9H4v-9Zm2 9V10l4-7c1.6 0 2.5 1.2 2 3l-1 3h5.5c1.4 0 2.3 1.4 1.8 2.7l-2.6 6.6c-.4.9-1.2 1.7-2.2 1.7Z" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M7 13V4H4v9Zm2-9v10l4 7c1.6 0 2.5-1.2 2-3l-1-3h5.5c1.4 0 2.3-1.4 1.8-2.7l-2.6-6.6C18.3 4.8 17.5 4 16.5 4Z" fill="currentColor"/></svg>',
};

export class Screens {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('screen');
    this.name = null; this.data = null;
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      app.unlockAudio();
      app.sound.beep('click');
      const fn = this.acts[b.dataset.act];
      if (fn) fn(b.dataset, b, e);
    });
    this.root.addEventListener('input', e => { const fn = this.inputs[e.target.dataset.in]; if (fn) fn(e.target); });
    this.root.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'codeform') { app.unlockAudio(); this.acts.loadCode(); } });
    this.acts = this.actions();
    this.inputs = this.inputActions();
  }

  show(name, data = {}) {
    this.name = name; this.data = data;
    const html = this[name] ? this[name](data) : '';
    this.root.innerHTML = html;
    this.root.classList.toggle('scrim', name === 'title');
    const W = WORLDS[this.app.worldForColour()];
    document.documentElement.style.setProperty('--acc', W ? W.accent : '#8fd3ff');
    const f = this.root.querySelector('[autofocus]') || this.root.querySelector('.btn');
    if (f && !matchMedia('(pointer: coarse)').matches) f.focus({ preventScroll: true });
  }

  refresh() { this.show(this.name, this.data); }

  // ---------- screens ----------

  title() {
    const n = this.app.saved().length;
    return `<div class="title">
      <h1 class="logo">FRESH<span>TRACKS</span></h1>
      <div class="tag">A brand-new track every time. Take turns, fastest rider wins.</div>
      <div class="stack">
        <button class="btn big" data-act="play">Ride</button>
        <button class="btn alt" data-act="saved">Kept tracks${n ? ` (${n})` : ''}</button>
        <button class="btn alt" data-act="code">Enter a track code</button>
        <button class="btn alt" data-act="settings">Settings</button>
      </div>
      <div class="hint">${this.app.isTouch() ? 'Steer bottom left, gas and brake bottom right.' : 'Arrow keys or WASD to ride, Space brakes, Esc pauses. Gamepads work too.'}</div>
    </div>`;
  }

  riders() {
    const P = this.app.players;
    return `<div class="wrap"><div class="panel">
      <div class="spread"><div><h2>Who's riding?</h2><p>Pass the device round: everyone gets a go on the same track.</p></div></div>
      <div class="riders">${P.map((p, i) => `
        <div class="rider">
          <button class="swatch" style="background:${hexCss(p.color)}" data-act="colour" data-i="${i}" aria-label="Change colour"></button>
          <input type="text" id="rider-${i}" maxlength="14" value="${esc(p.name)}" data-in="name" data-i="${i}" aria-label="Rider ${i + 1} name">
          ${P.length > 1 ? `<button class="x" data-act="dropRider" data-i="${i}" aria-label="Remove">×</button>` : '<span></span>'}
        </div>`).join('')}
      </div>
      <div class="spread">
        <div class="row">${P.length < 6 ? '<button class="btn alt" data-act="addRider">+ Add rider</button>' : ''}</div>
        <div class="row"><button class="btn alt" data-act="menu">Back</button><button class="btn big" data-act="toWorld">Next</button></div>
      </div>
    </div></div>`;
  }

  world() {
    const L = this.app.last;
    return `<div class="wrap"><div class="panel">
      <h2>Pick a setting</h2>
      <div class="worlds">${WORLD_ORDER.map(id => {
        const W = WORLDS[id];
        return `<button class="card ${L.world === id ? 'on' : ''}" style="--c:${W.accent}" data-act="pickWorld" data-w="${id}">
          <span class="art">${ART[id]}</span>
          <span class="txt"><b>${W.name}</b><small>${W.tagline}</small><small>${W.bikes.map(b => BIKES[b].name).join(' · ')}</small></span>
        </button>`;
      }).join('')}</div>
      <div class="opts">
        <div><label>Track</label><div class="seg">${['mix', 'circuit', 'sprint'].map(k => `<button class="${L.kind === k ? 'on' : ''}" data-act="pickKind" data-k="${k}">${KIND_NAME[k]}</button>`).join('')}</div></div>
        <div ${L.kind === 'sprint' ? 'hidden' : ''}><label>Laps on a circuit</label><div class="seg">${[1, 2, 3, 5].map(n => `<button class="${L.laps === n ? 'on' : ''}" data-act="pickLaps" data-n="${n}">${n}</button>`).join('')}</div></div>
        <div class="row end"><button class="btn alt" data-act="riders">Back</button><button class="btn big" data-act="make">Make my track</button></div>
      </div>
    </div></div>`;
  }

  building(d) {
    return `<div class="building panel"><div class="spin"></div><b>${esc(d.text || 'Making a fresh track')}</b><p>${esc(d.sub || 'Drawing the road, then the robot rider tries it out.')}</p></div>`;
  }

  preview() {
    const a = this.app, m = a.made, T = m.track, W = WORLDS[T.world], st = T.stats;
    const laps = T.closed ? a.session.laps : 1;
    const par = a.parFor(m, laps);
    const kept = a.savedEntry(T.code);
    const mix = Object.entries(st.mix).sort((x, y) => y[1] - x[1]);
    const colors = ['#ffffff', '#8fd3ff', '#ffb640', '#ff7a7a'];
    return `<div class="preview panel">
      <div class="row"><span class="kind">${T.closed ? `Circuit · ${laps} lap${laps > 1 ? 's' : ''}` : 'Point to point'}</span><span style="color:var(--muted)">${W.name}</span></div>
      <h2 style="margin-top:8px">${esc(T.name)}</h2>
      <div class="row" style="margin-top:8px"><button class="code" data-act="copyCode" title="Copy the code">${T.code}</button><small style="color:var(--muted)">Share the code: friends get this exact track.</small></div>
      <div class="facts">
        <div class="fact"><b>${fmtKm(T.closed ? T.length : T.timed)}</b><span>${T.closed ? 'a lap' : 'long'}</span></div>
        <div class="fact"><b>${st.corners}</b><span>corners</span></div>
        <div class="fact"><b>${st.hairpins}</b><span>hairpins</span></div>
        <div class="fact"><b>${st.jumps}</b><span>jumps</span></div>
        <div class="fact"><b>${st.climb} m</b><span>up and down</span></div>
        <div class="fact"><b>${par ? fmtTime(par, 1) : '–'}</b><span>robot's time</span></div>
      </div>
      <div class="mix">${mix.map(([s, p], i) => `<i style="width:${p}%;background:${colors[i % 4]}"></i>`).join('')}</div>
      <div class="mixkey">${mix.map(([s, p], i) => `<span><i style="background:${colors[i % 4]}"></i>${surfaceName(s)} ${p}%</span>`).join('')}</div>
      ${kept && kept.best ? `<p style="margin-top:10px">Kept track. Best: <b style="color:#fff">${fmtTime(kept.best.time)}</b> by ${esc(kept.best.name)}</p>` : ''}
      <div class="row" style="margin-top:14px">
        <button class="btn big" data-act="ride" autofocus>Ride it</button>
        <button class="btn alt" data-act="reroll">${a.fromCode ? 'Back' : 'New track'}</button>
        ${a.fromCode ? '' : '<button class="btn alt" data-act="toWorld">Settings</button>'}
      </div>
    </div>`;
  }

  turn() {
    const a = this.app, s = a.session, p = a.players[s.turn], W = WORLDS[s.world];
    const chosen = a.bikeFor(s.turn);
    const many = a.players.length > 1;
    return `<div class="turn panel">
      <div style="color:var(--muted)">${many ? `Round ${s.round} · rider ${s.turn + 1} of ${a.players.length}` : `Run ${s.round}`}</div>
      <div class="pass" style="color:${hexCss(p.color)}">${many ? `${esc(p.name)}, your turn` : 'Pick your bike'}</div>
      ${many ? '<p>Pass the device. Pick your bike, then ride.</p>' : ''}
      <div class="bikes">${W.bikes.map(id => {
        const B = BIKES[id];
        const speed = Math.round(B.top / 72 * 100), grip = Math.round((B.grip - 1.1) / 0.75 * 100), drift = Math.round(B.slideMax / 40 * 100);
        return `<button class="bike ${chosen === id ? 'on' : ''}" data-act="pickBike" data-b="${id}">
          <b>${B.name}</b><span class="type">${B.type}</span><br><span class="style ${B.style}">${B.style === 'grip' ? 'Grippy' : 'Drifty'}</span>
          <div class="stat">Top<i style="--v:${speed}%"></i></div>
          <div class="stat">Grip<i style="--v:${grip}%"></i></div>
          <div class="stat">Slide<i style="--v:${drift}%"></i></div>
          <div class="blurb">${B.blurb} Top ${Math.round(B.top * KMH)} km/h.</div>
        </button>`;
      }).join('')}</div>
      <div class="row"><button class="btn big" data-act="go" autofocus>Ride</button><button class="btn alt" data-act="leaveSession">Quit</button></div>
    </div>`;
  }

  race() { return ''; }

  pause() {
    return `<div class="result panel">
      <h2>Paused</h2>
      <div class="stack" style="margin:14px auto 0;max-width:300px">
        <button class="btn big" data-act="resume" autofocus>Carry on</button>
        <button class="btn alt" data-act="restart">Restart this run</button>
        <button class="btn alt" data-act="rescue">Back on the road</button>
        <button class="btn alt" data-act="settingsPause">Settings</button>
        <button class="btn alt" data-act="quitRun">Quit to menu</button>
      </div>
    </div>`;
  }

  finish(d) {
    const a = this.app, p = a.players[d.player];
    const lapList = d.lapTimes.length > 1 ? `<div class="laps">${d.lapTimes.map((t, i) => `Lap ${i + 1}: ${fmtTime(t)}`).join(' · ')}</div>` : '';
    let badge = '';
    if (d.solo) badge = d.first ? '' : d.ownBest ? '<span class="badge">New best!</span>' : `<span class="badge bad">${fmtDelta(d.gap, 3)} to your best</span>`;
    else if (d.leader) badge = '<span class="badge">Fastest so far!</span>';
    else if (d.ownBest && !d.first) badge = `<span class="badge">Your best yet</span> <span class="badge bad">${fmtDelta(d.gap, 3)} to ${esc(d.leaderName)}</span>`;
    else badge = `<span class="badge bad">${fmtDelta(d.gap, 3)} to ${esc(d.leaderName)}</span>`;
    if (d.record) badge += ' <span class="badge">Track record</span>';
    const par = d.par ? `<div class="laps">Robot's time ${fmtTime(d.par, 1)}${d.time < d.par ? ': you beat the robot!' : ''}</div>` : '';
    const next = d.nextPlayer != null ? `Next: ${esc(a.players[d.nextPlayer].name)}` : (a.players.length > 1 ? 'See the standings' : 'Results');
    return `<div class="result panel">
      <div style="color:${hexCss(p.color)};font:400 22px var(--head)">${esc(p.name)}</div>
      <div class="bigtime">${fmtTime(d.time)}</div>
      ${badge}${lapList}${par}
      <div class="row" style="justify-content:center;margin-top:16px">
        <button class="btn big" data-act="next" autofocus>${next}</button>
        ${a.players.length === 1 ? '<button class="btn alt" data-act="again">Ride again</button>' : ''}
      </div>
    </div>`;
  }

  results() {
    const a = this.app, s = a.session, T = a.made.track;
    const rows = a.standings();
    const lead = rows.find(r => r.best != null);
    const kept = a.savedEntry(T.code);
    const rated = s.rated;
    return `<div class="result panel" style="text-align:left">
      <div class="spread"><div><h2>${esc(T.name)}</h2><p>${a.players.length > 1 ? `After round ${s.round}` : `${s.round} run${s.round > 1 ? 's' : ''}`} · <span class="code" style="font-size:15px">${T.code}</span></p></div></div>
      <table><thead><tr><th></th><th>Rider</th><th>Bike</th><th class="n">Best</th><th class="n">Gap</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td class="rank">${r.best != null ? i + 1 : ''}</td><td><span class="dot" style="background:${hexCss(r.color)}"></span>${esc(r.name)}</td>
        <td>${r.bike ? BIKES[r.bike].name : ''}</td><td class="n">${r.best != null ? fmtTime(r.best) : '–'}</td>
        <td class="n">${r.best != null && lead && r !== lead ? fmtDelta(r.best - lead.best, 3) : ''}</td></tr>`).join('')}
      ${kept && kept.best && (!lead || kept.best.time < lead.best) ? `<tr><td></td><td colspan="2" style="color:var(--muted)">Track record: ${esc(kept.best.name)}</td><td class="n" style="color:var(--muted)">${fmtTime(kept.best.time)}</td><td></td></tr>` : ''}
      </tbody></table>
      <div style="text-align:center;color:var(--muted)">Was this track fun?</div>
      <div class="rate">${rated ? `<span class="done">${rated === 'keep' ? 'Kept: find it under Kept tracks.' : 'Binned. The next one will be different.'}</span>`
        : `<button class="btn keep" data-act="keep">${ICON.up} Keep it</button><button class="btn bin" data-act="bin">${ICON.down} Bin it</button>`}</div>
      <div class="row" style="justify-content:center;margin-top:10px">
        <button class="btn big" data-act="again" autofocus>${a.players.length > 1 ? 'Another round' : 'Ride again'}</button>
        <button class="btn alt" data-act="newTrack">New track</button>
        <button class="btn alt" data-act="menu">Menu</button>
      </div>
    </div>`;
  }

  saved() {
    const list = this.app.saved();
    return `<div class="wrap"><div class="panel">
      <div class="spread"><div><h2>Kept tracks</h2><p>Tracks you liked, with their best times. Tap one to ride it.</p></div><button class="btn alt" data-act="menu">Back</button></div>
      <div class="saved">${list.length ? list.map((s, i) => `<div class="item">
          <span class="bar" style="background:${WORLDS[s.world].accent}"></span>
          <div><b>${esc(s.name)}</b><small>${WORLDS[s.world].name} · ${s.kind === 'sprint' ? 'Point to point' : `Circuit, ${s.laps} lap${s.laps > 1 ? 's' : ''}`} · ${s.code}${s.best ? ` · best ${fmtTime(s.best.time)} by ${esc(s.best.name)}` : ''}</small></div>
          <div class="row"><button class="btn small" data-act="openSaved" data-i="${i}">Ride</button><button class="btn small alt" data-act="dropSaved" data-i="${i}">${this.confirmDrop === i ? 'Sure?' : 'Remove'}</button></div>
        </div>`).join('') : '<div class="empty">Nothing kept yet. After a round, press "Keep it" on a track you liked.</div>'}</div>
    </div></div>`;
  }

  code(d) {
    return `<div class="wrap" style="max-width:560px"><form class="panel" id="codeform">
      <h2>Enter a track code</h2>
      <p>Codes look like <b style="color:#fff">SC-4K9QZ</b>. The same code makes the same track on every device.</p>
      <div class="row" style="margin-top:12px"><input type="text" id="codein" maxlength="12" placeholder="SC-4K9QZ" autocomplete="off" autocapitalize="characters" spellcheck="false" style="flex:1;text-transform:uppercase" value="${esc(d.value || '')}" autofocus>
      <button class="btn" type="button" data-act="loadCode">Go</button></div>
      <p style="color:var(--bad);min-height:24px">${esc(d.error || '')}</p>
      <div class="row end"><button class="btn alt" data-act="menu" type="button">Back</button></div>
    </form></div>`;
  }

  settings(d) {
    const S = this.app.settings;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${S[key] === v ? 'on' : ''}" data-act="set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const r = this.app.ratingSummary();
    return `<div class="wrap" style="max-width:640px"><div class="panel">
      <div class="spread"><h2>Settings</h2><button class="btn" data-act="${d.from === 'pause' ? 'backToPause' : 'menu'}">Done</button></div>
      <div class="setting"><div>Sound volume</div><input type="range" min="0" max="1" step="0.05" value="${S.volume}" data-in="volume" aria-label="Volume"></div>
      <div class="setting"><div>Graphics<small>Low is smoother on older phones.</small></div>${seg('quality', [['high', 'High'], ['low', 'Low']])}</div>
      <div class="setting"><div>Steering on a phone<small>Tilt works when the game is opened as its own page.</small></div>${seg('steering', [['buttons', 'Buttons'], ['tilt', 'Tilt']])}</div>
      <div class="setting"><div>Automatic gas<small>The bike always accelerates; you only brake.</small></div>${seg('autoGas', [[false, 'Off'], [true, 'On']])}</div>
      <div class="setting"><div>Camera</div>${seg('camera', [[0, 'Far'], [1, 'Close']])}</div>
      <div class="setting"><div>Ghost<small>A see-through bike of the fastest run so far.</small></div>${seg('ghost', [[true, 'On'], [false, 'Off']])}</div>
      <div class="setting"><div>Track ratings<small>${r.keep} kept, ${r.bin} binned on this device. Copy them to tell the studio what makes a track fun.</small></div><button class="btn small alt" data-act="copyRatings">Copy</button></div>
      <div class="keys"><b>Keys</b>: arrows or WASD ride and steer, Space brakes, R puts you back on the road, C changes the camera, Esc pauses.
        <b>Gamepad</b>: left stick, right trigger gas, left trigger brake, Start pauses.</div>
    </div></div>`;
  }

  // ---------- what the buttons do ----------

  actions() {
    const a = this.app;
    return {
      play: () => this.show('riders'),
      riders: () => this.show('riders'),
      saved: () => { this.confirmDrop = null; this.show('saved'); },
      code: () => this.show('code', {}),
      settings: () => this.show('settings', {}),
      settingsPause: () => this.show('settings', { from: 'pause' }),
      backToPause: () => this.show('pause'),
      menu: () => a.toMenu(),
      colour: d => { const p = a.players[+d.i]; const used = a.players.map(q => q.color); const free = COLORS.filter(c => !used.includes(c)); p.color = free.length ? free[0] : COLORS[(COLORS.indexOf(p.color) + 1) % COLORS.length]; a.savePlayers(); this.refresh(); },
      addRider: () => { const used = a.players.map(q => q.color); a.players.push({ name: `Rider ${a.players.length + 1}`, color: COLORS.find(c => !used.includes(c)) ?? COLORS[0] }); a.savePlayers(); this.refresh(); },
      dropRider: d => { a.players.splice(+d.i, 1); a.savePlayers(); this.refresh(); },
      toWorld: () => { a.fromCode = false; this.show('world'); },
      pickWorld: d => { a.last.world = d.w; a.saveLast(); a.demoWorld(d.w); this.refresh(); },
      pickKind: d => { a.last.kind = d.k; a.saveLast(); this.refresh(); },
      pickLaps: d => { a.last.laps = +d.n; a.saveLast(); this.refresh(); },
      make: () => a.makeNew(),
      reroll: () => a.fromCode ? a.toMenu() : a.makeNew(),
      copyCode: () => a.copy(a.made.track.code, 'Track code copied'),
      ride: () => a.startSession(),
      pickBike: d => { a.setBike(a.session.turn, d.b); this.refresh(); },
      go: () => a.startRun(),
      leaveSession: () => a.toMenu(),
      resume: () => a.resume(),
      restart: () => a.restartRun(),
      rescue: () => { a.resume(); a.backOnRoad(); },
      quitRun: () => a.toMenu(),
      next: () => a.afterFinish(),
      again: () => a.again(),
      keep: () => a.rate('keep'),
      bin: () => a.rate('bin'),
      newTrack: () => a.makeNew(),
      openSaved: d => a.openSaved(+d.i),
      dropSaved: d => {
        const i = +d.i;
        if (this.confirmDrop === i) { a.dropSaved(i); this.confirmDrop = null; } else this.confirmDrop = i;
        this.refresh();
      },
      loadCode: () => { const v = document.getElementById('codein').value; const err = a.loadCode(v); if (err) this.show('code', { value: v, error: err }); },
      set: d => { let v = d.v; if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^\d+$/.test(v)) v = +v; a.setSetting(d.k, v); this.refresh(); },
      copyRatings: () => a.copy(a.ratingsText(), 'Ratings copied: paste them in the chat with the studio'),
    };
  }

  inputActions() {
    const a = this.app;
    return {
      name: el => { a.players[+el.dataset.i].name = el.value.trim().slice(0, 14) || `Rider ${+el.dataset.i + 1}`; a.savePlayers(); },
      volume: el => a.setSetting('volume', +el.value),
    };
  }
}

function surfaceName(s) {
  return { packed: 'Packed snow', ice: 'Ice', powder: 'Powder', asphalt: 'Tarmac', wet: 'Wet tarmac', sidewalk: 'Pavement', hardpack: 'Hard sand',
    sand: 'Soft sand', rock: 'Rock', dune: 'Dune', regolith: 'Red dust', basalt: 'Basalt', dust: 'Fine dust', loose: 'Loose' }[s] || s;
}
export { SURFACES };
