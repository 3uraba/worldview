/**
 * WORLDVIEW — Globe Module
 * CesiumJS viewer setup with dark intelligence-dashboard styling
 */
import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';

// Module-level viewer export
export let viewer;

// Google Photorealistic 3D Tiles — city zoom only
export let googleTileset = null;
let googleTilesetPromise = null;

export function hideGoogleTilesForFlight() {
  if (!googleTileset) return;

  googleTileset.show = false;
  googleTileset.preloadWhenHidden = false;
  googleTileset.trimLoadedTiles();
}

export async function initGoogle3DTiles(viewer) {
  if (googleTileset) {
    // Already initialized
    return googleTileset;
  }

  if (googleTilesetPromise) {
    return googleTilesetPromise;
  }

  const ionToken = import.meta.env.VITE_CESIUM_ION_TOKEN;
  if (!ionToken) {
    console.warn('Google 3D Tiles unavailable: VITE_CESIUM_ION_TOKEN is not configured');
    return null;
  }

  Cesium.Ion.defaultAccessToken = ionToken;
  googleTilesetPromise = Cesium.Cesium3DTileset.fromIonAssetId(2275207)
    .then((tileset) => {
      googleTileset = tileset;
      googleTileset.show = false; // hidden until camera descends
      googleTileset.preloadWhenHidden = false; // initially no preloading

      // Limit how many tiles Cesium loads simultaneously
      googleTileset.maximumScreenSpaceError = 24;
      // Default is 16 — higher = less detail loaded, far less memory used
      // 24 is still visually good at city zoom but much lighter on hardware

      // Hard cap on GPU memory used by this tileset
      googleTileset.maximumMemoryUsage = 256;
      // In megabytes. Default is 512MB. 256MB is safe for low-end machines.
      // Cesium will evict tiles exceeding this limit rather than crash.

      // Reduce simultaneous tile requests
      googleTileset.maximumSimultaneousTileLoads = 6;
      // Default is 20. Reducing this slows initial load but prevents memory spikes
      // when the camera moves quickly into a new area.

      // Skip loading intermediate detail levels — jump straight to appropriate LOD
      googleTileset.skipLevelOfDetail = true;
      googleTileset.skipScreenSpaceErrorFactor = 16;
      googleTileset.skipLevels = 1;
      // These settings reduce the number of intermediate tiles loaded during
      // a zoom transition, which is exactly when the crash happens.

      viewer.scene.primitives.add(googleTileset);
      return googleTileset;
    })
    .catch((err) => {
      googleTilesetPromise = null;
      console.warn('Google 3D Tiles unavailable:', err);
      // App continues normally with CartoDB imagery
      return null;
    });

  return googleTilesetPromise;
}

/**
 * Initialize the CesiumJS viewer with dark styling
 * @returns {Cesium.Viewer} configured viewer instance
 */
