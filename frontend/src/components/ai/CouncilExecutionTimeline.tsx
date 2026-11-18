'use client';

import React from 'react';
import { CheckCircle2, Clock } from 'lucide-react';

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
    <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-[#273249]">
        <span className="font-mono text-xs uppercase tracking-wider text-slate-300 font-bold">
          Council Deliberation Pipeline
        </span>
        <span className="font-mono text-[11px] text-cyan-400">
          {isAnalyzing ? `Executing Phase ${currentStep + 1} of 4...` : 'Deliberation Complete'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {stages.map((stage, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-lg border text-xs space-y-1.5 transition-all ${
              stage.status === 'completed'
                ? 'bg-emerald-950/20 border-emerald-800/50 text-emerald-300'
                : stage.status === 'running'
                ? 'bg-cyan-950/30 border-cyan-500/80 text-cyan-300 animate-pulse'
                : 'bg-[#0D1222] border-[#273249] text-slate-400 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold">Stage 0{idx + 1}</span>
              {stage.status === 'completed' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : stage.status === 'running' ? (
                <span className="h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-slate-500" />
              )}
            </div>
            <p className="font-semibold text-slate-100">{stage.name}</p>
            <p className="text-[10px] font-mono text-slate-300">{stage.agent}</p>
            <p className="text-[11px] text-slate-400 line-clamp-2">{stage.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
