# GODS EYE — Complete Project Handover Brief

---

## WHAT YOU ARE READING

This document is a full handover brief for an open source geospatial intelligence dashboard called **GODS EYE**, built on top of an existing project called **WorldView**. A new Claude conversation reading this document should be able to continue development immediately without needing any additional context.

Read the entire document before responding to anything.

---

## PROJECT IDENTITY

**Name:** GODS EYE (the underlying codebase/repo is called WorldView)
**Type:** Open source geospatial intelligence dashboard
**Stack:** Vanilla JavaScript, CesiumJS, Vite
**Backend:** None. Zero. Pure static site. No database, no auth, no server.
**Deployment:** GitHub Pages or Vercel — deploys with `npm run build`

**Concept:** A real-time 3D globe fusing 11 live open-data feeds with a cross-layer correlation engine. The feeling of a real intelligence tool that happens to look extraordinary. Not a demo, not cosplay — a genuine open source showcase that a senior developer would respect.

---

## AESTHETIC DIRECTION — "OPEN TERMINAL"

This is locked. Do not suggest changing it.

The visual language is: **a real tool that happens to look extraordinary**. Think less spy movie, more the actual terminal a serious OSINT researcher uses at 2am. Clinical precision. Information density. Every element exists because it needs to be there.

**What's currently implemented and working:**
- CRT post-processing shader — always on by default, user-toggleable via "CRT ON/OFF" button
- Brightness slider (0.1 to 1.5, default 1.0)
- CartoDB dark_matter imagery as globe base layer
- Custom star skybox (procedurally generated canvas)
- Globe atmospheric glow (blue edge)
- Monospace fonts throughout (`Share Tech Mono`)
- "UNCLASSIFIED // OPEN SOURCE INTELLIGENCE" subtitle in header
- Dark background `#0a0e17`
- Cyan `#00E5FF` as primary accent

**What this aesthetic is NOT:**
- No CRT scanline cosplay with "TOP SECRET // SI-TK // NOFORN" watermarks
- No FLIR / NVG / thermal filter modes
- No purple gradients, no rounded cards, no generic dashboard templates
- No decoration that doesn't carry information

---

## CURRENT CODEBASE STATE

The project is a **vanilla JS Vite application**. Here is the complete file structure:

```
/worldview
  index.html
  styles.css
  vite.config.js
  package.json
  /src
    main.js                        ← app entry point, all wiring
    globe.js                       ← CesiumJS viewer init, camera logic, flyTo
    /effects
      post-processing.js           ← CRT shader, brightness uniform
    /layers
      landmarks.js                 ← landmark entity rendering (not used in main path)
      user-marker.js               ← user-placeable marker system
    /data
      landmarks.json               ← city coordinates and keyboard mappings
    /ui
      cctv-viewer.js               ← stub, not wired
```

---

## WHAT IS ALREADY BUILT AND WORKING

### Globe
- CesiumJS viewer with CartoDB dark_matter base imagery
- Custom star skybox
- Atmospheric glow
- Camera constraints: min 250m altitude, max 50,000km with auto-reset at 40,000km
- Smooth inertia on all camera controls
- Fog for depth

### Google 3D Tiles
- Asset ID: `2275207` (Google Photorealistic 3D Tiles via Cesium Ion)
- **Preload threshold: 30,000m** — tiles begin loading silently, remain hidden
- **Visible threshold: 2,500m** — tiles become visible
- `preloadWhenHidden = true` enables background caching during descent
- Implemented in `globe.js` (`initGoogle3DTiles`) and `main.js` (`updateTilesetState`)
- `tilesWereVisible` boolean in `main.js` tracks transition state — fires reclamp/restore exactly once per threshold crossing, not every HUD tick

### CRT Post-Processing
- Custom GLSL shader in `src/effects/post-processing.js`
- Has `u_brightness` uniform controllable from JS
- Toggle: `crtStage.enabled = true/false`
- On by default

