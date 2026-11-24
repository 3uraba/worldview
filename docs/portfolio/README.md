# WorldView: portfolio showcase material

Screens for the pinned WorldView scene on the portfolio home page. Every shot is a real capture of the running app:
no mock-ups, no edited figures.

- **Desktop:** 1440 × 900 viewport at device pixel ratio 2, so 2880 × 1800 PNG.
- **Phone:** 390 × 844 viewport at device pixel ratio 2, so 780 × 1688 PNG.
- **Captured:** 23–24 November 2026, in Chrome with device emulation (no browser chrome, cursor or hover states).
- **Same camera:** within each device, all three captions share one camera position over the Americas, zoom and
  theme, so only the content changes between captions.
  - Captions 1 and 2 use the same screen. The only change is the measure: inflation in 1990, then GDP per capita
    today with Brazil and Mexico selected.
  - Caption 3 is the live view with the New York market card open. It was taken during US trading hours, so
    New York, Chicago, Toronto and Mexico City are lit.
  - Caption 4 needs a different screen: it is down at street level over Manhattan, so it can't share the globe camera.
    It was taken after flying in from the New York market card, zooming in and tilting to look north over Midtown.
- **Caption 4 build:** the 3D city view was captured with the fix in
  [3uraba/worldview#17](https://github.com/3uraba/worldview/pull/17), which stops the globe hiding the city's streets.
  Until that is merged and deployed, the live demo shows rooftops over black streets.
- **Phone, caption 2:** the compare card shows the side-by-side figures and world ranks. On a phone the history chart
  sits in a folded section below them, so it isn't in that shot. The desktop shot shows the chart.
- **Credits:** keep the Cesium ion logo and the "Data attribution" link (bottom right of every shot) visible when cropping.
  Caption 4 also shows the Google Maps logo and data credits along the bottom edge; keep those too.

Focus boxes are in pixels of the PNG: x, y, width, height, measured from the top-left corner.

## Files

| File | Device | Caption | Focus box (x, y, w, h) | Alt text |
| --- | --- | --- | --- | --- |
| `1-desktop.png` | desktop | 1 | 540, 600, 1740, 1200 | The globe in 1990 coloured by inflation, with most of South America in deep red and North America in orange. |
| `1-phone.png` | phone | 1 | 0, 420, 780, 840 | Phone view of the globe in 1990 coloured by inflation, with South America in deep red. |
| `2-desktop.png` | desktop | 2 | 1150, 120, 1700, 1350 | Brazil and Mexico compared side by side, with six figures, their world ranks and a chart of GDP per capita since 1990. |
| `2-phone.png` | phone | 2 | 20, 250, 740, 1060 | Phone view comparing Brazil and Mexico side by side, with GDP, inflation and other figures and their world ranks. |
| `3-desktop.png` | desktop | 3 | 760, 140, 2080, 1100 | North America with New York, Chicago, Toronto and Mexico City lit while trading, and New York's card of oil, gas and coffee prices. |
| `3-phone.png` | phone | 3 | 20, 350, 740, 940 | Phone view of the New York market card, open for trading, with prices for crude oil, natural gas, coffee, sugar and cotton. |
| `4-desktop.png` | desktop | 4 | 700, 0, 1500, 1100 | Midtown Manhattan in 3D from a low angle, with a marker and its coordinates on the Empire State Building. |
| `4-phone.png` | phone | 4 | 0, 140, 780, 900 | Phone view of Midtown Manhattan in 3D, with a marker and its coordinates on the Empire State Building. |
| `sequence/seq-001.png` … `sequence/seq-036.png` | desktop | sequence (caption 1) | 540, 600, 1740, 1200 (every frame) | The year slider moving from 1990 to 2025 with the globe held still, coloured by inflation. |
| `sequence-phone/seq-001.png` … `sequence-phone/seq-036.png` | phone | sequence (caption 1) | 0, 420, 780, 840 (every frame) | The year slider moving from 1990 to 2025 on a phone, with the globe held still and coloured by inflation. |

## Sequences

Two versions of the same moment, both for **caption 1**: `sequence/` for **desktop** and `sequence-phone/` for
**phone**. Each has 36 frames, one per year from 1990 (`seq-001`) to 2025 (`seq-036`), evenly spaced.

- **What changes:** the year slider moves forward one step per frame. Camera, measure (inflation) and panels stay
  fixed, so only the year, the slider and the country colours change.
- **What it shows:** South America starts in deep red (very high inflation) and calms through the mid-1990s. Colours
  flare again around 2022.
- **Matches the still:** `seq-001` is the same state as `1-desktop.png` (or `1-phone.png`); only the clock in the
  top bar differs.
- **Green and red rings** near some cities are the market centres pulsing as their prices rise or fall with each new
  year. That is part of the app, not an artefact.
- **2025:** a few countries, including the USA, have no 2025 figure yet, so they show as uncoloured in the last frame.
- **Playback:** scrolling down should move time forward.

## Captions

1. **Back to 1990**
   Drag a slider to any year since 1990 and every country is recoloured, so you can watch high inflation across South America fade through the 1990s.

2. **Compare any two countries**
   Click a country for its figures and world ranking. Pick a second one to see them side by side, with a chart of how each has changed.

3. **Markets during trading hours**
   17 financial centres light up while they're open for trading. Click one to see the prices traded there, like oil and coffee in New York.

4. **Down to street level**
   Zoom into a city and the globe gives way to 3D buildings. Double-click to drop a marker with its exact position, like this one on the Empire State Building.
