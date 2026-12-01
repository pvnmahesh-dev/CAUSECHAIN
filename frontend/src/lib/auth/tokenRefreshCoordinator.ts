/**
 * CAUSECHAIN Single-Flight Token Refresh Coordinator
 *
 * Security & Coordination Protocol:
 * 1. Same-Tab Deduplication:
 *    Multiple simultaneous calls within the same browsing context share a single in-flight Promise.
 *
 * 2. Cross-Tab Coordination (Primary Path - Web Locks API):
 *    Uses navigator.locks.request('causechain_auth_refresh') to elect a single worker tab across
 *    all same-origin browser contexts. Once acquired, double-checks if another tab already refreshed
 *    the token before issuing an HTTP request.
 *
 * 3. Cross-Tab Notification (BroadcastChannel):
 *    Communicates refresh completion across tabs via BroadcastChannel('causechain_auth').
 *    Strictly validates message schema, token shape, and timestamps (<10s).
 *    NEVER broadcasts refresh tokens (only newly minted access tokens).
 *
 * 4. Web Locks Fallback (Leader/Waiter Broadcast Protocol):
 *    For browsers without navigator.locks, coordinates via a bounded election protocol over BroadcastChannel.
 *    Protocol Limitations & Fail-Closed Guarantee:
 *    - Inherent Limitation: Inter-tab BroadcastChannel lacks OS-level atomic locks (unlike Web Locks).
 *      Background tab throttling or process pauses can induce network/execution delays.
 *    - Safe Resolution: If any anomaly, conflict, or timeout occurs, the protocol strictly FAILS CLOSED
 *      (rejects with COORDINATION_TIMEOUT or AUTH_SESSION_TERMINATED) rather than permitting parallel
 *      refresh HTTP requests. This prevents refresh token replay attacks and token-family revocation on the server.
 *
 * 5. Zero Browser Storage:
 *    Zero use of localStorage, sessionStorage, or IndexedDB.
 */

import {
  getAccessToken,
  setAccessToken,
  clearAccessToken,
  hasValidAccessToken,
} from './tokenManager';
import { resolveApiUrl } from '../config/apiUrl';

export const REFRESH_COORDINATOR_CONFIG = {
  LOCK_NAME: 'causechain_auth_refresh',
  BROADCAST_CHANNEL_NAME: 'causechain_auth',
  MAX_MESSAGE_AGE_MS: 10000,          // Stale message threshold (10 seconds)
  FALLBACK_ELECTION_WINDOW_MS: 60,     // Election response window for fallback (60 ms)
  FALLBACK_LEADER_TIMEOUT_MS: 6000,    // Maximum time waiter waits for leader (6 seconds)
  SPLIT_BRAIN_GUARD_MS: 25,            // Window to detect conflicting claims (25 ms)
} as const;

export type AuthBroadcastMessage =
  | {
      type: 'REFRESH_SUCCESS';
      accessToken: string;
      timestamp: number;
      tabId: string;
    }
  | {
      type: 'SESSION_TERMINATED';
      reason: string;
      timestamp: number;
      tabId: string;
    }
  | {
      type: 'REFRESH_INQUIRY';
      tabId: string;
      timestamp: number;
    }
  | {
      type: 'REFRESH_IN_PROGRESS';
      leaderId: string;
      timestamp: number;
    }
  | {
      type: 'LEADER_CLAIM';
      leaderId: string;
      timestamp: number;
    };

/**
 * Transport interface decoupling HTTP network requests from coordination logic.
 */
export interface IRefreshTransport {
  executeRefresh(): Promise<{ accessToken: string }>;
}

/**
 * Default implementation calling the backend endpoint with credentials: 'include'.
 */