### UI Controls
- CRT ON/OFF toggle button (sidebar, VISUAL EFFECTS section)
- Brightness slider (sidebar, below CRT toggle)

### Landmark Navigation
- 20 global cities defined in `src/data/landmarks.json`
- Each has `name`, `lon`, `lat`, `zoom` (altitude), `key` (keyboard shortcut)
- Keyboard shortcuts: `1`–`9`, `0` for first 10 landmarks
- Click any city in sidebar HOTSPOT NAV list to fly there
- Camera flies to landmark at -60° pitch (angled down view), 4 second duration
- Auto-return: if user zooms out past 2,000km while in landmark mode, camera returns to pre-landmark position

### User Marker System (`src/layers/user-marker.js`)
- **Place:** Double-click anywhere on globe surface
- **Fly to:** Press `M` or click "Marker" in HOTSPOT NAV list
- Only one marker exists at a time — double-clicking replaces it
- Marker is a small white dot with cyan outline
- `scaleByDistance`: inverse scale — smaller up close, larger from far away
- Label shows coordinates: `30.8868° N  57.1992° E`
- Label fades out at distances > 2,000,000m
- **No HeightReference on point or label** — causes drift with 3D tiles
- **`disableDepthTestDistance: 2e7`** on both point and label — large enough to beat terrain depth testing at all practical altitudes without overriding globe occlusion
- **Globe occlusion via `EllipsoidalOccluder`** — runs on `scene.postRender` every frame, sets `markerEntity.show` based on whether the marker is on the visible hemisphere. Stored in `occluderListener`, cleaned up when marker is replaced.
- **`originalCartesian`** — stores the raw `pickPosition` Cartesian3 at placement time. Never modified after placement.
- **`reclampMarker()`** — called once when tiles transition hidden→visible. Uses `clampToHeightMostDetailed` to async-snap entity visual position to tile surface. Never modifies `markerPosition` or `originalCartesian`.
- **`restoreMarker()`** — called once when tiles transition visible→hidden. Restores entity position to `originalCartesian` — prevents floating above terrain when tiles unload.
- Flight: 3.5 second duration, `CUBIC_IN_OUT` easing
- Saves camera altitude at placement time, flies back to that exact altitude
- "Marker" entry appears at top of HOTSPOT NAV list in sidebar

#### State variables in `user-marker.js`
```javascript
let markerEntity = null
let markerPosition = null      // Cesium.Cartographic — lon/lat/height, ground truth
let savedAltitude = null       // camera altitude at placement, used for fly-to
let originalCartesian = null   // raw pickPosition result — restored when tiles unload
let occluderListener = null    // postRender listener reference, cleaned up on replace
```

#### State variables in `main.js` (tile transition tracking)
```javascript
let tilesWereVisible = false   // detects visible→hidden and hidden→visible transitions
```

### Keyboard Shortcuts
- `Tab` — toggle sidebar open/closed
- `1`–`9`, `0` — jump to landmarks
- `R` — reset camera to default position (20°N 20°E, 20,000km)
- `F` — toggle fullscreen
- `M` — fly to user marker
- `Esc` — close overlay panels

### HUD
- Top left: WORLDVIEW wordmark + version + "UNCLASSIFIED // OPEN SOURCE INTELLIGENCE"
- Top right: UTC clock (updates every second), LAT/LON coordinates, ALT in km
- Bottom left: status text ("READY")

---

## WHAT HAS NOT BEEN BUILT YET

Everything below is planned but not started. The next immediate task is **Earthquakes layer** — it is the reference implementation that all other layers will follow.

---

## DATA LAYERS — FULL SPECIFICATION

### Architecture rules for all layers
- Each layer lives in `/src/layers/[name].js`
- Layers >500 entities must use **Cesium Primitives** (PointPrimitiveCollection, PolylineCollection) — never Entity API
- Each layer exports: `init(viewer)`, `enable()`, `disable()`, `update()` (or polling internally)
- Each layer must fail gracefully — a broken API never crashes the app or affects other layers
- City-zoom-only layers (CCTV, Traffic) auto-activate below 80,000m altitude and unload above it

