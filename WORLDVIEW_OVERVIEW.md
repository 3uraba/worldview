# WorldView Project Overview

Generated from a code-level review of the repository on 2026-09-15.

## 1. Core Purpose

WorldView is a browser-based 3D globe viewer styled like a tactical OSINT/geospatial intelligence console.

In practical terms, users can:

- Explore a dark CesiumJS globe.
- Jump to 20 predefined global cities.
- View live camera coordinates, altitude, and UTC time.
- Place one personal marker on the globe and fly back to it.
- Toggle a CRT-style visual post-processing effect.
- Descend into cities using optional Google Photorealistic 3D Tiles.
- Use keyboard shortcuts for navigation, fullscreen, sidebar control, and marker access.

It is currently more of an interactive globe/navigation experience than a complete intelligence platform. The broader satellite, flight, earthquake, CCTV, and correlation-engine concepts exist in legacy code or planning documents, but are not part of the active application.

## 2. Tech Stack and Architecture

### Major technologies

- Vanilla JavaScript / ES modules
- CesiumJS `^1.125.0`
  - 3D globe rendering
  - camera controls
  - entities
  - post-processing
  - Google 3D Tiles
- Vite `^6.2.0`
  - development server
  - production bundling
  - hot reload
- vite-plugin-static-copy
  - copies Cesium Workers, Assets, Widgets, and ThirdParty files into `dist/cesium`
- satellite.js `^5.0.0`
  - installed, but not used by the active application
- CartoDB Dark Matter tiles
  - external raster imagery source
- Cesium Ion
  - used for Google Photorealistic 3D Tiles
- Google Fonts
  - JetBrains Mono and Inter

Relevant configuration is in [package.json](package.json), [vite.config.js](vite.config.js), and [index.html](index.html).

### Source structure

- [src/main.js](src/main.js)
  - Active application entry point.
  - Initializes the globe, post-processing, Google tiles, marker system, keyboard controls, HUD updates, and landmark sidebar.
  - Stores the viewer and post-processing manager on `window.__worldview`.

- [src/globe.js](src/globe.js)
  - Creates and configures the Cesium viewer.
  - Adds CartoDB imagery, atmosphere, fog, skybox, camera limits, inertia, and Google 3D Tiles.
  - Exports camera navigation helpers.

- [src/effects/post-processing.js](src/effects/post-processing.js)
  - Defines CRT, night-vision, and thermal GLSL shaders.
  - Enables Cesium bloom.
  - Provides the `PostProcessing` class and effect switching API.

- [src/layers/user-marker.js](src/layers/user-marker.js)
  - Maintains the single user marker.
  - Handles marker replacement, fly-to behavior, visibility/occlusion, and Google tile surface reclamping.

- [src/layers/landmarks.js](src/layers/landmarks.js)
  - Defines a reusable landmark entity layer with labels, pulse animation, tooltip information, and sidebar generation.
  - It is currently not imported or instantiated by the active entry point.

- [src/ui/hud.js](src/ui/hud.js)
  - Defines a reusable HUD class intended to work with a layer manager.
  - It is currently not used by `main.js`, which implements a simpler local HUD update loop.

- [src/ui/sidebar.js](src/ui/sidebar.js)
  - Defines a general layer-manager/sidebar abstraction.
  - It is currently unused.

- [src/ui/tooltip.js](src/ui/tooltip.js)
  - Defines entity hover/click tooltip behavior for landmarks, CCTV, satellites, flights, and other layers.
  - It is currently unused.

- [src/ui/cctv-viewer.js](src/ui/cctv-viewer.js)
  - Defines a floating CCTV viewer shell.
  - It is currently unused, and the expected CCTV DOM elements are absent from `index.html`.

- [src/data/landmarks.json](src/data/landmarks.json)
  - Active data source for 20 city navigation destinations.

- [src/data/cctv-feeds.json](src/data/cctv-feeds.json)
  - Static CCTV feed definitions.
  - Currently unused.

- [src/styles/index.css](src/styles/index.css)
  - Duplicate/alternate stylesheet.
  - The active HTML imports root-level [styles.css](styles.css), not this file.

