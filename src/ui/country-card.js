/**
 * Floating country profile at the timeline's current point in time: every metric,
 * the local currency against the dollar, and the active metric's history. Shows two
 * countries side by side when comparing. Numbers count between values on change.
 */
import { METRICS } from '../data/economy.js';
import { quote } from '../data/fx.js';
import { ordinal, formatPercent, formatRate } from './format.js';
import { lineChart } from './line-chart.js';
import { tweenAll } from './tween.js';
import { el, button } from './dom.js';

export class CountryCard {
  /**
   * @param root      the shared <aside> card element
   * @param handlers  { onClose, onCompare, onFlyTo, onClearB }
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
    this.previous = new Map();
    this.previousIds = '';
  }

  /**
   * @param s {
   *   a, b, comparing, metric, year (null = live),
   *   snapshots: Map<metricId, Map<iso3,{value,year}>>, ranks: Map<metricId, Map<iso3,rank>>,
   *   panels: Map<metricId, Panel>, fx: rates table | null, fxStatus: 'ok'|'loading'|'none'|'error'
   * }
   */
  render(s) {
    const { a, b, comparing, metric, year } = s;
    const countries = b ? [a, b] : [a];
    const root = this.root;
    root.replaceChildren();
    root.hidden = false;
    root.classList.toggle('is-compare', Boolean(b));
    const formats = new Map();

    // Header
    const header = el('div', 'card-header');
    const titles = el('div', 'card-titles');
    titles.append(countryTitle(a, 'a'));
    if (b) titles.append(el('div', 'card-vs', 'VS'), countryTitle(b, 'b'));
    const close = el('button', 'icon-btn', '×');
    close.type = 'button';
    close.title = 'Close (Esc)';
    close.setAttribute('aria-label', 'Close panel');
    close.addEventListener('click', () => this.handlers.onClose());
    header.append(titles, close);

    const epoch = el('div', 'card-epoch', year === null ? 'Latest reported figures' : `As of ${year}`);

    // Metrics
    const table = el('div', 'card-metrics');
    for (const m of METRICS) {
      const row = el('div', `card-row${m.id === metric.id ? ' is-active' : ''}`);
      row.append(el('div', 'card-label', m.label));
      for (const [slot, country] of countries.map((c, i) => [i ? 'b' : 'a', c])) {
        const cell = el('div', 'card-value');
        const snapshot = s.snapshots.get(m.id);
        const point = snapshot?.get(country.iso3);
        if (!snapshot) {
          cell.append(el('b', 'is-pending', '···'));
        } else if (!point) {
          cell.append(el('b', 'is-empty', year === null ? 'No data' : `No ${year} data`));
        } else {
          const key = `${slot}:${country.iso3}:${m.id}`;
          const value = el('b', '', m.format(point.value));
          value.dataset.key = key;
          value.dataset.value = point.value;
          formats.set(key, m.format);
          cell.append(value);
          const rank = s.ranks.get(m.id)?.get(country.iso3);
          const total = s.ranks.get(m.id)?.size;
          cell.append(el('small', '', `${point.year}${rank ? ` · ${ordinal(rank)} of ${total}` : ''}`));
        }
        row.append(cell);
      }
      table.append(row);
    }

    // Currency
    const fxRow = el('div', 'card-row card-row-fx');
    fxRow.append(el('div', 'card-label', 'Currency'));
    for (const [slot, country] of countries.map((c, i) => [i ? 'b' : 'a', c])) {
      fxRow.append(this.#currencyCell(slot, country, s, formats));
    }
    table.append(fxRow);

    // Armed conflict (UCDP battle-related deaths on the country's territory)
    if (s.conflict) {
      const conflictRow = el('div', 'card-row card-row-conflict');
      conflictRow.append(el('div', 'card-label', 'Conflict'));
      for (const country of countries) conflictRow.append(conflictCell(s.conflict(country.iso3), year));
      table.append(conflictRow);
    }

    // History chart, with the timeline's year marked
    const chart = el('div', 'card-chart');
    chart.append(el('div', 'card-chart-title', `${metric.label} · ${metric.unit}`));
    const panel = s.panels.get(metric.id);
    const series = countries.map((c, i) => ({ name: c.name, slot: i ? 'b' : 'a', points: panel?.history(c.iso3) ?? [] }));
    if (!panel) chart.append(el('div', 'card-chart-empty', 'Loading history…'));
    else if (series.every((x) => x.points.length < 2)) chart.append(el('div', 'card-chart-empty', 'Not enough history'));
    else chart.append(lineChart(series, metric, { markYear: year }));

    // Actions
    const actions = el('div', 'card-actions');
    const frame = button('Frame', () => this.handlers.onFlyTo(a));
    frame.title = 'Fit the country to the view';
    actions.append(frame);
    if (b) {
      actions.append(button('End compare', () => this.handlers.onClearB()));
    } else {
      const compare = button(comparing ? 'Pick a country…' : 'Compare', () => this.handlers.onCompare());
      compare.classList.toggle('is-armed', comparing);
      compare.title = 'Then click another country (or Shift + click any time)';
      actions.append(compare);
    }

    root.append(header, epoch, table, chart, actions);

    // Count from the previous figures only when the same countries are still shown.
    const ids = countries.map((c) => c.iso3).join('|');
    this.previous = tweenAll(root, ids === this.previousIds ? this.previous : new Map(), formats);
    this.previousIds = ids;
  }

  #currencyCell(slot, country, s, formats) {
    const cell = el('div', 'card-value');
    const q = quote(s.fx, country.iso3, s.year);
    if (!q) {
      cell.append(el('b', 'is-empty', 'Not covered'));
      cell.append(el('small', '', 'No ECB reference rate'));
      return cell;
    }
    if (q.code === 'USD') {
      cell.append(el('b', '', 'US$'));
      cell.append(el('small', '', 'Base currency'));
      return cell;
    }
    if (s.fxStatus === 'loading') {
      cell.append(el('b', 'is-pending', '···'));
    } else if (q.perUsd === null) {
      cell.append(el('b', 'is-empty', q.code));
      cell.append(el('small', '', s.fxStatus === 'none' ? 'ECB rates start in 1999' : 'No ECB rate'));
      return cell;
    } else {
      const key = `${slot}:${country.iso3}:fx`;
      const format = (v) => `${formatRate(v)} ${q.code}`;
      const value = el('b', '', format(q.perUsd));
      value.dataset.key = key;
      value.dataset.value = q.perUsd;
      formats.set(key, format);
      const line = el('div', 'value-line');
      line.append(value);
      if (q.change !== null) {
        const dir = Math.abs(q.change) < 0.005 ? 'is-flat' : q.change > 0 ? 'is-up' : 'is-down';
        const delta = el('span', `delta ${dir}`, `${q.change > 0 ? '▲' : q.change < 0 ? '▼' : ''} ${formatPercent(Math.abs(q.change))}`);
        delta.title = 'Change against the US dollar since the previous data point';
        line.prepend(delta);
      }
      cell.append(line);
      cell.append(el('small', '', `per US$ · ${q.date}`));
    }
    return cell;
  }
}

function countryTitle(country, slot) {
  const wrap = el('div', `card-title slot-${slot}`);
  wrap.append(el('div', 'card-eyebrow', `${country.iso3} · ${country.continent.toUpperCase()}`));
  wrap.append(el('h2', '', country.name));
  return wrap;
}

function conflictCell(c, year) {
  const cell = el('div', 'card-value');
  if (!c) {
    cell.append(el('b', 'is-empty', year === null ? 'No data' : `No ${year} data`));
    cell.append(el('small', '', 'UCDP data ends earlier'));
    return cell;
  }
  if (c.level === 'none') {
    cell.append(el('b', 'is-empty', 'None recorded'));
    cell.append(el('small', '', `${c.year} · UCDP`));
    return cell;
  }
  cell.append(el('b', c.level === 'war' ? 'is-war' : '', c.level === 'war' ? 'War' : 'Armed conflict'));
  cell.append(el('small', '', `${c.deaths.toLocaleString('en-US')} battle deaths · ${c.year}`));
  cell.title = 'Battle-related deaths on this territory, from the Uppsala Conflict Data Program. 1,000+ in a year is a war.';
  return cell;
}
