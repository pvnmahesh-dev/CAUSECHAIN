import crypto from 'crypto';

/**
 * Cache Key Builder with Project Isolation and Security Guards.
 *
 * Requirements:
 * - Define cache keys with project/user isolation.
 * - Avoid caching sensitive evidence contents, credentials, or authorization decisions.
 * - Prevent stale permission data from bypassing RBAC.
 */

const FORBIDDEN_KEY_PATTERNS = [
  /password/i,
  /token/i,
  /secret/i,
  /auth(?:enticat|oriz)/i,
  /session/i,
  /permission/i,
  /credential/i,
  /evidence_binary/i,
  /bearer/i,
];

/**
 * Validates that a cache key does not target prohibited sensitive domains.
 * Throws an explicit error if a prohibited key pattern is detected.
 */
export function assertCacheableKey(key: string): void {
  for (const pattern of FORBIDDEN_KEY_PATTERNS) {
    if (pattern.test(key)) {
      throw new Error(
        `Prohibited cache key '${key}': Caching credentials, authentication tokens, authorization checks, or binary evidence contents is strictly prohibited.`
      );
    }
  }
}

export class CacheKeyBuilder {
  private prefix: string;

  constructor(prefix = 'causechain:') {
    this.prefix = prefix.endsWith(':') ? prefix : `${prefix}:`;
  }

  /**
   * Generates a project-isolated decision list cache key.
   */
  public projectDecisions(projectId: string, filterParams?: Record<string, any>): string {
    const cleanProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
    let filterHash = 'all';
    if (filterParams && Object.keys(filterParams).length > 0) {
      const sorted = Object.keys(filterParams)
        .sort()
        .map((k) => `${k}=${filterParams[k]}`)
        .join('&');
      filterHash = crypto.createHash('sha256').update(sorted).digest('hex').slice(0, 12);
    }
    const key = `${this.prefix}proj:${cleanProjectId}:decisions:${filterHash}`;
    assertCacheableKey(key);
    return key;
  }

  /**
   * Generates a project-isolated decision summary / aggregate cache key.
   */
  public projectSummary(projectId: string): string {
    const cleanProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `${this.prefix}proj:${cleanProjectId}:summary`;
    assertCacheableKey(key);
    return key;
  }

  /**
   * Generates a global public statistics key.
   */
  public globalStats(): string {
    const key = `${this.prefix}stats:global`;
    assertCacheableKey(key);
    return key;
  }

  /**
   * Generates an invalidation pattern for a specific project.
   */
  public projectPattern(projectId: string): string {
    const cleanProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
    return `${this.prefix}proj:${cleanProjectId}:*`;
  }
}

export const cacheKeyBuilder = new CacheKeyBuilder();
