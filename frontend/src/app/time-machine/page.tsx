'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { RevisionComparisonView } from '@/components/timemachine/RevisionComparisonView';
import { History } from 'lucide-react';

export default function TimeMachinePage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <DemoDataBanner message="Decision Time Machine interface exploring immutable revision history. Real Git commit and database audit playback activate in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-950/60 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
                <History className="h-4 w-4" />
              </div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">
                Decision Time Machine
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Rewind architectural choices, examine historical drafts, and analyze how rationale evolved over time.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
            <span className="text-cyan-400 font-bold">DEC-104</span>
            <span>&bull;</span>
            <span className="text-slate-400">4 Revisions Tracked</span>
          </div>
        </div>

        {/* Revision Comparison Matrix */}
        <RevisionComparisonView />
      </div>
    </AppLayout>
  );
}
