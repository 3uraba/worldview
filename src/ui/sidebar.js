/**
 * WORLDVIEW — Sidebar Module
 * Layer toggles, style presets, and sidebar show/hide
 */

export class Sidebar {
  constructor(layerManager, postProcessing) {
    this.layerManager = layerManager;
    this.postProcessing = postProcessing;
    this.sidebar = document.getElementById('sidebar');
    this.toggleBtn = document.getElementById('sidebar-toggle');
    this.isOpen = true;

    this.bindEvents();
  }

  bindEvents() {
    // Sidebar toggle
    this.toggleBtn.addEventListener('click', () => this.toggle());

    // Layer toggles
    document.querySelectorAll('.layer-control').forEach(control => {
      const layerId = control.dataset.layer;
      const checkbox = control.querySelector('input[type="checkbox"]');
      const slider = control.querySelector('.opacity-slider');

      if (checkbox) {
        checkbox.addEventListener('change', () => {
          this.layerManager.setVisible(layerId, checkbox.checked);
        });
      }

      if (slider) {
        slider.addEventListener('input', () => {
          this.layerManager.setOpacity(layerId, slider.value / 100);
        });
      }
    });

    // Style presets
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.postProcessing.setEffect(btn.dataset.effect);
      });
    });

    // Military flights filter
    const militaryToggle = document.getElementById('military-toggle');
    if (militaryToggle) {
      militaryToggle.addEventListener('change', () => {
        const flightsLayer = this.layerManager.get('flights');
        if (flightsLayer && flightsLayer.setMilitaryFilter) {
          flightsLayer.setMilitaryFilter(militaryToggle.checked);
        }
      });
    }

    // Keyboard shortcut for sidebar
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Tab') {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  toggle() {
    this.isOpen = !this.isOpen;
    this.sidebar.classList.toggle('sidebar-collapsed', !this.isOpen);
    document.body.classList.toggle('sidebar-collapsed', !this.isOpen);
    this.toggleBtn.textContent = this.isOpen ? '◀' : '▶';
  }
}