### Zoom tiers
```
globe     = altitude > 2,000,000m
regional  = altitude 80,001 – 2,000,000m
city      = altitude ≤ 80,000m
```

---

### LAYER 1 — Earthquakes ⭐ BUILD THIS FIRST
**Category:** Events
**Color:** `#FF6B00` orange
**API:** `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson`
**Auth:** None
**Refresh:** Every 5 minutes
**Display:**
- Orange concentric ring primitives at each earthquake location
- Ring radius = `magnitude × 20` km
- Pulse animation on M4.5+ events
**On click:** Magnitude, depth, location name, timestamp, link to USGS event page
**Why first:** No API key required, clean GeoJSON format, simple geometry — validates the entire layer→primitive→popup pipeline before anything complex is built.

---

### LAYER 2 — Live Flights
**Category:** Air
**Color:** `#00E5FF` cyan
**API:** `https://opensky-network.org/api/states/all`
**Auth:** Anonymous (400 req/day) or registered account (4,000/day) — key optional
**Refresh:** Every 10 seconds
**Filter:** Drop entities where `on_ground === true && velocity === 0`
**Performance:** Cap at 5,000 entities nearest to camera position (haversine sort)
**Display:** Cyan PointPrimitiveCollection at altitude. Label: callsign + FL altitude.
**On click:** Callsign, origin, destination, altitude, speed, heading

---

### LAYER 3 — Satellites
**Category:** Air
**Color:** `#FFFFFF` white
**TLE source:** `https://celestrak.org/SPACETRACK/query/class/gp/CURRENT/mimetype/json`
**Auth:** None
**Refresh:** TLE data every 6 hours. Positions computed every 2 seconds client-side.
**CRITICAL:** All `satellite.js` propagation runs inside a **Web Worker**. Transfer Float64Array of positions to main thread via postMessage. Never block the render loop.
**Display:** White PointPrimitives. Selected satellite: orbit arc polyline (10 min past + future).
**Filter categories:** All, LEO, GEO, Starlink, GPS, ISS
**On click:** Name, NORAD ID, altitude km, inclination, orbital period

---

### LAYER 4 — Military Flights
**Category:** Air
**Color:** `#FFB300` amber
**API:** `https://api.adsbexchange.com/api/aircraft/v2/all/`
**Auth:** `VITE_ADSB_EXCHANGE_KEY` in Authorization header
**Filter:** `military: true`
**Refresh:** Every 15 seconds
**Display:** Amber PointPrimitives, 1.4× scale of civilian

---

### LAYER 5 — Maritime / AIS
**Category:** Sea
**Color:** `#0077FF` blue
**API:** `https://data.aishub.net/ws.php?username=VITE_AISHUB_KEY&format=1&output=json&compress=0`
**Refresh:** Every 30 seconds
**Filter default:** Only vessels underway (exclude moored/anchored). Toggle to show all.
**Display:** Blue points scaled by vessel class (tanker > cargo > fishing > other)
**On click:** Vessel name, flag, MMSI, type, speed, heading, origin, destination

---

### LAYER 6 — CCTV / Webcams *(city zoom only — ≤80,000m)*
**Category:** Ground
**Color:** `#00FF94` green

**Data sources (all merged into one camera array):**
| Source | Coverage | URL | Key |
|---|---|---|---|
| Windy Webcams | Global | `https://api.windy.com/webcams/api/v3/webcams` | `VITE_WINDY_WEBCAMS_KEY` |
| London TfL | London | `https://api.tfl.gov.uk/Place/Type/JamCam` | None |
| NYC DOT | New York | `https://webcams.nyc.gov/cameras/` | None |
| Austin Open Data | Austin TX | `https://data.austintexas.gov/resource/b4k4-adkb.json` | None |

