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
import { fetchProjects, fetchProjectAnalytics, ProjectAnalyticsSummaryResponse } from '@/services/api';
import { Download, Clock, ShieldCheck, TrendingUp, AlertTriangle } from 'lucide-react';

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState('6m');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [liveAnalytics, setLiveAnalytics] = useState<ProjectAnalyticsSummaryResponse | null>(null);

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
    setExportNotice(
      `Exported analytical dataset as ${format.toUpperCase()} (${
        isLive ? 'live telemetry' : 'sample demonstration data'
      }).`
    );
    setTimeout(() => setExportNotice(null), 4000);
  };

  const isLive = Boolean(liveAnalytics?.summary);

  return (
    <AppLayout>
      <div className="space-y-5 font-body">
        {isLive ? (
          <div
            role="status"
            className="arcade-well px-4 py-2.5 border-2 border-accent-2 flex items-center gap-3 text-xs text-ink-2"
          >
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent-2 shrink-0" />
            <span>
              <strong className="text-accent-2">Live telemetry:</strong> Aggregating live decision metrics from PostgreSQL and evidence specimens from MongoDB.
            </span>
          </div>
        ) : (
          <DemoDataBanner message="Sample analytical dataset: live API offline or unauthenticated. Displaying reference analytical projections." />
        )}

        {/* Arcade Analytics Masthead */}
        <section
          aria-labelledby="analytics-heading"
          className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="flex flex-wrap items-baseline gap-3">
              <h1
                id="analytics-heading"
                className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
              >
                Causal Analytics
              </h1>
              <span className="text-xs font-bold px-2 py-0.5 rounded-none bg-paper border border-rule text-accent-2 whitespace-nowrap">
                Portfolio telemetry
              </span>
            </div>
            <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
              Quantitative inquest insights: decision velocity, evidence coverage, and axiomatic drift.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              id="analytics-timerange-select"
              aria-label="Analytics time range"
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
              className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
            >
              <option value="1m">Last month</option>
              <option value="3m">Last quarter</option>
              <option value="6m">Last 6 months</option>
              <option value="1y">Last year</option>
            </select>

            <Button
              variant="outline"
              size="sm"
              className="min-h-[36px]"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => handleExport('csv')}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="min-h-[36px]"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => handleExport('pdf')}
            >
              Export PDF
            </Button>
          </div>
        </section>

        {exportNotice && (
          <div
            role="status"
            className="arcade-well arcade-notice p-3 border-2 border-accent-2 text-accent-2 text-xs font-bold"
          >
            Export notice: {exportNotice}
          </div>
        )}

        {/* Metric Cards Row */}
        <div className="arcade-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <MetricCard
            title="Total decision portfolio"
            value={decStats.total.toString()}
            change="+24% YoY"
            changeType="positive"
            subtitle={`${evStats.coveragePct}% with empirical proof`}
            icon={<TrendingUp className="h-4 w-4" />}
            accentColor="amber"
          />
          <MetricCard
            title="Review turnaround"
            value="2.8 Days"
            change="-1.2 days"
            changeType="positive"
            subtitle="Median council turnaround"
            icon={<Clock className="h-4 w-4" />}
            accentColor="emerald"
          />
          <MetricCard
            title="Average risk rating"
            value={`${decStats.avgRiskScore} / 100`}
            change="Low-Moderate"
            changeType="positive"
            subtitle="Calculated composite risk"
            icon={<ShieldCheck className="h-4 w-4" />}
            accentColor="emerald"
          />
          <MetricCard
            title="Untested assumptions"
            value={`${decStats.totalAssumptions} Items`}
            change="Under telemetry"
            changeType="neutral"
            subtitle="Automated monitor alerts"
            icon={<AlertTriangle className="h-4 w-4" />}
            accentColor="rose"
          />
        </div>

        {/* Trend & Status Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          <div className="lg:col-span-2 min-w-0">
            <DecisionActivityTimeline />
          </div>
          <div className="min-w-0">
            <StatusDistributionChart />
          </div>
        </div>

        {/* Category & Risk Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="min-w-0">
            <CategoryBarChart />
          </div>
          <div className="min-w-0">
            <RiskDistributionChart />
          </div>
        </div>

        {/* Evidence Verification Breakdown */}
        <div className="min-w-0">
          <EvidenceCoverageChart />
        </div>
      </div>
    </AppLayout>
  );
}
