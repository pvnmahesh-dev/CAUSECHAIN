import React from 'react';
import { Project } from '@/types';
import { FolderGit2, GitPullRequestDraft, Archive, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/common/Badge';

interface ProjectCardProps {
  project: Project;
  onClick?: () => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onClick }) => {
  return (
    <div
      onClick={onClick}
      className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40 hover:border-slate-500 hover:bg-[#141C32] transition-all duration-200 cursor-pointer flex flex-col justify-between group"
    >
      <div className="space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-violet-950/60 border border-violet-800/60 flex items-center justify-center text-violet-400 group-hover:text-cyan-400 transition-colors shrink-0">
              <FolderGit2 className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white tracking-tight group-hover:text-cyan-300 transition-colors leading-snug">
                {project.name}
              </h4>
              <span className="text-[10px] text-slate-400 font-mono">{project.category}</span>
            </div>
          </div>
          <Badge
            variant={
              project.status === 'active'
                ? 'success'
                : project.status === 'in-review'
                ? 'warning'
                : 'neutral'
            }
            size="sm"
            dot
          >
            {project.status}
          </Badge>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
          {project.description}
        </p>

        {/* Tags */}
        <div className="flex flex-wrap gap-1">
          {project.tags.map((tag) => (
            <span
              key={tag}
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0D1222] text-slate-400 border border-[#273249]"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      {/* Metrics & Team Footer */}
      <div className="pt-4 border-t border-[#273249]/70 mt-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-300">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1" title="Decisions">
              <GitPullRequestDraft className="h-3.5 w-3.5 text-cyan-400" />
              <span>{project.decisionCount}</span>
            </span>
            <span className="flex items-center gap-1" title="Evidence Items">
              <Archive className="h-3.5 w-3.5 text-violet-400" />
              <span>{project.evidenceCount}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5" title="Archaeological Health Score">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-bold text-emerald-400">{project.healthScore}% Health</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          {/* Team Avatars */}
          <div className="flex -space-x-1.5 overflow-hidden">
            {project.teamMembers.map((member, idx) => (
              <div
                key={idx}
                className="inline-block h-6 w-6 rounded-full ring-2 ring-[#11182A] bg-slate-700 overflow-hidden"
                title={`${member.name} (${member.role})`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={member.avatar} alt={member.name} className="h-full w-full object-cover" />
              </div>
            ))}
          </div>

          <span className="text-[10px] font-mono text-slate-400">
            Active {project.lastActivity}
          </span>
        </div>
      </div>
    </div>
  );
};
