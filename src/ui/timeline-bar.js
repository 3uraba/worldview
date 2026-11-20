/**
 * Time slider: 1990 → last complete year → Live. Drag, use ←/→, or play.
 * At rest it is a thin track with a year bubble; hovering, focusing or touching it opens the
 * full bar, which closes again 1.5 s after the pointer leaves (docs/design/compact-ui-brief.md).
 */
const CLOSE_AFTER_MS = 1500;
import { FIRST_YEAR } from '../data/economy.js';
import { LAST_YEAR } from '../data/timeline.js';

export class TimelineBar {
  constructor(root, timeline) {
    this.timeline = timeline;
    root.innerHTML = `
      <button type="button" class="tl-play" aria-label="Play through the years" title="Play (Space)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path class="tl-icon-play" d="M5 3.5v9l7.5-4.5z"/><g class="tl-icon-pause"><rect x="4" y="3.5" width="2.6" height="9" rx="0.8"/><rect x="9.4" y="3.5" width="2.6" height="9" rx="0.8"/></g></svg>
      </button>
      <div class="tl-track">
        <input type="range" class="tl-range" min="${FIRST_YEAR}" max="${LAST_YEAR + 1}" step="1" value="${LAST_YEAR + 1}" aria-label="Year" />
        <div class="tl-ticks" aria-hidden="true"></div>
        <div class="tl-bubble" aria-hidden="true"></div>
      </div>
      <button type="button" class="tl-live" title="Back to live (L)"><i></i>Live</button>`;

    this.play = root.querySelector('.tl-play');
    this.range = root.querySelector('.tl-range');
    this.live = root.querySelector('.tl-live');
    this.root = root;
    this.bubble = root.querySelector('.tl-bubble');

    // Open on hover, focus or touch; close a moment after the pointer and focus have left.
    let closeTimer = 0;
    const open = () => {
      clearTimeout(closeTimer);
      root.classList.add('is-open');
    };
    const closeSoon = () => {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (!root.matches(':hover') && !root.contains(document.activeElement)) root.classList.remove('is-open');
      }, CLOSE_AFTER_MS);
    };
    root.addEventListener('pointerenter', open);
    root.addEventListener('pointerdown', open);
    root.addEventListener('focusin', open);
    root.addEventListener('pointerleave', closeSoon);
    root.addEventListener('focusout', closeSoon);

    const ticks = root.querySelector('.tl-ticks');
    const span = LAST_YEAR + 1 - FIRST_YEAR;
    for (let year = FIRST_YEAR; year <= LAST_YEAR; year += 5) {
      const tick = document.createElement('span');
      tick.textContent = year;
      tick.style.left = `${((year - FIRST_YEAR) / span) * 100}%`;
      ticks.append(tick);
    }

    this.range.addEventListener('input', () => {
      timeline.pause();
      const value = Number(this.range.value);
      timeline.set(value > LAST_YEAR ? null : value);
    });
    this.play.addEventListener('click', () => timeline.toggle());
    this.live.addEventListener('click', () => {
      timeline.pause();
      timeline.set(null);
    });

    timeline.onChange(() => this.sync());
    this.sync();
  }

  sync() {
    const { year, playing } = this.timeline;
    this.range.value = year ?? LAST_YEAR + 1;
    this.range.setAttribute('aria-valuetext', year === null ? 'Live' : String(year));
    const span = LAST_YEAR + 1 - FIRST_YEAR;
    const fraction = ((year ?? LAST_YEAR + 1) - FIRST_YEAR) / span;
    this.root.style.setProperty('--progress', `${fraction * 100}%`);
    this.root.style.setProperty('--t', fraction); // unitless, for positioning the year bubble
    this.root.classList.toggle('is-live', year === null);
    this.bubble.textContent = year === null ? 'Live' : String(year);
    this.root.classList.toggle('is-playing', playing);
    this.play.setAttribute('aria-label', playing ? 'Pause' : 'Play through the years');
  }
}
