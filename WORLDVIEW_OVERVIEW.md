# WorldView Interview Briefing

This document is a truthful, code-oriented briefing for preparing to discuss
WorldView in a portfolio review or technical interview. It describes the
current active application, not every idea represented in the repository.

## 1. Elevator Pitch

WorldView is a browser-based 3D geospatial viewer built with vanilla
JavaScript, CesiumJS, and Vite. It presents a dark globe as a focused
geospatial interface: a user can navigate to curated cities, select countries,
inspect live GDP, unemployment, and inflation data, compare two countries,
inspect camera position and altitude, place one personal marker, and optionally
descend into Google Photorealistic 3D Tiles. Custom atmospheric rendering and a
CRT-style post-processing effect give the interface a tactical visual identity.

The accurate short description is "an interactive geospatial globe and camera
navigation experience," not a complete intelligence platform. Satellite,
flight, CCTV, earthquake, weather, and correlation features are not active in
the current application.

## 2. What A User Can Do

- Explore a CesiumJS globe with CartoDB Dark Matter imagery.
- Select one of 20 city landmarks from the sidebar or with numeric shortcuts.
- Reset the camera, toggle the sidebar, or enter fullscreen mode.
- Read UTC time, camera latitude and longitude, and camera altitude in the HUD.
- Double-click the globe to place one marker and use `M` to fly back to it.
- Toggle the active CRT effect with `X`.
- Use Google Photorealistic 3D Tiles when a valid Cesium Ion token and asset
  access are available.
- Click a country boundary or interior to load its latest available World Bank
  GDP, unemployment, and inflation indicators.
- Assign two selected countries to Country A and Country B for side-by-side
  comparison.
- Clear country and comparison state with the `X` control in the Country
  Economics section.

## 3. Technology And Responsibilities

- **Vanilla JavaScript and ES modules:** application composition and state.
- **CesiumJS 1.125+:** globe rendering, camera movement, entities, scene
  events, post-processing stages, and 3D Tiles.
- **Vite 6+:** development server, module bundling, and production build.
- **vite-plugin-static-copy:** copies Cesium runtime assets into the build.
- **CartoDB Dark Matter:** external raster basemap.
- **Public country GeoJSON:** country boundaries and geographic hit testing.
- **World Bank Indicators API:** live GDP, unemployment, and inflation data.
- **Cesium Ion:** optional Google Photorealistic 3D Tiles, asset `2275207`.
- **JSON data files:** curated landmarks are active; CCTV definitions are
  currently dormant.
- **satellite.js:** installed for planned work but not used by the active path.

## 4. Active Architecture

The active entry point is [src/main.js](src/main.js). Its initialization flow
is approximately:

1. Create the Cesium viewer through [src/globe.js](src/globe.js).
2. Configure the CartoDB imagery, atmosphere, fog, skybox, camera limits, and
   reduced Cesium chrome.
3. Initialize the post-processing manager and enable the default CRT effect.
4. Start the optional Google 3D Tiles path. Failure or missing credentials is
   non-fatal, so the base globe remains usable.
5. Load [src/data/landmarks.json](src/data/landmarks.json), build the sidebar,
   and bind landmark click and keyboard navigation.
6. Load country boundary polylines, bind country hit testing, and initialize the
  economic data and comparison controls.
7. Bind marker placement, marker navigation, fullscreen, sidebar, camera reset,
  and HUD updates.

The main runtime modules are:

- [src/globe.js](src/globe.js): viewer construction, camera helpers, imagery,
  scene configuration, and optional tileset lifecycle.
- [src/layers/user-marker.js](src/layers/user-marker.js): the single-marker
  model, placement fallback logic, occlusion, fly-to behavior, and tileset
  surface correction.
- [src/layers/countries.js](src/layers/countries.js): country GeoJSON loading,
  black boundary rendering, geographic country hit testing, and World Bank
  indicator requests.
- [src/effects/post-processing.js](src/effects/post-processing.js): CRT,
  night-vision, and thermal GLSL stages plus bloom settings.
- [src/data/landmarks.json](src/data/landmarks.json): active navigation data.
- [styles.css](styles.css) and [index.html](index.html): active UI shell and
  styling.