- [app.js](app.js)
  - Deprecated monolithic implementation.
  - Contains dormant satellite, flight, CCTV, and other-layer code, but exits immediately with `return`.

### State management

There is no framework state manager. State is handled through:

- Module-level variables in `user-marker.js`.
- Mutable properties attached directly to the Cesium viewer, such as `_isInLandmarkMode` and `_isFlyingTo`.
- The global `window.__worldview` object.
- DOM classes and text content.
- Cesium entity/data-source state.

This is simple and appropriate for the current small application, but the viewer-private state fields create tight coupling to Cesium and make future expansion harder.

## 3. Standout Features

### Globe and rendering

- **Dark globe imagery:** Uses CartoDB's `dark_all` raster tiles without an API key.
- **Custom atmosphere:** Configures Cesium atmospheric hue, saturation, brightness, Rayleigh scattering, and Mie scattering.
- **Procedural starfield:** Generates six 512x512 canvas textures containing random stars for the skybox.
- **Fog:** Adds scene fog for depth and a more cinematic globe view.
- **Minimal Cesium interface:** Disables Cesium's timeline, animation controls, geocoder, navigation help, home button, selection indicator, and other default chrome.
- **Camera constraints:** Minimum zoom distance is 250 meters; maximum zoom distance is 50,000 kilometers; a separate safeguard resets the camera at 40,000 kilometers.

### Navigation

- **Landmark fly-to:** Reads city coordinates and zoom levels from JSON, then calls Cesium `camera.flyTo`.
- **Keyboard landmark navigation:** Keys `1` through `9` and `0` jump to the first ten landmarks.
- **Sidebar landmark navigation:** `main.js` dynamically creates the city list and attaches click handlers.
- **Camera reset:** `R` returns to the default view around 20 degrees east, 20 degrees north at 20,000 kilometers.
- **Landmark mode restoration:** Before flying to a landmark, the previous camera position and orientation are stored. Zooming beyond two million meters can transition back to the stored pre-landmark camera state.
- **Fullscreen:** `F` calls the browser fullscreen API.
- **Sidebar toggle:** `Tab` collapses or opens the sidebar.

### User marker

- **Double-click placement:** Uses `scene.pickPosition()` first, then falls back to a camera ray and globe intersection if depth picking fails.
- **Single-marker model:** A new marker removes the previous marker.
- **Marker fly-to:** `M` or the dynamically added Marker sidebar item returns to the saved marker altitude.
- **Coordinate label:** Displays formatted latitude and longitude beside the marker.
- **Globe occlusion:** An `EllipsoidalOccluder` checks every post-render frame whether the marker is on the visible hemisphere.
- **3D Tiles surface correction:** When Google tiles become visible, the marker is reclamped with `clampToHeightMostDetailed`. When tiles hide again, the original marker position is restored.

### HUD

- **UTC clock:** Updates once per second.
- **Camera coordinates:** Displays latitude and longitude to four decimal places.
- **Altitude:** Displays camera altitude in kilometers.
- **Branding/classification overlay:** Shows WORLDVIEW branding and the `UNCLASSIFIED // OPEN SOURCE INTELLIGENCE` label.

### Post-processing

- **CRT shader:** Applies barrel distortion, RGB separation, scanlines, noise, vignette, green tint, and flicker.
- **Night vision shader:** Converts the image to luminance and maps it to green, with noise, vignette, and scanlines.
- **Thermal shader:** Converts luminance to a blue/magenta/red/yellow thermal palette with shimmer and noise.
- **Bloom:** Uses Cesium's built-in bloom stage with different brightness and contrast values per effect.
- **CRT toggle:** The CRT effect is enabled by default and can be toggled with the `X` keyboard shortcut.

The other shader presets are available programmatically through `window.__worldview.postProcessing.setEffect(...)`.

### Google 3D Tiles

- Loads Cesium Ion asset `2275207`.
- Begins preloading under 30,000 meters.
- Shows tiles under 2,500 meters.
- Limits memory to 256 MB.
- Limits simultaneous tile loads to six.
- Enables level-of-detail skipping to reduce loading pressure.

### Loading and error handling

- Displays staged initialization messages and a progress bar.
- Fades out after successful initialization.
- Displays an error state if initialization fails.

