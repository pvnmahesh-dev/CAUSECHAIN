'use client';

import React from 'react';
import { useSocket } from '@/lib/realtime/SocketContext';
import { Users } from 'lucide-react';

export const CollaboratorPresencePile: React.FC = () => {
  const { activeCollaborators, activeProjectId } = useSocket();

  if (!activeProjectId || activeCollaborators.length === 0) {
    return null;
  }

  // Display top 4 collaborators and overflow count
  const visibleCollaborators = activeCollaborators.slice(0, 4);
  const overflowCount = Math.max(0, activeCollaborators.length - 4);

  const getInitials = (name: string): string => {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role.toLowerCase()) {
      case 'supervisor':
      case 'owner':
      case 'admin':
        return 'border-amber-500/80 bg-amber-950/60 text-amber-200';
      case 'architect':
      case 'dispatcher':
        return 'border-cyan-500/80 bg-cyan-950/60 text-cyan-200';
      default:
        return 'border-slate-600 bg-slate-800 text-slate-200';
    }
  };

  return (
    <div className="flex items-center gap-2" title={`${activeCollaborators.length} active collaborator(s) in project`}>
      <div className="flex items-center -space-x-2 overflow-hidden py-1">
        {visibleCollaborators.map((c) => {
          const initials = getInitials(c.name);
          const badgeClass = getRoleBadgeColor(c.roleTitle);

          return (
            <div
              key={c.userId}
              className={`relative group inline-flex items-center justify-center h-7 w-7 rounded-full text-xs font-semibold border-2 transition-transform hover:scale-110 hover:z-10 cursor-pointer ${badgeClass}`}
            >
              <span>{initials}</span>

              {/* Tooltip on hover */}
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col gap-1 w-48 p-2 bg-[#0F172A] border border-[#334155] rounded-md shadow-xl text-[11px] text-slate-200 pointer-events-none z-30">
                <div className="font-semibold text-white truncate">{c.name}</div>
                <div className="text-slate-400 text-[10px] truncate">{c.email}</div>
                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-700">
                  <span className="text-cyan-400 font-mono">{c.roleTitle}</span>
                  <span className="text-emerald-400 font-mono text-[9px]">ACTIVE</span>
                </div>
                {c.currentActivity && (
                  <div className="text-[10px] text-amber-300 font-mono bg-slate-900/80 px-1 py-0.5 rounded truncate">
                    {c.currentActivity}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {overflowCount > 0 && (
          <div className="inline-flex items-center justify-center h-7 w-7 rounded-full text-xs font-semibold bg-slate-800 border-2 border-slate-700 text-slate-300">
            +{overflowCount}
          </div>
        )}
      </div>

      <div className="hidden md:flex items-center gap-1 text-[11px] font-mono text-slate-400">
        <Users className="h-3 w-3 text-cyan-400" />
        <span>{activeCollaborators.length}</span>
      </div>
    </div>
  );
};
