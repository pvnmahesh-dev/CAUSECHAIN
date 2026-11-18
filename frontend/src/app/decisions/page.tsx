'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Tabs } from '@/components/common/Tabs';
import { CreateDecisionModal } from '@/components/decisions/CreateDecisionModal';
import { DecisionDetailDrawer } from '@/components/decisions/DecisionDetailDrawer';
import { DEMO_DECISIONS } from '@/data/mockData';
import { Decision, DecisionStatus } from '@/types';
import { Search, Plus, ChevronRight, Loader2 } from 'lucide-react';
import { fetchProjects, fetchDecisionsByProject } from '@/services/api';

function DecisionsContent() {
  const searchParams = useSearchParams();
  const initialSelectedId = searchParams.get('selected');

  const [decisions, setDecisions] = useState<Decision[]>(DEMO_DECISIONS);
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(() => {
    if (initialSelectedId) {
      return DEMO_DECISIONS.find((d) => d.id === initialSelectedId) || null;
    }
    return null;
  });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'risk' | 'priority'>('date');
  const [isLoading, setIsLoading] = useState(false);
  const [isLiveSource, setIsLiveSource] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadDecisions() {
      try {
        setIsLoading(true);
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const res = await fetchDecisionsByProject(projects[0].id);
          if (isMounted && res.decisions && res.decisions.length > 0) {
            setDecisions(res.decisions);
            setIsLiveSource(true);
          }
        }
      } catch {
        // Fallback to DEMO_DECISIONS when offline
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadDecisions();
    return () => {
      isMounted = false;
    };
  }, []);

  const tabs = [
    { id: 'all', label: 'All Decisions', count: decisions.length },
    {
      id: 'approved',
      label: 'Approved',
      count: decisions.filter((d) => d.status === 'approved').length,
    },
    {
      id: 'under-review',
      label: 'Under Review',
      count: decisions.filter((d) => d.status === 'under-review' || d.status === 'review').length,
    },
    {
      id: 'contested',
      label: 'Contested',
      count: decisions.filter((d) => d.status === 'contested').length,
    },
    {
      id: 'draft',
      label: 'Draft',
      count: decisions.filter((d) => d.status === 'draft').length,
    },
  ];

  const filteredDecisions = decisions
    .filter((d) => {
      // Tab filter
      if (activeTab === 'approved' && d.status !== 'approved') return false;
      if (activeTab === 'under-review' && d.status !== 'under-review' && d.status !== 'review')
        return false;
      if (activeTab === 'contested' && d.status !== 'contested') return false;
      if (activeTab === 'draft' && d.status !== 'draft') return false;

      // Category filter
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;

      // Search filter
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        return (
          d.title.toLowerCase().includes(q) ||
          d.code.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'risk') return b.riskScore - a.riskScore;
      if (sortBy === 'priority') {
        const order = { critical: 4, high: 3, medium: 2, low: 1 };
        return order[b.priority] - order[a.priority];
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handleCreated = (newDec: Decision) => {
    setDecisions([newDec, ...decisions]);
    setSelectedDecision(newDec);
  };

  const handleStatusChange = (id: string, newStatus: string) => {
    setDecisions(
      decisions.map((d) =>
        d.id === id ? { ...d, status: newStatus as DecisionStatus } : d
      )
    );
    if (selectedDecision && selectedDecision.id === id) {
      setSelectedDecision({ ...selectedDecision, status: newStatus as DecisionStatus });
    }
  };

  return (
    <div className="space-y-6">
      {isLiveSource ? (
        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs shadow-sm font-mono">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span><strong>LIVE BACKEND:</strong> Serving Architectural Decision Records directly from PostgreSQL workspace database.</span>
        </div>
      ) : (
        <DemoDataBanner message="Sample Reference Dataset: Live API offline or unauthenticated. Displaying architectural reference decisions." />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Architectural Decision Records
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Every decision recorded with rationale, active assumptions, rejected alternatives, and empirical evidence.
          </p>
        </div>

        <Button
          variant="cyan"
          size="sm"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setIsCreateOpen(true)}
        >
          Record New Decision
        </Button>
      </div>

      {/* Status Tabs */}
      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-[#273249] bg-[#11182A]">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] w-full sm:w-80">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by code, keyword, or tag..."
            className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Category */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
          >
            <option value="all">All Categories</option>
            <option value="architecture">Architecture</option>
            <option value="infrastructure">Infrastructure</option>
            <option value="security">Security</option>
            <option value="data">Data</option>
            <option value="ai-ml">AI & ML</option>
          </select>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'risk' | 'priority')}
            className="px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
          >
            <option value="date">Sort by Date</option>
            <option value="risk">Highest Risk</option>
            <option value="priority">Priority Tier</option>
          </select>
        </div>
      </div>

      {/* Decision Cards List */}
      <div className="space-y-3">
        {filteredDecisions.map((dec) => (
          <div
            key={dec.id}
            onClick={() => setSelectedDecision(dec)}
            className="p-5 rounded-2xl border border-[#273249] bg-[#11182A] hover:border-slate-500 hover:bg-[#141C32] transition-all duration-150 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 group"
          >
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/60">
                  {dec.code}
                </span>
                <Badge
                  variant={
                    dec.status === 'approved'
                      ? 'success'
                      : dec.status === 'contested'
                      ? 'danger'
                      : 'warning'
                  }
                  size="sm"
                  dot
                >
                  {dec.status}
                </Badge>
                <span className="text-[11px] font-mono text-slate-400 uppercase">
                  {dec.category}
                </span>
                <span className="text-slate-600">&bull;</span>
                <span className="text-[11px] text-slate-400">{dec.projectName}</span>
              </div>

              <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors leading-snug">
                {dec.title}
              </h3>

              <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                {dec.description}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-slate-400">
                <span>Author: {dec.owner.name}</span>
                <span>&bull;</span>
                <span>{dec.assumptions.length} Assumptions</span>
                <span>&bull;</span>
                <span>{dec.evidenceIds.length} Evidence Artifacts</span>
                <span>&bull;</span>
                <span>Created {dec.createdAt}</span>
              </div>
            </div>

            {/* Right column: Risk rating and Action */}
            <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center shrink-0 gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-[#273249]">
              <div className="text-right">
                <span className="text-[10px] uppercase font-mono text-slate-400 block">
                  Composite Risk
                </span>
                <span
                  className={`font-mono text-lg font-bold ${
                    dec.riskScore > 50
                      ? 'text-rose-400'
                      : dec.riskScore > 30
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {dec.riskScore} / 100
                </span>
              </div>
              <div className="flex items-center gap-1 text-xs text-cyan-400 group-hover:translate-x-0.5 transition-transform font-semibold">
                <span>Examine Rationale</span>
                <ChevronRight className="h-4 w-4" />
              </div>
            </div>
          </div>
        ))}

        {filteredDecisions.length === 0 && (
          <div className="p-12 text-center text-slate-400 bg-[#11182A] rounded-2xl border border-[#273249]">
            No decisions found matching the selected criteria.
          </div>
        )}
      </div>

      {/* Decision Detail Drawer */}
      <DecisionDetailDrawer
        decision={selectedDecision}
        onClose={() => setSelectedDecision(null)}
        onStatusChange={handleStatusChange}
      />

      {/* Create Decision Modal */}
      <CreateDecisionModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleCreated}
      />
    </div>
  );
}

export default function DecisionsPage() {
  return (
    <AppLayout>
      <Suspense fallback={<div className="p-8 text-xs text-slate-400 font-mono">Loading decisions...</div>}>
        <DecisionsContent />
      </Suspense>
    </AppLayout>
  );
}
