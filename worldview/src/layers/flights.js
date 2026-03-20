/**
 * WORLDVIEW — Flights Layer
 * Real-time flight tracking using OpenSky Network API
 */
import * as Cesium from 'cesium';

const OPENSKY_URL = 'https://opensky-network.org/api/states/all';
const REFRESH_INTERVAL = 15_000; // 15 seconds

export class FlightsLayer {
  constructor() {
    this.viewer = null;
    this.dataSource = null;
    this.flights = [];
    this.entities = [];
    this.refreshInterval = REFRESH_INTERVAL;
    this.visible = true;
    this.opacity = 1;
    this.minAltitudeFilter = 0;
    this.showMilitaryOnly = false;
  }

  createPlaneIcon() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    // Transparent background
    ctx.clearRect(0, 0, 64, 64);

    // Fuselage
    ctx.fillStyle = '#ffecb3';
    ctx.strokeStyle = '#ffab00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 34);
    ctx.lineTo(46, 34);
    ctx.quadraticCurveTo(52, 34, 54, 28);
    ctx.quadraticCurveTo(56, 20, 46, 20);
    ctx.lineTo(18, 20);
    ctx.quadraticCurveTo(10, 20, 10, 26);
    ctx.quadraticCurveTo(10, 34, 18, 34);
    ctx.fill();
    ctx.stroke();

    // Wings
    ctx.beginPath();
    ctx.moveTo(14, 30);
    ctx.lineTo(2, 24);
    ctx.lineTo(2, 40);
    ctx.lineTo(14, 34);
    ctx.moveTo(50, 30);
    ctx.lineTo(62, 24);
    ctx.lineTo(62, 40);
    ctx.lineTo(50, 34);
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.fill();

    // Tail
    ctx.beginPath();
    ctx.moveTo(26, 18);
    ctx.lineTo(26, 10);
    ctx.lineTo(30, 16);
    ctx.closePath();
    ctx.fillStyle = '#ffab00';
    ctx.fill();

