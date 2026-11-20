/**
 * Country choropleth: filled polygons coloured by the active metric, thin borders,
 * hover highlight and selection outlines. Hit testing is done in lon/lat space so
 * hover stays cheap (no GPU pick pass per mouse move).
 */
import * as Cesium from 'cesium';

const BORDER_COLOR = Cesium.Color.fromCssColorString('#8fd8ff').withAlpha(0.22);
const SELECT_COLORS = {
  a: Cesium.Color.fromCssColorString('#e8fbff'),
  b: Cesium.Color.fromCssColorString('#ffcf7a'),
};
const FILL_ALPHA = 0.66;
// Hover raises opacity only slightly and never tints, so the hovered colour still matches the legend.
const HOVER_ALPHA = 0.8;
// War hatching: red stripes of roughly the same width on every country.
const WAR_STRIPE = Cesium.Color.fromCssColorString('#ff4d3d').withAlpha(0.42);
const WAR_STRIPES_PER_DEGREE = 2.2;
// Fill fades out as the camera descends so city-level imagery stays readable.
const FADE_START_METRES = 2_500_000;
const FADE_END_METRES = 300_000;
const TWEEN_MS = 650;

export class CountriesLayer {
  constructor(viewer) {
    this.viewer = viewer;
    this.countries = new Map(); // iso3 -> { iso3, name, continent, label, polygons, bbox, instanceIds }
    this.colors = new Map(); // iso3 -> Cesium.Color currently shown (null = no fill)
    this.tween = null; // { start, from: Map, to: Map }
    this.fill = null;
    this.hovered = null;
    this.selection = { a: null, b: null };
    this.selectionPrimitives = { a: null, b: null };
    this.altitudeAlpha = 1;
    this.war = new Set();
    this.warPrimitives = new Map(); // iso3 -> GroundPrimitive, created on first use
  }