There is no framework state manager, backend, database, authentication layer,
or server-side proxy. Runtime state lives in module variables, Cesium entities,
DOM state, viewer properties, and the diagnostic `window.__worldview` object.

## 5. Important Data And Control Flows

### Landmark navigation

Landmark JSON supplies a name, latitude, longitude, zoom altitude, optional key,
and region. `main.js` uses that data to build the sidebar and bind shortcuts.
Selecting a landmark calls the camera helper in `globe.js`, which uses
`camera.flyTo`. Before the flight, the previous camera position and orientation
are saved so zooming back out can restore the earlier globe context.

### Marker placement

On double-click, the marker layer first tries `scene.pickPosition()` for a depth
accurate location. If depth picking is unavailable, it casts a camera ray and
intersects the ellipsoid. A new marker replaces the old one. The layer stores
the geographic position, original Cartesian position, and placement altitude.

### Marker visibility and 3D surface changes

An `EllipsoidalOccluder` is checked on post-render events so a marker on the far
side of the globe is hidden. When Photorealistic 3D Tiles are active,
`clampToHeightMostDetailed` adjusts the marker to the detailed surface. When
the tileset is no longer visible, the original globe position is restored.
This avoids running expensive height queries on every HUD update.

### Optional 3D Tiles

The tileset preloads below roughly 30 km and becomes visible below roughly
2.5 km. Memory and simultaneous tile loading are constrained to reduce browser
pressure. The optional path is deliberately non-blocking: missing, invalid, or
unauthorized Ion access should leave the CartoDB globe available.

### Country economics

Country boundaries are loaded from public GeoJSON and rendered as Cesium
ground-clamped polylines rather than filled polygons. This avoids triangulation
issues with complex country geometry while preserving click selection through
geographic point-in-polygon testing. Selecting a country fetches the latest
available rows for World Bank indicators `NY.GDP.MKTP.CD`, `SL.UEM.TOTL.ZS`,
and `FP.CPI.TOTL.ZG`. The UI tracks Country A and Country B independently and
ignores stale responses when a newer country selection has been made.

### Post-processing

The post-processing manager creates Cesium stages for CRT, night vision, and
thermal looks. CRT is enabled by default and is the only effect with an active
keyboard control. The other effects can be selected programmatically through
`window.__worldview.postProcessing.setEffect(...)`.

## 6. Hardest Engineering Problem

The most interesting problem is keeping a user marker coherent while the
camera moves between a low-detail ellipsoid and an optional high-detail 3D
tileset. Those surfaces can have different elevations, and repeated height
clamping is expensive. The solution separates source coordinates from the
currently rendered Cartesian position, detects meaningful altitude/tileset
state changes, reclamps only when needed, and restores the source position when
the detailed surface is hidden.

A second related problem is navigation state. A landmark flight should feel
like a temporary exploration mode rather than destroying the user’s previous
global context. Saving the pre-flight camera state and tracking flight/landmark
conditions makes that restoration possible.

## 7. Design And Tradeoffs

### Why vanilla JavaScript?

The application is primarily a rendering and interaction shell, so ES modules
keep the dependency and abstraction footprint small. This makes direct Cesium
scene integration straightforward. The tradeoff is that state is less
centralized and reusable UI modules need more manual wiring than they would in
a component framework.

### Why keep the optional tiles path non-fatal?

The base globe is useful without paid or authorized 3D data. Treating tiles as
an enhancement improves local development, avoids a blank application when a
token is absent, and makes deployment failures easier to diagnose.

### Why use external imagery?

CartoDB provides a visually appropriate basemap without shipping a large local
tile dataset. The tradeoff is dependence on network availability, provider
terms, attribution requirements, and service limits.

### Why keep dormant modules in the repository?

Modules such as `landmarks.js`, `hud.js`, `sidebar.js`, `tooltip.js`, and
`cctv-viewer.js` document exploratory architecture and possible future layers.
They are not presented as active features. A future cleanup could either wire
them into the live path or remove them to reduce ambiguity.

## 8. Current Limitations And Risks

