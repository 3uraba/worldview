/**
 * WORLDVIEW — HUD Module
 * Heads-up display with clock, coordinates, layer status
 */
import { getCameraPosition } from '../globe.js';

export class HUD {
  constructor(viewer, layerManager) {
    this.viewer = viewer;
    this.layerManager = layerManager;
    this.clockEl = document.getElementById('hud-clock');
    this.coordsEl = document.getElementById('hud-coords');
    this.zoomEl = document.getElementById('hud-zoom');
    this.layerStatusEl = document.getElementById('hud-layer-status');
    this.objectCountEl = document.getElementById('hud-object-count');

    this.start();
  }

  start() {
    this.update();
    setInterval(() => this.update(), 1000);
  }

  update() {
    // Clock
    const now = new Date();
    const utc = now.toISOString().substring(11, 19);
    this.clockEl.textContent = `${utc} UTC`;

    // Camera position
    try {
      const pos = getCameraPosition(this.viewer);
      const lat = pos.lat.toFixed(4);
      const lon = pos.lon.toFixed(4);
      const altKm = (pos.alt / 1000).toFixed(1);
      this.coordsEl.textContent = `LAT ${lat}  LON ${lon}`;
      this.zoomEl.textContent = `ALT ${altKm} km`;
    } catch {
      // Camera not ready
    }

    // Layer status
    this.updateLayerStatus();

    // Object counts
    this.updateObjectCount();
  }

  updateLayerStatus() {
    if (!this.layerManager) return;

    const ids = this.layerManager.getIds();
    const layerColors = {
      satellites: '#00e5ff',
      flights: '#ffab00',
      earthquakes: '#ff6d00',
      cctv: '#39ff14',
      landmarks: '#e040fb',
    };

    this.layerStatusEl.innerHTML = ids.map(id => {
      const layer = this.layerManager.get(id);
      const active = layer && layer.visible !== false;
      const color = layerColors[id] || '#8892a4';
      return `
        <div class="layer-indicator ${active ? 'active' : ''}">
          <span class="layer-indicator-dot" style="background:${active ? color : 'var(--text-dim)'}"></span>
          ${id.toUpperCase()}
        </div>
      `;
    }).join('');
  }

  updateObjectCount() {
    if (!this.layerManager) return;
    const counts = this.layerManager.getCounts();
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    this.objectCountEl.textContent = `OBJECTS: ${total.toLocaleString()}`;
  }
}
