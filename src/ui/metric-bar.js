/**
 * Metric switcher and legend for the globe colouring.
 */
import { NO_DATA_COLOR, dimColor } from '../data/color-scales.js';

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

  setLegend(metric, scale, { when, count, staleBefore = null, staleCount = 0, cachedAt = null }) {
    this.binsEl.replaceChildren();
    this.binsEl.style.setProperty('--bins', scale.bins.length);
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
    const stale = staleBefore === null ? ''
      : `<span class="legend-nodata" title="These countries' latest figure is older than ${staleBefore}; hover for the year"><i style="--c:${dimColor(scale.bins.at(-1).color)}"></i>Faded: ${staleCount} with figures before ${staleBefore}</span>`;
    const cached = cachedAt === null ? ''
      : `<span class="legend-cached">World Bank unreachable · saved copy from ${new Date(cachedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>`;
    this.captionEl.innerHTML = `${metric.label} · ${metric.unit} · ${count} countries · ${when}${noData}${stale}${cached}`;
    this.captionEl.title = "Colour bands are computed over every year, so a colour means the same value in 1995 as today.";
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
