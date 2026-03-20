/**
 * ╔══════════════════════════════════════════════════════╗
 * ║  WORLDVIEW — Geospatial Intelligence Dashboard      ║
 * ║  Main Entry Point                                   ║
 * ╚══════════════════════════════════════════════════════╝
 */

import { createGlobe, flyTo } from './globe.js';
import { LayerManager } from './layers/layer-manager.js';
import { SatellitesLayer } from './layers/satellites.js';
import { FlightsLayer } from './layers/flights.js';
import { EarthquakesLayer } from './layers/earthquakes.js';
import { CCTVLayer } from './layers/cctv.js';
import { LandmarksLayer } from './layers/landmarks.js';
import { PostProcessing } from './effects/post-processing.js';
import { HUD } from './ui/hud.js';
import { Sidebar } from './ui/sidebar.js';
import { Tooltip } from './ui/tooltip.js';
import { CCTVViewer } from './ui/cctv-viewer.js';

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

    // 3. Set up layer manager
    updateLoading('Preparing data layers...', 0.3);
    const layerManager = new LayerManager(viewer);

    // Register all layers
    layerManager.register('satellites', new SatellitesLayer());
    layerManager.register('flights', new FlightsLayer());
    layerManager.register('earthquakes', new EarthquakesLayer());
    layerManager.register('cctv', new CCTVLayer());
    layerManager.register('landmarks', new LandmarksLayer());

    // 4. Initialize layers sequentially with progress
    await layerManager.initAll((layerId, status, progress) => {
      const messages = {
        satellites: 'Acquiring satellite telemetry...',
        flights: 'Connecting to flight tracking network...',
        earthquakes: 'Loading seismic monitoring data...',
        cctv: 'Establishing surveillance feed links...',
        landmarks: 'Mapping global hotspots...',
      };
      if (status === 'loading') {
        updateLoading(messages[layerId] || `Loading ${layerId}...`, 0.3 + (progress || 0) * 0.5);
      }
    });
    updateLoading('Data layers online', 0.85);

    // 5. Initialize UI
    updateLoading('Activating heads-up display...', 0.9);
    const hud = new HUD(viewer, layerManager);
    const sidebar = new Sidebar(layerManager, postProcessing);
    const tooltip = new Tooltip(viewer, layerManager);
    const cctvViewer = new CCTVViewer();

    // 6. Bind global keyboard shortcuts
    bindGlobalShortcuts(viewer, layerManager);

    // 7. Store globally for cross-module access
    window.__worldview = {
      viewer,
      layerManager,
      postProcessing,
      hud,
      sidebar,
      tooltip,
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

function bindGlobalShortcuts(viewer, layerManager) {
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toLowerCase()) {
      case 'r':
        // Reset camera to default view
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(20, 20, 20_000_000),
          orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
          duration: 2,
        });
        break;

      case 'f':
        // Toggle fullscreen
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen();
        } else {
          document.exitFullscreen();
        }
        break;
    }
  });
}

// ── Start ──
import * as Cesium from 'cesium';
init();
