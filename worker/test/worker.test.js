import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { cleanSeries } from '../src/index.js';

let calls;
let responder;
const memory = new Map();
const env = () => ({
  ALPHAVANTAGE_KEY: 'k',
  __memoryStore: { get: async (k) => memory.get(k) ?? null, put: async (k, v) => { memory.set(k, v); } },
});
const background = [];
const ctx = { waitUntil: (p) => background.push(p) };

beforeEach(() => {
  calls = [];
  memory.clear();
  background.length = 0;
  responder = (url) => {
    const fn = new URL(url).searchParams.get('function');
    const interval = new URL(url).searchParams.get('interval');
    if (interval === 'daily') return { Information: 'premium' };
    return { name: fn, unit: 'u', data: [{ date: '2024-02-01', value: '2' }, { date: '2024-01-01', value: '.' }, { date: '1980-01-01', value: '1' }] };
  };
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify(responder(String(url))), { headers: { 'Content-Type': 'application/json' } });
  };
});

// Spacing between upstream calls is real time; keep tests quick by stubbing setTimeout.
globalThis.setTimeout = (fn) => { fn(); return 0; };

const get = (path, e = env()) => worker.fetch(new Request(`http://feed${path}`, { headers: { Origin: 'http://x' } }), e, ctx);

test('cleanSeries drops placeholders, sorts oldest first, trims monthly to 1989+', () => {
  const out = cleanSeries([{ date: '2024-02-01', value: '2' }, { date: '2024-01-01', value: '.' }, { date: '1980-01-01', value: '1' }], 'monthly');
  assert.deepEqual(out, [{ date: '2024-02-01', value: 2 }]);
});

test('commodities: first request fetches, second is served from cache', async () => {
  const e = env();
  const first = await (await get('/api/commodities', e)).json();
  assert.equal(first.items.length, 10);
  assert.equal(first.items[0].daily, null, 'daily failed so it is null');
  assert.deepEqual(first.items[0].monthly, [{ date: '2024-02-01', value: 2 }]);
  const upstreamCalls = calls.length;
  assert.equal(upstreamCalls, 13);
  await get('/api/commodities', e);
  assert.equal(calls.length, upstreamCalls, 'no new upstream calls: failures are backed off, successes cached');
});

test('commodities: quota error keeps the last good copy', async () => {
  const e = env();
  await get('/api/commodities', e);
  for (const [key, value] of memory) memory.set(key, { ...value, fetchedAt: 0 }); // make everything stale
  responder = () => ({ Note: 'quota' });
  const body = await (await get('/api/commodities', e)).json();
  await Promise.all(background);
  assert.equal(body.items.length, 10);
  assert.deepEqual([...memory.values()].filter((v) => !v.failed)[0].data, [{ date: '2024-02-01', value: 2 }]);
});

test('commodities without a key is a clear 503', async () => {
  const res = await get('/api/commodities', { __memoryStore: env().__memoryStore });
  assert.equal(res.status, 503);
});

test('fx proxies to Frankfurter and rejects odd paths', async () => {
  responder = () => ({ base: 'USD', rates: { JPY: 150 } });
  const res = await get('/api/fx/latest?base=USD');
  assert.equal(res.status, 200);
  assert.equal(calls[0], 'https://api.frankfurter.dev/v1/latest?base=USD');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal((await get('/api/fx/a%2F..%2Fsecret')).status, 400);
  assert.equal((await get('/api/fx/latest?base=USD&x=1')).status, 400);
  assert.equal((await get('/api/fx/latest?base=EUR')).status, 400);
  assert.equal((await get('/api/fx/1985-12-31?base=USD')).status, 400);
  assert.equal((await get('/api/fx/2001-06-15?base=USD')).status, 400);
  assert.equal((await get('/api/fx/2000-01-01..?base=USD')).status, 400);
  assert.equal((await get('/api/fx/2001-12-31?base=USD')).status, 200);
});

test('fx allows only the paths the site uses', async () => {
  const { fxPathAllowed } = await import('../src/index.js');
  const now = Date.parse('2026-12-14T12:00:00Z');
  assert.equal(fxPathAllowed('latest', now), true);
  assert.equal(fxPathAllowed('2025-12-31', now), true);
  assert.equal(fxPathAllowed('2026-12-31', now), false);
  assert.equal(fxPathAllowed('2026-12-02..', now), true);
  assert.equal(fxPathAllowed('2026-10-01..', now), false);
  assert.equal(fxPathAllowed('..', now), false);
});

test('quota error stops the refresh run after the first call', async () => {
  responder = () => ({ Information: 'Our standard API rate limit is 25 requests per day.' });
  const body = await (await get('/api/commodities')).json();
  assert.equal(calls.length, 1, 'only one upstream call is spent once the quota error is seen');
  assert.equal(body.items.length, 0);
  const again = await get('/api/commodities');
  await again.json();
  assert.equal(calls.length, 1, 'failures are backed off, not retried per request');
});

test('concurrent first requests share one refresh', async () => {
  const e = env();
  await Promise.all([get('/api/commodities', e), get('/api/commodities', e), get('/api/commodities', e)]);
  assert.equal(calls.length, 13);
});

test('health reports per-series state without leaking the key', async () => {
  responder = () => ({ Note: 'bad call apikey=SECRET123' });
  await get('/api/commodities');
  const h = await (await get('/api/health')).json();
  assert.equal(h.commodities, true);
  assert.match(h.series['WTI:monthly'], /^failed/);
  assert.ok(!JSON.stringify(h).includes('SECRET123'));
});

test('health never repeats the key from Alpha Vantage message text', async () => {
  const e = { ...env(), ALPHAVANTAGE_KEY: 'TESTKEY12345' };
  responder = () => ({ Information: 'We have detected your API key as TESTKEY12345 and our standard API rate limit is 25 requests per day.' });
  await get('/api/commodities', e);
  const h = await (await get('/api/health', e)).json();
  assert.equal(h.series['WTI:monthly'].replace(/^failed \d+ min ago: /, ''), 'daily quota reached');
  assert.ok(!JSON.stringify(h).includes('TESTKEY12345'));
  const stored = JSON.stringify([...memory.values()]);
  assert.ok(!stored.includes('TESTKEY12345'), 'the key is not stored either');
});

test('scrub removes the key in every form', async () => {
  const { scrub } = await import('../src/index.js');
  assert.equal(scrub('url apikey=ABCDEFGH12&x=1', 'ABCDEFGH12'), 'url apikey=…&x=1');
  assert.equal(scrub('detected your API key as ABCDEFGH12 and', ''), 'detected your API key as … and');
  assert.equal(scrub('raw ABCDEFGH12 here', 'ABCDEFGH12'), 'raw … here');
});
