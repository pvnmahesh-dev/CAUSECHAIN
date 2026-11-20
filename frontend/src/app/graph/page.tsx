'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { GraphCanvas } from '@/components/graph/GraphCanvas';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Network, Activity, Sliders, ShieldAlert } from 'lucide-react';

export default function GraphExplorerPage() {
  return (
    <AppLayout>
      <div className="space-y-4 font-mono">
        <DemoDataBanner message="Visualizing multi-dimensional causal graph relationships across decisions, evidence, and risks. Graph database lineage hooks active." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#262F3E]">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-[2px] bg-blue-500 text-white flex items-center justify-center font-bold text-xs">
                <Network className="h-3.5 w-3.5" />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight font-sans">
                Causal Lineage &amp; Blast Radius Workbench
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Explore interconnected causality, empirical proof anchors, and downstream failure propagation.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-amber-400 bg-[#131720] px-3 py-1 rounded-[3px] border border-[#262F3E]">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
            <span>Interactive Lineage Visualizer Ready</span>
          </div>
        </div>

        {/* Graph Canvas */}
        <GraphCanvas />

        {/* Forensic Analytical Notes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-[3px] bg-[#131720] border border-[#262F3E] space-y-1">
            <span className="text-amber-400 uppercase text-[10px] font-bold block">
              1. Causality Traversal &amp; Precedents
            </span>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Click any node to trace upstream dependencies, supporting evidence exhibits, and downstream consequence cascades in real time.
            </p>
          </div>

          <div className="p-3 rounded-[3px] bg-[#131720] border border-[#262F3E] space-y-1">
            <span className="text-rose-400 uppercase text-[10px] font-bold block">
              2. Contradiction &amp; Regression Detection
            </span>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Dashed crimson relationship vectors highlight decisions conflicting with historical post-mortems or unverified axioms.
            </p>
          </div>

          <div className="p-3 rounded-[3px] bg-[#131720] border border-[#262F3E] space-y-1">
            <span className="text-blue-400 uppercase text-[10px] font-bold block">
              3. Blast Radius Depth Controls
            </span>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Adjust the Blast Depth slider (1–6 hops) to highlight the maximum systemic surface area affected by a proposed architectural change.
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
