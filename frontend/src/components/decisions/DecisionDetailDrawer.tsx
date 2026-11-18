'use client';

import React, { useState } from 'react';
import {
  X,
  HelpCircle,
  Sparkles,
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
    setActionNotice(`Simulated Action: Marked as ${action}. Stored in local UI state.`);
    if (onStatusChange) {
      onStatusChange(decision.id, action.toLowerCase().replace(' ', '-'));
    }
    setTimeout(() => setActionNotice(null), 4000);
  };

  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'reasoning', label: 'Reasoning' },
    { id: 'assumptions', label: 'Assumptions' },
    { id: 'evidence', label: `Evidence (${linkedEvidence.length})` },
    { id: 'alternatives', label: 'Alternatives' },
    { id: 'dependencies', label: 'Dependencies' },
    { id: 'outcomes', label: 'Outcomes' },
    { id: 'history', label: `History (${linkedRevisions.length})` },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer content */}
      <div className="relative w-full max-w-2xl bg-[#0D1222] border-l border-[#273249] shadow-2xl flex flex-col h-full z-10 overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-5 border-b border-[#273249] bg-[#11182A] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="font-bold text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/60">
                {decision.code}
              </span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-slate-300">{decision.projectName}</span>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <h2 className="text-lg font-bold text-slate-100 tracking-tight leading-snug">
            {decision.title}
          </h2>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <Badge
              variant={
                decision.status === 'approved'
                  ? 'success'
                  : decision.status === 'contested'
                  ? 'danger'
                  : 'warning'
              }
              dot
            >
              {decision.status}
            </Badge>
            <Badge variant="cyan">{decision.category}</Badge>
            <span className="text-slate-400 font-mono text-[11px] ml-auto">
              Created {decision.createdAt}
            </span>
          </div>

          {actionNotice && (
            <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 text-xs font-mono">
              {actionNotice}
            </div>
          )}
        </div>

        {/* Tab navigation */}
        <div className="flex items-center border-b border-[#273249] px-4 bg-[#11182A]/50 overflow-x-auto no-scrollbar gap-1 text-xs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-3 px-3 font-medium whitespace-nowrap border-b-2 transition-all ${
                activeTab === tab.id
                  ? 'border-cyan-400 text-cyan-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body content */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6 text-xs text-slate-200">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-xs uppercase font-mono tracking-wider text-slate-400 mb-2">
                  Summary
                </h4>
                <p className="text-sm text-slate-200 leading-relaxed bg-[#11182A] p-4 rounded-xl border border-[#273249]">
                  {decision.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#11182A] border border-[#273249] space-y-1">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Owner</span>
                  <div className="flex items-center gap-2 pt-1">
                    <div className="h-6 w-6 rounded-full bg-slate-700 overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={decision.owner.avatar} alt={decision.owner.name} className="h-full w-full object-cover" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white">{decision.owner.name}</p>
                      <p className="text-[10px] text-slate-400">{decision.owner.role}</p>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#11182A] border border-[#273249] space-y-1">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Risk Assessment</span>
                  <div className="pt-1 flex items-baseline gap-2">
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
                    <span className="text-slate-400 text-[10px]">/ 100</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs uppercase font-mono tracking-wider text-slate-400 mb-2">
                  Assigned Reviewers
                </h4>
                <div className="space-y-2">
                  {decision.reviewers.map((rev, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#11182A] border border-[#273249]"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="h-6 w-6 rounded-full bg-slate-700 overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={rev.avatar} alt={rev.name} className="h-full w-full object-cover" />
                        </div>
                        <span className="font-medium text-slate-200">{rev.name}</span>
                      </div>
                      <Badge
                        variant={
                          rev.status === 'approved'
                            ? 'success'
                            : rev.status === 'flagged'
                            ? 'danger'
                            : 'warning'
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
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-3">
                <div className="flex items-center gap-2 text-cyan-400 font-semibold">
                  <Sparkles className="h-4 w-4" />
                  <span>Documented Architectural Rationale</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-200 whitespace-pre-line">
                  {decision.reasoning}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#172036]/50 border border-violet-900/40 text-[11px] text-slate-300">
                <span className="font-semibold text-violet-300">AI Council Observation: </span>
                Rationale explicitly establishes on-premise security isolation and benchmarks latency SLAs against hard compliance constraints.
              </div>
            </div>
          )}

          {/* TAB 3: ASSUMPTIONS */}
          {activeTab === 'assumptions' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Critical assumptions identified. If any assumption degrades, the decision requires automated re-evaluation:
              </p>
              {decision.assumptions.map((asm, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#11182A] border border-[#273249] flex items-start gap-3"
                >
                  <HelpCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-mono text-[10px] text-amber-400 uppercase font-bold mr-2">
                      Assumption #{idx + 1}:
                    </span>
                    <span className="text-slate-200 text-xs leading-relaxed">{asm}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: EVIDENCE */}
          {activeTab === 'evidence' && (
            <div className="space-y-3">
              {linkedEvidence.length > 0 ? (
                linkedEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-2 hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-cyan-400 font-bold">{ev.fileName}</span>
                      <Badge variant={ev.status === 'verified' ? 'success' : 'danger'} size="sm">
                        {ev.status}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-white">{ev.title}</p>
                    <p className="text-xs text-slate-400 leading-relaxed">{ev.summary}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-[#273249] text-[11px] text-slate-400 font-mono">
                      <span>Confidence: {ev.confidenceScore}%</span>
                      <span>{ev.fileSize}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-slate-400 bg-[#11182A] rounded-xl border border-[#273249]">
                  No formal evidence artifacts attached to this draft yet.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ALTERNATIVES */}
          {activeTab === 'alternatives' && (
            <div className="space-y-4">
              {decision.alternativesConsidered.map((alt, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-bold text-white">{alt.name}</h5>
                    <Badge variant="danger" size="sm">
                      Rejected
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-[#0D1222] border border-emerald-950/60">
                      <span className="text-emerald-400 font-semibold block mb-1">Pros:</span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                        {alt.pros.map((p, pIdx) => (
                          <li key={pIdx}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0D1222] border border-rose-950/60">
                      <span className="text-rose-400 font-semibold block mb-1">Cons:</span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                        {alt.cons.map((c, cIdx) => (
                          <li key={cIdx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40 text-[11px]">
                    <span className="font-semibold text-rose-300">Rejection Rationale: </span>
                    <span className="text-slate-300">{alt.rejectionReason}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 6: DEPENDENCIES */}
          {activeTab === 'dependencies' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-2">
                <span className="font-mono text-cyan-400 text-xs font-semibold">
                  Upstream Precedent
                </span>
                <p className="text-xs text-slate-300">
                  Relies on PostgreSQL 16 cluster deployment and pgvector HNSW compilation hooks in Docker baseline.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-2">
                <span className="font-mono text-violet-400 text-xs font-semibold">
                  Downstream Consequences
                </span>
                <p className="text-xs text-slate-300">
                  Enables semantic forensic search in Evidence Vault and eliminates Pinecone external egress subscription.
                </p>
              </div>
            </div>
          )}

          {/* TAB 7: OUTCOMES */}
          {activeTab === 'outcomes' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#11182A] border border-[#273249] space-y-2">
                <span className="text-xs font-bold uppercase font-mono text-cyan-400">
                  Target Expected Outcome
                </span>
                <p className="text-xs text-slate-200">{decision.expectedOutcome}</p>
              </div>
              {decision.actualOutcome && (
                <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-800/40 space-y-2">
                  <span className="text-xs font-bold uppercase font-mono text-emerald-400">
                    Observed Staging / Production Impact
                  </span>
                  <p className="text-xs text-slate-200">{decision.actualOutcome}</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 8: HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-3">
              {linkedRevisions.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3.5 rounded-xl bg-[#11182A] border border-[#273249] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-cyan-400">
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
        <div className="p-4 border-t border-[#273249] bg-[#11182A] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSimulateAction('Draft')}
            >
              Request Changes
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
            variant="cyan"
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
