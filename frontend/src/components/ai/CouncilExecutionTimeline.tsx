'use client';

import React from 'react';
import { CheckCircle2, Clock, Activity, Loader2 } from 'lucide-react';

interface Stage {
  name: string;
  agent: string;
  status: 'completed' | 'running' | 'pending';
  detail: string;
}

interface CouncilExecutionTimelineProps {
  isAnalyzing: boolean;
  currentStep: number;
}

export const CouncilExecutionTimeline: React.FC<CouncilExecutionTimelineProps> = ({
  isAnalyzing,
  currentStep,
}) => {
  const stages: Stage[] = [
    {
      name: 'Archaeological Retrieval',
      agent: 'Chronos (Historian)',
      status:
        currentStep > 0
          ? 'completed'
          : isAnalyzing && currentStep === 0
          ? 'running'
          : 'pending',
      detail: 'Traversed 48 days of Git history, RFC drafts, and architectural Slack threads.',
    },
    {
      name: 'Empirical Verification',
      agent: 'Veritas (Evidence Analyst)',
      status:
        currentStep > 1
          ? 'completed'
          : isAnalyzing && currentStep === 1
          ? 'running'
          : 'pending',
      detail: 'Verified HNSW vector throughput benchmarks against telemetry latency p99.',
    },
    {
      name: 'Contradiction Scanning',
      agent: 'Sentron (Risk Analyst)',
      status:
        currentStep > 2
          ? 'completed'
          : isAnalyzing && currentStep === 2
          ? 'running'
          : 'pending',
      detail: 'Scanned 6 post-mortem databases; flagged high-risk cursor lag regression.',
    },
    {
      name: 'Consensus Synthesis',
      agent: 'Athena (Strategist)',
      status:
        currentStep >= 3
          ? 'completed'
          : isAnalyzing && currentStep === 3
          ? 'running'
          : 'pending',
      detail: 'Synthesized trade-off matrix and formulated serverless hybrid topology.',
    },
  ];

  return (
    <section
      aria-label="Council inquest execution pipeline"
      className="arcade-well p-4 space-y-3 font-body text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-rule">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-black text-ink">
            Council inquest pipeline
          </h2>
        </div>
        <span
          role="status"
          className={`text-xs font-bold num px-2 py-0.5 rounded-none border ${
            isAnalyzing
              ? 'bg-paper border-accent text-accent'
              : 'bg-paper border-accent-2 text-accent-2'
          }`}
        >
          {isAnalyzing
            ? `Executing phase 0${currentStep + 1} of 04`
            : 'Inquest deliberation complete'}
        </span>
      </div>

      <div className="arcade-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {stages.map((stage, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-none border-2 space-y-1.5 [transition:background-color_var(--dur-std)_var(--ease-arcade),border-color_var(--dur-std)_var(--ease-arcade),box-shadow_var(--dur-std)_var(--ease-arcade)] ${
              stage.status === 'completed'
                ? 'bg-paper border-accent-2 text-ink'
                : stage.status === 'running'
                ? 'bg-paper-3 border-accent text-ink shadow-[4px_4px_0_var(--color-accent-2)]'
                : 'bg-paper border-rule text-muted opacity-70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold num text-muted">Phase 0{idx + 1}</span>
              {stage.status === 'completed' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-accent-2 shrink-0" aria-hidden="true" />
              ) : stage.status === 'running' ? (
                <Loader2 className="h-3.5 w-3.5 text-accent animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
              )}
            </div>
            <p className="font-black text-ink text-sm leading-snug">{stage.name}</p>
            <p className="text-xs font-bold text-accent">{stage.agent}</p>
            <p className="text-xs text-ink-2 leading-relaxed">{stage.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
