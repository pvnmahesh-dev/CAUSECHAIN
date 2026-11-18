/**
 * CAUSECHAIN In-Memory Access Token Manager
 *
 * Cryptographic & Memory Isolation Contract:
 * - Access tokens reside EXCLUSIVELY in JavaScript module-scoped memory (private closure).
 * - Under NO CIRCUMSTANCES are tokens written to localStorage, sessionStorage, IndexedDB, or document.cookie.
 * - Tokens are NEVER logged to console, stdout, stderr, or external loggers.
 * - Tokens do NOT persist across page reloads.
 * - Token expiration is evaluated proactively with a configurable safety buffer (default: 30 seconds).
 */

export interface TokenClaims {
  sub: string;
  email: string;
  name: string;
  globalRole: string;
  type: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
}

// Private module-scoped closure variable (inaccessible to window, DOM, or other scripts)
let inMemoryAccessToken: string | null = null;

// Subscribers notified on token update/clear
type TokenChangeListener = (token: string | null) => void;
const listeners = new Set<TokenChangeListener>();

/**
 * Retrieves the current access token from memory.
 * Returns null if no token is currently held.
 */
export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

/**
 * Stores a new access token in module memory.
 * Validates basic JWT structure (3 dot-separated segments) before storing.
 * Notifies active subscribers without exposing token to browser storage.
 */
export function setAccessToken(token: string | null): void {
  if (token !== null) {
    if (typeof token !== 'string' || token.trim() === '') {
      throw new Error('Access token must be a non-empty string or null.');
    }
    const segments = token.split('.');
    if (segments.length !== 3) {
      throw new Error(`Invalid JWT access token structure: expected 3 segments, got ${segments.length}.`);
    }
  }

  inMemoryAccessToken = token;

  // Notify registered listeners
  for (const listener of listeners) {
    try {
      listener(inMemoryAccessToken);
    } catch {
      // Prevent subscriber exceptions from bubbling into token management
    }
  }
}

/**
 * Clears the in-memory access token (used upon logout or session termination).
 */
export function clearAccessToken(): void {
  setAccessToken(null);
}

/**
 * Decodes the payload segment of a JWT without external libraries.
 * Handles both base64 and base64url encodings.
 *
 * CRITICAL SECURITY NOTICE:
 * Client-side decoding of JWT claims via parseTokenClaims is used EXCLUSIVELY for local expiration
 * timing and proactive refresh heuristics (isTokenExpired).
 *
 * Frontend code MUST NEVER use parsed claims as proof of identity, authorization, or trusted role.
 * The frontend client does NOT possess the server HMAC secret and cannot verify cryptographic signatures;
 * any claim parsed here is strictly untrusted input for UI rendering or timing purposes only.
 *
 * Authoritative authentication and RBAC enforcement occur EXCLUSIVELY on the backend Express server
 * via verifyAccessToken(), where signatures are verified against the cryptographic secret.
 */
export function parseTokenClaims(token: string): TokenClaims | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    // Convert base64url to standard base64
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonString =
      typeof atob === 'function'
        ? atob(base64)
        : Buffer.from(base64, 'base64').toString('utf8');

    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as TokenClaims;
  } catch {
    return null;
  }
}

/**
 * Determines whether a token has expired or is nearing expiration within bufferSeconds.
 * Default buffer: 30 seconds to trigger proactive rotation before expiration.
 */
export function isTokenExpired(token: string, bufferSeconds = 30): boolean {
  const claims = parseTokenClaims(token);
  if (!claims || typeof claims.exp !== 'number') {
    return true; // Malformed or missing exp claim is considered expired
  }

  const expirationMs = claims.exp * 1000;
  const bufferMs = bufferSeconds * 1000;
  return Date.now() >= expirationMs - bufferMs;
}

/**
 * Checks whether an active, unexpired access token currently exists in memory.
 */
export function hasValidAccessToken(bufferSeconds = 30): boolean {
  if (!inMemoryAccessToken) return false;
  return !isTokenExpired(inMemoryAccessToken, bufferSeconds);
}

/**
 * Subscribes a listener callback to token change events.
 * Returns an unsubscribe function.
 */
export function subscribeToTokenChanges(callback: TokenChangeListener): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