## 4. Hardest Technical Problem

The most technically complex part is the interaction between camera navigation, Google 3D Tiles, and marker positioning.

The marker can initially be placed against the flat Cesium globe, but Google Photorealistic 3D Tiles may later provide a more detailed and differently elevated surface. The code therefore maintains several representations:

- Geographic marker coordinates.
- The original Cartesian placement.
- The camera altitude at placement time.
- The currently displayed entity position.
- A post-render occlusion listener.

The application then transitions the tileset through altitude thresholds and reclamps or restores the marker only when crossing those thresholds. This avoids repeatedly calling expensive height-clamping operations every HUD update.

The camera mode logic is also nontrivial. It tracks whether the viewer is in landmark mode, whether a flight is active, and the camera state before navigation. That allows zooming out from a city to return to the earlier globe view rather than simply resetting to a fixed location.

## 5. Current State

### Working in the active path

- Vite development and production builds.
- Cesium viewer initialization.
- CartoDB dark imagery.
- Custom atmosphere, fog, starfield, and hidden Cesium controls.
- Camera movement and limits.
- 20-city sidebar navigation.
- Numeric keyboard landmark navigation.
- Camera reset.
- Fullscreen toggle.
- Sidebar toggle.
- HUD clock, coordinates, and altitude.
- CRT post-processing.
- User marker placement and fly-to.
- Marker occlusion checks.
- Google 3D Tiles integration when Cesium Ion access is available.
- Loading screen and initialization error handling.

### Incomplete or experimental

- `LandmarksLayer` is implemented but not connected to the active application. The active app navigates to landmarks but does not render landmark entities or labels on the globe.
- Night vision and thermal shaders exist but have no active UI controls.
- The README describes multiple visual presets, but the current HTML exposes only the CRT toggle.
- CCTV feed data exists, but there is no active CCTV layer, no CCTV entities, and no CCTV viewer markup in the HTML.
- `CCTVViewer`, `HUD`, `Sidebar`, and `Tooltip` are framework-style modules that are not wired into `main.js`.
- `satellite.js` is installed but unused in the active path.
- Live satellite, flight, earthquake, maritime, news, conflict, traffic, commodity, and correlation functionality is not implemented in the active application.
- The legacy `app.js` contains much of that functionality, but its immediate `return` statement makes it unreachable.

### Known limitations and risks

- Google 3D Tiles require Cesium Ion authorization. No active code sets `Cesium.Ion.defaultAccessToken`.
- `credentials.json` contains sensitive-looking OpenSky credentials and a token, but the active application does not read it.
- `initGoogle3DTiles()` is called from both `createGlobe()` and `main.js`; because the module-level promise/state is not guarded during initialization, duplicate initialization can potentially occur.
- The app depends on external CartoDB, Google Fonts, Cesium CDN, satellite.js CDN, and Cesium Ion/network resources.
- The production JavaScript bundle is approximately 4 MB before compression, producing Vite's large-chunk warning.
- There are no automated tests.
- The active code relies on custom private-style properties attached to the Cesium viewer.
- The active HTML includes CDN Cesium and satellite.js scripts even though the application imports Cesium from npm and does not use the global satellite.js object.
- The project metadata and README describe a significantly larger system than the code currently runs.

## 6. Setup Requirements

### Required environment

- Node.js 18+ according to the README.
- npm 9+ according to the README.
- A modern browser with WebGL support.
- Network access for CartoDB imagery, fonts, and optional Google 3D Tiles.

The reviewed environment used Node `v24.20.0` and npm `11.19.0`.

### Install and run

```bash
npm install
npm run dev
```

The configured development server uses port `5173` and opens the browser automatically.

### Production build

```bash
npm run build
```

This creates the static site under `dist/`.

### Production preview

```bash
npm run preview
```

### API keys and credentials

The active application has no `.env` integration and does not read `credentials.json`.

For the base globe, no API key is required because imagery comes from CartoDB.

For Google Photorealistic 3D Tiles, a valid Cesium Ion access token is likely required. The code calls `Cesium.Cesium3DTileset.fromIonAssetId(2275207)` without explicitly configuring one. Failure is caught and logged, so the app should continue with CartoDB imagery if the tiles fail.

