/**
 * World Bank indicators: latest value for every country in one request per
 * indicator, plus per-country history on demand. Responses are cached locally.
 */
import { formatMoney, formatPercent, formatCount } from '../ui/format.js';

const API = 'https://api.worldbank.org/v2/country';
const CACHE_PREFIX = 'worldview:wb:v1:';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * scale: 'sequential' metrics colour by quantile; 'diverging' metrics colour
 * around zero using the fixed breaks given.
 * tone: which ramp to use. 'size' = cyan (bigger is just bigger),
 * 'stress' = amber (higher is usually worse).
 */
export const METRICS = [
  { id: 'gdp', code: 'NY.GDP.MKTP.CD', label: 'GDP', short: 'GDP', unit: 'current US$', format: formatMoney, scale: 'sequential', tone: 'size' },
  { id: 'gdpPerCapita', code: 'NY.GDP.PCAP.CD', label: 'GDP per capita', short: 'Per capita', unit: 'current US$', format: formatMoney, scale: 'sequential', tone: 'size' },
  { id: 'growth', code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth', short: 'Growth', unit: 'annual %', format: (v) => formatPercent(v, true), scale: 'diverging', breaks: [-4, -1.5, -0.25, 0.25, 2, 5] },
  { id: 'inflation', code: 'FP.CPI.TOTL.ZG', label: 'Inflation', short: 'Inflation', unit: 'consumer prices, annual %', format: (v) => formatPercent(v, true), scale: 'sequential', tone: 'stress' },
  { id: 'unemployment', code: 'SL.UEM.TOTL.ZS', label: 'Unemployment', short: 'Unemployment', unit: '% of labour force', format: (v) => formatPercent(v), scale: 'sequential', tone: 'stress' },
  { id: 'population', code: 'SP.POP.TOTL', label: 'Population', short: 'Population', unit: 'people', format: formatCount, scale: 'sequential', tone: 'size' },
];

export const metricById = (id) => METRICS.find((metric) => metric.id === id);

/**
 * @returns {Promise<Map<string, {value:number, year:string}>>} keyed by ISO3
 */
export async function fetchLatest(metric) {
  const rows = await getJson(`${API}/all/indicator/${metric.code}?format=json&per_page=500&mrnev=1`);
  const latest = new Map();
  for (const row of rows) {
    if (row.value === null || !row.countryiso3code) continue;
    latest.set(row.countryiso3code, { value: row.value, year: row.date });
  }
  return latest;
}

/** @returns {Promise<Array<{year:number, value:number}>>} oldest first */
export async function fetchHistory(metric, iso3) {
  const rows = await getJson(`${API}/${iso3}/indicator/${metric.code}?format=json&per_page=80&date=1990:2030`);
  return rows
    .filter((row) => row.value !== null)
    .map((row) => ({ year: Number(row.date), value: row.value }))
    .sort((a, b) => a.year - b.year);
}

async function getJson(url) {
  const cached = readCache(url);
  if (cached) return cached;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`World Bank returned ${response.status}`);
  const payload = await response.json();
  // The API reports errors as a 200 with a message object and no data array.
  if (!Array.isArray(payload) || payload[0]?.message) {
    throw new Error(payload?.[0]?.message?.[0]?.value || 'Unexpected World Bank response');
  }
  const rows = payload[1] || [];
  writeCache(url, rows);
  return rows;
}

function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const { at, rows } = JSON.parse(raw);
    return Date.now() - at < CACHE_TTL_MS ? rows : null;
  } catch {
    return null;
  }
}

function writeCache(key, rows) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), rows }));
  } catch {
    // Storage full or blocked: caching is only an optimisation.
  }
}
