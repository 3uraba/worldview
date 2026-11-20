/**
 * Cesium viewer setup, scene styling and camera helpers.
 */
import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/CesiumWidget/CesiumWidget.css';
import { RenderLoop } from './render-loop.js';

export const HOME_VIEW = { lon: 15, lat: 20, height: 22_000_000 };
const MAX_ZOOM_METRES = 40_000_000;
const RETURN_ALTITUDE_METRES = 2_000_000;
const BACKGROUND = '#03060b';

const SENTINEL2_ASSET_ID = 3954; // Cesium Ion global Sentinel-2 imagery

/**
 * Basemap: Sentinel-2 satellite imagery when a Cesium Ion token is configured, otherwise
 * the Natural Earth II imagery bundled with Cesium (offline, no key, low resolution).
 * Both are pushed dark and desaturated so the data layer carries the colour.
 * (CARTO's free basemaps now return an "API key required" placeholder, so they're not used.)
 */
function createBasemap(useIon) {
  const provider = useIon
    ? Cesium.IonImageryProvider.fromAssetId(SENTINEL2_ASSET_ID)
    : Cesium.TileMapServiceImageryProvider.fromUrl(Cesium.buildModuleUrl('Assets/Textures/NaturalEarthII'));
  const layer = Cesium.ImageryLayer.fromProviderAsync(provider);
  layer.brightness = useIon ? 0.32 : 0.38;
  layer.contrast = 1.25;
  layer.saturation = 0.15;
  layer.gamma = 1.1;
  return layer;
}

export function createGlobe(containerId) {
  const token = import.meta.env.VITE_CESIUM_ION_TOKEN;
  if (token) Cesium.Ion.defaultAccessToken = token;
  const basemap = createBasemap(Boolean(token));

  // CesiumWidget rather than Viewer: the same scene, camera and entities without Viewer's UI
  // widgets (and knockout), none of which the app shows. Saves ~200 KB of JavaScript.
  const viewer = new Cesium.CesiumWidget(containerId, {
    baseLayer: basemap,
    shouldAnimate: true,
    useBrowserRecommendedResolution: true,
    skyBox: false,
    msaaSamples: 4,
    // The country fill is a translucent primitive; weighted-blended OIT would dull its colours
    // compared with plain alpha blending, and nothing translucent here overlaps itself.
    orderIndependentTranslucency: false,
  });

  viewer.renderLoop = new RenderLoop(viewer.scene);

  // If the Ion imagery can't load (bad token, no access), fall back to the bundled imagery.
  basemap.errorEvent.addEventListener((error) => {
    console.warn('[WorldView] Satellite basemap unavailable, using Natural Earth:', error);
    viewer.imageryLayers.remove(basemap);
    viewer.imageryLayers.add(createBasemap(false), 0);
  });

  const { scene, camera } = viewer;
  scene.backgroundColor = Cesium.Color.fromCssColorString(BACKGROUND);
  scene.sun = undefined;
  scene.moon = undefined;
  scene.skyBox = createStarfield();

  scene.skyAtmosphere.hueShift = -0.04;
  scene.skyAtmosphere.saturationShift = -0.25;
  scene.skyAtmosphere.brightnessShift = -0.35;
  scene.atmosphere.lightIntensity = 5.0;
  scene.atmosphere.hueShift = -0.05;
  scene.atmosphere.saturationShift = -0.2;
  scene.atmosphere.brightnessShift = -0.45;

  const globe = scene.globe;
  globe.baseColor = Cesium.Color.fromCssColorString('#060b12');
  globe.undergroundColor = Cesium.Color.fromCssColorString(BACKGROUND);
  globe.showGroundAtmosphere = true;
  globe.enableLighting = false;
  globe.showSkirts = false;
  globe.depthTestAgainstTerrain = true;
  globe.tileCacheSize = 100;

  scene.fog.enabled = true;
  scene.fog.density = 2.0e-4;
  scene.fog.minimumBrightness = 0.02;

  // Cesium's default double-click "track entity" behaviour fights our marker placement.
  viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

  const controller = scene.screenSpaceCameraController;
  controller.minimumZoomDistance = 250;
  controller.maximumZoomDistance = MAX_ZOOM_METRES;
  controller.inertiaSpin = 0.9;
  controller.inertiaTranslate = 0.9;
  controller.inertiaZoom = 0.8;

  camera.setView(homeView());

  return viewer;
}

