'use client';

import React, { useState, useEffect } from 'react';
import { DEMO_REVISIONS } from '@/data/mockData';
import { DecisionRevision } from '@/types';
import { History, GitCommit, User, Calendar, FileDiff, ArrowRight, CheckCircle2 } from 'lucide-react';
import { fetchProjects, fetchDecisionsByProject, fetchDecisionRevisions } from '@/services/api';
import { Badge } from '@/components/common/Badge';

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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 font-mono text-xs items-start">
      {/* Left Column: Stratigraphic Core Sample Timeline (4 Cols on lg) */}
      <div className="lg:col-span-4 p-3.5 rounded-[4px] border border-[#262F3E] bg-[#131720] space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-[#262F3E]">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <History className="h-4 w-4 text-amber-400" />
            <span>Stratigraphic Core (DEC-104)</span>
          </div>
          <span className="text-[10px] text-slate-400 font-bold">
            {revisions.length} Strata Layers
          </span>
        </div>

        {isLiveSource && (
          <div className="p-1.5 rounded-[2px] bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-[10px]">
            &bull; Live PostgreSQL audit revisions
          </div>
        )}

        {/* Stratigraphic Vertical Sedimentary Drill */}
        <div className="space-y-2 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-[#262F3E]">
          {revisions.map((rev, idx) => {
            const isSelected = rev.id === selectedRevId;
            return (
              <div
                key={rev.id}
                onClick={() => setSelectedRevId(rev.id)}
                className={`relative pl-8 pr-3 py-2.5 rounded-[3px] border cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-amber-400 bg-[#181F2B] shadow-sm'
                    : 'border-[#262F3E] bg-[#161B26] hover:border-[#3E4C63]'
                }`}
              >
                {/* Stratum node indicator */}
                <div
                  className={`absolute left-2 top-3 h-3.5 w-3.5 rounded-[2px] flex items-center justify-center font-bold text-[8px] z-10 ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-400 border border-[#2B3547]'
                  }`}
                >
                  {revisions.length - idx}
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-400 text-xs">
                    Layer {rev.version}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {rev.timestamp.split(' ')[0]}
                  </span>
                </div>

                <p className="text-[11px] text-slate-200 mt-0.5 line-clamp-1">
                  {rev.changeSummary}
                </p>

                <div className="text-[10px] text-slate-400 mt-1">
                  Author: <span className="text-slate-300 font-semibold">{rev.author.name}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Column: Comparative Specimen Desk & Field-by-Field Diff (8 Cols on lg) */}
      <div className="lg:col-span-8 space-y-4">
        {/* Comparison Header */}
        <div className="p-4 rounded-[4px] border border-[#262F3E] bg-[#131720] space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#262F3E] gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded-[2px] border border-amber-800/60">
                Layer {selectedRev.version}
              </span>
              <span className="text-slate-500">comparing with</span>
              <span className="text-xs font-bold text-slate-400 bg-[#161B26] px-2 py-0.5 rounded-[2px] border border-[#262F3E]">
                {previousRev ? `Layer ${previousRev.version}` : 'Origin Stratum'}
              </span>
            </div>

            <div className="text-[10px] text-slate-400">
              AUDIT SIGNATURE: {selectedRev.author.name.toUpperCase()} ({selectedRev.author.role.toUpperCase()})
            </div>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              Recorded Stratum Modification Summary
            </span>
            <p className="text-xs text-slate-200 bg-[#161B26] p-2.5 rounded-[2px] border border-[#262F3E] leading-relaxed">
              {selectedRev.changeSummary}
            </p>
          </div>
        </div>

        {/* Field-by-Field Modification Diff */}
        <div className="p-4 rounded-[4px] border border-[#262F3E] bg-[#131720] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#262F3E]">
            <span className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
              Field-by-Field Delta Matrix
            </span>
            <span className="text-[10px] text-slate-400">
              {selectedRev.changes.length} Modifications Logged
            </span>
          </div>

          <div className="space-y-2.5">
            {selectedRev.changes.map((ch, idx) => (
              <div
                key={idx}
                className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-2"
              >
                <span className="font-bold text-amber-400 uppercase text-[11px]">
                  Property: {ch.field}
                </span>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                  {/* Previous State */}
                  <div className="p-2 rounded-[2px] bg-rose-950/20 border border-rose-900/50 text-slate-300">
                    <span className="text-rose-400 text-[10px] font-bold block mb-0.5">
                      - Former State ({previousRev?.version || 'Initial'}):
                    </span>
                    <p className="text-rose-200/90 leading-relaxed">{ch.oldValue}</p>
                  </div>

                  {/* Updated State */}
                  <div className="p-2 rounded-[2px] bg-emerald-950/20 border border-emerald-900/50 text-slate-200">
                    <span className="text-emerald-400 text-[10px] font-bold block mb-0.5">
                      + Stratum State ({selectedRev.version}):
                    </span>
                    <p className="text-emerald-200/90 leading-relaxed">{ch.newValue}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Rationale Evolution Diff */}
          {selectedRev.reasoningDiff && (
            <div className="pt-2 border-t border-[#262F3E] space-y-2">
              <span className="text-[11px] uppercase font-bold text-slate-400 tracking-wider block">
                Rationale Evolution (Natural Language Delta)
              </span>

              {selectedRev.reasoningDiff.added.length > 0 && (
                <div className="p-2.5 rounded-[2px] bg-emerald-950/20 border border-emerald-900/50 space-y-1">
                  <span className="text-emerald-400 text-[10px] font-bold block">
                    + Newly Established Reasoning:
                  </span>
                  {selectedRev.reasoningDiff.added.map((line, lIdx) => (
                    <p key={lIdx} className="text-[11px] text-emerald-200/90">
                      &bull; {line}
                    </p>
                  ))}
                </div>
              )}

              {selectedRev.reasoningDiff.removed.length > 0 && (
                <div className="p-2.5 rounded-[2px] bg-rose-950/20 border border-rose-900/50 space-y-1">
                  <span className="text-rose-400 text-[10px] font-bold block">
                    - Deprecated / Invalidated Rationale:
                  </span>
                  {selectedRev.reasoningDiff.removed.map((line, lIdx) => (
                    <p key={lIdx} className="text-[11px] text-rose-200/90">
                      &bull; {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
