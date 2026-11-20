'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';

export const RiskDistributionChart: React.FC = () => {
  const data = DEMO_ANALYTICS.riskDistribution;

  return (
    <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 font-mono">
      <div className="pb-3 border-b border-[#262F3E] mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            [ RISK EXPOSURE // CONTRADICTION SPECTRUM ]
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
            Composite blast exposure rating across decision portfolio.
          </p>
        </div>
        <span className="text-[10px] text-emerald-400 font-bold">[ 4 TIERS ]</span>
      </div>

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 2" stroke="#262F3E" vertical={false} />
            <XAxis dataKey="range" stroke="#64748B" fontSize={10} tickLine={false} fontFamily="monospace" />
            <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} fontFamily="monospace" />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0D0F14',
                borderColor: '#262F3E',
                borderRadius: '2px',
                fontSize: '11px',
                fontFamily: 'monospace',
                color: '#F8FAFC',
              }}
            />
            <Bar dataKey="count" fill="#10B981" radius={[2, 2, 0, 0]} name="Decisions in Tier" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

