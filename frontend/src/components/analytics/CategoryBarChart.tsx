'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';

export const CategoryBarChart: React.FC = () => {
  const data = DEMO_ANALYTICS.decisionsByCategory;

  return (
    <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 font-mono">
      <div className="pb-3 border-b border-[#262F3E] mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            [ DOMAIN DISTRIBUTION // CAUSAL DENSITY ]
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
            Distribution of architectural decision records across bounded context domains.
          </p>
        </div>
        <span className="text-[10px] text-amber-400 font-bold">[ {data.length} DOMAINS ]</span>
      </div>

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 2" stroke="#262F3E" vertical={false} />
            <XAxis dataKey="name" stroke="#64748B" fontSize={10} tickLine={false} fontFamily="monospace" />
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
            <Bar dataKey="count" fill="#F59E0B" radius={[2, 2, 0, 0]} name="Decision Records" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

