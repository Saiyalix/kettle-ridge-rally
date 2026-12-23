// What you see while riding: two dials, how far, what is next, and signs. Quiet on purpose. Owner: ui.
// Writes to the page only when a value on it really changes.
import { icon } from './icons.js';
import { esc } from './art.js';
import { REGION, ROAD, WEATHER, STOP, STOP_ICON, TROUBLE, TREAT, near } from './words.js';

const TIP = { parcel: 'a parcel', can: 'spare petrol', tools: 'lost tools', meet: 'somebody', photo: 'a photo spot', ramp: 'a good bump', coins: 'plenty of coins' };
const make = (tag, cls, html = '') => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };

// A round clock like the ones behind the bike's screen. Needle from -120 to +120 degrees.
const dial = (id, ic, a, b) => {
  const pt = (deg, r) => { const t = (deg - 90) * Math.PI / 180; return `${(32 + Math.cos(t) * r).toFixed(1)} ${(32 + Math.sin(t) * r).toFixed(1)}`; };
  const ticks = [-120, -60, 0, 60, 120].map(d => `<path d="M${pt(d, 25)}L${pt(d, d % 120 ? 21.500 : 19.500)}"/>`).join('');
  return `<div class="dial ${id}" role="img"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" class="rim"/><circle cx="32" cy="32" r="28" class="face"/>
    <path d="M${pt(-120, 25)}A25 25 0 0 1 ${pt(-72, 25)}" class="red"/><g class="ticks">${ticks}</g><g class="needle"><path d="M32 36L30 32L32 11L34 32Z"/></g><circle cx="32" cy="32" r="4" class="hub"/>
    <circle cx="32" cy="49" r="5" class="lamp"/></svg><span class="mark">${icon(ic)}</span></div>`;
};

export class Hud {
  constructor(root = document.body) {
    this.on = false; this.last = {}; this.live = []; this.timers = {};
    const el = this.el = make('div', 'hud'); el.id = 'hud';
    el.innerHTML = `
      <div class="tl">${dial('fuel', 'fuel')}${dial('bike', 'wrench')}
        <div class="odo"><div class="far"><b data-k="dist">0.0</b><span>km</span><em data-k="best"></em></div>
          <div class="next"><span data-k="nexticon"></span><span data-k="next"></span></div>
          <div class="speed"><b data-k="speed">0</b> km/h</div></div></div>
      <div class="tr"><div class="bits"><div class="money"><b data-k="coins">0</b>${icon('coin')}</div><div class="with" data-k="with"></div></div>
        <div class="sky"><svg viewBox="0 0 72 40" aria-hidden="true"><path d="M8 34A28 28 0 0 1 64 34" class="arc"/><g class="orb"><circle cx="36" cy="6" r="6"/></g><path d="M2 34H70" class="ground"/></svg><span data-k="day">Day 1</span></div>
        <button class="hudbtn" data-act="pause" aria-label="Pause">${icon('pause')}</button></div>
      <div class="fork" aria-live="polite"></div>
      <div class="banner"><div></div></div>
      <button class="prompt" data-act="use" tabindex="-1"><kbd></kbd><span></span></button>
      <div class="snap"></div>`;
    this.toasts = make('div', 'toasts'); this.toasts.setAttribute('role', 'status');
    root.append(el, this.toasts);
    this.k = {}; el.querySelectorAll('[data-k]').forEach(n => { this.k[n.dataset.k] = n; });
    this.q = s => el.querySelector(s);
    this.fuelN = this.q('.fuel .needle'); this.bikeN = this.q('.bike .needle'); this.orb = this.q('.orb');
  }

  show(on) {
    on = !!on; if (on === this.on) return;
    this.on = on;
    this.el.classList.toggle('on', on);
    document.documentElement.classList.toggle('riding', on);
    if (!on) { this.fork(null); this.prompt(null); }
  }
  // text or html into a named slot, only when it changed
  put(key, v, html) { if (this.last[key] === v) return false; this.last[key] = v; if (html) this.k[key].innerHTML = v; else this.k[key].textContent = v; return true; }
  flag(node, cls, on) { const id = cls + node.className.split(' ')[1]; if (this.last[id] === on) return; this.last[id] = on; node.classList.toggle(cls, on); }
  turn(key, node, deg) { deg = Math.round(deg); if (this.last[key] === deg) return; this.last[key] = deg; node.style.transform = `rotate(${deg}deg)`; }

  // s.speed is in km/h, distances in metres.
  update(s) {
    const tank = s.tank || 100, fuel = Math.max(0, Math.min(1, s.fuel / tank)), health = Math.max(0, Math.min(1, s.health / 100));
    this.turn('nf', this.fuelN, -120 + 240 * fuel); this.turn('nb', this.bikeN, -120 + 240 * health);
    const df = this.q('.dial.fuel'), db = this.q('.dial.bike');
    this.flag(df, 'low', s.fuel <= 20); this.flag(db, 'low', !!s.limp || s.health <= 20);
    const lf = `Fuel ${Math.round(s.fuel / 10) * 10}%`, lb = `Bike ${Math.round(s.health / 10) * 10}%`;
    if (this.last.lf !== lf) { this.last.lf = lf; df.setAttribute('aria-label', lf); }
    if (this.last.lb !== lb) { this.last.lb = lb; db.setAttribute('aria-label', lb); }

    this.put('dist', ((s.dist || 0) / 1000).toFixed(1));
    const b = s.best || 0, gap = b - s.dist;
    this.put('best', b < 500 ? '' : gap <= 0 ? 'Your furthest yet' : gap < 1500 ? `Best ${(b / 1000).toFixed(1)}` : '');
    this.put('speed', String(Math.round(s.speed || 0)));
    const stop = s.toStop != null && s.toStop > 0 && s.toStop < 1e6;
    this.put('next', stop ? `${near(s.toStop)} to ${s.stopName || STOP[s.stopKind] || 'the next stop'}` : '');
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
  bump(node) { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); }

