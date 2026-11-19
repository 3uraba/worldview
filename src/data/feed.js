/**
 * Base URL of the WorldView market feed (the Cloudflare Worker in /worker), or null.
 * Without it the app still runs: FX goes direct to Frankfurter, commodities are hidden.
 */
export const FEED_URL = (import.meta.env?.VITE_FEED_URL || '').replace(/\/$/, '') || null;
