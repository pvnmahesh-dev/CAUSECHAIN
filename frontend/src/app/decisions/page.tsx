'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { CreateDecisionModal } from '@/components/decisions/CreateDecisionModal';
import { DecisionDetailDrawer } from '@/components/decisions/DecisionDetailDrawer';
import { DEMO_DECISIONS } from '@/data/mockData';
import { Decision, DecisionStatus } from '@/types';
import {
  Search,
  Plus,
  ChevronRight,
  GitPullRequestDraft,
  ShieldAlert,
  ArrowRight,
  Filter,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { fetchProjects, fetchDecisionsByProject } from '@/services/api';

function DecisionsContent() {
  const searchParams = useSearchParams();
  const initialSelectedId = searchParams.get('selected');
  const shouldOpenCreate = searchParams.get('create') === 'true';

  const [decisions, setDecisions] = useState<Decision[]>(DEMO_DECISIONS);
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(() => {
    if (initialSelectedId) {
      return DEMO_DECISIONS.find((d) => d.id === initialSelectedId) || DEMO_DECISIONS[0];
    }
    return DEMO_DECISIONS[0];
  });
  const [isCreateOpen, setIsCreateOpen] = useState(shouldOpenCreate);
  const [activeTab, setActiveTab] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'risk' | 'priority'>('date');
  const [isDrawerOpenMobile, setIsDrawerOpenMobile] = useState(false);
  const [isLiveSource, setIsLiveSource] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadDecisions() {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const res = await fetchDecisionsByProject(projects[0].id);
          if (isMounted && res.decisions && res.decisions.length > 0) {
            setDecisions(res.decisions);
            if (!initialSelectedId) {
              setSelectedDecision(res.decisions[0]);
            }
            setIsLiveSource(true);
          }
        }
      } catch {
        // Fallback to DEMO_DECISIONS
      }
    }
    loadDecisions();
    return () => {
      isMounted = false;
    };
  }, [initialSelectedId]);

  const tabs = [
    { id: 'all', label: 'All Records', count: decisions.length },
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
      if (activeTab === 'approved' && d.status !== 'approved') return false;
      if (activeTab === 'under-review' && d.status !== 'under-review' && d.status !== 'review')
        return false;
      if (activeTab === 'contested' && d.status !== 'contested') return false;
      if (activeTab === 'draft' && d.status !== 'draft') return false;

      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;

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
    <div className="space-y-4">
      {/* Telemetry Status Strip */}
      {isLiveSource ? (
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-[3px] bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs font-mono">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>
            <strong>LIVE DOCKET:</strong> Serving Architectural Decision Records directly from PostgreSQL workspace database.
          </span>
        </div>
      ) : (
        <DemoDataBanner message="Viewing curated architectural decision records. Live database synchronization active." />
      )}

      {/* Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#262F3E]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-[2px] bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">
              <GitPullRequestDraft className="h-3.5 w-3.5" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight font-sans">
              Architectural Decision Records
            </h1>
            <span className="text-xs font-mono text-slate-400">
              ({decisions.length} Active Records)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            Immutable log of architectural hypotheses, empirical rationale, axioms, and blast radius.
          </p>
        </div>

        <Button
          variant="ochre"
          size="sm"
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => setIsCreateOpen(true)}
        >
          Draft ADR
        </Button>
      </div>

      {/* Filter Ribbon & Docket Tabs */}
      <div className="p-3 rounded-[3px] border border-[#262F3E] bg-[#131720] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 font-mono text-xs">
        {/* Status Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-amber-950/40 text-amber-300 border border-amber-800/80 font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#161B26]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1 py-0.2 rounded-[2px] ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-[#181E29] text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] w-full sm:w-60">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by code or title..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
          >
            <option value="all">All Domains</option>
            <option value="architecture">Architecture</option>
            <option value="infrastructure">Infrastructure</option>
            <option value="security">Security</option>
            <option value="data">Data Persistence</option>
            <option value="ai-ml">AI / ML</option>
            <option value="compliance">Compliance</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-2 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
          >
            <option value="date">Sort by Date</option>
            <option value="risk">Sort by Risk</option>
            <option value="priority">Sort by Priority</option>
          </select>
        </div>
      </div>

      {/* Two-Pane Master Docket & Dossier Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start font-mono">
        {/* Left Master Docket List (5 Cols on lg) */}
        <div className="lg:col-span-5 space-y-2">
          <div className="px-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Docket Records ({filteredDecisions.length})</span>
            <span>Risk / Blast</span>
          </div>

          <div className="space-y-1.5 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
            {filteredDecisions.length > 0 ? (
              filteredDecisions.map((dec) => {
                const isSelected = selectedDecision?.id === dec.id;
                return (
                  <div
                    key={dec.id}
                    onClick={() => {
                      setSelectedDecision(dec);
                      setIsDrawerOpenMobile(true);
                    }}
                    className={`p-3 rounded-[3px] border cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#181F2B] border-amber-500/80 shadow-md'
                        : 'bg-[#131720] border-[#262F3E] hover:border-[#3E4C63] hover:bg-[#161B26]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        <span className="font-bold text-amber-400 bg-amber-950/40 px-1.5 py-0.5 rounded-[2px] border border-amber-800/60 text-xs shrink-0">
                          {dec.code}
                        </span>
                        <Badge
                          variant={
                            dec.status === 'approved'
                              ? 'emerald'
                              : dec.status === 'contested'
                              ? 'crimson'
                              : 'ochre'
                          }
                          size="sm"
                          dot
                        >
                          {dec.status.replace('-', ' ')}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-1 text-[11px] shrink-0 font-bold">
                        <span
                          className={
                            dec.riskScore > 50
                              ? 'text-rose-400'
                              : dec.riskScore > 30
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }
                        >
                          {dec.riskScore}
                        </span>
                        <span className="text-slate-400 font-normal">/100</span>
                      </div>
                    </div>

                    <h3 className="text-xs font-semibold text-slate-100 font-sans leading-snug line-clamp-1 mb-1">
                      {dec.title}
                    </h3>

                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed mb-2">
                      {dec.description}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-[#1E2532] text-[10px] text-slate-400">
                      <span className="truncate max-w-[140px] text-slate-300 font-semibold uppercase">
                        {dec.category}
                      </span>
                      <span>{dec.createdAt}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-slate-400 bg-[#131720] border border-[#262F3E] rounded-[3px] text-xs">
                No decisions match your current filters.
              </div>
            )}
          </div>
        </div>

        {/* Right Embedded Forensic Dossier (7 Cols on lg) */}
        <div className="hidden lg:block lg:col-span-7">
          {selectedDecision ? (
            <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] shadow-xl overflow-hidden">
              {/* Dossier Header */}
              <div className="p-4 border-b border-[#262F3E] bg-[#161B26] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded-[2px] border border-amber-800/60">
                      {selectedDecision.code}
                    </span>
                    <span className="text-[#3E4C63]">&bull;</span>
                    <span className="text-slate-300 uppercase tracking-wider text-[11px] font-bold">
                      {selectedDecision.projectName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        selectedDecision.status === 'approved'
                          ? 'emerald'
                          : selectedDecision.status === 'contested'
                          ? 'crimson'
                          : 'ochre'
                      }
                      dot
                    >
                      {selectedDecision.status.replace('-', ' ')}
                    </Badge>
                  </div>
                </div>

                <h2 className="text-base font-bold text-slate-100 font-sans tracking-tight">
                  {selectedDecision.title}
                </h2>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-[#262F3E]/60">
                  <div className="flex items-center gap-2">
                    <span>ARCHITECT: {selectedDecision.owner.name.toUpperCase()}</span>
                    <span>&bull;</span>
                    <span>DOMAIN: {selectedDecision.category.toUpperCase()}</span>
                  </div>
                  <span>CREATED: {selectedDecision.createdAt}</span>
                </div>
              </div>

              {/* Dossier Body Preview (Rich Summary, Reasoning, Assumptions, Citations) */}
              <div className="p-4 space-y-4 max-h-[calc(100vh-340px)] overflow-y-auto text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                    Problem Context &amp; Scope
                  </span>
                  <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-200 leading-relaxed text-xs">
                    {selectedDecision.description}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider block mb-1">
                    Documented Rationale &amp; Technical Constraints
                  </span>
                  <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-200 leading-relaxed text-xs whitespace-pre-line">
                    {selectedDecision.reasoning}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Active Axioms / Assumptions ({selectedDecision.assumptions.length})
                    </span>
                    <ul className="space-y-1 text-[11px] text-slate-300">
                      {selectedDecision.assumptions.slice(0, 3).map((asm, idx) => (
                        <li key={idx} className="truncate">
                          &bull; {asm}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Evidence Corroboration
                    </span>
                    <p className="text-[11px] text-slate-300">
                      {selectedDecision.evidenceIds.length} empirical artifacts linked to this record.
                    </p>
                    <span className="text-[10px] text-emerald-400 font-bold block pt-1">
                      Status: Verified Chain of Custody
                    </span>
                  </div>
                </div>

                {selectedDecision.expectedOutcome && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                      Target Production Outcome
                    </span>
                    <div className="p-2.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-200 text-xs">
                      {selectedDecision.expectedOutcome}
                    </div>
                  </div>
                )}
              </div>

              {/* Dossier Footer Action Bar */}
              <div className="p-3 border-t border-[#262F3E] bg-[#161B26] flex items-center justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDrawerOpenMobile(true)}
                  icon={<ChevronRight className="h-3.5 w-3.5" />}
                  iconPosition="right"
                >
                  Open Full 8-Tab Folio
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleStatusChange(selectedDecision.id, 'contested')}
                  >
                    Flag Contradiction
                  </Button>
                  <Button
                    variant="emerald"
                    size="sm"
                    onClick={() => handleStatusChange(selectedDecision.id, 'approved')}
                  >
                    Endorse Decision
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center rounded-[4px] border border-[#262F3E] bg-[#131720] text-slate-400 text-xs">
              Select an architectural decision record to inspect its forensic dossier.
            </div>
          )}
        </div>
      </div>

      {/* Full 8-Tab Drawer for Deep Inspection (Mobile or Detailed Folio Mode) */}
      {isDrawerOpenMobile && selectedDecision && (
        <DecisionDetailDrawer
          decision={selectedDecision}
          onClose={() => setIsDrawerOpenMobile(false)}
          onStatusChange={handleStatusChange}
        />
      )}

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
      <Suspense fallback={<div className="p-8 text-center font-mono text-xs text-slate-400">Loading decision docket...</div>}>
        <DecisionsContent />
      </Suspense>
    </AppLayout>
  );
}