The checked-in [credentials.json](credentials.json) contains credential material related to the deprecated OpenSky implementation. Those credentials should be treated as exposed and rotated or removed.

## 7. Current README Content

The following is the full current `README.md`, reproduced as-is at the time of review:

---

# WORLDVIEW

**WORLDVIEW** is an open-source 3D geospatial intelligence dashboard built on CesiumJS, with a strong cyber/OSINT interface style. It provides dark-mode surveillance aesthetics, fast landmark navigation, HUD telemetry, and programmable shader-style visual effects.

## 🔍 Project overview

**WORLDVIEW** is a real-time interactive geospatial intelligence platform featuring:

- **3D Globe Engine**: Full-sphere visualization using CesiumJS with CartoDB dark imagery for tactical aesthetics
- **Real-Time HUD**: Live telemetry overlay displaying UTC time, geographic coordinates, altitude, and system status
- **20 Global Landmarks**: Pre-configured hotspots including New York, London, Tokyo, Dubai, Sydney, Moscow, São Paulo, Paris, Beijing, Washington DC, and more
- **Interactive Navigation**: Click to place user markers, configurable keyboard shortcuts for landmark jumps, camera reset (R), and fullscreen toggle (F)
- **Visual Effects Library**: Post-processing shader effects including:
  - **CRT Mode**: Barrel distortion, RGB chromatic aberration, scanlines, and vignetting
  - **Night Vision**: Green-tinted low-light enhancement
  - **Thermal**: Heat signature visualization
  - **Bloom**: Cinematic glow/light bloom
- **Sidebar Control Panel**: Visual mode presets and hotspot navigation menu
- **Google 3D Tiles**: Optional photorealistic city-level detail zoom

## 🎮 Keyboard controls

- `Tab` — Toggle sidebar
- `1`-`9`, `0` — Jump to numbered landmarks (1=New York, 2=London, 3=Tokyo, etc.)
- `R` — Reset camera to default position
- `F` — Toggle fullscreen mode
- `M` — Fly to user-placed marker
- `Esc` — Close overlay panels

## 🚀 Core features

- **Globe Module** (`src/globe.js`): CesiumJS viewer initialization, CartoDB dark imagery, scene theme styling, star background skybox, camera constraints, Google 3D Tiles integration, and 40,000 km altitude safety limit.
- **Landmark Navigation** (`src/layers/landmarks.js`): Dynamic landmark rendering with interactive labels, pulse animations, sidebar hotspot list generation, keyboard shortcut wiring, and fly-to animations.
- **Post-Processing Effects** (`src/effects/post-processing.js`): GPU-accelerated shader pipelines implementing CRT, night vision, thermal, and dynamic bloom with real-time toggles.
- **User Marker System** (`src/layers/user-marker.js`): Double-click terrain placement, persistent marker state, and quick-access navigation.
- **HUD Telemetry** (`src/ui/hud.js`): Real-time display of UTC time, camera position (lat/lon), altitude, framerate, and system status.
- **Sidebar UI** (`src/ui/sidebar.js`): Visual effect preset buttons, landmark hotspot list, keyboard shortcut hints.
- **Main Orchestrator** (`src/main.js`): App initialization workflow, inter-module coordination, event binding, and smooth loading transition.
- **Compatible fallback**: Existing `worldview/app.js` marked deprecated; modern modular implementation in `src/` directory.

## 🧩 UI layout

**HUD Overlay** (`#hud-overlay`): Top-left tactical branding with WORLDVIEW logo, version, and UNCLASSIFIED classification label. Top-right displays real-time telemetry including:
- UTC time with milliseconds
- Camera latitude/longitude
- Altitude in meters
- Current framerate
- Loaded entity/object counts

**Sidebar** (`#sidebar`): Collapsible right-panel featuring:
- Visual effect mode buttons: `default`, `crt`, `nightvision`, `thermal`
- CRT scanline toggle (enabled by default)
- Full refreshable landmark hotspot list with keyboard shortcut hints
- Region-grouped city navigation

