'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS, getEvidenceStats } from '@/data/mockData';
import { usePrefersReducedMotion } from '@/lib/motion/useReducedMotion';

export const EvidenceCoverageChart: React.FC = () => {
  const data = DEMO_ANALYTICS.evidenceVerification || [];
  const { coveragePct } = getEvidenceStats();
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <section
      aria-label="Evidence verification density"
      className="arcade-well arcade-enter p-4 font-body text-xs"
    >
      <div className="pb-3 border-b-2 border-rule flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-ink">
            Evidence verification density
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Empirical proof backing claims across bounded categories.
          </p>
        </div>
        <span className="text-xs px-2 py-0.5 rounded-none bg-paper text-accent-2 border-2 border-accent-2 font-bold num shrink-0">
          {coveragePct}% verified
        </span>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-muted">
          No evidence category breakdown available.
        </div>
      ) : (
        <div className="h-56 w-full pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 5, right: 16, left: 12, bottom: 5 }}>
              <CartesianGrid stroke="var(--color-rule)" strokeWidth={1} horizontal={false} />
              <XAxis
                type="number"
                stroke="var(--color-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: 'var(--color-rule)' }}
                allowDecimals={false}
                fontFamily="var(--font-body)"
              />
              <YAxis
                type="category"
                dataKey="category"
                stroke="var(--color-ink-2)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                width={116}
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
              />
              <Bar
                dataKey="verified"
                fill="var(--color-accent-2)"
                barSize={14}
                radius={[0, 2, 2, 0]}
                name="Verified Exhibits"
                isAnimationActive={!prefersReducedMotion}
                animationDuration={380}
              />
              <Bar
                dataKey="total"
                fill="var(--color-rule)"
                barSize={14}
                radius={[0, 2, 2, 0]}
                name="Total Documents"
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
