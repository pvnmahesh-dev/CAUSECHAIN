import { evidenceReconciliationService } from '../services/evidenceReconciliation.service';

/**
 * CAUSECHAIN Background Evidence Reconciliation Job.
 * Executes stateless sweeps every 5 minutes to heal pending promotions,
 * reconcile orphaned staged records, and monitor stalled recovery alarms.
 */
export function startEvidenceReconciliationJob(intervalMs = 5 * 60 * 1000): void {
  console.log(`[Job] Starting EvidenceReconciliationJob (interval: ${intervalMs / 1000}s)`);
  evidenceReconciliationService.startScheduled(intervalMs);
}

export function stopEvidenceReconciliationJob(): void {
  evidenceReconciliationService.stopScheduled();
  console.log('[Job] Stopped EvidenceReconciliationJob');
}
