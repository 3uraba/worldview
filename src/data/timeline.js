/**
 * The point in time the whole app is showing: a past year, or null for "live".
 */
import { FIRST_YEAR } from './economy.js';

export const LAST_YEAR = new Date().getUTCFullYear() - 1; // the last complete year

export class Timeline {
  constructor() {
    this.year = null;
    this.playing = false;
    this.listeners = new Set();
    this.timer = null;
  }

  get live() {
    return this.year === null;
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  set(year) {
    const next = year === null || year > LAST_YEAR ? null : Math.max(FIRST_YEAR, Math.round(year));
    if (next === this.year) return;
    this.year = next;
    for (const listener of this.listeners) listener(this);
  }

  step(delta) {
    const current = this.year ?? LAST_YEAR + 1;
    this.set(current + delta);
  }

  /** Play forward a year at a time; starting from live rewinds to the beginning first. */
  play(intervalMs = 1400) {
    if (this.playing) return;
    if (this.live) this.set(FIRST_YEAR);
    this.playing = true;
    this.#notify();
    this.timer = setInterval(() => {
      if (this.live) this.pause();
      else this.step(1);
    }, intervalMs);
  }

  pause() {
    if (!this.playing) return;
    clearInterval(this.timer);
    this.playing = false;
    this.#notify();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  #notify() {
    for (const listener of this.listeners) listener(this);
  }
}
