// Everything that is not riding: title, packing, stops and people, pause, settings, scrapbook, the postcard at the end.
// Owner: ui. Every screen works with keyboard (arrows, Enter, 1-9, Esc), gamepad (stick or d-pad, A, B) and thumb.
//   const screens = new Screens(root, app); screens.show(name, data); screens.hide(); screens.name
// Buttons carry data-do="..."; what each one does is in ACTIONS below.
import { icon, hasIcon } from './icons.js';
import { portrait, scene, bikeArt, routeMap, REGION_COLOUR, esc } from './art.js';
import { REGION, km, plural } from './words.js';
import { Input, usedInput, pads } from './input.js';
import { Hud, clocks } from './hud.js';
import * as book from '../game/scrapbook.js';
import { PART } from '../game/parts.js';
import { paceAt } from '../game/balance.js';

const clock = () => performance.now(), home = Math.round(paceAt(0));      // home: the bike's top speed on the first road, km/h
const LOOKS = { high: 'Every detail, soft shadows, glowing light.', mid: 'Nearly as pretty, and easier to run.', low: 'Simple light, for when it stutters.' };
const LEAVE = ['go', 'back', 'bye', 'leave', 'skip', 'no'];      // choices that only move on; Esc picks one of these when none is marked leave: true
const partIcon = o => icon(o.part && hasIcon('part:' + o.part.id) ? 'part:' + o.part.id : o.part && o.part.icon || o.icon);
const snap = p => (p.url ? `<img src="${esc(p.url)}" alt="">` : `<div class="drawn">${scene({ region: p.region, light: p.light })}</div>`);
const jacketSvg = hex => icon('jacket').replace(/#7ba05b/g, hex);

export class Screens {
  constructor(root = document.body, app = {}) {
    this.app = app; this.name = null; this.data = null; this.trail = []; this.shownAt = 0; this.downAt = 0;
    const el = this.el = document.createElement('div'); el.id = 'screens'; root.append(el);
    el.addEventListener('pointerdown', () => { this.downAt = clock(); }, true);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-do]'); if (!b || !el.contains(b)) return;
      // the tap that opened this screen must not also choose something on it
      if (e.isTrusted && e.detail > 0 && this.downAt < this.shownAt) return;
      this.act(b);
    });
    el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const b = e.target.closest('button'); if (b && b !== document.activeElement && el.contains(b)) b.focus({ preventScroll: true }); } });
    el.addEventListener('input', e => { if (e.target.type === 'range') this.slide(e.target); });
    // Before anything else hears the key: while a screen is open, keys belong to it.
    addEventListener('keydown', e => { if (this.name && !e.ctrlKey && !e.metaKey && !e.altKey) this.key(e); }, true);
    this.pad = this.pad.bind(this);
    addEventListener('resize', () => { if (this.name === 'end') this.redraw(); });
  }

  // ---------- showing ----------
  show(name, data = {}) { this.trail = []; this.draw(name, data); }
  open(name, data = {}) { this.trail.push([this.name, this.data]); this.draw(name, data); }      // from one screen to the next, with a way back
  back() { const t = this.trail.pop(); if (t) this.draw(t[0], t[1]); }
  draw(name, data, keep = false) {
    const was = this.name, fresh = was !== name;
    this.name = name; this.data = data || {}; this.sure = null;
    if (!keep) this.shownAt = clock();
    if (Hud.current && (was === null || name === 'title' || name === 'end')) Hud.current.quiet(name === 'title' || name === 'end' || name === 'pause');
    this.el.className = fresh ? 'enter' : '';
    this.el.innerHTML = (this[name] || this.missing).call(this, this.data);
    const bd = this.el.querySelector('.talk .body');
    if (bd) { const more = () => bd.parentNode.classList.toggle('more', bd.scrollHeight - bd.scrollTop - bd.clientHeight > 14); bd.addEventListener('scroll', more, { passive: true }); more(); }
    if (this.after) { this.after(); this.after = null; }
    const h = document.documentElement; h.classList.add('screen-open'); h.dataset.screen = name;
    if (!keep) this.focusFirst();
    if (was === null) { this.padWas = null; this.padAt = 0; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.pad); }
  }
  hide() {
    if (!this.name) return;
    this.name = null; this.data = null; this.trail = []; this.el.innerHTML = ''; cancelAnimationFrame(this.raf);
    const h = document.documentElement; h.classList.remove('screen-open'); delete h.dataset.screen;
    Input.flush();
  }
  missing() { return ''; }
  redraw() {                                          // same screen, new values; the focus stays where it was
    const all = this.stops(), i = all.indexOf(document.activeElement), sc = this.el.querySelector('.page, .body'), y = sc ? sc.scrollTop : 0;
    this.draw(this.name, this.data, true);
    const now = this.stops(); if (i >= 0 && now[i]) now[i].focus({ preventScroll: true });
    const s2 = this.el.querySelector('.page, .body'); if (s2) s2.scrollTop = y;
  }

  // ---------- the screens ----------
  title() {
    const a = this.app, best = this.best();
    return `<div class="field"><h1 class="logo"><span>A Little</span><span>Further</span></h1>
      <nav class="menu">${a.canContinue ? `<button class="arm big" data-do="continue">Continue${this.savedKm()}</button>` : ''}
        <button class="arm ${a.canContinue ? '' : 'big'}" data-do="new">New trip</button>
        <div class="pair"><button class="arm pale" data-do="scrapbook">Scrapbook</button><button class="arm pale" data-do="settings">Settings</button></div></nav>
      <p class="sub">${best > 0 ? `Furthest so far: <b>${best.toFixed(1)} km</b>` : 'Pack light, pick a road, see how far you get.'}</p></div>`;
  }
  best() { const m = this.app.meta || {}; return (m.stats && m.stats.longestKm) || (m.best || 0) / 1000; }
  savedKm() { const t = this.app.saved, d = t && (t.dist ?? (t.trip && t.trip.dist)); return d > 0 ? `<small>${km(d)} km</small>` : ''; }

  pack(d) {
    const a = this.app, list = d.packs || book.packList(a.meta).filter(p => p.unlocked).slice(0, 3);
    if (!this.chosen || !list.some(p => p.id === this.chosen)) this.chosen = (list.find(p => a.meta && p.id === a.meta.pack) || list[0] || {}).id;
    const js = book.jacketList(a.meta).filter(j => j.unlocked);
    a.showPack?.(this.chosen);
    return `<div class="field packing"><h2>What do you take along?</h2>
      <div class="packs">${list.map(p => `<button class="pack" data-do="pickpack" data-v="${esc(p.id)}" aria-pressed="${p.id === this.chosen}">${icon(p.icon)}<span><b>${esc(p.name)}</b><p>${esc(p.text)}</p><p>${(p.items || []).map(esc).join(', ')}</p></span></button>`).join('')}</div>
      <div class="row"><button class="arm back pale" data-do="totitle">Back</button><button class="arm big" data-do="start" data-first>Off we go</button>${a.canContinue ? '<span class="hint">This ends your other trip.</span>' : ''}</div></div>
      <div class="wardrobe"><b>Jacket</b><div class="swatches" style="--n:${js.length};--h:${js.length > 6 ? Math.ceil(js.length / 2) : js.length}">${js.map(j => `<button class="swatch" data-do="jacket" data-v="${j.id}" aria-label="${esc(j.name)}" title="${esc(j.name)}" aria-pressed="${j.chosen}" style="--c:${j.hex}"><i></i></button>`).join('')}</div></div>`;
  }

  // A stop, a person, a shop, a choice of parts, or trouble.
  scene(s) {
    const o = s.options || [], isArm = q => q.icon === 'go' || q.icon === 'back' || (q.id === 'go' && !q.note), arms = o.filter(isArm), rest = o.filter(q => !isArm(q));
    const cards = rest.filter(q => q.part && (s.kind === 'parts' || s.kind === 'shop')), rows = rest.filter(q => !cards.includes(q));
    const num = q => `<span class="num">${o.indexOf(q) + 1}</span>`, cost = q => (q.cost > 0 ? `<span class="cost">${q.cost}${icon('coin')}</span>` : '');
    const attr = q => `data-do="option" data-v="${esc(q.id)}" data-n="${o.indexOf(q) + 1}" ${q.disabled ? 'aria-disabled="true"' : ''}`;
    const region = this.app.trip && this.app.trip.spec && this.app.trip.spec.region, cols = cards.length === 4 ? 2 : Math.max(2, Math.min(3, cards.length));
    const sub = s.sub || (s.speaker && s.speaker !== s.title ? s.speaker : '');
    return `<section class="talk k-${esc(s.kind)}" role="dialog" aria-label="${esc(s.title)}"><div class="body">
      <div class="tale"><div class="head"><div class="pic">${portrait(s.art, region, s.kind === 'meet' ? s.id : '')}</div><div><h2>${esc(s.title)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div></div>
      ${s.text ? `<p class="say">${esc(s.text)}</p>` : ''}</div>
      ${cards.length ? `<div class="cards" style="--n:${cols}" data-c="${cards.length}">${cards.map(q => `<button class="card" ${attr(q)}>${num(q)}${partIcon(q)}<b>${esc(q.label)}</b><span class="note">${esc(q.note || q.part.text)}</span>${q.disabled && q.why && q.why !== q.note ? `<span class="note">${esc(q.why)}</span>` : ''}${cost(q)}</button>`).join('')}</div>` : ''}
      ${rows.length ? `<div class="opts" ${rows.length > 5 ? 'data-lots' : ''} ${rows.length > 3 ? 'data-many' : ''}>${rows.map(q => `<button class="opt" ${attr(q)}>${partIcon(q)}<span><b>${esc(q.label)}</b>${q.note ? `<span class="note">${esc(q.note)}</span>` : ''}</span>${cost(q) || '<span></span>'}${num(q)}</button>`).join('')}</div>` : ''}</div>
      <div class="foot"><button class="morehint" data-do="down" tabindex="-1" aria-label="More choices below"><i></i></button>${this.purse()}<span class="grow"></span>${arms.map(q => `<button class="arm ${q.icon === 'back' ? 'back pale' : 'big'}" ${attr(q)}>${esc(q.label)}</button>`).join('')}</div></section>`;
  }
  purse() {
    const t = this.app.trip; if (!t) return '';
    const bar = (v, label, ic) => `<span role="img" aria-label="${label} ${Math.round(v * 100)}%">${icon(ic)}<span class="gauge ${v <= 0.2 ? 'low' : ''}"><i style="transform:scaleX(${Math.max(0, Math.min(1, v)).toFixed(2)})"></i></span></span>`, it = t.items || {};
    return `<div class="purse"><span aria-label="${t.coins} coins">${icon('coin')}${Math.floor(t.coins)}</span>${bar(t.fuel / (t.tank || 100), 'Fuel', 'fuel')}${bar(t.health / 100, 'Bike', 'wrench')}${it.can ? `<span class="more" aria-label="Spare cans: ${it.can}">${icon('can')}${it.can}</span>` : ''}${it.kit ? `<span class="more" aria-label="Repair kits: ${it.kit}">${icon('tools')}${it.kit}</span>` : ''}</div>`;
  }

  pause() {
    const t = this.app.trip || {}, jobs = t.jobs || [], it = t.items || {}, has = t.topSpeed || (t.parts || []).length || it.can || it.kit;
    return `<div class="field">${t.fuel != null ? clocks(t) : ''}<h2>Having a break</h2>
      <p class="sub">${t.dist != null ? `Day ${t.day || 1}, ${km(t.dist)} km from home.` : ''}${jobs.length ? ` ${jobs.map(j => esc(j.text || '')).filter(Boolean).join('. ')}.` : ''}</p>
      <nav class="menu"><button class="arm big" data-do="resume">Ride on</button>
        ${has ? '<button class="arm pale" data-do="bag">Bike and bags</button>' : ''}<button class="arm pale" data-do="settings">Settings</button>
        <div class="pair"><button class="arm pale" data-do="home">Call it a day</button><button class="arm pale" data-do="leave">Title</button></div></nav>
      <p class="keys">${[['W A S D', 'ride'], ['Space', 'brake'], ['E', 'stop'], ['F', 'photo'], ['H', 'horn'], ['C', 'camera'], ['R', 'back on the road']].map(k => `<span><kbd>${k[0]}</kbd> ${k[1]}</span>`).join('')}</p></div>`;
  }
  // What you carry: spare can and repair kit (usable here), parts, and parts that like each other.
  bag() {
    const t = this.app.trip || {}, all = t.partList || (t.parts || []).map(id => PART[id]).filter(Boolean), it = t.items || {};
    const use = (id, label, note, full) => (it[id] ? `<div>${icon(id === 'can' ? 'can' : 'tools')}<span><b>${label}</b> ${note}</span><button class="arm" data-do="use" data-v="${id}" ${full ? 'aria-disabled="true"' : ''}>Use</button></div>` : '');
    return `<div class="field wide"><div class="row"><button class="arm back pale" data-do="back" data-first>Back</button><h2>Bike and bags</h2>${t.topSpeed ? `<p class="pace">${icon('engine')}<span><b>Top speed ${t.topSpeed} km/h.</b> ${t.topSpeed > home ? `It was ${home} when you left home.` : 'It gets quicker on every new road.'}</span></p>` : ''}</div><div class="bagged">
      ${use('can', plural(it.can, 'spare can'), `+${t.canSize || 28}% petrol`, t.fuel >= (t.tank || 100) - 5)}${use('kit', plural(it.kit, 'repair kit'), `Mends ${t.kitSize || 25}%`, t.health >= 95)}
      ${all.map(p => `<div>${partIcon({ part: p })}<span><b>${esc(p.name)}</b> ${esc(p.text)}</span></div>`).join('')}${(t.pairList || []).map(p => `<div>${icon('star')}<span><b>${esc(p.name)}</b> ${esc(p.text)}</span></div>`).join('')}</div></div>`;
  }

  settings() {
    const s = this.app.settings || {}, touch = document.documentElement.classList.contains('has-touch');
    const vol = (k, label) => { const v = Math.round((s[k] ?? 0.7) * 100); return `<label class="set"><b>${label}</b><input type="range" min="0" max="100" step="5" value="${v}" data-k="${k}" style="--v:${v}" aria-label="${label}"></label>`; };
    const seg = (k, label, cur, opts, hint = '', all = '') => `<div class="set${all}"><b>${label}</b><div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-do="set" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === v}">${t}</button>`).join('')}</div>${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
    const yes = [['true', 'On'], ['false', 'Off']], q = s.quality || (this.app.quality ? this.app.quality() : 'high');
    return `<div class="field wide"><div class="row"><button class="arm back pale" data-do="back" data-first>Back</button><h2>Settings</h2></div><div class="sets">
      ${vol('sound', 'Sounds')}${vol('music', 'Music')}
      ${seg('assist', 'Riding help', s.assist !== false, yes, 'Follows the road a little for you.')}
      ${seg('autoGas', 'Gas by itself', !!s.autoGas, yes, 'You only steer and brake.')}
      ${seg('camera', 'Camera', s.camera === 'far' ? 'far' : 'near', [['near', 'Close'], ['far', 'Further']])}
      ${touch ? seg('steering', 'Steering', s.steering === 'tilt' ? 'tilt' : 'buttons', [['buttons', 'Thumb'], ['tilt', 'Tilt']], this.tiltNote || '') : ''}
      ${seg('quality', 'Graphics', q, [['high', 'Best looking'], ['mid', 'Balanced'], ['low', 'Smoothest']], LOOKS[q] + (s.quality ? '' : ' Picked for you.'), ' all')}
      </div></div>`;
  }

  scrapbook(d) {
    const a = this.app, tab = d.tab || 'cards', m = a.meta, st = m.stats || {};
    const tabs = [['cards', 'Postcards'], ['photos', 'Photos'], ['jackets', 'Jackets'], ['numbers', 'All trips']];
    let page = '';
    if (tab === 'cards') {
      const all = book.cardList(m), have = all.filter(c => c.have).length;
      page = `<p class="count">${have ? `${have} of ${all.length} postcards. The rest are out there somewhere.` : 'No postcards yet. You get them for places, people and odd moments on the road.'}</p><div class="grid">${[...all.filter(c => c.have), ...all.filter(c => !c.have)].map(c => this.card(c)).join('')}</div>`;
    } else if (tab === 'photos') {
      const ph = (d.photos || m.photos || (a.trip && a.trip.photos) || []).filter(Boolean);
      page = ph.length ? `<div class="pics">${ph.map(p => `<figure>${snap(p)}<figcaption>${esc(p.title || p.text || [REGION[p.region], p.km != null ? `${(+p.km).toFixed(1)} km` : '', p.day ? `day ${p.day}` : ''].filter(Boolean).join(', '))}</figcaption></figure>`).join('')}</div>` : '<p class="empty">No photos to show yet. Stop at a photo spot or press the camera button while you ride, and they turn up here until you set off again.</p>';
    } else if (tab === 'jackets') {
      page = `<div class="wear">${book.jacketList(m).map(j => (j.unlocked ? `<button data-do="jacket" data-v="${j.id}" aria-pressed="${j.chosen}">${jacketSvg(j.hex)}<b>${esc(j.name)}</b><span>${j.chosen ? 'Wearing this' : 'Put it on'}</span></button>` : `<div>${icon('lock')}<b>${esc(j.name)}</b><span>After ${j.needKm} km in all</span></div>`)).join('')}</div>`;
    } else {
      const n = book.nextUnlock(m), row = [[(st.km || 0).toFixed(1), 'kilometres in all'], [(st.longestKm || 0).toFixed(1), 'kilometres on the longest trip'], [st.trips, 'trips'], [st.longestDays, 'days on the longest trip'], [st.people, 'people met'], [st.photos, 'photos'], [st.jobs, 'deliveries'], [st.parts, 'parts found'], [st.rescues, 'times a friend came out']];
      page = st.trips ? `<div class="stats">${row.map(r => `<div class="stat"><b>${r[0] || 0}</b><span>${r[1]}</span></div>`).join('')}</div>${n ? `<p class="count" style="margin-top:22px">Next: ${esc(n.name)}, a new ${n.kind}, in ${Math.max(0.1, n.inKm).toFixed(1)} km.</p>` : ''}` : '<p class="empty">Nothing to count yet. Go for a ride first.</p>';
    }
    return `<div class="book"><header><h2>Scrapbook</h2><div class="tabs">${tabs.map(t => `<button data-do="tab" data-v="${t[0]}" aria-pressed="${t[0] === tab}">${t[1]}</button>`).join('')}</div><button class="arm back pale" data-do="back">Back</button></header><div class="page">${page}</div></div>`;
  }
  card(c) {
    if (!c.have) return `<div class="pc no"><div class="sc">${icon({ places: 'map', stops: 'cup', distance: 'sign', people: 'chat' }[c.group] || 'question')}</div><b>${{ places: 'A place', stops: 'A stop', distance: esc(c.title), people: 'Someone you meet', odd: 'Something odd' }[c.group] || 'Not yet'}</b></div>`;
    return `<div class="pc"><div class="sc">${cardArt(c)}</div><b>${esc(c.title)}</b><span>${esc(c.line)}</span></div>`;
  }

  end(s) {                                           // s = trip.summary()
    const t = this.app.trip || {}, dist = s.km ?? (s.dist ?? t.dist ?? 0) / 1000, days = s.days ?? t.day ?? 1;
    const legs = (s.log || s.legs || []).filter(q => q.km !== 0 || s.log.length === 1).map(q => ({ region: q.region, km: q.km || 0.1, stop: q.stop, name: q.stopName || q.name }));
    const top = (s.stats && Math.round(s.stats.fastest || 0)) || s.topSpeed || t.topSpeed || 0;      // fastest really ridden if the trip keeps it, else what the bike could do
    const why = s.title || 'What a trip', met = s.people || s.met || [], jobs = (s.stats && s.stats.jobs) || s.jobs || 0;
    const lines = [s.why, ...(s.lines && s.lines.length ? s.lines : [s.line])].filter(Boolean);
    if (Array.isArray(met) && met.length > 1) lines.push(`Met ${met.slice(0, 6).map(q => (typeof q === 'string' ? q : q.name).split(',')[0]).join(', ')}${met.length > 6 ? ' and more' : ''}.`);
    const all = s.photos || t.photos || [], shot = all.filter(p => p && p.url).slice(-1)[0] || all.slice(-1)[0];
    const un = s.unlocks || [], cards = s.cards || s.newCards || [], news = [...un.map(u => `<div>${u.kind === 'jacket' ? jacketSvg(u.hex || '#7ba05b') : icon(u.icon || 'pack')}<span>New ${esc(u.kind)}: <b>${esc(u.name)}</b></span></div>`)];
    const cardNames = cards.map(q => (typeof q === 'string' ? (book.POSTCARD[q] || {}).title : q.title)).filter(Boolean);
    if (cardNames.length) news.push(`<div${cardNames.length > 1 ? ` data-count="${cardNames.length}"` : ''}>${icon('postcard')}<span>${cardNames.length > 2 ? `<b>${cardNames.length} new postcards</b>` : `New ${cardNames.length > 1 ? 'postcards' : 'postcard'}: <b>${cardNames.map(esc).join('</b> and <b>')}</b>`}</span></div>`);
    if (s.longest) news.unshift(`<div>${icon('flag')}<span><b>Furthest trip yet</b></span></div>`);
    const seen = [...new Set(legs.map(l => l.region))], people = Array.isArray(met) ? met.length : met | 0;
    // a small card tells fewer of the lines, never half a line
    const fit = () => { const st = this.el.querySelector('.story'); if (!st) return;
      const nc = this.el.querySelector('.news [data-count] span'); if (nc && nc.offsetHeight > 26) nc.innerHTML = `<b>${nc.parentNode.dataset.count} new postcards</b>`;   // two names need more than one line: say how many
      const ps = [...st.children]; ps.forEach(q => { q.hidden = false; }); for (let i = ps.length - 1; i > 0 && st.scrollHeight > st.clientHeight + 2; i--) ps[i].hidden = true; };
    this.after = () => { fit(); document.fonts?.ready.then(fit); const m = this.el.querySelector('.mapside'), k = 640 / (m.clientWidth || 640) * (innerHeight < 480 ? 0.8 : 1), old = m.querySelector('.route'); if (old) old.remove(); m.insertAdjacentHTML('afterbegin', routeMap(legs.length ? legs : [{ region: 'meadow', km: Math.max(0.1, dist) }], { w: m.clientWidth * k, h: m.clientHeight * k, foot: innerHeight < 480 || innerWidth < 700 ? 6 : 50 * k, max: innerHeight < 480 ? 5 : 8, fs: innerHeight < 480 || innerWidth < 700 ? 13.5 * k : 14.5, seed: s.seed || t.seed || 1 })); };
    return `<div class="endwrap"><article class="postcard"><div class="mapside"><h2 class="title">${esc(why)}</h2>
        <div class="legend">${seen.map(r => `<span><i style="background:${REGION_COLOUR[r]}"></i>${REGION[r] || ''}</span>`).join('')}</div></div>
      <div class="write"><div class="top"><div><div class="big">${dist.toFixed(1)} <small>km</small></div><p class="days">${[plural(days, 'day'), people ? `${plural(people, 'person', 'people')} met` : '', jobs ? plural(jobs, 'delivery', 'deliveries') : '', top > home ? `up to ${top} km/h` : ''].filter(Boolean).join(', ')}</p></div><div class="stampbox">${bikeArt()}</div></div>
        <div class="story">${lines.slice(0, 7).map(q => `<p>${esc(q)}</p>`).join('')}</div><div class="low"><div class="news">${news.slice(0, 4).join('')}</div>${shot ? `<div class="shot">${snap(shot)}</div>` : ''}</div></div></article>
      <div class="endbtns"><button class="arm back pale" data-do="totitle">Title</button><button class="arm pale" data-do="scrapbook">Scrapbook</button><button class="arm big" data-do="new" data-first>One more trip</button></div></div>`;
  }

  // ---------- what the buttons do ----------
  act(b) {
    const a = this.app, v = b.dataset.v, k = b.dataset.k;
    if (b.getAttribute('aria-disabled') === 'true') { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
    switch (b.dataset.do) {
      case 'continue': return a.continueTrip();
      case 'new': this.chosen = null; return a.newTrip();
      case 'start': return a.startTrip(this.chosen);
      case 'pickpack': this.chosen = v; this.redraw(); if (document.documentElement.dataset.input !== 'touch') this.el.querySelector('[data-do=start]').focus(); return;
      case 'jacket': (a.setJacket ? a.setJacket(v) : book.setJacket(a.meta, v)); return this.redraw();
      case 'totitle': return a.toTitle();
      case 'option': return this.pick(v);
      case 'resume': return a.resume();
      case 'home': case 'leave': return this.ask(b, b.dataset.do === 'home' ? ['End the trip?', () => a.goHome()] : ['Sure?', () => a.toTitle()]);
      case 'settings': case 'scrapbook': case 'bag': return this.open(b.dataset.do);
      case 'use': if (a.trip.useItem) a.trip.useItem(v); return this.redraw();
      case 'down': return this.el.querySelector('.body').scrollBy({ top: 200, behavior: 'smooth' });
      case 'back': return this.back();
      case 'tab': this.data = { ...this.data, tab: v }; this.redraw(); this.el.querySelector('.page').scrollTop = 0; return;
      case 'set': return this.set(k, v === 'true' ? true : v === 'false' ? false : v);
    }
  }
  pick(id) { if (this.picking) return; this.picking = true; try { this.app.choose(id); } finally { this.picking = false; } }
  ask(b, [text, yes]) { if (this.sure === b) return yes(); this.sure = b; b.textContent = text; b.classList.remove('pale'); b.classList.add('ask'); }
  set(k, v) {
    this.app.setSetting(k, v);
    if (k === 'steering') {
      this.tiltNote = '';
      if (v === 'tilt') { this.tiltNote = 'Trying it. Tilt the phone a little.'; const say = () => { const i = Input.current; this.tiltNote = i && i.tilt.ok ? 'Works. Hold the phone level to go straight.' : 'This phone or page does not share its tilt, so the thumb pad stays.'; if (!(i && i.tilt.ok) && this.app.settings.steering === 'tilt') this.app.setSetting('steering', 'buttons'); if (this.name === 'settings') this.redraw(); }; setTimeout(say, 1100); }
    }
    this.redraw();
  }
  slide(n) { n.style.setProperty('--v', n.value); this.app.setSetting(n.dataset.k, +n.value / 100); }

  // ---------- keyboard and gamepad ----------
  stops() { return [...this.el.querySelectorAll('button, input')].filter(n => n.offsetParent !== null && n.tabIndex >= 0); }
  focusFirst() {
    const all = this.stops(), first = this.el.querySelector('[data-first], .tabs [aria-pressed=true]') || all.find(n => n.getAttribute('aria-disabled') !== 'true') || all[0];
    if (first) first.focus({ preventScroll: true });
  }
  key(e) {
    const c = e.code; let used = true; usedInput('keys');
    const ready = clock() - this.shownAt > 280 && !e.repeat, foc = document.activeElement;
    if (/^Arrow/.test(c) || /^Key[WASD]$/.test(c)) this.move({ ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }[c], e.repeat);
    else if (c === 'Enter' || c === 'NumpadEnter' || c === 'KeyE' || c === 'Space') { if (ready) this.press(); }
    else if (/^(Digit|Numpad)[1-9]$/.test(c) && this.name === 'scene') { const b = this.el.querySelector(`[data-n="${c.slice(-1)}"]`); if (b && ready) { b.focus(); this.act(b); } }
    else if (c === 'Escape' || c === 'KeyP') { if (ready) this.out(); }
    else used = c === 'Tab' ? false : !/^F\d/.test(c);
    if (used && c !== 'Tab') { if (!/^F\d/.test(c)) e.preventDefault(); }
    e.stopImmediatePropagation();
  }
  press() { const f = document.activeElement; if (f && this.el.contains(f) && f.dataset.do) this.act(f); else if (!f || !this.el.contains(f)) this.focusFirst(); }
  out() {                                            // Esc or B: the polite way off this screen
    if (this.trail.length) return this.back();
    if (this.name === 'pause') return this.app.resume();
    if (this.name === 'pack' || this.name === 'end') return this.app.toTitle();
    if (this.name === 'title') return this.open('settings');
    if (this.name === 'scene') {                     // the choice marked leave: true, else one that only moves on, else the only one there is
      const o = (this.data.options || []).filter(q => !q.disabled), q = o.find(x => x.leave) || LEAVE.map(id => o.find(x => x.id === id)).find(Boolean) || (o.length === 1 ? o[0] : null);
      if (q) return this.pick(q.id);
      const box = this.el.querySelector('.talk .body'); box.classList.remove('nope'); void box.offsetWidth; box.classList.add('nope'); return this.focusFirst();      // a real choice: the options give a little shake
    }
    if (this.app.toTitle) this.app.toTitle();
  }
  move(dir, held) {
    const f = document.activeElement, all = this.stops();
    if (!f || !this.el.contains(f)) return this.focusFirst();
    if (f.type === 'range' && (dir === 'left' || dir === 'right')) { f.value = +f.value + (dir === 'left' ? -5 : 5); return this.slide(f); }
    const page = this.el.querySelector('.page');
    const a = f.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2, side = dir === 'left' || dir === 'right', sg = dir === 'left' || dir === 'up' ? -1 : 1;
    let best = null, bd = 1e9;
    for (const n of all) if (n !== f) {
      const r = n.getBoundingClientRect(), dx = side ? ((r.left + r.right) / 2 - ax) * sg : Math.max(0, Math.max(r.left - a.right, a.left - r.right)), dy = side ? Math.max(0, Math.max(r.top - a.bottom, a.top - r.bottom)) : ((r.top + r.bottom) / 2 - ay) * sg;
      const go = side ? dx : dy, off = side ? dy : dx; if (go < 4) continue;
      if (side && off > 30) continue;
      const d = go + off * 2.5 + (side ? Math.abs((r.top + r.bottom) / 2 - ay) : Math.abs((r.left + r.right) / 2 - ax)) * 0.15 + (side && off > 0 ? 500 : 0) + r.left * 0.02; if (d < bd) { bd = d; best = n; }
    }
    if (page && !side && (!best || !page.contains(best)) && !(sg < 0 && page.scrollTop <= 0)) return page.scrollBy({ top: sg * 140, behavior: held ? 'auto' : 'smooth' });
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); }
  }
  pad() {
    if (!this.name) return;
    this.raf = requestAnimationFrame(this.pad);
    const p = pads()[0]; if (!p) return;
    const b = i => !!(p.buttons[i] && p.buttons[i].pressed), x = p.axes[0] || 0, y = p.axes[1] || 0, t = clock();
    const now = { ok: b(0) || b(2), out: b(1), start: b(9), left: b(14) || x < -0.6, right: b(15) || x > 0.6, up: b(12) || y < -0.6, down: b(13) || y > 0.6 }, was = this.padWas;
    this.padWas = now; if (!was) return;
    if (Object.values(now).some(Boolean)) usedInput('pad');
    for (const d of ['left', 'right', 'up', 'down']) if (now[d] && (!was[d] || t > this.padAt)) { this.padAt = t + (was[d] ? 130 : 380); this.move(d, was[d]); return; }
    if (t - this.shownAt < 280) return;
    if (now.ok && !was.ok) this.press(); else if (now.out && !was.out) this.out(); else if (now.start && !was.start && this.name === 'pause') this.app.resume();
  }
}

