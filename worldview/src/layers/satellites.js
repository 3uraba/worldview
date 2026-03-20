/**
 * WORLDVIEW — Satellites Layer
 * Real-time satellite tracking using CelesTrak TLE data + satellite.js
 */
import * as Cesium from 'cesium';
import * as satellite from 'satellite.js';

const TLE_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle';
const TLE_STATIONS_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle';
const MAX_SATELLITES = 800;

export class SatellitesLayer {
  constructor() {
    this.viewer = null;
    this.dataSource = null;
    this.satellites = [];
    this.entities = [];
    this.animationFrameId = null;
    this.selectedSatellite = null;
    this.orbitEntity = null;
    this.refreshInterval = 300_000; // Refresh TLE every 5 minutes
    this.visible = true;
    this.minAltitudeKmFilter = 100;
  }

  createSatelliteIcon() {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 48, 48);

    // Core
    ctx.beginPath();
    ctx.arc(24, 24, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#00e5ff';
    ctx.strokeStyle = '#a7f9ff';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    // Orbit ring
    ctx.beginPath();
    ctx.ellipse(24, 24, 18, 14, Math.PI / 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glow
    ctx.beginPath();
    ctx.arc(24, 24, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    return canvas.toDataURL('image/png');
  }

  async init(viewer) {
    this.viewer = viewer;
    this.dataSource = new Cesium.CustomDataSource('satellites');
    viewer.dataSources.add(this.dataSource);

    await this.fetchAndParse();
    this.startAnimation();
  }

  async fetchAndParse() {
    try {
      // Try active satellites first, fall back to stations
      let tleText;
      try {
        const resp = await fetch(TLE_STATIONS_URL);
        if (!resp.ok) throw new Error('stations fetch failed');
        tleText = await resp.text();
      } catch {
        // If CelesTrak is blocked by CORS, use a well-known subset
        console.warn('[Satellites] CelesTrak fetch failed, using generated data');
        this.generateSimulatedSatellites();
        return;
      }

      const lines = tleText.trim().split('\n').map(l => l.trim()).filter(l => l);
      this.satellites = [];

      for (let i = 0; i < lines.length - 2 && this.satellites.length < MAX_SATELLITES; i += 3) {
        try {
          const name = lines[i];
          const tleLine1 = lines[i + 1];
          const tleLine2 = lines[i + 2];

          if (!tleLine1.startsWith('1 ') || !tleLine2.startsWith('2 ')) continue;

          const satrec = satellite.twoline2satrec(tleLine1, tleLine2);
          if (!satrec || satrec.error) continue;

          this.satellites.push({
            name: name.trim(),
            satrec,
            noradId: tleLine1.substring(2, 7).trim(),
          });
        } catch {
          continue;
        }
      }

      if (this.satellites.length === 0) {
        this.generateSimulatedSatellites();
      }

      console.log(`[Satellites] Loaded ${this.satellites.length} satellites`);
    } catch (err) {
      console.warn('[Satellites] Fetch error, using simulated data:', err);
      this.generateSimulatedSatellites();
    }
  }

  generateSimulatedSatellites() {
    // Generate realistic satellite positions for demo when TLE fetch fails
    this.satellites = [];
    const names = [
      'ISS (ZARYA)', 'NOAA 19', 'GOES 16', 'GOES 17', 'STARLINK-1234',
      'STARLINK-2345', 'STARLINK-3456', 'TERRA', 'AQUA', 'LANDSAT 9',
      'SENTINEL-2A', 'WORLDVIEW-3', 'COSMOS 2251', 'MOLNIYA 1-91',
      'GPS BIIR-2', 'GPS BIIR-3', 'GLONASS', 'BEIDOU-3', 'GALILEO-SAT',
    ];

    for (let i = 0; i < 400; i++) {
      const name = i < names.length ? names[i] : `SAT-${10000 + i}`;
      // Create random orbital parameters
      const inclination = Math.random() * 120; // degrees
      const altitude = 200 + Math.random() * 35000; // km
      const phase = Math.random() * 360;
      const raan = Math.random() * 360;
      const period = 2 * Math.PI * Math.sqrt(Math.pow((6371 + altitude), 3) / 398600.4418); // seconds

      this.satellites.push({
        name,
        noradId: String(10000 + i),
        simulated: true,
        inclination: inclination * Math.PI / 180,
        altitude: altitude * 1000, // meters
        phase: phase * Math.PI / 180,
        raan: raan * Math.PI / 180,
        period,
      });
    }
  }

  startAnimation() {
    const updatePositions = () => {
      if (!this.visible) {
        this.animationFrameId = requestAnimationFrame(updatePositions);
        return;
      }

      const now = new Date();
      const entities = this.dataSource.entities;

      // Create entities on first frame
      if (entities.values.length === 0) {
        const icon = this.createSatelliteIcon();
        for (const sat of this.satellites) {
          const pos = this.computePosition(sat, now);
          if (!pos) continue;

          const entity = entities.add({
            name: sat.name,
            position: Cesium.Cartesian3.fromDegrees(pos.lon, pos.lat, pos.alt),
            billboard: {
              image: icon,
              width: 22,
              height: 22,
              color: Cesium.Color.fromCssColorString('#00e5ff').withAlpha(0.9),
              scaleByDistance: new Cesium.NearFarScalar(1e5, 0.8, 5e7, 0.1),
            },
            properties: {
              layerType: 'satellite',
              noradId: sat.noradId,
              altitude: pos.alt,
              velocity: pos.velocity || 0,
              satelliteName: sat.name,
            },
          });

          entity.show = pos.alt / 1000 >= this.minAltitudeKmFilter;
          this.entities.push(entity);
        }
      } else {
        // Update existing positions
        for (let i = 0; i < this.satellites.length && i < this.entities.length; i++) {
          const pos = this.computePosition(this.satellites[i], now);
          if (!pos) continue;
          this.entities[i].position = Cesium.Cartesian3.fromDegrees(pos.lon, pos.lat, pos.alt);
          this.entities[i].show = pos.alt / 1000 >= this.minAltitudeKmFilter;
        }
      }

      this.animationFrameId = requestAnimationFrame(updatePositions);
    };

    this.animationFrameId = requestAnimationFrame(updatePositions);
  }

  computePosition(sat, date) {
    if (sat.simulated) {
      // Simple circular orbit simulation
      const t = date.getTime() / 1000;
      const angle = sat.phase + (2 * Math.PI * t / sat.period);

      const lat = Math.asin(Math.sin(sat.inclination) * Math.sin(angle)) * 180 / Math.PI;
      const lon = ((sat.raan * 180 / Math.PI + Math.atan2(
        Math.cos(sat.inclination) * Math.sin(angle),
        Math.cos(angle)
      ) * 180 / Math.PI) % 360 + 360) % 360 - 180;

      return { lat, lon, alt: sat.altitude, velocity: 7500 };
    }

    try {
      const gmst = satellite.gstime(date);
      const posVel = satellite.propagate(sat.satrec, date);

      if (!posVel.position || typeof posVel.position === 'boolean') return null;

      const geo = satellite.eciToGeodetic(posVel.position, gmst);

      const lon = satellite.degreesLong(geo.longitude);
      const lat = satellite.degreesLat(geo.latitude);
      const alt = geo.height * 1000; // km to m

      let velocity = 0;
      if (posVel.velocity) {
        velocity = Math.sqrt(
          posVel.velocity.x ** 2 +
          posVel.velocity.y ** 2 +
          posVel.velocity.z ** 2
        );
      }

      if (isNaN(lat) || isNaN(lon) || isNaN(alt)) return null;

      return { lat, lon, alt, velocity };
    } catch {
      return null;
    }
  }

  clearTrajectory() {
    if (this.orbitEntity) {
      this.dataSource.entities.remove(this.orbitEntity);
      this.orbitEntity = null;
    }
    this.selectedSatellite = null;
    for (const e of this.entities) {
      if (e.billboard) {
        e.billboard.scale = 1.0;
      }
    }
  }

  selectSatellite(name) {
    const sat = this.satellites.find(s => s.name === name || s.noradId === name);
    if (!sat) {
      console.warn('[Satellites] Satellite selection failed: not found', name);
      return;
    }

    this.selectedSatellite = sat;
    this.clearTrajectory();
    const pathPoints = this.generateOrbitPath(sat);
    if (pathPoints.length <= 1) return;

    this.orbitEntity = this.dataSource.entities.add({
      name: `${sat.name} Orbit`,
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights([].concat(...pathPoints.map(p => [p.lon, p.lat, p.alt]))),
        width: 3,
        material: new Cesium.PolylineGlowMaterialProperty({
          glowPower: 0.25,
          color: Cesium.Color.CYAN,
        }),
        clampToGround: false,
      },
    });

    const selectedEntity = this.entities.find(e => e.name === sat.name || e.properties?.satelliteName?.getValue() === sat.name);
    if (selectedEntity && selectedEntity.billboard) {
      selectedEntity.billboard.scale = 1.6;
      selectedEntity.billboard.color = Cesium.Color.LIME;
    }
  }

  generateOrbitPath(sat) {
    const positions = [];
    const now = new Date();
    const steps = 80;
    const stepMs = 90_000; // 1.5 mins

    for (let i = 0; i <= steps; i++) {
      const sample = new Date(now.getTime() + i * stepMs);
      const pos = this.computePosition(sat, sample);
      if (!pos) continue;
      positions.push(pos);
    }

    return positions;
  }

  async update() {
    await this.fetchAndParse();
  }

  setVisible(visible) {
    this.visible = visible;
    this.dataSource.show = visible;
  }

  setOpacity(opacity) {
    for (const entity of this.entities) {
      if (entity.billboard) {
        entity.billboard.color = Cesium.Color.fromCssColorString('#00e5ff').withAlpha(opacity * 0.9);
      }
    }
  }

  setAltitudeFilter(minKm) {
    this.minAltitudeKmFilter = minKm;
    for (const entity of this.entities) {
      if (entity && entity.position) {
        const alt = entity.position.getValue ? entity.position.getValue().z : null;
        if (alt != null) {
          entity.show = alt / 1000 >= this.minAltitudeKmFilter;
        }
      }
    }
  }

  getCount() {
    return this.entities.filter(e => e.show !== false).length;
  }

  getInfoForEntity(entity) {
    if (!entity || !entity.properties) return null;
    const props = entity.properties;
    return {
      type: 'SATELLITE',
      name: entity.name,
      noradId: props.noradId?.getValue() || 'N/A',
      altitude: props.altitude?.getValue() ? `${(props.altitude.getValue() / 1000).toFixed(1)} km` : 'N/A',
      velocity: props.velocity?.getValue() ? `${(props.velocity.getValue()).toFixed(1)} km/s` : 'N/A',
    };
  }

  destroy() {
    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
    this.clearTrajectory();
    if (this.viewer && this.dataSource) {
      this.viewer.dataSources.remove(this.dataSource);
    }
  }
}
