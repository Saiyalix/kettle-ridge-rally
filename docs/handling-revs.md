# Revs, gears and wheelspin: how the gas drives the drift

Owner, 2026-12-09: "I want drifting to be controlled with the amount of gas the car has. Take into account how much RPM the car
has and the amount of wheelspin it gets from those higher RPM's, more RPM is more powerful. Depending on the gear ofcourse.
Analyse thoroughly how that works. I want the game to feel like a proper arcade rally style racer."

This page explains how it works on a real rally car, then how the game turns it into arcade driving, then what changed in
numbers. Decision and targets: `docs/decisions.md`, 2026-12-09. Rules: `CLAUDE.md`, handling rules 2 and 4.

## 1. How it works on a real car

### The push at the wheels

The engine twists its output shaft. How hard it twists (its *torque*, in newton-metres, Nm) depends on the revs: weak just
above idle, strongest high up. Our engine: 180 Nm at 1000 rpm, 365 at 4000, 440 at 5500, 470 at 6500 and 462 at the limiter
(7400 rpm). More revs = more pull, almost all the way to the top.

The gearbox and the final drive (the last gear before the wheels) multiply that twist, and the wheel turns it into a push on
the road:

> **push at the wheels = engine torque at these revs × gear × final drive × 0.88 (losses) ÷ wheel radius (0.32 m)**

Example: 1st gear at 6000 rpm: 455 Nm × 2.94 × 4.9 × 0.88 ÷ 0.32 = **about 18,000 N**. The whole car weighs about 12,000 N.

| Gear | Ratio | Top speed at the limiter | Push at 3000 rpm | Push at 6000 rpm |
|---|---|---|---|---|
| 1st | 2.94 | 62 km/h | 12,100 N | 18,000 N |
| 2nd | 2.07 | 88 km/h | 8,500 N | 12,700 N |
| 3rd | 1.58 | 115 km/h | 6,500 N | 9,700 N |
| 4th | 1.26 | 145 km/h | 5,200 N | 7,700 N |
| 5th | 1.04 | 175 km/h | 4,300 N | 6,400 N |
| 6th | 0.89 | 205 km/h | 3,700 N | 5,500 N |

A low gear multiplies the most: same revs, over three times the push of 6th. That is why a low gear "pulls hard" and runs out of
revs early.

### What a tyre can hold

A tyre can only push the road as hard as its grip × the weight on it. In the game, pushing along the car, a tyre holds about
0.65 × the weight on it on tarmac, 0.35 on gravel and grass, 0.33 on dirt and 0.25 on snow. The rear axle carries about
5,800 N (more when accelerating, as the weight moves back), so the rear tyres hold roughly:

| Rear tyres hold | Tarmac | Gravel | Dirt | Snow |
|---|---|---|---|---|
| Kestrel GT4 | 4,000 N | 2,200 N | 2,000 N | 1,500 N |
| Strada HF | 3,700 N | 2,000 N | 1,900 N | 1,400 N |
| Nightjar KR | 3,800 N | 2,000 N | 1,900 N | 1,500 N |

Anything the engine pushes beyond that spins the wheels.

### Low gear + high revs = huge push, so the wheels spin

In the game the Strada in 3rd at 6000 rpm pushes about 8,700 N (85% of the real push, see section 2, and its engine is a
little stronger), and sends 69% of it (6,000 N) through the rear tyres: three times what they hold on gravel. The rear
wheels spin. The more revs and the lower the gear, the harder they spin.

### Spinning tyres lose their sideways grip, so the tail steps out

A tyre has one budget of grip. It can spend it pushing the car forward, holding the car sideways, or a mix of both. A
spinning tyre has spent its budget on spinning: there is little left to hold the tail in line. So the tail swings out and
the car slides. More wheelspin = less side grip at the rear = a wider slide. The steering decides which way.

### A high gear: less push, the wheels only spin on loose ground at full gas

5th gear at 3000 rpm pushes about 4,300 N (about 3,600 N in the game). Spread over the driven wheels, tarmac holds that
easily: the car grips. On gravel and dirt the Strada still spins its rear wheels a little at full gas; on snow every car
does.

### At the rev limiter the power cuts, the tyres bite, the car bounces

In a low gear with the wheels spinning, the revs climb fast. At 7400 rpm the limiter cuts the power for a moment: the
wheels stop spinning, the tyres bite, the tail comes back in line a little, then the power returns. That is the bounce off
the limiter you hear. A rally driver changes up just before it, or lets the car's speed catch up with the wheels.

### Lifting off stops the spin, grip returns, the nose tucks in

Off the gas the push drops, the wheels stop spinning within a fraction of a second, and the rear tyres get their side grip
back. The slide shrinks and the nose tucks into the corner. The weight also moves forward onto the front tyres, which helps
the nose turn in. Lifting is how a driver tightens the line in a drift.

### Four-wheel drive vs rear-biased

- **Four-wheel drive with an even split (Kestrel GT4: 51% of the push to the rear).** Four tyres share the push, so each has
  about half the work. It takes a low gear and full gas to spin them. When it happens the front wheels spin too, and spinning
  front wheels make the nose run wide, which pulls the car straight again. So the Kestrel stays planted: it drifts when
  you ask for it with a low gear and full gas, and grips otherwise.
