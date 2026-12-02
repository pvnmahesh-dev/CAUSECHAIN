'use client';

import React, { useState, useEffect } from 'react';
import { X, HelpCircle, Sparkles } from 'lucide-react';
import { Decision } from '@/types';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DEMO_EVIDENCE, DEMO_REVISIONS } from '@/data/mockData';
import { useAnimatedDisclosure } from '@/lib/motion/useAnimatedDisclosure';

interface DecisionDetailDrawerProps {
  decision: Decision | null;
  onClose: () => void;
  onStatusChange?: (id: string, newStatus: string) => void;
}

type DetailTab =
  | 'overview'
  | 'reasoning'
  | 'assumptions'
  | 'evidence'
  | 'alternatives'
  | 'dependencies'
  | 'outcomes'
  | 'history';

export const DecisionDetailDrawer: React.FC<DecisionDetailDrawerProps> = ({
  decision,
  onClose,
  onStatusChange,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const { shouldRender, isClosing } = useAnimatedDisclosure(Boolean(decision));
  const [cachedDecision, setCachedDecision] = useState(decision);

  if (decision && decision !== cachedDecision) {
    setCachedDecision(decision);
  }

  const activeDecision = decision ?? (shouldRender ? cachedDecision : null);

  useEffect(() => {
    if (!decision) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow || 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [decision, onClose]);

  if (!shouldRender || !activeDecision) return null;

  const linkedEvidence = DEMO_EVIDENCE.filter((e) =>
    activeDecision.evidenceIds.includes(e.id)
  );

  const linkedRevisions = DEMO_REVISIONS.filter(
    (r) => r.decisionId === activeDecision.id
  );

  const handleSimulateAction = (action: string) => {
    setActionNotice(
      `Forensic stamp updated: marked as ${action.toLowerCase()}. Recorded in docket ledger.`
    );
    if (onStatusChange) {
      onStatusChange(activeDecision.id, action.toLowerCase().replace(' ', '-'));
    }
    setTimeout(() => setActionNotice(null), 3500);
  };

  const tabs: { id: DetailTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'reasoning', label: 'Reasoning & axioms' },
    { id: 'assumptions', label: 'Assumptions', count: activeDecision.assumptions.length },
    { id: 'evidence', label: 'Evidence', count: linkedEvidence.length },
    { id: 'alternatives', label: 'Alternatives', count: activeDecision.alternativesConsidered.length },
    { id: 'dependencies', label: 'Dependencies' },
    { id: 'outcomes', label: 'Outcomes' },
    { id: 'history', label: 'Audit history', count: linkedRevisions.length },
  ];

  return (
    <div
      className={`fixed inset-0 z-[var(--z-modal)] flex justify-end font-body ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      {/* Backdrop */}
      <div
        data-state={isClosing ? 'closing' : 'open'}
        className="arcade-backdrop fixed inset-0 bg-shade/85"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-decision-title"
        data-state={isClosing ? 'closing' : 'open'}
        className="arcade-drawer-right relative w-full max-w-2xl bg-paper-2 border-l-2 border-ink flex flex-col h-full z-10 overflow-hidden text-ink"
      >
        {/* Header */}
        <div className="arcade-crt-grille p-4 sm:p-5 border-b-2 border-rule bg-paper-3 space-y-3">
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
              <span className="font-mono font-bold text-accent bg-paper px-2 py-0.5 rounded-none border border-accent shrink-0">
                {activeDecision.code}
              </span>
              <span className="text-ink-2 font-bold truncate">
                {activeDecision.projectName}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="arcade-motion-icon-btn min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-none border-2 border-rule bg-paper-2 text-ink-2 hover:text-ink hover:border-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus shrink-0"
              aria-label="Close dossier"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <h2
            id="drawer-decision-title"
            className="relative z-10 text-lg font-black text-ink tracking-[-0.02em] leading-snug"
          >
            {activeDecision.title}
          </h2>

          <div className="relative z-10 flex flex-wrap items-center gap-2 text-xs">
            <Badge
              variant={
                activeDecision.status === 'approved'
                  ? 'emerald'
                  : activeDecision.status === 'contested'
                  ? 'crimson'
                  : 'ochre'
              }
              dot={false}
            >
              {activeDecision.status.replace('-', ' ')}
            </Badge>
            <Badge variant="blueprint">{activeDecision.category}</Badge>
            <span className="text-xs text-muted num sm:ml-auto">
              Recorded {activeDecision.createdAt}
            </span>
          </div>

          {actionNotice && (
            <div
              role="status"
              className="arcade-notice relative z-10 p-2.5 rounded-none bg-paper border-2 border-accent-2 text-accent-2 text-xs font-bold"
            >
              {actionNotice}
            </div>
          )}
        </div>

        {/* 8-Tab Navigation Strip */}
        <div
          role="tablist"
          aria-label="Decision dossier sections"
          className="flex items-center border-b-2 border-rule px-3 bg-paper overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 text-xs shrink-0"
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
                className={`py-2.5 px-3 font-bold whitespace-nowrap border-b-2 -mb-[2px] [transition:color_var(--dur-fast)_var(--ease-arcade),background-color_var(--dur-fast)_var(--ease-arcade),border-color_var(--dur-fast)_var(--ease-arcade),transform_var(--dur-fast)_var(--ease-press)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                  isActive
                    ? 'border-accent-2 text-ink bg-paper-2'
                    : 'border-transparent text-ink-2 hover:text-ink hover:bg-paper-2/50'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`ml-1.5 text-xs px-1.5 py-0.2 rounded-none font-bold num border ${
                      isActive
                        ? 'bg-accent text-accent-ink border-ink'
                        : 'bg-paper-2 text-ink-2 border-rule'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div key={activeTab} className="arcade-tab-panel flex-1 p-4 sm:p-5 overflow-y-auto space-y-5 text-sm text-ink-2">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold text-muted mb-1.5">
                  Executive dossier summary
                </h3>
                <p className="text-sm text-ink leading-relaxed bg-paper-3 p-3.5 rounded-none border-l-2 border-accent">
                  {activeDecision.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-rule">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-muted block">Owner signature</span>
                  <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 rounded-none bg-accent text-accent-ink flex items-center justify-center font-display text-xs border-2 border-ink shrink-0">
                      {activeDecision.owner.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink truncate leading-tight">
                        {activeDecision.owner.name}
                      </p>
                      <p className="text-xs text-muted truncate mt-0.5">
                        {activeDecision.owner.role}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-muted block">Risk coefficient</span>
                  <div className="flex items-baseline gap-2 num">
                    <span
                      className={`text-2xl font-black ${
                        activeDecision.riskScore > 50
                          ? 'text-crt-r'
                          : activeDecision.riskScore > 30
                          ? 'text-accent'
                          : 'text-accent-2'
                      }`}
                    >
                      {activeDecision.riskScore}
                    </span>
                    <span className="text-xs text-muted font-bold">/ 100 blast depth</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-rule space-y-2.5">
                <h3 className="text-xs font-bold text-muted">
                  Assigned review quorum
                </h3>
                <div className="divide-y divide-rule border border-rule bg-paper">
                  {activeDecision.reviewers.map((rev, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="h-6 w-6 rounded-none bg-paper-3 text-ink flex items-center justify-center font-bold border border-rule shrink-0">
                          {rev.name.charAt(0)}
                        </span>
                        <span className="font-bold text-ink">{rev.name}</span>
                      </div>
                      <Badge
                        variant={
                          rev.status === 'approved'
                            ? 'emerald'
                            : rev.status === 'flagged'
                            ? 'crimson'
                            : 'ochre'
                        }
                        size="sm"
                        dot={false}
                      >
                        {rev.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: REASONING */}
          {activeTab === 'reasoning' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-accent font-bold text-xs">
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Documented architectural rationale</span>
                </div>
                <p className="text-sm leading-relaxed text-ink whitespace-pre-line bg-paper-3 p-4 rounded-none border-l-2 border-accent">
                  {activeDecision.reasoning}
                </p>
              </div>
              <div className="p-3.5 rounded-none bg-paper border-2 border-crt-c text-xs text-ink-2">
                <span className="font-bold text-crt-c block mb-1">
                  AI council inquest observation
                </span>
                Rationale explicitly establishes on-premise security isolation and benchmarks latency SLAs against hard compliance constraints.
              </div>
            </div>
          )}

          {/* TAB 3: ASSUMPTIONS */}
          {activeTab === 'assumptions' && (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                Active architectural axioms. If an axiom is invalidated by telemetry, the decision triggers an automated inquest.
              </p>
              <div className="divide-y divide-rule border border-rule bg-paper">
                {activeDecision.assumptions.map((asm, idx) => (
                  <div key={idx} className="p-3 flex items-start gap-2.5 text-xs">
                    <HelpCircle className="h-4 w-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <span className="font-mono text-accent font-bold mr-2">
                        Axiom #{idx + 1}:
                      </span>
                      <span className="text-ink leading-relaxed">{asm}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: EVIDENCE */}
          {activeTab === 'evidence' && (
            <div className="space-y-3">
              {linkedEvidence.length > 0 ? (
                <div className="divide-y divide-rule border border-rule bg-paper">
                  {linkedEvidence.map((ev) => (
                    <div key={ev.id} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-accent-2 font-bold text-xs truncate">
                          {ev.fileName}
                        </span>
                        <Badge
                          variant={ev.status === 'verified' ? 'emerald' : 'crimson'}
                          size="sm"
                          dot={false}
                        >
                          {ev.status}
                        </Badge>
                      </div>
                      <p className="text-sm font-bold text-ink">{ev.title}</p>
                      <p className="text-xs text-ink-2 leading-relaxed">{ev.summary}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-rule text-xs text-muted num">
                        <span>Corroboration: {ev.confidenceScore}%</span>
                        <span>{ev.fileSize}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-muted bg-paper border-2 border-rule text-xs">
                  No formal empirical evidence artifacts attached to this record yet.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ALTERNATIVES */}
          {activeTab === 'alternatives' && (
            <div className="space-y-4">
              {activeDecision.alternativesConsidered.length > 0 ? (
                activeDecision.alternativesConsidered.map((alt, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-paper border-2 border-rule space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-black text-ink">{alt.name}</h4>
                      <Badge variant="crimson" size="sm" dot={false}>
                        Rejected
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-t border-rule pt-2.5">
                      <div>
                        <span className="text-accent-2 font-bold block mb-1">Advantages</span>
                        <ul className="list-disc list-inside space-y-1 text-ink-2">
                          {alt.pros.map((p, pIdx) => (
                            <li key={pIdx}>{p}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <span className="text-crt-r font-bold block mb-1">Trade-offs</span>
                        <ul className="list-disc list-inside space-y-1 text-ink-2">
                          {alt.cons.map((c, cIdx) => (
                            <li key={cIdx}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="p-2.5 bg-paper-3 border-l-2 border-crt-r text-xs">
                      <span className="font-bold text-crt-r">Rejection rationale: </span>
                      <span className="text-ink-2">{alt.rejectionReason}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-muted bg-paper border-2 border-rule text-xs">
                  No rejected alternatives recorded for this decision.
                </div>
              )}
            </div>
          )}

          {/* TAB 6: DEPENDENCIES */}
          {activeTab === 'dependencies' && (
            <div className="space-y-3">
              <div className="p-3.5 bg-paper border-l-2 border-crt-c space-y-1">
                <span className="text-crt-c text-xs font-bold block">
                  Upstream precedents
                </span>
                <p className="text-xs text-ink-2 leading-relaxed">
                  Relies on PostgreSQL 16 cluster deployment and pgvector HNSW compilation hooks in Docker baseline.
                </p>
              </div>
              <div className="p-3.5 bg-paper border-l-2 border-accent space-y-1">
                <span className="text-accent text-xs font-bold block">
                  Downstream consequences
                </span>
                <p className="text-xs text-ink-2 leading-relaxed">
                  Enables semantic forensic search in Evidence Vault and eliminates Pinecone external egress subscription.
                </p>
              </div>
            </div>
          )}

          {/* TAB 7: OUTCOMES */}
          {activeTab === 'outcomes' && (
            <div className="space-y-3">
              <div className="p-3.5 bg-paper border-l-2 border-accent space-y-1">
                <span className="text-xs font-bold text-accent block">
                  Target expected outcome
                </span>
                <p className="text-sm text-ink">{activeDecision.expectedOutcome}</p>
              </div>
              {activeDecision.actualOutcome && (
                <div className="p-3.5 bg-paper border-l-2 border-accent-2 space-y-1">
                  <span className="text-xs font-bold text-accent-2 block">
                    Observed production outcome
                  </span>
                  <p className="text-sm text-ink">{activeDecision.actualOutcome}</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 8: HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-2.5">
              {linkedRevisions.length > 0 ? (
                <div className="divide-y divide-rule border border-rule bg-paper">
                  {linkedRevisions.map((rev) => (
                    <div key={rev.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-accent">
                          Revision {rev.version}
                        </span>
                        <span className="text-muted num">{rev.timestamp}</span>
                      </div>
                      <p className="text-sm text-ink">{rev.changeSummary}</p>
                      <div className="text-xs text-muted">
                        Author: <span className="text-ink-2 font-bold">{rev.author.name}</span> ({rev.author.role})
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-muted bg-paper border-2 border-rule text-xs">
                  No revision history entries recorded for this decision.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Reviewer Controls */}
        <div className="p-3.5 border-t-2 border-rule bg-paper-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-[36px]"
              onClick={() => handleSimulateAction('Draft')}
            >
              Re-open Draft
            </Button>
            <Button
              variant="danger"
              size="sm"
              className="min-h-[36px]"
              onClick={() => handleSimulateAction('Contested')}
            >
              Flag Contradiction
            </Button>
          </div>
          <Button
            variant="emerald"
            size="sm"
            className="min-h-[36px]"
            onClick={() => handleSimulateAction('Approved')}
          >
            Endorse Decision
          </Button>
        </div>
      </div>
    </div>
  );
};
