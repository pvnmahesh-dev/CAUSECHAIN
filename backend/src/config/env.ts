import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load environment variables from .env file (supports running from backend/ or project root)
const envCandidate = path.resolve(process.cwd(), '.env');
const backendEnvCandidate = path.resolve(process.cwd(), 'backend', '.env');
const resolvedEnvPath = fs.existsSync(envCandidate)
  ? envCandidate
  : fs.existsSync(backendEnvCandidate)
    ? backendEnvCandidate
    : path.resolve(__dirname, '../../.env');
dotenv.config({ path: resolvedEnvPath });

export type AppEnv = 'development' | 'test' | 'staging' | 'production';
export const ALLOWED_APP_ENVS: readonly AppEnv[] = ['development', 'test', 'staging', 'production'];

export type StagingProfile = 'none' | 'option_c_deferred_mongo';
export const ALLOWED_STAGING_PROFILES: readonly StagingProfile[] = ['none', 'option_c_deferred_mongo'];

/**
 * Resolves and strictly validates application environment identity.
 * Prevents ambiguous configurations and ensures staging cannot be inferred from NODE_ENV alone.
 */
export function resolveAppEnv(
  rawAppEnv?: string,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): AppEnv {
  if (rawAppEnv !== undefined && rawAppEnv !== null && rawAppEnv.trim() !== '') {
    const trimmed = rawAppEnv.trim().toLowerCase() as AppEnv;
    if (!ALLOWED_APP_ENVS.includes(trimmed)) {
      throw new Error(
        `FATAL: Unknown APP_ENV '${rawAppEnv}'. Allowed environments are: ${ALLOWED_APP_ENVS.join(', ')}`
      );
    }
    // Cross-validate with NODE_ENV to prevent contradictory configurations
    if (trimmed === 'staging' && nodeEnv !== 'production' && nodeEnv !== 'staging') {
      throw new Error(
        `FATAL: Invalid environment combination: APP_ENV='staging' requires NODE_ENV='production' (current: '${nodeEnv}').`
      );
    }
    if (trimmed === 'production' && nodeEnv !== 'production') {
      throw new Error(
        `FATAL: Invalid environment combination: APP_ENV='production' requires NODE_ENV='production' (current: '${nodeEnv}').`
      );
    }
    return trimmed;
  }

  // Derive explicit safe default strictly matching NODE_ENV (never infer 'staging')
  if (nodeEnv === 'production') {
    return 'production';
  }
  if (nodeEnv === 'test') {
    return 'test';
  }
  return 'development';
}

/**
 * Resolves and strictly validates staging profile.
 * STAGING_PROFILE=option_c_deferred_mongo is permitted ONLY when APP_ENV='staging'.
 * It is strictly rejected in production, development, and test environments.
 */
export function resolveStagingProfile(
  rawProfile?: string,
  appEnv: AppEnv = 'development',
  nodeEnv: string = process.env.NODE_ENV || 'development'
): StagingProfile {
  const profile = (rawProfile?.trim().toLowerCase() || 'none') as StagingProfile;

  if (!ALLOWED_STAGING_PROFILES.includes(profile)) {
    throw new Error(
      `FATAL: Unknown STAGING_PROFILE '${rawProfile}'. Allowed profiles are: ${ALLOWED_STAGING_PROFILES.join(', ')}`
    );
  }

  if (profile === 'option_c_deferred_mongo') {
    if (appEnv !== 'staging') {
      throw new Error(
        `FATAL: STAGING_PROFILE 'option_c_deferred_mongo' is strictly prohibited when APP_ENV is '${appEnv}'. It is permitted ONLY when APP_ENV='staging' and NODE_ENV='production'.`
      );
    }
    if (nodeEnv !== 'production' && nodeEnv !== 'staging') {
      throw new Error(
        `FATAL: STAGING_PROFILE 'option_c_deferred_mongo' requires NODE_ENV='production' (current: '${nodeEnv}').`
      );
    }
  }

  return profile;
}

/**
 * Checks whether MongoDB is deferred under the verified Option C staging profile.
 * Requires BOTH APP_ENV === 'staging' AND STAGING_PROFILE === 'option_c_deferred_mongo'.
 */
export function isStagingMongoDeferred(appConfig?: { appEnv?: AppEnv; stagingProfile?: StagingProfile }): boolean {
  const effectiveConfig = appConfig || config;
  return effectiveConfig.appEnv === 'staging' && effectiveConfig.stagingProfile === 'option_c_deferred_mongo';
}

