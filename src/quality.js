/**
 * Graphics quality levels. The starting level comes from device hints, then a governor
 * watches real frame times and steps down if frames stay slow. It never steps up on its
 * own: with vsync, frame intervals can't show spare headroom (a fast GPU and a just-fast-
 * enough GPU both read 16.7 ms on a 60 Hz screen), so stepping up would oscillate.
 */
export const LEVELS = ['low', 'medium', 'high', 'ultra'];

export const SETTINGS = {
  // The original experience: every frame drawn at full rate, grain and halos always moving.
  ultra: { continuous: true, msaa: 4, fxaa: false, bloom: true, resolutionScale: 1, fog: true, groundAtmosphere: true, tileCacheSize: 100, photoreal: true },
  // The original look, drawn only when something changes; ambient motion at 30 fps.
  high: { msaa: 4, fxaa: false, bloom: true, resolutionScale: 1, fog: true, groundAtmosphere: true, tileCacheSize: 100, photoreal: true },
  // Same sharpness; FXAA instead of 4× MSAA and no full-screen bloom blur, the two costliest passes.
  medium: { msaa: 1, fxaa: true, bloom: false, resolutionScale: 1, fog: true, groundAtmosphere: true, tileCacheSize: 100, photoreal: true },
  // Fewer pixels and no fog; photoreal city tiles are too heavy here. Ground atmosphere stays:
  // without it the oceans go flat black and the rim turns harsh.
  low: { msaa: 1, fxaa: true, bloom: false, resolutionScale: 0.75, fog: false, groundAtmosphere: true, tileCacheSize: 50, photoreal: false },
};

/**
 * Pick a starting level from what the browser tells us. Every hint is optional.
 * @returns {{ level: string, reason: string }}
 */
export function detectLevel({ memoryGb, cores, saveData, coarsePointer, renderer } = {}) {
  if (renderer && /swiftshader|llvmpipe|software|basic render/i.test(renderer)) {
    return { level: 'low', reason: 'software renderer' };
  }
  if ((memoryGb && memoryGb <= 2) || (cores && cores <= 2)) return { level: 'low', reason: 'low memory or few cores' };
  if ((memoryGb && memoryGb <= 4) || (cores && cores <= 4)) return { level: 'medium', reason: 'modest memory or cores' };
  if (saveData) return { level: 'medium', reason: 'data saver' };
  if (coarsePointer && (!cores || cores <= 6)) return { level: 'medium', reason: 'mobile device' };
  if (!coarsePointer && cores >= 8 && (!memoryGb || memoryGb >= 8)) return { level: 'ultra', reason: 'powerful desktop' };
  return { level: 'high', reason: 'capable device' };
}

export const SLOW_FRAME_MS = 25; // p90 above this (below ~40 fps) counts as a slow window
const WINDOW = 60; // frames per window
const SLOW_WINDOWS_TO_STEP = 2;
const IGNORE_ABOVE_MS = 250; // stalls, tab switches and GC pauses aren't steady-state cost

/** Steps down one level after sustained slow frames. Pure, so it can be tested. */
export class FrameGovernor {
  constructor(onStepDown) {
    this.onStepDown = onStepDown;
    this.reset();
  }

  reset() {
    this.samples = [];
    this.slowWindows = 0;
  }

  /** @param ms interval between two consecutively drawn frames */
  sample(ms) {
    if (!(ms > 0) || ms > IGNORE_ABOVE_MS) return;
    this.samples.push(ms);
    if (this.samples.length < WINDOW) return;
    const sorted = this.samples.sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)];
    this.samples = [];
    this.slowWindows = p90 > SLOW_FRAME_MS ? this.slowWindows + 1 : 0;
    if (this.slowWindows >= SLOW_WINDOWS_TO_STEP) {
      this.slowWindows = 0;
      this.onStepDown(p90);
    }
  }
}

const STORAGE_KEY = 'worldview:quality';
const CHOICES = ['auto', 'ultra', 'high', 'medium', 'low'];

/**
 * Applies a level to the viewer and runs the governor in 'auto'.
 * The viewer's own choice ('auto' or a fixed level) is remembered in this browser.
 */
export class QualityController {
  constructor(viewer, { tiles, onChange = () => {} } = {}) {
    this.viewer = viewer;
    this.tiles = tiles;
    this.onChange = onChange;

    const gl = viewer.canvas.getContext('webgl2') || viewer.canvas.getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    this.detected = detectLevel({
      memoryGb: navigator.deviceMemory,
      cores: navigator.hardwareConcurrency,
      saveData: navigator.connection?.saveData,
      coarsePointer: window.matchMedia?.('(pointer: coarse)').matches,
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : undefined,
    });

    const fromUrl = new URLSearchParams(location.search).get('quality');
    this.choice = CHOICES.includes(fromUrl) ? fromUrl : readChoice();
    this.level = this.choice === 'auto' ? this.detected.level : this.choice;
    this.reason = this.choice === 'auto' ? this.detected.reason : 'chosen';

    this.governor = new FrameGovernor((p90) => {
      const index = LEVELS.indexOf(this.level);
      if (this.choice !== 'auto' || index === 0) return;
      this.#apply(LEVELS[index - 1], `frames slow (90th percentile ${Math.round(p90)} ms)`);
    });
    this.#watchFrames();
    this.#apply(this.level, this.reason);
  }

  /** Cycle auto → ultra → high → medium → low and remember the choice. */
  cycle() {
    this.choice = CHOICES[(CHOICES.indexOf(this.choice) + 1) % CHOICES.length];
    writeChoice(this.choice);
    if (this.choice === 'auto') this.#apply(this.detected.level, this.detected.reason);
    else this.#apply(this.choice, 'chosen');
  }

  get label() {
    return this.choice === 'auto' ? `Auto · ${this.level}` : this.level;
  }

  #apply(level, reason) {
    const s = SETTINGS[level];
    const { scene } = this.viewer;
    this.viewer.renderLoop.setContinuous(Boolean(s.continuous));
    scene.msaaSamples = scene.msaaSupported ? s.msaa : 1;
    scene.postProcessStages.fxaa.enabled = s.fxaa;
    scene.postProcessStages.bloom.enabled = s.bloom;
    this.viewer.resolutionScale = s.resolutionScale;
    scene.fog.enabled = s.fog;
    scene.globe.showGroundAtmosphere = s.groundAtmosphere;
    scene.globe.tileCacheSize = s.tileCacheSize;
    this.tiles?.setEnabled(s.photoreal);
    this.level = level;
    this.reason = reason;
    this.governor.reset();
    this.skipUntil = performance.now() + 1500; // framebuffers are rebuilt after a change
    scene.requestRender();
    this.onChange(this);
  }

  /**
   * With render-on-demand, idle gaps and 30 fps ambient frames aren't frame cost, so only
   * intervals between frames drawn on consecutive animation ticks are sampled.
   */
  #watchFrames() {
    const { scene } = this.viewer;
    let tick = 0;
    let lastDrawnTick = -2;
    let lastDrawnAt = 0;
    scene.preUpdate.addEventListener(() => { tick++; });
    scene.postRender.addEventListener(() => {
      const now = performance.now();
      if (tick === lastDrawnTick + 1 && now > this.skipUntil && !document.hidden) {
        this.governor.sample(now - lastDrawnAt);
      }
      lastDrawnTick = tick;
      lastDrawnAt = now;
    });
  }
}

function readChoice() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return CHOICES.includes(value) ? value : 'auto';
  } catch {
    return 'auto';
  }
}

function writeChoice(choice) {
  try {
    localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
}
