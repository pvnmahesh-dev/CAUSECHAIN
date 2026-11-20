'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { CreateProjectModal } from '@/components/projects/CreateProjectModal';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { DEMO_PROJECTS } from '@/data/mockData';
import { Project } from '@/types';
import { Search, Plus, FolderGit2, LayoutGrid, List, ArrowRight, ShieldCheck, GitPullRequestDraft, Archive, Loader2 } from 'lucide-react';
import { fetchProjects } from '@/services/api';
import { useAuth } from '@/lib/auth/authContext';

export default function ProjectsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'activity' | 'decisions' | 'health'>('activity');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLiveSource, setIsLiveSource] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadProjects() {
      if (authLoading) return;

      setIsLoading(true);
      if (isAuthenticated) {
        try {
          const liveProjs = await fetchProjects();
          if (isMounted) {
            setProjects(liveProjs);
            setIsLiveSource(true);
          }
        } catch (err) {
          console.error('Failed to fetch authenticated projects:', err);
          if (isMounted) {
            setProjects([]);
            setIsLiveSource(true);
          }
        }
      } else {
        if (isMounted) {
          setProjects(DEMO_PROJECTS);
          setIsLiveSource(false);
        }
      }
      if (isMounted) {
        setIsLoading(false);
      }
    }
    loadProjects();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, authLoading]);

  const categories = ['all', 'Database & Search', 'Security & Auth', 'AI Platform', 'Data Pipeline'];

  const filteredProjects = projects
    .filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.description.toLowerCase().includes(search.toLowerCase()) ||
        p.tags.some((t) => t.toLowerCase().includes(search.toLowerCase()));
      const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === 'decisions') return b.decisionCount - a.decisionCount;
      if (sortBy === 'health') return b.healthScore - a.healthScore;
      return 0;
    });

  const handleCreated = (newProj: Project) => {
    setProjects([newProj, ...projects]);
  };

  const handleProjectSelect = (project: Project) => {
    router.push(`/decisions?project=${project.id}`);
  };

  return (
    <AppLayout>
      <div className="space-y-4 font-mono">
        {/* Telemetry Strip */}
        {isLiveSource ? (
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-[3px] bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              <strong>LIVE BACKEND:</strong> Aggregating authorized architectural workspaces from PostgreSQL database.
            </span>
          </div>
        ) : (
          <DemoDataBanner message="Managing 4 active architectural workspaces. Live database synchronization active." />
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#262F3E]">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-[2px] bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">
                <FolderGit2 className="h-3.5 w-3.5" />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight font-sans">
                Architectural Workspaces
              </h1>
              <span className="text-xs text-slate-400 font-mono">
                ({projects.length} Bounded Contexts)
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Isolated system boundaries tracking decision provenance, causality graphs, and empirical evidence.
            </p>
          </div>

          <Button
            variant="ochre"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsModalOpen(true)}
          >
            Create Workspace
          </Button>
        </div>

        {/* Search, Filter & View Controls */}
        <div className="p-3 rounded-[3px] border border-[#262F3E] bg-[#131720] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] w-full sm:w-80">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search workspaces by name or tech stack..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-2 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
            >
              <option value="all">All Domains</option>
              {categories
                .filter((c) => c !== 'all')
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-2 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
            >
              <option value="activity">Sort by Activity</option>
              <option value="decisions">Sort by Decisions</option>
              <option value="health">Sort by Health</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex items-center border border-[#262F3E] rounded-[2px] bg-[#161B26] p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1 rounded-[2px] transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-amber-950/60 text-amber-300 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1 rounded-[2px] transition-colors ${
                  viewMode === 'table'
                    ? 'bg-amber-950/60 text-amber-300 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Table View"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Workspace Display: Loading, Empty State, or Grid vs Table */}
        {isLoading ? (
          <div className="p-12 text-center border border-[#262F3E] rounded-[3px] bg-[#131720]">
            <Loader2 className="h-6 w-6 text-amber-400 animate-spin mx-auto mb-2" />
            <p className="text-xs text-slate-300">Querying authorized workspaces from PostgreSQL...</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="p-8 text-center border border-[#262F3E] rounded-[3px] bg-[#131720]">
            <FolderGit2 className="h-10 w-10 text-slate-500 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-200">No Architectural Workspaces Found</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto mt-1 mb-4">
              {isLiveSource
                ? 'No workspaces are currently associated with your account in the PostgreSQL registry. Initialize a new bounded context to begin recording decisions and evidence.'
                : 'No demo workspaces matched your filter criteria.'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="ochre"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setIsModalOpen(true)}
              >
                Initialize Workspace
              </Button>
              {isLiveSource && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProjects(DEMO_PROJECTS);
                    setIsLiveSource(false);
                  }}
                >
                  Load Demo Workspaces
                </Button>
              )}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
            {filteredProjects.map((proj) => (
              <ProjectCard
                key={proj.id}
                project={proj}
                onClick={() => handleProjectSelect(proj)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#161B26] border-b border-[#262F3E] text-[10px] text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Workspace Name</th>
                    <th className="p-3">Domain Category</th>
                    <th className="p-3">Decisions</th>
                    <th className="p-3">Evidence</th>
                    <th className="p-3">Health</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262F3E]">
                  {filteredProjects.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => handleProjectSelect(p)}
                      className="hover:bg-[#181F2B] cursor-pointer transition-colors"
                    >
                      <td className="p-3">
                        <p className="font-bold text-slate-100 font-sans">{p.name}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{p.description}</p>
                      </td>
                      <td className="p-3 text-slate-300 uppercase text-[10px]">{p.category}</td>
                      <td className="p-3 text-amber-400 font-bold">{p.decisionCount}</td>
                      <td className="p-3 text-emerald-400 font-bold">{p.evidenceCount}</td>
                      <td className="p-3">
                        <span className="font-bold text-emerald-400">{p.healthScore}%</span>
                      </td>
                      <td className="p-3">
                        <Badge
                          variant={
                            p.status === 'active'
                              ? 'emerald'
                              : p.status === 'in-review'
                              ? 'ochre'
                              : 'neutral'
                          }
                          size="sm"
                          dot
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        <Button variant="ghost" size="sm" icon={<ArrowRight className="h-3 w-3" />}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Create Project Modal */}
        <CreateProjectModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onCreated={handleCreated}
        />
      </div>
    </AppLayout>
  );
}
