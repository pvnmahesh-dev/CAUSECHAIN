'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS, getEvidenceStats } from '@/data/mockData';

export const EvidenceCoverageChart: React.FC = () => {
  const data = DEMO_ANALYTICS.evidenceVerification;
  const { coveragePct } = getEvidenceStats();

  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-sm font-mono text-xs">
      <div className="pb-2.5 border-b border-[#262F3E] flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
            Evidence Verification Density
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">Empirical proof backing claims across bounded categories.</p>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-[2px] bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 font-bold">
          {coveragePct}% Verified
        </span>
      </div>

      <div className="h-56 w-full pt-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 5, right: 15, left: 15, bottom: 5 }}>
            <CartesianGrid strokeDasharray="2 2" stroke="#1E2532" horizontal={false} />
            <XAxis type="number" stroke="#64748B" fontSize={10} tickLine={false} fontFamily="monospace" />
            <YAxis
              type="category"
              dataKey="category"
              stroke="#94A3B8"
              fontSize={10}
              tickLine={false}
              axisLine={false}
              width={90}
              fontFamily="monospace"
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#11151D',
                borderColor: '#262F3E',
                borderRadius: '3px',
                fontSize: '11px',
                color: '#F8FAFC',
                fontFamily: 'monospace',
              }}
            />
            <Bar dataKey="verified" fill="#10B981" radius={[0, 2, 2, 0]} name="Verified Exhibits" />
            <Bar dataKey="total" fill="#262F3E" radius={[0, 2, 2, 0]} name="Total Documents" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