function homeView() {
  return {
    destination: Cesium.Cartesian3.fromDegrees(HOME_VIEW.lon, HOME_VIEW.lat, HOME_VIEW.height),
    orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
  };
}

function createStarfield() {
  const face = () => {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 420; i++) {
      const bright = Math.random() ** 3;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 0.4 + bright * 1.1, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${190 + bright * 60}, ${215 + bright * 40}, 255, ${0.25 + bright * 0.75})`;
      ctx.fill();
    }
    return canvas;
  };
  return new Cesium.SkyBox({
    sources: {
      positiveX: face(), negativeX: face(),
      positiveY: face(), negativeY: face(),
      positiveZ: face(), negativeZ: face(),
    },
  });
}

/**
 * Camera navigation with "focus" behaviour: after flying to a point of interest,
 * zooming back out past RETURN_ALTITUDE_METRES returns to the view the user left.
 */
export class CameraDirector {
  constructor(viewer, { onFlightStart, onFlightEnd } = {}) {
    this.viewer = viewer;
    this.camera = viewer.camera;
    this.onFlightStart = onFlightStart;
    this.onFlightEnd = onFlightEnd;
    this.flying = false;
    this.savedView = null;

    this.camera.changed.addEventListener(() => this.#checkReturn());
    this.camera.percentageChanged = 0.05;
  }

  /** Fly to a ground point and look at it from an angle. */
  focus(lon, lat, altitude = 10_000, { pitchDegrees = -60, duration = 3.5 } = {}) {
    if (!this.savedView) this.savedView = this.#snapshot();

    // Pull the camera back south so the target sits in frame rather than under the lens.
    const pitch = Cesium.Math.toRadians(pitchDegrees);
    const backOff = pitchDegrees <= -89 ? 0 : altitude / Math.tan(-pitch);
    const offsetLat = lat - Cesium.Math.toDegrees(backOff / Cesium.Ellipsoid.WGS84.maximumRadius);

    this.#fly({
      destination: Cesium.Cartesian3.fromDegrees(lon, offsetLat, altitude),
      orientation: { heading: 0, pitch, roll: 0 },
      duration,
    });
  }

  /** Fly so a lon/lat rectangle fills the view, without entering focus mode. */
  frame(west, south, east, north, duration = 2.0) {
    this.#fly({
      destination: Cesium.Rectangle.fromDegrees(west, south, east, north),
      duration,
    });
  }

  home(duration = 3.0) {
    this.savedView = null;
    this.#fly({ ...homeView(), duration });
  }

  get altitude() {
    return this.camera.positionCartographic.height;
  }

  #snapshot() {
    return {
      destination: this.camera.position.clone(),
      orientation: { direction: this.camera.direction.clone(), up: this.camera.up.clone() },
    };
  }

  #fly(options) {
    this.camera.cancelFlight();
    this.flying = true;
    // Rectangles (framing a country) are always long flights; points report their distance.
    const distance = options.destination instanceof Cesium.Cartesian3
      ? Cesium.Cartesian3.distance(this.camera.position, options.destination)
      : Infinity;
    this.onFlightStart?.({ distance });
    const done = () => {
      this.flying = false;
      this.onFlightEnd?.();
    };
    this.camera.flyTo({
      easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
      ...options,
      complete: done,
      cancel: done,
    });
  }

  #checkReturn() {
    if (this.flying || !this.savedView) return;
    if (this.altitude < RETURN_ALTITUDE_METRES) return;
    const view = this.savedView;
    this.savedView = null;
    this.#fly({ ...view, duration: 2.5 });
  }
}

export function cameraLonLat(viewer) {
  const carto = viewer.camera.positionCartographic;
  return {
    lon: Cesium.Math.toDegrees(carto.longitude),
    lat: Cesium.Math.toDegrees(carto.latitude),
    alt: carto.height,
  };
}

/** The lon/lat on the globe under a screen position, or null when pointing at space. */
export function pickLonLat(viewer, screenPosition) {
  const ray = viewer.camera.getPickRay(screenPosition);
  const cartesian = ray && viewer.scene.globe.pick(ray, viewer.scene);
  if (!cartesian) return null;
  const carto = Cesium.Cartographic.fromCartesian(cartesian);
  return { lon: Cesium.Math.toDegrees(carto.longitude), lat: Cesium.Math.toDegrees(carto.latitude), cartesian };
}
