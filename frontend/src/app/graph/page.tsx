'use client';

import React from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { GraphCanvas } from '@/components/graph/GraphCanvas';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Network } from 'lucide-react';

export default function GraphExplorerPage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <DemoDataBanner message="Visualizing multi-dimensional causal graph relationships across decisions, evidence, and risks. Prepared for backend graph database integration in later phases." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-950/60 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
                <Network className="h-4 w-4" />
              </div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">
                Decision Relationship Graph Explorer
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Explore interconnected causality, evidence provenance, and downstream consequence blast radius.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 bg-[#11182A] px-3.5 py-1.5 rounded-xl border border-[#273249]">
            <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            <span>Interactive Visualizer Ready</span>
          </div>
        </div>

        {/* Graph Canvas */}
        <GraphCanvas />

        {/* Helpful Explanation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-1.5">
            <span className="font-mono text-cyan-400 uppercase text-[10px] font-bold block">
              1. Causality Traversal
            </span>
            <p className="text-slate-300 leading-relaxed">
              Click any node to trace upstream dependencies, supporting evidence artifacts, or downstream outcomes in real time.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-1.5">
            <span className="font-mono text-rose-400 uppercase text-[10px] font-bold block">
              2. Contradiction Detection
            </span>
            <p className="text-slate-300 leading-relaxed">
              Dashed red relationship vectors indicate an architectural regression conflicting with historical post-mortems.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-1.5">
            <span className="font-mono text-violet-400 uppercase text-[10px] font-bold block">
              3. Pan & Zoom Controls
            </span>
            <p className="text-slate-300 leading-relaxed">
              Click and drag canvas to pan across large architectural clusters. Use top controls or mouse scroll to zoom.
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
