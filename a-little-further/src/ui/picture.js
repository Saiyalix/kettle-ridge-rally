// The best picture this device can carry. Three levels ('high' "Best looking", 'mid' "Balanced", 'low' "Smoothest") and, inside a level,
// first less depth in the ground (stones and cracks worked out less far away) and calmer water, then a coarser resolution. When the player picked a level, that is what they get. When not, the real time between two pictures is
// measured while riding, and we go down one rung of the ladder below when it stutters. Up again only slowly, and a rung that stuttered
// twice is left alone, so it never flips back and forth. What worked is kept for next time. No page, no three.js in here: easy to test.
// Owner: ui.
export const LEVELS = ['high', 'mid', 'low'];
// level, resolution, depth of the ground (view.setDepth), water with ripples and mirror (view.setWater)
const LADDER = [['high', 1, 1, 1], ['high', 1, 0.5, 0.5], ['high', 0.86, 0.5, 0.5], ['high', 0.73, 0, 0.5], ['mid', 1, 1, 1], ['mid', 1, 0.4, 0.5], ['mid', 0.87, 0.4, 0.5], ['mid', 0.75, 0, 0], ['low', 1, 0, 0], ['low', 0.85, 0, 0], ['low', 0.7, 0, 0]];
const VERSION = 2, OLD = [0, 2, 3, 4, 6, 7, 8, 9, 10];        // memos from before the depth was in the ladder: where their rungs are now
const top = i => i === 0 || LADDER[i - 1][0] !== LADDER[i][0];
const SLOW = 20.5, HURT = 35, GOOD = 17.9;           // milliseconds per picture: below 49 a second is too slow, below 29 hurts, 56 and more is fine
const WINDOW = 2600, CALM = 45000, WAIT = 15000, KEEP = 10 * 864e5;

export class Picture {
  // touch: a phone starts on "Balanced", a computer on "Best looking". memo: what was learned last time (any object, or nothing).
  constructor({ touch = false, chosen = null, memo = null, scales = true, today = Date.now() } = {}) {
    this.home = touch ? LADDER.findIndex(r => r[0] === 'mid') : 0; this.scales = scales; this.chosen = LEVELS.includes(chosen) ? chosen : null; this.today = today;
    let m = memo && typeof memo === 'object' && today - memo.at < KEEP ? memo : {};
    if (m.v !== VERSION && (m.i !== undefined || m.fails)) { const f = []; if (Array.isArray(m.fails)) OLD.forEach((n, o) => { f[n] = m.fails[o]; }); m = { ...m, i: OLD[m.i], fails: f }; }
    this.fails = Array.isArray(m.fails) ? LADDER.map((_, i) => +m.fails[i] || 0) : LADDER.map(() => 0); this.told = !!(memo && memo.told); this.capped = !!m.capped;
    let i = m.i >= this.home && m.i < LADDER.length ? m.i | 0 : this.home;
    if (m.fine && i > this.home && top(i) && this.fails[i - 1] < 2) i--;            // it ran well for minutes last time: try the end of the level above
    this.i = this.fit(i); this.fine = 0; this.clear(2500);
  }
  get level() { return this.chosen || LADDER[this.i][0]; }
  get scale() { return this.chosen ? 1 : LADDER[this.i][1]; }
  get depth() { return this.chosen ? 1 : LADDER[this.i][2]; }
  get water() { return this.chosen ? 1 : LADDER[this.i][3]; }
  memo() { return { v: VERSION, i: this.i, fails: this.fails, fine: this.fine > 180000, told: this.told, capped: this.capped === true, at: this.today }; }
  choose(level) { this.chosen = LEVELS.includes(level) ? level : null; this.want = null; this.clear(2500); }
  fit(i) { while (!this.scales && LADDER[i][1] !== 1 && i > 0) i--; return i; }                  // no resolution steps on this device: whole levels only
  clear(rest = 1200) { this.rest = rest; this.sum = 0; this.list = []; }

  // Once per picture. gap: ms since the last one. ok: this picture tells something (riding, nothing being built, page visible).
  // calm: nobody minds a short hold-up now (a stop, the pause screen). Gives back true when level or scale changed.
  tick(gap, ok, calm) {
    if (this.chosen || this.capped) return false;
    if (this.want) { this.want.t += gap; if (calm || this.want.t > WAIT) { const w = this.want; this.want = null; return this.go(w.i); } }
    if (!ok || !(gap > 0) || gap > 1200) { if (this.rest < 1200) this.clear(); return false; }
    if (this.rest > 0) { this.rest -= gap; return false; }
    this.list.push(gap); this.sum += gap; const n = this.list.length; if (this.sum < WINDOW || n < 24 && this.sum < 5000) return false;
    // the average without the few longest: one hiccup is not a slow device
    const q = this.list.sort((a, b) => a - b).slice(0, Math.max(1, n - Math.ceil(n * 0.07))), ms = q.reduce((a, b) => a + b, 0) / q.length, long = this.sum; this.sum = 0; this.list = []; this.ms = ms;
    if (ms > SLOW) { this.good = 0; this.fine = 0; this.bad = (this.bad || 0) + 1; if (this.bad > 1 || ms > HURT || this.trying) return this.down(ms); return false; }
    this.bad = 0; this.trying = false; if (ms < GOOD) { this.good = (this.good || 0) + long; this.fine += long; } else this.good = 0;
    // up: only inside a level, only after a long smooth time. A better level is tried at the next start.
    if (this.good > CALM && !this.want) { this.good = 0; const j = this.i - 1; if (j >= this.home && this.fit(j) === j && LADDER[j][0] === LADDER[this.i][0] && this.fails[j] < 2) { this.trying = true; return this.go(j); } }
    return false;
  }
  down(ms) {
    if (this.want) return false; const i = this.i, last = LADDER.length - 1, next = LADDER.findIndex((r, k) => k > i && r[0] !== LADDER[i][0]), was = this.was; this.bad = 0; this.trying = false; this.fails[i]++;
    if (!this.first) this.first = { i, ms };
    let j = i + 1; if (ms > HURT || was && was.i < i && LADDER[was.i][0] === LADDER[i][0] && LADDER[was.i][1] !== LADDER[i][1] && ms > was.ms * 0.94) j = next; else if (ms > 26) j = i + 2;      // fewer pixels didn't help: it is not the pixels
    this.was = { i, ms }; if (j < 0) j = last; j = Math.min(j, last); while (!this.scales && LADDER[j][1] !== 1 && j < last) j++; j = this.fit(j);
    if (j <= i) {                                      // nothing left to take away
      if (ms > this.first.ms * 0.9 && this.first.i < i) { this.capped = true; return this.go(this.first.i); }      // it never helped (a phone saving its battery, for example): then at least the good picture
      this.capped = 'end'; return false;              // as light as it gets: stop measuring until the next start
    }
    if (LADDER[j][0] !== LADDER[i][0] && ms < HURT) { this.want = { i: j, t: 0 }; return false; }                       // another level takes a moment to build: wait for a calm spot
    return this.go(j);
  }
  go(i) { const now = () => [this.level, this.scale, this.depth, this.water].join(), was = now(); this.dropped = LEVELS.indexOf(LADDER[i][0]) > LEVELS.indexOf(this.level); this.i = i; this.fine = 0; this.good = 0; this.clear(this.dropped ? 2500 : 1200); return was !== now(); }
}
