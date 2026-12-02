'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { RevisionComparisonView } from '@/components/timemachine/RevisionComparisonView';

export default function TimeMachinePage() {
  return (
    <AppLayout>
      <div className="space-y-5 font-body">
        <DemoDataBanner message="Decision Time Machine exploring immutable stratigraphic revisions. Database audit log playback active." />

        {/* Arcade Time Machine Masthead */}
        <section
          aria-labelledby="time-machine-heading"
          className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <h1
              id="time-machine-heading"
              className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
            >
              Time Machine
            </h1>
            <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
              Excavate architectural revisions, inspect historical strata, and analyze natural language rationale evolution.
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-3 text-xs shrink-0 self-start sm:self-auto">
            <span className="font-mono font-bold text-accent bg-paper px-2.5 py-1 rounded-none border border-accent">
              DEC-104
            </span>
            <span className="text-ink-2 font-bold border-l border-rule pl-3 num">
              4 historical strata
            </span>
          </div>
        </section>

        {/* Revision Comparison Workbench */}
        <RevisionComparisonView />
      </div>
    </AppLayout>
  );
}