export class DefaultHttpRefreshTransport implements IRefreshTransport {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || resolveApiUrl();
  }

  async executeRefresh(): Promise<{ accessToken: string }> {
    const response = await fetch(`${this.baseUrl}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include', // Includes HttpOnly refreshToken cookie
      headers: {
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });

    if (!response.ok) {
      throw new Error(`REFRESH_HTTP_ERROR_${response.status}`);
    }

    const data = await response.json();
    if (!data || typeof data.accessToken !== 'string') {
      throw new Error('MALFORMED_REFRESH_RESPONSE: Missing valid accessToken string.');
    }

    return { accessToken: data.accessToken };
  }
}

/**
 * Validates the schema, format, and freshness of an incoming BroadcastChannel message.
 */
export function validateBroadcastMessage(
  data: unknown,
  currentTabId: string,
  now = Date.now()
): AuthBroadcastMessage | null {
  if (!data || typeof data !== 'object') return null;

  const msg = data as Record<string, unknown>;
  if (typeof msg.type !== 'string' || typeof msg.timestamp !== 'number') {
    return null;
  }

  // Reject stale messages (older than MAX_MESSAGE_AGE_MS or future-skewed beyond 2s)
  const age = now - msg.timestamp;
  if (age > REFRESH_COORDINATOR_CONFIG.MAX_MESSAGE_AGE_MS || age < -2000) {
    return null;
  }

  // Ignore echo messages from own tab
  const senderId = (msg.tabId as string) || (msg.leaderId as string) || '';
  if (senderId && senderId === currentTabId) {
    return null;
  }

  // Schema-specific validation
  switch (msg.type) {
    case 'REFRESH_SUCCESS': {
      if (typeof msg.accessToken !== 'string') return null;
      // Validate 3-part JWT structure
      const segments = msg.accessToken.split('.');
      if (segments.length !== 3) return null;
      if (typeof msg.tabId !== 'string') return null;
      return {
        type: 'REFRESH_SUCCESS',
        accessToken: msg.accessToken,
        timestamp: msg.timestamp,
        tabId: msg.tabId,
      };
    }
    case 'SESSION_TERMINATED': {
      if (typeof msg.reason !== 'string' || typeof msg.tabId !== 'string') return null;
      return {
        type: 'SESSION_TERMINATED',
        reason: msg.reason,
        timestamp: msg.timestamp,
        tabId: msg.tabId,
      };
    }
    case 'REFRESH_INQUIRY': {
      if (typeof msg.tabId !== 'string') return null;
      return {
        type: 'REFRESH_INQUIRY',
        tabId: msg.tabId,
        timestamp: msg.timestamp,
      };
    }
    case 'REFRESH_IN_PROGRESS': {
      if (typeof msg.leaderId !== 'string') return null;
      return {
        type: 'REFRESH_IN_PROGRESS',
        leaderId: msg.leaderId,
        timestamp: msg.timestamp,
      };
    }
    case 'LEADER_CLAIM': {
      if (typeof msg.leaderId !== 'string') return null;
      return {
        type: 'LEADER_CLAIM',
        leaderId: msg.leaderId,
        timestamp: msg.timestamp,
      };
    }
    default:
      return null;
  }
}

/**
 * Central Token Refresh Coordinator
 */
export class TokenRefreshCoordinator {
  private readonly tabId: string;
  private readonly channel: BroadcastChannel | null = null;
  private transport: IRefreshTransport;
  private readonly leaderTimeoutMs: number;
  private readonly electionWindowMs: number;
  private readonly splitBrainGuardMs: number;

  // In-flight promise shared by concurrent calls within the same tab
  private inFlightSameTabPromise: Promise<string> | null = null;

  // State flags for leader/waiter fallback coordination
  private isLeaderExecuting = false;
  private activeWaiters = new Set<{
    resolve: (token: string) => void;
    reject: (err: Error) => void;
  }>();

  constructor(
    transport?: IRefreshTransport,
    customChannel?: BroadcastChannel | null,
    options?: {
      leaderTimeoutMs?: number;
      electionWindowMs?: number;
      splitBrainGuardMs?: number;
    }
  ) {
    this.tabId = `tab_${Math.random().toString(36).substring(2, 11)}_${Date.now()}`;
    this.transport = transport || new DefaultHttpRefreshTransport();
    this.leaderTimeoutMs = options?.leaderTimeoutMs ?? REFRESH_COORDINATOR_CONFIG.FALLBACK_LEADER_TIMEOUT_MS;
    this.electionWindowMs = options?.electionWindowMs ?? REFRESH_COORDINATOR_CONFIG.FALLBACK_ELECTION_WINDOW_MS;
    this.splitBrainGuardMs = options?.splitBrainGuardMs ?? REFRESH_COORDINATOR_CONFIG.SPLIT_BRAIN_GUARD_MS;

    // Initialize BroadcastChannel if supported in current runtime environment
    if (customChannel !== undefined) {
      this.channel = customChannel;
    } else if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(REFRESH_COORDINATOR_CONFIG.BROADCAST_CHANNEL_NAME);
      } catch {
        this.channel = null;
      }
    }

    this.setupBroadcastListener();
  }

  public getTabId(): string {
    return this.tabId;
  }

  public setTransport(transport: IRefreshTransport): void {
    this.transport = transport;
  }

  public getChannel(): BroadcastChannel | null {
    return this.channel;
  }

  /**
   * Broadcasts a validated message to other tabs on the same origin.
   */
  public broadcast(message: AuthBroadcastMessage): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage(message);
    } catch {
      // Broadcast failures fail closed
    }
  }

  /**
   * Main entry point: returns a valid access token.
   * If in-memory token is active and not forced, returns it immediately.
   * Otherwise, coordinates a single-flight refresh across all open tabs.
   */
  public async getValidAccessToken(
    forceRefresh = false,
    knownFailedToken?: string | null
  ): Promise<string> {
    if (!forceRefresh && hasValidAccessToken()) {
      const token = getAccessToken();
      if (token) return token;
    }

    // 1. Same-Tab Deduplication: return existing in-flight promise if one is already running
    if (this.inFlightSameTabPromise) {
      return this.inFlightSameTabPromise;
    }

    // Wrap the refresh operation in a shared promise for this tab
    this.inFlightSameTabPromise = this.executeCoordinatedRefresh(forceRefresh, knownFailedToken).finally(() => {
      this.inFlightSameTabPromise = null;
    });

    return this.inFlightSameTabPromise;
  }

  /**
   * Forces a refresh or resolves with newly rotated token if another tab/caller already rotated it.
   */
  public async refreshAccessToken(currentToken?: string | null): Promise<string> {
    const active = getAccessToken();
    // If the token in memory is already different from the failed token and is valid,
    // another tab or concurrent caller has already refreshed it.
    if (currentToken && active && active !== currentToken && hasValidAccessToken()) {
      return active;
    }

    return this.getValidAccessToken(true, currentToken);
  }

  /**
   * Selects between Primary Web Locks path and Fallback Leader/Waiter path.
   */
  private async executeCoordinatedRefresh(
    forceRefresh = false,
    knownFailedToken?: string | null
  ): Promise<string> {
    // 2. Primary Path: Web Locks API (supported in all modern evergreen browsers)
    if (typeof navigator !== 'undefined' && 'locks' in navigator && typeof navigator.locks?.request === 'function') {
      return this.executeWithWebLocks(forceRefresh, knownFailedToken);
    }

    // 3. Fallback Path: BroadcastChannel Leader/Waiter Protocol
    return this.executeWithBroadcastFallback(forceRefresh, knownFailedToken);
  }

  /**
   * Primary Path: Web Locks API coordination.
   */
  private async executeWithWebLocks(
    forceRefresh = false,
    knownFailedToken?: string | null
  ): Promise<string> {
    return navigator.locks.request(REFRESH_COORDINATOR_CONFIG.LOCK_NAME, async () => {
      // Re-check after acquiring the lock: another tab may have refreshed while we waited in queue
      if (hasValidAccessToken()) {
        const token = getAccessToken();
        if (token) {
          if (!forceRefresh || (knownFailedToken && token !== knownFailedToken)) {
            return token;
          }
        }
      }

      try {
        const { accessToken } = await this.transport.executeRefresh();
        setAccessToken(accessToken);

        // Notify all other same-origin tabs
        this.broadcast({
          type: 'REFRESH_SUCCESS',
          accessToken,
          timestamp: Date.now(),
          tabId: this.tabId,
        });

        return accessToken;
      } catch (err) {
        clearAccessToken();
        this.broadcast({
          type: 'SESSION_TERMINATED',
          reason: err instanceof Error ? err.message : 'REFRESH_FAILED',
          timestamp: Date.now(),
          tabId: this.tabId,
        });
        throw err;
      }
    });
  }

  /**
   * Fallback Path: Cross-tab Leader/Waiter negotiation over BroadcastChannel.
   * Fails closed if leadership conflict or timeout occurs.
   */
  private async executeWithBroadcastFallback(
    forceRefresh = false,
    knownFailedToken?: string | null
  ): Promise<string> {
    // If no BroadcastChannel exists, we are in an isolated single-context environment
    if (!this.channel) {
      return this.executeDirectRefresh();
    }

    // Step A: Send inquiry to check if another tab is already executing a refresh
    const electionState = {
      lowestClaimReceived: null as string | null,
      refreshInProgress: false,
    };

    const inquiryListener = (event: MessageEvent) => {
      const msg = validateBroadcastMessage(event.data, this.tabId);
      if (!msg) return;
      if (msg.type === 'REFRESH_IN_PROGRESS') {
        electionState.refreshInProgress = true;
      } else if (msg.type === 'LEADER_CLAIM') {
        if (electionState.lowestClaimReceived === null || msg.leaderId < electionState.lowestClaimReceived) {
          electionState.lowestClaimReceived = msg.leaderId;
        }
      }
    };

    this.channel.addEventListener('message', inquiryListener);
    this.broadcast({
      type: 'REFRESH_INQUIRY',
      tabId: this.tabId,
      timestamp: Date.now(),
    });

    // Wait for the election window
    await new Promise((resolve) => setTimeout(resolve, this.electionWindowMs));
    this.channel.removeEventListener('message', inquiryListener);

    // Re-check after election window: another tab may have finished and updated token
    if (hasValidAccessToken()) {
      const token = getAccessToken();
      if (token) {
        if (!forceRefresh || (knownFailedToken && token !== knownFailedToken)) {
          return token;
        }
      }
    }

    // Step B: If another tab is already refreshing or holds a lower tabId claim, become a Waiter
    if (
      electionState.refreshInProgress ||
      (electionState.lowestClaimReceived !== null && electionState.lowestClaimReceived < this.tabId)
    ) {
      return this.waitForLeaderRefresh();
    }

    // Step C: Claim leadership
    this.broadcast({
      type: 'LEADER_CLAIM',
      leaderId: this.tabId,
      timestamp: Date.now(),
    });

    // Split-brain guard window
    const conflictState = { detected: false };
    const splitBrainListener = (event: MessageEvent) => {
      const msg = validateBroadcastMessage(event.data, this.tabId);
      if (
        msg &&
        (msg.type === 'REFRESH_IN_PROGRESS' ||
          (msg.type === 'LEADER_CLAIM' && msg.leaderId < this.tabId))
      ) {
        conflictState.detected = true;
      }
    };

    this.channel.addEventListener('message', splitBrainListener);
    await new Promise((resolve) => setTimeout(resolve, this.splitBrainGuardMs));
    this.channel.removeEventListener('message', splitBrainListener);

    if (conflictState.detected) {
      // Concede leadership to the lower tabId and wait
      return this.waitForLeaderRefresh();
    }

    // Step D: We are the Leader; execute refresh
    this.isLeaderExecuting = true;
    this.broadcast({
      type: 'REFRESH_IN_PROGRESS',
      leaderId: this.tabId,
      timestamp: Date.now(),
    });

    try {
      const { accessToken } = await this.transport.executeRefresh();
      setAccessToken(accessToken);

      this.broadcast({
        type: 'REFRESH_SUCCESS',
        accessToken,
        timestamp: Date.now(),
        tabId: this.tabId,
      });

      return accessToken;
    } catch (err) {
      clearAccessToken();
      this.broadcast({
        type: 'SESSION_TERMINATED',
        reason: err instanceof Error ? err.message : 'REFRESH_FAILED',
        timestamp: Date.now(),
        tabId: this.tabId,
      });
      throw err;
    } finally {
      this.isLeaderExecuting = false;
    }
  }

  /**
   * Waiter logic: waits for the leader tab to broadcast REFRESH_SUCCESS within bounded timeout.
   */
  private async waitForLeaderRefresh(): Promise<string> {
    return new Promise((resolve, reject) => {
      let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

      const waiter = {
        resolve: (token: string) => {
          if (timeoutHandle) clearTimeout(timeoutHandle);
          this.activeWaiters.delete(waiter);
          resolve(token);
        },
        reject: (err: Error) => {
          if (timeoutHandle) clearTimeout(timeoutHandle);
          this.activeWaiters.delete(waiter);
          reject(err);
        },
      };

      this.activeWaiters.add(waiter);

      // Bounded wait timeout
      timeoutHandle = setTimeout(() => {
        waiter.reject(
          new Error(
            'COORDINATION_TIMEOUT: Leader tab failed to complete refresh within bounded timeout. Failing closed.'
          )
        );
      }, this.leaderTimeoutMs);
    });
  }

  /**
   * Direct refresh fallback when no channel or locking API is available.
   */
  private async executeDirectRefresh(): Promise<string> {
    const { accessToken } = await this.transport.executeRefresh();
    setAccessToken(accessToken);
    return accessToken;
  }

  /**
   * Sets up incoming BroadcastChannel message processing.
   */
  private setupBroadcastListener(): void {
    if (!this.channel) return;

    this.channel.onmessage = (event: MessageEvent) => {
      const msg = validateBroadcastMessage(event.data, this.tabId);
      if (!msg) return;

      switch (msg.type) {
        case 'REFRESH_INQUIRY': {
          // If we are currently executing as leader, tell the inquiring tab to wait
          if (this.isLeaderExecuting) {
            this.broadcast({
              type: 'REFRESH_IN_PROGRESS',
              leaderId: this.tabId,
              timestamp: Date.now(),
            });
          }
          break;
        }
        case 'REFRESH_SUCCESS': {
          setAccessToken(msg.accessToken);
          // Resolve any pending local waiters
          for (const waiter of this.activeWaiters) {
            waiter.resolve(msg.accessToken);
          }
          this.activeWaiters.clear();
          break;
        }
        case 'SESSION_TERMINATED': {
          clearAccessToken();
          // Reject any pending local waiters
          const error = new Error(`AUTH_SESSION_TERMINATED: ${msg.reason}`);
          for (const waiter of this.activeWaiters) {
            waiter.reject(error);
          }
          this.activeWaiters.clear();
          break;
        }
      }
    };
  }

  /**
   * Graceful cleanup when disposing coordinator.
   */
  public destroy(): void {
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore close error
      }
    }
    this.activeWaiters.clear();
  }
}

// Export default singleton instance
export const defaultRefreshCoordinator = new TokenRefreshCoordinator();
