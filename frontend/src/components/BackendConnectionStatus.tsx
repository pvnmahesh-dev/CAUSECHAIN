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
    <div className="w-full max-w-xl mx-auto rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 font-mono">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#262F3E]">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
          [ BACKEND TELEMETRY // HEARTBEAT ]
        </h2>
        <button
          onClick={checkConnection}
          disabled={status === 'loading'}
          className="text-[11px] px-2.5 py-1 rounded-[2px] bg-[#0D0F14] hover:bg-[#161B26] border border-[#262F3E] hover:border-amber-400 disabled:opacity-50 text-slate-300 hover:text-amber-300 transition-colors font-mono"
        >
          {status === 'loading' ? '[ PINGING... ]' : '[ RE-PROBE ]'}
        </button>
      </div>

      <div className="space-y-3">
        {status === 'loading' && (
          <div className="flex items-center space-x-3 p-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E]">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400"></span>
            </span>
            <div className="flex-1 text-left">
              <p className="text-xs font-bold text-amber-300">[ INGESTION BAY POLLING... ]</p>
              <p className="text-[11px] text-slate-400 font-sans">Connecting to Express API gateway (/api/health)...</p>
            </div>
          </div>
        )}

        {status === 'connected' && (
          <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-emerald-900/60 space-y-2.5 text-left">
            <div className="flex items-center space-x-3">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
              </span>
              <div>
                <p className="text-xs font-bold text-emerald-400">[ BACKEND ENGINE OPERATIONAL ]</p>
                <p className="text-[11px] text-slate-400">
                  Service: <span className="text-emerald-300 font-mono">{data?.service}</span> (env: {data?.environment})
                </p>
              </div>
            </div>
            {data && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#262F3E] text-[10px] font-mono text-slate-400">
                <div>
                  <span className="text-slate-500 uppercase">Uptime:</span> {data.uptime}s
                </div>
                <div>
                  <span className="text-slate-500 uppercase">Probed:</span> {new Date(data.timestamp).toLocaleTimeString()}
                </div>
              </div>
            )}
          </div>
        )}

        {status === 'unavailable' && (
          <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-rose-900/60 space-y-2 text-left">
            <div className="flex items-center space-x-3">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span>
              <div>
                <p className="text-xs font-bold text-rose-400">[ GATEWAY DISCONNECTED ]</p>
                <p className="text-[11px] text-rose-300/80">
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