- **Rear-biased (Strada HF and Nightjar KR: 69% to the rear).** Most of the push goes through the rear tyres, so they spin
  first, even in a higher gear. The tail steps out as soon as you push the gas. This is the car that "drifts on the throttle".

## 2. How the game turns this into arcade driving

**Real, as above:**
- The revs come from the driven wheels' speed, wheelspin included: they flare when the wheels spin, and the limiter caps
  them at 7400.
- The pull comes from the torque curve at those revs; force at the wheels = torque × gear × final drive × gas.
- Each driven axle holds what its tyres can on this surface (surface traction × car grip × the weight on that axle); the
  rest spins its wheels. The Kestrel sends 51% of the push to the rear, the Strada and the Nightjar 69%.
- Six gears, 62 / 88 / 115 / 145 / 175 / 205 km/h at the limiter.

**Arcade, on purpose:**
1. **Punchy, never bogged down.** The push is 85% of the real force, and spinning wheels still push the car: 85% of what the
   tyres can't hold still drives it forward. Full gas in a low gear lights up the wheels *and* goes forward hard.
2. **The gas sets the size of the slide, the key sets the direction.** Wheelspin counts from 0 (gripping) to full (the
   wheels turning 20% faster than the road, or at least 2 m/s faster at low speed; the Nightjar 12%). With a key held, the
   slide settles at an angle between half its full size (wheels gripping) and its full size (full wheelspin). The full size
   is set by surface and car, as before: tarmac stays small, loose surfaces go wide.
3. **Gas off = the car mostly grips.** No wheelspin, so a held key gives a small, tidy slide (Kestrel and Strada on gravel
   about 5°; the Nightjar keeps about 19°, its long drift). Lifting in a drift tucks the nose in within half a second.
4. **Never a spin.** Wheelspin only takes the rear's side grip while the key turns the car into the slide. Countersteer or
   let go, and the spinning tyres keep their side grip, so the car always straightens, full gas or not. The old spin guard
   (past 42° the car resists the slide growing) stays.
5. **The limiter.** Wheelspin can't take the revs past 7400. When the car's own speed catches up with its spinning wheels,
   the spin has no room left: the tyres bite and the slide tucks in. At the gear's top speed the power cuts for 0.05 s and
   comes back: the bounce, which the engine sound plays.
6. **A rally automatic (the default).**
   - Holds its gear through a slide: the revs flare with the wheelspin, which is no reason to change up. It changes up in a
     slide only once the wheels have no room left to spin (the road speed alone near the limiter).
   - Kicks down one gear when you floor it after a real lift (gas off at least 0.3 s) with the revs low: more revs, more
     pull, more wheelspin. That is the "flick" that starts a drift on the way out of a corner.
   - On a straight it changes up near the limiter on full gas (6900 rpm), earlier on light gas (5600 rpm), and changes
     down when the revs fall.
7. **Lift-off, brake tap and handbrake can still start a slide** with the gas off. For that corner the rear stays looser
   (the old "drift memory"), and its tyres hold less drive force too, so the gas spins them up and keeps the drift going.
8. **Manual gears (an option).** Pause menu → "Gears: Manual" (saved on the device). Keyboard E = up, Q = down. On the phone
   two small + / − buttons appear. A change down that would over-rev is refused.
9. **Per car.**
   - Kestrel GT4: planted four-wheel drive. Slides wide only with a low gear and full gas; at high speed or in a high gear it
     grips.
   - Strada HF: rear-biased, loves a slide. Its rear wheels light up even in 5th on gravel; the gas matters most in this car.
   - Nightjar KR, the drift car: rear-biased, reaches its full slide with less wheelspin, keeps 65% of its angle with the gas
     off (its long drifts), and keeps more speed in a drift. It is sideways in any gear, so the gear changes its angle least.

What you see and hear: the rev counter and gear readout show the real revs and gear (an M next to the gear with manual
gears; the red zone starts at 7400); spinning wheels turn visibly faster and throw more dust and stones; the engine sound
follows the real revs, including the flare when the wheels spin and the limiter bounce.

## 3. Before → after, measured

Flat skid pad, automatic gearbox unless a gear is given. Angles in degrees. All numbers from the game code (the test kit's
skid pad, run in Node).

### Slide vs gas

80 km/h (grass 50), key held 2.5 s at a steady gas, slide = average of the last second.
Before, the gas only nudged the angle (×0.7 lifted to ×1.3 full). Now the gas *makes* the slide.

