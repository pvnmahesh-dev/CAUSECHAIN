import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigin: string;
  trustProxy: boolean | string | number | string[];
  databaseUrl?: string;
  mongodbUri?: string;
  testMongodbUri?: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtIssuer: string;
  jwtAudience: string;
  geminiApiKey?: string;
  geminiModel: string;
  geminiEmbeddingModel: string;
  geminiTimeoutMs: number;
  geminiMaxRetries: number;
}

export const MIN_JWT_SECRET_LENGTH = 32;

export function resolveDatabaseUrl(
  rawUrl: string | undefined = process.env.DATABASE_URL,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): string | undefined {
  const url = rawUrl?.trim();
  if (nodeEnv === 'production') {
    if (!url || url.length === 0) {
      throw new Error(
        'FATAL: DATABASE_URL environment variable is required and cannot be empty in production.'
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('FATAL: Malformed DATABASE_URL format in production.');
    }

    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      throw new Error(
        `FATAL: Invalid database protocol '${parsed.protocol}'. Only 'postgresql:' and 'postgres:' are permitted.`
      );
    }

    // 1. Mandatory TLS in production (sslmode=require, verify-ca, or verify-full)
    const sslmode = (parsed.searchParams.get('sslmode') || '').toLowerCase().trim();
    const validSslModes = ['require', 'verify-ca', 'verify-full'];
    if (!sslmode || !validSslModes.includes(sslmode)) {
      throw new Error(
        `FATAL: Insecure PostgreSQL connection. Production DATABASE_URL must enforce TLS via sslmode=require, sslmode=verify-ca, or sslmode=verify-full. Found: '${sslmode || 'none'}'.`
      );
    }

    // 2. Prohibition of Insecure Certificate Bypasses
    const insecureBypasses = [
      'sslaccept=accept_invalid_certs',
      'rejectunauthorized=false',
      'sslrootcert=none',
    ];
    const fullSearch = parsed.search.toLowerCase();
    for (const bypass of insecureBypasses) {
      if (fullSearch.includes(bypass)) {
        throw new Error(
          `FATAL: Insecure TLS bypass detected in DATABASE_URL ('${bypass}'). Certificate validation bypasses are strictly prohibited in production.`
        );
      }
    }

    // 3. Application Least-Privilege Role vs Superuser Enforcement
    const username = decodeURIComponent(parsed.username || '').toLowerCase().trim();
    const disallowedSuperusers = ['postgres', 'root', 'superuser'];
    if (disallowedSuperusers.includes(username)) {
      if (process.env.ALLOW_SUPERUSER_DB !== 'true') {
        throw new Error(
          `FATAL: Production DATABASE_URL must use a dedicated least-privilege application user (e.g. 'causechain_app'), not the default superuser ('${username}'). Set ALLOW_SUPERUSER_DB=true only for emergency break-glass procedures.`
        );
      }
    }
  }
  return url;
}

export function resolveMigrationDatabaseUrl(
  rawUrl: string | undefined = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): string | undefined {
  const url = rawUrl?.trim();
  if (nodeEnv === 'production' && url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('FATAL: Malformed MIGRATION_DATABASE_URL format in production.');
    }
    const sslmode = (parsed.searchParams.get('sslmode') || '').toLowerCase().trim();
    const validSslModes = ['require', 'verify-ca', 'verify-full'];
    if (!sslmode || !validSslModes.includes(sslmode)) {
      throw new Error(
        `FATAL: Production MIGRATION_DATABASE_URL must enforce TLS via sslmode=require, sslmode=verify-ca, or sslmode=verify-full.`
      );
    }
  }
  return url;
}

