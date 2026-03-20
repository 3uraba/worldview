/**
 * WORLDVIEW — Earthquakes Layer
 * Real-time seismic data from USGS Earthquake API
 */
import * as Cesium from 'cesium';

const USGS_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson';

export class EarthquakesLayer {
  constructor() {
    this.viewer = null;
    this.dataSource = null;
    this.earthquakes = [];
    this.entities = [];
    this.refreshInterval = 60_000; // Refresh every 60s
    this.visible = true;
    this.opacity = 1;
    this.animationFrameId = null;
  }

  async init(viewer) {
    this.viewer = viewer;
    this.dataSource = new Cesium.CustomDataSource('earthquakes');
    viewer.dataSources.add(this.dataSource);
    await this.fetchEarthquakes();
    this.startPulseAnimation();
  }

  async fetchEarthquakes() {
    try {
      const resp = await fetch(USGS_URL);
      if (!resp.ok) throw new Error(`USGS returned ${resp.status}`);
      const data = await resp.json();

      this.earthquakes = data.features
        .filter(f => f.geometry && f.geometry.coordinates)
        .slice(0, 500)
        .map(f => ({
          id: f.id,
          magnitude: f.properties.mag || 0,
          place: f.properties.place || 'Unknown',
          time: f.properties.time,
          depth: f.geometry.coordinates[2],
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          type: f.properties.type,
          tsunami: f.properties.tsunami,
        }));

      this.updateEntities();
      console.log(`[Earthquakes] Loaded ${this.earthquakes.length} events`);
    } catch (err) {
      console.warn('[Earthquakes] USGS fetch failed, generating simulated data:', err.message);
      this.generateSimulated();
      this.updateEntities();
    }
  }

  generateSimulated() {
    // Simulate earthquakes along tectonic plate boundaries
    const zones = [
      // Ring of Fire
      { lat: 35, lon: 139, spread: 10, count: 15 },  // Japan
      { lat: -5, lon: 120, spread: 15, count: 12 },   // Indonesia
      { lat: 15, lon: 121, spread: 8, count: 10 },    // Philippines
      { lat: -33, lon: -71, spread: 12, count: 10 },  // Chile
      { lat: 18, lon: -101, spread: 10, count: 8 },   // Mexico
      { lat: 61, lon: -150, spread: 8, count: 6 },    // Alaska
      { lat: -42, lon: 174, spread: 6, count: 8 },    // New Zealand
      // Mediterranean
      { lat: 37, lon: 22, spread: 10, count: 8 },     // Greece/Turkey
      { lat: 42, lon: 13, spread: 8, count: 5 },      // Italy
      // Mid-Atlantic Ridge
      { lat: 64, lon: -18, spread: 5, count: 6 },     // Iceland
      // Himalayas
      { lat: 28, lon: 85, spread: 10, count: 7 },     // Nepal region
      // East Africa Rift
      { lat: -2, lon: 37, spread: 8, count: 5 },      // Kenya/Tanzania
    ];

    this.earthquakes = [];
    for (const zone of zones) {
      for (let i = 0; i < zone.count; i++) {
        this.earthquakes.push({
          id: `sim-eq-${this.earthquakes.length}`,
          magnitude: 1 + Math.random() * 5.5,
          place: `Near ${zone.lat > 0 ? 'N' : 'S'}${Math.abs(zone.lat).toFixed(0)}, ${zone.lon > 0 ? 'E' : 'W'}${Math.abs(zone.lon).toFixed(0)}`,
          time: Date.now() - Math.random() * 86400000,
          depth: 5 + Math.random() * 100,
          lat: zone.lat + (Math.random() - 0.5) * zone.spread,
          lon: zone.lon + (Math.random() - 0.5) * zone.spread,
          type: 'earthquake',
          tsunami: 0,
        });
      }
    }
  }

