/**
 * Cache Subsystem Interfaces & Types.
 *
 * Defines the clean cache abstraction (ICacheService), metrics contracts,
 * and key validation rules for CAUSECHAIN.
 */

export interface CacheMetrics {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  errors: number;
  bypasses: number;
  status: 'connected' | 'degraded' | 'disabled' | 'fallback';
}

export interface CacheOptions {
  ttlSeconds?: number;
}

export interface ICacheService {
  /**
   * Retrieves a cached item by key, or returns null if expired/missing.
   */
  get<T>(key: string): Promise<T | null>;

  /**
   * Stores an item in cache with an optional time-to-live in seconds.
   */
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;

  /**
   * Deletes a specific cached item.
   */
  delete(key: string): Promise<void>;

  /**
   * Deletes all keys matching a prefix/pattern (e.g. for project invalidation).
   */
  deletePattern(pattern: string): Promise<number>;

  /**
   * Returns true if the cache service is active and responsive.
   */
  isAvailable(): boolean;

  /**
   * Returns operational metrics for cache monitoring.
   */
  getMetrics(): CacheMetrics;

  /**
   * Gracefully closes underlying connections (e.g. Redis client).
   */
  disconnect(): Promise<void>;
}
