# WORLDVIEW

**WORLDVIEW** is an open-source 3D geospatial intelligence dashboard built on CesiumJS, with a strong cyber/OSINT interface style. It provides dark-mode surveillance aesthetics, fast landmark navigation, HUD telemetry, and programmable shader-style visual effects.

## 🔍 Project overview

**WORLDVIEW** is a real-time interactive geospatial intelligence platform featuring:

- **3D Globe Engine**: Full-sphere visualization using CesiumJS with CartoDB dark imagery for tactical aesthetics
- **Real-Time HUD**: Live telemetry overlay displaying UTC time, geographic coordinates, altitude, and system status
- **20 Global Landmarks**: Pre-configured hotspots including New York, London, Tokyo, Dubai, Sydney, Moscow, São Paulo, Paris, Beijing, Washington DC, and more
- **Interactive Navigation**: Click to place user markers, keyboard shortcuts for landmark jumps (1-9, 0), camera reset (R), and fullscreen toggle (F)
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
- **Post-Processing Effects** (`src/effects/post-processing.js`): GPU-accelerated shader pipelines implementing CRT distortion, night vision, thermal imaging, and dynamic bloom with real-time toggles.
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

- **Node.js** 18+ (tested on 18.x and 20.x)
- **npm** 9+ (or yarn)
- Modern browser with WebGL support (Chrome/Firefox/Safari/Edge)

### Quick start

```bash
# Clone repository
git clone https://github.com/robloxplayer524524/worldview.git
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
- `globe.js` — CesiumJS viewer factory with CartoDB imagery, camera constraints, Google 3D Tiles loader, utility functions (`flyTo`, `getCameraPosition`)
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
- `landmarks.json` — Array of 20 global landmarks with lat/lon, zoom level, keyboard keys (1-0), region tags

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

Keyboard shortcuts (1-9, 0) are tied to the `key` field and auto-bound on startup.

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
- **Fallback terrain picking**: If `pickPosition()` returns undefined (no depth), uses ray-casting to terrain surface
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
   - Sidebar effect switching during camera movement
   - Marker placement on ocean/terrain with depth picking fallback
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