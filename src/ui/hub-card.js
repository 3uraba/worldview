/**
 * Market hub profile: session status, the local currency against the dollar, and the
 * commodity benchmarks traded there, at the timeline's current point in time.
 */
import { quote, currencyHome } from '../data/fx.js';
import { COMMODITIES, priceAt, commoditiesAvailable } from '../data/commodities.js';
import { sessionStatus, formatDuration } from '../data/sessions.js';
import { formatPercent, formatRate, formatPrice } from './format.js';
import { tweenAll } from './tween.js';
import { el, button } from './dom.js';

export class HubCard {
  constructor(root, { onClose, onFlyTo }) {
    this.root = root;
    this.onClose = onClose;
    this.onFlyTo = onFlyTo;
    this.previous = new Map();
    this.previousCity = null;
  }

  /**
   * @param s { city, year (null = live), fx, fxStatus, commodities: Map|null, commoditiesStatus }
   */
  render(s) {
    const { city, year } = s;
    const market = city.market;
    const root = this.root;
    root.replaceChildren();
    root.hidden = false;
    root.classList.remove('is-compare');
    const formats = new Map();

    const header = el('div', 'card-header');
    const title = el('div', 'card-title slot-hub');
    title.append(el('div', 'card-eyebrow', `MARKET HUB · ${city.region.toUpperCase()}`), el('h2', '', city.name));
    const close = el('button', 'icon-btn', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close panel');
    close.addEventListener('click', () => this.onClose());
    const titles = el('div', 'card-titles');
    titles.append(title);
    header.append(titles, close);

    // Session line
    const status = el('div', 'card-epoch hub-status');
    if (year === null) {
      const session = sessionStatus(market.tz);
      status.classList.add(session.open ? 'is-open' : 'is-closed');
      status.textContent = `${session.open ? 'Open' : 'Closed'} · ${session.open ? 'closes' : 'opens'} in ${formatDuration(session.minutesToChange)} · local ${session.localClock}`;
    } else {
      status.textContent = `Archive · ${year} figures`;
    }

    const table = el('div', 'card-metrics');

    // Currency
    if (market.currency !== 'USD') {
      const row = el('div', 'card-row');
      row.append(el('div', 'card-label', `${market.currency} per US$`));
      const cell = el('div', 'card-value');
      const q = quote(s.fx, currencyHome(market.currency), year);
      if (s.fxStatus === 'loading') cell.append(el('b', 'is-pending', '···'));
      else if (!q || q.perUsd === null || q.code !== market.currency) {
        cell.append(el('b', 'is-empty', 'No ECB rate'));
        if (s.fxStatus === 'none') cell.append(el('small', '', 'ECB rates start in 1999'));
      } else {
        const key = `${city.name}:fx`;
        const value = el('b', '', formatRate(q.perUsd));
        value.dataset.key = key;
        value.dataset.value = q.perUsd;
        formats.set(key, formatRate);
        cell.append(valueLine(value, q.change, changeText));
        cell.append(el('small', '', q.date));
      }
      row.append(cell);
      table.append(row);
    }

    // Commodities
    for (const id of market.commodities) {
      const meta = COMMODITIES[id];
      const row = el('div', 'card-row');
      const label = el('div', 'card-label');
      label.append(el('span', '', meta.label), el('small', 'card-sublabel', meta.venue));
      row.append(label);
      const cell = el('div', 'card-value');
      const item = s.commodities?.get(id);
      const price = priceAt(item, year);
      if (!commoditiesAvailable || s.commoditiesStatus === 'error') {
        cell.append(el('b', 'is-empty', 'Feed offline'));
      } else if (s.commoditiesStatus === 'loading') {
        cell.append(el('b', 'is-pending', '···'));
      } else if (!price) {
        cell.append(el('b', 'is-empty', year === null ? 'No data' : `No ${year} data`));
      } else {
        const key = `${city.name}:${id}`;
        const value = el('b', '', formatPrice(price.value));
        value.dataset.key = key;
        value.dataset.value = price.value;
        formats.set(key, formatPrice);
        cell.append(valueLine(value, price.change, (c) => formatPercent(c, true)));
        cell.append(el('small', '', `${shortUnit(item.unit)} · ${price.label}`));
      }
      row.append(cell);
      table.append(row);
    }

    if (market.commodities.length && (!commoditiesAvailable || s.commoditiesStatus === 'error')) {
      table.append(el('p', 'card-note', 'Commodity prices need the market feed. See README → Market feed.'));
    }

    const actions = el('div', 'card-actions');
    actions.append(button('Fly in', () => this.onFlyTo(city)));

    const source = el('p', 'card-note', `FX: ECB reference rates. ${market.commodities.length ? 'Commodities: Alpha Vantage benchmark series. ' : ''}Session hours are a 08:00–17:00 local approximation.`);

    root.append(header, status, table, actions, source);
    this.previous = tweenAll(root, this.previousCity === city ? this.previous : new Map(), formats);
    this.previousCity = city;
  }
}

/** Currency change against the dollar, worded so the sign isn't ambiguous. */
function changeText(change) {
  if (Math.abs(change) < 0.005) return 'flat';
  return `${change > 0 ? '▲' : '▼'} ${formatPercent(Math.abs(change))}`;
}

/** The figure with its change beside it, coloured by direction. */
function valueLine(value, change, format) {
  const line = el('div', 'value-line');
  line.append(value);
  if (change !== null && change !== undefined) {
    const delta = el('span', `delta ${direction(change)}`, format(change));
    delta.title = 'Change since the previous data point';
    line.prepend(delta);
  }
  return line;
}

function direction(change) {
  if (change === null || change === undefined || Math.abs(change) < 0.005) return 'is-flat';
  return change > 0 ? 'is-up' : 'is-down';
}

function shortUnit(unit = '') {
  return unit
    .replace('dollars per barrel', '$/bbl')
    .replace('dollars per million BTU', '$/MMBtu')
    .replace(/dollars? per metric ton/, '$/t')
    .replace('cents per pound', '¢/lb');
}
