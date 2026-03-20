/**
 * WORLDVIEW — CCTV Layer
 * Public camera feeds displayed on the globe
 */
import * as Cesium from 'cesium';
import cctvData from '../data/cctv-feeds.json';

export class CCTVLayer {
  constructor() {
    this.viewer = null;
    this.dataSource = null;
    this.cameras = [];
    this.entities = [];
    this.visible = true;
    this.opacity = 1;
    this.activeCamera = null;
    this.refreshTimer = null;
    this.onCameraClick = null; // callback for UI
  }

  async init(viewer) {
    this.viewer = viewer;
    this.dataSource = new Cesium.CustomDataSource('cctv');
    viewer.dataSources.add(this.dataSource);

    this.cameras = cctvData;
    this.createEntities();
    console.log(`[CCTV] Loaded ${this.cameras.length} camera feeds`);
  }

  createEntities() {
    const entities = this.dataSource.entities;

    for (const cam of this.cameras) {
      const entity = entities.add({
        name: cam.name,
        position: Cesium.Cartesian3.fromDegrees(cam.lon, cam.lat, 50),
        billboard: {
          image: this.createCameraIcon(),
          width: 24,
          height: 24,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(1e4, 1.5, 5e6, 0.3),
        },
        label: {
          text: cam.name,
          font: '11px JetBrains Mono, monospace',
          fillColor: Cesium.Color.fromCssColorString('#39ff14').withAlpha(0.8),
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.TOP,
          pixelOffset: new Cesium.Cartesian2(0, 8),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(1e4, 1, 2e6, 0),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2_000_000),
        },
        properties: {
          layerType: 'cctv',
          cameraId: cam.id,
          city: cam.city,
          country: cam.country,
          imageUrl: cam.imageUrl,
          source: cam.source,
        },
      });
      this.entities.push(entity);
    }
  }

  createCameraIcon() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');

    // Camera body
    ctx.fillStyle = '#39ff14';
    ctx.shadowColor = '#39ff14';
    ctx.shadowBlur = 8;

    // Outer circle
    ctx.beginPath();
    ctx.arc(16, 16, 10, 0, Math.PI * 2);
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner dot
    ctx.beginPath();
    ctx.arc(16, 16, 4, 0, Math.PI * 2);
    ctx.fill();

    // Corner brackets
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#39ff14';
    // Top-left
    ctx.beginPath();
    ctx.moveTo(4, 10); ctx.lineTo(4, 4); ctx.lineTo(10, 4);
    ctx.stroke();
    // Top-right
    ctx.beginPath();
    ctx.moveTo(22, 4); ctx.lineTo(28, 4); ctx.lineTo(28, 10);
    ctx.stroke();
    // Bottom-left
    ctx.beginPath();
    ctx.moveTo(4, 22); ctx.lineTo(4, 28); ctx.lineTo(10, 28);
    ctx.stroke();
    // Bottom-right
    ctx.beginPath();
    ctx.moveTo(22, 28); ctx.lineTo(28, 28); ctx.lineTo(28, 22);
    ctx.stroke();

    return canvas;
  }

  createFallbackImage() {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 640, 400);
    gradient.addColorStop(0, '#1b1f2a');
    gradient.addColorStop(1, '#11151d');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 640, 400);

    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 608, 368);

    ctx.fillStyle = '#39ff14';
    ctx.font = 'bold 34px JetBrains Mono, monospace';
    ctx.fillText('NO SIGNAL', 178, 190);
    ctx.font = '14px JetBrains Mono, monospace';
    ctx.fillText('Live feed unavailable — placeholder frame loaded', 100, 230);
    return canvas.toDataURL('image/png');
  }

  /**
   * Open CCTV viewer for a camera
   */
  openCamera(cameraId) {
    const cam = this.cameras.find(c => c.id === cameraId);
    if (!cam) return;

    this.activeCamera = cam;

    // Update CCTV viewer panel
    const viewer = document.getElementById('cctv-viewer');
    const image = document.getElementById('cctv-image');
    const title = document.getElementById('cctv-title');
    const camId = document.getElementById('cctv-camera-id');
    const timestamp = document.getElementById('cctv-timestamp');
    const noSignal = document.getElementById('cctv-no-signal');

    title.textContent = `${cam.city} — ${cam.name}`;
    camId.textContent = `CAM: ${cam.id.toUpperCase()}`;
    noSignal.classList.add('hidden');
    image.style.display = 'block';

    const updateTimestamp = () => {
      timestamp.textContent = new Date().toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
    };
    updateTimestamp();

    image.crossOrigin = 'anonymous';
    image.onload = () => {
      image.style.display = 'block';
      noSignal.classList.add('hidden');
      updateTimestamp();
    };
    image.onerror = () => {
      image.src = this.createFallbackImage();
      image.style.display = 'block';
      noSignal.classList.remove('hidden');
      noSignal.textContent = 'NO SIGNAL — FALLBACK IMAGE';
      updateTimestamp();
    };

    // Load image with cache-bust for freshness. If the remote source fails due CORS or offline, fallback will display.
    image.src = `${cam.imageUrl}?t=${Date.now()}`;

    // Show panel
    viewer.classList.remove('hidden');

    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(() => {
      if (this.activeCamera) {
        image.src = `${this.activeCamera.imageUrl}?t=${Date.now()}`;
        updateTimestamp();
      }
    }, 5000);

    // Show panel
    viewer.classList.remove('hidden');

    // Auto-refresh image
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(() => {
      if (this.activeCamera) {
        image.src = `${this.activeCamera.imageUrl}?t=${Date.now()}`;
        updateTimestamp();
      }
    }, 5000);
  }

  closeCamera() {
    this.activeCamera = null;
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
    const noSignal = document.getElementById('cctv-no-signal');
    const image = document.getElementById('cctv-image');
    if (noSignal) noSignal.classList.add('hidden');
    if (image) {
      image.src = '';
      image.style.display = 'none';
    }
    const viewer = document.getElementById('cctv-viewer');
    if (viewer) viewer.classList.add('hidden');
  }

  setVisible(visible) {
    this.visible = visible;
    this.dataSource.show = visible;
  }

  setOpacity(opacity) {
    this.opacity = opacity;
    // Billboard opacity controlled through image alpha
  }

  getCount() {
    return this.cameras.length;
  }

  getInfoForEntity(entity) {
    if (!entity || !entity.properties) return null;
    const p = entity.properties;
    return {
      type: 'CCTV',
      name: entity.name,
      city: p.city?.getValue() || 'N/A',
      country: p.country?.getValue() || 'N/A',
      source: p.source?.getValue() || 'N/A',
      status: 'ACTIVE',
    };
  }

  destroy() {
    this.closeCamera();
    if (this.viewer && this.dataSource) {
      this.viewer.dataSources.remove(this.dataSource);
    }
  }
}
