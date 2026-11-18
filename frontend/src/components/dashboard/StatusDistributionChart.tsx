'use client';

import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';

export const StatusDistributionChart: React.FC = () => {
  const data = DEMO_ANALYTICS.decisionsByStatus;

  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40 flex flex-col justify-between">
      <div className="pb-3 border-b border-[#273249]/80">
        <h3 className="text-base font-bold text-slate-100 tracking-tight">Status Distribution</h3>
        <p className="text-xs text-slate-400 mt-0.5">Current state across all architectural decisions.</p>
      </div>

      <div className="h-52 w-full my-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              innerRadius={55}
              outerRadius={80}
              paddingAngle={4}
              dataKey="value"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="#0D1222" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#0D1222',
                borderColor: '#273249',
                borderRadius: '0.75rem',
                fontSize: '12px',
                color: '#F8FAFC',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#273249]/60">
        {data.map((item) => (
          <div key={item.name} className="flex items-center justify-between text-xs p-1.5 rounded-lg bg-[#0D1222]/80">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <span className="font-mono font-bold text-slate-200">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

