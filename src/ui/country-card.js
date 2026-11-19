/**
 * Floating country profile. Shows every metric for one country, or two side by
 * side when comparing, plus the active metric's history as a small line chart.
 */
import { METRICS } from '../data/economy.js';
import { ordinal } from './format.js';
import { lineChart } from './line-chart.js';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export class CountryCard {
  /**
   * @param root      the <aside> element
   * @param handlers  { onClose, onCompare, onFlyTo, onClearB }
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
  }

  get open() {
    return !this.root.hidden;
  }

  hide() {
    this.root.hidden = true;
    this.root.replaceChildren();
  }

  /**
   * @param state {
   *   a: country, b: country|null, comparing: boolean (waiting for B),
   *   metric, latest: Map<metricId, Map<iso3,{value,year}>>, ranks: Map<metricId, Map<iso3, rank>>,
   *   history: { a: Promise|Array|null, b: Promise|Array|null }
   * }
   */
  render(state) {
    const { a, b, comparing, metric } = state;
    const root = this.root;
    root.replaceChildren();
    root.hidden = false;
    root.classList.toggle('is-compare', Boolean(b));

    // ── Header
    const header = el('div', 'card-header');
    const titles = el('div', 'card-titles');
    titles.append(countryTitle(a, 'a'));
    if (b) titles.append(el('div', 'card-vs', 'VS'), countryTitle(b, 'b'));
    const close = el('button', 'icon-btn', '×');
    close.type = 'button';
    close.title = 'Close (Esc)';
    close.setAttribute('aria-label', 'Close country panel');
    close.addEventListener('click', () => this.handlers.onClose());
    header.append(titles, close);

    // ── Metrics table
    const table = el('div', 'card-metrics');
    for (const m of METRICS) {
      const row = el('div', `card-row${m.id === metric.id ? ' is-active' : ''}`);
      row.append(el('div', 'card-label', m.label));
      for (const country of b ? [a, b] : [a]) {
        const point = state.latest.get(m.id)?.get(country.iso3);
        const cell = el('div', 'card-value');
        if (!state.latest.has(m.id)) {
          cell.append(el('b', 'is-pending', '···'));
        } else if (!point) {
          cell.append(el('b', 'is-empty', 'No data'));
        } else {
          cell.append(el('b', '', m.format(point.value)));
          const rank = state.ranks.get(m.id)?.get(country.iso3);
          const total = state.ranks.get(m.id)?.size;
          cell.append(el('small', '', `${point.year}${rank ? ` · ${ordinal(rank)} of ${total}` : ''}`));
        }
        row.append(cell);
      }
      table.append(row);
    }

    // ── History chart for the active metric
    const chart = el('div', 'card-chart');
    chart.append(el('div', 'card-chart-title', `${metric.label.toUpperCase()} · ${metric.unit}`));
    const chartBody = el('div', 'card-chart-body');
    chartBody.append(el('div', 'card-chart-empty', 'LOADING HISTORY…'));
    chart.append(chartBody);
    this.#fillChart(chartBody, state);

    // ── Actions
    const actions = el('div', 'card-actions');
    const fly = button('Frame', () => this.handlers.onFlyTo(a));
    fly.title = 'Fit the country to the view';
    actions.append(fly);
    if (b) {
      actions.append(button('End compare', () => this.handlers.onClearB()));
    } else {
      const compare = button(comparing ? 'Pick a country…' : 'Compare', () => this.handlers.onCompare());
      compare.classList.toggle('is-armed', comparing);
      compare.title = 'Then click another country (or Shift + click any time)';
      actions.append(compare);
    }

    root.append(header, table, chart, actions);
  }

  async #fillChart(container, state) {
    const { a, b, metric } = state;
    const token = Symbol('chart');
    this.chartToken = token;
    let series;
    try {
      const histories = await Promise.all([state.history.a, b ? state.history.b : null]);
      series = [{ name: a.name, slot: 'a', points: histories[0] || [] }];
      if (b) series.push({ name: b.name, slot: 'b', points: histories[1] || [] });
    } catch {
      series = null;
    }
    if (this.chartToken !== token || !container.isConnected) return;

    container.replaceChildren();
    if (!series || series.every((s) => s.points.length < 2)) {
      container.append(el('div', 'card-chart-empty', series ? 'NOT ENOUGH HISTORY' : 'HISTORY UNAVAILABLE'));
      return;
    }
    container.append(lineChart(series, metric));
  }
}

function countryTitle(country, slot) {
  const wrap = el('div', `card-title slot-${slot}`);
  wrap.append(el('div', 'card-eyebrow', `${country.iso3} · ${country.continent.toUpperCase()}`));
  wrap.append(el('h2', '', country.name));
  return wrap;
}

function button(label, onClick) {
  const node = el('button', 'btn', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
