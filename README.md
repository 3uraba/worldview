# WorldView

A 3D globe of the world economy, built with CesiumJS. Every country is shaded by the indicator you choose. Hover over a country to read its value, click to open its profile, and Shift-click a second country to compare the two.

## Features

- Countries shaded by GDP, GDP per capita, GDP growth, inflation, unemployment or population (World Bank, latest year each country reported).
- Hover readout, a country profile with world rank and a history chart, and a two-country comparison.
- City nodes on the globe; click one to fly in.
- A personal marker: double-click to drop it, `M` to fly back to it.
- Optional Google Photorealistic 3D Tiles near the ground (needs a Cesium Ion token).
- Telemetry HUD showing UTC time, the coordinates under the cursor, altitude and data feed status.
- A light scanline display effect, toggled with `X`.
- When nobody is using it, the globe slowly rotates.

## Controls

| Input | Action |
| --- | --- |
| Click a country | Open its profile |
| `Shift` + click | Compare with the open country |
| Click a city node | Fly in to the city |
| Double-click | Drop your marker |
| `1`–`6` | Choose the metric that shades the globe |
| `M` | Fly to your marker |
| `R` | Reset the view |
| `X` | Toggle the scanline effect |
| `F` | Fullscreen |
| `?` | Show controls |
| `Esc` | Close panels |

## Running it

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

### Optional: photorealistic city tiles

Copy `.env.example` to `.env` and set `VITE_CESIUM_ION_TOKEN` to a Cesium Ion token that can access asset `2275207` (Google Photorealistic 3D Tiles). Without a token the app runs on the dark basemap only.

## Project layout

```
index.html                  HUD markup
public/data/countries.geojson  Natural Earth 1:50m borders, trimmed (built by scripts/build-countries.mjs)
src/main.js                 boot, state, input routing
src/globe.js                viewer, scene styling, CameraDirector
src/data/economy.js         World Bank indicators, fetch + 12h local cache
src/data/color-scales.js    choropleth ramps and binning
src/layers/countries.js     choropleth, borders, hover/selection, hit testing
src/layers/cities.js        city nodes
src/layers/user-marker.js   the personal marker
src/layers/photoreal-tiles.js  optional Google 3D tiles
src/effects/post-processing.js  scanline pass + bloom
src/ui/                     HUD, metric bar, country card, line chart, formatting
src/styles.css
```

To regenerate the borders: `node scripts/build-countries.mjs`.

## Data sources

- Economic indicators: [World Bank Open Data](https://data.worldbank.org/) (annual, so values are as recent as each country's latest report).
- Borders: [Natural Earth](https://www.naturalearthdata.com/), public domain.
- Basemap: © CARTO © OpenStreetMap contributors.

## License

MIT, see `LICENSE`.
