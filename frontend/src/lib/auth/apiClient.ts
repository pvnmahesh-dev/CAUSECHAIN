/**
 * CAUSECHAIN Authorized API Client Foundation
 *
 * Security & Reliability Contracts:
 * 1. Bearer Token Injection:
 *    Automatically fetches the active in-memory access token from the single-flight coordinator
 *    and attaches it as 'Authorization: Bearer <token>'.
 *
 * 2. Infinite Retry Prevention:
 *    If an API request returns HTTP 401 Unauthorized, triggers coordinator refresh at most ONCE.
 *    Subsequent 401 responses on the retried request fail immediately without further retry loops.
 *
 * 3. Mutation Safety (Non-Idempotent Protection):
 *    Safe/idempotent methods (GET, HEAD, OPTIONS, PUT) are automatically retried once after token refresh.
 *    Non-idempotent mutations (POST, PATCH, DELETE) are NOT automatically retried, even if an
 *    Idempotency-Key header is present, because the backend does not yet implement idempotency caching.
 *    Mutations fail immediately on 401 unless the caller explicitly opts in with allowMutationRetry: true.
 *
 * 4. Zero Browser Storage:
 *    Zero interaction with localStorage, sessionStorage, or client-accessible cookies.
 */

import {
  TokenRefreshCoordinator,
  defaultRefreshCoordinator,
} from './tokenRefreshCoordinator';
import { clearAccessToken } from './tokenManager';
import { resolveApiUrl } from '../config/apiUrl';

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  allowMutationRetry?: boolean;
  timeoutMs?: number;
}

export class AuthenticationError extends Error {
  public readonly status = 401;
  constructor(message: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly data?: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export class ApiClient {
  private baseUrl: string;
  private coordinator: TokenRefreshCoordinator;

  constructor(baseUrl?: string, coordinator?: TokenRefreshCoordinator) {
    this.baseUrl = baseUrl || resolveApiUrl();
    this.coordinator = coordinator || defaultRefreshCoordinator;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public getCoordinator(): TokenRefreshCoordinator {
    return this.coordinator;
  }

  /**
   * Primary request method with Bearer token injection and single-retry on 401.
   */
  public async request<T = unknown>(
    endpoint: string,
    options: ApiRequestOptions = {}
  ): Promise<T> {
    return this.executeRequest<T>(endpoint, options, false);
  }

  private async executeRequest<T = unknown>(
    endpoint: string,
    options: ApiRequestOptions,
    isRetry: boolean
  ): Promise<T> {
    const url = endpoint.startsWith('http') ? endpoint : `${this.baseUrl}${endpoint}`;
    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});

    // Ensure JSON accept header by default
    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json');
    }

    // Attach in-memory access token unless explicitly skipped
    let tokenUsed: string | null = null;
    if (!options.skipAuth) {
      try {
        const token = await this.coordinator.getValidAccessToken();
        if (token) {
          tokenUsed = token;
          headers.set('Authorization', `Bearer ${token}`);
        }
      } catch (authErr) {
        // If getting token fails (e.g. session expired), throw AuthenticationError immediately
        throw new AuthenticationError(
          authErr instanceof Error ? authErr.message : 'FAILED_TO_OBTAIN_ACCESS_TOKEN'
        );
      }
    }

    const fetchOptions: RequestInit = {
      ...options,
      method,
      headers,
    };

    let response: Response;
    try {
      response = await fetch(url, fetchOptions);
    } catch (networkErr) {
      throw new Error(`NETWORK_ERROR: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`);
    }

    // Handle 401 Unauthorized
    if (response.status === 401 && !options.skipAuth) {
      // 1. Prevent infinite retry loops: only retry once
      if (isRetry) {
        clearAccessToken();
        throw new AuthenticationError('AUTHENTICATION_FAILED: Refresh token or session expired.');
      }

      // 2. Non-idempotent mutation safeguard
      // Safe idempotent methods (GET, HEAD, OPTIONS, PUT) are automatically retried once.
      // Non-idempotent mutations (POST, PATCH, DELETE) are NOT automatically retried, even if an
      // Idempotency-Key header is present, until the backend implements and enforces idempotency caching.
      const isIdempotentMethod = ['GET', 'HEAD', 'OPTIONS', 'PUT'].includes(method);
      const isMutationRetryPermitted = isIdempotentMethod || (options.allowMutationRetry === true);

      if (!isMutationRetryPermitted) {
        throw new AuthenticationError(
          `MUTATION_RETRY_SUPPRESSED: Request ${method} ${endpoint} returned 401. Automatic retry was suppressed to prevent duplicate mutations. Set allowMutationRetry: true to override.`
        );
      }

      // 3. Attempt single-flight token refresh
      try {
        await this.coordinator.refreshAccessToken(tokenUsed);
      } catch (refreshErr) {
        clearAccessToken();
        throw new AuthenticationError(
          `SESSION_EXPIRED: Token refresh failed (${refreshErr instanceof Error ? refreshErr.message : String(refreshErr)}).`
        );
      }

      // 4. Retry the request exactly once with new token
      return this.executeRequest<T>(endpoint, options, true);
    }

    // Handle other HTTP errors
    if (!response.ok) {
      let errorBody: unknown;
      try {
        errorBody = await response.json();
      } catch {
        errorBody = await response.text();
      }
      throw new ApiError(response.status, `HTTP ${response.status}: ${response.statusText}`, errorBody);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return null as T;
    }

    // Parse JSON response
    try {
      const data: T = await response.json();
      return data;
    } catch {
      return (await response.text()) as unknown as T;
    }
  }

  // Convenience Typed HTTP Methods
  public async get<T = unknown>(endpoint: string, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  public async post<T = unknown>(endpoint: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    const headers = new Headers(options?.headers || {});
    if (body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public async put<T = unknown>(endpoint: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    const headers = new Headers(options?.headers || {});
    if (body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public async patch<T = unknown>(endpoint: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    const headers = new Headers(options?.headers || {});
    if (body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public async delete<T = unknown>(endpoint: string, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

// Export default singleton instance
export const apiClient = new ApiClient();
