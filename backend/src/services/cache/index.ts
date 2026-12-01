import { config } from '../../config/env';
import { ICacheService, CacheMetrics } from './cache.types';
import { MemoryCacheAdapter } from './memoryCache.adapter';
import { RedisCacheAdapter } from './redisCache.adapter';
import { cacheKeyBuilder, assertCacheableKey } from './cacheKeyBuilder';

export * from './cache.types';
export * from './cacheKeyBuilder';
export * from './memoryCache.adapter';
export * from './redisCache.adapter';

/**
 * Unified Cache Manager for CAUSECHAIN.
 *
 * Implements the optional Redis performance caching layer with automatic fallback.
 * PostgreSQL remains authoritative at all times.
 * Caching failure never blocks or degrades core application functionality.
 */
export class CacheManager {
  private primaryAdapter: ICacheService;
  private fallbackAdapter: ICacheService;
  private enabled: boolean;

  constructor(options?: { enabled?: boolean; redisUrl?: string; defaultTtlSec?: number }) {
    this.enabled = options?.enabled !== undefined ? options.enabled : config.redis.enabled;
    const redisUrl = options?.redisUrl || config.redis.url;
    const defaultTtlSec = options?.defaultTtlSec || config.redis.defaultTtlSec;

    this.fallbackAdapter = new MemoryCacheAdapter(defaultTtlSec);

    if (this.enabled) {
      this.primaryAdapter = new RedisCacheAdapter(redisUrl, defaultTtlSec);
    } else {
      this.primaryAdapter = this.fallbackAdapter;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isAvailable(): boolean {
    if (!this.enabled) return false;
    return this.primaryAdapter.isAvailable();
  }

  public async get<T>(key: string): Promise<T | null> {
    assertCacheableKey(key);
    if (!this.enabled) {
      return null;
    }

    try {
      if (this.primaryAdapter.isAvailable()) {
        const val = await this.primaryAdapter.get<T>(key);
        if (val !== null) return val;
      }
      return await this.fallbackAdapter.get<T>(key);
    } catch {
      return null;
    }
  }

  public async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    assertCacheableKey(key);
    if (!this.enabled) {
      return;
    }

    try {
      if (this.primaryAdapter.isAvailable()) {
        await this.primaryAdapter.set(key, value, ttlSeconds);
      }
      await this.fallbackAdapter.set(key, value, ttlSeconds);
    } catch {
      // Best-effort cache write; never crash caller
    }
  }

  /**
   * Transparent Read-Through Cache Pattern:
   * 1. Attempts cache retrieval.
   * 2. On miss, error, or disabled cache: invokes fetcher() from PostgreSQL.
   * 3. Stores authoritative database result in cache asynchronously.
   * 4. Returns database result.
   */
  public async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds?: number
  ): Promise<T> {
    assertCacheableKey(key);

    if (this.enabled) {
      try {
        const cached = await this.get<T>(key);
        if (cached !== null) {
          return cached;
        }
      } catch {
        // Fall through to authoritative database query
      }
    }

    // Authoritative database execution
    const freshData = await fetcher();

    if (this.enabled && freshData !== undefined && freshData !== null) {
      try {
        await this.set(key, freshData, ttlSeconds);
      } catch {
        // Cache persistence failure is non-fatal
      }
    }

    return freshData;
  }

  public async delete(key: string): Promise<void> {
    try {
      await this.primaryAdapter.delete(key);
      await this.fallbackAdapter.delete(key);
    } catch {
      // Ignored
    }
  }

  /**
   * Invalidates all cached queries for a given project (e.g. after decision mutation).
   */
  public async invalidateProject(projectId: string): Promise<number> {
    const pattern = cacheKeyBuilder.projectPattern(projectId);
    let count = 0;
    try {
      count += await this.primaryAdapter.deletePattern(pattern);
      if (this.primaryAdapter !== this.fallbackAdapter) {
        count += await this.fallbackAdapter.deletePattern(pattern);
      }
    } catch {
      // Ignored
    }
    return count;
  }

  public getMetrics(): CacheMetrics {
    const primary = this.primaryAdapter.getMetrics();
    const fallback = this.fallbackAdapter.getMetrics();
    return {
      hits: primary.hits + fallback.hits,
      misses: primary.misses + fallback.misses,
      sets: primary.sets + fallback.sets,
      deletes: primary.deletes + fallback.deletes,
      errors: primary.errors + fallback.errors,
      bypasses: primary.bypasses + fallback.bypasses,
      status: this.enabled ? primary.status : 'disabled',
    };
  }

  public async disconnect(): Promise<void> {
    await this.primaryAdapter.disconnect();
    await this.fallbackAdapter.disconnect();
  }
}

export const cacheService = new CacheManager();
export default cacheService;
