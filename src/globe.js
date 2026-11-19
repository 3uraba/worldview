/**
 * Cesium viewer setup, scene styling and camera helpers.
 */
import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';

export const HOME_VIEW = { lon: 15, lat: 20, height: 22_000_000 };
const MAX_ZOOM_METRES = 40_000_000;
const RETURN_ALTITUDE_METRES = 2_000_000;
const BACKGROUND = '#03060b';

export function createGlobe(containerId) {
  const imagery = new Cesium.UrlTemplateImageryProvider({
    url: 'https://basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png',
    credit: new Cesium.Credit('© CARTO © OpenStreetMap contributors'),
    maximumLevel: 18,
  });
  const labels = new Cesium.UrlTemplateImageryProvider({
    url: 'https://basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png',
    maximumLevel: 18,
  });

  const viewer = new Cesium.Viewer(containerId, {
    baseLayer: new Cesium.ImageryLayer(imagery),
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
    shouldAnimate: true,
    useBrowserRecommendedResolution: true,
    skyBox: false,
    msaaSamples: 4,
  });

  // Place-name labels sit above the data layer only when zoomed in, where they help.
  const labelLayer = viewer.imageryLayers.addImageryProvider(labels);
  labelLayer.alpha = 0;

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

  scene.postRender.addEventListener(() => {
    const height = camera.positionCartographic.height;
    // Fade labels in between 3,000 km and 800 km.
    labelLayer.alpha = Cesium.Math.clamp((3_000_000 - height) / 2_200_000, 0, 1);
  });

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
    this.onFlightStart?.();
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