  updateEntities() {
    const entities = this.dataSource.entities;
    entities.removeAll();
    this.entities = [];

    for (const eq of this.earthquakes) {
      const mag = Math.max(eq.magnitude, 0.5);
      const color = this.magnitudeToColor(mag);
      const radius = this.magnitudeToRadius(mag);

      const entity = entities.add({
        name: eq.place,
        position: Cesium.Cartesian3.fromDegrees(eq.lon, eq.lat, 0),
        ellipse: {
          semiMajorAxis: radius,
          semiMinorAxis: radius,
          material: color.withAlpha(this.opacity * 0.4),
          outline: true,
          outlineColor: color.withAlpha(this.opacity * 0.8),
          outlineWidth: 1,
          height: 0,
          classificationType: Cesium.ClassificationType.BOTH,
        },
        point: {
          pixelSize: Math.max(3, mag * 1.5),
          color: color.withAlpha(this.opacity * 0.9),
          outlineColor: color.withAlpha(this.opacity * 0.3),
          outlineWidth: mag > 4 ? 4 : 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(1e4, 2, 5e7, 0.5),
        },
        properties: {
          layerType: 'earthquake',
          magnitude: eq.magnitude,
          depth: eq.depth,
          time: eq.time,
          place: eq.place,
          tsunami: eq.tsunami,
        },
      });

      this.entities.push({ entity, magnitude: mag, baseColor: color });
    }
  }

  magnitudeToColor(mag) {
    if (mag >= 6) return Cesium.Color.fromCssColorString('#ff1744');
    if (mag >= 5) return Cesium.Color.fromCssColorString('#ff6d00');
    if (mag >= 4) return Cesium.Color.fromCssColorString('#ffab00');
    if (mag >= 3) return Cesium.Color.fromCssColorString('#ffd600');
    if (mag >= 2) return Cesium.Color.fromCssColorString('#aeea00');
    return Cesium.Color.fromCssColorString('#69f0ae');
  }

  magnitudeToRadius(mag) {
    // Visual radius on globe surface in meters
    return Math.pow(2, mag) * 3000;
  }

  startPulseAnimation() {
    let phase = 0;
    const animate = () => {
      if (this.visible) {
        phase += 0.03;
        const pulse = 0.6 + 0.4 * Math.sin(phase);

        for (const { entity, magnitude, baseColor } of this.entities) {
          if (entity.ellipse && magnitude > 3) {
            const scale = 1 + 0.3 * Math.sin(phase * (magnitude / 3));
            entity.ellipse.semiMajorAxis = this.magnitudeToRadius(magnitude) * scale;
            entity.ellipse.semiMinorAxis = this.magnitudeToRadius(magnitude) * scale;
          }
        }
      }
      this.animationFrameId = requestAnimationFrame(animate);
    };
    this.animationFrameId = requestAnimationFrame(animate);
  }

  async update() {
    await this.fetchEarthquakes();
  }

  setVisible(visible) {
    this.visible = visible;
    this.dataSource.show = visible;
  }

  setOpacity(opacity) {
    this.opacity = opacity;
    for (const { entity, baseColor } of this.entities) {
      if (entity.point) {
        entity.point.color = baseColor.withAlpha(opacity * 0.9);
      }
      if (entity.ellipse) {
        entity.ellipse.material = baseColor.withAlpha(opacity * 0.4);
        entity.ellipse.outlineColor = baseColor.withAlpha(opacity * 0.8);
      }
    }
  }

  getCount() {
    return this.earthquakes.length;
  }

  getInfoForEntity(entity) {
    if (!entity || !entity.properties) return null;
    const p = entity.properties;
    const time = p.time?.getValue();
    return {
      type: 'EARTHQUAKE',
      location: p.place?.getValue() || 'Unknown',
      magnitude: p.magnitude?.getValue()?.toFixed(1) || 'N/A',
      depth: p.depth?.getValue() ? `${p.depth.getValue().toFixed(1)} km` : 'N/A',
      time: time ? new Date(time).toUTCString() : 'N/A',
      tsunami: p.tsunami?.getValue() ? 'YES ⚠' : 'No',
    };
  }

  destroy() {
    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
    if (this.viewer && this.dataSource) {
      this.viewer.dataSources.remove(this.dataSource);
    }
  }
}
