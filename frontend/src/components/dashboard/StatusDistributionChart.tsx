'use client';

import React, { useState } from 'react';
import { DEMO_ANALYTICS } from '@/data/mockData';

interface StatusSegment {
  name: string;
  value: number;
  color: string;
  pct: number;
}

export const StatusDistributionChart: React.FC = () => {
  const [activeSegment, setActiveSegment] = useState<string | null>(null);

  const rawData = DEMO_ANALYTICS.decisionsByStatus || [];
  const total = rawData.reduce((sum, item) => sum + (item.value > 0 ? item.value : 0), 0);

  const data: StatusSegment[] = rawData.map((item) => {
    const normalized = item.name.toLowerCase();
    let color = 'var(--color-accent)';
    if (normalized.includes('approved')) color = 'var(--color-accent-2)';
    else if (normalized.includes('contested')) color = 'var(--color-crt-r)';
    else if (normalized.includes('draft')) color = 'var(--color-crt-c)';

    const safeValue = Math.max(0, item.value || 0);
    const pct = total > 0 ? Math.round((safeValue / total) * 100) : 0;

    return {
      name: item.name,
      value: safeValue,
      color,
      pct,
    };
  });

  const nonZeroSegments = data.filter((item) => item.value > 0);
  const inspected = data.find((item) => item.name === activeSegment) || null;

  return (
    <section
      aria-label="Empirical status spectrum"
      className="arcade-well arcade-enter p-4 flex flex-col justify-between gap-4 font-body"
    >
      {/* Header */}
      <div className="pb-3 border-b-2 border-rule flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-black text-ink">
            Empirical status spectrum
          </h3>
          <p className="text-xs text-muted mt-1">
            Distribution across decision validation lifecycle.
          </p>
        </div>
        <span className="text-xs font-bold num px-2 py-0.5 rounded-none bg-paper border border-rule text-ink-2 shrink-0">
          {total} total
        </span>
      </div>

      {/* Stacked Horizontal Bar */}
      {total === 0 || nonZeroSegments.length === 0 ? (
        <div className="p-4 rounded-none border-2 border-rule bg-paper text-center text-xs text-muted">
          No decision records available to plot status distribution.
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Interactive Bar Track */}
          <div
            role="img"
            aria-label={`Stacked status bar: ${data
              .map((d) => `${d.name} ${d.value} (${d.pct}%)`)
              .join(', ')}`}
            className="w-full h-9 p-1 rounded-none border-2 border-rule bg-paper flex items-stretch gap-0.5"
          >
            {nonZeroSegments.map((seg) => {
              const isHighlighted = activeSegment === seg.name;
              const isDimmed = activeSegment !== null && !isHighlighted;
              return (
                <button
                  key={seg.name}
                  type="button"
                  onMouseEnter={() => setActiveSegment(seg.name)}
                  onMouseLeave={() => setActiveSegment(null)}
                  onFocus={() => setActiveSegment(seg.name)}
                  onBlur={() => setActiveSegment(null)}
                  style={{
                    flexGrow: seg.value,
                    flexBasis: 0,
                    minWidth: '14px',
                    backgroundColor: seg.color,
                  }}
                  aria-label={`${seg.name}: ${seg.value} (${seg.pct}%)`}
                  title={`${seg.name}: ${seg.value} (${seg.pct}%)`}
                  className={`h-full rounded-none border [transition:opacity_var(--dur-fast)_var(--ease-arcade),border-color_var(--dur-fast)_var(--ease-arcade),transform_var(--dur-fast)_var(--ease-press)] hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                    isHighlighted ? 'border-ink opacity-100' : 'border-transparent'
                  } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                />
              );
            })}
          </div>

          {/* Interactive Readout / Scale Strip */}
          <div className="min-h-[26px] px-2.5 py-1 rounded-none bg-paper border border-rule flex items-center justify-between text-xs">
            {inspected ? (
              <>
                <span className="flex items-center gap-2 font-bold text-ink">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-none shrink-0"
                    style={{ backgroundColor: inspected.color }}
                  />
                  <span>{inspected.name}</span>
                </span>
                <span className="font-bold num text-ink">
                  {inspected.value} records ({inspected.pct}%)
                </span>
              </>
            ) : (
              <>
                <span className="text-muted">Hover or focus a segment to inspect share</span>
                <span className="text-muted num font-bold">100% stacked</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Tabular Breakdown Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-rule">
        {data.map((item) => {
          const isHighlighted = activeSegment === item.name;
          return (
            <button
              key={item.name}
              type="button"
              onMouseEnter={() => setActiveSegment(item.name)}
              onMouseLeave={() => setActiveSegment(null)}
              onFocus={() => setActiveSegment(item.name)}
              onBlur={() => setActiveSegment(null)}
              className={`arcade-motion-icon-btn flex items-center justify-between text-xs p-2 rounded-none border text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                isHighlighted
                  ? 'bg-paper-3 border-ink'
                  : 'bg-paper border-rule hover:border-muted'
              }`}
            >
              <span className="flex items-center gap-2 text-ink-2 font-bold min-w-0">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-none shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.name}</span>
              </span>
              <span className="font-bold num text-ink shrink-0 ml-2">
                {item.value} <span className="text-muted font-normal">({item.pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
