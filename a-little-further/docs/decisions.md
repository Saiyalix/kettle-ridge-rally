# Decisions

## 2026-12-23: a new game
- The bike-racing prototype "Fresh Tracks" was cancelled by the owner; its departments were kept and re-briefed for this game.
  The old game is in git history at `8cdbdb6`.
- Owner's idea: cosy motorbike adventure with roguelike elements; get as far as possible. See `docs/design.md`.
- The bike is the owner's own 2006 Transalp in its sand and green paint, luggage off. The game is not for sale.
- three.js is shipped in `lib/` instead of loaded from a CDN, so the game starts even where the CDN is blocked.
- Forks are real forks in the road, not a menu: you choose by riding. It keeps the player on the bike.

## 2026-12-23: first playable version
- **Trips:** a newcomer gets about 16 km in 20 minutes, a normal rider about 21 km in 25, a careful one about 33 km in 43 (simulated riders).
  Petrol and repairs get dearer further from home; that is what ends long trips, not a hidden rule. The test robot rides about 31 km in 34 minutes;
  `medianKm` 18-45 and `minutes` 20-50 in `tests/expected.json` are set around that and catch accidental changes.
- **Last words count as riding.** The goodbye card appears while you already ride, so the "four fifths riding" test counts it as riding (80% measured).
- **You may ride anywhere.** No teleport near the road any more: an arrow points home, and only beyond 600 m you are brought back.
- **A trip is saved all the time** (pause, title, page closed, every road, every choice) and continues on the same spot.
- **Fences break, hedges slow you, walls scrape.** There are gaps every 30-50 m so exploring stays easy.
- **HONDA on the jacket** was added by us, not asked for by the owner. Easy to take off.