  // { icon, text, tone }. The same kind of gain twice in a row counts up in one slip.
  toast(t) {
    if (!t || !t.text) return;
    const m = /^\+(\d+)(.*)$/.exec(t.text), key = t.icon + '|' + (m ? m[2] : t.text);
    let x = this.live.find(q => q.key === key);
    if (x) { if (m) x.n += +m[1]; x.txt.textContent = m ? `+${x.n}${m[2]}` : t.text; this.bump(x.el); }
    else {
      if (this.live.length >= 3) this.drop(this.live[0]);
      const tone = ['good', 'bad', 'info'].includes(t.tone) ? t.tone : 'info', el = make('div', 'toast ' + tone, `${icon(t.icon || 'chat')}<span></span>`);
      x = { key, el, n: m ? +m[1] : 0, txt: el.lastChild }; x.txt.textContent = t.text;
      this.live.push(x); this.toasts.append(el);
    }
    clearTimeout(x.timer); x.timer = setTimeout(() => this.drop(x), 2400 + Math.min(2600, t.text.length * 45));
  }
  drop(x) { const i = this.live.indexOf(x); if (i < 0) return; this.live.splice(i, 1); clearTimeout(x.timer); x.el.classList.add('out'); setTimeout(() => x.el.remove(), 260); }

  prompt(label) {
    label = label || ''; if (this.last.prompt === label) return;
    this.last.prompt = label;
    const p = this.q('.prompt'); if (label) p.lastElementChild.textContent = label;
    p.classList.toggle('on', !!label);
  }
  banner(title, sub = '') {
    const b = this.q('.banner'); b.firstElementChild.innerHTML = `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(this.timers.banner); this.timers.banner = setTimeout(() => b.classList.remove('on'), 3800);
  }
  fork(f) {
    const key = f ? `${f.left && f.left.key}|${f.right && f.right.key}|${f.left && f.left.stopName}|${f.right && f.right.stopName}|${f.left && f.left.length}|${f.left && f.left.tip}|${f.right && f.right.tip}` : '';
    if (this.last.fork === key) return;
    this.last.fork = key;
    const el = this.q('.fork');
    if (f) el.innerHTML = this.signArm(f.left, 'left') + this.signArm(f.right, 'right');
    el.classList.toggle('on', !!f);
  }
  signArm(s, side) {
    if (!s) return '';
    // What waits on a road is only on the sign if somebody told you: spec.tips (a list) or spec.tip (one).
    const tr = (s.trouble || []).slice(0, 3), t = s.treats || {}, tips = [...new Set([...(s.tips || []), s.tip].filter(Boolean))];
    const reg = `<i class="tip">${icon('region:' + s.region)}</i>`;
    return `<div class="signarm ${side} r-${esc(s.region)}">${reg}<div class="in">
      <div class="h"><b>${esc(REGION[s.region] || s.region)}</b><span>${near(s.length)}</span></div>
      <div class="l">${icon('surface:' + s.road)}<span>${ROAD[s.road] || ''}</span>${icon(s.weather)}<span>${WEATHER[s.weather] || ''}</span></div>
      <div class="l t${tr.length < 2 ? ' one' : ''}">${tr.length ? tr.map(q => icon(q)).join('') + `<span class="words">${tr.map((q, i) => (i ? (TROUBLE[q] || q).toLowerCase() : TROUBLE[q] || q)).join(', ')}</span>` : `${icon('check')}<span>Easy going</span>`}</div>
      ${tips.length ? `<div class="l treats">${tips.map(k => `<span class="got" title="${TREAT[k] || ''}">${icon(k === 'meet' ? 'chat' : k)}${t[k] > 1 ? t[k] : ''}</span>`).join('')}<span class="words">${tips.length === 1 ? TIP[tips[0]] || '' : 'on the way'}</span></div>` : ''}
      ${s.stop ? `<div class="l end">${icon(STOP_ICON[s.stop] || 'sign')}<span>${esc(s.stopName || STOP[s.stop])}</span></div>` : ''}</div></div>`;
  }
  flash() { const f = make('div', 'flash'); document.body.append(f); setTimeout(() => f.remove(), 500); }
  // A photo you just took slides in and out as a print.
  photo(dataURL, text = '') {
    const s = this.q('.snap'), im = document.createElement('img'); im.alt = ''; im.src = dataURL;
    s.replaceChildren(im, make('span', '', esc(text))); s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
    clearTimeout(this.timers.snap); this.timers.snap = setTimeout(() => s.classList.remove('on'), 3000);
  }
}
