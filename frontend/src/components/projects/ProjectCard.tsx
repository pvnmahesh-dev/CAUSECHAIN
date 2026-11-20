'use client';

import React from 'react';
import { Project } from '@/types';
import { FolderGit2, GitPullRequestDraft, Archive, ShieldCheck, Activity, Users } from 'lucide-react';
import { Badge } from '@/components/common/Badge';

interface ProjectCardProps {
  project: Project;
  onClick?: () => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onClick }) => {
  return (
    <div
      onClick={onClick}
      className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-md hover:border-[#3E4C63] hover:bg-[#161B26] transition-colors cursor-pointer flex flex-col justify-between group font-mono"
    >
      <div className="space-y-3">
        {/* Header & Status Stamp */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-[2px] bg-[#181E29] border border-[#2B3547] flex items-center justify-center text-amber-400 shrink-0">
              <FolderGit2 className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-100 font-sans tracking-tight group-hover:text-amber-200 transition-colors leading-snug">
                {project.name}
              </h4>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">{project.category}</span>
            </div>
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
            dot
          >
            {project.status}
          </Badge>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-300 leading-relaxed line-clamp-2 font-mono">
          {project.description}
        </p>

        {/* Boundary Tags */}
        <div className="flex flex-wrap gap-1">
          {project.tags.map((tag) => (
            <span
              key={tag}
              className="text-[9px] px-1.5 py-0.2 rounded-[2px] bg-[#11151D] text-slate-400 border border-[#262F3E]"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      {/* Metrics & Telemetry Footer */}
      <div className="pt-3 border-t border-[#262F3E] mt-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1" title="Recorded Decisions">
              <GitPullRequestDraft className="h-3.5 w-3.5 text-amber-400" />
              <span>{project.decisionCount} ADRs</span>
            </span>
            <span className="flex items-center gap-1" title="Evidence Exhibits">
              <Archive className="h-3.5 w-3.5 text-emerald-400" />
              <span>{project.evidenceCount} Exhibits</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5" title="Empirical Health Score">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-bold text-emerald-400">{project.healthScore}% Verified</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
          {/* Team Initials */}
          <div className="flex items-center gap-1">
            <Users className="h-3 w-3 text-slate-500" />
            <span className="text-slate-400">{project.teamMembers.length} Architects</span>
          </div>

          <span>ACTIVITY: {project.lastActivity.toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
};