**Display:** Green camera icon at each location
**On click:** Small floating popup with:
- Live feed (`<img>` refreshing at source interval or iframe for streams)
- City name + camera label + timestamp
- `⋯` options button → dropdown:
  - "Show FOV cone" toggle (per-camera Cesium cone primitive, semi-transparent green)
  - "Open live feed" (new tab)
  - "Correlate here" (triggers correlation engine)
**Refresh:** Camera list every 60 seconds. Feed is on-demand.

---

### LAYER 7 — Street Traffic *(city zoom only — ≤80,000m)*
**Category:** Ground
**Color:** speed-dependent
**Road geometry:** Overpass API — dynamic viewport bbox query:
```
POST https://overpass-api.de/api/interpreter
[out:json]; way[highway~"motorway|trunk|primary|secondary"](S,W,N,E); out geom;
```
Re-fetch only when camera altitude changes >10% or pans >20km.

**Live speeds:** TomTom Traffic Flow:
```
https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point={lat},{lon}&key=VITE_TOMTOM_KEY
```

**Particle system:**
- Cesium PointPrimitives moving along road geometry
- Velocity = `(currentSpeedKmh / freeFlowSpeedKmh) × baseVelocity`
- Color by congestion ratio:
  - `< 0.3` → `#00FF94` (free flow)
  - `0.3–0.7` → `#FFB300` (moderate)
  - `> 0.7` → `#FF1744` (gridlock)
- ~1 particle per 50m of road, 3px point size
- Label in UI as "Traffic Flow (TomTom)" — real measured data, not simulation

---

### LAYER 8 — News Events (GDELT)
**Category:** Events
**Color:** tone-dependent
**API:** `https://api.gdeltproject.org/api/v2/geo/geo?query=conflict&mode=artlist&maxrecords=100&format=json`
**Auth:** None — fully free
**Refresh:** Every 15 minutes (GDELT updates every 15 min)
**Display:** Circular pins colored by tone score:
- Tone < -5 → `#FF1744` red
- Tone -5 to 0 → `#E0E0E0` grey
- Tone > 0 → `#00FF94` soft green
- Clustering at globe/regional zoom
**On click:** Headline, source, timestamp, tone score, article link

---

### LAYER 9 — Conflict Zones (ACLED)
**Category:** Events
**Color:** `#FF1744` red
**API:** `https://api.acleddata.com/acled/read?key=VITE_ACLED_KEY&email=VITE_ACLED_EMAIL&limit=1000`
**Auth:** `VITE_ACLED_KEY` + `VITE_ACLED_EMAIL`
**Refresh:** Once per day — cache result in memory for session
**Display:** Red hexagon primitives. Size = event count in 50km cluster. Opacity: last 7 days = 100%, 8–30 days = 50%.
**On click:** Event type, actor names, fatality count, date, source links

---

### LAYER 10 — Submarine Cables
**Category:** Infrastructure
**Color:** `#00E5FF` cyan
**Source:** TeleGeography GeoJSON (static, open license)
**URL:** `https://raw.githubusercontent.com/telegeography/www.submarinecablemap.com/master/public/api/v3/cable/cable-geo.json`
**Refresh:** Load once on activation, cache in memory
**Display:** Cyan PolylineCollection along ocean surface. Glow effect: duplicate polyline at 3× width, 15% opacity.
**Hover:** Brighten + cable name tooltip
**On click:** Cable name, owners, length, RFS date, landing point cities

---

### LAYER 11 — Commodity Production Zones
**Category:** Infrastructure
**Color:** commodity-dependent (gold=amber, oil=dark grey, wheat=yellow-green, copper=orange-brown)