| Car, surface | Before: gas off / half / full | After: gas off / half / full |
|---|---|---|
| Kestrel, tarmac | 2.5 / 2.1 / 2.0 | 2.2 / 2.2 / 2.2 |
| Kestrel, gravel | 13.0 / 14.6 / 17.1 | 4.7 / 5.3 / 17.3 |
| Kestrel, dirt | 14.1 / 16.3 / 18.5 | 5.4 / 6.5 / 21.9 |
| Kestrel, snow | 15.5 / 19.2 / 21.1 | 5.8 / 18.3 / 24.4 |
| Kestrel, grass | 7.4 / 21.9 / 26.9 | 6.2 / 15.3 / 27.4 |
| Strada, tarmac | 3.5 / 2.6 / 2.5 | 2.7 / 2.8 / 4.7 |
| Strada, gravel | 18.8 / 20.7 / 27.5 | 5.4 / 22.2 / 24.2 |
| Strada, dirt | 19.1 / 22.2 / 28.0 | 6.1 / 25.8 / 25.3 |
| Strada, snow | 19.6 / 23.8 / 28.6 | 6.5 / 27.3 / 25.8 |
| Strada, grass | 8.9 / 26.5 / 34.1 | 7.2 / 9.4 / 24.4 |
| Nightjar, tarmac | 9.7 / 3.5 / 3.1 | 9.8 / 12.0 / 13.9 |
| Nightjar, gravel | 20.5 / 31.2 / 32.1 | 18.5 / 29.9 / 32.4 |
| Nightjar, dirt | 20.7 / 31.8 / 32.7 | 18.6 / 32.3 / 32.5 |
| Nightjar, snow | 20.8 / 32.5 / 33.7 | 18.9 / 33.0 / 32.7 |
| Nightjar, grass | 10.7 / 28.7 / 35.0 | 11.3 / 14.9 / 34.8 |

Read it like this: the Kestrel needs full gas to slide (half gas barely spins its four wheels), the Strada slides wide on
half gas already in a low gear (at 50–80 km/h in 2nd or 3rd: 22–24°; in 5th at 110–140 km/h half gas gives only 8–9°), and
the Nightjar holds a big drift even with the gas off. On the keyboard and the phone's GAS button the gas is on or off,
so "half gas" is what feathering (short lifts) gives you.

### Low gear vs high gear

60 km/h, full gas, key held 2 s, 3rd vs 5th held with manual gears. Slide, then wheelspin (m/s) and revs at the end.
Before, the gear did not change the driving at all (the gear was only shown on the dashboard).

| Car, surface | Before (any gear) | After, 3rd | After, 5th |
|---|---|---|---|
| Kestrel, gravel | 20.8 | 22.3 (8.1 m/s, 6860 rpm) | 4.7 (1.3 m/s, 3180 rpm) |
| Kestrel, dirt | 23.5 | 23.9 (8.7, 6880) | 5.8 (1.3, 3130) |
| Kestrel, snow | 26.3 | 26.5 (10.9, 7230) | 15.5 (3.0, 3230) |
| Kestrel, tarmac | 1.2 | 1.3 (2.7, 6410) | 1.1 (0.7, 3220) |
| Strada, gravel | 28.7 | 23.4 (10.0, 7300) | 17.3 (2.0, 3090) |
| Strada, dirt | 30.1 | 25.1 (10.7, 7320) | 20.1 (2.3, 3020) |
| Strada, snow | 33.5 | 27.7 (11.8, 7370) | 27.9 (4.7, 3220) |
| Strada, tarmac | 1.8 | 11.1 (3.2, 6440) | 2.0 (0.9, 3280) |
| Nightjar, gravel | 31.8 | 31.4 (9.5, 6970) | 27.2 (1.2, 2840) |
| Nightjar, dirt | 32.3 | 31.5 (10.4, 7110) | 29.0 (1.2, 2760) |
| Nightjar, snow | 33.0 | 31.6 (12.0, 7380) | 32.4 (3.3, 3010) |
| Nightjar, tarmac | 2.2 | 15.5 (2.2, 6090) | 9.9 (0.8, 3190) |

On gravel and dirt the wheels spin 5 to 9 times as hard in 3rd as in 5th, and the revs sit near the limiter. On snow even
5th spins the rear-biased cars enough for a full slide. On tarmac only the rear-biased cars slide in 3rd.

The safety numbers (spin test, letting go, handbrake), the gas-control test and the bot times before → after are in
`docs/decisions.md`, 2026-12-09.

## 4. Where it is

- `src/handling/car.js`: `Car.drivetrain` (gearbox, revs, push, wheelspin, limiter); `Car.arcadeForces` (wheelspin →
  side grip and slide angle, the key gate, drift memory).
- `src/handling/config.js`: `CONFIG.engine` (torque curve, gears, final drive, limiter), `CONFIG.arcade.wheelspin`,
  `CONFIG.arcade.gearbox`, `CONFIG.arcade.drift.spinLoose`, per surface `trac`, per car `rearDrive`, `holdBase`, `spinFull`.
- Manual gears: `src/ui/input.js` (E / Q, pause menu "Gears", saved as `rallyGears`), `src/page/body.html` and
  `src/page/style.css` (phone + / − buttons), `src/handling/physics-step.js` (`inp.manual`, `inp.shiftUp`, `inp.shiftDown`).
- Tests: `tests/handling.test.js` (gas off vs full gas, low vs high gear, half gas, tarmac in a high gear, low-gear spin
  test), `tests/mobile.test.js` (gear buttons).
