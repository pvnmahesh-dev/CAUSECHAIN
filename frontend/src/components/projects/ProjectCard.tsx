'use client';

import React from 'react';
import { Project } from '@/types';
import { FolderGit2, GitPullRequestDraft, Archive, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '@/components/common/Badge';

interface ProjectCardProps {
  project: Project;
  onClick?: () => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="arcade-well arcade-motion-card w-full text-left p-5 hover:border-accent-2 hover:bg-paper-3 hover:shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus flex flex-col justify-between gap-4 group font-body"
    >
      <div className="space-y-3 w-full">
        {/* Header & Status Badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <FolderGit2 className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
              <h2 className="text-base font-black text-ink tracking-[-0.02em] group-hover:text-accent-2 transition-colors duration-[var(--dur-micro)] truncate">
                {project.name}
              </h2>
            </div>
            <p className="text-xs font-bold text-muted mt-1">{project.category}</p>
          </div>
          <Badge
            variant={
              project.status === 'active'
                ? 'emerald'
                : project.status === 'in-review'
                  ? 'ochre'
                  : 'neutral'
            }
            size="sm"
            dot={false}
            className="shrink-0"
          >
            {project.status}
          </Badge>
        </div>

        {/* Description */}
        <p className="text-sm text-ink-2 leading-relaxed line-clamp-2">
          {project.description}
        </p>

        {/* Boundary Tags */}
        <div className="flex flex-wrap gap-1.5">
          {project.tags.map((tag) => (
            <span
              key={tag}
              className="text-xs px-2 py-0.5 rounded-none bg-paper text-ink-2 border border-rule font-bold"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      {/* Metrics & Telemetry Footer */}
      <div className="pt-3 border-t border-rule w-full space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2 num">
          <div className="flex items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5 font-bold" title="Recorded Decisions">
              <GitPullRequestDraft className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
              <span>{project.decisionCount} ADRs</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold" title="Evidence Exhibits">
              <Archive className="h-3.5 w-3.5 text-accent-2 shrink-0" aria-hidden="true" />
              <span>{project.evidenceCount} exhibits</span>
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 font-bold" title="Empirical Health Score">
            <ShieldCheck className="h-3.5 w-3.5 text-accent-2 shrink-0" aria-hidden="true" />
            <span className="text-accent-2">{project.healthScore}% verified</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-muted pt-0.5">
          <div className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{project.teamMembers.length} architects</span>
          </div>

          <span className="truncate">Updated {project.lastActivity}</span>
        </div>
      </div>
    </button>
  );
};
