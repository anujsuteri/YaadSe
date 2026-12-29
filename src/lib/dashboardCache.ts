// Lightweight in-memory SWR + in-flight deduplication cache for dashboard reads.
// Gives instant 0ms tab switches while keeping server state fresh in the background.

interface CacheEntry<T = unknown> {
  data: T;
  updatedAt: number;
}

const cacheStore = new Map<string, CacheEntry>();
const inFlightStore = new Map<string, Promise<unknown>>();

export const DEFAULT_CACHE_TTL_MS = 25_000;

export function peekCached<T>(key: string): T | null {
  const entry = cacheStore.get(key);
  return entry ? (entry.data as T) : null;
}

export function isCacheFresh(key: string, maxAgeMs = DEFAULT_CACHE_TTL_MS): boolean {
  const entry = cacheStore.get(key);
  if (!entry) return false;
  return Date.now() - entry.updatedAt < maxAgeMs;
}

export function setCached<T>(key: string, data: T): T {
  cacheStore.set(key, { data, updatedAt: Date.now() });
  return data;
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    cacheStore.clear();
    inFlightStore.clear();
    return;
  }
  for (const key of cacheStore.keys()) {
    if (key === prefix || key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
  for (const key of inFlightStore.keys()) {
    if (key === prefix || key.startsWith(prefix)) {
      inFlightStore.delete(key);
    }
  }
}

export function clearAllDashboardCache(): void {
  cacheStore.clear();
  inFlightStore.clear();
}

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: { maxAgeMs?: number; force?: boolean }
): Promise<T> {
  const maxAgeMs = options?.maxAgeMs ?? DEFAULT_CACHE_TTL_MS;
  const force = Boolean(options?.force);

  if (!force) {
    const existing = cacheStore.get(key);
    if (existing && Date.now() - existing.updatedAt < maxAgeMs) {
      return existing.data as T;
    }
    const pending = inFlightStore.get(key);
    if (pending) {
      return pending as Promise<T>;
    }
  }

  const request = fetcher()
    .then((data) => {
      cacheStore.set(key, { data, updatedAt: Date.now() });
      return data;
    })
    .finally(() => {
      if (inFlightStore.get(key) === request) {
        inFlightStore.delete(key);
      }
    });

  inFlightStore.set(key, request);
  return request;
}
