# A Little Further: design

**One line:** a cosy motorbike trip that never has the same road twice. Pack light, pick a road, see how far you get.

Working title: *A Little Further*. The owner's words (2026-12-23): "an adventure style type of driving game ... roguelike
elements, and the goal is to get as far as possible and just encounter issues or tracks or whatever along the way ...
focused on motorbike riding ... a comfy feel, not like really super competitive". Look: "keep it simple ... not overly
detailed ... simple colors", but the bike's Honda lettering "really clearly visible".

## How a trip goes

1. **Pack** one of three small starting packs (roguelike start choice).
2. **Ride.** One endless road through the countryside, no loading screens. No timer, no rivals, no walls: you may leave the
   road whenever you like. Distance is the only score.
3. **Trouble and treats.** Potholes, fallen branches, rocks, mud, puddles, ice, sheep, a slow tractor, a ford. Coins, fuel
   cans, tools, parcels, photo spots. People by the road who need something, or have something.
4. **Stop** at the end of every stretch: petrol station, garage, café, market, camp or viewpoint. Optional: ride on if you like.
5. **Fork.** Just after each stop the road splits. A signpost shows what each road is: region, road surface, weather, how
   long, what trouble, and which stop is at the end. You choose by riding down it.
6. Go to 2. Stretches get longer, wilder and further from petrol.
7. **The trip ends** when the tank is dry or the bike has had enough and no friend is left to call, or when you decide to
   call it a day. That is never a "game over": you get a postcard with your route, distance, days and friends met.
   New postcards and packs go in the scrapbook.

## What you look after

- **Fuel** (0–100%): goes down with distance and gas; soft ground drinks more. A full tank is about 6 km.
- **Bike** (0–100%): knocks, falls and rough stuff wear it. Garages and tools fix it.
- **Coins**: from the road, jobs, kind acts. Spent at stops.
- **A friend to call** (1 at the start): fuel at zero or bike at zero → a friend turns up in a van, half tank or half
  repaired, and off you go. Without one, that is the end of the trip.

## Roguelike parts

- Everything comes from the trip's seed; roads, weather, stops, meetings and finds are new every trip.
- **Parts** change how the trip goes and stack up (long-range tank, knobbly tyres, crash bars, heated grips, fog lights,
  a dog in a basket who sniffs out coins...). Found in parcels, given by people, bought at garages: usually pick 1 of 3.
- **Jobs**: carry something to a stop a few forks on.
- **Meta**: postcards (regions, stops, people, distances), starting packs and riding-jacket colours unlock with kilometres. Unlocks are
  for variety, not power.

## Tone

Warm, dry, a bit funny, never cute for its own sake. Short sentences. People are kind. Nothing dies, no weapons, no
villains, no scolding. A fall is an "oof", the rider gets up, dusts off, rides on. No gambling, no countdown pressure.

## The bike

The owner's own bike: a **2006 Honda XL650V Transalp**, repainted sand with green stripes. Reference:
`docs/ref/README.md`. The only motorbike the player rides. It is modelled with more care than anything else in the
game; the green HONDA lettering, the wing on the tank and "XL 650V" on the side panel must be readable in normal play.
The luggage in the photo is left off.

## Look

Low-poly shapes, flat simple colours, soft fog that melts into the sky, long warm light. Few materials, no realistic
textures. The world is quiet so the bike and the road stand out. Six regions, each one clear colour idea:

| id | Name | Idea |
|---|---|---|
| `meadow` | Green Hills | rolling grass, hedges, wildflowers, lone oaks, farms |
| `pines` | Pine Woods | tall dark spruce, ferns, pink fireweed, mountains behind (as in the owner's photo) |
| `coast` | The Coast | sea on one side, pale grass, beach huts, a lighthouse |
| `autumn` | Amber Valley | orange and gold woods, falling leaves, stone walls |
| `canyon` | Red Canyon | red rock, mesas, dry bushes, big sky |
| `snow` | High Pass | snow, dark pines, blue shade, snow poles |

A day goes by as you ride (about 9 minutes): morning, noon, golden hour, dusk, starry night with the headlight on, dawn.
