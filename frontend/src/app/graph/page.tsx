'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { GraphCanvas } from '@/components/graph/GraphCanvas';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';

export default function GraphExplorerPage() {
  return (
    <AppLayout>
      <div className="space-y-5 font-body">
        <DemoDataBanner message="Visualizing multi-dimensional causal graph relationships across decisions, evidence, and risks. Graph database lineage hooks active." />

        {/* Arcade Graph Masthead */}
        <section
          aria-labelledby="graph-heading"
          className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <h1
              id="graph-heading"
              className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
            >
              Causal Lineage
            </h1>
            <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
              Explore interconnected causality, empirical proof anchors, and downstream failure propagation.
            </p>
          </div>

          <div
            role="status"
            className="relative z-10 flex items-center gap-2 text-xs font-bold text-accent-2 bg-paper px-3 py-1.5 min-h-[36px] rounded-none border-2 border-rule shrink-0 self-start sm:self-auto"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-none bg-accent-2" />
            <span>Interactive visualizer ready</span>
          </div>
        </section>

        {/* Graph Canvas Workbench */}
        <GraphCanvas />

        {/* Forensic Analytical Notes Strip (Single Divided Well, Zero Nested Cards) */}
        <section
          aria-label="Causal graph exploration notes"
          className="arcade-well grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-rule text-xs"
        >
          <div className="p-4 space-y-1.5 border-t-4 border-t-accent">
            <h2 className="text-sm font-black text-accent">
              1. Causality traversal &amp; precedents
            </h2>
            <p className="text-xs text-ink-2 leading-relaxed">
              Select any node to trace upstream dependencies, supporting evidence exhibits, and downstream consequence cascades in real time.
            </p>
          </div>

          <div className="p-4 space-y-1.5 border-t-4 border-t-crt-r">
            <h2 className="text-sm font-black text-crt-r">
              2. Contradiction &amp; regression detection
            </h2>
            <p className="text-xs text-ink-2 leading-relaxed">
              Dashed crimson relationship vectors highlight decisions conflicting with historical post-mortems or unverified axioms.
            </p>
          </div>

          <div className="p-4 space-y-1.5 border-t-4 border-t-crt-c">
            <h2 className="text-sm font-black text-crt-c">
              3. Blast radius depth controls
            </h2>
            <p className="text-xs text-ink-2 leading-relaxed">
              Adjust the blast depth slider (1–6 hops) to highlight the maximum systemic surface area affected by a proposed architectural change.
            </p>
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
