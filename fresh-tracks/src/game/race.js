// Race progress and timing. Owner: gameplay.
// Feeds on the bike's position along the road every physics step and says when a split, a lap or the
// finish is crossed, with the crossing time worked out between two steps (so times are to the millisecond).

import { alongDelta } from '../track/query.js';

export const GRID_BACK = 6;      // the bike waits this many metres behind the start line

// Where a ride starts: just behind the start line.
export function gridS(T) {
  return T.closed ? T.length - GRID_BACK : T.startS - GRID_BACK;
}

export class Progress {
  constructor(T, laps = 1) {
    this.T = T;
    this.laps = T.closed ? Math.max(1, laps | 0) : 1;
    const L = T.length;
    const sec = T.sectors.map(i => i * T.ds);
    this.marks = [];                   // { at: metres from the start line, type: 'split' | 'lap' | 'finish', lap, sector }
    if (T.closed) {
      for (let l = 0; l < this.laps; l++) {
        this.marks.push({ at: l * L + sec[0], type: 'split', lap: l, sector: 1 });
        this.marks.push({ at: l * L + sec[1], type: 'split', lap: l, sector: 2 });
        this.marks.push({ at: (l + 1) * L, type: l === this.laps - 1 ? 'finish' : 'lap', lap: l, sector: 3 });
      }
    } else {
      this.marks.push({ at: sec[0] - T.startS, type: 'split', lap: 0, sector: 1 });
      this.marks.push({ at: sec[1] - T.startS, type: 'split', lap: 0, sector: 2 });
      this.marks.push({ at: T.timed, type: 'finish', lap: 0, sector: 3 });
    }
    this.total = this.marks[this.marks.length - 1].at;
    this.reset();
  }

  reset() {
    this.dist = -GRID_BACK; this.lastS = null; this.next = 0; this.done = false;
    this.lap = 0; this.lapStart = 0; this.lapTimes = []; this.splits = []; this.finishTime = null;
  }

  // s = the bike's distance along the road (hit.s); t = race time after this step; dt = step length.
  // Returns the mark crossed in this step (or null), with .time filled in.
  update(s, t, dt) {
    const T = this.T, before = this.dist;
    if (this.lastS === null) { this.lastS = s; return null; }
    if (T.closed) this.dist += alongDelta(T, this.lastS, s);
    else this.dist = s - T.startS;
    this.lastS = s;
    if (this.done) return null;
    const m = this.marks[this.next];
    if (this.dist < m.at) return null;
    const f = this.dist > before ? (m.at - before) / (this.dist - before) : 1;
    const time = t - dt + dt * Math.min(1, Math.max(0, f));
    const ev = { ...m, time };
    this.splits.push(time);
    if (m.type !== 'split') {
      this.lapTimes.push(time - this.lapStart);
      this.lapStart = time; this.lap++;
    }
    if (m.type === 'finish') { this.done = true; this.finishTime = time; }
    this.next++;
    return ev;
  }

  // 0..1 through the whole race
  get fraction() { return Math.max(0, Math.min(1, this.dist / this.total)); }
}
