/**
 * ECB reference exchange rates via Frankfurter (daily, from 1999), quoted per US dollar.
 * Requests go through the market feed proxy when one is configured (shared caching),
 * otherwise straight to Frankfurter, which allows browser requests.
 */
import { FEED_URL } from './feed.js';
import { readCache, writeCache } from './cache.js';

const DIRECT = 'https://api.frankfurter.dev/v1';
const BASE = FEED_URL ? `${FEED_URL}/fx` : DIRECT;
export const FX_FIRST_YEAR = 1999;

// Euro adoption year and the currency used before it.
const EURO = {
  AUT: [1999, 'ATS'], BEL: [1999, 'BEF'], FIN: [1999, 'FIM'], FRA: [1999, 'FRF'], DEU: [1999, 'DEM'],
  IRL: [1999, 'IEP'], ITA: [1999, 'ITL'], LUX: [1999, 'LUF'], NLD: [1999, 'NLG'], PRT: [1999, 'PTE'],
  ESP: [1999, 'ESP'], GRC: [2001, 'GRD'], SVN: [2007, 'SIT'], CYP: [2008, 'CYP'], MLT: [2008, 'MTL'],
  SVK: [2009, 'SKK'], EST: [2011, 'EEK'], LVA: [2014, 'LVL'], LTU: [2015, 'LTL'], HRV: [2023, 'HRK'],
  BGR: [2026, 'BGN'], MNE: [2002, null], XKX: [2002, null], AND: [2002, null], MCO: [2002, null],
  SMR: [2002, null], VAT: [2002, null],
};
const OTHER = {
  USA: 'USD', JPN: 'JPY', GBR: 'GBP', CZE: 'CZK', DNK: 'DKK', HUN: 'HUF', POL: 'PLN', ROU: 'RON',
  SWE: 'SEK', CHE: 'CHF', LIE: 'CHF', ISL: 'ISK', NOR: 'NOK', TUR: 'TRY', AUS: 'AUD', BRA: 'BRL',
  CAN: 'CAD', CHN: 'CNY', HKG: 'HKD', IDN: 'IDR', ISR: 'ILS', IND: 'INR', KOR: 'KRW', MEX: 'MXN',
  MYS: 'MYR', NZL: 'NZD', PHL: 'PHP', SGP: 'SGD', THA: 'THB', ZAF: 'ZAR', RUS: 'RUB',
};

/** A country that issues each currency, for looking up a hub's local currency. */
const HOME = {
  USD: 'USA', GBP: 'GBR', JPY: 'JPN', EUR: 'DEU', CHF: 'CHE', SGD: 'SGP', HKD: 'HKG', CNY: 'CHN',
  KRW: 'KOR', INR: 'IND', AUD: 'AUS', CAD: 'CAN', BRL: 'BRA', MXN: 'MEX', ZAR: 'ZAF', TRY: 'TUR',
};
export const currencyHome = (code) => HOME[code] || null;

/** The currency a country used in a given year (null year = today). */
export function currencyOf(iso3, year = null) {
  const euro = EURO[iso3];
  if (euro) {
    const [since, before] = euro;
    return year === null || year >= since ? 'EUR' : before;
  }
  return OTHER[iso3] || null;
}

/**
 * Latest rates plus the previous business day's, for a daily change.
 * @returns {Promise<{date, previousDate, rates:Object, previous:Object}>}
 */
export async function fetchLatestRates() {
  const start = new Date(Date.now() - 12 * 86_400_000).toISOString().slice(0, 10);
  const series = await getJson(`${BASE}/${start}..?base=USD`, 15 * 60 * 1000);
  const dates = Object.keys(series.rates).sort();
  const date = dates.at(-1);
  const previousDate = dates.at(-2) ?? date;
  return { date, previousDate, rates: series.rates[date], previous: series.rates[previousDate] };
}

/**
 * Year-end rates for a year and the year before, for an annual change.
 * @returns {Promise<{date, previousDate, rates, previous}|null>} null before 1999
 */
export async function fetchYearRates(year) {
  if (year < FX_FIRST_YEAR) return null;
  const [current, prior] = await Promise.all([
    getJson(`${BASE}/${year}-12-31?base=USD`, 30 * 86_400_000),
    year > FX_FIRST_YEAR ? getJson(`${BASE}/${year - 1}-12-31?base=USD`, 30 * 86_400_000) : null,
  ]);
  return {
    date: current.date,
    previousDate: prior?.date ?? null,
    rates: current.rates,
    previous: prior?.rates ?? {},
  };
}

/**
 * @returns {{code, perUsd:number|null, change:number|null, date}|null}
 *   perUsd: units of the currency per US$ (1 for USD); change: % move of the currency
 *   against the dollar (positive = currency strengthened).
 */
export function quote(table, iso3, year = null) {
  const code = currencyOf(iso3, year);
  if (!code || !table) return code ? { code, perUsd: null, change: null, date: null } : null;
  if (code === 'USD') return { code, perUsd: 1, change: 0, date: table.date };
  const now = table.rates[code];
  const before = table.previous[code];
  return {
    code,
    perUsd: now ?? null,
    // Fewer units per dollar means the currency strengthened.
    change: now && before ? (before / now - 1) * 100 : null,
    date: table.date,
  };
}

async function getJson(url, maxAgeMs) {
  const cached = readCache(`fx:${url}`, maxAgeMs);
  if (cached) return cached;
  let data;
  try {
    data = await fetchJson(url);
  } catch (error) {
    // Feed down (or not running in dev): Frankfurter allows browser requests, so go direct.
    if (!url.startsWith(BASE) || BASE === DIRECT) throw error;
    data = await fetchJson(DIRECT + url.slice(BASE.length));
  }
  writeCache(`fx:${url}`, data);
  return data;
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`FX source returned ${response.status}`);
  return response.json();
}