// The picture on a postcard, from its id.
const PEOPLE_ART = { mika: 'rider', doris: 'sheep', walter: 'oldman', transalps: 'transalps', dog: 'dog', lotte: 'oldwoman', painter: 'painter', kofi: 'cyclist', letter: 'letter', wedding: 'camper', gig: 'musician', bear: 'mechanic', lighthouse: null,
  goat: 'goat', sign: 'sign', owl: 'stars', saturn: 'stars', stars: 'stars', cat: 'cat', hat: 'hatcow', rescue: 'van', boots: 'hiker', paidfor: 'cup', umbrella: 'rain', rain5: 'rain', falls5: 'rider', air: 'bike', passport: 'fisherman', home: 'bike', glove: 'rider', guestbook: 'letter' };
const PLACE_ART = { lighthouse: 'coast', snowman: 'snow', leaves: 'autumn', stones: 'coast', allregions: 'canyon', km5: 'meadow', km10: 'pines', km15: 'coast', km20: 'autumn', km30: 'canyon', km40: 'snow', km50: 'meadow', km75: 'canyon', km100: 'pines' };
export function cardArt(c) {
  const [a, b] = c.id.split('_');
  if (REGION[a]) return scene({ region: a, light: b });
  if (a === 'stop') return scene({ region: { fuel: 'canyon', garage: 'pines', cafe: 'meadow', market: 'autumn', camp: 'pines', view: 'coast' }[b], stop: b, light: b === 'camp' ? 'night' : 'day' });
  if (PEOPLE_ART[c.id]) return scene({ art: PEOPLE_ART[c.id], face: { lotte: 'granny', kofi: 'photographer', gig: 'gig', walter: 'walter', painter: 'painter', bear: 'bea_bear', wedding: 'rings', passport: 'stamp', saturn: 'stargazer' }[c.id] });
  return scene({ region: PLACE_ART[c.id] || 'meadow', light: /^km/.test(c.id) ? 'golden' : 'day', post: /^km/.test(c.id) ? c.id.slice(2) : '', extra: c.id });
}