  async load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Country boundaries returned ${response.status}`);
    const geojson = await response.json();

    const fillInstances = [];
    const borderInstances = [];

    for (const feature of geojson.features) {
      const { name, iso3, continent, label } = feature.properties;
      // Several Natural Earth features can share a code (e.g. overseas territories).
      const country = this.countries.get(iso3) || {
        iso3, name, continent, label, polygons: [], bbox: [180, 90, -180, -90], instanceIds: [],
      };
      if (!this.countries.has(iso3)) this.countries.set(iso3, country);

      for (const rings of feature.geometry.coordinates) {
        const outer = rings[0];
        const polygonBox = bboxOf(outer);
        country.polygons.push({ rings, bbox: polygonBox });
        expand(country.bbox, polygonBox);

        const id = `${iso3}#${country.instanceIds.length}`;
        country.instanceIds.push(id);
        fillInstances.push(new Cesium.GeometryInstance({
          id,
          geometry: new Cesium.PolygonGeometry({
            polygonHierarchy: new Cesium.PolygonHierarchy(
              toPositions(outer),
              rings.slice(1).map((hole) => new Cesium.PolygonHierarchy(toPositions(hole))),
            ),
            arcType: Cesium.ArcType.RHUMB,
          }),
          attributes: {
            color: Cesium.ColorGeometryInstanceAttribute.fromColor(Cesium.Color.TRANSPARENT),
          },
        }));
        for (const ring of rings) borderInstances.push(lineInstance(ring, BORDER_COLOR));
      }
    }

    this.fill = this.viewer.scene.groundPrimitives.add(new Cesium.GroundPrimitive({
      geometryInstances: fillInstances,
      appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: true }),
      classificationType: Cesium.ClassificationType.TERRAIN,
      asynchronous: true,
      releaseGeometryInstances: true,
    }));
    this.viewer.scene.groundPrimitives.add(new Cesium.GroundPolylinePrimitive({
      geometryInstances: borderInstances,
      appearance: new Cesium.PolylineColorAppearance(),
      classificationType: Cesium.ClassificationType.TERRAIN,
    }));

    for (const country of this.countries.values()) country.frameBox = frameBoxOf(country);

    this.viewer.scene.postRender.addEventListener(() => this.#updateAltitudeFade());
    this.viewer.scene.preRender.addEventListener(() => this.#stepTween());
    await waitForReady(this.viewer.scene, this.fill);
    this.#applyColors();
    return this;
  }

  get(iso3) {
    return this.countries.get(iso3) || null;
  }

  /**
   * @param colorFor (iso3) => css colour or null
   * @param animate  blend from the current colours instead of switching instantly
   */
  setColors(colorFor, { animate = true } = {}) {
    const to = new Map();
    for (const iso3 of this.countries.keys()) {
      const css = colorFor(iso3);
      to.set(iso3, css ? Cesium.Color.fromCssColorString(css) : null);
    }
    if (!animate || this.colors.size === 0) {
      this.tween = null;
      this.colors = to;
      this.#applyColors();
      return;
    }
    this.tween = { start: performance.now(), from: new Map(this.colors), to };
  }

  #stepTween() {
    if (!this.tween) return;
    const { start, from, to } = this.tween;
    const raw = Math.min(1, (performance.now() - start) / TWEEN_MS);
    const t = raw < 0.5 ? 2 * raw * raw : 1 - (-2 * raw + 2) ** 2 / 2; // ease in-out
    for (const [iso3, target] of to) {
      const origin = from.get(iso3);
      if (raw === 1 || !origin || !target) this.colors.set(iso3, target);
      else this.colors.set(iso3, Cesium.Color.lerp(origin, target, t, new Cesium.Color()));
    }
    if (raw === 1) this.tween = null;
    this.#applyColors();
  }

  setHovered(iso3) {
    if (this.hovered === iso3) return;
    const previous = this.hovered;
    this.hovered = iso3;
    if (previous) this.#applyCountry(previous);
    if (iso3) this.#applyCountry(iso3);
  }

  /** Outline a country in slot 'a' or 'b'; pass null to clear the slot. */
  setSelected(slot, iso3) {
    if (this.selection[slot] === iso3) return;
    this.selection[slot] = iso3;
    const primitives = this.viewer.scene.groundPrimitives;
    if (this.selectionPrimitives[slot]) primitives.remove(this.selectionPrimitives[slot]);
    this.selectionPrimitives[slot] = null;

    const country = iso3 && this.get(iso3);
    if (!country) return;
    const instances = country.polygons.map(({ rings }) => lineInstance(rings[0], SELECT_COLORS[slot], 3));
    this.selectionPrimitives[slot] = primitives.add(new Cesium.GroundPolylinePrimitive({
      geometryInstances: instances,
      appearance: new Cesium.PolylineColorAppearance(),
      classificationType: Cesium.ClassificationType.TERRAIN,
    }));
  }

  /** Hatch the given countries as at war. Primitives are built once per country and toggled after. */
  setWar(iso3s) {
    this.war = new Set(iso3s);
    for (const iso3 of this.war) {
      if (!this.warPrimitives.has(iso3) && this.countries.has(iso3)) {
        this.warPrimitives.set(iso3, this.viewer.scene.groundPrimitives.add(warPrimitive(this.countries.get(iso3))));
      }
    }
    this.#applyWar();
  }

  #applyWar() {
    for (const [iso3, primitive] of this.warPrimitives) {
      primitive.show = this.war.has(iso3) && this.altitudeAlpha > 0.3;
    }
  }

  /** @returns country at a lon/lat, or null */
  countryAt(lon, lat) {
    for (const country of this.countries.values()) {
      if (!inBox(country.bbox, lon, lat)) continue;
      for (const polygon of country.polygons) {
        if (inBox(polygon.bbox, lon, lat) && pointInPolygon(lon, lat, polygon.rings)) return country;
      }
    }
    return null;
  }

  #updateAltitudeFade() {
    const height = this.viewer.camera.positionCartographic.height;
    const t = Cesium.Math.clamp((height - FADE_END_METRES) / (FADE_START_METRES - FADE_END_METRES), 0, 1);
    const alpha = Math.round(t * 20) / 20; // quantised so we only re-colour on real change
    if (alpha === this.altitudeAlpha) return;
    this.altitudeAlpha = alpha;
    this.fill.show = alpha > 0;
    this.#applyColors();
    this.#applyWar();
  }

  #applyColors() {
    if (!this.fill?.ready) return;
    for (const iso3 of this.countries.keys()) this.#applyCountry(iso3);
  }

  #applyCountry(iso3) {
    if (!this.fill?.ready) return;
    const country = this.countries.get(iso3);
    const base = this.colors.get(iso3);
    let color = base ?? Cesium.Color.TRANSPARENT;
    const hovered = this.hovered === iso3;
    color = color.withAlpha((hovered ? HOVER_ALPHA : FILL_ALPHA) * this.altitudeAlpha * (base ? 1 : 0));
    const value = Cesium.ColorGeometryInstanceAttribute.toValue(color);
    for (const id of country.instanceIds) {
      const attributes = this.fill.getGeometryInstanceAttributes(id);
      if (attributes) attributes.color = value;
    }
  }
}

