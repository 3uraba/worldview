# WorldView Interview Briefing

A code-accurate briefing for discussing WorldView in a portfolio review or technical interview.

## 1. Elevator pitch

WorldView is a 3D globe of the world economy, built with vanilla JavaScript, CesiumJS and Vite. The globe is the interface. Every country is shaded by the chosen indicator: GDP, GDP per capita, growth, inflation, unemployment or population. Hovering over a country shows its value, clicking opens a profile with its world rank and history, and Shift-clicking compares two countries. The data is the World Bank's latest annual figures. The project is not real-time; it shows annual data, presented as an interactive geospatial instrument.

## 2. What a user can do

- Switch which metric shades the globe, using the segmented control or keys `1`–`6`.
- Hover over any country to see its value for the active metric.
- Click a country for a profile: all six metrics, year reported, world rank, and a history chart of the active metric with a crosshair tooltip.
- Shift-click (or press Compare, then click) to put two countries side by side, with both outlined on the globe.
- Click a city node to fly in. Zooming back out past 2,000 km returns to the previous view.
- Double-click to drop a marker; `M` flies back to it.
- Optionally descend into Google Photorealistic 3D Tiles with a Cesium Ion token.

## 3. Architecture

- `src/main.js` holds the app state (active metric, selected countries, loaded data) and routes pointer and keyboard input. It is the only module that knows about every other module.
- `src/globe.js` creates the viewer and scene styling. `CameraDirector` owns every camera flight and the return-to-previous-view behaviour, so flights can't fight each other.
- `src/layers/countries.js` draws one `GroundPrimitive` of per-instance-coloured polygons for the choropleth and one `GroundPolylinePrimitive` for borders. Recolouring and hover highlights update instance attributes in place, so nothing is rebuilt. Hit testing runs point-in-polygon in lon/lat with bounding-box prefilters instead of a GPU pick pass, which keeps hover cheap.
- `src/data/economy.js` makes one bulk World Bank request per indicator (`country/all`, `mrnev=1`). That covers about 260 rows instead of one request per country per metric, and responses are cached in `localStorage` for 12 hours. History is fetched per country on demand and memoised.
- `src/data/color-scales.js`: magnitude metrics use quantile bins on a single-hue ramp (cyan for size, amber for stress). Growth uses a diverging ramp with a neutral grey band around zero. Contrast against the surface rises steadily along each ramp.
- `src/ui/*` covers the HUD, metric bar, country card and SVG line chart. All of it is plain DOM; no framework.

## 4. Engineering decisions worth discussing

- **Border data.** The project moved from a 23 MB GeoJSON fetched from GitHub at runtime to Natural Earth 1:50m trimmed by `scripts/build-countries.mjs`: 1.4 MB, about 400 KB gzipped, served locally. The script uses World Bank codes (`WB_A3`) so joins work for edge cases such as Kosovo (`XKX`) and France, whose ISO code in Natural Earth is `-99`.
- **Post-processing.** The old CRT shader applied barrel distortion, which moved pixels away from where clicks landed. The replacement has scanlines, grain and vignette but no geometric distortion.
- **Upgrade fallout.** On Cesium 1.147, properties the old code set (`globe.atmosphereLightIntensity`, `tileset.maximumMemoryUsage`) had been removed and silently did nothing. They were replaced with `scene.atmosphere.*` and `cacheBytes`. The Vite 8 static-copy plugin changed its output layout, and paths were fixed with `rename.stripBase`.

## 5. Limitations

- World Bank data is annual and lags 1–2 years. "Live" streaming data is planned but not built.
- There are no automated tests yet. Behaviour was verified by driving a production build in headless Chromium with mocked APIs.
- The Cesium bundle is about 4 MB minified (1.1 MB gzipped).
- Countries spanning the antimeridian are framed by their largest landmass when you press Frame.

## 6. Running it

```bash
npm install
npm run dev
```

Set `VITE_CESIUM_ION_TOKEN` in `.env` for photorealistic tiles (optional).
