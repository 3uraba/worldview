/**
 * Curated city nodes drawn on the globe. Clicking one flies the camera in.
 */
import * as Cesium from 'cesium';

const NODE = Cesium.Color.fromCssColorString('#e8fbff');
const HALO = Cesium.Color.fromCssColorString('#5fd4ff');

export class CitiesLayer {
  constructor(viewer, cities) {
    this.viewer = viewer;
    this.cities = cities;
    this.halos = viewer.scene.primitives.add(new Cesium.PointPrimitiveCollection());
    this.points = viewer.scene.primitives.add(new Cesium.PointPrimitiveCollection());
    this.labels = viewer.scene.primitives.add(new Cesium.LabelCollection());
    this.haloPoints = [];
    this.occluder = new Cesium.EllipsoidalOccluder(Cesium.Ellipsoid.WGS84, Cesium.Cartesian3.ZERO);
    this.scratch = new Cesium.Cartesian2();

    for (const city of cities) {
      const position = Cesium.Cartesian3.fromDegrees(city.lon, city.lat);
      city.position = position;
      const scale = new Cesium.NearFarScalar(2e5, 1.4, 2.5e7, 0.7);
      this.haloPoints.push(this.halos.add({
        position, pixelSize: 14, color: HALO.withAlpha(0.18), scaleByDistance: scale, id: city,
      }));
      this.points.add({
        position, pixelSize: 4, color: NODE, outlineColor: HALO.withAlpha(0.8), outlineWidth: 1,
        scaleByDistance: scale, id: city,
      });
      this.labels.add({
        position,
        text: city.name.toUpperCase(),
        font: '500 11px "JetBrains Mono", monospace',
        fillColor: NODE.withAlpha(0.85),
        outlineColor: Cesium.Color.BLACK.withAlpha(0.85),
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(9, 0),
        horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 9_000_000),
        translucencyByDistance: new Cesium.NearFarScalar(4e6, 1, 9e6, 0),
        id: city,
      });
    }

    const start = performance.now();
    viewer.scene.preRender.addEventListener(() => {
      const t = (performance.now() - start) / 1000;
      this.haloPoints.forEach((halo, i) => {
        const phase = (t * 0.6 + i * 0.37) % 1;
        halo.pixelSize = 6 + phase * 18;
        halo.color = HALO.withAlpha(0.35 * (1 - phase));
      });
    });
  }

  /**
   * @returns the city under a screen position, or null. Done in screen space against
   * the 20-odd projected nodes, which is far cheaper than a GPU pick on every mouse move.
   */
  pick(screenPosition, radius = 12) {
    const scene = this.viewer.scene;
    this.occluder.cameraPosition = scene.camera.position;
    let best = null;
    let bestDistance = radius;
    for (const city of this.cities) {
      if (!this.occluder.isPointVisible(city.position)) continue;
      const screen = Cesium.SceneTransforms.worldToWindowCoordinates(scene, city.position, this.scratch);
      if (!screen) continue;
      const distance = Math.hypot(screen.x - screenPosition.x, screen.y - screenPosition.y);
      if (distance < bestDistance) {
        best = city;
        bestDistance = distance;
      }
    }
    return best;
  }
}
