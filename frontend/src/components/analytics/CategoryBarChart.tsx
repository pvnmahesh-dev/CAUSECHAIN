'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';
import { usePrefersReducedMotion } from '@/lib/motion/useReducedMotion';

export const CategoryBarChart: React.FC = () => {
  const data = DEMO_ANALYTICS.decisionsByCategory || [];
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <section
      aria-label="Domain distribution"
      className="arcade-well arcade-enter p-4 font-body text-xs"
    >
      <div className="pb-3 border-b-2 border-rule mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-black text-ink">
            Domain distribution
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Distribution of architectural decision records across bounded context domains.
          </p>
        </div>
        <span className="text-xs px-2 py-0.5 rounded-none bg-paper text-accent border border-accent font-bold num shrink-0">
          {data.length} domains
        </span>
      </div>

      {data.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-xs text-muted">
          No domain breakdown records available.
        </div>
      ) : (
        <div className="h-64 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--color-rule)" strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="name"
                stroke="var(--color-ink-2)"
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
                  fontFamily: 'var(--font-body)',
                  color: 'var(--color-ink)',
                  boxShadow: 'var(--shadow-card)',
                }}
              />
              <Bar
                dataKey="count"
                fill="var(--color-accent)"
                radius={[0, 0, 0, 0]}
                name="Decision Records"
                isAnimationActive={!prefersReducedMotion}
                animationDuration={380}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
