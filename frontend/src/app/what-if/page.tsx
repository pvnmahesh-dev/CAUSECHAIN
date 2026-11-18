'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { ScenarioComparisonMatrix } from '@/components/whatif/ScenarioComparisonMatrix';
import { GitFork, Sparkles } from 'lucide-react';

export default function WhatIfLabPage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <DemoDataBanner message="What-If Counterfactual Lab simulating hypothetical architectural branches. Mathematical Monte Carlo simulation hooks activate in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-950/60 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
                <GitFork className="h-4 w-4" />
              </div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">What-If Lab</h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Counterfactual simulation engine exploring alternative decision paths, risk tradeoffs, and cost models.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 bg-[#11182A] px-3.5 py-1.5 rounded-xl border border-[#273249]">
            <Sparkles className="h-4 w-4" />
            <span>Counterfactual Simulator Ready</span>
          </div>
        </div>

        {/* Comparison Matrix & Interactive Branching */}
        <ScenarioComparisonMatrix />
      </div>
    </AppLayout>
  );
}

