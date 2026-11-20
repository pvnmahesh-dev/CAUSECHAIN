'use client';

import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';

export const StatusDistributionChart: React.FC = () => {
  const data = DEMO_ANALYTICS.decisionsByStatus.map((item) => {
    let color = '#F59E0B';
    if (item.name.toLowerCase().includes('approved')) color = '#10B981';
    else if (item.name.toLowerCase().includes('contested')) color = '#F43F5E';
    else if (item.name.toLowerCase().includes('draft')) color = '#3B82F6';
    return { ...item, color };
  });

  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-sm flex flex-col justify-between font-mono text-xs">
      <div className="pb-2.5 border-b border-[#262F3E]">
        <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
          Empirical Status Spectrum
        </h3>
        <p className="text-[10px] text-slate-400 mt-0.5">Distribution across decision validation lifecycle.</p>
      </div>

      <div className="h-48 w-full my-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              innerRadius={50}
              outerRadius={72}
              paddingAngle={3}
              dataKey="value"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="#11151D" strokeWidth={2} />
              ))}
            </Pie>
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
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#262F3E]">
        {data.map((item) => (
          <div key={item.name} className="flex items-center justify-between text-[11px] p-1.5 rounded-[2px] bg-[#161B26]">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="h-2 w-2 rounded-[1px]" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <span className="font-bold text-slate-100">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