**Static GeoJSON zones (defined in `/src/data/commodities.js`):**
- Oil: Permian Basin (USA), Ghawar Field (Saudi Arabia), North Sea, Athabasca (Canada)
- Gold: Witwatersrand (South Africa), Carlin Trend (Nevada), Pilbara (Australia), Yanacocha (Peru)
- Wheat: US Great Plains, Ukrainian Agricultural Belt, Murray-Darling Basin (Australia), Punjab (India)
- Copper: Atacama Desert (Chile/Peru), Zambian Copperbelt, Bingham Canyon (Utah)

**Live prices via Yahoo Finance (no key required):**
- `https://query1.finance.yahoo.com/v8/finance/chart/CL=F` — Crude Oil
- `https://query1.finance.yahoo.com/v8/finance/chart/GC=F` — Gold
- `https://query1.finance.yahoo.com/v8/finance/chart/ZW=F` — Wheat
- `https://query1.finance.yahoo.com/v8/finance/chart/HG=F` — Copper

**Refresh:** Prices every 5 minutes. Zones static.
**Display:** Translucent polygon fills. Label = current price + 24h % change.
**Price movement signal:** When 24h change > 2%, pulse polygon opacity for 2 seconds.
**On click:** Commodity, region, current price, 24h change, 7-day sparkline

---

## CORRELATION ENGINE

**The project's core differentiator.** No other open source globe tool does this.

Cross-layer proximity query across all active layers simultaneously. Located in `/src/utils/correlation.js`.

### Radius — viewport-inferred, always shown in UI
```javascript
function getCorrelationRadius(altitudeM) {
  if (altitudeM <= 80_000) return Math.max(1, (altitudeM / 80_000) * 25)
  if (altitudeM <= 2_000_000) return 50 + ((altitudeM - 80_000) / (2_000_000 - 80_000)) * 750
  return 3_000
}
```

### Trigger points
- Right-click anywhere on globe → context menu: "Correlate here"
- Entity click popup → "Correlate here" button
- CCTV popup → "Correlate here" in options dropdown

### Results panel
- Slides in from right side
- Grouped by layer, sorted by proximity
- Format: `Within 47km · 31.5°N 35.1°E · 3 layers · 12 entities`
- Each result row clickable → camera lerps to that entity
- CCTV and Traffic only appear in results when `zoomTier === 'city'`

---

## LEFT PANEL — LAYER CONTROL UI

When data layers are built, the existing sidebar gets a DATA LAYERS section with categorised groups:

- **AIR** — Live Flights, Military Flights, Satellites
- **SEA** — Maritime
- **GROUND** — CCTV / Webcams, Street Traffic *(both dimmed with zoom indicator when above 80,000m)*
- **EVENTS** — Earthquakes, News Events, Conflict Zones
- **INFRASTRUCTURE** — Submarine Cables, Commodity Zones

Each layer row:
- Icon + name + live count badge (animates numerically on new data, not snap) + toggle
- Active layer: `2px solid [layer color]` left border
- City-zoom-only layers at wrong altitude: 50% opacity + lock icon
- Error state: small red dot on icon, hover reveals error message

---

## API KEYS

### In `.env` file
```
VITE_CESIUM_ION_TOKEN=          ← REQUIRED — globe won't render without this
VITE_ADSB_EXCHANGE_KEY=         ← Military flights
VITE_ACLED_KEY=                 ← Conflict zones
VITE_ACLED_EMAIL=               ← Conflict zones (required alongside key)
VITE_TOMTOM_KEY=                ← Street traffic live speeds
VITE_WINDY_WEBCAMS_KEY=         ← CCTV global backbone
VITE_AISHUB_KEY=                ← Maritime AIS
```

### No key required
- USGS Earthquakes
- GDELT News
- CelesTrak TLEs
- TeleGeography Cables
- Yahoo Finance (commodity prices)
- Overpass API (OSM roads)
- London TfL JamCams
- NYC DOT cameras
- Austin Open Data cameras
- OpenSky Network (anonymous tier)

### Registration required but free (allow 24–48h for approval)
- ACLED: acleddata.com/access-data
- AISHub: aishub.net (requires reciprocal AIS data sharing or payment — check terms)
- ADS-B Exchange: adsbexchange.com/data

