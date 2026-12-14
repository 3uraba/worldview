/**
 * WorldView Worker: serves the built site (static assets from dist/) and the market feed.
 *
 *   GET /api/commodities   commodity benchmark prices (Alpha Vantage), monthly history + daily where available
 *   GET /api/fx/*          ECB reference rates, proxied to Frankfurter (/api/fx/latest → /v1/latest)
 *   GET /api/health        feed status
 *   anything else          the site (handled by Cloudflare's asset serving before this code runs)
 *
 * Alpha Vantage's free tier allows 25 requests a day, so every upstream response is stored
 * and only refreshed when stale. A cron trigger keeps entries warm; if the upstream fails or
 * the quota is hit, the last good copy is served.
 *
 * Secrets / vars:  ALPHAVANTAGE_KEY (secret, required for /commodities)
 *                  ALLOWED_ORIGINS  (comma-separated, optional; default "*")
 * Storage: KV binding FEED_CACHE (required on workers.dev, where the Cache API doesn't
 * persist), with an in-memory layer in front so a warm isolate skips KV reads.
 */

export const COMMODITIES = [
  { id: 'WTI', daily: true },
  { id: 'BRENT', daily: true },
  { id: 'NATURAL_GAS', daily: true },
  { id: 'COPPER' },
  { id: 'ALUMINUM' },
  { id: 'WHEAT' },
  { id: 'CORN' },
  { id: 'COFFEE' },
  { id: 'SUGAR' },
  { id: 'COTTON' },
];

const HOUR = 3_600_000;
const MONTHLY_TTL = 24 * HOUR;
const DAILY_TTL = 6 * HOUR;
const FX_LIVE_TTL = 15 * 60 * 1000;
const FX_HISTORY_TTL = 30 * 24 * HOUR;
const MONTHLY_FROM = '1989-01-01'; // the slider starts at 1990 and needs the year before for change
const DAILY_POINTS = 400;
const AV_SPACING_MS = 1_200; // stay under Alpha Vantage's per-second burst limit
const FAILURE_BACKOFF = HOUR; // a series that has never loaded is retried at most hourly

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405, cors);

    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      // Normally unreachable: wrangler.jsonc routes only /api/* to this code. Kept for safety.
      return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'Not found' }, 404, cors);
    }
    url.pathname = url.pathname.slice('/api'.length);
    try {
      if (url.pathname === '/commodities') {
        if (!env.ALPHAVANTAGE_KEY) return json({ error: 'ALPHAVANTAGE_KEY is not configured' }, 503, cors);
        const body = await commodities(env, ctx);
        return json(body, 200, { ...cors, 'Cache-Control': 'public, max-age=300' });
      }
      if (url.pathname.startsWith('/fx/')) {
        return await fx(url, env, cors);
      }
      if (url.pathname === '/health') {
        return json(await health(env), 200, { ...cors, 'Cache-Control': 'no-store' });
      }
      return json({ error: 'Not found' }, 404, cors);
    } catch (error) {
      // Details go to the Worker logs, never to the visitor.
      console.error(error);
      return json({ error: 'Upstream error' }, 502, cors);
    }
  },

  /** Cron: refresh anything stale so visitors rarely wait on the upstream. */
  async scheduled(_event, env, ctx) {
    if (env.ALPHAVANTAGE_KEY) ctx.waitUntil(commodities(env, ctx, { refreshAll: true }));
  },
};

// ── Health ───────────────────────────────────────────────────────────────

/** Per-series cache state, so a failing upstream is visible without reading logs. */
async function health(env) {
  const store = createStore(env);
  const series = {};
  for (const { id, daily } of COMMODITIES) {
    for (const interval of daily ? ['monthly', 'daily'] : ['monthly']) {
      const entry = await store.get(avKey({ id, interval }));
      series[`${id}:${interval}`] = !entry
        ? 'never fetched'
        : entry.failed
          ? `failed ${ago(entry.fetchedAt)}: ${reason(entry.error)}`
          : `ok, fetched ${ago(entry.fetchedAt)}`;
    }
  }
  return {
    ok: true,
    commodities: Boolean(env.ALPHAVANTAGE_KEY),
    cache: env.FEED_CACHE ? 'kv' : 'cache-api',
    series,
  };
}

const ago = (t) => `${Math.round((Date.now() - t) / 60000)} min ago`;
// Never echo upstream text publicly: Alpha Vantage repeats the API key in its own error messages.
const reason = (text = '') =>
  isQuotaError(text) ? 'daily quota reached'
    : /^Skipped/.test(text) ? 'skipped, quota reached earlier in this refresh'
    : /api ?key|apikey/i.test(text) ? 'API key rejected'
    : 'upstream error';