- There are no automated tests yet; verification currently relies on the Vite
  production build and manual browser checks.
- The active application does not set `Cesium.Ion.defaultAccessToken`; the Ion
  integration depends on the configured runtime path and deployment setup.
- External CartoDB, Google Fonts, Cesium, and Cesium Ion resources can fail or
  change independently of this repository.
- Country GeoJSON and World Bank API requests depend on browser network access,
  provider availability, and country-specific indicator coverage.
- The production Cesium bundle is large and may produce a Vite chunk-size
  warning.
- The active HTML imports root-level [styles.css](styles.css); the stylesheet
  under `src/styles/` is alternate groundwork.
- CCTV data and viewer code are not wired into the active UI.
- The legacy monolithic `app.js` described in older notes is not part of the
  current tracked file set; do not claim its dormant features as implemented.

## 9. Public-Repository Readiness

- The repository is licensed under the [MIT License](LICENSE).
- `.env` and other `.env.*` files are ignored; `.env.example` contains only an
  empty Cesium Ion token placeholder.
- `credentials.json` is ignored and must never be committed.
- The optional Cesium Ion token is a browser-exposed credential, so it should be
  restricted to the deployed origins in Cesium Ion and rotated if exposed.
- The application should retain CartoDB/OpenStreetMap attribution and respect
  the terms and limits of all external providers.
- Before publishing, inspect the complete Git history as well as the current
  tree for accidentally committed credentials. Ignoring a file does not remove
  secrets from earlier commits.

## 10. Local Development And Deployment

Requirements: Node.js 18+, npm 9+, a modern WebGL-capable browser, and network
access to external map services.

```bash
npm install
npm run dev
npm run build
npm run preview
```

For optional Photorealistic 3D Tiles:

```bash
cp .env.example .env
```

Set `VITE_CESIUM_ION_TOKEN` locally or in the deployment environment. Do not
commit `.env`. The production output is written to `dist/` and can be deployed
to a static host such as GitHub Pages, Netlify, Vercel, or object storage.

## 11. Interview Questions And Strong Answer Themes

### What did you build?

Describe the active globe, landmark navigation, HUD, marker workflow, CRT
effect, and optional 3D Tiles. State clearly which intelligence layers are
future work.

### What was technically difficult?

Explain the marker lifecycle across ellipsoid and Photorealistic 3D Tile
surfaces, including depth-pick fallback, occlusion, conditional reclamping,
and restoration.

### How does the app degrade without credentials?

The CartoDB globe remains the baseline experience. Google tiles are an optional
enhancement and initialization failures are handled without preventing the
rest of the viewer from loading.

### How is state managed?

There is no framework store. Modules own focused state, Cesium owns entities and
scene state, the DOM owns visible UI state, and `window.__worldview` exposes
diagnostic/runtime handles. Acknowledge that this is simple now but would need
stronger boundaries as more layers are added.

### How would you test it next?

Add unit tests around landmark parsing, camera-state transitions, and marker
fallback decisions. Add browser tests for initialization without a token,
landmark navigation, marker replacement, shortcut behavior, and the optional
tiles path. Use mocked Cesium boundaries where full WebGL tests are impractical,
then retain a small set of real-browser smoke tests.

### What would you improve next?

First clarify and simplify the active versus exploratory module boundary. Then
add a layer manager, centralize state transitions, connect the useful dormant
UI modules, and add explicit controls for the existing visual effects. For a
public deployment, add a CSP, provider-error telemetry that excludes secrets,
asset caching, and a documented token restriction strategy.

### What should you avoid claiming?

Do not claim live satellites, flights, CCTV, earthquakes, weather, a backend,
authentication, a database, or a working correlation engine. Those are concepts
or dormant groundwork, not active product behavior.

## 12. One-Minute Summary

WorldView is a small but technically rich CesiumJS application. Its strongest
story is the interaction between camera navigation, browser rendering, and a
marker that must remain correct as the scene changes from an ellipsoid to
optional detailed 3D terrain. Its honest growth story is moving from a focused
single-view experience toward a tested, modular layer system without claiming
features that are only present in prototypes or planning material.