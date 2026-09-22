# WorldView

WorldView is a browser-based 3D globe viewer built with CesiumJS. It presents a dark geospatial navigation console for exploring a global basemap, jumping to curated city landmarks, selecting countries, comparing economic indicators, placing a personal marker, and viewing camera telemetry.

The active application is a focused visualization and navigation tool. Satellite tracking, aircraft tracking, CCTV feeds, earthquakes, weather, and cross-layer analysis are not part of the current runtime.

## Current Features

- CesiumJS 3D globe with CartoDB Dark Matter imagery.
- CartoDB/OpenStreetMap attribution from the basemap provider.
- Atmospheric styling, fog, procedural starfield, and reduced Cesium interface chrome.
- Navigation to 20 predefined cities from the sidebar or configured keyboard shortcuts.
- Landmark flights with an angled arrival view and a small offset behind the target so city labels remain visible.
- Automatic restoration of the pre-landmark camera view when zooming back out beyond the landmark transition threshold.
- Double-click placement of one personal marker on the globe.
- `M` or the sidebar marker entry flies back to the saved marker.
- Marker coordinate label with visibility and photorealistic-tile surface correction.
- HUD displaying UTC time, camera latitude/longitude, and altitude.
- CRT post-processing effect, enabled by default and toggleable with `X`.
- Optional Google Photorealistic 3D Tiles through Cesium Ion for city-level detail.
- Black country boundaries loaded from public GeoJSON data.
- Clickable country selection with live World Bank GDP, unemployment, and inflation data.
- Two-country economic comparison with explicit Country A and Country B assignments.
- Country economics close control that clears the active country and comparison state.
- Loading progress and an initialization error state.

## Controls

| Key or action | Function |
| --- | --- |
| `Tab` | Toggle the sidebar |
| `M` | Fly to the personal marker |
| `R` | Reset the camera |
| `F` | Toggle fullscreen |
| `X` | Toggle the CRT effect |
| Double-click | Place or replace the personal marker |
| Click a country | Load GDP, unemployment, and inflation data |
| Country A/B buttons | Assign selected countries for comparison |
| `X` in Country Economics | Clear the country selection and comparison |

City shortcuts are data-driven. The first ten landmarks currently use `1`-`9` and `0`; the remaining landmarks have example letter keys. Any landmark can be assigned a different key in `src/data/landmarks.json`.

Reserved controls are `R`, `F`, `M`, `X`, and `Tab`. Leave `key` unset for a landmark without a keyboard shortcut.

## Technology

- Vanilla JavaScript using ES modules
- CesiumJS `^1.125.0`
- Vite `^6.2.0`
- `vite-plugin-static-copy` for Cesium runtime assets
- CartoDB Dark Matter raster tiles
- Optional Cesium Ion Google Photorealistic 3D Tiles
- Public GeoJSON country boundaries
- World Bank Indicators API for economic data
- `satellite.js` is installed for planned work but is not used by the active application

## Requirements

- Node.js 18 or newer
- npm 9 or newer
- A modern browser with WebGL support
- Network access to the external basemap and optional 3D tile services

## Local Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

Build the production site with:

```bash
npm run build
```

Preview the production build locally with:

```bash
npm run preview
```

The build output is written to `dist/` and can be deployed to a static host such as Vercel, Netlify, GitHub Pages, or an object-storage CDN.

## Optional Photorealistic 3D Tiles

The photorealistic city layer is independent of the CartoDB basemap. It requires a Cesium Ion access token with access to asset `2275207`.

Create a local environment file from the template:

```bash
cp .env.example .env
```

Set this value in `.env`:

```dotenv
VITE_CESIUM_ION_TOKEN=your_cesium_ion_token
```

Restart Vite after changing the environment file. The token is sent to the browser because Cesium loads the tiles directly, so restrict it to the deployed site origins in Cesium Ion.

The app continues to run with the CartoDB globe when the token is missing, invalid, unauthorized for the asset, or unavailable due to a network failure. The tiles begin preloading below approximately 30 km and become visible below approximately 2.5 km.

## Landmark Configuration

Landmarks are stored in `src/data/landmarks.json`:

