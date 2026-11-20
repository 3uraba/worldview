/**
 * Tiny localStorage cache. Storage can be full, blocked or wiped at any time, so
 * every call is best-effort: a miss just means we fetch again.
 */
const PREFIX = 'worldview:';

export function readCache(key, maxAgeMs) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { at, data } = JSON.parse(raw);
    return Date.now() - at < maxAgeMs ? data : null;
  } catch {
    return null;
  }
}

/** The stored entry whatever its age, for when a refetch fails: {at, data} or null. */
export function readCacheEntry(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeCache(key, data) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // Quota exceeded or storage blocked; caching is only an optimisation.
  }
}
