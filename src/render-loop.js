/**
 * Render on demand. Cesium only draws a frame when something asks for one (camera moves,
 * tiles load, or a requestRender call), so a still globe costs almost nothing.
 *
 * Note: in this mode scene.preRender / postRender fire only on frames that are drawn,
 * so per-tick animation hooks into onTick (scene.preUpdate) instead and returns true
 * when it changed something.
 *
 * Ambient motion (breathing hubs, idle spin) is decorative, so it steps at AMBIENT_FPS;
 * anything the user caused (hover, colour tweens, flights, ripples) runs at full rate.
 */
const AMBIENT_FPS = 30;

export class RenderLoop {
  constructor(scene) {
    this.scene = scene;
    scene.requestRenderMode = true;
    scene.maximumRenderTimeChange = Infinity; // the clock alone never forces a frame
    this.ticks = new Set();
    this.lastAmbient = 0;
    this.continuous = false;
    this.ambientDue = false;

    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.reducedMotion = Boolean(motion?.matches);
    motion?.addEventListener?.('change', (event) => {
      this.reducedMotion = event.matches;
      this.request();
    });

    scene.preUpdate.addEventListener(() => {
      const now = performance.now();
      this.ambientDue = this.continuous || now - this.lastAmbient >= 1000 / AMBIENT_FPS - 2;
      if (this.ambientDue) this.lastAmbient = now;
      let changed = false;
      for (const tick of this.ticks) changed = tick(now, this) || changed;
      if (changed) scene.requestRender();
    });
  }

  /** Ultra quality: draw every frame and run ambient motion at full rate, as before render-on-demand. */
  setContinuous(continuous) {
    this.continuous = continuous;
    this.scene.requestRenderMode = !continuous;
    this.scene.requestRender();
  }

  request() {
    this.scene.requestRender();
  }

  /** @param tick (now, loop) => boolean, true when it changed the scene this tick */
  onTick(tick) {
    this.ticks.add(tick);
    return () => this.ticks.delete(tick);
  }

  /** Keep drawing until an asynchronously built primitive is ready, then once more. */
  untilReady(primitive) {
    return new Promise((resolve) => {
      const stop = this.onTick(() => {
        if (primitive.isDestroyed?.() || primitive.ready) {
          stop();
          resolve();
        }
        return true;
      });
    });
  }
}
