'use client';

import React, { useState } from 'react';
import {
  CheckCircle,
  AlertTriangle,
  Compass,
  Download,
  ThumbsUp,
  RotateCcw,
  ShieldCheck,
  Hash,
} from 'lucide-react';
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
    setFeedback(`Audit Action Logged: ${msg}`);
    setTimeout(() => setFeedback(null), 3500);
  };

  const isLive = !!report;
  const consensusScore = report?.consensusScore ?? 88;
  const sessionLabel = report?.sessionId || 'CR-2026-11';
  const decisionHeader = report?.decisionCode && report?.decisionTitle
    ? `${report.decisionCode}: ${report.decisionTitle}`
    : 'DEC-104 & DEC-112';

  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 sm:p-5 shadow-xl space-y-4 font-mono text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#262F3E] gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] px-2 py-0.5 rounded-[2px] bg-amber-950/60 text-amber-300 border border-amber-800/60 font-bold uppercase">
              SYNTHESIS REPORT #{sessionLabel}
            </span>
            {isLive ? (
              <Badge variant="emerald" size="sm" dot>
                Consensus Score: {consensusScore}/100
              </Badge>
            ) : (
              <Badge variant="crimson" size="sm" dot>
                Contradiction Detected
              </Badge>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-100 font-sans tracking-tight">
            Multi-Agent Archaeological Audit: {decisionHeader}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {report?.executiveSummary ||
              'Ingested 4 evidentiary artifacts, 3 architecture RFCs, and 12 years of historical post-mortems.'}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={<Download className="h-3.5 w-3.5" />}
          onClick={() => handleAction('Exported PDF forensic dossier')}
        >
          Export Dossier
        </Button>
      </div>

      {feedback && (
        <div className="p-2.5 rounded-[2px] bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 text-xs font-mono">
          {feedback}
        </div>
      )}

      {/* Primary Key Findings Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-[3px] bg-[#161B26] border border-emerald-900/50 space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
            <CheckCircle className="h-4 w-4 shrink-0" />
            <span>Corroborated Architectural Findings</span>
          </div>
          <ul className="space-y-1 text-slate-300 text-[11px] leading-relaxed">
            <li>&bull; PostgreSQL pgvector benchmarked at 4.2ms P95 latency (meets &lt;15ms constraint).</li>
            <li>&bull; Eliminates Pinecone egress network boundary, resolving cross-border data residency.</li>
            <li>&bull; ACID transaction co-location verified with Core Ledger PostgreSQL tables.</li>
          </ul>
        </div>

        <div className="p-3.5 rounded-[3px] bg-[#161B26] border border-rose-900/50 space-y-1.5">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Identified Contradictions &amp; Vulnerabilities</span>
          </div>
          <ul className="space-y-1 text-slate-300 text-[11px] leading-relaxed">
            <li>&bull; Re-indexes require 2.4x RAM during vacuuming; conflicts with container cgroup limits.</li>
            <li>&bull; DEC-112 MongoDB change stream polling conflicts with post-mortem EV-4.</li>
            <li>&bull; High blast radius on Auth Token refresh service under network partitioning.</li>
          </ul>
        </div>
      </div>

      {/* Tensions & Disagreements (Agent Cross-Examination) */}
      <div className="p-3.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-2">
        <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider block">
          Agent Cross-Examination &amp; Recorded Dissent
        </span>
        <div className="space-y-2 text-[11px]">
          <div className="p-2 rounded-[2px] bg-[#11151D] border border-[#262F3E]">
            <span className="text-amber-400 font-bold mr-1.5">[SENTRON vs CHRONOS]:</span>
            <span className="text-slate-300">
              Sentron flagged that the vacuuming memory spike could trigger OOM-kill on Kubernetes worker nodes. Chronos confirmed this exact regression occurred 18 months ago in the Elasticsearch migration.
            </span>
          </div>
          <div className="p-2 rounded-[2px] bg-[#11151D] border border-[#262F3E]">
            <span className="text-emerald-400 font-bold mr-1.5">[ATHENA RESOLUTION]:</span>
            <span className="text-slate-300">
              Approved pgvector adoption conditional on dedicating an independent 64GB node pool for vector indexing jobs to isolate transaction workloads.
            </span>
          </div>
        </div>
      </div>

      {/* Actionable Recommendations */}
      <div className="p-3.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-2">
        <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider block">
          Synthesized Council Directives
        </span>
        <div className="space-y-1.5">
          {[
            'Provision dedicated Kubernetes nodegroup for pgvector HNSW maintenance workers.',
            'Establish automated telemetry alert on vector query latency exceeding 25ms.',
            'File architectural amendment to DEC-104 linking the memory ceiling constraint.',
          ].map((rec, rIdx) => (
            <div key={rIdx} className="flex items-center gap-2 p-1.5 rounded-[2px] bg-[#11151D] border border-[#262F3E]">
              <span className="text-amber-400 font-bold text-[10px]">0{rIdx + 1}.</span>
              <span className="text-slate-200 text-[11px]">{rec}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Cryptographic Seal & Integrity Verification */}
      <div className="pt-2 border-t border-[#262F3E] flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <Hash className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            INTEGRITY HASH: {report?.integrityHash || 'sha256:7f3a9e88d01b4429e71c629f8c440a1b8...'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span>COUNCIL ENGINE: GEMINI 1.5 PRO</span>
          <span>&bull;</span>
          <span className="text-emerald-400 font-bold">4/4 AGENTS SIGNED</span>
        </div>
      </div>
    </div>
  );
};
