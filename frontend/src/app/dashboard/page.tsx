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
      <div className="space-y-6">
        {/* Demonstration Mode Banner */}
        <DemoDataBanner message="Showing enterprise archaeological scenario metrics across 4 active workspaces. Live event listeners activate in Phase 3." />

        {/* Dashboard Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Good morning, <span className="text-cyan-400">Alex Rivera</span>
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Understand the decisions shaping your projects and excavate empirical rationale.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Project Selector */}
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#11182A] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="all">All Projects (4)</option>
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
              className="px-3 py-2 rounded-xl bg-[#11182A] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last Quarter</option>
              <option value="all">All Time History</option>
            </select>

            {/* Create Decision Button */}
            <Button
              variant="cyan"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Record Decision
            </Button>
          </div>
        </div>

        {/* 6 Core Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <MetricCard
            title="Total Decisions"
            value={totalDecisionsCount.toString()}
            change="+12% mo"
            changeType="positive"
            subtitle={`Across ${projectStats.total} workspaces`}
            icon={<GitPullRequestDraft className="h-4 w-4" />}
            accentColor="violet"
          />
          <MetricCard
            title="Pending Reviews"
            value={pendingReviewsCount.toString()}
            change="Awaiting council"
            changeType="neutral"
            subtitle="Avg 2.8 days in flight"
            icon={<Clock className="h-4 w-4" />}
            accentColor="amber"
          />
          <MetricCard
            title="Active Assumptions"
            value={activeAssumptionsCount.toString()}
            change="Under telemetry"
            changeType="neutral"
            subtitle="Under telemetry watch"
            icon={<HelpCircle className="h-4 w-4" />}
            accentColor="cyan"
          />
          <MetricCard
            title="Contradictions"
            value={contradictionsCount.toString()}
            change={contradictionsCount > 0 ? 'Critical' : 'None'}
            changeType={contradictionsCount > 0 ? 'negative' : 'positive'}
            subtitle={contradictionsCount > 0 ? 'DEC-112 vs RCA EV-4' : 'Zero conflicts'}
            icon={<AlertOctagon className="h-4 w-4" />}
            accentColor="rose"
          />
          <MetricCard
            title="Evidence Coverage"
            value={`${evidenceStats.coveragePct}%`}
            change="+4.2%"
            changeType="positive"
            subtitle={`${evidenceStats.verified} verified artifacts`}
            icon={<ShieldCheck className="h-4 w-4" />}
            accentColor="emerald"
          />
          <MetricCard
            title="Realized Outcomes"
            value={realizedOutcomesCount.toString()}
            change="100% SLA"
            changeType="positive"
            subtitle="$142k verified savings"
            icon={<CheckCircle className="h-4 w-4" />}
            accentColor="emerald"
          />
        </div>

        {/* Charts Section: Decision Velocity & Status Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <DecisionActivityTimeline />
          </div>
          <div>
            <StatusDistributionChart />
          </div>
        </div>

        {/* Section: Recent Decisions & Risk Watch */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <RecentDecisionsTable />
          </div>
          <div>
            <RiskOverviewCard />
          </div>
        </div>

        {/* Section: Evidence Verification & AI Council Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <EvidenceCoverageChart />
          <CouncilActivityFeed />
        </div>
      </div>

      {/* Create Decision Modal */}
      <CreateDecisionModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={handleDecisionCreated}
      />
    </AppLayout>
  );
}
