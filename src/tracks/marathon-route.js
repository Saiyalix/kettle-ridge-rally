/* =====================================================================
   MARATHON ROUTE (game mode): the five race stages back to back on one clock. At the end of each stage's run-out
   the road forks, and the side you take is your next stage. This file is the route maths only (no drawing):
   which stages a fork offers, and the Marathon version of a stage (a run-in to arrive on at speed, a short
   straight after the run-out and the fork). The normal stages (menu, championship, bot) never see any of it.
   ===================================================================== */
const MARATHON = {
  legs: 5,                     // stages in one Marathon: every race stage once (the Test Track is not part of it)
  first: 0,                    // a Marathon always starts on SS1 at Birkwen, with SS1's own start clock
  legBonus: 40,                // s added to the clock at the finish line of legs 1-4: the run-out, the fork and the next stage's start. more = easier
  arriveS: -62,                // where on the next stage's run-in the car comes out of the transition (m before s = 0; the START arch stands at 16 m)
  arriveKmh: [60, 125],        // the speed you arrive with = your speed going into the transition, kept inside this range (km/h)
  coverMax: 0.8,               // s the clock may run while the screen is covered for the swap (a slow phone loses no more time than a fast PC)
  trunk: 30,                   // m of straight road after the end of the run-out, before the fork
  lead: 130,                   // m of straight run-in for a stage that has no run-in of its own
  fork: { angle: 24, curve: 40, len: 110 },   // each branch turns `angle`° away over its first `curve` m and is `len` m long (the swap happens well before its end)
  forkAngle: { redmesa: 16 },  // a narrower fork where the run-out ends in a canyon
  fadeAfter: 16,               // m past the split where the transition starts (the screen fills with dust, the next stage is swapped in under it)
  deadBand: 0.35,              // m: a car this close to the middle of the road at the split takes the main road (the nearer stage)
  // each stage on the island map (docs/region.md, grid units): where it starts and finishes, and the town its fork sign names (its start)
  map: {
    kettle: { from: [46, 24], to: [58, 16], town: 'BIRKWEN' },
    vulture: { from: [70, 36], to: [78, 32], town: 'SKARNFELL' },
    sakura: { from: [86, 64], to: [90, 72], town: 'SHIMOKAZE' },
    thornwick: { from: [24, 40], to: [30, 48], town: 'THORNWICK' },
    redmesa: { from: [42, 82], to: [58, 88], town: 'CINDER WELLS' },
  },
};

// The fork after stage `cur` once the stages in `done` are driven: the two stages not yet driven that start nearest to this stage's
// finish (map distance). The lower stage number goes left. Straight down the middle takes the nearer one (the main road).
// One stage left: no fork, the road runs straight on into it. Nothing left (the last leg): null.
function marathonFork(cur, done) {
  const at = MARATHON.map[STAGES[cur].id].to, open = [];
  STAGES.forEach((st, i) => { if (!st.practice && MARATHON.map[st.id] && i !== cur && !done.includes(i)) open.push(i); });
  if (!open.length) return null;
  const dist = i => { const f = MARATHON.map[STAGES[i].id].from; return Math.hypot(f[0] - at[0], f[1] - at[1]); };
  open.sort((a, b) => dist(a) - dist(b));
  if (open.length === 1) return { def: open[0], branches: [{ side: 0, to: open[0] }] };
  const [l, r] = open.slice(0, 2).sort((a, b) => a - b);
  return { def: open[0], branches: [{ side: 1, to: l }, { side: -1, to: r }] };
}

// The Marathon version of stage i: a run-in to arrive on (its own one if it has one), and the fork (`fork` from marathonFork,
// or null on the last leg: the stage's own run-out) in place of its run-out. Run-out walls, houses and signs past the fork are left out.
function marathonStage(i, fork) {
  const base = STAGES[i], c0 = base.context || {}, ctx = Object.assign({}, c0);
  if (!c0.lead) ctx.lead = { len: MARATHON.lead, curve: 0, end: 'none' };
  if (fork) {
    let len = 0; for (const g of base.segments) len += g[0] === 'S' ? g[1] : g[1] * D2R * g[2];
    const split = len + MARATHON.trunk;
    ctx.tail = { len: MARATHON.trunk, curve: 0, end: 'fork' };
    ctx.walls = (c0.walls || []).map(w => Object.assign({}, w, { to: Math.min(w.to, split - 6) })).filter(w => w.to - w.from >= 20);
    ctx.houses = (c0.houses || []).map(h => Object.assign({}, h, { to: Math.min(h.to, split - 10) })).filter(h => h.to - h.from >= 10);
    ctx.signs = (c0.signs || []).filter(sg => sg.s < split - 8);
    ctx.fork = Object.assign({}, MARATHON.fork, { branches: fork.branches }, MARATHON.forkAngle[base.id] != null ? { angle: MARATHON.forkAngle[base.id] } : {});
  }
  return Object.assign({}, base, { context: ctx, marathon: true });
}
