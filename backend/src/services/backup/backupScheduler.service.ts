import { BackupOrchestratorService, backupOrchestratorService } from './backupOrchestrator.service';
import { FullSystemBackupManifest } from './types';
import { config, isStagingMongoDeferred } from '../../config/env';
import { isMongoConnected } from '../../config/mongo';

export interface SchedulerMetrics {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  lastRunTime?: string;
  lastSuccessTime?: string;
  lastFailureTime?: string;
  lastDurationMs?: number;
  lastBackupId?: string;
}

export class BackupSchedulerService {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private metrics: SchedulerMetrics = {
    totalRuns: 0,
    successfulRuns: 0,
    failedRuns: 0,
  };

  constructor(
    private readonly orchestrator: BackupOrchestratorService = backupOrchestratorService
  ) {}

  /**
   * Starts the recurring backup scheduler.
   * Enforces process-local overlap prevention.
   */
  public start(intervalMs: number = 24 * 60 * 60 * 1000): void {
    if (this.isRunning) {
      console.warn('[BackupScheduler] Scheduler is already active.');
      return;
    }

    if (isStagingMongoDeferred(config) || !isMongoConnected()) {
      console.log('[BackupScheduler] BackupScheduler deferred: MongoDB is not connected or deferred in staging profile.');
      return;
    }

    this.isRunning = true;
    console.log(`[BackupScheduler] Initiating scheduled backups at ${intervalMs / 1000}s interval.`);

    this.timer = setInterval(async () => {
      await this.triggerScheduledBackup();
    }, intervalMs);
  }

  /**
   * Gracefully stops the scheduler.
   */
  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    console.log('[BackupScheduler] Scheduler stopped gracefully.');
  }

  public isActive(): boolean {
    return this.isRunning;
  }

  public getMetrics(): SchedulerMetrics {
    return { ...this.metrics };
  }

  /**
   * Triggers a scheduled backup execution with safety checks.
   */
  public async triggerScheduledBackup(): Promise<FullSystemBackupManifest | null> {
    if (this.orchestrator.isBackupInProgress()) {
      console.warn('[BackupScheduler] Overlap prevented: Backup job already active, skipping scheduled trigger.');
      return null;
    }

    this.metrics.totalRuns++;
    this.metrics.lastRunTime = new Date().toISOString();
    const startTime = Date.now();

    try {
      console.log('[BackupScheduler] Triggering scheduled full-system backup...');
      const manifest = await this.orchestrator.executeFullBackup();

      this.metrics.successfulRuns++;
      this.metrics.lastSuccessTime = new Date().toISOString();
      this.metrics.lastDurationMs = Date.now() - startTime;
      this.metrics.lastBackupId = manifest.backupId;

      console.log(`[BackupScheduler] Scheduled backup completed successfully: ${manifest.backupId} (${this.metrics.lastDurationMs}ms)`);
      return manifest;
    } catch (err: any) {
      this.metrics.failedRuns++;
      this.metrics.lastFailureTime = new Date().toISOString();
      this.metrics.lastDurationMs = Date.now() - startTime;

      console.error(`[BackupScheduler] Scheduled backup failed: ${err.message}`);
      return null;
    }
  }
}

export const backupSchedulerService = new BackupSchedulerService();
