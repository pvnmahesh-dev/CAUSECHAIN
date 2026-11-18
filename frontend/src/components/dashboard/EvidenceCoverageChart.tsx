'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS, getEvidenceStats } from '@/data/mockData';

export const EvidenceCoverageChart: React.FC = () => {
  const data = DEMO_ANALYTICS.evidenceVerification;
  const { coveragePct } = getEvidenceStats();

  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40">
      <div className="pb-3 border-b border-[#273249]/80 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-100 tracking-tight">Evidence Verification Rate</h3>
          <p className="text-xs text-slate-400 mt-0.5">Empirical proof backing claims across categories.</p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-800/60">
          {coveragePct}% Verified
        </span>
      </div>

      <div className="h-60 w-full pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 5, right: 20, left: 25, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#273249" horizontal={false} opacity={0.5} />
            <XAxis type="number" stroke="#64748B" fontSize={11} tickLine={false} />
            <YAxis
              type="category"
              dataKey="category"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              width={100}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0D1222',
                borderColor: '#273249',
                borderRadius: '0.75rem',
                fontSize: '12px',
                color: '#F8FAFC',
              }}
            />
            <Bar dataKey="verified" fill="#22D3EE" radius={[0, 4, 4, 0]} name="Verified Evidence" />
            <Bar dataKey="total" fill="#273249" radius={[0, 4, 4, 0]} name="Total Documents" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

