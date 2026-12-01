import { ICacheService, CacheMetrics } from './cache.types';
import { assertCacheableKey } from './cacheKeyBuilder';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

/**
 * In-Memory Cache Adapter.
 *
 * Provides high-speed in-process caching for standalone execution, testing,
 * and automatic fallback when Redis is unavailable.
 */
export class MemoryCacheAdapter implements ICacheService {
  private store = new Map<string, MemoryCacheEntry>();
  private metrics: CacheMetrics = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    errors: 0,
    bypasses: 0,
    status: 'connected',
  };

  constructor(private defaultTtlSec = 300) {}

  public async get<T>(key: string): Promise<T | null> {
    assertCacheableKey(key);
    const entry = this.store.get(key);
    if (!entry) {
      this.metrics.misses++;
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.metrics.misses++;
      return null;
    }

    this.metrics.hits++;
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      this.store.delete(key);
      this.metrics.errors++;
      return null;
    }
  }

  public async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    assertCacheableKey(key);
    const ttl = ttlSeconds !== undefined && ttlSeconds > 0 ? ttlSeconds : this.defaultTtlSec;
    const expiresAt = Date.now() + ttl * 1000;
    try {
      this.store.set(key, {
        value: JSON.stringify(value),
        expiresAt,
      });
      this.metrics.sets++;
    } catch {
      this.metrics.errors++;
    }
  }

  public async delete(key: string): Promise<void> {
    if (this.store.delete(key)) {
      this.metrics.deletes++;
    }
  }

  public async deletePattern(pattern: string): Promise<number> {
    const regexStr = '^' + pattern.replace(/\*/g, '.*') + '$';
    const regex = new RegExp(regexStr);
    let deletedCount = 0;

    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
        deletedCount++;
      }
    }

    this.metrics.deletes += deletedCount;
    return deletedCount;
  }

  public isAvailable(): boolean {
    return true;
  }

  public getMetrics(): CacheMetrics {
    return { ...this.metrics };
  }

  public async disconnect(): Promise<void> {
    this.store.clear();
  }
}
