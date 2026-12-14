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
          icon: <span aria-hidden="true" className="h-2 w-2 rounded-none bg-accent-2" />,
          classes: 'bg-paper text-accent-2 border-accent-2',
        };
      case 'synchronizing':
        return {
          label: 'Syncing',
          tooltip: 'Synchronizing missed project events from sequence cursor',
          icon: <RefreshCw aria-hidden="true" className="h-3 w-3 text-crt-c animate-spin" />,
          classes: 'bg-paper text-crt-c border-crt-c',
        };
      case 'reconnecting':
        return {
          label: 'Reconnecting',
          tooltip: 'Connection interrupted. Attempting automatic reconnection...',
          icon: <RefreshCw aria-hidden="true" className="h-3 w-3 text-accent animate-spin" />,
          classes: 'bg-paper text-accent border-accent',
        };
      case 'error':
        return {
          label: 'Sync error',
          tooltip: 'Real-time transport failed. Falling back to HTTP synchronization',
          icon: <AlertCircle aria-hidden="true" className="h-3 w-3 text-crt-r" />,
          classes: 'bg-paper text-crt-r border-crt-r',
        };
      case 'offline':
      default:
        return {
          label: 'Offline',
          tooltip: 'Real-time transport disconnected',
          icon: <WifiOff aria-hidden="true" className="h-3 w-3 text-muted" />,
          classes: 'bg-paper text-muted border-rule',
        };
    }
  };

  const config = getStatusConfig();

  return (
    <div
      role="status"
      title={config.tooltip}
      className={`flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] rounded-none text-xs font-body font-bold border-2 transition-colors duration-[var(--dur-micro)] ${config.classes}`}
    >
      {config.icon}
      <span>{config.label}</span>
    </div>
  );
};
