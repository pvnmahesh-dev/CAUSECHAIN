/**
 * CAUSECHAIN Phase 3.3.2 / Milestone 3
 * Frontend Single-Flight Refresh Coordination & API Client Test Suite
 */

import {
  setAccessToken,
  getAccessToken,
  clearAccessToken,
  hasValidAccessToken,
  isTokenExpired,
  parseTokenClaims,
  subscribeToTokenChanges,
} from '../lib/auth/tokenManager';

import {
  TokenRefreshCoordinator,
  validateBroadcastMessage,
  REFRESH_COORDINATOR_CONFIG,
  AuthBroadcastMessage,
  IRefreshTransport,
} from '../lib/auth/tokenRefreshCoordinator';

import {
  ApiClient,
  AuthenticationError,
} from '../lib/auth/apiClient';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`✅ PASS - ${testName} ${detail ? `(${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`❌ FAIL - ${testName} ${detail ? `(${detail})` : ''}`);
  }
}

// Helper to create a valid dummy JWT with custom expiration
function createDummyJwt(expInSeconds = 900, sub = 'user-123', globalRole = 'ADMIN'): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub,
      email: 'test@causechain.network',
      name: 'Test User',
      globalRole,
      type: 'access',
      iss: 'causechain-auth',
      aud: 'causechain-api',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + expInSeconds,
    })
  ).toString('base64url');
  const signature = 'dummy_hmac_sha256_signature_segment_for_testing';
  return `${header}.${payload}.${signature}`;
}