---

## BUILD ORDER FOR DATA LAYERS

This sequence is deliberate. Do not skip steps.

1. **Earthquakes** — validates full layer → primitive → popup pipeline. No auth needed.
2. **Layer UI shell** — sidebar DATA LAYERS section with category groups, toggles, count badges
3. **Flights** — first >500 entity layer, validates performance architecture
4. **Satellites** — validates Web Worker + propagation architecture
5. **Correlation engine** — right-click trigger, radius calculation, results panel
6. **News + Conflict** — validates events category and clustering
7. **Maritime**
8. **Cables + Commodities** — validates infrastructure category
9. **Military flights** — requires ADS-B Exchange key
10. **Traffic** — Overpass + TomTom, validates city-zoom gating
11. **CCTV** — Windy + city APIs, validates popup + FOV cone

---

## PERFORMANCE RULES

- 60fps with 3+ layers active on a modern laptop
- Layers >500 entities: **Cesium Primitives only** — never Entity API
- Satellites: Web Worker for propagation, Float64Array transfer to main thread
- Level of detail by zoom tier:
  - Globe: clustered counts, no individual labels
  - Regional: individual icons, no labels
  - City: icons + labels
- Overpass re-fetch only on altitude change >10% or pan >20km
- Each layer fails independently — one broken API never affects others

---

## DECISIONS MADE — DO NOT REVISIT

These were actively discussed and resolved. Do not suggest changing them.

- **No backend** — pure static site, no Supabase, no server
- **No persistence in this phase** — no scene saving, no localStorage. Phase 2 item.
- **No Twitter/X data** — API costs $100–42k/month. Dropped entirely.
- **No simulated traffic** — particles are driven by real TomTom speed data, not procedural animation
- **No CRT scanlines as the only mode** — CRT is toggleable, not mandatory
- **No classification watermarks** — "TOP SECRET // NOFORN" is gimmicky, removed
- **CCTV: no projection onto 3D geometry** — too complex to ship correctly. Feed appears in popup panel instead.
- **Marker: no HeightReference** — causes drift with 3D tiles. Raw pickPosition cartesian used directly.
- **Marker: inverse scaleByDistance** — gets smaller as you zoom in, feels like a fixed reference point
- **Marker: do not use `disableDepthTestDistance: Infinity`** — overrides globe occlusion, marker bleeds through Earth
- **Marker: do not use small `disableDepthTestDistance` values e.g. 5000** — marker disappears across entire mid-range altitude band (~4km to ~1000km). Use `2e7`.
- **Marker: globe occlusion solved via `EllipsoidalOccluder` on `postRender`** — do not attempt to solve it through `disableDepthTestDistance` alone. The two systems are separate.
- **Marker: reclamp updates entity visual position only** — never overwrite `markerPosition` or `originalCartesian`. Restore always uses `originalCartesian`.

---

## ROADMAP

- **Phase 2:** Scene persistence, `.godseye` export format (JSON blob of full globe state), timeline playback
- **Phase 3:** Correlation watchlists, passive alerts ("military flight + ACLED event within 200km — 3 occurrences")

---

## HOW TO CONTINUE DEVELOPMENT

When receiving this brief, the correct next step is to ask for the current code files before writing any prompts. The files you need depend on what you're building:

- **Adding a new data layer:** ask for `src/main.js` and `src/globe.js` to understand the viewer export pattern, then write a focused prompt for the new layer file only.
- **Modifying existing behaviour:** ask only for the specific files involved. Never ask for the whole codebase.
- **Writing prompts for Claude agents:** keep each prompt to the minimum files needed, state exactly which files to modify, list rules and done-when criteria explicitly.

The agent building the code is usually Sonnet — save Opus for architectural decisions and novel technical problems (e.g. the Web Worker satellite propagation, the correlation engine).
