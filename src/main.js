/**
 * ╔══════════════════════════════════════════════════════╗
 * ║  WORLDVIEW — Geospatial Intelligence Dashboard      ║
 * ║  Main Entry Point                                   ║
 * ╚══════════════════════════════════════════════════════╝
 */

import * as Cesium from 'cesium';
import { createGlobe, flyTo, getCameraPosition, googleTileset, initGoogle3DTiles } from './globe.js';
import { PostProcessing } from './effects/post-processing.js';
import { setMarker, flyToMarker, hasMarker, reclampMarker, restoreMarker } from './layers/user-marker.js';
import landmarkData from './data/landmarks.json';

// ── Loading Screen ──
const loadingBar = document.getElementById('loading-bar');
const loadingSubtext = document.querySelector('.loading-subtext');

function updateLoading(message, progress) {
  if (loadingSubtext) loadingSubtext.textContent = message;
  if (loadingBar) loadingBar.style.width = `${progress * 100}%`;
}

function hideLoading() {
  const screen = document.getElementById('loading-screen');
  if (screen) {
    screen.classList.add('fade-out');
    setTimeout(() => screen.remove(), 800);
  }
}

// ── Main Initialization ──
async function init() {
  try {
    console.log('[WorldView] Initializing...');
    updateLoading('Initializing globe renderer...', 0.1);

    // 1. Create the globe
    const viewer = createGlobe();
    updateLoading('Globe renderer online', 0.2);

    // 2. Initialize post-processing
    updateLoading('Loading visual effects...', 0.25);
    const postProcessing = new PostProcessing(viewer);
    updateLoading('Visual effects online', 0.3);

    // 2a. Initialize Google 3D tiles (city zoom-level overlay)
    await initGoogle3DTiles(viewer);

    // 3. Set up landmark navigation
    setupLandmarkNavigation(viewer);

    // 4. Set up user marker system
    setupUserMarker(viewer);

    // 5. Bind sidebar button interaction
    const sidebarToggle = document.getElementById('sidebar-toggle');
    if (sidebarToggle) {
      sidebarToggle.addEventListener('click', toggleSidebar);
    }

    // 6. Bind global keyboard shortcuts
    bindGlobalShortcuts(viewer);

    // 7. Update HUD display
    startHUDUpdates(viewer);

    // 7. Store globally for cross-module access
    window.__worldview = {
      viewer,
      postProcessing,
    };

    // 8. CRT toggle
    let crtEnabled = true; // CRT is on by default
    document.getElementById('crt-toggle').addEventListener('click', () => {
      crtEnabled = !crtEnabled;
      const crtStage = window.__worldview.postProcessing.stages.crt;
      crtStage.enabled = crtEnabled;
      const button = document.getElementById('crt-toggle');
      button.textContent = crtEnabled ? 'CRT ON' : 'CRT OFF';
      button.classList.toggle('active');
    });

    // Done!
    updateLoading('WORLDVIEW ONLINE', 1.0);
    console.log('[WorldView] ✓ All systems operational');

    // Hide loading screen with short delay for dramatic effect
    setTimeout(hideLoading, 600);

  } catch (err) {
    console.error('[WorldView] Initialization failed:', err);
    updateLoading(`ERROR: ${err.message}`, 0);
    const loadingText = document.querySelector('.loading-text');
    if (loadingText) loadingText.textContent = 'INITIALIZATION FAILED';
    if (loadingSubtext) {
      loadingSubtext.textContent = `${err.message}. Check console for details.`;
      loadingSubtext.style.color = '#ff1744';
    }
  }
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  sidebar.classList.toggle('sidebar-collapsed');
  document.body.classList.toggle('sidebar-collapsed');

  const toggleBtn = document.getElementById('sidebar-toggle');
  if (toggleBtn) {
    toggleBtn.textContent = sidebar.classList.contains('sidebar-collapsed') ? '▶' : '◀';
  }
}

