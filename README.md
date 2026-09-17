# WorldView

A browser-based 3D globe viewer built with CesiumJS, styled as a dark, tactical-style navigation console. You explore a dark-mode globe, jump between 20 preset global cities, place a personal marker, and switch between a few post-processing visual effects.

Live camera coordinates, altitude, and UTC time are shown in a HUD overlay while you navigate.

## Features

- **3D globe rendering** on CesiumJS, using CartoDB's dark basemap (no API key required)
- **Landmark navigation** — fly to 20 preset cities via sidebar or number keys (1–9, 0)
- **Personal marker** — double-click to place a marker anywhere on the globe, `M` to fly back to it
- **CRT post-processing effect** — barrel distortion, scanlines, RGB shift, vignette (toggle in sidebar)
- **Optional Google Photorealistic 3D Tiles** — descend into supported cities for street-level detail (requires a Cesium Ion access token)
- **Custom procedural starfield and atmosphere** — generated at runtime, no image assets
- Fullscreen (`F`), sidebar toggle (`Tab`), camera reset (`R`)

## Tech stack

- CesiumJS for globe rendering, camera control, and entity management
- Vite for dev server and bundling
- Vanilla JavaScript (ES modules), no frontend framework
- CartoDB Dark Matter tiles for base imagery

## Getting started

Requires Node.js 18+ and npm 9+.

```bash
git clone <your-repo-url>
cd worldview
npm install
npm run dev
```

Open `http://localhost:5173`.

To build for production:

```bash
npm run build
```

Output is a static site in `dist/`, deployable to any static host (Vercel, Netlify, GitHub Pages, etc).

### Optional: Google 3D Tiles

City-level photorealistic tiles require a valid [Cesium Ion](https://cesium.com/ion/) access token. Without one, the app runs normally using CartoDB imagery only. See `.env.example` for the expected environment variable.

## Project structure

```
src/
  main.js              # App entry point — initializes globe, HUD, markers, controls
  globe.js             # Cesium viewer setup, camera constraints, 3D Tiles loading
  effects/
    post-processing.js # CRT and other shader-based visual effects
  layers/
    user-marker.js     # Marker placement, persistence, and fly-to logic
  ui/
    hud.js              # Telemetry overlay (time, coordinates, altitude)
  data/
    landmarks.json      # City coordinates and navigation metadata
```

Some additional modules (landmark entity rendering, CCTV viewer shell, tooltip system) exist in the codebase but aren't currently wired into the active app — they're early groundwork for features not yet built.

## Notes

- No automated tests currently.
- The production bundle is around 4MB, mostly from CesiumJS — a known tradeoff of the library.
- Built as a personal project to explore CesiumJS's camera and rendering APIs in depth.

## License

MIT
