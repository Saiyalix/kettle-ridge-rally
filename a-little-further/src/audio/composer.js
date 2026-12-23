// Writes the music: whole little pieces of two to four minutes, with a tune that comes back. Owner: sound.
// Pure logic (no Web Audio), so Node can write a piece and print or check it. Same seed, same piece.
//
// How a piece is made: a region has keys, chord progressions, picking patterns and a few hand-written motifs (short
// rhythms with a shape). The composer picks some, leads the chord voices smoothly, lays the motifs over the chords so
// that long notes always belong to the chord, brings the first tune back, and ends on the home chord.
// The trip's own tune, "a lit-tle fur-ther" (5 1 2 3 5, reaching one step further each time), is written out by hand for
// the title screen and turns up inside the other pieces now and then.
import { prng } from './dsp.js';
import { sampleFor } from './instruments.js';

export const MODES = { ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11] };
const ROOT = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
export const noteName = m => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
const mod = (a, n) => ((a % n) + n) % n;

// 'IVmaj7', 'vi7', 'bVII', 'V/3' (third in the bass), 'II/T' (home note stays in the bass) -> notes as steps above the home note
const chordCache = new Map();
export function chord(sym) {
  if (chordCache.has(sym)) return chordCache.get(sym);
  const m = /^(b?)([iv]+|[IV]+)(add9|maj7|maj9|sus|7|9|6)?(?:\/([357T]))?$/.exec(sym);
  if (!m) throw new Error('chord? ' + sym);
  const minor = m[2] === m[2].toLowerCase(), root = mod(ROOT[m[2].toLowerCase()] - (m[1] ? 1 : 0), 12), third = minor ? 3 : 4;
  const iv = { undefined: [0, third, 7], add9: [0, third, 7, 2], maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 2], sus: [0, 5, 7], 7: [0, third, 7, 10], 9: [0, third, 7, 10, 2], 6: [0, third, 7, 9] }[m[3]];
  const colour = iv.slice(1).filter(x => x !== 7), bass = !m[4] ? root : m[4] === 'T' ? 0 : mod(root + { 3: third, 5: 7, 7: 10 }[m[4]], 12);
  const c = { sym, root, bass, pcs: iv.map(x => mod(root + x, 12)), must: colour.map(x => mod(root + x, 12)), fifth: mod(root + 7, 12), third: mod(root + (m[3] === 'sus' ? 5 : third), 12), minor };
  chordCache.set(sym, c);
  return c;
}

// The n notes of a chord between lo and hi that are nearest to the notes before: every voice moves as little as it can.
export function voiceLead(c, key, prev, lo, hi, n) {
  const all = [];
  for (let m = lo; m <= hi; m++) if (c.pcs.includes(mod(m - key, 12))) all.push(m);
  const must = c.must.map(p => mod(p + key, 12)).slice(-n), mid = (lo + hi) / 2;
  let best = null, cost = 1e9;
  const take = [];
  const go = i => {
    if (take.length === n) {
      let k = 0;
      for (const p of must) if (!take.some(m => mod(m, 12) === p)) k += 9;
      for (let a = 0; a < n; a++) {
        const p = mod(take[a] - key, 12);
        for (let b = a + 1; b < n; b++) if (mod(take[b] - key, 12) === p) k += p === c.third ? 5 : 2.2;
        if (a) { const g = take[a] - take[a - 1]; if (g === 1) k += 16; else if (g === 2) k += take[a] < 60 ? 3 : 1; else if (g > 9) k += (g - 9) * 1.5; }
      }
      if (prev) {
        for (let a = 0; a < n; a++) { const d = Math.abs(take[a] - prev[a]); k += d * (a === n - 1 ? 1.1 : 0.8) + (d > 4 ? (d - 4) * 1.5 : 0); }
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const i0 = mod(prev[b] - prev[a], 12), i1 = mod(take[b] - take[a], 12); if (i0 === i1 && (i1 === 0 || i1 === 7) && take[a] !== prev[a]) k += 2.5; }
      }
      k += Math.abs((take[0] + take[n - 1]) / 2 - mid) * 0.35;
      if (k < cost) { cost = k; best = take.slice(); }
      return;
    }
    for (let j = i; j < all.length; j++) { take.push(all[j]); go(j + 1); take.pop(); }
  };
  go(0);
  return best;
}

