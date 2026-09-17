# WorldView

WorldView is a browser-based 3D globe viewer built with CesiumJS. It presents a dark geospatial navigation console for exploring a global basemap, jumping to curated city landmarks, placing a personal marker, and inspecting camera telemetry.

The current application is a focused visualization tool. It is not yet a live intelligence platform: satellite tracking, aircraft tracking, CCTV feeds, earthquakes, weather, and cross-layer analysis are not part of the active runtime.

## Current Features

- CesiumJS 3D globe with CartoDB Dark Matter imagery.
- CartoDB/OpenStreetMap attribution shown by the basemap provider.
- Procedural starfield, atmospheric styling, fog, and a reduced Cesium interface.
- Navigation to 20 predefined cities from the sidebar or number keys `1`-`9` and `0`.
- Double-click placement of one personal marker on the globe.
- `M` or the sidebar marker entry flies back to the saved marker.
- HUD displaying UTC time, camera latitude/longitude, and altitude.
- CRT post-processing effect, enabled by default and toggleable from the sidebar or with `X`.
- Optional Google Photorealistic 3D Tiles through Cesium Ion at city-level zoom.
- Loading progress and an initialization error state.

## Controls

| Key | Action |
| --- | --- |
| `Tab` | Toggle the sidebar |
| `1`-`9`, `0` | Fly to the first ten landmarks |
| `M` | Fly to the personal marker |
| `R` | Reset the camera |
| `F` | Toggle fullscreen |
| `X` | Toggle CRT effect |
| Double-click | Place or replace the personal marker |

## Technology

- Vanilla JavaScript using ES modules
- CesiumJS `^1.125.0`
- Vite `^6.2.0`
- CartoDB Dark Matter raster tiles
- Optional Cesium Ion Google Photorealistic 3D Tiles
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

Build the static production site with:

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

Restart Vite after changing the environment file. The token is sent to the browser because Cesium loads the tiles directly, so restrict the token to the deployed site origins in Cesium Ion. The app continues to run with the CartoDB globe when the token is missing, invalid, unauthorized for the asset, or unavailable due to network failure.

The 3D tiles are preloaded below approximately 30 km and become visible below approximately 2.5 km. They are not expected to appear while viewing the globe at high altitude.

## External Services and Attribution

- CartoDB supplies the Dark Matter basemap. Its attribution/watermark is intentionally retained in the Cesium imagery layer.
- OpenStreetMap contributors are credited through the CartoDB imagery credit.
- Cesium Ion supplies the optional photorealistic 3D tiles.
- Google Fonts are loaded by `index.html` for the interface typography.

Availability, usage limits, token permissions, and terms for these services are outside the application and can affect the displayed map or city detail.

## Project Structure

```text
index.html                 HTML shell and UI containers
styles.css                 Active application stylesheet
vite.config.js             Vite and Cesium static-asset configuration
src/
  main.js                  Application initialization and event wiring
  globe.js                 Cesium viewer, camera, basemap, and 3D tiles
  effects/
    post-processing.js     CRT and other shader implementations
  layers/
    user-marker.js         Personal marker placement and navigation
    landmarks.js           Reusable landmark layer groundwork
  data/
    landmarks.json         Curated landmark coordinates and metadata
    cctv-feeds.json        Unused CCTV feed definitions
  ui/
    hud.js                 Reusable HUD groundwork
    sidebar.js             Reusable sidebar groundwork
    tooltip.js             Reusable tooltip groundwork
    cctv-viewer.js         Unused CCTV viewer shell
```

The active entry point is `src/main.js`. Some layer and UI modules are exploratory groundwork and are not imported by the active entry point.

## Architecture Notes

- `src/main.js` creates the viewer, starts the post-processing manager, wires landmark navigation and marker placement, binds shortcuts, and updates the HUD.
- `src/globe.js` configures Cesium, CartoDB imagery, camera limits, atmospheric styling, the procedural skybox, and optional Ion tiles.
- `src/layers/user-marker.js` maintains the single marker and handles visibility, occlusion, and 3D tile surface correction.
- `src/effects/post-processing.js` contains the shader stages. CRT is the only effect currently exposed in the active sidebar.
- `src/data/landmarks.json` drives the landmark list and navigation targets.

## Known Limitations

- There are no automated tests yet.
- The application has no backend, authentication, database, or server-side proxy.
- Authenticated or rate-limited data providers should not be called directly from the browser with unrestricted credentials.
- The active app does not render live satellites, flights, CCTV, earthquakes, or other intelligence data layers.
- Google Photorealistic 3D Tiles require a valid Ion token and appropriate asset access; the CartoDB basemap does not provide that access.
- Cesium produces a large production bundle. Vite may report a chunk-size warning during the build.
- Generated `dist/` files may be present in the repository; rebuild them with `npm run build` before deployment.

## Deployment Checklist

1. Revoke any credentials that were previously committed to the repository.
2. Create a restricted Cesium Ion token if photorealistic tiles are required.
3. Configure `VITE_CESIUM_ION_TOKEN` in the build environment.
4. Run `npm run build`.
5. Deploy the resulting `dist/` directory.
6. Verify the CartoDB attribution remains visible and test the globe, landmark navigation, marker placement, and optional 3D tiles on the deployed domain.

## License

The repository does not currently include a license file. Add one before publishing or redistributing the project.
