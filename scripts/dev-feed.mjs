/**
 * Runs the market feed Worker locally under Node, no Wrangler needed.
 *
 *   npm run feed      → http://localhost:8787/api  (npm run dev proxies /api here)
 *
 * Reads ALPHAVANTAGE_KEY from the environment or from .env. Cache is in memory.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import worker from '../worker/src/index.js';

const PORT = Number(process.env.PORT) || 8787;

function loadDotEnv() {
  try {
    for (const line of readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (match && !(match[1] in process.env)) process.env[match[1]] = match[2];
    }
  } catch {
    // no .env
  }
}
loadDotEnv();

const memory = new Map();
const env = {
  ALPHAVANTAGE_KEY: process.env.ALPHAVANTAGE_KEY,
  ALLOWED_ORIGINS: '*',
  __memoryStore: {
    get: async (key) => memory.get(key) ?? null,
    put: async (key, value) => { memory.set(key, value); },
  },
};
const ctx = { waitUntil: (promise) => promise.catch((error) => console.warn('[feed] background:', error.message)) };

createServer(async (req, res) => {
  const request = new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers: req.headers });
  const response = await worker.fetch(request, env, ctx);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
  console.log(`[feed] ${req.method} ${req.url} → ${response.status}`);
}).listen(PORT, () => {
  console.log(`[feed] http://localhost:${PORT}/api  (commodities ${env.ALPHAVANTAGE_KEY ? 'on' : 'off: set ALPHAVANTAGE_KEY in .env'})`);
});
