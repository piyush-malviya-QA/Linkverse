import { getMetadataCache, setMetadataCache } from './db';

export class TTLCache<T> {
  private cache = new Map<string, { data: T; expires: number; lastUsed: number }>();

  constructor(private ttlMs: number, private maxSize = 500) {}

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (entry.expires < Date.now()) {
      this.cache.delete(key);
      return undefined;
    }
    entry.lastUsed = Date.now();
    return entry.data;
  }

  set(key: string, data: T): void {
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      // evict least recently used entry
      let lruKey: string | undefined;
      let lruTime = Infinity;
      for (const [k, v] of this.cache) {
        if (v.lastUsed < lruTime) {
          lruTime = v.lastUsed;
          lruKey = k;
        }
      }
      if (lruKey) this.cache.delete(lruKey);
    }
    this.cache.set(key, { data, expires: Date.now() + this.ttlMs, lastUsed: Date.now() });
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}

export function hashKey(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

const DISK_TTL_MS = 24 * 60 * 60 * 1000;

export class PersistentTTLCache<T> extends TTLCache<T> {
  async getAsync(key: string): Promise<T | undefined> {
    const mem = this.get(key);
    if (mem !== undefined) return mem;

    try {
      const raw = await getMetadataCache(hashKey(key));
      if (raw) {
        const data = JSON.parse(raw) as T;
        this.set(key, data);
        return data;
      }
    } catch (e) {
      console.warn('[PersistentTTLCache] getAsync failed for key:', key, e);
    }

    return undefined;
  }

  async setAsync(key: string, data: T): Promise<void> {
    this.set(key, data);
    setMetadataCache(hashKey(key), key, JSON.stringify(data), DISK_TTL_MS).catch(() => {});
  }
}
