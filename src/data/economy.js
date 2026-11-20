/**
 * World Bank indicators as a country × year panel (1990 onwards), one request per
 * indicator. The panel answers both "latest reported value" and "value in year Y".
 * A compact copy is cached locally so repeat visits don't re-download ~2 MB.
 */
import { formatMoney, formatPercent, formatCount } from '../ui/format.js';
import { readCache, readCacheEntry, writeCache } from './cache.js';

const API = 'https://api.worldbank.org/v2/country';
export const FIRST_YEAR = 1990;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * scale: 'sequential' metrics colour by quantile; 'diverging' metrics colour
 * around zero using the fixed breaks given.
 * tone: which ramp to use. 'size' = cyan (bigger is just bigger),
 * 'stress' = amber (higher is usually worse).
 */
export const METRICS = [
  { id: 'gdp', change: 'pct', code: 'NY.GDP.MKTP.CD', label: 'GDP', short: 'GDP', unit: 'current US$', format: formatMoney, scale: 'sequential', tone: 'size', real: { code: 'NY.GDP.MKTP.KD', unit: 'constant 2015 US$' } },
  { id: 'gdpPerCapita', change: 'pct', code: 'NY.GDP.PCAP.CD', label: 'GDP per capita', short: 'Per capita', unit: 'current US$', format: formatMoney, scale: 'sequential', tone: 'size', real: { code: 'NY.GDP.PCAP.KD', unit: 'constant 2015 US$' } },
  { id: 'growth', change: 'pp', code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth', short: 'Growth', unit: 'annual %', format: (v) => formatPercent(v, true), scale: 'diverging', breaks: [-4, -1.5, -0.25, 0.25, 2, 5] },
  { id: 'inflation', change: 'pp', code: 'FP.CPI.TOTL.ZG', label: 'Inflation', short: 'Inflation', unit: 'consumer prices, annual %', format: (v) => formatPercent(v, true), scale: 'sequential', tone: 'stress', tail: [25, 50, 100] },
  { id: 'unemployment', change: 'pp', code: 'SL.UEM.TOTL.ZS', label: 'Unemployment', short: 'Unemployment', unit: '% of labour force', format: (v) => formatPercent(v), scale: 'sequential', tone: 'stress' },
  { id: 'population', change: 'pct', code: 'SP.POP.TOTL', label: 'Population', short: 'Population', unit: 'people', format: formatCount, scale: 'sequential', tone: 'size' },
];

// Constant-price twins of the money metrics, so rewinding shows real growth rather
// than a cheaper dollar. Same tab, separate panel and colour scale.
for (const metric of METRICS) {
  if (metric.real) {
    metric.realVariant = { ...metric, id: `${metric.id}Real`, code: metric.real.code, unit: metric.real.unit, label: `${metric.label}, real`, real: undefined };
  }
}

/**
 * A country × year table for one metric.
 */
export class Panel {
  /** @param series Map<iso3, Map<year, value>> */
  constructor(series) {
    this.series = series;
    let last = FIRST_YEAR;
    for (const years of series.values()) for (const year of years.keys()) last = Math.max(last, year);
    this.lastYear = last;
  }

  /**
   * @param year a specific year, or null for the latest value each country reported
   * @returns {{value:number, year:number}|null}
   */
  get(iso3, year = null) {
    const years = this.series.get(iso3);
    if (!years) return null;
    if (year !== null) return years.has(year) ? { value: years.get(year), year } : null;
    let latest = null;
    for (const [y, value] of years) if (!latest || y > latest.year) latest = { value, year: y };
    return latest;
  }

  /** @returns Map<iso3, {value, year}> for every country with data at that point in time */
  snapshot(year = null) {
    const out = new Map();
    for (const iso3 of this.series.keys()) {
      const point = this.get(iso3, year);
      if (point) out.set(iso3, point);
    }
    return out;
  }

  /** Every value in the panel; used to build a colour scale that is stable across years. */
  allValues() {
    const values = [];
    for (const years of this.series.values()) values.push(...years.values());
    return values;
  }

  /** @returns [{year, value}] oldest first */
  history(iso3) {
    const years = this.series.get(iso3);
    if (!years) return [];
    return [...years].map(([year, value]) => ({ year, value })).sort((a, b) => a.year - b.year);
  }
}

/**
 * @param keep (iso3) => boolean — drop codes we can't draw, e.g. World Bank aggregates like "World"
 */
const inflight = new Map(); // code -> download started early by prefetchPanel

/** Start downloading a panel now (if it isn't cached) so fetchPanel can pick it up later. */
export function prefetchPanel(metric) {
  const cacheKey = `wb:panel:v2:${metric.code}`;
  if (inflight.has(metric.code) || readCache(cacheKey, CACHE_TTL_MS)) return;
  const download = downloadPanel(metric);
  download.catch(() => {}); // fetchPanel reports the error when it awaits this
  inflight.set(metric.code, download);
}

export async function fetchPanel(metric, keep = () => true) {
  const cacheKey = `wb:panel:v2:${metric.code}`;
  let compact = readCache(cacheKey, CACHE_TTL_MS);
  let cachedAt = null; // set when we fall back to an expired copy
  if (!compact) {
    const early = inflight.get(metric.code);
    inflight.delete(metric.code);
    try {
      compact = await (early ?? downloadPanel(metric));
      writeCache(cacheKey, compact);
    } catch (error) {
      const old = readCacheEntry(cacheKey);
      if (!old?.data) throw error;
      compact = old.data;
      cachedAt = old.at;
    }
  }

  const series = new Map();
  for (const [iso3, years] of Object.entries(compact)) {
    if (!keep(iso3)) continue;
    series.set(iso3, new Map(Object.entries(years).map(([year, value]) => [Number(year), value])));
  }
  const panel = new Panel(series);
  panel.cachedAt = cachedAt;
  return panel;
}

async function downloadPanel(metric) {
  const thisYear = new Date().getUTCFullYear();
  const url = `${API}/all/indicator/${metric.code}?format=json&per_page=20000&date=${FIRST_YEAR}:${thisYear}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`World Bank returned ${response.status}`);
  const payload = await response.json();
  // Errors arrive as a 200 with a message object and no data array.
  if (!Array.isArray(payload) || payload[0]?.message) {
    throw new Error(payload?.[0]?.message?.[0]?.value || 'Unexpected World Bank response');
  }
  const compact = {};
  for (const row of payload[1] || []) {
    if (row.value === null || !row.countryiso3code) continue;
    (compact[row.countryiso3code] ||= {})[row.date] = row.value;
  }
  return compact;
}
