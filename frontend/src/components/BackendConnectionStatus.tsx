'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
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
    <section
      aria-label="Backend gateway telemetry"
      className="arcade-well w-full overflow-hidden font-body"
    >
      <div className="arcade-crt-grille flex items-center justify-between gap-3 px-4 py-3 border-b-2 border-rule bg-paper-3">
        <div className="relative z-10 min-w-0">
          <h3 className="text-base font-black text-ink">
            Backend gateway heartbeat
          </h3>
        </div>
        <button
          type="button"
          onClick={checkConnection}
          disabled={status === 'loading'}
          className="relative z-10 inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-card border-2 border-ink bg-paper text-ink text-xs font-bold whitespace-nowrap shrink-0 hover:bg-paper-2 hover:border-accent-2 transition-colors duration-[var(--dur-micro)] disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin text-accent' : 'text-accent-2'}`}
            aria-hidden="true"
          />
          <span>{status === 'loading' ? 'Probing…' : 'Re-probe'}</span>
        </button>
      </div>

      <div className="p-4 bg-paper-2">
        {status === 'loading' && (
          <div
            role="status"
            className="flex items-start gap-3 p-3.5 rounded-none bg-paper border-2 border-rule"
          >
            <Loader2
              className="h-4 w-4 text-accent animate-spin shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0 text-left">
              <p className="text-sm font-bold text-accent">
                Probing Express API gateway
              </p>
              <p className="text-xs text-ink-2 mt-0.5">
                Verifying live REST session and database readiness via /api/health.
              </p>
            </div>
          </div>
        )}

        {status === 'connected' && (
          <div
            role="status"
            className="p-3.5 rounded-none bg-paper border-2 border-accent-2 space-y-3 text-left"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="h-3 w-3 mt-1 rounded-none bg-accent-2 border border-ink shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-accent-2">
                  Backend engine operational
                </p>
                <p className="text-xs text-ink-2 mt-0.5">
                  Service:{' '}
                  <span className="font-mono font-bold text-ink">{data?.service}</span>{' '}
                  ({data?.environment})
                </p>
              </div>
            </div>

            {data && (
              <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-rule text-xs text-ink-2 num">
                <div>
                  <span className="font-bold text-muted">Uptime: </span>
                  <span className="font-bold text-ink">{data.uptime}s</span>
                </div>
                <div>
                  <span className="font-bold text-muted">Probed: </span>
                  <span className="font-bold text-ink">
                    {new Date(data.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {status === 'unavailable' && (
          <div
            role="status"
            className="p-3.5 rounded-none bg-paper border-2 border-crt-r space-y-1.5 text-left"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="h-3 w-3 mt-1 rounded-none bg-crt-r border border-ink shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-crt-r">
                  Gateway disconnected
                </p>
                <p className="text-xs text-ink-2 mt-0.5 break-words">
                  {errorMessage || 'Failed to connect to /api/health'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
