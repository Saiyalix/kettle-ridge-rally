// The race HUD: rider, lap, time, split deltas, speed, progress bar and the little map. Owner: ui.

import { fmtTime, fmtDelta, hexCss } from './format.js';

export class Hud {
  constructor() {
    const $ = id => document.getElementById(id);
    this.el = $('hud');
    this.e = { dot: $('h-dot'), name: $('h-name'), lap: $('h-lap'), best: $('h-best'), time: $('h-time'), delta: $('h-delta'),
      fill: $('h-fill'), ghost: $('h-ghost'), speed: $('h-speed'), big: $('h-big'), msg: $('h-msg'), map: $('h-map'), bar: $('h-bar') };
    this.ctx = this.e.map.getContext('2d');
    this.mapBase = null; this.timers = {}; this.last = {};
  }

  show(on) { this.el.hidden = !on; }

  rider(name, color) { this.e.name.textContent = name; this.e.dot.style.background = hexCss(color); }
  lap(text) { this.set('lap', text); }
  best(text) { this.set('best', text); }
  set(k, text) { if (this.last[k] !== text) { this.last[k] = text; this.e[k].textContent = text; } }

  time(t) { this.set('time', fmtTime(t, 2)); }
  speed(kmh) { this.set('speed', String(Math.round(kmh))); }
  progress(f, g) {
    this.e.fill.style.width = (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%';
    if (g == null) this.e.ghost.style.display = 'none';
    else { this.e.ghost.style.display = ''; this.e.ghost.style.left = `calc(${(Math.max(0, Math.min(1, g)) * 100).toFixed(1)}% - 2px)`; }
  }

  delta(d) {
    const el = this.e.delta;
    el.textContent = fmtDelta(d);
    el.className = d <= 0 ? 'good' : 'bad';
    this.flash('delta', 2600, () => { el.className = ''; });
  }

  big(text, ms = 900, small = false) {
    const el = this.e.big;
    el.textContent = text;
    el.classList.toggle('small', small);
    el.classList.add('show');
    this.flash('big', ms, () => el.classList.remove('show'));
  }

  msg(text, ms = 1800) {
    const el = this.e.msg;
    el.textContent = text; el.classList.add('show');
    this.flash('msg', ms, () => el.classList.remove('show'));
  }

  clear() {
    for (const k in this.timers) clearTimeout(this.timers[k]);
    this.timers = {};
    this.e.big.classList.remove('show'); this.e.msg.classList.remove('show'); this.e.delta.className = '';
  }

  flash(k, ms, done) { clearTimeout(this.timers[k]); this.timers[k] = setTimeout(done, ms); }

  // Draw the track outline once; dots are drawn on top every frame.
  mapTrack(track, look) {
    const c = document.createElement('canvas'), S = 160;
    c.width = c.height = S;
    const g = c.getContext('2d'), b = track.bounds, pad = 12;
    const k = (S - 2 * pad) / b.size;
    this.mapT = { k, ox: S / 2 - b.cx * k, oz: S / 2 - b.cz * k };
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => {
      g.beginPath();
      for (let i = 0; i < track.n; i += 2) { const x = track.x[i] * k + this.mapT.ox, y = track.z[i] * k + this.mapT.oz; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      if (track.closed) g.closePath();
    };
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 7; path(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; path(); g.stroke();
    const mark = (i, col) => {
      const x = track.x[i] * k + this.mapT.ox, y = track.z[i] * k + this.mapT.oz;
      g.fillStyle = col; g.fillRect(x - 3, y - 3, 6, 6);
    };
    mark(track.startI, '#4dff88');
    if (!track.closed) mark(track.finishI, '#ffffff');
    this.mapBase = c;
  }

  // dots: [{ x, z, color, r }]
  mapDots(dots) {
    const g = this.ctx;
    g.clearRect(0, 0, 160, 160);
    if (!this.mapBase) return;
    g.drawImage(this.mapBase, 0, 0);
    for (const d of dots) {
      const x = d.x * this.mapT.k + this.mapT.ox, y = d.z * this.mapT.k + this.mapT.oz;
      g.beginPath(); g.arc(x, y, d.r || 5, 0, Math.PI * 2);
      g.fillStyle = hexCss(d.color); g.fill();
      g.lineWidth = 2; g.strokeStyle = '#000'; g.stroke();
    }
  }
}
