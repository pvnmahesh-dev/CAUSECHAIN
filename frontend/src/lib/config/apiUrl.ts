/**
 * CAUSECHAIN Production API URL Resolution & Validation Subsystem
 *
 * Enforces strict fail-fast validation of the client API URL:
 * - In production (nodeEnv === 'production'):
 *   1. NEXT_PUBLIC_API_URL must be explicitly configured and non-empty.
 *   2. Must be a valid absolute URL parseable by the URL standard.
 *   3. Must strictly enforce the 'https:' protocol.
 *   4. Must NOT target localhost, 127.0.0.1, ::1, 0.0.0.0, or local domains.
 *   5. Never silently falls back to http://localhost:5000.
 *   6. Throws a fatal Error on any violation to fail fast during build and boot.
 * - In development / test environments (nodeEnv !== 'production'):
 *   1. If provided, allows valid HTTP/HTTPS URLs (including localhost).
 *   2. If omitted or empty, safely defaults to 'http://localhost:5000'.
 */

export const DISALLOWED_HOSTNAMES = Object.freeze([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
]);

export function resolveApiUrl(
  rawUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): string {
  const isProd = nodeEnv === 'production';
  const trimmed = rawUrl?.trim();

  if (isProd) {
    if (!trimmed || trimmed.length === 0) {
      throw new Error(
        'FATAL: NEXT_PUBLIC_API_URL is required in production and cannot be empty. Must be an HTTPS URL with a non-localhost hostname.'
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(
        'FATAL: NEXT_PUBLIC_API_URL format is malformed. Must be a valid absolute URL (e.g. https://api.causechain.org).'
      );
    }

    if (parsed.protocol !== 'https:') {
      throw new Error(
        `FATAL: Insecure NEXT_PUBLIC_API_URL protocol '${parsed.protocol}'. Production mandates 'https:'.`
      );
    }

    if (parsed.username || parsed.password) {
      throw new Error(
        'FATAL: Embedded credentials (user:pass) are strictly prohibited in NEXT_PUBLIC_API_URL.'
      );
    }

    if (parsed.search || parsed.hash) {
      throw new Error(
        'FATAL: Query strings and hash fragments are prohibited in NEXT_PUBLIC_API_URL.'
      );
    }

    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || hostname.length === 0) {
      throw new Error('FATAL: NEXT_PUBLIC_API_URL missing valid hostname.');
    }
    if (
      DISALLOWED_HOSTNAMES.includes(hostname) ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.localhost')
    ) {
      throw new Error(
        `FATAL: Production NEXT_PUBLIC_API_URL cannot target loopback/localhost ('${parsed.hostname}'). Production mandates a valid HTTPS domain.`
      );
    }

    const basePath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${basePath}`;
  }

  // Development & Test environments: safe localhost fallback
  if (trimmed && trimmed.length > 0) {
    try {
      const parsed = new URL(trimmed);
      const basePath = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin}${basePath}`;
    } catch {
      return trimmed.replace(/\/+$/, '');
    }
  }

  return 'http://localhost:5000';
}
