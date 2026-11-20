'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, GitPullRequestDraft, FolderGit2, Archive, ArrowRight, X } from 'lucide-react';
import { DEMO_DECISIONS, DEMO_PROJECTS, DEMO_EVIDENCE } from '@/data/mockData';
import { fetchProjects, searchProject } from '@/services/api';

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

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4">
      <div className="fixed inset-0 bg-[#0D0F14]/85 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-2xl rounded-[4px] border border-[#262F3E] bg-[#131720] shadow-2xl shadow-black overflow-hidden flex flex-col max-h-[75vh]">
        {/* Input box */}
        <div className="flex items-center px-4 py-3 border-b border-[#262F3E] bg-[#161B26] gap-3">
          <Search className="h-4 w-4 text-amber-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search forensic docket by code (DEC-104), keyword, or hash..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-400 focus:outline-none font-mono"
            autoFocus
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-[#1F2636] border border-[#262F3E] rounded-[2px]">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="overflow-y-auto p-3 space-y-4 max-h-[60vh]">
          {/* Decisions */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono text-amber-400 uppercase tracking-wider px-2 py-1">
              <span>Decision Docket ({matchingDecisions.length})</span>
            </div>
            <div className="space-y-1 mt-1">
              {matchingDecisions.slice(0, 5).map((d) => (
                <div
                  key={d.id}
                  onClick={() => handleSelect(`/decisions?selected=${d.id}`)}
                  className="flex items-center justify-between p-2 rounded-[3px] hover:bg-[#1B212D] border border-transparent hover:border-[#262F3E] cursor-pointer group transition-colors"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <span className="font-mono text-xs font-bold text-amber-400 bg-amber-950/40 px-1.5 py-0.5 rounded-[2px] border border-amber-800/60 shrink-0">
                      {d.code}
                    </span>
                    <span className="text-xs text-slate-200 truncate group-hover:text-amber-200">
                      {d.title}
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-amber-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              ))}
            </div>
          </div>

          {/* Evidence */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-400 uppercase tracking-wider px-2 py-1">
              <span>Evidence Artifacts ({matchingEvidence.length})</span>
            </div>
            <div className="space-y-1 mt-1">
              {matchingEvidence.slice(0, 3).map((e) => (
                <div
                  key={e.id}
                  onClick={() => handleSelect('/evidence')}
                  className="flex items-center justify-between p-2 rounded-[3px] hover:bg-[#1B212D] border border-transparent hover:border-[#262F3E] cursor-pointer group transition-colors"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <Archive className="h-4 w-4 text-emerald-400 shrink-0" />
                    <div className="truncate">
                      <p className="text-xs text-slate-200 truncate group-hover:text-emerald-200">
                        {e.title}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono truncate">{e.fileName}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-emerald-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              ))}
            </div>
          </div>

          {/* Workspaces */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono text-blue-400 uppercase tracking-wider px-2 py-1">
              <span>Workspaces ({matchingProjects.length})</span>
            </div>
            <div className="space-y-1 mt-1">
              {matchingProjects.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  onClick={() => handleSelect('/projects')}
                  className="flex items-center justify-between p-2 rounded-[3px] hover:bg-[#1B212D] border border-transparent hover:border-[#262F3E] cursor-pointer group transition-colors"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <FolderGit2 className="h-4 w-4 text-blue-400 shrink-0" />
                    <span className="text-xs text-slate-200 truncate group-hover:text-blue-200">
                      {p.name}
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-blue-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#262F3E] bg-[#161B26] text-[11px] text-slate-400 font-mono flex items-center justify-between">
          <span>Search index spans 9 forensic modules &bull; PostgreSQL &amp; MongoDB</span>
          <div className="flex items-center gap-2">
            <span>Navigate</span>
            <kbd className="px-1 py-0.5 bg-[#1F2636] border border-[#262F3E] rounded-[2px]">↑↓</kbd>
            <span>Select</span>
            <kbd className="px-1 py-0.5 bg-[#1F2636] border border-[#262F3E] rounded-[2px]">↵</kbd>
          </div>
        </div>
      </div>
    </div>
  );
};
