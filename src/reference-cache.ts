export type ReferenceStorage = {
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<void>;
};

type CacheEntry<T> = { version: 1; savedAt: number; expiresAt: number; value: T };
let storage: ReferenceStorage | null = null;

export function configureReferenceStorage(value: ReferenceStorage) {
  storage = value;
}

export function createReferenceCache<T>(namespace: string, ttlMs: number, valid: (value: unknown, key: string) => value is T, maxEntries = 512) {
  const memory = new Map<string, CacheEntry<T>>();
  const pending = new Map<string, Promise<T>>();
  const remember = (key: string, entry: CacheEntry<T>) => {
    memory.delete(key);
    memory.set(key, entry);
    if (memory.size > maxEntries) memory.delete(memory.keys().next().value!);
  };
  const fresh = (entry: CacheEntry<T>, key: string, now: number) => entry.version === 1
    && Number.isFinite(entry.savedAt) && entry.savedAt <= now
    && Number.isFinite(entry.expiresAt) && entry.expiresAt > now
    && entry.expiresAt <= entry.savedAt + ttlMs && valid(entry.value, key);

  return {
    /** 离线展示可复用已过期但格式、形态仍匹配的静态图鉴。常规查询仍按原有效期刷新。 */
    async readSaved(key: string): Promise<T | undefined> {
      const cached = memory.get(key);
      if (cached) return cached.value;
      try {
        const text = await storage?.read(`${namespace}:${key}`);
        if (!text) return undefined;
        const entry = JSON.parse(text) as CacheEntry<T>;
        if (entry?.version !== 1 || !valid(entry.value, key)) return undefined;
        remember(key, entry);
        return entry.value;
      } catch {
        return undefined;
      }
    },
    async get(key: string, fetchValue: () => Promise<T>): Promise<T> {
      const cached = memory.get(key);
      if (cached && fresh(cached, key, Date.now())) {
        remember(key, cached);
        return cached.value;
      }
      const existing = pending.get(key);
      if (existing) return existing;
      const request = (async () => {
        const storeKey = `${namespace}:${key}`;
        try {
          const saved = await storage?.read(storeKey);
          if (saved) {
            const entry = JSON.parse(saved) as CacheEntry<T>;
            if (entry && fresh(entry, key, Date.now())) {
              remember(key, entry);
              return entry.value;
            }
          }
        } catch {
          // Missing, damaged or unreadable local data falls back to the API.
        }
        const value = await fetchValue();
        if (!valid(value, key)) throw new Error('图鉴数据格式异常，请稍后重试。');
        const savedAt = Date.now();
        const entry: CacheEntry<T> = { version: 1, savedAt, expiresAt: savedAt + ttlMs, value };
        remember(key, entry);
        try {
          await storage?.write(storeKey, JSON.stringify(entry));
        } catch {
          // Cache writes are optional; successful API data remains usable in memory.
        }
        return value;
      })();
      pending.set(key, request);
      try {
        return await request;
      } finally {
        if (pending.get(key) === request) pending.delete(key);
      }
    },
  };
}
