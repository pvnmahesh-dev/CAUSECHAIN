'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { DEMO_DECISIONS } from '@/data/mockData';
import { Badge } from '@/components/common/Badge';

export const RecentDecisionsTable: React.FC = () => {
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge variant="success" dot>Approved</Badge>;
      case 'under-review':
      case 'review':
        return <Badge variant="warning" dot>Under Review</Badge>;
      case 'contested':
        return <Badge variant="danger" dot>Contested</Badge>;
      default:
        return <Badge variant="violet" dot>Draft</Badge>;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical':
        return 'text-rose-400 bg-rose-950/60 border-rose-800/60';
      case 'high':
        return 'text-amber-400 bg-amber-950/60 border-amber-800/60';
      case 'medium':
        return 'text-cyan-400 bg-cyan-950/60 border-cyan-800/60';
      default:
        return 'text-slate-400 bg-slate-800 border-slate-700';
    }
  };

  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40">
      <div className="flex items-center justify-between pb-4 border-b border-[#273249]/80 mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-100 tracking-tight">Recent Decision Records</h3>
          <p className="text-xs text-slate-400 mt-0.5">Most recent architectural changes and reviews.</p>
        </div>
        <Link
          href="/decisions"
          className="flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 font-semibold transition-colors"
        >
          <span>View All {DEMO_DECISIONS.length}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#273249] text-slate-400 font-mono text-[11px] uppercase tracking-wider">
              <th className="py-2.5 px-3">Code</th>
              <th className="py-2.5 px-3">Title & Summary</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Priority</th>
              <th className="py-2.5 px-3">Owner</th>
              <th className="py-2.5 px-3 text-right">Risk Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#273249]/50">
            {DEMO_DECISIONS.map((dec) => (
              <tr key={dec.id} className="hover:bg-[#141C32] transition-colors group">
                <td className="py-3 px-3 font-mono font-bold text-cyan-400 whitespace-nowrap">
                  {dec.code}
                </td>
                <td className="py-3 px-3 max-w-md">
                  <Link
                    href={`/decisions?selected=${dec.id}`}
                    className="font-semibold text-slate-200 group-hover:text-white group-hover:underline block truncate"
                  >
                    {dec.title}
                  </Link>
                  <span className="text-[11px] text-slate-400 block truncate mt-0.5">
                    {dec.projectName} &bull; {dec.category}
                  </span>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">{getStatusBadge(dec.status)}</td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono uppercase border ${getPriorityColor(
                      dec.priority
                    )}`}
                  >
                    {dec.priority}
                  </span>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-slate-700 overflow-hidden shrink-0 border border-slate-600">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={dec.owner.avatar} alt={dec.owner.name} className="h-full w-full object-cover" />
                    </div>
                    <span className="text-slate-300 font-medium">{dec.owner.name}</span>
                  </div>
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap">
                  <span
                    className={`font-mono font-bold ${dec.riskScore > 60
                        ? 'text-rose-400'
                        : dec.riskScore > 35
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                  >
                    {dec.riskScore} / 100
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