function setupUserMarker(viewer) {
  // Double-click to place marker
  viewer.screenSpaceEventHandler.setInputAction((click) => {
    let cartesian = viewer.scene.pickPosition(click.position);

    // Fallback if pickPosition is undefined (terrain depth unavailable)
    if (!Cesium.defined(cartesian)) {
      const pickRay = viewer.camera.getPickRay(click.position);
      cartesian = viewer.scene.globe.pick(pickRay, viewer.scene);
    }

    if (Cesium.defined(cartesian)) {
      setMarker(cartesian);
      // Update hotspot nav marker entry active state
      const markerItem = document.getElementById('hotspot-marker-item');
      if (markerItem) {
        markerItem.classList.add('active');
      }
    }
  }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
}

function setupLandmarkNavigation(viewer) {
  const list = document.getElementById('hotspot-list');
  if (!list) return;

  // Marker quick-visit in hotspot nav
  const markerItem = document.createElement('div');
  markerItem.id = 'hotspot-marker-item';
  markerItem.className = 'hotspot-item';
  markerItem.innerHTML = `
    <span class="hotspot-item-name">Marker</span>
    <span class="hotspot-item-key">M</span>
  `;
  markerItem.addEventListener('click', () => {
    if (hasMarker()) {
      flyToMarker();
    }
  });
  list.appendChild(markerItem);

  // Populate hotspot list
  for (const lm of landmarkData) {
    const item = document.createElement('div');
    item.className = 'hotspot-item';
    item.innerHTML = `
      <span class="hotspot-item-name">${lm.name}</span>
      ${lm.key ? `<span class="hotspot-item-key">${lm.key}</span>` : ''}
    `;
    item.addEventListener('click', () => {
      flyTo(viewer, lm.lon, lm.lat, lm.zoom);
    });
    list.appendChild(item);
  }
}

function startHUDUpdates(viewer) {
  const clockEl = document.getElementById('hud-clock');
  const coordsEl = document.getElementById('hud-coords');
  const zoomEl = document.getElementById('hud-zoom');
  const TILES_LOAD_METRES = 30_000;    // begin loading, stay hidden
  const TILES_VISIBLE_METRES = 2_500;  // become visible

  let tilesWereVisible = false;

  function updateTilesetState(altitudeMetres) {
    if (!googleTileset) return;

    const shouldBeVisible = altitudeMetres <= TILES_VISIBLE_METRES;
    const shouldLoad = altitudeMetres <= TILES_LOAD_METRES;

    if (shouldBeVisible) {
      googleTileset.show = true;
      googleTileset.preloadWhenHidden = true;

      // Tiles just became visible — re-clamp marker to tile surface
      if (!tilesWereVisible && hasMarker()) {
        reclampMarker();
      }
      tilesWereVisible = true;

    } else if (shouldLoad) {
      googleTileset.show = false;
      googleTileset.preloadWhenHidden = true;
      if (tilesWereVisible && hasMarker()) restoreMarker();
      tilesWereVisible = false;

    } else {
      googleTileset.show = false;
      googleTileset.preloadWhenHidden = false;
      if (tilesWereVisible && hasMarker()) restoreMarker();
      tilesWereVisible = false;
    }
  }

  const update = () => {
    // Clock
    const now = new Date();
    const utc = now.toISOString().substring(11, 19);
    if (clockEl) clockEl.textContent = `${utc} UTC`;

    // Camera position
    try {
      const pos = getCameraPosition(viewer);
      const lat = pos.lat.toFixed(4);
      const lon = pos.lon.toFixed(4);
      const altKm = (pos.alt / 1000).toFixed(1);
      if (coordsEl) coordsEl.textContent = `LAT ${lat}  LON ${lon}`;
      if (zoomEl) zoomEl.textContent = `ALT ${altKm} km`;
      updateTilesetState(pos.alt);
    } catch {
      // Camera not ready
    }
  };

  update();
  setInterval(update, 1000);
}

function bindGlobalShortcuts(viewer) {
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toLowerCase()) {
      case 'r':
        // Reset camera to default view
        viewer.camera.cancelFlight(); // Immediately cancel any ongoing flight
        viewer._isInLandmarkMode = false; // Clear landmark mode
        viewer._isFlyingTo = false; // Clear flying flag
        viewer._preLandmarkCameraState = null; // Clear stored camera state
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(20, 20, 20_000_000),
          orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
          duration: 4.0,
          easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
        });
        break;

      case 'f':
        // Toggle fullscreen
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen();
        }
        break;

      case 'm':
        // Fly to marker
        flyToMarker();
        break;

      case 'x':
        // Toggle CRT effect
        const crtToggleBtn = document.getElementById('crt-toggle');
        const crtStage = window.__worldview?.postProcessing?.stages?.crt;
        if (crtToggleBtn && crtStage) {
          crtStage.enabled = !crtStage.enabled;
          crtToggleBtn.textContent = crtStage.enabled ? 'CRT ON' : 'CRT OFF';
          crtToggleBtn.classList.toggle('active', crtStage.enabled);
        }
        break;

      // Landmark keyboard shortcuts (1-9, 0)
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
      case '9':
      case '0':
        const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7, '9': 8, '0': 9 };
        const index = keyMap[e.key];
        if (index < landmarkData.length) {
          const lm = landmarkData[index];
          flyTo(viewer, lm.lon, lm.lat, lm.zoom);
        }
        break;

      // Sidebar toggle with Tab
      case 'tab':
        e.preventDefault();
        toggleSidebar();
        break;
    }
  });
}

// ── Start ──
init();
