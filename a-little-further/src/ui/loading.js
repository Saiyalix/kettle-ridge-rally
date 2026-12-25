// The picture while the game gets ready: the bike rides on a little with every piece that is done, then it fades into the title.
// The page around it is in index.html (so it is there before any script), the look in style.css (#boot). Owner: ui.
const STEPS = [[0, 'Waking up the bike'], [0.18, 'Unfolding the map'], [0.38, 'Painting the road signs'], [0.58, 'Planting a few more trees'], [0.78, 'Waiting for the evening light'], [0.93, 'Off we go']];

export class Loading {
  constructor(el = document.getElementById('boot')) { this.el = el; this.msg = document.getElementById('boot-msg'); this.p = 0; this.t0 = performance.now(); this.n = 0; if (el) { document.documentElement.classList.add('loading'); this.set(0.1); } }
  // p 0..1, never backwards
  set(p) {
    if (!this.el || !(p > this.p + 0.004)) return; this.p = Math.min(1, p); this.el.style.setProperty('--p', this.p.toFixed(3));
    let k = 0; while (k + 1 < STEPS.length && STEPS[k + 1][0] <= this.p) k++; if (this.el.dataset.step !== String(k) && !this.el.classList.contains('failed')) { this.el.dataset.step = k; this.msg.textContent = STEPS[k][1]; }
  }
  // Call once per frame with view.info(). true = the title can be shown. Slow machines get more time, but nobody waits forever.
  tick(info = {}) {
    const n = ++this.n, t = performance.now() - this.t0, told = typeof info.progress === 'number';
    this.set(told ? 0.1 + 0.9 * info.progress : 0.1 + 0.85 * (1 - Math.exp(-n / 9)));
    return n > 12 && (told ? info.progress >= 1 : !info.busy) || t > (told ? 20000 : 3500) || !told && n > 40;
  }
  done() {
    const h = document.documentElement; this.set(1); h.classList.remove('loading'); document.body.classList.add('ready'); if (!this.el || this.el.classList.contains('failed')) return;
    this.el.classList.add('gone'); setTimeout(() => { this.el.hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 60 : 950);
  }
}