// ---- motifs: [beat, length, step up or down the scale from the anchor]. Two bars each. ----
const FOUR = {
  further: [[-1.5, 0.5, -3], [-1, 0.5, 0], [-0.5, 0.5, 1], [0, 2, 2], [2, 3.5, 4]],
  stroll: [[0, 1.5, 0], [1.5, 0.5, 1], [2, 2, 2], [5, 0.5, 4], [5.5, 0.5, 3], [6, 1.5, 2]],
  skip: [[0.5, 0.5, 0], [1, 0.5, 2], [1.5, 1.5, 4], [3, 1, 5], [4, 3, 4]],
  fall: [[0, 0.5, 4], [0.5, 0.5, 3], [1, 1, 2], [2, 2.5, 0], [6, 1, 1], [7, 1, 2]],
  sigh: [[0, 3, 4], [3, 1, 3], [4, 3, 1]],
  climb: [[1, 1, 0], [2, 1, 1], [3, 1, 2], [4, 3, 4]],
  turn: [[0, 1, 2], [1, 0.5, 3], [1.5, 0.5, 2], [2, 1, 1], [3, 1, 0], [4, 3, 2]],
  call: [[0, 1, 0], [1, 2.5, 4], [4, 1, 3], [5, 2.5, 2]],
  far: [[0, 4, 2], [6, 2, 4]],
  drops: [[0.5, 1, 4], [2, 1, 2], [3.5, 2.5, 5]],
};
const THREE = {
  further: [[-1.5, 0.5, -3], [-1, 0.5, 0], [-0.5, 0.5, 1], [0, 3, 2], [3, 3, 4]],
  lilt: [[0, 2, 2], [2, 1, 3], [3, 2, 4], [5, 1, 2]],
  spin: [[0, 1, 4], [1, 1, 3], [2, 1, 2], [3, 3, 0]],
  lean: [[0, 1.5, 0], [1.5, 0.5, 1], [2, 1, 2], [3, 3, 3]],
  sigh: [[0, 3, 2], [3, 2, 3], [5, 1, 1]],
  hop: [[0, 1, 0], [1, 1, 2], [2, 1, 4], [3, 2, 5], [5, 1, 4]],
};
const CLOSE4 = [[[0, 1, 2], [1, 0.5, 1], [1.5, 1.5, 0], [4, 3.5, 0]], [[0, 1.5, 1], [1.5, 0.5, 2], [2, 2, 1], [4, 3.5, 0]], [[0, 2, 2], [2, 1, 1], [4, 3.5, 0]]];
const CLOSE3 = [[[0, 2, 1], [2, 1, -1], [3, 3, 0]], [[0, 1, 2], [1, 1, 1], [2, 1, -1], [3, 3, 0]]];

