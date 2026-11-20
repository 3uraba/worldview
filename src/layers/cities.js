/**
 * City nodes on the globe. Cities with a market are hubs: they breathe while their
 * trading session is open, sit dim while closed, and send out a green or red ripple
 * when their prices move.
 */
import * as Cesium from 'cesium';
import { sessionStatus } from '../data/sessions.js';

const NODE = Cesium.Color.fromCssColorString('#e8fbff');
const HALO = Cesium.Color.WHITE; // white reads against every fill colour
const RING = Cesium.Color.fromCssColorString('#03060b');
const UP = Cesium.Color.fromCssColorString('#3ddc84');
const DOWN = Cesium.Color.fromCssColorString('#ff6b5b');
const RIPPLE_MS = 1800;

export class CitiesLayer {
  constructor(viewer, cities) {
    this.viewer = viewer;
    this.cities = cities;
    this.archive = false; // true while the timeline shows a past year
    this.occluder = new Cesium.EllipsoidalOccluder(Cesium.Ellipsoid.WGS84, Cesium.Cartesian3.ZERO);
    this.scratch = new Cesium.Cartesian2();

    const scene = viewer.scene;
    this.halos = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    this.ripples = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    this.points = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    this.labels = scene.primitives.add(new Cesium.LabelCollection());
    this.state = new Map(); // city -> { halo, ripple, open, rippleStart, rippleColor }

    for (const [i, city] of cities.entries()) {
      // Lift nodes slightly so the ground-clamped country fills never cover them.
      const position = Cesium.Cartesian3.fromDegrees(city.lon, city.lat, 4000);
      city.position = position;
      const scale = new Cesium.NearFarScalar(2e5, 1.4, 2.5e7, 0.9);
      const hub = Boolean(city.market);
      this.points.add({
        position,
        pixelSize: hub ? 6 : 4,
        color: hub ? NODE : NODE.withAlpha(0.75),
        outlineColor: RING.withAlpha(0.85),
        outlineWidth: hub ? 2 : 1.5,
        scaleByDistance: scale,
      });
      this.labels.add({
        position,
        text: city.name.toUpperCase(),
        font: '500 11px "JetBrains Mono", monospace',
        fillColor: NODE.withAlpha(hub ? 0.9 : 0.65),
        outlineColor: Cesium.Color.BLACK.withAlpha(0.85),
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(9, 0),
        horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, hub ? 9_000_000 : 5_000_000),
        translucencyByDistance: new Cesium.NearFarScalar(4e6, 1, 9e6, 0),
      });
      if (!hub) continue;
      this.state.set(city, {
        phase: i * 0.37,
        open: false,
        halo: this.halos.add({ position, pixelSize: 10, color: HALO.withAlpha(0.2), scaleByDistance: scale }),
        ripple: this.ripples.add({ position, pixelSize: 0, color: UP.withAlpha(0), scaleByDistance: scale, show: false }),
        rippleStart: -Infinity,
        rippleColor: UP,
      });
    }

    this.#refreshSessions();
    setInterval(() => this.#refreshSessions(), 30_000);
    viewer.renderLoop.onTick((now, loop) => this.#animate(now, loop));
  }

  get hubs() {
    return [...this.state.keys()];
  }

  setArchive(archive) {
    this.archive = archive;
    this.halosDirty = true;
  }

  /** Flash a hub: direction > 0 green, < 0 red, 0 neutral. */
  ripple(city, direction) {
    const s = this.state.get(city);
    if (!s) return;
    s.rippleStart = performance.now();
    s.rippleColor = direction > 0 ? UP : direction < 0 ? DOWN : HALO;
    this.viewer.renderLoop.request();
  }

  #refreshSessions() {
    for (const [city, s] of this.state) s.open = sessionStatus(city.market.tz).open;
    this.halosDirty = true;
  }

  /** @returns true when it changed something that needs drawing */
  #animate(now, loop) {
    const breathe = !this.archive && !loop.reducedMotion;
    if (loop.reducedMotion !== this.lastReducedMotion) {
      this.lastReducedMotion = loop.reducedMotion;
      this.halosDirty = true;
    }
    // Halos breathe at the ambient rate; ripples (a price just moved) run every frame.
    let changed = false;
    if (loop.ambientDue || this.halosDirty) {
      changed = this.halosDirty || (breathe && [...this.state.values()].some((s) => s.open));
      this.halosDirty = false;
      this.#stepHalos(now / 1000, breathe);
    }
    for (const s of this.state.values()) {
      const progress = (now - s.rippleStart) / RIPPLE_MS;
      const show = progress >= 0 && progress < 1;
      if (!show && !s.ripple.show) continue;
      changed = true;
      s.ripple.show = show;
      if (show) {
        const eased = 1 - (1 - progress) ** 3;
        s.ripple.pixelSize = 8 + eased * 46;
        s.ripple.color = s.rippleColor.withAlpha(0.55 * (1 - progress));
      }
    }
    return changed;
  }

  #stepHalos(t, breathe) {
    for (const s of this.state.values()) {
      if (this.archive) {
        s.halo.pixelSize = 13;
        s.halo.color = HALO.withAlpha(0.22);
      } else if (s.open) {
        // Reduced motion: hold the halo at its mid size instead of breathing.
        const breath = breathe ? 0.5 + 0.5 * Math.sin(t * 2.2 + s.phase * 6) : 0.5;
        s.halo.pixelSize = 12 + breath * 12;
        s.halo.color = HALO.withAlpha(0.25 + breath * 0.3);
      } else {
        s.halo.pixelSize = 11;
        s.halo.color = HALO.withAlpha(0.16);
      }
    }
  }

  /**
   * @returns the city under a screen position, or null. Done in screen space against
   * the projected nodes, which is far cheaper than a GPU pick on every mouse move.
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
