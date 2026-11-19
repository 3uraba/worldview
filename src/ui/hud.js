/**
 * Telemetry readouts: clock, coordinates under the cursor, camera altitude, feed status.
 */
import { formatAltitude, formatLatLon } from './format.js';

export class Hud {
  constructor(viewer) {
    this.viewer = viewer;
    this.clock = document.getElementById('hud-clock');
    this.cursor = document.getElementById('hud-cursor');
    this.alt = document.getElementById('hud-alt');
    this.feed = document.getElementById('hud-feed');

    const tick = () => {
      this.clock.textContent = new Date().toISOString().substring(11, 19);
    };
    tick();
    setInterval(tick, 1000);

    let lastAltitude = -1;
    viewer.scene.postRender.addEventListener(() => {
      const altitude = Math.round(viewer.camera.positionCartographic.height);
      if (Math.abs(altitude - lastAltitude) < 1) return;
      lastAltitude = altitude;
      this.alt.textContent = formatAltitude(altitude);
    });
  }

  setCursor(lonLat) {
    this.cursor.textContent = lonLat ? formatLatLon(lonLat.lat, lonLat.lon) : '—';
  }

  setFeed(text, state = 'ok', title = '') {
    this.feed.textContent = text;
    this.feed.dataset.state = state;
    this.feed.title = title;
  }
}
