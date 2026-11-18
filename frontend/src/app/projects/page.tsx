'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { CreateProjectModal } from '@/components/projects/CreateProjectModal';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { DEMO_PROJECTS } from '@/data/mockData';
import { Project } from '@/types';
import { Search, Plus } from 'lucide-react';

export default function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>(DEMO_PROJECTS);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'activity' | 'decisions' | 'health'>('activity');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const categories = ['all', 'Database & Search', 'Security & Auth', 'AI Platform', 'Data Pipeline'];

  const filteredProjects = projects
    .filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.description.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === 'decisions') return b.decisionCount - a.decisionCount;
      if (sortBy === 'health') return b.healthScore - a.healthScore;
      return 0; // Default activity
    });

  const handleCreated = (newProj: Project) => {
    setProjects([newProj, ...projects]);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <DemoDataBanner message="Managing 4 active architectural decision workspaces. Real git repo ingestion activates in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Architectural Workspaces
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Isolated project boundaries tracking decision provenance and empirical evidence.
            </p>
          </div>

          <Button
            variant="cyan"
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            Create Workspace
          </Button>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-[#273249] bg-[#11182A]">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] w-full sm:w-80">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects by name or technology..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="all">All Categories</option>
              {categories
                .filter((c) => c !== 'all')
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </select>

            {/* Sort Filter */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'activity' | 'decisions' | 'health')}
              className="px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="activity">Sort by Activity</option>
              <option value="decisions">Most Decisions</option>
              <option value="health">Highest Health</option>
            </select>
          </div>
        </div>

        {/* Project Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onClick={() => setSelectedProject(project)}
            />
          ))}
        </div>

        {filteredProjects.length === 0 && (
          <div className="p-12 text-center text-slate-400 bg-[#11182A] rounded-2xl border border-[#273249]">
            No projects matched the search criteria.
          </div>
        )}

        {/* Selected Project Quick Inspect Modal */}
        {selectedProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setSelectedProject(null)}
            />
            <div className="relative w-full max-w-lg rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-2xl space-y-4 text-xs">
              <div className="flex items-start justify-between border-b border-[#273249] pb-3">
                <div>
                  <span className="font-mono text-[10px] uppercase text-cyan-400 font-bold">
                    Workspace Overview
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">{selectedProject.name}</h3>
                </div>
                <button
                  onClick={() => setSelectedProject(null)}
                  className="text-slate-400 hover:text-white"
                >
                  &times;
                </button>
              </div>

              <p className="text-slate-200 leading-relaxed bg-[#0D1222] p-3 rounded-xl border border-[#273249]">
                {selectedProject.description}
              </p>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#0D1222] border border-[#273249]">
                  <span className="text-slate-400 font-mono text-[10px]">Decision Count</span>
                  <p className="text-lg font-bold text-cyan-400 font-mono">
                    {selectedProject.decisionCount} Decisions
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1222] border border-[#273249]">
                  <span className="text-slate-400 font-mono text-[10px]">Evidence Coverage</span>
                  <p className="text-lg font-bold text-emerald-400 font-mono">
                    {selectedProject.healthScore}% Healthy
                  </p>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#273249]">
                <Button variant="outline" size="sm" onClick={() => setSelectedProject(null)}>
                  Close
                </Button>
                <Button
                  variant="cyan"
                  size="sm"
                  onClick={() => {
                    setSelectedProject(null);
                    router.push('/decisions');
                  }}
                >
                  Explore Decisions
                </Button>
              </div>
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
