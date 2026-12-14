'use client';

import React, { useState } from 'react';
import { CheckCircle, AlertTriangle, Download, Hash } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';

export interface ConsolidatedReportProps {
  report?: {
    sessionId?: string;
    decisionCode?: string;
    decisionTitle?: string;
    executiveSummary?: string;
    consensusScore?: number;
    tensionsAndDisagreements?: string[];
    actionableRecommendations?: string[];
    integrityHash?: string;
    totalExecutionMs?: number;
    estimatedCostUsd?: number;
    agentFindings?: {
      chronos?: unknown;
      veritas?: unknown;
      sentron?: unknown;
      athena?: unknown;
    };
  } | null;
}

export const ConsolidatedReport: React.FC<ConsolidatedReportProps> = ({ report }) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAction = (msg: string) => {
    setFeedback(`Audit action logged: ${msg}`);
    setTimeout(() => setFeedback(null), 3500);
  };

  const isLive = !!report;
  const consensusScore = report?.consensusScore ?? 88;
  const sessionLabel = report?.sessionId || 'CR-2026-11';
  const decisionHeader =
    report?.decisionCode && report?.decisionTitle
      ? `${report.decisionCode}: ${report.decisionTitle}`
      : 'DEC-104 & DEC-112';

  const recommendations =
    report?.actionableRecommendations && report.actionableRecommendations.length > 0
      ? report.actionableRecommendations
      : [
          'Provision dedicated Kubernetes nodegroup for pgvector HNSW maintenance workers.',
          'Establish automated telemetry alert on vector query latency exceeding 25ms.',
          'File architectural amendment to DEC-104 linking the memory ceiling constraint.',
        ];

  return (
    <section
      aria-label="Consolidated council synthesis report"
      className="arcade-well arcade-enter overflow-hidden font-body text-xs"
    >
      {/* Header */}
      <div className="arcade-crt-grille p-4 sm:p-5 border-b-2 border-rule bg-paper-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative z-10 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded-none bg-paper text-accent border border-accent font-mono font-bold">
              Session #{sessionLabel}
            </span>
            {isLive ? (
              <Badge variant="emerald" size="sm" dot={false}>
                Consensus score: {consensusScore}/100
              </Badge>
            ) : (
              <Badge variant="crimson" size="sm" dot={false}>
                Contradiction detected
              </Badge>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-black text-ink tracking-[-0.02em]">
            Multi-agent archaeological audit: {decisionHeader}
          </h2>
          <p className="text-xs text-ink-2">
            {report?.executiveSummary ||
              'Ingested 4 evidentiary artifacts, 3 architecture RFCs, and 12 years of historical post-mortems.'}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="relative z-10 min-h-[36px] shrink-0 self-start sm:self-auto"
          icon={<Download className="h-3.5 w-3.5" />}
          onClick={() => handleAction('Exported PDF forensic dossier')}
        >
          Export Dossier
        </Button>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {feedback && (
          <div
            role="status"
            className="arcade-notice p-3 rounded-none bg-paper border-2 border-accent-2 text-accent-2 text-xs font-bold"
          >
            {feedback}
          </div>
        )}

        {/* Two-Player Key Findings Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-card bg-paper border-2 border-rule border-t-4 border-t-accent-2 space-y-2">
            <div className="flex items-center gap-2 text-accent-2 font-black text-sm">
              <CheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <h3>Corroborated architectural findings</h3>
            </div>
            <ul className="divide-y divide-rule text-ink-2 text-xs leading-relaxed">
              <li className="py-2">
                PostgreSQL pgvector benchmarked at 4.2ms P95 latency (meets &lt;15ms constraint).
              </li>
              <li className="py-2">
                Eliminates Pinecone egress network boundary, resolving cross-border data residency.
              </li>
              <li className="py-2">
                ACID transaction co-location verified with Core Ledger PostgreSQL tables.
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-card bg-paper border-2 border-rule border-t-4 border-t-crt-r space-y-2">
            <div className="flex items-center gap-2 text-crt-r font-black text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <h3>Identified contradictions &amp; vulnerabilities</h3>
            </div>
            <ul className="divide-y divide-rule text-ink-2 text-xs leading-relaxed">
              <li className="py-2">
                Re-indexes require 2.4x RAM during vacuuming; conflicts with container cgroup limits.
              </li>
              <li className="py-2">
                DEC-112 MongoDB change stream polling conflicts with post-mortem EV-4.
              </li>
              <li className="py-2">
                High blast radius on Auth Token refresh service under network partitioning.
              </li>
            </ul>
          </div>
        </div>

        {/* Tensions & Disagreements (Agent Cross-Examination) */}
        <div className="pt-4 border-t border-rule space-y-2.5">
          <h3 className="text-xs font-bold text-accent">
            Agent cross-examination &amp; recorded dissent
          </h3>

          {report?.tensionsAndDisagreements && report.tensionsAndDisagreements.length > 0 ? (
            <div className="divide-y divide-rule border border-rule bg-paper">
              {report.tensionsAndDisagreements.map((tension, idx) => (
                <p key={idx} className="p-3 text-xs text-ink-2 leading-relaxed">
                  {tension}
                </p>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-rule border border-rule bg-paper">
              <div className="p-3 text-xs leading-relaxed">
                <span className="text-accent font-bold mr-2">Sentron vs Chronos:</span>
                <span className="text-ink-2">
                  Sentron flagged that the vacuuming memory spike could trigger OOM-kill on Kubernetes worker nodes. Chronos confirmed this exact regression occurred 18 months ago in the Elasticsearch migration.
                </span>
              </div>
              <div className="p-3 text-xs leading-relaxed">
                <span className="text-accent-2 font-bold mr-2">Athena resolution:</span>
                <span className="text-ink-2">
                  Approved pgvector adoption conditional on dedicating an independent 64GB node pool for vector indexing jobs to isolate transaction workloads.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Actionable Recommendations */}
        <div className="pt-4 border-t border-rule space-y-2.5">
          <h3 className="text-xs font-bold text-ink">
            Synthesized council directives
          </h3>
          <div className="divide-y divide-rule border border-rule bg-paper">
            {recommendations.map((rec, rIdx) => (
              <div key={rIdx} className="flex items-start gap-2.5 p-3 text-xs">
                <span className="text-accent font-mono font-bold num shrink-0">
                  0{rIdx + 1}.
                </span>
                <span className="text-ink-2 leading-relaxed">{rec}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Cryptographic Seal & Integrity Verification */}
        <div className="pt-3 border-t-2 border-rule flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <div className="flex items-center gap-2 min-w-0">
            <Hash className="h-3.5 w-3.5 text-accent-2 shrink-0" aria-hidden="true" />
            <span className="font-mono truncate">
              Integrity hash: {report?.integrityHash || 'sha256:7f3a9e88d01b4429e71c629f8c440a1b8…'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>Council engine: Gemini</span>
            <span className="border-l border-rule pl-3 text-accent-2 font-bold">
              4/4 agents signed
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
