/**
 * WORLDVIEW — Tooltip Module
 * Context-aware hover tooltips for data layer entities
 */
import * as Cesium from 'cesium';

export class Tooltip {
  constructor(viewer, layerManager) {
    this.viewer = viewer;
    this.layerManager = layerManager;
    this.tooltipEl = document.getElementById('tooltip');
    this.headerEl = document.getElementById('tooltip-header');
    this.bodyEl = document.getElementById('tooltip-body');
    this.handler = null;

    this.bindEvents();
  }

  bindEvents() {
    this.handler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);

    // Hover → show tooltip
    this.handler.setInputAction((movement) => {
      this.handleHover(movement.endPosition);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    // Click → interact with entity
    this.handler.setInputAction((click) => {
      this.handleClick(click.position);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  handleHover(position) {
    const picked = this.viewer.scene.pick(position);

    if (picked && picked.id) {
      const entity = picked.id;
      const info = this.getEntityInfo(entity);

      if (info) {
        this.show(info, position);
        this.viewer.scene.canvas.style.cursor = 'pointer';
        return;
      }
    }

    this.hide();
    this.viewer.scene.canvas.style.cursor = 'default';
  }

  handleClick(position) {
    const picked = this.viewer.scene.pick(position);

    if (picked && picked.id) {
      const entity = picked.id;
      const props = entity.properties;

      if (props) {
        const layerType = props.layerType?.getValue();

        // CCTV: open camera viewer
        if (layerType === 'cctv') {
          const cameraId = props.cameraId?.getValue();
          const cctvLayer = this.layerManager.get('cctv');
          if (cctvLayer && cameraId) {
            cctvLayer.openCamera(cameraId);
          }
          return;
        }

        // Landmarks: fly to location
        if (layerType === 'landmark') {
          const carto = Cesium.Cartographic.fromCartesian(entity.position.getValue(Cesium.JulianDate.now()));
          if (carto) {
            this.viewer.camera.flyTo({
              destination: Cesium.Cartesian3.fromRadians(
                carto.longitude,
                carto.latitude,
                500_000
              ),
              duration: 2,
              easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
            });
          }
          return;
        }

        // Satellite trajectory line when selected
        if (layerType === 'satellite') {
          const name = entity.name || props.satelliteName?.getValue();
          const satLayer = this.layerManager.get('satellites');
          if (satLayer && name) {
            satLayer.selectSatellite(name);
          }
        }

        // Other entities: zoom in
        if (entity.position) {
          const pos = entity.position.getValue
            ? entity.position.getValue(Cesium.JulianDate.now())
            : entity.position;
          if (pos) {
            this.viewer.camera.flyTo({
              destination: Cesium.Cartesian3.fromElements(
                pos.x, pos.y, pos.z
              ),
              offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-45), 500000),
              duration: 1.5,
            });
          }
        }
      }
    }
  }

  getEntityInfo(entity) {
    if (!entity || !entity.properties) return null;

    const layerType = entity.properties.layerType?.getValue();
    if (!layerType) return null;

    const layer = this.layerManager.get(layerType === 'earthquake' ? 'earthquakes' : layerType === 'flight' ? 'flights' : layerType === 'satellite' ? 'satellites' : layerType);
    if (layer && layer.getInfoForEntity) {
      return layer.getInfoForEntity(entity);
    }

    return null;
  }

  show(info, screenPosition) {
    if (!info) return;

    // Header
    this.headerEl.textContent = `${info.type}${info.name ? ': ' + info.name : ''}`;

    // Body
    const entries = Object.entries(info).filter(([k]) => k !== 'type' && k !== 'name');
    this.bodyEl.innerHTML = entries.map(([key, value]) => `
      <div class="tooltip-row">
        <span class="tooltip-label">${key}</span>
        <span class="tooltip-value">${value}</span>
      </div>
    `).join('');

    // Position
    const x = Math.min(screenPosition.x + 16, window.innerWidth - 300);
    const y = Math.min(screenPosition.y - 10, window.innerHeight - 200);
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;

    this.tooltipEl.classList.remove('hidden');
  }

  hide() {
    this.tooltipEl.classList.add('hidden');
  }

  destroy() {
    if (this.handler) this.handler.destroy();
  }
}
