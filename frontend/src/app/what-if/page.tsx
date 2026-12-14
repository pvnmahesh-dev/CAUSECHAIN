'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { ScenarioComparisonMatrix } from '@/components/whatif/ScenarioComparisonMatrix';
import { GitFork, Activity } from 'lucide-react';

export default function WhatIfPage() {
  return (
    <AppLayout>
      <div className="space-y-6 pb-8">
        {/* Archival Simulation Telemetry Banner */}
        <div className="bg-paper-3 border-2 border-rule px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-ink-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-2 h-2 bg-accent-2 border border-ink shrink-0" aria-hidden="true" />
            <span>
              Counterfactual simulation engine: Simulating hypothetical architectural branches and downstream causal divergence.
            </span>
          </div>
          <span className="text-ink-3">Monte Carlo delta v2.4</span>
        </div>

        {/* Masthead */}
        <header className="arcade-well arcade-crt-grille p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 bg-paper border border-ink px-2 py-0.5 text-[11px] font-mono font-bold text-ink">
                  <GitFork className="w-3.5 h-3.5 text-accent" />
                  Scenario sandbox
                </span>
                <span className="inline-flex items-center bg-paper-3 border border-rule px-2 py-0.5 text-[11px] font-mono text-ink-2">
                  Root DEC-104
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl text-ink arcade-rgb-split leading-none">
                What-If Lab
              </h1>
              <p className="text-sm text-ink-2 max-w-2xl">
                Counterfactual simulation engine exploring alternative decision trajectories, divergence points, and friction deltas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-paper border-2 border-ink font-mono text-xs font-bold text-accent-2 whitespace-nowrap">
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>Simulator ready</span>
              </div>
            </div>
          </div>
        </header>

        {/* Matrix Section */}
        <ScenarioComparisonMatrix />
      </div>
    </AppLayout>
  );
}
