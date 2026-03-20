/**
 * WORLDVIEW — Landmarks Layer
 * Hotspot navigation with keyboard shortcuts
 */
import * as Cesium from 'cesium';
import { flyTo } from '../globe.js';
import landmarkData from '../data/landmarks.json';

export class LandmarksLayer {
  constructor() {
    this.viewer = null;
    this.dataSource = null;
    this.landmarks = [];
    this.entities = [];
    this.visible = true;
    this.opacity = 1;
    this.animationFrameId = null;
  }

  async init(viewer) {
    this.viewer = viewer;
    this.dataSource = new Cesium.CustomDataSource('landmarks');
    viewer.dataSources.add(this.dataSource);

    this.landmarks = landmarkData;
    this.createEntities();
    this.populateHotspotList();
    this.bindKeyboardShortcuts();
    this.startPulseAnimation();
    console.log(`[Landmarks] Loaded ${this.landmarks.length} hotspots`);
  }

  createEntities() {
    const entities = this.dataSource.entities;

    for (const lm of this.landmarks) {
      const entity = entities.add({
        name: lm.name,
        position: Cesium.Cartesian3.fromDegrees(lm.lon, lm.lat, 0),
        point: {
          pixelSize: 6,
          color: Cesium.Color.fromCssColorString('#e040fb').withAlpha(0.9),
          outlineColor: Cesium.Color.fromCssColorString('#e040fb').withAlpha(0.25),
          outlineWidth: 4,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(1e4, 1.5, 3e7, 0.6),
        },
        label: {
          text: lm.name.toUpperCase(),
          font: '11px JetBrains Mono, monospace',
          fillColor: Cesium.Color.fromCssColorString('#e0e6ed').withAlpha(0.9),
          outlineColor: Cesium.Color.BLACK.withAlpha(0.8),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.TOP,
          pixelOffset: new Cesium.Cartesian2(0, 12),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(5e4, 1, 1e7, 0),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 5_000_000),
        },
        properties: {
          layerType: 'landmark',
          region: lm.region,
          key: lm.key || null,
          zoom: lm.zoom,
        },
      });
      this.entities.push(entity);
    }
  }

  populateHotspotList() {
    const list = document.getElementById('hotspot-list');
    if (!list) return;

    for (const lm of this.landmarks) {
      const item = document.createElement('div');
      item.className = 'hotspot-item';
      item.innerHTML = `
        <span class="hotspot-item-name">${lm.name}</span>
        ${lm.key ? `<span class="hotspot-item-key">${lm.key}</span>` : ''}
      `;
      item.addEventListener('click', () => {
        flyTo(this.viewer, lm.lon, lm.lat, lm.zoom);
      });
      list.appendChild(item);
    }
  }

  bindKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Don't capture when typing in inputs
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      const key = e.key;
      const lm = this.landmarks.find(l => l.key === key);
      if (lm) {
        flyTo(this.viewer, lm.lon, lm.lat, lm.zoom);
      }
    });
  }

  startPulseAnimation() {
    let phase = 0;
    const animate = () => {
      if (this.visible) {
        phase += 0.02;
        const pulse = 4 + 2 * Math.sin(phase);

        for (const entity of this.entities) {
          if (entity.point) {
            entity.point.outlineWidth = pulse;
          }
        }
      }
      this.animationFrameId = requestAnimationFrame(animate);
    };
    this.animationFrameId = requestAnimationFrame(animate);
  }

  setVisible(visible) {
    this.visible = visible;
    this.dataSource.show = visible;
  }

  setOpacity(opacity) {
    this.opacity = opacity;
    for (const entity of this.entities) {
      if (entity.point) {
        entity.point.color = Cesium.Color.fromCssColorString('#e040fb').withAlpha(opacity * 0.9);
      }
      if (entity.label) {
        entity.label.fillColor = Cesium.Color.fromCssColorString('#e0e6ed').withAlpha(opacity * 0.9);
      }
    }
  }

  getCount() {
    return this.landmarks.length;
  }

  flyToLandmark(name) {
    const lm = this.landmarks.find(l => l.name === name);
    if (lm) flyTo(this.viewer, lm.lon, lm.lat, lm.zoom);
  }

  getInfoForEntity(entity) {
    if (!entity || !entity.properties) return null;
    const p = entity.properties;
    return {
      type: 'LANDMARK',
      name: entity.name,
      region: p.region?.getValue() || 'N/A',
      shortcut: p.key?.getValue() || 'None',
    };
  }

  destroy() {
    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
    if (this.viewer && this.dataSource) {
      this.viewer.dataSources.remove(this.dataSource);
    }
  }
}
