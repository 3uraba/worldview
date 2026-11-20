# Loading screen: brief

**Take**
- Mark = the app's logo (`public/favicon.svg`), animated: an orb on a tilted orbit ring, ratio orb r 18 : orbit 26 × 9 of a 64 box, tilt −18°. At 112 px: orb Ø 63 px, orbit 91 × 32 px.
- Orb gradient from the logo: `#e2f8ff` → `#5fd4ff` (45%) → `#0b3a50`. Glow `rgba(95,212,255,.35)`.
- A dotted lat–long grid drifts across the orb (dotted-globe pattern): 7 px spacing, ~1.6 px dots, 42% opacity, one 70 px lap per 14 s, faded at the limb.
- A satellite (short comet arc) circles the orbit every 2.6 s and passes behind the orb (back half drawn under the orb, front half over it).
- All motion is transform/opacity only, so it stays smooth while the main thread is busy building the globe.
- Progress (Material 3 determinate linear indicator): 3 px track `rgba(95,212,255,.14)`, active `#5fd4ff`, 4 px gap, 3 px stop dot at the track end, width 168 px. Determinate, because the start-up steps are known.
- Type matches the HUD brand: `WORLDVIEW` display font (Chakra Petch) 700 18 px, letter-spacing .32em; sub-line `GLOBAL ECONOMIC MONITOR` mono 10 px, .24em, ink-3; status 11 px mono with a right-aligned percentage.
- Reduced motion: no drift and no orbit; the satellite rests on the ring.
- Error: orb greyscale at 50%, ring and bar hidden, message in `--bad`.

**Don't copy**: any Dribbble shot's artwork, colours or layout; only the dotted-globe and orbiting-dot patterns.

**Source**
- Logo: `public/favicon.svg` (this repo)
- Dotted globe and orbiting-dot loaders: https://dribbble.com/search/globe-loader?s=popular (weakly proven: 16–38 likes)
- Determinate indicator anatomy (track, active indicator, gap, stop indicator, 4 dp): https://m3.material.io/components/progress-indicators/specs
