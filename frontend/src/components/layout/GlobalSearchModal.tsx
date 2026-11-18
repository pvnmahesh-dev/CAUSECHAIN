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

  const [liveResults, setLiveResults] = useState<any | null>(null);

  useEffect(() => {
    if (!query.trim()) {
      setLiveResults(null);
      return;
    }
    const handler = setTimeout(async () => {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const res = await searchProject(projects[0].id, query.trim());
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
  const isLive = Boolean(liveResults?.decisions?.length || liveResults?.evidence?.length || liveResults?.scenarios?.length);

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
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4">
      <div className="fixed inset-0 bg-[#080B16]/80 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-2xl rounded-2xl border border-[#273249] bg-[#11182A] shadow-2xl shadow-black overflow-hidden flex flex-col max-h-[75vh]">
        {/* Input box */}
        <div className="flex items-center px-4 py-3.5 border-b border-[#273249] bg-[#0D1222] gap-3">
          <Search className="h-5 w-5 text-cyan-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type to search decisions, evidence, projects, or council findings..."
            autoFocus
            className="flex-1 bg-transparent text-slate-100 placeholder-slate-400 text-sm focus:outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="text-[10px] font-mono bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700">
            ESC
          </kbd>
        </div>

        {/* Dataset source indicator */}
        <div className="px-4 py-1.5 bg-[#0D1222] border-b border-[#273249] flex items-center justify-between text-[11px] font-mono">
          {isLive ? (
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Workspace Search
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-400">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Sample Search Dataset
            </span>
          )}
          <span className="text-slate-400 text-[10px]">
            {isLive ? 'PostgreSQL & MongoDB' : 'Demonstration Data'}
          </span>
        </div>

        {/* Results Container */}
        <div className="overflow-y-auto p-4 space-y-4 text-xs">
          {/* Decisions */}
          {matchingDecisions.length > 0 && (
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                Decisions ({matchingDecisions.length})
              </p>
              <div className="space-y-1">
                {matchingDecisions.map((d: any) => (
                  <button
                    key={d.id}
                    onClick={() => handleSelect('/decisions')}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-[#172036] border border-transparent hover:border-[#273249] transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3 truncate">
                      <GitPullRequestDraft className="h-4 w-4 text-cyan-400 shrink-0" />
                      <div className="truncate">
                        <span className="font-mono text-cyan-300 mr-2 font-semibold">{d.code}</span>
                        <span className="text-slate-200 group-hover:text-white font-medium">
                          {d.title}
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Projects */}
          {matchingProjects.length > 0 && (
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                Projects ({matchingProjects.length})
              </p>
              <div className="space-y-1">
                {matchingProjects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelect('/projects')}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-[#172036] border border-transparent hover:border-[#273249] transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3 truncate">
                      <FolderGit2 className="h-4 w-4 text-violet-400 shrink-0" />
                      <div className="truncate">
                        <span className="text-slate-200 group-hover:text-white font-medium mr-2">
                          {p.name}
                        </span>
                        <span className="text-slate-400 text-[11px] truncate">{p.category}</span>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Evidence */}
          {matchingEvidence.length > 0 && (
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                Evidence Items ({matchingEvidence.length})
              </p>
              <div className="space-y-1">
                {matchingEvidence.map((e: any) => (
                  <button
                    key={e.id}
                    onClick={() => handleSelect('/evidence')}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-[#172036] border border-transparent hover:border-[#273249] transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3 truncate">
                      <Archive className="h-4 w-4 text-amber-400 shrink-0" />
                      <div className="truncate">
                        <span className="text-slate-200 group-hover:text-white font-medium mr-2">
                          {e.title}
                        </span>
                        <span className="text-slate-400 font-mono text-[10px]">({e.fileName})</span>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingDecisions.length === 0 &&
            matchingProjects.length === 0 &&
            matchingEvidence.length === 0 && (
              <div className="text-center py-8 text-slate-400 space-y-1">
                <p className="text-sm font-medium">No results found for &quot;{query}&quot;</p>
                <p className="text-xs text-slate-400">
                  Try searching for &quot;pgvector&quot;, &quot;Redis&quot;, &quot;Gemini&quot;, or &quot;Kafka&quot;.
                </p>
              </div>
            )}
        </div>

        {/* Footer shortcuts */}
        <div className="p-3 border-t border-[#273249] bg-[#0D1222] flex items-center justify-between text-[11px] text-slate-400">
          <span>Tip: Jump quickly between decisions, evidence, and projects</span>
          <span className="font-mono text-cyan-400">Quick Navigation Active</span>
        </div>
      </div>
    </div>
  );
};