export function resolveMongoUri(
  rawUri: string | undefined = process.env.MONGODB_URI,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): string | undefined {
  const uri = rawUri?.trim();
  if (nodeEnv === 'production') {
    if (!uri || uri.length === 0) {
      throw new Error(
        'FATAL: MONGODB_URI environment variable is required and cannot be empty in production.'
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(uri);
    } catch {
      throw new Error('FATAL: Malformed MONGODB_URI format in production.');
    }

    if (parsed.protocol !== 'mongodb:' && parsed.protocol !== 'mongodb+srv:') {
      throw new Error(
        `FATAL: Invalid MongoDB protocol '${parsed.protocol}'. Only 'mongodb:' and 'mongodb+srv:' are permitted.`
      );
    }

    // 1. Mandatory Authentication (Username & Password)
    const username = decodeURIComponent(parsed.username || '').trim();
    const password = decodeURIComponent(parsed.password || '').trim();
    if (!username || !password) {
      throw new Error(
        'FATAL: Anonymous MongoDB connections are strictly prohibited in production. MONGODB_URI must contain authenticated credentials.'
      );
    }

    // 2. Mandatory TLS Enforcement
    const isSrv = parsed.protocol === 'mongodb+srv:';
    const tlsParam = (parsed.searchParams.get('tls') || parsed.searchParams.get('ssl') || '').toLowerCase().trim();
    if (!isSrv) {
      if (tlsParam !== 'true') {
        throw new Error(
          'FATAL: Insecure MongoDB connection. Production MONGODB_URI must enforce TLS via tls=true or ssl=true.'
        );
      }
    } else {
      if (tlsParam === 'false') {
        throw new Error(
          'FATAL: Explicitly disabling TLS on mongodb+srv connection is strictly prohibited in production.'
        );
      }
    }

    // 3. Insecure TLS Bypass Prohibition
    const insecureBypasses = [
      'tlsinsecure=true',
      'tlsallowinvalidcertificates=true',
      'sslvalidate=false',
      'tlsallowinvalidhostnames=true',
    ];
    const fullSearch = parsed.search.toLowerCase();
    for (const bypass of insecureBypasses) {
      if (fullSearch.includes(bypass)) {
        throw new Error(
          `FATAL: Insecure TLS bypass detected in MONGODB_URI ('${bypass}'). Certificate validation bypasses are strictly prohibited in production.`
        );
      }
    }
  }
  return uri;
}

// Secure 64-character high-entropy fallback exclusively for development & test environments
const DEV_TEST_DEFAULT_JWT_SECRET =
  'causechain-dev-test-jwt-secret-minimum-32-chars-high-entropy-fixed-key-2026';

function resolveJwtSecret(nodeEnv: string): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= MIN_JWT_SECRET_LENGTH) {
    return secret;
  }
  if (nodeEnv === 'production') {
    throw new Error(
      `FATAL: JWT_SECRET environment variable is required and must be at least ${MIN_JWT_SECRET_LENGTH} characters in production.`
    );
  }
  return DEV_TEST_DEFAULT_JWT_SECRET;
}

export function resolveCorsOrigin(
  rawCorsOrigin: string | undefined = process.env.CORS_ORIGIN,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): string {
  const raw = rawCorsOrigin?.trim() || '';

  if (nodeEnv === 'production') {
    if (!raw || raw.length === 0) {
      throw new Error(
        'FATAL: CORS_ORIGIN environment variable is required and cannot be empty in production.'
      );
    }
    if (raw.includes('*')) {
      throw new Error(
        'FATAL: Wildcard (*) CORS_ORIGIN is strictly prohibited in production for credentialed authentication.'
      );
    }
    const origins = raw
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0);

    if (origins.length === 0) {
      throw new Error(
        'FATAL: Production CORS_ORIGIN must contain at least one valid, non-empty origin.'
      );
    }

    for (const origin of origins) {
      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error(
          `FATAL: Invalid origin format '${origin}' in production CORS_ORIGIN.`
        );
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error(
          `FATAL: Invalid protocol '${parsed.protocol}' in origin '${origin}'. Only http: and https: are permitted.`
        );
      }
    }
    return raw;
  }

  // Development and test default
  return raw || 'http://localhost:3000';
}

export function resolveTrustProxy(
  rawTrustProxy: string | undefined = process.env.TRUST_PROXY,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): boolean | string | number | string[] {
  if (!rawTrustProxy || rawTrustProxy.trim() === '' || rawTrustProxy.trim().toLowerCase() === 'false') {
    return false;
  }

  const trimmed = rawTrustProxy.trim();

  // Prohibit blind trust proxy = true in production
  if (trimmed.toLowerCase() === 'true') {
    if (nodeEnv === 'production') {
      throw new Error(
        "FATAL: TRUST_PROXY cannot be set to 'true' in production as it trusts all upstream networks indiscriminately. " +
        "Specify exact trusted CIDRs (e.g., '10.0.0.0/8'), hop count (e.g., '1'), or 'loopback'."
      );
    }
    return 'loopback';
  }

  if (trimmed.toLowerCase() === 'loopback') {
    return 'loopback';
  }

  // Integer hop count (e.g., '1' for single reverse proxy hop)
  if (/^\d+$/.test(trimmed)) {
    const hops = parseInt(trimmed, 10);
    return hops > 0 ? hops : false;
  }

  // Comma-separated IP addresses or CIDR blocks
  const parts = trimmed.split(',').map((p) => p.trim()).filter((p) => p.length > 0);
  if (parts.length === 1) {
    return parts[0];
  }
  return parts;
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const config: AppConfig = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv,
  corsOrigin: resolveCorsOrigin(process.env.CORS_ORIGIN, nodeEnv),
  trustProxy: resolveTrustProxy(process.env.TRUST_PROXY, nodeEnv),
  databaseUrl: resolveDatabaseUrl(process.env.DATABASE_URL, nodeEnv),
  mongodbUri: resolveMongoUri(process.env.MONGODB_URI, nodeEnv),
  testMongodbUri: process.env.TEST_MONGODB_URI,
  jwtSecret: resolveJwtSecret(nodeEnv),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtIssuer: process.env.JWT_ISSUER || 'causechain-auth',
  jwtAudience: process.env.JWT_AUDIENCE || 'causechain-api',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
  geminiTimeoutMs: parseInt(process.env.GEMINI_TIMEOUT_MS || '30000', 10),
  geminiMaxRetries: parseInt(process.env.GEMINI_MAX_RETRIES || '3', 10),
};
