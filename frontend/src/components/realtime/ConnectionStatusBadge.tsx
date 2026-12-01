'use client';

import React from 'react';
import { useSocket } from '@/lib/realtime/SocketContext';
import { WifiOff, RefreshCw, AlertCircle } from 'lucide-react';

export const ConnectionStatusBadge: React.FC = () => {
  const { connectionState } = useSocket();

  const getStatusConfig = () => {
    switch (connectionState) {
      case 'connected':
        return {
          label: 'Live',
          tooltip: 'Real-time WebSocket connected and synchronized',
          icon: <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />,
          classes: 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60',
        };
      case 'synchronizing':
        return {
          label: 'Syncing',
          tooltip: 'Synchronizing missed project events from sequence cursor',
          icon: <RefreshCw className="h-3 w-3 text-cyan-400 animate-spin" />,
          classes: 'bg-cyan-950/40 text-cyan-300 border-cyan-800/60',
        };
      case 'reconnecting':
        return {
          label: 'Reconnecting',
          tooltip: 'Connection interrupted. Attempting automatic reconnection...',
          icon: <RefreshCw className="h-3 w-3 text-amber-400 animate-spin" />,
          classes: 'bg-amber-950/40 text-amber-300 border-amber-800/60',
        };
      case 'error':
        return {
          label: 'Sync Error',
          tooltip: 'Real-time transport failed. Falling back to HTTP synchronization',
          icon: <AlertCircle className="h-3 w-3 text-rose-400" />,
          classes: 'bg-rose-950/40 text-rose-300 border-rose-800/60',
        };
      case 'offline':
      default:
        return {
          label: 'Offline',
          tooltip: 'Real-time transport disconnected',
          icon: <WifiOff className="h-3 w-3 text-slate-500" />,
          classes: 'bg-slate-900 text-slate-400 border-slate-800',
        };
    }
  };

  const config = getStatusConfig();

  return (
    <div
      title={config.tooltip}
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium border transition-colors ${config.classes}`}
    >
      {config.icon}
      <span>{config.label}</span>
    </div>
  );
};