**Cesium Container** (`#cesium-container`): Full-viewport 3D globe canvas with no default UI chrome (timeline, animation controls hidden for clean aesthetics).

**Loading Screen**: Progressive initialization feedback with status messages ("Initializing globe renderer...", "Visual effects online", "WORLDVIEW ONLINE") and progress bar.

## 🛠️ Build and run

### Requirements

- **Node.js 18+** (tested on 18.x and 20.x)
- **npm 9+** (or yarn)
- Modern browser with WebGL support (Chrome/Firefox/Safari/Edge)

### Quick start

```bash
# Clone repository
git clone https://github.com/y3uraba/worldview.git
cd worldview

# Install dependencies
cd worldview
npm install

# Development server with hot reload
npm run dev
# Open http://localhost:5173 in browser
```

### Build for production

```bash
npm run build
# Output: dist/ folder with optimized bundles
```

### Preview production build locally

```bash
npm run preview
# Serves dist/ folder at http://localhost:4173
```

### Deployment

The `dist/` output is a static site — deploy to any CDN or static host (Vercel, Netlify, GitHub Pages, AWS S3, etc).

## 📁 Code organization

**Entry point:**
- `worldview/app.js` — Legacy deprecated entry (replaced by modular src/)
- `worldview/index.html` — HTML shell with HUD structure, script placeholders, Cesium CDN links
- `worldview/styles.css` — Global styling for HUD, sidebar, dark theme, fonts (JetBrains Mono, Inter)

**Core modules** (`worldview/src/`):
- `main.js` — Master orchestrator: globe initialization, effect manager setup, landmark/marker wiring, keyboard binding, HUD loop start, error handling
- `globe.js` — CesiumJS viewer factory with CartoDB imagery, camera constraints, flyTo, Google 3D Tiles loader, utility functions (`flyTo`, `getCameraPosition`)
- `effects/post-processing.js` — Effect library with CRT, night vision, thermal, bloom shaders; effect manager class with preset switching

**Layers** (`worldview/src/layers/`):
- `landmarks.js` — Landmark entity renderer, hotspot list DOM generation, click/keyboard handlers
- `user-marker.js` — Double-click marker placement (terrain picking with ray fallback), marker persistence functions

**UI Components** (`worldview/src/ui/`):
- `hud.js` — HUD telemetry display: time, coordinates, altitude, framerate updates
- `sidebar.js` — Sidebar panel logic, effect preset buttons, hotspot navigation wiring
- `tooltip.js` — Hover tooltip renderer for landmarks
- `cctv-viewer.js` — CCTV panel framework (not currently integrated, extensible for live feeds)

**Data** (`worldview/src/data/`):
- `landmarks.json` — Array of 20 global landmarks with lat/lon, zoom level, keyboard mappings (1-0), region tags

**Build configuration:**
- `package.json` — Dependencies (Cesium 1.125, satellite.js 5.0), dev scripts (Vite with static-copy plugin)
- `vite.config.js` — Vite bundler config for ES module builds and asset copying

## 🔌 Architecture highlights

1. **Modular ES6 imports**: Each module exports specific functionality (e.g., `createGlobe()`, `PostProcessing` class)
2. **Global reference**: `window.__worldview` stores viewer and postProcessing instances for cross-module access
3. **Async initialization**: Main app flow is async with progress feedback to user during startup
4. **Cesium ScreenSpaceEventHandler**: Unified event system for keyboard/mouse input
5. **PostProcessStage API**: Custom GPU shaders injected into Cesium rendering pipeline for effects
6. **Landmark data-driven UI**: `landmarks.json` drives both entity creation and sidebar hotspot list generation

## 🌍 Landmarks configuration

All 20 landmarks are configured in `src/data/landmarks.json`. Each landmark entry:
- `name`: Display name (e.g., "New York")
- `lat`: Latitude coordinate
- `lon`: Longitude coordinate
- `zoom`: Camera altitude in meters when flying to landmark
- `key`: Keyboard shortcut (1-0) for quick navigation
- `region`: Geographic region grouping

To **add a landmark**, append to the JSON array:
```json
{
  "name": "Custom City",
  "lat": 40.7128,
  "lon": -73.9960,
  "zoom": 10000,
  "key": "C",
  "region": "Custom Region"
}
```

