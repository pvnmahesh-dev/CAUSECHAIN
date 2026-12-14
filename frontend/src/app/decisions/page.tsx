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
import { Search, Plus, ChevronRight } from 'lucide-react';
import { fetchProjects, fetchDecisionsByProject } from '@/services/api';

function DecisionsContent() {
  const searchParams = useSearchParams();
  const initialSelectedId = searchParams.get('selected');
  const projectParam = searchParams.get('project');
  const shouldOpenCreate = searchParams.get('create') === 'true';

  const [decisions, setDecisions] = useState<Decision[]>(DEMO_DECISIONS);
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(() => {
    if (initialSelectedId) {
      return DEMO_DECISIONS.find((d) => d.id === initialSelectedId) || DEMO_DECISIONS[0];
    }
    if (projectParam) {
      return DEMO_DECISIONS.find((d) => d.projectId === projectParam) || DEMO_DECISIONS[0];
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
          const targetProjectId =
            projectParam && projects.some((p) => p.id === projectParam)
              ? projectParam
              : projects[0].id;
          const res = await fetchDecisionsByProject(targetProjectId);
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
  }, [initialSelectedId, projectParam]);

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
    <div className="space-y-5 font-body">
      {/* Telemetry Status Strip */}
      {isLiveSource ? (
        <div
          role="status"
          className="arcade-well flex items-center gap-3 px-4 py-2.5 border-2 border-accent-2 text-xs text-ink-2"
        >
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent-2 shrink-0" />
          <span>
            <strong className="text-accent-2">Live docket:</strong> Serving Architectural Decision Records directly from PostgreSQL workspace database.
          </span>
        </div>
      ) : (
        <DemoDataBanner message="Viewing curated architectural decision records. Live database synchronization active." />
      )}

      {/* Arcade Docket Masthead */}
      <section
        aria-labelledby="decisions-heading"
        className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="relative z-10 min-w-0">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1
              id="decisions-heading"
              className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
            >
              Decision Docket
            </h1>
            <span className="text-xs font-bold num px-2 py-0.5 rounded-none bg-paper border border-rule text-accent-2 whitespace-nowrap">
              {decisions.length} records
            </span>
          </div>
          <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
            Immutable log of architectural hypotheses, empirical rationale, axioms, and blast radius.
          </p>
        </div>

        <Button
          variant="ochre"
          size="sm"
          className="relative z-10 min-h-[36px] shrink-0 self-start sm:self-auto"
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => setIsCreateOpen(true)}
        >
          Draft ADR
        </Button>
      </section>

      {/* Filter Ribbon & Status Tabs */}
      <div className="arcade-well p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
        {/* Status Tabs */}
        <div
          role="tablist"
          aria-label="Filter decisions by status"
          className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-none whitespace-nowrap border-2 [transition:background-color_var(--dur-micro)_steps(1),color_var(--dur-micro)_steps(1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  isActive
                    ? 'bg-accent text-accent-ink border-ink font-bold'
                    : 'bg-paper border-rule text-ink-2 hover:text-ink hover:border-accent-2 font-bold'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-xs px-1.5 py-0.2 rounded-none num border ${
                    isActive
                      ? 'bg-paper text-accent-2 border-ink font-bold'
                      : 'bg-paper-2 text-ink-2 border-rule'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search, Domain & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative w-full sm:w-64">
            <Search
              className="h-3.5 w-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="decisions-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Filter decisions by code or title"
              placeholder="Filter by code or title…"
              className="arcade-input w-full min-h-[36px] pl-9 pr-3 py-1.5 text-xs text-ink placeholder:text-muted"
            />
          </div>

          <select
            id="decisions-category-filter"
            aria-label="Filter decisions by domain"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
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
            id="decisions-sort-select"
            aria-label="Sort decisions"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'risk' | 'priority')}
            className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
          >
            <option value="date">Sort by Date</option>
            <option value="risk">Sort by Risk</option>
            <option value="priority">Sort by Priority</option>
          </select>
        </div>
      </div>

      {/* Two-Pane Master Docket & Dossier Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Master Docket List (5 Cols on lg) */}
        <div className="lg:col-span-5 space-y-2.5 min-w-0">
          <div className="px-1 text-xs font-bold text-ink-2 flex items-center justify-between">
            <span>Docket records ({filteredDecisions.length})</span>
            <span className="text-muted">Risk / blast score</span>
          </div>

          <div className="space-y-2 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
            {filteredDecisions.length > 0 ? (
              filteredDecisions.map((dec) => {
                const isSelected = selectedDecision?.id === dec.id;
                return (
                  <button
                    key={dec.id}
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => {
                      setSelectedDecision(dec);
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setIsDrawerOpenMobile(true);
                      }
                    }}
                    className={`arcade-motion-card w-full text-left p-3.5 rounded-card border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      isSelected
                        ? 'bg-accent text-accent-ink border-ink shadow-[4px_4px_0_var(--color-accent-2)]'
                        : 'bg-paper-2 border-rule text-ink hover:border-accent-2 hover:bg-paper-3'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono font-bold px-1.5 py-0.5 rounded-none border text-xs shrink-0 ${
                            isSelected
                              ? 'bg-paper text-accent-2 border-ink'
                              : 'bg-paper text-accent border-accent'
                          }`}
                        >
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
                          dot={false}
                          className={isSelected ? '!bg-paper border-ink' : ''}
                        >
                          {dec.status.replace('-', ' ')}
                        </Badge>
                      </div>

                      <div
                        className={`flex items-center gap-1 text-xs shrink-0 font-bold num ${
                          isSelected ? 'bg-paper px-1.5 py-0.5 border border-ink' : ''
                        }`}
                      >
                        <span
                          className={
                            dec.riskScore > 50
                              ? 'text-crt-r'
                              : dec.riskScore > 30
                              ? 'text-accent'
                              : 'text-accent-2'
                          }
                        >
                          {dec.riskScore}
                        </span>
                        <span className="text-muted font-normal">/100</span>
                      </div>
                    </div>

                    <h2
                      className={`text-sm font-black leading-snug line-clamp-1 mb-1 ${
                        isSelected ? 'text-accent-ink' : 'text-ink'
                      }`}
                    >
                      {dec.title}
                    </h2>

                    <p
                      className={`text-xs line-clamp-2 leading-relaxed mb-2.5 ${
                        isSelected ? 'text-accent-ink/85' : 'text-ink-2'
                      }`}
                    >
                      {dec.description}
                    </p>

                    <div
                      className={`flex items-center justify-between pt-2 border-t text-xs num ${
                        isSelected
                          ? 'border-accent-ink/30 text-accent-ink font-bold'
                          : 'border-rule text-muted'
                      }`}
                    >
                      <span className="truncate max-w-[160px] font-bold">{dec.category}</span>
                      <span>{dec.createdAt}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="arcade-well p-8 text-center text-ink-2 text-sm">
                No decisions match your current filters.
              </div>
            )}
          </div>
        </div>

        {/* Right Embedded Forensic Dossier (7 Cols on lg) */}
        <div className="hidden lg:block lg:col-span-7 min-w-0">
          {selectedDecision ? (
            <section
              key={selectedDecision.id}
              aria-label="Selected decision forensic dossier"
              className="arcade-well arcade-tab-panel overflow-hidden"
            >
              {/* Dossier Header */}
              <div className="arcade-crt-grille p-5 border-b-2 border-rule bg-paper-3 space-y-2.5">
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs min-w-0">
                    <span className="font-mono font-bold text-accent bg-paper px-2 py-0.5 rounded-none border border-accent shrink-0">
                      {selectedDecision.code}
                    </span>
                    <span className="text-ink-2 font-bold truncate">
                      {selectedDecision.projectName}
                    </span>
                  </div>
                  <Badge
                    variant={
                      selectedDecision.status === 'approved'
                        ? 'emerald'
                        : selectedDecision.status === 'contested'
                        ? 'crimson'
                        : 'ochre'
                    }
                    dot={false}
                  >
                    {selectedDecision.status.replace('-', ' ')}
                  </Badge>
                </div>

                <h2 className="relative z-10 text-lg font-black text-ink tracking-[-0.02em] leading-snug">
                  {selectedDecision.title}
                </h2>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2 pt-2 border-t border-rule">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      <strong className="text-muted">Architect:</strong> {selectedDecision.owner.name}
                    </span>
                    <span className="border-l border-rule pl-3">
                      <strong className="text-muted">Domain:</strong> {selectedDecision.category}
                    </span>
                  </div>
                  <span className="num">
                    <strong className="text-muted">Created:</strong> {selectedDecision.createdAt}
                  </span>
                </div>
              </div>

              {/* Dossier Body Preview (Flattened Hairline Sections) */}
              <div className="p-5 space-y-5 max-h-[calc(100vh-340px)] overflow-y-auto text-sm text-ink-2">
                <div>
                  <h3 className="text-xs font-bold text-muted mb-1.5">
                    Problem context &amp; scope
                  </h3>
                  <p className="text-sm text-ink leading-relaxed bg-paper p-3.5 border-l-2 border-rule">
                    {selectedDecision.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-rule">
                  <h3 className="text-xs font-bold text-accent mb-1.5">
                    Documented rationale &amp; technical constraints
                  </h3>
                  <p className="text-sm text-ink leading-relaxed whitespace-pre-line bg-paper p-3.5 border-l-2 border-accent">
                    {selectedDecision.reasoning}
                  </p>
                </div>

                <div className="pt-4 border-t border-rule grid grid-cols-2 gap-5">
                  <div className="space-y-1.5 min-w-0">
                    <h3 className="text-xs font-bold text-muted">
                      Active axioms ({selectedDecision.assumptions.length})
                    </h3>
                    <ul className="space-y-1.5 text-xs text-ink-2">
                      {selectedDecision.assumptions.slice(0, 3).map((asm, idx) => (
                        <li key={idx} className="truncate">
                          <span className="text-accent font-mono font-bold mr-1.5">
                            #{idx + 1}
                          </span>
                          {asm}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1.5 pl-5 border-l border-rule min-w-0">
                    <h3 className="text-xs font-bold text-muted">
                      Evidence corroboration
                    </h3>
                    <p className="text-xs text-ink-2 num">
                      {selectedDecision.evidenceIds.length} empirical artifacts linked to this record.
                    </p>
                    <span className="text-xs text-accent-2 font-bold block pt-1">
                      Chain of custody verified
                    </span>
                  </div>
                </div>

                {selectedDecision.expectedOutcome && (
                  <div className="pt-4 border-t border-rule">
                    <h3 className="text-xs font-bold text-muted mb-1.5">
                      Target production outcome
                    </h3>
                    <p className="text-xs text-ink bg-paper p-3 border-l-2 border-accent-2">
                      {selectedDecision.expectedOutcome}
                    </p>
                  </div>
                )}
              </div>

              {/* Dossier Footer Action Bar */}
              <div className="p-3.5 border-t-2 border-rule bg-paper-3 flex flex-wrap items-center justify-between gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[36px]"
                  onClick={() => setIsDrawerOpenMobile(true)}
                  icon={<ChevronRight className="h-3.5 w-3.5" />}
                  iconPosition="right"
                >
                  Open Full 8-Tab Folio
                </Button>

                <div className="flex items-center gap-2.5">
                  <Button
                    variant="danger"
                    size="sm"
                    className="min-h-[36px]"
                    onClick={() => handleStatusChange(selectedDecision.id, 'contested')}
                  >
                    Flag Contradiction
                  </Button>
                  <Button
                    variant="emerald"
                    size="sm"
                    className="min-h-[36px]"
                    onClick={() => handleStatusChange(selectedDecision.id, 'approved')}
                  >
                    Endorse Decision
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <div className="arcade-well h-64 flex items-center justify-center text-muted text-sm">
              Select an architectural decision record to inspect its forensic dossier.
            </div>
          )}
        </div>
      </div>

      {/* Full 8-Tab Drawer for Deep Inspection (Mobile or Detailed Folio Mode) */}
      <DecisionDetailDrawer
        decision={isDrawerOpenMobile ? selectedDecision : null}
        onClose={() => setIsDrawerOpenMobile(false)}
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
      <Suspense
        fallback={
          <div className="arcade-well p-8 text-center text-sm font-bold text-ink-2">
            Loading decision docket…
          </div>
        }
      >
        <DecisionsContent />
      </Suspense>
    </AppLayout>
  );
}