// ---- the regions' bands and songbooks ----
// picks: one bar in half-beats. B bass, b fifth in the bass, 1..4 the chord's voices from low to high, . nothing.
export const STYLES = {
  meadow: {
    keys: [7, 2], mode: 'ionian', beats: 4, bpm: [84, 92], swing: 0.06, form: 'long', acc: 'guitar', leads: ['piano', 'guitar', 'piano'], pad: 0.5, bass: 1, motifs: ['stroll', 'skip', 'fall', 'call'], cadences: CLOSE4,
    A: [['Iadd9', 'V/3', 'vi7', 'IVadd9', 'I/3', 'IV', 'ii7', 'Vsus|V'], ['I', 'IVadd9', 'I/3', 'V', 'vi7', 'IV', 'I/5', 'V7'], ['I', 'iii7', 'IV', 'I', 'ii7', 'vi7', 'IVadd9', 'V']], end: ['IV|V7', 'I'],
    B: [['vi7', 'iii7', 'IV', 'I/3', 'ii7', 'vi', 'IV', 'Vsus|V'], ['IVmaj7', 'I/3', 'ii7', 'vi7', 'IV', 'I/3', 'II7', 'Vsus|V']],
    picks: [['B4', '2', 'b', '3', 'B', '4', 'b3', '2'], ['B', '3', 'b4', '.', 'B', '2', 'b', '3'], ['B', '2', 'b3', '4', 'B', '3', 'b2', '.']], perc: ['k.t.k.t.', 's.S.s.S.'],
  },
  pines: {
    keys: [2, 4], mode: 'dorian', beats: 4, bpm: [66, 72], swing: 0, form: 'mid', acc: 'guitar', low: true, leads: ['piano', 'reed', 'piano'], pad: 0.72, bass: 0.9, motifs: ['call', 'sigh', 'climb', 'turn'], cadences: CLOSE4,
    A: [['iadd9', 'bVII', 'IV', 'i7', 'bIII', 'bVII', 'IV', 'v7'], ['i7', 'IV', 'i7', 'IV', 'bVII', 'bIII', 'v7', 'v7']], end: ['bVII', 'iadd9'],
    B: [['bIII', 'bVII', 'IV', 'i7', 'bIII', 'bVII', 'v7', 'v7'], ['bVIImaj7', 'i7', 'bVIImaj7', 'i7', 'bIII', 'IV', 'v7', 'bVII']],
    picks: [['B', '1', '2', '3', '4', '3', '2', '1'], ['B', '2', '3', '4', '.', '3', '2', '.'], ['B', '1', '3', '2', '4', '.', '3', '.']], perc: ['w...w...', '........'],
  },
  coast: {
    keys: [4, 9], mode: 'ionian', beats: 4, bpm: [70, 76], swing: 0, form: 'mid', acc: 'guitar', leads: ['rhodes', 'guitar', 'rhodes'], pad: 0.72, bass: 0.8, motifs: ['far', 'sigh', 'drops', 'climb'], cadences: CLOSE4,
    A: [['Iadd9', 'Iadd9', 'IVmaj7', 'IVmaj7', 'vi7', 'vi7', 'IVadd9', 'Vsus'], ['Imaj7', 'vi9', 'Imaj7', 'vi9', 'IVmaj7', 'I/3', 'ii7', 'Vsus']], end: ['Vsus', 'Iadd9'],
    B: [['IVmaj7', 'V', 'iii7', 'vi7', 'IVmaj7', 'I/3', 'ii9', 'Vsus'], ['II/T', 'II/T', 'Iadd9', 'Iadd9', 'II/T', 'II/T', 'IVmaj7', 'Vsus']],
    picks: [['B', '.', '2', '3', '4', '.', '3', '4'], ['B', '1', '3', '4', '2', '.', '4', '.'], ['B', '2', '4', '.', '3', '.', '2', '.']], perc: ['w...w...', '..s...s.'],
  },
  autumn: {
    keys: [5, 0], mode: 'ionian', beats: 3, bpm: [98, 108], swing: 0, form: 'waltz', acc: 'guitar', leads: ['reed', 'piano', 'reed'], pad: 0.45, bass: 1, motifs: ['lilt', 'spin', 'lean', 'hop', 'sigh'], cadences: CLOSE3,
    A: [['I', 'III7', 'vi', 'vi7', 'IV', 'I/3', 'ii7', 'V7'], ['I', 'vi7', 'ii7', 'V7', 'iii7', 'vi7', 'ii7', 'V7'], ['I', 'I7/3', 'IV', 'iv', 'I/5', 'vi7', 'ii7', 'V7']], end: ['V7', 'I'],
    B: [['vi', 'III7', 'vi7', 'II7', 'IV', 'iv', 'I/5', 'V7'], ['IV', 'iv', 'I/3', 'vi7', 'II7', 'II7', 'Vsus', 'V7']],
    picks: [['B', '.', '234', '.', '234', '.'], ['B', '2', '3', '4', '3', '2'], ['B', '.', '34', '.', '2', '3']], perc: ['k.t.t.', '.....s'],
  },
  canyon: {
    keys: [9, 4], mode: 'aeolian', beats: 4, bpm: [62, 68], swing: 0, form: 'mid', acc: 'guitar', tremolo: true, leads: ['steel', 'steel', 'steel'], pad: 0.7, bass: 0.9, motifs: ['far', 'sigh', 'call', 'climb'], cadences: CLOSE4, sparse: 0.15,
    A: [['iadd9', 'iadd9', 'bVII', 'bVII', 'iv7', 'iv7', 'iadd9', 'v7'], ['i', 'bIII', 'bVII', 'iv', 'i', 'bIII', 'bVImaj7', 'v7']], end: ['bVII', 'iadd9'],
    B: [['bIII', 'bIII', 'bVII', 'bVII', 'iv7', 'iv7', 'bVImaj7', 'v7'], ['bVImaj7', 'bVII', 'i7', 'i7', 'bVImaj7', 'bVII', 'bIII', 'v7']],
    picks: [['B', '1234', '.', '.', 'b', '.', '34', '.'], ['B', '.', '123', '.', '.', '4', 'b', '.'], ['B', '2', '3', '4', '.', '.', '.', '.']], perc: ['k.......', '....s.s.'],
  },
  snow: {
    keys: [0, 5], mode: 'lydian', beats: 4, bpm: [58, 64], swing: 0, form: 'short', acc: 'glass', bassInst: 'piano', leads: ['piano', 'glass', 'piano'], pad: 0.75, bass: 0, motifs: ['drops', 'far', 'climb', 'sigh'], cadences: CLOSE4, sparse: 0.2,
    A: [['Imaj9', 'Imaj9', 'II/T', 'II/T', 'vi7', 'vi7', 'iii7', 'iii7'], ['vi9', 'vi9', 'Imaj7', 'Imaj7', 'II/T', 'II/T', 'iii7', 'iii7']], end: ['V', 'Imaj9'],
    B: [['iii7', 'iii7', 'vi7', 'vi7', 'II/T', 'II/T', 'Vadd9', 'Vadd9'], ['vi7', 'iii7', 'Vadd9', 'II', 'vi7', 'iii7', 'II/T', 'Imaj7']],
    picks: [['B1', '3', '4', '2', '.', '3', '.', '.'], ['B', '.', '2', '4', '3', '.', '.', '1'], ['B', '3', '.', '4', '.', '2', '.', '.']], perc: null,
  },
  // a cup of something at the café: warm chords, an unhurried tune
  stop: {
    keys: [0], mode: 'ionian', beats: 4, bpm: [66, 74], swing: 0.12, form: 'mid', acc: 'rhodes', low: true, leads: ['piano', 'guitar', 'piano'], pad: 0.45, bass: 0.8, motifs: ['turn', 'stroll', 'sigh', 'skip'], cadences: CLOSE4, sparse: 0.1,
    A: [['Imaj7', 'vi7', 'ii9', 'Vsus|V7', 'iii7', 'vi7', 'ii9', 'V7'], ['Imaj7', 'IVmaj7', 'iii7', 'vi7', 'ii9', 'V7', 'Imaj7', 'Vsus|V7']], end: ['ii9|V7', 'Imaj7'],
    B: [['IVmaj7', 'iii7', 'ii9', 'Imaj7', 'IVmaj7', 'iv6', 'I/5', 'V7']],
    picks: [['B1234', '.', '.', '.', '.', '34', '.', '2'], ['B123', '.', '.', '4', '.', '.', '23', '.'], ['B1234', '.', '.', '.', '234', '.', '.', '.']], perc: ['w.t.w.t.', '........'],
  },
};
const pianissimo = 0.62;
const FORMS = {   // [name, bars, progression, melody voice (0..2 or -), layers: p pad, b bass, r rhythm, h second voice, o sung an octave higher]
  long: [['intro', 4, 'A', '-', ''], ['A', 8, 'A', 0, 'p'], ["A'", 8, 'Ae', 0, 'pb'], ['link', 2, 'I', '-', 'pb'], ['B', 8, 'B', 1, 'pbr'], ["A''", 8, 'Ae', 2, 'pbr'], ['link', 4, 'A', '-', 'br'], ["B'", 8, 'B', 0, 'pbr'], ["A'''", 8, 'Ae', 2, 'pbrh'], ['outro', 4, 'O', '-', 'p']],
  mid: [['intro', 4, 'A', '-', ''], ['A', 8, 'A', 0, 'p'], ["A'", 8, 'Ae', 0, 'pb'], ['B', 8, 'B', 1, 'pbr'], ['link', 2, 'I', '-', 'pb'], ["A''", 8, 'Ae', 2, 'pbrh'], ['outro', 4, 'O', '-', 'p']],
  short: [['intro', 4, 'A', '-', 'p'], ['A', 8, 'A', 0, 'p'], ['B', 8, 'B', 1, 'p'], ['link', 2, 'I', '-', 'p'], ["A'", 8, 'Ae', 2, 'ph'], ['outro', 4, 'O', '-', 'p']],
  waltz: [['intro', 4, 'A', '-', ''], ['A', 8, 'A', 0, ''], ["A'", 8, 'Ae', 0, 'pb'], ['B', 8, 'B', 1, 'pb'], ["B'", 8, 'B', 1, 'pbr'], ['A', 8, 'A', 0, 'pbr'], ["A'", 8, 'Ae', 2, 'pbrh'], ['link', 4, 'A', '-', 'pb'], ["B''", 8, 'B', 1, 'pbr'], ["A'''", 8, 'Ae', 0, 'pbh'], ['outro', 6, 'O', '-', 'p']],
  title: [['intro', 4, 'A', '-', 'p'], ['theme', 8, 'Ae', 0, 'p'], ['theme', 8, 'Ae', 1, 'pb'], ['B', 8, 'B', 0, 'pb'], ['theme', 8, 'Ae', 0, 'pbh'], ['outro', 4, 'O', '-', 'p']],
};
// The title tune by hand, as [bar, beat, length, scale step (1 = home, 8 = home above, -2 = the 5 below home)]
const TITLE = {
  keys: [7], mode: 'ionian', beats: 4, bpm: [70, 73], swing: 0, form: 'title', acc: 'guitar', leads: ['piano', 'guitar', 'piano'], pad: 0.8, bass: 0.8, motifs: ['further'], cadences: CLOSE4,
  A: [['Iadd9', 'V/3', 'vi7', 'IVmaj7', 'I/3', 'IV', 'Vsus|V', 'I']], end: ['Vsus|V', 'I'], B: [['vi7', 'iii7', 'IV', 'I/3', 'ii7', 'I/3', 'IVadd9', 'Vsus|V']],
  picks: [['B', '2', '3', '4', 'b', '3', '4', '3'], ['B', '2', '4', '3', 'b', '2', '3', '.']], perc: null,
  tune: {
    theme: [[-1, 2.5, 0.5, -2], [-1, 3, 0.5, 1], [-1, 3.5, 0.5, 2], [0, 0, 2, 3], [0, 2, 2.75, 5], [1, 1, 0.5, 3], [1, 1.5, 1, 2], [1, 2.5, 0.5, -2], [1, 3, 0.5, 1], [1, 3.5, 0.5, 2],
      [2, 0, 2, 3], [2, 2, 2.9, 6], [3, 1, 0.5, 5], [3, 1.5, 1, 3], [3, 2.5, 0.5, 1], [3, 3, 0.5, 2], [3, 3.5, 0.5, 3], [4, 0, 1.5, 5], [4, 1.5, 0.5, 6], [4, 2, 2.9, 8], [5, 1, 1, 6], [5, 2, 1, 5], [5, 3, 0.5, 4], [5, 3.5, 0.5, 3],
      [6, 0, 1.5, 2], [6, 1.5, 0.5, 3], [6, 2, 1.8, 2], [7, 0, 3, 1]],
    B: [[0, 0, 1, 3], [0, 1, 0.5, 5], [0, 1.5, 1.4, 6], [0, 3, 1, 5], [1, 0, 3, 3], [2, 0, 1, 1], [2, 1, 0.5, 2], [2, 1.5, 1.4, 4], [2, 3, 1, 3], [3, 0, 3, 1], [4, 0, 1, 2], [4, 1, 0.5, 4], [4, 1.5, 1.4, 6], [4, 3, 1, 5], [5, 0, 1.5, 5], [5, 1.5, 2, 3], [6, 0, 2, 4], [6, 2, 1, 6], [6, 3, 1, 8], [7, 0, 2.4, 5]],
  },
};
STYLES.title = TITLE;

