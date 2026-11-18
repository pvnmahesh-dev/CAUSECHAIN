'use client';

import React, { useState, useEffect } from 'react';
import { DEMO_REVISIONS } from '@/data/mockData';
import { DecisionRevision } from '@/types';
import { History } from 'lucide-react';
import { fetchProjects, fetchDecisionsByProject, fetchDecisionRevisions } from '@/services/api';

export const RevisionComparisonView: React.FC = () => {
  const [revisions, setRevisions] = useState<DecisionRevision[]>(DEMO_REVISIONS);
  const [selectedRevId, setSelectedRevId] = useState<string>(DEMO_REVISIONS[0].id);

  const [isLiveSource, setIsLiveSource] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadRevisions() {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const decResult = await fetchDecisionsByProject(projects[0].id);
          if (decResult && decResult.decisions && decResult.decisions.length > 0) {
            const liveRevs = await fetchDecisionRevisions(projects[0].id, decResult.decisions[0].id);
            if (isMounted && liveRevs && liveRevs.length > 0) {
              setRevisions(liveRevs);
              setSelectedRevId(liveRevs[0].id);
              setIsLiveSource(true);
            }
          }
        }
      } catch {
        // Fallback to DEMO_REVISIONS
      }
    }
    loadRevisions();
    return () => {
      isMounted = false;
    };
  }, []);

  const selectedRev = revisions.find((r) => r.id === selectedRevId) || revisions[0];
  const previousRevIndex = revisions.findIndex((r) => r.id === selectedRevId) + 1;
  const previousRev =
    previousRevIndex < revisions.length ? revisions[previousRevIndex] : null;

  return (
    <div className="space-y-6">
      {/* Revision Selection Timeline Bar */}
      <div className="p-4 rounded-2xl border border-[#273249] bg-[#11182A] space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-[#273249]">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <History className="h-4 w-4 text-cyan-400" />
            <span>Decision Revision Timeline (DEC-104)</span>
            {isLiveSource ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-950/60 border border-emerald-800/60 text-emerald-400">
                Live PostgreSQL Revisions
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-950/60 border border-amber-800/60 text-amber-400">
                Sample Revision Dataset
              </span>
            )}
          </div>
          <span className="font-mono text-xs text-slate-400">
            {revisions.length} Revisions Recorded
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
          {revisions.map((rev) => {
            const isSelected = rev.id === selectedRevId;
            return (
              <button
                key={rev.id}
                onClick={() => setSelectedRevId(rev.id)}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left shrink-0 transition-all ${
                  isSelected
                    ? 'border-cyan-400 bg-[#172036] shadow-lg shadow-cyan-950/20'
                    : 'border-[#273249] bg-[#0D1222] hover:border-slate-600'
                }`}
              >
                <div
                  className={`h-7 w-7 rounded-lg flex items-center justify-center font-mono font-bold text-xs ${
                    isSelected
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {rev.version}
                </div>
                <div className="text-xs">
                  <p className="font-semibold text-slate-200 leading-tight">
                    {rev.author.name}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                    {rev.timestamp.split(' ')[0]}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Comparison Diff Box */}
      <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#273249] gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-cyan-400">
                Comparing {selectedRev.version}
              </span>
              <span className="text-slate-500">with</span>
              <span className="font-mono text-xs text-slate-400">
                {previousRev ? previousRev.version : 'Initial Draft'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">{selectedRev.changeSummary}</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
            <span>Author: {selectedRev.author.name} ({selectedRev.author.role})</span>
          </div>
        </div>

        {/* Changes Table */}
        <div>
          <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold mb-3">
            Field-by-Field Modification Diff
          </h4>
          <div className="space-y-3">
            {selectedRev.changes.map((ch, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#0D1222] border border-[#273249] space-y-2 text-xs"
              >
                <span className="font-mono text-[11px] font-bold text-cyan-400 uppercase">
                  {ch.field}
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  {/* Previous */}
                  <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40 text-slate-300">
                    <span className="text-rose-400 font-mono text-[10px] font-semibold block mb-1">
                      - Previous ({previousRev?.version || 'Initial'}):
                    </span>
                    <p className="font-mono text-rose-200/90">{ch.oldValue}</p>
                  </div>
                  {/* New */}
                  <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-900/40 text-slate-200">
                    <span className="text-emerald-400 font-mono text-[10px] font-semibold block mb-1">
                      + Updated ({selectedRev.version}):
                    </span>
                    <p className="font-mono text-emerald-200/90">{ch.newValue}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reasoning Diff */}
        {selectedRev.reasoningDiff && (
          <div className="pt-2 border-t border-[#273249] space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
              Reasoning Evolution Rationale
            </h4>
            <div className="space-y-2 text-xs">
              {selectedRev.reasoningDiff.added.map((item, idx) => (
                <div
                  key={`add-${idx}`}
                  className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-900/40 text-emerald-300 flex items-start gap-2"
                >
                  <span className="font-bold text-emerald-400 font-mono">+</span>
                  <span>{item}</span>
                </div>
              ))}
              {selectedRev.reasoningDiff.removed.map((item, idx) => (
                <div
                  key={`rem-${idx}`}
                  className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40 text-rose-300 flex items-start gap-2"
                >
                  <span className="font-bold text-rose-400 font-mono">-</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
