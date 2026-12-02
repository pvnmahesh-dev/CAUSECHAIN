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
import { Search, Plus, FolderGit2, LayoutGrid, List, ArrowRight, Loader2 } from 'lucide-react';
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

  const totalDecisionsCount = projects.reduce((sum, p) => sum + p.decisionCount, 0);
  const avgHealthScore =
    projects.length > 0
      ? Math.round(projects.reduce((sum, p) => sum + p.healthScore, 0) / projects.length)
      : 0;

  return (
    <AppLayout>
      <div className="space-y-5 font-body">
        {/* Telemetry Strip */}
        {isLiveSource ? (
          <div
            role="status"
            className="arcade-well flex items-center gap-3 px-4 py-2.5 border-2 border-accent-2 text-xs font-body text-ink-2"
          >
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent-2 shrink-0" />
            <span>
              <strong className="text-accent-2">Live backend:</strong> Aggregating authorized architectural workspaces from PostgreSQL database.
            </span>
          </div>
        ) : (
          <DemoDataBanner message="Managing 4 active architectural workspaces. Live database synchronization active." />
        )}

        {/* Arcade Page Masthead */}
        <section
          aria-labelledby="projects-heading"
          className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="flex flex-wrap items-baseline gap-3">
              <h1
                id="projects-heading"
                className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
              >
                Bounded Workspaces
              </h1>
              <span className="text-xs font-bold num px-2 py-0.5 rounded-none bg-paper border border-rule text-accent-2 whitespace-nowrap">
                {projects.length} contexts
              </span>
            </div>
            <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
              Isolated system boundaries tracking decision provenance, causality graphs, and empirical evidence.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-4 pr-3 border-r-2 border-rule text-xs num">
              <div>
                <span className="text-muted font-bold block">Total ADRs</span>
                <span className="text-base font-black text-accent">{totalDecisionsCount}</span>
              </div>
              <div>
                <span className="text-muted font-bold block">Mean health</span>
                <span className="text-base font-black text-accent-2">{avgHealthScore}%</span>
              </div>
            </div>

            <Button
              variant="ochre"
              size="sm"
              className="min-h-[36px] shrink-0"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsModalOpen(true)}
            >
              Create Workspace
            </Button>
          </div>
        </section>

        {/* Search, Filter & View Controls */}
        <div className="arcade-well p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="relative w-full md:w-80">
            <Search
              className="h-3.5 w-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="projects-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search workspaces by name or tech stack"
              placeholder="Search workspaces by name or tech stack…"
              className="arcade-input w-full min-h-[36px] pl-9 pr-3 py-1.5 text-xs text-ink placeholder:text-muted"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <select
              id="projects-category-filter"
              aria-label="Filter workspaces by domain"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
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
              id="projects-sort-select"
              aria-label="Sort workspaces"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'activity' | 'decisions' | 'health')}
              className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
            >
              <option value="activity">Sort by Activity</option>
              <option value="decisions">Sort by Decisions</option>
              <option value="health">Sort by Health</option>
            </select>

            {/* View Mode Toggle */}
            <div
              role="group"
              aria-label="Workspace view layout"
              className="flex items-center border-2 border-rule rounded-none bg-paper p-0.5 ml-auto sm:ml-0"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
                aria-label="Grid view"
                title="Grid View"
                className={`arcade-motion-icon-btn min-h-[32px] min-w-[34px] flex items-center justify-center rounded-none focus-visible:outline-2 focus-visible:outline-focus ${
                  viewMode === 'grid'
                    ? 'bg-accent text-accent-ink font-bold'
                    : 'text-ink-2 hover:text-ink hover:bg-paper-3'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                aria-label="Table view"
                title="Table View"
                className={`arcade-motion-icon-btn min-h-[32px] min-w-[34px] flex items-center justify-center rounded-none focus-visible:outline-2 focus-visible:outline-focus ${
                  viewMode === 'table'
                    ? 'bg-accent text-accent-ink font-bold'
                    : 'text-ink-2 hover:text-ink hover:bg-paper-3'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Workspace Display: Loading, Empty State, or Grid vs Table */}
        {isLoading ? (
          <div className="arcade-well p-12 text-center">
            <Loader2 className="h-6 w-6 text-accent animate-spin mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-bold text-ink-2">
              Querying authorized workspaces from PostgreSQL…
            </p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="arcade-well p-8 text-center space-y-3">
            <FolderGit2 className="h-10 w-10 text-muted mx-auto" aria-hidden="true" />
            <h2 className="text-base font-black text-ink">No Architectural Workspaces Found</h2>
            <p className="text-sm text-ink-2 max-w-md mx-auto">
              {isLiveSource
                ? 'No workspaces are currently associated with your account in the PostgreSQL registry. Initialize a new bounded context to begin recording decisions and evidence.'
                : 'No demo workspaces matched your filter criteria.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button
                variant="ochre"
                size="sm"
                className="min-h-[36px]"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setIsModalOpen(true)}
              >
                Initialize Workspace
              </Button>
              {isLiveSource && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[36px]"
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
          <div className="arcade-stagger grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredProjects.map((proj) => (
              <ProjectCard
                key={proj.id}
                project={proj}
                onClick={() => handleProjectSelect(proj)}
              />
            ))}
          </div>
        ) : (
          <div className="arcade-well overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-body">
                <thead>
                  <tr className="bg-paper border-b-2 border-rule text-xs font-bold text-ink-2">
                    <th className="py-2.5 px-3 whitespace-nowrap">Workspace name</th>
                    <th className="py-2.5 px-3 whitespace-nowrap hidden md:table-cell">Domain category</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Decisions</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right hidden sm:table-cell">Evidence</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Health</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {filteredProjects.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => handleProjectSelect(p)}
                      className="arcade-cursor-row group cursor-pointer"
                    >
                      <td className="py-3 px-3 min-w-[160px] max-w-sm">
                        <p className="font-bold text-ink group-hover:text-accent-ink truncate">
                          {p.name}
                        </p>
                        <p className="text-xs text-muted group-hover:text-accent-ink/80 mt-0.5 line-clamp-1">
                          {p.description}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-ink-2 group-hover:text-accent-ink whitespace-nowrap hidden md:table-cell">
                        {p.category}
                      </td>
                      <td className="py-3 px-3 text-right num font-bold text-accent group-hover:text-accent-ink whitespace-nowrap">
                        {p.decisionCount}
                      </td>
                      <td className="py-3 px-3 text-right num font-bold text-accent-2 group-hover:text-accent-ink whitespace-nowrap hidden sm:table-cell">
                        {p.evidenceCount}
                      </td>
                      <td className="py-3 px-3 text-right num font-bold text-accent-2 group-hover:text-accent-ink whitespace-nowrap">
                        {p.healthScore}%
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge
                          variant={
                            p.status === 'active'
                              ? 'emerald'
                              : p.status === 'in-review'
                              ? 'ochre'
                              : 'neutral'
                          }
                          size="sm"
                          dot={false}
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleProjectSelect(p);
                          }}
                          className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-none border border-rule group-hover:border-accent-ink bg-paper-3 group-hover:bg-accent-ink text-ink group-hover:text-accent-2 font-bold text-xs focus-visible:outline-2 focus-visible:outline-focus"
                        >
                          <span>Open</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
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