export function createGlobe() {
  // Use CartoDB dark_matter tiles — free, no API key, perfect for dark dashboard
  const darkImagery = new Cesium.UrlTemplateImageryProvider({
    url: 'https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    credit: new Cesium.Credit('© CartoDB © OpenStreetMap contributors'),
    minimumLevel: 0,
    maximumLevel: 18,
  });

  viewer = new Cesium.Viewer('cesium-container', {
    // Imagery
    baseLayer: new Cesium.ImageryLayer(darkImagery),

    // Disable all default UI chrome
    animation: false,
    timeline: false,
    fullscreenButton: false,
    vrButton: false,
    geocoder: false,
    homeButton: false,
    infoBox: false,
    sceneModePicker: false,
    selectionIndicator: false,
    navigationHelpButton: false,
    baseLayerPicker: false,
    projectionPicker: false,

    // Rendering
    shadows: false,
    shouldAnimate: true,
    useBrowserRecommendedResolution: true,
    requestRenderMode: false,
    maximumRenderTimeChange: Infinity,

    // Terrain — flat for now, can add Cesium World Terrain later
    terrain: undefined,

    // Sky
    skyBox: false,
    skyAtmosphere: new Cesium.SkyAtmosphere(),

    // Scene
    orderIndependentTranslucency: true,
    contextOptions: {
      webgl: {
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      },
    },
  });

  // ── Scene Configuration ──
  const scene = viewer.scene;

  // Dark background
  scene.backgroundColor = Cesium.Color.fromCssColorString('#0a0e17');

  // Atmosphere styling — subtle blue edge glow
  if (scene.skyAtmosphere) {
    scene.skyAtmosphere.hueShift = -0.05;
    scene.skyAtmosphere.saturationShift = -0.4;
    scene.skyAtmosphere.brightnessShift = -0.4;
  }

  // Globe styling
  const globe = scene.globe;
  globe.enableLighting = false;
  globe.showGroundAtmosphere = true;
  globe.atmosphereLightIntensity = 6.0;
  globe.atmosphereRayleighCoefficient = new Cesium.Cartesian3(1.5e-6, 3.5e-6, 9.0e-6);
  globe.atmosphereMieCoefficient = new Cesium.Cartesian3(2.0e-5, 2.0e-5, 2.0e-5);
  globe.baseColor = Cesium.Color.fromCssColorString('#0a0e17');
  globe.undergroundColor = Cesium.Color.fromCssColorString('#0a0e17');
  globe.showSkirts = false;
  globe.depthTestAgainstTerrain = true;

  // Reduce the Cesium scene's global tile cache
  globe.tileCacheSize = 50;
  // Default is 100. Halving this frees significant memory at globe zoom
  // where the CartoDB imagery tiles also accumulate.

  // ── Camera Configuration ──
  const camera = viewer.camera;

  // Initialize landmark mode state
  viewer._isInLandmarkMode = false;
  viewer._isFlyingTo = false; // Track if currently in flyTo animation
  viewer._landmarkTransitionThreshold = 2_000_000; // 2000km threshold for transition
  viewer._preLandmarkCameraState = null; // Store camera state before flying to landmark
  viewer._isInitialized = false; // Track if viewer has finished initial setup

  // Set initial view — looking at Earth from a nice angle
  camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(20, 20, 20_000_000),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-90),
      roll: 0,
    },
  });

  // Mark viewer as initialized after initial setup
  viewer._isInitialized = true;

  // Camera change listener for landmark mode transitions
  camera.changed.addEventListener(() => {
    // Don't trigger transitions during flyTo animations
    if (viewer._isFlyingTo) return;

    if (viewer._isInLandmarkMode) {
      const position = camera.positionCartographic;
      const altitude = position.height;

      // If zoomed out beyond threshold, transition back to globe-center orbiting
      if (altitude > viewer._landmarkTransitionThreshold) {
        viewer._isInLandmarkMode = false;
        viewer._isFlyingTo = true; // Prevent recursive triggering
        hideGoogleTilesForFlight();

        // Smoothly transition back to the camera position before flying to landmark
        if (viewer._preLandmarkCameraState) {
          camera.cancelFlight(); // Immediately cancel any ongoing flight
          camera.flyTo({
            destination: viewer._preLandmarkCameraState.position,
            orientation: {
              direction: viewer._preLandmarkCameraState.direction,
              up: viewer._preLandmarkCameraState.up,
            },
            duration: 5.0,
            easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
            complete: () => {
              viewer._isFlyingTo = false;
              viewer._preLandmarkCameraState = null; // Clear stored state
            },
          });
        } else {
          // Fallback to default reset if no stored state (shouldn't happen)
          camera.cancelFlight(); // Immediately cancel any ongoing flight
          camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(20, 20, 20_000_000),
            orientation: {
              heading: Cesium.Math.toRadians(0),
              pitch: Cesium.Math.toRadians(-90),
              roll: 0,
            },
            duration: 5.0,
            easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
            complete: () => {
              viewer._isFlyingTo = false;
            },
          });
        }
      }
    }
  });

  // Camera change listener for altitude safeguard (40,000km limit)
  camera.changed.addEventListener(() => {
    // Don't trigger during flyTo animations or before initialization
    if (viewer._isFlyingTo || !viewer._isInitialized) return;

    const position = camera.positionCartographic;
    const altitude = position.height;

    // If altitude reaches or exceeds 40,000km, reset to default position
    if (altitude >= 40_000_000) { // 40,000km = 40,000,000 meters
      viewer._isFlyingTo = true; // Prevent other listeners from triggering
      camera.cancelFlight(); // Immediately cancel any ongoing flight
      hideGoogleTilesForFlight();

      camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(20, 20, 20_000_000),
        orientation: {
          heading: Cesium.Math.toRadians(0),
          pitch: Cesium.Math.toRadians(-90),
          roll: 0,
        },
        duration: 4.0,
        easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
        complete: () => {
          viewer._isFlyingTo = false;
          // Clear landmark mode if active
          viewer._isInLandmarkMode = false;
          viewer._preLandmarkCameraState = null;
        },
      });
    }
  });

  // Camera controls
  scene.screenSpaceCameraController.enableRotate = true;
  scene.screenSpaceCameraController.enableTranslate = true;
  scene.screenSpaceCameraController.enableZoom = true;
  scene.screenSpaceCameraController.enableTilt = true;
  scene.screenSpaceCameraController.enableLook = true;

  // Zoom constraints
  scene.screenSpaceCameraController.minimumZoomDistance = 250; // ~250m minimum altitude
  scene.screenSpaceCameraController.maximumZoomDistance = 50_000_000; // 50,000km max

  // Smooth inertia
  scene.screenSpaceCameraController.inertiaSpin = 0.9;
  scene.screenSpaceCameraController.inertiaTranslate = 0.9;
  scene.screenSpaceCameraController.inertiaZoom = 0.8;

  // ── Fog for depth ──
  scene.fog.enabled = true;
  scene.fog.density = 2.0e-4;
  scene.fog.minimumBrightness = 0.01;

  // ── Remove sun/moon for cleaner look ──
  scene.sun = undefined;
  scene.moon = undefined;

  // ── Star background ──
  scene.skyBox = new Cesium.SkyBox({
    sources: {
      positiveX: createStarCanvas(),
      negativeX: createStarCanvas(),
      positiveY: createStarCanvas(),
      negativeY: createStarCanvas(),
      positiveZ: createStarCanvas(),
      negativeZ: createStarCanvas(),
    },
  });

  return viewer;
}

