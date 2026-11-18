'use client';

import React, { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { DecisionActivityTimeline } from '@/components/dashboard/DecisionActivityTimeline';
import { StatusDistributionChart } from '@/components/dashboard/StatusDistributionChart';
import { EvidenceCoverageChart } from '@/components/dashboard/EvidenceCoverageChart';
import { CategoryBarChart } from '@/components/analytics/CategoryBarChart';
import { RiskDistributionChart } from '@/components/analytics/RiskDistributionChart';
import { Button } from '@/components/common/Button';
import { getDecisionStats, getEvidenceStats } from '@/data/mockData';
import { fetchProjects, fetchProjectAnalytics } from '@/services/api';
import {
  BarChart3,
  Download,
  Clock,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState('6m');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [liveAnalytics, setLiveAnalytics] = useState<any | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadAnalytics() {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const analytics = await fetchProjectAnalytics(projects[0].id);
          if (isMounted && analytics) {
            setLiveAnalytics(analytics);
          }
        }
      } catch {
        // Fallback to local demo calculations
      }
    }
    loadAnalytics();
    return () => {
      isMounted = false;
    };
  }, []);

  const decStats = liveAnalytics?.summary
    ? {
        total: liveAnalytics.summary.totalDecisions,
        approved: liveAnalytics.summary.approvedDecisions,
        underReview: liveAnalytics.summary.underReviewDecisions,
        contested: liveAnalytics.summary.contestedDecisions,
        draft: liveAnalytics.summary.draftDecisions,
        totalAssumptions: liveAnalytics.summary.totalAssumptions,
        realizedOutcomes: liveAnalytics.summary.realizedOutcomes,
        avgRiskScore: liveAnalytics.summary.avgRiskScore,
      }
    : getDecisionStats();

  const evStats = liveAnalytics?.summary
    ? {
        coveragePct: liveAnalytics.summary.evidenceCoveragePct,
        verifiedCount: liveAnalytics.evidenceMetrics?.verificationStatus?.verified || 0,
        totalArtifacts: liveAnalytics.evidenceMetrics?.totalDocuments || 0,
        unverifiedCount:
          (liveAnalytics.evidenceMetrics?.verificationStatus?.pending_analysis || 0) +
          (liveAnalytics.evidenceMetrics?.verificationStatus?.unverified || 0),
        contradictedCount: liveAnalytics.evidenceMetrics?.verificationStatus?.contradicted || 0,
      }
    : getEvidenceStats();

  const handleExport = (format: string) => {
    setExportNotice(`Exported analytical dataset as ${format.toUpperCase()} (sample demonstration data).`);
    setTimeout(() => setExportNotice(null), 4000);
  };

  const isLive = Boolean(liveAnalytics?.summary);

  return (
    <AppLayout>
      <div className="space-y-6">
        {isLive ? (
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs shadow-sm font-mono">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span><strong>LIVE TELEMETRY:</strong> Aggregating live decision metrics from PostgreSQL and evidence from MongoDB.</span>
          </div>
        ) : (
          <DemoDataBanner message="Sample Analytical Dataset: Live API offline or unauthenticated. Displaying reference analytical projections." />
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-950/60 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">
                Architectural Analytics
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Quantitative insights into decision velocity, evidence coverage, risk concentration, and review turnaround times.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#11182A] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="1m">Last Month</option>
              <option value="3m">Last Quarter</option>
              <option value="6m">Last 6 Months</option>
              <option value="1y">Last Year</option>
            </select>

            <Button
              variant="outline"
              size="sm"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => handleExport('csv')}
            >
              Export CSV
            </Button>
            <Button
              variant="cyan"
              size="sm"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => handleExport('pdf')}
            >
              Export PDF
            </Button>
          </div>
        </div>

        {exportNotice && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 font-mono text-xs">
            {exportNotice}
          </div>
        )}

        {/* Metric Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Total Decision Portfolio"
            value={decStats.total.toString()}
            change="+24% YoY"
            changeType="positive"
            subtitle={`${evStats.coveragePct}% with empirical proof`}
            icon={<TrendingUp className="h-4 w-4" />}
            accentColor="violet"
          />
          <MetricCard
            title="Review Turnaround"
            value="2.8 Days"
            change="-1.2 days"
            changeType="positive"
            subtitle="Median council turnaround"
            icon={<Clock className="h-4 w-4" />}
            accentColor="cyan"
          />
          <MetricCard
            title="Average Risk Rating"
            value={`${decStats.avgRiskScore} / 100`}
            change="Low-Moderate"
            changeType="positive"
            subtitle="Calculated composite risk"
            icon={<ShieldCheck className="h-4 w-4" />}
            accentColor="emerald"
          />
          <MetricCard
            title="Untested Assumptions"
            value={`${decStats.totalAssumptions} Items`}
            change="Under telemetry"
            changeType="neutral"
            subtitle="Automated monitor alerts"
            icon={<AlertTriangle className="h-4 w-4" />}
            accentColor="amber"
          />
        </div>

        {/* Trend & Status Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <DecisionActivityTimeline />
          </div>
          <div>
            <StatusDistributionChart />
          </div>
        </div>

        {/* Category & Risk Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CategoryBarChart />
          <RiskDistributionChart />
        </div>

        {/* Evidence Verification Breakdown */}
        <div>
          <EvidenceCoverageChart />
        </div>
      </div>
    </AppLayout>
  );
}
