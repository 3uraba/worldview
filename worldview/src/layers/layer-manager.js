/**
 * WORLDVIEW — Layer Manager
 * Central registry for managing all data layers
 */

export class LayerManager {
  constructor(viewer) {
    this.viewer = viewer;
    this.layers = new Map();
    this.updateIntervals = new Map();
  }

  /**
   * Register a data layer
   * @param {string} id — unique layer identifier
   * @param {object} layer — layer instance with init/update/setVisible/setOpacity/destroy
   */
  register(id, layer) {
    this.layers.set(id, layer);
  }

  /**
   * Initialize all registered layers
   */
  async initAll(onProgress) {
    const entries = Array.from(this.layers.entries());
    let completed = 0;

    for (const [id, layer] of entries) {
      try {
        if (onProgress) onProgress(id, 'loading');
        await layer.init(this.viewer);

        // Set up refresh interval if the layer defines one
        if (layer.refreshInterval) {
          const intervalId = setInterval(() => {
            try { layer.update(); } catch (e) { console.warn(`[${id}] update error:`, e); }
          }, layer.refreshInterval);
          this.updateIntervals.set(id, intervalId);
        }

        completed++;
        if (onProgress) onProgress(id, 'loaded', completed / entries.length);
        console.log(`[LayerManager] ✓ ${id} initialized`);
      } catch (err) {
        console.error(`[LayerManager] ✗ ${id} failed:`, err);
        if (onProgress) onProgress(id, 'error');
      }
    }
  }

  /**
   * Toggle layer visibility
   */
  setVisible(id, visible) {
    const layer = this.layers.get(id);
    if (layer) layer.setVisible(visible);
  }

  /**
   * Set layer opacity (0-1)
   */
  setOpacity(id, opacity) {
    const layer = this.layers.get(id);
    if (layer && layer.setOpacity) layer.setOpacity(opacity);
  }

  /**
   * Get layer instance
   */
  get(id) {
    return this.layers.get(id);
  }

  /**
   * Get all layer IDs
   */
  getIds() {
    return Array.from(this.layers.keys());
  }

  /**
   * Get object counts per layer
   */
  getCounts() {
    const counts = {};
    for (const [id, layer] of this.layers) {
      counts[id] = layer.getCount ? layer.getCount() : 0;
    }
    return counts;
  }

  /**
   * Destroy all layers and clear intervals
   */
  destroy() {
    for (const [id, intervalId] of this.updateIntervals) {
      clearInterval(intervalId);
    }
    for (const [id, layer] of this.layers) {
      if (layer.destroy) layer.destroy();
    }
    this.layers.clear();
    this.updateIntervals.clear();
  }
}