export interface AppConfig {
  port: number;
  nodeEnv: string;
  appEnv: AppEnv;
  stagingProfile: StagingProfile;
  corsOrigin: string;
  trustProxy: boolean | string | number | string[];
  databaseUrl?: string;
  directUrl?: string;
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
  backup: {
    rootDir: string;
    retentionCount: number;
    retentionDays: number;
    scheduleIntervalMs: number;
    enabled: boolean;
    maxConcurrentJobs: number;
  };
  redis: {
    enabled: boolean;
    url: string;
    defaultTtlSec: number;
    keyPrefix: string;
  };
  oauth: {
    googleClientId: string;
    googleClientSecret: string;
    googleRedirectUri: string;
    transactionSecret: string;
    frontendUrl: string;
    allowedFrontendOrigins: string[];
  };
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

    // 1. Strict TLS Policy in Production
    // Production prefers 'verify-full' (certificate chain + hostname verification).
    // 'verify-ca' is permitted for providers where hostname matching is impossible but CA chain is verified.
    // 'require' provides wire encryption but NO certificate or hostname verification;
    // it is strictly rejected unless an explicit documented exception flag ALLOW_WEAK_SSLMODE=true is provided.
    const sslmode = (parsed.searchParams.get('sslmode') || '').toLowerCase().trim();

    if (sslmode === 'verify-full' || sslmode === 'verify-ca') {
      // Approved strict TLS modes
    } else if (sslmode === 'require') {
      if (process.env.ALLOW_WEAK_SSLMODE !== 'true') {
        throw new Error(
          "FATAL: Insecure PostgreSQL TLS mode. 'sslmode=require' provides wire encryption but omits certificate and hostname verification. " +
          "Production mandates 'sslmode=verify-full' (or 'sslmode=verify-ca'). " +
          "To explicitly permit this weaker compatibility mode, set ALLOW_WEAK_SSLMODE=true."
        );
      }
    } else {
      throw new Error(
        `FATAL: Insecure PostgreSQL connection. Production DATABASE_URL must enforce strict certificate verification via sslmode=verify-full (or sslmode=verify-ca). Found: '${sslmode || 'none'}'.`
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

    // 3. Trusted CA Support & Validation
    const sslrootcert = parsed.searchParams.get('sslrootcert')?.trim();
    if (sslrootcert !== undefined && sslrootcert !== null) {
      if (sslrootcert.length === 0 || sslrootcert.toLowerCase() === 'none' || sslrootcert.includes('\0')) {
        throw new Error(
          `FATAL: Invalid sslrootcert parameter in DATABASE_URL ('${sslrootcert}'). Must be a valid CA certificate path.`
        );
      }
    }

    // 4. Application Least-Privilege Role vs Superuser Enforcement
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

/**
 * Resolves and validates the direct PostgreSQL connection URL used for Prisma migrations
 * and administrative schema operations (Neon direct endpoint bypassing connection pooler).
 *
 * Resolves DIRECT_URL first, falling back to legacy MIGRATION_DATABASE_URL if present.
 * In production, enforces strict TLS (sslmode=verify-full or sslmode=verify-ca),
 * prohibits insecure bypasses, validates CA paths, and guards against unauthorized superusers.
 */
export function resolveDirectDatabaseUrl(
  rawUrl: string | undefined = process.env.DIRECT_URL || process.env.MIGRATION_DATABASE_URL,
  nodeEnv: string = process.env.NODE_ENV || 'development',
  isRequired: boolean = false,
  strictMigrationTls: boolean = false
): string | undefined {
  const url = rawUrl?.trim();

  if (nodeEnv === 'production') {
    if (isRequired && (!url || url.length === 0)) {
      throw new Error(
        'FATAL: DIRECT_URL environment variable is required and cannot be empty in production.'
      );
    }

    if (!url || url.length === 0) {
      return undefined;
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('FATAL: Malformed DIRECT_URL format in production.');
    }

    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      throw new Error(
        `FATAL: Invalid database protocol '${parsed.protocol}' in DIRECT_URL. Only 'postgresql:' and 'postgres:' are permitted.`
      );
    }

    // Hostname Validation
    if (!parsed.hostname || parsed.hostname.trim().length === 0) {
      throw new Error('FATAL: Production DIRECT_URL must include a valid database hostname.');
    }

    // Authenticated Credentials Validation
    const rawUsername = decodeURIComponent(parsed.username || '').trim();
    const rawPassword = decodeURIComponent(parsed.password || '').trim();
    if (!rawUsername || !rawPassword) {
      throw new Error('FATAL: Production DIRECT_URL must include authenticated credentials (username and password).');
    }

    // 1. Strict TLS Policy in Production for Direct/Migration URL
    const sslmode = (parsed.searchParams.get('sslmode') || '').toLowerCase().trim();

    if (strictMigrationTls) {
      if (sslmode === 'verify-full') {
        // Only approved strict TLS mode for migration execution
      } else if (sslmode === 'verify-ca') {
        throw new Error(
          "FATAL: Production DIRECT_URL must enforce strict certificate and hostname verification via sslmode=verify-full. Found: 'verify-ca'."
        );
      } else if (sslmode === 'require') {
        throw new Error(
          "FATAL: Insecure PostgreSQL TLS mode in DIRECT_URL. 'sslmode=require' cannot be used for migration operations. Production migration mandates 'sslmode=verify-full'."
        );
      } else {
        throw new Error(
          `FATAL: Production DIRECT_URL must enforce strict certificate and hostname verification via sslmode=verify-full. Found: '${sslmode || 'none'}'.`
        );
      }
    } else {
      if (sslmode === 'verify-full' || sslmode === 'verify-ca') {
        // Approved strict TLS modes
      } else if (sslmode === 'require') {
        if (process.env.ALLOW_WEAK_SSLMODE !== 'true') {
          throw new Error(
            "FATAL: Insecure PostgreSQL TLS mode in DIRECT_URL. 'sslmode=require' omits certificate verification. " +
            "Production mandates 'sslmode=verify-full' (or 'sslmode=verify-ca'). " +
            "To explicitly permit this weaker compatibility mode, set ALLOW_WEAK_SSLMODE=true."
          );
        }
      } else {
        throw new Error(
          `FATAL: Production DIRECT_URL must enforce strict certificate verification via sslmode=verify-full (or sslmode=verify-ca). Found: '${sslmode || 'none'}'.`
        );
      }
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
          `FATAL: Insecure TLS bypass detected in DIRECT_URL ('${bypass}'). Certificate validation bypasses are strictly prohibited in production.`
        );
      }
    }

    // 3. Trusted CA Support & Validation
    const sslrootcert = parsed.searchParams.get('sslrootcert')?.trim();
    if (sslrootcert !== undefined && sslrootcert !== null) {
      if (sslrootcert.length === 0 || sslrootcert.toLowerCase() === 'none' || sslrootcert.includes('\0')) {
        throw new Error(
          `FATAL: Invalid sslrootcert parameter in DIRECT_URL ('${sslrootcert}'). Must be a valid CA certificate path.`
        );
      }
    }

    // 4. Migration User Least-Privilege vs Default Superuser
    const username = decodeURIComponent(parsed.username || '').toLowerCase().trim();
    const disallowedSuperusers = ['postgres', 'root', 'superuser'];
    if (disallowedSuperusers.includes(username)) {
      if (process.env.ALLOW_SUPERUSER_DB !== 'true') {
        throw new Error(
          `FATAL: Production DIRECT_URL must use a dedicated migration user (e.g. 'causechain_migrator'), not the default superuser ('${username}'). Set ALLOW_SUPERUSER_DB=true only for emergency break-glass procedures.`
        );
      }
    }
  }

