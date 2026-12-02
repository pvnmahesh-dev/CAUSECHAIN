'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, FolderGit2, Archive, ArrowRight, X } from 'lucide-react';
import { DEMO_DECISIONS, DEMO_PROJECTS, DEMO_EVIDENCE } from '@/data/mockData';
import { fetchProjects, searchProject } from '@/services/api';
import { useAnimatedDisclosure } from '@/lib/motion/useAnimatedDisclosure';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [liveResults, setLiveResults] = useState<{
    decisions?: Array<{ id: string; code: string; title: string; category?: string }>;
    evidence?: Array<{ id: string; title: string; fileName: string }>;
    scenarios?: Array<{ id: string; name: string }>;
  } | null>(null);

  const router = useRouter();
  const { shouldRender, isClosing } = useAnimatedDisclosure(isOpen);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      const resetTimer = setTimeout(() => setLiveResults(null), 0);
      return () => clearTimeout(resetTimer);
    }
    const handler = setTimeout(async () => {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const res = await searchProject(projects[0].id, trimmed);
          if (res?.results) {
            setLiveResults(res.results);
          }
        }
      } catch {
        // Fallback to local filter
      }
    }, 250);
    return () => clearTimeout(handler);
  }, [query]);

  if (!shouldRender) return null;

  const normalizedQuery = query.toLowerCase().trim();

  const matchingDecisions = liveResults?.decisions && liveResults.decisions.length > 0
    ? liveResults.decisions
    : DEMO_DECISIONS.filter(
      (d) =>
        d.title.toLowerCase().includes(normalizedQuery) ||
        d.code.toLowerCase().includes(normalizedQuery) ||
        (d.tags && d.tags.some((t: string) => t.toLowerCase().includes(normalizedQuery)))
    );

  const matchingProjects = DEMO_PROJECTS.filter(
    (p) =>
      p.name.toLowerCase().includes(normalizedQuery) ||
      p.description.toLowerCase().includes(normalizedQuery)
  );

  const matchingEvidence = liveResults?.evidence && liveResults.evidence.length > 0
    ? liveResults.evidence
    : DEMO_EVIDENCE.filter(
      (e) =>
        e.title.toLowerCase().includes(normalizedQuery) ||
        e.fileName.toLowerCase().includes(normalizedQuery)
    );

  const handleSelect = (url: string) => {
    onClose();
    router.push(url);
  };

  return (
    <div
      className={`fixed inset-0 z-[var(--z-modal)] flex items-start justify-center pt-16 sm:pt-24 p-4 font-body ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      <div
        data-state={isClosing ? 'closing' : 'open'}
        className="arcade-backdrop fixed inset-0 bg-shade/85"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global docket search"
        data-state={isClosing ? 'closing' : 'open'}
        className="arcade-modal-panel relative w-full max-w-2xl rounded-card border-2 border-ink bg-paper-2 text-ink shadow-[var(--shadow-card)] overflow-hidden flex flex-col max-h-[75vh]"
      >
        {/* Input box */}
        <div className="arcade-crt-grille flex items-center px-4 py-3 border-b-2 border-rule bg-paper-3 gap-3">
          <Search className="relative z-10 h-4 w-4 text-accent shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search forensic docket by code (DEC-104), keyword, or hash..."
            aria-label="Search forensic docket"
            className="arcade-input relative z-10 w-full px-2.5 py-1.5 text-sm placeholder:text-muted font-body"
            autoFocus
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="arcade-motion-icon-btn relative z-10 p-1.5 rounded-none border-2 border-rule bg-paper-2 text-ink-2 hover:text-ink hover:border-accent-2 focus-visible:outline-2 focus-visible:outline-focus"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <kbd className="relative z-10 hidden sm:inline-block px-1.5 py-0.5 text-xs font-mono text-ink-2 bg-paper border border-rule rounded-none">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="overflow-y-auto p-3 space-y-4 max-h-[60vh]">
          {/* Decisions */}
          <div>
            <div className="flex items-center justify-between text-xs font-body font-bold text-accent px-2 py-1 border-b border-rule">
              <span>Decision Docket ({matchingDecisions.length})</span>
            </div>
            <div className="space-y-1 mt-1.5">
              {matchingDecisions.slice(0, 5).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelect(`/decisions?selected=${d.id}`)}
                  className="w-full text-left flex items-center justify-between p-2 rounded-none arcade-cursor-row border border-transparent hover:border-ink group focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
                    <span className="font-mono text-xs font-bold text-accent group-hover:text-accent-2 bg-paper px-1.5 py-0.5 rounded-none border border-accent shrink-0">
                      {d.code}
                    </span>
                    <span className="text-xs font-bold text-ink group-hover:text-accent-ink truncate">
                      {d.title}
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-accent-2 group-hover:text-accent-ink shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {/* Evidence */}
          <div>
            <div className="flex items-center justify-between text-xs font-body font-bold text-accent-2 px-2 py-1 border-b border-rule">
              <span>Evidence Artifacts ({matchingEvidence.length})</span>
            </div>
            <div className="space-y-1 mt-1.5">
              {matchingEvidence.slice(0, 3).map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => handleSelect('/evidence')}
                  className="w-full text-left flex items-center justify-between p-2 rounded-none arcade-cursor-row border border-transparent hover:border-ink group focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
                    <Archive className="h-4 w-4 text-accent-2 group-hover:text-accent-ink shrink-0" aria-hidden="true" />
                    <div className="truncate min-w-0">
                      <p className="text-xs font-bold text-ink group-hover:text-accent-ink truncate">
                        {e.title}
                      </p>
                      <p className="text-xs text-muted group-hover:text-accent-ink/80 font-mono truncate">
                        {e.fileName}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-accent-2 group-hover:text-accent-ink shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {/* Workspaces */}
          <div>
            <div className="flex items-center justify-between text-xs font-body font-bold text-crt-c px-2 py-1 border-b border-rule">
              <span>Workspaces ({matchingProjects.length})</span>
            </div>
            <div className="space-y-1 mt-1.5">
              {matchingProjects.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelect('/projects')}
                  className="w-full text-left flex items-center justify-between p-2 rounded-none arcade-cursor-row border border-transparent hover:border-ink group focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
                    <FolderGit2 className="h-4 w-4 text-crt-c group-hover:text-accent-ink shrink-0" aria-hidden="true" />
                    <span className="text-xs font-bold text-ink group-hover:text-accent-ink truncate">
                      {p.name}
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-accent-2 group-hover:text-accent-ink shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t-2 border-rule bg-paper-3 text-xs text-ink-2 font-body flex items-center justify-between gap-2">
          <span>Search index spans 9 forensic modules (PostgreSQL &amp; MongoDB)</span>
          <div className="flex items-center gap-2 shrink-0">
            <span>Navigate</span>
            <kbd className="px-1.5 py-0.5 bg-paper border border-rule rounded-none font-mono text-xs">↑↓</kbd>
            <span>Select</span>
            <kbd className="px-1.5 py-0.5 bg-paper border border-rule rounded-none font-mono text-xs">↵</kbd>
          </div>
        </div>
      </div>
    </div>
  );
};
