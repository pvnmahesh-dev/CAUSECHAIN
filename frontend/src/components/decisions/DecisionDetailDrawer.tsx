'use client';

import React, { useState } from 'react';
import {
  X,
  HelpCircle,
  Sparkles,
  FileText,
  ShieldAlert,
  ArrowRight,
  User,
  History,
  CheckCircle,
  AlertOctagon,
  ExternalLink,
} from 'lucide-react';
import { Decision } from '@/types';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DEMO_EVIDENCE, DEMO_REVISIONS } from '@/data/mockData';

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

  if (!decision) return null;

  const linkedEvidence = DEMO_EVIDENCE.filter((e) =>
    decision.evidenceIds.includes(e.id)
  );

  const linkedRevisions = DEMO_REVISIONS.filter(
    (r) => r.decisionId === decision.id
  );

  const handleSimulateAction = (action: string) => {
    setActionNotice(`Forensic Stamp Updated: Marked as [ ${action.toUpperCase()} ]. Recorded in docket ledger.`);
    if (onStatusChange) {
      onStatusChange(decision.id, action.toLowerCase().replace(' ', '-'));
    }
    setTimeout(() => setActionNotice(null), 3500);
  };

  const tabs: { id: DetailTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'reasoning', label: 'Reasoning & Axioms' },
    { id: 'assumptions', label: 'Assumptions', count: decision.assumptions.length },
    { id: 'evidence', label: 'Evidence', count: linkedEvidence.length },
    { id: 'alternatives', label: 'Alternatives', count: decision.alternativesConsidered.length },
    { id: 'dependencies', label: 'Dependencies' },
    { id: 'outcomes', label: 'Outcomes' },
    { id: 'history', label: 'Audit History', count: linkedRevisions.length },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0D0F14]/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer content */}
      <div className="relative w-full max-w-2xl bg-[#131720] border-l border-[#262F3E] shadow-2xl shadow-black flex flex-col h-full z-10 overflow-hidden animate-in slide-in-from-right duration-150 font-mono">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#262F3E] bg-[#161B26] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded-[2px] border border-amber-800/60">
                {decision.code}
              </span>
              <span className="text-[#3E4C63]">&bull;</span>
              <span className="text-slate-300 uppercase tracking-wider text-[11px] font-bold">
                {decision.projectName}
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-[2px] hover:bg-[#1F2636] transition-colors"
              aria-label="Close dossier"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h2 className="text-base font-bold text-slate-100 tracking-tight leading-snug font-sans">
            {decision.title}
          </h2>

          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
            <Badge
              variant={
                decision.status === 'approved'
                  ? 'emerald'
                  : decision.status === 'contested'
                  ? 'crimson'
                  : 'ochre'
              }
              dot
            >
              {decision.status.replace('-', ' ')}
            </Badge>
            <Badge variant="blueprint">{decision.category}</Badge>
            <span className="text-[10px] text-slate-400 ml-auto">
              RECORDED: {decision.createdAt}
            </span>
          </div>

          {actionNotice && (
            <div className="p-2 rounded-[2px] bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 text-[11px]">
              {actionNotice}
            </div>
          )}
        </div>

        {/* Tab navigation */}
        <div className="flex items-center border-b border-[#262F3E] px-3 bg-[#11151D] overflow-x-auto no-scrollbar gap-1 text-xs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2.5 px-2.5 font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                activeTab === tab.id
                  ? 'border-amber-400 text-amber-300 font-bold bg-amber-950/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="ml-1.5 text-[9px] px-1 py-0.2 bg-[#1B212D] text-slate-300 rounded-[2px] border border-[#262F3E]">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body content */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-slate-200">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1.5">
                  Executive Dossier Summary
                </span>
                <p className="text-xs text-slate-200 leading-relaxed bg-[#161B26] p-3.5 rounded-[3px] border border-[#262F3E]">
                  {decision.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Owner Signature</span>
                  <div className="flex items-center gap-2 pt-1">
                    <div className="h-6 w-6 rounded-full bg-slate-800 text-amber-400 flex items-center justify-center font-bold text-[10px] border border-[#2B3547] shrink-0">
                      {decision.owner.name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white leading-none">{decision.owner.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 leading-none">{decision.owner.role}</p>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Risk Coefficient</span>
                  <div className="pt-0.5 flex items-baseline gap-2">
                    <span
                      className={`text-xl font-bold font-mono ${
                        decision.riskScore > 50
                          ? 'text-rose-400'
                          : decision.riskScore > 30
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {decision.riskScore}
                    </span>
                    <span className="text-slate-400 text-[10px]">/ 100 Blast Depth</span>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1.5">
                  Assigned Review Quorum
                </span>
                <div className="space-y-1.5">
                  {decision.reviewers.map((rev, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded-[2px] bg-[#161B26] border border-[#262F3E]"
                    >
                      <div className="flex items-center gap-2">
                        <div className="h-5 w-5 rounded-full bg-slate-800 text-slate-200 flex items-center justify-center font-bold text-[9px] border border-[#2B3547]">
                          {rev.name.charAt(0)}
                        </div>
                        <span className="font-medium text-slate-200">{rev.name}</span>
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
            <div className="space-y-3">
              <div className="p-3.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-semibold text-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Documented Architectural Rationale</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-200 whitespace-pre-line">
                  {decision.reasoning}
                </p>
              </div>
              <div className="p-3 rounded-[3px] bg-[#1B212D] border border-blue-900/50 text-[11px] text-slate-300">
                <span className="font-semibold text-blue-300 uppercase tracking-wider block mb-0.5">
                  AI Council Inquest Observation:
                </span>
                Rationale explicitly establishes on-premise security isolation and benchmarks latency SLAs against hard compliance constraints.
              </div>
            </div>
          )}

          {/* TAB 3: ASSUMPTIONS */}
          {activeTab === 'assumptions' && (
            <div className="space-y-2.5">
              <p className="text-[11px] text-slate-400">
                Active architectural axioms. If an axiom is invalidated by telemetry, the decision triggers an automated inquest:
              </p>
              {decision.assumptions.map((asm, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] flex items-start gap-2.5"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-mono text-[10px] text-amber-400 uppercase font-bold mr-2">
                      Axiom #{idx + 1}:
                    </span>
                    <span className="text-slate-200 text-xs leading-relaxed">{asm}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: EVIDENCE */}
          {activeTab === 'evidence' && (
            <div className="space-y-2.5">
              {linkedEvidence.length > 0 ? (
                linkedEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1.5 hover:border-emerald-500/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-emerald-400 font-bold text-xs">{ev.fileName}</span>
                      <Badge variant={ev.status === 'verified' ? 'emerald' : 'crimson'} size="sm">
                        {ev.status}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-white">{ev.title}</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{ev.summary}</p>
                    <div className="flex items-center justify-between pt-1.5 border-t border-[#262F3E] text-[10px] text-slate-400 font-mono">
                      <span>Corroboration: {ev.confidenceScore}%</span>
                      <span>{ev.fileSize}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-slate-400 bg-[#161B26] rounded-[3px] border border-[#262F3E]">
                  No formal empirical evidence artifacts attached to this record yet.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ALTERNATIVES */}
          {activeTab === 'alternatives' && (
            <div className="space-y-3">
              {decision.alternativesConsidered.map((alt, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-white uppercase tracking-wider">{alt.name}</h5>
                    <Badge variant="crimson" size="sm">
                      Rejected
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="p-2 rounded-[2px] bg-[#11151D] border border-emerald-950/60">
                      <span className="text-emerald-400 font-semibold block mb-0.5">Pros:</span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                        {alt.pros.map((p, pIdx) => (
                          <li key={pIdx}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-2 rounded-[2px] bg-[#11151D] border border-rose-950/60">
                      <span className="text-rose-400 font-semibold block mb-0.5">Cons:</span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                        {alt.cons.map((c, cIdx) => (
                          <li key={cIdx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="p-2 rounded-[2px] bg-rose-950/20 border border-rose-900/40 text-[10px]">
                    <span className="font-semibold text-rose-300">Rejection Rationale: </span>
                    <span className="text-slate-300">{alt.rejectionReason}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 6: DEPENDENCIES */}
          {activeTab === 'dependencies' && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1.5">
                <span className="font-mono text-blue-400 text-xs font-semibold uppercase tracking-wider block">
                  Upstream Precedents
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Relies on PostgreSQL 16 cluster deployment and pgvector HNSW compilation hooks in Docker baseline.
                </p>
              </div>
              <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1.5">
                <span className="font-mono text-amber-400 text-xs font-semibold uppercase tracking-wider block">
                  Downstream Consequences
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Enables semantic forensic search in Evidence Vault and eliminates Pinecone external egress subscription.
                </p>
              </div>
            </div>
          )}

          {/* TAB 7: OUTCOMES */}
          {activeTab === 'outcomes' && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
                <span className="text-[10px] font-bold uppercase font-mono text-amber-400 tracking-wider block">
                  Target Expected Outcome
                </span>
                <p className="text-xs text-slate-200">{decision.expectedOutcome}</p>
              </div>
              {decision.actualOutcome && (
                <div className="p-3 rounded-[3px] bg-emerald-950/30 border border-emerald-800/40 space-y-1">
                  <span className="text-[10px] font-bold uppercase font-mono text-emerald-400 tracking-wider block">
                    Observed Production Outcome
                  </span>
                  <p className="text-xs text-slate-200">{decision.actualOutcome}</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 8: HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-2">
              {linkedRevisions.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-amber-400">
                      Revision {rev.version}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{rev.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-200">{rev.changeSummary}</p>
                  <div className="text-[10px] text-slate-400">
                    Author: <span className="text-slate-300">{rev.author.name}</span> ({rev.author.role})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Reviewer Controls */}
        <div className="p-3 border-t border-[#262F3E] bg-[#161B26] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSimulateAction('Draft')}
            >
              Re-open Draft
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleSimulateAction('Contested')}
            >
              Flag Contradiction
            </Button>
          </div>
          <Button
            variant="emerald"
            size="sm"
            onClick={() => handleSimulateAction('Approved')}
          >
            Endorse Decision
          </Button>
        </div>
      </div>
    </div>
  );
};
