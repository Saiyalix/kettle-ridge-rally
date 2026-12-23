# Decisions

## 2026-12-23: a new game
- The bike-racing prototype "Fresh Tracks" was cancelled by the owner; its departments were kept and re-briefed for this game.
  The old game is in git history at `8cdbdb6`.
- Owner's idea: cosy motorbike adventure with roguelike elements; get as far as possible. See `docs/design.md`.
- The bike is the owner's own 2006 Transalp in its sand and green paint, luggage off. The game is not for sale.
- three.js is shipped in `lib/` instead of loaded from a CDN, so the game starts even where the CDN is blocked.
- Forks are real forks in the road, not a menu: you choose by riding. It keeps the player on the bike.