/** Strip the key from anything we store, whatever form it appears in. */
export function scrub(text = '', key = '') {
  let out = String(text)
    .replace(/apikey=[^&\s]+/gi, 'apikey=…')
    .replace(/(api key (?:as|is)?\s*)\S+/gi, '$1…');
  if (key && key.length >= 8) out = out.split(key).join('…');
  return out.slice(0, 300);
}

// ── Commodities ──────────────────────────────────────────────────────────

async function commodities(env, ctx, { refreshAll = false } = {}) {
  const store = createStore(env);
  const jobs = COMMODITIES.flatMap(({ id, daily }) => [
    { id, interval: 'monthly', ttl: MONTHLY_TTL },
    ...(daily ? [{ id, interval: 'daily', ttl: DAILY_TTL }] : []),
  ]);

  const entries = new Map();
  const stale = [];
  for (const job of jobs) {
    const entry = await store.get(avKey(job));
    entries.set(avKey(job), entry);
    const ttl = entry?.failed ? FAILURE_BACKOFF : job.ttl;
    if (!entry || Date.now() - entry.fetchedAt > ttl) stale.push(job);
  }

  const refresh = async () => {
    let quotaHit = false;
    for (const [i, job] of stale.entries()) {
      let fresh;
      let error = null;
      if (quotaHit) {
        error = new Error('Skipped: Alpha Vantage quota reached earlier in this refresh');
      } else {
        if (i > 0) await sleep(AV_SPACING_MS);
        try {
          fresh = await fetchAlphaVantage(job, env.ALPHAVANTAGE_KEY);
        } catch (e) {
          error = e;
          // Every later call would fail the same way and still count against the quota.
          quotaHit = isQuotaError(e.message);
        }
      }
      if (error) {
        const previous = entries.get(avKey(job));
        // Keep serving the last good copy.
        if (previous && !previous.failed) continue;
        // Never loaded: remember the failure so we back off instead of retrying per request.
        fresh = { fetchedAt: Date.now(), failed: true, error: scrub(error.message, env.ALPHAVANTAGE_KEY) };
      }
      entries.set(avKey(job), fresh);
      await store.put(avKey(job), fresh);
    }
  };

  // One refresh at a time per isolate, so simultaneous first visits don't each spend quota.
  const run = () => {
    inflight ??= refresh().finally(() => { inflight = null; });
    return inflight;
  };

  // Wait only for series we have never fetched; refresh merely-stale ones in the background.
  const missing = stale.some((job) => !entries.get(avKey(job)));
  if (missing || refreshAll) {
    await run();
    // The refresh may have been started by another request; read back what it stored.
    for (const job of jobs) entries.set(avKey(job), await store.get(avKey(job)));
  } else if (stale.length) {
    ctx.waitUntil(run());
  }

  const items = COMMODITIES.map(({ id }) => {
    const usable = (entry) => (entry && !entry.failed ? entry : null);
    const monthly = usable(entries.get(avKey({ id, interval: 'monthly' })));
    const daily = usable(entries.get(avKey({ id, interval: 'daily' })));
    if (!monthly) return null;
    return {
      id,
      name: monthly.name,
      unit: monthly.unit,
      monthly: monthly.data,
      daily: daily?.data ?? null,
      fetchedAt: new Date(Math.max(monthly.fetchedAt, daily?.fetchedAt ?? 0)).toISOString(),
    };
  }).filter(Boolean);

  return { source: 'Alpha Vantage', items };
}

let inflight = null;

export function isQuotaError(message = '') {
  return /rate limit|requests per day/i.test(message);
}

export async function fetchAlphaVantage({ id, interval }, key) {
  const url = `https://www.alphavantage.co/query?function=${id}&interval=${interval}&apikey=${encodeURIComponent(key)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Alpha Vantage returned ${response.status}`);
  const payload = await response.json();
  // Quota and key problems come back as 200 with an "Information" or "Note" message.
  if (!Array.isArray(payload.data)) throw new Error(payload.Information || payload.Note || payload['Error Message'] || 'No data');
  return { fetchedAt: Date.now(), name: payload.name, unit: payload.unit, data: cleanSeries(payload.data, interval) };
}

