'use client';

import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';
import { usePrefersReducedMotion } from '@/lib/motion/useReducedMotion';

export const DecisionActivityTimeline: React.FC = () => {
  const data = DEMO_ANALYTICS.trendOverTime || [];
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <section
      aria-label="Decision velocity and review throughput"
      className="arcade-well arcade-enter p-4 font-body text-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b-2 border-rule gap-2">
        <div>
          <h3 className="text-sm font-black text-ink">
            Decision velocity &amp; review throughput
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Monthly decision recording and peer consensus endorsements.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-bold text-ink-2 shrink-0">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent" />
            <span>Recorded</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent-2" />
            <span>Endorsed</span>
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-xs text-muted">
          No historical throughput data available.
        </div>
      ) : (
        <div className="h-64 w-full pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--color-rule)" strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: 'var(--color-rule)' }}
                fontFamily="var(--font-body)"
              />
              <YAxis
                stroke="var(--color-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                fontFamily="var(--font-body)"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-paper-2)',
                  borderColor: 'var(--color-ink)',
                  borderWidth: '2px',
                  borderRadius: '4px',
                  fontSize: '12px',
                  color: 'var(--color-ink)',
                  fontFamily: 'var(--font-body)',
                  boxShadow: 'var(--shadow-card)',
                }}
                labelStyle={{ fontWeight: 700, color: 'var(--color-ink)' }}
              />
              <Line
                type="monotone"
                dataKey="created"
                stroke="var(--color-accent)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: 'var(--color-accent)', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: 'var(--color-accent)', stroke: 'var(--color-ink)', strokeWidth: 2 }}
                name="Decisions Recorded"
                isAnimationActive={!prefersReducedMotion}
                animationDuration={380}
              />
              <Line
                type="monotone"
                dataKey="reviewed"
                stroke="var(--color-accent-2)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: 'var(--color-accent-2)', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: 'var(--color-accent-2)', stroke: 'var(--color-ink)', strokeWidth: 2 }}
                name="Reviews Endorsed"
                isAnimationActive={!prefersReducedMotion}
                animationDuration={380}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
