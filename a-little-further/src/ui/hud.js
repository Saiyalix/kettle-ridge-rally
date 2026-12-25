// What you see while riding: two dials, how far, what is next, and signs. Quiet on purpose. Owner: ui.
// Writes to the page only when a value on it really changes.
import { icon } from './icons.js';
import { esc, portrait } from './art.js';
import { REGION, ROAD, WEATHER, STOP, STOP_ICON, TROUBLE, TREAT, near } from './words.js';

const TIP = { parcel: 'a parcel', can: 'spare petrol', tools: 'lost tools', meet: 'somebody', photo: 'a photo spot', ramp: 'a good bump', coins: 'plenty of coins' };
const make = (tag, cls, html = '') => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };

// A round clock like the ones behind the bike's screen. Needle from -120 to +120 degrees.
const dial = (id, ic, label) => {
  const pt = (deg, r) => { const t = (deg - 90) * Math.PI / 180; return `${(32 + Math.cos(t) * r).toFixed(1)} ${(32 + Math.sin(t) * r).toFixed(1)}`; };
  const ticks = [-120, -60, 0, 60, 120].map(d => `<path d="M${pt(d, 25)}L${pt(d, d % 120 ? 21.500 : 19.500)}"/>`).join('');
  return `<div class="dial ${id}" role="img"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" class="rim"/><circle cx="32" cy="32" r="28" class="face"/><circle cx="32" cy="32" r="28.500" class="lip"/>
    <path d="M${pt(-120, 25)}A25 25 0 0 1 ${pt(-72, 25)}" class="red"/><g class="ticks">${ticks}</g><g class="needle"><path d="M32 36L30 32L32 11L34 32Z"/></g><circle cx="32" cy="32" r="4" class="hub"/>
    <circle cx="32" cy="49" r="5" class="lamp"/><path d="M7 27A25.500 25.500 0 0 1 57 27C46 19 18 19 7 27Z" class="glass"/></svg><span class="mark">${icon(ic)}</span><span class="lab" aria-hidden="true">${label}</span></div>`;
};
// The speed clock: same size, same needle. The amber band runs as far as the bike can go today, and grows on every new road.
const FULL = 200, sweep = v => -120 + 240 * Math.max(0, Math.min(1, v / FULL)), BAND = 25 * Math.PI * 240 / 180;      // the scale never changes, so faster looks faster
const speedDial = () => `<div class="dial speedo" role="img" aria-label="Speed"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" class="rim"/><circle cx="32" cy="32" r="28" class="face"/><circle cx="32" cy="32" r="28.500" class="lip"/>
    <path d="M10.300 44.500A25 25 0 1 1 53.700 44.500" class="track"/><path d="M10.300 44.500A25 25 0 1 1 53.700 44.500" class="band" stroke-dasharray="${BAND.toFixed(1)} 200" stroke-dashoffset="${BAND.toFixed(1)}"/>
    <g class="top"><path d="M32 2V12"/></g><g class="needle"><path d="M32 36L30 32L32 11L34 32Z"/></g><circle cx="32" cy="32" r="4" class="hub"/><path d="M7 27A25.500 25.500 0 0 1 57 27C46 19 18 19 7 27Z" class="glass"/></svg><b class="kmh" data-k="speed">0</b><span class="lab" aria-hidden="true">km/h</span></div>`;
// Both dials standing still, for the pause screen: always with their names.
export function clocks(t) {
  const el = make('div', 'clocks', dial('fuel', 'fuel', 'Petrol') + dial('bike', 'wrench', 'Bike'));
  [[t.fuel / (t.tank || 100), 'Petrol'], [t.health / 100, 'Bike']].forEach(([v, name], i) => {
    v = Math.max(0, Math.min(1, v || 0)); const d = el.children[i]; d.setAttribute('aria-label', `${name} ${Math.round(v * 100)}%`);
    d.classList.toggle('low', v <= 0.2); d.querySelector('.needle').setAttribute('style', `transform:rotate(${Math.round(-120 + 240 * v)}deg)`);
  });
  return el.outerHTML;
}
// "The Tuesday Market (Daily)": the part in brackets is the first to go when there is little room.
const place = name => esc(name).replace(/ (\([^)]*\))$/, '<i class="par"> $1</i>');

