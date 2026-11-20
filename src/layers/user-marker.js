/**
 * A single user-placed marker. Double-click places it; the director flies back to it.
 */
import * as Cesium from 'cesium';
import { formatLatLon } from '../ui/format.js';

const COLOR = Cesium.Color.fromCssColorString('#ffcf7a');
// Hovered: white and a touch larger, so it's clear a click will fly there.
const HOVER_COLOR = Cesium.Color.WHITE;
const HIT_RADIUS_PX = 14;

export class UserMarker {
  constructor(viewer) {
    this.viewer = viewer;
    this.entity = null;
    this.hovered = false;
    this.scratch = new Cesium.Cartesian2();
    this.placement = null; // { lon, lat, cartesian, cameraAltitude, onTiles }
    this.occluder = new Cesium.EllipsoidalOccluder(Cesium.Ellipsoid.WGS84, Cesium.Cartesian3.ZERO);

    viewer.scene.postRender.addEventListener(() => {
      if (!this.entity) return;
      this.occluder.cameraPosition = viewer.camera.position;
      // Hide the marker when it is on the far side of the planet.
      this.entity.show = this.occluder.isPointVisible(this.placement.cartesian);
    });
  }

  get placed() {
    return this.placement !== null;
  }

  place(cartesian, { onTiles = false } = {}) {
    const carto = Cesium.Cartographic.fromCartesian(cartesian);
    this.placement = {
      lon: Cesium.Math.toDegrees(carto.longitude),
      lat: Cesium.Math.toDegrees(carto.latitude),
      cartesian: cartesian.clone(),
      cameraAltitude: this.viewer.camera.positionCartographic.height,
      onTiles,
    };

    if (this.entity) this.viewer.entities.remove(this.entity);
    this.hovered = false;
    this.entity = this.viewer.entities.add({
      position: cartesian,
      point: {
        pixelSize: 7,
        color: COLOR,
        outlineColor: Cesium.Color.BLACK.withAlpha(0.7),
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: `◆ ${formatLatLon(this.placement.lat, this.placement.lon, 4)}`,
        font: '500 11px "JetBrains Mono", monospace',
        fillColor: COLOR,
        outlineColor: Cesium.Color.BLACK.withAlpha(0.9),
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        pixelOffset: new Cesium.Cartesian2(0, -12),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        translucencyByDistance: new Cesium.NearFarScalar(5e5, 1, 6e6, 0),
      },
    });
  }

  /** @returns true if a screen position is on the marker's dot or its coordinate label */
  hitTest(screenPosition) {
    if (!this.entity?.show) return false;
    const position = this.entity.position.getValue(Cesium.JulianDate.now()) ?? this.placement.cartesian;
    const screen = Cesium.SceneTransforms.worldToWindowCoordinates(this.viewer.scene, position, this.scratch);
    if (!screen) return false;
    const dx = screenPosition.x - screen.x;
    const dy = screenPosition.y - screen.y;
    const onDot = Math.hypot(dx, dy) <= HIT_RADIUS_PX;
    const onLabel = Math.abs(dx) <= 80 && dy >= -28 && dy <= -6; // label sits 12 px above, centred
    return onDot || onLabel;
  }

  setHovered(hovered) {
    if (!this.entity || this.hovered === hovered) return;
    this.hovered = hovered;
    const color = hovered ? HOVER_COLOR : COLOR;
    this.entity.point.color = color;
    this.entity.point.pixelSize = hovered ? 10 : 7;
    this.entity.label.fillColor = color;
    this.viewer.scene.requestRender();
  }

  /** Snap the marker onto the photorealistic tile surface, or back to the ellipsoid. */
  async setSurface(onTiles) {
    if (!this.entity) return;
    if (!onTiles) {
      this.entity.position = new Cesium.ConstantPositionProperty(this.placement.cartesian);
      return;
    }
    try {
      const [clamped] = await this.viewer.scene.clampToHeightMostDetailed([this.placement.cartesian.clone()]);
      if (clamped && this.entity) this.entity.position = new Cesium.ConstantPositionProperty(clamped);
    } catch {
      // Tiles not ready for clamping; keep the ellipsoid position.
    }
  }
}
