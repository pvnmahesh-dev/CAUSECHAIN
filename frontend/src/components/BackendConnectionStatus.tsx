'use client';

import React, { useEffect, useState } from 'react';
import { checkBackendHealth, HealthResponse } from '@/services/api';

type ConnectionState = 'loading' | 'connected' | 'unavailable';

export default function BackendConnectionStatus() {
  const [status, setStatus] = useState<ConnectionState>('loading');
  const [data, setData] = useState<HealthResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkConnection = async () => {
    setStatus('loading');
    setErrorMessage(null);

    try {
      const result = await checkBackendHealth();
      setData(result);
      setStatus('connected');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Connection failed';
      setErrorMessage(message);
      setStatus('unavailable');
      setData(null);
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function initialCheck() {
      try {
        const result = await checkBackendHealth();
        if (isMounted) {
          setData(result);
          setStatus('connected');
        }
      } catch (err: unknown) {
        if (isMounted) {
          const message = err instanceof Error ? err.message : 'Connection failed';
          setErrorMessage(message);
          setStatus('unavailable');
          setData(null);
        }
      }
    }

    initialCheck();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="w-full max-w-xl mx-auto rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          System Connectivity
        </h2>
        <button
          onClick={checkConnection}
          disabled={status === 'loading'}
          className="text-xs px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 transition-colors"
        >
          {status === 'loading' ? 'Checking...' : 'Re-check'}
        </button>
      </div>

      <div className="space-y-4">
        {status === 'loading' && (
          <div className="flex items-center space-x-3 p-4 rounded-lg bg-zinc-950/60 border border-zinc-800/80">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
            </span>
            <div className="flex-1 text-left">
              <p className="text-sm font-medium text-amber-300">Loading status</p>
              <p className="text-xs text-zinc-500">Connecting to Express backend API...</p>
            </div>
          </div>
        )}

        {status === 'connected' && (
          <div className="p-4 rounded-lg bg-emerald-950/30 border border-emerald-800/50 space-y-3 text-left">
            <div className="flex items-center space-x-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <div>
                <p className="text-sm font-semibold text-emerald-300">Backend connected</p>
                <p className="text-xs text-emerald-400/80">
                  Service: <span className="font-mono">{data?.service}</span> (env: {data?.environment})
                </p>
              </div>
            </div>
            {data && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-900/50 text-xs font-mono text-zinc-400">
                <div>
                  <span className="text-zinc-500">Uptime:</span> {data.uptime}s
                </div>
                <div>
                  <span className="text-zinc-500">Checked:</span> {new Date(data.timestamp).toLocaleTimeString()}
                </div>
              </div>
            )}
          </div>
        )}

        {status === 'unavailable' && (
          <div className="p-4 rounded-lg bg-rose-950/30 border border-rose-800/50 space-y-2 text-left">
            <div className="flex items-center space-x-3">
              <span className="h-3 w-3 rounded-full bg-rose-500"></span>
              <div>
                <p className="text-sm font-semibold text-rose-300">Backend unavailable</p>
                <p className="text-xs text-rose-400/80">
                  {errorMessage || 'Failed to connect to /api/health'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
