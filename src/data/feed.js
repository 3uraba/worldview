/**
 * Where the market feed lives. By default it's /api on the site's own origin: the same
 * Worker serves the site and the feed, and `npm run dev` proxies /api to `npm run feed`.
 * Set VITE_FEED_URL to point elsewhere, or to "off" to run without it.
 */
const configured = (import.meta.env?.VITE_FEED_URL ?? '').trim();
export const FEED_URL = configured === 'off' ? null : (configured || '/api').replace(/\/$/, '');
