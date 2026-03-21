# WORLDVIEW

**WORLDVIEW** is an open-source 3D geospatial intelligence dashboard built on CesiumJS, with a strong cyber/OSINT interface style. It provides dark-mode surveillance aesthetics, fast landmark navigation, HUD telemetry, and programmable shader-style visual effects.

## 🔍 Project overview

- 3D globe visualization in browser using `Cesium` and `CartoDB` dark imagery.
- Real-time camera HUD with UTC time, geographic coordinates, altitude, and object counts.
- Sidebar control panel for visual preset effects and hotspot navigation.
- Landmark data-driven navigation from `src/data/landmarks.json`.
- Post-processing shader filters for cinematic CRT, night vision, thermal, and bloom.
- Keyboard support:
  - `Tab` to open/close sidebar
  - `1`-`9`, `0` to jump to pre-defined landmarks
  - `R` to reset camera
  - `F` to toggle fullscreen
  - `Esc` to close overlay panels

## 🚀 Key features

- **Globe engine**: `src/globe.js` bootstraps the Cesium viewer, scene theme, star background skybox, camera constraints, and auto-safety behavior (`40,000 km` max altitude reset).
- **Landmark layer**: `src/layers/landmarks.js` renders points + labels, pulses markers, hotspot list in sidebar, and supports keyboard/point-and-click fly-to.
- **Post-processing effects**: `src/effects/post-processing.js` defines custom Cesium `PostProcessStage` shaders and dynamic bloom tuning.
- **UI overlay**: in `index.html` + `styles.css` for HUD, sidebar, loading screen, and global controls.
- **Initialization workflow**: `src/main.js` sets up globe, effect manager, navigation, keyboard bindings, HUD updates, and loading transition.
- **Compatible fallback**: existing `app.js` is marked deprecated, replaced by modular modern `src` implementation.

## 🧩 UI layout

- Fullscreen 3D globe canvas in `#cesium-container`.
- HUD overlay (`#hud-overlay`) showing system brand, classification label, UTC clock, coordinates, altitude, and object counters.
- Sidebar (`#sidebar`) with:
  - Visual mode presets (`default`, `crt`, `nightvision`, `thermal`)
  - Hotspot list showing city markers
  - Shortcut hints
- Loading screen with progress bar and status text until initialization completes.

## 🛠️ Build and run

### Requirements

- Node.js (18+ recommended)
- npm (or yarn)

### Install

```bash
cd worldview/worldview
npm install
```

### Development

```bash
npm run dev
```

Open the local Vite URL (usually `http://localhost:5173`).

### Production build

```bash
npm run build
npm run preview
```

## 📁 Code structure

- `worldview/src/main.js` — app startup, effect/sidebar/landmark wiring, HUD updates.
- `worldview/src/globe.js` — Cesium viewer initialization, camera and scene logic, `flyTo` and camera state utils.
- `worldview/src/effects/post-processing.js` — shader effect library and effect switcher.
- `worldview/src/layers/landmarks.js` — landmark entity management and interaction.
- `worldview/src/data/landmarks.json` — landmark definitions and keyboard mapping.
- `worldview/src/ui/*` — modular UI helper components for HUD, sidebar, CCTV viewer (some are not currently wired in main path).
- `index.html`, `styles.css` — application shell and style definitions.

## 🧪 Notes

- The API data layers for satellites, flights, and earthquakes were likely planned in earlier versions (see deprecated `app.js`) but the active code focuses on landmarks and visual effects.
- `worldview/src/ui/cctv-viewer.js` contains close/escape handling for a CCTV panel which may be extended with live feed integration.

## 💡 Contributing

1. Fork and clone.
2. Create feature branch.
3. Code, test with `npm run dev`, and verify headless behavior on high altitude transitions.
4. PR with descriptive title and overview.

---

Enjoy exploring the world in a tactical OSINT style interface!