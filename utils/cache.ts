import { canonicalUrlKey } from './urlCleaner';
import { getMetadataCache, setMetadataCache } from './db';

export class TTLCache<T> {
  private cache = new Map<string, { data: T; expires: number }>();

  constructor(private ttlMs: number, private maxSize = 500) {}

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (entry.expires < Date.now()) {
      this.cache.delete(key);
      return undefined;
    }
    // Map iterates in insertion order, so deleting and re-setting moves this
    // entry to the most-recently-used end in O(1) — no separate lastUsed
    // field or full-scan needed to find the LRU victim in set() below.
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.data;
  }

  set(key: string, data: T): void {
    this.cache.delete(key); // drop any existing position before re-inserting at MRU end
    if (this.cache.size >= this.maxSize) {
      const lruKey = this.cache.keys().next().value; // oldest entry = least-recently-used
      if (lruKey !== undefined) this.cache.delete(lruKey);
    }
    this.cache.set(key, { data, expires: Date.now() + this.ttlMs });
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

/** Cheap 32-bit string hash (FNV-ish, non-cryptographic) — just needs to be a
 * short, collision-unlikely SQLite primary key, not secure. */
function hashKey(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

/** Same normalization both fetchLinkMetadata (linkPreview.ts) and
 * fetchOEmbed (oEmbed.ts) key their caches on, so the same URL spelling hits
 * the same cache entry regardless of which one populated it, AND regardless
 * of www/trailing-slash/query-order/fragment differences (canonicalUrlKey,
 * plan §4.4). Previously linkPreview keyed on a weaker normalization while
 * oEmbed keyed on the raw URL, so a cache warmed by one was invisible to the
 * other even for an identical page. */
export function metadataCacheKey(url: string): string {
  return canonicalUrlKey(url);
}

// One disk-backed schema version per T — bump when a caller's extraction
// logic changes shape in a way that would make an old cached row wrong
// (e.g. Phase 4's charset fix or a new placeholder-title rule). A stored row
// whose version doesn't match the current one is treated as a miss rather
// than parsed, so no migration is needed to invalidate it — it just falls
// out of the 24h TTL / LRU-by-cached_at reaping like any other stale row.
const SCHEMA_VERSION = 1;

interface DiskEnvelope<T> {
  v: number;
  data: T;
}

const DISK_TTL_MS = 24 * 60 * 60 * 1000; // 24h — titles don't churn often

/**
 * A TTLCache whose entries also persist to the SQLite metadata_cache table
 * (utils/db.ts), so a cold app start doesn't have to re-fetch everything the
 * in-memory cache lost. Read-through: memory → disk → miss. Write-through:
 * memory is updated synchronously; the disk write is fire-and-forget so it
 * never adds latency to the fetch path that just populated the cache.
 *
 * `namespace` prefixes the disk key so two PersistentTTLCache instances
 * keyed on the same URL (html-metadata vs oEmbed) don't collide in the
 * shared metadata_cache table.
 */
export class PersistentTTLCache<T> extends TTLCache<T> {
  constructor(ttlMs: number, maxSize: number, private namespace: string) {
    super(ttlMs, maxSize);
  }

  private diskKey(key: string): string {
    return hashKey(`${this.namespace}:${key}`);
  }

  async getAsync(key: string): Promise<T | undefined> {
    const mem = this.get(key);
    if (mem !== undefined) return mem;

    try {
      const raw = await getMetadataCache(this.diskKey(key));
      if (!raw) return undefined;
      const envelope = JSON.parse(raw) as DiskEnvelope<T>;
      if (envelope.v !== SCHEMA_VERSION) return undefined;
      this.set(key, envelope.data);
      return envelope.data;
    } catch {
      return undefined;
    }
  }

  async setAsync(key: string, data: T): Promise<void> {
    this.set(key, data);
    const envelope: DiskEnvelope<T> = { v: SCHEMA_VERSION, data };
    setMetadataCache(this.diskKey(key), key, JSON.stringify(envelope), DISK_TTL_MS).catch(() => {});
  }
}
