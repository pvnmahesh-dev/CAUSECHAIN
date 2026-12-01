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
      return <GitBranch className="h-4 w-4 text-cyan-400 mt-0.5" />;
    }
    if (eventType.startsWith('evidence:')) {
      return <FileText className="h-4 w-4 text-emerald-400 mt-0.5" />;
    }
    if (eventType.startsWith('ai:')) {
      return <Brain className="h-4 w-4 text-purple-400 mt-0.5" />;
    }
    return <AlertCircle className="h-4 w-4 text-amber-400 mt-0.5" />;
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
    <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-[#0F172A] border border-[#334155] rounded-xl shadow-2xl overflow-hidden z-50 text-slate-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0A0E1A]/80">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-cyan-400" />
          <span className="font-semibold text-xs tracking-wide uppercase text-slate-100 font-mono">
            Live Activity Feed
          </span>
          {unreadNotificationCount > 0 && (
            <span className="px-1.5 py-0.2 bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded-full text-[10px] font-mono font-bold">
              {unreadNotificationCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {notifications.length > 0 && (
            <button
              onClick={clearAllNotifications}
              className="text-slate-400 hover:text-slate-200 text-xs p-1 rounded hover:bg-slate-800 transition-colors"
              title="Clear all events"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 text-xs p-1 rounded hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Notification List */}
      <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/60">
        {notifications.length === 0 ? (
          <div className="p-6 text-center text-slate-500 text-xs font-mono">
            No real-time events captured in this session.
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => markNotificationRead(notif.id)}
              className={`p-3 flex items-start gap-3 hover:bg-slate-800/40 cursor-pointer transition-colors ${
                notif.read ? 'opacity-60' : 'bg-cyan-950/10'
              }`}
            >
              {getEventIcon(notif.eventType)}

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-medium text-xs text-white truncate">{notif.title}</span>
                  <span className="text-[10px] font-mono text-slate-500 flex-shrink-0">
                    {formatTime(notif.timestamp)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5 line-clamp-2 leading-relaxed">
                  {notif.message}
                </p>
                <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-500">
                  <span className="text-cyan-400/80">{notif.eventType}</span>
                  {!notif.read && (
                    <span className="text-emerald-400 text-[9px] font-bold">NEW</span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="px-4 py-2 border-t border-slate-800 bg-[#0A0E1A]/40 flex justify-end">
          <button
            onClick={() => {
              notifications.forEach((n) => markNotificationRead(n.id));
            }}
            className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-mono"
          >
            <CheckCheck className="h-3 w-3" />
            Mark all read
          </button>
        </div>
      )}
    </div>
  );
};
