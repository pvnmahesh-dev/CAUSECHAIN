'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { DEMO_REVISIONS } from '@/data/mockData';
import { DecisionRevision } from '@/types';
import { History, ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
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

  const selectedIndex = Math.max(
    0,
    revisions.findIndex((r) => r.id === selectedRevId)
  );
  const selectedRev = revisions[selectedIndex] || revisions[0];
  const previousRevIndex = selectedIndex + 1;
  const previousRev =
    previousRevIndex < revisions.length ? revisions[previousRevIndex] : null;
  const newerRev = selectedIndex > 0 ? revisions[selectedIndex - 1] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 font-body text-xs items-start">
      {/* Left Column: Stratigraphic Core Sample Timeline (4 Cols on lg) */}
      <section
        aria-label="Stratigraphic revision timeline"
        className="lg:col-span-4 arcade-well overflow-hidden min-w-0"
      >
        <div className="arcade-crt-grille px-4 py-3 border-b-2 border-rule bg-paper-3 flex items-center justify-between gap-2">
          <div className="relative z-10 flex items-center gap-2 font-black text-sm text-ink min-w-0">
            <History className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            <span className="truncate">Stratigraphic core (DEC-104)</span>
          </div>
          <span className="relative z-10 text-xs text-accent-2 font-bold num shrink-0">
            {revisions.length} layers
          </span>
        </div>

        <div className="p-3.5 space-y-3">
          {isLiveSource && (
            <div
              role="status"
              className="px-2.5 py-1.5 rounded-none bg-paper border-2 border-accent-2 text-accent-2 text-xs font-bold flex items-center gap-2"
            >
              <span aria-hidden="true" className="h-2 w-2 rounded-none bg-accent-2 shrink-0" />
              <span>Live PostgreSQL audit revisions</span>
            </div>
          )}

          {/* Stratigraphic Vertical Sedimentary Drill */}
          <div className="space-y-2 relative before:absolute before:inset-y-2 before:left-3.5 before:w-[2px] before:bg-rule">
            {revisions.map((rev, idx) => {
              const isSelected = rev.id === selectedRev.id;
              return (
                <button
                  key={rev.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedRevId(rev.id)}
                  className={`arcade-motion-card relative w-full text-left pl-9 pr-3 py-3 rounded-card border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    isSelected
                      ? 'border-ink bg-accent text-accent-ink shadow-[4px_4px_0_var(--color-accent-2)]'
                      : 'border-rule bg-paper text-ink hover:border-accent-2 hover:bg-paper-3'
                  }`}
                >
                  {/* Stratum layer marker */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-1.5 top-3.5 h-4 w-4 rounded-none flex items-center justify-center font-bold text-xs z-10 border num ${isSelected
                      ? 'bg-paper text-accent-2 border-ink'
                      : 'bg-paper-2 text-ink-2 border-rule'
                      }`}
                  >
                    {revisions.length - idx}
                  </span>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-bold text-xs num ${isSelected ? 'text-accent-ink' : 'text-accent'
                        }`}
                    >
                      Layer {rev.version}
                    </span>
                    <span
                      className={`text-xs num ${isSelected ? 'text-accent-ink/85 font-bold' : 'text-muted'
                        }`}
                    >
                      {rev.timestamp.split(' ')[0]}
                    </span>
                  </div>

                  <p
                    className={`text-xs mt-1 line-clamp-2 leading-relaxed ${isSelected ? 'text-accent-ink font-bold' : 'text-ink-2'
                      }`}
                  >
                    {rev.changeSummary}
                  </p>

                  <div
                    className={`text-xs mt-1.5 ${isSelected ? 'text-accent-ink/85' : 'text-muted'
                      }`}
                  >
                    Author:{' '}
                    <span className={isSelected ? 'font-bold text-accent-ink' : 'font-bold text-ink'}>
                      {rev.author.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Column: Comparative Specimen Desk & Field-by-Field Diff (8 Cols on lg) */}
      <div key={selectedRev.id} className="arcade-tab-panel lg:col-span-8 space-y-5 min-w-0">
        {/* Comparison Header & Stratum Navigation */}
        <section
          aria-label="Selected historical stratum summary"
          className="arcade-well overflow-hidden"
        >
          <div className="arcade-crt-grille px-4 py-3.5 border-b-2 border-rule bg-paper-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative z-10 flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold text-accent-ink bg-accent px-2 py-0.5 rounded-none border border-ink num">
                Layer {selectedRev.version}
              </span>
              <span className="text-ink-2 font-bold">comparing with</span>
              <span className="text-xs font-mono font-bold text-ink bg-paper px-2 py-0.5 rounded-none border border-rule num">
                {previousRev ? `Layer ${previousRev.version}` : 'Origin stratum'}
              </span>
            </div>

            {/* Chronological Stepper Controls */}
            <div className="relative z-10 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!previousRev}
                onClick={() => previousRev && setSelectedRevId(previousRev.id)}
                className="arcade-motion-icon-btn inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-none border-2 border-rule bg-paper text-ink text-xs font-bold hover:border-accent-2 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-focus"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Older</span>
              </button>
              <button
                type="button"
                disabled={!newerRev}
                onClick={() => newerRev && setSelectedRevId(newerRev.id)}
                className="arcade-motion-icon-btn inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-none border-2 border-rule bg-paper text-ink text-xs font-bold hover:border-accent-2 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-focus"
              >
                <span>Newer</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <Link
                href={`/decisions?selected=${selectedRev.decisionId}`}
                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-xs font-bold text-accent-2 hover:text-accent underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <span>Open docket record</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="p-4 space-y-3 bg-paper-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                <strong className="text-ink">Audit signature:</strong> {selectedRev.author.name} ({selectedRev.author.role})
              </span>
              <span className="num">Committed {selectedRev.timestamp}</span>
            </div>

            <div className="pt-2 border-t border-rule">
              <h2 className="text-xs font-mono font-bold text-ink-2 mb-1.5 max-w-none">
                Recorded stratum modification summary
              </h2>
              <p className="text-sm text-ink bg-paper p-3.5 border-l-2 border-accent leading-relaxed max-w-none">
                {selectedRev.changeSummary}
              </p>
            </div>
          </div>
        </section>

        {/* Field-by-Field Two-Player Modification Diff */}
        <section
          aria-label="Field-by-field delta matrix"
          className="arcade-well overflow-hidden"
        >
          <div className="px-4 py-3 border-b-2 border-rule bg-paper-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-ink">
              Field-by-field delta matrix
            </h2>
            <span className="text-xs font-bold text-accent-2 num">
              {selectedRev.changes.length} modifications logged
            </span>
          </div>

          <div className="p-4 space-y-4">
            {selectedRev.changes.map((ch, idx) => (
              <div
                key={idx}
                className="border-2 border-rule bg-paper overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-paper-3 border-b border-rule flex items-center justify-between">
                  <span className="font-bold text-accent text-xs capitalize">
                    Property: {ch.field}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-rule text-xs">
                  {/* Previous State (CRT Red) */}
                  <div className="p-3.5 border-t-4 border-t-crt-r space-y-1.5">
                    <span className="text-crt-r text-xs font-bold block">
                      Former state ({previousRev?.version || 'Initial'})
                    </span>
                    <p className="text-ink-2 leading-relaxed">{ch.oldValue}</p>
                  </div>

                  {/* Updated State (Acid) */}
                  <div className="p-3.5 border-t-4 border-t-accent-2 space-y-1.5">
                    <span className="text-accent-2 text-xs font-bold block">
                      Stratum state ({selectedRev.version})
                    </span>
                    <p className="text-ink leading-relaxed font-bold">{ch.newValue}</p>
                  </div>
                </div>
              </div>
            ))}

            {/* Rationale Evolution Diff */}
            {selectedRev.reasoningDiff && (
              <div className="pt-4 border-t-2 border-rule space-y-3">
                <h3 className="text-xs font-bold text-ink">
                  Rationale evolution (natural language delta)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedRev.reasoningDiff.added.length > 0 && (
                    <div className="p-3.5 bg-paper border-2 border-rule border-t-4 border-t-accent-2 space-y-2">
                      <span className="text-accent-2 text-xs font-bold block">
                        Newly established reasoning
                      </span>
                      <ul className="divide-y divide-rule text-xs text-ink">
                        {selectedRev.reasoningDiff.added.map((line, lIdx) => (
                          <li key={lIdx} className="py-1.5 leading-relaxed">
                            + {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedRev.reasoningDiff.removed.length > 0 && (
                    <div className="p-3.5 bg-paper border-2 border-rule border-t-4 border-t-crt-r space-y-2">
                      <span className="text-crt-r text-xs font-bold block">
                        Deprecated / invalidated rationale
                      </span>
                      <ul className="divide-y divide-rule text-xs text-ink-2">
                        {selectedRev.reasoningDiff.removed.map((line, lIdx) => (
                          <li key={lIdx} className="py-1.5 leading-relaxed">
                            - {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
