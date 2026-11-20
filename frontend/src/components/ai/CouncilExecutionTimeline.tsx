'use client';

import React from 'react';
import { CheckCircle2, Clock, Activity } from 'lucide-react';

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
      status: currentStep > 0 ? 'completed' : isAnalyzing && currentStep === 0 ? 'running' : 'pending',
      detail: 'Traversed 48 days of Git history, RFC drafts, and architectural Slack threads.',
    },
    {
      name: 'Empirical Verification',
      agent: 'Veritas (Evidence Analyst)',
      status: currentStep > 1 ? 'completed' : isAnalyzing && currentStep === 1 ? 'running' : 'pending',
      detail: 'Verified HNSW vector throughput benchmarks against telemetry latency p99.',
    },
    {
      name: 'Contradiction Scanning',
      agent: 'Sentron (Risk Analyst)',
      status: currentStep > 2 ? 'completed' : isAnalyzing && currentStep === 2 ? 'running' : 'pending',
      detail: 'Scanned 6 post-mortem databases; flagged high-risk cursor lag regression.',
    },
    {
      name: 'Consensus Synthesis',
      agent: 'Athena (Strategist)',
      status: currentStep >= 3 ? 'completed' : isAnalyzing && currentStep === 3 ? 'running' : 'pending',
      detail: 'Synthesized trade-off matrix and formulated serverless hybrid topology.',
    },
  ];

  return (
    <div className="p-3.5 rounded-[4px] bg-[#131720] border border-[#262F3E] space-y-2.5 font-mono text-xs">
      <div className="flex items-center justify-between pb-2 border-b border-[#262F3E]">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-amber-400" />
          <span className="uppercase tracking-wider text-slate-200 font-bold text-xs">
            Council Inquest Pipeline
          </span>
        </div>
        <span className="text-[10px] text-amber-400 font-bold">
          {isAnalyzing ? `EXECUTING PHASE 0${currentStep + 1} OF 04...` : 'INQUEST DELIBERATION COMPLETE'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {stages.map((stage, idx) => (
          <div
            key={idx}
            className={`p-2.5 rounded-[2px] border text-xs space-y-1 transition-colors ${
              stage.status === 'completed'
                ? 'bg-emerald-950/20 border-emerald-800/60 text-emerald-300'
                : stage.status === 'running'
                ? 'bg-amber-950/30 border-amber-500 text-amber-300 animate-pulse'
                : 'bg-[#161B26] border-[#262F3E] text-slate-400 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] uppercase font-bold text-slate-400">Phase 0{idx + 1}</span>
              {stage.status === 'completed' ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
              ) : stage.status === 'running' ? (
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
              ) : (
                <Clock className="h-3 w-3 text-slate-500" />
              )}
            </div>
            <p className="font-bold text-slate-100 font-sans text-xs">{stage.name}</p>
            <p className="text-[10px] text-amber-400/90">{stage.agent}</p>
            <p className="text-[10px] text-slate-300 line-clamp-2 leading-relaxed">{stage.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
