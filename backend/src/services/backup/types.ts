/**
 * CAUSECHAIN Production Backup, Recovery & Disaster Recovery Subsystem
 * Core Type Definitions & Schemas
 */

export type BackupComponentType = 'postgres' | 'mongodb' | 'evidence_files';

export type BackupStatus =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'FAILED'
  | 'CORRUPTED'
  | 'PARTIAL';

export interface PostgresBackupManifest {
  backupId: string;
  component: 'postgres';
  database: string;
  format: 'custom'; // pg_dump -Fc
  timestamp: string;
  fileSize: number;
  checksumSha256: string;
  fileName: string;
  executionDurationMs: number;
  gitCheckpoint: string;
  applicationVersion: string;
  status: BackupStatus;
  executionMode: 'native_cli' | 'docker_container';
  error?: string;
}

export interface MongoIndexMetadata {
  name: string;
  key: Record<string, any>;
  unique?: boolean;
  sparse?: boolean;
  expireAfterSeconds?: number;
  partialFilterExpression?: Record<string, any>;
  weights?: Record<string, number>;
  default_language?: string;
}

export interface MongoCollectionMetadata {
  name: string;
  documentCount: number;
  indexCount: number;
  indexes: MongoIndexMetadata[];
  options?: Record<string, any>;
}

export interface MongoBackupManifest {
  backupId: string;
  component: 'mongodb';
  database: string;
  format: 'gzip_archive';
  serializationFormat?: 'canonical_ejson_v2';
  timestamp: string;
  fileSize: number;
  checksumSha256: string;
  fileName: string;
  executionDurationMs: number;
  collections: MongoCollectionMetadata[];
  status: BackupStatus;
  executionMode: 'native_mongodump' | 'programmatic_archive';
  error?: string;
}

export interface EvidenceFileItem {
  evidenceId: string;
  projectId: string;
  originalStorageKey: string;
  relativeBackupPath: string;
  checksumSha256: string;
  fileSizeBytes: number;
  mimeType: string;
  fileName: string;
}

export interface EvidenceBackupManifest {
  backupId: string;
  component: 'evidence_files';
  timestamp: string;
  totalFiles: number;
  totalSizeBytes: number;
  checksumSha256: string;
  fileName: string;
  executionDurationMs: number;
  files: EvidenceFileItem[];
  status: BackupStatus;
  error?: string;
}

export type RestoreJournalState =
  | 'PREPARED'
  | 'PROMOTING'
  | 'COMMITTED'
  | 'ROLLBACK_REQUIRED'
  | 'ROLLED_BACK';

export interface RestoreJournalFileEntry {
  stagedPath: string;
  activeTargetFile: string;
  checksumSha256: string;
  isNew: boolean;
  rollbackPath?: string;
  promoted: boolean;
}

export interface RestoreJournal {
  backupId: string;
  state: RestoreJournalState;
  targetStorageRoot: string;
  files: RestoreJournalFileEntry[];
  createdAt: string;
  updatedAt: string;
  error?: string;
}

export interface ManifestSignature {
  algorithm: 'HMAC-SHA256';
  keyId?: string;
  signature: string;
  signedAt: string;
}

export interface FullSystemBackupManifest {
  backupId: string;
  timestamp: string;
  application: string;
  version: string;
  gitCheckpoint: string;
  status: BackupStatus;
  durationMs: number;
  totalSizeBytes: number;
  backupDirectory: string;
  components: {
    postgres?: PostgresBackupManifest;
    mongodb?: MongoBackupManifest;
    evidence?: EvidenceBackupManifest;
  };
  consistencyModel: 'COORDINATED_SEQUENTIAL_SNAPSHOT';
  signature?: ManifestSignature;
  verification?: {
    verifiedAt?: string;
    valid: boolean;
    details?: string;
  };
  error?: string;
}

export interface RestoreOptions {
  targetDatabase?: string;
  allowDestructiveOverwrite?: boolean;
  verifyChecksumsFirst?: boolean;
  targetStorageRoot?: string;
  hmacKey?: string;
  requireSignature?: boolean;
}

export interface RestoreResult {
  backupId: string;
  component: BackupComponentType | 'full_system';
  targetDatabase?: string;
  durationMs: number;
  verified: boolean;
  restoredEntities: number;
  status: 'SUCCESS' | 'FAILED';
  details: string;
  error?: string;
}

export type ReconciliationSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export type ReconciliationCategory =
  | 'ORPHANED_PHYSICAL_FILE'
  | 'MISSING_PHYSICAL_FILE'
  | 'ORPHANED_MONGO_DOC'
  | 'MISSING_MONGO_DOC'
  | 'CHECKSUM_MISMATCH'
  | 'INCOMPLETE_BACKUP'
  | 'STALLED_RECOVERY';

export interface ReconciliationItem {
  id: string;
  severity: ReconciliationSeverity;
  category: ReconciliationCategory;
  description: string;
  affectedEntity: {
    projectId?: string;
    decisionId?: string;
    evidenceId?: string;
    storagePath?: string;
    checksum?: string;
    backupId?: string;
  };
  recommendedAction: string;
}

export interface ReconciliationAuditEntry {
  auditId?: string;
  actorIdentity: string;
  timestamp: string;
  operation: string;
  target: string;
  reason: string;
  result: 'SUCCESS' | 'FAILED';
  failureDetails?: string;
  syncStatus?: 'DUAL_PERSISTED' | 'FILE_ONLY' | 'MONGO_ONLY' | 'PENDING_SYNC';
}

export interface ReconciliationReport {
  generatedAt: string;
  isAuditOnly: boolean;
  totalIssues: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  items: ReconciliationItem[];
  repairedCount?: number;
  auditTrail?: ReconciliationAuditEntry[];
  summary: string;
}

export interface RetentionPolicy {
  maxCount: number;
  maxAgeDays: number;
  rootDir: string;
}

export interface RetentionDeletionRecord {
  backupId: string;
  backupPath: string;
  timestamp: string;
  ageDays: number;
  reason: 'EXCEEDED_COUNT' | 'EXCEEDED_AGE';
  freedBytes: number;
}