// The key cues should use when no music is on.
export const homeKey = region => { const S = STYLES[region] ?? STYLES.meadow; return { key: S.keys[0], mode: S.mode }; };
// Home note and friendly five-note scale: step -> midi, near the middle of the piano. Minor keys use their bright side.
export function friendlyNote({ key, mode }, step, octave = 5) {
  const minor = mode === 'dorian' || mode === 'aeolian', root = mod(key + (minor ? 3 : 0), 12), five = [0, 2, 4, 7, 9];
  let base = octave * 12 + root; if (base > octave * 12 + 7) base -= 12;
  return base + five[mod(step, 5)] + 12 * Math.floor(step / 5);
}

// kind: a region id, 'title' or 'stop' (then region gives the key). night 0..1. Returns { events, phrases, chords, ... }, times in seconds.
// It rests between steps, so writing a piece never holds up the game.
export function* composing({ kind = 'meadow', region = kind, night = 0, seed = 1, wet = false } = {}) {
  const S = STYLES[kind] ?? STYLES.meadow, r = prng(seed * 2654435761 + 17), pick = a => a[Math.floor(r() * a.length)], dark = night > 0.5;
  let key, mode = S.mode;
  if (kind === 'stop') { const h = homeKey(region), minor = h.mode === 'dorian' || h.mode === 'aeolian'; key = mod(h.key + (minor ? 3 : 0), 12); } else key = r() < 0.65 ? S.keys[0] : S.keys[S.keys.length - 1];
  const beats = S.beats, bpm = (S.bpm[0] + r() * (S.bpm[1] - S.bpm[0])) * (dark ? 0.9 : 1), scale = MODES[mode];
  const progA = pick(S.A), progB = pick(S.B), form = FORMS[dark && S.form === 'long' ? 'mid' : S.form];
  const leads = dark ? S.leads.map(l => (l === 'piano' || l === 'reed' ? 'rhodes' : l)) : wet ? S.leads.map(l => (l === 'reed' ? 'piano' : l)) : S.leads;
  // two tunes: one for A, another for B. The trip's own tune sneaks in as B now and then
  const book = beats === 3 ? THREE : FOUR, m1 = pick(S.motifs), m2 = pick(S.motifs.filter(m => m !== m1)) ?? m1;
  let m3 = pick(S.motifs.filter(m => m !== m1 && m !== m2)) ?? m2; if (kind !== 'title' && r() < 0.4) m3 = 'further';
  const picksA = pick(S.picks), picksB = pick(S.picks.filter(p => p !== picksA)), close = [pick(S.cadences), pick(S.cadences)];

  // ---- the plan, bar by bar ----
  const bars = [], sections = [];
  for (const [name, n, prog, lead, layers] of form) {
    let list = prog === 'B' ? progB : progA;
    if (prog === 'Ae') list = [...progA.slice(0, 6), ...S.end];
    if (prog === 'I') list = [S.end[1], S.end[1]];
    if (prog === 'O') list = n === 6 ? [progB[0], progB[1], ...S.end, S.end[1], S.end[1]] : [...S.end, S.end[1], S.end[1]];
    sections.push({ name, start: bars.length, bars: n, prog, lead, layers });
    for (let i = 0; i < n; i++) {
      const syms = list[i % list.length].split('|');
      bars.push({ section: sections.length - 1, i, chords: syms.map((s, j) => ({ c: chord(s), beat: j * beats / syms.length, len: beats / syms.length })) });
    }
  }
  // time of every bar: a hair slower at the end of a phrase, and a proper slowing down at the very end
  const spb = 60 / bpm, barT = [0], stretch = bars.map((b, k) => { const s = sections[b.section]; let f = 1; if (b.i === s.bars - 1 && s.bars >= 8) f = 1.035; const left = bars.length - k; if (left <= 4) f = [1.6, 1.32, 1.13, 1.05][left - 1]; return f; });
  bars.forEach((b, k) => barT.push(barT[k] + beats * spb * stretch[k]));
  const time = beat => {                                 // beat counted from the start of the piece, may be a little before 0
    const k = Math.min(bars.length - 1, Math.max(0, Math.floor(beat / beats))), into = beat - k * beats;
    let sw = 0; if (S.swing) { const half = into * 2, f = half - Math.floor(half); if (f < 0.01 && Math.floor(half) % 2) sw = S.swing; }
    return barT[k] + (into + sw) * spb * stretch[k];
  };
  const events = [], chords = [], melody = [];
  const loose = (ms = 9) => (r() + r() + r() - 1.5) * ms / 750;   // nobody plays like a machine
  const put = (inst, beat, midi, vel, len, extra) => { const t = Math.max(0, time(beat) + 0.05 + loose(extra?.tight ?? 9)); const e = { t, inst, midi, vel, dur: Math.max(0.08, len), ...extra }; events.push(e); return e; };

  // ---- chords: one voice-led line of four parts for the guitar, one of three for the pad, and a bass that walks nicely ----
  const low = S.low, aLo = S.acc === 'glass' ? 67 : low ? 52 : 55, aHi = S.acc === 'glass' ? 88 : low ? 71 : 74;
  let v4 = null, v3 = null, bassAt = 45;
  for (let k = 0; k < bars.length; k++) { const b = bars[k]; if (k % 3 === 2) yield; for (const h of b.chords) {
    const start = k * beats + h.beat;
    v4 = voiceLead(h.c, key, v4, aLo, aHi, 4); v3 = voiceLead(h.c, key, v3, 53, 72, 3);
    const pc = mod(h.c.bass + key, 12); let bm = 40 + mod(pc - 40, 12); if (Math.abs(bm - 12 - bassAt) < Math.abs(bm - bassAt) && bm - 12 >= 38) bm -= 12; if (bm > 50) bm -= 12; bassAt = bm;
    const alt = [mod(h.c.fifth + key, 12), mod(h.c.root + key, 12)].map(p => { let m = bm + mod(p - bm, 12); if (m - bm > 7 && m - 12 >= 38) m -= 12; return m; }), alto = alt[0] !== bm ? alt[0] : alt[1] !== bm ? alt[1] : bm + 12;
    Object.assign(h, { v4, v3, bm, alt: alto, start }); chords.push({ t: time(start), bar: k, sym: h.c.sym, bass: bm, v4, v3, section: sections[b.section].name });
  } }
  const chordAt = beat => { const k = Math.min(bars.length - 1, Math.max(0, Math.floor(beat / beats + 1e-6))), L = bars[k].chords, into = beat - k * beats; let c = L[0]; for (const h of L) if (into >= h.beat - 1e-6) c = h; return c; };

  yield;
  // ---- the picking hand ----
  bars.forEach((b, k) => {
    const s = sections[b.section], last = k === bars.length - 1, final = k >= bars.length - 2, inB = s.prog === 'B', pat = inB ? picksB : picksA;
    const arc = { intro: 0.72, outro: 0.68, link: 0.78 }[s.name] ?? (0.8 + 0.14 * Math.min(1, b.section / 4)), wave = 0.94 + 0.08 * Math.sin(Math.PI * (b.i % 4 + 0.5) / 4);
    if (last) return;
    if (final) {                                          // the last chord, rolled and left to ring
      const h = b.chords[0], notes = [h.bm, ...h.v4];
      notes.forEach((m, i) => put(i ? S.acc : S.bassInst ?? S.acc, k * beats + i * 0.13, m, 0.6 * pianissimo * 1.2, 7, { tight: 3 }));
      if (S.acc !== 'glass') put('glass', k * beats + 1.6, h.v4[3] + 12, 0.2, 4);
      return;
    }
    pat.forEach((tok, i) => {
      const beat = k * beats + i / 2, h = chordAt(beat), change = Math.abs(beat - h.start) < 0.01, ends = (h.start + h.len) * 1;
      if (tok === '.' && !change) return;
      let set = tok === '.' ? '' : tok; if (change && !set.includes('B')) set = 'B' + set.replace('b', '');
      if (s.name === 'intro' && b.i < 2 && i % 2 && r() < 0.35) return;
      const light = i % 2 ? 0.8 : i === 0 ? 1.08 : 0.94, voices = [...set], many = voices.filter(c => c > '0' && c <= '9').length > 1;
      voices.forEach((c, q) => {
        const isBass = c === 'B' || c === 'b', m = c === 'B' ? h.bm : c === 'b' ? h.alt : h.v4[+c - 1];
        const inst = isBass ? S.bassInst ?? S.acc : S.acc, vel = arc * wave * light * (isBass ? 0.62 : many ? 0.40 : 0.5) * (0.93 + 0.14 * r());
        put(inst, beat + (many ? q * 0.045 : 0), m, vel, (ends - beat) * spb + 0.12, { tight: many ? 3 : 8 });
      });
    });
  });

  yield;
  // ---- pad: long bows; a note two chords share is simply held ----
  const held = new Map(), padInst = 'pad';
  const letGo = (m, t) => { const e = held.get(m); e.dur = Math.max(0.6, t - e.t); held.delete(m); };
  bars.forEach((b, k) => { const s = sections[b.section]; for (const h of b.chords) {
    const t = time(h.start), on = s.layers.includes('p') && S.pad > 0 && k < bars.length - 1, set = on ? h.v3 : [];
    for (const m of [...held.keys()]) if (!set.includes(m)) letGo(m, t);
    for (const m of set) if (!held.has(m)) { const e = { t, inst: padInst, midi: m, vel: 0.5 * S.pad * (dark ? 0.8 : 1), dur: 1 }; held.set(m, e); events.push(e); }
  } });
  for (const m of [...held.keys()]) letGo(m, barT[bars.length] + 0.5);

  yield;
  // ---- bass and brushes ----
  bars.forEach((b, k) => {
    const s = sections[b.section], final = k >= bars.length - 2;
    if (s.layers.includes('b') && S.bass && !final) for (const h of b.chords) {
      const m = h.bm - (h.bm >= 45 ? 12 : 0), long = h.len >= beats;
      put('bass', h.start, m, 0.6 * S.bass, h.len * spb * (long && beats === 4 ? 0.62 : 0.8), { tight: 6 });
      if (long && beats === 4 && r() < 0.7) { const nx = chordAt((k + 1) * beats), aim = nx.bm - (nx.bm >= 45 ? 12 : 0), alt = h.alt - (h.alt >= 47 ? 12 : 0); put('bass', h.start + (r() < 0.6 ? 2.5 : 3), Math.abs(aim - alt) < Math.abs(aim - m) ? alt : m, 0.42 * S.bass, spb * 0.9, { tight: 6 }); }
    }
    if (s.layers.includes('r') && S.perc && !dark && !wet) S.perc.forEach(line => [...line].forEach((c, i) => {
      if (c === '.' || (b.i === s.bars - 1 && i > line.length / 2)) return;
      const [inst, m, v] = { k: ['tap', 0, 0.42], t: ['brush', 1, 0.3], w: ['brush', 0, 0.24], s: ['shaker', 0, 0.2], S: ['shaker', 0, 0.32] }[c];
      put(inst, k * beats + i / 2, m, v * (0.85 + 0.3 * r()), 0.4, { tight: 7 });
    }));
  });

  yield;
  // ---- the tune ----
  const deg = d => { const o = Math.floor(d / 7); return key + 60 + scale[mod(d, 7)] + 12 * o; };      // scale step -> midi (0 = home note near middle C)
  const fits = (m, h) => { const p = mod(m - key, 12); if (h.c.pcs.includes(p)) return p === h.c.root || p === h.c.third ? 0 : 0.15; const over = mod(p - h.c.root, 12); return over === 2 && scale.includes(p) ? 0.7 : 3; };
  // a scale note next to an altered chord note (the G# of an E7) gives way to it
  const bend = (m, h) => { const p = mod(m - key, 12); if (h.c.pcs.includes(p)) return m; for (const q of h.c.pcs) if (!scale.includes(q)) { if (mod(q - p, 12) === 1) return m + 1; if (mod(p - q, 12) === 1) return m - 1; } return m; };
  const lo = kind === 'canyon' ? 59 : 64, hi = kind === 'canyon' ? 77 : 81;
  let before = null;
  const lay = (cell, at, inst, vel, { centre = 72, home = false, octave = 0, second = false, drop = 0 } = {}) => {
    let best = null, cost = 1e9;
    for (let a = -4; a <= 14; a++) {
      let k = 0;
      for (const [b, len, st] of cell) {
        const h = chordAt(at + Math.max(0, b)), m = bend(deg(a + st), h), weight = len >= 1.5 ? 1.4 : len >= 1 || b % 1 === 0 ? 0.8 : 0.1;
        if (b >= 0) k += fits(m, h) * weight; if (m < lo) k += (lo - m) * 0.8; if (m > hi) k += (m - hi) * 1.6;
      }
      const first = deg(a + cell[0][2]), end = deg(a + cell[cell.length - 1][2]);
      if (before != null) { const leap = Math.abs(first - before); k += leap > 5 ? (leap - 5) * 0.5 : 0; }
      k += Math.abs(end - centre) * 0.14;
      if (home) k += mod(end - key, 12) === 0 ? 0 : mod(end - key, 12) === scale[2] ? 1.5 : 5;
      if (k < cost) { cost = k; best = a; }
    }
    let prevOut = null;
    cell.forEach(([b, whole, st], i) => {
      if (at + b < 0) return;
      let len = whole;
      const h = chordAt(at + Math.max(0, b)), strong = len >= 1; let m = bend(deg(best + st), h);
      if (strong && fits(m, h) > 1) { let bm = m, bd = 9; for (let d = -3; d <= 3; d++) { const f = fits(m + d, h); if (f < 1 && Math.abs(d) + f + (m + d === prevOut ? 1.5 : 0) < bd) { bd = Math.abs(d) + f + (m + d === prevOut ? 1.5 : 0); bm = m + d; } } m = bm; }
      if (!strong && i && i < cell.length - 1 && r() < drop) return;
      const nxt = cell[i + 1], shape = 0.9 + 0.16 * Math.sin(Math.PI * (i + 1) / (cell.length + 1)), hold = nxt && nxt[0] - b < len + 0.6 ? nxt[0] - b : len;
      const extra = { tight: 12 };
      if (inst === 'steel') { extra.slide = prevOut != null && Math.abs(prevOut - m) <= 5 && prevOut !== m ? prevOut - m : i === 0 || len >= 2 ? -2 : 0; extra.vib = len >= 1.5; }
      const later = chordAt(at + b + len - 0.4); if (later !== h && fits(m, later) > 1 && later.start - at - b >= 0.5) len = later.start - at - b;
      put(inst, at + b, m + octave, vel * shape * (strong ? 1 : 0.86), Math.max(len, whole === len ? hold : 0) * spb + (inst === 'reed' ? -0.02 : 0.25), extra);
      melody.push({ beat: at + b, bar: Math.floor((at + b) / beats), midi: m + octave, len, strong, chord: h.c.sym, fit: fits(m, h), section: sections[bars[Math.max(0, Math.floor(at / beats))].section].name });
      if (second && len >= 1.5) { let q = m - 3; while (q > m - 10 && fits(q, h) > 0.2) q--; if (q > m - 10) put(inst, at + b + 0.04, q + octave, vel * 0.5, len * spb, { tight: 6, slide: 0 }); }
      prevOut = before = m;
    });
  };
  // when a tune comes back it is never quite the same: a turn on a long note, or an early one
  const vary = cell => { const out = []; for (const [b, len, st] of cell) { const q = r(); if (len >= 2 && q < 0.4) out.push([b, len - 0.5, st], [b + len - 0.5, 0.5, st + (r() < 0.6 ? 1 : -1)]); else if (len >= 1.5 && b >= 1 && b % 1 === 0 && q < 0.65 && !cell.some(o => o !== cell && o[0] < b && o[0] + o[1] > b - 0.5)) out.push([b - 0.5, len + 0.5, st]); else out.push([b, len, st]); } return out; };
  for (const s of sections) {
    yield;
    if (s.lead === '-') { before = null; continue; }
    const inst = leads[s.lead], at = s.start * beats, second = s.layers.includes('h'), vel = { piano: 0.62, guitar: 0.78, rhodes: 0.62, reed: 0.5, steel: 0.6, glass: 0.5 }[inst] * (s.name.startsWith('A\'\'') ? 1.06 : 1), octave = inst === 'glass' ? 12 : 0;
    if (S.tune) {
      for (const [bar, beat, len, st] of S.tune[s.prog === 'B' ? 'B' : 'theme']) {
        const b = at + bar * beats + beat, step = st - 1;
        const m = deg(step), h = chordAt(at + Math.max(0, bar * beats + beat));
        put(inst, b, m, vel * (len >= 1 ? 1 : 0.82) * (0.94 + 0.1 * r()), len * spb + 0.3, { tight: 14 });
        melody.push({ beat: b, bar: Math.floor(b / beats), midi: m, len, strong: len >= 1, chord: h.c.sym, fit: fits(m, h), section: s.name });
        if (second && len >= 1.5) { let q = m - 3; while (q > m - 10 && fits(q, h) > 0.2) q--; if (q > m - 10) put(inst, b + 0.04, q, vel * 0.5, len * spb, { tight: 6 }); }
      }
      continue;
    }
    const isB = s.prog === 'B', closes = s.prog === 'Ae', one = book[isB ? m3 : m1], two = book[isB ? m2 : s.name === 'A' ? m1 : m2], centre = isB ? 76 : 71, drop = (dark ? 0.35 : 0.1) + (S.sparse ?? 0);
    const o = { octave, second, drop, centre };
    const again = s.name.length > 1 && s.name !== 'link', third = again ? vary(one) : one;
    lay(s.name.includes("''") ? third : one, at, inst, vel, o);
    if (!(r() < (S.sparse ?? 0) * 1.5)) lay(two, at + 2 * beats, inst, vel * 0.96, o);
    lay(third, at + 4 * beats, inst, vel * 1.04, { ...o, centre: centre + 2 });
    if (closes) lay(close[0], at + 6 * beats, inst, vel * 0.95, { ...o, home: true, centre: 71 });
    else if (r() < 0.6 - (S.sparse ?? 0)) lay(close[1].slice(0, 3).map(([b, l, st], i) => [b, i === 2 ? l + 1.5 : l, -st]), at + 6 * beats, inst, vel * 0.85, o);
  }

  yield;
  events.sort((a, b) => a.t - b.t);
  const phrases = []; for (const s of sections) for (let i = 0; i < s.bars; i += 4) phrases.push({ t: barT[s.start + i], section: s.name, i });
  const samples = new Map(); for (const e of events) { const k = sampleFor(e.inst, e.midi).key; if (!samples.has(k)) samples.set(k, e.t); }
  return { kind, region, key, mode, bpm, beats, seed, night: dark, tremolo: !!S.tremolo, swing: S.swing, duration: barT[bars.length], events, phrases, chords, melody, sections: sections.map(s => ({ ...s, t: barT[s.start] })), samples: [...samples].sort((a, b) => a[1] - b[1]), motifs: [m1, m2, m3] };
}
export function compose(o) { const g = composing(o); for (;;) { const x = g.next(); if (x.done) return x.value; } }
