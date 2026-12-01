import { IFileStorageService } from './fileStorage.interface';
import { localFileStorageService } from './localFileStorage.service';
import { R2FileStorageService, R2StorageConfig } from './r2FileStorage.service';
import {
  IDurableOrphanStore,
  InMemoryDurableOrphanStore,
} from './durableOrphanRecovery.service';
import { PrismaDurableOrphanStore } from './prismaDurableOrphanStore';
import { logger } from '../../utils/logger';

export type StorageProviderType = 'local' | 'r2';

export interface StorageFactoryOptions {
  provider?: StorageProviderType;
  r2Config?: Partial<R2StorageConfig>;
  durableStore?: IDurableOrphanStore;
  nodeEnv?: string;
}

/**
 * CAUSECHAIN Storage Factory
 *
 * Guarantees:
 * 1. Default local filesystem storage is preserved for local development without any disruption.
 * 2. R2 storage is selected only when explicitly configured (via STORAGE_PROVIDER=r2).
 * 3. In production, missing or incomplete R2 credentials throw a fatal fail-fast error rather
 *    than silently falling back to ephemeral local container storage.
 * 4. Production R2 storage always injects genuine PrismaDurableOrphanStore for crash-resilient
 *    PostgreSQL-backed orphan object reconciliation.
 * 5. InMemoryDurableOrphanStore is strictly test-only and fails fast if attempted in production.
 */
export class StorageFactory {
  private static instance: IFileStorageService | null = null;

  public static getStorageService(options: StorageFactoryOptions = {}): IFileStorageService {
    if (StorageFactory.instance && !options.provider && !options.durableStore) {
      return StorageFactory.instance;
    }

    const nodeEnv = options.nodeEnv || process.env.NODE_ENV || 'development';
    const isProduction = nodeEnv === 'production';
    const configuredProvider = (
      options.provider ||
      process.env.STORAGE_PROVIDER ||
      'local'
    ).toLowerCase() as StorageProviderType;

    if (configuredProvider === 'r2') {
      const accountId = options.r2Config?.accountId || process.env.R2_ACCOUNT_ID;
      const accessKeyId = options.r2Config?.accessKeyId || process.env.R2_ACCESS_KEY_ID;
      const secretAccessKey =
        options.r2Config?.secretAccessKey || process.env.R2_SECRET_ACCESS_KEY;
      const bucketName = options.r2Config?.bucketName || process.env.R2_BUCKET_NAME;

      if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
        const missing = [
          !accountId && 'R2_ACCOUNT_ID',
          !accessKeyId && 'R2_ACCESS_KEY_ID',
          !secretAccessKey && 'R2_SECRET_ACCESS_KEY',
          !bucketName && 'R2_BUCKET_NAME',
        ].filter(Boolean);

        const errMsg = `FATAL: Storage provider 'r2' was requested, but required environment configuration is missing: ${missing.join(', ')}`;
        if (isProduction) {
          throw new Error(errMsg);
        } else {
          logger.warn(`${errMsg}. Falling back to LocalFileStorageService in non-production mode.`);
          return localFileStorageService;
        }
      }

      // Resolve Durable Orphan Store: enforce Prisma-backed persistence in production
      let durableStore: IDurableOrphanStore;
      if (options.durableStore) {
        if (isProduction && options.durableStore instanceof InMemoryDurableOrphanStore) {
          throw new Error(
            'FATAL: InMemoryDurableOrphanStore is prohibited in production mode. PrismaDurableOrphanStore is required for genuine crash-durable orphan recovery.'
          );
        }
        durableStore = options.durableStore;
      } else {
        durableStore = new PrismaDurableOrphanStore();
      }

      logger.info(
        `[STORAGE_FACTORY] Initialized R2FileStorageService targeting bucket '${bucketName}' with ${durableStore.constructor.name}`
      );
      const r2Service = new R2FileStorageService(
        {
          accountId,
          accessKeyId,
          secretAccessKey,
          bucketName,
          endpoint: options.r2Config?.endpoint || process.env.R2_ENDPOINT,
        },
        undefined, // customAdapter
        undefined, // clock
        durableStore
      );

      if (!options.provider && !options.durableStore) {
        StorageFactory.instance = r2Service;
      }
      return r2Service;
    }

    // Default: Local filesystem storage
    return localFileStorageService;
  }

  public static resetInstance(): void {
    StorageFactory.instance = null;
  }
}

export const activeStorageService = StorageFactory.getStorageService();
export default activeStorageService;