```json
{
  "name": "Custom City",
  "lat": 40.7128,
  "lon": -73.9960,
  "zoom": 10000,
  "key": "h",
  "region": "Custom Region"
}
```

Fields:

- `name`: Display name.
- `lat`: Latitude in degrees.
- `lon`: Longitude in degrees.
- `zoom`: Camera altitude in meters.
- `key`: Optional keyboard shortcut.
- `region`: Region metadata.

The active entry point reads this data to populate the sidebar and bind city shortcuts. `src/layers/landmarks.js` is a reusable landmark entity layer, but it is not currently instantiated by the active entry point.

## Project Structure

```text
index.html                 HTML shell and active UI containers
styles.css                 Active application stylesheet
vite.config.js             Vite and Cesium static-asset configuration
src/
  main.js                  Active initialization and event wiring
  globe.js                 Cesium viewer, camera, basemap, and 3D tiles
  effects/
    post-processing.js     CRT and other shader implementations
  layers/
    countries.js           Country boundaries, hit testing, and World Bank data
    user-marker.js         Personal marker placement and navigation
    landmarks.js           Reusable landmark layer groundwork
  data/
    landmarks.json        Curated landmark coordinates and metadata
    cctv-feeds.json       Unused CCTV feed definitions
  ui/
    hud.js                Reusable HUD groundwork
    sidebar.js             Reusable sidebar groundwork
    tooltip.js             Reusable tooltip groundwork
    cctv-viewer.js         Unused CCTV viewer shell
```

The active entry point is `src/main.js`. Several layer and UI modules are exploratory groundwork and are not imported by the active entry point.

## Architecture Notes

- `src/main.js` creates the viewer, starts post-processing, initializes optional Google tiles, wires country selection and economic comparison, landmark navigation and marker placement, binds shortcuts, and updates the HUD.
- `src/globe.js` configures Cesium, CartoDB imagery, atmosphere, camera limits, landmark camera flights, and optional Ion tiles.
- `src/layers/countries.js` loads country GeoJSON, renders boundary polylines, resolves country clicks, and fetches GDP, unemployment, and inflation indicators from the World Bank API.
- `src/layers/user-marker.js` maintains the single marker, handles placement and occlusion, reclamps it to photorealistic tile surfaces, and restores the original position when those tiles hide.
- `src/effects/post-processing.js` contains the CRT, night-vision, and thermal shader stages. CRT is the only effect exposed by an active keyboard shortcut.
- State is held in module variables, Cesium entities, mutable viewer properties, DOM state, and `window.__worldview`.

## External Services and Attribution

- CartoDB supplies the Dark Matter basemap.
- OpenStreetMap contributors are credited through the CartoDB imagery credit.
- Cesium Ion supplies the optional photorealistic 3D tiles.
- The `datasets/geo-countries` GeoJSON dataset supplies country boundaries.
- The World Bank Indicators API supplies country economic data.
- Google Fonts are loaded by `index.html` for interface typography.

Availability, usage limits, token permissions, and service terms can affect the displayed map or city detail.

## Known Limitations

- There are no automated tests yet.
- The application has no backend, authentication, database, or server-side proxy.
- Country boundaries and economic indicators require network access to public external services. Data availability and years can vary by country.
- Live satellites, flights, CCTV, earthquakes, weather, and other intelligence layers are not active features.
- Google Photorealistic 3D Tiles require a valid Ion token and appropriate asset access.
- Cesium produces a large production bundle, so Vite may report a chunk-size warning during the build.
- Generated `dist/` files may be present in the repository; rebuild them with `npm run build` before deployment.

## Deployment Checklist

1. Revoke any credentials that were previously committed to the repository.
2. Create a restricted Cesium Ion token if photorealistic tiles are required.
3. Configure `VITE_CESIUM_ION_TOKEN` in the build environment.
4. Run `npm run build`.
5. Deploy the resulting `dist/` directory.
6. Verify CartoDB attribution, globe navigation, landmark shortcuts, marker placement, camera restoration, and optional 3D tiles on the deployed domain.

## License

WorldView is released under the [MIT License](LICENSE).
