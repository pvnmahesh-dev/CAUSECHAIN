/**
 * CAUSECHAIN Production Structured Logger with Sensitive Field Redaction.
 *
 * Implements structured JSON logging in production and formatted console logging in development.
 * Automatically redacts sensitive fields (passwords, tokens, secrets, API keys, connection strings)
 * to prevent accidental secret leakage in log aggregators and terminal output.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwd',
  'token',
  'accesstoken',
  'refreshtoken',
  'jwtsecret',
  'secret',
  'authorization',
  'cookie',
  'apikey',
  'api_key',
  'geminiapikey',
  'pgpassword',
  'databaseurl',
  'mongodburi',
  'backup_hmac_secret',
  'hmackey',
  'bearer',
  'code',
  'state',
  'nonce',
  'codeverifier',
  'code_verifier',
  'idtoken',
  'id_token',
  'googleclientsecret',
  'google_client_secret',
  'oauthtransactionsecret',
  'oauth_transaction_secret',
  'razorpaysignature',
  'razorpay_signature',
  'razorpaypaymentid',
  'razorpay_payment_id',
  'razorpaykeysecret',
  'key_secret',
  'cvv',
  'card',
  'pan',
]);

const URI_CREDENTIAL_REGEX = /(:\/\/)([^:@\s]+):([^@\s]+)@/gi;

/**
 * Recursively sanitizes and redacts sensitive keys and patterns from log metadata.
 */
export function redactSensitiveData(data: any, depth = 0): any {
  if (depth > 6) return '[MAX_DEPTH]';
  if (data === null || data === undefined) return data;

  if (typeof data === 'string') {
    // Redact embedded URI credentials (e.g. postgres://user:pass@host -> postgres://***:***@host)
    return data.replace(URI_CREDENTIAL_REGEX, '$1[REDACTED]:[REDACTED]@');
  }

  if (typeof data !== 'object') {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (data instanceof Error) {
    return {
      name: data.name,
      message: redactSensitiveData(data.message, depth + 1),
      stack: process.env.NODE_ENV === 'production' ? undefined : redactSensitiveData(data.stack, depth + 1),
    };
  }

  const redacted: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    const normalizedKey = key.toLowerCase().replace(/[-_]/g, '');
    if (SENSITIVE_KEYS.has(normalizedKey) || normalizedKey.includes('secret') || normalizedKey.includes('password')) {
      redacted[key] = '[REDACTED]';
    } else {
      redacted[key] = redactSensitiveData(value, depth + 1);
    }
  }

  return redacted;
}

export const sanitizeObject = redactSensitiveData;
export function redactUriCredentials(uri: string): string {
  return uri.replace(URI_CREDENTIAL_REGEX, '$1[REDACTED]:[REDACTED]@');
}

export class StructuredLogger {
  private isProduction: boolean;

  constructor(nodeEnv?: string) {
    this.isProduction = (nodeEnv || process.env.NODE_ENV) === 'production';
  }

  private log(level: LogLevel, message: string, meta?: Record<string, any>): void {
    const timestamp = new Date().toISOString();
    const sanitizedMeta = meta ? redactSensitiveData(meta) : undefined;
    const sanitizedMessage = redactSensitiveData(message);

    if (this.isProduction) {
      const entry: Record<string, any> = {
        timestamp,
        level,
        service: 'causechain-backend',
        message: sanitizedMessage,
      };
      if (sanitizedMeta) {
        entry.meta = sanitizedMeta;
      }
      const line = JSON.stringify(entry);
      if (level === 'error' || level === 'fatal') {
        process.stderr.write(line + '\n');
      } else {
        process.stdout.write(line + '\n');
      }
    } else {
      const prefix = `[${timestamp}] [${level.toUpperCase()}] [Server]`;
      if (level === 'error' || level === 'fatal') {
        console.error(`${prefix} ${sanitizedMessage}`, sanitizedMeta ? sanitizedMeta : '');
      } else if (level === 'warn') {
        console.warn(`${prefix} ${sanitizedMessage}`, sanitizedMeta ? sanitizedMeta : '');
      } else {
        console.log(`${prefix} ${sanitizedMessage}`, sanitizedMeta ? sanitizedMeta : '');
      }
    }
  }

  public debug(message: string, meta?: Record<string, any>): void {
    if (process.env.DEBUG === 'true' || !this.isProduction) {
      this.log('debug', message, meta);
    }
  }

  public info(message: string, meta?: Record<string, any>): void {
    this.log('info', message, meta);
  }

  public warn(message: string, meta?: Record<string, any>): void {
    this.log('warn', message, meta);
  }

  public error(message: string, meta?: Record<string, any>): void {
    this.log('error', message, meta);
  }

  public fatal(message: string, meta?: Record<string, any>): void {
    this.log('fatal', message, meta);
  }
}

export const logger = new StructuredLogger();
export default logger;