function warPrimitive(country) {
  const [west, south, east, north] = country.frameBox;
  const repeat = Cesium.Math.clamp(Math.max(east - west, north - south) * WAR_STRIPES_PER_DEGREE, 6, 160);
  return new Cesium.GroundPrimitive({
    geometryInstances: country.polygons.map(({ rings }) => new Cesium.GeometryInstance({
      geometry: new Cesium.PolygonGeometry({
        polygonHierarchy: new Cesium.PolygonHierarchy(
          toPositions(rings[0]),
          rings.slice(1).map((hole) => new Cesium.PolygonHierarchy(toPositions(hole))),
        ),
        arcType: Cesium.ArcType.RHUMB,
        vertexFormat: Cesium.MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat,
      }),
    })),
    appearance: new Cesium.MaterialAppearance({
      material: Cesium.Material.fromType('Stripe', {
        horizontal: false,
        evenColor: WAR_STRIPE,
        oddColor: Cesium.Color.TRANSPARENT,
        repeat,
      }),
      translucent: true,
      flat: true,
    }),
    classificationType: Cesium.ClassificationType.TERRAIN,
    asynchronous: true,
  });
}

function toPositions(ring) {
  return Cesium.Cartesian3.fromDegreesArray(ring.flat());
}

function lineInstance(ring, color, width = 1) {
  return new Cesium.GeometryInstance({
    geometry: new Cesium.GroundPolylineGeometry({ positions: toPositions(ring), width }),
    attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(color) },
  });
}

function waitForReady(scene, primitive) {
  return new Promise((resolve) => {
    const remove = scene.postRender.addEventListener(() => {
      if (primitive.ready) {
        remove();
        resolve();
      }
    });
  });
}

/**
 * The box to frame when focusing a country. Countries with far-flung territory
 * (Russia across the antimeridian, France with French Guiana) frame their largest landmass.
 */
function frameBoxOf(country) {
  const [west, , east] = country.bbox;
  if (east - west < 90) return country.bbox;
  const area = ([w, s, e, n]) => (e - w) * (n - s);
  return country.polygons.reduce((best, p) => (area(p.bbox) > area(best) ? p.bbox : best), country.polygons[0].bbox);
}

function bboxOf(ring) {
  const box = [180, 90, -180, -90];
  for (const [lon, lat] of ring) {
    if (lon < box[0]) box[0] = lon;
    if (lat < box[1]) box[1] = lat;
    if (lon > box[2]) box[2] = lon;
    if (lat > box[3]) box[3] = lat;
  }
  return box;
}

function expand(box, other) {
  box[0] = Math.min(box[0], other[0]);
  box[1] = Math.min(box[1], other[1]);
  box[2] = Math.max(box[2], other[2]);
  box[3] = Math.max(box[3], other[3]);
}

function inBox([west, south, east, north], lon, lat) {
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

function pointInPolygon(lon, lat, rings) {
  if (!pointInRing(lon, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(lon, lat, rings[i])) return false;
  return true;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
