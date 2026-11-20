'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { RevisionComparisonView } from '@/components/timemachine/RevisionComparisonView';
import { History, GitCommit, ShieldCheck } from 'lucide-react';

export default function TimeMachinePage() {
  return (
    <AppLayout>
      <div className="space-y-4 font-mono">
        <DemoDataBanner message="Decision Time Machine exploring immutable stratigraphic revisions. Database audit log playback active." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#262F3E]">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-[2px] bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">
                <History className="h-3.5 w-3.5" />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight font-sans">
                Stratigraphic Decision Time Machine
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Excavate architectural revisions, inspect historical strata, and analyze natural language rationale evolution.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="text-amber-400 font-bold">DEC-104</span>
            <span>&bull;</span>
            <span className="text-slate-400">4 Historical Strata</span>
          </div>
        </div>

        {/* Revision Comparison Workbench */}
        <RevisionComparisonView />
      </div>
    </AppLayout>
  );
}