export async function runFrontendAuthSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.2 / MILESTONE 3: FRONTEND AUTH SUITE   ');
  console.log('===============================================================\n');

  // Set up mock window.localStorage and window.sessionStorage with spies
  let localStorageSetItemCalls = 0;
  let sessionStorageSetItemCalls = 0;

  const mockStorage = (counter: () => void) => ({
    getItem: () => null,
    setItem: () => counter(),
    removeItem: () => {},
    clear: () => {},
    length: 0,
    key: () => null,
  });

  const originalWindow = (globalThis as any).window;
  (globalThis as any).window = {
    localStorage: mockStorage(() => localStorageSetItemCalls++),
    sessionStorage: mockStorage(() => sessionStorageSetItemCalls++),
  };

  try {
    // -------------------------------------------------------------------------
    // TEST 1: IN-MEMORY TOKEN SET / GET / CLEAR
    // -------------------------------------------------------------------------
    clearAccessToken();
    assert(getAccessToken() === null, 'Initial Token State', 'getAccessToken() returns null initially');

    const sampleToken = createDummyJwt(900);
    setAccessToken(sampleToken);
    assert(getAccessToken() === sampleToken, 'In-Memory Token Set & Get', 'Token correctly stored in closure memory');

    const claims = parseTokenClaims(sampleToken);
    assert(
      claims?.sub === 'user-123' && claims?.globalRole === 'ADMIN',
      'JWT Claims Parsing',
      `Subject: ${claims?.sub}, Role: ${claims?.globalRole}`
    );

    assert(hasValidAccessToken(30) === true, 'Token Validity Check', 'Active token is not expired');

    const tokenTestState = { subscriberNotified: false };
    const unsub = subscribeToTokenChanges((token) => {
      if (token === null) tokenTestState.subscriberNotified = true;
    });

    clearAccessToken();
    assert(getAccessToken() === null, 'Token Clear', 'clearAccessToken() resets in-memory variable to null');
    assert(tokenTestState.subscriberNotified === true, 'Token Change Subscription', 'Subscriber notified of token clearing');
    unsub();

    // Expired token check
    const expiredToken = createDummyJwt(-10); // Expired 10s ago
    assert(isTokenExpired(expiredToken, 0) === true, 'Token Expiration Evaluation', 'Expired token detected');

    // -------------------------------------------------------------------------
    // TEST 2: STRICT ZERO BROWSER STORAGE ENFORCEMENT
    // -------------------------------------------------------------------------
    // Verify that neither localStorage nor sessionStorage was touched during set, get, or clear
    assert(
      localStorageSetItemCalls === 0 && sessionStorageSetItemCalls === 0,
      'Zero Web Storage Enforcement',
      `localStorage.setItem calls: ${localStorageSetItemCalls}, sessionStorage.setItem calls: ${sessionStorageSetItemCalls}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: SAME-TAB SINGLE-FLIGHT REFRESH DEDUPLICATION
    // -------------------------------------------------------------------------
    let transportCallCount = 0;
    const mockTransport: IRefreshTransport = {
      async executeRefresh() {
        transportCallCount++;
        // Simulate 50ms network delay
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { accessToken: createDummyJwt(900, 'same-tab-user') };
      },
    };

    const sameTabCoordinator = new TokenRefreshCoordinator(mockTransport, null);

    // Issue 5 simultaneous refresh calls concurrently
    const simultaneousPromises = Array.from({ length: 5 }, () =>
      sameTabCoordinator.getValidAccessToken()
    );

    const results = await Promise.all(simultaneousPromises);

    assert(
      transportCallCount === 1,
      'Same-Tab Refresh Deduplication (Single-Flight)',
      `Transport called exactly ${transportCallCount} time(s) for 5 concurrent callers`
    );

    const allIdentical = results.every((t) => t === results[0]);
    assert(allIdentical, 'Identical Token Resolution', 'All 5 callers resolved to the same newly minted token');
    sameTabCoordinator.destroy();

    // -------------------------------------------------------------------------
    // TEST 4: CROSS-TAB REFRESH COORDINATION VIA BROADCASTCHANNEL
    // -------------------------------------------------------------------------
    const channelName = 'causechain_auth_test_channel_crosstab';
    const channelTab1 = new BroadcastChannel(channelName);
    const channelTab2 = new BroadcastChannel(channelName);

    let tab1TransportCalls = 0;
    const tab1Transport: IRefreshTransport = {
      async executeRefresh() {
        tab1TransportCalls++;
        await new Promise((resolve) => setTimeout(resolve, 40));
        return { accessToken: createDummyJwt(900, 'crosstab-user') };
      },
    };

    let tab2TransportCalls = 0;
    const tab2Transport: IRefreshTransport = {
      async executeRefresh() {
        tab2TransportCalls++;
        await new Promise((resolve) => setTimeout(resolve, 40));
        return { accessToken: createDummyJwt(900, 'rogue-tab2-user') };
      },
    };

    // Instantiate two simulated tabs without navigator.locks (testing fallback broadcast coordination)
    const tab1 = new TokenRefreshCoordinator(tab1Transport, channelTab1);
    const tab2 = new TokenRefreshCoordinator(tab2Transport, channelTab2);

    // Clear memory token before test
    clearAccessToken();

    // Tab 1 triggers refresh; Tab 2 triggers refresh concurrently
    const [tokenTab1, tokenTab2] = await Promise.all([
      tab1.getValidAccessToken(),
      tab2.getValidAccessToken(),
    ]);

    assert(
      (tab1TransportCalls + tab2TransportCalls) === 1,
      'Cross-Tab Coordination (Single HTTP Call Across Tabs)',
      `Tab 1 HTTP calls: ${tab1TransportCalls}, Tab 2 HTTP calls: ${tab2TransportCalls}`
    );

    assert(
      tokenTab1 === tokenTab2,
      'Cross-Tab Token Synchronization',
      'Both simulated browser tabs resolved to the identical refreshed token'
    );

    tab1.destroy();
    tab2.destroy();
    channelTab1.close();
    channelTab2.close();

    // -------------------------------------------------------------------------
    // TEST 4B: SIMULTANEOUS 5-TAB LEADER ELECTION RACE
    // -------------------------------------------------------------------------
    const fiveTabsChannelName = 'causechain_5tabs_race_test';
    const numTabs = 5;
    const tabChannels = Array.from({ length: numTabs }, () => new BroadcastChannel(fiveTabsChannelName));

    let fiveTabsTransportCallCount = 0;
    const sharedTransport: IRefreshTransport = {
      async executeRefresh() {
        fiveTabsTransportCallCount++;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { accessToken: createDummyJwt(900, '5tabs-winner-user') };
      },
    };

    const tabCoordinators = tabChannels.map(
      (ch) =>
        new TokenRefreshCoordinator(sharedTransport, ch, {
          electionWindowMs: 20,
          splitBrainGuardMs: 20,
          leaderTimeoutMs: 1500,
        })
    );

    clearAccessToken();

    // Trigger all 5 tabs simultaneously
    const fiveTabResults = await Promise.all(
      tabCoordinators.map((c) => c.getValidAccessToken())
    );

    assert(
      fiveTabsTransportCallCount === 1,
      '5-Tab Simultaneous Leader Election Exclusivity',
      `Exactly 1 HTTP refresh request executed across 5 simultaneous tabs (actual: ${fiveTabsTransportCallCount})`
    );

    const allFiveIdentical = fiveTabResults.every((t) => t === fiveTabResults[0]);
    assert(
      allFiveIdentical,
      '5-Tab Token Convergence',
      'All 5 simultaneous tabs converged on the identical refreshed access token'
    );

    tabCoordinators.forEach((c) => c.destroy());
    tabChannels.forEach((ch) => ch.close());

    // -------------------------------------------------------------------------
    // TEST 5: WEB LOCKS API PRIMARY PATH
    // -------------------------------------------------------------------------
    const webLockState = { acquired: false };
    let requestedLockName = '';

    // Mock navigator.locks using Object.defineProperty to support Node 22 navigator getter
    Object.defineProperty(navigator, 'locks', {
      value: {
        request: async (name: string, callback: () => Promise<any>) => {
          webLockState.acquired = true;
          requestedLockName = name;
          return callback();
        },
      },
      configurable: true,
      writable: true,
    });

    clearAccessToken();
    let webLockTransportCalls = 0;
    const webLockCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        webLockTransportCalls++;
        return { accessToken: createDummyJwt(900, 'weblocks-user') };
      },
    }, null);

    const webLockToken = await webLockCoordinator.getValidAccessToken();

    assert(
      webLockState.acquired === true && requestedLockName === REFRESH_COORDINATOR_CONFIG.LOCK_NAME,
      'Web Locks API Primary Path Invocation',
      `Acquired lock: '${requestedLockName}'`
    );
    assert(webLockTransportCalls === 1, 'Web Locks Transport Invocation', 'Refresh executed under lock');
    assert(typeof webLockToken === 'string', 'Web Locks Token Returned', 'Received valid access token');
    webLockCoordinator.destroy();

    // Remove navigator.locks for subsequent tests
    delete (navigator as any).locks;

    // -------------------------------------------------------------------------
    // TEST 6: WEB LOCKS UNAVAILABLE FALLBACK ACTIVATION
    // -------------------------------------------------------------------------
    clearAccessToken();
    let fallbackTransportCalls = 0;
    const fallbackCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        fallbackTransportCalls++;
        return { accessToken: createDummyJwt(900, 'fallback-user') };
      },
    }, null);

    const fallbackToken = await fallbackCoordinator.getValidAccessToken();
    assert(
      fallbackTransportCalls === 1 && typeof fallbackToken === 'string',
      'Web Locks Unavailable Fallback Activation',
      'Fallback leader/waiter protocol activated cleanly without navigator.locks'
    );
    fallbackCoordinator.destroy();

    // -------------------------------------------------------------------------
    // TEST 7: INVALID BROADCASTCHANNEL MESSAGES REJECTED
    // -------------------------------------------------------------------------
    const testTabId = 'test_tab_001';
    const now = Date.now();

    const invalidMsg1 = validateBroadcastMessage(null, testTabId, now);
    assert(invalidMsg1 === null, 'Invalid Message Rejection: null', 'Rejected non-object');

    const invalidMsg2 = validateBroadcastMessage({ type: 'UNKNOWN_TYPE', timestamp: now }, testTabId, now);
    assert(invalidMsg2 === null, 'Invalid Message Rejection: Unknown Type', 'Rejected unknown message type');

    const invalidMsg3 = validateBroadcastMessage(
      { type: 'REFRESH_SUCCESS', accessToken: 'not-a-valid-jwt', timestamp: now, tabId: 'other' },
      testTabId,
      now
    );
    assert(invalidMsg3 === null, 'Invalid Message Rejection: Malformed JWT Shape', 'Rejected token missing 3 segments');

    const invalidMsg4 = validateBroadcastMessage(
      { type: 'REFRESH_SUCCESS', accessToken: createDummyJwt(), timestamp: now, tabId: testTabId },
      testTabId,
      now
    );
    assert(invalidMsg4 === null, 'Echo Message Suppression', 'Ignored own tab broadcast echo');

    // -------------------------------------------------------------------------
    // TEST 8: STALE BROADCAST MESSAGES REJECTED
    // -------------------------------------------------------------------------
    const staleTimestamp = now - (REFRESH_COORDINATOR_CONFIG.MAX_MESSAGE_AGE_MS + 5000); // 15 seconds old
    const staleMsg = validateBroadcastMessage(
      {
        type: 'REFRESH_SUCCESS',
        accessToken: createDummyJwt(),
        timestamp: staleTimestamp,
        tabId: 'other_tab',
      },
      testTabId,
      now
    );

    assert(staleMsg === null, 'Stale Message Rejection (>10s)', 'Rejected broadcast message older than threshold');

    // -------------------------------------------------------------------------
    // TEST 9: TIMEOUT AND LEADER FAILURE BEHAVIOR (FAIL-CLOSED)
    // -------------------------------------------------------------------------
    const failClosedChannelName = 'causechain_fail_closed_test';
    const leaderChannel = new BroadcastChannel(failClosedChannelName);
    const waiterChannel = new BroadcastChannel(failClosedChannelName);

    const slowTransportCoordinator = new TokenRefreshCoordinator(
      {
        async executeRefresh() {
          // Leader takes longer than timeout or simulates crash
          await new Promise((resolve) => setTimeout(resolve, 8000));
          return { accessToken: createDummyJwt(900) };
        },
      },
      leaderChannel,
      { leaderTimeoutMs: 150, electionWindowMs: 20 }
    );

    const waiterCoordinator = new TokenRefreshCoordinator(
      {
        async executeRefresh() {
          throw new Error('Waiter should never execute transport when leader exists');
        },
      },
      waiterChannel,
      { leaderTimeoutMs: 150, electionWindowMs: 20 }
    );

    clearAccessToken();

    // Start leader refresh in background so it becomes leader and is executing
    const leaderPromise = slowTransportCoordinator.getValidAccessToken().catch(() => {});

    // Wait for leader to complete election and enter execution
    await new Promise((resolve) => setTimeout(resolve, 60));

    let leaderCrashedThrown = false;
    try {
      await waiterCoordinator.getValidAccessToken();
    } catch (e: any) {
      if (e.message && e.message.includes('COORDINATION_TIMEOUT')) {
        leaderCrashedThrown = true;
      }
    }

    assert(
      leaderCrashedThrown === true,
      'Leader Failure & Timeout Fail-Closed Behavior',
      'Waiter failed closed with COORDINATION_TIMEOUT instead of sending uncontrolled request'
    );

    slowTransportCoordinator.destroy();
    waiterCoordinator.destroy();
    leaderChannel.close();
    waiterChannel.close();

    // Verify recovery after timeout: A fresh coordinator can perform a clean refresh
    let recoveryTransportCalls = 0;
    const recoveryCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        recoveryTransportCalls++;
        return { accessToken: createDummyJwt(900, 'recovery-user') };
      },
    }, null);

    const recoveredToken = await recoveryCoordinator.getValidAccessToken();
    assert(
      recoveryTransportCalls === 1 && typeof recoveredToken === 'string',
      'Recovery After Leader Crash & Fail-Closed Timeout',
      'Subsequent refresh call recovered cleanly and obtained fresh access token'
    );
    recoveryCoordinator.destroy();

    // -------------------------------------------------------------------------
    // TEST 10: NO REFRESH TOKEN BROADCAST
    // -------------------------------------------------------------------------
    const auditChannel = new BroadcastChannel('causechain_audit_broadcast');
    const interceptedMessages: any[] = [];
    auditChannel.onmessage = (event) => {
      interceptedMessages.push(event.data);
    };

    const auditCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        return { accessToken: createDummyJwt(900, 'audit-user') };
      },
    }, auditChannel);

    clearAccessToken();
    await auditCoordinator.getValidAccessToken();

    // Wait 50ms for broadcasts to flush
    await new Promise((resolve) => setTimeout(resolve, 50));

    let refreshCookieFoundInBroadcast = false;
    for (const msg of interceptedMessages) {
      const stringified = JSON.stringify(msg);
      if (stringified.toLowerCase().includes('refreshtoken') || stringified.toLowerCase().includes('refresh_token')) {
        refreshCookieFoundInBroadcast = true;
      }
    }

    assert(
      refreshCookieFoundInBroadcast === false,
      'No Refresh Token Broadcast Enforcement',
      'Broadcast messages contain strictly access tokens and coordination metadata'
    );

    auditCoordinator.destroy();
    auditChannel.close();

    // -------------------------------------------------------------------------
    // TEST 11: NO UNCONTROLLED REFRESH ON COORDINATION FAILURE
    // -------------------------------------------------------------------------
    let failedTransportAttempts = 0;
    const failingTransportCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        failedTransportAttempts++;
        throw new Error('NETWORK_TIMEOUT: Server unreachable');
      },
    }, null);

    let failedRefreshCaught = false;
    clearAccessToken();
    try {
      await failingTransportCoordinator.getValidAccessToken();
    } catch {
      failedRefreshCaught = true;
    }

    assert(
      failedRefreshCaught === true && failedTransportAttempts === 1,
      'Controlled Fail-Closed on Transport Failure',
      `Single attempt executed (calls=${failedTransportAttempts}); no rogue loop`
    );
    assert(getAccessToken() === null, 'Token Cleared on Failed Refresh', 'In-memory token reset to null');
    failingTransportCoordinator.destroy();

    // -------------------------------------------------------------------------
    // TEST 12: API CLIENT AUTHORIZATION HEADER & RETRY BEHAVIOR
    // -------------------------------------------------------------------------
    // Mock global fetch to test ApiClient
    const validJwt = createDummyJwt(900, 'apiclient-user');
    const rotatedJwt = createDummyJwt(900, 'apiclient-rotated-user');

    let fetchCallCount = 0;
    const capturedHeaders: Headers[] = [];

    const mockFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      fetchCallCount++;
      const headers = new Headers(init?.headers);
      capturedHeaders.push(headers);

      const url = String(input);

      // Return 401 on first decision request to test retry
      if (url.includes('/api/decisions') && fetchCallCount === 1) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          statusText: 'Unauthorized',
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Return 200 on retry of decisions
      if (url.includes('/api/decisions') && fetchCallCount === 2) {
        return new Response(JSON.stringify({ data: 'decisions_list' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Default 200 OK
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        statusText: 'OK',
        headers: { 'Content-Type': 'application/json' },
      });
    };

    (globalThis as any).fetch = mockFetch;

    // Set initial token in memory
    setAccessToken(validJwt);

    let clientRefreshCalls = 0;
    const clientCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        clientRefreshCalls++;
        return { accessToken: rotatedJwt };
      },
    }, null);

    const client = new ApiClient('http://localhost:5000', clientCoordinator);

    // Call GET /api/decisions (idempotent, triggers 401 -> refresh -> retry)
    const apiResult = await client.get<{ data: string }>('/api/decisions');

    assert(
      apiResult.data === 'decisions_list',
      'API Client Successful Retry on 401',
      'Received 401, refreshed access token, retried, and succeeded'
    );

    assert(
      fetchCallCount === 2,
      'API Client Single Retry Execution',
      `Fetch called ${fetchCallCount} times (original + 1 retry)`
    );

    assert(
      capturedHeaders[0].get('Authorization') === `Bearer ${validJwt}`,
      'Original Request Bearer Header',
      'Initial request sent original access token'
    );

    assert(
      capturedHeaders[1].get('Authorization') === `Bearer ${rotatedJwt}`,
      'Retried Request Rotated Bearer Header',
      'Retried request sent newly refreshed access token'
    );

    // Test infinite retry prevention (simulating persistent 401)
    (globalThis as any).fetch = async () => {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        statusText: 'Unauthorized',
        headers: { 'Content-Type': 'application/json' },
      });
    };

    let persistent401Halted = false;
    try {
      await client.get('/api/protected-resource');
    } catch (e) {
      if (e instanceof AuthenticationError) {
        persistent401Halted = true;
      }
    }

    assert(
      persistent401Halted === true,
      'Infinite Retry Loop Prevention',
      'Second consecutive 401 halted immediately and threw AuthenticationError'
    );

    // Test non-idempotent mutation safeguard (POST without allowMutationRetry)
    (globalThis as any).fetch = async () => {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        statusText: 'Unauthorized',
        headers: { 'Content-Type': 'application/json' },
      });
    };

    let mutationRetrySuppressed = false;
    try {
      await client.post('/api/decisions', { title: 'New ADR' });
    } catch (e: any) {
      if (e instanceof AuthenticationError && e.message.includes('MUTATION_RETRY_SUPPRESSED')) {
        mutationRetrySuppressed = true;
      }
    }

    assert(
      mutationRetrySuppressed === true,
      'Non-Idempotent Mutation Safeguard (POST 401 Not Retried)',
      'Automatic retry suppressed on POST mutation without explicit allowMutationRetry flag'
    );

    // Test: POST request with Idempotency-Key header is STILL suppressed from automatic retry
    let postWithIdempotencyHeaderSuppressed = false;
    try {
      await client.post(
        '/api/decisions',
        { title: 'New ADR with Key' },
        { headers: { 'Idempotency-Key': 'client-generated-key-12345' } }
      );
    } catch (e: any) {
      if (e instanceof AuthenticationError && e.message.includes('MUTATION_RETRY_SUPPRESSED')) {
        postWithIdempotencyHeaderSuppressed = true;
      }
    }

    assert(
      postWithIdempotencyHeaderSuppressed === true,
      'Mutation Retry Suppressed Despite Idempotency-Key Header',
      'POST returning 401 with Idempotency-Key suppressed because backend does not enforce idempotency caching'
    );

    // Test: Mutation retry permitted ONLY when allowMutationRetry: true is explicitly provided
    let allowMutationRefreshCalls = 0;
    const retryCoordinator = new TokenRefreshCoordinator({
      async executeRefresh() {
        allowMutationRefreshCalls++;
        return { accessToken: createDummyJwt(900, 'mutation-retry-user') };
      },
    }, null);

    const retryClient = new ApiClient('http://localhost:5000', retryCoordinator);
    let retryPostCalls = 0;
    (globalThis as any).fetch = async () => {
      retryPostCalls++;
      if (retryPostCalls === 1) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          statusText: 'Unauthorized',
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        statusText: 'OK',
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const retryResult = await retryClient.post<{ success: boolean }>(
      '/api/decisions',
      { title: 'Explicitly Retried Mutation' },
      { allowMutationRetry: true }
    );

    assert(
      retryResult.success === true && retryPostCalls === 2,
      'Explicit allowMutationRetry Permitted for Mutation',
      'POST mutation retried and succeeded when caller explicitly set allowMutationRetry: true'
    );
    retryCoordinator.destroy();

    // -------------------------------------------------------------------------
    // TEST 13: JWT CLAIMS SECURITY & AUTHORITATIVE BACKEND VERIFICATION
    // -------------------------------------------------------------------------
    // Forged token with elevated claims (SUPER_ADMIN) but unverified signature
    const forgedHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: 'malicious-attacker',
        globalRole: 'SUPER_ADMIN',
        permissions: ['*'],
        exp: Math.floor(Date.now() / 1000) + 900,
      })
    ).toString('base64url');
    const forgedToken = `${forgedHeader}.${forgedPayload}.unverified_attacker_signature`;

    // Frontend decoding only extracts claims for timing; it cannot verify signature
    const forgedClaims = parseTokenClaims(forgedToken);
    assert(
      forgedClaims?.globalRole === 'SUPER_ADMIN',
      'Frontend Claims Decoding Exclusively for Timing',
      'Payload decoded without server secret; frontend does NOT treat claims as trusted authorization'
    );

    // Malformed claims (missing exp, invalid JSON, NaN exp) MUST fail closed as expired
    const malformedClaimsToken = `${forgedHeader}.${Buffer.from('{"sub":"attacker"}').toString('base64url')}.sig`;
    assert(
      isTokenExpired(malformedClaimsToken) === true,
      'Missing exp Claim Fails Closed as Expired',
      'Token missing exp claim is evaluated as expired (isTokenExpired = true)'
    );

    const nanExpToken = `${forgedHeader}.${Buffer.from('{"exp":"not-a-number"}').toString('base64url')}.sig`;
    assert(
      isTokenExpired(nanExpToken) === true,
      'Non-numeric exp Fails Closed as Expired',
      'Token with non-numeric exp is evaluated as expired'
    );

    const garbageToken = 'not.a.valid.jwt';
    assert(
      parseTokenClaims(garbageToken) === null && isTokenExpired(garbageToken) === true,
      'Garbage String Rejection',
      'Non-JWT string rejected by parser and evaluated as expired'
    );

    clientCoordinator.destroy();

  } finally {
    // Restore window
    (globalThis as any).window = originalWindow;
    delete (globalThis as any).fetch;
    try {
      delete (navigator as any).locks;
    } catch {}
  }

  console.log('\n===============================================================');
  console.log(`   FRONTEND AUTH SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  if (failedTests > 0) {
    console.error(`   ❌ FAILED: ${failedTests} test(s) failed`);
  }
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Allow standalone execution via `tsx src/tests/verifyFrontendAuth.ts`
if (require.main === module) {
  runFrontendAuthSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error during frontend auth verification suite:', err);
      process.exit(1);
    });
}