    return canvas.toDataURL('image/png');
  }

  isMilitaryFlight(callsign, country) {
    const lower = (callsign || '').toLowerCase();
    const militaryWords = ['mil', 'usaf', 'raf', 'rtaf', 'navy', 'air force', 'army', 'force', 'baf', 'nato', 'airbus'];
    const keywords = ['mil', 'usaf', 'amc', 'nir', 'nwl', 'airforce', 'air force', 'navy', 'marine'];
    if (lower.match(/\b(mil|usaf|raf|rtaf|navy|army|airforce|amc|nato|cia|faa)\b/)) return true;
    if (country && country.toLowerCase().includes('united states') && /^[a-z0-9]{6,}$/i.test(callsign)) return false;
    if (/(usaf|mc-?|af|c-?17|f-?16|f-?35|b-?52|e-?3)/i.test(callsign)) return true;
    return false;
  }

  async init(viewer) {
    this.viewer = viewer;
    this.dataSource = new Cesium.CustomDataSource('flights');
    viewer.dataSources.add(this.dataSource);
    await this.fetchFlights();
  }

  async fetchFlights() {
    try {
      const resp = await fetch(OPENSKY_URL);
      if (!resp.ok) throw new Error(`OpenSky returned ${resp.status}`);
      const data = await resp.json();

      if (data.states) {
        this.flights = data.states
          .filter(s => s[5] != null && s[6] != null) // must have lon/lat
          .slice(0, 2000) // limit for performance
          .map(s => {
            const callsign = (s[1] || '').trim();
            return {
              icao24: s[0],
              callsign,
              originCountry: s[2],
              lon: s[5],
              lat: s[6],
              altitude: s[7] || s[13] || 10000, // baro_altitude or geo_altitude
              velocity: s[9] || 0,
              heading: s[10] || 0,
              verticalRate: s[11] || 0,
              onGround: s[8],
              isMilitary: this.isMilitaryFlight(callsign, s[2]),
            };
          })
          .filter(f => !f.onGround && f.altitude >= this.minAltitudeFilter);

        this.updateEntities();
        console.log(`[Flights] Loaded ${this.flights.length} active flights`);
      }
    } catch (err) {
      console.warn('[Flights] OpenSky fetch failed, generating simulated flights:', err.message);
      this.generateSimulatedFlights();
      this.updateEntities();
    }
  }

  generateSimulatedFlights() {
    this.flights = [];
    const routes = [
      // Transatlantic
      { from: [40.6, -73.8], to: [51.5, -0.5], count: 30 },
      // Transpacific
      { from: [37.6, -122.4], to: [35.5, 139.8], count: 20 },
      // Europe internal
      { from: [48.9, 2.4], to: [52.6, 13.3], count: 15 },
      { from: [51.5, -0.5], to: [41.3, 2.1], count: 12 },
      // Middle East
      { from: [25.3, 55.4], to: [51.5, -0.5], count: 15 },
      // Asia
      { from: [1.4, 103.9], to: [35.5, 139.8], count: 10 },
      { from: [22.3, 113.9], to: [37.5, 127.0], count: 12 },
      // Americas
      { from: [40.6, -73.8], to: [34.0, -118.2], count: 25 },
      { from: [40.6, -73.8], to: [25.8, -80.3], count: 15 },
      // Africa
      { from: [51.5, -0.5], to: [-33.9, 18.6], count: 8 },
      // Australia
      { from: [1.4, 103.9], to: [-33.9, 151.2], count: 8 },
      // South America
      { from: [40.6, -73.8], to: [-23.4, -46.5], count: 10 },
    ];

    const airlines = ['AAL', 'UAL', 'DAL', 'SWA', 'BAW', 'DLH', 'AFR', 'UAE', 'SIA', 'QFA', 'ANA', 'KAL'];
    let flightNum = 100;

    for (const route of routes) {
      for (let i = 0; i < route.count; i++) {
        const t = Math.random();
        const lat = route.from[0] + (route.to[0] - route.from[0]) * t + (Math.random() - 0.5) * 4;
        const lon = route.from[1] + (route.to[1] - route.from[1]) * t + (Math.random() - 0.5) * 4;
        const airline = airlines[Math.floor(Math.random() * airlines.length)];

        // Calculate heading from route
        const dLon = route.to[1] - route.from[1];
        const dLat = route.to[0] - route.from[0];
        const heading = (Math.atan2(dLon, dLat) * 180 / Math.PI + 360) % 360;

        this.flights.push({
          icao24: `sim${flightNum}`,
          callsign: `${airline}${flightNum}`,
          originCountry: 'Simulated',
          lon,
          lat,
          altitude: 9000 + Math.random() * 3000,
          velocity: 200 + Math.random() * 60,
          heading,
          verticalRate: 0,
          onGround: false,
          isMilitary: false,
        });
        flightNum++;
      }
    }
  }

  updateEntities() {
    const entities = this.dataSource.entities;
    entities.removeAll();
    this.entities = [];

    const icon = this.createPlaneIcon();
    for (const flight of this.flights.filter(f => f.altitude >= this.minAltitudeFilter && (!this.showMilitaryOnly || f.isMilitary))) {
      const colorHex = flight.isMilitary ? '#ff1744' : '#ffab00';
      const entity = entities.add({
        name: flight.callsign || flight.icao24,
        position: Cesium.Cartesian3.fromDegrees(flight.lon, flight.lat, flight.altitude),
        billboard: {
          image: icon,
          width: 26,
          height: 26,
          color: Cesium.Color.fromCssColorString(colorHex).withAlpha(this.opacity),
          rotation: Cesium.Math.toRadians(flight.heading || 0),
          alignedAxis: Cesium.Cartesian3.UNIT_Z,
          scaleByDistance: new Cesium.NearFarScalar(5e4, 0.8, 5e7, 0.15),
        },
        properties: {
          layerType: 'flight',
          callsign: flight.callsign,
          icao24: flight.icao24,
          originCountry: flight.originCountry,
          altitude: flight.altitude,
          velocity: flight.velocity,
          heading: flight.heading,
          isMilitary: flight.isMilitary,
        },
      });
      this.entities.push(entity);
    }
  }

  async update() {
    await this.fetchFlights();
  }

  setVisible(visible) {
    this.visible = visible;
    this.dataSource.show = visible;
  }

  setOpacity(opacity) {
    this.opacity = opacity;
    for (const entity of this.entities) {
      if (entity.billboard) {
        const isMilitary = entity.properties?.isMilitary?.getValue?.();
        const colorHex = isMilitary ? '#ff1744' : '#ffab00';
        entity.billboard.color = Cesium.Color.fromCssColorString(colorHex).withAlpha(opacity);
      }
    }
  }

  setAltitudeFilter(minAltitude) {
    this.minAltitudeFilter = minAltitude;
    this.updateEntities();
  }

  setMilitaryFilter(showMilitaryOnly) {
    this.showMilitaryOnly = showMilitaryOnly;
    this.updateEntities();
  }

  getCount() {
    return this.entities.length;
  }

  getInfoForEntity(entity) {
    if (!entity || !entity.properties) return null;
    const p = entity.properties;
    return {
      type: 'FLIGHT',
      callsign: p.callsign?.getValue() || 'N/A',
      icao24: p.icao24?.getValue() || 'N/A',
      country: p.originCountry?.getValue() || 'N/A',
      altitude: p.altitude?.getValue() ? `${Math.round(p.altitude.getValue())} m` : 'N/A',
      speed: p.velocity?.getValue() ? `${Math.round(p.velocity.getValue())} m/s` : 'N/A',
      heading: p.heading?.getValue() ? `${Math.round(p.heading.getValue())}°` : 'N/A',
      military: p.isMilitary?.getValue() ? 'YES' : 'NO',
    };
  }

  destroy() {
    if (this.viewer && this.dataSource) {
      this.viewer.dataSources.remove(this.dataSource);
    }
  }
}