  return url;
}

/**
 * Backward-compatibility alias for resolveDirectDatabaseUrl.
 * Reconciled in Phase 8B.2C.1B to unify direct migration URL resolution across
 * DIRECT_URL and legacy MIGRATION_DATABASE_URL configurations.
 */
export function resolveMigrationDatabaseUrl(
  rawUrl: string | undefined = process.env.DIRECT_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): string | undefined {
  return resolveDirectDatabaseUrl(rawUrl, nodeEnv, false);
}

export function resolveMongoUri(
  rawUri: string | undefined = process.env.MONGODB_URI,
  nodeEnv: string = process.env.NODE_ENV || 'development',
  stagingProfile: StagingProfile = 'none',
  appEnv?: AppEnv
): string | undefined {
  const effectiveAppEnv = appEnv || resolveAppEnv(process.env.APP_ENV, nodeEnv);
  const uri = rawUri?.trim();
  const isDeferred = isStagingMongoDeferred({ appEnv: effectiveAppEnv, stagingProfile });

  // Test environment resolution
  if (effectiveAppEnv === 'test' || nodeEnv === 'test') {
    return uri || process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/causechain_test';
  }

  // Staging with approved deferred profile allows missing URI
  if (isDeferred && (!uri || uri.length === 0)) {
    return undefined;
  }

  // In BOTH production and development (and non-deferred staging), MONGODB_URI is strictly mandatory
  if (!uri || uri.length === 0) {
    if (effectiveAppEnv === 'production') {
      throw new Error(
        'FATAL: MONGODB_URI environment variable is required and cannot be empty in production.'
      );
    }
    if (effectiveAppEnv === 'development') {
      throw new Error(
        'FATAL: MONGODB_URI environment variable is required and cannot be empty in development.'
      );
    }
    throw new Error(
      `FATAL: MONGODB_URI environment variable is required and cannot be empty in ${effectiveAppEnv}.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error(`FATAL: Malformed MONGODB_URI format in ${effectiveAppEnv}.`);
  }

  if (parsed.protocol !== 'mongodb:' && parsed.protocol !== 'mongodb+srv:') {
    throw new Error(
      `FATAL: Invalid MongoDB protocol '${parsed.protocol}'. Only 'mongodb:' and 'mongodb+srv:' are permitted.`
    );
  }

  // Strict TLS & Authentication validation for production and staging
  if (effectiveAppEnv === 'production' || effectiveAppEnv === 'staging') {
    // 1. Mandatory Authentication (Username & Password)
    const username = decodeURIComponent(parsed.username || '').trim();
    const password = decodeURIComponent(parsed.password || '').trim();
    if (!username || !password) {
      throw new Error(
        `FATAL: Anonymous MongoDB connections are strictly prohibited in ${effectiveAppEnv}. MONGODB_URI must contain authenticated credentials.`
      );
    }

    // 2. Mandatory TLS Enforcement
    const isSrv = parsed.protocol === 'mongodb+srv:';
    const tlsParam = (parsed.searchParams.get('tls') || parsed.searchParams.get('ssl') || '').toLowerCase().trim();
    if (!isSrv) {
      if (tlsParam !== 'true') {
        throw new Error(
          `FATAL: Insecure MongoDB connection. ${effectiveAppEnv === 'production' ? 'Production' : effectiveAppEnv.toUpperCase()} MONGODB_URI must enforce TLS via tls=true or ssl=true.`
        );
      }
    } else {
      if (tlsParam === 'false') {
        throw new Error(
          `FATAL: Explicitly disabling TLS on mongodb+srv connection is strictly prohibited in ${effectiveAppEnv}.`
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
          `FATAL: Insecure TLS bypass detected in MONGODB_URI ('${bypass}'). Certificate validation bypasses are strictly prohibited in ${effectiveAppEnv}.`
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

export function resolveBackupRootDir(rawPath?: string): string {
  const custom = rawPath?.trim();
  if (custom) {
    if (custom.includes('\0')) {
      throw new Error('FATAL: Null byte detected in BACKUP_ROOT_DIR.');
    }
    return path.resolve(custom);
  }
  return path.resolve(process.cwd(), 'backups');
}

export function resolveBackupRetentionCount(raw?: string): number {
  if (raw && /^\d+$/.test(raw.trim())) {
    const val = parseInt(raw.trim(), 10);
    if (val >= 1) return val;
  }
  return 7;
}

export function resolveBackupRetentionDays(raw?: string): number {
  if (raw && /^\d+$/.test(raw.trim())) {
    const val = parseInt(raw.trim(), 10);
    if (val >= 1) return val;
  }
  return 30;
}

export function resolveBackupScheduleInterval(raw?: string): number {
  if (raw && /^\d+$/.test(raw.trim())) {
    const val = parseInt(raw.trim(), 10);
    if (val >= 60000) return val;
  }
  return 24 * 60 * 60 * 1000; // 24 hours
}

export function resolveBackupEnabled(raw?: string): boolean {
  if (raw !== undefined && raw.trim() !== '') {
    return raw.trim().toLowerCase() === 'true';
  }
  return false;
}

export function resolveRedisEnabled(raw?: string): boolean {
  if (raw !== undefined && raw.trim() !== '') {
    return raw.trim().toLowerCase() === 'true';
  }
  return false;
}

export function resolveRedisUrl(raw?: string): string {
  const custom = raw?.trim();
  if (custom) {
    if (custom.includes('\0')) {
      throw new Error('FATAL: Null byte detected in REDIS_URL.');
    }
    return custom;
  }
  return 'redis://127.0.0.1:6379';
}

export function resolveRedisDefaultTtl(raw?: string): number {
  if (raw && /^\d+$/.test(raw.trim())) {
    const val = parseInt(raw.trim(), 10);
    if (val >= 1) return val;
  }
  return 300; // 5 minutes default
}

export function resolveOAuthTransactionSecret(
  rawSecret: string | undefined,
  fallbackSecret: string,
  nodeEnv: string
): string {
  const secret = rawSecret?.trim() || fallbackSecret;
  if (nodeEnv === 'production' && secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `FATAL: OAUTH_TRANSACTION_SECRET (or JWT_SECRET) must be at least ${MIN_JWT_SECRET_LENGTH} characters in production.`
    );
  }
  return secret || 'dev-oauth-transaction-encryption-secret-32-chars-long';
}

export function resolveGoogleRedirectUri(rawUri?: string, port: number = 5000): string {
  const trimmed = rawUri?.trim();
  if (trimmed) {
    return trimmed;
  }
  return `http://localhost:${port}/api/auth/google/callback`;
}

export function resolveAllowedFrontendOrigins(rawCorsOrigin?: string, frontendUrl?: string): string[] {
  const origins = new Set<string>();
  if (frontendUrl?.trim()) {
    try {
      origins.add(new URL(frontendUrl.trim()).origin);
    } catch { }
  }
  if (rawCorsOrigin?.trim()) {
    rawCorsOrigin
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
      .forEach((o) => {
        try {
          origins.add(new URL(o).origin);
        } catch { }
      });
  }
  // Ensure defaults
  origins.add('http://localhost:3000');
  origins.add('https://causechain.org');
  return Array.from(origins);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const appEnvResolved = resolveAppEnv(process.env.APP_ENV, nodeEnv);
const stagingProfileResolved = resolveStagingProfile(process.env.STAGING_PROFILE, appEnvResolved, nodeEnv);
const jwtSecretResolved = resolveJwtSecret(nodeEnv);
const portResolved = parseInt(process.env.PORT || '5000', 10);
const frontendUrlResolved = process.env.FRONTEND_URL?.trim() || 'http://localhost:3000';

export const config: AppConfig = {
  port: portResolved,
  nodeEnv,
  appEnv: appEnvResolved,
  stagingProfile: stagingProfileResolved,
  corsOrigin: resolveCorsOrigin(process.env.CORS_ORIGIN, nodeEnv),
  trustProxy: resolveTrustProxy(process.env.TRUST_PROXY, nodeEnv),
  databaseUrl: resolveDatabaseUrl(process.env.DATABASE_URL, nodeEnv),
  directUrl: resolveDirectDatabaseUrl(process.env.DIRECT_URL || process.env.MIGRATION_DATABASE_URL, nodeEnv),
  mongodbUri: resolveMongoUri(process.env.MONGODB_URI, nodeEnv, stagingProfileResolved, appEnvResolved),
  testMongodbUri: process.env.TEST_MONGODB_URI,
  jwtSecret: jwtSecretResolved,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtIssuer: process.env.JWT_ISSUER || 'causechain-auth',
  jwtAudience: process.env.JWT_AUDIENCE || 'causechain-api',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
  geminiTimeoutMs: parseInt(process.env.GEMINI_TIMEOUT_MS || '30000', 10),
  geminiMaxRetries: parseInt(process.env.GEMINI_MAX_RETRIES || '3', 10),
  backup: {
    rootDir: resolveBackupRootDir(process.env.BACKUP_ROOT_DIR),
    retentionCount: resolveBackupRetentionCount(process.env.BACKUP_RETENTION_COUNT),
    retentionDays: resolveBackupRetentionDays(process.env.BACKUP_RETENTION_DAYS),
    scheduleIntervalMs: resolveBackupScheduleInterval(process.env.BACKUP_SCHEDULE_INTERVAL),
    enabled: resolveBackupEnabled(process.env.BACKUP_ENABLED),
    maxConcurrentJobs: 1,
  },
  redis: {
    enabled: resolveRedisEnabled(process.env.REDIS_ENABLED),
    url: resolveRedisUrl(process.env.REDIS_URL),
    defaultTtlSec: resolveRedisDefaultTtl(process.env.REDIS_DEFAULT_TTL_SEC),
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'causechain:',
  },
  oauth: {
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
    googleRedirectUri: resolveGoogleRedirectUri(process.env.GOOGLE_REDIRECT_URI, portResolved),
    transactionSecret: resolveOAuthTransactionSecret(
      process.env.OAUTH_TRANSACTION_SECRET,
      jwtSecretResolved,
      nodeEnv
    ),
    frontendUrl: frontendUrlResolved,
    allowedFrontendOrigins: resolveAllowedFrontendOrigins(process.env.CORS_ORIGIN, frontendUrlResolved),
  },
};
