/**
 * Optional Google Photorealistic 3D Tiles via Cesium Ion, shown only near the ground.
 */
import * as Cesium from 'cesium';

const GOOGLE_TILES_ASSET_ID = 2275207;
// Tiles stream only close to the ground: city fly-ins stop at 10 km on the plain globe, and a
// hint there invites zooming in. Preloading starts just above the threshold so they're ready.
const PRELOAD_BELOW_METRES = 6_000;
export const SHOW_BELOW_METRES = 4_000;

export class PhotorealTiles {
  constructor(viewer) {
    this.viewer = viewer;
    this.tileset = null;
    this.listeners = new Set();
    this.suspended = false;
    this.enabled = true; // false on the low quality level
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled && this.tileset) {
      this.#setVisible(false);
      this.tileset.preloadWhenHidden = false;
      this.tileset.trimLoadedTiles();
    }
  }

  async init() {
    const token = import.meta.env.VITE_CESIUM_ION_TOKEN;
    if (!token) return null;

    Cesium.Ion.defaultAccessToken = token;
    try {
      const tileset = await Cesium.Cesium3DTileset.fromIonAssetId(GOOGLE_TILES_ASSET_ID, {
        maximumScreenSpaceError: 24,
        cacheBytes: 256 * 1024 * 1024,
        maximumCacheOverflowBytes: 128 * 1024 * 1024,
        skipLevelOfDetail: true,
        skipScreenSpaceErrorFactor: 16,
        skipLevels: 1,
        showCreditsOnScreen: true,
      });
      tileset.show = false;
      tileset.preloadWhenHidden = false;
      this.viewer.scene.primitives.add(tileset);
      this.tileset = tileset;
      this.viewer.scene.postRender.addEventListener(() => this.#update());
      return tileset;
    } catch (error) {
      console.warn('[WorldView] Photorealistic tiles unavailable:', error);
      return null;
    }
  }

  /** True when zooming in would bring up the 3D city: tiles exist and the quality level allows them. */
  get available() {
    return Boolean(this.tileset) && this.enabled && !this.suspended;
  }

  get visible() {
    return this.tileset?.show === true;
  }

  /** Called with true/false whenever the tiles appear or disappear. */
  onVisibilityChange(listener) {
    this.listeners.add(listener);
  }

  /** Drop tiles during long flights so they don't stream for every city we pass over. */
  suspend() {
    this.suspended = true;
    if (!this.tileset) return;
    this.#setVisible(false);
    this.tileset.preloadWhenHidden = false;
    this.tileset.trimLoadedTiles();
  }

  resume() {
    this.suspended = false;
    // With render-on-demand nothing draws once the camera stops, so ask for a frame to
    // re-check altitude and bring the tiles in where the flight ended.
    this.viewer.scene.requestRender();
  }

  #update() {
    if (this.suspended || !this.enabled) return;
    const altitude = this.viewer.camera.positionCartographic.height;
    this.tileset.preloadWhenHidden = altitude <= PRELOAD_BELOW_METRES;
    this.#setVisible(altitude <= SHOW_BELOW_METRES);
  }

  #setVisible(visible) {
    if (this.tileset.show === visible) return;
    this.tileset.show = visible;
    this.viewer.scene.requestRender();
    for (const listener of this.listeners) listener(visible);
  }
}
