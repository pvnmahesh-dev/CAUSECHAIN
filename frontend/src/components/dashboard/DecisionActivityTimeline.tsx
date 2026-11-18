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
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#273249]/80 gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-100 tracking-tight">
            Decision Velocity & Review Velocity
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Monthly decision creation, consensus approvals, and flagged contradictions.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="flex items-center gap-1.5 text-cyan-400">
            <span className="h-2 w-2 rounded-full bg-cyan-400" />
            Created
          </span>
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Reviewed
          </span>
          <span className="flex items-center gap-1.5 text-rose-400">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            Contested
          </span>
        </div>
      </div>

      <div className="h-72 w-full pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={DEMO_ANALYTICS.trendOverTime} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorCreated" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorReviewed" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22C55E" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#22C55E" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#273249" vertical={false} opacity={0.5} />
            <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} />
            <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0D1222',
                borderColor: '#273249',
                borderRadius: '0.75rem',
                fontSize: '12px',
                color: '#F8FAFC',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.7)',
              }}
            />
            <Area
              type="monotone"
              dataKey="created"
              stroke="#22D3EE"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#colorCreated)"
              name="Decisions Created"
            />
            <Area
              type="monotone"
              dataKey="reviewed"
              stroke="#22C55E"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#colorReviewed)"
              name="Reviews Completed"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
