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
});