Any landmark with a `key` field receives that keyboard shortcut automatically on startup. Leave `key` unset for landmarks without a shortcut, and avoid reserved controls such as `R`, `F`, `M`, `X`, and `Tab`.

## 📊 Visual effects

### Available modes:

- **default**: Clean CartoDB dark imagery without post-processing
- **crt**: Retro CRT monitor look (barrel distortion, scanlines, RGB shift, vignette)
- **nightvision**: Green thermal overlay for low-light aesthetics
- **thermal**: False-color heat signature visualization
- **bloom**: Cinematic glow effect emphasizing bright areas

Switch effects via sidebar buttons or programmatically:
```javascript
window.__worldview.postProcessing.setEffect('crt');
```

### CRT toggle:

The CRT effect (enabled by default) has a dedicated on/off button in the sidebar. All effects can be toggled independently.

## 🧪 Implementation notes

- **Google 3D Tiles**: Loaded asynchronously and hidden by default; visibility toggled on low-altitude camera descent (see `globe.js` camera event listener)
- **Fallback terrain picking**: If `pickPosition()` returns undefined (terrain depth unavailable), uses ray-casting to terrain surface
- **Effect defaults**: CRT enabled by default, other effects accessible via sidebar preset buttons
- **Error resilience**: Missing GoogleTiles doesn't break app; app continues with CartoDB imagery
- **Future extensibility**: `cctv-viewer.js` and empty UI component slots suggest planned satellite/flight tracking and live CCTV feed integration

## 💡 Contributing & extending

1. **Fork and clone** the repository
2. **Create a feature branch**: `git checkout -b feature/my-feature`
3. **Develop and test**: `npm run dev` and verify in browser
4. **Test edge cases**:
   - Fullscreen/collapse keyboard shortcuts
   - Altitude transitions (especially Google 3D Tiles visibility at low altitude)
   - Marker placement on ocean/terrain with depth picking fallback
   - Sidebar effect switching during camera movement
5. **Commit and push**: Clear commit messages
6. **Open PR** with:
   - Descriptive title (e.g., "Add seismic event layer")
   - Summary of changes and motivation
   - Screenshots/video if UI changes
   - Testing notes

### Extension ideas:

- **Satellite tracking**: Integrate `satellite.js` with TLE data to render live satellite orbits
- **Flight tracking**: Add ADSB or OpenSky API for live aircraft positions and trails
- **Seismic events**: Real-time earthquake feed from USGS API with magnitude visualization
- **Weather overlay**: Animated cloud/radar layer from weather service
- **Custom tile layers**: Add more CartoDB styles or OGC WMS sources
- **3D models**: Import glTF/FBX models for buildings, vehicles, infrastructure
- **Live CCTV feeds**: Hook `cctv-viewer.js` to actual camera streams
- **Data export**: Log camera positions, markers, snapshots to file or API
- **Accessibility**: Improve keyboard navigation and screen reader support

All contributions welcome!

---

Enjoy exploring the world in a tactical OSINT style interface! 🌍

## 8. Unusual or Interesting Details

- The marker system preserves both an original raw Cartesian position and a geographic ground-truth position. That is a thoughtful solution to the problem of switching between flat-globe and photogrammetric tile surfaces.
- Google tile loading is intentionally staged: hidden preloading at lower altitudes, visible rendering only at city level, constrained memory, and constrained concurrent requests.
- The application procedurally generates its own skybox textures rather than relying on image assets.
- Camera navigation uses easing functions and explicitly cancels previous flights, which prevents stacked camera animations from fighting each other.
- The active app and the repository's planned architecture have diverged substantially. The repository contains the beginnings of a much larger data-layer platform, while the executable product is currently a focused globe, navigation, marker, HUD, and CRT experience.
- The production build is healthy: `npm run build` completes successfully. Vite reports only that the main JavaScript chunk is larger than 500 KB.

## Verification

The production build was run successfully with:

```bash
npm run build
```

Result: build completed successfully. Vite emitted a large-chunk warning for the approximately 4 MB Cesium-heavy JavaScript bundle.
