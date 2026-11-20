/**
 * Metric switcher and legend for the globe colouring.
 */
import { NO_DATA_COLOR } from '../data/color-scales.js';

export class MetricBar {
  constructor({ tabs, bins, caption }, metrics, onSelect) {
    this.tabsEl = tabs;
    this.binsEl = bins;
    this.captionEl = caption;
    this.metrics = metrics;
    this.buttons = new Map();

    metrics.forEach((metric, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'metric-tab';
      button.setAttribute('role', 'tab');
      button.textContent = metric.short;
      button.title = `${metric.label} (${i + 1})`;
      button.addEventListener('click', () => onSelect(metric));
      tabs.append(button);
      this.buttons.set(metric.id, button);
    });
  }

  setActive(metric) {
    for (const [id, button] of this.buttons) {
      const active = id === metric.id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
  }

  setLegend(metric, scale, { when, count }) {
    this.binsEl.replaceChildren();
    this.binsEl.style.setProperty('--n', scale.bins.length);
    for (const bin of scale.bins) {
      const swatch = document.createElement('div');
      swatch.className = 'legend-bin';
      swatch.style.setProperty('--c', bin.color);
      swatch.title = rangeLabel(metric, bin);
      this.binsEl.append(swatch);
    }
    // Tick labels sit on the boundaries between bins.
    const ticks = document.createElement('div');
    ticks.className = 'legend-ticks';
    scale.bins.slice(1).forEach((bin) => {
      const tick = document.createElement('span');
      tick.textContent = metric.format(bin.from);
      ticks.append(tick);
    });
    this.binsEl.append(ticks);

    const noData = `<span class="legend-nodata"><i style="--c:${NO_DATA_COLOR}"></i>No data</span>`;
    this.captionEl.innerHTML = `${metric.label} · ${metric.unit} · ${count} countries · ${when}${noData}`;
    this.captionEl.title = "Colour bands are computed over every year, so a colour means the same value in 1995 as today.";
  }

  /** War overlay key: { count, year } or { note } when the selected year has no conflict data. */
  setWar(info) {
    if (!this.warEl) {
      this.warEl = document.createElement('div');
      this.warEl.className = 'legend-war';
      this.warEl.title = 'Hatched: 1,000+ battle-related deaths on the territory that year (Uppsala Conflict Data Program). Hover a country for the count.';
      this.captionEl.after(this.warEl);
    }
    this.warEl.innerHTML = info.note
      ? `<i></i>${info.note}`
      : `<i></i>War · 1,000+ battle deaths · ${info.count} ${info.count === 1 ? 'country' : 'countries'} in ${info.year}`;
  }

  setLoading(metric) {
    this.captionEl.textContent = `Loading ${metric.label.toLowerCase()}…`;
  }

  setError(metric) {
    this.binsEl.replaceChildren();
    this.captionEl.textContent = `${metric.label} unavailable — World Bank API did not respond`;
  }
}

function rangeLabel(metric, bin) {
  if (bin.from === null) return `Below ${metric.format(bin.to)}`;
  if (bin.to === null) return `${metric.format(bin.from)} and above`;
  return `${metric.format(bin.from)} to ${metric.format(bin.to)}`;
}
