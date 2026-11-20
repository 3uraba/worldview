/**
 * World Bank indicators as a country × year panel (1990 onwards), one request per
 * indicator. The panel answers both "latest reported value" and "value in year Y".
 * A compact copy is cached locally so repeat visits don't re-download ~2 MB.
 */
import { formatMoney, formatPercent, formatCount } from '../ui/format.js';
import { readCache, writeCache } from './cache.js';

const API = 'https://api.worldbank.org/v2/country';
export const FIRST_YEAR = 1990;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * breaks: fixed band edges (rates, where a value has a meaning of its own); without
 * them the metric uses 8 quantile bands computed over every year.
 * palette: 'size' = cyan (bigger is just bigger), 'stress' = amber (higher is usually
 * worse), 'diverging' = red below zero / cyan above, 'inflation' = deflation + amber.
 */
export const METRICS = [
  { id: 'gdp', code: 'NY.GDP.MKTP.CD', label: 'GDP', short: 'GDP', unit: 'current US$', format: formatMoney, palette: 'size' },
  { id: 'gdpPerCapita', code: 'NY.GDP.PCAP.CD', label: 'GDP per capita', short: 'Per capita', unit: 'current US$', format: formatMoney, palette: 'size' },
  { id: 'growth', code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth', short: 'Growth', unit: 'annual %', format: (v) => formatPercent(v, true), palette: 'diverging', breaks: [-10, -5, -2, -0.5, 0.5, 2, 4, 7] },
  { id: 'inflation', code: 'FP.CPI.TOTL.ZG', label: 'Inflation', short: 'Inflation', unit: 'consumer prices, annual %', format: (v) => formatPercent(v, true), palette: 'inflation', breaks: [0, 2, 4, 7, 12, 25, 50, 100] },
  { id: 'unemployment', code: 'SL.UEM.TOTL.ZS', label: 'Unemployment', short: 'Unemployment', unit: '% of labour force', format: (v) => formatPercent(v), palette: 'stress', breaks: [3, 5, 7, 10, 15, 20, 30] },
  { id: 'population', code: 'SP.POP.TOTL', label: 'Population', short: 'Population', unit: 'people', format: formatCount, palette: 'size' },
];

/**
 * Battle-related deaths (UCDP, via the World Bank), counted where the fighting happens.
 * Not a colour metric: it drives the war overlay on top of whichever metric is shown.
 */
export const CONFLICT = { id: 'conflict', code: 'VC.BTL.DETH', label: 'Battle-related deaths' };
/** UCDP's own definitions: 1,000+ battle deaths in a year is a war, 25+ an armed conflict. */
export const WAR_DEATHS = 1000;
export const CONFLICT_DEATHS = 25;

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
export async function fetchPanel(metric, keep = () => true) {
  const cacheKey = `wb:panel:v2:${metric.code}`;
  let compact = readCache(cacheKey, CACHE_TTL_MS);
  if (!compact) {
    const thisYear = new Date().getUTCFullYear();
    const url = `${API}/all/indicator/${metric.code}?format=json&per_page=20000&date=${FIRST_YEAR}:${thisYear}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`World Bank returned ${response.status}`);
    const payload = await response.json();
    // Errors arrive as a 200 with a message object and no data array.
    if (!Array.isArray(payload) || payload[0]?.message) {
      throw new Error(payload?.[0]?.message?.[0]?.value || 'Unexpected World Bank response');
    }
    compact = {};
    for (const row of payload[1] || []) {
      if (row.value === null || !row.countryiso3code) continue;
      (compact[row.countryiso3code] ||= {})[row.date] = row.value;
    }
    writeCache(cacheKey, compact);
  }

  const series = new Map();
  for (const [iso3, years] of Object.entries(compact)) {
    if (!keep(iso3)) continue;
    series.set(iso3, new Map(Object.entries(years).map(([year, value]) => [Number(year), value])));
  }
  return new Panel(series);
}
