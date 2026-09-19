/**
 * WORLDVIEW — User Marker System
 * Allows user to drop a single marker on the globe and fly back to it
 */
import * as Cesium from 'cesium';
import { googleTileset, hideGoogleTilesForFlight, viewer } from '../globe.js';

let markerEntity = null;
let markerPosition = null; // Cesium.Cartographic
let savedAltitude = null;
let originalCartesian = null;
let occluderListener = null;
let placedWithPhotorealisticTiles = false;

/**
 * Places or replaces the user marker at the given Cesium Cartesian3 position.
 */
export function setMarker(cartesian) {
  // Remove existing marker if present
  if (markerEntity) {
    viewer.entities.remove(markerEntity);
    markerEntity = null;
  }

  // Clean up occluder listener
  if (occluderListener) {
    occluderListener();
    occluderListener = null;
  }

  originalCartesian = cartesian.clone();
  placedWithPhotorealisticTiles = googleTileset?.show === true;

  markerPosition = Cesium.Cartographic.fromCartesian(cartesian);

  // Record altitude at marker placement time
  const cameraCartographic = viewer.camera.positionCartographic;
  savedAltitude = cameraCartographic ? cameraCartographic.height : null;

  // Calculate coordinate text
  const lat = Cesium.Math.toDegrees(markerPosition.latitude).toFixed(4);
  const lon = Cesium.Math.toDegrees(markerPosition.longitude).toFixed(4);
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  const coordText = `${Math.abs(lat)}° ${latDir}  ${Math.abs(lon)}° ${lonDir}`;

  markerEntity = viewer.entities.add({
    position: cartesian,
    point: {
      pixelSize: 5,
      color: Cesium.Color.WHITE.withAlpha(0.9),
      outlineColor: Cesium.Color.fromCssColorString('#00E5FF').withAlpha(0.7),
      outlineWidth: 1,
      disableDepthTestDistance: 2e7,
      scaleByDistance: new Cesium.NearFarScalar(500, 0.5, 10000000, 0.6),
    },
    label: {
      text: coordText,
      font: '10px "Share Tech Mono", monospace',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 4,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -10),
      disableDepthTestDistance: 2e7,
      translucencyByDistance: new Cesium.NearFarScalar(500, 1.0, 2000000, 0.0),
    },
  });

  // Set up occluder check if not already running
  if (!occluderListener) {
    const ellipsoid = Cesium.Ellipsoid.WGS84;
    const occluder = new Cesium.EllipsoidalOccluder(ellipsoid, new Cesium.Cartesian3());

    occluderListener = viewer.scene.postRender.addEventListener(() => {
      if (!markerEntity || !markerPosition) return;

      // Update occluder camera position each frame
      occluder.cameraPosition = viewer.camera.position;

      const markerCartesian = markerEntity.position.getValue(viewer.clock.currentTime);
      if (!Cesium.defined(markerCartesian)) return;

      const visible = occluder.isPointVisible(markerCartesian);
      markerEntity.show = visible;
    });
  }
}

/**
 * Flies the camera to the marker position.
 * Does nothing if no marker has been set.
 */
export function flyToMarker() {
  if (!markerPosition || savedAltitude === null) return;

  // Store the camera state so zooming out can return to the pre-marker view.
  hideGoogleTilesForFlight();
  viewer._preLandmarkCameraState = {
    position: viewer.camera.position.clone(),
    direction: viewer.camera.direction.clone(),
    up: viewer.camera.up.clone(),
    right: viewer.camera.right.clone(),
  };
  viewer._isInLandmarkMode = true;

  viewer._isFlyingTo = true;

  const destinationLatitude = placedWithPhotorealisticTiles
    ? markerPosition.latitude - (Math.min(Math.max(savedAltitude * 0.25, 150), 1_000) / Cesium.Ellipsoid.WGS84.maximumRadius)
    : markerPosition.latitude;

  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromRadians(
      markerPosition.longitude,
      destinationLatitude,
      savedAltitude
    ),
    orientation: placedWithPhotorealisticTiles
      ? {
        heading: 0,
        pitch: Cesium.Math.toRadians(-60),
        roll: 0,
      }
      : {
        heading: 0,
        pitch: Cesium.Math.toRadians(-90),
        roll: 0,
      },
    duration: 3.5,
    easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
    complete: () => {
      viewer._isFlyingTo = false;
    },
  });
}

/**
 * Returns true if a marker has been placed.
 */
export function hasMarker() {
  return markerEntity !== null;
}

/**
 * Re-clamps the marker to the most detailed tile surface height.
 * Used when tiles become visible after marker placement.
 */
export function reclampMarker() {
  if (!markerEntity || !markerPosition) return;

  const cartesian = Cesium.Cartesian3.fromRadians(
    markerPosition.longitude,
    markerPosition.latitude,
    markerPosition.height
  );

  viewer.scene.clampToHeightMostDetailed([cartesian])
    .then((clampedPositions) => {
      const clamped = clampedPositions[0];
      if (!Cesium.defined(clamped)) return;

      // Update entity position to clamped tile surface height
      markerEntity.position = new Cesium.ConstantPositionProperty(clamped);
    })
    .catch(() => {
      // clampToHeightMostDetailed unavailable — silently do nothing
    });
}

/**
 * Restores the marker to its original placement position.
 * Used when tiles become hidden after marker placement.
 */
export function restoreMarker() {
  if (!markerEntity || !originalCartesian) return;
  markerEntity.position = new Cesium.ConstantPositionProperty(originalCartesian);
}