/**
 * Generate a canvas with random stars for the skybox
 */
function createStarCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Dark background
  ctx.fillStyle = '#0a0e17';
  ctx.fillRect(0, 0, 512, 512);

  // Stars
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const radius = Math.random() * 1.2;
    const brightness = 0.3 + Math.random() * 0.7;

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(200, 220, 255, ${brightness})`;
    ctx.fill();
  }

  return canvas;
}

/**
 * Helper function to perform a smooth camera transition with immediate cancellation of ongoing flights
 */
function performCameraFlight(camera, options) {
  // Immediately cancel any ongoing flight animation
  camera.cancelFlight();
  
  // Start the new flight animation
  camera.flyTo(options);
}

/**
 * Fly the camera to a specific location
 */
export function flyTo(viewer, lon, lat, altitude = 1_000_000, duration = 4.0) {
  // Immediately cancel any ongoing flight
  viewer.camera.cancelFlight();
  hideGoogleTilesForFlight();
  
  // Store the current camera state before flying to landmark
  viewer._preLandmarkCameraState = {
    position: viewer.camera.position.clone(),
    direction: viewer.camera.direction.clone(),
    up: viewer.camera.up.clone(),
    right: viewer.camera.right.clone(),
  };

  // Set landmark navigation flag
  viewer._isInLandmarkMode = true;
  viewer._isFlyingTo = true;

  const offsetMetres = Math.min(Math.max(altitude * 0.6, 150), 6_000);
  const destinationLatitude = lat - Cesium.Math.toDegrees(offsetMetres / Cesium.Ellipsoid.WGS84.maximumRadius);

  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lon, destinationLatitude, altitude),
    orientation: {
      heading: 0,
      pitch: Cesium.Math.toRadians(-60),
      roll: 0,
    },
    duration,
    easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
    complete: () => {
      // Clear flying flag when animation completes
      viewer._isFlyingTo = false;
    },
  });
}

/**
 * Get the current camera position as lat/lon/alt
 */
export function getCameraPosition(viewer) {
  const carto = viewer.camera.positionCartographic;
  return {
    lat: Cesium.Math.toDegrees(carto.latitude),
    lon: Cesium.Math.toDegrees(carto.longitude),
    alt: carto.height,
  };
}
