/**
 * WORLDVIEW — CCTV Viewer UI
 * Floating surveillance panel with scanlines and auto-refresh
 */

export class CCTVViewer {
  constructor() {
    this.viewer = document.getElementById('cctv-viewer');
    this.closeBtn = document.getElementById('cctv-close');

    this.bindEvents();
  }

  bindEvents() {
    // Close button
    this.closeBtn.addEventListener('click', () => {
      this.viewer.classList.add('hidden');
      // Find and close from CCTV layer
      if (window.__worldview?.layerManager) {
        const cctvLayer = window.__worldview.layerManager.get('cctv');
        if (cctvLayer) cctvLayer.closeCamera();
      }
    });

    // ESC to close
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.viewer.classList.contains('hidden')) {
          this.viewer.classList.add('hidden');
          if (window.__worldview?.layerManager) {
            const cctvLayer = window.__worldview.layerManager.get('cctv');
            if (cctvLayer) cctvLayer.closeCamera();
          }
        }
      }
    });
  }
}
