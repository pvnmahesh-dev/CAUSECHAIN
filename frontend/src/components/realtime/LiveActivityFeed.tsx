'use client';

import React from 'react';
import { useSocket } from '@/lib/realtime/SocketContext';
import { Bell, CheckCheck, Trash2, GitBranch, FileText, Brain, AlertCircle, X } from 'lucide-react';

interface LiveActivityFeedProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LiveActivityFeed: React.FC<LiveActivityFeedProps> = ({ isOpen, onClose }) => {
  const {
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    clearAllNotifications,
  } = useSocket();

  if (!isOpen) return null;

  const getEventIcon = (eventType: string) => {
    if (eventType.startsWith('decision:')) {
      return <GitBranch className="h-4 w-4 text-crt-c mt-0.5 shrink-0" aria-hidden="true" />;
    }
    if (eventType.startsWith('evidence:')) {
      return <FileText className="h-4 w-4 text-accent-2 mt-0.5 shrink-0" aria-hidden="true" />;
    }
    if (eventType.startsWith('ai:')) {
      return <Brain className="h-4 w-4 text-accent mt-0.5 shrink-0" aria-hidden="true" />;
    }
    return <AlertCircle className="h-4 w-4 text-crt-r mt-0.5 shrink-0" aria-hidden="true" />;
  };

  const formatTime = (isoString: string): string => {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return 'just now';
    }
  };

  return (
    <div
      role="region"
      aria-label="Live activity feed"
      className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-paper-2 border-2 border-ink rounded-card shadow-[var(--shadow-card)] overflow-hidden z-[var(--z-dropdown)] text-ink font-body"
    >
      {/* Header */}
      <div className="arcade-crt-grille flex items-center justify-between px-4 py-3 border-b-2 border-rule bg-paper-3">
        <div className="relative z-10 flex items-center gap-2">
          <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="font-bold text-xs text-ink">
            Live activity feed
          </span>
          {unreadNotificationCount > 0 && (
            <span className="px-1.5 py-0.5 bg-accent text-accent-ink border border-ink rounded-none text-xs font-bold num leading-none">
              {unreadNotificationCount}
            </span>
          )}
        </div>

        <div className="relative z-10 flex items-center gap-1.5">
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={clearAllNotifications}
              className="text-ink-2 hover:text-ink text-xs p-1.5 rounded-none border border-rule hover:border-crt-r bg-paper-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-focus"
              title="Clear all events"
              aria-label="Clear all events"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-ink-2 hover:text-ink text-xs p-1.5 rounded-none border border-rule hover:border-accent-2 bg-paper-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-focus"
            aria-label="Close activity feed"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Notification List */}
      <div className="max-h-96 overflow-y-auto divide-y divide-rule">
        {notifications.length === 0 ? (
          <div className="p-6 text-center text-muted text-xs">
            No real-time events captured in this session.
          </div>
        ) : (
          notifications.map((notif) => (
            <button
              key={notif.id}
              type="button"
              onClick={() => markNotificationRead(notif.id)}
              className={`w-full text-left p-3 flex items-start gap-3 hover:bg-paper-3 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                notif.read ? 'opacity-60' : 'bg-paper'
              }`}
            >
              {getEventIcon(notif.eventType)}

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-ink truncate">{notif.title}</span>
                  <span className="text-xs font-mono num text-muted flex-shrink-0">
                    {formatTime(notif.timestamp)}
                  </span>
                </div>
                <p className="text-xs text-ink-2 mt-0.5 line-clamp-2 leading-relaxed">
                  {notif.message}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <span className="font-mono text-crt-c">{notif.eventType}</span>
                  {!notif.read && (
                    <span className="text-accent-2 font-bold">New</span>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="px-4 py-2.5 border-t-2 border-rule bg-paper-3 flex justify-end">
          <button
            type="button"
            onClick={() => {
              notifications.forEach((n) => markNotificationRead(n.id));
            }}
            className="text-xs font-bold text-accent-2 hover:text-accent flex items-center gap-1.5 underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Mark all read
          </button>
        </div>
      )}
    </div>
  );
};