export class Hud {
  static current = null;                             // the last one made; screens.js tells it when a screen opens
  constructor(root = document.body) {
    Hud.current = this; this.on = false; this.last = {}; this.live = []; this.queue = []; this.timers = {}; this.sayLeft = 0;
    const el = this.el = make('div', 'hud'); el.id = 'hud';
    el.innerHTML = `
      <div class="tl">${speedDial()}${dial('fuel', 'fuel', 'Petrol')}${dial('bike', 'wrench', 'Bike')}
        <div class="odo"><div class="far"><b data-k="dist">0.0</b><span>km</span></div>
          <div class="next"><span data-k="nexticon"></span><span data-k="next"></span></div><em data-k="best"></em></div></div>
      <div class="tr"><div class="bits"><div class="money"><b data-k="coins">0</b>${icon('coin')}</div><div class="with" data-k="with"></div></div>
        <div class="sky"><svg viewBox="0 0 72 40" aria-hidden="true"><path d="M8 34A28 28 0 0 1 64 34" class="arc"/><g class="orb"><circle cx="36" cy="6" r="6"/></g><path d="M2 34H70" class="ground"/></svg><span data-k="day">Day 1</span></div>
        <button class="hudbtn" data-act="pause" aria-label="Pause">${icon('pause')}</button></div>
      <div class="fork" aria-live="polite"></div>
      <div class="banner"><div></div></div>
      <div class="way" role="status"><i><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><path d="M24 8L36 28H28V39H20V28H12Z"/></svg></i><span>The road is<br>that way<b></b></span></div>
      <button class="lastword" tabindex="-1" aria-label="Close"></button>
      <button class="prompt" data-act="use" tabindex="-1"><kbd></kbd><span></span></button>
      <div class="snap"></div>`;
    this.toasts = make('div', 'toasts'); this.toasts.setAttribute('role', 'status');
    root.append(el, this.toasts);
    this.k = {}; el.querySelectorAll('[data-k]').forEach(n => { this.k[n.dataset.k] = n; });
    this.q = s => el.querySelector(s);
    this.fuelN = this.q('.fuel .needle'); this.bikeN = this.q('.bike .needle'); this.orb = this.q('.orb');
    this.speedo = this.q('.speedo'); this.speedN = this.q('.speedo .needle'); this.band = this.q('.speedo .band'); this.topM = this.q('.speedo .top');
    this.wayEl = this.q('.way'); this.word = this.q('.lastword');
    this.word.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.say(null); });
    addEventListener('resize', () => this.fit());
  }

  show(on) {
    on = !!on; if (on === this.on) return;
    this.on = on;
    this.el.classList.toggle('on', on);
    document.documentElement.classList.toggle('riding', on);
    if (!on) { this.fork(null); this.prompt(null); this.say(null); this.wayBack(null); return; }
    this.newMeta = globalThis.GAME?.meta?.stats?.trips === 0; this.fit();
  }
  // text or html into a named slot, only when it changed
  put(key, v, html) { if (this.last[key] === v) return false; this.last[key] = v; if (html) this.k[key].innerHTML = v; else this.k[key].textContent = v; return true; }
  flag(node, cls, on) { const id = cls + node.className.split(' ')[1]; if (this.last[id] === on) return; this.last[id] = on; node.classList.toggle(cls, on); }
  turn(key, node, deg) { deg = Math.round(deg); if (this.last[key] === deg) return; this.last[key] = deg; node.style.transform = `rotate(${deg}deg)`; }

  // s.speed is in km/h, distances in metres.
  update(s) {
    const now = performance.now(); if (this.sayLeft > 0 && (this.sayLeft -= Math.min(100, now - (this.sayAt || now))) <= 0) this.say(null); this.sayAt = now;
    const first = !!(s.newcomer ?? this.newMeta); if (this.last.first !== first) { this.last.first = first; this.el.classList.toggle('first', first); }
    const tank = s.tank || 100, fuel = Math.max(0, Math.min(1, s.fuel / tank)), health = Math.max(0, Math.min(1, s.health / 100));
    this.turn('nf', this.fuelN, -120 + 240 * fuel); this.turn('nb', this.bikeN, -120 + 240 * health);
    const df = this.q('.dial.fuel'), db = this.q('.dial.bike');
    this.flag(df, 'low', s.fuel <= 20); this.flag(db, 'low', !!s.limp || s.health <= 20);
    const lf = `Petrol ${Math.round(s.fuel / 10) * 10}%`, lb = `Bike ${Math.round(s.health / 10) * 10}%`;
    if (this.last.lf !== lf) { this.last.lf = lf; df.setAttribute('aria-label', lf); }
    if (this.last.lb !== lb) { this.last.lb = lb; db.setAttribute('aria-label', lb); }

    this.put('dist', ((s.dist || 0) / 1000).toFixed(1));
    const b = s.best || 0, gap = b - s.dist;
    this.put('best', b < 500 ? '' : gap <= 0 ? 'Your furthest yet' : gap < 1500 ? `Best ${(b / 1000).toFixed(1)}` : '');
    this.pace(s, now);
    const stop = !s.visited && s.toStop > 14 && s.toStop < 1e6;
    if (this.put('next', stop ? `${near(s.toStop)} to ${(s.stopName || STOP[s.stopKind] || 'the next stop').replace(/ \([^)]*\)$/, '')}` : '') && this.live.length) this.fit();
    this.put('nexticon', stop ? icon(STOP_ICON[s.stopKind] || 'sign') : '', true);
    if (this.put('coins', String(Math.floor(s.coins || 0))) && this.on) this.bump(this.q('.money'));
    const n = v => (Array.isArray(v) ? v.length : v | 0), jobs = Array.isArray(s.jobs) ? s.jobs : [];
    this.put('with', (n(s.friends) ? `<span title="Friends to call">${n(s.friends) > 1 ? n(s.friends) : ''}${icon('friend')}</span>` : '') +
      (jobs.length ? jobs.slice(0, 3).map(j => `<span title="${esc(j.text || 'A delivery')}">${icon(j.icon || 'parcel')}</span>`).join('') : n(s.jobs) ? `<span>${icon('parcel')}</span>` : ''), true);
    this.put('day', `Day ${s.day || 1}`);
    const h = (((s.time ?? 12) % 24) + 24) % 24, light = h >= 6 && h < 20.5, f = light ? (h - 6) / 14.5 : ((h < 6 ? h + 24 : h) - 20.5) / 9.5;
    if (this.last.light !== light) { this.last.light = light; this.q('.sky').classList.toggle('night', !light); }
    this.turn('orb', this.orb, -78 + 156 * f);
  }
  // Speed now, and how far the bike could go. s.top (km/h) grows during a trip; s.shoot 0..1 is the push out of a good slide.
  pace(s, now) {
    const G = globalThis.GAME, top = Math.round(s.top ?? G?.trip?.topSpeed ?? 0), v = s.speed || 0, shoot = (s.shoot ?? G?.bike?._shoot ?? 0) > 0.25, L = this.last;
    this.put('speed', String(Math.round(v))); this.turn('ns', this.speedN, sweep(v));
    if (L.shoot !== shoot) { L.shoot = shoot; this.speedo.classList.toggle('shoot', shoot); }
    if (top && L.top !== top) {
      const same = L.top && s.dist >= L.dist && s.dist - L.dist < 1500;                   // else another trip was opened: no fuss
      this.band.style.strokeDashoffset = (BAND * (1 - Math.min(1, top / FULL))).toFixed(1); this.topM.style.transform = `rotate(${sweep(top).toFixed(0)}deg)`;
      this.speedo.setAttribute('aria-label', `Speed. The bike can do ${top} km/h`);
      if (same && top > L.top) { this.speedo.classList.remove('faster'); void this.speedo.offsetWidth; this.speedo.classList.add('faster'); }
      L.top = top; this.quickAt = now;
    }
    L.dist = s.dist;
    // The first time the bike is really quick, and being ridden that way: one piece of advice, once ever.
    if (top >= 98 && v > top * 0.85 && now - this.quickAt > 5000 && !this.advised) {
      this.advised = true; const seen = G?.meta && (G.meta.tips ||= {});
      if (!seen?.bends) { if (seen) seen.bends = 1; this.toast({ text: 'Too fast for a bend? Brake or let it slide.', tip: true }); }
    }
  }
  bump(node) { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); }

  // ---------- paper slips ----------
  // { icon, text, tone, tip }. They live in the sky between the dials and the coins, at most two at a time; the rest wait
  // their turn. Coins picked up one after another count up in one slip. tip: true = advice: a light bulb, and longer.
  toast(t) {
    if (!t || !t.text) return;
    const m = /^\+(\d+)(.*)$/.exec(t.text), ic = t.tip ? 'bulb' : t.icon || 'chat', key = ic + '|' + (m ? m[2].replace(/^ coins?$/, '') : t.text);
    const x = this.live.find(q => q.key === key) || this.queue.find(q => q.key === key);
    if (x) {
      if (m) { x.n += +m[1]; x.rest = x.rest || m[2]; x.txt.textContent = `+${x.n}${x.rest}`; }
      if (this.live.includes(x)) { this.bump(x.el); this.clock(x); }
      return;
    }
    const tone = ['good', 'bad', 'info'].includes(t.tone) ? t.tone : 'info', el = make('div', `toast ${tone}${t.tip ? ' tipped' : ''}`, `${icon(ic)}<span></span>`);
    const y = { key, el, n: m ? +m[1] : 0, rest: m ? m[2] : '', txt: el.lastChild, tip: !!t.tip, born: performance.now(), len: t.text.length }; y.txt.textContent = t.text;
    if (this.queue.length >= 4) this.queue.splice(Math.max(0, this.queue.findIndex(q => !q.tip)), 1);
    this.queue.push(y); this.pump();
  }
  clock(x) { clearTimeout(x.timer); x.timer = setTimeout(() => this.drop(x), x.tip ? 4500 + Math.min(3500, x.len * 45) : 2400 + Math.min(2600, x.len * 45)); }
  // How low a slip may hang: above the fork signs and the region banner, else above the rider's helmet.
  floor() {
    if (document.documentElement.classList.contains('screen-open') || !this.on) return 1e9;
    const up = ['.fork.on', '.banner.on'].map(q => this.q(q)).filter(Boolean).map(n => n.offsetTop);
    return up.length ? Math.min(...up) - 2 : innerHeight * 0.36;
  }
  room() {                                           // the free sky between the two groups at the top
    if (!this.on) return;
    const a = this.q('.tl').getBoundingClientRect(), b = this.q('.tr').getBoundingClientRect(), st = this.toasts.style;
    st.setProperty('--sl', `${Math.ceil(a.right + 8)}px`); st.setProperty('--sw', `${Math.floor(b.left - a.right - 16)}px`);
  }
  pump() {
    const now = performance.now(); this.queue = this.queue.filter(x => now - x.born < 25000);
    if (this.queue.length && this.live.length < 2) this.room();
    while (this.queue.length && this.live.length < 2) {
      const x = this.queue[0]; this.toasts.append(x.el);
      const low = x.el.offsetTop + x.el.offsetHeight + this.toasts.offsetTop, fl = this.floor();
      if (low > fl && (this.live.length || fl < innerHeight * 0.36)) { x.el.remove(); break; }      // no room now: wait for the sign or the other slip to go
      this.queue.shift(); this.live.push(x); this.clock(x);
    }
    clearTimeout(this.timers.pump); if (this.queue.length) this.timers.pump = setTimeout(() => this.pump(), 700);
  }
  fit() {                                            // signs came up, or the page changed size: slips that hang too low wait again
    if (!this.live.length) return this.queue.length ? this.pump() : undefined;
    this.room(); const fl = this.floor();
    for (const x of this.live.slice().reverse()) if (fl < innerHeight * 0.36 && x.el.offsetTop + x.el.offsetHeight + this.toasts.offsetTop > fl) { clearTimeout(x.timer); this.live.splice(this.live.indexOf(x), 1); x.el.remove(); this.queue.unshift(x); }
    this.pump();
  }
  drop(x) { const i = this.live.indexOf(x); if (i < 0) return; this.live.splice(i, 1); clearTimeout(x.timer); x.el.classList.add('out'); setTimeout(() => { x.el.remove(); this.pump(); }, 260); }
  // A screen opens: old slips go; what was said just now (a new postcard for this very place) stays to be read.
  quiet(all = false) {
    const old = x => all || performance.now() - x.born > 400;
    this.queue = this.queue.filter(x => !old(x));
    for (const x of this.live.filter(old)) { clearTimeout(x.timer); x.el.remove(); }
    this.live = this.live.filter(x => !old(x));
  }

  // The last words of a meeting, on a card at the side while you already ride. { title, art, id, text, notes }; null = gone.
  // notes: strings, or { icon, text }. The time runs only while you ride. Fork signs wait until it is gone. A tap closes it.
  say(s) {
    const w = this.word, on = !!(s && s.text);
    if (on) {
      const notes = [].concat(s.notes || []).filter(Boolean).slice(0, 3);
      w.innerHTML = `<span class="pic">${portrait(s.art, s.region, s.id)}</span><b>${esc(s.title || '')}</b><span class="txt">${esc(s.text)}</span>${notes.length ? `<span class="notes">${notes.map(n => (typeof n === 'string' ? `<span>${esc(n)}</span>` : `<span>${icon(n.icon || 'chat')}${esc(n.text || '')}</span>`)).join('')}</span>` : ''}`;
      this.sayLeft = Math.max(5000, Math.min(9000, 3200 + s.text.length * 28)); this.sayAt = performance.now();
    } else this.sayLeft = 0;
    w.classList.toggle('on', on); this.el.classList.toggle('saying', on);
  }
  // Far from the road (the fork signs make way): null, or { angle, dist }. angle in radians from straight ahead, right is positive; dist in metres.
  wayBack(w) {
    const on = !!w; if (this.last.way !== on) { this.last.way = on; this.wayEl.classList.toggle('on', on); this.fit(); }
    if (!on) return;
    const deg = Math.round(w.angle * 180 / Math.PI / 4) * 4, was = this.last.wayDeg || 0, d = was + ((deg - was) % 360 + 540) % 360 - 180;      // the short way round
    this.turn('wayDeg', this.wayEl.firstElementChild, d);
    const t = w.dist > 0 ? `, ${near(w.dist)}` : ''; if (this.last.wayDist !== t) { this.last.wayDist = t; this.wayEl.querySelector('b').textContent = t; }
  }

  prompt(label) {
    label = label || ''; if (this.last.prompt === label) return;
    this.last.prompt = label;
    const p = this.q('.prompt'); if (label) p.lastElementChild.textContent = label;
    p.classList.toggle('on', !!label);
  }
  banner(title, sub = '') {
    const b = this.q('.banner'); b.firstElementChild.innerHTML = `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(this.timers.banner); this.timers.banner = setTimeout(() => { b.classList.remove('on'); this.fit(); }, 3800); this.fit();
  }
  fork(f) {
    const key = f ? `${f.left && f.left.key}|${f.right && f.right.key}|${f.left && f.left.stopName}|${f.right && f.right.stopName}|${f.left && f.left.length}|${f.left && f.left.tip}|${f.right && f.right.tip}` : '';
    if (f && f.dist < 170 && this.sayLeft > 2500) this.sayLeft = 2500;      // the fork is close: last words make way for the signs
    if (this.last.fork === key) return;
    this.last.fork = key;
    const el = this.q('.fork');
    if (f) el.innerHTML = this.signArm(f.left, 'left') + this.signArm(f.right, 'right');
    el.classList.toggle('on', !!f); this.fit();
  }
  signArm(s, side) {
    if (!s) return '';
    // What waits on a road is only on the sign if somebody told you: spec.tips (a list) or spec.tip (one).
    const tr = (s.trouble || []).slice(0, 3), t = s.treats || {}, tips = [...new Set([...(s.tips || []), s.tip].filter(Boolean))];
    const reg = `<i class="tip">${icon('region:' + s.region)}</i>`;
    return `<div class="signarm ${side} r-${esc(s.region)}">${reg}<div class="in">
      <div class="h"><b>${esc(REGION[s.region] || s.region)}</b><span>${near(s.length)}</span></div>
      <div class="l">${icon('surface:' + s.road)}<span>${ROAD[s.road] || ''}</span>${icon(s.weather)}<span>${WEATHER[s.weather] || ''}</span></div>
      <div class="l t${tr.length < 3 ? ' few' : ''}">${tr.length ? tr.map(q => icon(q)).join('') + `<span class="words">${tr.map((q, i) => (i ? (TROUBLE[q] || q).toLowerCase() : TROUBLE[q] || q)).join(', ')}</span>` : `${icon('check')}<span>Easy going</span>`}</div>
      ${tips.length ? `<div class="l treats">${tips.map(k => `<span class="got" title="${TREAT[k] || ''}">${icon(k === 'meet' ? 'chat' : k)}${t[k] > 1 ? t[k] : ''}</span>`).join('')}<span class="words">${tips.length === 1 ? TIP[tips[0]] || '' : 'on the way'}</span></div>` : ''}
      ${s.stop ? `<div class="l end">${icon(STOP_ICON[s.stop] || 'sign')}<span>${place(s.stopName || STOP[s.stop])}</span></div>` : ''}</div></div>`;
  }
  flash() { const f = make('div', 'flash'); document.body.append(f); setTimeout(() => f.remove(), 500); }
  // A photo you just took slides in and out as a print.
  photo(dataURL, text = '') {
    const s = this.q('.snap'), im = document.createElement('img'); im.alt = ''; im.src = dataURL;
    s.replaceChildren(im, make('span', '', esc(text))); s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
    clearTimeout(this.timers.snap); this.timers.snap = setTimeout(() => s.classList.remove('on'), 3000);
  }
}
