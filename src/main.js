/**
 * ╔══════════════════════════════════════════════════════╗
 * ║  WORLDVIEW — Geospatial Intelligence Dashboard      ║
 * ║  Main Entry Point                                   ║
 * ╚══════════════════════════════════════════════════════╝
 */

import * as Cesium from 'cesium';
import { createGlobe, flyTo, getCameraPosition, googleTileset, hideGoogleTilesForFlight, initGoogle3DTiles } from './globe.js';
import { PostProcessing } from './effects/post-processing.js';
import { setMarker, flyToMarker, hasMarker, reclampMarker, restoreMarker } from './layers/user-marker.js';
import { createCountriesLayer, fetchEconomicData } from './layers/countries.js';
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

    // 3a. Add country borders and live economic data selection
    setupCountries(viewer);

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

function setupCountries(viewer) {
  const comparison = { selected: null, countries: { a: null, b: null } };
  let countryRequestId = 0;
  const assignA = document.getElementById('assign-country-a');
  const assignB = document.getElementById('assign-country-b');
  const clearSelection = document.getElementById('clear-country-selection');

  assignA?.addEventListener('click', () => assignCountry('a'));
  assignB?.addEventListener('click', () => assignCountry('b'));
  clearSelection?.addEventListener('click', () => {
    countryRequestId += 1;
    comparison.selected = null;
    comparison.countries.a = null;
    comparison.countries.b = null;

    document.getElementById('country-data')?.classList.remove('is-visible');
    document.getElementById('country-metrics').innerHTML = '';
    document.getElementById('country-data-name').textContent = 'SELECT A COUNTRY';
    document.getElementById('country-data-status').textContent = 'CLICK A BORDER TO LOAD DATA';
    if (assignA) assignA.disabled = true;
    if (assignB) assignB.disabled = true;
    renderComparison(comparison.countries);
  });

  createCountriesLayer(viewer, async ({ name, iso3 }) => {
    const requestId = ++countryRequestId;
    const panel = document.getElementById('country-data');
    const title = document.getElementById('country-data-name');
    const status = document.getElementById('country-data-status');
    const metrics = document.getElementById('country-metrics');
    if (!panel || !title || !status || !metrics) return;

    panel.classList.add('is-visible');
    comparison.selected = { name, iso3 };
    title.textContent = name;
    status.textContent = 'FETCHING WORLD BANK DATA...';
    if (assignA) assignA.disabled = false;
    if (assignB) assignB.disabled = false;
    metrics.innerHTML = '';

    const data = await fetchEconomicData(iso3);
    if (requestId !== countryRequestId) return;
    const available = Object.values(data).filter(Boolean);
    status.textContent = available.length ? `LATEST AVAILABLE · ${available.map((metric) => metric.year).sort().at(-1)}` : 'DATA UNAVAILABLE';

    for (const [key, metric] of Object.entries(data)) {
      const row = document.createElement('div');
      row.className = 'country-metric';
      row.innerHTML = `<span>${metric?.label || key}</span><strong>${metric ? metric.format(metric.value) : 'N/A'}</strong>`;
      metrics.appendChild(row);
    }
  }).catch((error) => {
    console.warn('[WorldView] Country boundaries unavailable:', error);
  });

  async function assignCountry(slot) {
    if (!comparison.selected) return;
    comparison.countries[slot] = {
      ...comparison.selected,
      data: await fetchEconomicData(comparison.selected.iso3),
    };
    renderComparison(comparison.countries);
  }
}

function renderComparison(countries) {
  const panel = document.getElementById('country-comparison');
  const status = document.getElementById('comparison-status');
  const table = document.getElementById('comparison-table');
  if (!panel || !status || !table) return;

  panel.classList.toggle('is-visible', Boolean(countries.a || countries.b));
  if (!countries.a || !countries.b) {
    status.textContent = countries.a || countries.b ? 'ASSIGN ONE MORE COUNTRY' : 'ASSIGN TWO COUNTRIES';
    table.innerHTML = '';
    return;
  }

  status.textContent = `${countries.a.name} VS ${countries.b.name}`;
  table.innerHTML = `
    <div class="comparison-row comparison-heading"><span>INDICATOR</span><strong>${countries.a.name}</strong><strong>${countries.b.name}</strong></div>
    ${['gdp', 'unemployment', 'inflation'].map((key) => {
      const left = countries.a.data[key];
      const right = countries.b.data[key];
      return `<div class="comparison-row"><span>${left?.label || right?.label || key}</span><strong>${left ? left.format(left.value) : 'N/A'}</strong><strong>${right ? right.format(right.value) : 'N/A'}</strong></div>`;
    }).join('')}
  `;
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
  const landmarkShortcuts = new Map(
    landmarkData
      .filter((landmark) => landmark.key)
      .map((landmark) => [landmark.key.toLowerCase(), landmark])
  );

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toLowerCase()) {
      case 'r':
        // Reset camera to default view
        viewer.camera.cancelFlight(); // Immediately cancel any ongoing flight
        viewer._isInLandmarkMode = false; // Clear landmark mode
        viewer._isFlyingTo = false; // Clear flying flag
        viewer._preLandmarkCameraState = null; // Clear stored camera state
        hideGoogleTilesForFlight();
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
        const crtStage = window.__worldview?.postProcessing?.stages?.crt;
        if (crtStage) {
          crtStage.enabled = !crtStage.enabled;
        }
        break;

      // Sidebar toggle with Tab
      case 'tab':
        e.preventDefault();
        toggleSidebar();
        break;

      default: {
        const landmark = landmarkShortcuts.get(e.key.toLowerCase());
        if (landmark) flyTo(viewer, landmark.lon, landmark.lat, landmark.zoom);
        break;
      }
    }
  });
}

// ── Start ──
init();
