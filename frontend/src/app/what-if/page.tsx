'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { ScenarioComparisonMatrix } from '@/components/whatif/ScenarioComparisonMatrix';
import { GitFork, Activity } from 'lucide-react';

export default function WhatIfLabPage() {
  return (
    <AppLayout>
      <div className="space-y-5 font-mono">
        {/* Archival Simulation Telemetry Banner */}
        <div className="p-3 rounded-[2px] border border-amber-500/30 bg-amber-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-300">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <span>
              <strong>COUNTERFACTUAL SIMULATION ENGINE:</strong> Simulating hypothetical architectural branches and downstream causal divergence.
            </span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            [ MONTE CARLO DELTA v2.4 ]
          </span>
        </div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[2px] bg-[#131720] border border-[#262F3E]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 flex items-center justify-center shrink-0">
              <GitFork className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight uppercase">
                  What-If Counterfactual Lab
                </h1>
                <span className="text-[10px] font-mono font-bold text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-[2px] bg-amber-950/20">
                  SCENARIO SANDBOX
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                Counterfactual Simulation Engine Exploring Alternative Decision Trajectories, Divergence Points &amp; Friction Deltas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 bg-[#0D0F14] px-3 py-1.5 rounded-[2px] border border-[#262F3E]">
            <Activity className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
            <span>[ SIMULATOR: READY ]</span>
          </div>
        </div>

        {/* Comparison Matrix & Interactive Branching */}
        <ScenarioComparisonMatrix />
      </div>
    </AppLayout>
  );
}

