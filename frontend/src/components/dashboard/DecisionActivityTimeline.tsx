'use client';

import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { DEMO_ANALYTICS } from '@/data/mockData';

export const DecisionActivityTimeline: React.FC = () => {
  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-sm font-mono text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#262F3E] gap-2">
        <div>
          <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
            Decision Velocity &amp; Review Throughput
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Monthly decision recording, peer consensus endorsements, and contradiction audits.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-mono">
          <span className="flex items-center gap-1.5 text-amber-400">
            <span className="h-2 w-2 rounded-[1px] bg-amber-400" />
            Recorded
          </span>
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="h-2 w-2 rounded-[1px] bg-emerald-400" />
            Endorsed
          </span>
        </div>
      </div>

      <div className="h-64 w-full pt-3">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={DEMO_ANALYTICS.trendOverTime} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorOchre" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorEmerald" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 2" stroke="#1E2532" vertical={false} />
            <XAxis dataKey="month" stroke="#64748B" fontSize={10} tickLine={false} fontFamily="monospace" />
            <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} fontFamily="monospace" />
            <Tooltip
              contentStyle={{
                backgroundColor: '#11151D',
                borderColor: '#262F3E',
                borderRadius: '3px',
                fontSize: '11px',
                color: '#F8FAFC',
                fontFamily: 'monospace',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.7)',
              }}
            />
            <Area
              type="monotone"
              dataKey="created"
              stroke="#F59E0B"
              strokeWidth={1.5}
              fillOpacity={1}
              fill="url(#colorOchre)"
              name="Decisions Recorded"
            />
            <Area
              type="monotone"
              dataKey="reviewed"
              stroke="#10B981"
              strokeWidth={1.5}
              fillOpacity={1}
              fill="url(#colorEmerald)"
              name="Reviews Endorsed"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
