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
        return 'border-accent bg-paper-3 text-accent';
      case 'architect':
      case 'dispatcher':
        return 'border-accent-2 bg-paper-3 text-accent-2';
      default:
        return 'border-rule bg-paper-2 text-ink-2';
    }
  };

  return (
    <div
      className="flex items-center gap-2 font-body"
      title={`${activeCollaborators.length} active collaborator(s) in project`}
    >
      <div className="flex items-center -space-x-1.5 py-1">
        {visibleCollaborators.map((c) => {
          const initials = getInitials(c.name);
          const badgeClass = getRoleBadgeColor(c.roleTitle);

          return (
            <button
              key={c.userId}
              type="button"
              aria-label={`${c.name} (${c.roleTitle})`}
              className={`relative group inline-flex items-center justify-center h-7 w-7 rounded-none text-xs font-bold border-2 transition-colors duration-[var(--dur-micro)] hover:z-10 hover:border-ink focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-focus ${badgeClass}`}
            >
              <span>{initials}</span>

              {/* Tooltip on hover or focus */}
              <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 hidden group-hover:flex group-focus-visible:flex flex-col gap-1 w-52 p-2.5 bg-paper-2 border-2 border-ink rounded-card shadow-[var(--shadow-card)] text-xs text-ink pointer-events-none z-[var(--z-tooltip)] text-left">
                <div className="font-bold text-ink truncate">{c.name}</div>
                <div className="text-muted text-xs truncate">{c.email}</div>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-rule">
                  <span className="text-accent font-bold">{c.roleTitle}</span>
                  <span className="text-accent-2 font-bold">Active</span>
                </div>
                {c.currentActivity && (
                  <div className="text-xs text-ink-2 bg-paper px-1.5 py-0.5 rounded-none border border-rule truncate">
                    {c.currentActivity}
                  </div>
                )}
              </div>
            </button>
          );
        })}

        {overflowCount > 0 && (
          <div className="inline-flex items-center justify-center h-7 px-1.5 rounded-none text-xs font-bold num bg-paper-3 border-2 border-rule text-ink">
            +{overflowCount}
          </div>
        )}
      </div>

      <div className="hidden md:flex items-center gap-1 text-xs font-bold num text-ink-2">
        <Users className="h-3.5 w-3.5 text-accent-2" aria-hidden="true" />
        <span>{activeCollaborators.length}</span>
      </div>
    </div>
  );
};
