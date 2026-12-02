'use client';

import React, { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DecisionActivityTimeline } from '@/components/dashboard/DecisionActivityTimeline';
import { StatusDistributionChart } from '@/components/dashboard/StatusDistributionChart';
import { RecentDecisionsTable } from '@/components/dashboard/RecentDecisionsTable';
import { CouncilActivityFeed } from '@/components/dashboard/CouncilActivityFeed';
import { RiskOverviewCard } from '@/components/dashboard/RiskOverviewCard';
import { Button } from '@/components/common/Button';
import { CreateDecisionModal } from '@/components/decisions/CreateDecisionModal';
import { DEMO_PROJECTS, DEMO_DECISIONS, getEvidenceStats } from '@/data/mockData';
import { Decision } from '@/types';
import { Plus } from 'lucide-react';

export default function DashboardPage() {
  const [selectedProject, setSelectedProject] = useState('all');
  const [dateRange, setDateRange] = useState('30d');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [decisions, setDecisions] = useState<Decision[]>(DEMO_DECISIONS);

  const evidenceStats = getEvidenceStats();

  const activeAssumptionsCount = decisions.reduce(
    (acc, d) => acc + (d.assumptions?.length || 0),
    0
  );
  const contradictionsCount = decisions.filter((d) => d.status === 'contested').length;

  const handleDecisionCreated = (newDec: Decision) => {
    setDecisions([newDec, ...decisions]);
  };

  return (
    <AppLayout>
      <div className="space-y-6 font-body">
        {/* Arcade Command Header & Context Controls */}
        <div className="arcade-well arcade-crt-grille p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative z-10 min-w-0 space-y-1">
            <h1 className="arcade-rgb-split text-2xl sm:text-3xl text-ink">
              Inquest Case Board
            </h1>
            <p className="text-sm text-ink-2">
              Active triage, empirical corroboration, and architectural fault lines.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Project Context Selector */}
            <label htmlFor="dashboard-project-filter" className="visually-hidden">
              Filter by workspace
            </label>
            <select
              id="dashboard-project-filter"
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="arcade-input min-h-[36px] px-3 py-1.5 text-xs font-bold text-ink"
            >
              <option value="all">All Workspaces ({DEMO_PROJECTS.length})</option>
              {DEMO_PROJECTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Date Range Selector */}
            <label htmlFor="dashboard-date-filter" className="visually-hidden">
              Filter by date range
            </label>
            <select
              id="dashboard-date-filter"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="arcade-input min-h-[36px] px-3 py-1.5 text-xs font-bold text-ink"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last Quarter</option>
              <option value="all">All Historical Records</option>
            </select>

            <Button
              variant="ochre"
              size="sm"
              className="min-h-[36px]"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Draft ADR
            </Button>
          </div>
        </div>

        {/* Forensic Inquest Alert Triage Banner */}
        <div
          role="status"
          className={`p-3.5 rounded-card bg-paper-2 border-2 border-rule border-l-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
            contradictionsCount > 0 ? 'border-l-crt-r' : 'border-l-accent-2'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-none shrink-0 ${
                contradictionsCount > 0 ? 'bg-crt-r' : 'bg-accent-2'
              }`}
            />
            <span className="text-ink-2">
              <strong className={contradictionsCount > 0 ? 'text-crt-r font-bold' : 'text-accent-2 font-bold'}>
                Inquest advisory:
              </strong>{' '}
              {contradictionsCount} active contradiction requires architectural triage. 5 untested axioms approaching review threshold.
            </span>
          </div>
          <span className="text-xs font-bold text-muted num shrink-0">
            {decisions.length} records indexed
          </span>
        </div>

        {/* 3 Strategic Investigative Vectors — Arcade Score-Line Strip */}
        <section
          aria-label="Strategic investigative vectors"
          className="arcade-stagger arcade-enter grid grid-cols-1 md:grid-cols-3 divide-y-2 md:divide-y-0 md:divide-x-2 divide-rule bg-paper-2 border-2 border-rule rounded-card overflow-hidden"
        >
          {/* Vector 1: Contradictions & Fault Lines */}
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 border-t-4 border-t-crt-r">
            <div className="space-y-2">
              <div className="flex items-baseline gap-2.5">
                <span className="arcade-figure text-[40px] sm:text-[44px] text-crt-r">
                  {contradictionsCount}
                </span>
                <span className="text-xs font-bold text-ink-2">
                  {contradictionsCount === 1 ? 'critical fault' : 'critical faults'}
                </span>
              </div>
              <h2 className="text-base font-black text-ink">
                Architectural fault lines
              </h2>
              <p className="text-xs text-ink-2 leading-relaxed">
                {contradictionsCount > 0
                  ? 'Decisions exhibiting conflicting assumptions or regressing historical incident post-mortems.'
                  : 'All active decisions are causally aligned with zero detected structural contradictions.'}
              </p>
            </div>

            <div className="pt-3 border-t border-rule flex items-center justify-between gap-2 text-xs">
              <span className="text-muted num">
                Blast index: <strong className="text-crt-r font-bold">High (5 hops)</strong>
              </span>
              <a
                href="/ai-council"
                className="text-accent-2 hover:text-accent font-bold underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
              >
                Cross-examine
              </a>
            </div>
          </div>

          {/* Vector 2: Evidentiary Grounding & Proof */}
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 border-t-4 border-t-accent-2">
            <div className="space-y-2">
              <div className="flex items-baseline gap-2.5">
                <span className="arcade-figure text-[40px] sm:text-[44px] text-accent-2">
                  {evidenceStats.coveragePct}%
                </span>
                <span className="text-xs font-bold text-ink-2">corroborated</span>
              </div>
              <h2 className="text-base font-black text-ink">
                Chain of custody proof
              </h2>
              <p className="text-xs text-ink-2 leading-relaxed">
                {evidenceStats.verified} exhibits cryptographically validated via SHA-256 pre-hashes against PostgreSQL decisions.
              </p>
            </div>

            <div className="pt-3 border-t border-rule flex items-center justify-between gap-2 text-xs">
              <span className="text-muted num">
                Vault exhibits: <strong className="text-accent-2 font-bold">{evidenceStats.total} artifacts</strong>
              </span>
              <a
                href="/evidence"
                className="text-accent-2 hover:text-accent font-bold underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
              >
                View exhibits
              </a>
            </div>
          </div>

          {/* Vector 3: Axiomatic Assumption Longevity */}
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 border-t-4 border-t-accent">
            <div className="space-y-2">
              <div className="flex items-baseline gap-2.5">
                <span className="arcade-figure text-[40px] sm:text-[44px] text-accent">
                  {activeAssumptionsCount}
                </span>
                <span className="text-xs font-bold text-ink-2">active axioms</span>
              </div>
              <h2 className="text-base font-black text-ink">
                Axiomatic assumption watch
              </h2>
              <p className="text-xs text-ink-2 leading-relaxed">
                Hypotheses awaiting empirical production telemetry validation before permanent consensus endorsement.
              </p>
            </div>

            <div className="pt-3 border-t border-rule flex items-center justify-between gap-2 text-xs">
              <span className="text-muted num">
                Aging: <strong className="text-accent font-bold">5 items &gt;60d</strong>
              </span>
              <a
                href="/decisions"
                className="text-accent-2 hover:text-accent font-bold underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
              >
                Audit axioms
              </a>
            </div>
          </div>
        </section>

        {/* Main Forensic Case Board Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (7 Cols on lg): Chronological Docket Stream & Causal Velocity */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <RecentDecisionsTable />
            <DecisionActivityTimeline />
          </div>

          {/* Right Column (5 Cols on lg): Contradiction Radar, Status Spectrum & Council Stream */}
          <div className="lg:col-span-5 space-y-5 min-w-0">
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