/** Oldest first, numeric, without the "." placeholders Alpha Vantage uses for missing days. */
export function cleanSeries(rows, interval) {
  const points = rows
    .filter((row) => row.value !== '.' && row.value !== '' && Number.isFinite(Number(row.value)))
    .map((row) => ({ date: row.date, value: Number(row.value) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return interval === 'daily'
    ? points.slice(-DAILY_POINTS)
    : points.filter((p) => p.date >= MONTHLY_FROM);
}

const avKey = ({ id, interval }) => `av:${id}:${interval}`;

/** latest, YYYY-12-31 from 1990 to last year, or YYYY-MM-DD.. starting no more than 31 days ago. */
export function fxPathAllowed(path, now = Date.now()) {
  if (path === 'latest') return true;
  const yearEnd = /^(\d{4})-12-31$/.exec(path);
  if (yearEnd) {
    const y = Number(yearEnd[1]);
    return y >= 1990 && y < new Date(now).getUTCFullYear();
  }
  const range = /^(\d{4}-\d{2}-\d{2})\.\.$/.exec(path);
  if (range) {
    const start = Date.parse(`${range[1]}T00:00:00Z`);
    return Number.isFinite(start) && start <= now && now - start <= 31 * 86_400_000;
  }
  return false;
}

// ── FX proxy ─────────────────────────────────────────────────────────────

async function fx(url, env, cors) {
  const path = url.pathname.slice('/fx/'.length);
  // Only the requests the site makes, so nobody can use this as an open proxy or fill the cache
  // with endless distinct keys: latest, a year-end date, or a range starting in the last 31 days, base USD.
  if (!fxPathAllowed(path)) return json({ error: 'Bad FX path' }, 400, cors);
  const params = new URLSearchParams(url.search);
  if ([...params.keys()].some((k) => k !== 'base') || (params.has('base') && params.get('base') !== 'USD')) {
    return json({ error: 'Bad FX query' }, 400, cors);
  }
  const search = params.has('base') ? '?base=USD' : '';
  const upstream = `https://api.frankfurter.dev/v1/${path}${search}`;
  // A fixed past date never changes; "latest" and open-ended ranges do.
  const isHistorical = /^\d{4}-\d{2}-\d{2}$/.test(path) && path < new Date().toISOString().slice(0, 10);
  const ttl = isHistorical ? FX_HISTORY_TTL : FX_LIVE_TTL;

  const store = createStore(env);
  const key = `fx:${path}${search}`;
  const cached = await store.get(key);
  if (cached && Date.now() - cached.fetchedAt < ttl) {
    return json(cached.body, 200, { ...cors, 'Cache-Control': `public, max-age=${Math.round(ttl / 1000)}` });
  }
  const response = await fetch(upstream);
  if (!response.ok) {
    if (cached) return json(cached.body, 200, cors);
    return json({ error: `Frankfurter returned ${response.status}` }, 502, cors);
  }
  const body = await response.json();
  // A full KV quota shouldn't break the feature: serve the fresh copy uncached.
  await store.put(key, { fetchedAt: Date.now(), body }).catch(() => {});
  return json(body, 200, { ...cors, 'Cache-Control': `public, max-age=${Math.round(ttl / 1000)}` });
}

// ── Storage: KV when bound, otherwise the datacentre's Cache API ──────────

// Lives as long as the isolate; saves KV reads on warm requests.
const memory = new Map();

export function createStore(env) {
  if (env.__memoryStore) return env.__memoryStore; // local runner / tests
  const backing = env.FEED_CACHE ? kvStore(env.FEED_CACHE) : cacheApiStore();
  return {
    async get(key) {
      if (memory.has(key)) return memory.get(key);
      const value = await backing.get(key);
      if (value) memory.set(key, value);
      return value;
    },
    async put(key, value) {
      memory.set(key, value);
      await backing.put(key, value);
    },
  };
}

function kvStore(kv) {
  return {
    get: (key) => kv.get(key, 'json'),
    put: (key, value) => kv.put(key, JSON.stringify(value)),
  };
}

/** Works on custom domains only: on workers.dev, Cache API writes don't persist. */
function cacheApiStore() {
  const cache = caches.default;
  const toRequest = (key) => new Request(`https://worldview-feed.internal/${encodeURIComponent(key)}`);
  return {
    async get(key) {
      const hit = await cache.match(toRequest(key));
      return hit ? hit.json() : null;
    },
    put(key, value) {
      // Kept for 30 days; freshness is decided by our own fetchedAt, so stale copies remain usable.
      return cache.put(toRequest(key), new Response(JSON.stringify(value), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=2592000' },
      }));
    },
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim());
  const origin = request.headers.get('Origin');
  const allow = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
