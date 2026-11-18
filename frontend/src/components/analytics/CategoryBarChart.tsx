'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';

export const CategoryBarChart: React.FC = () => {
  const data = DEMO_ANALYTICS.decisionsByCategory;

  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40">
      <div className="pb-3 border-b border-[#273249]/80 mb-3">
        <h3 className="text-base font-bold text-slate-100 tracking-tight">Decisions by Domain Category</h3>
        <p className="text-xs text-slate-400 mt-0.5">Distribution of architectural focus across teams.</p>
      </div>

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#273249" vertical={false} opacity={0.5} />
            <XAxis dataKey="name" stroke="#64748B" fontSize={11} tickLine={false} />
            <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0D1222',
                borderColor: '#273249',
                borderRadius: '0.75rem',
                fontSize: '12px',
                color: '#F8FAFC',
              }}
            />
            <Bar dataKey="count" fill="#8B5CF6" radius={[6, 6, 0, 0]} name="Decision Records" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

