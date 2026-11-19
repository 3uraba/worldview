/**
 * Commodity benchmark prices from the market feed (Alpha Vantage behind the Worker).
 * Monthly history drives the time slider; daily prices, where the source has them,
 * drive the live view.
 */
import { FEED_URL } from './feed.js';

/** Display metadata. `venue` is where the benchmark trades; the price itself is the source's benchmark series. */
export const COMMODITIES = {
  WTI: { label: 'WTI crude', venue: 'NYMEX · New York' },
  BRENT: { label: 'Brent crude', venue: 'ICE · London' },
  NATURAL_GAS: { label: 'Natural gas', venue: 'Henry Hub · NYMEX' },
  COPPER: { label: 'Copper', venue: 'LME · London' },
  ALUMINUM: { label: 'Aluminium', venue: 'LME · London' },
  WHEAT: { label: 'Wheat', venue: 'CBOT · Chicago' },
  CORN: { label: 'Corn', venue: 'CBOT · Chicago' },
  COFFEE: { label: 'Coffee', venue: 'ICE US · New York' },
  SUGAR: { label: 'Sugar', venue: 'ICE US · New York' },
  COTTON: { label: 'Cotton', venue: 'ICE US · New York' },
};

export const commoditiesAvailable = Boolean(FEED_URL);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/**
 * @returns {Promise<Map<id, {id, name, unit, monthly:[{date,value}], daily:[{date,value}]|null}>>}
 *   series are oldest first, values numeric
 */
export async function fetchCommodities() {
  if (!FEED_URL) return new Map();
  const response = await fetch(`${FEED_URL}/commodities`);
  if (!response.ok) throw new Error(`Market feed returned ${response.status}`);
  const payload = await response.json();
  return new Map(payload.items.map((item) => [item.id, item]));
}

/**
 * The price to show for a commodity at a point in time.
 * Live: latest daily price if the source has one, else latest monthly average.
 * Year: the average of that year's monthly prices, compared with the year before.
 * @returns {{value, change:number|null, label:string}|null}
 */
export function priceAt(item, year = null) {
  if (!item) return null;
  if (year === null) {
    const series = item.daily?.length ? item.daily : item.monthly;
    const last = series.at(-1);
    const prev = series.at(-2);
    if (!last) return null;
    return {
      value: last.value,
      change: prev ? (last.value / prev.value - 1) * 100 : null,
      label: item.daily?.length ? `${last.date} close` : `${monthName(last.date)} avg`,
    };
  }
  const avg = (y) => {
    const points = item.monthly.filter((p) => p.date.startsWith(`${y}-`));
    return points.length ? points.reduce((sum, p) => sum + p.value, 0) / points.length : null;
  };
  const value = avg(year);
  if (value === null) return null;
  const prior = avg(year - 1);
  return { value, change: prior ? (value / prior - 1) * 100 : null, label: `${year} avg` };
}
