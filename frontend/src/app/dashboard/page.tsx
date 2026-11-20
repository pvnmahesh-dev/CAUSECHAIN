'use client';

import React, { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { DecisionActivityTimeline } from '@/components/dashboard/DecisionActivityTimeline';
import { StatusDistributionChart } from '@/components/dashboard/StatusDistributionChart';
import { EvidenceCoverageChart } from '@/components/dashboard/EvidenceCoverageChart';
import { RecentDecisionsTable } from '@/components/dashboard/RecentDecisionsTable';
import { CouncilActivityFeed } from '@/components/dashboard/CouncilActivityFeed';
import { RiskOverviewCard } from '@/components/dashboard/RiskOverviewCard';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { CreateDecisionModal } from '@/components/decisions/CreateDecisionModal';
import { DEMO_PROJECTS, DEMO_DECISIONS, getEvidenceStats, getProjectStats } from '@/data/mockData';
import { Decision } from '@/types';
import {
  GitPullRequestDraft,
  Clock,
  HelpCircle,
  AlertOctagon,
  ShieldCheck,
  CheckCircle,
  Plus,
  Activity,
  Layers,
} from 'lucide-react';

export default function DashboardPage() {
  const [selectedProject, setSelectedProject] = useState('all');
  const [dateRange, setDateRange] = useState('30d');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [decisions, setDecisions] = useState<Decision[]>(DEMO_DECISIONS);

  const evidenceStats = getEvidenceStats();
  const projectStats = getProjectStats();

  const totalDecisionsCount = decisions.length;
  const pendingReviewsCount = decisions.filter(
    (d) => d.status === 'under-review' || d.status === 'review'
  ).length;
  const activeAssumptionsCount = decisions.reduce(
    (acc, d) => acc + (d.assumptions?.length || 0),
    0
  );
  const contradictionsCount = decisions.filter((d) => d.status === 'contested').length;
  const realizedOutcomesCount = decisions.filter((d) => Boolean(d.actualOutcome)).length;

  const handleDecisionCreated = (newDec: Decision) => {
    setDecisions([newDec, ...decisions]);
  };

  return (
    <AppLayout>
      <div className="space-y-4 font-mono">
        {/* Forensic Inquest Alert Triage Banner */}
        <div className="p-3 rounded-[2px] bg-[#12161F] border border-[#1E2638] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <span className="text-slate-200">
              <strong className="text-rose-400 uppercase">[INQUEST ADVISORY]:</strong>{' '}
              {contradictionsCount} active contradiction requires architectural triage. 5 untested axioms approaching review threshold.
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Project Context Selector */}
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="px-2 py-1 rounded-[2px] bg-[#0E1118] border border-[#1E2638] text-slate-200 text-xs focus:outline-none focus:border-amber-400 font-mono"
            >
              <option value="all">All Workspaces (4)</option>
              {DEMO_PROJECTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Date Range Selector */}
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="px-2 py-1 rounded-[2px] bg-[#0E1118] border border-[#1E2638] text-slate-200 text-xs focus:outline-none focus:border-amber-400 font-mono"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last Quarter</option>
              <option value="all">All Historical Records</option>
            </select>

            <Button
              variant="ochre"
              size="sm"
              icon={<Plus className="h-3 w-3" />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Draft ADR
            </Button>
          </div>
        </div>

        {/* 3 Strategic Investigative Vectors (Replacing Generic KPI Card Grids) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Vector 1: Contradictions & Fault Lines */}
          <div className="p-4 rounded-[2px] bg-[#12161F] border border-rose-900/60 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-rose-400 font-bold uppercase tracking-wider">
                  [ VECTOR 01 // CONTRADICTION EXPOSURE ]
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] bg-rose-950/60 text-rose-300 border border-rose-800/80 text-[10px] font-bold">
                  {contradictionsCount > 0 ? `${contradictionsCount} CRITICAL FAULT` : 'ZERO FAULTS'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-white uppercase tracking-tight">
                Architectural Fault Lines
              </h3>
              <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                {contradictionsCount > 0
                  ? 'Decisions exhibiting conflicting assumptions or regressing historical incident post-mortems.'
                  : 'All active decisions are causally aligned with zero detected structural contradictions.'}
              </p>
            </div>

            <div className="pt-3 border-t border-[#1E2638] flex items-center justify-between text-xs">
              <span className="text-[11px] font-mono text-slate-400">
                Blast Index: <strong className="text-rose-400 font-bold">HIGH (5 Hops)</strong>
              </span>
              <a
                href="/ai-council"
                className="text-amber-400 hover:text-amber-300 font-bold text-[11px] underline"
              >
                [ CROSS-EXAMINE ]
              </a>
            </div>
          </div>

          {/* Vector 2: Evidentiary Grounding & Proof */}
          <div className="p-4 rounded-[2px] bg-[#12161F] border border-emerald-900/60 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider">
                  [ VECTOR 02 // EMPIRICAL GROUNDING ]
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] bg-emerald-950/60 text-emerald-300 border border-emerald-800/80 text-[10px] font-bold">
                  {evidenceStats.coveragePct}% CORROBORATED
                </span>
              </div>
              <h3 className="text-sm font-bold text-white uppercase tracking-tight">
                Chain of Custody Proof
              </h3>
              <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                {evidenceStats.verified} exhibits cryptographically validated via SHA-256 pre-hashes against PostgreSQL decisions.
              </p>
            </div>

            <div className="pt-3 border-t border-[#1E2638] flex items-center justify-between text-xs">
              <span className="text-[11px] font-mono text-slate-400">
                Vault Exhibits: <strong className="text-emerald-400 font-bold">{evidenceStats.total} Artifacts</strong>
              </span>
              <a
                href="/evidence"
                className="text-amber-400 hover:text-amber-300 font-bold text-[11px] underline"
              >
                [ VIEW EXHIBITS ]
              </a>
            </div>
          </div>

          {/* Vector 3: Axiomatic Assumption Longevity */}
          <div className="p-4 rounded-[2px] bg-[#12161F] border border-amber-900/60 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                  [ VECTOR 03 // AXIOMATIC DRIFT ]
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] bg-amber-950/60 text-amber-300 border border-amber-800/80 text-[10px] font-bold">
                  {activeAssumptionsCount} ACTIVE AXIOMS
                </span>
              </div>
              <h3 className="text-sm font-bold text-white uppercase tracking-tight">
                Axiomatic Assumption Watch
              </h3>
              <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                Hypotheses awaiting empirical production telemetry validation before permanent consensus endorsement.
              </p>
            </div>

            <div className="pt-3 border-t border-[#1E2638] flex items-center justify-between text-xs">
              <span className="text-[11px] font-mono text-slate-400">
                Aging Threshold: <strong className="text-amber-400 font-bold">5 Items &gt;60d</strong>
              </span>
              <a
                href="/decisions"
                className="text-amber-400 hover:text-amber-300 font-bold text-[11px] underline"
              >
                [ AUDIT AXIOMS ]
              </a>
            </div>
          </div>
        </div>

        {/* Main Forensic Case Board Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column (7 Cols on lg): Chronological Docket Stream & Causal Velocity */}
          <div className="lg:col-span-7 space-y-4">
            <RecentDecisionsTable />
            <DecisionActivityTimeline />
          </div>

          {/* Right Column (5 Cols on lg): Contradiction Radar, Status Spectrum & Council Stream */}
          <div className="lg:col-span-5 space-y-4">
            <RiskOverviewCard />
            <StatusDistributionChart />
            <CouncilActivityFeed />
          </div>
        </div>

        {/* Create Decision Modal */}
        <CreateDecisionModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onCreated={handleDecisionCreated}
        />
      </div>
    </AppLayout>
  );
}
